import type { Col, Mark, Prepared } from '../types.js';
import { gradient, painter, type Paint } from '../paint.js';
import { base, chains, columns, extent, joined, reach, sampleAt, smooth, span, upTo } from './common.js';
import type { Common, Curve } from './common.js';
import { Path } from '../blank.js';

/** A line through points in ascending x; a y that is not finite leaves a gap unless `join` is set. */
export type LineOptions = Common & {
  /** The x of each point, ascending. */
  x: Col;
  /** The y of each point; one that is not finite leaves a gap. */
  y: Col;
  /** How the line runs from point to point: straight, in steps, or smoothly. @default 'linear' */
  curve?: Curve;
  /** The line's width in CSS pixels. @default 1.5 */
  width?: number;
  /** Draws the line with something other than its colour: a blend across the plot area, say. */
  stroke?: Paint;
  /** Shades down to the bottom of the plot: `true` for a faint fade of the line's colour, or a paint. */
  fill?: Paint | boolean;
  /** Draws the line straight across a value that is not finite, where it would leave a gap. */
  join?: boolean;
  /**
   * Dashes the line: lengths of dash and gap in CSS pixels, drawn with round caps, which reach half the line's width
   * into each gap, so `[0, 6]` is dots. Throws when not a list, empty, negative or all 0.
   */
  dash?: number[];
  /**
   * Draws the line solid where x is below this value and dashed where it is above, on a reversed axis too, in `dash`
   * or else `[6, 6]`.
   */
  dashFrom?: number;
  /**
   * Answers the pointer within reach of the line as drawn, after every other kind of mark: a step with the row whose
   * level it holds there, else with the nearer end of the segment. @default false
   */
  hit?: boolean;
};

export const DASH = [6, 6];

export function line(o: LineOptions): Mark {
  const { color, curve = 'linear', width = 1.5, alpha = 1, dashFrom } = o;
  if (
    o.dash != null &&
    !(Array.isArray(o.dash) && o.dash.every(d => Number.isFinite(d) && d >= 0) && o.dash.some(d => d > 0))
  )
    throw new RangeError('dash takes lengths of 0 or more, not all 0');
  if (dashFrom !== undefined && !Number.isFinite(dashFrom)) throw new RangeError('dashFrom takes a finite x');
  const dash = o.dash ?? (dashFrom === undefined ? undefined : DASH);
  const [[x, y], cuts, keep] = o.join ? joined(o.x, o.y) : [[o.x, o.y]];
  const end = o.join && !Number.isFinite(o.y[o.y.length - 1]!) ? x[x.length - 1]! : Infinity;
  const step = curve === 'step';
  const ys = o.fill ? extent([y]) : undefined;
  return {
    ...base('line', o, [o.x], [o.y], [o.x]),
    oneShape: true,
    overhang: width / 2,
    ...(o.dash && dashFrom === undefined && { swatch: { dash: o.dash } }),
    prepare({ ctx, dpr, ox, kx, oy, ky, left, top, width: wide, height }) {
      const rows = span(x, ox, kx, left - width * dpr, left + wide + width * dpr, curve === 'smooth' ? 2 : 1);
      const c = columns(x, y, ox, kx, oy, ky, !step || o.join, undefined, rows, cuts, o.hit);
      const cx = step ? c.col : c.at;
      let col: number;
      const trace = (path: Path2D, [a, b, kept]: (typeof c.runs)[number], on = false, from = 0, to = b) => {
        const go = on && a > from ? 'lineTo' : 'moveTo';
        const whole = kept === b - a;
        a = Math.max(a, from);
        b = Math.min(b, to);
        if (curve === 'smooth' && whole) {
          col = a;
          path[go](c.at[a]!, c.first[a]!);
          smooth(path, c.at.subarray(a, b), c.first.subarray(a, b), b - a);
          return;
        }
        for (col = a; col < b; col++) {
          const px = cx[col]!;
          if (col === a) path[go](px, step && !on ? c.last[col]! : c.first[col]!);
          else path.lineTo(px, step ? c.last[col - 1]! : c.first[col]!);
          if (c.lo[col] !== c.hi[col]) {
            path.lineTo(px, c.lo[col]!);
            path.lineTo(px, c.hi[col]!);
          }
          path.lineTo(px, c.last[col]!);
        }
      };
      const path = new Path();
      const groups = chains(c.runs);
      for (const runs of groups) runs.forEach((run, i) => trace(path, run, i > 0));
      const ink = painter(ctx, o.stroke, color)([left, top, left + wide, top + height]);
      let under: Path2D | undefined;
      let shade: string | CanvasGradient = color;
      if (o.fill && c.n) {
        const floor = top + height;
        under = new Path();
        for (const runs of groups) {
          runs.forEach((run, i) => trace(under!, run, i > 0));
          under.lineTo(cx[runs[runs.length - 1]![1] - 1]!, floor);
          under.lineTo(cx[runs[0]![0]]!, floor);
          under.closePath();
        }
        const high = Math.min(floor, reach(ys!, [y], oy, ky)[0]);
        shade = painter(
          ctx,
          o.fill === true ? gradient(0.18, 0) : o.fill,
          color,
        )([left, high, left + wide, floor]);
      }
      const { width: w, height: h } = ctx.canvas;
      // With dashFrom, the seam in device pixels straight from the current x mapping, without rounding: rounding to a
      // pixel column could split the column the path actually draws in, leaving solid ink or starting the dashes early,
      // and would drift from it under a zoom, pan or resize. It tracks ox, kx and dpr exactly on either direction of
      // axis and is clamped to the canvas only for the clip rects.
      const seam = dashFrom === undefined ? 0 : Math.min(w, Math.max(0, ox + dashFrom * kx));
      // The solid side of the screen: x below dashFrom maps left when kx is positive, right when the axis is reversed.
      const solidOnLeft = kx >= 0;
      const clip = (left: boolean) => {
        ctx.beginPath();
        ctx.rect(left ? 0 : seam, 0, left ? seam : w - seam, h);
        ctx.clip();
      };
      const shown = (px: number, py: number) =>
        px >= left && px <= left + wide && py >= top && py <= top + height;
      const s = Math.sign(kx);
      const key = o.hit && cx.subarray(0, c.n).map(v => s * v);
      const ends = o.hit ? c.runs.map(r => r[1]) : [];
      const answers: Pick<Prepared, 'hit' | 'row'> = key
        ? {
            hit(px, py, max) {
              const [X, Y] = [px * dpr, py * dpr];
              if (!shown(X, Y)) return null;
              let best = (max + width / 2) * dpr;
              let end: number[] | undefined;
              let x0: number, y0: number, k0: number;
              // The line as the painter draws it, weighed piece by piece: a cubic as 16 straight parts. Where the pointer is
              // nearest, a step answers with the row whose level starts there and other curves with the nearer end.
              const to = (x1: number, y1: number, b = 0, d = 0, n = 1) => {
                let [ax, ay] = [x0, y0];
                for (let s = 1; s <= n && (x0 !== x1 || y0 !== y1); s++) {
                  // A cubic from smooth() has its control points at thirds of the way across, so x moves evenly with t.
                  const [t, u] = [s / n, 1 - s / n];
                  const [dx, dy] = [
                    x0 + t * (x1 - x0) - ax,
                    u * u * u * y0 + 3 * u * t * (u * b + t * d) + t * t * t * y1 - ay,
                  ];
                  let t0 = 0;
                  let t1 = 1;
                  for (const [p, q] of [
                    [-dx, ax - left],
                    [dx, left + wide - ax],
                    [-dy, ay - top],
                    [dy, top + height - ay],
                  ] as const)
                    if (p < 0) t0 = Math.max(t0, q / p);
                    else if (p > 0) t1 = Math.min(t1, q / p);
                    else if (q < 0) t1 = -1;
                  const along = Math.max(
                    t0,
                    Math.min(t1, ((X - ax) * dx + (Y - ay) * dy) / (dx * dx + dy * dy) || 0),
                  );
                  const [qx, qy] = [ax + along * dx, ay + along * dy];
                  const e = Math.hypot(X - qx, Y - qy);
                  if (e <= best && t0 <= t1)
                    [best, end] = [
                      e,
                      !step && Math.hypot(X - x1, Y - y1) < Math.hypot(X - x0, Y - y0)
                        ? [x1, y1, col]
                        : [x0, y0, k0],
                    ];
                  [ax, ay] = [ax + dx, ay + dy];
                }
                [x0, y0, k0] = [x1, y1, col];
              };
              const pen = {
                moveTo: (x: number, y: number) => ([x0, y0, k0] = [x, y, col]),
                lineTo: to,
                bezierCurveTo: (_: number, b: number, __: number, d: number, x: number, y: number) => (
                  col++,
                  to(x, y, b, d, 16)
                ),
              } as unknown as Path2D;
              // The columns within reach and two more each side: a cubic's ends lean on their neighbours.
              const l = upTo(key, s * X - best) - 2;
              const r = upTo(key, s * X + best) + 2;
              for (let i = upTo(ends, l), run; (run = c.runs[i++]) && run[0] < r;)
                trace(pen, run, run[3], l, r);
              if (!end) return null;
              const [, ey, k] = end as [number, number, number];
              // A point is the earliest of the column's rows drawn there.
              const j = [c.first, c.lo, c.hi].findIndex(v => v[k] === ey);
              const at = c.rows![step || j < 0 ? 3 : j]![k]!;
              return {
                x: x[at]!,
                y: y[at]!,
                distance: Math.max(0, best / dpr - width / 2),
                row: keep?.[at] ?? at,
              };
            },
            row(i) {
              const [vx, vy] = [o.x[i]!, o.y[i]!];
              const [qx, qy] = [ox + vx * kx, oy - vy * ky];
              return shown(qx, qy) ? { x: vx, y: vy, distance: 0, row: i, px: qx / dpr, py: qy / dpr } : null;
            },
          }
        : {};
      return {
        paint(a) {
          ctx.globalAlpha = alpha * a;
          if (under) {
            ctx.fillStyle = shade;
            ctx.fill(under);
          }
          ctx.lineWidth = width * dpr;
          ctx.strokeStyle = ink;
          if (!dash) return ctx.stroke(path);
          if (dashFrom !== undefined) {
            // A seam on an edge means the solid side either fills the canvas or has no room. One unclipped stroke
            // then draws the whole line in the one style that covers it: nothing is clipped away and the other style
            // cannot reach the side it does not belong to. Solid is the side with x below dashFrom, which is the whole
            // window once dashFrom is past its high-x edge and none of it past the low-x edge.
            if (seam === 0 || seam === w) {
              const solidWhole = solidOnLeft ? seam === w : seam === 0;
              if (!solidWhole) {
                ctx.lineCap = 'round';
                ctx.setLineDash(dash.map(d => d * dpr));
              } else ctx.setLineDash([]);
              ctx.stroke(path);
              return;
            }
            // An interior seam: solid on its own screen side and dashed on the other, in two clips that meet at the
            // seam without overlapping, so neither style crosses it. Solid is drawn blank whatever a prior mark left.
            ctx.save();
            clip(solidOnLeft);
            ctx.setLineDash([]);
            ctx.stroke(path);
            ctx.restore();
            ctx.save();
            clip(!solidOnLeft);
            ctx.lineCap = 'round';
            ctx.setLineDash(dash.map(d => d * dpr));
            ctx.stroke(path);
            ctx.restore();
            return;
          }
          ctx.lineCap = 'round';
          ctx.setLineDash(dash.map(d => d * dpr));
          ctx.stroke(path);
        },
        ...answers,
      };
    },
    sampleAtX: (v, straight) =>
      // A step holds its last value past the end, which a trailing gap left out by `join` must not.
      v > end
        ? undefined
        : sampleAt(x, y, v, straight && curve === 'smooth' ? 'linear' : curve, undefined, cuts),
  };
}
