import assert from "node:assert/strict";
import { Color, PerspectiveCamera, Vector2 } from "three";
import type { NodeMaterial, TextureNode } from "three/webgpu";
import { uniform } from "three/tsl";
import { test } from "vitest";
import GTVBAONode, { type GTVBAOOptions } from "../src/GTVBAONode.js";

type MipNode = { value: { image: { width: number; height: number } } };
type MipTexture = MipNode["value"] & { addEventListener(type: "dispose", listener: () => void): void };
type Material = NodeMaterial & { version: number };

type Internals = {
  _aoRenderTarget: { height: number; texture: unknown; width: number };
  _debugRenderTarget: { height: number; texture: unknown; width: number };
  _depthPrefilter: { compute(renderer: unknown): void };
  _material: Material;
  _materials: Map<string, Material>;
  _upsampleEnabled: { value: number };
  _fragmentContext: object | null;
  getDepthMipNodes(): MipNode[];
  updateBefore(frame: unknown): void;
  dispose(): void;
};

const CANVAS = { width: 320, height: 180 };

function createNode(options: GTVBAOOptions = {}) {
  return new GTVBAONode(uniform(1) as never, null, new PerspectiveCamera(), options);
}

// A renderer stub that exercises updateBefore() up to the compute dispatch and
// records what was drawn where, without a GPU.
function createFakeRenderer(size = CANVAS) {
  let renderTarget: unknown = null;
  let drawingBuffer = { ...size };
  const drawCalls: { name: string; target: unknown }[] = [];
  return {
    autoClear: true,
    outputColorSpace: "",
    toneMapping: 0,
    toneMappingExposure: 1,
    drawCalls,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    getClearAlpha: () => 1,
    getClearColor: (target = new Color()) => target.set(0),
    getDrawingBufferSize: (target: Vector2) => target.set(drawingBuffer.width, drawingBuffer.height),
    resizeRuntime: (width: number, height: number) => {
      drawingBuffer = { width, height };
    },
    getMRT: () => null,
    getPixelRatio: () => 1,
    getRenderObjectFunction: () => null,
    getRenderTarget: () => renderTarget,
    getScissorTest: () => false,
    compute: () => {},
    render(mesh: { name: string }, _camera: unknown) {
      drawCalls.push({ name: mesh.name, target: renderTarget });
    },
    setClearColor: () => {},
    setMRT: () => {},
    setPixelRatio: () => {},
    setRenderObjectFunction: () => {},
    setRenderTarget(target: unknown) {
      renderTarget = target;
    },
    setScissorTest: () => {},
  };
}

function runFrame(node: GTVBAONode, renderer: ReturnType<typeof createFakeRenderer>, frameId = 0) {
  (node as unknown as Internals).updateBefore({ frameId, renderer });
}

function internals(node: GTVBAONode) {
  return node as unknown as Internals;
}

function mipSizes(node: GTVBAONode) {
  return internals(node).getDepthMipNodes().map(({ value }) => [value.image.width, value.image.height]);
}

function targetSizes(node: GTVBAONode) {
  const { _aoRenderTarget: ao, _debugRenderTarget: debug } = internals(node);
  return {
    ao: [ao.width, ao.height],
    debug: [debug.width, debug.height],
  };
}

function publishedTexture(node: GTVBAONode) {
  return (node.getTextureNode() as unknown as TextureNode).value;
}

function isUpsampleEnabled(node: GTVBAONode) {
  return internals(node)._upsampleEnabled.value > 0.5;
}

const placeholderSizes = [[1, 1], [1, 1], [1, 1], [1, 1], [1, 1]];

// The invariants a consumer relies on after any runtime change: one active
// target at the AO size, the inactive one shrunk, a MIP chain matching the
// active resolution (or placeholders when off), a matching upsample gate, and
// the published texture being the active target's.
function assertConsistent(node: GTVBAONode, canvas = CANVAS) {
  const target = targetSizes(node);
  const active = node.debugMode.value > 0 ? target.debug : target.ao;
  const inactive = node.debugMode.value > 0 ? target.ao : target.debug;
  assert.deepEqual(inactive, [1, 1], `inactive target at ${JSON.stringify(target)}`);

  const aoWidth = Math.max(1, Math.round(canvas.width * node.resolutionScale));
  const aoHeight = Math.max(1, Math.round(canvas.height * node.resolutionScale));
  assert.deepEqual(active, [aoWidth, aoHeight]);

  if (node.useDepthMips.value) {
    assert.deepEqual(mipSizes(node), [
      [aoWidth, aoHeight],
      [Math.ceil(aoWidth / 2), Math.ceil(aoHeight / 2)],
      [Math.ceil(aoWidth / 4), Math.ceil(aoHeight / 4)],
      [Math.ceil(aoWidth / 8), Math.ceil(aoHeight / 8)],
      [Math.ceil(aoWidth / 16), Math.ceil(aoHeight / 16)],
    ]);
  } else {
    assert.deepEqual(mipSizes(node), placeholderSizes);
  }

  assert.equal(isUpsampleEnabled(node), node.resolutionScale < 1 && node.useDepthMips.value);
  const activeTarget = node.debugMode.value > 0 ? internals(node)._debugRenderTarget : internals(node)._aoRenderTarget;
  assert.equal(publishedTexture(node), activeTarget.texture);
}

test("debug view changes resize the active target and re-enter at the current AO size", () => {
  const node = createNode({ resolutionScale: 0.5 });
  const fake = createFakeRenderer();
  const sizes = () => targetSizes(node);

  runFrame(node, fake, 0);
  assert.deepEqual(sizes(), { ao: [160, 90], debug: [1, 1] });

  // Entering a debug view must build the debug target at the current size, not
  // reuse the 1x1 placeholder, and publish its texture to consumers.
  node.debugMode.value = 2;
  assert.deepEqual(sizes(), { ao: [1, 1], debug: [160, 90] });
  assert.equal(publishedTexture(node), internals(node)._debugRenderTarget.texture);

  // Leaving debug brings the AO target back at full size and shrinks debug.
  node.debugMode.value = 0;
  assert.deepEqual(sizes(), { ao: [160, 90], debug: [1, 1] });
  assert.equal(publishedTexture(node), internals(node)._aoRenderTarget.texture);

  // Raw AO (mode 1) also enables debug without changing the shader variant.
  node.debugMode.value = 1;
  assert.deepEqual(sizes(), { ao: [1, 1], debug: [160, 90] });
  assert.equal(publishedTexture(node), internals(node)._debugRenderTarget.texture);

  // The quad pass renders into whichever target is active.
  runFrame(node, fake, 1);
  const activeDraw = fake.drawCalls.at(-1);
  assert.equal(activeDraw?.name, "GTVBAO.Debug");
  assert.equal(activeDraw?.target, internals(node)._debugRenderTarget);

  node.dispose();
});

test("a resolution scale change resizes targets and depth MIPs in place without rebuilding the material", () => {
  const node = createNode();
  const fake = createFakeRenderer();
  // Simulate a live pipeline so variant-driven material selection is active.
  internals(node)._fragmentContext = {};
  (node as unknown as { _refreshMaterialFragmentNode(): void })._refreshMaterialFragmentNode();
  const material = internals(node)._material;
  const materialVersion = material.version;

  runFrame(node, fake, 0);
  assert.deepEqual(targetSizes(node).ao, [320, 180]);
  assert.deepEqual(mipSizes(node), [[320, 180], [160, 90], [80, 45], [40, 23], [20, 12]]);

  node.resolutionScale = 0.5;
  assert.deepEqual(targetSizes(node).ao, [160, 90]);
  assert.deepEqual(mipSizes(node), [[160, 90], [80, 45], [40, 23], [20, 12], [10, 6]]);

  node.resolutionScale = 0.25;
  assert.deepEqual(targetSizes(node).ao, [80, 45]);
  assert.deepEqual(mipSizes(node), [[80, 45], [40, 23], [20, 12], [10, 6], [5, 3]]);

  // Same canvas, bigger scale: back to the full-resolution targets.
  node.resolutionScale = 1;
  assert.deepEqual(targetSizes(node).ao, [320, 180]);
  assert.deepEqual(mipSizes(node), [[320, 180], [160, 90], [80, 45], [40, 23], [20, 12]]);

  // A scale change is a uniform change: the shader variant is untouched.
  assert.equal(internals(node)._material, material);
  assert.equal(material.version, materialVersion);

  node.dispose();
});

test("switching useDepthMips releases and rebuilds the MIP chain at the current resolution", () => {
  const node = createNode({ resolutionScale: 0.5 });
  const fake = createFakeRenderer();

  runFrame(node, fake, 0);
  const allocated = internals(node).getDepthMipNodes().map(({ value }) => value);
  const disposed = new Set<MipTexture>();
  for (const texture of allocated as unknown as MipTexture[]) {
    texture.addEventListener("dispose", () => disposed.add(texture));
  }

  node.useDepthMips.value = false;
  assert.deepEqual(mipSizes(node), placeholderSizes);
  assert.equal(disposed.size, allocated.length);
  assert.equal(isUpsampleEnabled(node), false);

  // Turning them back on with an unchanged canvas must reallocate at the
  // current AO resolution, not leave the 1x1 placeholders bound until the next
  // frame. The variant notification alone resynchronizes the chain.
  node.useDepthMips.value = true;
  assert.deepEqual(mipSizes(node), [[160, 90], [80, 45], [40, 23], [20, 12], [10, 6]]);
  assert.equal(isUpsampleEnabled(node), true);

  node.dispose();
});

test("the upsample gate follows resolution, depth MIPs and the opt-out at any time", () => {
  const node = createNode();
  const fake = createFakeRenderer();

  runFrame(node, fake, 0);
  assert.equal(isUpsampleEnabled(node), false);

  node.resolutionScale = 0.5;
  assert.equal(isUpsampleEnabled(node), true);

  node.useDepthMips.value = false;
  assert.equal(isUpsampleEnabled(node), false);

  node.useDepthMips.value = true;
  assert.equal(isUpsampleEnabled(node), true);

  node.useDepthAwareUpsample = false;
  // useDepthAwareUpsample is a plain flag; the next frame refreshes the gate.
  runFrame(node, fake, 1);
  assert.equal(isUpsampleEnabled(node), false);

  node.useDepthAwareUpsample = true;
  runFrame(node, fake, 2);
  assert.equal(isUpsampleEnabled(node), true);

  node.resolutionScale = 1;
  assert.equal(isUpsampleEnabled(node), false);

  // A disabled gate must fall back to a plain sample: the upsample node reads
  // this uniform, so its stale value would be the bug being fixed.
  runFrame(node, fake, 3);
  assert.equal(isUpsampleEnabled(node), false);

  node.dispose();
});

test("switching back to an earlier variant reuses its cached material and still notifies consumers", () => {
  const node = createNode();
  const fake = createFakeRenderer();
  internals(node)._fragmentContext = {};
  (node as unknown as { _refreshMaterialFragmentNode(): void })._refreshMaterialFragmentNode();

  const base = internals(node)._material;
  const baseVersion = base.version;
  let notifications = 0;
  node.setVariantChangeCallback(() => {
    notifications += 1;
  });

  node.useDepthMips.value = false;
  const noMips = internals(node)._material;
  assert.notEqual(noMips, base);
  assert.equal(notifications, 1);

  node.useDepthMips.value = true;
  assert.equal(internals(node)._material, base);
  assert.equal(base.version, baseVersion);
  assert.equal(notifications, 2);

  // The callback still fires even though the material was reused, because the
  // consumer's pipeline reads it and must rebuild against the new variant.
  node.debugMode.value = 3;
  const bitCount = internals(node)._material;
  assert.notEqual(bitCount, base);
  node.debugMode.value = 0;
  assert.equal(internals(node)._material, base);
  assert.equal(notifications, 4);
  // The cache holds the base variant, the no-mips variant and the bit-count
  // variant; returning to base reused its entry instead of adding another.
  assert.equal(internals(node)._materials.size, 3);

  node.dispose();
});

test("dispose releases targets, the depth prefilter and every cached material, and is idempotent", () => {
  const node = createNode({ resolutionScale: 0.5 });
  const fake = createFakeRenderer();
  internals(node)._fragmentContext = {};
  (node as unknown as { _refreshMaterialFragmentNode(): void })._refreshMaterialFragmentNode();
  runFrame(node, fake, 0);

  // Build a second variant so the cache holds two live materials.
  node.stepCount.value = 12;
  const materials = new Set<Material>(internals(node)._materials.values());
  materials.add(internals(node)._material);
  const disposedMaterials = new Set<Material>();
  for (const material of materials) {
    material.addEventListener("dispose", () => disposedMaterials.add(material));
  }

  const { _aoRenderTarget: ao, _debugRenderTarget: debug } = internals(node);
  let targetDisposals = 0;
  (ao as unknown as { addEventListener(type: "dispose", listener: () => void): void }).addEventListener("dispose", () => {
    targetDisposals += 1;
  });
  (debug as unknown as { addEventListener(type: "dispose", listener: () => void): void }).addEventListener("dispose", () => {
    targetDisposals += 1;
  });
  const mipTextures = internals(node).getDepthMipNodes().map(({ value }) => value) as unknown as MipTexture[];
  const disposedMips = new Set<MipTexture>();
  for (const texture of mipTextures) texture.addEventListener("dispose", () => disposedMips.add(texture));

  node.dispose();

  assert.deepEqual(disposedMaterials, materials);
  assert.equal(targetDisposals, 2);
  assert.equal(disposedMips.size, mipTextures.length);
  assert.equal(internals(node)._materials.size, 0);

  // A second call must not throw or dispose anything a second time.
  assert.doesNotThrow(() => node.dispose());
  assert.equal(targetDisposals, 2);
  assert.equal(disposedMips.size, mipTextures.length);
  assert.deepEqual(disposedMaterials, materials);
});

test("canvas size changes resize the active target and MIP chain, including in a debug view", () => {
  const node = createNode({ resolutionScale: 0.5 });
  const fake = createFakeRenderer();

  runFrame(node, fake, 0);
  assert.deepEqual(targetSizes(node), { ao: [160, 90], debug: [1, 1] });

  fake.resizeRuntime(640, 360);
  runFrame(node, fake, 1);
  assert.deepEqual(targetSizes(node), { ao: [320, 180], debug: [1, 1] });
  assert.deepEqual(mipSizes(node), [[320, 180], [160, 90], [80, 45], [40, 23], [20, 12]]);

  // The resize must also reach the debug target while it is the active one.
  node.debugMode.value = 4;
  assert.deepEqual(targetSizes(node), { ao: [1, 1], debug: [320, 180] });
  fake.resizeRuntime(200, 100);
  runFrame(node, fake, 2);
  assert.deepEqual(targetSizes(node), { ao: [1, 1], debug: [100, 50] });
  assert.deepEqual(mipSizes(node), [[100, 50], [50, 25], [25, 13], [13, 7], [7, 4]]);

  node.dispose();
});

test("a full switching sequence leaves targets, MIPs, gate and material consistent", () => {
  const node = createNode({ resolutionScale: 1 });
  const fake = createFakeRenderer();
  internals(node)._fragmentContext = {};
  (node as unknown as { _refreshMaterialFragmentNode(): void })._refreshMaterialFragmentNode();

  // Variant keys that select a shader: only debug and depth MIPs move here,
  // and raw AO shares variant 0 with the normal view (kind 1 folds to 0).
  const materialForVariant = new Map<string, Material>();
  const recordVariant = () => {
    const variantKey = `${node.useDepthMips.value ? "mips" : "no-mips"}|${node.debugMode.value > 1 ? node.debugMode.value : 0}`;
    const material = internals(node)._material;
    const previous = materialForVariant.get(variantKey);
    if (previous === undefined) materialForVariant.set(variantKey, material);
    else assert.equal(material, previous, `returning to variant ${variantKey} reuses its material`);
  };
  recordVariant();
  const base = internals(node)._material;
  // Establish the canvas size once; runtime changes below happen between frames.
  runFrame(node, fake, 0);
  assertConsistent(node);

  const sequence: Array<() => void> = [
    () => { node.resolutionScale = 0.5; },
    () => { node.debugMode.value = 3; },
    () => { node.useDepthMips.value = false; },
    () => { node.resolutionScale = 0.25; },
    () => { node.debugMode.value = 0; },
    () => { node.useDepthMips.value = true; },
    () => { node.resolutionScale = 1; },
    () => { node.debugMode.value = 1; },
    () => { node.debugMode.value = 4; },
    () => { node.resolutionScale = 0.5; },
    () => { node.debugMode.value = 0; },
    () => { node.resolutionScale = 1; },
  ];
  for (const step of sequence) {
    step();
    // Check the state right after the change, before the next frame runs: a
    // consumer rebuilding between frames must not see stale targets or a stale
    // MIP chain. Then confirm a frame leaves it unchanged.
    recordVariant();
    assertConsistent(node);
    runFrame(node, fake, 1);
    assertConsistent(node);
  }

  // The sequence ends back on the base variant; that entry is still the first one.
  assert.equal(internals(node)._material, base);
  assert.equal(materialForVariant.get("mips|0"), base);
  assert.equal(internals(node)._materials.size, materialForVariant.size);

  node.dispose();
});
