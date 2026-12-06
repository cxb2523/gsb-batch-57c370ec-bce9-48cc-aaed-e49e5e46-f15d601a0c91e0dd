import {describe, it} from '../mocha-support.js';
import {createContext, createContext2} from '../webgl.js';
import {MemInfoTracker} from './test-utils.js';
import {assertEqual} from '../assert.js';

// Checks `memory.texture` matches the sum of the sizes reported by
// `getResourcesInfo(WebGLTexture)` and that both match `expectedSize`.
function checkTextureResources(tracker, expectedSize, numTextures = 1) {
  const {ext} = tracker;
  const {memory} = ext.getMemoryInfo();
  const textures = ext.getResourcesInfo(WebGLTexture);
  assertEqual(textures.length, numTextures, 'number of textures');
  const totalSize = textures.reduce((sum, tex) => sum + tex.size, 0);
  assertEqual(totalSize, memory.texture, 'sum of texture sizes matches memory.texture');
  assertEqual(totalSize, expectedSize, 'sum of texture sizes');
  return textures;
}

describe('tex-image tests', () => {

  it('test texImage2D', () => {
    const {gl} = createContext();
    const tracker = new MemInfoTracker(gl, 'texture');

    const tex1 = gl.createTexture();
    tracker.addObjects(1);

    gl.bindTexture(gl.TEXTURE_2D, tex1);
    gl.texImage2D(gl.TEXTURE_2D, 1, gl.RGBA, 16, 8, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const mip1Size = 16 * 8 * 4;
    tracker.addMemory(mip1Size);

    const mip0Size = 32 * 16 * 4;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 32, 16, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    tracker.addMemory(mip0Size);

    gl.generateMipmap(gl.TEXTURE_2D);
    const texSize = 4 * (
      32 * 16 +   // level0
      16 *  8 +   // level1
       8 *  4 +   // level2
       4 *  2 +   // level3
       2 *  1 +   // level4
       1 *  1);   // level5
    tracker.addMemory(texSize - mip0Size - mip1Size);

    gl.deleteTexture(tex1);
    tracker.deleteObjectAndMemory(texSize);
  });

  it('test texImage2D cube map', () => {
    const {gl} = createContext();
    const tracker = new MemInfoTracker(gl, 'texture');

    const tex1 = gl.createTexture();
    tracker.addObjects(1);

    gl.bindTexture(gl.TEXTURE_CUBE_MAP, tex1);

    const faces = [
      gl.TEXTURE_CUBE_MAP_POSITIVE_X,
      gl.TEXTURE_CUBE_MAP_NEGATIVE_X,
      gl.TEXTURE_CUBE_MAP_POSITIVE_Y,
      gl.TEXTURE_CUBE_MAP_NEGATIVE_Y,
      gl.TEXTURE_CUBE_MAP_POSITIVE_Z,
      gl.TEXTURE_CUBE_MAP_NEGATIVE_Z,
    ];

    const mip0Size = 32 * 32 * 4;
    for (const face of faces) {
      gl.texImage2D(face, 0, gl.RGBA, 32, 32, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      tracker.addMemory(mip0Size);
    }
    const level0Size = mip0Size * 6;

    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    const faceSize = 4 * (
      32 * 32 +   // level0
      16 * 16 +   // level1
       8 *  8 +   // level2
       4 *  4 +   // level3
       2 *  2 +   // level4
       1 *  1);   // level5
    tracker.addMemory(faceSize * 6 - level0Size);

    gl.deleteTexture(tex1);
    tracker.deleteObjectAndMemory(faceSize * 6);
  });

  it('test compressedTexImage2D', () => {
    const {gl} = createContext();
    const ext = gl.getExtension('WEBGL_compressed_texture_s3tc');
    if (!ext) {
      return;
    }
    const tracker = new MemInfoTracker(gl, 'texture');

    const tex1 = gl.createTexture();
    tracker.addObjects(1);

    gl.bindTexture(gl.TEXTURE_2D, tex1);
    const mip0Size = (12 / 4) * (12 / 4) * 8;
    gl.compressedTexImage2D(gl.TEXTURE_2D, 0, ext.COMPRESSED_RGB_S3TC_DXT1_EXT, 12, 12, 0, new Uint8Array(mip0Size));
    tracker.addMemory(mip0Size);

    gl.deleteTexture(tex1);
    tracker.deleteObjectAndMemory(mip0Size);
  });

  /*
  it('test compressedTexImage3D', () => {
    const {gl} = createContext2();
    const ext = gl.getExtension('WEBGL_compressed_texture_s3tc');
    if (!ext) {
      return;
    }
    const tracker = new MemInfoTracker(gl, 'texture');

    const tex1 = gl.createTexture();
    tracker.addObjects(1);

    gl.bindTexture(gl.TEXTURE_3D, tex1);
    const mip0Size = (12 / 4) * (12 / 4) * 8 * 6;
    gl.compressedTexImage3D(gl.TEXTURE_3D, 0, ext.COMPRESSED_RGB_S3TC_DXT1_EXT, 12, 12, 6, 0, new Uint8Array(mip0Size));
    tracker.addMemory(mip0Size);

    gl.deleteTexture(tex1);
    tracker.deleteObjectAndMemory(mip0Size);
  });
  */

  it('test OES_texture_float', () => {
    const {gl} = createContext();
    const ext = gl.getExtension('OES_texture_float');
    if (!ext) {
      return;
    }
    const tracker = new MemInfoTracker(gl, 'texture');

    const tex1 = gl.createTexture();
    tracker.addObjects(1);

    gl.bindTexture(gl.TEXTURE_2D, tex1);
    gl.texImage2D(gl.TEXTURE_2D, 1, gl.RGBA, 16, 8, 0, gl.RGBA, gl.FLOAT, null);
    const mip1Size = 16 * 8 * 16;
    tracker.addMemory(mip1Size);

    const mip0Size = 32 * 16 * 16;
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 32, 16, 0, gl.RGBA, gl.FLOAT, null);
    tracker.addMemory(mip0Size);

    gl.deleteTexture(tex1);
    tracker.deleteObjectAndMemory(mip1Size + mip0Size);
  });

  it('test texImage3D', () => {
    const {gl} = createContext2();
    if (!gl) {
      return;
    }
    const tracker = new MemInfoTracker(gl, 'texture');

    const tex1 = gl.createTexture();
    tracker.addObjects(1);

    gl.bindTexture(gl.TEXTURE_3D, tex1);
    gl.texImage3D(gl.TEXTURE_3D, 1, gl.RGBA, 10, 20, 5, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const mip1Size = 10 * 20 * 5 * 4;
    tracker.addMemory(mip1Size);

    const mip0Size = 30 * 15 * 6 * 4;
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA, 30, 15, 6, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    tracker.addMemory(mip0Size);

    gl.generateMipmap(gl.TEXTURE_3D);
    const texSize = 4 * (
      30 * 15 * 6 +  // level0
      15 *  8 * 3 +  // level1
       8 *  4 * 2 +  // level2
       4 *  2 * 1 +  // level3
       2 *  1 * 1 +  // level4
       1 *  1 * 1);  // level5
    tracker.addMemory(texSize - mip0Size - mip1Size);

    gl.deleteTexture(tex1);
    tracker.deleteObjectAndMemory(texSize);
  });

  it('test texStorage2D', () => {
    const {gl} = createContext2();
    if (!gl) {
      return;
    }
    const tracker = new MemInfoTracker(gl, 'texture');

    const tex1 = gl.createTexture();
    tracker.addObjects(1);

    gl.bindTexture(gl.TEXTURE_2D, tex1);
    gl.texStorage2D(gl.TEXTURE_2D, 4, gl.RGB16I, 10, 20);
    const size = 6 * (
      10 * 20 +  // level0
       5 * 10 +  // level1
       3 *  5 +  // level2
       2 *  3    // level3
      );
    tracker.addMemory(size);

    gl.deleteTexture(tex1);
    tracker.deleteObjectAndMemory(size);
  });

  it('test texStorage3D', () => {
    const {gl} = createContext2();
    if (!gl) {
      return;
    }
    const tracker = new MemInfoTracker(gl, 'texture');

    const tex1 = gl.createTexture();
    tracker.addObjects(1);

    gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex1);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 4, gl.RGB16I, 10, 20, 6);
    const size = 6 * (
      10 * 20 * 6 +  // level0
       5 * 10 * 6 +  // level1
       3 *  5 * 6 +  // level2
       2 *  3 * 6    // level3
      );
    tracker.addMemory(size);

    gl.deleteTexture(tex1);
    tracker.deleteObjectAndMemory(size);
  });

  it('test copyTexImage2D', () => {
    const {gl} = createContext();
    const tracker = new MemInfoTracker(gl, 'texture');

    const tex1 = gl.createTexture();
    tracker.addObjects(1);

    gl.bindTexture(gl.TEXTURE_2D, tex1);
    gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 0, 0, 15, 25, 0);
    const mip0Size = 15 * 25 * 4;
    tracker.addMemory(mip0Size);

    gl.deleteTexture(tex1);
    tracker.deleteObjectAndMemory(mip0Size);
  });

  it('test TEXTURE_BASE_LEVEL, TEXTURE_MAX_LEVEL', () => {
    const {gl} = createContext2();
    if (!gl) {
      return;
    }
    const tracker = new MemInfoTracker(gl, 'texture');

    const tex1 = gl.createTexture();
    tracker.addObjects(1);

    gl.bindTexture(gl.TEXTURE_2D, tex1);
    gl.texImage2D(gl.TEXTURE_2D, 1, gl.RGBA, 16, 8, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const mip1Size = 16 * 8 * 4;
    tracker.addMemory(mip1Size);

    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 3);
    gl.generateMipmap(gl.TEXTURE_2D);

    const texSize = 4 * (
      16 * 8 +    // level1
       8 * 4 +    // level2
       4 * 2);    // level3
    tracker.addMemory(texSize - mip1Size);

    gl.deleteTexture(tex1);
    tracker.deleteObjectAndMemory(texSize);
  });

  it('test texStorage2D + generateMipmap (immutable)', () => {
    const {gl, ext} = createContext2();
    if (!gl) {
      return;
    }
    const tracker = new MemInfoTracker(gl, 'texture');

    const tex1 = gl.createTexture();
    tracker.addObjects(1);

    gl.bindTexture(gl.TEXTURE_2D, tex1);
    gl.texStorage2D(gl.TEXTURE_2D, 3, gl.RGBA8, 32, 16);
    const size = 4 * (
      32 * 16 +  // level0
      16 *  8 +  // level1
       8 *  4    // level2
    );
    tracker.addMemory(size);
    checkTextureResources(tracker, size);

    // `generateMipmap` on an immutable texture must not create levels
    // beyond the ones allocated by `texStorage2D`.
    gl.generateMipmap(gl.TEXTURE_2D);
    tracker.addMemory(0);
    checkTextureResources(tracker, size);

    gl.deleteTexture(tex1);
    tracker.deleteObjectAndMemory(size);
    assertEqual(ext.getMemoryInfo().memory.texture, 0, 'memory.texture after delete');
    assertEqual(ext.getResourcesInfo(WebGLTexture).length, 0, 'textures after delete');
  });

  it('test texStorage2D cube map + generateMipmap (immutable)', () => {
    const {gl, ext} = createContext2();
    if (!gl) {
      return;
    }
    const tracker = new MemInfoTracker(gl, 'texture');

    const tex1 = gl.createTexture();
    tracker.addObjects(1);

    gl.bindTexture(gl.TEXTURE_CUBE_MAP, tex1);
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 3, gl.RGBA8, 16, 16);
    const faceSize = 4 * (
      16 * 16 +  // level0
       8 *  8 +  // level1
       4 *  4    // level2
    );
    const size = faceSize * 6;
    tracker.addMemory(size);
    checkTextureResources(tracker, size);

    // All 6 faces of all 3 levels exist, generateMipmap must not add more.
    gl.generateMipmap(gl.TEXTURE_CUBE_MAP);
    tracker.addMemory(0);
    checkTextureResources(tracker, size);

    gl.deleteTexture(tex1);
    tracker.deleteObjectAndMemory(size);
    assertEqual(ext.getMemoryInfo().memory.texture, 0, 'memory.texture after delete');
  });

  it('test texStorage3D TEXTURE_2D_ARRAY + generateMipmap depth does not halve', () => {
    const {gl, ext} = createContext2();
    if (!gl) {
      return;
    }
    const tracker = new MemInfoTracker(gl, 'texture');

    const tex1 = gl.createTexture();
    tracker.addObjects(1);

    gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex1);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 3, gl.RGBA8, 16, 16, 6);
    const size = 4 * (
      16 * 16 * 6 +  // level0
       8 *  8 * 6 +  // level1
       4 *  4 * 6    // level2
    );
    tracker.addMemory(size);
    checkTextureResources(tracker, size);

    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    tracker.addMemory(0);
    checkTextureResources(tracker, size);

    gl.deleteTexture(tex1);
    tracker.deleteObjectAndMemory(size);
    assertEqual(ext.getMemoryInfo().memory.texture, 0, 'memory.texture after delete');
  });

  it('test texStorage3D TEXTURE_3D + generateMipmap (immutable)', () => {
    const {gl, ext} = createContext2();
    if (!gl) {
      return;
    }
    const tracker = new MemInfoTracker(gl, 'texture');

    const tex1 = gl.createTexture();
    tracker.addObjects(1);

    gl.bindTexture(gl.TEXTURE_3D, tex1);
    gl.texStorage3D(gl.TEXTURE_3D, 3, gl.RGBA8, 16, 16, 8);
    const size = 4 * (
      16 * 16 * 8 +  // level0
       8 *  8 * 4 +  // level1
       4 *  4 * 2    // level2
    );
    tracker.addMemory(size);
    checkTextureResources(tracker, size);

    gl.generateMipmap(gl.TEXTURE_3D);
    tracker.addMemory(0);
    checkTextureResources(tracker, size);

    gl.deleteTexture(tex1);
    tracker.deleteObjectAndMemory(size);
    assertEqual(ext.getMemoryInfo().memory.texture, 0, 'memory.texture after delete');
  });

  it('test texStorage2D then texImage2D overwrites a single level', () => {
    const {gl, ext} = createContext2();
    if (!gl) {
      return;
    }
    const tracker = new MemInfoTracker(gl, 'texture');

    const tex1 = gl.createTexture();
    tracker.addObjects(1);

    gl.bindTexture(gl.TEXTURE_2D, tex1);
    gl.texStorage2D(gl.TEXTURE_2D, 3, gl.RGBA8, 32, 16);
    const storageSize = 4 * (
      32 * 16 +  // level0 512 pixels
      16 *  8 +  // level1 128 pixels
       8 *  4    // level2  32 pixels
    );
    tracker.addMemory(storageSize);

    // Overwrite level 1 with a smaller image. Only that level's size
    // changes; levels 0 and 2 must not be counted twice or dropped.
    gl.texImage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 8, 8, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const overwrittenSize = 4 * (
      32 * 16 +  // level0 (unchanged)
       8 *  8 +  // level1 (overwritten)
       8 *  4    // level2 (unchanged)
    );
    tracker.addMemory(overwrittenSize - storageSize);
    const textures = checkTextureResources(tracker, overwrittenSize);
    // `getResourcesInfo` must expose the overwritten level's size, not
    // the original `texStorage` size.
    assertEqual(textures[0].size, overwrittenSize, 'texture size');

    gl.deleteTexture(tex1);
    tracker.deleteObjectAndMemory(overwrittenSize);
    assertEqual(ext.getMemoryInfo().memory.texture, 0, 'memory.texture after delete');
  });

  it('test texStorage2D + TEXTURE_BASE_LEVEL/TEXTURE_MAX_LEVEL', () => {
    const {gl, ext} = createContext2();
    if (!gl) {
      return;
    }
    const tracker = new MemInfoTracker(gl, 'texture');

    const tex1 = gl.createTexture();
    tracker.addObjects(1);

    gl.bindTexture(gl.TEXTURE_2D, tex1);
    gl.texStorage2D(gl.TEXTURE_2D, 6, gl.RGBA8, 32, 16);
    // An immutable texture owns *all* levels allocated by texStorage even
    // if only a subset is used for sampling.
    const size = 4 * (
      32 * 16 +
      16 *  8 +
       8 *  4 +
       4 *  2 +
       2 *  1 +
       1 *  1);
    tracker.addMemory(size);

    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_BASE_LEVEL, 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 3);
    // generateMipmap regenerates levels 2..3 only; those were already
    // allocated by texStorage so memory must not change.
    gl.generateMipmap(gl.TEXTURE_2D);
    tracker.addMemory(0);
    checkTextureResources(tracker, size);

    gl.deleteTexture(tex1);
    tracker.deleteObjectAndMemory(size);
    assertEqual(ext.getMemoryInfo().memory.texture, 0, 'memory.texture after delete');
  });

  it('test generateMipmap honors TEXTURE_MAX_LEVEL of 0 (mutable)', () => {
    const {gl, ext} = createContext2();
    if (!gl) {
      return;
    }
    const tracker = new MemInfoTracker(gl, 'texture');

    const tex1 = gl.createTexture();
    tracker.addObjects(1);

    gl.bindTexture(gl.TEXTURE_2D, tex1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 32, 16, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texImage2D(gl.TEXTURE_2D, 1, gl.RGBA, 16, 8, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const size = 4 * (
      32 * 16 +  // level0
      16 *  8    // level1
    );
    tracker.addMemory(size);

    // 0 is a valid TEXTURE_MAX_LEVEL. generateMipmap must only generate
    // levels up to it (here: none).
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 0);
    gl.generateMipmap(gl.TEXTURE_2D);
    tracker.addMemory(0);
    checkTextureResources(tracker, size);

    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 1);
    gl.generateMipmap(gl.TEXTURE_2D);
    tracker.addMemory(0);
    checkTextureResources(tracker, size);

    gl.deleteTexture(tex1);
    tracker.deleteObjectAndMemory(size);
    assertEqual(ext.getMemoryInfo().memory.texture, 0, 'memory.texture after delete');
  });

  it('test deleteTexture zeroes memory after combinations', () => {
    const {gl, ext} = createContext2();
    if (!gl) {
      return;
    }
    const tracker = new MemInfoTracker(gl, 'texture');

    const tex1 = gl.createTexture();
    const tex2 = gl.createTexture();
    tracker.addObjects(2);

    gl.bindTexture(gl.TEXTURE_2D, tex1);
    gl.texStorage2D(gl.TEXTURE_2D, 3, gl.RGBA8, 32, 16);
    const tex1Size = 4 * (32 * 16 + 16 * 8 + 8 * 4);
    tracker.addMemory(tex1Size);

    gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex2);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 2, gl.RGBA8, 16, 16, 4);
    const tex2Size = 4 * (16 * 16 * 4 + 8 * 8 * 4);
    tracker.addMemory(tex2Size);

    checkTextureResources(tracker, tex1Size + tex2Size, 2);

    gl.deleteTexture(tex1);
    tracker.deleteObjectAndMemory(tex1Size);
    checkTextureResources(tracker, tex2Size, 1);

    gl.deleteTexture(tex2);
    tracker.deleteObjectAndMemory(tex2Size);
    assertEqual(ext.getMemoryInfo().memory.texture, 0, 'memory.texture after deleting all textures');
    assertEqual(ext.getResourcesInfo(WebGLTexture).length, 0, 'textures after deleting all textures');
  });

  it('test texStorage3D then texImage3D overwrites a single level', () => {
    const {gl, ext} = createContext2();
    if (!gl) {
      return;
    }
    const tracker = new MemInfoTracker(gl, 'texture');

    const tex1 = gl.createTexture();
    tracker.addObjects(1);

    gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex1);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 3, gl.RGBA8, 16, 16, 6);
    const storageSize = 4 * (
      16 * 16 * 6 +  // level0
       8 *  8 * 6 +  // level1
       4 *  4 * 6    // level2
    );
    tracker.addMemory(storageSize);

    // Overwrite level 2: depth (slices) must not be halved for 2D arrays.
    gl.texImage3D(gl.TEXTURE_2D_ARRAY, 2, gl.RGBA8, 2, 2, 6, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const overwrittenSize = 4 * (
      16 * 16 * 6 +  // level0 (unchanged)
       8 *  8 * 6 +  // level1 (unchanged)
       2 *  2 * 6    // level2 (overwritten)
    );
    tracker.addMemory(overwrittenSize - storageSize);
    const textures = checkTextureResources(tracker, overwrittenSize);
    assertEqual(textures[0].size, overwrittenSize, 'texture size');

    gl.deleteTexture(tex1);
    tracker.deleteObjectAndMemory(overwrittenSize);
    assertEqual(ext.getMemoryInfo().memory.texture, 0, 'memory.texture after delete');
  });

  it('test texStorage2D cube map then texImage2D overwrites one face level', () => {
    const {gl, ext} = createContext2();
    if (!gl) {
      return;
    }
    const tracker = new MemInfoTracker(gl, 'texture');

    const tex1 = gl.createTexture();
    tracker.addObjects(1);

    gl.bindTexture(gl.TEXTURE_CUBE_MAP, tex1);
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 2, gl.RGBA8, 16, 16);
    const faceSize = 4 * (
      16 * 16 +  // level0
       8 *  8    // level1
    );
    const storageSize = faceSize * 6;
    tracker.addMemory(storageSize);

    // Overwrite level 1 of a single face. The other 5 faces and level 0
    // must be untouched.
    gl.texImage2D(gl.TEXTURE_CUBE_MAP_NEGATIVE_Z, 1, gl.RGBA8, 4, 4, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const overwrittenSize = storageSize - 4 * 8 * 8 + 4 * 4 * 4;
    tracker.addMemory(overwrittenSize - storageSize);
    checkTextureResources(tracker, overwrittenSize);

    gl.deleteTexture(tex1);
    tracker.deleteObjectAndMemory(overwrittenSize);
    assertEqual(ext.getMemoryInfo().memory.texture, 0, 'memory.texture after delete');
  });

  it('test activeTexture', () => {
    const {gl} = createContext();
    const tracker = new MemInfoTracker(gl, 'texture');

    const tex1 = gl.createTexture();
    const tex2 = gl.createTexture();
    tracker.addObjects(2);

    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, tex1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 16, 8, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const tex1Size = 16 * 8 * 4;
    tracker.addMemory(tex1Size);

    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, tex2);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 32, 8, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const tex2Size = 32 * 8 * 4;
    tracker.addMemory(tex2Size);

    gl.activeTexture(gl.TEXTURE5);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 8, 8, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const newTex1Size = 8 * 8 * 4;
    tracker.addMemory(newTex1Size - tex1Size);

    gl.activeTexture(gl.TEXTURE7);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 8, 4, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const newTex2Size = 8 * 4 * 4;
    tracker.addMemory(newTex2Size - tex2Size);

    gl.deleteTexture(tex1);
    tracker.deleteObjectAndMemory(newTex1Size);
    gl.deleteTexture(tex2);
    tracker.deleteObjectAndMemory(newTex2Size);
  });


});