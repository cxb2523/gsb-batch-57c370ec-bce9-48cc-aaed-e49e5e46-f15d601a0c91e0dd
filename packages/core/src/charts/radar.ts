import type { Grouped } from '../features/tooltip.js';
import { radar } from '../marks/radar.js';
import type { Col, Mark } from '../types.js';
import { defined, easyChart, featuresOf, given, install, noAxes, sizeOf } from './build.js';
import type { Build } from './controller.js';
import { colorsFor, namesOf, numbersIn } from './defaults.js';
import { idsOf, keysOf, list, reader, type Field } from './fields.js';
import type { Source } from './source.js';
import type { Base, Labelled } from './types.js';

type RadarFields<R> = { x?: Field<R>; y?: Labelled<Field<R>> | readonly Labelled<Field<R>>[] };
type RadarInput = Base & RadarFields<never> & { data?: unknown; max?: number; fill?: number };
type Picked = { axes: string[]; shapes: { id: string; label: string; values: Col }[] };

const NAME = 'radarChart';

function pick<R>(s: Source<R>, props: RadarFields<R>, locale: RadarInput['locale']): Picked {
  const { kinds, check, noNumbers, read, numeric, unlabel } = reader(s, NAME);
  if (!s.length) return { axes: [], shapes: [] };
  const p: RadarFields<R> =
    s.shape === 'numbers' ? { y: 'value' } : s.shape === 'pairs' ? { x: 'x', y: 'y' } : props;
  const { fields: named, labels } = unlabel(list(p.y ?? undefined), () => 'y');
  const pool = check([['x', p.x], ...named.map(f => ['y', f] as const)], ['y']);
  const x = p.x ?? pool.find(f => kinds.get(f) === 'text');
  const ys = named.length ? named : pool.filter(f => kinds.get(f) === 'number');
  if (!ys.length) noNumbers('y');
  const spokes = x === undefined ? undefined : read(x, 'the accessor x', 'x');
  const nameOf = spokes && namesOf(spokes.kind, spokes.categories, [spokes.values], true, locale);
  const given = named.length ? labels : [];
  const ids = idsOf(ys, given, i => `y${i + 1}`);
  return {
    axes: Array.from({ length: s.length }, (_, i) =>
      nameOf && Number.isFinite(spokes.values[i]) ? nameOf(spokes.values[i]!) : '',
    ),
    shapes: ys.map((f, i) => ({
      id: ids[i]!,
      label: given[i] ?? (typeof f === 'string' ? f : `y${i + 1}`),
      values: numeric(f, 'y', `${i + 1}`).values,
    })),
  };
}

export const build: Build<RadarInput> = (p, { source: s, theme, palette, memo }) => {
  if (s.length) {
    if (given(p, 'label') || given(p, 'value')) throw new Error(`${NAME}: use x and y, not label and value`);
    noAxes(p, NAME);
  }
  const picked = memo('fields', [s, p.x, ...keysOf(p.y ?? undefined), String(p.locale)], () =>
    pick(s, p, p.locale),
  );
  const { axes, shapes } = picked;
  const colors = colorsFor(
    theme,
    p.colors,
    shapes.map(r => r.id),
    palette,
  );
  const marks = memo('marks', [picked, p.max, p.fill, ...colors], (): Mark[] => {
    if (!shapes.length) return [];
    const series = shapes.map(({ id, ...r }, i) => ({
      ...r,
      key: `shape:${id}`,
      group: id,
      color: colors[i]!,
    }));
    const [grid, ...rest] = radar(defined({ axes, series, max: p.max, fill: p.fill }));
    return [{ ...grid!, key: 'radar-grid' }, ...rest];
  });
  const features = featuresOf({ ...p, zoom: false }, shapes.length);
  const shown = { ...picked, number: numbersIn(p.locale) };
  const ref = memo<{ current?: typeof shown }>('tooltip', [], () => ({}));
  const adopt = () => void (ref.current = shown);
  const valued = (v: number) => (Number.isFinite(v) ? ref.current!.number(v) : '–');
  const text: Grouped = {
    mode: 'nearest',
    text: (label, _x, v, row) => {
      const spoke = ref.current!.axes[row!];
      return `${spoke ? `${spoke} · ` : ''}${label}: ${valued(v)}`;
    },
    cells: (label, _x, v, row) => [
      { header: '', value: ref.current!.axes[row!] ?? '' },
      { header: label, value: valued(v) },
    ],
    key: (_x, row) => row!,
  };
  return {
    options: { ...sizeOf(p), theme, frame: 'polar', marks },
    features,
    text,
    rowOf: (_, row) => row,
    adopt,
    use: () => {
      adopt();
      return install(features, text);
    },
  };
};

export const radarChart = easyChart('radar', build);
