import { createHyperSelect, type Preset } from 'hyperselect'

// Two signature presets with disjoint colors so residue from the outgoing preset is
// detectable even when particles overlap the incoming surface.
const oldPreset: Preset = {
  name: 'multi-old-magenta',
  pad: [8, 8, 8],
  tint: [1, 0, 1],
  selection: { dark: 'color:transparent', light: 'color:transparent' },
  surface: /* glsl */ `
vec4 surface(float t, float age, float fade, float seed, float cover) {
  vec2 d = abs(local) - halfSize;
  float inside = step(max(d.x, d.y), 0.0);
  float shimmer = 0.85 + 0.15 * sin(t * 6.0 + seed * 30.0);
  float a = inside * fade * shimmer;
  return vec4(1.0 * a, 0.0, 1.0 * a, a);
}`,
  sprite: /* glsl */ `
vec4 sprite(vec2 p, float life, float alpha, float seed, float kind, float t) {
  float circle = step(length(p), 0.9);
  float twinkle = 0.6 + 0.4 * sin(t * 10.0 + seed * 40.0);
  float a = circle * alpha * twinkle;
  return vec4(0.05 * a, 1.0 * a, 0.25 * a, a);
}`,
  behavior: () => ({
    emit(line, { pool }) {
      const i = pool.spawn(line.id)
      if (i < 0) return
      pool.x[i] = line.x + Math.random() * line.w
      pool.y[i] = line.y + line.h * 0.5
      pool.vx[i] = (Math.random() - 0.5) * 14
      pool.vy[i] = -46 - Math.random() * 26
      pool.size[i] = 9 + Math.random() * 7
      pool.life[i] = 1.1 + Math.random() * 0.5
      pool.alpha[i] = 1
    },
    update(i, { pool, dt }) {
      pool.move(i, dt)
      pool.vy[i] += 18 * dt
      return pool.age[i] < pool.life[i]
    },
  }),
}

const newPreset: Preset = {
  name: 'multi-new-cyan',
  pad: [10, 10, 10],
  tint: [0, 0.85, 1],
  selection: { dark: 'color:transparent', light: 'color:transparent' },
  surface: /* glsl */ `
vec4 surface(float t, float age, float fade, float seed, float cover) {
  vec2 d = abs(local) - halfSize;
  float inside = step(max(d.x, d.y), 0.0);
  float pulse = 0.8 + 0.2 * sin(t * 4.0 + seed * 20.0);
  float a = inside * fade * pulse;
  return vec4(0.0 * a, 0.85 * a, 1.0 * a, a);
}`,
  sprite: /* glsl */ `
vec4 sprite(vec2 p, float life, float alpha, float seed, float kind, float t) {
  float circle = step(length(p), 0.85);
  float flicker = 0.65 + 0.35 * sin(t * 12.0 + seed * 50.0);
  float a = circle * alpha * flicker;
  return vec4(1.0 * a, 0.55 * a, 0.05 * a, a);
}`,
  behavior: () => ({
    emit(line, { pool }) {
      const i = pool.spawn(line.id)
      if (i < 0) return
      pool.x[i] = line.x + Math.random() * line.w
      pool.y[i] = line.y + line.h * 0.5
      pool.vx[i] = (Math.random() - 0.5) * 20
      pool.vy[i] = -60 - Math.random() * 30
      pool.size[i] = 10 + Math.random() * 8
      pool.life[i] = 1.2 + Math.random() * 0.6
      pool.alpha[i] = 1
    },
    update(i, { pool, dt }) {
      pool.move(i, dt)
      pool.vy[i] += 14 * dt
      return pool.age[i] < pool.life[i]
    },
  }),
}

// Record the atlas->copy drawImage calls so the spec can verify each copy canvas is an
// exact copy of its atlas slot (the multi-region invariant).
const drawRecords: Array<{ target: HTMLCanvasElement; source: HTMLCanvasElement; sx: number; sy: number; sw: number; sh: number }> = []
const originalDrawImage = CanvasRenderingContext2D.prototype.drawImage
CanvasRenderingContext2D.prototype.drawImage = function (
  this: CanvasRenderingContext2D,
  source: CanvasImageSource,
  ...args: unknown[]
): void {
  if (source instanceof HTMLCanvasElement && args.length === 8 && this.canvas && this.canvas !== source) {
    const [sx, sy, sw, sh] = args as number[]
    drawRecords.push({ target: this.canvas, source, sx, sy, sw, sh })
  }
  ;(originalDrawImage as (...callArgs: unknown[]) => void).call(this, source, ...args)
}

const hs = createHyperSelect({ preset: oldPreset, theme: 'dark' })

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

function textNode(selector: string): Text {
  const el = document.querySelector<HTMLElement>(selector)!
  return [...el.childNodes].find((node) => node.nodeType === Node.TEXT_NODE && (node as Text).data.trim().length > 10) as Text
}

function crossSelect(): number {
  const start = textNode('#a1')
  const end = textNode('#b1')
  const selection = getSelection()!
  selection.removeAllRanges()
  selection.setBaseAndExtent(start, 14, end, end.data.length - 6)
  return selection.rangeCount
}

function singleSelect(): number {
  const selection = getSelection()!
  selection.removeAllRanges()
  const range = document.createRange()
  range.selectNodeContents(document.querySelector('#a1')!)
  selection.addRange(range)
  return selection.rangeCount
}

type ColorStats = { magenta: number; green: number; cyan: number; orange: number; opaque: number }

function readPixels(canvas: HTMLCanvasElement): ImageData {
  // Read through a willReadFrequently probe so repeated readbacks never warn on the
  // engine-owned 2D context (which is created without that attribute).
  const probe = document.createElement('canvas')
  probe.width = canvas.width
  probe.height = canvas.height
  const context = probe.getContext('2d', { willReadFrequently: true })!
  context.drawImage(canvas, 0, 0)
  return context.getImageData(0, 0, probe.width, probe.height)
}

function colorStats(canvas: HTMLCanvasElement): ColorStats {
  const image = readPixels(canvas)
  const stats: ColorStats = { magenta: 0, green: 0, cyan: 0, orange: 0, opaque: 0 }
  const d = image.data
  for (let o = 0; o < d.length; o += 4) {
    const r = d[o]!
    const g = d[o + 1]!
    const b = d[o + 2]!
    const a = d[o + 3]!
    if (a < 60) continue
    stats.opaque++
    if (r > 180 && b > 180 && g < 100) stats.magenta++
    else if (g > 190 && r < 100 && b < 130) stats.green++
    else if (g > 170 && b > 190 && r < 100) stats.cyan++
    else if (r > 200 && g > 100 && g < 200 && b < 100) stats.orange++
  }
  return stats
}

interface LayerReport {
  host: string
  webgl: boolean
  drawn: boolean
  display: string
  rect: { x: number; y: number; width: number; height: number }
  canvas: { width: number; height: number }
  stats: ColorStats
}

function layerReports(): LayerReport[] {
  return [...(hs as unknown as { layers: Map<HTMLElement, { element: HTMLElement; own: HTMLCanvasElement; drawn: boolean }> }).layers].map(
    ([host, layer]) => {
      const rect = layer.element.getBoundingClientRect()
      const canvas = layer.element.querySelector('canvas')!
      return {
        host: host.id || host.tagName.toLowerCase(),
        webgl: canvas === (hs as unknown as { canvas: HTMLCanvasElement }).canvas,
        drawn: layer.drawn,
        display: getComputedStyle(layer.element).display,
        rect: { x: rect.x, y: rect.y, width: rect.width, height: rect.height },
        canvas: { width: canvas.width, height: canvas.height },
        stats: colorStats(canvas),
      }
    },
  )
}

function alignment(): Array<{ host: string; lineCount: number; outside: number }> {
  const selection = getSelection()!
  const boxes: Record<string, DOMRect[]> = { article: [], sidebar: [] }
  for (let i = 0; i < selection.rangeCount; i++) {
    for (const rect of selection.getRangeAt(i).getClientRects()) {
      if (rect.width < 1 || rect.height < 1) continue
      const cx = rect.left + rect.width / 2
      const cy = rect.top + rect.height / 2
      for (const id of ['article', 'sidebar']) {
        const host = document.getElementById(id)!
        const r = host.getBoundingClientRect()
        if (cx >= r.left - 2 && cx <= r.right + 2 && cy >= r.top - 2 && cy <= r.bottom + 2) boxes[id].push(rect)
      }
    }
  }
  return [...(hs as unknown as { layers: Map<HTMLElement, { element: HTMLElement }> }).layers].map(([host, layer]) => {
    const id = host.id || host.tagName.toLowerCase()
    const r = layer.element.getBoundingClientRect()
    const outside = (boxes[id] ?? []).filter(
      (box) => box.left < r.left - 6 || box.right > r.right + 6 || box.top < r.top - 6 || box.bottom > r.bottom + 6,
    ).length
    return { host: id, lineCount: (boxes[id] ?? []).length, outside }
  })
}

function copyPixelCheck(): Array<{ host: string; ok: boolean; mismatchedPixels: number }> {
  const engine = hs as unknown as { layers: Map<HTMLElement, { element: HTMLElement; own: HTMLCanvasElement }> }
  const results = []
  for (const [host, layer] of engine.layers) {
    // The primary layer shows the WebGL atlas directly; only the other layers hold 2D copies.
    if (layer.element.querySelector('canvas') !== layer.own) continue
    const own = layer.own
    const record = [...drawRecords].reverse().find((entry) => entry.target === own)
    if (!record) {
      results.push({ host: host.id, ok: false, mismatchedPixels: -1 })
      continue
    }
    const expected = document.createElement('canvas')
    expected.width = record.sw
    expected.height = record.sh
    const ectx = expected.getContext('2d', { willReadFrequently: true })!
    ectx.drawImage(record.source, record.sx, record.sy, record.sw, record.sh, 0, 0, record.sw, record.sh)
    const actual = readPixels(own)
    const want = ectx.getImageData(0, 0, record.sw, record.sh)
    let mismatched = 0
    for (let i = 0; i < actual.data.length; i++) if (Math.abs(actual.data[i]! - want.data[i]!) > 6) mismatched++
    results.push({ host: host.id, ok: mismatched === 0 && own.width === record.sw && own.height === record.sh, mismatchedPixels: mismatched })
  }
  return results
}

async function loseRestore(): Promise<{ lostDuring: boolean; lostAfter: boolean }> {
  const gl = (hs as unknown as { renderer: { gl: WebGL2RenderingContext } }).renderer.gl
  const ext = gl.getExtension('WEBGL_lose_context')!
  ext.loseContext()
  await wait(400)
  const lostDuring = gl.isContextLost()
  ext.restoreContext()
  await wait(1600)
  return { lostDuring, lostAfter: gl.isContextLost() }
}

function domReport() {
  return {
    hosts: ['article', 'sidebar'].map((id) => {
      const el = document.getElementById(id)!
      return { id, styleAttribute: el.getAttribute('style'), isolation: el.style.isolation, layerDivs: el.querySelectorAll(':scope > div[aria-hidden="true"]').length, canvases: el.querySelectorAll('canvas').length }
    }),
    totalCanvases: document.querySelectorAll('canvas').length,
    rootData: document.documentElement.getAttribute('data-hyperselect'),
    selectedMarked: document.querySelectorAll('[data-hyperselect-selected]').length,
    adoptedSheets: document.adoptedStyleSheets.length,
  }
}

const Multi = {
  crossSelect,
  singleSelect,
  async choose(which: 'old' | 'new') {
    hs.setPreset(which === 'new' ? newPreset : oldPreset)
    await wait(2200)
  },
  loseRestore,
  layerReports,
  alignment,
  copyPixelCheck,
  domReport,
  destroy() {
    hs.destroy()
    return domReport()
  },
}

Object.assign(window, { Multi })
