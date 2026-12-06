import { glLayer } from '../gl.js';
import type { Col, Mark, Prepared, View } from '../types.js';
import { base, middle, toShown } from './common.js';
import type { Common } from './common.js';
import { gpuRows, type Part } from './rects.js';
import { Path } from '../blank.js';

/** A line from y1 to y2 at each x with a cap at both ends, or from x1 to x2 at each y. */
export type ErrorBarsOptions = Common & {
  /** The line's width in CSS pixels. @default 1 */
  width?: number;
  /** Half the length of each cap, in CSS pixels. @default 4 */
  cap?: number;
  /** The observed value along each bar, such as a mean, which its hit reports; the middle of its ends where missing. */
  point?: Col;
  /** The colour a hit reports, for every row or one per row, such as that of the bar it stands on; the stroke keeps `color`. */
  hitColor?: string | readonly string[];
} & (
    | {
        /** Where each upright bar stands. */
        x: Col;
        /** One end of each upright bar. */
        y1: Col;
        /** The other end of each upright bar. */
        y2: Col;
      }
    | {
        /** Where each level bar stands. */
        y: Col;
        /** One end of each level bar. */
        x1: Col;
        /** The other end of each level bar. */
        x2: Col;
      }
  );

export function errorBars(o: ErrorBarsOptions): Mark {
  const { color, alpha = 1, width = 1, cap = 4, point, hitColor } = o;
  const upright = 'x' in o;
  // `at` is the position the bar stands on; `from` and `to` are its ends along the other axis.
  const [at, from, to] = upright ? [o.x, o.y1, o.y2] : [o.y, o.x1, o.x2];
  const rows = upright ? gpuRows(new WeakMap(), [at], [from, to]) : gpuRows(new WeakMap(), [from, to], [at]);
  const isWhole = (i: number) => Number.isFinite(at[i]) && Number.isFinite(from[i]) && Number.isFinite(to[i]);
  const answers = ({ ox, kx, oy, ky, dpr, left, top, width: w, height: h }: View): Pick<Prepared, 'hit'> => ({
    hit(px, py, max) {
      const [x, y] = [px * dpr, py * dpr];
      if (x < left || x > left + w || y < top || y > top + h) return null;
      // Along the bar is u, across it v, in CSS pixels.
      const [u, v] = upright ? [py, px] : [px, py];
      const across: [number, number] = [left / dpr, (left + w) / dpr];
      const down: [number, number] = [top / dpr, (top + h) / dpr];
      const [us, vs] = upright ? [down, across] : [across, down];
      const along = (c: number) => (upright ? oy - c * ky : ox + c * kx) / dpr;
      // Only this close to its strokes, so a bar or dot it stands on keeps the rest of its body.
      const reach = Math.min(max, 4) + width / 2;
      let best = Infinity;
      let row = -1;
      for (let i = 0; i < at.length; i++) {
        if (!isWhole(i)) continue;
        const s = (upright ? ox + at[i]! * kx : oy - at[i]! * ky) / dpr;
        const [a, b] = [along(from[i]!), along(to[i]!)];
        const capped = (e: number) => toShown(v, u, e, s - cap, s + cap, vs, us, width / 2);
        const d = Math.min(toShown(u, v, s, a, b, us, vs, width / 2), capped(a), capped(b));
        if (d <= reach && d < best) [best, row] = [d, i];
      }
      if (row < 0) return null;
      const seen = point?.[row];
      const value = Number.isFinite(seen) ? seen! : middle(from[row]!, to[row]!);
      const tint = typeof hitColor === 'string' ? hitColor : hitColor?.[row];
      return {
        ...(upright ? { x: at[row]!, y: value } : { x: value, y: at[row]! }),
        distance: Math.max(0, best - width / 2),
        row,
        ...(tint !== undefined && { color: tint }),
      };
    },
  });
  let read: { places: Col[]; ends: Col[] } | undefined;
  const wholeRows = () => {
    if (read) return read;
    const copy = (c: Col) => Float64Array.from(at, (_, i) => (isWhole(i) ? c[i]! : Number.NaN));
    let partial = false;
    for (let i = 0; i < at.length && !partial; i++)
      partial = !isWhole(i) && (Number.isFinite(at[i]) || Number.isFinite(from[i]) || Number.isFinite(to[i]));
    const [places, low, high] = partial ? [copy(at), copy(from), copy(to)] : [at, from, to];
    return (read = { places: [places], ends: [low, high] });
  };
  return {
    ...base('errorBars', o, upright ? [at] : [from, to], upright ? [from, to] : [at], []),
    channels: {
      get x() {
        return upright ? wholeRows().places : wholeRows().ends;
      },
      get y() {
        return upright ? wholeRows().ends : wholeRows().places;
      },
    },
    get places() {
      return upright ? wholeRows().places : [];
    },
    oneShape: true,
    overhang: Math.max(cap, width / 2),
    prepare(view) {
      const { ctx, dpr, ox, kx, oy, ky } = view;
      const c = cap * dpr;
      const path = new Path();
      for (let i = 0; i < at.length; i++) {
        // Canvas ignores a moveTo with a NaN in it, and the next lineTo would then join two rows.
        if (!isWhole(i)) continue;
        // A stem between the two ends, and a cap across each end.
        if (upright) {
          const px = ox + at[i]! * kx;
          const [a, b] = [oy - from[i]! * ky, oy - to[i]! * ky];
          path.moveTo(px, a);
          path.lineTo(px, b);
          path.moveTo(px - c, a);
          path.lineTo(px + c, a);
          path.moveTo(px - c, b);
          path.lineTo(px + c, b);
        } else {
          const py = oy - at[i]! * ky;
          const [a, b] = [ox + from[i]! * kx, ox + to[i]! * kx];
          path.moveTo(a, py);
          path.lineTo(b, py);
          path.moveTo(a, py - c);
          path.lineTo(a, py + c);
          path.moveTo(b, py - c);
          path.lineTo(b, py + c);
        }
      }
      return {
        paint(a) {
          ctx.globalAlpha = alpha * a;
          ctx.lineWidth = width * dpr;
          ctx.strokeStyle = color;
          ctx.stroke(path);
        },
        ...answers(view),
      };
    },
    gl: {
      layer: glLayer,
      under: true,
      prepare(view, { gl }) {
        const { draw, once } = rows.on(view, gl, color, Math.max(cap, width / 2));
        // A line keeps a device pixel of width and is fainter instead, or it would fall between pixels.
        const [half, c] = [Math.max(width * view.dpr, 1) / 2, cap * view.dpr];
        const thin = Math.min(width * view.dpr, 1);
        const parts: Part[] = upright
          ? [
              { xa: 0, xb: 0, ya: 1, yb: 2, pad: [half, 0] },
              { xa: 0, xb: 0, ya: 1, yb: 1, pad: [c, half] },
              { xa: 0, xb: 0, ya: 2, yb: 2, pad: [c, half] },
            ]
          : [
              { xa: 0, xb: 1, ya: 2, yb: 2, pad: [0, half] },
              { xa: 0, xb: 0, ya: 2, yb: 2, pad: [half, c] },
              { xa: 1, xb: 1, ya: 2, yb: 2, pad: [half, c] },
            ];
        return {
          paint: a => once(() => parts.forEach(part => draw(part, alpha * a * thin))),
          ...answers(view),
        };
      },
    },
    release(layer) {
      if (layer) rows.release(layer.gl);
    },
  };
}
