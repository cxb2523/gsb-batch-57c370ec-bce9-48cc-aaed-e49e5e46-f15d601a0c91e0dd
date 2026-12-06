import { gridChecked } from '../chart.js';
import { accessible } from '../features/a11y.js';
import { animate } from '../features/animate.js';
import { follow } from '../features/follow.js';
import { legend } from '../features/legend.js';
import { tabled } from '../features/table.js';
import { grouped, type Grouped } from '../features/tooltip.js';
import { zoom } from '../features/zoom.js';
import { time, type TimeAxis, type TimeOptions } from '../scales/time.js';
import { dark, light, type Theme } from '../theme.js';
import type { Axis, Feature, Internals, Mark, Options } from '../types.js';
import { systemZone, zoneFrom } from '../zone.js';
import {
  create,
  PASSED,
  refuse,
  type Build,
  type Context,
  type ControllerProps,
  type EasyChart,
} from './controller.js';
import type { Built } from '../marks/common.js';
import { formatter, numberOptions } from './defaults.js';
import { source, type Data, type Source, type Zone } from './source.js';
import type {
  AreaProps,
  Axes,
  BarProps,
  Base,
  BoxPlotProps,
  CandlestickProps,
  ComboProps,
  Following,
  FunnelProps,
  HeatmapProps,
  HistogramProps,
  Input,
  LineProps,
  PieProps,
  RadarProps,
  RadialBarProps,
  SankeyProps,
  ScatterProps,
  SecondAxis,
  SunburstProps,
  TreemapProps,
  XAxisProps,
  YAxisProps,
} from './types.js';

export const defined = <T extends object>(o: T) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

export const on = <T extends object>(v: boolean | T | undefined): T | false =>
  v === true ? ({} as T) : v || false;

export const sizeOf = (p: Base) =>
  defined({
    width: p.width,
    height: p.height,
    margin: p.margin,
    description: p.description,
    locale: p.locale,
    dim: p.dim === false ? 1 : (p.dim ?? 0.3),
  });

export const featuresOf = (p: Base & Pick<Axes, 'zoom'> & Following, listed: number) => ({
  tooltip: p.tooltip !== false,
  a11y: p.a11y !== false,
  table: p.table === true,
  legend: p.legend !== false && listed >= 2 && (typeof p.legend === 'object' ? p.legend : {}),
  zoom: on(p.zoom),
  follow: p.follow === true,
  animate: on(p.animate ?? true),
});

/** The marks with those whose id `order` names moved into its order, the rest in place. */
const ranked = (marks: readonly Mark[], order: readonly string[] | undefined) => {
  const at = order ? marks.flatMap((k, i) => (order.includes((k.group ?? k.label)!) ? [i] : [])) : [];
  const rank = (k: Mark) => order!.indexOf((k.group ?? k.label)!);
  const moved = at.map(i => marks[i]!).sort((a, b) => rank(a) - rank(b));
  const all = [...marks];
  at.forEach((i, j) => (all[i] = moved[j]!));
  return all;
};

/** A feature that reads the chart's marks in `order()`'s order, read each time: a legend of lying bars turned over by `yAxis.reverse`. */
const listedIn = (feature: Feature, order?: () => readonly string[] | undefined): Feature =>
  order
    ? chart =>
        feature(
          Object.assign(Object.create(chart) as Internals, { listed: () => ranked(chart.listed(), order()) }),
        )
    : feature;

export const install = (
  f: ReturnType<typeof featuresOf>,
  tip: Grouped,
  order?: () => readonly string[] | undefined,
): Feature[] =>
  [
    f.tooltip && grouped(tip),
    f.a11y && accessible(tip),
    f.table && tabled(tip),
    f.legend && listedIn(legend(f.legend), order),
    f.zoom && zoom(f.zoom),
    f.follow && follow(),
    f.animate && animate(f.animate),
  ].filter((x): x is Feature => !!x);

const blank = (text: string, backdrop: boolean): Built => ({
  type: 'empty',
  ...(backdrop && { backdrop }),
  key: 'empty',
  color: '',
  options: { text, backdrop },
  points: 0,
  channels: { x: [], y: [] },
  places: [],
  prepare: ({ left, top, width, height }) => ({
    labels: [{ x: left + width / 2, y: top + height / 2, text, priority: Infinity }],
    paint() {},
  }),
});

/** Writes `empty` in the frame while no mark but a rule or a zone is drawn. */
const withEmpty =
  <P extends ControllerProps>(build: Build<P>): Build<P> =>
  (p, context) => {
    const b = build(p, context);
    const { marks } = b.options;
    if (!p.empty || marks.some(m => !m.backdrop)) return b;
    // Beside rules or zones it is a backdrop, so the axes hold as without it; alone they reset as with no marks.
    return { ...b, options: { ...b.options, marks: [...marks, blank(p.empty, marks.length > 0)] } };
  };

/** An axis whose `format` given as options has been made a function. */
export type Formatted<A> = A extends object ? Omit<A, 'format'> & { format?: (v: number) => string } : A;
type Visible<P, K extends string> = P extends { [k in K]?: infer A }
  ? { [k in K]?: Formatted<Exclude<A, false>> }
  : unknown;
/** Props as a builder gets them: an axis given as `false` arrives as `{}` and is hidden once built. */
export type Shown<P> = P extends unknown
  ? Omit<P, 'xAxis' | 'yAxis' | 'y2Axis'> & Visible<P, 'xAxis'> & Visible<P, 'yAxis'> & Visible<P, 'y2Axis'>
  : never;

const SHOWN = Object.freeze({});
const FITTED = Object.freeze({ domain: 'data' });
const ROLES = ['xAxis', 'yAxis', 'y2Axis'] as const;
const withAxes =
  <P extends ControllerProps>(name: string, build: Build<Shown<P>>, sparks: boolean): Build<P> =>
  (p, context) => {
    const { xAxis, yAxis, y2Axis, grid, legend, sparkline } = p as Axes & SecondAxis & LineProps<never>;
    const spark = sparks && !!sparkline;
    // A sparkline fits the axes the app does not give to the data and hides them.
    const off = (a: unknown) => (spark ? !a : a === false);
    const shown: Record<string, unknown> = {
      ...p,
      ...(xAxis === false && { xAxis: SHOWN }),
      ...(yAxis === false && { yAxis: SHOWN }),
      ...(spark && {
        ...Object.fromEntries(ROLES.filter(k => !p[k as keyof P]).map(k => [k, FITTED])),
        legend: legend ?? false,
      }),
    };
    const optioned = ROLES.filter(k => numberOptions((shown[k] as YAxisProps | undefined)?.format));
    for (const k of optioned) {
      const a = shown[k] as YAxisProps & { format: Intl.NumberFormatOptions };
      shown[k] = { ...a, format: formatter(`${name}: ${k}.format`, a.format, p.locale, context.memo) };
    }
    const b = build(shown as Shown<P>, context);
    for (const k of optioned) {
      const a = b.options[k === 'xAxis' ? 'x' : k === 'yAxis' ? 'y' : 'y2'];
      if (a && ('utc' in a || 'categories' in a))
        throw new Error(
          `${name}: ${k}.format as options does not apply to ${'utc' in a ? 'dates' : 'categories'}. Pass a function.`,
        );
    }
    const hide = (a: Axis | undefined, off: boolean) => (off && a ? { ...a, hidden: true } : a);
    const { y, y2 } = b.options;
    const rotate = xAxis ? xAxis.rotate : undefined;
    const x = b.options.x && rotate !== undefined ? { ...b.options.x, rotate } : b.options.x;
    return {
      ...b,
      options: defined({
        ...b.options,
        x: hide(x, off(xAxis)),
        y: hide(y, off(yAxis)),
        y2: hide(y2, spark && !y2Axis),
        grid: gridChecked(spark ? (grid ?? false) : grid),
        ...(spark && { compact: true }),
      }),
    };
  };

/**
 * An axis' name and title from the app's `label`: a string is both, `false` hides the title, and left out the axis
 * is named `name` with no title, unless `own` says the name is a series' own label, which titles it.
 */
export const titleFrom = (
  given: string | false | undefined,
  name: string,
  own = false,
): Pick<Axis, 'label' | 'title'> =>
  typeof given === 'string'
    ? { label: given }
    : { label: name, ...((given === false || !own) && !!name && { title: false as const }) };

export const linear = (a: Formatted<YAxisProps> | undefined, name: string, own = false): Axis =>
  defined({
    domain: a?.domain ?? 'nice',
    ...titleFrom(a?.label, name, own),
    step: a?.step,
    format: a?.format,
    fit: a?.fit,
  });

/**
 * The zone of an easy chart's dates: a name, or `false` for the system's zone, read at each build; bars' date
 * categories are UTC unless given `timeZone`.
 */
export const zoneOfX = (name: string, a: XAxisProps | undefined, bars = false): string | false => {
  const zone = zoneFrom(`${name}: xAxis.`, a?.utc, a?.timeZone);
  if (bars && a?.timeZone === undefined) return 'UTC';
  return zone === true ? 'UTC' : zone;
};

/** A memo key for a zone: the system's zone, read through Date, is not the same formatter as its name. */
export const zoneKey = (zone: string | false): string => (zone === false ? `${systemZone()} local` : zone);

export const inZone = (zone: string | false): Zone => (zone === false ? { utc: false } : { timeZone: zone });

export const dates = (a: Formatted<XAxisProps> | undefined, name: string, zone: string | false): Axis => {
  const t = titleFrom(a?.label, name);
  const axis: TimeAxis = {
    ...time({
      label: t.label,
      ...inZone(zone),
      format: a?.format,
      fit: a?.fit,
      ...(Array.isArray(a?.domain) && { domain: a.domain }),
      ...(a?.unit && { unit: a.unit, every: a.every }),
    } as TimeOptions),
    utc: a?.utc ?? zone === 'UTC',
  };
  return { ...axis, ...t };
};

export const given = (p: object, k: string) => (p as Record<string, unknown>)[k] !== undefined;

export const unfocused = (name: string) =>
  `${name}: focused does not apply, as its ids are the parts of one mark`;

export function noAxes(p: object, name: string) {
  for (const k of ['xAxis', 'yAxis', 'grid', 'zoom', 'follow'])
    if (given(p, k)) throw new Error(`${name}: ${k} does not apply, as there are no axes`);
}

const themeFor = (t: Base['theme']): Theme | undefined =>
  t === 'light' ? light : t === 'dark' ? dark : t === 'auto' ? undefined : t;

/** The options plot() would get, without an element: a theme of 'auto' builds with the light theme and leaves it out. */
function specOf<P extends ControllerProps>(build: Build<P>, p: P): Options {
  const theme = themeFor(p.theme);
  const context: Context = {
    source: source(p.data as Data | null | undefined) as Source<never>,
    theme: theme ?? light,
    memo: (_name, _deps, make) => make(),
  };
  const b = build(p, context);
  refuse(p, b);
  const passed = Object.fromEntries(
    [...PASSED].filter(k => p[k as keyof P] !== undefined).map(k => [k, p[k as keyof P]]),
  );
  const given = !theme && b.options.theme === light ? undefined : b.options.theme;
  return defined({ ...b.options, theme: given, ...passed, use: b.use() }) as Options;
}

export type Kinds<D> = {
  line: LineProps<D>;
  area: AreaProps<D>;
  bar: BarProps<D>;
  scatter: ScatterProps<D>;
  pie: PieProps<D>;
  funnel: FunnelProps<D>;
  radialBar: RadialBarProps<D>;
  radar: RadarProps<D>;
  heatmap: HeatmapProps<D>;
  histogram: HistogramProps<D>;
  boxPlot: BoxPlotProps<D>;
  candlestick: CandlestickProps<D>;
  combo: ComboProps<D>;
  sankey: SankeyProps<D>;
  treemap: TreemapProps;
  sunburst: SunburstProps;
};
type Supplied<K extends keyof Kinds<never>, D = Input | undefined> = D extends unknown ? Kinds<D>[K] : never;
type Later<K extends keyof Kinds<never>> = Omit<EasyChart<never>, 'update'> & {
  update<D extends Input | undefined = undefined>(props: Partial<Kinds<D>[K]> & { data?: D | null }): void;
};
type ChartOf<K extends keyof Kinds<never>, D> = [D] extends [undefined | readonly never[]]
  ? K extends 'treemap' | 'sunburst'
    ? EasyChart<Kinds<D>[K]>
    : Later<K>
  : EasyChart<Kinds<D>[K]>;

export function easyChart<K extends keyof Kinds<never>>(kind: K, drawn: Build<Shown<Supplied<K>>>) {
  const build = withEmpty(withAxes(`${kind}Chart`, drawn as never, kind === 'line' || kind === 'area'));
  return Object.assign(
    <D extends Input | undefined = undefined>(el: HTMLElement, props: Kinds<D>[K]): ChartOf<K, D> =>
      create(el, props as never, build as Build<never>) as unknown as ChartOf<K, D>,
    {
      spec: <D extends Input | undefined = undefined>(props: Kinds<D>[K]) =>
        specOf(build as Build<never>, props as never),
    },
  );
}
