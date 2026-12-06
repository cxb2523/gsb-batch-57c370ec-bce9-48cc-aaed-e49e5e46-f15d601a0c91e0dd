import { inkOn, painter, paintedAt, type Gradient } from '../paint.js';
import { percent } from '../text.js';
import type { Col, Label, Mark } from '../types.js';
import type { Built } from './common.js';
import { Path } from '../blank.js';

/**
 * Stages of a funnel from top to bottom, for a blank frame. All stages are equally tall and each
 * is as wide as its value against the largest; it narrows to the width of the stage below.
 */
export type FunnelOptions = {
  /** Each stage's value; one that is negative or not a number counts as 0. */
  values: Col;
  /** The stages' colours, repeated when there are fewer than stages. */
  colors: string[];
  /** The stages' names, for a legend, a tooltip and `text`. */
  labels?: string[];
  /**
   * Text on each stage: true for its name and its share of the first stage, or your own. It is
   * written inside the stage in white, or beside it where it does not fit.
   */
  text?: true | ((row: number, share: number) => string);
  /** One blend over the whole funnel in place of a colour per stage; `colors` still name the stages in a legend. */
  fill?: Gradient;
  /** The mark's opacity, from 0 to 1. @default 1 */
  alpha?: number;
  /** Pairs the mark with the one it replaces in update(), to keep or morph its shape; its place in `marks` if left out. */
  key?: string;
  /** The mark's name in a legend, a tooltip and the chart's description. */
  label?: string;
  /** Marks of one group are focused, dimmed and hidden together; the label when left out. */
  group?: string;
};

const worthIn = (values: Col, i: number) => (values[i]! > 0 && Number.isFinite(values[i]) ? values[i]! : 0);

/** Each stage's value as a share of the first stage's. */
export function firstShares(values: Col): (i: number) => number {
  return i => (worthIn(values, 0) ? worthIn(values, i) / worthIn(values, 0) : 0);
}

export function funnel(o: FunnelOptions): Mark {
  const { values, colors, alpha = 1 } = o;
  const n = values.length;
  const worth = (i: number) => worthIn(values, i);
  let most = 0;
  for (let i = 0; i < n; i++) most = Math.max(most, worth(i));
  // Each stage's width as a share of the widest.
  const wide = Float64Array.from({ length: n }, (_, i) => worth(i) / (most || 1));
  const share = firstShares(values);
  const shade = (i: number) => colors[i % colors.length] ?? '#888';
  return {
    type: 'funnel',
    key: o.key,
    label: o.label,
    group: o.group ?? o.label,
    color: shade(0),
    options: o,
    points: n,
    channels: { x: [], y: [] },
    places: [],
    reveal: 'down',
    entries: o.labels?.slice(0, n).map((label, i) => ({ label, color: shade(i) })),
    prepare({ ctx, dpr, left, top, width, height, locale, font, theme }) {
      const k = (font.size / 12) * dpr;
      const textHalf = 8 * k;
      const said =
        o.text === true
          ? (i: number, s: number) => `${o.labels?.[i] ?? ''} ${percent(locale)(s)}`.trim()
          : o.text;
      const cx = left + width / 2;
      const tall = height / (n || 1);
      // A pixel of space under each stage but the last.
      const gap = Math.min(dpr, tall / 4);
      const half = (i: number) => (wide[Math.min(i, n - 1)]! * width) / 2;
      // The sides are one smooth curve through the stage widths that never bulges past them:
      // its lean where two stages meet is the harmonic mean of the leans either side, and
      // upright where the widths turn. A stage runs from the top of its band to the gap under
      // it. Paint, hit and the room for text all read this.
      const drop = (i: number) => (i < 0 || i >= n ? 0 : half(i + 1) - half(i));
      const lean = (i: number): number => {
        const [a, b] = [drop(i - 1), drop(i)];
        if (!i) return (3 * b - lean(1)) / 2;
        return a * b > 0 ? (2 * a * b) / (a + b) : 0;
      };
      const span = (i: number) => [top + i * tall, top + (i + 1) * tall - (i < n - 1 ? gap : 0)] as const;
      const reach = (i: number, y: number) => {
        const [y0, y1] = span(i);
        const u = Math.min(1, Math.max(0, (y - y0) / (y1 - y0 || 1)));
        const [uu, back] = [u * u, 1 - u];
        return (
          half(i) * (1 + 2 * u) * back * back +
          lean(i) * u * back * back +
          half(i + 1) * uu * (3 - 2 * u) -
          lean(i + 1) * uu * back
        );
      };
      // Stages less than a device pixel tall are drawn several to a straight-sided band a pixel
      // tall, in its first stage's colour: more shapes than pixels cost time and show nothing.
      const per = tall && tall < 1 ? Math.ceil(1 / tall) : 1;
      const stages: { path: Path2D; from: number; to: number }[] = [];
      for (let i = 0; i < n; i += per) {
        const to = Math.min(i + per, n);
        const [y0, y1] = [span(i)[0], span(to - 1)[1]];
        const path = new Path();
        stages.push({ path, from: i, to });
        path.moveTo(cx - half(i), y0);
        path.lineTo(cx + half(i), y0);
        if (per > 1) {
          path.lineTo(cx + half(to), y1);
          path.lineTo(cx - half(to), y1);
          continue;
        }
        // Control points a third and two thirds of the way down make the curve exactly reach().
        const [a, b] = [y0 + (y1 - y0) / 3, y1 - (y1 - y0) / 3];
        const [out, into] = [half(i) + lean(i) / 3, half(i + 1) - lean(i + 1) / 3];
        path.bezierCurveTo(cx + out, a, cx + into, b, cx + half(i + 1), y1);
        path.lineTo(cx - half(i + 1), y1);
        path.bezierCurveTo(cx - into, b, cx - out, a, cx - half(i), y0);
        path.closePath();
      }
      const whole = [left, top, left + width, top + height];
      const ink = o.fill && painter(ctx, o.fill, shade(0))(whole);
      const under = paintedAt(ctx, o.fill, shade(0));
      const labels: Label[] = [];
      const inked = inkOn(ctx, theme.surface);
      for (let i = 0; said && i < n && most; i++) {
        const [y0, y1] = span(i);
        const y = (y0 + y1) / 2;
        if (y1 - y0 < 2 * textHalf) continue;
        const text = said(i, share(i));
        if (!text) continue;
        // The stage's half-width at the top and at the bottom of the text. Inside where even the
        // narrower leaves room; otherwise to the right of the wider, clear of the slanted side.
        const [above, below] = [reach(i, y - textHalf), reach(i, y + textHalf)];
        if (font.width(text) * dpr <= 2 * Math.min(above, below) * 0.9) {
          labels.push({
            x: cx,
            y,
            text,
            color: inked(o.fill ? under(whole, cx, y) : shade(i), alpha),
            priority: n - i,
          });
        } else {
          labels.push({ x: cx + Math.max(above, below) + 8 * k, y, text, align: 'start', priority: n - i });
        }
      }
      return {
        labels,
        paint(k, row, rest = 1) {
          for (const { path, from, to } of stages) {
            ctx.globalAlpha = alpha * k * (row === undefined || (row >= from && row < to) ? 1 : rest);
            ctx.fillStyle = ink || shade(from);
            ctx.fill(path);
          }
        },
        // The stage whose band the pointer is in, if it is within the stage's slanted sides.
        hit(px, py, max) {
          const [hx, hy] = [px * dpr, py * dpr];
          const row = Math.floor((hy - top) / tall);
          if (!(row >= 0 && row < n) || !most || hy >= span(row)[1]) return null;
          const across = reach(row, hy);
          if (Math.abs(hx - cx) > across || !across) return null;
          return { x: 0.5, y: 1 - (row + 0.5) / n, distance: max, row };
        },
        row(i) {
          const y = top + (i + 0.5) * tall;
          if (!(i >= 0 && i < n) || !most || !reach(i, y)) return null;
          return { x: 0.5, y: 1 - (i + 0.5) / n, distance: 0, row: i, px: cx / dpr, py: y / dpr };
        },
      };
    },
  } satisfies Built;
}
