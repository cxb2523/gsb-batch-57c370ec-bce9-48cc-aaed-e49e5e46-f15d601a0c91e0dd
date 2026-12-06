import { bar } from '../marks/bar.js';
import type { Grouped } from '../features/tooltip.js';
import { box } from '../marks/box.js';
import { band } from '../scales/band.js';
import { numberText } from '../text.js';
import { bin, cumulate, fiveNumbers } from '../transforms.js';
import {
  defined,
  easyChart,
  featuresOf,
  given,
  install,
  linear,
  sizeOf,
  titleFrom,
  unfocused,
  type Shown,
} from './build.js';
import type { Build } from './controller.js';
import { formatNumber, namesOf, numbersIn, oneColor } from './defaults.js';
import { reader, type Field } from './fields.js';
import type { Source } from './source.js';
import type { Axes, Base, BoxPlotProps, HistogramProps } from './types.js';

type HistogramInput = Axes &
  Base & { data?: unknown; x?: Field<never> } & Pick<HistogramProps<undefined>, 'bins' | 'cumulative'>;
type Bins = ReturnType<typeof bin>;
type Counts = { label: string; bins: Bins; digits: number };

const HISTOGRAM = 'histogramChart';
const MAX_BINS = 1_000_000;

/** Two decimals at most, or as many as tell the edges of the narrowest bin apart. */
function edgeDigits({ x1, x2 }: Bins) {
  let narrowest = Infinity;
  for (let i = 0; i < x1.length; i++) {
    const w = x2[i]! - x1[i]!;
    if (w > 0 && w < narrowest) narrowest = w;
  }
  return Math.max(Math.ceil(-Math.log10(narrowest)) + 1, 2);
}

/** In full past the 20 decimals all engines take. */
function edgeFormat(digits: number, locale: Base['locale']) {
  if (digits > 20) return numberText(locale);
  const f = new Intl.NumberFormat((locale ?? 'en-US') as string[], { maximumFractionDigits: digits });
  return (v: number) => f.format(v);
}

function count<R>(s: Source<R>, named: Field<R> | undefined, by: HistogramInput['bins']): Counts | undefined {
  const { fail, check, sole, numeric } = reader(s, HISTOGRAM);
  if (!s.length) return undefined;
  if (s.shape === 'pairs')
    fail(
      'a list of pairs has no one list of values',
      'numbers, or rows or columns with a field of numbers for x',
    );
  if (typeof by === 'number' && by > MAX_BINS)
    throw new Error(`${HISTOGRAM}: ${formatNumber(by)} bins are over the limit of ${formatNumber(MAX_BINS)}`);
  const given = s.shape ? 'value' : named;
  const x = sole('x', given, check([['x', given]], ['x']));
  const bins = bin(numeric(x, 'x').values, by);
  return { label: typeof x === 'string' ? x : '', bins, digits: edgeDigits(bins) };
}

export const buildHistogram: Build<Shown<HistogramInput>> = (p, { source: s, theme, palette, memo }) => {
  if (s.length)
    for (const k of ['y', 'label', 'value'])
      if (given(p, k)) throw new Error(`${HISTOGRAM}: use x for the values counted, not ${k}`);
  if (given(p, 'follow')) throw new Error(`${HISTOGRAM}: follow does not apply to bins`);
  const color = oneColor(HISTOGRAM, theme, p.colors, palette);
  const { bins: by } = p;
  const picked = memo(
    'fields',
    [s, p.x, typeof by, ...(typeof by === 'object' ? Array.from(by) : [by])],
    () => count(s, p.x, by),
  );
  const features = featuresOf(p, 1);
  const share = p.cumulative === 'share';
  const running =
    picked && p.cumulative ? memo('cumulative', [picked], () => cumulate(picked.bins.y2)) : undefined;
  const total = running?.at(-1) || 1;
  const heights = running && share ? memo('share', [running], () => running.map(v => v / total)) : running;
  const number = numbersIn(p.locale);
  const shares =
    p.locale && new Intl.NumberFormat(p.locale as string[], { style: 'percent', maximumFractionDigits: 2 });
  const text = {
    picked,
    running,
    total,
    share,
    x: p.xAxis?.format ?? (picked && edgeFormat(picked.digits, p.locale)),
    y: p.yAxis?.format ?? number,
    number,
    percent: (v: number) =>
      shares ? shares.format(+formatNumber(v * 100) / 100) : `${formatNumber(v * 100)}%`,
  };
  const ref = memo<{ current?: typeof text }>('tooltip', [], () => ({}));
  const adopt = () => void (ref.current = text);
  // A bin's range, or for a running total its upper edge, then its count and, running, its share.
  const parts = (label: string, v: number, row: number) => {
    const { picked: shown, running: sums, total: all, share: shared, x, y, number, percent } = ref.current!;
    const { x1, x2 } = shown!.bins;
    if (!sums) return [`${x!(x1[row]!)} – ${x!(x2[row]!)}`, label, y(v)];
    const n = sums[row]!;
    return [
      `${row === x2.length - 1 ? '≤' : '<'} ${x!(x2[row]!)}`,
      label,
      shared ? number(n) : y(n),
      percent(n / all),
    ];
  };
  const said: Grouped = {
    mode: 'nearest',
    text: (label, _x, v, row) => {
      const [range, name, count, share] = parts(label, v, row!);
      return `${range} · ${name}: ${count}${share === undefined ? '' : `, ${share}`}`;
    },
    cells: (label, _x, v, row) => {
      const [range, name, count, share] = parts(label, v, row!);
      return [
        { header: ref.current!.picked!.label, value: range! },
        { header: name!, value: count! },
        ...(share === undefined ? [] : [{ header: 'share', value: share }]),
      ];
    },
  };
  return {
    options: {
      ...sizeOf(p),
      theme,
      x: linear(p.xAxis, picked?.label ?? ''),
      y: linear(p.yAxis, picked ? (running ? `cumulative ${share ? 'share' : 'count'}` : 'count') : ''),
      marks: picked
        ? [
            bar({
              key: 'histogram',
              label: 'count',
              ...picked.bins,
              ...(heights && { y2: heights }),
              color,
              gap: 1,
            }),
          ]
        : [],
    },
    features,
    text: said,
    unfocused: unfocused(HISTOGRAM),
    adopt,
    use: () => {
      adopt();
      return install(features, said);
    },
  };
};

type BoxFields<R> = { x?: Field<R> | null; y?: Field<R> };
type BoxInput = Base &
  BoxFields<never> & { data?: unknown } & Pick<BoxPlotProps<undefined>, 'fill' | 'xAxis' | 'yAxis'>;
type Boxes = {
  x: string;
  y: string;
  label: string;
  categories: string[];
  at: Float64Array;
  five: ReturnType<typeof fiveNumbers>;
};

const BOX_PLOT = 'boxPlotChart';

function boxes<R>(s: Source<R>, props: BoxFields<R>, locale: Base['locale']): Boxes | undefined {
  const { kinds, fail, check, sole, read, numeric } = reader(s, BOX_PLOT);
  if (!s.length) return undefined;
  const p: BoxFields<R> =
    s.shape === 'numbers' ? { y: 'value' } : s.shape === 'pairs' ? { x: 'x', y: 'y' } : props;
  const pool = check(
    [
      ['x', p.x ?? undefined],
      ['y', p.y],
    ],
    ['y'],
  );
  const y = sole('y', p.y, pool);
  const { values } = numeric(y, 'y');
  let x = p.x;
  if (x === undefined) {
    const texts = pool.filter(f => kinds.get(f) === 'text');
    const pass = 'or x: null for one box';
    if (texts.length > 1)
      fail(
        `${texts.map(f => `"${f}"`).join(', ')} are all fields of text, so x cannot be guessed`,
        `x as one of them, ${pass}`,
      );
    x = texts[0];
    if (x !== undefined) {
      const c = read(x, '', 'x');
      if (c.categories!.length === c.values.length - Array.from(c.values).filter(Number.isNaN).length)
        fail(
          `no value of "${x}" repeats, so every box would hold one row`,
          `x as the field of groups, ${pass}`,
        );
    }
  }
  const groups = new Map<number, number[]>();
  let categories = [''];
  if (x != null) {
    const by = read(x, 'the accessor x', 'x');
    for (let i = 0; i < s.length; i++) {
      const g = by.values[i]!;
      if (!Number.isFinite(g)) continue;
      const group = groups.get(g);
      if (group) group.push(values[i]!);
      else groups.set(g, [values[i]!]);
    }
    const name = namesOf(by.kind, by.categories, [by.values], true, locale);
    categories = Array.from(groups.keys(), name);
  }
  return {
    x: typeof x === 'string' ? x : '',
    y: typeof y === 'string' ? y : '',
    label: typeof y === 'string' ? y : 'y',
    categories,
    at: Float64Array.from(categories, (_, i) => i),
    five: fiveNumbers(x == null ? [values] : [...groups.values()]),
  };
}

export const buildBoxPlot: Build<Shown<BoxInput>> = (p, { source: s, theme, palette, memo }) => {
  if (s.length) {
    if (given(p, 'label') || given(p, 'value'))
      throw new Error(`${BOX_PLOT}: use x and y, not label and value`);
    for (const k of ['zoom', 'follow'])
      if (given(p, k)) throw new Error(`${BOX_PLOT}: ${k} does not apply to boxes`);
  }
  const color = oneColor(BOX_PLOT, theme, p.colors, palette);
  const picked = memo('fields', [s, p.x, p.y, String(p.locale)], () => boxes(s, p, p.locale));
  const features = featuresOf({ ...p, zoom: false }, 1);
  const text = { picked, value: p.yAxis?.format ?? numbersIn(p.locale) };
  const ref = memo<{ current?: typeof text }>('tooltip', [], () => ({}));
  const adopt = () => void (ref.current = text);
  const said: Grouped = {
    mode: 'nearest',
    text: (label, _x, _y, row) => {
      const { picked: shown, value } = ref.current!;
      const group = shown!.categories[row!];
      const numbers = Object.entries(shown!.five).map(([k, v]) => `${k} ${value(v[row!]!)}`);
      return `${group ? `${group} · ` : ''}${label}: ${numbers.join(', ')}`;
    },
    cells: (_label, _x, _y, row) => {
      const { picked: shown, value } = ref.current!;
      return [
        { header: shown!.x ?? '', value: shown!.categories[row!] ?? '' },
        ...Object.entries(shown!.five).map(([k, v]) => ({ header: k, value: value(v[row!]!) })),
      ];
    },
  };
  return {
    options: {
      ...sizeOf(p),
      theme,
      x: band({ ...titleFrom(p.xAxis?.label, picked?.x ?? ''), categories: picked?.categories ?? [] }),
      y: linear(p.yAxis, picked?.y ?? ''),
      marks: picked
        ? [
            box(
              defined({
                key: 'box',
                label: picked.label,
                x: picked.at,
                ...picked.five,
                color,
                fill: p.fill,
              }),
            ),
          ]
        : [],
    },
    features,
    text: said,
    unfocused: unfocused(BOX_PLOT),
    adopt,
    use: () => {
      adopt();
      return install(features, said);
    },
  };
};

export const histogramChart = easyChart('histogram', buildHistogram);
export const boxPlotChart = easyChart('boxPlot', buildBoxPlot);
