import { scale } from '../scale.js';
import { rgba } from '../gl.js';
import type { Label, Col, Mark } from '../types.js';
import { circleIn, TURN, turnAt, type Built } from './common.js';
import { Path } from '../blank.js';

/**
 * One bar per value, bent round the centre on its own ring, for a polar frame. A bar starts at
 * twelve o'clock and runs clockwise; three quarters of a turn stand for `max`, and the last
 * quarter is kept for the names.
 */
export type RadialBarsOptions = {
  /** Each bar's value, the first outermost; one that is negative or not a number has no bar. */
  values: Col;
  /** The bars' colours, repeated when there are fewer than bars. */
  colors: string[];
  /** Names for a legend, and written at the start of each ring unless `text` is false. */
  labels?: string[];
  /** Whether the names are written at the start of each ring. @default true */
  text?: boolean;
  /** What three quarters of a turn stand for, capping larger values; the largest rounded up when left out. */
  max?: number;
  /**
   * Each bar starts at this opacity and reaches its full colour at its end. Where the browser
   * has no conic gradient the bars stay solid.
   */
  sweep?: number;
  /** The share of the radius left empty in the middle. @default 0.3 */
  inner?: number;
  /** The mark's opacity, from 0 to 1. @default 1 */
  alpha?: number;
  /** Pairs the mark with the one it replaces in update(), to keep or morph its shape; its place in `marks` if left out. */
  key?: string;
  /** The mark's name in a legend, a tooltip and the chart's description. */
  label?: string;
  /** Marks of one group are focused, dimmed and hidden together; the label when left out. */
  group?: string;
};

const SWEEP = 0.75;

export function radialBars(o: RadialBarsOptions): Mark {
  const { values, colors, inner = 0.3, alpha = 1 } = o;
  const n = values.length;
  const worth = (v: number | undefined) => (v! > 0 && Number.isFinite(v) ? v! : 0);
  let most = 0;
  for (let i = 0; i < n; i++) most = Math.max(most, worth(values[i]));
  const hi = worth(o.max) || scale('nice', [0, most || 1]).hi;
  // How far round each bar goes, as a share of a whole turn.
  const round = Float64Array.from({ length: n }, (_, i) => (Math.min(worth(values[i]), hi) / hi) * SWEEP);
  const shade = (i: number) => colors[i % colors.length] ?? '#888';
  return {
    type: 'radialBars',
    key: o.key,
    label: o.label,
    group: o.group ?? o.label,
    color: shade(0),
    options: o,
    points: n,
    channels: { x: [], y: [] },
    places: [],
    entries: o.labels?.slice(0, n).map((label, i) => ({ label, color: shade(i) })),
    prepare({ ctx, dpr, left, top, width, height, theme, font }) {
      const { cx, cy, r: outer } = circleIn(left, top, width, height);
      const hole = outer * Math.max(0, Math.min(inner, 1));
      const thick = (outer - hole) / (n || 1);
      // Rings thinner than a device pixel have no gap between them: see the bands below.
      const gap = thick < 1 ? 0 : Math.min(2 * dpr, thick / 4);
      // Ring i between its two radii, from twelve o'clock round to a share of the turn.
      const reach = (i: number) => [outer - (i + 1) * thick + gap, outer - i * thick] as const;
      const bent = (first: number, last: number, share: number) => {
        const [near, far] = [reach(last)[0], reach(first)[1]];
        const [a, b] = [-TURN / 4, share * TURN - TURN / 4];
        const path = new Path();
        path.arc(cx, cy, far, a, b);
        path.arc(cx, cy, near, b, a, true);
        path.closePath();
        return path;
      };
      // Rings thinner than a device pixel are drawn several to a band a pixel thick, which is as
      // long as its longest bar and has that bar's colour: more shapes than pixels cost time and show nothing.
      const per = thick && thick < 1 ? Math.ceil(1 / thick) : 1;
      const tracks = new Path();
      if (per > 1) tracks.addPath(bent(0, n - 1, SWEEP));
      else for (let i = 0; i < n && thick; i++) tracks.addPath(bent(i, i, SWEEP));
      const bars: { path: Path2D; from: number; to: number; lead: number; ink?: CanvasGradient }[] = [];
      for (let from = 0; from < n && thick; from += per) {
        const to = Math.min(from + per, n);
        let lead = from;
        for (let i = from; i < to; i++) if (round[i]! > round[lead]!) lead = i;
        if (!round[lead]) continue;
        const ink = o.sweep === undefined ? undefined : ctx.createConicGradient?.(-TURN / 4, cx, cy);
        if (ink) {
          const [red, green, blue, a = 1] = rgba(ctx, shade(lead)).map((v, at) =>
            at < 3 ? Math.round(v * 255) : v,
          );
          ink.addColorStop(0, `rgba(${red},${green},${blue},${a * o.sweep!})`);
          ink.addColorStop(round[lead]!, `rgba(${red},${green},${blue},${a})`);
        }
        bars.push({ path: bent(from, to - 1, round[lead]!), from, to, lead, ink });
      }
      const anchor = (i: number) => {
        const angle = (round[i]! / 2) * TURN - TURN / 4;
        const far = (reach(i)[0] + reach(i)[1]) / 2;
        return [cx + Math.cos(angle) * far, cy + Math.sin(angle) * far] as const;
      };
      const labels: Label[] = [];
      for (let i = 0; o.text !== false && thick && i < n && i < (o.labels?.length ?? 0); i++) {
        labels.push({
          x: cx - ((6 * font.size) / 12) * dpr,
          y: cy - (reach(i)[0] + reach(i)[1]) / 2,
          text: o.labels![i]!,
          align: 'end',
          priority: n - i,
        });
      }
      return {
        labels,
        paint(k, row, rest = 1) {
          ctx.globalAlpha = alpha * k * 0.06;
          ctx.fillStyle = theme.text;
          ctx.fill(tracks);
          for (const { path, from, to, lead, ink } of bars) {
            ctx.globalAlpha = alpha * k * (row === undefined || (row >= from && row < to) ? 1 : rest);
            ctx.fillStyle = ink ?? shade(lead);
            ctx.fill(path);
          }
        },
        // The bar the pointer is on, not its empty track. Reported at the middle of the bar.
        hit(px, py, max) {
          const [dx, dy] = [px * dpr - cx, py * dpr - cy];
          const row = Math.floor((outer - Math.hypot(dx, dy)) / (thick || 1));
          if (!(row >= 0 && row < n) || !round[row] || !thick) return null;
          if (Math.hypot(dx, dy) < reach(row)[0] || turnAt(dx, dy) >= round[row]!) return null;
          const [x, y] = anchor(row);
          return { x: (x - left) / width, y: 1 - (y - top) / height, distance: max, row };
        },
        row(i) {
          if (!(i >= 0 && i < n) || !round[i] || !thick) return null;
          const [x, y] = anchor(i);
          return {
            x: (x - left) / width,
            y: 1 - (y - top) / height,
            distance: 0,
            row: i,
            px: x / dpr,
            py: y / dpr,
          };
        },
      };
    },
  } satisfies Built;
}
