/**
 * Unit tests for the unified price-render cache invariant.
 *
 * Covers the scenarios called out in the live-tick hardening task:
 *  - same-bucket ticks patch only the last bar's instances (existing suites
 *    cover the basic call shapes; here we prove byte-identical mirrors across
 *    EVERY partial-capable chart type);
 *  - pan/zoom is a uniforms-only cached redraw;
 *  - coalesced tick + viewport frames apply the last-bar patch AND redraw
 *    with the new uniforms (the fast path must not lose the tick);
 *  - chart type / append / primary series / price-scale mode / base changes
 *    fall back to a full batch rebuild;
 *  - heikinAshi never patches;
 *  - WebGL context restore (program recreation + cache reset) forces a full
 *    rebuild and never draws a stale instance count onto fresh buffers.
 *
 * Mocks follow the same recording style as price-pass.test.ts: they record
 * uploads (`updateInstances` = bufferSubData), full uploads
 * (`drawInterleaved` = bufferData + draw) and cached redraws
 * (`drawWithCachedBuffer`).
 */
import { describe, expect, test } from 'bun:test'

import {
  createPricePassState,
  renderPricePass,
  resetPricePassCaches,
} from '../core/render/webgl/passes/price-pass'
import { FLOATS_PER_INSTANCE } from '../core/render/webgl/programs/candle-program'
import { BAR_FLOATS_PER_INSTANCE } from '../core/render/webgl/programs/bar-program'
import { attachContextLossHandler } from '../core/render/webgl/context'
import { THEME_TOKENS } from '../core/theme/tokens'
import { makeBars } from './fixtures'
import type {
  ChartBar,
  ChartType,
  ChartViewport,
} from '../types'
import type { PriceScaleMode } from '../types/viewport'
import type { ViewportUniforms } from '../core/render/webgl/shaders/viewport-uniforms'
import type { WebGLContext } from '../core/render/webgl/context'
import type { PricePassState } from '../core/render/webgl/passes/price-pass'

type RecordedDraw = {
  method: 'interleaved' | 'cached'
  count: number
  generation: number
  uniforms?: ViewportUniforms
}

class MockCandleProgram {
  /** Mirrors the real CandleProgram.resourceGeneration epoch. */
  resourceGeneration = 1
  drawCount = 0
  drawWithCachedCount = 0
  lastInstanceCount = 0
  updateCalls: Array<{ firstInstance: number; instanceCount: number }> = []
  draws: Array<RecordedDraw> = []
  lastUniforms: ViewportUniforms | null = null

  private buffer = new Float32Array(0)

  ensureBuffer(count: number): Float32Array {
    const needed = count * FLOATS_PER_INSTANCE
    if (this.buffer.length < needed) {
      this.buffer = new Float32Array(needed)
    }
    return this.buffer
  }

  updateInstances(firstInstance: number, instanceCount: number): void {
    this.updateCalls.push({ firstInstance, instanceCount })
  }

  /** Simulates CandleProgram.recreate() after a WebGL context restore. */
  recreate(): void {
    this.resourceGeneration += 1
  }

  mirror(): Float32Array {
    return this.buffer
  }

  drawInterleaved(
    instanceCount: number,
    _colors?: unknown,
    uniforms?: ViewportUniforms,
  ): void {
    this.drawCount += 1
    this.lastInstanceCount = instanceCount
    this.lastUniforms = uniforms ?? null
    this.draws.push({
      method: 'interleaved',
      count: instanceCount,
      generation: this.resourceGeneration,
      uniforms,
    })
  }

  drawWithCachedBuffer(
    instanceCount: number,
    _colors?: unknown,
    uniforms?: ViewportUniforms,
  ): void {
    this.drawWithCachedCount += 1
    this.lastInstanceCount = instanceCount
    this.lastUniforms = uniforms ?? null
    this.draws.push({
      method: 'cached',
      count: instanceCount,
      generation: this.resourceGeneration,
      uniforms,
    })
  }
}

class MockBarProgram {
  resourceGeneration = 1
  drawCount = 0
  drawWithCachedCount = 0
  lastInstanceCount = 0
  updateCalls: Array<{ firstInstance: number; instanceCount: number }> = []
  lastUniforms: ViewportUniforms | null = null

  private buffer = new Float32Array(0)

  ensureBuffer(count: number): Float32Array {
    const needed = count * BAR_FLOATS_PER_INSTANCE
    if (this.buffer.length < needed) {
      this.buffer = new Float32Array(needed)
    }
    return this.buffer
  }

  updateInstances(firstInstance: number, instanceCount: number): void {
    this.updateCalls.push({ firstInstance, instanceCount })
  }

  recreate(): void {
    this.resourceGeneration += 1
  }

  mirror(): Float32Array {
    return this.buffer
  }

  drawInterleaved(
    instanceCount: number,
    _colors?: unknown,
    uniforms?: ViewportUniforms,
  ): void {
    this.drawCount += 1
    this.lastInstanceCount = instanceCount
    this.lastUniforms = uniforms ?? null
  }

  drawWithCachedBuffer(
    instanceCount: number,
    _colors?: unknown,
    uniforms?: ViewportUniforms,
  ): void {
    this.drawWithCachedCount += 1
    this.lastInstanceCount = instanceCount
    this.lastUniforms = uniforms ?? null
  }
}

/** Stand-in for programs not exercised by a given test. */
class NoopProgram {
  resourceGeneration = 0
  ensureBuffer(count: number): Float32Array {
    return new Float32Array(count * 8)
  }
  updateInstances(): void {}
  drawInterleaved(): void {}
  drawWithCachedBuffer(): void {}
  draw(): void {}
}

type Programs = {
  candle: MockCandleProgram
  bar: MockBarProgram
  line: NoopProgram
  area: NoopProgram
  thick: NoopProgram
}

const makePrograms = (): Programs => ({
  candle: new MockCandleProgram(),
  bar: new MockBarProgram(),
  line: new NoopProgram(),
  area: new NoopProgram(),
  thick: new NoopProgram(),
})

type RenderOptions = {
  chartType?: ChartType
  mode?: PriceScaleMode
  viewport?: ChartViewport
  lastBarOnly?: boolean
  viewportOnly?: boolean
  histogramBase?: number
  seriesId?: string
}

const renderPass = (
  programs: Programs,
  state: PricePassState,
  bars: Array<ChartBar>,
  options: RenderOptions = {},
): void => {
  const viewport =
    options.viewport ?? { startIndex: 0, endIndex: bars.length - 1 }
  renderPricePass({
    series: [{ id: options.seriesId ?? 'BTC-USD', bars }],
    viewport,
    compareMode: 'indexed',
    chartType: options.chartType ?? 'candles',
    priceScaleMode: options.mode ?? 'normal',
    theme: THEME_TOKENS,
    candleProgram: programs.candle as never,
    barProgram: programs.bar as never,
    lineProgram: programs.line as never,
    areaProgram: programs.area as never,
    thickLineProgram: programs.thick as never,
    histogramBaseValue: options.histogramBase,
    lastBarOnly: options.lastBarOnly,
    viewportOnly: options.viewportOnly,
    canvasPixelWidth: 1920,
    canvasPixelHeight: 1080,
    dpr: 1,
    state,
  })
}

const mutateLastBar = (bars: Array<ChartBar>, close: number): void => {
  const last = bars[bars.length - 1]
  last.close = close
  last.high = Math.max(last.high, close)
  last.low = Math.min(last.low, close)
}

const expectMirrorBytesEqual = (
  actual: Float32Array,
  expected: Float32Array,
  floatCount: number,
): void => {
  const actualBytes = new Uint8Array(actual.buffer, actual.byteOffset, floatCount * 4)
  const expectedBytes = new Uint8Array(
    expected.buffer,
    expected.byteOffset,
    floatCount * 4,
  )
  expect(actualBytes.length).toBe(expectedBytes.length)
  // Element-wise byte comparison — identical IEEE-754 bits means the partial
  // mirror is byte-for-byte the same as a from-scratch fill.
  expect(Array.from(actualBytes)).toEqual(Array.from(expectedBytes))
}

describe('price pass cache signature — fallback triggers', () => {
  test('switching primary series id falls back to full rebuild', () => {
    const programs = makePrograms()
    const state = createPricePassState()
    const bars = makeBars(40, 100)

    renderPass(programs, state, bars, { seriesId: 'BTC-USD' })
    expect(programs.candle.drawCount).toBe(1)

    mutateLastBar(bars, bars[39].close + 0.5)
    // Same buffer layout/length, but the primary series identity changed
    // (ChartEngine.setSeries with a different primary id).
    renderPass(programs, state, bars, {
      seriesId: 'ETH-USD',
      lastBarOnly: true,
    })

    expect(programs.candle.updateCalls).toHaveLength(0)
    expect(programs.candle.drawCount).toBe(2)
    expect(programs.candle.lastInstanceCount).toBe(80)
    expect(programs.candle.draws.at(-1)?.method).toBe('interleaved')
  })

  test('switching price scale mode falls back to full rebuild', () => {
    const modes: Array<PriceScaleMode> = [
      'logarithmic',
      'percentage',
      'indexedTo100',
    ]
    for (const mode of modes) {
      const programs = makePrograms()
      const state = createPricePassState()
      const bars = makeBars(40, 100)

      renderPass(programs, state, bars, { mode: 'normal' })
      mutateLastBar(bars, bars[39].close + 0.2)
      renderPass(programs, state, bars, { mode, lastBarOnly: true })

      expect(programs.candle.updateCalls, `mode=${mode}`).toHaveLength(0)
      expect(programs.candle.drawCount, `mode=${mode}`).toBe(2)
      expect(programs.candle.draws.at(-1)?.method, `mode=${mode}`).toBe(
        'interleaved',
      )
    }
  })

  test('same mode across ticks keeps the partial path (mode is a change key)', () => {
    const programs = makePrograms()
    const state = createPricePassState()
    const bars = makeBars(40, 100)

    renderPass(programs, state, bars, { mode: 'logarithmic' })
    mutateLastBar(bars, bars[39].close + 0.2)
    renderPass(programs, state, bars, { mode: 'logarithmic', lastBarOnly: true })

    expect(programs.candle.updateCalls).toEqual([
      { firstInstance: 39 * 2, instanceCount: 2 },
    ])
    expect(programs.candle.drawCount).toBe(1)
    expect(programs.candle.drawWithCachedCount).toBe(1)
  })

  test('changing histogram base value falls back to full rebuild and re-encodes base', () => {
    const programs = makePrograms()
    const state = createPricePassState()
    const bars = makeBars(30, 100)

    renderPass(programs, state, bars, {
      chartType: 'histogram',
      histogramBase: 0,
    })
    mutateLastBar(bars, bars[29].close + 0.3)
    renderPass(programs, state, bars, {
      chartType: 'histogram',
      histogramBase: 50,
      lastBarOnly: true,
    })

    expect(programs.candle.updateCalls).toHaveLength(0)
    expect(programs.candle.drawCount).toBe(2)
    const lastInstanceFloatStart = 29 * FLOATS_PER_INSTANCE
    // First slot of a histogram instance is the base (open slot).
    expect(programs.candle.mirror()[lastInstanceFloatStart]).toBe(50)
  })

  test('appended bars with viewportOnly still rebuild (cached count mismatch)', () => {
    const programs = makePrograms()
    const state = createPricePassState()
    const bars = makeBars(30, 100)

    renderPass(programs, state, bars)
    expect(programs.candle.lastInstanceCount).toBe(60)

    // Append one bar; a pan-only flag must not reuse the old 60-instance cache.
    const appended = makeBars(31, 100)
    renderPass(programs, state, appended, { viewportOnly: true })

    expect(programs.candle.drawWithCachedCount).toBe(0)
    expect(programs.candle.drawCount).toBe(2)
    expect(programs.candle.lastInstanceCount).toBe(62)
  })

  test('chart type switch with viewportOnly rebuilds instead of cached draw', () => {
    const programs = makePrograms()
    const state = createPricePassState()
    const bars = makeBars(20, 100)

    renderPass(programs, state, bars, { chartType: 'bar' })
    renderPass(programs, state, bars, {
      chartType: 'candles',
      viewportOnly: true,
    })

    expect(programs.bar.drawWithCachedCount).toBe(0)
    expect(programs.candle.drawCount).toBe(1)
    expect(programs.candle.drawWithCachedCount).toBe(0)
    expect(programs.candle.lastInstanceCount).toBe(40)
  })
})

describe('price pass — coalesced tick + viewport frame', () => {
  test('candles: patch last 2 instances then cached draw with new uniforms', () => {
    const programs = makePrograms()
    const state = createPricePassState()
    const bars = makeBars(50, 100)
    const initialViewport: ChartViewport = { startIndex: 0, endIndex: 49 }

    renderPass(programs, state, bars, { viewport: initialViewport })
    const initialUniforms = programs.candle.lastUniforms!

    mutateLastBar(bars, bars[49].close + 0.4)
    const pannedViewport: ChartViewport = { startIndex: 10, endIndex: 49 }
    renderPass(programs, state, bars, {
      viewport: pannedViewport,
      lastBarOnly: true,
      viewportOnly: true,
    })

    // Exactly the last bar's body+wick were uploaded; no full re-upload.
    expect(programs.candle.updateCalls).toEqual([
      { firstInstance: 49 * 2, instanceCount: 2 },
    ])
    expect(programs.candle.drawCount).toBe(1)
    expect(programs.candle.drawWithCachedCount).toBe(1)
    expect(programs.candle.lastInstanceCount).toBe(100)

    // The cached draw received the NEW viewport uniforms (pan took effect).
    const uniforms = programs.candle.lastUniforms!
    const total = pannedViewport.endIndex - pannedViewport.startIndex + 1
    const xScale = 2 / total
    expect(uniforms.xScale).toBeCloseTo(xScale, 12)
    expect(uniforms.xOffset).toBeCloseTo(
      (-pannedViewport.startIndex + 0.5) * xScale - 1,
      12,
    )
    expect(uniforms.xOffset).not.toBeCloseTo(initialUniforms.xOffset, 10)

    // The mirror's patched region matches the mutated bar (mirror is
    // Float32 storage, so compare at float32-appropriate precision).
    const start = 49 * 2 * FLOATS_PER_INSTANCE
    const mirror = programs.candle.mirror()
    expect(mirror[start + 3]).toBeCloseTo(bars[49].close, 4)
    expect(mirror[start + 9]).toBeCloseTo(bars[49].close, 4)
  })

  test('bar: coalesced frame patches the last 3 instances and redraws cached', () => {
    const programs = makePrograms()
    const state = createPricePassState()
    const bars = makeBars(40, 100)

    renderPass(programs, state, bars, { chartType: 'bar' })
    mutateLastBar(bars, bars[39].close + 0.35)
    renderPass(programs, state, bars, {
      chartType: 'bar',
      viewport: { startIndex: 5, endIndex: 39 },
      lastBarOnly: true,
      viewportOnly: true,
    })

    expect(programs.bar.updateCalls).toEqual([
      { firstInstance: 39 * 3, instanceCount: 3 },
    ])
    expect(programs.bar.drawCount).toBe(1)
    expect(programs.bar.drawWithCachedCount).toBe(1)
    expect(programs.bar.lastInstanceCount).toBe(120)
    expect(programs.bar.lastUniforms?.xScale).toBeCloseTo(2 / 35, 12)
  })

  test('histogram: coalesced frame patches the last instance and redraws cached', () => {
    const programs = makePrograms()
    const state = createPricePassState()
    const bars = makeBars(40, 100)

    renderPass(programs, state, bars, { chartType: 'histogram' })
    mutateLastBar(bars, bars[39].close + 0.35)
    renderPass(programs, state, bars, {
      chartType: 'histogram',
      viewport: { startIndex: 0, endIndex: 39 },
      lastBarOnly: true,
      viewportOnly: true,
    })

    expect(programs.candle.updateCalls).toEqual([
      { firstInstance: 39, instanceCount: 1 },
    ])
    expect(programs.candle.drawCount).toBe(1)
    expect(programs.candle.drawWithCachedCount).toBe(1)
    expect(programs.candle.lastInstanceCount).toBe(40)
  })

  test('heikinAshi: coalesced tick+viewport still takes the full rebuild', () => {
    const programs = makePrograms()
    const state = createPricePassState()
    const bars = makeBars(30, 100)

    renderPass(programs, state, bars, { chartType: 'heikinAshi' })
    mutateLastBar(bars, bars[29].close + 0.1)
    renderPass(programs, state, bars, {
      chartType: 'heikinAshi',
      viewport: { startIndex: 5, endIndex: 29 },
      lastBarOnly: true,
      viewportOnly: true,
    })

    expect(programs.candle.updateCalls).toHaveLength(0)
    expect(programs.candle.drawCount).toBe(2)
    expect(programs.candle.drawWithCachedCount).toBe(0)
    expect(programs.candle.lastInstanceCount).toBe(60)
    expect(programs.candle.draws.at(-1)?.method).toBe('interleaved')
  })
})

describe('price pass — WebGL context loss / restore race', () => {
  test('program epoch change invalidates the signature even without explicit reset', () => {
    const programs = makePrograms()
    const state = createPricePassState()
    const bars = makeBars(50, 100)

    renderPass(programs, state, bars)
    expect(programs.candle.resourceGeneration).toBe(1)
    expect(state.cacheSignature?.candleGeneration).toBe(1)

    // Simulate the webglcontextrestored callback recreating the program
    // objects (new GL resources, epoch 2). The pass state is NOT reset in
    // this variant — the generation guard must still force a full rebuild.
    programs.candle.recreate()
    expect(programs.candle.resourceGeneration).toBe(2)

    // A queued viewport-only redraw is the first frame after restoration.
    renderPass(programs, state, bars, {
      viewportOnly: true,
      viewport: { startIndex: 5, endIndex: 49 },
    })

    // No bufferSubData against the fresh buffer; a full interleaved upload +
    // draw with the correct count happens on epoch 2; the stale cached draw
    // path (which would draw 100 instances from an empty GPU buffer) is not
    // used.
    expect(programs.candle.updateCalls).toHaveLength(0)
    expect(programs.candle.drawCount).toBe(2)
    expect(programs.candle.drawWithCachedCount).toBe(0)
    expect(programs.candle.lastInstanceCount).toBe(100)
    expect(programs.candle.draws.at(-1)).toMatchObject({
      method: 'interleaved',
      count: 100,
      generation: 2,
    })
    expect(state.cacheSignature?.candleGeneration).toBe(2)

    // After the full re-fill re-anchors the signature, a live tick patches
    // normally against the new epoch.
    mutateLastBar(bars, bars[49].close + 0.25)
    renderPass(programs, state, bars, { lastBarOnly: true })
    expect(programs.candle.updateCalls).toEqual([
      { firstInstance: 98, instanceCount: 2 },
    ])
    expect(programs.candle.drawWithCachedCount).toBe(1)
  })

  test('resetPricePassCaches makes a warm viewport-only render fully rebuild', () => {
    const programs = makePrograms()
    const state = createPricePassState()
    const bars = makeBars(30, 100)

    renderPass(programs, state, bars)
    expect(state.cacheSignature).not.toBeNull()

    resetPricePassCaches(state)
    expect(state.cacheSignature).toBeNull()
    expect(state.cachedCandleInstanceCount).toBe(0)
    expect(state.lastFillChartType).toBeNull()
    expect(state.transformedBars).toEqual([])

    renderPass(programs, state, bars, {
      viewportOnly: true,
      viewport: { startIndex: 2, endIndex: 29 },
    })

    expect(programs.candle.drawCount).toBe(2)
    expect(programs.candle.drawWithCachedCount).toBe(0)
    expect(programs.candle.lastInstanceCount).toBe(60)
    // The full fill re-established the cache signature.
    expect(state.cacheSignature).not.toBeNull()
  })

  test('attachContextLossHandler wiring drives the engine-style restore sequence', () => {
    const listeners: Record<string, (event: Event) => void> = {}
    const canvas = {
      addEventListener(type: string, listener: (event: Event) => void): void {
        listeners[type] = listener
      },
      removeEventListener(type: string): void {
        delete listeners[type]
      },
    } as unknown as HTMLCanvasElement
    const gl = {
      BLEND: 3042,
      enable(): void {},
      blendFunc(): void {},
    } as unknown as WebGL2RenderingContext
    const context: WebGLContext = {
      gl,
      canvas,
      dpr: 1,
      isContextLost: false,
    }

    const programs = makePrograms()
    const state = createPricePassState()
    const bars = makeBars(24, 100)
    renderPass(programs, state, bars)

    let restoreCallbacks = 0
    const handler = attachContextLossHandler(context, () => {
      restoreCallbacks += 1
      // Mirror ChartEngine's webglcontextrestored callback: recreate the
      // programs, invalidate the pass caches, then mark ALL dirty.
      programs.candle.recreate()
      programs.bar.recreate()
      resetPricePassCaches(state)
    })

    let lossPrevented = false
    listeners['webglcontextlost']?.({
      preventDefault: () => {
        lossPrevented = true
      },
    } as unknown as Event)
    expect(context.isContextLost).toBe(true)
    expect(lossPrevented).toBe(true)

    listeners['webglcontextrestored']?.({} as Event)
    expect(context.isContextLost).toBe(false)
    expect(restoreCallbacks).toBe(1)

    // The next frame (DirtyFlags.ALL in the engine) is a plain full render.
    renderPass(programs, state, bars)
    expect(programs.candle.resourceGeneration).toBe(2)
    expect(programs.bar.resourceGeneration).toBe(2)
    expect(programs.candle.drawCount).toBe(2)
    expect(programs.candle.drawWithCachedCount).toBe(0)
    expect(programs.candle.lastInstanceCount).toBe(48)

    handler.detach()
    expect(listeners['webglcontextlost']).toBeUndefined()
    expect(listeners['webglcontextrestored']).toBeUndefined()
  })
})

type ByteMatrixSpec = {
  label: string
  chartType: ChartType
  program: 'candle' | 'bar'
  floatsPerInstance: number
  instancesPerBar: number
  histogramBase?: number
}

const BYTE_MATRIX: Array<ByteMatrixSpec> = [
  {
    label: 'candles',
    chartType: 'candles',
    program: 'candle',
    floatsPerInstance: FLOATS_PER_INSTANCE,
    instancesPerBar: 2,
  },
  {
    label: 'hollowCandles',
    chartType: 'hollowCandles',
    program: 'candle',
    floatsPerInstance: FLOATS_PER_INSTANCE,
    instancesPerBar: 2,
  },
  {
    label: 'bar (OHLC)',
    chartType: 'bar',
    program: 'bar',
    floatsPerInstance: BAR_FLOATS_PER_INSTANCE,
    instancesPerBar: 3,
  },
  {
    label: 'histogram',
    chartType: 'histogram',
    program: 'candle',
    floatsPerInstance: FLOATS_PER_INSTANCE,
    instancesPerBar: 1,
    histogramBase: 0,
  },
  {
    label: 'highLow range',
    chartType: 'highLow',
    program: 'candle',
    floatsPerInstance: FLOATS_PER_INSTANCE,
    instancesPerBar: 1,
  },
  {
    label: 'column',
    chartType: 'column',
    program: 'candle',
    floatsPerInstance: FLOATS_PER_INSTANCE,
    instancesPerBar: 1,
    histogramBase: 0,
  },
]

describe('price pass — partial mirror equals from-scratch fill byte-for-byte', () => {
  test.each(BYTE_MATRIX)(
    '$label: tick patch sequence + cached pan == fresh full fill',
    (spec) => {
      const bars = makeBars(60, 100)
      const programsA = makePrograms()
      const stateA = createPricePassState()
      const renderA = (options: RenderOptions = {}): void =>
        renderPass(programsA, stateA, bars, {
          chartType: spec.chartType,
          histogramBase: spec.histogramBase,
          ...options,
        })

      // Initial full batch fill.
      renderA()
      const usedProgramA =
        spec.program === 'candle' ? programsA.candle : programsA.bar
      expect(usedProgramA.drawCount).toBe(1)

      // Sequence of same-bucket ticks with alternating direction so the last
      // bar's high/low expand exactly as a live aggregator would.
      const initialLastClose = bars[59].close
      const tickPrices = [
        initialLastClose + 0.3,
        initialLastClose - 0.8,
        initialLastClose + 1.1,
        initialLastClose - 0.2,
        initialLastClose + 0.6,
      ]
      for (const price of tickPrices) {
        mutateLastBar(bars, price)
        renderA({ lastBarOnly: true })
      }

      // Every tick uploaded exactly the last bar's instances.
      const expectedFirstInstance = 59 * spec.instancesPerBar
      for (const call of usedProgramA.updateCalls) {
        expect(call.firstInstance).toBe(expectedFirstInstance)
        expect(call.instanceCount).toBe(spec.instancesPerBar)
      }
      expect(usedProgramA.updateCalls).toHaveLength(tickPrices.length)
      // The initial full upload is the only drawInterleaved; every tick used
      // the cached-buffer draw after its subData patch.
      expect(usedProgramA.drawCount).toBe(1)
      expect(usedProgramA.drawWithCachedCount).toBe(tickPrices.length)

      // A viewport-only cached redraw (pan) must not mutate the mirror.
      const mirrorBeforePan = usedProgramA.mirror().slice()
      renderA({ viewportOnly: true, viewport: { startIndex: 20, endIndex: 59 } })
      expect(Array.from(usedProgramA.mirror())).toEqual(
        Array.from(mirrorBeforePan),
      )
      expect(usedProgramA.drawWithCachedCount).toBe(tickPrices.length + 1)

      // Reference: from-scratch full batch fill of the FINAL data on a fresh
      // program + state — the acceptance proof that the local path and the
      // batch path produce exactly the same buffer.
      const programsB = makePrograms()
      const stateB = createPricePassState()
      renderPass(programsB, stateB, bars, {
        chartType: spec.chartType,
        histogramBase: spec.histogramBase,
      })

      const mirrorA = usedProgramA.mirror()
      const mirrorB =
        spec.program === 'candle' ? programsB.candle.mirror() : programsB.bar.mirror()
      const usedFloatCount =
        bars.length * spec.instancesPerBar * spec.floatsPerInstance
      expectMirrorBytesEqual(mirrorA, mirrorB, usedFloatCount)
    },
  )
})
