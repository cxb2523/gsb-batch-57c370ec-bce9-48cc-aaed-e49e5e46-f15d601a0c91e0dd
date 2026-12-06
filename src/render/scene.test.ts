import { describe, expect, it, vi } from 'vitest'

import type { RenderOptions } from './scene'

import { createCamera } from '../core/camera'
import { Scene } from '../core/scene'
import { GlyphAtlas } from './glyphAtlas'
import { renderScene } from './scene'
import { DEFAULT_THEME } from './theme'

const WIDTH = 120
const HEIGHT = 120

function bytes(ctx: CanvasRenderingContext2D) {
  return Array.from(ctx.getImageData(0, 0, WIDTH, HEIGHT).data)
}

/** Counts the drawing calls a frame makes, as drawBudget.test.ts does. */
function counting(ctx: CanvasRenderingContext2D) {
  const counts = { drawImage: 0, fillRect: 0 }

  const proxy = new Proxy(ctx, {
    get(target, prop) {
      const value = Reflect.get(target, prop, target)

      if (typeof value !== 'function') return value

      return (...args: unknown[]) => {
        if (prop === 'drawImage') counts.drawImage++
        if (prop === 'fillRect') counts.fillRect++

        return (value as (...a: unknown[]) => unknown).apply(target, args)
      }
    },
    set(target, prop, value) {
      Reflect.set(target, prop, value, target)

      return true
    },
  })

  return { counts, ctx: proxy }
}

function options(overrides: Partial<RenderOptions> = {}): RenderOptions {
  return {
    atlas: new GlyphAtlas(1, DEFAULT_THEME.fontStack),
    camera: createCamera(),
    height: HEIGHT,
    theme: DEFAULT_THEME,
    width: WIDTH,
    ...overrides,
  }
}

function pixel(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const { data } = ctx.getImageData(x, y, 1, 1)

  return [data[0], data[1], data[2], data[3]]
}

function surface() {
  const canvas = document.createElement('canvas')
  canvas.width = WIDTH
  canvas.height = HEIGHT

  return canvas.getContext('2d')!
}

describe('renderScene', () => {
  it('fills the background across the whole surface', () => {
    const ctx = surface()

    renderScene(ctx, new Scene(), options())

    expect(pixel(ctx, WIDTH - 1, HEIGHT - 1)).toEqual([255, 255, 255, 255])
  })

  it('draws grid lines at the glyph level of detail', () => {
    const ctx = surface()
    const empty = surface()

    renderScene(ctx, new Scene(), options())
    empty.fillStyle = DEFAULT_THEME.backgroundColor
    empty.fillRect(0, 0, WIDTH, HEIGHT)

    // Somewhere on the surface a pixel differs from a plain background fill:
    // that is the grid. The old engine drew it once and then erased pieces
    // of it with every cell fill (defect 3).
    expect(bytes(ctx)).not.toEqual(bytes(empty))
  })

  it('makes a filled cell differ from an empty one', () => {
    const filled = surface()
    const blank = surface()
    const scene = new Scene()
    scene.writeCell(1, 1, '❤️')

    renderScene(filled, scene, options())
    renderScene(blank, new Scene(), options())

    const centre = Math.round(DEFAULT_THEME.baseCellSize * 1.5)

    expect(pixel(filled, centre, centre)).not.toEqual(
      pixel(blank, centre, centre),
    )
  })

  it('leaves no trace of an erased cell after a redraw', () => {
    const ctx = surface()
    const scene = new Scene()

    scene.writeCell(1, 1, '❤️')
    renderScene(ctx, scene, options())

    scene.writeCell(1, 1, undefined)
    renderScene(ctx, scene, options())

    const reference = surface()
    renderScene(reference, new Scene(), options())

    expect(bytes(ctx)).toEqual(bytes(reference))
  })

  it('ignores cells outside the viewport', () => {
    const near = surface()
    const far = surface()
    const withFar = new Scene()

    withFar.writeCell(10_000, 10_000, '❤️')

    renderScene(near, new Scene(), options())
    renderScene(far, withFar, options())

    expect(bytes(far)).toEqual(bytes(near))
  })

  it('draws a cell that is only partly visible at the edge', () => {
    const ctx = surface()
    const blank = surface()
    const scene = new Scene()
    const camera = createCamera()

    // Half a cell scrolled away, so cell (0,0) starts off-screen.
    camera.offsetX = DEFAULT_THEME.baseCellSize / 2
    scene.writeCell(0, 0, '❤️')

    renderScene(ctx, scene, options({ camera }))
    renderScene(blank, new Scene(), options({ camera }))

    expect(bytes(ctx)).not.toEqual(bytes(blank))
  })

  it('switches to average colour below the colour threshold', () => {
    const ctx = surface()
    const scene = new Scene()
    const camera = createCamera()

    scene.writeCell(0, 0, '❤️')
    camera.zoom =
      (DEFAULT_THEME.colorLodThresholdPx - 2) / DEFAULT_THEME.baseCellSize

    renderScene(ctx, scene, options({ camera }))

    const [r, g, b, a] = pixel(ctx, 1, 1)

    expect(a).toBe(255)
    expect(r).toBeGreaterThan(g)
    expect(r).toBeGreaterThan(b)
  })

  it('draws no grid below the colour threshold', () => {
    const ctx = surface()
    const blank = surface()
    const camera = createCamera()

    camera.zoom =
      (DEFAULT_THEME.colorLodThresholdPx - 2) / DEFAULT_THEME.baseCellSize

    renderScene(ctx, new Scene(), options({ camera }))
    blank.fillStyle = DEFAULT_THEME.backgroundColor
    blank.fillRect(0, 0, WIDTH, HEIGHT)

    expect(bytes(ctx)).toEqual(bytes(blank))
  })

  it('still paints filled cells below the block threshold', () => {
    const ctx = surface()
    const scene = new Scene()
    const camera = createCamera()

    for (let x = 0; x < 40; x++) {
      for (let y = 0; y < 40; y++) {
        scene.writeCell(x, y, '❤️')
      }
    }

    camera.zoom =
      (DEFAULT_THEME.blockLodThresholdPx - 1) / DEFAULT_THEME.baseCellSize

    renderScene(ctx, scene, options({ camera }))

    const [r, g, b, a] = pixel(ctx, 1, 1)

    expect(a).toBe(255)
    expect(r).toBeGreaterThan(g)
    expect(r).toBeGreaterThan(b)
  })

  it('draws the same blocks whether it walks the scene or the viewport', () => {
    // Which walk the renderer picks is decided by scene.size against the
    // number of visible cells, so the same visible drawing plus enough
    // off-screen cells takes the other path and must produce the same
    // picture. 3px cells put this below the block threshold.
    const camera = createCamera()
    camera.zoom = 3 / DEFAULT_THEME.baseCellSize

    const visibleCells = (WIDTH / 3) * (HEIGHT / 3)
    const sparse = new Scene()
    const dense = new Scene()

    // Deliberately not starting on a block boundary: a cluster aligned with
    // one would hide a block drawn at its first cell's coordinates instead
    // of at the block's own.
    for (let y = 1; y < 11; y++) {
      for (let x = 1; x < 11; x++) {
        const emoji = (x + y) % 2 === 0 ? '❤️' : '🌊'

        sparse.writeCell(x, y, emoji)
        dense.writeCell(x, y, emoji)
      }
    }

    // Off to the side, so they cost the dense walk without being seen.
    for (let i = 0; i <= visibleCells; i++) {
      dense.writeCell(1000 + i, 1000, '❤️')
    }

    expect(sparse.size).toBeLessThan(visibleCells)
    expect(dense.size).toBeGreaterThan(visibleCells)

    const bySparseWalk = surface()
    const byViewportScan = surface()

    renderScene(bySparseWalk, sparse, options({ camera }))
    renderScene(byViewportScan, dense, options({ camera }))

    expect(bytes(bySparseWalk)).toEqual(bytes(byViewportScan))
  })

  it('draws the same colour cells whether it walks the scene or the viewport', () => {
    // 6px cells: below the colour threshold, above the block one.
    const camera = createCamera()
    camera.zoom = 6 / DEFAULT_THEME.baseCellSize

    const visibleCells = (WIDTH / 6) * (HEIGHT / 6)
    const sparse = new Scene()
    const dense = new Scene()

    for (let y = 1; y < 6; y++) {
      for (let x = 1; x < 6; x++) {
        const emoji = (x + y) % 2 === 0 ? '❤️' : '🌊'

        sparse.writeCell(x, y, emoji)
        dense.writeCell(x, y, emoji)
      }
    }

    for (let i = 0; i <= visibleCells; i++) {
      dense.writeCell(1000 + i, 1000, '❤️')
    }

    expect(sparse.size).toBeLessThan(visibleCells)
    expect(dense.size).toBeGreaterThan(visibleCells)

    const bySparseWalk = surface()
    const byViewportScan = surface()

    renderScene(bySparseWalk, sparse, options({ camera }))
    renderScene(byViewportScan, dense, options({ camera }))

    expect(bytes(bySparseWalk)).toEqual(bytes(byViewportScan))
  })

  it('applies the theme antialiasing flag to the context', () => {
    const ctx = surface()

    ctx.imageSmoothingEnabled = true
    renderScene(
      ctx,
      new Scene(),
      options({ theme: { ...DEFAULT_THEME, antialias: false } }),
    )

    expect(ctx.imageSmoothingEnabled).toBe(false)
  })

  it('survives a zero-sized viewport without throwing', () => {
    const ctx = surface()

    expect(() =>
      renderScene(ctx, new Scene(), options({ height: 0, width: 0 })),
    ).not.toThrow()
  })

  it('draws blocks at their grid position and carries nothing between frames', () => {
    const atlas = new GlyphAtlas(1, DEFAULT_THEME.fontStack)
    const camera = createCamera()

    // 3px cells: below the block threshold, two cells per block.
    camera.zoom = 3 / DEFAULT_THEME.baseCellSize

    const ctx = surface()
    const first = new Scene()

    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        first.writeCell(x, y, '❤️')
      }
    }

    renderScene(ctx, first, options({ atlas, camera }))

    // The next frame draws somewhere else entirely, on the same surface.
    // Its filled block range no longer starts at the buffer origin, which
    // is where a reused buffer shows last frame's pixels — or nothing.
    const second = new Scene()

    for (let y = 10; y < 14; y++) {
      for (let x = 10; x < 14; x++) {
        second.writeCell(x, y, '🌊')
      }
    }

    renderScene(ctx, second, options({ atlas, camera }))

    const [r, g, b] = atlas.averageColorRgb('🌊')

    // Cells 10..13 sit in block columns 5..6, so the blit covers screen
    // pixels 30..42 in both axes — there, not at the buffer origin.
    expect(pixel(ctx, 31, 31)).toEqual([r, g, b, 255])
    // And the first frame's blocks are gone, not left behind.
    expect(pixel(ctx, 1, 1)).toEqual([255, 255, 255, 255])
  })

  it('rebuilds the block buffer when the viewport changes the grid size', () => {
    const atlas = new GlyphAtlas(1, DEFAULT_THEME.fontStack)
    const camera = createCamera()

    camera.zoom = 3 / DEFAULT_THEME.baseCellSize

    const scene = new Scene()

    for (let y = 10; y < 14; y++) {
      for (let x = 10; x < 14; x++) {
        scene.writeCell(x, y, '🌊')
      }
    }

    const ctx = surface()

    // A small viewport sizes the block grid one way, the full one another;
    // the second frame must not reuse a buffer shaped for the first.
    renderScene(ctx, scene, options({ atlas, camera, height: 60, width: 60 }))
    renderScene(ctx, scene, options({ atlas, camera }))

    const reference = surface()

    renderScene(reference, scene, options({ atlas, camera }))

    expect(bytes(ctx)).toEqual(bytes(reference))
  })
})

describe('level of detail at the thresholds', () => {
  it('draws a glyph at exactly the colour threshold', () => {
    const theme = {
      ...DEFAULT_THEME,
      baseCellSize: DEFAULT_THEME.colorLodThresholdPx,
    }
    const scene = new Scene()

    scene.writeCell(0, 0, '❤️')

    const { counts, ctx } = counting(surface())

    renderScene(ctx, scene, options({ theme }))

    // One drawImage for the glyph; the colour level would be a fillRect.
    expect(counts.drawImage).toBe(1)
  })

  it('fills average colour just below the colour threshold', () => {
    const theme = {
      ...DEFAULT_THEME,
      baseCellSize: DEFAULT_THEME.colorLodThresholdPx - 1,
    }
    const scene = new Scene()

    scene.writeCell(0, 0, '❤️')

    const { counts, ctx } = counting(surface())

    renderScene(ctx, scene, options({ theme }))

    // Background plus one colour fill, and no glyph rasterisation.
    expect(counts.drawImage).toBe(0)
    expect(counts.fillRect).toBe(2)
  })

  it('fills average colour at exactly the block threshold', () => {
    const theme = {
      ...DEFAULT_THEME,
      baseCellSize: DEFAULT_THEME.blockLodThresholdPx,
    }
    const scene = new Scene()

    scene.writeCell(0, 0, '❤️')

    const { counts, ctx } = counting(surface())

    renderScene(ctx, scene, options({ theme }))

    // The richer level keeps the threshold itself: no block blit.
    expect(counts.drawImage).toBe(0)
    expect(counts.fillRect).toBe(2)
  })

  it('merges cells into one block blit just below the block threshold', () => {
    const theme = {
      ...DEFAULT_THEME,
      baseCellSize: DEFAULT_THEME.blockLodThresholdPx - 1,
    }
    const scene = new Scene()

    scene.writeCell(0, 0, '❤️')

    const { counts, ctx } = counting(surface())

    renderScene(ctx, scene, options({ theme }))

    // The whole frame is one scaled blit of the block buffer.
    expect(counts.drawImage).toBe(1)
    expect(counts.fillRect).toBe(1)
  })
})

it('skips cells beyond either viewport axis in block mode and leaves gaps blank', () => {
  const ctx = surface()
  const scene = new Scene()
  const drawOptions = options({ camera: { offsetX: 0, offsetY: 0, zoom: 0.1 } })
  const white = [255, 255, 255, 255]

  scene.writeCell(100, 0, '🔥')
  scene.writeCell(0, 100, '🔥')
  renderScene(ctx, scene, drawOptions)
  expect(pixel(ctx, 1, 1)).toEqual(white)

  scene.writeCell(0, 0, '🔥')
  scene.writeCell(10, 10, '🔥')
  renderScene(ctx, scene, drawOptions)
  expect(pixel(ctx, 1, 1)).not.toEqual(white)
  expect(pixel(ctx, 31, 31)).not.toEqual(white)
  expect(pixel(ctx, 15, 15)).toEqual(white)
})

it('clips sparse glyphs on the vertical axis while leaving visible glyphs intact', () => {
  const ctx = surface()
  const scene = new Scene()
  const expected = new Scene()

  scene.writeCell(1, 1, '❤️')
  expected.writeCell(1, 1, '❤️')
  scene.writeCell(1, -10, '🔥')

  renderScene(ctx, expected, options())
  const visibleOnly = bytes(ctx)

  renderScene(ctx, scene, options())
  expect(bytes(ctx)).toEqual(visibleOnly)
})

it('leaves the background intact when the block buffer has no drawing context', () => {
  const ctx = surface()
  const scene = new Scene()

  scene.writeCell(0, 0, '🔥')
  const spy = vi
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue(null)
  try {
    renderScene(
      ctx,
      scene,
      options({
        camera: { offsetX: 0, offsetY: 0, zoom: 0.1 },
        height: 17,
        width: 13,
      }),
    )
    expect(pixel(ctx, 1, 1)).toEqual([255, 255, 255, 255])
  } finally {
    spy.mockRestore()
  }
})
