import { windowOf } from './color.js';

/**
 * A 2D context, path or picture that draws nothing, for a window without a canvas (jsdom, happy-dom): every
 * member and call gives itself back, so marks still prepare their labels and rows.
 */
// oxlint-disable-next-line typescript/no-explicit-any -- it stands in for several canvas types at once
export const blank: any = new Proxy(function () {}, {
  get: (_, k) =>
    k === Symbol.toPrimitive
      ? () => 0
      : k === 'isPointInPath' || k === 'isPointInStroke'
        ? () => false
        : blank,
  apply: () => blank,
  construct: () => blank,
  set: () => true,
});

export const Path: typeof Path2D = typeof Path2D === 'undefined' ? blank : Path2D;

/** Not asked of a window without CanvasRenderingContext2D: jsdom logs an error from the call itself. */
export const context = (c: HTMLCanvasElement) =>
  (windowOf(c).CanvasRenderingContext2D && c.getContext('2d')) || null;
