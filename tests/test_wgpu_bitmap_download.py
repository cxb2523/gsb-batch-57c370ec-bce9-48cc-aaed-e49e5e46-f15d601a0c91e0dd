"""Tests for the bitmap download path of ``WgpuContextToBitmap``.

These tests use small hand-written test doubles for the wgpu device / buffer /
texture / promise API, plus a simulated texture->buffer copy that applies the
same 256-byte row padding as the real GPU copy. The real numpy encoders are
used, so the encoding branches are exercised for real. No GPU hardware or
wgpu installation is required for the main test set.

Coverage:
* runtime encoding switching (array / png / jpeg) via the live
  ``present_info["encoding"]`` dict, including ``keep256stride``;
* illegal codec / bad encoder parameters / encoder failures -> ``fail`` result
  with the buffer unmapped and subsequent frames working;
* texture release/recreation on resize and the download-buffer reuse policy
  (small fluctuation reuse, >half shrink rebuild, persistent oversize rebuild);
* close cleanup: cancel pending download, unmap/release buffer, release
  texture, idempotent repeated close.
"""

import io
import time

import numpy as np
import pytest

from rendercanvas.contexts.basecontext import BaseContext
from rendercanvas.contexts.wgpucontext import (
    ImageDownloader,
    WgpuContextToBitmap,
)
from rendercanvas.core.encoders import CAN_JPEG

try:  # Only used to decode encoded frames for an extra pixel-level check.
    from PIL import Image as PILImage

    HAS_PIL = True
except ImportError:  # pragma: no cover
    HAS_PIL = False


# %% Test doubles for the wgpu API surface used by ImageDownloader


class FakeMapPromise:
    """Minimal stand-in for ``wgpu.GPUPromise`` returned by ``buffer.map_async``."""

    def __init__(self, buffer):
        self._buffer = buffer
        self._callbacks = []
        self._done = False
        self.sync_waits = 0

    def then(self, callback, error_callback=None):
        self._callbacks.append(callback)
        return self

    def complete(self):
        """Simulate the GPU map completing (used by the async tests)."""
        if self._done:
            return
        self._done = True
        self._buffer._mark_mapped()
        callbacks = self._callbacks
        self._callbacks = []
        for callback in callbacks:
            callback(None)

    def sync_wait(self):
        self.sync_waits += 1
        if not self._done:
            self.complete()
        return None


class FakeBuffer:
    """A copy-buffer with a writable backing store and map state tracking."""

    def __init__(self, size, usage=0, events=None):
        self.size = int(size)
        self.usage = usage
        self.events = events
        self.map_state = "unmapped"
        self._data = bytearray(self.size)
        self._mapped_offset = 0
        self._mapped_size = None
        self.released = False
        self.map_calls = 0
        self.unmap_calls = 0
        self.promises = []

    def map_async(self, mode, offset=0, size=None):
        self.map_calls += 1
        self.map_state = "pending"
        self._mapped_offset = int(offset)
        self._mapped_size = None if size is None else int(size)
        promise = FakeMapPromise(self)
        self.promises.append(promise)
        return promise

    def _mark_mapped(self):
        self.map_state = "mapped"

    def read_mapped(self, buffer_offset=None, size=None, *, copy=True):
        # wgpu-py returns a readonly memoryview on the mapped range when
        # copy=False; numpy can wrap that directly.
        offset = self._mapped_offset if buffer_offset is None else int(buffer_offset)
        if size is None:
            end = (
                self.size
                if self._mapped_size is None
                else self._mapped_offset + self._mapped_size
            )
        else:
            end = offset + int(size)
        return memoryview(self._data)[offset:end].toreadonly()

    def unmap(self):
        if self.map_state != "mapped":
            raise RuntimeError("Can only unmap a buffer if its currently mapped.")
        self.map_state = "unmapped"
        self.unmap_calls += 1

    def _release(self):
        self.released = True
        if self.events is not None:
            self.events.append(("release-buffer", self))


class FakeTexture:
    """A texture with a numpy pixel payload and release tracking."""

    def __init__(self, size, fmt="rgba8unorm", pixels=None, events=None):
        self.size = tuple(size)  # (width, height, depth)
        self.format = fmt
        self._pixels = pixels
        self.events = events
        self.released = False

    def _release(self):
        self.released = True
        if self.events is not None:
            self.events.append(("release-texture", self))


class FakeCommandBuffer:
    def __init__(self, copies):
        self.copies = copies


class FakeCommandEncoder:
    def __init__(self, device):
        self._device = device
        self.copies = []

    def copy_texture_to_buffer(self, source, destination, size):
        self.copies.append(
            {
                "source": source,
                "destination": dict(destination),
                "size": tuple(size),
            }
        )
        # Perform the copy ourselves, emulating wgpu's row padding: each row
        # occupies ``bytes_per_row`` bytes (256-aligned), while only the first
        # ``width * bytes_per_pixel`` bytes contain image pixels. The buffer
        # may be larger than the copied region due to allocation rounding.
        texture = source["texture"]
        buffer = destination["buffer"]
        bytes_per_row = int(destination["bytes_per_row"])
        rows_per_image = int(destination["rows_per_image"])
        width = int(size[0])
        copy_nbytes = rows_per_image * bytes_per_row
        target = np.frombuffer(buffer._data, dtype=np.uint8)[:copy_nbytes].reshape(
            rows_per_image, bytes_per_row
        )
        src = texture._pixels
        for y in range(rows_per_image):
            target[y, : width * 4] = src[y, :width].reshape(-1)

    def finish(self):
        return FakeCommandBuffer(self.copies)


class FakeQueue:
    def __init__(self, device):
        self._device = device

    def submit(self, command_buffers):
        self._device.submissions += len(command_buffers)


class FakeDevice:
    def __init__(self):
        self.buffers = []
        self.textures = []
        self.encoders = []
        self.events = []
        self.submissions = 0
        self.queue = FakeQueue(self)

    def create_buffer(self, label="", size=0, usage=0):
        buffer = FakeBuffer(size, usage, self.events)
        self.buffers.append(buffer)
        self.events.append(("create-buffer", buffer))
        return buffer

    def create_texture(
        self, label="", size=(1, 1, 1), format="rgba8unorm", usage=0, view_formats=()
    ):
        texture = FakeTexture(size, format, pixels=None, events=self.events)
        self.textures.append(texture)
        self.events.append(("create-texture", texture))
        return texture

    def create_command_encoder(self):
        encoder = FakeCommandEncoder(self)
        self.encoders.append(encoder)
        return encoder


# %% Helpers


def make_pixels(width, height):
    """Deterministic RGBA uint8 image with gradients and a checker-ish channel."""
    x = np.linspace(0, 255, width, dtype=np.float32).astype(np.uint8)
    y = np.linspace(0, 255, height, dtype=np.float32).astype(np.uint8)
    pixels = np.zeros((height, width, 4), dtype=np.uint8)
    pixels[:, :, 0] = x[None, :]
    pixels[:, :, 1] = y[:, None]
    pixels[:, :, 2] = (
        x[None, :].astype(np.uint16) + y[:, None].astype(np.uint16)
    ) % 256
    pixels[:, :, 3] = 255
    return pixels


def size_info(width, height):
    return {
        "physical_size": (width, height),
        "native_pixel_ratio": 1.0,
        "pixel_ratio": 1.0,
        "logical_size": (float(width), float(height)),
    }


def make_context(device=None, encoding=None, size=(64, 48)):
    """Build a WgpuContextToBitmap without running its wgpu-capability init."""
    device = device or FakeDevice()
    if encoding is None:
        encoding = {"codec": "array"}
    present_info = {
        "method": "bitmap",
        "formats": ["rgba-u8"],
        "encoding": encoding,
    }
    # Bypass WgpuContext.__new__'s subclass-dispatch (which needs present_info)
    # and the real __init__ (which probes the wgpu library); we set up only the
    # attributes that the download/resize/close paths touch.
    ctx = object.__new__(WgpuContextToBitmap)
    BaseContext.__init__(ctx, present_info)
    # Attributes normally set by WgpuContextToBitmap.__init__/_get_capabilities.
    ctx._capabilities = {
        "formats": ["rgba8unorm"],
        "view_formats": ["rgba8unorm"],
        "alpha_modes": ["opaque"],
    }
    ctx._context_texture_usage = 0
    ctx._context_buffer_usage = 0
    ctx._texture = None
    ctx._downloader = None
    ctx._config = {
        "device": device,
        "format": "rgba8unorm",
        "usage": 0,
        "view_formats": [],
    }
    ctx._rc_set_size_dict(size_info(*size))
    return ctx


def make_texture(device, width, height, pixels=None):
    texture = FakeTexture(
        (width, height, 1),
        fmt="rgba8unorm",
        pixels=pixels if pixels is not None else make_pixels(width, height),
        events=device.events,
    )
    return texture


def sync_frame(downloader, texture, encoding):
    return downloader.do_sync_download(texture, encoding)


def decode_image(data):
    """Decode encoded bytes to an array when PIL is available."""
    if not HAS_PIL:
        return None
    return np.asarray(PILImage.open(io.BytesIO(data)))


# %% array encoding / stride handling


def test_array_default_returns_compact_contiguous_array():
    device = FakeDevice()
    downloader = ImageDownloader(device, 0)
    pixels = make_pixels(64, 48)
    texture = make_texture(device, 64, 48, pixels)

    result = sync_frame(downloader, texture, {"codec": "array"})

    assert result["method"] == "bitmap"
    assert result["encoding"] == "array"
    assert result["format"] == "rgba-u8"
    data = result["data"]
    assert isinstance(data, np.ndarray)
    assert data.shape == (48, 64, 4)
    assert data.dtype == np.uint8
    assert data.flags.contiguous
    assert data.strides == (256, 4, 1)  # 64 pixels * 4 bytes, no padding
    assert np.all(data == pixels)
    # The mapping was released and the returned data owns its memory.
    assert downloader._buffer.map_state == "unmapped"
    assert downloader._buffer.unmap_calls == 1


def test_array_keep256stride_returns_aligned_view():
    device = FakeDevice()
    downloader = ImageDownloader(device, 0)
    # Width 50: plain row is 200 bytes, padded to a 256-byte stride.
    width, height = 50, 50
    pixels = make_pixels(width, height)
    texture = make_texture(device, width, height, pixels)

    result = sync_frame(downloader, texture, {"codec": "array", "keep256stride": True})

    assert result["encoding"] == "array"
    data = result["data"]
    assert data.shape == (height, width, 4)
    assert not data.flags.contiguous  # a strided view, not a compact copy
    assert data.strides == (256, 4, 1)  # rows keep 256-byte alignment
    assert data.base is not None  # view on the copied full padded buffer
    assert np.all(data == pixels)

    # The returned view is a copy that outlives the mapped buffer: mutating the
    # fake buffer backing store after unmap must not affect the result.
    buffer = downloader._buffer
    assert buffer.map_state == "unmapped"
    buffer._data[:] = b"\xff" * len(buffer._data)
    assert np.all(data == pixels)


def test_array_keep256stride_false_returns_compact_array():
    device = FakeDevice()
    downloader = ImageDownloader(device, 0)
    width, height = 50, 50  # same padded geometry as above
    pixels = make_pixels(width, height)
    texture = make_texture(device, width, height, pixels)

    result = sync_frame(downloader, texture, {"codec": "array", "keep256stride": False})

    data = result["data"]
    assert data.shape == (height, width, 4)
    assert data.flags.contiguous
    assert data.strides == (200, 4, 1)  # compact: 50 * 4 bytes per row
    assert np.all(data == pixels)


# %% runtime encoding switching through the live present_info dict


def test_encoding_switch_is_immediate_and_leaves_no_old_format():
    device = FakeDevice()
    encoding = {"codec": "array"}
    ctx = make_context(device, encoding=encoding, size=(64, 48))
    ctx._downloader = ImageDownloader(device, 0)
    pixels = make_pixels(64, 48)
    ctx._texture = make_texture(device, 64, 48, pixels)

    # The context holds the exact encoding dict from present_info, by reference.
    assert ctx._encoding_params is encoding
    assert ctx._present_info["encoding"] is encoding

    # Frame 1: array.
    result = ctx._rc_present(force_sync=True)
    assert result["method"] == "bitmap"
    assert result["encoding"] == "array"
    assert isinstance(result["data"], np.ndarray)
    assert np.all(result["data"] == pixels)
    array_data = result["data"]

    # Canvas updates the dict in place; the very next frame is PNG.
    encoding["codec"] = "png"
    result = ctx._rc_present(force_sync=True)
    assert result["encoding"] == "png"
    assert isinstance(result["data"], bytes)
    assert result["data"].startswith(b"\x89PNG\r\n\x1a\n")
    png_decoded = decode_image(result["data"])
    if png_decoded is not None:
        assert png_decoded.shape == (48, 64, 4)
        assert np.all(png_decoded == pixels)

    # Switch to JPEG at runtime (partial update keeps/overrides fields).
    if CAN_JPEG:
        encoding.update(codec="jpeg", quality=85)
        result = ctx._rc_present(force_sync=True)
        assert result["encoding"] == "jpeg"
        assert isinstance(result["data"], bytes)
        assert result["data"][:2] == b"\xff\xd8"
        jpeg_decoded = decode_image(result["data"])
        if jpeg_decoded is not None:
            assert jpeg_decoded.shape[:2] == (48, 64)

    # Switch back to array: the next frame must be an exact array again, with
    # no encoded bytes or stale format attached.
    encoding.update(codec="array", keep256stride=False)
    result = ctx._rc_present(force_sync=True)
    assert result["encoding"] == "array"
    assert isinstance(result["data"], np.ndarray)
    assert not isinstance(result["data"], bytes)
    assert np.all(result["data"] == pixels)
    assert result["data"] is not array_data  # fresh copy per frame

    # The same buffer was reused across all same-size frames.
    assert len(device.buffers) == 1


# %% illegal / failing encoding -> fail result and recovery


def test_unknown_codec_returns_fail_and_next_frame_recovers():
    device = FakeDevice()
    encoding = {"codec": "bogus"}
    ctx = make_context(device, encoding=encoding, size=(64, 48))
    downloader = ImageDownloader(device, 0)
    ctx._downloader = downloader
    pixels = make_pixels(64, 48)
    ctx._texture = make_texture(device, 64, 48, pixels)

    result = ctx._rc_present(force_sync=True)
    assert result["method"] == "fail"
    assert "Unknown bitmap present encoding" in result["message"]

    # The failed frame released the mapping; the downloader is not stuck.
    buffer = downloader._buffer
    assert buffer is not None
    assert buffer.map_state == "unmapped"
    assert buffer.unmap_calls == 1

    # The canvas-side dict is corrected in place; the next frame works and the
    # buffer is reused rather than recreated.
    encoding["codec"] = "array"
    result = ctx._rc_present(force_sync=True)
    assert result["method"] == "bitmap"
    assert result["encoding"] == "array"
    assert np.all(result["data"] == pixels)
    assert downloader._buffer is buffer
    assert len(device.buffers) == 1
    assert buffer.map_state == "unmapped"


def test_invalid_png_params_and_encoder_crash_return_fail_and_recover(monkeypatch):
    device = FakeDevice()
    encoding = {"codec": "png", "level": 99}  # zlib rejects levels outside 0..9
    ctx = make_context(device, encoding=encoding, size=(32, 32))
    downloader = ImageDownloader(device, 0)
    ctx._downloader = downloader
    pixels = make_pixels(32, 32)
    ctx._texture = make_texture(device, 32, 32, pixels)

    result = ctx._rc_present(force_sync=True)
    assert result["method"] == "fail"
    assert result["message"]
    assert downloader._buffer.map_state == "unmapped"

    # Fix the parameters -> valid PNG frame.
    encoding["level"] = 6
    result = ctx._rc_present(force_sync=True)
    assert result["method"] == "bitmap"
    assert result["encoding"] == "png"
    assert result["data"].startswith(b"\x89PNG")
    assert downloader._buffer.map_state == "unmapped"

    # A raising encoder (e.g. simplejpeg missing/broken or a crash) is also
    # turned into a fail result rather than escaping the present call.
    def broken_jpeg(array, quality=None, subsampling=None):
        raise RuntimeError("simulated jpeg encoder crash")

    monkeypatch.setattr("rendercanvas.contexts.wgpucontext.encode_jpeg", broken_jpeg)
    encoding.update(codec="jpeg", quality=80)
    result = ctx._rc_present(force_sync=True)
    assert result["method"] == "fail"
    assert "simulated jpeg encoder crash" in result["message"]
    assert downloader._buffer.map_state == "unmapped"

    # After restoring the encoder, frames work again.
    monkeypatch.undo()
    encoding.update(codec="array", keep256stride=False)
    result = ctx._rc_present(force_sync=True)
    assert result["method"] == "bitmap"
    assert np.all(result["data"] == pixels)


def test_async_failure_delivers_fail_to_callback_and_recovers():
    device = FakeDevice()
    downloader = ImageDownloader(device, 0)
    pixels = make_pixels(32, 32)
    texture = make_texture(device, 32, 32, pixels)

    action = downloader.initiate_download(texture, {"codec": "bogus"})
    delivered = []
    action.then(delivered.append)

    # The GPU map completes; the action resolves itself and delivers the fail.
    downloader._awaitable.complete()

    assert len(delivered) == 1
    result = delivered[0]
    assert result["method"] == "fail"
    assert "Unknown bitmap present encoding" in result["message"]
    assert downloader._buffer.map_state == "unmapped"

    # A subsequent async frame with a good codec resolves with the bitmap.
    texture2 = make_texture(device, 32, 32, make_pixels(32, 32))
    action2 = downloader.initiate_download(texture2, {"codec": "array"})
    delivered2 = []
    action2.then(delivered2.append)
    downloader._awaitable.complete()

    assert len(delivered2) == 1
    good = delivered2[0]
    assert good["method"] == "bitmap"
    assert good["encoding"] == "array"
    assert np.all(good["data"] == texture2._pixels)
    assert downloader._buffer.map_state == "unmapped"


def test_async_encoding_switch_delivers_each_requested_format():
    device = FakeDevice()
    downloader = ImageDownloader(device, 0)
    pixels = make_pixels(40, 30)
    texture = make_texture(device, 40, 30, pixels)
    encoding = {"codec": "array"}

    action = downloader.initiate_download(texture, encoding)
    results = []
    action.then(results.append)
    downloader._awaitable.complete()
    assert results[0]["encoding"] == "array"
    assert isinstance(results[0]["data"], np.ndarray)

    encoding["codec"] = "png"
    action = downloader.initiate_download(texture, encoding)
    results = []
    action.then(results.append)
    downloader._awaitable.complete()
    assert results[0]["encoding"] == "png"
    assert results[0]["data"].startswith(b"\x89PNG")


# %% resize: texture release/recreate and buffer reuse policy


def test_resize_releases_old_texture_before_creating_new():
    device = FakeDevice()
    ctx = make_context(device, size=(64, 48))

    texture1 = ctx._get_current_texture()
    assert ctx._texture is texture1
    assert device.textures == [texture1]

    # Same size -> the texture is returned as-is (no recreation).
    assert ctx._get_current_texture() is texture1
    assert len(device.textures) == 1

    # Resize to a different size: old texture is released first, then a new
    # one is created.
    ctx._rc_set_size_dict(size_info(64, 50))
    texture2 = ctx._get_current_texture()

    assert texture2 is not texture1
    assert texture1.released is True
    assert texture2.size == (64, 50, 1)
    assert ctx._texture is texture2
    assert len(device.textures) == 2
    assert device.events.index(("release-texture", texture1)) < device.events.index(
        ("create-texture", texture2)
    )

    ctx._rc_close()


def test_present_after_resize_copies_from_new_texture_at_new_size():
    device = FakeDevice()
    ctx = make_context(device, encoding={"codec": "array"}, size=(64, 48))
    ctx._downloader = ImageDownloader(device, 0)

    texture = ctx._get_current_texture()
    texture._pixels = make_pixels(64, 48)
    result = ctx._rc_present(force_sync=True)
    assert result["data"].shape == (48, 64, 4)

    # Resize to 50x50 (rows get 256-byte padding).
    ctx._rc_set_size_dict(size_info(50, 50))
    new_texture = ctx._get_current_texture()
    new_pixels = make_pixels(50, 50)
    new_texture._pixels = new_pixels

    result = ctx._rc_present(force_sync=True)
    assert result["method"] == "bitmap"
    assert result["data"].shape == (50, 50, 4)
    assert np.all(result["data"] == new_pixels)

    # The submitted copy targeted the new texture with the new row count.
    last_encoder = device.encoders[-1]
    copy = last_encoder.copies[-1]
    assert copy["source"]["texture"] is new_texture
    assert copy["destination"]["rows_per_image"] == 50
    assert copy["destination"]["bytes_per_row"] == 256
    assert copy["size"] == (50, 50, 1)

    ctx._rc_close()


def test_buffer_reused_for_small_size_fluctuations():
    device = FakeDevice()
    downloader = ImageDownloader(device, 0)
    encoding = {"codec": "array"}

    t1 = make_texture(device, 640, 480, make_pixels(640, 480))
    r1 = sync_frame(downloader, t1, encoding)
    assert r1["method"] == "bitmap"
    buffer = downloader._buffer
    assert len(device.buffers) == 1

    # Slight height change: same 256-aligned row stride, required size stays
    # well within the buffer's reuse band.
    t2 = make_texture(device, 640, 470, make_pixels(640, 470))
    r2 = sync_frame(downloader, t2, encoding)
    assert r2["data"].shape == (470, 640, 4)
    assert downloader._buffer is buffer
    assert len(device.buffers) == 1

    # Slight width change that keeps the same aligned row stride (639 and 640
    # both yield a 2560-byte padded row for RGBA8).
    t3 = make_texture(device, 639, 480, make_pixels(639, 480))
    r3 = sync_frame(downloader, t3, encoding)
    assert r3["data"].shape == (480, 639, 4)
    assert downloader._buffer is buffer
    assert len(device.buffers) == 1
    assert buffer.map_state == "unmapped"


def test_buffer_rebuilt_immediately_when_size_shrinks_more_than_half():
    device = FakeDevice()
    downloader = ImageDownloader(device, 0)

    big = make_texture(device, 640, 480, make_pixels(640, 480))
    sync_frame(downloader, big, {"codec": "array"})
    big_buffer = downloader._buffer

    small = make_texture(device, 50, 50, make_pixels(50, 50))
    result = sync_frame(downloader, small, {"codec": "array"})

    assert result["method"] == "bitmap"
    assert result["data"].shape == (50, 50, 4)
    # New requirement (12800 bytes) is far below half of the big buffer
    # (1228800 bytes): a new compact buffer is allocated and the old one
    # released.
    assert downloader._buffer is not big_buffer
    assert big_buffer.released is True
    assert len(device.buffers) == 2
    assert downloader._buffer.size == 16384  # 12800 rounded to 4096


def test_buffer_growth_rebuilds_when_required_size_exceeds_buffer():
    device = FakeDevice()
    downloader = ImageDownloader(device, 0)
    small = make_texture(device, 50, 50, make_pixels(50, 50))
    sync_frame(downloader, small, {"codec": "array"})
    small_buffer = downloader._buffer  # 16384 bytes

    big = make_texture(device, 640, 480, make_pixels(640, 480))  # needs 1228800
    sync_frame(downloader, big, {"codec": "array"})

    assert downloader._buffer is not small_buffer
    assert small_buffer.released is True
    assert downloader._buffer.size >= 1_228_800


def test_buffer_persistent_oversize_rebuilds_after_threshold_and_resets():
    device = FakeDevice()
    downloader = ImageDownloader(device, 0)
    old = FakeBuffer(100_000)
    downloader._buffer = old

    # 70_000 bytes is in the oversized band (half < need < 0.85 * size).
    downloader._ensure_buffer_size(70_000)
    assert downloader._buffer is old
    assert downloader._oversized_since is not None

    # Still under the rebuild threshold -> reuse.
    downloader._oversized_since = time.perf_counter() - 1.0
    downloader._ensure_buffer_size(70_000)
    assert downloader._buffer is old
    assert device.buffers == []

    # Persistently oversized for longer than the threshold -> compact rebuild.
    downloader._oversized_since = time.perf_counter() - 6.0
    downloader._ensure_buffer_size(70_000)
    assert downloader._buffer is not old
    assert old.released is True
    assert len(device.buffers) == 1
    assert downloader._buffer.size == 73_728  # 70000 rounded up to 4096

    # A well-fitting requirement clears the oversized timer.
    downloader2 = ImageDownloader(FakeDevice(), 0)
    buffer0 = FakeBuffer(100_000)
    downloader2._buffer = buffer0
    downloader2._ensure_buffer_size(70_000)
    assert downloader2._oversized_since is not None
    downloader2._ensure_buffer_size(90_000)  # 90000 >= 0.85 * 100000
    assert downloader2._oversized_since is None
    assert downloader2._buffer is buffer0

    # A drastic shrink rebuilds immediately regardless of the timer.
    downloader3 = ImageDownloader(FakeDevice(), 0)
    huge = FakeBuffer(1_000_000)
    downloader3._buffer = huge
    downloader3._ensure_buffer_size(400_000)  # < 0.5 * 1_000_000
    assert downloader3._buffer is not huge
    assert huge.released is True


# %% close / cleanup


def test_close_cancels_pending_download_unmaps_and_releases():
    device = FakeDevice()
    ctx = make_context(device, encoding={"codec": "png"}, size=(50, 50))
    downloader = ImageDownloader(device, 0)
    ctx._downloader = downloader
    texture = make_texture(device, 50, 50, make_pixels(50, 50))
    ctx._texture = texture

    action = downloader.initiate_download(texture, {"codec": "png"})
    delivered = []
    action.then(delivered.append)

    buffer = downloader._buffer
    assert buffer.map_state == "pending"
    assert downloader._awaitable is buffer.promises[-1]

    ctx._rc_close()

    # The cancelled action must not deliver a result to its callbacks.
    assert delivered == []
    # The pending map was completed, the buffer unmapped and released.
    assert buffer.map_state == "unmapped"
    assert buffer.unmap_calls == 1
    assert buffer.released is True
    # The texture was released and context state cleared.
    assert texture.released is True
    assert ctx._texture is None
    assert ctx._downloader is None

    # Repeated close is a no-op that never raises; present after close skips.
    ctx._rc_close()
    ctx._rc_close()
    assert ctx._rc_present(force_sync=True) == {"method": "skip"}
    downloader.close()  # already closed through the context


def test_close_after_completed_frame_releases_buffer_and_texture():
    device = FakeDevice()
    ctx = make_context(device, encoding={"codec": "png"}, size=(50, 50))
    downloader = ImageDownloader(device, 0)
    ctx._downloader = downloader
    texture = make_texture(device, 50, 50, make_pixels(50, 50))
    ctx._texture = texture

    result = ctx._rc_present(force_sync=True)
    assert result["method"] == "bitmap"
    assert result["encoding"] == "png"
    buffer = downloader._buffer
    assert buffer.map_state == "unmapped"

    ctx._rc_close()
    assert buffer.released is True
    assert texture.released is True
    assert ctx._texture is None
    assert ctx._downloader is None

    # Idempotent.
    ctx._rc_close()


def test_downloader_close_is_idempotent_without_downloads():
    downloader = ImageDownloader(FakeDevice(), 0)
    downloader.close()
    downloader.close()  # must not raise


if __name__ == "__main__":
    import sys

    sys.exit(pytest.main([__file__, "-v"]))
