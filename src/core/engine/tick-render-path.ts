import { DirtyFlags, hasDirtyFlag } from './dirty-flags'
import type { ChartBar, NumericRange } from '../../types'
import type { PriceScaleMode } from '../../types/viewport'

export type TickRenderFlagsInput = {
  /** Dirty flags that were pending BEFORE the tick was applied. */
  flagsBefore: number
  /** True when any tick appended a new bar (rollover) or created a series. */
  appended: boolean
  /**
   * Bars mutated by the ticks — the last bar of each touched series.
   * `undefined` entries (series/bar not found) force the full-rebuild path.
   */
  changedBars: ReadonlyArray<ChartBar | undefined>
  priceScaleMode: PriceScaleMode
  /**
   * The y-range currently rendered (post-margin, as used for the GPU
   * uniforms). Ticks that extend beyond it must re-fit the axis.
   */
  currentYRange: NumericRange
}

/**
 * Decide the render path for a batch of just-applied live ticks.
 *
 * Returns the downgraded dirty flags (incremental LAST_BAR path) when every
 * tick only mutated the last bar of its series and stayed inside the current
 * y-range — or `null` when the pending full rebuild must be kept:
 *
 * - append / rollover / new series (bar count changed, autoscroll fired)
 * - tick extends beyond the current y-range (axis must re-fit)
 * - percentage / indexedTo100 scale modes (range lives in transformed space,
 *   so a raw-price comparison is not valid)
 * - y-range not yet initialized (nothing rendered yet)
 *
 * Pure function — kept separate from ChartEngine so the decision logic is
 * unit-testable without a WebGL context.
 */
export const resolveTickRenderFlags = (
  input: TickRenderFlagsInput,
): number | null => {
  if (input.appended) {
    return null
  }

  if (input.changedBars.length === 0) {
    return null
  }

  if (
    input.priceScaleMode !== 'normal' &&
    input.priceScaleMode !== 'logarithmic'
  ) {
    return null
  }

  const { min, max } = input.currentYRange
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min) {
    return null
  }

  for (const bar of input.changedBars) {
    if (!bar) {
      return null
    }
    if (bar.high > max || bar.low < min) {
      return null
    }
  }

  return (
    input.flagsBefore | DirtyFlags.LAST_BAR | DirtyFlags.OVERLAY | DirtyFlags.UI
  )
}

/**
 * Strategy handed to the price pass for one rendered frame, derived from the
 * coalesced dirty-flag set.
 *
 * This is the single composition point for the incremental last-bar path and
 * the viewport cached-redraw path. The invariants it encodes:
 *
 * - GEOMETRY / INDICATORS force a full geometry rebuild and supersede both
 *   LAST_BAR and VIEWPORT (the pass receives neither fast-path flag).
 * - VIEWPORT alone (pan/zoom) → `viewportOnly`: uniforms are refreshed and
 *   no geometry is re-uploaded.
 * - LAST_BAR alone (same-bucket tick, viewport unchanged) → `lastBarOnly`:
 *   the pass rewrites/uploads only the last bar's instances (and itself
 *   escalates to a full rebuild for types that cannot patch, e.g.
 *   heikinAshi).
 * - LAST_BAR + VIEWPORT coalesced (a tick arrived while a pan/zoom frame was
 *   pending, or vice versa) → BOTH flags are passed. The pass patches the
 *   last bar into the cached CPU mirror/GPU buffers and then redraws the
 *   cached buffer with the NEW viewport uniforms — the tick must not be lost
 *   behind the uniform-only redraw. `skipGridPass` stays false so the
 *   Canvas2D grid/time axis is redrawn for the moved viewport.
 */
export type PriceFramePath = {
  /** Forwarded as `lastBarOnly` to renderPricePass. */
  lastBarOnly: boolean
  /** Forwarded as `viewportOnly` to renderPricePass. */
  viewportOnly: boolean
  /**
   * True only for a pure tick frame (LAST_BAR without VIEWPORT/GEOMETRY):
   * the static grid pass and time-axis replan can be skipped. A coalesced
   * tick+viewport frame must still repaint the grid.
   */
  skipGridPass: boolean
}

export const resolvePriceFramePath = (dirtyFlags: number): PriceFramePath => {
  const hasGeometry = hasDirtyFlag(
    dirtyFlags,
    DirtyFlags.GEOMETRY | DirtyFlags.INDICATORS,
  )
  const hasViewport = hasDirtyFlag(dirtyFlags, DirtyFlags.VIEWPORT)
  const hasLastBar = hasDirtyFlag(dirtyFlags, DirtyFlags.LAST_BAR)

  const lastBarOnly = hasLastBar && !hasGeometry
  const viewportOnly = hasViewport && !hasGeometry

  return {
    lastBarOnly,
    viewportOnly,
    skipGridPass: lastBarOnly && !hasViewport,
  }
}
