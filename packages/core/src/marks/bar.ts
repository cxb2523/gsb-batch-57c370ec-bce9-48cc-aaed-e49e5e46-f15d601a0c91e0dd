import { glLayer } from '../gl.js';
import { inkOn, painter, paintedAt, stops, type Paint } from '../paint.js';
import { bands, stack } from '../transforms.js';
import type { Col, Hit, Label, Mark, Prepared, View } from '../types.js';
import { base, inside, stackKey } from './common.js';
import type { Common } from './common.js';
import { focused, gpuRows, type Blend, type Part } from './rects.js';
import { Path } from '../blank.js';

/**
 * One rectangle per row, from (x1, y1) to (x2, y2) in data units; either pair may be in any order.
 * A single `y` (or `x`) stands for a pair that starts at zero. On the canvas blended bars are
 * filled one at a time.
 */
export type BarOptions = Common & {
  /** Fills the bars with something other than their colour; a blend runs over each bar, and an upright one on an unstacked `y` bar from its value end to the baseline. */
  fill?: Paint;
  /** Rounds by so many CSS pixels the value end of a bar from zero, or every corner; WebGL bars stay square. */
  radius?: number;
  /** Takes so many CSS pixels off the side of each bar, to set touching bars apart; a bar keeps a pixel. */
  gap?: number;
  /** Writes a label at the value end of each bar, from its row and value; a stack gets one, its shown members' net sum. An empty string writes none. */
  text?: (i: number, value: number) => string;
  /** Lays the bars down: x holds the values, and with `stack` or `dodge`, y holds the categories. @default false */
  horizontal?: boolean;
  /** A CSS colour per row, in place of `color`; a list of another length throws. A `fill` colour still wins over it. */
  colors?: readonly string[];
} & (
    | ((
        | {
            /** One end of each bar along x, in data units. */
            x1: Col;
            /** The other end of each bar along x. */
            x2: Col;
          }
        | {
            /** Where each bar ends along x; it starts at zero. */
            x: Col;
          }
      ) &
        (
          | {
              /** One end of each bar along y, in data units. */
              y1: Col;
              /** The other end of each bar along y. */
              y2: Col;
            }
          | {
              /** Where each bar ends along y; it starts at zero. */
              y: Col;
            }
        ) & { stack?: never; dodge?: never; width?: never })
    | ({
        /** The place of each bar's category on a band axis; with `horizontal`, each bar's value. */
        x: Col;
        /** Each bar's value; with `horizontal`, the place of each bar's category on a band axis. */
        y: Col;
        /** How much of the category axis the bars of one place take together, in data units. @default 0.8 */
        width?: number;
      } & (
        | {
            /** Bars with the same id are stacked over one another, in the order listed, among those shown. */
            stack: string;
            /** Stands this stack in the dodge of that id, one place for the whole stack beside the other stacks and bars of the dodge. */
            dodge?: string;
          }
        | {
            /** Bars with the same id stand side by side in their category, in the order listed, among those shown. */
            dodge: string;
            stack?: never;
          }
      ))
  );

type Arranged = Common & {
  x: Col;
  y: Col;
  stack?: string;
  dodge?: string;
  width?: number;
  text?: BarOptions['text'];
  horizontal?: boolean;
  colors?: BarOptions['colors'];
};

/** `on`: for a stack, the member each row's label ends in, by index into `members`. */
type Said = {
  text: NonNullable<BarOptions['text']>;
  at: Col;
  value: Col;
  from?: Col;
  on?: { k: Uint32Array; members: BarOptions[] };
};

/** What a label inside a bar is read against: the bar's paint where the label's middle is, at the mark's opacity. */
const ground = (
  o: BarOptions | Arranged,
  i: number,
  view: View,
  box: number[],
  x: number,
  y: number,
): Ground => [
  paintedAt(view.ctx, 'fill' in o ? o.fill : undefined, o.colors?.[i] ?? o.color)(
    box,
    x,
    y,
    'y' in o ? view.oy : undefined,
  ),
  o.alpha ?? 1,
];
type Ground = [color: string, opacity: number];
type Strength = (row: number) => number;

/** The strength each member of a stack last drew its rows at, by its laid options, for a total written on another member. */
const strengths = new WeakMap<BarOptions | Arranged, Strength>();

/** The strength paint() and select() last drew each row at, the chart's dim included. */
const drawing = (o: BarOptions, n: number) => {
  let at: Strength = () => 1;
  const set = (s: Strength) => void strengths.set(o, (at = s));
  return {
    at: (i: number) => at(i),
    paint: (k: number, row?: number, rest = 1) =>
      set(i => k * (row === undefined ? rest : row >= n || i === row ? 1 : rest)),
    select: (rows: readonly number[]) => {
      const [was, lifted] = [at, new Set(rows)];
      set(i => (lifted.has(i) ? 1 : was(i)));
    },
  };
};

/** Each stack, and each bar of a dodge with no stack, takes a slot of its own in each category. */
const arranged = (members: readonly Arranged[]) => {
  const slots: number[][] = [];
  const stacks = new Map<string, number[]>();
  members.forEach((m, i) => {
    const key = m.stack === undefined ? undefined : stackKey('', m);
    const slot = key === undefined ? undefined : stacks.get(key);
    if (slot) return void slot.push(i);
    slots.push([i]);
    if (key !== undefined) stacks.set(key, slots.at(-1)!);
  });
  const drawn: Mark[] = [];
  slots.forEach((slot, s) =>
    laidIn(
      slot.map(i => members[i]!),
      s,
      slots.length,
    ).forEach((d, k) => (drawn[slot[k]!] = d)),
  );
  return drawn;
};

const laidIn = (members: readonly Arranged[], slot: number, of: number) => {
  const lying = !!members[0]?.horizontal;
  const values = members.map(m => (lying ? m.x : m.y));
  const stacked = members[0]?.stack !== undefined && stack(values);
  const text = stacked && members.find(m => m.text)?.text;
  const shaped = members.map((m, i) => {
    const { x, y, stack: _, dodge: __, width, ...rest } = m;
    const [c1, c2] = bands(lying ? y : x, { slot, of, width });
    const value = values[i]!;
    const layer = stacked && stacked[i]!;
    const shape = lying
      ? { y1: c1, y2: c2, ...(layer ? { x1: layer.y1, x2: layer.y2 } : { x: value }) }
      : { x1: c1, x2: c2, ...(layer || { y: value }) };
    return { ...rest, horizontal: lying, ...(stacked && { text: undefined }), ...shape } as BarOptions;
  });
  let said: Said | undefined;
  if (text) {
    const n = values[0]!.length;
    const [at, value] = [new Float64Array(n), new Float64Array(n)];
    const k = new Uint32Array(n);
    for (let i = 0; i < n; i++) {
      let up = 0;
      let down = 0;
      let shown = 0;
      let [over, under] = [members.length - 1, members.length - 1];
      for (const [k, m] of values.entries()) {
        const v = m[i]!;
        if (!Number.isFinite(v)) continue;
        shown++;
        if (v < 0) [down, under] = [down + v, k];
        else up += v;
        if (v > 0) over = k;
      }
      value[i] = shown ? up + down : NaN;
      at[i] = value[i]! < 0 ? down : up;
      k[i] = value[i]! < 0 ? under : over;
    }
    said = { text, at, value, on: { k, members: shaped } };
  }
  return shaped.map((o, i) => ({
    ...(stacked ? make(o, values[i], i === members.length - 1 ? said : undefined) : make(o)),
    ...(!lying && { places: [members[i]!.x] }),
  }));
};

// A bound left out is zero throughout, which needs no column.
type Bounds = { x1?: Col; x2: Col; y1?: Col; y2: Col };
const bounds = (o: BarOptions): Bounds => ({
  x1: 'x' in o ? undefined : o.x1,
  x2: 'x' in o ? o.x : o.x2,
  y1: 'y' in o ? undefined : o.y1,
  y2: 'y' in o ? o.y : o.y2,
});

// ponytail: a morph rebuilds every bar each frame, so beyond this many they cross-fade instead.
const MORPH_MAX = 2000;

// Edges are snapped to device pixels so neighbours meet without a seam. Holds l, t, r, b per bar,
// as doubles: a bar far outside the domain must not wrap round into view as a 32-bit integer would.
function boxes({ x1, x2, y1, y2 }: Bounds, { ox, kx, oy, ky }: View, [gapX, gapY] = [0, 0]) {
  const box = new Float64Array(x2.length * 4);
  for (let i = 0, j = 0; j < box.length; i++, j += 4) {
    const xa = x1 ? x1[i]! : 0;
    const xb = x2[i]!;
    const ya = y1 ? y1[i]! : 0;
    const yb = y2[i]!;
    const [pa, pb, qa, qb] = [ox + xa * kx, ox + xb * kx, oy - ya * ky, oy - yb * ky];
    const l = (box[j] = Math.round(Math.min(pa, pb)));
    const t = (box[j + 1] = Math.round(Math.min(qa, qb)));
    // A bar with a size keeps one pixel of it, so a narrow bin or a small value stays visible.
    const r = Math.max(Math.round(Math.max(pa, pb)), l + +(xa !== xb));
    const b = Math.max(Math.round(Math.max(qa, qb)), t + +(ya !== yb));
    box[j + 2] = r - Math.max(0, Math.min(gapX, r - l - 1));
    box[j + 3] = b - Math.max(0, Math.min(gapY, b - t - 1));
  }
  return box;
}

function rects(box: Float64Array, from: number, count: number) {
  const path = new Path();
  for (let j = from * 4; j < (from + count) * 4; j += 4) {
    path.rect(box[j]!, box[j + 1]!, box[j + 2]! - box[j]!, box[j + 3]! - box[j + 1]!);
  }
  return path;
}

export function bar(o: BarOptions): Mark {
  if (o.stack === undefined && o.dodge === undefined) return make(o);
  const a = o as Arranged;
  return {
    ...arranged([a])[0]!,
    options: o,
    arrange: {
      key:
        a.dodge === undefined
          ? stackKey(a.horizontal ? 'bar:lying' : 'bar', a)
          : `${a.horizontal ? 'bar:lying' : 'bar'}:dodge:${a.dodge}`,
      lay: members => arranged(members.map(k => k.options as Arranged)),
    },
  };
}

function make(o: BarOptions, value?: Col, stacked?: Said): Mark {
  const { color, colors, alpha = 1 } = o;
  const own = bounds(o);
  const { x1, x2, y2 } = own;
  const n = x2.length;
  if (colors && colors.length !== n)
    throw new RangeError(`colors takes one colour per bar: ${colors.length} for ${n} bars`);
  const shade = (i: number) => (colors ? colors[i]! : color);
  // A later run lies over an earlier one on both renderers, as hit() reads them; a run paints a pixel once.
  // ponytail: a run of rows of one colour is a fill, or a WebGL draw, so alternating colours are one per bar; a colour attribute would make it one.
  const runs: [from: number, count: number, color: string][] = colors ? [] : [[0, n, color]];
  for (let i = 0; colors && i < n; i++) {
    const c = colors[i]!;
    const last = runs.at(-1);
    if (last?.[2] === c) last[1]++;
    else runs.push([i, 1, c]);
  }
  const hues = new Set(runs.map(r => r[2]));
  const zero = n ? [0] : [];
  const corner = o.radius ?? 0;
  // The gap comes off a bar's thickness: its width, or its height when it lies down.
  const flat = !!o.horizontal || ('x' in o && !('y' in o));
  const gaps = (dpr: number, gap = o.gap): [number, number] => {
    const g = Math.round((gap ?? 0) * dpr);
    return flat ? [0, g] : [g, 0];
  };
  const laid = (of: Bounds, view: View) => boxes(of, view, gaps(view.dpr));
  const said: Said | undefined =
    stacked ??
    (o.text &&
      (flat
        ? { text: o.text, at: x2, value: x2, from: x1 }
        : { text: o.text, at: y2, value: y2, from: own.y1 }));
  // Upright: above the value end, or inside it where the chart or the plot's bottom has no room.
  // Lying: inside the far end with 8 px to spare or where beside it leaves the plot. Inked for the fill
  // only where it fits.
  // A label inside a bar is inked for the fill behind it at the strength that bar was last drawn at, read
  // whenever the chart reads its colour: a repaint changes only its ink.
  const labelled = (view: View, box: Float64Array, strength: Strength) => {
    const labels: Label[] = [];
    const inked = inkOn(view.ctx, view.theme.surface);
    const tinted = (m: BarOptions | Arranged, i: number, [c, a]: Ground, label: Label) => {
      const at = m === o ? strength : (j: number) => strengths.get(m)?.(j) ?? 1;
      // Rounded, as a dim that eases in would otherwise ink at a new strength each frame and fill inked's cache.
      return Object.defineProperty(label, 'color', {
        enumerable: true,
        get: () => inked(c, a * (Math.round(at(i) * 100) / 100)),
      });
    };
    const { dpr, left, top, width, height } = view;
    const s = view.font.size / 12;
    const half = 8 * s * dpr;
    // A value at a domain end can land a float error past the plot's edge.
    const beyond = (v: number, from: number, size: number) => v < from - 1e-6 || v > from + size + 1e-6;
    const theirs = said?.on?.members.map(m =>
      m === o ? box : boxes(bounds(m), view, gaps(view.dpr, m.gap ?? 0)),
    );
    for (let i = 0, j = 0; said && i < n; i++, j += 4) {
      const m = said.on ? said.on.members[said.on.k[i]!]! : o;
      const b = theirs ? theirs[said.on!.k[i]!]! : box;
      const fits = (w: number) => w * dpr <= b[j + 2]! - b[j]! && 2 * half <= b[j + 3]! - b[j + 1]!;
      const at = said.at[i]!;
      const v = said.value[i]!;
      const from = said.from ? said.from[i]! : 0;
      const drawn =
        Number.isFinite(at) &&
        Number.isFinite(v) &&
        Number.isFinite(b[j]!) &&
        Number.isFinite(b[j + 1]!) &&
        Number.isFinite(b[j + 2]!) &&
        Number.isFinite(b[j + 3]!);
      const text = drawn ? said.text(i, v) : '';
      if (!text) continue;
      const out = at >= from === (flat ? view.kx : view.ky) >= 0 ? 1 : -1;
      if (flat) {
        const exact = view.ox + at * view.kx;
        const y = (b[j + 1]! + b[j + 3]!) / 2;
        if (beyond(exact, left, width) || y < top || y > top + height) continue;
        const end = Math.round(exact);
        const w = view.font.width(text);
        const beside = end + out * (w + 4 * s) * dpr;
        const room = fits(w + 8 * s);
        // A stack's total goes beside it, as an upright one's goes above, so it does not read as its last member's.
        const inner = (room && !stacked) || beside < left || beside > left + width;
        const x = end + (inner ? -out : out) * 4 * s * dpr;
        const label: Label = { x, y, text, align: inner === out > 0 ? 'end' : 'start', priority: v };
        labels.push(
          inner && room
            ? tinted(m, i, ground(m, i, view, [...b.subarray(j, j + 4)], x - (out * w * dpr) / 2, y), label)
            : label,
        );
      } else {
        const exact = view.oy - at * view.ky;
        const x = (b[j]! + b[j + 2]!) / 2;
        if (beyond(exact, top, height) || x < left || x > left + width) continue;
        // A rounded end can pass a plot edge that falls between pixels; the label is placed from inside it.
        const end = Math.min(Math.max(Math.round(exact), Math.ceil(top)), Math.floor(top + height));
        const y = end - out * half;
        const off = y - half < 0 || y + half > top + height;
        const room = fits(view.font.width(text));
        const level = off ? end + out * half : y;
        const label: Label = { x, y: level, text, priority: v };
        labels.push(
          off && room ? tinted(m, i, ground(m, i, view, [...b.subarray(j, j + 4)], x, level), label) : label,
        );
      }
    }
    return labels;
  };
  const trace = (path: CanvasPath, box: Float64Array, i: number, { dpr, kx, ky }: View) => {
    const j = i * 4;
    const [l, t, w, h] = [box[j]!, box[j + 1]!, box[j + 2]! - box[j]!, box[j + 3]! - box[j + 1]!];
    const r = Math.min(corner * dpr, w / 2, h / 2);
    if (!(r >= 1)) return path.rect(l, t, w, h);
    // Top left, top right, bottom right, bottom left: the value end of a bar that starts at zero.
    const up = y2[i]! >= 0 === ky >= 0 ? [r, r, 0, 0] : [0, 0, r, r];
    const along = x2[i]! >= 0 === kx >= 0 ? [0, r, r, 0] : [r, 0, 0, r];
    const grounded = ((flat ? x1 : own.y1)?.[i] ?? 0) === 0;
    path.roundRect(l, t, w, h, grounded ? (flat ? along : up) : r);
  };
  const shaped = (box: Float64Array, view: View): [string, Path2D][] =>
    runs.map(([at, length, c]) => {
      if (!corner) return [c, rects(box, at, length)];
      const path = new Path();
      for (let i = at; i < at + length; i++) trace(path, box, i, view);
      return [c, path];
    });
  const blended = typeof o.fill === 'object' ? o.fill : undefined;
  const upright = blended?.toward === 'down' || blended?.toward === 'up';
  const rows = gpuRows(new WeakMap(), [x1, x2], [own.y1, y2]);
  // ponytail: linear scan per pointer move. The value end is y2, or x2 for a bar given as a
  // single x or laid down with `horizontal`.
  const report = (i: number, distance: number): Hit => {
    const y1i = own.y1 ? own.y1[i]! : 0;
    const extra = { ...(value && { value: value[i]! }), ...(colors && { color: colors[i]! }) };
    return o.horizontal || 'x' in o
      ? { x: x2[i]!, y: (y1i + y2[i]!) / 2, distance, row: i, ...extra }
      : { x: ((x1 ? x1[i]! : 0) + x2[i]!) / 2, y: y2[i]!, distance, row: i, ...extra };
  };
  const answers = (
    view: View,
    boxed: () => Float64Array,
    strength: Strength,
  ): Pick<Prepared, 'hit' | 'row' | 'labels'> => ({
    labels: said && labelled(view, boxed(), strength),
    hit(px, py, max) {
      const { dpr, left, top, width, height } = view;
      const box = boxed();
      const x = px * dpr;
      const y = py * dpr;
      if (x < left || x > left + width || y < top || y > top + height) return null;
      for (let i = n - 1; i >= 0; i--) {
        const j = i * 4;
        if (x >= box[j]! && y >= box[j + 1]! && x < box[j + 2]! && y < box[j + 3]!) return report(i, max);
      }
      return null;
    },
    row(i) {
      const box = boxed();
      const at = inside(view, box[i * 4]!, box[i * 4 + 1]!, box[i * 4 + 2]!, box[i * 4 + 3]!);
      return at && { ...report(i, 0), ...at };
    },
  });
  return {
    ...base('bar', o, [x2, x1 ?? zero], [y2, own.y1 ?? zero], flat ? [] : [x2, x1 ?? zero]),
    ...(said && !flat && { above: 16 }),
    prepare(view, previous) {
      const { ctx } = view;
      const box = laid(own, view);
      const full = shaped(box, view);
      const inks = new Map([...hues].map(c => [c, painter(ctx, o.fill, c)]));
      const ink = (i: number) => inks.get(shade(i))!;
      const drawn = drawing(o, n);
      const fill = (made: [string, Path2D][]) => {
        for (const [c, path] of made) {
          ctx.fillStyle = inks.get(c)!([]);
          ctx.fill(path);
        }
      };
      let path = full;
      // What is drawn now, which during a move is not yet `box`; hit() keeps answering for `box`.
      let shown = box;
      // Rows are matched by position, so the previous bars must be as many.
      const before =
        previous?.type === 'bar' && previous.points === n && n <= MORPH_MAX
          ? (previous.options as BarOptions)
          : undefined;
      let start: Float64Array | undefined;
      return {
        paint(k, row, rest = 1) {
          drawn.paint(k, row, rest);
          for (let i = 0, j = 0; blended && i < n; i++, j += 4) {
            ctx.globalAlpha = alpha * k * (row === undefined || row >= n || row === i ? 1 : rest);
            ctx.fillStyle = ink(i)([...shown.subarray(j, j + 4)], 'y' in o ? view.oy : undefined);
            ctx.beginPath();
            trace(ctx, shown, i, view);
            ctx.fill();
          }
          if (blended) return;
          ctx.globalAlpha = alpha * k;
          if (row === undefined || row >= n) return fill(path);
          const one = new Path();
          trace(one, shown, row, view);
          ctx.fillStyle = ink(row)([]);
          ctx.fill(one);
          // The rest is drawn through a hole where that bar is, so it is not painted twice.
          const around = new Path(one);
          around.rect(0, 0, ctx.canvas.width, ctx.canvas.height);
          ctx.save();
          ctx.clip(around, 'evenodd');
          ctx.globalAlpha = alpha * k * rest;
          fill(path);
          ctx.restore();
        },
        select(rows, outline) {
          drawn.select(rows);
          for (const i of rows) {
            const one = new Path();
            trace(one, shown, i, view);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = ink(i)([...shown.subarray(i * 4, i * 4 + 4)], 'y' in o ? view.oy : undefined);
            ctx.fill(one);
            ctx.save();
            ctx.clip(one);
            ctx.globalAlpha = 1;
            ctx.strokeStyle = outline;
            ctx.lineWidth = 2 * view.dpr;
            ctx.stroke(one);
            ctx.restore();
          }
        },
        morph:
          before &&
          (t => {
            if (t >= 1) return void ([path, shown] = [full, box]);
            // In this view, not the one the previous bars were drawn in: the axes have already moved.
            const from = (start ??= laid(bounds(before), view));
            shown = box.map((v, i) => Math.round(from[i]! + (v - from[i]!) * t));
            path = shaped(shown, view);
          }),
        ...answers(view, () => box, drawn.at),
      };
    },
    gl: {
      layer: glLayer,
      under: true,
      prepare(view, { gl }) {
        const based = upright && 'y' in o;
        const pens = new Map(
          [...hues].map(c => {
            const blend: Blend | undefined = blended && {
              stops: stops(view.ctx, blended, c, based),
              upright,
              based,
            };
            return [c, rows.on(view, gl, typeof o.fill === 'string' ? o.fill : c, 0, blend)];
          }),
        );
        const { once } = pens.values().next().value ?? rows.on(view, gl, color);
        const drawn = drawing(o, n);
        let box: Float64Array | undefined;
        // Moved and shrunk by half the gap each, the far edge alone gives way, as on the canvas.
        const [gx, gy] = gaps(view.dpr);
        const part = {
          xa: 0,
          xb: 1,
          ya: 2,
          yb: 3,
          snap: true,
          shift: [-gx / 2, -gy / 2],
          pad: [-gx / 2, -gy / 2],
        };
        // Order is drawn as depth, each draw 256 steps of the buffer nearer than the last; it tells only so many
        // depths apart, so it is cleared every `batch` draws.
        const batch = 2 ** Math.max(0, gl.getParameter(gl.DEPTH_BITS) - 8);
        const depth = (i: number) => {
          const j = i % batch;
          if (i && !j) gl.clear(gl.DEPTH_BUFFER_BIT);
          return [1 - (j + 1) / (batch + 1), !j] as const;
        };
        return {
          paint(k, row, rest = 1) {
            drawn.paint(k, row, rest);
            const [first, ...others] = focused(n, row, rest);
            const one = row !== undefined && row < n;
            once(() => {
              runs.forEach(([at, length, c], r) => {
                const [z, fresh] = depth(r);
                // The focused row is nearest of all, stamped anew after each clear, so nothing paints over it.
                if (one && fresh) {
                  gl.depthRange(0, 0);
                  gl.colorMask(!r, !r, !r, !r);
                  pens.get(shade(row!))!.draw(part as Part, alpha * k, row!, 1);
                  gl.colorMask(true, true, true, true);
                }
                gl.depthRange(z, z);
                for (const [strength, from, count] of one ? others : [first!]) {
                  const [a, b] = [Math.max(from, at), Math.min(from + count, at + length)];
                  if (a < b) pens.get(c)!.draw(part as Part, alpha * k * strength, a, b - a);
                }
              });
              gl.depthRange(0, 1);
            });
          },
          // Each row lies nearer than the rows before it, so its fill blends over theirs as on the canvas,
          // and its ring, at its own depth, keeps out of its inset fill.
          select(chosen, outline) {
            drawn.select(chosen);
            const ring = rows.on(view, gl, outline).draw;
            const inset = { ...part, pad: part.pad.map(p => p - view.dpr) };
            once(() => {
              chosen.forEach((i, k) => {
                const [z] = depth(k);
                gl.depthRange(z, z);
                pens.get(shade(i))!.draw(inset as Part, alpha, i, 1);
                ring(part as Part, 1, i, 1);
              });
              gl.depthRange(0, 1);
            });
          },
          ...answers(view, () => (box ??= laid(own, view)), drawn.at),
        };
      },
    },
    release(layer) {
      if (layer) rows.release(layer.gl);
    },
  };
}
