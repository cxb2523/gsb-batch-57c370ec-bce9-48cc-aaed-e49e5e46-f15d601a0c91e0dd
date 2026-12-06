import { brush } from '../features/brush.js';
import type { Grouped } from '../features/tooltip.js';
import { area } from '../marks/area.js';
import { bar } from '../marks/bar.js';
import { middle, stackKey, upTo, widthOf } from '../marks/common.js';
import { dots } from '../marks/dots.js';
import { errorBars } from '../marks/errorBars.js';
import { DASH, line } from '../marks/line.js';
import { rule, zone } from '../marks/rule.js';
import { ticks } from '../marks/ticks.js';
import { closed } from '../scale.js';
import { band } from '../scales/band.js';
import { log, type LogAxis } from '../scales/log.js';
import { bands, cumulate, stack } from '../transforms.js';
import { percent } from '../text.js';
import type { Theme } from '../theme.js';
import { calendar } from '../zone.js';
import type { Axis, Col, DotShape, Mark } from '../types.js';
import {
  dates,
  defined,
  easyChart,
  featuresOf,
  install,
  linear,
  on,
  sizeOf,
  inZone,
  titleFrom,
  zoneKey,
  zoneOfX,
  type Shown,
} from './build.js';
import type { Build } from './controller.js';
import {
  asChart,
  bandTitle,
  bySeries,
  colorsFor,
  DAY,
  formatter,
  namesOf,
  numberOptions,
  numbersIn,
  perSeries,
  spacing,
  timeTitle,
  topDown,
} from './defaults.js';
import { assign, keysOf, list, type Assigned, type Field, type FieldProps, type Series } from './fields.js';
import { source } from './source.js';
import type {
  Axes,
  Base,
  Following,
  LineProps,
  Overlays,
  ScaledAxes,
  BarProps,
  ErrorBarsOn,
  ScatterProps,
  SecondAxis,
  XValue,
} from './types.js';

type XyProps = Axes &
  Following &
  SecondAxis &
  ScaledAxes &
  Overlays &
  Base &
  Omit<FieldProps<never>, 'group'> & {
    data?: unknown;
    curve?: LineProps<undefined>['curve'];
    join?: boolean;
    dash?: LineProps<undefined>['dash'];
    dashes?: LineProps<undefined>['dashes'];
    dashFrom?: LineProps<undefined>['dashFrom'];
    hit?: boolean;
    sparkline?: LineProps<undefined>['sparkline'];
    compare?: LineProps<undefined>['compare'];
    fill?: LineProps<undefined>['fill'];
    stack?: boolean;
    group?: string | Readonly<Record<string, string>>;
    cumulative?: boolean;
    errorBars?: ErrorBarsOn<Field<never>>;
    alpha?: number;
    ring?: number;
    shape?: ScatterProps<undefined>['shape'];
    shapes?: ScatterProps<undefined>['shapes'];
    tickWidth?: number;
    yAxis?: ScatterProps<undefined>['yAxis'];
    text?: BarProps<undefined>['text'];
    horizontal?: boolean;
    /** On a combo, which fields of y and then of y2 are bars. */
    barred?: readonly boolean[];
  };
type Text = {
  /** Bars lie down: a value is the row's own, and keys step categories up and down. */
  lying: boolean;
  x: (x: number) => string;
  /** The title of the axis the rows are placed along (y on lying bars), which heads that column in a row's cells. */
  xLabel: string;
  title: (x: number) => string;
  snap: (x: number) => number;
  value: (y: number, axis: 'y' | 'y2', observed: () => number[]) => string;
  around: (x: number, axis: 'y' | 'y2') => number[];
  at: (id: string, row?: number) => number[];
  added?: (id: string, row: number, paired?: (group: string) => number | undefined) => string;
  row: (id: string, x: number) => number;
  axis: (id: string) => 'y' | 'y2';
  /** The series' label: error bars carry none. */
  name: (id: string) => string;
  /** A written row's error bar as ` (low – high)` in the format of the axis it runs along; '' without both ends. */
  ends: (id: string, row?: number) => string;
  /** A scatter's error bars lie along x, so each of its rows is a table row of its own, with its interval in the x cell. */
  alongX: boolean;
  /** The series as the legend lists them, where that is not in their order: lying bars turned over stand bottom-up. */
  order?: string[];
  onBrush: Overlays['onBrush'];
};

const ascending = (x: Col) => {
  for (let i = 1; i < x.length; i++) if (x[i]! < x[i - 1]!) return false;
  return true;
};

const columns = (s: Series, cut: (c: Col) => Col) => ({
  y: cut(s.y),
  ...(s.low && { low: cut(s.low) }),
  ...(s.high && { high: cut(s.high) }),
});

type Placed = Series & { order?: number[] };

/** Line and area need ascending x; equal x keep their order. With keep, each moved series keeps its rows' order. */
function sorted(ys: Series[], keep: boolean): Placed[] {
  const orders = new Map<Col, number[] | undefined>();
  const order = (x: Col) => {
    if (!orders.has(x))
      orders.set(
        x,
        ascending(x) ? undefined : Array.from(x, (_, i) => i).sort((a, b) => x[a]! - x[b]! || a - b),
      );
    return orders.get(x);
  };
  const xs = new Map<Col, Col>();
  return ys.map(s => {
    const o = order(s.x);
    if (!o) return s;
    if (!xs.has(s.x))
      xs.set(
        s.x,
        Float64Array.from(o, i => s.x[i]!),
      );
    return {
      ...s,
      x: xs.get(s.x)!,
      rows: Array.from(o, i => s.rows[i]!),
      ...columns(s, c => Float64Array.from(o, i => c[i]!)),
      ...(keep && { order: o }),
    };
  });
}

const PREVIOUS = 'previous';

/**
 * The rows of the newest `days` and those of the `days` before them moved forward by `days` onto them, sorted again
 * by where they land, with their own dates in `from`. A day is a fixed 24 hours where every row is whole days from
 * the first, else a calendar day in the zone. No earlier series where no row lands in the window.
 */
function compared(s: Series, days: number, zone: string | false): { ys: Series[]; from?: Float64Array } {
  const { x } = s;
  const first = x[0]!;
  const daily = Array.prototype.every.call(x, (v: number) => (v - first) % DAY === 0);
  const clock = calendar(zone);
  const shift = (v: number) => {
    if (daily) return v + days * DAY;
    const f = clock.fields(v);
    f[2]! += days;
    return clock.instant(f);
  };
  const newest = x[x.length - 1]!;
  // Both periods go by wall time: a bound taken as an instant moves with a skipped or repeated hour.
  const wall = (v: number) => (daily ? v : v + clock.offset(v));
  const end = wall(newest) - days * DAY;
  const now: number[] = [];
  const kept: number[] = [];
  const at: number[] = [];
  for (let i = upTo(x, newest - 2 * days * DAY - 2 * DAY); i < x.length; i++) {
    const w = wall(x[i]!);
    if (w > end) now.push(i);
    else if (w > end - days * DAY) {
      const v = shift(x[i]!);
      // The spring gap can move a shifted time past the newest row, out of the current window.
      if (v <= newest) {
        kept.push(i);
        at.push(v);
      }
    }
  }
  if (now.length === x.length) return { ys: [s] };
  const order = kept.map((_, j) => j).sort((a, b) => at[a]! - at[b]! || a - b);
  const pick = (c: Col) => Float64Array.from(order, j => c[kept[j]!]!);
  const nowOf = (c: Col) => Float64Array.from(now, i => c[i]!);
  const current: Series = { ...s, x: nowOf(x), rows: nowOf(s.rows), ...columns(s, nowOf) };
  if (!kept.length) return { ys: [current] };
  return {
    ys: [
      current,
      { name: PREVIOUS, x: Float64Array.from(order, j => at[j]!), rows: pick(s.rows), ...columns(s, pick) },
    ],
    from: pick(x),
  };
}

/** Each series' values at the slot of its x in order, NaN where it has no row, the last row winning. */
function laid(ys: Series[], order: ArrayLike<number>, x: Col): Series[] {
  const at = new Map(Array.from(order, (v, i) => [v, i]));
  return ys.map(s => {
    const slots = Array.from(s.x, v => at.get(v)!);
    const lay = (c: Col) => {
      const out = new Float64Array(order.length).fill(Number.NaN);
      for (let i = 0; i < slots.length; i++) out[slots[i]!] = c[i]!;
      return out;
    };
    return { ...s, x, rows: lay(s.rows), ...columns(s, lay) };
  });
}

/** The core stacks row by row, so long series are laid over the sorted union of their x. */
function aligned(ys: Series[]): Series[] {
  const x = Float64Array.from(new Set(ys.flatMap(s => Array.from(s.x)))).sort();
  return laid(ys, x, x);
}

/** Wide data is one category per row; long data one per distinct x in order of first appearance, the last row winning. */
function categorical(
  { x: ax, ys, order: seen }: Assigned,
  zone: string | false,
  long: boolean,
  locale: Base['locale'],
): { categories: string[]; ys: Series[]; slots: ArrayLike<number> } {
  const name = namesOf(
    ax.kind,
    ax.categories,
    ys.map(s => s.x),
    zone,
    locale,
  );
  if (!long) {
    const xs = ys[0]?.x ?? [];
    const index = Float64Array.from(xs, (_, i) => i);
    return { categories: Array.from(xs, name), ys: ys.map(s => ({ ...s, x: index })), slots: xs };
  }
  const order = seen ?? [];
  return {
    slots: order,
    categories: order.map(name),
    ys: laid(
      ys,
      order,
      Float64Array.from(order, (_, i) => i),
    ),
  };
}

/** A series with the rows left out put back as missing, so that its rows are those of the data again. */
function whole(s: { x: Col; y: Col }, rows: number[] | undefined, length: number): { x: Col; y: Col } {
  if (!rows) return s;
  // A row without a y draws nothing; its x stays finite, as bars on WebGL measure from the first one.
  const x = new Float64Array(length).fill(s.x[0] ?? Number.NaN);
  const y = new Float64Array(length).fill(Number.NaN);
  rows.forEach((row, i) => {
    x[row] = s.x[i]!;
    y[row] = s.y[i]!;
  });
  return { x, y };
}

/** A sorted series' y put back in the order of its rows. */
function inRows(raw: Series, r: Placed): { x: Col; y: Col } {
  const { order } = r;
  if (!order) return { x: raw.x, y: r.y };
  const y = new Float64Array(order.length);
  order.forEach((row, i) => (y[row] = r.y[i]!));
  return { x: raw.x, y };
}

function overlays(
  p: Overlays,
  name: string,
  theme: Theme,
  y: Axis,
  xAt: (v: XValue) => number,
  onBand: boolean,
  lying: boolean,
): { under: Mark[]; over: Mark[] } {
  const neither = (what: string): never => {
    throw new Error(`${name}: ${what} takes x or y`);
  };
  const flat = (what: string): never => {
    throw new Error(`${name}: ${what} takes only x, in numbers, on a horizontal chart`);
  };
  const at = (v: XValue, what: string) => (!lying ? xAt(v) : typeof v === 'number' ? v : flat(what));
  const yAt = (v: number) => (y.to ? y.to(v, y) : v);
  const edge = (v: number) => (y.to && v <= 0 ? -Infinity : yAt(v));
  return {
    under: (p.zones ?? []).map((z, i) => {
      const o = { key: `zone:${i}`, text: z.text, color: z.color ?? theme.muted };
      if (z.x) {
        const [a, b] = [at(z.x[0], `zones[${i}]`), at(z.x[1], `zones[${i}]`)];
        const half = onBand ? 0.5 : 0;
        return zone(defined({ ...o, x1: Math.min(a, b) - half, x2: Math.max(a, b) + half }));
      }
      if (z.y)
        return lying ? flat(`zones[${i}]`) : zone(defined({ ...o, y1: edge(z.y[0]), y2: edge(z.y[1]) }));
      return neither(`zones[${i}]`);
    }),
    over: (p.rules ?? []).map((r, i) => {
      const o = { key: `rule:${i}`, text: r.text, dashed: r.dashed, color: r.color ?? theme.text };
      if (r.x !== undefined) return rule(defined({ ...o, x: at(r.x, `rules[${i}]`) }));
      if (r.y !== undefined) return lying ? flat(`rules[${i}]`) : rule(defined({ ...o, y: yAt(r.y) }));
      return neither(`rules[${i}]`);
    }),
  };
}

type Spread = {
  key: string;
  group: string;
  color: string;
  point?: Col;
  hitColor?: string | readonly string[];
} & ({ x: Col; y1: Col; y2: Col } | { y: Col; x1: Col; x2: Col });

/** Error bars that stand where bar() puts the dodged bars of the same series; lying ones the first on top. */
const dodged = (o: Spread): Mark => {
  const lying = 'y' in o;
  return {
    ...errorBars(o),
    arrange: {
      key: lying ? 'errorBars:lying:dodge' : 'errorBars:dodge',
      lay: members =>
        members.map(({ options }, i) => {
          const own = options as Spread;
          const [from, to] = bands('y' in own ? own.y : own.x, { slot: i, of: members.length });
          const mid = from.map((v, j) => (v + to[j]!) / 2);
          return errorBars({ ...own, ...(lying ? { y: mid } : { x: mid }) } as Spread);
        }),
    },
  };
};

type Last = { key: string; group: string; color: string; yAxis?: 'y2'; x: Col; y: Col; at: number };

/** A dot on row `at`, at `top` where a stack lifts it; it answers no pointer. */
const lastDot = (o: Last, top = o.y[o.at]!): Mark => {
  const { at, ...series } = o;
  const { gl: _, ...m } = dots({ ...series, x: [o.x[at]!], y: [top], r: [3] });
  return {
    ...m,
    options: o,
    prepare: (view, previous) => {
      const drawn = m.prepare(view, previous);
      // The dot is no row of its series, so selection passes it by; a select left out would paint its row 0.
      return { ...drawn, hit: undefined, row: undefined, select: () => {} };
    },
  };
};

/** A dot on each series' last point with a value; on stacked areas at the top of its layer, laid with the shown ones. */
const lastDots = (ys: Series[], colors: string[], stacked: boolean): Mark[] =>
  ys.flatMap((r, i) => {
    let at = r.y.length - 1;
    while (at >= 0 && !Number.isFinite(r.y[at])) at--;
    if (at < 0) return [];
    const o: Last = defined({
      key: `last:${stacked ? 'stack:' : ''}${r.name}`,
      group: r.name,
      color: colors[i]!,
      yAxis: r.yAxis,
      x: r.x,
      y: r.y,
      at,
    });
    if (!stacked) return [lastDot(o)];
    return [
      {
        ...lastDot(o),
        arrange: {
          key: `last:${stackKey('area', { yAxis: r.yAxis, stack: 'stack' })}`,
          lay: members => {
            const own = members.map(k => k.options as Last);
            return stack(own.map(k => k.y)).map(({ y2 }, j) => lastDot(own[j]!, y2[own[j]!.at]));
          },
        },
      },
    ];
  });

/** The row whose x is nearest, the last of equal ones; -1 where there is none. x ascends. */
function nearest(x: Col, v: number): number {
  const after = upTo(x, v);
  const next = x[after];
  if (next === undefined) return after - 1;
  return after && v - x[after - 1]! <= next - v ? after - 1 : upTo(x, next) - 1;
}

/** Bars that answer an x with the value of their nearest row; the columns are theirs with x ascending. */
function sampled(m: Mark, { x, y }: { x: Col; y: Col }, row: (i: number) => number): Mark {
  const { arrange } = m;
  return {
    ...m,
    rows: { x, at: i => y[i], row },
    sampleAtX: v => {
      const at = y[nearest(x, v)];
      return Number.isFinite(at) ? at : undefined;
    },
    ...(arrange && {
      arrange: {
        ...arrange,
        lay: members =>
          arrange.lay(members).map((d, i) => ({
            ...d,
            sampleAtX: v => members[i]!.sampleAtX!(v),
            rows: members[i]!.rows,
          })),
      },
    }),
  };
}

export function xy(
  name: string,
  kind: 'line' | 'area' | 'bar' | 'scatter' | 'combo' = 'line',
): Build<Shown<XyProps>> {
  return (p, { source: s, theme, palette, memo }) => {
    const zone = zoneOfX(name, p.xAxis, kind === 'bar');
    const keyed = zoneKey(zone);
    const scatter = kind === 'scatter';
    const rField = typeof p.r === 'number' ? undefined : p.r;
    const ticked = scatter && p.shape === 'tick';
    for (const [prop, on] of [
      ['a field of r', rField !== undefined],
      ['ring', p.ring !== undefined],
      ['shapes', p.shapes !== undefined],
    ] as const)
      if (ticked && on) throw new Error(`${name}: ${prop} does not apply to shape 'tick'`);
    if (scatter && p.tickWidth !== undefined) {
      if (!ticked) throw new Error(`${name}: tickWidth applies to shape 'tick' only`);
      asChart(name, () => widthOf('tickWidth', p.tickWidth));
    }
    const lying = kind === 'bar' && !!p.horizontal;
    if (kind === 'bar' && !lying && p.yAxis?.reverse)
      throw new Error(`${name}: yAxis.reverse applies to horizontal bars`);
    if (kind === 'bar' && p.follow !== undefined) throw new Error(`${name}: follow does not apply to bars`);
    if (lying && (list(p.y2).length || p.y2Axis !== undefined))
      throw new Error(
        `${name}: horizontal does not apply with y2 or y2Axis, as lying bars have one value axis`,
      );
    const barred = (i: number) => kind === 'bar' || !!p.barred?.[i];
    const combo = kind === 'combo';
    const spread = kind === 'area' ? undefined : p.errorBars;
    const color = kind === 'bar' ? p.color : undefined;
    const group = (kind === 'bar' || combo ? p.group : undefined) ?? undefined;
    const field = typeof group === 'string' ? group : undefined;
    if (group !== undefined) {
      if (!p.stack)
        throw new Error(`${name}: group needs stack: true. Pass stack: true, or leave out group.`);
      if (field !== undefined && p.series === undefined)
        throw new Error(
          `${name}: group as a field needs series. Pass group as an object by series id${combo ? '' : ', or series'}.`,
        );
      const y2Bars = list(p.y2).some((_, j) => barred(list(p.y).length + j));
      const off = spread
        ? 'errorBars'
        : color !== undefined
          ? 'color'
          : y2Bars
            ? combo
              ? 'y2Bars'
              : 'y2'
            : undefined;
      if (off) throw new Error(`${name}: group does not apply with ${off}. Leave out group or ${off}.`);
    }
    const compare = kind === 'line' && p.compare != null ? p.compare : undefined;
    const days = compare?.days;
    if (compare) {
      if (!(typeof days === 'number' && Number.isInteger(days) && days > 0))
        throw new Error(`${name}: compare.days takes a whole number of days above 0, not ${String(days)}`);
      const off =
        p.series !== undefined
          ? 'series'
          : p.stack
            ? 'stack'
            : list(p.y2).length
              ? 'y2'
              : p.cumulative
                ? 'cumulative'
                : undefined;
      if (off) throw new Error(`${name}: compare does not apply with ${off}. Leave out compare or ${off}.`);
    }
    const assigned = memo(
      'fields',
      [
        s,
        p.x,
        ...keysOf(p.y),
        p.series,
        rField,
        field,
        keyed,
        spread?.low,
        spread?.high,
        spread?.axis,
        color,
        ...keysOf(p.y2),
      ],
      () =>
        assign(
          s,
          { ...p, group: field, errorBars: spread, color, xAxis: inZone(zone) },
          scatter ? 'scatter' : 'xy',
          name,
          kind === 'bar',
        ),
    );
    const stacked = kind !== 'line' && !scatter && !!p.stack;
    const cumulative = !scatter && !!p.cumulative;
    if (spread && cumulative)
      throw new Error(
        `${name}: errorBars do not apply to running totals. Leave out cumulative or errorBars.`,
      );
    if (spread && stacked && assigned.ys.length > 1)
      throw new Error(`${name}: errorBars do not apply to stacked bars. Leave out stack or errorBars.`);
    if (
      color !== undefined &&
      (p.series !== undefined ||
        stacked ||
        Math.max(assigned.ys.length, list(p.y).length + list(p.y2).length) > 1)
    )
      throw new Error(
        `${name}: color takes one y, without series or stack. Leave out color, or pass colors for the series.`,
      );
    if (stacked && new Set(assigned.ys.filter((_, i) => barred(i)).map(r => r.yAxis)).size > 1)
      throw new Error(
        `${name}: stack does not apply to bars on both y and y2. Leave out stack or ${kind === 'bar' ? 'y2' : 'y2Bars'}.`,
      );
    const bars =
      kind === 'bar' || (combo && assigned.x.kind === 'text')
        ? memo('bars', [assigned, keyed, String(p.locale)], () =>
            categorical(assigned, zone, p.series !== undefined, p.locale),
          )
        : undefined;
    if (compare && s.length) {
      if (assigned.x.kind !== 'time')
        throw new Error(`${name}: compare needs dates on x, as it moves the earlier rows forward by days`);
      if (assigned.ys.length > 1 || assigned.ys[0]?.name === PREVIOUS)
        throw new Error(
          `${name}: compare takes one y, not named ${PREVIOUS}, the id of the earlier series. Pass one other field.`,
        );
    }
    const drawnRows: Placed[] =
      bars?.ys ??
      (scatter ? assigned.ys : undefined) ??
      memo('sorted', [assigned, stacked, combo], () =>
        stacked && p.series !== undefined ? aligned(assigned.ys) : sorted(assigned.ys, combo),
      );
    const only = drawnRows[0];
    const cmp =
      compare && only ? memo('compare', [only, days, keyed], () => compared(only, days!, zone)) : undefined;
    const placed: Placed[] = cmp?.ys ?? drawnRows;
    const prior = cmp?.from ? placed[1] : undefined;
    const { x: ax, y: ay } = assigned;
    const room =
      p.barred?.includes(true) && !bars
        ? memo('spacing', [placed], () => spacing(placed[0]?.x ?? [], ax.kind === 'time' ? DAY : 1))
        : undefined;
    const given = p.xAxis ?? {};
    const xa = room?.lone && !Array.isArray(given.domain) ? { ...given, domain: room.lone } : given;
    const ya = p.yAxis ?? {};
    const valued = lying ? xa : ya;
    const named = titleFrom((lying ? ya : xa).label, ax.label);
    const { label } = named;
    const categories = bars?.categories ?? ax.categories ?? [];
    const banded = !lying && (!!bars || ax.kind === 'text');
    if (banded && p.follow !== undefined) throw new Error(`${name}: follow does not apply to a text x`);
    if (lying) closed(ya.domain, `${name}: yAxis.domain`, 'categories');
    else if (banded || ax.kind === 'time')
      closed(xa.domain, `${name}: xAxis.domain`, banded ? 'categories' : 'dates');
    const x: Axis = lying
      ? linear(xa, ay.label, ay.titled)
      : banded
        ? band({ ...named, categories })
        : ax.kind === 'time'
          ? dates(xa, ax.label, zone)
          : linear(xa, ax.label);
    const scaled = (
      role: 'yAxis' | 'y2Axis',
      own: { label: string; titled?: true },
    ): Axis & { col?: LogAxis['col'] } => {
      const a = p[role];
      if (a?.scale !== 'log') return linear(a, own.label, own.titled);
      const owner = kind === 'area' ? 'area' : 'bar';
      const onY = list(p.y).length;
      const barsOn = role === 'yAxis' ? p.barred?.slice(0, onY) : p.barred?.slice(onY);
      if (kind === 'area' || kind === 'bar' || barsOn?.includes(true))
        throw new Error(
          `${name}: ${role}.scale 'log' does not apply, as ${owner}s start at zero, which it cannot show`,
        );
      if (a.step !== undefined) throw new Error(`${name}: ${role}.step does not apply to a log scale`);
      if (role === 'yAxis' && ay.categories)
        throw new Error(`${name}: yAxis.scale 'log' does not apply to a text y`);
      const { domain } = a;
      closed(domain, `${name}: ${role}.domain`, 'a log scale');
      if (Array.isArray(domain) && !domain.every(v => v > 0 && v < Infinity))
        throw new Error(`${name}: ${role}.domain must be above zero and finite on a log scale`);
      const t = titleFrom(a.label, own.label, own.titled);
      return { ...log(defined({ label: t.label, domain, format: a.format, fit: a.fit })), ...t };
    };
    const numeric = scaled('yAxis', ay);
    if (ay.categories) closed(ya.domain, `${name}: yAxis.domain`, 'categories');
    const down =
      lying || (scatter && s.length) ? topDown(name, lying || !!ay.categories, ya.reverse) : undefined;
    const y: typeof numeric = lying
      ? band({ ...named, categories, reverse: down })
      : ay.categories
        ? band({ ...titleFrom(ya.label, ay.label, ay.titled), categories: ay.categories, reverse: down })
        : numeric;
    const align = p.y2Axis?.align;
    if (align === 'zero' && assigned.y2) {
      const off =
        p.y2Axis?.scale === 'log'
          ? 'a log scale'
          : ya.scale === 'log'
            ? 'a log y'
            : ay.categories
              ? 'a text y'
              : undefined;
      if (off) throw new Error(`${name}: y2Axis.align 'zero' does not apply to ${off}`);
    }
    const y2 = assigned.y2 && { ...scaled('y2Axis', assigned.y2), ...(align && { align }) };
    const totals = cumulative
      ? memo('cumulative', [placed], () => placed.map(r => ({ ...r, y: cumulate(r.y) })))
      : placed;
    const ys = memo('ys', [totals, !!y.col, !!y2?.col], () =>
      totals.map(r => {
        const a = r.yAxis ? y2! : y;
        if (!a.col) return r;
        return assigned.lying ? { ...r, y: a.col(r.y) } : { ...r, ...columns(r, c => a.col!(c)) };
      }),
    );
    const xAt = (v: XValue): number => {
      const bySlot = <T>(n: T, slots: ArrayLike<T>) => {
        const i = Array.prototype.indexOf.call(slots, n);
        return i < 0 ? Number.NaN : i;
      };
      if (typeof v === 'string' && ax.kind === 'text') return bySlot(v, categories);
      const c = source([{ v }]).column('v', inZone(zone));
      const at = c.kind === 'text' ? Number.NaN : c.values[0]!;
      return bars ? bySlot(at, bars.slots) : at;
    };
    const { under, over } = overlays(p, name, theme, y, xAt, banded, lying);

    const number = numbersIn(p.locale);
    const formatOn = (axis: 'y' | 'y2' | undefined) => (axis === 'y2' ? p.y2Axis : valued)?.format ?? number;
    const written = kind === 'bar' ? p.text : undefined;
    const labels = numberOptions(written) ? formatter(`${name}: text`, written, p.locale, memo) : written;
    const ids = ys.map(r => r.name);
    const tinted = colorsFor(theme, p.colors, ids, palette);
    // The earlier series is the primary's colour, faded, unless colors names it by id.
    const faded = !!prior && !(p.colors && !Array.isArray(p.colors) && Object.hasOwn(p.colors, PREVIOUS));
    const colors = faded ? [tinted[0]!, tinted[0]!] : tinted;
    const lined = kind === 'line' || combo;
    const dashed = lined ? perSeries(name, 'dashes', p.dashes) : undefined;
    const dashes = lined
      ? bySeries(prior && Array.isArray(dashed) ? { [ids[0]!]: dashed[0] } : dashed, ids, i =>
          prior && i ? (p.dash ?? DASH) : p.dash,
        )
      : [];
    const labelOf = (r: Series, i: number) =>
      prior && i ? (compare!.label ?? 'Previous') : (r.label ?? r.name);
    const from = p.dashFrom;
    const dashFrom =
      lined && from !== undefined
        ? typeof from === 'number' || typeof from === 'string' || from instanceof Date
          ? xAt(from)
          : Number.NaN
        : undefined;
    const shapes =
      scatter && !ticked
        ? bySeries(perSeries(name, 'shapes', p.shapes), ids, () => p.shape).map(s =>
            s === 'dot' ? undefined : s,
          )
        : [];
    const radius = typeof p.r === 'number' ? p.r : 4;
    const radii =
      scatter && !ticked
        ? memo('radii', [ys, radius], () => ys.map(r => r.r ?? new Float64Array(r.x.length).fill(radius)))
        : undefined;
    const { cap, width } = spread ?? {};
    const stacks =
      group === undefined
        ? undefined
        : bySeries(typeof group === 'object' ? group : undefined, ids, i => ys[i]!.inGroup).map((g, i) =>
            g === undefined ? `series:${ids[i]}` : `group:${g}`,
          );
    const deps = [
      ys,
      stacked,
      ...(stacks ?? []),
      p.curve,
      p.join,
      p.fill,
      ticked ? radius : radii,
      p.alpha,
      p.ring,
      p.shape,
      p.tickWidth,
      ...shapes,
      // An equal copy of a list of numbers keeps the marks; anything else is keyed as itself, so line() still rejects it.
      ...dashes.flatMap((d): unknown[] =>
        Array.isArray(d) && d.every(n => typeof n === 'number') ? [true, String(d)] : [false, d],
      ),
      dashFrom,
      lined && p.hit,
      cmp,
      faded,
      prior && labelOf(prior, 1),
      cap,
      width,
      bars && theme.text,
      room?.width,
      labels,
      lying,
      ...(labels ? [valued.format, p.y2Axis?.format, p.locale] : []),
      ...colors,
      ...ys.map((_, i) => barred(i)),
    ];
    const tints = (r: Series, i: number) => r.colors?.map(c => c ?? colors[i]!);
    // A row with no value has its error bar answer at the middle of its ends as written, not of their logarithms.
    const pointOf = (r: Series, i: number) => {
      const t = totals[i]!;
      if (r === t) return r.y;
      const mid = (r.yAxis ? y2! : y).col!(Float64Array.from(t.y, (_, k) => middle(t.low![k]!, t.high![k]!)));
      return Float64Array.from(r.y, (v, k) => (Number.isFinite(v) ? v : mid[k]!));
    };
    const marks = memo('marks', deps, () => {
      const drawn = ys.map((r, i) => {
        if (scatter) {
          const at = {
            key: `series:${r.name}`,
            label: r.label ?? r.name,
            group: r.name,
            x: r.x,
            y: r.y,
            yAxis: r.yAxis,
            color: colors[i]!,
            alpha: p.alpha,
          };
          return ticked
            ? ticks(defined({ ...at, size: radius, width: p.tickWidth }))
            : asChart(name, () =>
                dots(
                  defined({ ...at, r: radii![i]!, ring: p.ring, shape: shapes[i] as DotShape | undefined }),
                ),
              );
        }
        const o = {
          key: `series:${r.name}`,
          label: labelOf(r, i),
          group: r.name,
          x: r.x,
          y: r.y,
          color: colors[i]!,
          curve: p.curve,
          join: p.join,
          ...(r.yAxis && { yAxis: r.yAxis }),
        };
        if (barred(i)) {
          // Clicks and `selected` number a bar by its row in the data.
          const own = combo
            ? whole(
                bars ? r : cumulative ? inRows(assigned.ys[i]!, r) : assigned.ys[i]!,
                assigned.rows,
                s.length,
              )
            : r;
          const drawn = bar({
            key: `series:${r.name}`,
            label: r.label ?? r.name,
            group: r.name,
            ...(lying ? { x: own.y, y: own.x, horizontal: true } : { x: own.x, y: own.y }),
            color: colors[i]!,
            ...(r.colors && { colors: tints(r, i)! }),
            ...(r.yAxis && { yAxis: r.yAxis }),
            ...(room && { width: room.width }),
            ...(stacks
              ? { stack: stacks[i]!, dodge: 'dodge' }
              : stacked
                ? { stack: 'stack' }
                : { dodge: 'dodge' }),
            ...(labels && {
              text: (row: number, v: number) => {
                if (labels === true) return formatOn(r.yAxis)(v);
                const src = r.rows[row]!;
                return labels(v, stacked || !Number.isFinite(src) ? undefined : src);
              },
            }),
          });
          if (!combo) return drawn;
          const kept = (i: number) => (bars ? i : (r.order?.[i] ?? i));
          return sampled(drawn, r, i => assigned.rows?.[kept(i)] ?? kept(i));
        }
        if (lined) {
          const earlier = !!prior && i === 1;
          const drawn = asChart(name, () =>
            line(
              defined({
                ...o,
                fill: p.fill,
                dash: dashes[i],
                dashFrom: earlier ? undefined : dashFrom,
                hit: p.hit,
                alpha: earlier && faded ? 0.5 : undefined,
              }),
            ),
          );
          // In the options too, which decide whether an update keeps the mark it replaces.
          return cmp ? { ...drawn, atRows: true, options: { ...drawn.options, atRows: true } } : drawn;
        }
        return area(
          defined({
            ...o,
            stack: stacked ? 'stack' : undefined,
            alpha: (!stacked || assigned.y2) && ys.length >= 2 ? 0.5 : undefined,
          }),
        );
      });
      const errors = ys.flatMap((r, i) => {
        if (!r.low || !r.high) return [];
        const common = defined({
          key: `errorBars:${r.name}`,
          group: r.name,
          color: bars ? theme.text : colors[i]!,
          alpha: prior && i === 1 && faded ? 0.5 : undefined,
          cap,
          width,
          // A hit on the stroke speaks in the colour of the bar it stands on.
          hitColor: bars ? (tints(r, i) ?? colors[i]!) : undefined,
        });
        if (assigned.lying) return [errorBars({ ...common, y: r.y, x1: r.low, x2: r.high, point: r.x })];
        const o: Spread = lying
          ? { ...common, y: r.x, x1: r.low, x2: r.high, point: pointOf(r, i) }
          : { ...common, x: r.x, y1: r.low, y2: r.high, point: pointOf(r, i) };
        return [bars && ys.length > 1 ? dodged(o) : errorBars(o)];
      });
      if (combo) drawn.sort((a, b) => +(b.type === 'bar') - +(a.type === 'bar'));
      return bars ? [...drawn, ...errors] : [...errors, ...drawn];
    });

    const spark = (kind === 'line' || kind === 'area') && p.sparkline;
    const ends =
      typeof spark === 'object' && spark.last
        ? memo('last', [ys, stacked, ...colors], () => lastDots(prior ? ys.slice(0, 1) : ys, colors, stacked))
        : [];
    const titled =
      !bars && ax.kind === 'time'
        ? memo('timeTitle', [ys, keyed, String(p.locale), p.xAxis?.unit], () =>
            timeTitle([...new Set(ys.map(r => r.x))], zone, false, p.locale, p.xAxis?.unit),
          )
        : number;
    const snapped =
      kind !== 'bar' && (combo || cumulative || cmp)
        ? memo('snapped', [ys, !!cmp], () => {
            const xs = [...new Set((cmp ? ys.slice(0, 1) : ys).map(r => r.x))];
            return xs.length === 1
              ? xs[0]!
              : Float64Array.from(new Set(xs.flatMap(x => Array.from(x)))).sort();
          })
        : undefined;
    const slots = new Map<string, string[]>();
    if (lying && !down)
      ids.forEach((id, i) => {
        const key = stacks?.[i] ?? (stacked ? '' : id);
        slots.set(key, [...(slots.get(key) ?? []), id]);
      });
    const text: Text = {
      lying,
      ...(slots.size && { order: [...slots.values()].reverse().flat() }),
      xLabel: label,
      x: (v: number) => (!banded && xa.format ? xa.format : text.title)(v),
      title: banded || lying ? v => bandTitle(categories, v) : titled,
      snap: v => (snapped ? (snapped[nearest(snapped, v)] ?? v) : v),
      value: (v, axis, observed) => {
        if (axis === 'y' && ay.categories) return bandTitle(ay.categories, v);
        const format = formatOn(axis);
        if ((axis === 'y2' ? p.y2Axis : ya)?.scale !== 'log') return format(v);
        const on = axis === 'y2' ? y2! : y;
        // A value back from its logarithm is off by a few ulps, so a row's own value is looked up.
        let best: number | undefined;
        let least = Math.abs(v) * 1e-12;
        for (const own of observed()) {
          const off = Math.abs(on.from!(on.to!(own, on), on) - v);
          if (off < least) [best, least] = [own, off];
        }
        return format(best ?? +v.toPrecision(13));
      },
      around: (x, axis) =>
        totals.flatMap(r => {
          if ((r.yAxis ?? 'y') !== axis) return [];
          const after = upTo(r.x, x);
          const rows = r.x[after - 1] === x ? [after - 1] : [after - 1, after];
          return rows.flatMap(i => r.y[i] ?? []);
        }),
      // A value its axis cannot plot, such as 0 on a log scale, is a gap, as a missing one.
      at: (id, row) => {
        const i = totals.findIndex(r => r.name === id);
        const own = totals[i]?.y[row ?? -1];
        if (own === undefined) return [];
        return [Number.isFinite(ys[i]!.y[row!]) ? own : NaN];
      },
      ...(cumulative && {
        added: (id: string, row: number) => {
          const r = placed.find(r => r.name === id);
          const own = r?.y[row];
          if (own === undefined || !Number.isFinite(own)) return '';
          const format = formatOn(r!.yAxis);
          return ` (${own < 0 ? '' : '+'}${format(own)})`;
        },
      }),
      ...(prior && {
        added: (id: string, row: number, paired?: (group: string) => number | undefined) => {
          const was = prior.y[row];
          if (id !== PREVIOUS || was === undefined) return '';
          const name = placed[0]!.name;
          const now = placed[0]!.y[paired?.(name) ?? text.row(name, prior.x[row]!)];
          const change =
            now !== undefined && Number.isFinite(now) && was !== 0
              ? Math.round(((now - was) / Math.abs(was)) * 100) / 100 || 0
              : Number.NaN;
          const by = Number.isFinite(change) ? `, ${change > 0 ? '+' : ''}${percent(p.locale)(change)}` : '';
          return ` (${text.title(cmp!.from![row]!)}${by})`;
        },
      }),
      row: (id, x) => {
        const at = placed.find(r => r.name === id)?.x ?? [];
        const after = upTo(at, x);
        return at[after - 1] === x ? after - 1 : -1;
      },
      axis: id => ys.find(r => r.name === id)?.yAxis ?? 'y',
      name: id => {
        const i = ys.findIndex(r => r.name === id);
        return i < 0 ? id : labelOf(ys[i]!, i);
      },
      // From the data, not the axis' column: an end a log y cannot plot is still written as the number it is.
      ends: (id, row) => {
        if (!spread) return '';
        const r = totals.find(r => r.name === id);
        const [lo, hi] = [r?.low?.[row ?? -1], r?.high?.[row ?? -1]];
        if (!Number.isFinite(lo) || !Number.isFinite(hi) || !Number.isFinite(text.at(id, row)[0])) return '';
        const end = assigned.lying ? text.x : formatOn(r!.yAxis);
        return ` (${end(lo!)} – ${end(hi!)})`;
      },
      alongX: !!assigned.lying,
      onBrush: p.onBrush,
    };
    const ref = memo<{ current?: Text }>('tooltip', [], () => ({}));

    const axesOf = <T extends { axes?: 'x' | 'y' | 'xy' }>(f: T | false, own?: 'y' | 'xy') =>
      f && own && !f.axes ? { ...f, axes: own } : f;
    const shown = featuresOf(p, ys.length);
    const features = {
      ...shown,
      zoom: axesOf(shown.zoom, lying ? 'y' : scatter ? 'xy' : undefined),
      brush: axesOf(on(p.brush), lying ? 'y' : undefined),
    };
    const adopt = () => void (ref.current = text);
    let shownX = Number.NaN;
    // A lying bar's hit has its value end at x and its band at y; its value is read from its row.
    const valueAt = (id: string, row: number | undefined, v: number) =>
      ref.current!.lying ? (ref.current!.at(id, row)[0] ?? v) : v;
    // An error bar over a row with no value of its own stands at the middle of its ends, which is not written.
    const own = (id: string, v: number, row?: number) => {
      const seen = ref.current!.at(id, row);
      return seen.length && !Number.isFinite(seen[0])
        ? '–'
        : ref.current!.value(v, ref.current!.axis(id), () => seen);
    };
    const seriesOf = (label: string, id: string) => label || ref.current!.name(id);
    const dotCells = (label: string, x: number, y: number, row: number | undefined, id: string) => {
      const { x: at, xLabel, ends, alongX } = ref.current!;
      const e = ends(id, row);
      return [
        { header: xLabel, value: at(x) + (alongX ? e : '') },
        { header: seriesOf(label, id), value: own(id, y, row) + (alongX ? '' : e) },
      ];
    };
    const barCells = (label: string, v: number, row: number | undefined, id: string) => [
      { header: ref.current!.xLabel, value: ref.current!.title(row!) },
      {
        header: seriesOf(label, id),
        value:
          own(id, valueAt(id, row, v), row) +
          ref.current!.ends(id, row) +
          (ref.current!.added?.(id, row!) ?? ''),
      },
    ];
    const said: Grouped = scatter
      ? {
          mode: 'nearest',
          text: (label, x, y, row, id) => {
            const [at, value] = dotCells(label, x, y, row, id);
            return `${value!.header}: ${at!.value}, ${value!.value}`;
          },
          cells: dotCells,
          key: x => (ref.current!.alongX ? undefined : x),
        }
      : kind === 'bar'
        ? {
            mode: 'nearest',
            text: (label, _x, v, row, id) => {
              const [at, value] = barCells(label, v, row, id);
              return `${at!.value} · ${value!.header}: ${value!.value}`;
            },
            cells: (label, _x, v, row, id) => barCells(label, v, row, id),
            key: (_x, row) => row!,
            lying: () => ref.current!.lying,
          }
        : {
            mode: 'x',
            xLabel: () => ref.current!.xLabel,
            snap: v => ref.current!.snap(v),
            title: v => ref.current!.title((shownX = v)),
            value: (v, axis, _label, id, at, paired) => {
              const { value, around, added, row } = ref.current!;
              const shown = value(v, axis, () => around(shownX, axis));
              return added ? shown + added(id, at ?? row(id, shownX), paired) : shown;
            },
          };
    return {
      options: {
        ...sizeOf(p),
        ...(lying && { valueAxis: 'x' as const }),
        theme,
        x,
        y,
        ...(y2 && { y2 }),
        marks: under.length || over.length || ends.length ? [...under, ...marks, ...over, ...ends] : marks,
      },
      ...((lying || ay.categories) && { down }),
      features,
      text: said,
      rowOf: (m, row) => {
        const i = ys.findIndex(r => m.key === `series:${r.name}`);
        if (i < 0) {
          const e = ys.findIndex(r => m.key === `errorBars:${r.name}`);
          return e < 0 ? undefined : ys[e]!.rows[row];
        }
        // A combo's bars already number their rows as the data does.
        return combo && barred(i) ? row : ys[i]!.rows[row];
      },
      adopt,
      use: () => {
        adopt();
        const drawn = install(features, said, () => ref.current!.order);
        if (features.brush)
          drawn.push(
            brush({
              ...features.brush,
              zoom: !!features.zoom,
              onSelect: range => ref.current!.onBrush?.(range),
            }),
          );
        return drawn;
      },
    };
  };
}

export const lineChart = easyChart('line', xy('lineChart'));
export const areaChart = easyChart('area', xy('areaChart', 'area'));
export const barChart = easyChart('bar', xy('barChart', 'bar'));
export const scatterChart = easyChart('scatter', xy('scatterChart', 'scatter'));
