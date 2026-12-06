import { arcs, sliceEnds } from '../marks/arcs.js';
import { firstShares, funnel } from '../marks/funnel.js';
import { widthOf } from '../marks/common.js';
import { radialBars } from '../marks/radialBars.js';
import type { Grouped } from '../features/tooltip.js';
import { percent } from '../text.js';
import type { Col, Mark, Options } from '../types.js';
import { defined, easyChart, featuresOf, given, install, noAxes, sizeOf, unfocused } from './build.js';
import type { Build } from './controller.js';
import { colorsFor, namesOf, numbersIn } from './defaults.js';
import { reader, type Field } from './fields.js';
import type { Source } from './source.js';
import type { Base, FunnelProps, PieProps, RadialBarProps } from './types.js';

type PartFields<R> = { label?: Field<R>; value?: Field<R> };
type PartInput = Base & PartFields<never> & { data?: unknown };
type Picked = { label: string; name: string; values: Col; labels?: string[] };
type Part = { key: string; label: string; values: Col; labels?: string[]; colors: string[] };

function pick<R>(
  s: Source<R>,
  p: PartFields<R>,
  name: string,
  locale: PartInput['locale'],
): Picked | undefined {
  const { kinds, check, sole, read, numeric } = reader(s, name);
  if (!s.length) return undefined;
  const given: PartFields<R> =
    s.shape === 'numbers' ? { value: 'value' } : s.shape === 'pairs' ? { label: 'x', value: 'y' } : p;
  const pool = check(
    [
      ['label', given.label],
      ['value', given.value],
    ],
    ['value'],
  );
  const label = given.label ?? pool.find(f => kinds.get(f) === 'text');
  const value = sole('value', given.value, pool);
  const { values } = numeric(value, 'value');
  const named = label === undefined ? undefined : read(label, 'the accessor label', 'label');
  const nameOf = named && namesOf(named.kind, named.categories, [named.values], true, locale);
  return {
    label: typeof value === 'string' ? value : 'value',
    name: typeof label === 'string' ? label : 'name',
    values,
    ...(named && { labels: Array.from(named.values, v => (Number.isFinite(v) ? nameOf!(v) : '')) }),
  };
}

function reject(p: PartInput, name: string) {
  if (given(p, 'x') || given(p, 'y')) throw new Error(`${name}: use label and value, not x and y`);
  noAxes(p, name);
}

function parts<P>(
  kind: string,
  frame: Options['frame'],
  draw: (part: Part, props: P) => Mark,
  share?: (values: Col) => (row: number) => number,
): Build<PartInput & P> {
  const name = `${kind}Chart`;
  return (p, { source: s, theme, palette, memo }) => {
    if (s.length) reject(p, name);
    const picked = memo('fields', [s, p.label, p.value, String(p.locale)], () => pick(s, p, name, p.locale));
    const features = featuresOf({ ...p, zoom: false }, picked?.labels?.length ?? 0);
    const shown = picked && {
      ...picked,
      number: numbersIn(p.locale),
      percent: percent(p.locale),
      share: share?.(picked.values),
    };
    const ref = memo<{ current?: typeof shown }>('tooltip', [], () => ({}));
    const adopt = () => void (ref.current = shown);
    const text: Grouped = {
      mode: 'nearest',
      text: (label, _x, _y, row) => {
        const { label: own, values, number } = ref.current!;
        return `${label || own}: ${number(values[row!]!)}`;
      },
      cells: (label, _x, _y, row) => {
        const { label: own, name, values, number, percent: of, share } = ref.current!;
        return [
          { header: name, value: label || own },
          { header: own, value: number(values[row!]!) },
          ...(share ? [{ header: 'share', value: of(share(row!)) }] : []),
        ];
      },
    };
    return {
      options: {
        ...sizeOf(p),
        theme,
        frame,
        marks: picked
          ? [
              draw(
                defined({
                  key: kind,
                  label: picked.label,
                  values: picked.values,
                  labels: picked.labels,
                  colors: colorsFor(theme, p.colors, picked.labels ?? picked.values.length, palette),
                }),
                p,
              ),
            ]
          : [],
      },
      features,
      text,
      rowOf: (_, row) => row,
      unfocused: unfocused(name),
      adopt,
      use: () => {
        adopt();
        return install(features, text);
      },
    };
  };
}

const shown = (text: boolean | 'outside' | undefined) => (text === false ? undefined : true);

const pieParts = parts(
  'pie',
  'polar',
  (part, p: Pick<PieProps<undefined>, 'inner' | 'text' | 'sweep' | 'center' | 'stroke' | 'strokeWidth'>) =>
    arcs(
      defined({
        ...part,
        inner: p.inner,
        text: shown(p.text),
        outside: p.text === 'outside' || undefined,
        sweep: p.sweep,
        center: p.center,
        stroke: p.stroke,
        strokeWidth: p.strokeWidth,
      }),
    ),
  values => {
    let ends: Float64Array | undefined;
    return row => (ends ??= sliceEnds(values))[row]! - (ends[row - 1] ?? 0);
  },
);
export const pieBuild: typeof pieParts = (p, c) => {
  widthOf('strokeWidth', p.strokeWidth);
  if (typeof p.text === 'string' && p.text !== 'outside')
    throw new Error(
      `pieChart: text takes true, false or 'outside', not "${String(p.text)}". Pass one of those.`,
    );
  return pieParts(p, c);
};
export const funnelBuild = parts(
  'funnel',
  'blank',
  (part, p: Pick<FunnelProps<undefined>, 'text' | 'fill'>) =>
    funnel(defined({ ...part, text: shown(p.text), fill: p.fill })),
  firstShares,
);
export const radialBarBuild = parts(
  'radialBar',
  'polar',
  (part, p: Pick<RadialBarProps<undefined>, 'max' | 'sweep' | 'inner'>) =>
    radialBars(defined({ ...part, max: p.max, sweep: p.sweep, inner: p.inner })),
);
export const pieChart = easyChart('pie', pieBuild);
export const funnelChart = easyChart('funnel', funnelBuild);
export const radialBarChart = easyChart('radialBar', radialBarBuild);
