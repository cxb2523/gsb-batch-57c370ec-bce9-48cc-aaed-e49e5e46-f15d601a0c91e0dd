import { afterEach, expect, expectTypeOf, onTestFinished, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { easyChart, type Shown } from '../src/charts/build.js';
import { create, type Build, type ControllerProps, type EasyChart } from '../src/charts/controller.js';
import {
  areaChart,
  barChart,
  equal,
  lineChart,
  mount,
  scatterChart,
  type AreaChartProps,
  type BarChartProps,
  type EasyChart as PublicChart,
  type LineChartProps,
  type ScaledY2AxisProps,
  type ScaledYAxisProps,
  type ScatterChartProps,
  type XAxisProps,
  type Y2AxisProps,
  type YAxisProps,
} from '../src/charts/index.js';
import {
  sankeyBuild,
  sankeyChart,
  sunburstBuild,
  sunburstChart,
  treemapBuild,
  treemapChart,
} from '../src/charts/flow.js';
import {
  funnelBuild,
  funnelChart,
  pieBuild,
  pieChart,
  radialBarBuild,
  radialBarChart,
} from '../src/charts/parts.js';
import { build as candlestickBuild, candlestickChart } from '../src/charts/candlestick.js';
import { boxPlotChart, buildBoxPlot, buildHistogram, histogramChart } from '../src/charts/distribution.js';
import { build as heatmapBuild, fits, heatmapChart } from '../src/charts/heatmap.js';
import { build as comboBuild, comboChart } from '../src/charts/combo.js';
import { build as radarBuild, radarChart } from '../src/charts/radar.js';
import { xy } from '../src/charts/xy.js';
import { calendar } from '../src/zone.js';
import { bandTitle, colorsFor, formatNumber, formatter, themeOf, timeTitle } from '../src/charts/defaults.js';
import { assign, type Assigned, type Family, type FieldProps } from '../src/charts/fields.js';
import { source, type Data, type Source } from '../src/charts/source.js';
import { copied, sameData } from '../src/equal.js';
import { captures } from '../src/chart.js';
import type {
  AreaProps,
  Axes,
  ComboProps,
  Base,
  HeatmapProps,
  Input,
  PieProps,
  RadarProps,
  ScatterProps,
} from '../src/charts/types.js';
import {
  a11y,
  band,
  bin,
  dots,
  fiveNumbers,
  gradient,
  legend,
  line,
  plot,
  sequential,
  table as tableOf,
  time,
  toBlob,
  tooltip,
  type Nested,
  whenSettled,
  zoom,
} from '../src/index.js';
import type { BandAxis } from '../src/scales/band.js';
import type { BarOptions } from '../src/marks/bar.js';
import type { ColorScale } from '../src/scales/color.js';
import type { Axis, Col, Feature, Hit, Hover, Internals, Layout, Mark, Options, Span } from '../src/types.js';
import { palette, paletteDark } from '../src/paint.js';
import { dark, light, type Theme } from '../src/theme.js';
import {
  click,
  decode,
  doubleClick,
  drag,
  entriesOf,
  host,
  hover,
  leaderRuns,
  middleOf,
  nextFrame,
  pixel,
  tap,
  swatchOf,
  tipOf,
  tipRowsOf,
  twoFrames,
  wheel,
} from './helpers.js';
import { dataOf, groupOf, keys, said, viewData } from './keyboard.js';

afterEach(() => {
  vi.restoreAllMocks();
});

const values = (s: ReturnType<typeof source>, f: string) => Array.from(s.column(f).values);

test('rows give their length, fields and columns', () => {
  const s = source([
    { a: 1, b: 'x' },
    { a: 2, b: 'y' },
  ]);
  expect(s.length).toBe(2);
  expect(s.fields()).toEqual(['a', 'b']);
  expect(s.column('a').kind).toBe('number');
  expect(values(s, 'a')).toEqual([1, 2]);
  expect(s.column('b')).toMatchObject({ kind: 'text', categories: ['x', 'y'] });
  expect(values(s, 'b')).toEqual([0, 1]);
});

test('rows: fields are the keys of the first 100 rows in order of first appearance', () => {
  const rows: Record<string, number>[] = Array.from({ length: 101 }, () => ({ b: 1 }));
  rows[3] = { a: 1, b: 1 };
  rows[99] = { b: 1, late: 1 };
  rows[100] = { b: 1, never: 1 };
  expect(source(rows).fields()).toEqual(['b', 'a', 'late']);
});

test('columns give the same interface and borrow numeric typed arrays', () => {
  const t = new Float64Array([1, 2, 3]);
  const w = new Float32Array([4, 5, 6]);
  const s = source({ t, v: [1, 2, 3], w });
  expect(s.length).toBe(3);
  expect(s.fields()).toEqual(['t', 'v', 'w']);
  expect(s.column('t')).toEqual({ kind: 'number', values: t });
  expect(s.column('t').values).toBe(t);
  expect(s.column('w').values).toBe(w);
  expect(s.column('v').kind).toBe('number');
  expect(values(s, 'v')).toEqual([1, 2, 3]);
});

test('columns of unequal length throw naming both fields and lengths', () => {
  expect(() => source({ t: new Float64Array(3), v: [1, 2] }).column('v')).toThrow(/"t" has 3.*"v" has 2/);
});

test('every plotted column is checked against the length, not only the first', () => {
  const data = { a: [1, 2], b: [3, 4] };
  expect(source(data).length).toBe(2);
  data.a.push(5);
  data.b.push(6);
  expect(source(data).length).toBe(3);
  data.b.push(7);
  expect(() => source(data).column('b')).toThrow(/"a" has 3.*"b" has 4/);
});

test('a number array has the single field value', () => {
  const s = source([3, 5, 2]);
  expect(s.fields()).toEqual(['value']);
  expect(values(s, 'value')).toEqual([3, 5, 2]);
  const f = new Float32Array([1, 2]);
  const typed = source(f);
  expect(typed.fields()).toEqual(['value']);
  expect(typed.column('value').values).toBe(f);
  expect(() => typed.column('nope')).toThrow(/No field "nope"/);
  expect(() => typed.kind('nope')).toThrow(/No field "nope"/);
});

test('an array-like of numbers has the single field value; a column named length is still a column', () => {
  const s = source({ 0: 3, 1: 5, length: 2 });
  expect(s.length).toBe(2);
  expect(s.fields()).toEqual(['value']);
  expect(values(s, 'value')).toEqual([3, 5]);
  const c = source({ length: [1, 2], x: [3, 4] });
  expect(c.fields()).toEqual(['length', 'x']);
  expect(values(c, 'length')).toEqual([1, 2]);
});

test('fields are read only from own properties', () => {
  const rows: Record<string, unknown>[] = [{}, { toString: 7 }];
  const s = source(rows);
  expect(s.fields()).toEqual(['toString']);
  expect(values(s, 'toString')).toEqual([Number.NaN, 7]);
  const cols = Object.assign(Object.create({ t: new Float64Array([1]) }), { a: [1] });
  expect(() => source(cols).column('t')).toThrow(/No field "t"/);
});

test('pairs have the fields x and y', () => {
  const s = source([
    [0, 1],
    [1, 4],
  ]);
  expect(s.fields()).toEqual(['x', 'y']);
  expect(values(s, 'x')).toEqual([0, 1]);
  expect(values(s, 'y')).toEqual([1, 4]);
});

test('a pair of another arity, or a row that is neither an object nor a pair, throws naming the index', () => {
  expect(() =>
    source([
      [0, 1],
      [1, 2, 3],
    ]).column('x'),
  ).toThrow(/Row 1/);
  expect(() => source([{ a: 1 }, 5]).fields()).toThrow(/Row 1/);
  expect(() => source(['a', 'b']).fields()).toThrow(/Row 0/);
  expect(() => pick(['a', 'b'])).toThrow(/^lineChart: Row 0 is neither/);
  expect(() => pick([null, { a: 1, b: 2 }])).toThrow(/^lineChart: Row 0 is neither/);
});

test('an infinite value in a borrowed typed column is missing, as in a plain array', () => {
  expect(values(source({ y: new Float64Array([1, Infinity, -Infinity]) }), 'y')).toEqual([1, NaN, NaN]);
});

test('no data gives length 0 and no fields', () => {
  for (const data of [undefined, null, []]) {
    const s = source(data);
    expect(s.length).toBe(0);
    expect(s.fields()).toEqual([]);
    expect(s.column('x').values.length).toBe(0);
  }
});

test('a typed column holding only NaN has no kind but is still borrowed', () => {
  const t = new Float64Array([Number.NaN, Number.NaN]);
  const s = source({ t });
  expect(s.kind('t')).toBeUndefined();
  expect(s.column('t').values).toBe(t);
});

test('missing values become NaN and do not decide the kind', () => {
  const s = source([
    { n: null, t: undefined, m: '' },
    { n: 1, t: 'a', m: Number.NaN },
    { n: Number.NaN, t: 2, m: 3 },
    { n: '', t: null, m: 'later text' },
  ]);
  expect(s.column('n').kind).toBe('number');
  expect(values(s, 'n')).toEqual([Number.NaN, 1, Number.NaN, Number.NaN]);
  expect(s.column('t')).toMatchObject({ kind: 'text', categories: ['a'] });
  expect(values(s, 't')).toEqual([Number.NaN, 0, Number.NaN, Number.NaN]);
  expect(values(s, 'm')).toEqual([Number.NaN, Number.NaN, 3, Number.NaN]);
});

test('unplottable fields have no kind and throw when read; all-missing fields are NaN numbers', () => {
  const s = source([
    { flag: true, obj: { a: 1 }, empty: null },
    { flag: false, obj: { a: 2 }, empty: '' },
  ]);
  expect(s.kind('flag')).toBeUndefined();
  expect(s.kind('obj')).toBeUndefined();
  expect(() => s.column('flag')).toThrow(/"flag"/);
  expect(() => s.column('obj')).toThrow(/"obj"/);
  expect(s.kind('empty')).toBeUndefined();
  expect(s.column('empty').kind).toBe('number');
  expect(values(s, 'empty')).toEqual([Number.NaN, Number.NaN]);
});

test('Date values are time in milliseconds; an invalid Date is missing', () => {
  const s = source([{ d: new Date(Number.NaN) }, { d: new Date(86_400_000) }]);
  expect(s.kind('d')).toBe('time');
  expect(values(s, 'd')).toEqual([Number.NaN, 86_400_000]);
});

const times = (strings: unknown[], utc?: boolean) =>
  Array.from(source({ t: strings }).column('t', utc === undefined ? undefined : { utc }).values);

test('Dates and ISO strings with a zone are exact whatever the zone setting', () => {
  const d = [new Date(Date.UTC(2026, 10, 22, 10)), '2026-11-22T10:00:00Z', '2026-11-22T10:00+02:00'];
  const want = [Date.UTC(2026, 10, 22, 10), Date.UTC(2026, 10, 22, 10), Date.UTC(2026, 10, 22, 8)];
  expect(source({ t: d }).kind('t')).toBe('time');
  expect(times(d, true)).toEqual(want);
  expect(times(d, false)).toEqual(want);
  expect(times(['2026-11-22T10:00:01.25-05:30'])).toEqual([Date.UTC(2026, 10, 22, 15, 30, 1, 250)]);
});

test('ISO strings without a zone are UTC by default', () => {
  const s = ['2026-11-22', '2026-11-22T10:00', '2026-11-22 10:00'];
  const want = [Date.UTC(2026, 10, 22), Date.UTC(2026, 10, 22, 10), Date.UTC(2026, 10, 22, 10)];
  expect(times(s)).toEqual(want);
  expect(times(s, true)).toEqual(want);
  expect(Date.parse(s[1]!)).not.toBe(want[1]);
  expect(Date.parse(s[2]!)).not.toBe(want[2]);
});

test('with utc false ISO strings without a zone are local time, date-only ones included', () => {
  const local = times(['2026-11-22', '2026-11-22T10:00', '2026-11-22 10:00'], false);
  expect(local).toEqual([
    new Date(2026, 10, 22).getTime(),
    new Date(2026, 10, 22, 10).getTime(),
    new Date(2026, 10, 22, 10).getTime(),
  ]);
  expect(local[0]).not.toBe(Date.UTC(2026, 10, 22));
});

test('ISO years 0000 to 0099 are not read as 1900 to 1999', () => {
  expect(times(['0050-06-01'])).toEqual([new Date(0).setUTCFullYear(50, 5, 1)]);
  expect(times(['0050-06-01T10:00'], false)).toEqual([new Date(50, 5, 1, 10).setFullYear(50)]);
});

test('other date-like strings are text; impossible dates are missing', () => {
  for (const v of ['22/11/2026', 'Nov 22', '2026', '12.5', '2026-11-22T10', '2026-11-22Z'])
    expect(source({ t: [v] }).kind('t')).toBe('text');
  expect(source({ t: ['2026-13-40'] }).kind('t')).toBeUndefined();
  expect(
    times([
      '2026-13-40',
      '2026-02-29',
      '2026-11-22T24:00',
      '2026-11-22T10:60',
      '2026-11-22T10:00+99:99',
      '2026-11-22T10:00+05:60',
      '2024-02-29',
      'text',
      new Date(Number.NaN),
    ]),
  ).toEqual([
    Number.NaN,
    Number.NaN,
    Number.NaN,
    Number.NaN,
    Number.NaN,
    Number.NaN,
    Date.UTC(2024, 1, 29),
    Number.NaN,
    Number.NaN,
  ]);
  expect(source({ t: ['a', '2026-11-22'] }).column('t')).toMatchObject({ kind: 'text', categories: ['a'] });
});

test('the column cache is per field and keeps dates for the last zone only, numbers and text for every zone', () => {
  const s = source({ t: ['2026-11-22'], n: [1] });
  expect(s.column('t').values).toBe(s.column('t', { utc: true }).values);
  expect(s.column('t', { utc: false }).values).toBe(s.column('t', { utc: false }).values);
  expect(s.column('t', { utc: false }).values).not.toBe(s.column('t').values);
  expect(s.column('n', { utc: false }).values).toBe(s.column('n').values);
  const zones = ['Europe/Paris', 'Asia/Tokyo', 'America/New_York'].map(timeZone => ({ timeZone }));
  const first = s.column('t', zones[0]).values;
  const n = s.column('n', zones[0]).values;
  for (const zone of zones) expect(s.column('t', zone).values).toBe(s.column('t', zone).values);
  expect(s.column('t', zones[0]).values).not.toBe(first);
  expect(s.column('n', zones[2]).values).toBe(n);
});

test('columns are read lazily and cached', () => {
  const row = {
    a: 1,
    get boom(): number {
      throw new Error('read');
    },
  };
  const s = source([row, { a: 2, boom: 0 }]);
  expect(s.fields()).toEqual(['a', 'boom']);
  expect(s.column('a').values).toBe(s.column('a').values);
});

test('an accessor on rows gives a computed column that is not cached', () => {
  const s = source([{ a: 1 }, { a: 2 }]);
  const twice = (d: { a: number }) => d.a * 2;
  expect(Array.from(s.column(twice).values)).toEqual([2, 4]);
  expect(s.column(twice).values).not.toBe(s.column(twice).values);
});

test('an accessor on columns, a number array or pairs throws', () => {
  const f = () => 1;
  expect(() => source({ a: [1] }).column(f)).toThrow(/row objects/);
  expect(() => source([1, 2]).column(f)).toThrow(/row objects/);
  expect(() => source([[0, 1]]).column(f)).toThrow(/row objects/);
});

const sample = {
  time: ['2026-11-01', '2026-11-02', '2026-11-03'],
  number: [1, 2, 3],
  text: ['a', 'b', 'a'],
  boolean: [true, false, true],
  missing: [null, null, null],
  numtext: ['12.5', '3', '4'],
} as const;
type Sample = keyof typeof sample;

const fieldsOf = (spec: string) => spec.split(' ').map(s => s.split(':') as [string, Sample]);
const rowsOf = (spec: string) =>
  sample.time.map((_, i) => Object.fromEntries(fieldsOf(spec).map(([f, k]) => [f, sample[k][i]])));
const columnsOf = (spec: string) =>
  Object.fromEntries(fieldsOf(spec).map(([f, k]) => [f, [...sample[k]] as unknown[]]));

const pick = (data: Data | null | undefined, props: FieldProps<any> = {}, family: Family = 'xy') =>
  assign(source(data), props, family, 'lineChart');
const chosen = (a: Assigned) => ({
  x: a.x.kind === 'index' ? '#' : a.x.label,
  y: a.ys.map(s => s.name),
});
const numbers = (c: ArrayLike<number> | undefined) => Array.from(c ?? []);

const table: [spec: string, props: FieldProps<any>, result: { x: string; y: string[] } | RegExp][] = [
  ['date:time api:number web:number jobs:number', {}, { x: 'date', y: ['api', 'web', 'jobs'] }],
  ['date:time value:number', {}, { x: 'date', y: ['value'] }],
  ['id:number date:time value:number', {}, { x: 'date', y: ['id', 'value'] }],
  ['name:text value:number', {}, { x: 'name', y: ['value'] }],
  ['t:number v:number', {}, { x: 't', y: ['v'] }],
  ['a:number b:number c:number', {}, { x: 'a', y: ['b', 'c'] }],
  ['value:number', {}, { x: '#', y: ['value'] }],
  ['a:number b:number', { y: 'b' }, { x: 'a', y: ['b'] }],
  ['a:number b:number', { y: ['a', 'b'] }, { x: '#', y: ['a', 'b'] }],
  ['a:number b:number', { x: 'b' }, { x: 'b', y: ['a'] }],
  ['start:time end:time value:number', {}, { x: 'start', y: ['value'] }],
  ['flag:boolean date:time value:number', {}, { x: 'date', y: ['value'] }],
  ['date:time empty:missing value:number', {}, { x: 'date', y: ['value'] }],
  ['date:time empty:missing', { y: 'empty' }, { x: 'date', y: ['empty'] }],
  ['date:time service:text value:number', {}, /long data.*Pass series: 'service'\.$/],
  ['name:text group:text value:number', {}, /long data.*Pass series: 'group'\.$/],
  ['date:time service:text value:number', { series: 'service' }, { x: 'date', y: ['a', 'b'] }],
  ['group:text name:text value:number', { series: 'group' }, { x: 'name', y: ['a', 'b'] }],
  ['date:time service:text region:text value:number', { series: 'service' }, { x: 'date', y: ['a', 'b'] }],
  ['date:time note:text', {}, /no field of numbers for y\. /],
  ['date:time amount:numtext', {}, /no field of numbers for y; "amount" holds numbers as text/],
];

test.each(table)('fields %s with %o', (spec, props, result) => {
  for (const data of [rowsOf(spec), columnsOf(spec)]) {
    if (result instanceof RegExp) expect(() => pick(data, props)).toThrow(result);
    else expect(chosen(pick(data, props))).toEqual(result);
  }
});

test('a named empty y is an empty series; with series, y is labelled by its field', () => {
  const empty = pick(rowsOf('date:time empty:missing'), { y: 'empty' });
  expect(numbers(empty.ys[0]?.y)).toEqual([Number.NaN, Number.NaN, Number.NaN]);
  expect(empty.y.label).toBe('empty');
  const long = pick(rowsOf('date:time service:text value:number'), { series: 'service' });
  expect(long.y.label).toBe('value');
  expect(long.x).toEqual({ label: 'date', kind: 'time' });
});

test('no data chooses nothing and throws nothing, whatever is named', () => {
  for (const data of [undefined, null, []]) {
    expect(pick(data, { x: 'date', y: 'nope' })).toEqual({
      x: { label: '', kind: 'index' },
      y: { label: '' },
      ys: [],
    });
    expect(pick(data, { y: ['a', 'b'] }, 'scatter').ys).toEqual([]);
  }
});

test('positional shapes do not guess: a number array is y over its index, pairs are x and y', () => {
  const n = pick([3, 5, 2], {}, 'scatter');
  expect(chosen(n)).toEqual({ x: '#', y: ['value'] });
  expect(numbers(n.ys[0]?.x)).toEqual([0, 1, 2]);
  expect(chosen(pick(new Float32Array([1, 2])))).toEqual({ x: '#', y: ['value'] });
  expect(
    chosen(
      pick([
        [0, 1],
        [1, 4],
      ]),
    ),
  ).toEqual({ x: 'x', y: ['y'] });
  expect(
    pick([
      ['a', 1],
      ['b', 2],
    ]).x,
  ).toEqual({ label: 'x', kind: 'text', categories: ['a', 'b'] });
  expect(
    pick([
      [null, 1],
      [null, 2],
    ]).ys[0]?.x.length,
  ).toBe(0);
  expect(() => pick([[0, 'a']])).toThrow(/y "y" is text/);
});

test('scatter: x is the first time or number field, y the first number field that is not x', () => {
  expect(chosen(pick(rowsOf('id:number date:time value:number'), {}, 'scatter'))).toEqual({
    x: 'date',
    y: ['id'],
  });
  expect(chosen(pick(rowsOf('a:number b:number c:number'), {}, 'scatter'))).toEqual({ x: 'a', y: ['b'] });
  expect(chosen(pick(rowsOf('name:text a:number b:number'), {}, 'scatter'))).toEqual({ x: 'a', y: ['b'] });
  expect(() => pick(rowsOf('name:text value:number'), {}, 'scatter')).toThrow(/needs two fields/);
  expect(() => pick(rowsOf('date:time'), {}, 'scatter')).toThrow(/needs two fields/);
  expect(() => pick(rowsOf('a:number b:number c:number'), { y: ['b', 'c'] }, 'scatter')).toThrow(/one y/);
});

test('scatter: a named r is taken out of the pool, and each series gets the r of its own rows', () => {
  const rows = [
    { size: 1, height: 10, weight: 100, g: 'a' },
    { size: 2, height: 20, weight: 200, g: 'b' },
    { size: 3, height: 30, weight: 300, g: 'a' },
    { size: 4, height: 40, weight: 400, g: 'b' },
  ];
  const plain = pick(rows, { r: 'size' }, 'scatter');
  expect(chosen(plain)).toEqual({ x: 'height', y: ['weight'] });
  expect(numbers(plain.ys[0]?.r)).toEqual([1, 2, 3, 4]);
  expect(pick(rows, { r: 4 }, 'scatter').ys[0]?.r).toBeUndefined();
  const grouped = pick(rows, { r: 'size', series: 'g' }, 'scatter');
  expect(grouped.ys.map(s => [s.name, numbers(s.x), numbers(s.r)])).toEqual([
    ['a', [10, 30], [1, 3]],
    ['b', [20, 40], [2, 4]],
  ]);
  expect(() => pick(rows, { r: 'g' }, 'scatter')).toThrow(/r "g" is text/);
  const holed = pick([...rows, { size: null, height: 50, weight: 500, g: 'a' }], { r: 'size' }, 'scatter');
  expect(numbers(holed.ys[0]?.x)).toEqual([10, 20, 30, 40]);
});

test('a row with a missing x is dropped with its y values; a missing y keeps its row', () => {
  const a = pick([
    { t: null, v: 1 },
    { t: 1, v: 2 },
    { t: undefined, v: 3 },
    { t: 3, v: null },
  ]);
  expect(numbers(a.ys[0]?.x)).toEqual([1, 3]);
  expect(numbers(a.ys[0]?.y)).toEqual([2, Number.NaN]);
  expect(
    pick(
      [
        { t: null, v: 1 },
        { t: 2, v: 2 },
      ],
      { x: 't', y: 'v' },
    ).ys[0]?.x.length,
  ).toBe(1);
  const none = pick([{ t: null, u: 1, v: 1 }], { x: 't', y: 'v' });
  expect(none.ys.map(s => s.x.length)).toEqual([0]);
});

test('with every x present the source columns are handed on as they are', () => {
  const t = new Float64Array([1, 2]);
  const v = new Float64Array([3, 4]);
  const a = pick({ t, v });
  expect(a.ys[0]?.x).toBe(t);
  expect(a.ys[0]?.y).toBe(v);
});

test('an accessor takes no field out of the pool', () => {
  const rows = [{ date: '2026-11-01', api: 1, web: 2 }];
  const a = pick(rows, { x: (d: (typeof rows)[number]) => d.date });
  expect(chosen(a)).toEqual({ x: '', y: ['api', 'web'] });
  expect(a.x.kind).toBe('time');
});

test('named fields: unknown, of the wrong kind or unplottable throw; a y list keeps its order', () => {
  const rows = [{ date: '2026-11-01', api: 1, web: 2, note: 'n', flag: true }];
  expect(() => pick(rows, { y: 'nope' })).toThrow(
    /no field "nope"\. The fields are date \(time\), api \(number\)/,
  );
  expect(() => pick(rows, { x: 'nope' })).toThrow(/no field "nope"/);
  expect(() => pick(rows, { y: 'note' })).toThrow(/y "note" is text, not numbers/);
  expect(() => pick(rows, { y: 'date' })).toThrow(/y "date" is time, not numbers/);
  expect(() => pick(rows, { x: 'flag', y: 'api' })).toThrow(/"flag" holds values that are not numbers/);
  expect(() => pick(rows, { x: 'flag', y: 'api' })).toThrow(/Pass x as another field\.$/);
  expect(() => pick(rows, { x: 'nope' })).toThrow(/Pass x as one of these fields\.$/);
  expect(() => pick(rows, { r: 'nope' }, 'scatter')).toThrow(/Pass r as one of these fields\.$/);
  expect(() => pick(rows, { r: 'flag' }, 'scatter')).toThrow(/Pass r as another field\.$/);
  expect(() => pick(rows, { r: 'note' }, 'scatter')).toThrow(
    /r "note" is text, not numbers\. .*Pass r as a field of numbers\.$/,
  );
  const long = [{ date: '2026-11-01', note: 'n', label: 'l', value: 1 }];
  expect(() => pick(long, { y: 'note' })).toThrow(/y "note" is text, not numbers/);
  expect(chosen(pick([{ date: '2026-11-01', api: 1, web: 2 }], { y: ['web', 'api'] }))).toEqual({
    x: 'date',
    y: ['web', 'api'],
  });
});

test('a named field first present after the scanned rows is read, earlier rows as missing', () => {
  const rows = Array.from({ length: 150 }, (_, i) => ({
    t: i,
    ...(i >= 120 && { errors: i, group: 'g', size: 2 }),
  }));
  const a = pick(rows, { x: 't', y: 'errors', series: 'group' });
  expect(a.ys.map(s => s.name)).toEqual(['g']);
  expect(numbers(a.ys[0]!.y)).toEqual(rows.slice(120).map(r => r.t));
  const line = pick(rows, { x: 't', y: 'errors' });
  expect(numbers(line.ys[0]!.y).slice(118, 121)).toEqual([Number.NaN, Number.NaN, 120]);
  expect(numbers(pick(rows, { x: 't', y: 'errors', r: 'size' }, 'scatter').ys[0]!.r)).toHaveLength(30);
  expect(() => pick(rows, { y: 'nope' })).toThrow(/no field "nope"/);
});

test('accessors as x, in a y list and as series', () => {
  type Row = { t: number; a: number; b: number; g: string };
  const rows: Row[] = [
    { t: 1, a: 10, b: 20, g: 'p' },
    { t: 2, a: 30, b: 40, g: 'q' },
  ];
  const wide = [
    { t: 1, a: 10, b: 20 },
    { t: 2, a: 30, b: 40 },
  ];
  type Wide = (typeof wide)[number];
  const a = pick(wide, { x: (d: Wide) => d.t * 10, y: [(d: Wide) => d.a + 1, 'b', (d: Wide) => -d.b] });
  expect(a.x).toEqual({ label: '', kind: 'number' });
  expect(a.ys.map(s => [s.name, numbers(s.x), numbers(s.y)])).toEqual([
    ['y1', [10, 20], [11, 31]],
    ['b', [10, 20], [20, 40]],
    ['y3', [10, 20], [-20, -40]],
  ]);
  expect(a.y.label).toBe('');
  const s = pick(rows, { x: 't', y: 'a', series: (d: Row) => d.g.toUpperCase() });
  expect(s.ys.map(v => v.name)).toEqual(['P', 'Q']);
  expect(() => pick(rows, { x: 't', y: (d: Row) => d.g, series: 'g' })).toThrow(
    /the accessor y1 is text, not numbers/,
  );
  const flags = rows.map(r => ({ ...r, note: 'n' }));
  for (const [role, p] of [
    ['y', { x: 't', y: (d: Row) => d.a > 10, series: 'g' }],
    ['x', { x: (d: Row) => d.a > 10, y: 'a', series: 'g' }],
    ['series', { x: 't', y: 'a', series: (d: Row) => d.a > 10 }],
  ] as const) {
    let e: Error | undefined;
    try {
      pick(flags, p);
    } catch (caught) {
      e = caught as Error;
    }
    expect(e?.message).toMatch(
      new RegExp(
        `^lineChart: the accessor ${role}1? cannot be read: .+\\. The fields are t \\(number\\), .+, note \\(text\\)\\. Pass ${role} as another field\\.$`,
      ),
    );
    expect(e?.cause).toBeInstanceOf(Error);
  }
});

test('series splits long rows by first appearance, with one y, and skips a missing series value', () => {
  const rows = [
    { date: '2026-11-01', service: 'web', value: 1 },
    { date: '2026-11-01', service: 'api', value: 2 },
    { date: '2026-11-02', service: null, value: 3 },
    { date: '2026-11-02', service: 'web', value: 4 },
    { date: '2026-11-03', service: 'api', value: 5 },
  ];
  const day = (d: number) => Date.UTC(2026, 10, d);
  const a = pick(rows, { series: 'service' });
  expect(a.ys.map(s => [s.name, numbers(s.x), numbers(s.y)])).toEqual([
    ['web', [day(1), day(2)], [1, 4]],
    ['api', [day(1), day(3)], [2, 5]],
  ]);
  const two = rows.map(r => ({ ...r, other: r.value }));
  expect(() => pick(two, { series: 'service' })).toThrow(
    /with series there is one y\. .*Pass y as one field\.$/,
  );
  expect(() => pick(two, { series: 'service', y: ['value', 'other'] })).toThrow(/with series there is one y/);
  expect(pick(two, { series: 'service', y: 'other' }).ys.length).toBe(2);
  expect(
    pick(
      [
        { x: 1, n: 7, v: 1 },
        { x: 2, n: 7, v: 2 },
      ],
      { x: 'x', y: 'v', series: 'n' },
    ).ys[0]?.name,
  ).toBe('7');
});

test('every error names the chart, lists the fields with their kinds and ends with the props to pass', () => {
  const rows = [{ date: '2026-11-01', note: 'n', flag: true, empty: null }];
  const errors = [
    () => pick(rows),
    () => pick(rows, { y: 'nope' }),
    () => pick(rows, { y: 'flag' }),
    () => pick([...rows, { date: '2026-11-02', note: 'm', flag: false, empty: null, v: 1 }]),
    () => pick(rows, { y: 'note' }),
    () => pick(rows, {}, 'scatter'),
  ];
  for (const fail of errors) {
    let e: unknown;
    try {
      fail();
    } catch (caught) {
      e = caught;
    }
    expect(e).toBeInstanceOf(Error);
    expect((e as Error).message).toMatch(
      /^lineChart: .+\. The fields are date \(time\), note \(text\), flag \(not plottable\), empty \(no values\)(, v \(number\))?\. Pass .+\.$/,
    );
  }
  expect(() => pick({ a: [1, 2], b: [1] }, { y: 'b' })).toThrow(/^lineChart: Columns differ in length/);
  expect(() => pick({ t: [], v: [1] }, { x: 't', y: 'v' })).toThrow(/^lineChart: Columns differ in length/);
  expect(pick({ t: [], v: [] }, { x: 't', y: 'v' }).ys).toEqual([]);
});

test('types: nullable or omitted data, a mixed y list, inferred pairs, a positional r, exact column keys, later updates', () => {
  type Row = { date: string; api: number; lag: number | null; note: string };
  const rows: Row[] = [];
  lineChart.spec({ data: rows, x: 'date' });
  lineChart.spec({ data: rows, y: [d => d.api, 'lag'] });
  lineChart.spec({ data: null as Row[] | null, x: 'date' });
  lineChart.spec({ x: 'date', y: 'nope' });
  const columns = { t: new Float64Array(), v: [] as number[] };
  expectTypeOf<NonNullable<LineChartProps<typeof columns>['x']>>().toEqualTypeOf<'t' | 'v'>();
  lineChart.spec({ data: columns, series: 'v' });
  // @ts-expect-error an accessor works on rows only
  lineChart.spec({ data: columns, series: () => 1 });
  // @ts-expect-error a number array has no fields to name
  lineChart.spec({ data: new Float32Array(), y: 'value' });
  const declared: number[][] = [];
  // @ts-expect-error pairs have no fields to name, even when not inferred as tuples
  lineChart.spec({ data: declared, y: 'length' });
  scatterChart.spec({ data: [] as number[], r: 3 });
  // @ts-expect-error a number array has no field for r
  scatterChart.spec({ data: [] as number[], r: 'value' });
  const known = lineChart(host(), { data: rows });
  // @ts-expect-error not a field of the rows
  known.update({ x: 'nope' });
  const later = lineChart(host(), {});
  later.update({ data: rows, x: 'date', y: 'api' });
  // @ts-expect-error not a field of the rows
  later.update({ data: rows, x: 'nope' });
  const empty = lineChart(host(), { data: [] });
  empty.update({ data: rows, x: 'date', y: 'api' });
  // @ts-expect-error not a field of the rows
  empty.update({ data: rows, x: 'nope' });
  const declaredRows = lineChart(host(), { data: [] as Row[] });
  // @ts-expect-error not a field of the rows
  declaredRows.update({ x: 'nope' });
});

test('types: the public functions check fields as the props types do, spec gives Options', () => {
  type Row = { date: string; api: number; lag: number | null; note: string };
  const rows: Row[] = [];
  const columns = { t: new Float64Array(), v: [] as number[] };
  lineChart.spec({ data: rows, x: 'date', y: 'api' });
  lineChart.spec({ data: rows, y: 'lag' });
  lineChart.spec({ data: rows, y: ['api', 'lag'] });
  // @ts-expect-error not a field of the rows
  lineChart.spec({ data: rows, x: 'nope', y: 'api' });
  // @ts-expect-error a text field is not a y
  lineChart.spec({ data: rows, x: 'date', y: 'note' });
  lineChart.spec({
    data: rows,
    x: d => {
      expectTypeOf(d).toEqualTypeOf<Row>();
      return d.date;
    },
    series: d => d.note,
  });
  lineChart.spec({ data: columns, x: 't', y: 'v' });
  // @ts-expect-error not a column
  lineChart.spec({ data: columns, x: 'w', y: 'v' });
  // @ts-expect-error an accessor works on rows only
  lineChart.spec({ data: columns, x: () => 1, y: 'v' });
  lineChart.spec({ data: [] as number[], tooltip: true });
  // @ts-expect-error a number array has no fields to name
  lineChart.spec({ data: [] as number[], x: 'value' });
  // @ts-expect-error a number array has no fields to name
  lineChart.spec({ data: [] as number[], y: 'value' });
  lineChart.spec({ data: [] as [number, number][], tooltip: true });
  // @ts-expect-error pairs have no fields to name
  lineChart.spec({ data: [] as [number, number][], series: 'x' });
  // @ts-expect-error pairs have no fields to name
  lineChart.spec({ data: [] as [number, number][], x: 'x', y: 'y' });
  areaChart.spec({ data: rows, x: 'date', y: 'api' });
  areaChart.spec({ data: rows, y: 'lag' });
  areaChart.spec({ data: rows, y: ['api', 'lag'] });
  // @ts-expect-error not a field of the rows
  areaChart.spec({ data: rows, x: 'nope', y: 'api' });
  // @ts-expect-error a text field is not a y
  areaChart.spec({ data: rows, x: 'date', y: 'note' });
  areaChart.spec({
    data: rows,
    x: d => {
      expectTypeOf(d).toEqualTypeOf<Row>();
      return d.date;
    },
    series: d => d.note,
  });
  areaChart.spec({ data: columns, x: 't', y: 'v' });
  // @ts-expect-error not a column
  areaChart.spec({ data: columns, x: 'w', y: 'v' });
  // @ts-expect-error an accessor works on rows only
  areaChart.spec({ data: columns, x: () => 1, y: 'v' });
  areaChart.spec({ data: [] as number[], tooltip: true });
  // @ts-expect-error a number array has no fields to name
  areaChart.spec({ data: [] as number[], x: 'value' });
  // @ts-expect-error a number array has no fields to name
  areaChart.spec({ data: [] as number[], y: 'value' });
  areaChart.spec({ data: [] as [number, number][], tooltip: true });
  // @ts-expect-error pairs have no fields to name
  areaChart.spec({ data: [] as [number, number][], series: 'x' });
  // @ts-expect-error pairs have no fields to name
  areaChart.spec({ data: [] as [number, number][], x: 'x', y: 'y' });
  barChart.spec({ data: rows, x: 'date', y: 'api' });
  barChart.spec({ data: rows, y: 'lag' });
  barChart.spec({ data: rows, y: ['api', 'lag'] });
  // @ts-expect-error not a field of the rows
  barChart.spec({ data: rows, x: 'nope', y: 'api' });
  // @ts-expect-error a text field is not a y
  barChart.spec({ data: rows, x: 'date', y: 'note' });
  barChart.spec({
    data: rows,
    x: d => {
      expectTypeOf(d).toEqualTypeOf<Row>();
      return d.date;
    },
    series: d => d.note,
  });
  barChart.spec({ data: columns, x: 't', y: 'v' });
  // @ts-expect-error not a column
  barChart.spec({ data: columns, x: 'w', y: 'v' });
  // @ts-expect-error an accessor works on rows only
  barChart.spec({ data: columns, x: () => 1, y: 'v' });
  barChart.spec({ data: [] as number[], tooltip: true });
  // @ts-expect-error a number array has no fields to name
  barChart.spec({ data: [] as number[], x: 'value' });
  // @ts-expect-error a number array has no fields to name
  barChart.spec({ data: [] as number[], y: 'value' });
  barChart.spec({ data: [] as [number, number][], tooltip: true });
  // @ts-expect-error pairs have no fields to name
  barChart.spec({ data: [] as [number, number][], series: 'x' });
  // @ts-expect-error pairs have no fields to name
  barChart.spec({ data: [] as [number, number][], x: 'x', y: 'y' });
  scatterChart.spec({ data: rows, x: 'date', y: 'api' });
  scatterChart.spec({ data: rows, y: 'lag' });
  // @ts-expect-error one y per scatter chart
  scatterChart.spec({ data: rows, y: ['api', 'lag'] });
  // @ts-expect-error not a field of the rows
  scatterChart.spec({ data: rows, x: 'nope', y: 'api' });
  scatterChart.spec({ data: rows, x: 'date', y: 'note' });
  const mixed = [] as { n: number; text: string | null; gap?: number | null; flag: boolean; at: Date }[];
  scatterChart.spec({ data: mixed, x: 'n', y: 'text' });
  scatterChart.spec({ data: mixed, x: 'n', y: 'gap' });
  scatterChart.spec({ data: mixed, x: 'n', y: d => d.text });
  // @ts-expect-error a boolean field is not a y
  scatterChart.spec({ data: mixed, x: 'n', y: 'flag' });
  // @ts-expect-error a date field is not a y
  scatterChart.spec({ data: mixed, x: 'n', y: 'at' });
  const mixedColumns = { n: [] as number[], text: [] as (string | null)[], flag: [] as boolean[] };
  scatterChart.spec({ data: mixedColumns, x: 'n', y: 'text' });
  // @ts-expect-error a boolean column is not a y
  scatterChart.spec({ data: mixedColumns, x: 'n', y: 'flag' });
  // @ts-expect-error not a field of the rows
  scatterChart.spec({ data: rows, x: 'date', y: 'nope' });
  scatterChart.spec({ data: rows, x: 'date', y: d => d.note, shape: 'tick', r: 10 });
  // @ts-expect-error not a shape
  scatterChart.spec({ data: rows, shape: 'cross' });
  // @ts-expect-error a line has no shape
  lineChart.spec({ data: rows, shape: 'tick' });
  scatterChart.spec({
    data: rows,
    x: d => {
      expectTypeOf(d).toEqualTypeOf<Row>();
      return d.date;
    },
    series: d => d.note,
  });
  scatterChart.spec({ data: columns, x: 't', y: 'v' });
  // @ts-expect-error not a column
  scatterChart.spec({ data: columns, x: 'w', y: 'v' });
  // @ts-expect-error an accessor works on rows only
  scatterChart.spec({ data: columns, x: () => 1, y: 'v' });
  scatterChart.spec({ data: [] as number[], tooltip: true });
  // @ts-expect-error a number array has no fields to name
  scatterChart.spec({ data: [] as number[], x: 'value' });
  // @ts-expect-error a number array has no fields to name
  scatterChart.spec({ data: [] as number[], y: 'value' });
  scatterChart.spec({ data: [] as [number, number][], tooltip: true });
  // @ts-expect-error pairs have no fields to name
  scatterChart.spec({ data: [] as [number, number][], series: 'x' });
  // @ts-expect-error pairs have no fields to name
  scatterChart.spec({ data: [] as [number, number][], x: 'x', y: 'y' });
  scatterChart.spec({ data: rows, r: 'api' });
  // @ts-expect-error not a field of the rows
  scatterChart.spec({ data: rows, r: 'nope' });
  // @ts-expect-error a text field is not an r
  scatterChart.spec({ data: rows, r: 'note' });
  lineChart.spec({ data: [1, null, 3] });
  // @ts-expect-error a number array with gaps has no fields to name
  lineChart.spec({ data: [1, null, 3], y: v => v });
  expectTypeOf(lineChart.spec({ data: rows })).toEqualTypeOf<Options>();
  const known = lineChart(host(), { data: rows });
  expectTypeOf(known).toEqualTypeOf<PublicChart<LineChartProps<Row[]>>>();
  expectTypeOf<Parameters<typeof known.update>[0]>().toEqualTypeOf<Partial<LineChartProps<Row[]>>>();
  expectTypeOf(areaChart(host(), { data: rows })).toEqualTypeOf<PublicChart<AreaChartProps<Row[]>>>();
  expectTypeOf(barChart(host(), { data: rows })).toEqualTypeOf<PublicChart<BarChartProps<Row[]>>>();
  expectTypeOf(scatterChart(host(), { data: rows })).toEqualTypeOf<PublicChart<ScatterChartProps<Row[]>>>();
});

test('the number format groups thousands and keeps at most two decimals', () => {
  expect(formatNumber(1234.5)).toBe('1,234.5');
  expect(formatNumber(1 / 3)).toBe('0.33');
  expect(formatNumber(12)).toBe('12');
});

test('the time title is a date when the rows are a day apart or one, else a date and time', () => {
  const utcDay = Date.UTC(2026, 10, 22);
  const utcTen = Date.UTC(2026, 10, 22, 10);
  expect(timeTitle([[utcDay, NaN, utcDay + 864e5]], true)(utcDay)).toBe('2026-11-22');
  expect(timeTitle([[utcDay, utcTen]], true)(utcTen)).toBe('2026-11-22 10:00');
  expect(timeTitle([[utcDay]], false)(utcDay)).toBe('2026-11-21');
  expect(timeTitle([[utcDay], [utcTen]], true)(utcTen)).toBe('2026-11-22 10:00');
  const localDay = new Date(2026, 10, 22).getTime();
  const localTen = new Date(2026, 10, 22, 10).getTime();
  expect(timeTitle([[localDay]], false)(localDay)).toBe('2026-11-22');
  expect(timeTitle([[localDay, localTen]], false)(localTen)).toBe('2026-11-22 10:00');
  expect(timeTitle([[localDay]], true)(localDay)).toBe('2026-11-22');
  const lmtDay = new Date(1850, 0, 1).getTime();
  expect(timeTitle([[lmtDay]], false)(lmtDay)).toBe('1850-01-01');
  const farDay = new Date(10000, 0, 1).getTime();
  expect(timeTitle([[farDay]], false)(farDay)).toBe('10000-01-01');
  const fold = [Date.UTC(2026, 10, 1, 5, 30), Date.UTC(2026, 10, 1, 6, 30)];
  const titles = (ts: number[], utc: boolean) => ts.map(timeTitle([ts], utc, true));
  expect(titles(fold, false)).toEqual(['2026-11-01 01:30 UTC-04:00', '2026-11-01 01:30 UTC-05:00']);
  expect(titles(fold, true)).toEqual(['2026-11-01 05:30', '2026-11-01 06:30']);
  expect(titles([fold[0]!, fold[1]! + 6e4], false)).toEqual(['2026-11-01 01:30', '2026-11-01 01:31']);
  expect(titles([fold[0]!, fold[0]! + 1e3, fold[1]!], false)).toEqual([
    '2026-11-01 01:30:00 UTC-04:00',
    '2026-11-01 01:30:01 UTC-04:00',
    '2026-11-01 01:30:00 UTC-05:00',
  ]);
  // Paris kept local mean time, UTC+00:09:21, until 1911: the minutes of the wall clock are not those of UTC.
  const paris = (ts: number[]) => ts.map(timeTitle([ts], 'Europe/Paris', true));
  const lmt = Date.UTC(1900, 0, 1);
  expect(paris([lmt + 59e3, lmt + 61e3])).toEqual(['1900-01-01 00:10:20', '1900-01-01 00:10:22']);
  expect(paris([lmt + 30e3, lmt + 45e3])).toEqual(['1900-01-01 00:09', '1900-01-01 00:10']);
});

test('the time title reads no rows when the unit settles it, and stops at the first two that are not daily', () => {
  const hourly = (n: number) => {
    const col = { reads: 0, length: n } as { reads: number; length: number; [i: number]: number };
    const start = Date.UTC(2026, 10, 22);
    return new Proxy(col, {
      get: (c, k) =>
        typeof k === 'string' && /^\d+$/.test(k) ? (c.reads++, start + Number(k) * 36e5) : c[k as 'length'],
    });
  };
  const at = Date.UTC(2026, 10, 22, 10);
  let col = hourly(1e4);
  expect(timeTitle([col], true, false, undefined, 'hour')(at)).toBe('2026-11-22 10:00');
  expect(timeTitle([col], true, false, undefined, 'day')(at)).toBe('2026-11-22');
  expect(timeTitle([col], 'Europe/Paris', true, undefined, 'month')(at)).toBe('2026-11-22');
  expect(col.reads).toBe(0);
  expect(timeTitle([col], true)(at)).toBe('2026-11-22 10:00');
  expect(col.reads).toBeLessThan(10);
  col = hourly(3);
  expect(timeTitle([col], 'Europe/Paris', true, undefined, 'hour')(at)).toBe('2026-11-22 11:00');
  expect(col.reads).toBeGreaterThanOrEqual(3);
  const days = [Date.UTC(2026, 10, 22), Date.UTC(2026, 10, 22), NaN, Date.UTC(2026, 10, 23)];
  expect(timeTitle([days], true)(days[0]!)).toBe('2026-11-22');
  expect(timeTitle([[], []], true)(days[0]!)).toBe('2026-11-22');
});

test('the band title rounds to the nearest category and clamps to the ends', () => {
  const c = ['a', 'b', 'c'];
  expect([-0.4, 0.4, -0.6, -5].map(x => bandTitle(c, x))).toEqual(['a', 'a', 'a', 'a']);
  expect([c.length - 0.6, c.length - 0.4, 9].map(x => bandTitle(c, x))).toEqual(['c', 'c', 'c']);
  expect(bandTitle(c, 1.2)).toBe('b');
});

const schemed = (scheme: string) => {
  const el = document.createElement('div');
  el.style.colorScheme = scheme;
  document.body.append(el);
  return el;
};

const mockMedia = (matches: boolean) => {
  const media = { matches, listeners: new Set<() => void>() };
  const spy = vi.spyOn(window, 'matchMedia').mockImplementation(
    () =>
      ({
        get matches() {
          return media.matches;
        },
        addEventListener: (_: string, f: () => void) => media.listeners.add(f),
        removeEventListener: (_: string, f: () => void) => media.listeners.delete(f),
      }) as never,
  );
  const flip = (to: boolean) => {
    media.matches = to;
    for (const f of media.listeners) f();
  };
  return { spy, flip, media };
};

test("theme 'auto' follows the element's computed color-scheme", () => {
  const { spy } = mockMedia(true);
  for (const [scheme, theme] of [
    ['dark', dark],
    ['only dark', dark],
    ['normal', light],
    ['light', light],
  ] as const) {
    const el = schemed(scheme);
    expect(themeOf(el, 'auto', () => {}).theme).toBe(theme);
    expect(themeOf(el, undefined, () => {}).theme).toBe(theme);
    el.remove();
  }
  expect(spy).not.toHaveBeenCalled();
});

test("theme 'auto' on 'light dark' follows prefers-color-scheme and calls back when it changes", () => {
  const { spy, flip } = mockMedia(false);
  const el = schemed('light dark');
  const seen: Theme[] = [];
  expect(themeOf(el, 'auto', t => seen.push(t)).theme).toBe(light);
  expect(spy).toHaveBeenCalledWith('(prefers-color-scheme: dark)');
  flip(true);
  flip(false);
  expect(seen).toEqual([dark, light]);
  expect(seen[0]).toBe(dark);
  el.remove();
});

test("a media change on a page switched from 'light dark' to 'light' reports light", () => {
  const { flip } = mockMedia(false);
  const el = schemed('light dark');
  const seen: Theme[] = [];
  themeOf(el, 'auto', t => seen.push(t));
  el.style.colorScheme = 'light';
  flip(true);
  expect(seen).toEqual([light]);
  el.remove();
});

test('the media listener is removed on dispose', () => {
  const { flip, media } = mockMedia(true);
  const el = schemed('light dark');
  let calls = 0;
  const t = themeOf(el, 'auto', () => calls++);
  expect(t.theme).toBe(dark);
  expect(media.listeners.size).toBe(1);
  t.dispose();
  expect(media.listeners.size).toBe(0);
  flip(false);
  expect(calls).toBe(0);
  el.remove();
});

test("'light' and 'dark' give the singletons and a Theme object is passed through", () => {
  const el = schemed('dark');
  expect(themeOf(el, 'light', () => {}).theme).toBe(light);
  expect(themeOf(el, 'dark', () => {}).theme).toBe(dark);
  const own: Theme = { ...dark };
  expect(themeOf(el, own, () => {}).theme).toBe(own);
  el.remove();
});

/** A class, or an attribute with this value, on the page's root until the test ends; the function returned takes it off. */
const marker = (name: string, value?: string, on: Element = document.documentElement) => {
  const off = () => (value === undefined ? on.classList.remove(name) : on.removeAttribute(name));
  if (value === undefined) on.classList.add(name);
  else on.setAttribute(name, value);
  onTestFinished(off);
  return off;
};

test('a computed color-scheme of one word wins over a marker on the root', () => {
  marker('dark');
  for (const [scheme, theme] of [
    ['light', light],
    ['only light', light],
    ['dark', dark],
  ] as const) {
    const el = schemed(scheme);
    const t = themeOf(el, 'auto', () => {});
    expect(t.theme).toBe(theme);
    t.dispose();
    el.remove();
  }
});

test("under 'light dark' a marker wins over prefers-color-scheme, which decides again once it is gone", async () => {
  const { spy } = mockMedia(true);
  const off = marker('data-theme', 'light');
  const el = schemed('light dark');
  const seen: Theme[] = [];
  const t = themeOf(el, 'auto', th => seen.push(th));
  expect(t.theme).toBe(light);
  expect(spy).not.toHaveBeenCalled();
  off();
  await twoFrames();
  expect(seen).toEqual([dark]);
  t.dispose();
  el.remove();
});

test('dispose disconnects the watch on the root', async () => {
  const el = schemed('normal');
  let calls = 0;
  for (const prop of ['auto', 'light', { ...dark }] as const) themeOf(el, prop, () => calls++).dispose();
  marker('dark');
  await twoFrames();
  expect(calls).toBe(0);
  el.remove();
});

test('the palette is the dark one exactly on the dark theme, colors override it, and colours wrap', () => {
  expect(colorsFor(dark, undefined, 8)).toEqual(paletteDark);
  expect(colorsFor(light, undefined, 8)).toEqual(palette);
  expect(colorsFor({ ...dark }, undefined, 8)).toEqual(palette);
  expect(colorsFor(undefined, undefined, 2)).toEqual(palette.slice(0, 2));
  expect(colorsFor(dark, ['red', 'blue'], 3)).toEqual(['red', 'blue', 'red']);
  expect(colorsFor(dark, [], 1)).toEqual([paletteDark[0]]);
  expect(colorsFor(light, undefined, 9)[8]).toBe(palette[0]);
});

type TestProps = Shown<Axes> &
  Base & { data?: unknown } & Pick<FieldProps<Record<string, number>>, 'x' | 'y' | 'series'>;

const RED = '#ff0000';
const BLUE = '#0000ff';
const ZERO = { top: 0, right: 0, bottom: 0, left: 0 };
let prepares = 0;
let paints = 0;
let builds = 0;
let grabbed!: Internals;
let built!: Mark[];

const testBuild: Build<TestProps> = (p, { source: s, theme, palette: slots, memo }) => {
  builds++;
  const a = memo('fields', [s, p.x, ...[p.y ?? []].flat(), p.series], () => assign(s, p, 'xy', 'testChart'));
  const colors = colorsFor(theme, p.colors, a.ys.length, slots);
  const lines = a.ys.map((y, i) =>
    line({ key: y.name, label: y.name, x: y.x, y: y.y, color: colors[i]!, width: 4 }),
  );
  const first = a.ys[0];
  const counted: Mark[] = first
    ? [
        {
          type: 'counted',
          key: 'counted',
          color: RED,
          options: { x: first.x, y: first.y },
          points: 0,
          channels: { x: [], y: [] },
          places: [],
          prepare: () => (prepares++, { paint: () => paints++ }),
        },
      ]
    : [];
  built = [...lines, ...counted];
  return {
    options: {
      width: 100,
      height: 100,
      margin: ZERO,
      theme,
      y: { domain: 'nice', ...p.yAxis, label: (p.yAxis || {}).label || '' },
      marks: built,
    },
    features: { tooltip: p.tooltip, legend: p.legend, zoom: p.zoom },
    use: () => [
      ...(p.tooltip ? [tooltip({ mode: 'x', title: String, value: String })] : []),
      ...(p.legend ? [legend(p.legend === true ? {} : p.legend)] : []),
      ...(p.zoom ? [zoom(p.zoom === true ? {} : p.zoom)] : []),
      c => ((grabbed = c), { destroy() {} }),
    ],
  };
};

const easy = (props: TestProps, el = host()) => ({ el, c: create(el, props, testBuild) });
const ramp = (n: number, f: (i: number) => number = i => i / (n - 1)) =>
  Array.from({ length: n }, (_, i) => ({ x: i, a: f(i) }));
const pair = (n = 11) => Array.from({ length: n }, (_, i) => ({ x: i, a: i, b: 10 - i }));
const keysOf = (spy: { mock: { calls: unknown[][] } }) =>
  spy.mock.calls.map(([o]) => Object.keys(o as object).sort());
const zoomIn = async (el: HTMLElement) => {
  wheel(el, 50, 50, -300, { ctrlKey: true });
  await nextFrame();
};
const hideFirst = (el: HTMLElement) => {
  const entry = entriesOf(el)[0]!;
  entry.dispatchEvent(new MouseEvent('click', middleOf(entry)));
};
const narrower = (s: number[], than: number[]) => expect(s[1]! - s[0]!).toBeLessThan(than[1]! - than[0]!);

test('a builder passed through easyChart mounts, updates, and gives its options from spec()', () => {
  const toyChart = easyChart('line', (p: TestProps, context) => {
    const b = testBuild(p, context);
    return { ...b, options: { ...b.options, description: context.theme.text } };
  });
  const el = host();
  const props = { data: ramp(2, () => 0.5), colors: [RED], yAxis: { domain: [0, 1] as [number, number] } };
  const c = toyChart(el, props);
  expect(pixel(el, 50, 50)).toEqual([255, 0, 0, 255]);
  c.update({ colors: [BLUE] });
  expect(pixel(el, 50, 50)).toEqual([0, 0, 255, 255]);
  for (const theme of [undefined, 'auto'] as const) {
    const plain = toyChart.spec({ ...props, theme });
    expect(plain.description).toBe(light.text);
    expect(plain).not.toHaveProperty('theme');
  }
  const darkChart = easyChart('line', (p: TestProps, context) => {
    const b = testBuild(p, context);
    return { ...b, options: { ...b.options, theme: dark } };
  });
  for (const theme of [undefined, 'auto'] as const)
    expect(darkChart.spec({ ...props, theme }).theme).toBe(dark);
  const spec = toyChart.spec({ ...props, theme: 'dark', tooltip: true, hidden: ['b'] });
  expect(spec).toMatchObject({ width: 100, height: 100, y: { domain: [0, 1] }, theme: dark, hidden: ['b'] });
  expect(spec.marks.map(m => m.key)).toEqual(['a', 'counted']);
  expect(spec.use).toHaveLength(2);
  c.destroy();
  expect(el.childElementCount).toBe(0);
});

test('types: easyChart takes a builder only of props its kind supplies', () => {
  // @ts-expect-error no line chart gives a suffix
  easyChart('line', (p: TestProps & { suffix: string }, context) => testBuild(p, context));
  // @ts-expect-error the rows may be of any type
  easyChart('line', (p: TestProps & { data?: readonly string[] | null }, context) => testBuild(p, context));
});

test('nested data, an object or a list of roots, mounts and gives a new source only for new data, a new dataVersion or a changed length', () => {
  const root = (value: number) => ({ name: 'root', children: [{ name: 'a', value, children: [] }] });
  for (const tree of [root, (v: number) => [root(v), root(1)]]) {
    const sources: unknown[] = [];
    const data = tree(1);
    const el = host();
    const c = create<ControllerProps>(el, { data }, (p, { source: s, theme }) => {
      sources.push(s);
      return {
        options: { ...BOX, theme, description: p.description, marks: [] },
        features: null,
        use: () => [],
      };
    });
    expect(el.querySelector('canvas')).not.toBeNull();
    const update = (p: Partial<ControllerProps>) => {
      c.update(p);
      return sources.at(-1);
    };
    const first = sources[0];
    expect(update({ description: 'again', data })).toBe(first);
    expect(sources).toHaveLength(2);
    (Array.isArray(data) ? data[0]! : data).children[0]!.value = 2;
    expect(update({ data, description: 'mutated' })).toBe(first);
    const bumped = update({ dataVersion: 1 });
    expect(bumped).not.toBe(first);
    expect(update({ data: tree(2) })).not.toBe(bumped);
    expect(sources).toHaveLength(5);
    const grown = tree(3);
    const before = update({ data: grown });
    if (Array.isArray(grown)) grown.push(root(4));
    else grown.children.push({ name: 'b', value: 4, children: [] });
    const longer = update({ data: grown });
    expect(longer).not.toBe(before);
    expect(update({ data: grown, description: 'same length' })).toBe(longer);
    expect(sources).toHaveLength(8);
    c.destroy();
  }
});

test('the controller draws, merges partial props, draws new data and is gone after destroy', () => {
  const { el, c } = easy({ data: ramp(2, () => 0.5), colors: [RED], yAxis: { domain: [0, 1] } });
  expect(pixel(el, 50, 50)).toEqual([255, 0, 0, 255]);
  c.update({ data: ramp(2, () => 0.25) });
  expect(pixel(el, 50, 75)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 50, 50)).not.toEqual([255, 0, 0, 255]);
  c.update({ zoom: true });
  expect(pixel(el, 50, 75)).toEqual([255, 0, 0, 255]);
  c.destroy();
  expect(el.childElementCount).toBe(0);
  c.update({ data: ramp(2) });
  expect(el.childElementCount).toBe(0);
});

test('an update that changes nothing sends nothing, and one of colors sends only the marks', () => {
  const props: TestProps = { data: pair(), y: ['a', 'b'], yAxis: { label: 'v' } };
  const { c } = easy(props);
  const spy = vi.spyOn(c.chart, 'update');
  c.update(props);
  c.update({ ...props, y: ['a', 'b'], yAxis: { label: 'v' } });
  expect(spy).not.toHaveBeenCalled();
  c.update({ colors: [RED, BLUE] });
  expect(keysOf(spy)).toEqual([['marks']]);
});

test('a tooltip held by a tap stays through an update with an equal copy of the props', () => {
  const props: TestProps = { data: ramp(11), tooltip: true };
  const { el, c } = easy(props);
  tap(el, 50, 50);
  const shown = tipOf(el);
  expect(shown()).toBe(true);
  c.update({ ...props });
  expect(shown()).toBe(true);
  c.update({ colors: [RED] });
  expect(shown()).toBe(false);
});

test('unchanged data and fields keep the very same column arrays and prepare no mark again', () => {
  const props: TestProps = { data: pair(), y: ['a', 'b'] };
  const { c } = easy(props);
  const before = built.map(m => m.options as { x: unknown; y: unknown });
  const count = prepares;
  c.update({ ...props, y: ['a', 'b'] });
  c.update({ colors: [RED, BLUE] });
  built.forEach((m, i) => {
    expect((m.options as { x: unknown }).x).toBe(before[i]!.x);
    expect((m.options as { y: unknown }).y).toBe(before[i]!.y);
  });
  expect(prepares).toBe(count);

  const index = easy({ data: [3, 1, 2] }).c;
  const x = (built[0]!.options as { x: unknown }).x;
  index.update({ colors: [RED] });
  expect((built[0]!.options as { x: unknown }).x).toBe(x);
});

test('a pointer-only or onClick-only update builds nothing, reads no column and sends only that key', () => {
  let reads = 0;
  const v = (d: Record<string, number>) => (reads++, d.a);
  const { c } = easy({ data: ramp(11), x: 'x', y: [v] });
  const [r, b] = [reads, builds];
  expect(r).toBeGreaterThan(0);
  const spy = vi.spyOn(c.chart, 'update');
  c.update({ pointer: { x: 5 } });
  c.update({ onClick: () => {} });
  expect([reads, builds]).toEqual([r, b]);
  expect(keysOf(spy)).toEqual([['pointer'], ['onClick']]);
});

test('uncontrolled, a zoomed window and a hidden series stay through updates that send no state', async () => {
  const { el, c } = easy({ data: pair(), y: ['a', 'b'], zoom: true, legend: true });
  const spy = vi.spyOn(c.chart, 'update');
  await zoomIn(el);
  const zoomed = grabbed.view().x;
  narrower(zoomed, grabbed.domain().x);
  c.update({ colors: [RED, BLUE] });
  expect(grabbed.view().x).toEqual(zoomed);
  hideFirst(el);
  expect(grabbed.hidden()).toEqual(['a']);
  c.update({ colors: [BLUE, RED] });
  expect(grabbed.hidden()).toEqual(['a']);
  expect(grabbed.view().x).toEqual(zoomed);
  expect(spy).toHaveBeenCalledTimes(2);
  for (const [o] of spy.mock.calls)
    for (const k of ['view', 'hidden', 'selected', 'pointer']) expect(o).not.toHaveProperty(k);
});

test('controlled, view, hidden, selected and pointer reach the core and the callbacks are called', async () => {
  const [onViewChange, onHiddenChange, onPointerChange, onClick] = [vi.fn(), vi.fn(), vi.fn(), vi.fn()];
  const { el, c } = easy({
    data: pair(),
    y: ['a', 'b'],
    zoom: true,
    legend: true,
    view: { x: [2, 6] },
    hidden: ['b'],
    pointer: { x: 5 },
    onViewChange,
    onHiddenChange,
    onPointerChange,
    onClick,
  });
  expect(grabbed.view().x).toEqual([2, 6]);
  expect(grabbed.hidden()).toEqual(['b']);
  expect(grabbed.pointer()).not.toBeNull();
  const spy = vi.spyOn(c.chart, 'update');
  c.update({ view: { x: [3, 7] }, selected: [{ id: 'a', rows: [1] }] });
  expect(grabbed.view().x).toEqual([3, 7]);
  expect(keysOf(spy)).toEqual([['selected', 'view']]);
  c.update({ view: { x: [3, 7] }, selected: [{ id: 'a', rows: [1] }] });
  expect(spy).toHaveBeenCalledTimes(1);

  await zoomIn(el);
  expect(onViewChange).toHaveBeenCalled();
  hideFirst(el);
  expect(onHiddenChange).toHaveBeenCalled();
  hover(el, 50, 60);
  expect(onPointerChange).toHaveBeenCalled();
  click(el, 50, 60);
  expect(onClick).toHaveBeenCalled();

  const [p, q] = [prepares, paints];
  c.update({ onViewChange: vi.fn(), onHiddenChange: vi.fn(), onPointerChange: vi.fn(), onClick: vi.fn() });
  expect([prepares, paints]).toEqual([p, q]);
});

test('a feature change recreates the chart, keeps the window and the hidden series, and destroys first', async () => {
  const { el, c } = easy({ data: pair(), y: ['a', 'b'], zoom: true, legend: true });
  await zoomIn(el);
  const zoomed = grabbed.view().x;
  hideFirst(el);
  const [canvas, old] = [el.querySelector('canvas'), c.chart];
  const destroy = old.destroy.bind(old);
  let roots = -1;
  old.destroy = () => ((roots = el.childElementCount), destroy());
  c.update({ legend: { rows: 1 } });
  expect(roots).toBe(1);
  expect(c.chart).not.toBe(old);
  expect(el.childElementCount).toBe(1);
  expect(el.querySelector('canvas')).not.toBe(canvas);
  expect(grabbed.view().x).toEqual(zoomed);
  expect(grabbed.hidden()).toEqual(['a']);
  const now = c.chart;
  c.update({ legend: { rows: 1 } });
  expect(c.chart).toBe(now);
});

test('a builder error on a feature change leaves the old chart on screen and rethrows', () => {
  const el = host();
  const c = create<TestProps>(el, { data: pair(), y: ['a', 'b'] }, (p, ctx) => {
    if (p.colors) throw new Error('boom');
    return testBuild(p, ctx);
  });
  const [canvas, old] = [el.querySelector('canvas'), c.chart];
  const destroy = vi.spyOn(old, 'destroy');
  expect(() => c.update({ zoom: true, colors: [RED] })).toThrow('boom');
  expect(destroy).not.toHaveBeenCalled();
  expect(c.chart).toBe(old);
  expect(el.querySelector('canvas')).toBe(canvas);
  c.update({ zoom: true });
  expect(c.chart).not.toBe(old);
});

test('state given again after a release is sent even when it equals the last value sent', async () => {
  const { el, c } = easy({
    data: pair(),
    y: ['a', 'b'],
    zoom: true,
    legend: true,
    hidden: ['a'],
    view: { x: [2, 6] },
  });
  c.update({ hidden: undefined, view: undefined });
  hideFirst(el);
  await zoomIn(el);
  expect(grabbed.hidden()).toEqual([]);
  c.update({ hidden: ['a'], view: { x: [2, 6] } });
  expect(grabbed.hidden()).toEqual(['a']);
  expect(grabbed.view().x).toEqual([2, 6]);

  c.update({ hidden: undefined });
  c.update({ legend: { rows: 1 } });
  expect(grabbed.hidden()).toEqual(['a']);
  hideFirst(el);
  c.update({ hidden: ['a'] });
  expect(grabbed.hidden()).toEqual(['a']);
});

test('a plot error on a feature change restores the old chart, and the same features retried recreate', () => {
  const el = host();
  const c = lineChart(el, { data: [1, 2, 3] });
  const old = c.chart;
  const boom = () => {
    throw new Error('boom');
  };
  expect(() => c.update({ zoom: true, yAxis: { format: boom } })).toThrow('boom');
  expect(el.children).toHaveLength(1);
  const restored = c.chart;
  expect(restored).not.toBe(old);
  c.update({ zoom: true, yAxis: {} });
  expect(c.chart).not.toBe(restored);
  expect(el.children).toHaveLength(1);
});

test('a plot error on a feature change restores the old tooltip formatters', () => {
  const el = host();
  const c = lineChart(el, { data: [1, 2, 3], pointer: { x: 1 }, ...BOX });
  const boom = () => {
    throw new Error('boom');
  };
  expect(() => c.update({ zoom: true, yAxis: { format: boom } })).toThrow('boom');
  expect(el.children).toHaveLength(1);
  expect(tipRows(el)).toEqual(['1', 'value: 2']);
});

test('a failed restore after a plot error leaves no root behind and rethrows the plot error', () => {
  const el = host();
  let calls = 0;
  const c = create<TestProps>(el, { data: pair(), y: ['a', 'b'] }, (p, ctx) => {
    const b = testBuild(p, ctx);
    return {
      ...b,
      use: () => {
        if (!p.zoom && !calls++) return b.use();
        return [
          () => {
            throw new Error(p.zoom ? 'boom' : 'again');
          },
        ];
      },
    };
  });
  expect(() => c.update({ zoom: true })).toThrow('boom');
  expect(el.children).toHaveLength(0);
  c.destroy();
});

test('a feature factory that throws leaves the old chart on screen, and the same props retried recreate', () => {
  const el = host();
  let fail = true;
  const c = create<TestProps>(el, { data: pair(), y: ['a', 'b'] }, (p, ctx) => {
    const b = testBuild(p, ctx);
    return {
      ...b,
      use: () => {
        if (p.zoom && fail) throw new Error('boom');
        return b.use();
      },
    };
  });
  const [canvas, old] = [el.querySelector('canvas'), c.chart];
  const destroy = vi.spyOn(old, 'destroy');
  expect(() => c.update({ zoom: true })).toThrow('boom');
  expect(destroy).not.toHaveBeenCalled();
  expect(el.querySelector('canvas')).toBe(canvas);
  fail = false;
  c.update({ zoom: true });
  expect(c.chart).not.toBe(old);
});

test("a create that throws stops listening to the page's color scheme", () => {
  const { media } = mockMedia(false);
  expect(() => easy({ data: pair(), y: 'nope' }, schemed('light dark'))).toThrow(/no field "nope"/);
  expect(media.listeners.size).toBe(0);
});

test('after an x-only zoom and a recreate an automatic y still grows, and after a y-only zoom x does', async () => {
  const x = easy({ data: ramp(11), zoom: true });
  await zoomIn(x.el);
  x.c.update({ legend: true });
  x.c.update({ data: ramp(11, i => (i === 5 ? 10 : i / 10)) });
  expect(grabbed.view().y[1]).toBeGreaterThanOrEqual(10);

  const y = easy({ data: ramp(11), zoom: { axes: 'y' } });
  await zoomIn(y.el);
  narrower(grabbed.view().y, grabbed.domain().y);
  y.c.update({ legend: true });
  y.c.update({ data: ramp(21, i => i / 20) });
  expect(grabbed.view().x[1]).toBeGreaterThanOrEqual(20);
});

test('after a recreate a y fitted to the window refits to new data', async () => {
  const { el, c } = easy({ data: ramp(11, i => i), zoom: true, yAxis: { fit: 'window' } });
  await zoomIn(el);
  const xs = grabbed.view().x;
  c.update({ legend: true });
  const fitted = grabbed.view().y;
  c.update({ data: ramp(11, i => 2 * i) });
  expect(grabbed.view().x).toEqual(xs);
  expect(grabbed.view().y).not.toEqual(fitted);
  expect(grabbed.view().y[1]).toBeGreaterThanOrEqual(2 * Math.floor(xs[1]));
});

test('a y domain with one open end reaches the plot, and the x window fits that end alone', async () => {
  expect(lineChart.spec({ data: [1, 2], yAxis: { domain: [0, 'nice'] } }).y).toMatchObject({
    domain: [0, 'nice'],
  });
  const { el } = easy({
    data: ramp(11, i => 10 + i),
    zoom: true,
    yAxis: { domain: [0, 'nice'], fit: 'window' },
  });
  expect(grabbed.domain().y).toEqual([0, 20]);
  await zoomIn(el);
  narrower(grabbed.view().x, grabbed.domain().x);
  expect(grabbed.view().y[0]).toBe(0);
  expect(grabbed.view().y[1]).toBeLessThan(20);
});

test('an easy chart rejects a domain with one open end on categories, dates and a log scale', () => {
  const rows = [
    { t: 'a', d: new Date(0), v: 1, w: 2 },
    { t: 'b', d: new Date(1e9), v: 3, w: 4 },
  ];
  const open: [number, 'nice'] = [0, 'nice'];
  const timed = rows.map(({ d, v, w }) => ({ d, v, w }));
  const plain = rows.map(({ v, w }) => ({ v, w }));
  const fails: [() => unknown, string][] = [
    [
      () => lineChart.spec({ data: rows, x: 't', y: 'v', xAxis: { domain: open } }),
      'lineChart: xAxis.domain',
    ],
    [() => barChart.spec({ data: rows, x: 't', y: 'v', xAxis: { domain: open } }), 'barChart: xAxis.domain'],
    [
      () => lineChart.spec({ data: timed, x: 'd', y: 'v', xAxis: { domain: ['nice', 0] } }),
      'lineChart: xAxis.domain',
    ],
    [
      () => scatterChart.spec({ data: rows, x: 'v', y: 't', yAxis: { domain: open } }),
      'scatterChart: yAxis.domain',
    ],
    [
      () => lineChart.spec({ data: plain, x: 'v', y: 'w', yAxis: { scale: 'log', domain: [1, 'nice'] } }),
      'lineChart: yAxis.domain',
    ],
    [
      () =>
        lineChart.spec({
          data: plain,
          x: 'v',
          y: 'w',
          y2: 'v',
          y2Axis: { scale: 'log', domain: ['nice', 9] },
        }),
      'lineChart: y2Axis.domain',
    ],
    [
      () =>
        candlestickChart.spec({
          data: timed,
          x: 'd',
          open: 'v',
          high: 'w',
          low: 'v',
          close: 'w',
          xAxis: { domain: open },
        }),
      'candlestickChart: xAxis.domain',
    ],
    [
      () =>
        candlestickChart.spec({
          data: rows,
          x: 't',
          open: 'v',
          high: 'w',
          low: 'v',
          close: 'w',
          xAxis: { domain: open },
        }),
      'candlestickChart: xAxis.domain',
    ],
  ];
  for (const [f, start] of fails) expect(f).toThrow(`${start} with one open end does not apply to`);
  expect(() => lineChart.spec({ data: plain, x: 'v', y: 'w', xAxis: { domain: open } })).not.toThrow();
});

test('a recreate uses a view and hidden given in the same update over the carried ones', async () => {
  const { el, c } = easy({ data: pair(), y: ['a', 'b'], zoom: true, legend: true });
  await zoomIn(el);
  hideFirst(el);
  c.update({ zoom: false, view: { x: [1, 3] }, hidden: ['b'] });
  expect(grabbed.view().x).toEqual([1, 3]);
  expect(grabbed.hidden()).toEqual(['b']);
});

test('after a zoom reset a recreate carries no window', async () => {
  const { el, c } = easy({ data: ramp(11), zoom: true });
  await zoomIn(el);
  doubleClick(el, 50, 50);
  await nextFrame();
  expect(grabbed.view().x).toEqual(grabbed.domain().x);
  c.update({ legend: true });
  c.update({ data: ramp(21) });
  expect(grabbed.view().x).toEqual(grabbed.domain().x);
  expect(grabbed.view().x[1]).toBeGreaterThanOrEqual(20);
});

test('data is read again for a new array, a new length or a new dataVersion, and keeps the window', async () => {
  let reads = 0;
  const v = (d: Record<string, number>) => (reads++, d.a);
  const data = ramp(11);
  const { el, c } = easy({ data, x: 'x', y: [v], zoom: true });
  let seen = reads;
  const more = () => reads > seen && ((seen = reads), true);
  c.update({ data: [...data] });
  expect(more()).toBe(true);
  data.push({ x: 11, a: 1 });
  c.update({ data });
  expect(more()).toBe(true);
  data[0]!.a = 5;
  c.update({ data });
  expect(more()).toBe(false);
  c.update({ data, dataVersion: 1 });
  expect(more()).toBe(true);

  await zoomIn(el);
  const zoomed = grabbed.view().x;
  c.update({ data: ramp(11) });
  expect(grabbed.view().x).toEqual(zoomed);
});

test('a dataVersion bump redraws borrowed columns written in place', () => {
  const data = { x: new Float64Array([0, 5, 10]), y: new Float64Array([0, 1, 0]) };
  const { el, c } = easy({ data, colors: [RED] });
  data.y.set([0, 1, 4]);
  const spy = vi.spyOn(c.chart, 'update');
  c.update({ data });
  expect(spy).not.toHaveBeenCalled();
  c.update({ data, dataVersion: 1 });
  expect(grabbed.domain().y[1]).toBeGreaterThanOrEqual(4);
  expect(pixel(el, 50, 75)).toEqual([255, 0, 0, 255]);
});

test('a length change of length-tracking typed columns redraws them', () => {
  type Resizable = ArrayBuffer & { resize(bytes: number): void };
  const Buffer = ArrayBuffer as unknown as new (bytes: number, o: { maxByteLength: number }) => Resizable;
  const grow = (v: number[]) => {
    const a = new Float64Array(new Buffer(v.length * 8, { maxByteLength: 64 }));
    a.set(v);
    return a;
  };
  const data = { x: grow([0, 5, 10]), y: grow([0, 1, 0]) };
  const { c } = easy({ data });
  (data.x.buffer as Resizable).resize(32);
  (data.y.buffer as Resizable).resize(32);
  data.x[3] = 15;
  data.y[3] = 4;
  c.update({ data });
  expect(grabbed.domain().x[1]).toBeGreaterThanOrEqual(15);
});

test('a dataVersion bump redraws borrowed columns passed in a new wrapper object', () => {
  const [x, y] = [new Float64Array([0, 5, 10]), new Float64Array([0, 1, 0])];
  const { el, c } = easy({ data: { x, y }, colors: [RED] });
  y.set([0, 1, 4]);
  c.update({ data: { x, y }, dataVersion: 1 });
  expect(grabbed.domain().y[1]).toBeGreaterThanOrEqual(4);
  expect(pixel(el, 50, 75)).toEqual([255, 0, 0, 255]);
});

test('a view given as a prop and then dropped is carried by a recreate', () => {
  const { c } = easy({ data: ramp(11), zoom: true, view: { x: [2, 6] } });
  c.update({ view: undefined });
  c.update({ legend: true });
  expect(grabbed.view().x).toEqual([2, 6]);
  c.update({ view: { x: [3, 7] } });
  c.update({ view: undefined });
  c.update({ legend: { rows: 1 } });
  expect(grabbed.view().x).toEqual([3, 7]);
});

test.each([
  ['the class dark on html', 'dark', undefined, 'html'],
  ['the class dark on body', 'dark', undefined, 'body'],
  ['data-theme', 'data-theme', 'dark', 'html'],
  ['data-mantine-color-scheme', 'data-mantine-color-scheme', 'dark', 'html'],
] as const)(
  "theme 'auto' follows %s with no update, and turns light again when it goes",
  async (_, name, value, on) => {
    const { c } = easy({ data: pair(), y: ['a', 'b'] });
    expect(grabbed.theme()).toBe(light);
    const off = marker(name, value, on === 'html' ? document.documentElement : document.body);
    await twoFrames();
    expect(grabbed.theme()).toBe(dark);
    expect(built[0]!.color).toBe(paletteDark[0]);
    off();
    await twoFrames();
    expect(grabbed.theme()).toBe(light);
    expect(built[0]!.color).toBe(palette[0]);
    c.destroy();
  },
);

/** A series colour that is green, and blue under the class dark on html, until the test ends. */
const switched = () => {
  const style = document.head.appendChild(document.createElement('style'));
  style.textContent = ':root { --s: #00ff00 } :root.dark { --s: #0000ff }';
  onTestFinished(() => style.remove());
};

test("a variable redefined under .dark is read again on the switch, with 'light', a Theme object and one object shared by two charts", async () => {
  switched();
  const shared = { ...light };
  const themes: Base['theme'][] = [light, 'light', { ...light }, shared, shared];
  const charts = themes.map(theme =>
    lineChart(host(), { ...BOX, data: BOTH, y: ['sun', 'rain'], colors: ['var(--s)'], theme }),
  );
  const first = charts.map(c => c.chart);
  const swatches = () =>
    charts.map(
      c => getComputedStyle(entriesOf(c.chart.overlay.parentElement!)[0]!.firstElementChild!).backgroundColor,
    );
  expect(new Set(swatches())).toEqual(new Set(['rgb(0, 255, 0)']));
  marker('dark');
  await twoFrames();
  expect(new Set(swatches())).toEqual(new Set(['rgb(0, 0, 255)']));
  expect(charts.map(c => c.chart)).toEqual(first);
  for (const c of charts) c.destroy();
});

test('several changes on the root in one frame repaint once, a change of no colour repaints nothing, and destroy stops the watch', async () => {
  switched();
  const { el, c } = easy({
    data: ramp(2, () => 0.5),
    colors: ['var(--s)'],
    theme: 'light',
    yAxis: { domain: [0, 1] },
  });
  const whys: string[] = [];
  grabbed.onPaint((draw, why) => (whys.push(why), draw()));
  const update = vi.spyOn(c.chart, 'update');
  marker('dark');
  await Promise.resolve();
  marker('data-other', '1');
  await Promise.resolve();
  marker('data-again', '1', document.body);
  await twoFrames();
  expect(update).toHaveBeenCalledTimes(1);
  expect(whys).toHaveLength(1);
  expect(pixel(el, 50, 50)).toEqual([0, 0, 255, 255]);
  marker('data-unrelated', '1');
  await twoFrames();
  expect(whys).toHaveLength(1);
  c.destroy();
  update.mockClear();
  marker('light');
  await twoFrames();
  expect(update).not.toHaveBeenCalled();
});

test('no data, null and [] draw an empty frame, and later data draws', () => {
  for (const props of [{}, { data: null }, { data: [] }] satisfies TestProps[]) {
    const { el, c } = easy(props);
    expect(el.querySelector('canvas')).not.toBeNull();
    expect(grabbed.listed()).toHaveLength(0);
    c.update({ data: ramp(2, () => 0.5), colors: [RED], yAxis: { domain: [0, 1] } });
    expect(pixel(el, 50, 50)).toEqual([255, 0, 0, 255]);
  }
});

test("theme 'auto' follows a media change with the theme and its palette, and destroy stops listening", () => {
  const { flip, media } = mockMedia(false);
  const { c } = easy({ data: pair(), y: ['a', 'b'] }, schemed('light dark'));
  expect(grabbed.theme()).toBe(light);
  const spy = vi.spyOn(c.chart, 'update');
  flip(true);
  expect(keysOf(spy)).toEqual([['marks', 'theme']]);
  expect(grabbed.theme()).toBe(dark);
  expect(built[0]!.color).toBe(paletteDark[0]);
  c.destroy();
  expect(media.listeners.size).toBe(0);
});

const SIZE = { width: 100, height: 100, margin: ZERO };
// Drawn at once: these tests read pixels straight after the chart is made.
const BOX = { ...SIZE, animate: false };
const days = <T extends object>(n: number, f: (i: number) => T) =>
  Array.from({ length: n }, (_, i) => ({ date: `2024-01-${String(i + 1).padStart(2, '0')}`, ...f(i) }));
const tipRows = (el: HTMLElement) => {
  const tip = [...el.querySelectorAll('div')].find(d => d.style.zIndex === '100');
  return tip ? [...tip.children].map(c => c.textContent) : undefined;
};
const drawn = (el: HTMLElement) => el.querySelector('canvas')!.toDataURL();
/** Whether some pixel of the canvas is this colour, at least half covered. */
const shows = (el: HTMLElement, color: string) => {
  const c = el.querySelector('canvas')!;
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
  const want = [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16));
  for (let i = 0; i < d.length; i += 4)
    if (d[i + 3]! > 128 && want.every((v, k) => Math.abs(d[i + k]! - v) <= 3)) return true;
  return false;
};
/** The options each build of an xy chart gave the controller. */
const builds_ = <D extends Input | undefined = undefined>(
  props: AreaProps<D> & ScatterProps<D>,
  el = host(),
  kind: 'line' | 'area' | 'bar' | 'scatter' = 'line',
) => {
  const seen: Options[] = [];
  const build = xy(`${kind}Chart`, kind);
  const c: EasyChart<AreaProps<D> & ScatterProps<D>> = create(el, props as never, (p, ctx) => {
    const b = build(p, ctx);
    seen.push(b.options as Options);
    return b;
  });
  return { el, c, seen };
};
const optionsOf = (m: Mark) => m.options as { x: Col; y: Col; color: string; curve?: string; join?: boolean };

test('an easy chart animates and dims the rest on hover unless told not to', () => {
  const data = days(5, () => ({ api: 0.5, web: 0.25 }));
  const lively = lineChart.spec({ data });
  const still = lineChart.spec({ data, animate: false, dim: false });
  expect(lively.dim).toBe(0.3);
  expect(still.dim).toBe(1);
  expect(lineChart.spec({ data, dim: 0.6 }).dim).toBe(0.6);
  expect(lively.use!.length).toBe(still.use!.length + 1);
});

test('lineChart guesses the fields and draws two lines with a legend and an x tooltip', () => {
  const el = host();
  const data = days(5, () => ({ api: 0.5, web: 0.25 }));
  lineChart(el, { data, ...BOX, yAxis: { domain: [0, 1] } });
  expect(shows(el, palette[0]!)).toBe(true);
  expect(shows(el, palette[1]!)).toBe(true);
  expect(entriesOf(el).map(e => e.textContent)).toEqual(['api', 'web']);
  const spec = lineChart.spec({ data });
  expect(spec.x).toMatchObject({ label: 'date', utc: true });
  hover(el, 50, 50);
  expect(tipRows(el)).toEqual(['2024-01-03', 'api: 0.5', 'web: 0.25']);
});

test('lineChart.spec gives the options plot() draws the same, with keys and labels and no auto theme', () => {
  const props = { data: days(5, i => ({ api: i, web: 4 - i })), ...BOX };
  const a = host();
  const b = host();
  lineChart(a, props);
  const spec = lineChart.spec(props);
  plot(b, spec);
  expect(drawn(a)).toBe(drawn(b));
  expect(spec.marks.map(m => [m.key, m.label])).toEqual([
    ['series:api', 'api'],
    ['series:web', 'web'],
  ]);
  expect(lineChart.spec({ ...props, theme: 'auto' })).not.toHaveProperty('theme');
  expect(spec).not.toHaveProperty('theme');
  expect(spec.marks.map(m => m.color)).toEqual(palette.slice(0, 2));
  expect(lineChart.spec({ ...props, theme: 'dark' })).toMatchObject({ theme: dark });
});

test('lineChart: one series has no legend, a number array is "value", and the features follow the props', async () => {
  const one = host();
  lineChart(one, { data: days(3, i => ({ api: i })), ...BOX });
  expect(entriesOf(one)).toEqual([]);

  const numbers = host();
  lineChart(numbers, { data: [1, 2, 3], ...BOX, yAxis: { domain: [0, 4] } });
  expect(lineChart.spec({ data: [1, 2, 3] }).marks.map(m => m.label)).toEqual(['value']);
  hover(numbers, 50, 50);
  expect(tipRows(numbers)).toEqual(['1', 'value: 2']);

  const data = days(3, i => ({ api: i, web: i + 1 }));
  const off = host();
  lineChart(off, { data, ...BOX, legend: false, tooltip: false });
  hover(off, 50, 50);
  expect(entriesOf(off)).toEqual([]);
  expect(tipRows(off)).toBeUndefined();

  const many = host();
  const long = Array.from({ length: 60 }, (_, i) => ({ s: `series ${i % 30}`, x: i % 2, v: 0.5 }));
  lineChart(many, { data: long, series: 's', width: 300, height: 600, legend: { rows: 1 } });
  expect(new Set(entriesOf(many).map(s => s.parentElement)).size).toBe(1);

  const yAfterZoom = async (zoom: Axes['zoom']) => {
    const onViewChange = vi.fn();
    const el = host();
    lineChart(el, { data, ...BOX, zoom, onViewChange });
    await zoomIn(el);
    return onViewChange.mock.calls.at(-1)![0].y;
  };
  narrower(await yAfterZoom({ axes: 'xy' }), await yAfterZoom(true));
});

test('lineChart: a legend appears when an update brings a second series, by recreating the chart', () => {
  const el = host();
  const c = lineChart(el, BOX);
  const canvas = el.querySelector('canvas');
  expect(entriesOf(el)).toEqual([]);
  c.update({ data: days(3, i => ({ api: i, web: i + 1 })) });
  expect(entriesOf(el).map(e => e.textContent)).toEqual(['api', 'web']);
  expect(el.querySelector('canvas')).not.toBe(canvas);
});

test('lineChart x kinds: text is a band axis with a clamped nearest-category title, numbers and the index are linear', () => {
  const data = ['a', 'b', 'c'].map(name => ({ name, v: 0.5 }));
  const spec = lineChart.spec({ data });
  expect(spec.x).toMatchObject({ label: 'name', categories: ['a', 'b', 'c'] });
  const ticked = host();
  lineChart(ticked, { data, width: 300, height: 200 });
  expect(ticked.textContent).toContain('abc');

  const el = host();
  lineChart(el, { data, ...BOX });
  const titleAt = (px: number) => (hover(el, px, 50), tipRows(el)![0]);
  const px = (x: number) => ((x + 0.5) * 100) / 3;
  expect(titleAt(px(1))).toBe('b');
  expect(titleAt(px(1.4))).toBe('b');
  expect(titleAt(px(1.6))).toBe('c');
  expect(titleAt(0.5)).toBe('a');
  expect(titleAt(99.5)).toBe('c');

  const numeric = lineChart.spec({ data: [0, 5, 9].map(t => ({ t, v: t * 2 })) }).x!;
  expect(numeric).toMatchObject({ label: 't', domain: 'nice' });
  expect(numeric).not.toHaveProperty('categories');
  expect(numeric).not.toHaveProperty('utc');
  const index = lineChart.spec({ data: [1, 2, 3] }).x!;
  expect(index).toMatchObject({ label: '', domain: 'nice' });
  expect(index).not.toHaveProperty('scale');
});

test('lineChart: the tooltip follows new categories and a new y format without a recreate', () => {
  const el = host();
  const rows = (names: string[]) => names.map(name => ({ name, v: 0.5 }));
  const c = lineChart(el, { data: rows(['a', 'b', 'c']), ...BOX });
  const chart = c.chart;
  c.update({ data: rows(['p', 'q', 'r']) });
  hover(el, 50, 50);
  expect(tipRows(el)).toEqual(['q', 'v: 0.5']);
  c.update({ yAxis: { format: v => `${v * 100}%` } });
  hover(el, 50, 50);
  expect(tipRows(el)).toEqual(['q', 'v: 50%']);
  expect(c.chart).toBe(chart);
});

test('lineChart identity: an equal copy sends nothing; categories and formats stay the same objects', () => {
  const format = (v: number) => `${v}`;
  const props = { data: ['a', 'b'].map(name => ({ name, v: 1 })), xAxis: { label: 'n' }, yAxis: { format } };
  const { c, seen } = builds_(props);
  const spy = vi.spyOn(c.chart, 'update');
  c.update({ ...props, xAxis: { label: 'n' }, yAxis: { format } });
  expect(spy).not.toHaveBeenCalled();
  c.update({ colors: [RED] });
  c.update({ colors: [BLUE] });
  expect(keysOf(spy)).toEqual([['marks'], ['marks']]);
  const [first, last] = [seen[0]!, seen.at(-1)!];
  expect((last.x as BandAxis).categories).toBe((first.x as BandAxis).categories);
  expect(last.y!.format).toBe(format);
  expect(first.y!.format).toBe(format);
});

test('lineChart sorts rows by x, stably, and keeps the sorted and per-series arrays across updates', () => {
  const sorted = days(6, i => ({ v: (i * 7) % 5 }));
  const props = (data: typeof sorted) => ({ data, ...BOX });
  const a = host();
  const b = host();
  const c = host();
  lineChart(a, props(sorted));
  lineChart(b, props([...sorted].reverse()));
  lineChart(c, props([3, 0, 5, 1, 4, 2].map(i => sorted[i]!)));
  expect(drawn(b)).toBe(drawn(a));
  expect(drawn(c)).toBe(drawn(a));

  const ties = lineChart.spec({
    data: [
      { x: 1, v: 5 },
      { x: 0, v: 1 },
      { x: 1, v: 7 },
    ],
  });
  expect(Array.from(optionsOf(ties.marks[0]!).x)).toEqual([0, 1, 1]);
  expect(Array.from(optionsOf(ties.marks[0]!).y)).toEqual([1, 5, 7]);

  const shuffled = builds_({ data: [...sorted].reverse() });
  shuffled.c.update({ colors: [RED] });
  const [s0, s1] = shuffled.seen.map(o => optionsOf(o.marks[0]!));
  expect(s1!.x).toBe(s0!.x);
  expect(s1!.y).toBe(s0!.y);

  const long = [
    { s: 'a', x: 2, v: 1 },
    { s: 'b', x: 1, v: 2 },
    { s: 'a', x: 0, v: 3 },
    { s: 'b', x: 0, v: 4 },
  ];
  const grouped = builds_({ data: long, series: 's' });
  grouped.c.update({ colors: [RED, BLUE] });
  const [g0, g1] = grouped.seen.map(o => o.marks.map(m => optionsOf(m)));
  for (const i of [0, 1]) {
    expect(g1![i]!.x).toBe(g0![i]!.x);
    expect(g1![i]!.y).toBe(g0![i]!.y);
  }
});

test('lineChart axis props reach the axes by x kind, and the chart props reach plot()', () => {
  const xFormat = (v: number) => `x${v}`;
  const yFormat = (v: number) => `${v} ms`;
  const numeric = lineChart.spec({
    data: [0, 5, 9].map(t => ({ t, v: t })),
    xAxis: { label: 'T', domain: [0, 10], step: 2, format: xFormat },
  });
  expect(numeric.x).toEqual({ label: 'T', domain: [0, 10], step: 2, format: xFormat });

  const timed = lineChart.spec({
    data: days(3, i => ({ v: i })),
    xAxis: { label: 'D', domain: [0, 1e9], format: xFormat, utc: false, unit: 'day', every: 2, step: 5 },
  });
  expect(timed.x).toMatchObject({
    label: 'D',
    domain: [0, 1e9],
    format: xFormat,
    utc: false,
    unit: 'day',
    every: 2,
  });
  expect(timed.x!.step).toBeUndefined();

  const yAxis = { label: 'Y', domain: [0, 2] as [number, number], step: 0.5, format: yFormat };
  const spec = lineChart.spec({
    data: [0, 1, 2].map(t => ({ t, v: 1 })),
    yAxis,
    colors: [RED],
    curve: 'step',
    join: true,
    width: 120,
    height: 80,
    margin: ZERO,
    description: 'Latency',
  });
  expect(spec.y).toEqual(yAxis);
  expect(optionsOf(spec.marks[0]!)).toMatchObject({ color: RED, curve: 'step', join: true });
  expect(spec).toMatchObject({ width: 120, height: 80, margin: ZERO, description: 'Latency' });

  const el = host();
  lineChart(el, { data: [0, 1, 2].map(t => ({ t, v: 1 })), yAxis, ...BOX, description: 'Latency' });
  expect(el.innerHTML).toContain('Latency');
  const root = el.firstElementChild!.getBoundingClientRect();
  expect([root.width, root.height]).toEqual([100, 100]);
  hover(el, 50, 50);
  expect(tipRows(el)).toEqual(['1', 'v: 1 ms']);
});

test('lineChart long data draws a line per series over its own x; a missing y is a gap that join bridges', () => {
  const long = [
    { s: 'a', x: 0, v: 1 },
    { s: 'a', x: 1, v: 2 },
    { s: 'b', x: 1, v: 3 },
    { s: 'a', x: 2, v: 1 },
    { s: 'b', x: 3, v: 4 },
  ];
  const spec = lineChart.spec({ data: long, series: 's' });
  expect(spec.marks.map(m => [m.label, Array.from(optionsOf(m).x)])).toEqual([
    ['a', [0, 1, 2]],
    ['b', [1, 3]],
  ]);

  const data = [1.2, 1.2, null, 1.2, 1.2].map((v, t) => ({ t, v }));
  const props = { data, ...BOX, yAxis: { domain: [0, 2] as [number, number] } };
  const gap = host();
  lineChart(gap, props);
  expect(pixel(gap, 10, 40)[3]).toBeGreaterThan(0);
  expect(pixel(gap, 50, 40)[3]).toBe(0);
  const joined = host();
  lineChart(joined, { ...props, join: true });
  expect(pixel(joined, 50, 40)[3]).toBeGreaterThan(0);
});

/** The rows of one CSS pixel column, top to bottom, in device pixels. */
const columnOf = (el: HTMLElement, x: number) => {
  const c = el.querySelector('canvas')!;
  const d = c.getContext('2d')!.getImageData(Math.round(x * devicePixelRatio), 0, 1, c.height).data;
  return Array.from({ length: c.height }, (_, i) => [...d.subarray(i * 4, i * 4 + 4)]);
};
const near = (got: number[], want: number[]) => got.every((v, i) => Math.abs(v - want[i]!) <= 3);
const rgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
/** How many device pixels of the column are this opaque colour. */
const tall = (column: number[][], color: string) => column.filter(p => near(p, [...rgb(color), 255])).length;
const areaOptions = (m: Mark) => m.options as { x: Col; y: Col; alpha?: number; stack?: string };

test('areaChart fills one y from zero, and two y overlap at half alpha', () => {
  const one = host();
  areaChart(one, { data: days(5, () => ({ v: 0.5 })), ...BOX, yAxis: { domain: [0, 1] } });
  expect(pixel(one, 50, 75)).toEqual([...rgb(palette[0]!), 255]);
  expect(pixel(one, 50, 95)).toEqual([...rgb(palette[0]!), 255]);
  expect(pixel(one, 50, 25)[3]).toBe(0);

  const data = days(5, () => ({ a: 0.75, b: 0.25 }));
  const two = host();
  areaChart(two, { data, ...BOX, legend: false, colors: [RED, BLUE], yAxis: { domain: [0, 1] } });
  expect(near(pixel(two, 50, 40), [255, 0, 0, 128])).toBe(true);
  expect(near(pixel(two, 50, 90), [85, 0, 170, 191])).toBe(true);
  expect(areaChart.spec({ data }).marks.map(m => areaOptions(m).alpha)).toEqual([0.5, 0.5]);
  expect(areaChart.spec({ data, y: 'a' }).marks.map(m => areaOptions(m).alpha)).toEqual([undefined]);
  // @ts-expect-error stacking is for areas
  lineChart.spec({ data, stack: true });
});

test('areaChart stack: true lays the second on the first, hiding the first re-lays it, and the tooltip shows own values', () => {
  const el = host();
  const props = { data: days(5, () => ({ a: 0.25, b: 0.5 })), ...BOX, height: 200 };
  areaChart(el, { ...props, stack: true, colors: [RED, BLUE], yAxis: { domain: [0, 1] } });
  const before = columnOf(el, 50);
  const [a, b] = [tall(before, RED), tall(before, BLUE)];
  expect(b / a).toBeCloseTo(2, 1);
  expect(before.findLastIndex(p => near(p, [...rgb(BLUE), 255]))).toBeLessThan(
    before.findIndex(p => near(p, [...rgb(RED), 255])),
  );
  hover(el, 50, 150);
  expect(tipRows(el)).toEqual(['2024-01-03', 'a: 0.25', 'b: 0.5']);
  hideFirst(el);
  const after = columnOf(el, 50);
  expect(tall(after, RED)).toBe(0);
  expect(Math.abs(tall(after, BLUE) - b)).toBeLessThanOrEqual(2);
  expect(after.findLastIndex(p => p[3]! > 0)).toBe(before.findLastIndex(p => p[3]! > 0));
  expect(areaChart.spec({ ...props, stack: true }).marks.map(m => areaOptions(m).alpha)).toEqual([
    undefined,
    undefined,
  ]);
});

test('areaChart stacks long data over the sorted union of x, a missing value stacking as zero', () => {
  const long = [
    { s: 'b', x: 2, v: 0.5 },
    { s: 'a', x: 1, v: 0.25 },
    { s: 'a', x: 0, v: 0.25 },
    { s: 'b', x: 0, v: 0.5 },
    { s: 'a', x: 2, v: 0.25 },
  ];
  const spec = areaChart.spec({ data: long, series: 's', stack: true });
  const [b, a] = spec.marks.map(m => areaOptions(m));
  expect(spec.marks.map(m => m.label)).toEqual(['b', 'a']);
  expect(Array.from(a!.x)).toEqual([0, 1, 2]);
  expect(b!.x).toBe(a!.x);
  expect(Array.from(a!.y)).toEqual([0.25, 0.25, 0.25]);
  expect(Array.from(b!.y)).toEqual([0.5, Number.NaN, 0.5]);
  expect(b!.stack).toBe(a!.stack);

  const el = host();
  areaChart(el, {
    data: long,
    series: 's',
    stack: true,
    colors: [BLUE, RED],
    legend: false,
    ...BOX,
    yAxis: { domain: [0, 1] },
  });
  const column = columnOf(el, 50);
  expect(tall(column, BLUE)).toBeLessThanOrEqual(2 * devicePixelRatio);
  expect(tall(column, RED) / column.length).toBeCloseTo(0.25, 1);
  expect(tall(columnOf(el, 1), BLUE) / column.length).toBeCloseTo(0.5, 1);

  const { c, seen } = builds_({ data: long, series: 's', stack: true }, host(), 'area');
  c.update({ colors: [RED, BLUE] });
  const [s0, s1] = seen.map(o => o.marks.map(m => areaOptions(m)));
  for (const i of [0, 1]) {
    expect(s1![i]!.x).toBe(s0![i]!.x);
    expect(s1![i]!.y).toBe(s0![i]!.y);
  }
});

test('areaChart keeps its marks for a label-only update and builds them again for colors, stack and data', () => {
  const data = days(5, () => ({ a: 0.25, b: 0.5 }));
  const { c, seen } = builds_({ data, stack: true }, host(), 'area');
  const marks = () => seen.at(-1)!.marks;
  const first = marks();
  c.update({ yAxis: { label: 'share' } });
  expect(marks()).toBe(first);
  for (const p of [{ colors: [RED, BLUE] }, { stack: false }, { data: [...data] }]) {
    const before = marks();
    c.update(p);
    expect(marks()).not.toBe(before);
  }
});

test('areaChart unstacked: a missing y is a gap that join bridges; curve, sorting and long data are as for lineChart', () => {
  const data = [1.2, 1.2, null, 1.2, 1.2].map((v, t) => ({ t, v }));
  const props = { data, ...BOX, yAxis: { domain: [0, 2] as [number, number] } };
  const gap = host();
  areaChart(gap, props);
  expect(pixel(gap, 10, 80)[3]).toBeGreaterThan(0);
  expect(pixel(gap, 50, 80)[3]).toBe(0);
  const joined = host();
  areaChart(joined, { ...props, join: true });
  expect(pixel(joined, 50, 80)[3]).toBeGreaterThan(0);

  const sorted = days(6, i => ({ v: (i * 7) % 5 }));
  const [a, b] = [host(), host()];
  areaChart(a, { data: sorted, ...BOX });
  areaChart(b, { data: [...sorted].reverse(), ...BOX });
  expect(drawn(b)).toBe(drawn(a));

  const long = [
    { s: 'a', x: 2, v: 1 },
    { s: 'b', x: 3, v: 2 },
    { s: 'a', x: 0, v: 3 },
    { s: 'b', x: 1, v: 4 },
  ];
  const marks = (o: Options) =>
    o.marks.map(m => [Array.from(optionsOf(m).x), Array.from(optionsOf(m).y), optionsOf(m).curve]);
  const grouped = { data: long, series: 's' as const, curve: 'step' as const };
  expect(marks(areaChart.spec(grouped))).toEqual(marks(lineChart.spec(grouped)));
  const shuffled = { data: [...sorted].reverse() };
  expect(marks(areaChart.spec(shuffled))).toEqual(marks(lineChart.spec(shuffled)));
});

const barOptions = (m: Mark) =>
  m.options as { x: Col; y: Col; color: string; stack?: string; dodge?: string };
const tallShare = (el: HTMLElement, x: number, color: string) => {
  const column = columnOf(el, x);
  return tall(column, color) / column.length;
};

test('barChart draws one bar per row from zero on a band axis whose ticks are the names', () => {
  const data = [
    { name: 'a', value: 1 },
    { name: 'b', value: 2 },
    { name: 'c', value: 3 },
  ];
  const spec = barChart.spec({ data });
  const x = spec.x as BandAxis;
  expect(x).toMatchObject({ label: 'name', categories: ['a', 'b', 'c'] });
  expect(x.scale!(x, () => [0, 0]).ticks.map(t => t.label)).toEqual(['a', 'b', 'c']);
  expect(spec.marks.map(m => [m.label, Array.from(barOptions(m).x), Array.from(barOptions(m).y)])).toEqual([
    ['value', [0, 1, 2], [1, 2, 3]],
  ]);
  const el = host();
  barChart(el, { data, ...BOX, colors: [RED], yAxis: { domain: [0, 4] } });
  expect(tallShare(el, 16, RED)).toBeCloseTo(0.25, 1);
  expect(tallShare(el, 83, RED)).toBeCloseTo(0.75, 1);
  expect(near(pixel(el, 16, 99), [...rgb(RED), 255])).toBe(true);
  expect(pixel(el, 16, 70)[3]).toBe(0);
});

test('barChart tooltip names the category, the series under the pointer and its own value', () => {
  const one = host();
  barChart(one, {
    data: [
      { name: 'a', value: 1 },
      { name: 'b', value: 2 },
      { name: 'c', value: 3 },
    ],
    ...BOX,
    yAxis: { domain: [0, 4] },
  });
  hover(one, 50, 90);
  expect(tipRows(one)).toEqual(['b · value: 2']);

  const data = [
    { name: 'a', p: 1, q: 3 },
    { name: 'b', p: 2, q: 1 },
  ];
  const props = { data, ...BOX, legend: false, yAxis: { domain: [0, 4] as [number, number] } };
  const side = host();
  barChart(side, props);
  hover(side, 15, 95);
  expect(tipRows(side)).toEqual(['a · p: 1']);
  hover(side, 35, 95);
  expect(tipRows(side)).toEqual(['a · q: 3']);
  const stacked = host();
  barChart(stacked, { ...props, stack: true });
  hover(stacked, 25, 50);
  expect(tipRows(stacked)).toEqual(['a · q: 3']);
  hover(stacked, 25, 90);
  expect(tipRows(stacked)).toEqual(['a · p: 1']);
});

test('barChart draws two y side by side within each category, and stack: true stacks them', () => {
  const data = [
    { name: 'a', p: 1, q: 3 },
    { name: 'b', p: 2, q: 1 },
  ];
  const props = {
    data,
    ...BOX,
    legend: false,
    colors: [RED, BLUE],
    yAxis: { domain: [0, 4] as [number, number] },
  };
  const side = host();
  barChart(side, props);
  expect(tallShare(side, 15, RED)).toBeCloseTo(0.25, 1);
  expect(tallShare(side, 15, BLUE)).toBe(0);
  expect(tallShare(side, 35, BLUE)).toBeCloseTo(0.75, 1);
  expect(tallShare(side, 35, RED)).toBe(0);
  const stacked = host();
  barChart(stacked, { ...props, stack: true });
  expect(tallShare(stacked, 25, RED)).toBeCloseTo(0.25, 1);
  expect(tallShare(stacked, 25, BLUE)).toBeCloseTo(0.75, 1);
  expect(barChart.spec(props).marks.map(m => [barOptions(m).dodge, barOptions(m).stack])).toEqual([
    ['dodge', undefined],
    ['dodge', undefined],
  ]);
  // @ts-expect-error curves are for lines and areas
  barChart.spec({ data, curve: 'step' });
});

const GREEN = '#00ff00';
const YELLOW = '#ffff00';
const GROUPS = [{ c: 'a', p: 1, q: 2, r: 3, s: 1 }];
const BARE = {
  ...BOX,
  xAxis: false as const,
  yAxis: { domain: [0, 4] as [number, number] },
  grid: false,
  legend: false,
};
const stacksOf = (o: Options) => o.marks.map(m => [m.label, barOptions(m).stack, barOptions(m).dodge]);

test('barChart group stands the stacks of its groups side by side, by series id or by a field with series', () => {
  const wide = { data: GROUPS, x: 'c', y: ['p', 'q', 'r', 's'], stack: true } as const;
  const el = host();
  barChart(el, {
    ...wide,
    ...BARE,
    colors: [RED, BLUE, GREEN, YELLOW],
    group: { p: 'one', q: 'one', r: 'two', s: 'two' },
  });
  expect([
    tallShare(el, 30, RED),
    tallShare(el, 30, BLUE),
    tallShare(el, 70, GREEN),
    tallShare(el, 70, YELLOW),
  ]).toEqual([0.25, 0.5, 0.75, 0.25]);
  expect([tallShare(el, 30, GREEN), tallShare(el, 70, BLUE), tallShare(el, 5, RED)]).toEqual([0, 0, 0]);
  hover(el, 30, 50);
  expect(tipRows(el)).toEqual(['a · q: 2']);
  hover(el, 70, 10);
  expect(tipRows(el)).toEqual(['a · s: 1']);

  expect(stacksOf(barChart.spec({ ...wide, group: { p: 'one', r: 'one', constructor: 'two' } }))).toEqual([
    ['p', 'group:one', 'dodge'],
    ['q', 'series:q', 'dodge'],
    ['r', 'group:one', 'dodge'],
    ['s', 'series:s', 'dodge'],
  ]);
  expect(stacksOf(barChart.spec(wide))).toEqual(['p', 'q', 'r', 's'].map(id => [id, 'stack', undefined]));

  const long = [
    { c: 'a', s: 'p', g: 'one', v: 1 },
    { c: 'a', s: 'q', g: 'one', v: 2 },
    { c: 'b', s: 'r', g: 'two', v: 3 },
    { c: 'b', s: 'q', g: 'one', v: 2 },
    { c: 'a', s: 'n', g: null, v: 1 },
  ];
  const byField = barChart.spec({ data: long, x: 'c', y: 'v', series: 's', group: 'g', stack: true });
  expect(stacksOf(byField)).toEqual([
    ['p', 'group:one', 'dodge'],
    ['q', 'group:one', 'dodge'],
    ['r', 'group:two', 'dodge'],
    ['n', 'series:n', 'dodge'],
  ]);
  expect(
    stacksOf(
      barChart.spec({ data: long, x: 'c', y: 'v', series: 's', group: { r: 'one', n: 'one' }, stack: true }),
    ),
  ).toEqual([
    ['p', 'series:p', 'dodge'],
    ['q', 'series:q', 'dodge'],
    ['r', 'group:one', 'dodge'],
    ['n', 'group:one', 'dodge'],
  ]);

  const listed = host();
  barChart(listed, { ...wide, ...BOX, width: 400, group: { p: 'one', q: 'one', r: 'two', s: 'two' } });
  expect(entriesOf(listed).map(e => e.textContent)).toEqual(['p', 'q', 'r', 's']);
});

test('barChart group lies down with horizontal, the tooltip naming the member', () => {
  const el = host();
  barChart(el, {
    data: GROUPS,
    x: 'c',
    y: ['p', 'q', 'r', 's'],
    stack: true,
    group: { p: 'one', q: 'one', r: 'two', s: 'two' },
    horizontal: true,
    ...BOX,
    legend: false,
    grid: false,
    yAxis: false,
    xAxis: { domain: [0, 4] },
    colors: [RED, BLUE, GREEN, YELLOW],
  });
  hover(el, 50, 30);
  expect(tipRows(el)).toEqual(['a · q: 2']);
  hover(el, 90, 70);
  expect(tipRows(el)).toEqual(['a · s: 1']);
});

test('barChart group throws without stack, as a field without series, with errorBars, color or y2, and for a series in two groups, on build and on update', () => {
  const rows = [
    { c: 'a', s: 'p', g: 'one', v: 1, w: 2, low: 0, high: 2, ink: RED },
    { c: 'b', s: 'p', g: 'two', v: 1, w: 2, low: 0, high: 2, ink: RED },
  ];
  const wide = rows.map(({ c, v, w, low, high }) => ({ c, v, w, low, high }));
  const ok = { data: wide, x: 'c', y: 'v', stack: true, group: { v: 'one' } } as const;
  const faults: [Record<string, unknown>, RegExp][] = [
    [{ stack: undefined }, /^barChart: group needs stack: true\. Pass stack: true, or leave out group\.$/],
    [
      { group: 'g' },
      /^barChart: group as a field needs series\. Pass group as an object by series id, or series\.$/,
    ],
    [
      { errorBars: { low: 'low', high: 'high' } },
      /^barChart: group does not apply with errorBars\. Leave out group or errorBars\.$/,
    ],
    [{ color: 'ink' }, /^barChart: group does not apply with color\. Leave out group or color\.$/],
    [{ y2: 'w' }, /^barChart: group does not apply with y2\. Leave out group or y2\.$/],
    [
      { data: rows, series: 's', group: 'g' },
      /^barChart: series "p" is in two groups, "one" and "two"\. The fields are .*\. Pass group as a field with one value per series\.$/,
    ],
  ];
  for (const [change, error] of faults) {
    expect(() => barChart.spec({ ...ok, ...change } as never)).toThrow(error);
    if (!('series' in change))
      expect(() => barChart.spec({ ...ok, data: null, ...change } as never)).toThrow(error);
  }
  expect(() => barChart.spec(ok)).not.toThrow();
  expect(() =>
    barChart.spec({ ...ok, data: rows.slice(0, 1), series: 's', group: 'g' } as never),
  ).not.toThrow();

  const el = host();
  const chart = barChart(el, { ...ok, ...BOX });
  onTestFinished(() => chart.destroy());
  const before = drawn(el);
  for (const [change, error] of faults) {
    expect(() => chart.update(change as never)).toThrow(error);
    expect(drawn(el)).toBe(before);
  }
  chart.update({ y: ['v', 'w'], group: { v: 'one', w: 'two' } });
  expect(drawn(el)).not.toBe(before);
});

test('comboChart bars take group; it throws without stack and with y2Bars', () => {
  const data = [{ c: 'a', p: 1, q: 2, r: 3, l: 1 }];
  const props = {
    data,
    x: 'c',
    bars: ['p', 'q', 'r'],
    lines: 'l',
    stack: true,
    group: { p: 'one', q: 'two', r: 'one' },
  } as const;
  expect(stacksOf(comboChart.spec(props)).filter(([, stack]) => stack)).toEqual([
    ['p', 'group:one', 'dodge'],
    ['q', 'group:two', 'dodge'],
    ['r', 'group:one', 'dodge'],
  ]);
  expect(() => comboChart.spec({ ...props, stack: false })).toThrow(/^comboChart: group needs stack: true\./);
  expect(() => comboChart.spec({ ...props, bars: ['p', 'q'], y2Bars: 'r' })).toThrow(
    /^comboChart: group does not apply with y2Bars\. Leave out group or y2Bars\.$/,
  );
  expect(() => comboChart.spec({ ...props, group: 'c' } as never)).toThrow(
    /^comboChart: group as a field needs series\. Pass group as an object by series id\.$/,
  );
  expect(() => comboChart.spec({ ...props, bars: ['p', 'q'], y2Lines: 'r' })).not.toThrow();
});

test('barChart group: an equal copy sends nothing, and a change re-lays the bars', () => {
  const props = () =>
    ({
      data: GROUPS,
      x: 'c',
      y: ['p', 'q', 'r', 's'],
      stack: true,
      group: { p: 'one', q: 'one', r: 'two', s: 'two' },
    }) as const;
  const el = host();
  const c = barChart(el, { ...BARE, ...props(), colors: [RED, BLUE, GREEN, YELLOW] });
  const update = vi.spyOn(c.chart, 'update');
  c.update(props());
  expect(update).not.toHaveBeenCalled();
  c.update({ group: { p: 'one', q: 'two', r: 'two', s: 'two' } });
  expect(update).toHaveBeenCalledTimes(1);
  expect(Object.keys(update.mock.calls[0]![0])).toEqual(['marks']);
  expect([tallShare(el, 30, RED), tallShare(el, 70, BLUE)]).toEqual([0.25, 0.5]);
});

test('barChart wide data: one category per row in row order, labelled with the ISO date or the number', () => {
  const categories = (o: Options) => (o.x as BandAxis).categories;
  const dated = barChart.spec({
    data: [
      { date: '2024-01-02', v: 1 },
      { date: '2024-01-01', v: 2 },
      { date: '2024-01-02', v: 3 },
    ],
  });
  expect(categories(dated)).toEqual(['2024-01-02', '2024-01-01', '2024-01-02']);
  expect(Array.from(barOptions(dated.marks[0]!).x)).toEqual([0, 1, 2]);
  expect(Array.from(barOptions(dated.marks[0]!).y)).toEqual([1, 2, 3]);
  const numbered = barChart.spec({
    data: [
      { year: 2020, v: 1 },
      { year: 2019, v: 2 },
    ],
  });
  expect(categories(numbered)).toEqual(['2020', '2019']);
  expect(numbered.x).toMatchObject({ label: 'year' });
});

test('barChart long data: one category per distinct x in order of first appearance, over the union', () => {
  const data = [
    { s: 'a', x: 20, v: 1 },
    { s: 'b', x: 10, v: 2 },
    { s: 'a', x: 30, v: 3 },
    { s: 'a', x: 20, v: 4 },
  ];
  const spec = barChart.spec({ data, series: 's' });
  expect((spec.x as BandAxis).categories).toEqual(['20', '10', '30']);
  const [a, b] = spec.marks.map(m => barOptions(m));
  expect(Array.from(a!.x)).toEqual([0, 1, 2]);
  expect(b!.x).toBe(a!.x);
  expect(Array.from(a!.y)).toEqual([4, Number.NaN, 3]);
  expect(Array.from(b!.y)).toEqual([Number.NaN, 2, Number.NaN]);

  const props = {
    data,
    series: 's' as const,
    ...BOX,
    legend: false,
    colors: [RED, BLUE],
    yAxis: { domain: [0, 5] as [number, number] },
  };
  const side = host();
  barChart(side, props);
  expect(tallShare(side, 43, RED)).toBe(0);
  expect(tallShare(side, 57, BLUE)).toBeCloseTo(0.4, 1);
  const stacked = host();
  barChart(stacked, { ...props, stack: true });
  expect(tallShare(stacked, 50, BLUE)).toBeCloseTo(0.4, 1);
  expect(near(pixel(stacked, 50, 99), [...rgb(BLUE), 255])).toBe(true);
  expect(tallShare(stacked, 16, RED)).toBeCloseTo(0.8, 1);
});

test('barChart ignores xAxis.utc: the same categories and grouping either way', () => {
  const data = [
    { s: 'a', t: '2024-01-02T00:00:00Z', v: 1 },
    { s: 'b', t: '2024-01-01', v: 2 },
    { s: 'a', t: '2024-01-01T00:00:00Z', v: 3 },
  ];
  const specs = [undefined, true, false].map(utc =>
    barChart.spec({ data, series: 's', ...(utc !== undefined && { xAxis: { utc } }) }),
  );
  for (const spec of specs) {
    expect((spec.x as BandAxis).categories).toEqual(['2024-01-02', '2024-01-01']);
    expect(spec.marks.map(m => Array.from(barOptions(m).y))).toEqual([
      [1, 3],
      [Number.NaN, 2],
    ]);
  }
});

test('barChart: a missing or NaN y draws no bar and the others keep their places; negatives go below zero', () => {
  const data = [
    { name: 'a', v: 1 },
    { name: 'b', v: null },
    { name: 'c', v: Number.NaN },
    { name: 'd', v: -1 },
  ];
  const el = host();
  barChart(el, { data, ...BOX, colors: [RED], yAxis: { domain: [-2, 2] } });
  expect(near(pixel(el, 12, 40), [...rgb(RED), 255])).toBe(true);
  expect(pixel(el, 12, 60)[3]).toBe(0);
  expect(tallShare(el, 37, RED)).toBe(0);
  expect(tallShare(el, 62, RED)).toBe(0);
  expect(near(pixel(el, 87, 60), [...rgb(RED), 255])).toBe(true);
  expect(pixel(el, 87, 40)[3]).toBe(0);
});

test('barChart identity: the index column and the categories stay the same objects across non-data updates', () => {
  const data = [
    { s: 'a', x: 'q1', v: 1 },
    { s: 'b', x: 'q2', v: 2 },
  ];
  const { c, seen } = builds_({ data, series: 's' }, host(), 'bar');
  c.update({ colors: [RED, BLUE] });
  c.update({ stack: true });
  c.update({ yAxis: { label: 'v' } });
  const [first, ...rest] = seen;
  for (const o of rest) {
    expect((o.x as BandAxis).categories).toBe((first!.x as BandAxis).categories);
    o.marks.forEach((m, i) => expect(barOptions(m).x).toBe(barOptions(first!.marks[i]!).x));
  }
  c.update({ data: [...data] });
  expect((seen.at(-1)!.x as BandAxis).categories).not.toBe((first!.x as BandAxis).categories);
});

const dotOptions = (m: Mark) => m.options as { x: Col; y: Col; r: Col; color: string };
const columns = (o: Options) =>
  o.marks.map(m => [
    m.label,
    Array.from(dotOptions(m).x),
    Array.from(dotOptions(m).y),
    Array.from(dotOptions(m).r),
  ]);
const DOMAINS = {
  xAxis: { domain: [0, 10] as [number, number] },
  yAxis: { domain: [0, 10] as [number, number] },
};
const isRed = (el: HTMLElement, x: number, y: number) => near(pixel(el, x, y), [...rgb(RED), 255]);

test('scatterChart draws a dot of radius 4 at each row in row order, both axes labelled', () => {
  const data = [
    { height: 7, weight: 3 },
    { height: 3, weight: 7 },
  ];
  const spec = scatterChart.spec({ data });
  expect(spec.x).toMatchObject({ label: 'height' });
  expect(spec.y).toMatchObject({ label: 'weight' });
  expect(columns(spec)).toEqual([['weight', [7, 3], [3, 7], [4, 4]]]);
  const el = host();
  scatterChart(el, { data, ...BOX, ...DOMAINS, colors: [RED] });
  for (const [x, y] of [
    [70, 70],
    [30, 30],
  ] as const) {
    expect(isRed(el, x, y)).toBe(true);
    expect(isRed(el, x + 2, y)).toBe(true);
    expect(isRed(el, x + 5, y)).toBe(false);
  }
  expect(isRed(el, 30, 70)).toBe(false);
});

test('scatterChart and plot() with dots() fit the same margins to dots at the corners', () => {
  const data = [0, 10].flatMap(x => [0, 10].map(y => ({ x, y })));
  const margins = (draw: (el: HTMLElement, onLayout: (l: Layout) => void) => unknown) => {
    const onLayout = vi.fn<(l: Layout) => void>();
    draw(host(), onLayout);
    return onLayout.mock.lastCall![0].margin;
  };
  const props = {
    data,
    x: 'x',
    y: 'y',
    r: 32,
    ...BOX,
    ...DOMAINS,
    margin: undefined,
    legend: false,
  } as const;
  const easy = margins((el, onLayout) => scatterChart(el, { ...props, onLayout }));
  const spec = scatterChart.spec(props);
  const own = margins((el, onLayout) =>
    plot(el, {
      ...spec,
      onLayout,
      marks: [dots({ x: [0, 0, 10, 10], y: [0, 10, 0, 10], r: [32, 32, 32, 32], color: RED })],
    }),
  );
  expect(own).toEqual(easy);
  expect(Math.min(easy.top, easy.right, easy.bottom, easy.left)).toBeGreaterThanOrEqual(32);
});

test('scatterChart r: a number, a field or an accessor, per group with series; the constant column is kept', () => {
  const data = [
    { s: 'a', h: 2, w: 2, size: 2 },
    { s: 'b', h: 5, w: 5, size: 6 },
    { s: 'a', h: 8, w: 8, size: 3 },
  ];
  const el = host();
  scatterChart(el, { data: [{ h: 5, w: 5 }], ...BOX, ...DOMAINS, colors: [RED], r: 8 });
  expect(isRed(el, 56, 50)).toBe(true);
  expect(isRed(el, 59, 50)).toBe(false);
  expect(() => scatterChart(host(), { data, ...BOX, ...DOMAINS, r: -2 })).not.toThrow();
  const grouped = [
    ['a', [2, 8], [2, 8], [2, 3]],
    ['b', [5], [5], [6]],
  ];
  expect(columns(scatterChart.spec({ data, series: 's', r: 'size' }))).toEqual(grouped);
  expect(columns(scatterChart.spec({ data, series: 's', r: d => d.size }))).toEqual(grouped);
  expect(scatterChart.spec({ data, r: 'size' }).x).toMatchObject({ label: 'h' });

  const { c, seen } = builds_({ data, series: 's' }, host(), 'scatter');
  c.update({ colors: [RED, BLUE] });
  c.update({ yAxis: { label: 'w' } });
  const [first, ...rest] = seen;
  for (const o of rest)
    o.marks.forEach((m, i) => expect(dotOptions(m).r).toBe(dotOptions(first!.marks[i]!).r));
  c.update({ r: 8 });
  expect(Array.from(dotOptions(seen.at(-1)!.marks[1]!).r)).toEqual([8]);
});

test('scatterChart series draws one coloured group per value with a legend', () => {
  const data = [
    { species: 'a', h: 2, w: 2 },
    { species: 'b', h: 5, w: 5 },
    { species: 'a', h: 8, w: 8 },
  ];
  const el = host();
  scatterChart(el, { data, series: 'species', ...BOX, ...DOMAINS, colors: [RED, BLUE] });
  expect(shows(el, RED)).toBe(true);
  expect(shows(el, BLUE)).toBe(true);
  expect(entriesOf(el).map(e => e.textContent)).toEqual(['a', 'b']);
});

test('scatterChart answers onHover, onClick and the tooltip anywhere inside a dot of radius 32, and not past it', () => {
  const onClick = vi.fn();
  const onHover = vi.fn();
  const el = host();
  scatterChart(el, { data: [{ h: 5, w: 5 }], x: 'h', y: 'w', r: 32, ...BOX, ...DOMAINS, onClick, onHover });
  hover(el, 50, 80);
  expect(tipRows(el)).toEqual(['w: 5, 5']);
  expect(onHover).toHaveBeenLastCalledWith(
    expect.objectContaining({ hit: expect.objectContaining({ distance: 30 }) }),
  );
  hover(el, 50, 83);
  expect(onHover).toHaveBeenLastCalledWith(expect.objectContaining({ hit: null }));
  click(el, 50, 80);
  click(el, 50, 83);
  expect(onClick.mock.calls.map(([hit]) => hit && hit.distance)).toEqual([30, null]);
});

test("scatterChart tooltip is the nearest dot's series, x and y in the axis formats", () => {
  const data = [
    { s: 'a', h: 2, w: 2.5 },
    { s: 'b', h: 7, w: 1234 },
  ];
  const props = {
    data,
    series: 's' as const,
    ...BOX,
    legend: false,
    yAxis: { domain: [0, 2000] as [number, number] },
  };
  const plain = host();
  scatterChart(plain, { ...props, xAxis: { domain: [0, 10] } });
  hover(plain, 71, 39);
  expect(tipRows(plain)).toEqual(['b: 7, 1,234']);
  const formatted = host();
  scatterChart(formatted, {
    ...props,
    xAxis: { domain: [0, 10], format: v => `${v} cm` },
    yAxis: { ...props.yAxis, format: v => `${v} kg` },
  });
  hover(formatted, 20, 99);
  expect(tipRows(formatted)).toEqual(['a: 2 cm, 2.5 kg']);
  const dated = host();
  scatterChart(dated, { data: [{ t: '2024-01-02', v: 5 }], ...BOX, yAxis: { domain: [0, 10] } });
  hover(dated, 50, 50);
  expect(tipRows(dated)).toEqual(['v: 2024-01-02, 5']);
  const named = host();
  scatterChart(named, {
    data: [{ c: 'east', v: 5 }],
    x: 'c',
    ...BOX,
    xAxis: { format: v => `${v} cm` },
    yAxis: { domain: [0, 10] },
  });
  hover(named, 50, 50);
  expect(tipRows(named)).toEqual(['v: east, 5']);
});

const spans = [
  { dose: 'none', mean: 5, low: 4, high: 6 },
  { dose: 'some', mean: 7, low: 5, high: 8 },
  { dose: 'much', mean: 3, low: 2, high: 3.5 },
];
const errorsOf = (o: Options) =>
  o.marks
    .filter(m => m.type === 'errorBars')
    .map(m => {
      const { x, y1, y2 } = m.options as { x: Col; y1: Col; y2: Col };
      return [m.group, numbers(x), numbers(y1), numbers(y2)];
    });
const PURE = '#00ff00';
const SPREAD = { low: 'low', high: 'high' } as const;

test('errorBars add one unlabelled mark at the x of the series and leave the guessing pool', () => {
  for (const [spec, types] of [
    [lineChart.spec({ data: spans, errorBars: SPREAD }), ['errorBars', 'line']],
    [barChart.spec({ data: spans, errorBars: SPREAD }), ['bar', 'errorBars']],
    [scatterChart.spec({ data: spans, x: 'dose', errorBars: SPREAD }), ['errorBars', 'dots']],
  ] as const) {
    expect(spec.marks.map(m => m.type)).toEqual(types);
    expect((spec.x as BandAxis).categories).toEqual(['none', 'some', 'much']);
    expect(errorsOf(spec)).toEqual([['mean', [0, 1, 2], [4, 5, 2], [6, 8, 3.5]]]);
    expect(spec.marks.map(m => m.label).filter(l => l !== undefined)).toEqual(['mean']);
  }
  const styled = lineChart.spec({
    data: spans,
    y: 'mean',
    colors: [RED],
    errorBars: { low: d => d.mean - 1, high: 'high', cap: 0, width: 3 },
  });
  expect(styled.marks[0]!.options).toMatchObject({ cap: 0, width: 3, color: RED });
  expect(
    errorsOf(
      lineChart.spec({ data: spans, y: 'mean', errorBars: { low: d => d.mean - 1, high: 'high' } }),
    )[0]![2],
  ).toEqual([4, 6, 2]);
  expect(barChart.spec({ data: spans, errorBars: SPREAD }).marks[1]!.color).toBe(light.text);
});

test('errorBars follow a sorted line, a series split and a dropped row, and an end missing draws none', () => {
  const data = [
    { t: 3, s: 'a', v: 3, low: 2.5, high: 3.5 },
    { t: 1, s: 'b', v: 1, low: null, high: 1.5 },
    { t: null, s: 'a', v: 9, low: 8, high: 10 },
    { t: 1, s: 'a', v: 2, low: 1.5, high: 2.5 },
  ];
  const series = { data, x: 't', y: 'v', series: 's', errorBars: SPREAD } as const;
  expect(errorsOf(lineChart.spec(series))).toEqual([
    ['a', [1, 3], [1.5, 2.5], [2.5, 3.5]],
    ['b', [1], [Number.NaN], [1.5]],
  ]);
  expect(errorsOf(scatterChart.spec(series))).toEqual([
    ['a', [3, 1], [2.5, 1.5], [3.5, 2.5]],
    ['b', [1], [Number.NaN], [1.5]],
  ]);
  expect(errorsOf(barChart.spec(series))).toEqual([
    ['a', [0, 1], [2.5, 1.5], [3.5, 2.5]],
    ['b', [0, 1], [Number.NaN, Number.NaN], [Number.NaN, 1.5]],
  ]);
});

test('an automatic y domain leaves out the end left of an incomplete error bar', () => {
  const rows = (high: number | null, low: number | null = null) => [
    { q: 'one', s: 'a', v: 5, low: 4, high: 7 },
    { q: 'two', s: 'a', v: 6, low, high },
    { q: 'one', s: 'b', v: 4, low: 3, high: 5 },
  ];
  for (const chart of [lineChart, barChart, scatterChart])
    for (const count of [2, 3]) {
      const show = (data: ReturnType<typeof rows>) => {
        const el = host();
        chart(el, {
          data: data.slice(0, count),
          x: 'q',
          y: 'v',
          series: 's',
          errorBars: SPREAD,
          width: 200,
          height: 200,
        });
        return el.innerText;
      };
      const none = show(rows(null));
      expect(show(rows(1e6))).toBe(none);
      expect(show(rows(null, -1e6))).toBe(none);
      expect(show(rows(1e6, 5))).not.toBe(none);
    }
});

test('errorBars of one series and another series named like them each keep their own mark on update', () => {
  const spec = (v: number) =>
    lineChart.spec({
      data: ['a', 'errorBars:a', 'series:a'].flatMap(s =>
        [0, 1].map(t => ({ t, s, v: v + t, low: v - 1, high: v + 2 })),
      ),
      x: 't',
      y: 'v',
      series: 's',
      errorBars: SPREAD,
      ...BOX,
    });
  const [before, after] = [spec(1), spec(2)];
  const names = ['a', 'errorBars:a', 'series:a'];
  expect(before.marks.map(m => m.group)).toEqual(names.concat(names));
  const c = plot(host(), before);
  const prepared = after.marks.map(m => vi.spyOn(m, 'prepare'));
  c.update({ marks: after.marks });
  prepared.forEach((p, i) => expect(p.mock.calls[0]![1]).toBe(before.marks[i]));
});

test('errorBars errors name the chart, the field and the prop; areaChart takes none', () => {
  const two = spans.map(d => ({ ...d, other: 1 }));
  const bad =
    (errorBars: object, data: object[] = spans, y?: string) =>
    () =>
      lineChart.spec({ data, y, errorBars } as never);
  expect(bad({ low: 'nope', high: 'high' })).toThrow(
    /^lineChart: there is no field "nope".*Pass errorBars.low as one of these fields\.$/,
  );
  expect(bad({ low: 'low', high: 'dose' })).toThrow(/errorBars.high "dose" is text/);
  expect(bad({ low: 'low', high: (d: { dose: string }) => d.dose }, spans, 'mean')).toThrow(
    /accessor errorBars.high is text/,
  );
  expect(bad(SPREAD, two)).toThrow(/with errorBars there is one y\..*Pass y as one field\.$/);
  expect(() => barChart.spec({ data: two, y: ['mean', 'other'], errorBars: SPREAD })).toThrow(
    /there is one y/,
  );
  expect(() =>
    barChart.spec({ data: spans, x: 'mean', y: 'mean', series: 'dose', stack: true, errorBars: SPREAD }),
  ).toThrow(/^barChart: errorBars do not apply to stacked bars/);
  expect(() => barChart.spec({ data: spans, stack: true, errorBars: SPREAD })).not.toThrow();
  expect(() => lineChart.spec({ data: null, errorBars: { low: 'nope', high: 'nope' } })).not.toThrow();
  expect(areaChart.spec({ data: spans, errorBars: SPREAD } as never).marks.map(m => m.label)).toEqual([
    'mean',
    'low',
    'high',
  ]);
});

test('errorBars on dodged bars stand on their own bar and move with it as a series is hidden', () => {
  const data = [
    { q: 'one', s: 'a', v: 4, low: 2, high: 8 },
    { q: 'one', s: 'b', v: 4, low: 2, high: 8 },
  ];
  const el = host();
  const c = barChart(el, {
    data,
    y: 'v',
    series: 's',
    x: 'q',
    errorBars: { ...SPREAD, width: 2 },
    ...BOX,
    legend: false,
    theme: { ...light, text: PURE },
    colors: [RED, BLUE],
    yAxis: { domain: [0, 10] },
  });
  const green = (x: number) => near(pixel(el, x, 50), [...rgb(PURE), 255]);
  expect([30, 50, 70].map(green)).toEqual([true, false, true]);
  c.update({ hidden: ['b'] });
  expect([30, 50, 70].map(green)).toEqual([false, true, false]);
});

test('errorBars and alpha and ring: an equal copy sends nothing and a change redraws', () => {
  const props = () =>
    ({ data: spans, x: 'dose', errorBars: { ...SPREAD, cap: 4 }, alpha: 0.5, ring: 2 }) as const;
  const el = host();
  const c = scatterChart(el, { ...BOX, ...props() });
  const update = vi.spyOn(c.chart, 'update');
  c.update(props());
  expect(update).not.toHaveBeenCalled();
  for (const change of [
    { errorBars: { ...SPREAD, cap: 0 } },
    { alpha: 0.2 },
    { ring: 3 },
    { errorBars: undefined },
  ]) {
    c.update(change);
    expect(update).toHaveBeenCalledTimes(1);
    expect(Object.keys(update.mock.calls[0]![0])).toEqual(['marks']);
    update.mockClear();
  }
});

test('scatterChart passes alpha and ring to the dots of every series', () => {
  const data = [
    { s: 'a', h: 2, w: 2 },
    { s: 'b', h: 5, w: 5 },
  ];
  for (const m of scatterChart.spec({ data, series: 's', alpha: 0.6, ring: 2 }).marks)
    expect(m.options).toMatchObject({ alpha: 0.6, ring: 2 });
  expect(scatterChart.spec({ data, series: 's' }).marks[0]!.options).not.toHaveProperty('ring');
});

const DELIVERIES = [
  { courier: 'North', minutes: 2, late: 1 },
  { courier: 'East', minutes: 8, late: 3 },
  { courier: 'North', minutes: 5, late: 2 },
];

test('scatterChart puts a text y on a band axis in order of first appearance, by name or accessor', () => {
  const spec = scatterChart.spec({ data: DELIVERIES, x: 'minutes', y: 'courier' });
  expect(spec.x).toMatchObject({ label: 'minutes' });
  expect(spec.y).toMatchObject({ label: 'courier', categories: ['North', 'East'] });
  expect(columns(spec)).toEqual([['courier', [2, 8, 5], [0, 1, 0], [4, 4, 4]]]);
  expect(scatterChart.spec({ data: DELIVERIES, x: 'minutes', y: d => d.courier }).y).toMatchObject({
    label: '',
    categories: ['North', 'East'],
  });
  expect(scatterChart.spec({ data: DELIVERIES, y: 'courier', yAxis: { label: 'Who' } }).y).toMatchObject({
    label: 'Who',
  });
  const grouped = scatterChart.spec({ data: DELIVERIES, x: 'minutes', y: 'courier', series: 'courier' });
  expect(columns(grouped)).toEqual([
    ['North', [2, 5], [0, 0], [4, 4]],
    ['East', [8], [1], [4]],
  ]);
  const both = scatterChart.spec({ data: DELIVERIES, x: 'minutes', y: 'courier', y2: 'late' });
  expect(both.y2).toMatchObject({ label: 'late' });
  expect(both.y2).not.toHaveProperty('categories');
  expect(both.marks[1]!.yAxis).toBe('y2');
});

test('scatterChart tooltip names the category of a text y, and a y2 value stays a number', () => {
  const el = host();
  scatterChart(el, {
    data: DELIVERIES,
    x: 'minutes',
    y: 'courier',
    y2: 'late',
    ...BOX,
    legend: false,
    xAxis: { domain: [0, 10] },
    yAxis: { format: v => `${v} no` },
    y2Axis: { domain: [0, 10] },
  });
  hover(el, 80, 75);
  expect(tipRows(el)).toEqual(['courier: 8, East']);
  hover(el, 80, 70);
  expect(tipRows(el)).toEqual(['late: 8, 3']);
});

test('a text y is never guessed, and is scatterChart alone', () => {
  expect(scatterChart.spec({ data: DELIVERIES }).y).toMatchObject({ label: 'late' });
  expect(() =>
    scatterChart.spec({ data: DELIVERIES.map(({ courier, minutes }) => ({ courier, minutes })) }),
  ).toThrow(/^scatterChart: a scatter chart needs two fields/);
  for (const chart of [lineChart, areaChart, barChart]) {
    expect(() => chart.spec({ data: DELIVERIES, x: 'minutes', y: 'courier' } as never)).toThrow(
      /: y "courier" is text, not numbers\./,
    );
    expect(() =>
      chart.spec({ data: DELIVERIES, x: 'minutes', y: d => d.courier, series: 'courier' }),
    ).toThrow(/: the accessor y1 is text, not numbers\./);
  }
  const dated = [{ at: '2026-01-02', n: 1 }];
  expect(() => scatterChart.spec({ data: dated, x: 'n', y: 'at' })).toThrow(
    /^scatterChart: y "at" is time, not numbers or text/,
  );
  const bad = (props: object) => () =>
    scatterChart.spec({ data: DELIVERIES, x: 'minutes', y: 'courier', ...props } as never);
  expect(bad({ yAxis: LOG })).toThrow(/^scatterChart: yAxis.scale 'log' does not apply to a text y/);
  expect(bad({ errorBars: { low: 'late', high: 'late', axis: 'y' } })).toThrow(
    /^scatterChart: errorBars along y do not apply to a text y/,
  );
});

test('scatterChart errorBars lie down along x with a text y or axis x, and only there', () => {
  const lying = (o: Options) =>
    o.marks
      .filter(m => m.type === 'errorBars')
      .map(m => {
        const { y, x1, x2 } = m.options as { y: Col; x1: Col; x2: Col };
        return [numbers(y), numbers(x1), numbers(x2)];
      });
  const flat = [
    [0, 1, 2],
    [4, 5, 2],
    [6, 8, 3.5],
  ];
  expect(lying(scatterChart.spec({ data: spans, x: 'mean', y: 'dose', errorBars: SPREAD }))).toEqual([flat]);
  const numeric = {
    data: spans,
    x: 'mean',
    y: 'high',
    errorBars: { low: 'low', high: 'high', axis: 'x' },
  } as const;
  expect(lying(scatterChart.spec(numeric))).toEqual([[[6, 8, 3.5], flat[1], flat[2]]]);
  expect(lying(scatterChart.spec({ ...numeric, yAxis: { scale: 'log' } }))[0]!.slice(1)).toEqual(
    flat.slice(1),
  );
  expect(() => scatterChart.spec({ ...numeric, x: 'dose' })).toThrow(
    /^scatterChart: errorBars along x need an x of numbers/,
  );
  expect(() =>
    lineChart.spec({ data: spans, y: 'mean', errorBars: { ...SPREAD, axis: 'y' } } as never),
  ).toThrow(/^lineChart: errorBars.axis applies to scatterChart only/);
});

test("scatterChart shape 'tick' draws ticks r long that answer the tooltip, and an update switches the shape", () => {
  const props = {
    data: DELIVERIES,
    x: 'minutes' as const,
    y: 'courier' as const,
    ...BOX,
    xAxis: { domain: [0, 10] as [number, number] },
    colors: [RED],
  };
  const spec = scatterChart.spec({ ...props, shape: 'tick', r: 10, alpha: 0.6 });
  expect(spec.marks.map(m => [m.type, m.options])).toEqual([
    ['ticks', expect.objectContaining({ size: 10, alpha: 0.6, label: 'courier', color: RED })],
  ]);
  expect(scatterChart.spec({ ...props, shape: 'tick' }).marks[0]!.options).toMatchObject({ size: 4 });
  expect(scatterChart.spec({ ...props, shape: 'dot' }).marks[0]!.type).toBe('dots');
  for (const wrong of [{ r: 'late' }, { ring: 2 }])
    expect(() => scatterChart.spec({ ...props, ...wrong, shape: 'tick' } as never)).toThrow(
      /^scatterChart: .* does not apply to shape 'tick'/,
    );

  const el = host();
  const c = scatterChart(el, { ...props, r: 10 });
  hover(el, 20, 25);
  expect(tipRows(el)).toEqual(['courier: 2, North']);
  expect(isRed(el, 26, 25)).toBe(true);
  c.update({ shape: 'tick' });
  hover(el, 35, 55);
  expect(tipOf(el)()).toBe(false);
  hover(el, 20, 18);
  expect(tipOf(el)()).toBe(true);
  expect(tipRows(el)).toEqual(['courier: 2, North']);
  expect(isRed(el, 26, 25)).toBe(false);
  const inked = (y: number) => [19, 20].some(x => pixel(el, x, y)[3]! > 0);
  expect([33, 25, 17].map(inked)).toEqual([true, true, true]);
  expect([39, 12].map(inked)).toEqual([false, false]);
  c.update({ r: 4 });
  expect([33, 25, 17].map(inked)).toEqual([false, true, false]);
});

test('scatterChart tickWidth paints a tick that wide, redraws on update, and an equal value sends nothing', () => {
  const props = {
    data: DELIVERIES,
    x: 'minutes' as const,
    y: 'late' as const,
    ...BOX,
    xAxis: { domain: [0, 10] as [number, number] },
    yAxis: { domain: [0, 4] as [number, number] },
    colors: [RED],
    shape: 'tick' as const,
    r: 10,
  };
  expect(scatterChart.spec({ ...props, tickWidth: 4 }).marks[0]!.options).toMatchObject({ width: 4 });
  expect(scatterChart.spec(props).marks[0]!.options).not.toHaveProperty('width');
  const el = host();
  const c = scatterChart(el, props);
  const inked = (x: number) => pixel(el, x, 75)[3]! > 0;
  const across = () => [16, 17, 18, 19, 20, 21, 22, 23].map(inked);
  expect(across()).toEqual([false, false, false, true, true, false, false, false]);
  const update = vi.spyOn(c.chart, 'update');
  c.update({ tickWidth: 4 });
  expect(keysOf(update)).toEqual([['marks']]);
  expect(across()).toEqual([false, false, true, true, true, true, false, false]);
  expect([18, 19, 20, 21].every(x => isRed(el, x, 75))).toBe(true);
  c.update({ tickWidth: 4 });
  expect(update).toHaveBeenCalledTimes(1);
  c.update({ tickWidth: undefined });
  expect(across()).toEqual([false, false, false, true, true, false, false, false]);
});

test("scatterChart tickWidth: only a given width reaches past the plot's edge, and the default margins hold a 5 px tick whole", () => {
  const props = {
    data: [{ x: 10, y: 1 }],
    ...BOX,
    margin: { ...ZERO, right: 10 },
    xAxis: { domain: [0, 10] as [number, number] },
    yAxis: { domain: [0, 2] as [number, number] },
    colors: [RED],
    shape: 'tick' as const,
    r: 10,
  };
  const el = host();
  const c = scatterChart(el, props);
  const inked = (x: number) => pixel(el, x, 50)[3]! > 0;
  expect([89, 90, 91].map(inked)).toEqual([true, false, false]);
  c.update({ tickWidth: 1 });
  expect([89, 90, 91].map(inked)).toEqual([true, true, false]);
  c.update({ tickWidth: 5 });
  expect([87, 88, 89, 90, 91, 92, 93].map(inked)).toEqual([true, true, true, true, true, true, false]);

  let layout: Layout | undefined;
  const own = host();
  scatterChart(own, {
    ...props,
    margin: undefined,
    tickWidth: 5,
    onLayout: l => {
      layout = l;
    },
  });
  const [at, mid] = [layout!.xPx!(10), layout!.yPx!(1)];
  expect(layout!.margin.right).toBeGreaterThanOrEqual(3);
  expect([-3, -2, -1, 0, 1, 2].map(d => pixel(own, Math.floor(at) + d, Math.round(mid))[3]! > 0)).toEqual([
    true,
    true,
    true,
    true,
    true,
    true,
  ]);
});

test("scatterChart tickWidth takes shape 'tick' and 0 or more, at build and on update, with data or none", () => {
  const props = {
    data: DELIVERIES,
    x: 'minutes' as const,
    y: 'late' as const,
    ...BOX,
    xAxis: { domain: [0, 10] as [number, number] },
  } as const;
  const shapeless = /^scatterChart: tickWidth applies to shape 'tick' only$/;
  const wide = /^scatterChart: tickWidth takes 0 or more$/;
  for (const shape of ['dot', 'star', undefined] as const)
    expect(() => scatterChart.spec({ ...props, shape, tickWidth: 2 })).toThrow(shapeless);
  for (const data of [DELIVERIES, []])
    for (const tickWidth of [-1, Number.NaN, Infinity, '2', null])
      expect(() => scatterChart.spec({ ...props, data, shape: 'tick', tickWidth } as never)).toThrow(wide);

  const el = host();
  const c = scatterChart(el, { ...props, shape: 'tick', tickWidth: 4 });
  const before = drawn(el);
  expect(() => c.update({ shape: 'dot' })).toThrow(shapeless);
  expect(() => c.update({ tickWidth: -1 })).toThrow(wide);
  expect(drawn(el)).toBe(before);
  const dots = scatterChart(host(), props);
  expect(() => dots.update({ tickWidth: 2 })).toThrow(shapeless);
  const empty = scatterChart(host(), { ...props, data: [] as typeof DELIVERIES, shape: 'tick' });
  expect(() => empty.update({ tickWidth: Number.NaN })).toThrow(wide);
  expect(() =>
    scatterChart(host(), { ...props, data: [] as typeof DELIVERIES, shape: 'tick', tickWidth: -2 }),
  ).toThrow(wide);
});

test('scatterChart tickWidth 0 draws no tick and answers the pointer as a 1 px tick does', () => {
  const props = {
    data: DELIVERIES,
    x: 'minutes' as const,
    y: 'late' as const,
    ...BOX,
    xAxis: { domain: [0, 10] as [number, number] },
    yAxis: { domain: [0, 4] as [number, number] },
    shape: 'tick' as const,
    r: 10,
  };
  const hits = (tickWidth?: number) => {
    const el = host();
    const onHover = vi.fn();
    scatterChart(el, { ...props, tickWidth, onHover });
    hover(el, 21, 75);
    const { row, distance } = lastHit(onHover)!;
    return { row, distance, ink: [19, 20].some(x => pixel(el, x, 75)[3]! > 0) };
  };
  expect(hits()).toEqual({ row: 0, distance: 1, ink: true });
  expect(hits(0)).toEqual({ row: 0, distance: 1, ink: false });
});

const tipColors = (el: HTMLElement) => tipRowsOf(el).map(r => swatchOf(r)?.style.backgroundColor);
const TEN = { yAxis: { domain: [0, 10] as [number, number] } };
const lastHit = (spy: { mock: { lastCall?: unknown[] } }) => (spy.mock.lastCall![0] as Hover | null)?.hit;

test("scatterChart shape 'tick' answers onHover and onClick with the row's source", () => {
  const [onHover, onClick] = [vi.fn(), vi.fn()];
  const el = host();
  scatterChart(el, {
    data: DELIVERIES,
    x: 'minutes',
    y: 'courier',
    ...BOX,
    xAxis: { domain: [0, 10] },
    shape: 'tick',
    onHover,
    onClick,
  });
  hover(el, 21, 25);
  expect(lastHit(onHover)).toMatchObject({ row: 0, source: 0, distance: 1 });
  click(el, 49, 23);
  expect(onClick.mock.lastCall![0]).toMatchObject({ row: 2, source: 2 });
  hover(el, 35, 55);
  expect(lastHit(onHover)).toBeNull();
});

test('errorBars on a scatter answer with the tooltip, the colour and the source their point has, by the series label', () => {
  const onHover = vi.fn();
  const el = host();
  scatterChart(el, {
    data: spans,
    x: 'dose',
    y: { field: 'mean', label: 'Mean' },
    errorBars: SPREAD,
    ...BOX,
    ...TEN,
    colors: [RED],
    onHover,
  });
  hover(el, 50, 30);
  const [text, color] = [tipRows(el), tipColors(el)];
  expect(text).toEqual(['Mean: some, 7 (5 – 8)']);
  hover(el, 50, 45);
  expect([tipRows(el), tipColors(el)]).toEqual([text, color]);
  const hit = lastHit(onHover)!;
  expect(hit).toMatchObject({ row: 1, source: 1, y: 7, mark: { type: 'errorBars' } });
  expect(hit).not.toHaveProperty('value');
});

test('errorBars lying on a scatter with a text y or a log y answer x as the observation, as their point', () => {
  const onHover = vi.fn();
  const el = host();
  scatterChart(el, {
    data: spans,
    x: 'mean',
    y: 'dose',
    errorBars: SPREAD,
    ...BOX,
    xAxis: { domain: [0, 10] },
    onHover,
  });
  hover(el, 70, 50);
  const text = tipRows(el);
  expect(text).toEqual(['dose: 7 (5 – 8), some']);
  hover(el, 55, 50);
  expect(tipRows(el)).toEqual(text);
  expect(lastHit(onHover)).toMatchObject({ row: 1, source: 1, x: 7, mark: { type: 'errorBars' } });
  expect(lastHit(onHover)).not.toHaveProperty('value');

  const logged = host();
  scatterChart(logged, {
    data: spans,
    x: 'mean',
    y: 'high',
    errorBars: { low: 'low', high: 'high', axis: 'x' },
    ...BOX,
    xAxis: { domain: [0, 10] },
    yAxis: { scale: 'log', domain: [1, 10] },
    onHover,
  });
  hover(logged, 70, 10);
  const dot = tipRows(logged);
  expect(dot).toEqual(['high: 7 (5 – 8), 8']);
  hover(logged, 55, 10);
  expect(tipRows(logged)).toEqual(dot);
  expect(lastHit(onHover)).toMatchObject({ row: 1, source: 1, x: 7, mark: { type: 'errorBars' } });
});

test('errorBars on dodged bars answer with the tooltip and colour of their bar, y the observation, and the source', () => {
  const onHover = vi.fn();
  const el = host();
  barChart(el, {
    data: [
      { q: 'one', s: 'a', v: 7, low: 5, high: 8 },
      { q: 'one', s: 'b', v: 4, low: 2, high: 6 },
    ],
    y: 'v',
    series: 's',
    x: 'q',
    errorBars: SPREAD,
    ...BOX,
    ...TEN,
    legend: false,
    colors: [RED, BLUE],
    onHover,
  });
  hover(el, 30, 60);
  const [text, color] = [tipRows(el), tipColors(el)];
  expect(text).toEqual(['one · a: 7 (5 – 8)']);
  hover(el, 30, 25);
  expect([tipRows(el), tipColors(el)]).toEqual([text, color]);
  expect(lastHit(onHover)).toMatchObject({ row: 0, source: 0, y: 7, mark: { type: 'errorBars' } });
  expect(lastHit(onHover)).not.toHaveProperty('value');
});

test("a bar coloured by color keeps its row's colour in the tooltip over its cap, and a row with no value answers at the middle of its ends", () => {
  const onHover = vi.fn();
  const el = host();
  barChart(el, {
    data: [
      { c: 'a', v: null, low: 2, high: 6, ink: RED },
      { c: 'b', v: 5, low: 4, high: 9, ink: '#00ff00' },
    ],
    x: 'c',
    y: 'v',
    color: 'ink',
    errorBars: SPREAD,
    ...BOX,
    ...TEN,
    onHover,
  });
  hover(el, 77, 10);
  expect(tipColors(el)).toEqual(['rgb(0, 255, 0)']);
  expect(lastHit(onHover)).toMatchObject({ row: 1, source: 1, mark: { type: 'errorBars' } });
  hover(el, 25, 60);
  expect(lastHit(onHover)).toMatchObject({ row: 0, source: 0, y: 4, mark: { type: 'errorBars' } });
  expect(tipRows(el)).toEqual(['a · v: –']);
});

test('on a log y, an error bar with no value answers at the middle of its ends as written', () => {
  const onHover = vi.fn();
  const el = host();
  scatterChart(el, {
    data: [{ x: 5, mean: null, low: 1, high: 9 }],
    x: 'x',
    y: 'mean',
    errorBars: SPREAD,
    ...BOX,
    xAxis: { domain: [0, 10] },
    yAxis: { scale: 'log', domain: [1, 10] },
    onHover,
  });
  hover(el, 50, 50);
  expect(lastHit(onHover)).toMatchObject({ row: 0, source: 0, mark: { type: 'errorBars' } });
  expect(lastHit(onHover)!.y).toBeCloseTo(5, 9);
  expect(tipRows(el)).toEqual(['mean: 5, –']);
});

test('on a log y, an error bar over a value the axis cannot plot shows its value as a gap', () => {
  for (const mean of [0, -3]) {
    const onHover = vi.fn();
    const el = host();
    scatterChart(el, {
      data: [{ x: 5, mean, low: 1, high: 9 }],
      x: 'x',
      y: 'mean',
      errorBars: SPREAD,
      ...BOX,
      xAxis: { domain: [0, 10] },
      yAxis: { scale: 'log', domain: [1, 10] },
      onHover,
    });
    hover(el, 50, 50);
    expect(lastHit(onHover)!.y).toBeCloseTo(5, 9);
    expect(tipRows(el)).toEqual(['mean: 5, –']);
  }
});

test('an error bar with no value between ends near the largest double answers at their middle, not Infinity', () => {
  const onHover = vi.fn();
  const el = host();
  scatterChart(el, {
    data: [{ x: 5, mean: null, low: 1e308, high: 1.6e308 }],
    x: 'x',
    y: 'mean',
    errorBars: SPREAD,
    ...BOX,
    xAxis: { domain: [0, 10] },
    yAxis: { scale: 'log', domain: [1e308, 1.7e308] },
    onHover,
  });
  hover(el, 50, 50);
  expect(lastHit(onHover)!.y / 1.3e308).toBeCloseTo(1, 9);
});

test("a lineChart's error bar gives onHover its row and leaves the x-mode tooltip and the focus as they were", () => {
  const onHover = vi.fn();
  const data = [0, 1, 2].flatMap(t => [
    { t, s: 'a', v: 2, low: 1, high: 5.5 },
    { t, s: 'b', v: 9.5, low: null, high: null },
  ]);
  const shown = (errorBars?: typeof SPREAD) => {
    const el = host();
    lineChart(el, {
      data,
      x: 't',
      y: 'v',
      series: 's',
      errorBars,
      ...BOX,
      ...TEN,
      xAxis: { domain: [0, 2] },
      colors: [RED, BLUE],
      legend: false,
      onHover,
    });
    hover(el, 52, 45);
    return { tip: tipRows(el), b: pixel(el, 10, 5) };
  };
  const plain = shown();
  expect(lastHit(onHover)).toBeNull();
  expect(shown(SPREAD)).toEqual(plain);
  expect(lastHit(onHover)).toMatchObject({ row: 1, source: 2, y: 2, mark: { type: 'errorBars' } });
});

test("a red line's error bars are still red, and a bar chart's take the text colour", () => {
  const el = host();
  lineChart(el, {
    data: spans,
    y: 'mean',
    errorBars: { ...SPREAD, width: 2 },
    colors: [RED],
    ...BOX,
    ...TEN,
  });
  expect(isRed(el, 50, 45)).toBe(true);
  const spec = barChart.spec({ data: spans, errorBars: SPREAD, colors: [RED] });
  expect(spec.marks[1]!.color).toBe(light.text);
});

test('on one series, a pointer on the stem inside a bar or dot dims the other rows as over its body', () => {
  const bars = host();
  barChart(bars, { data: spans, errorBars: SPREAD, ...BOX, ...TEN });
  const lit = pixel(bars, 16, 80);
  hover(bars, 55, 70);
  const body = pixel(bars, 16, 80);
  expect(body).not.toEqual(lit);
  hover(bars, 50, 40);
  expect(pixel(bars, 16, 80)).toEqual(body);

  const dotted = host();
  scatterChart(dotted, { data: spans, x: 'dose', r: 10, errorBars: SPREAD, ...BOX, ...TEN });
  const full = pixel(dotted, 12, 50);
  hover(dotted, 56, 30);
  const dot = pixel(dotted, 12, 50);
  expect(dot).not.toEqual(full);
  hover(dotted, 50, 36);
  expect(pixel(dotted, 12, 50)).toEqual(dot);
});

test("a pointer on dot A's stem, nearer to dot B of another series, names A and dims B", () => {
  const el = host();
  scatterChart(el, {
    data: [
      { x: 5, y: 5, s: 'a', low: 1, high: 9 },
      { x: 6.2, y: 2.5, s: 'b', low: null, high: null },
    ],
    x: 'x',
    y: 'y',
    series: 's',
    errorBars: SPREAD,
    ...BOX,
    ...TEN,
    xAxis: { domain: [0, 10] },
    colors: [RED, BLUE],
    legend: false,
  });
  const b = pixel(el, 62, 75);
  expect(b).toEqual([0, 0, 255, 255]);
  hover(el, 50, 75);
  expect(tipRows(el)).toEqual(['a: 5, 5 (1 – 9)']);
  expect(pixel(el, 62, 75)).not.toEqual(b);
});

const ENDS = { low: 'lo', high: 'hi' } as const;
const usd = (v: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(v);
const USD = { style: 'currency', currency: 'USD' } as const;

test('error bar ends: a scatter writes them after the value it observes, in the format of the axis the bar runs along', () => {
  const data = [{ x: 5, d: 'p', m: 5, lo: 2, hi: 8.5 }];
  const tip = (props: object, at: [number, number][]) => {
    const el = host();
    (scatterChart as unknown as Loose)(el, { data, ...BOX, ...props });
    return at.map(([x, y]) => (hover(el, x, y), tipRows(el)));
  };
  const hash = { domain: [0, 10] as [number, number], format: (v: number) => `#${v}` };
  const upright = `Mean: #5, ${usd(5)} (${usd(2)} – ${usd(8.5)})`;
  expect(
    tip(
      {
        x: 'x',
        y: { field: 'm', label: 'Mean' },
        errorBars: ENDS,
        xAxis: hash,
        yAxis: { domain: [0, 10], format: USD },
      },
      [
        [50, 50],
        [50, 25],
      ],
    ),
  ).toEqual([[upright], [upright]]);
  const across = `Mean: #5 (#2 – #8.5), ${usd(5)}`;
  expect(
    tip(
      {
        x: 'x',
        y: { field: 'm', label: 'Mean' },
        errorBars: { ...ENDS, axis: 'x' },
        xAxis: hash,
        yAxis: { domain: [0, 10], format: USD },
      },
      [
        [50, 50],
        [30, 50],
      ],
    ),
  ).toEqual([[across], [across]]);
  const text = `d: ${usd(5)} (${usd(2)} – ${usd(8.5)}), p`;
  expect(
    tip(
      {
        x: 'm',
        y: 'd',
        errorBars: ENDS,
        xAxis: { domain: [0, 10], format: USD },
        yAxis: { format: () => 'nope' },
      },
      [
        [50, 50],
        [30, 50],
      ],
    ),
  ).toEqual([[text], [text]]);
  expect(
    tip(
      {
        data: [{ x: 5, m: 5.5, lo: 2.25, hi: 1234.5 }],
        x: 'x',
        y: 'm',
        errorBars: ENDS,
        locale: 'de-DE',
        xAxis: { domain: [0, 10] },
        yAxis: { domain: [0, 10] },
      },
      [[50, 45]],
    ),
  ).toEqual([['m: 5, 5,5 (2,25 – 1.234,5)']]);
});

test('error bar ends: bars alone, dodged and horizontal write them after the value, in the value axis format', () => {
  const one = [{ c: 'a', v: 5, lo: 2, hi: 8.5 }];
  const written = `a · v: ${usd(5)} (${usd(2)} – ${usd(8.5)})`;
  const upright = host();
  barChart(upright, {
    data: one,
    x: 'c',
    y: 'v',
    errorBars: ENDS,
    ...BOX,
    yAxis: { domain: [0, 10], format: USD },
  });
  hover(upright, 50, 80);
  expect(tipRows(upright)).toEqual([written]);
  hover(upright, 50, 16);
  expect(tipRows(upright)).toEqual([written]);
  const lying = host();
  barChart(lying, {
    data: one,
    x: 'c',
    y: 'v',
    horizontal: true,
    errorBars: ENDS,
    ...BOX,
    xAxis: { domain: [0, 10], format: USD },
  });
  hover(lying, 25, 50);
  expect(tipRows(lying)).toEqual([written]);
  hover(lying, 84, 50);
  expect(tipRows(lying)).toEqual([written]);
  const dodged = host();
  barChart(dodged, {
    data: [
      { q: 'one', s: 'a', v: 7, lo: 5, hi: 8 },
      { q: 'one', s: 'b', v: 4, lo: 2, hi: 6 },
    ],
    x: 'q',
    y: 'v',
    series: 's',
    errorBars: ENDS,
    ...BOX,
    ...TEN,
    legend: false,
  });
  hover(dodged, 30, 60);
  expect(tipRows(dodged)).toEqual(['one · a: 7 (5 – 8)']);
  hover(dodged, 70, 80);
  expect(tipRows(dodged)).toEqual(['one · b: 4 (2 – 6)']);
});

const SPANS2 = [
  { x: 1, c: 'p', s: 'a', m: 5, lo: 4, hi: 6 },
  { x: 2, c: 'q', s: 'a', m: 2, lo: 1, hi: 3 },
  { x: 1, c: 'p', s: 'b', m: 5, lo: 3, hi: 7 },
];
const readOut = async (chart: Loose, props: object) => {
  const el = host();
  chart(el, { data: SPANS2, series: 's', legend: false, table: true, ...A11Y_BOX, ...props });
  viewData(el).click();
  const table = dataOf(el);
  groupOf(el).focus();
  await keys('{Home}');
  return { table, said: said(el) };
};

test('error bar ends: the live region and the table cell of two series read them, upright and lying', async () => {
  const scatter = scatterChart as unknown as Loose;
  const upright = await readOut(scatter, { x: 'x', y: 'm', errorBars: ENDS });
  expect(upright.table).toMatchObject({
    head: ['x', 'a', 'b'],
    body: [
      ['1', '5 (4 – 6)', '5 (3 – 7)'],
      ['2', '2 (1 – 3)', ''],
    ],
  });
  expect(upright.said).toEqual(['a: 1, 5 (4 – 6)']);
  const lying = await readOut(scatter, { x: 'm', y: 'c', errorBars: ENDS });
  expect(lying.table).toMatchObject({
    head: ['m', 'a', 'b'],
    body: [
      ['5 (4 – 6)', 'p', ''],
      ['2 (1 – 3)', 'q', ''],
      ['5 (3 – 7)', '', 'p'],
    ],
  });
  expect(lying.said).toEqual(['a: 5 (4 – 6), p']);
  for (const horizontal of [false, true]) {
    const bars = await readOut(barChart as unknown as Loose, { x: 'c', y: 'm', horizontal, errorBars: ENDS });
    expect(bars.table).toMatchObject({
      head: ['c', 'a', 'b'],
      body: [
        ['p', '5 (4 – 6)', '5 (3 – 7)'],
        ['q', '2 (1 – 3)', ''],
      ],
    });
    expect(bars.said).toEqual(['p · a: 5 (4 – 6)']);
  }
});

test('error bar ends: update() with new ends and the same values rewrites the hovered tooltip, the focused row and the open table', async () => {
  const data = [
    { x: 5, s: 'a', m: 5, lo: 4, hi: 6 },
    { x: 5, s: 'b', m: 2, lo: 1, hi: 3 },
  ];
  const props = {
    data,
    x: 'x' as const,
    y: 'm' as const,
    series: 's' as const,
    legend: false,
    errorBars: ENDS,
    table: true,
    ...BOX,
    ...TEN,
  };
  const moved = [
    { ...data[0]!, lo: 3, hi: 7 },
    { ...data[1]!, lo: 0.5, hi: 3.5 },
  ];
  const hovered = host();
  const pointed = scatterChart(hovered, { ...props, xAxis: { domain: [0, 10] } });
  hover(hovered, 50, 50);
  expect(tipRows(hovered)).toEqual(['a: 5, 5 (4 – 6)']);
  pointed.update({ data: moved });
  expect(tipRows(hovered)).toEqual(['a: 5, 5 (3 – 7)']);

  const el = host();
  const c = scatterChart(el, { ...props, xAxis: { domain: [0, 10] } });
  viewData(el).click();
  expect(dataOf(el)!.body).toEqual([['5', '5 (4 – 6)', '2 (1 – 3)']]);
  groupOf(el).focus();
  await keys('{Home}');
  expect(said(el)).toEqual(['a: 5, 5 (4 – 6)']);
  c.update({ data: moved });
  expect(dataOf(el)!.body).toEqual([['5', '5 (3 – 7)', '2 (0.5 – 3.5)']]);
  expect(said(el)).toEqual(['a: 5, 5 (3 – 7)']);
});

test('error bar ends: a low end of 0 on a log y is written as 0 over the marker, in the live region and in the table', async () => {
  const el = host();
  scatterChart(el, {
    data: [{ x: 5, m: 5, lo: 0, hi: 9 }],
    x: 'x',
    y: 'm',
    errorBars: ENDS,
    table: true,
    ...BOX,
    xAxis: { domain: [0, 10] },
    yAxis: { scale: 'log', domain: [1, 10] },
  });
  hover(el, 50, 30);
  expect(tipRows(el)).toEqual(['m: 5, 5 (0 – 9)']);
  viewData(el).click();
  expect(dataOf(el)!.body).toEqual([['5', '5 (0 – 9)']]);
  groupOf(el).focus();
  await keys('{Home}');
  expect(said(el)).toEqual(['m: 5, 5 (0 – 9)']);
});

test('error bar ends: two series at one x on a lying scatter are table rows of their own, and update() regroups them each way', async () => {
  const el = host();
  const props = {
    data: SPANS2,
    x: 'm' as const,
    y: 'x' as const,
    series: 's' as const,
    legend: false,
    table: true,
    ...BOX,
    ...TEN,
    xAxis: { domain: [0, 10] as [number, number] },
  };
  const c = scatterChart(el, { ...props, errorBars: { ...ENDS, axis: 'x' } });
  viewData(el).click();
  const lying = {
    head: ['m', 'a', 'b'],
    body: [
      ['5 (4 – 6)', '1', ''],
      ['2 (1 – 3)', '2', ''],
      ['5 (3 – 7)', '', '1'],
    ],
  };
  expect(dataOf(el)).toMatchObject(lying);
  c.update({ errorBars: ENDS });
  const upright = {
    head: ['m', 'a', 'b'],
    body: [
      ['2', '2 (1 – 3)', ''],
      ['5', '1 (4 – 6)', '1 (3 – 7)'],
    ],
  };
  expect(dataOf(el)).toMatchObject(upright);
  c.update({ errorBars: { ...ENDS, axis: 'x' } });
  expect(dataOf(el)).toMatchObject(lying);
  c.update({ errorBars: undefined });
  expect(dataOf(el)).toMatchObject({
    head: ['m', 'a', 'b'],
    body: [
      ['2', '2', ''],
      ['5', '1', '1'],
    ],
  });
});

test('error bar ends: a row without its value or an end, or a lying row without x, writes what it wrote', () => {
  const lying = host();
  barChart(lying, {
    data: [
      { c: 'a', v: null, lo: 2, hi: 6 },
      { c: 'b', v: 5, lo: 4, hi: 9 },
    ],
    x: 'c',
    y: 'v',
    horizontal: true,
    errorBars: ENDS,
    ...BOX,
    xAxis: { domain: [0, 10] },
  });
  hover(lying, 40, 25);
  expect(tipRows(lying)).toEqual(['a · v: –']);

  const half = host();
  scatterChart(half, {
    data: [{ x: 5, m: 5, lo: null, hi: 8 }],
    x: 'x',
    y: 'm',
    errorBars: ENDS,
    ...BOX,
    ...TEN,
    xAxis: { domain: [0, 10] },
  });
  hover(half, 50, 50);
  expect(tipRows(half)).toEqual(['m: 5, 5']);

  const props = {
    data: [
      { c: 'p', m: 5, lo: 4, hi: 6 },
      { c: 'q', m: null, lo: 1, hi: 3 },
      { c: 'r', m: 2, lo: 1, hi: 3 },
    ],
    x: 'm' as const,
    y: 'c' as const,
    errorBars: ENDS,
    table: true,
    ...BOX,
    xAxis: { domain: [0, 10] as [number, number] },
  };
  expect(scatterChart.spec(props).y).toMatchObject({ categories: ['p', 'q', 'r'] });
  const el = host();
  scatterChart(el, props);
  hover(el, 20, 50);
  expect(tipRows(el) ?? []).toEqual([]);
  viewData(el).click();
  const shown = dataOf(el)!.body.map(r => r[1]);
  expect(shown).toHaveLength(2);
  expect(shown).toEqual(expect.arrayContaining(['p', 'r']));
});

test("acceptance: ctsim's forest plot is one scatterChart, its rows on the centres of the HTML rows beside it and the middle study empty", () => {
  const ROW = 80;
  const margin = { top: 0, right: 10, bottom: 30, left: 20 };
  const page = host();
  page.style.cssText = 'display: grid; grid-template-columns: auto 1fr; align-items: start';
  const rows = page.appendChild(document.createElement('div'));
  rows.style.cssText = `display: grid; grid-template-rows: repeat(3, ${ROW}px); line-height: ${ROW}px`;
  for (const name of ['A', 'B', 'C']) rows.appendChild(document.createElement('div')).textContent = name;
  const el = page.appendChild(document.createElement('div'));
  const onLayout = vi.fn();
  scatterChart(el, {
    data: [
      { study: 'A', est: 2, lo: 1, hi: 3 },
      { study: 'B', est: null, lo: 4, hi: 6 },
      { study: 'C', est: 8, lo: 7, hi: 9 },
    ],
    x: 'est',
    y: 'study',
    shape: 'tick',
    tickWidth: 4,
    errorBars: ENDS,
    yAxis: false,
    xAxis: { domain: [0, 10] },
    colors: [RED],
    legend: false,
    width: 300,
    height: 3 * ROW + margin.bottom,
    margin,
    animate: false,
    onLayout,
  });
  const layout = lastLayout(onLayout);
  expect(layout.y!.domain).toEqual([2.5, -0.5]);
  const top = el.querySelector('canvas')!.getBoundingClientRect().top;
  const centres = [...rows.children].map(r => {
    const box = r.getBoundingClientRect();
    expect(box.height).toBe(ROW);
    return box.top + box.height / 2 - top;
  });
  [0, 1, 2].forEach(i => expect(layout.yPx!(i)).toBeCloseTo(centres[i]!, 6));
  expect(isRed(el, layout.xPx!(2), centres[0]!)).toBe(true);
  expect(isRed(el, layout.xPx!(8), centres[2]!)).toBe(true);
  const across = Array.from({ length: 300 - margin.left - margin.right }, (_, i) => margin.left + i);
  expect(across.filter(x => inked(el, x, centres[1]!))).toEqual([]);

  hover(el, layout.xPx!(5), centres[1]!);
  expect(tipRows(el) ?? []).toEqual([]);
  hover(el, layout.xPx!(2), centres[0]!);
  expect(tipRows(el)).toEqual(['study: 2 (1 – 3), A']);
  hover(el, layout.xPx!(8), centres[2]!);
  expect(tipRows(el)).toEqual(['study: 8 (7 – 9), C']);
});

test('a dashed line and a shaped scatter with errorBars keep their legend swatch; the table and keys read the rows they did', async () => {
  const swatch = (chart: typeof lineChart | typeof scatterChart, props: object) => {
    const el = host();
    const data = ['a', 'b'].flatMap(s => spans.map(r => ({ ...r, s })));
    (chart as unknown as Loose)(el, { data, series: 's', ...A11Y_BOX, ...props });
    return entriesOf(el)[0]!.innerHTML;
  };
  for (const [chart, props] of [
    [lineChart, { y: 'mean', dash: [4, 4] }],
    [scatterChart, { x: 'dose', shape: 'star' }],
  ] as const)
    expect(swatch(chart, { ...props, errorBars: SPREAD })).toBe(swatch(chart, props));

  const read = async (errorBars?: typeof SPREAD) => {
    const el = host();
    lineChart(el, { data: spans, y: 'mean', errorBars, table: true, ...A11Y_BOX });
    viewData(el).click();
    const table = dataOf(el);
    groupOf(el).focus();
    await keys('{Home}');
    const first = said(el);
    await keys('{ArrowRight}');
    return [table, first, said(el)];
  };
  expect(await read(SPREAD)).toEqual(await read());
});

test('types: errorBars check field names, and alpha and ring are for scatter', () => {
  const cols = { t: [1], v: [1], lo: [1], hi: [1], note: ['a'] };
  lineChart.spec({
    data: cols,
    x: 't',
    y: 'v',
    series: 'note',
    errorBars: { low: 'lo', high: 'hi', cap: 0 },
  });
  barChart.spec({ data: spans, y: 'mean', errorBars: { low: d => d.low, high: 'high', width: 2 } });
  lineChart.spec({ errorBars: { low: 'anything', high: 'anything' } });
  const wrong = () => {
    // @ts-expect-error not a field of the rows
    lineChart.spec({ data: spans, errorBars: { low: 'nope', high: 'high' } });
    // @ts-expect-error a text field is not an end
    barChart.spec({ data: spans, errorBars: { low: 'low', high: 'dose' } });
    // @ts-expect-error a list is not an end
    scatterChart.spec({ data: spans, errorBars: { low: ['low'], high: 'high' } });
    // @ts-expect-error both ends are needed
    scatterChart.spec({ data: spans, errorBars: { low: 'low' } });
    // @ts-expect-error not a column
    lineChart.spec({ data: cols, errorBars: { low: 'nope', high: 'hi' } });
    // @ts-expect-error numbers have no fields to name
    lineChart.spec({ data: [1, 2], errorBars: { low: 'value', high: 'value' } });
    // @ts-expect-error an area chart has no error bars
    areaChart.spec({ data: spans, errorBars: { low: 'low', high: 'high' } });
    // @ts-expect-error a line has no ring
    lineChart.spec({ data: spans, ring: 2 });
    // @ts-expect-error bars have no alpha
    barChart.spec({ data: spans, alpha: 0.5 });
  };
  expect(wrong).toBeTypeOf('function');
});

const BOTH = days(3, i => ({ rain: 10 * (i + 1), sun: i + 1, wind: 6 - i }));
const axesOf = (o: Options) => o.marks.map(m => [m.label, m.yAxis ?? 'y']);

test('y2 adds series on a right-hand axis with its own settings, and its fields are not guessed for y', () => {
  for (const chart of [lineChart, areaChart, barChart, scatterChart]) {
    const spec = chart.spec({ data: BOTH, y: 'sun', y2: 'rain', y2Axis: { step: 10 }, colors: [RED, BLUE] });
    expect(axesOf(spec)).toEqual([
      ['sun', 'y'],
      ['rain', 'y2'],
    ]);
    expect(spec.marks.map(m => m.color)).toEqual([RED, BLUE]);
    expect(spec.y).toMatchObject({ label: 'sun', domain: 'nice' });
    expect(spec.y2).toEqual({ label: 'rain', title: false, domain: 'nice', step: 10 });
    expect(chart.spec({ data: BOTH, y: 'sun', y2Axis: { step: 10 } })).not.toHaveProperty('y2');
    expect(chart.spec({ data: BOTH, y: 'sun', y2: [] })).not.toHaveProperty('y2');
    expect(axesOf(chart.spec({ data: BOTH, y: 'sun', y2: ['rain', 'wind'] }))).toEqual([
      ['sun', 'y'],
      ['rain', 'y2'],
      ['wind', 'y2'],
    ]);
  }
  expect(axesOf(lineChart.spec({ data: BOTH, y2: 'rain' }))).toEqual([
    ['sun', 'y'],
    ['wind', 'y'],
    ['rain', 'y2'],
  ]);
  const rain = { field: 'rain', label: 'Rain' } as const;
  expect(axesOf(lineChart.spec({ data: BOTH, y2: rain }))).toEqual([
    ['sun', 'y'],
    ['wind', 'y'],
    ['Rain', 'y2'],
  ]);
  expect(axesOf(scatterChart.spec({ data: BOTH, y2: rain }))).toEqual([
    ['sun', 'y'],
    ['Rain', 'y2'],
  ]);
  const noted = BOTH.map(d => ({ ...d, note: 'a' }));
  expect(axesOf(lineChart.spec({ data: noted, y: 'sun', y2: 'rain' }))).toEqual([
    ['sun', 'y'],
    ['rain', 'y2'],
  ]);
  const two = lineChart.spec({ data: BOTH, y: d => d.sun, y2: [d => d.rain, 'wind'] });
  expect(axesOf(two)).toEqual([
    ['y1', 'y'],
    ['y2', 'y2'],
    ['wind', 'y2'],
  ]);
  expect([(two.y as { label?: string }).label, two.y2!.label]).toEqual(['', '']);
  const el = host();
  lineChart(el, { data: BOTH, y: 'sun', y2: 'rain', y2Axis: { label: 'mm' }, width: 300, height: 200 });
  expect(entriesOf(el).map(e => e.textContent)).toEqual(['sun', 'rain']);
  expect(el.textContent).toContain('mm');
});

test('an accessor beside y2 is named apart from the columns y1 and y2', () => {
  const data = [{ x: 1, y1: 2, y2: 3 }];
  expect(axesOf(lineChart.spec({ data, x: 'x', y: d => d.y2, y2: 'y1' }))).toEqual([
    ['y2', 'y'],
    ['y1', 'y2'],
  ]);
  expect(axesOf(lineChart.spec({ data, x: 'x', y: 'y2', y2: d => d.y1 }))).toEqual([
    ['y2', 'y'],
    ['y3', 'y2'],
  ]);
  expect(axesOf(lineChart.spec({ data, x: 'x', y: [d => d.y2, d => d.x], y2: 'y1' }))).toEqual([
    ['y2', 'y'],
    ['y3', 'y'],
    ['y1', 'y2'],
  ]);
});

test('y2 errors name the chart, the fields and the props', () => {
  const bad = (props: object) => () => lineChart.spec({ data: BOTH, ...props } as never);
  expect(bad({ y: 'sun', y2: 'date' })).toThrow(/^lineChart: y2 "date" is time, not numbers/);
  expect(bad({ y: 'sun', y2: 'nope' })).toThrow(/no field "nope".*Pass y2 as one of these fields/);
  expect(bad({ y: 'sun', y2: () => 'a' })).toThrow(/the accessor y2 is text/);
  expect(bad({ y: ['sun', 'rain'], y2: 'rain' })).toThrow(/"rain" is named in both y and y2/);
  expect(() => areaChart.spec({ data: BOTH, y: 'sun', y2: ['rain', 'rain'], stack: true })).toThrow(
    /^areaChart: "rain" is named twice in y2.*Pass it once\.$/,
  );
  expect(bad({ y2: ['sun', 'rain', 'wind'] })).toThrow(/no field of numbers for y\./);
  expect(bad({ y: 'sun', y2: 'rain', series: 'wind' })).toThrow(/series and y2 do not go together/);
  expect(bad({ y: 'sun', y2: 'rain', errorBars: { low: 'wind', high: 'wind' } })).toThrow(
    /errorBars and y2 do not go together/,
  );
  expect(() => scatterChart.spec({ data: BOTH, y: 'sun', y2: 'rain', series: 'wind' })).toThrow(
    /^scatterChart: series and y2/,
  );
  const stacked = { y: 'sun', y2: 'rain', stack: true } as const;
  expect(() => barChart.spec({ data: BOTH, ...stacked })).toThrow(
    /^barChart: stack does not apply to bars on both y and y2\. Leave out stack or y2\.$/,
  );
  expect(() => barChart.spec({ data: null, y2: 'rain', stack: true })).not.toThrow();
  expect(lineChart.spec({ data: null, y2: 'rain' }).y2).toMatchObject({ label: 'rain' });
});

test('bars on both axes stand side by side, and areas stack within their axis only', () => {
  const box = { ...BOX, legend: false, colors: [RED, BLUE] };
  const bars = host();
  barChart(bars, {
    data: [{ name: 'a', p: 1, q: 30 }],
    y: 'p',
    y2: 'q',
    ...box,
    yAxis: { domain: [0, 4] },
    y2Axis: { domain: [0, 40] },
  });
  expect(tallShare(bars, 30, RED)).toBeCloseTo(0.25, 1);
  expect(tallShare(bars, 30, BLUE)).toBe(0);
  expect(tallShare(bars, 70, BLUE)).toBeCloseTo(0.75, 1);
  expect(tallShare(bars, 70, RED)).toBe(0);

  const areas = host();
  areaChart(areas, {
    data: days(5, () => ({ a: 1, b: 2, c: 10 })),
    y: ['a', 'b'],
    y2: 'c',
    stack: true,
    ...box,
    yAxis: { domain: [0, 4] },
    y2Axis: { domain: [0, 40] },
  });
  const filled = (y: number) => pixel(areas, 50, y)[3]! > 0;
  expect([20, 30, 60, 90].map(filled)).toEqual([false, true, true, true]);
  // The area on y2 is see-through, so the stack on y shows under it.
  expect(pixel(areas, 50, 90)).not.toEqual(pixel(areas, 50, 60));
  expect(areaChart.spec({ data: BOTH, y: 'sun', y2: 'rain', stack: true }).marks.map(m => m.options)).toEqual(
    [0, 1].map(() => expect.objectContaining({ stack: 'stack', alpha: 0.5 })),
  );
});

test('the tooltip gives each value in the format of its axis and follows a new y2 format', () => {
  const formats = {
    yAxis: { domain: [0, 4] as [number, number], format: (v: number) => `${v} h` },
    y2Axis: { domain: [0, 40] as [number, number], format: (v: number) => `${v} mm` },
  };
  const lines = host();
  const c = lineChart(lines, { data: BOTH, y: 'sun', y2: 'rain', ...BOX, legend: false, ...formats });
  hover(lines, 50, 50);
  expect(tipRows(lines)).toEqual(['2024-01-02', 'sun: 2 h', 'rain: 20 mm']);
  const { chart } = c;
  c.update({ y2Axis: { ...formats.y2Axis, format: v => `${v / 10} cm` } });
  expect(c.chart).toBe(chart);
  hover(lines, 50, 50);
  expect(tipRows(lines)).toEqual(['2024-01-02', 'sun: 2 h', 'rain: 2 cm']);

  const bars = host();
  const data = [{ name: 'a', p: 2, q: 30 }];
  barChart(bars, { data, y: 'p', y2: 'q', ...BOX, legend: false, ...formats });
  hover(bars, 30, 90);
  expect(tipRows(bars)).toEqual(['a · p: 2 h']);
  hover(bars, 70, 90);
  expect(tipRows(bars)).toEqual(['a · q: 30 mm']);

  const points = host();
  scatterChart(points, {
    data: [{ x: 5, p: 2, q: 30 }],
    x: 'x',
    y: 'p',
    y2: 'q',
    ...BOX,
    legend: false,
    xAxis: { domain: [0, 10] },
    ...formats,
  });
  hover(points, 50, 50);
  expect(tipRows(points)).toEqual(['p: 5, 2 h']);
  hover(points, 50, 25);
  expect(tipRows(points)).toEqual(['q: 5, 30 mm']);
});

test('y2 identity: an equal copy sends nothing, and a field moved between the axes moves', () => {
  const props = () => ({ data: BOTH, y: ['sun'] as const, y2: ['rain'] as const, y2Axis: { step: 10 } });
  const el = host();
  const c = lineChart(el, { ...BOX, ...props() });
  const update = vi.spyOn(c.chart, 'update');
  c.update(props());
  expect(update).not.toHaveBeenCalled();
  const fresh = (p: LineChartProps<typeof BOTH>) => {
    const one = host();
    lineChart(one, { ...BOX, ...p });
    return drawn(one);
  };
  c.update({ y: ['sun', 'rain'], y2: undefined, y2Axis: undefined });
  expect(drawn(el)).toBe(fresh({ data: BOTH, y: ['sun', 'rain'] }));
  c.update(props());
  expect(drawn(el)).toBe(fresh(props()));
});

test('a recreation carries a zoomed y2 window, and one fitted to the x window refits', async () => {
  const wide = (k: number) => days(9, i => ({ a: i, b: k * i * i }));
  const base = { y: 'a', y2: 'b', ...BOX, legend: false } as const;
  const onViewChange = vi.fn();
  const el = host();
  const c = lineChart(el, { data: wide(1), ...base, zoom: { axes: 'xy' }, onViewChange });
  await zoomIn(el);
  const zoomed = drawn(el);
  const view = onViewChange.mock.calls.at(-1)![0];
  expect(view.y2).toHaveLength(2);
  const { chart } = c;
  c.update({ zoom: true });
  expect(c.chart).not.toBe(chart);
  expect(drawn(el)).toBe(zoomed);
  const other = host();
  lineChart(other, { data: wide(1), ...base, view: { x: view.x, y: view.y } });
  expect(drawn(other)).not.toBe(zoomed);

  const fit = { ...base, y2Axis: { fit: 'window' as const } };
  const fitted = host();
  const f = lineChart(fitted, { data: wide(1), ...fit, zoom: true, onViewChange });
  await zoomIn(fitted);
  const { x, y2 } = onViewChange.mock.calls.at(-1)![0];
  expect(y2).toBeUndefined();
  f.update({ zoom: { axes: 'x' } });
  f.update({ data: wide(3.3) });
  const fresh = host();
  lineChart(fresh, { data: wide(3.3), ...fit, view: { x } });
  expect(drawn(fitted)).toBe(drawn(fresh));
});

test('types: y2 takes number fields of rows and columns', () => {
  const cols = { t: [1], v: [1], w: [1], note: ['a'] };
  lineChart.spec({ data: cols, x: 't', y: 'v', y2: ['w'], y2Axis: { format: String, fit: 'window' } });
  scatterChart.spec({ data: BOTH, y: 'sun', y2: ['rain', d => d.wind] });
  areaChart.spec({ y2: 'anything', y2Axis: { label: 'mm' } });
  const wrong = () => {
    // @ts-expect-error not a field of the rows
    lineChart.spec({ data: BOTH, y2: 'nope' });
    // @ts-expect-error a text field is not drawn
    barChart.spec({ data: BOTH, y2: 'date' });
    // @ts-expect-error not a column of numbers
    areaChart.spec({ data: cols, y2: ['w', 'note'] });
    // @ts-expect-error numbers have no fields to name
    lineChart.spec({ data: [1, 2], y2: 'value' });
    // @ts-expect-error pairs have no second axis
    scatterChart.spec({ data: [[0, 1]], y2Axis: { label: 'mm' } });
    // @ts-expect-error y2Axis takes what yAxis takes
    lineChart.spec({ data: BOTH, y2: 'rain', y2Axis: { unit: 'day' } });
  };
  expect(wrong).toBeTypeOf('function');
});

const GROWTH = [
  { week: 1, users: 100, other: 10, low: 10, high: 1000 },
  { week: 2, users: 0, other: -1, low: 0, high: 10 },
  { week: 3, users: 1000, other: 1, low: 100, high: 10000 },
];
const LOG = { scale: 'log' } as const;

test("yAxis.scale 'log' draws through the core's log axis, with a gap at or below zero", () => {
  const format = (v: number) => `${v} users`;
  const spec = lineChart.spec({
    data: GROWTH,
    x: 'week',
    y: 'users',
    yAxis: { ...LOG, format, domain: [1, 1e4] },
  });
  expect(spec.y).toMatchObject({ base: 10, label: 'users', domain: [0, 4], format });
  expect(numbers(optionsOf(spec.marks[0]!).y)).toEqual([2, Number.NaN, 3]);
  expect(numbers(optionsOf(spec.marks[0]!).x)).toEqual([1, 2, 3]);
  expect(lineChart.spec({ data: GROWTH, y: 'users', yAxis: { scale: 'linear' } }).y).toEqual(
    lineChart.spec({ data: GROWTH, y: 'users' }).y,
  );

  for (const chart of [lineChart, scatterChart]) {
    const two = chart.spec({ data: GROWTH, x: 'week', y: 'users', y2: 'other', y2Axis: LOG });
    expect(two.y).not.toHaveProperty('base');
    expect(two.y2).toMatchObject({ base: 10, domain: 'nice' });
    expect(two.marks.map(m => numbers(optionsOf(m).y))).toEqual([
      [100, 0, 1000],
      [1, Number.NaN, 0],
    ]);
  }

  const el = host();
  const box = { ...BOX, legend: false, xAxis: { domain: [0, 4] as [number, number] } };
  const c = scatterChart(el, {
    data: GROWTH,
    x: 'week',
    y: 'users',
    ...box,
    yAxis: { ...LOG, format, domain: [1, 1e4] },
  });
  hover(el, 25, 50);
  expect(tipRows(el)).toEqual(['users: 1, 100 users']);
  c.update({ yAxis: { format, domain: [0, 200] } });
  hover(el, 25, 50);
  expect(tipRows(el)).toEqual(['users: 1, 100 users']);
  expect(tipOf(el)()).toBe(true);

  const twenty = {
    data: [
      { week: 1, users: 1, other: 20 },
      { week: 2, users: 20, other: 20 },
      { week: 3, users: 1, other: 20 },
    ],
    x: 'week',
    y: 'users',
    y2: 'other',
    ...box,
    yAxis: { ...LOG, format, domain: [1, 400] as [number, number] },
    y2Axis: { ...LOG, format, domain: [20, 2000] as [number, number] },
  } as const;
  const dotted = host();
  scatterChart(dotted, twenty);
  hover(dotted, 50, 50);
  expect(tipRows(dotted)).toEqual(['users: 2, 20 users']);
  const lined = host();
  lineChart(lined, twenty);
  hover(lined, 50, 50);
  expect(tipRows(lined)).toEqual(['2', 'users: 20 users', 'other: 20 users']);

  const precise = {
    ...twenty,
    data: [
      { week: 1, users: 20, other: 20 },
      { week: 2, users: 1.0000000000001, other: 20.000000000001 },
      { week: 2.5, users: 1.0000000000002, other: 21 },
      { week: 3, users: 20, other: 22 },
    ],
  } as const;
  const point = host();
  scatterChart(point, precise);
  hover(point, 50, 97);
  expect(tipRows(point)).toEqual(['users: 2, 1.0000000000001 users']);
  const exact = host();
  const path = lineChart(exact, precise);
  hover(exact, 50, 50);
  expect(tipRows(exact)).toEqual(['2', 'users: 1.0000000000001 users', 'other: 20.000000000001 users']);
  path.update({ curve: 'step' });
  hover(exact, 70, 50);
  expect(tipRows(exact)!.slice(1)).toEqual(['users: 1.0000000000002 users', 'other: 21 users']);
});

test('a log scale throws on areas and bars, with a step, and with a domain that is not above zero', () => {
  const bad = (chart: typeof areaChart | typeof barChart, props: object) => () =>
    chart.spec({ data: GROWTH, x: 'week', y: 'users', ...props } as never);
  expect(bad(areaChart, { yAxis: LOG })).toThrow(/^areaChart: yAxis.scale 'log' does not apply/);
  expect(bad(barChart, { yAxis: LOG })).toThrow(/^barChart: yAxis.scale 'log' does not apply/);
  expect(bad(barChart, { y2: 'other', y2Axis: LOG })).toThrow(/^barChart: y2Axis.scale 'log'/);
  expect(() => lineChart.spec({ data: GROWTH, yAxis: { ...LOG, step: 10 } })).toThrow(
    /^lineChart: yAxis.step does not apply to a log scale/,
  );
  expect(() => scatterChart.spec({ data: GROWTH, y2: 'other', y2Axis: { ...LOG, step: 10 } })).toThrow(
    /^scatterChart: y2Axis.step/,
  );
  for (const domain of [
    [0, 10],
    [1, Infinity],
  ] as [number, number][])
    expect(() => lineChart.spec({ data: GROWTH, yAxis: { ...LOG, domain } })).toThrow(
      /^lineChart: yAxis.domain must be above zero/,
    );
});

test('a y rule, a y zone and error bars on a log axis land at the logarithm of their values', () => {
  const { marks } = lineChart.spec({
    data: GROWTH,
    x: 'week',
    y: 'users',
    errorBars: SPREAD,
    yAxis: LOG,
    rules: [{ y: 1000 }, { x: 2 }, { y: 0 }],
    zones: [{ y: [10, 100] }, { x: [1, 2] }, { y: [0, 100] }],
  });
  const [band, along, open, errors, , up, across, none] = marks.map(
    m => m.options as Record<string, number & Col>,
  );
  expect([band!.y1, band!.y2]).toEqual([1, 2]);
  expect([along!.x1, along!.x2]).toEqual([1, 2]);
  expect([open!.y1, open!.y2]).toEqual([-Infinity, 2]);
  expect([numbers(errors!.y1!), numbers(errors!.y2!)]).toEqual([
    [1, Number.NaN, 2],
    [3, 1, 4],
  ]);
  expect([up!.y, across!.x, none!.y]).toEqual([3, 2, Number.NaN]);

  const el = host();
  lineChart(el, {
    data: GROWTH,
    x: 'week',
    y: 'users',
    ...BOX,
    yAxis: { ...LOG, domain: [1, 100] },
    zones: [{ y: [0, 10], color: PURE }],
  });
  expect([pixel(el, 50, 25)[3], pixel(el, 50, 75)[3]! > 0]).toEqual([0, true]);
});

test('rules and zones are marks with keys, zones under the data and rules over it, in no legend and no guess', () => {
  for (const chart of [lineChart, areaChart, barChart, scatterChart]) {
    const props = {
      data: BOTH,
      y: 'sun',
      y2: 'rain',
      rules: [
        { y: 2, text: 'two', dashed: true, color: RED },
        { y: 1, text: undefined },
      ],
      zones: [{ y: [1, 2], text: 'between', color: BLUE }, { y: [2, 1] }],
    } as const;
    const spec = chart.spec(props);
    const plain = chart.spec({ data: BOTH, y: 'sun', y2: 'rain' });
    expect(spec.marks.map(m => m.key)).toEqual([
      'zone:0',
      'zone:1',
      ...plain.marks.map(m => m.key),
      'rule:0',
      'rule:1',
    ]);
    expect(spec.marks.slice(2, 4).map(m => m.options)).toEqual(plain.marks.map(m => m.options));
    expect(spec.marks.map(m => m.type).filter(t => t === 'zone' || t === 'rule')).toHaveLength(4);
    expect(spec.marks.filter(m => m.label).map(m => m.label)).toEqual(['sun', 'rain']);
    expect(spec.marks[4]!.options).toEqual({ key: 'rule:0', y: 2, text: 'two', dashed: true, color: RED });
    expect(spec.marks[5]!.options).toEqual({ key: 'rule:1', y: 1, color: light.text });
    expect(spec.marks[0]!.options).toEqual({ key: 'zone:0', y1: 1, y2: 2, text: 'between', color: BLUE });
    expect(spec.marks[1]!.options).toEqual({ key: 'zone:1', y1: 2, y2: 1, color: light.muted });
    expect(chart.spec({ ...props, theme: 'dark' }).marks[5]!.color).toBe(dark.text);
    expect(chart.spec({ ...props, data: null }).marks).toHaveLength(4);
    expect(() => chart.spec({ data: BOTH, y: 'sun', rules: [{ text: 'x' }] } as never)).toThrow(
      /^\w+Chart: rules\[0\] takes x or y/,
    );
    expect(() => chart.spec({ data: BOTH, y: 'sun', zones: [{ text: 'x' }] } as never)).toThrow(
      /^\w+Chart: zones\[0\] takes x or y/,
    );
  }
  const one = host();
  lineChart(one, { data: days(3, i => ({ v: i })), width: 300, height: 200, rules: [{ y: 1, text: 'one' }] });
  expect(entriesOf(one)).toEqual([]);
  expect(one.textContent).toContain('one');
});

test('the x of a rule or a zone is a number, a date as the data writes them, or a category', () => {
  const at = (o: Options) =>
    o.marks
      .filter(m => m.type === 'rule' || m.type === 'zone')
      .map(m => m.options as { x?: number; x1?: number; x2?: number })
      .map(({ x, x1, x2 }) => x ?? [x1, x2]);
  const day = Date.UTC(2024, 0, 2);
  const dated = {
    rules: [{ x: '2024-01-02' }, { x: new Date(day) }, { x: day }, { x: 'nope' }],
    zones: [{ x: ['2024-01-02', new Date(day + 5)] }],
  } as const;
  expect(at(lineChart.spec({ data: BOTH, y: 'sun', ...dated }))).toEqual([
    [day, day + 5],
    day,
    day,
    day,
    Number.NaN,
  ]);
  expect(
    at(lineChart.spec({ data: BOTH, y: 'sun', xAxis: { utc: false }, rules: [{ x: '2024-01-02' }] })),
  ).toEqual([new Date(2024, 0, 2).getTime()]);
  expect(at(barChart.spec({ data: BOTH, y: 'sun', rules: dated.rules }))).toEqual([1, 1, 1, Number.NaN]);
  const midnights = ['2024-01-01', '2024-01-02'].map(date => ({ date, kind: 1, v: 1 }));
  for (const series of [undefined, 'kind'] as const)
    expect(
      at(
        barChart.spec({
          data: midnights,
          x: 'date',
          y: 'v',
          ...(series && { series }),
          rules: [{ x: '2024-01-01T12:00' }, { x: new Date(Date.UTC(2024, 0, 2)) }],
          zones: [{ x: ['2024-01-01', '2024-01-02T12:00'] }],
        } as never),
      ),
    ).toEqual([[Number.NaN, Number.NaN], Number.NaN, 1]);

  const named = { rules: [{ x: 'some' }, { x: 'nope' }], zones: [{ x: ['much', 'some'] }] } as const;
  for (const chart of [lineChart, barChart, scatterChart, areaChart])
    expect(at(chart.spec({ data: spans, x: 'dose', y: 'mean', ...named }))).toEqual([
      [0.5, 2.5],
      1,
      Number.NaN,
    ]);
  const years = [
    { year: 2019, v: 1 },
    { year: 2020, v: 2 },
  ];
  expect(
    at(
      barChart.spec({
        data: years,
        x: 'year',
        y: 'v',
        rules: [{ x: 2020 }],
        zones: [{ x: [2019, 2020] }],
      }),
    ),
  ).toEqual([[-0.5, 1.5], 1]);
  expect(at(lineChart.spec({ data: [], ...named }))).toEqual([
    [Number.NaN, Number.NaN],
    Number.NaN,
    Number.NaN,
  ]);
});

test('lineChart passes fill to the line; an equal copy of fill, rules, zones and a log scale sends nothing', () => {
  expect(lineChart.spec({ data: BOTH, y: 'sun' }).marks[0]!.options).not.toHaveProperty('fill');
  const fade = gradient(0.4, 0);
  for (const fill of [true, fade])
    expect(lineChart.spec({ data: BOTH, y: 'sun', fill }).marks[0]!.options).toMatchObject({ fill });
  const props = () => ({
    data: BOTH,
    y: 'sun' as const,
    fill: gradient(0.4, 0),
    yAxis: { scale: 'log' as const },
    rules: [{ x: '2024-01-02', text: 'here' }],
    zones: [{ y: [1, 2] as const }],
    brush: { axes: 'xy' as const },
  });
  const el = host();
  const c = lineChart(el, { ...BOX, ...props(), theme: 'light' });
  const { chart } = c;
  const update = vi.spyOn(c.chart, 'update');
  c.update(props());
  expect(update).not.toHaveBeenCalled();
  for (const change of [
    { fill: true },
    { rules: [{ x: '2024-01-03', text: 'here' }] },
    { zones: [] },
    { rules: undefined },
  ]) {
    c.update(change);
    expect(update).toHaveBeenCalledTimes(1);
    expect(Object.keys(update.mock.calls[0]![0])).toEqual(['marks']);
    update.mockClear();
  }
  expect(c.chart).toBe(chart);
});

test('brush reports the range to the newest onBrush, and only a change of brush recreates the chart', () => {
  const calls = [vi.fn(), vi.fn(), vi.fn()];
  for (const chart of [lineChart, areaChart, barChart, scatterChart]) {
    calls.forEach(f => f.mockClear());
    const el = host();
    const box = { ...BOX, legend: false, yAxis: { domain: [0, 10] as [number, number] } };
    const c = chart(el, { data: BOTH, y: 'sun', ...box, brush: true, onBrush: calls[0] });
    const { chart: first } = c;
    const update = vi.spyOn(c.chart, 'update');
    c.update({ onBrush: calls[1] });
    c.update({ brush: true, onBrush: calls[2] });
    expect(c.chart).toBe(first);
    expect(update).not.toHaveBeenCalled();
    drag(el, [20, 50], [80, 50]);
    expect(calls.map(f => f.mock.calls.length)).toEqual([0, 0, 1]);
    const { x, y } = calls[2]!.mock.calls[0]![0];
    expect(y).toEqual([0, 10]);
    expect(x[0]).toBeLessThan(x[1]);

    c.update({ brush: { axes: 'y' } });
    expect(c.chart).not.toBe(first);
    calls[2]!.mockClear();
    drag(el, [50, 80], [50, 20]);
    const [low, high] = calls[2]!.mock.calls.at(-1)![0].y;
    expect(low).toBeCloseTo(2, 0);
    expect(high).toBeCloseTo(8, 0);
    calls[2]!.mockClear();
    c.update({ brush: undefined });
    drag(el, [50, 80], [50, 20]);
    expect(calls[2]).not.toHaveBeenCalled();
  }
});

test('with zoom a release of the brush shows the range brushed, and a spec holds no onBrush', () => {
  const [onBrush, onViewChange] = [vi.fn(), vi.fn()];
  const data = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  const base = { data, ...BOX, brush: true, onBrush, onViewChange } as const;
  const zoomed = host();
  lineChart(zoomed, { ...base, zoom: true });
  drag(zoomed, [20, 50], [60, 50]);
  expect(onBrush).toHaveBeenCalledTimes(1);
  const { x } = onBrush.mock.calls[0]![0];
  expect(x[0]).toBeCloseTo(2, 0);
  expect(x[1]).toBeCloseTo(6, 0);
  expect(onViewChange.mock.calls[0]![0].x).toEqual(x);

  onViewChange.mockClear();
  const still = host();
  lineChart(still, base);
  drag(still, [20, 50], [60, 50]);
  expect(onViewChange).not.toHaveBeenCalled();
  expect(lineChart.spec(base)).not.toHaveProperty('onBrush');
  expect(lineChart.spec(base).use).toHaveLength(3);
});

test("an easy chart's zoom passes min and max on", () => {
  const onViewChange = vi.fn();
  const el = host();
  const data = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  lineChart(el, { data, ...BOX, brush: true, zoom: { min: 6, max: 8 }, onViewChange });
  drag(el, [20, 50], [60, 50]);
  const [lo, hi] = onViewChange.mock.calls[0]![0].x;
  expect(hi - lo).toBeCloseTo(6, 9);
  expect((lo + hi) / 2).toBeCloseTo(4, 0);
});

test('a recreation that fails leaves the old brush reporting to the old onBrush', () => {
  const [was, now] = [vi.fn(), vi.fn()];
  const el = host();
  const c = lineChart(el, { data: BOTH, y: 'sun', ...BOX, brush: true, onBrush: was });
  const boom = () => {
    throw new Error('boom');
  };
  expect(() => c.update({ zoom: true, onBrush: now, yAxis: { format: boom } })).toThrow('boom');
  drag(el, [20, 50], [80, 50]);
  expect([was.mock.calls.length, now.mock.calls.length]).toEqual([1, 0]);
});

test('types: a log scale is for line and scatter, fill for line, and a rule takes x or y', () => {
  scatterChart.spec({ data: BOTH, yAxis: LOG, y2: 'rain', y2Axis: LOG });
  lineChart.spec({
    data: [1, 2],
    yAxis: LOG,
    rules: [{ y: 1 }],
    zones: [{ x: [0, 1] }],
    brush: true,
    fill: true,
  });
  lineChart.spec({ data: [[0, 1]], onBrush: range => range?.x[0].toFixed() });
  const wrong = () => {
    // @ts-expect-error an area starts at zero
    areaChart.spec({ data: BOTH, yAxis: LOG });
    // @ts-expect-error a bar starts at zero
    barChart.spec({ data: BOTH, yAxis: LOG });
    // @ts-expect-error a rule is on one axis
    lineChart.spec({ data: BOTH, rules: [{ x: 1, y: 1 }] });
    // @ts-expect-error a zone has two edges
    lineChart.spec({ data: BOTH, zones: [{ y: 1 }] });
    // @ts-expect-error dots have no fill
    scatterChart.spec({ data: BOTH, fill: true });
    // @ts-expect-error not an axis
    barChart.spec({ data: BOTH, brush: { axes: 'z' } });
  };
  expect(wrong).toBeTypeOf('function');
});

const DAY = 864e5;
const XS = Float64Array.from({ length: 11 }, (_, i) => i * DAY);
const HALF = new Float64Array(11).fill(0.5);
const QUARTER = new Float64Array(11).fill(0.25);
const grab: Feature = c => ((grabbed = c), { destroy() {} });
const twoLines = (a = RED, b = BLUE) => [
  line({ key: 'a', label: 'a', x: XS, y: HALF, color: a, width: 4 }),
  line({ key: 'b', label: 'b', x: XS, y: QUARTER, color: b, width: 4 }),
];
const explicit = (): Options => ({
  width: 200,
  height: 100,
  margin: ZERO,
  x: time({ label: '' }),
  y: { domain: [0, 1], label: '' },
  marks: [line({ key: 'a', label: 'a', x: XS, y: HALF, color: RED, width: 4 })],
});

test('mount draws what plot draws, draws new marks, exposes the core chart and is gone after destroy', () => {
  const [a, b] = [host(), host()];
  const m = mount(a, { ...explicit(), use: [legend()] });
  plot(b, { ...explicit(), use: [legend()] });
  expect(drawn(a)).toBe(drawn(b));
  expect(a.textContent).toBe(b.textContent);
  expect(shows(a, RED)).toBe(true);
  const spy = vi.spyOn(m.chart, 'update');
  m.update({ marks: [line({ key: 'a', label: 'a', x: XS, y: QUARTER, color: BLUE, width: 4 })] });
  expect(spy).toHaveBeenCalledTimes(1);
  expect(shows(a, BLUE)).toBe(true);
  expect(shows(a, RED)).toBe(false);
  m.destroy();
  expect(a.childElementCount).toBe(0);
  m.update({ marks: [] });
  expect(a.childElementCount).toBe(0);
});

test('mount sends nothing for an equal copy of the options, so a tapped tooltip stays', () => {
  const el = host();
  const m = mount(el, { ...explicit(), use: [tooltip({ mode: 'x', title: String, value: String })] });
  const spy = vi.spyOn(m.chart, 'update');
  m.update(explicit());
  m.update({ ...explicit(), x: { ...explicit().x! }, y: { domain: [0, 1], label: '' } });
  expect(spy).not.toHaveBeenCalled();
  tap(el, 100, 50);
  const shown = tipOf(el);
  expect(shown()).toBe(true);
  m.update(explicit());
  expect(shown()).toBe(true);
});

test('mount keeps an uncontrolled window and hidden series, sends given state and drops it once undefined', async () => {
  const el = host();
  const m = mount(el, { ...explicit(), marks: twoLines(), use: [zoom(), legend(), grab] });
  await zoomIn(el);
  const zoomed = grabbed.view().x;
  narrower(zoomed, grabbed.domain().x);
  hideFirst(el);
  expect(grabbed.hidden()).toEqual(['a']);
  m.update({ marks: twoLines(BLUE, RED) });
  expect(grabbed.view().x).toEqual(zoomed);
  expect(grabbed.hidden()).toEqual(['a']);
  const spy = vi.spyOn(m.chart, 'update');
  const view = { x: [2 * DAY, 4 * DAY] as [number, number] };
  m.update({ view, hidden: ['b'] });
  expect(keysOf(spy)).toEqual([['hidden', 'view']]);
  expect(grabbed.view().x).toEqual(view.x);
  expect(grabbed.hidden()).toEqual(['b']);
  m.update({ view: undefined, hidden: undefined, marks: twoLines() });
  expect(keysOf(spy).at(-1)).toEqual(['marks']);
  expect(grabbed.view().x).toEqual(view.x);
  m.update({ view, hidden: ['b'] });
  expect(keysOf(spy).at(-1)).toEqual(['hidden', 'view']);
});

test('mount keeps an uncontrolled window through an update that gives an equal axis with a new scale function', async () => {
  const el = host();
  const axis = () => {
    const t = time({ label: '' });
    return { ...t, scale: (...a: Parameters<NonNullable<typeof t.scale>>) => t.scale!(...a) };
  };
  const use = [zoom(), grab];
  const m = mount(el, { ...explicit(), x: axis(), use });
  await zoomIn(el);
  const zoomed = grabbed.view().x;
  narrower(zoomed, grabbed.domain().x);
  m.update({ ...explicit(), x: axis(), use });
  expect(grabbed.view().x).toEqual(zoomed);
});

test('mount sends an option set to undefined, so the core goes back to its default', () => {
  const [el, ref] = [host(), host()];
  const m = mount(el, { ...explicit(), dim: 0.5, x: { domain: [0, 100 * DAY], label: '' } });
  const spy = vi.spyOn(m.chart, 'update');
  m.update({ dim: undefined });
  m.update({ x: undefined });
  expect(spy.mock.calls.map(([o]) => Object.entries(o))).toEqual([[['dim', undefined]], [['x', undefined]]]);
  plot(ref, { ...explicit(), x: undefined });
  expect(drawn(el)).toBe(drawn(ref));
});

test("mount reads use once, and with no theme follows the page's switch as an easy chart does", async () => {
  const el = host();
  const m = mount(el, { ...explicit(), use: [grab] });
  const root = el.firstElementChild;
  const spy = vi.spyOn(m.chart, 'update');
  m.update({ use: [zoom()] });
  expect(spy).not.toHaveBeenCalled();
  expect(el.firstElementChild).toBe(root);
  expect(el.childElementCount).toBe(1);
  expect(grabbed.theme()).toBe(light);

  const off = marker('dark');
  await twoFrames();
  expect(spy.mock.calls).toEqual([[{ theme: dark }]]);
  expect(spy.mock.calls[0]![0].theme).toBe(dark);
  off();
  await twoFrames();
  expect(grabbed.theme()).toBe(light);
  m.destroy();

  const darkPage = schemed('dark');
  mount(darkPage, { ...explicit(), use: [grab] }).destroy();
  expect(grabbed.theme()).toBe(dark);
  darkPage.remove();
});

test("mount keeps 'light' on a dark page, and passes a Theme object through, read again on a switch", async () => {
  const darkPage = schemed('dark');
  const lit = mount(darkPage, { ...explicit(), theme: 'light', use: [grab] });
  expect(grabbed.theme()).toBe(light);
  lit.destroy();
  darkPage.remove();

  const own: Theme = { ...dark };
  const el = host();
  const m = mount(el, { ...explicit(), theme: own, use: [grab] });
  expect(grabbed.theme()).toBe(own);
  const spy = vi.spyOn(m.chart, 'update');
  m.update({ marks: twoLines() });
  expect(spy.mock.calls.map(([o]) => Object.keys(o))).toEqual([['marks']]);
  marker('light');
  await twoFrames();
  expect(spy).toHaveBeenCalledTimes(2);
  const copy = spy.mock.calls[1]![0].theme;
  expect(copy).toEqual(own);
  expect(copy).not.toBe(own);
  m.destroy();
});

test('equal compares plain objects and arrays by value and anything else by identity', () => {
  const f = () => 0;
  const typed = new Float64Array([1]);
  expect(equal({ a: [1, { b: 2 }], f }, { a: [1, { b: 2 }], f })).toBe(true);
  expect(equal(Object.assign(Object.create(null), { a: 1 }), { a: 1 })).toBe(true);
  expect(equal({ a: 1 }, { a: 1, b: undefined })).toBe(false);
  expect(equal({ a: undefined }, { b: undefined })).toBe(false);
  expect(equal([1, 2], { 0: 1, 1: 2 })).toBe(false);
  expect(equal(typed, typed)).toBe(true);
  expect(equal(typed, new Float64Array([1]))).toBe(false);
  expect(
    equal(
      () => 0,
      () => 0,
    ),
  ).toBe(false);
  expect(equal(new Date(0), new Date(0))).toBe(false);
  expect(equal(NaN, NaN)).toBe(true);
  expect(equal([], Array(1))).toBe(false);
  const holed = [1];
  holed.length = 2;
  expect(equal([1], holed)).toBe(false);
  const cycle = (leaf: number) => {
    const o: Record<string, unknown> = { leaf };
    o.self = o;
    o.list = [o];
    return o;
  };
  expect(equal(cycle(1), cycle(1))).toBe(true);
  expect(equal(cycle(1), cycle(2))).toBe(false);
});

test('arrays are compared and copied with their holes and own properties, and a sparse one without scanning its length', () => {
  const sparse = (unit: string) => {
    const a: unknown[] = [1];
    a.length = 2 ** 32 - 1;
    return Object.assign(a, { unit });
  };
  const holed = [1];
  holed.length = 2;
  for (const same of [equal, sameData]) {
    expect(same(sparse('a'), sparse('a'))).toBe(true);
    expect(same(sparse('a'), sparse('b'))).toBe(false);
    expect(same(holed, [1, undefined])).toBe(false);
  }
  expect(sameData(sparse('a'), copied(sparse('a')))).toBe(true);
  expect(sameData(holed, copied(holed))).toBe(true);
});

test('DataViews are compared by identity and not copied', () => {
  const view = () => new DataView(new ArrayBuffer(8));
  const a = view();
  expect(sameData({ a }, copied({ a }))).toBe(true);
  expect(sameData({ a }, { a: view() })).toBe(false);
  expect(sameData({ a }, { a: new Uint8Array(8) })).toBe(false);
});

test('mount installs a mark whose key alone changed and prepares it', () => {
  const el = host();
  const m = mount(el, explicit());
  const old = explicit().marks[0]!;
  const prepare = vi.fn((...a: Parameters<Mark['prepare']>) => old.prepare(...a));
  const spy = vi.spyOn(m.chart, 'update');
  m.update({ marks: [{ ...old, key: 'replacement', prepare }] });
  expect(spy).toHaveBeenCalledTimes(1);
  expect(prepare).toHaveBeenCalled();
});

const capture = (o: unknown) =>
  typeof o === 'boolean' ? o : !!(o as AddEventListenerOptions | undefined)?.capture;
/** The document listeners added since the call and not removed since, by type, handler and capture. */
const documentListeners = () => {
  const add = vi.spyOn(document, 'addEventListener');
  const remove = vi.spyOn(document, 'removeEventListener');
  return {
    added: () => add.mock.calls.length,
    left: () => {
      const left = add.mock.calls.map(([t, f, o]) => [t, f, capture(o)] as const);
      for (const [t, f, o] of remove.mock.calls) {
        const i = left.findIndex(([a, b, c]) => a === t && b === f && c === capture(o));
        if (i >= 0) left.splice(i, 1);
      }
      return left;
    },
  };
};
const throwing: Mark = {
  type: 'throwing',
  key: 'throwing',
  label: 'throwing',
  color: RED,
  options: {},
  points: 0,
  channels: { x: [], y: [] },
  places: [],
  prepare: () => {
    throw new Error('boom');
  },
};
const boom = () => {
  throw new Error('boom');
};
type Pair = { x: number; a: number; b: number };

test('props rebuilt on every call with equal values read no column again and send nothing', () => {
  let reads = 0;
  const x = (d: Pair) => (reads++, d.x);
  const data = pair();
  const props = (): LineChartProps<Pair[]> => ({
    data,
    x,
    y: ['a', 'b'],
    xAxis: { label: 'x' },
    yAxis: { label: 'v' },
    colors: [RED, BLUE],
    ...BOX,
  });
  const c = lineChart(host(), props());
  const r = reads;
  expect(r).toBeGreaterThan(0);
  const spy = vi.spyOn(c.chart, 'update');
  c.update(props());
  c.update(props());
  expect(reads).toBe(r);
  expect(spy).not.toHaveBeenCalled();
});

test('a prop removed by an update goes back to what the chart does without it', async () => {
  const el = host();
  const like = (p: LineChartProps<Pair[]>) => {
    const ref = host();
    const r = lineChart(ref, p);
    expect(drawn(el)).toBe(drawn(ref));
    expect(el.textContent).toBe(ref.textContent);
    r.destroy();
    ref.remove();
  };
  const data = pair();
  const c = lineChart(el, { data, ...BOX, zoom: true, y: 'a', xAxis: { domain: [0, 20] } });
  const zoomed = c.chart;
  c.update({ zoom: undefined });
  expect(c.chart).not.toBe(zoomed);
  const before = drawn(el);
  await zoomIn(el);
  expect(drawn(el)).toBe(before);
  like({ data, ...BOX, y: 'a', xAxis: { domain: [0, 20] } });
  c.update({ y: undefined });
  like({ data, ...BOX, xAxis: { domain: [0, 20] } });
  c.update({ xAxis: undefined });
  like({ data, ...BOX });
  c.update({ data: undefined });
  like({ ...BOX });
});

test('a new inline callback on every call prepares and paints nothing, and the newest one is called', async () => {
  const fns = () => ({
    onClick: vi.fn(),
    onViewChange: vi.fn(),
    onHiddenChange: vi.fn(),
    onPointerChange: vi.fn(),
  });
  const props = (f: ReturnType<typeof fns>): TestProps => ({
    data: pair(),
    y: ['a', 'b'],
    zoom: true,
    legend: true,
    ...f,
  });
  const data = pair();
  const first = fns();
  const { el, c } = easy({ ...props(first), data });
  const [p, q] = [prepares, paints];
  const calls = [fns(), fns(), fns()];
  for (const f of calls) c.update({ ...props(f), data });
  expect([prepares, paints]).toEqual([p, q]);
  const newest = calls.at(-1)!;
  await zoomIn(el);
  hideFirst(el);
  hover(el, 50, 60);
  click(el, 50, 60);
  for (const k of Object.keys(newest) as (keyof typeof newest)[]) {
    expect(newest[k]).toHaveBeenCalled();
    for (const f of [first, ...calls.slice(0, -1)]) expect(f[k]).not.toHaveBeenCalled();
  }
});

test('a failed first lineChart leaves nothing behind, and good props on the same element draw', () => {
  const { media } = mockMedia(false);
  const el = schemed('light dark');
  expect(() => lineChart(el, { data: pair(), y: 'nope' as 'a', ...BOX })).toThrow(/no field "nope"/);
  expect(el.childElementCount).toBe(0);
  expect(media.listeners.size).toBe(0);
  lineChart(el, { data: pair(), ...BOX });
  expect(el.childElementCount).toBe(1);
  expect(shows(el, palette[0]!)).toBe(true);
});

test('create, destroy and create again on one element leave one root and one set of listeners', () => {
  const { media } = mockMedia(false);
  const el = schemed('light dark');
  const props: LineChartProps<Pair[]> = { data: pair(), y: ['a', 'b'], legend: true, ...BOX };
  const once = documentListeners();
  const baseline = lineChart(schemed('light dark'), props);
  const one = once.left().length;
  expect(one).toBeGreaterThan(0);
  const watched = media.listeners.size;
  baseline.destroy();
  vi.restoreAllMocks();
  const { media: again } = mockMedia(false);
  const docs = documentListeners();
  lineChart(el, props).destroy();
  const survivor = lineChart(el, props);
  expect(el.childElementCount).toBe(1);
  expect(docs.left()).toHaveLength(one);
  expect(again.listeners.size).toBe(watched);
  survivor.destroy();
});

test('a failed first draw destroys the features, removes their listeners and only its own root', () => {
  for (const draw of [plot, mount] as const) {
    const el = host();
    const other = el.appendChild(document.createElement('p'));
    let destroyed = 0;
    const observed: Feature = () => ({ destroy: () => void destroyed++ });
    const docs = documentListeners();
    expect(() =>
      draw(el, {
        ...explicit(),
        marks: [...twoLines(), throwing],
        use: [tooltip({ mode: 'x', title: String, value: String }), legend(), observed],
      }),
    ).toThrow('boom');
    expect(docs.added()).toBeGreaterThanOrEqual(2);
    expect(docs.left()).toEqual([]);
    expect(destroyed).toBe(1);
    expect([...el.children]).toEqual([other]);
    vi.restoreAllMocks();
  }
});

test('a failed first draw runs every cleanup when one throws and rethrows the draw error', () => {
  const el = host();
  const other = el.appendChild(document.createElement('p'));
  let destroyed = 0;
  const failing: Feature = () => ({
    destroy: () => {
      throw new Error('cleanup');
    },
  });
  const observed: Feature = () => ({ destroy: () => void destroyed++ });
  const docs = documentListeners();
  expect(() =>
    plot(el, { ...explicit(), marks: [...twoLines(), throwing], use: [failing, legend(), observed] }),
  ).toThrow('boom');
  expect(destroyed).toBe(1);
  expect(docs.left()).toEqual([]);
  expect([...el.children]).toEqual([other]);
});

test('a plot whose density query throws unwinds the observer and listeners it set up', () => {
  const el = host();
  const other = el.appendChild(document.createElement('p'));
  const docs = documentListeners();
  const observe = vi.spyOn(ResizeObserver.prototype, 'observe');
  const disconnect = vi.spyOn(ResizeObserver.prototype, 'disconnect');
  vi.spyOn(window, 'matchMedia').mockImplementation(() => {
    throw new Error('no media');
  });
  expect(() =>
    plot(el, { ...explicit(), width: undefined, height: undefined, marks: twoLines(), use: [legend()] }),
  ).toThrow('no media');
  expect(observe).toHaveBeenCalled();
  expect(disconnect).toHaveBeenCalled();
  expect(docs.left()).toEqual([]);
  expect([...el.children]).toEqual([other]);
});

test('a mount whose rollback fails before its features start restores the series hidden before the failure', () => {
  const el = host();
  let inits = 0;
  const flaky: Feature = () => {
    if (++inits === 2) throw new Error('flaky');
    return { destroy() {} };
  };
  const good = (): Options => ({ ...explicit(), marks: twoLines(), use: [flaky, legend(), grab] });
  const m = mount(el, good());
  hideFirst(el);
  expect(() => m.update({ hidden: ['b'], marks: [throwing] })).toThrow('boom');
  expect(el.childElementCount).toBe(0);
  m.update(good());
  expect(grabbed.hidden()).toEqual(['a']);
  expect(shows(el, RED)).toBe(false);
  expect(shows(el, BLUE)).toBe(true);
});

test('a mark release that throws while features are recreated fails the update and keeps a live chart', () => {
  const el = host();
  let releases = 0;
  const leaky: Mark = {
    ...throwing,
    prepare: () => ({ paint() {} }),
    release: () => {
      if (++releases === 1) throw new Error('release');
    },
  };
  const c = create<TestProps>(el, {}, p => ({
    options: { ...explicit(), marks: [...twoLines(), leaky] },
    features: { zoom: p.zoom },
    use: () => [...(p.zoom ? [zoom()] : []), grab],
  }));
  expect(() => c.update({ zoom: true })).toThrow('release');
  expect(releases).toBe(1);
  expect(el.childElementCount).toBe(1);
  expect(shows(el, RED)).toBe(true);
  c.destroy();
  expect(el.childElementCount).toBe(0);
});

test('a mount whose rollback fails plots again on the next update, even an unchanged one', () => {
  const el = host();
  let inits = 0;
  const flaky: Feature = () => {
    if (++inits === 2) throw new Error('flaky');
    return { destroy() {} };
  };
  const good = (): Options => ({ ...explicit(), marks: twoLines(), use: [flaky, grab] });
  const m = mount(el, good());
  expect(() => m.update({ marks: [throwing] })).toThrow('boom');
  expect(inits).toBe(2);
  expect(el.childElementCount).toBe(0);
  m.update(good());
  expect(inits).toBe(3);
  expect(el.childElementCount).toBe(1);
  expect(shows(el, RED)).toBe(true);
  const live = m.chart;
  m.update({ ...good(), marks: twoLines(BLUE, BLUE) });
  expect(m.chart).toBe(live);
  expect(shows(el, RED)).toBe(false);
  m.destroy();
  expect(el.childElementCount).toBe(0);
});

test('a lineChart whose first tick layout throws removes the listeners and only its own root', () => {
  const el = host();
  const other = el.appendChild(document.createElement('p'));
  const docs = documentListeners();
  expect(() =>
    lineChart(el, { data: pair(), y: ['a', 'b'], legend: true, xAxis: { format: boom }, ...BOX }),
  ).toThrow('boom');
  expect(docs.added()).toBeGreaterThanOrEqual(2);
  expect(docs.left()).toEqual([]);
  expect([...el.children]).toEqual([other]);
});

test('a failed update recovers: the last good options draw, answer hits and keep the window and hidden series', async () => {
  const el = host();
  el.style.cssText = 'width:200px;height:100px';
  const onPointerChange = vi.fn();
  const r = new Float64Array(11).fill(3);
  const good = (): Options => ({
    ...explicit(),
    onPointerChange,
    width: undefined,
    height: undefined,
    marks: [...twoLines(), dots({ label: 'b', x: XS, y: QUARTER, r, color: BLUE })],
    use: [zoom(), legend(), grab],
  });
  const m = mount(el, good());
  await zoomIn(el);
  const zoomed = grabbed.view().x;
  narrower(zoomed, grabbed.domain().x);
  hideFirst(el);
  expect(() => m.update({ marks: [throwing] })).toThrow('boom');
  const spy = vi.spyOn(m.chart, 'update');
  m.update(good());
  expect(spy).not.toHaveBeenCalled();
  expect(el.childElementCount).toBe(1);
  expect(grabbed.view().x).toEqual(zoomed);
  expect(grabbed.hidden()).toEqual(['a']);
  expect(shows(el, BLUE)).toBe(true);
  expect(shows(el, RED)).toBe(false);
  hover(el, 100, 75);
  expect(onPointerChange).toHaveBeenLastCalledWith(expect.objectContaining({ x: expect.any(Number) }));
  expect(grabbed.hit(100, 75, 100)?.mark.label).toBe('b');
  el.style.width = '300px';
  await nextFrame();
  await nextFrame();
  expect(el.querySelector('canvas')!.style.width).toBe('300px');
  expect(grabbed.view().x).toEqual(zoomed);
  expect(grabbed.hidden()).toEqual(['a']);
  expect(shows(el, BLUE)).toBe(true);
  expect(() => m.update({ marks: [throwing] })).toThrow('boom');
});

test('a failed update rolls back to a controlled view it dropped and to a pointer kept after its prop was dropped', () => {
  const el = host();
  const view = { x: [2 * DAY, 6 * DAY] as [number, number] };
  const m = mount(el, { ...explicit(), marks: twoLines(), view, pointer: { x: 5 * DAY }, use: [grab] });
  m.update({ pointer: undefined });
  expect(grabbed.pointer()).not.toBeNull();
  expect(() => m.update({ view: undefined, marks: [throwing] })).toThrow('boom');
  expect(grabbed.view().x).toEqual(view.x);
  expect(grabbed.pointer()).not.toBeNull();
});

type Visit = { source: string; visits: number; share: number | null };
const visits = (): Visit[] => [
  { source: 'search', visits: 1, share: 4 },
  { source: 'direct', visits: 1, share: null },
];
const partCharts = [
  ['pieChart', pieChart, 'arcs', 'polar'],
  ['funnelChart', funnelChart, 'funnel', 'blank'],
  ['radialBarChart', radialBarChart, 'radialBars', 'polar'],
] as const;
type PartOptions = { values: Col; labels?: string[]; colors: string[] };
const partOf = (o: Options) => {
  expect(o.marks).toHaveLength(1);
  const { type, label, options } = o.marks[0]!;
  const { values: v, labels, colors, ...rest } = options as PartOptions & Record<string, unknown>;
  return { type, label, values: Array.from(v), labels, colors, rest };
};

test.each(partCharts)('%s picks label and value: named, guessed or positional', (_, chart, type, frame) => {
  const rows = visits();
  const guessed = chart.spec({ data: rows.map(({ source: s, visits: v }) => ({ v, s })) });
  expect(guessed).toMatchObject({ frame });
  expect(guessed).not.toHaveProperty('x');
  expect(partOf(guessed)).toMatchObject({ type, label: 'v', values: [1, 1], labels: ['search', 'direct'] });
  expect(partOf(chart.spec({ data: rows, value: 'visits' }))).toMatchObject({
    label: 'visits',
    labels: ['search', 'direct'],
  });
  expect(partOf(chart.spec({ data: rows, value: 'share', label: 'visits' }))).toMatchObject({
    values: [4, NaN],
    labels: ['1', '1'],
  });
  expect(partOf(chart.spec({ data: rows, label: 'share' }))).toMatchObject({
    label: 'visits',
    labels: ['4', ''],
  });
  expect(
    partOf(chart.spec({ data: rows, label: d => d.source.toUpperCase(), value: d => d.visits * 2 })),
  ).toMatchObject({ label: 'value', values: [2, 2], labels: ['SEARCH', 'DIRECT'] });
  expect(partOf(chart.spec({ data: { a: ['x', 'y'], b: ['p', 'q'], n: [3, 5] } }))).toMatchObject({
    label: 'n',
    values: [3, 5],
    labels: ['x', 'y'],
  });
  expect(partOf(chart.spec({ data: [{ day: '2026-11-01', n: 1 }], label: 'day' }))).toMatchObject({
    labels: ['2026-11-01'],
  });
  expect(
    partOf(
      chart.spec({
        data: [
          ['a', 1],
          ['b', 2],
        ],
      }),
    ),
  ).toMatchObject({ values: [1, 2], labels: ['a', 'b'] });
});

test.each(partCharts)('%s with no text field draws parts without names', (_, chart) => {
  for (const data of [
    [{ n: 3 }, { n: 5 }],
    [3, 5],
  ]) {
    const { values: v, labels } = partOf(chart.spec({ data: data as { n: number }[] }));
    expect(v).toEqual([3, 5]);
    expect(labels).toBeUndefined();
  }
  const el = host();
  chart(el, { data: [3, 5], width: 300, height: 300 });
  expect(entriesOf(el)).toEqual([]);
});

test.each(partCharts)('%s errors name the chart, the fields and the props to pass', (name, chart) => {
  const rows = visits();
  expect(() => chart.spec({ data: rows })).toThrow(
    new RegExp(
      `^${name}: .*"visits", "share".* The fields are source \\(text\\), visits \\(number\\), share \\(number\\)\\. Pass value as one of them\\.$`,
    ),
  );
  expect(() => chart.spec({ data: [{ a: 'x', b: '5' }] })).toThrow(
    /no field of numbers for value; "b" holds numbers as text.*Pass value as a field of numbers\.$/,
  );
  expect(() => chart.spec({ data: rows, value: 'source' as 'visits' })).toThrow(
    /value "source" is text, not numbers/,
  );
  expect(() => chart.spec({ data: rows, label: 'nope' as 'source' })).toThrow(
    /no field "nope".*Pass label as/,
  );
  expect(() => chart.spec({ data: rows, value: () => 'x' })).toThrow(/accessor value is text, not numbers/);
  for (const wrong of [{ x: 'source' }, { y: 'visits' }, { x: false }, { y: false }])
    expect(() => chart.spec({ data: rows, value: 'visits', ...wrong } as object)).toThrow(
      `${name}: use label and value, not x and y`,
    );
  for (const wrong of [
    { xAxis: {} },
    { yAxis: { label: 'v' } },
    { zoom: true },
    { xAxis: false },
    { yAxis: false },
    { zoom: false },
  ])
    expect(() => chart.spec({ data: rows, value: 'visits', ...wrong } as object)).toThrow(
      `${name}: ${Object.keys(wrong)[0]} does not apply, as there are no axes`,
    );
});

test.each(partCharts)(
  '%s with no data chooses nothing and throws nothing, and later data draws',
  (_, chart) => {
    for (const data of [undefined, null, []])
      expect(chart.spec({ data, label: 'a', value: 'b' } as object).marks).toEqual([]);
    const el = host();
    const c = chart(el, { ...BOX, colors: [RED] });
    expect(shows(el, RED)).toBe(false);
    c.update({ data: visits(), value: 'visits' });
    expect(shows(el, RED)).toBe(true);
  },
);

test.each(partCharts)('%s installs no zoom while data is pending', (_, chart) => {
  for (const data of [undefined, null, []]) {
    const count = (props: object) => chart.spec({ data, ...props } as object).use!.length;
    expect(count({ zoom: true })).toBe(count({}));
    expect(count({ zoom: {} })).toBe(count({}));
  }
});

test.each(partCharts)(
  '%s colours follow the theme and wrap, and the chart props reach plot()',
  (_, chart) => {
    const props = { data: visits(), value: 'visits' } as const;
    expect(partOf(chart.spec(props)).colors).toEqual(palette.slice(0, 2));
    expect(partOf(chart.spec({ ...props, theme: 'dark' })).colors).toEqual(paletteDark.slice(0, 2));
    expect(partOf(chart.spec({ ...props, colors: [RED] })).colors).toEqual([RED, RED]);
    const given = { ...SIZE, description: 'visits', hidden: ['visits'] };
    expect(chart.spec({ ...props, ...given })).toMatchObject(given);
  },
);

test.each(partCharts)('%s lists two or more parts in a legend unless it is false', (_, chart) => {
  const names = (props: object) => {
    const el = host();
    chart(el, { data: visits(), value: 'visits', width: 300, height: 300, ...props });
    return entriesOf(el).map(e => e.textContent);
  };
  expect(names({})).toEqual(['search', 'direct']);
  expect(names({ legend: {} })).toEqual(['search', 'direct']);
  expect(names({ legend: false })).toEqual([]);
  expect(names({ data: visits().slice(0, 1) })).toEqual([]);
});

test.each(partCharts)(
  '%s sends nothing for an identical update and redraws after a dataVersion bump',
  (_, chart) => {
    const data = { name: ['a', 'b'], n: new Float64Array([3, 3]) };
    const props = () => ({ data, label: 'name', value: 'n', colors: [RED, BLUE], ...BOX }) as const;
    const el = host();
    const c = chart(el, props());
    const spy = vi.spyOn(c.chart, 'update');
    c.update(props());
    expect(spy).not.toHaveBeenCalled();
    c.update({ legend: {} });
    expect(spy).not.toHaveBeenCalled();
    const before = drawn(el);
    data.n[1] = 1;
    c.update({ dataVersion: 1 });
    expect(keysOf(spy)).toEqual([['marks']]);
    expect(drawn(el)).not.toBe(before);
  },
);

test.each(partCharts)(
  '%s answers the tooltip with the part and its value, also after new data',
  (_, chart) => {
    const el = host();
    const c = chart(el, { data: visits(), value: 'visits', ...BOX, legend: false, inner: 0.3 } as object);
    const live = c.chart;
    // Inside the second slice of the pie, the second stage and, on the second ring, the second bar.
    const at = { pieChart: [20, 50], funnelChart: [50, 75], radialBarChart: [74, 50] }[_] as [number, number];
    hover(el, ...at);
    expect(tipRows(el)).toEqual(['direct: 1']);
    c.update({
      data: [
        { source: 'a', visits: 1234.567 },
        { source: 'b', visits: 1234.567 },
      ],
    } as object);
    hover(el, ...at);
    expect(tipRows(el)).toEqual(['b: 1,234.57']);
    c.update({
      data: [
        { source: 'a', visits: 1 },
        { source: null, visits: 1 },
      ],
    } as object);
    hover(el, ...at);
    expect(tipRows(el)).toEqual(['visits: 1']);
    expect(c.chart).toBe(live);
    c.update({ tooltip: false });
    hover(el, ...at);
    expect(tipRows(el)).toBeUndefined();
  },
);

test('pieChart sends nothing when its centre is replaced by an equal one', () => {
  const el = host();
  const data = visits();
  const props = () =>
    ({ data, value: 'visits', inner: 0.6, center: { value: '3', caption: 'in all' }, ...BOX }) as const;
  const c = pieChart(el, props());
  const spy = vi.spyOn(c.chart, 'update');
  c.update(props());
  expect(spy).not.toHaveBeenCalled();
  c.update({ center: { value: '3', caption: 'all told' } });
  expect(keysOf(spy)).toEqual([['marks']]);
});

test('pieChart, funnelChart and radialBarChart pass their own props to the mark', () => {
  const props = { data: visits(), value: 'visits' } as const;
  expect(partOf(pieChart.spec(props)).rest).toEqual({ key: 'pie', label: 'visits', text: true });
  expect(
    partOf(pieChart.spec({ ...props, inner: 0.6, text: false, sweep: 0.3, center: 'All' })).rest,
  ).toEqual({
    key: 'pie',
    label: 'visits',
    inner: 0.6,
    sweep: 0.3,
    center: 'All',
  });
  const total = (n: number) => `${n}`;
  expect(partOf(pieChart.spec({ ...props, center: total })).rest).toMatchObject({ center: total });
  const centre = { value: '1 240', caption: 'users' };
  expect(partOf(pieChart.spec({ ...props, center: centre })).rest).toMatchObject({ center: centre });
  const both = () => centre;
  expect(partOf(pieChart.spec({ ...props, center: both })).rest).toMatchObject({ center: both });
  const fill = gradient(RED, BLUE);
  expect(partOf(funnelChart.spec(props)).rest).toEqual({ key: 'funnel', label: 'visits', text: true });
  expect(partOf(funnelChart.spec({ ...props, text: false, fill })).rest).toEqual({
    key: 'funnel',
    label: 'visits',
    fill,
  });
  expect(partOf(radialBarChart.spec(props)).rest).toEqual({ key: 'radialBar', label: 'visits' });
  expect(partOf(radialBarChart.spec({ ...props, max: 100, sweep: 0.35, inner: 0.5 })).rest).toEqual({
    key: 'radialBar',
    label: 'visits',
    max: 100,
    sweep: 0.35,
    inner: 0.5,
  });
});

test('pieChart passes stroke and strokeWidth to its slices; a negative strokeWidth throws from the chart and from update', () => {
  const props = { data: visits(), value: 'visits' } as const;
  expect(partOf(pieChart.spec({ ...props, stroke: '#fff', strokeWidth: 2 })).rest).toEqual({
    key: 'pie',
    label: 'visits',
    text: true,
    stroke: '#fff',
    strokeWidth: 2,
  });
  expect(() => pieChart.spec({ ...props, strokeWidth: -1 })).toThrow('strokeWidth takes 0 or more');
  expect(() => pieChart.spec({ ...props, strokeWidth: null as never })).toThrow(
    'strokeWidth takes 0 or more',
  );
  const c = pieChart(host(), { ...props, ...BOX });
  expect(() => c.update({ strokeWidth: -1 })).toThrow('strokeWidth takes 0 or more');
  expect(() => pieChart.spec({ data: [], strokeWidth: -1 })).toThrow('strokeWidth takes 0 or more');
  const empty = pieChart(host(), { data: [], ...BOX });
  expect(() => empty.update({ strokeWidth: Infinity })).toThrow('strokeWidth takes 0 or more');
});

const leadersIn = (el: HTMLElement) =>
  [...el.querySelectorAll('div')].filter(d => d.style.transform.startsWith('rotate'));
const textsIn = (el: HTMLElement) =>
  [...el.querySelectorAll<HTMLElement>('div')]
    .filter(d => !d.children.length && d.style.lineHeight && d.textContent)
    .map(d => d.textContent);
const square = { width: 300, height: 300, margin: ZERO, animate: false, legend: false } as const;
const pieLaid = (props: Record<string, unknown>) => {
  const el = host();
  let layout!: Layout;
  const chart = pieChart(el, { ...square, ...props, onLayout: (l: Layout) => (layout = l) } as never);
  return { el, chart, circle: () => [layout.cx, layout.cy, layout.r], layout: () => layout };
};

test("pieChart's text: 'outside' names both slices of a binary pie outside with leaders, the outline-only one too, the shares inside", () => {
  const { el, circle } = pieLaid({
    data: [
      ['Yes', 1],
      ['No', 7],
    ],
    text: 'outside',
    colors: ['none', '#1f77b4'],
    stroke: '#444',
    width: 400,
  });
  const [cx, cy, r] = circle() as number[];
  expect(textsIn(el)).toEqual(['88%', 'No', '13%', 'Yes']);
  expect(leadersIn(el)).toHaveLength(2);
  for (const d of el.querySelectorAll<HTMLElement>('div')) {
    if (d.children.length || !d.style.lineHeight || !d.textContent) continue;
    const [l, t, w] = [d.style.left, d.style.top, d.style.width].map(parseFloat) as [number, number, number];
    const far = Math.hypot(l + w / 2 - cx!, t + 8 - cy!);
    expect(d.textContent!.endsWith('%') ? far < r! : far > r!, d.textContent!).toBe(true);
  }
});

test("pieChart's circle gives up the widest label outside on each side, and is as on 0.9.1 with none outside", () => {
  const two = (a: string, b: string) => [
    [a, 1],
    [b, 1],
  ];
  expect(pieLaid({ data: two('a', 'b') }).circle()).toEqual([150, 150, 150]);
  expect(pieLaid({ data: two('a', 'b'), margin: undefined }).circle()).toEqual([150, 150, 142]);
  const { el, circle } = pieLaid({ data: two('Yes', 'No'), text: 'outside' });
  const width = (text: string) =>
    parseFloat([...el.querySelectorAll('div')].find(d => d.textContent === text)!.style.width);
  const [left, right] = [width('No') + 18, width('Yes') + 18];
  const [cx, cy, r] = circle() as number[];
  expect(r).toBeCloseTo((300 - left - right) / 2, 4);
  expect(cx).toBeCloseTo(left + (300 - left - right) / 2, 4);
  expect(cy).toBe(150);
});

test('pieChart keeps a given margin, and a label outside that then leaves the chart drops with its leader', () => {
  const margin = { top: -150, right: 0, bottom: 0, left: 0 };
  const { el, layout } = pieLaid({
    data: [
      ['first', 1],
      ['most', 98],
      ['last', 1],
    ],
    text: 'outside',
    margin,
  });
  expect(layout().margin).toEqual(margin);
  expect(textsIn(el).filter(t => !t!.endsWith('%'))).toEqual(['most']);
  expect(leaderRuns(el)).toHaveLength(1);
});

test("pieChart fits a donut's centre against the circle that labels outside leave", () => {
  const props = {
    data: [
      ['Yes', 1],
      ['No', 1],
    ],
    inner: 0.25,
    center: { value: '1', caption: 'c' },
    width: 200,
    height: 200,
  } as const;
  expect(textsIn(pieLaid(props).el)).toContain('c');
  const outside = pieLaid({ ...props, text: 'outside' });
  expect(leadersIn(outside.el)).toHaveLength(2);
  expect(textsIn(outside.el)).not.toContain('c');
});

test('an update of pieChart that lets its last label outside fit inside grows the circle back', () => {
  const { el, chart, circle } = pieLaid({
    data: [
      ['a', 98],
      ['b', 2],
    ],
  });
  expect(circle()[2]).toBeLessThan(150);
  expect(leadersIn(el)).toHaveLength(1);
  chart.update({
    data: [
      ['a', 1],
      ['b', 1],
    ],
  });
  expect(circle()).toEqual([150, 150, 150]);
  expect(leadersIn(el)).toHaveLength(0);
});

test('pieChart refuses another string as text, at build and at update, and keeps its chart', () => {
  const message = `pieChart: text takes true, false or 'outside', not "inside"`;
  const props = { data: visits(), value: 'visits' } as const;
  expect(() => pieChart.spec({ ...props, text: 'inside' as 'outside' })).toThrow(message);
  expect(() => pieChart.spec({ text: 'inside' as 'outside' })).toThrow(message);
  expect(partOf(pieChart.spec({ ...props, text: 'outside' })).rest).toEqual({
    key: 'pie',
    label: 'visits',
    text: true,
    outside: true,
  });
  const el = host();
  const c = pieChart(el, { ...props, ...square, text: 'outside' });
  const before = textsIn(el);
  expect(before).toContain('search');
  expect(() => c.update({ text: 'inside' as 'outside' })).toThrow(message);
  expect(textsIn(el)).toEqual(before);
});

test('types: the part charts check field names and take no axis props', () => {
  const rows = visits();
  const columns = { name: ['a'], n: new Float64Array([1]) };
  for (const chart of [pieChart, funnelChart, radialBarChart] as const) {
    expectTypeOf(chart.spec({ data: rows, label: 'source', value: 'share' })).toEqualTypeOf<Options>();
    const c = chart(host(), { data: rows, value: d => d.visits });
    c.update({ label: 'source', value: 'visits' });
    chart.spec({ data: columns, label: 'name', value: 'n' });
    chart.spec({ label: 'anything' });
    expect(chart.spec({ data: [] }).marks).toEqual([]);
    const later = chart(host(), {});
    later.update({ data: rows, value: 'visits' });
    const wrong = () => {
      // @ts-expect-error not a field of the rows
      chart.spec({ data: rows, label: 'nope' });
      // @ts-expect-error a text field is not a value
      chart.spec({ data: rows, value: 'source' });
      // @ts-expect-error not a column
      chart.spec({ data: columns, label: 'nope' });
      // @ts-expect-error a text column is not a value
      chart.spec({ data: columns, value: 'name' });
      // @ts-expect-error a number array has no fields to name
      chart.spec({ data: [1, 2], value: 'value' });
      // @ts-expect-error pairs have no fields to name
      chart.spec({ data: [['a', 1]], label: 'x' });
      // @ts-expect-error not a field of the rows
      c.update({ label: 'nope' });
      // @ts-expect-error not a field of the rows
      later.update({ data: rows, label: 'nope' });
      // @ts-expect-error parts have no x
      chart.spec({ data: rows, x: 'source' });
      // @ts-expect-error parts have no y
      chart.spec({ data: rows, y: 'visits' });
      // @ts-expect-error there are no axes
      chart.spec({ data: rows, yAxis: {} });
      // @ts-expect-error there are no axes
      chart.spec({ data: rows, xAxis: {} });
      // @ts-expect-error there are no axes
      chart.spec({ data: rows, zoom: true });
      // @ts-expect-error there are no axes
      chart.spec({ data: rows, view: {} });
    };
    expect(wrong).toBeTypeOf('function');
  }
  expectTypeOf<NonNullable<PieProps<Visit[]>['inner']>>().toEqualTypeOf<number>();
});

type Rating = { feature: string; a: number; b: number | null };
const ratings = (): Rating[] => [
  { feature: 'screen', a: 1, b: 2 },
  { feature: 'sound', a: 3, b: null },
  { feature: 'price', a: 4, b: 2 },
  { feature: 'size', a: 4, b: -2 },
];
type RadarMark = { axes: string[]; hi: number; fill: number; values: Col; color: string };
const radarOf = (o: Options) => {
  const [grid, ...shapes] = o.marks;
  expect(grid).toMatchObject({ type: 'radar-grid', key: 'radar-grid' });
  const { axes, hi } = grid!.options as RadarMark;
  return {
    axes,
    hi,
    shapes: shapes.map(m => {
      const { values: v, color, fill } = m.options as RadarMark;
      expect(m).toMatchObject({ type: 'radar', key: `shape:${m.label}`, group: m.label });
      return { label: m.label, values: Array.from(v), color, fill };
    }),
  };
};
const shapesOf = (o: Options) => radarOf(o).shapes.map(s => [s.label, s.values]);

test('radarChart picks spokes and shapes: guessed, named or positional', () => {
  const rows = ratings();
  const guessed = radarChart.spec({ data: rows.map(({ feature, ...n }) => ({ ...n, feature })) });
  expect(guessed).toMatchObject({ frame: 'polar' });
  expect(guessed).not.toHaveProperty('x');
  expect(radarOf(guessed)).toEqual({
    axes: ['screen', 'sound', 'price', 'size'],
    hi: 4,
    shapes: [
      { label: 'a', values: [1, 3, 4, 4], color: palette[0], fill: 0.15 },
      { label: 'b', values: [2, NaN, 2, -2], color: palette[1], fill: 0.15 },
    ],
  });
  expect(shapesOf(radarChart.spec({ data: rows, y: ['b', 'a'] }))).toEqual([
    ['b', [2, NaN, 2, -2]],
    ['a', [1, 3, 4, 4]],
  ]);
  expect(shapesOf(radarChart.spec({ data: rows, y: 'a' }))).toEqual([['a', [1, 3, 4, 4]]]);
  const numbered = radarChart.spec({ data: rows, x: 'a' });
  expect(radarOf(numbered).axes).toEqual(['1', '3', '4', '4']);
  expect(shapesOf(numbered)).toEqual([['b', [2, NaN, 2, -2]]]);
  const read = radarChart.spec({
    data: rows,
    x: d => d.feature.toUpperCase(),
    y: [d => d.a * 2, 'b'],
  });
  expect(radarOf(read).axes[0]).toBe('SCREEN');
  expect(radarOf(read).shapes.map(s => s.label)).toEqual(['y1', 'b']);
  const dated = [{ day: '2026-11-01', when: 'early', n: 1 }];
  expect(radarOf(radarChart.spec({ data: dated })).axes).toEqual(['early']);
  expect(radarOf(radarChart.spec({ data: dated, x: 'day' })).axes).toEqual(['2026-11-01']);
  expect(radarOf(radarChart.spec({ data: { a: ['x', null], n: new Float64Array([3, 5]) } }))).toMatchObject({
    axes: ['x', ''],
    shapes: [{ label: 'n', values: [3, 5] }],
  });
  expect(
    radarOf(
      radarChart.spec({
        data: [
          ['a', 1],
          ['b', 2],
        ],
      }),
    ),
  ).toMatchObject({ axes: ['a', 'b'], shapes: [{ label: 'y', values: [1, 2] }] });
  expect(radarOf(radarChart.spec({ data: [3, 5] }))).toMatchObject({
    axes: ['', ''],
    shapes: [{ label: 'value', values: [3, 5] }],
  });
});

test('radarChart errors name the chart, the fields and the props to pass', () => {
  const rows = ratings();
  expect(() => radarChart.spec({ data: [{ a: 'x', b: '5' }] })).toThrow(
    /^radarChart: there is no field of numbers for y; "b" holds numbers as text.*Pass y as a field of numbers\.$/,
  );
  expect(() => radarChart.spec({ data: rows, y: 'feature' as 'a' })).toThrow(
    /y "feature" is text, not numbers/,
  );
  expect(() => radarChart.spec({ data: rows, x: 'nope' as 'a' })).toThrow(/no field "nope".*Pass x as/);
  expect(() => radarChart.spec({ data: rows, y: () => 'x' })).toThrow(/accessor y1 is text, not numbers/);
  for (const wrong of [{ label: 'feature' }, { value: 'a' }, { label: false }])
    expect(() => radarChart.spec({ data: rows, ...wrong } as object)).toThrow(
      'radarChart: use x and y, not label and value',
    );
  for (const k of ['xAxis', 'yAxis', 'zoom'])
    for (const v of [{}, false])
      expect(() => radarChart.spec({ data: rows, [k]: v } as object)).toThrow(
        `radarChart: ${k} does not apply, as there are no axes`,
      );
});

test('pieChart, radialBarChart and sunburstChart reach r from the centre of their layout; a radar stays inside it', () => {
  const was = devicePixelRatio;
  type Draw = (el: HTMLElement, onLayout: (l: Layout) => void) => unknown;
  const laid = (draw: Draw) => {
    const el = host();
    let layout!: Layout;
    draw(el, l => (layout = l));
    return { el, ...(layout as Required<Pick<Layout, 'cx' | 'cy' | 'r'>>) };
  };
  const tree = { name: 'All', children: [{ name: 'a', value: 1 }] };
  try {
    for (const dpr of [1, 2]) {
      Object.defineProperty(window, 'devicePixelRatio', { value: dpr, configurable: true });
      for (const margin of [undefined, { left: 30, top: 4 }]) {
        const size = { width: 201, height: 121, animate: false, legend: false, margin } as const;
        const parts = { ...size, data: visits().slice(0, 1), value: 'visits' } as const;
        const charts: [string, Draw][] = [
          ['pie', (el, onLayout) => pieChart(el, { ...parts, onLayout })],
          ['radial bars', (el, onLayout) => radialBarChart(el, { ...parts, onLayout })],
          ['sunburst', (el, onLayout) => sunburstChart(el, { ...size, data: tree, onLayout })],
        ];
        for (const [name, draw] of charts) {
          const { el, cx, cy, r } = laid(draw);
          const at = `${name} at dpr ${dpr}, margin ${JSON.stringify(margin)}`;
          expect(r, at).toBeGreaterThan(40);
          // Whole pixels, as the helper blends neighbours at a fraction; just inside is as filled as further in.
          const [inside, deeper, outside] = [2, 8, -1].map(k => (c: number) => Math.ceil(c + r) - 1 - k);
          const [x, y] = [Math.floor(cx), Math.floor(cy)];
          const fill = pixel(el, deeper!(cx), y);
          expect(fill[3], at).toBeGreaterThan(0);
          expect(pixel(el, inside!(cx), y), at).toEqual(fill);
          expect(pixel(el, outside!(cx), y)[3], at).toBe(0);
          expect(pixel(el, x, inside!(cy)), at).toEqual(pixel(el, x, deeper!(cy)));
          expect(pixel(el, x, outside!(cy))[3], at).toBe(0);
        }
      }
    }
  } finally {
    Object.defineProperty(window, 'devicePixelRatio', { value: was, configurable: true });
  }

  const data = ratings().map(d => ({ ...d, a: 10 }));
  const { el, cx, cy, r } = laid((el, onLayout) =>
    radarChart(el, { data, y: 'a', width: 300, height: 200, animate: false, colors: [RED], onLayout }),
  );
  const c = el.querySelector('canvas')!;
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
  let far = 0;
  for (let i = 0; i < d.length; i += 4)
    if (d[i + 3]! && d[i]! > d[i + 1]! + 100 && d[i]! > d[i + 2]! + 100) {
      const [x, y] = [((i / 4) % c.width) / devicePixelRatio, Math.floor(i / 4 / c.width) / devicePixelRatio];
      far = Math.max(far, Math.hypot(x - cx, y - cy));
    }
  expect(far).toBeGreaterThan(r / 2);
  expect(far).toBeLessThan(r);
});

test('radarChart with no data chooses nothing, throws nothing and installs no zoom, and later data draws', () => {
  for (const data of [undefined, null, []]) {
    const spec = (props: object) => radarChart.spec({ data, x: 'a', y: 'b', ...props } as object);
    expect(spec({}).marks).toEqual([]);
    expect(spec({ zoom: true }).use!.length).toBe(spec({}).use!.length);
  }
  const el = host();
  const c = radarChart(el, { ...BOX, colors: [RED] });
  expect(shows(el, RED)).toBe(false);
  c.update({ data: ratings() });
  expect(shows(el, RED)).toBe(true);
});

test('radarChart passes max and fill to the mark, colours wrap, and the chart props reach plot()', () => {
  const props = { data: ratings(), colors: [RED] };
  const { hi, shapes } = radarOf(radarChart.spec({ ...props, max: 10, fill: 0 }));
  expect(hi).toBe(10);
  expect(shapes.map(s => [s.color, s.fill])).toEqual([
    [RED, 0],
    [RED, 0],
  ]);
  const onDark = radarOf(radarChart.spec({ data: ratings(), theme: 'dark' }));
  expect(onDark.shapes.map(s => s.color)).toEqual(paletteDark.slice(0, 2));
  const given = { ...SIZE, description: 'phones', hidden: ['a'] };
  expect(radarChart.spec({ ...props, ...given })).toMatchObject(given);
});

test('radarChart lists two or more shapes in a legend unless it is false, and hides them', () => {
  const names = (props: object) => {
    const el = host();
    radarChart(el, { data: ratings(), width: 300, height: 300, ...props });
    return entriesOf(el).map(e => e.textContent);
  };
  expect(names({})).toEqual(['a', 'b']);
  expect(names({ y: 'a' })).toEqual([]);
  expect(names({ legend: false })).toEqual([]);

  const el = host();
  const onHiddenChange = vi.fn();
  radarChart(el, {
    data: ratings(),
    width: 300,
    height: 300,
    animate: false,
    colors: [RED, BLUE],
    onHiddenChange,
  });
  expect(shows(el, RED)).toBe(true);
  hideFirst(el);
  expect(onHiddenChange).toHaveBeenCalledWith(['a']);
  expect(shows(el, RED)).toBe(false);
  expect(shows(el, BLUE)).toBe(true);
  const given = host();
  radarChart(given, { data: ratings(), ...BOX, legend: false, colors: [RED, BLUE], hidden: ['b'] });
  expect(shows(given, RED)).toBe(true);
  expect(shows(given, BLUE)).toBe(false);
});

test('radarChart sends nothing for an identical update and redraws after a dataVersion bump', () => {
  const data = { name: ['p', 'q', 'r'], n: new Float64Array([3, 3, 3]), m: [1, 1, 1] };
  const props = () => ({ data, x: 'name', y: ['n', 'm'], max: 4, colors: [RED, BLUE], ...BOX }) as const;
  const el = host();
  const c = radarChart(el, props());
  const spy = vi.spyOn(c.chart, 'update');
  c.update(props());
  expect(spy).not.toHaveBeenCalled();
  const before = drawn(el);
  data.n[1] = 1;
  c.update({ dataVersion: 1 });
  expect(keysOf(spy)).toEqual([['marks']]);
  expect(drawn(el)).not.toBe(before);
});

test('radarChart answers the tooltip with the spoke, the shape and its value, also after new data', () => {
  const el = host();
  const props = { ...BOX, max: 1, legend: false };
  const row = (feature: string, a: number | null) => ({ feature, a });
  const ring = (a: number | null) => ['N', 'E', 'S', 'W'].map(f => row(f, f === 'N' ? a : null));
  const c = radarChart(el, { ...props, data: ring(1234.567) });
  const live = c.chart;
  // The first spoke runs up to the rim, 25 px out at least; the corners of the rest are at the centre.
  hover(el, 50, 25);
  expect(tipRows(el)).toEqual(['N · a: 1,234.57']);
  c.update({ data: ring(2) });
  hover(el, 50, 25);
  expect(tipRows(el)).toEqual(['N · a: 2']);
  expect(c.chart).toBe(live);
  c.update({ data: ring(null).map(r => ({ ...r, a: r.feature === 'E' ? 1 : null })) });
  hover(el, 45, 55);
  expect(tipRows(el)).toEqual(['W · a: –']);
  c.update({ data: [{ a: 5 }] as never });
  hover(el, 50, 25);
  expect(tipRows(el)).toEqual(['a: 5']);
  c.update({ tooltip: false });
  hover(el, 50, 25);
  expect(tipRows(el)).toBeUndefined();
});

test('radarChart answers the tooltip with the value of the shape hit when two shapes share a label', () => {
  const el = host();
  const data = ['N', 'E', 'S', 'W'].map(name => ({ name, y1: name === 'N' ? 0.5 : 0, y2: 0 }));
  radarChart(el, { ...BOX, data, y: ['y2', d => d.y1 * 2], max: 1, legend: false });
  hover(el, 50, 25);
  expect(tipRows(el)).toEqual(['N · y2: 1']);
});

test('radarChart hides and pairs shapes that share a label, or are named like the grid, one by one', () => {
  const data = ['N', 'E', 'S', 'W'].map(name => ({ name, y1: name === 'N' ? 0.5 : 0, y2: 0 }));
  const props = { data, y: ['y2', (d: (typeof data)[0]) => d.y1 * 2], max: 1, colors: [RED, BLUE] } as const;
  const el = host();
  const onHiddenChange = vi.fn();
  radarChart(el, { ...props, width: 300, height: 300, onHiddenChange });
  expect(entriesOf(el).map(e => e.textContent)).toEqual(['y2', 'y2']);
  hideFirst(el);
  expect(onHiddenChange).toHaveBeenLastCalledWith(['y2']);
  expect([shows(el, RED), shows(el, BLUE)]).toEqual([false, true]);
  hideFirst(el);
  entriesOf(el)[1]!.click();
  expect(onHiddenChange).toHaveBeenLastCalledWith(['y2 (2)']);
  expect([shows(el, RED), shows(el, BLUE)]).toEqual([true, false]);

  const marksOf = (y: readonly (string | ((d: never) => number))[]) =>
    radarChart.spec({
      data: [{ name: 'N', y2: 1, 'y2 (2)': 2, 'radar-grid': 3 }],
      x: 'name',
      y: y as never,
    }).marks;
  const marks = marksOf(['y2', () => 1, 'y2', 'y2 (2)', 'radar-grid']);
  expect(new Set(marks.map(m => m.key)).size).toBe(6);
  expect(marks.map(m => m.group)).toEqual([undefined, 'y2', 'y2 (3)', 'y2 (4)', 'y2 (2)', 'radar-grid']);
  expect(marksOf([() => 1, 'y2']).map(m => m.group)).toEqual([undefined, 'y1', 'y2']);
});

test('types: radarChart checks field names and takes no axis props', () => {
  const rows = ratings();
  const columns = { name: ['a'], n: new Float64Array([1]) };
  expectTypeOf(radarChart.spec({ data: rows, x: 'feature', y: ['a', 'b'] })).toEqualTypeOf<Options>();
  const c = radarChart(host(), { data: rows, y: d => d.a });
  c.update({ x: 'feature', y: 'b' });
  radarChart.spec({ data: columns, x: 'name', y: ['n'] });
  radarChart.spec({ x: 'anything' });
  expect(radarChart.spec({ data: [] }).marks).toEqual([]);
  const later = radarChart(host(), {});
  later.update({ data: rows, y: 'a' });
  const wrong = () => {
    // @ts-expect-error not a field of the rows
    radarChart.spec({ data: rows, x: 'nope' });
    // @ts-expect-error a text field is not a shape
    radarChart.spec({ data: rows, y: ['a', 'feature'] });
    // @ts-expect-error not a column
    radarChart.spec({ data: columns, x: 'nope' });
    // @ts-expect-error a text column is not a shape
    radarChart.spec({ data: columns, y: 'name' });
    // @ts-expect-error a number array has no fields to name
    radarChart.spec({ data: [1, 2], y: 'value' });
    // @ts-expect-error pairs have no fields to name
    radarChart.spec({ data: [['a', 1]], x: 'x' });
    // @ts-expect-error not a field of the rows
    c.update({ x: 'nope' });
    // @ts-expect-error not a field of the rows
    later.update({ data: rows, x: 'nope' });
    // @ts-expect-error a radar has no label
    radarChart.spec({ data: rows, label: 'feature' });
    // @ts-expect-error a radar has no series field
    radarChart.spec({ data: rows, series: 'feature' });
    // @ts-expect-error there are no axes
    radarChart.spec({ data: rows, xAxis: {} });
    // @ts-expect-error there are no axes
    radarChart.spec({ data: rows, yAxis: {} });
    // @ts-expect-error there are no axes
    radarChart.spec({ data: rows, zoom: true });
    // @ts-expect-error there are no axes
    radarChart.spec({ data: rows, view: {} });
  };
  expect(wrong).toBeTypeOf('function');
  expectTypeOf<NonNullable<RadarProps<Rating[]>['fill']>>().toEqualTypeOf<number>();
});

type Load = { day: string; hour: string; requests: number };
const loads = (): Load[] => [
  { day: 'Sun', hour: '00', requests: 1 },
  { day: 'Sun', hour: '01', requests: 2 },
  { day: 'Sat', hour: '00', requests: 3 },
  { day: 'Sat', hour: '01', requests: 4 },
];
const gridOf = (o: Options) => {
  expect(o.marks).toHaveLength(1);
  const { type, label, options } = o.marks[0]!;
  const { values: v, columns, color } = options as { values: Col; columns: number; color?: ColorScale };
  const side = (a: Options['x']) => (a as BandAxis).categories;
  return { type, label, values: Array.from(v), columns, color, x: side(o.x), y: side(o.y) };
};

test('heatmapChart lays long rows on a row-major grid, text in order of first appearance, numbers and dates ascending', () => {
  const grid = { values: [1, 2, 3, 4], columns: 2, x: ['00', '01'], y: ['Sun', 'Sat'] };
  const rows = loads();
  const named = { x: 'hour', y: 'day' } as const;
  expect(gridOf(heatmapChart.spec({ data: rows, ...named }))).toMatchObject({
    type: 'heatmap',
    label: 'requests',
    ...grid,
  });
  const shuffled = [0, 3, 2, 1].map(i => rows[i]!);
  expect(gridOf(heatmapChart.spec({ data: shuffled, ...named }))).toMatchObject(grid);
  expect(gridOf(heatmapChart.spec({ data: rows.toReversed(), ...named }))).toMatchObject({
    values: [4, 3, 2, 1],
    x: ['01', '00'],
    y: ['Sat', 'Sun'],
  });
  expect(gridOf(heatmapChart.spec({ data: rows, x: 'day', y: 'hour' }))).toMatchObject({
    values: [1, 3, 2, 4],
    x: ['Sun', 'Sat'],
    y: ['00', '01'],
  });
  const dated = [
    { hour: 10, date: '2026-11-02', n: 4 },
    { hour: 9, date: '2026-11-01', n: 1 },
    { hour: 10, date: '2026-11-01', n: 2 },
    { hour: 9, date: '2026-11-02', n: 3 },
  ];
  for (const data of [dated, dated.toReversed()])
    expect(gridOf(heatmapChart.spec({ data, x: 'hour', y: 'date' }))).toMatchObject({
      values: [1, 2, 3, 4],
      x: ['9', '10'],
      y: ['2026-11-01', '2026-11-02'],
    });
});

test('heatmapChart leaves a missing cell NaN, keeps the last of a repeated one and drops a row without a place', () => {
  const data = [
    ...loads().slice(0, 3),
    { day: 'Sun', hour: '01', requests: 9 },
    { day: null, hour: '07', requests: 5 },
    { day: 'Fri', hour: null, requests: 5 },
  ];
  expect(gridOf(heatmapChart.spec({ data, x: 'hour', y: 'day' }))).toMatchObject({
    values: [1, 9, 3, NaN],
    x: ['00', '01'],
    y: ['Sun', 'Sat'],
  });
  const el = host();
  heatmapChart(el, { ...BOX, data: data.slice(4), x: 'hour', y: 'day' });
  expect(legendOf(el)).toBe('');
});

test('heatmapChart guesses x and y from text and dates and value from the number left', () => {
  const data = loads().map(({ day, hour, requests }) => ({ requests, day, hour }));
  expect(heatmapChart.spec({ data })).toMatchObject({ x: { label: 'day' }, y: { label: 'hour' } });
  expect(gridOf(heatmapChart.spec({ data })).label).toBe('requests');
  expect(heatmapChart.spec({ data, x: 'hour' })).toMatchObject({ x: { label: 'hour' }, y: { label: 'day' } });
  expect(heatmapChart.spec({ data, y: 'day' })).toMatchObject({ x: { label: 'hour' }, y: { label: 'day' } });
  const when = { n: [1], when: ['2026-11-01'], at: ['a'] };
  expect(heatmapChart.spec({ data: when })).toMatchObject({ x: { label: 'when' }, y: { label: 'at' } });
  const read = heatmapChart.spec({
    data,
    x: d => d.day.toUpperCase(),
    y: 'hour',
    value: d => d.requests * 2,
  });
  expect(read).toMatchObject({ x: { label: '' } });
  expect(gridOf(read)).toMatchObject({ label: 'value', values: [2, 6, 4, 8], x: ['SUN', 'SAT'] });
  const labelled = { xAxis: { label: 'Hour' }, yAxis: { label: '' } };
  expect(heatmapChart.spec({ data, ...labelled })).toMatchObject({ x: { label: 'Hour' }, y: { label: '' } });
});

test('heatmapChart errors name the chart, the fields and the props to pass', () => {
  const rows = loads();
  expect(() => heatmapChart.spec({ data: rows.map(r => ({ ...r, errors: 1 })) })).toThrow(
    /^heatmapChart: "requests", "errors" are all fields of numbers.*Pass value as one of them\.$/,
  );
  expect(() => heatmapChart.spec({ data: [{ a: 'x', b: 'y', c: '5' }] })).toThrow(
    /no field of numbers for value; "c" holds numbers as text/,
  );
  expect(() => heatmapChart.spec({ data: [{ n: 1 }] })).toThrow(/left for x\..*Pass x as/);
  expect(() => heatmapChart.spec({ data: [{ a: 'x', n: 1 }] })).toThrow(/left for y\..*Pass y as/);
  expect(() => heatmapChart.spec({ data: rows, x: 'nope' as 'day' })).toThrow(/no field "nope".*Pass x as/);
  expect(() => heatmapChart.spec({ data: rows, value: 'day' as 'requests' })).toThrow(
    /value "day" is text, not numbers/,
  );
  for (const data of [[1, 2], [['a', 1]]])
    expect(() => heatmapChart.spec({ data } as object)).toThrow(/Pass rows or columns with fields for x, y/);
  expect(() => heatmapChart.spec({ data: rows, label: 'day' } as object)).toThrow(
    'heatmapChart: use x, y and value, not label and value',
  );
  for (const zoomed of [true, false])
    expect(() => heatmapChart.spec({ data: rows, zoom: zoomed } as object)).toThrow(
      'heatmapChart: zoom does not apply',
    );
});

test('heatmapChart refuses a grid over ten million cells, with its dimensions, before laying it out', () => {
  expect([fits(10_000, 1000), fits(10_000, 1001), fits(1001, 10_000)]).toEqual([true, false, false]);
  const data = Array.from({ length: 10_000 }, (_, i) => ({ a: i, b: i % 1001, n: 1 }));
  expect(() => heatmapChart.spec({ data, x: 'a', y: 'b', value: 'n' })).toThrow(
    /^heatmapChart: a grid of 10,000 columns by 1,001 rows is over the limit of 10,000,000 cells\..*Pass x and y as/,
  );
});

test('heatmapChart names distinct times apart on both sides and in the tooltip', () => {
  const at = (ms: number) => new Date(Date.UTC(2026, 10, 22, 12) + ms);
  const data = [
    { x: at(1000), y: at(1250), n: 1 },
    { x: at(2000), y: at(1500), n: 2 },
  ];
  const x = ['2026-11-22 12:00:01', '2026-11-22 12:00:02'];
  const y = ['2026-11-22 12:00:01.250', '2026-11-22 12:00:01.500'];
  expect(gridOf(heatmapChart.spec({ data }))).toMatchObject({ x, y });
  const minutes = data.map((d, i) => ({ ...d, x: at(i * 6e4 + 1000) }));
  expect(gridOf(heatmapChart.spec({ data: minutes })).x).toEqual(['2026-11-22 12:00', '2026-11-22 12:01']);
  const el = host();
  heatmapChart(el, { ...BOX, data, legend: false });
  hover(el, 75, 25);
  expect(tipRows(el)).toEqual([`${x[1]} · ${y[1]} · n: 2`]);
});

test('heatmapChart with no data chooses nothing, throws nothing and installs no zoom, and later data draws', () => {
  for (const data of [undefined, null, []]) {
    const spec = (props: object) => heatmapChart.spec({ data, x: 'a', value: 'b', ...props } as object);
    expect(spec({}).marks).toEqual([]);
    expect(spec({ zoom: true }).use!.length).toBe(spec({}).use!.length);
  }
  const el = host();
  const c = heatmapChart(el, { ...BOX, legend: false, color: sequential({ stops: [RED, RED] }) });
  expect(shows(el, RED)).toBe(false);
  c.update({ data: loads() });
  expect(shows(el, RED)).toBe(true);
});

const legendOf = (el: HTMLElement) =>
  [...el.querySelectorAll('span')]
    .filter(s => s.style.backgroundImage.includes('linear-gradient'))
    .map(s => s.parentElement!.textContent)
    .join();

test('heatmapChart colours by the scale given and shows its strip unless legend is false', () => {
  const color = sequential({ stops: [RED, BLUE] });
  const props = { data: loads(), color };
  expect(gridOf(heatmapChart.spec(props)).color).toBe(color);
  expect(gridOf(heatmapChart.spec({ data: loads() })).color).toBeUndefined();
  const el = host();
  heatmapChart(el, { ...props, width: 300, height: 300, animate: false });
  expect([shows(el, RED), shows(el, BLUE)]).toEqual([true, true]);
  expect(legendOf(el)).toBe('requests 14');
  const bare = host();
  heatmapChart(bare, { ...props, width: 300, height: 300, legend: false });
  expect(legendOf(bare)).toBe('');
  const given = { ...SIZE, description: 'load', hidden: ['requests'] };
  expect(heatmapChart.spec({ ...props, ...given })).toMatchObject(given);
});

test('heatmapChart sends nothing for an identical update, with a scale made inline, and redraws what changed', () => {
  const data = { x: ['a', 'b'], y: ['p', 'p'], n: new Float64Array([1, 2]) };
  const props = (to = BLUE) => ({ data, color: sequential({ stops: [RED, to], domain: [0, 4] }), ...BOX });
  const el = host();
  const c = heatmapChart(el, props());
  const spy = vi.spyOn(c.chart, 'update');
  c.update(props());
  expect(spy).not.toHaveBeenCalled();
  const before = drawn(el);
  data.n[1] = 4;
  c.update({ dataVersion: 1 });
  const after = drawn(el);
  expect(after).not.toBe(before);
  c.update(props('#00ff00'));
  expect(keysOf(spy)).toEqual([['marks'], ['marks']]);
  expect(drawn(el)).not.toBe(after);
});

test('heatmapChart answers the tooltip with the cell and its value, also after new data', () => {
  const el = host();
  const c = heatmapChart(el, { ...BOX, data: loads(), x: 'hour', y: 'day', legend: false });
  const live = c.chart;
  hover(el, 75, 75);
  expect(tipRows(el)).toEqual(['01 · Sat · requests: 4']);
  c.update({ data: loads().map(r => ({ ...r, day: r.day === 'Sat' ? 'Fri' : r.day, requests: 1234.567 })) });
  hover(el, 75, 75);
  expect(tipRows(el)).toEqual(['01 · Fri · requests: 1,234.57']);
  expect(c.chart).toBe(live);
  c.update({ tooltip: false });
  hover(el, 75, 75);
  expect(tipRows(el)).toBeUndefined();
});

test('types: heatmapChart checks field names and takes axis titles only', () => {
  const rows = loads();
  const columns = { a: ['p'], b: ['q'], n: new Float64Array([1]) };
  expectTypeOf(
    heatmapChart.spec({ data: rows, x: 'hour', y: d => d.day, value: 'requests' }),
  ).toEqualTypeOf<Options>();
  const c = heatmapChart(host(), { data: rows, x: 'hour', y: 'day' });
  c.update({ x: 'day', y: 'hour' });
  heatmapChart.spec({ data: columns, x: 'a', y: 'b', value: 'n' });
  heatmapChart.spec({ x: 'anything' });
  heatmapChart.spec({ data: [], x: 'anything' });
  const later = heatmapChart(host(), {});
  later.update({ data: rows, x: 'hour' });
  const wrong = () => {
    // @ts-expect-error not a field of the rows
    heatmapChart.spec({ data: rows, x: 'nope' });
    // @ts-expect-error a text field is not a value
    heatmapChart.spec({ data: rows, value: 'day' });
    // @ts-expect-error not a column
    heatmapChart.spec({ data: columns, y: 'nope' });
    // @ts-expect-error a text column is not a value
    heatmapChart.spec({ data: columns, value: 'a' });
    // @ts-expect-error numbers have no cells
    heatmapChart.spec({ data: [1, 2] });
    // @ts-expect-error pairs have no cells
    heatmapChart.spec({ data: [['a', 1]] });
    // @ts-expect-error not a field of the rows
    c.update({ x: 'nope' });
    // @ts-expect-error not a field of the rows
    later.update({ data: rows, x: 'nope' });
    // @ts-expect-error a heatmap has no label
    heatmapChart.spec({ data: rows, label: 'day' });
    // @ts-expect-error a category axis takes a title only
    heatmapChart.spec({ data: rows, xAxis: { step: 1 } });
    // @ts-expect-error a category axis takes a title only
    heatmapChart.spec({ data: rows, yAxis: { format: String } });
    // @ts-expect-error a heatmap does not zoom
    heatmapChart.spec({ data: rows, zoom: true });
    // @ts-expect-error a heatmap does not zoom
    heatmapChart.spec({ data: rows, view: {} });
  };
  expect(wrong).toBeTypeOf('function');
  expectTypeOf<NonNullable<HeatmapProps<Load[]>['color']>>().toEqualTypeOf<ColorScale>();
});

const only = (o: Options) => {
  expect(o.marks).toHaveLength(1);
  return o.marks[0]!;
};
const barsOf = (o: Options) => {
  const { x1, x2, y2 } = only(o).options as { x1: Col; x2: Col; y2: Col };
  return { x1: Array.from(x1), x2: Array.from(x2), y2: Array.from(y2) };
};

test('histogramChart counts numbers, the sole number field or the field named into bins', () => {
  const numbers = [1, 2, 2, 3, 9, 5];
  const auto = bin(numbers);
  const rows = numbers.map(ms => ({ page: 'a', ms }));
  for (const spec of [
    histogramChart.spec({ data: numbers }),
    histogramChart.spec({ data: Float64Array.from(numbers) }),
    histogramChart.spec({ data: rows }),
    histogramChart.spec({ data: { ms: numbers, page: rows.map(r => r.page) } }),
    histogramChart.spec({ data: rows.map(r => ({ ...r, other: 1 })), x: 'ms' }),
    histogramChart.spec({ data: rows, x: d => d.ms }),
  ]) {
    expect(only(spec)).toMatchObject({ type: 'bar', label: 'count', options: { gap: 1 } });
    expect(barsOf(spec)).toEqual({ x1: [...auto.x1], x2: [...auto.x2], y2: [...auto.y2] });
  }
  expect(histogramChart.spec({ data: rows })).toMatchObject({
    x: { label: 'ms', domain: 'nice' },
    y: { label: 'count', domain: 'nice' },
  });
  expect(histogramChart.spec({ data: numbers })).toMatchObject({ x: { label: 'value' } });
  expect(histogramChart.spec({ data: rows, x: d => d.ms })).toMatchObject({ x: { label: '' } });
});

test('histogramChart takes bins as a count or as edges, up to a million of a count', () => {
  const data = [0, 1, 2, 10, null];
  expect(barsOf(histogramChart.spec({ data, bins: 2 }))).toEqual({ x1: [0, 5], x2: [5, 10], y2: [3, 1] });
  for (const bins of [[0, 1, 10], new Float64Array([0, 1, 10])])
    expect(barsOf(histogramChart.spec({ data, bins }))).toEqual({ x1: [0, 1], x2: [1, 10], y2: [1, 3] });
  expect(barsOf(histogramChart.spec({ data, bins: 1_000_000 })).y2).toHaveLength(1_000_000);
  expect(() => histogramChart.spec({ data, bins: 1_000_001 })).toThrow(
    'histogramChart: 1,000,001 bins are over the limit of 1,000,000',
  );
});

test('histogramChart passes the axis settings on and zooms', async () => {
  const format = (v: number) => `${v} ms`;
  const props = {
    data: [1, 2, 3],
    xAxis: { label: 'Load', step: 1, format },
    yAxis: { label: 'Pages', step: 2 },
  };
  expect(histogramChart.spec(props)).toMatchObject({
    x: { label: 'Load', step: 1, format },
    y: { label: 'Pages', step: 2 },
  });
  const el = host();
  const onViewChange = vi.fn();
  histogramChart(el, { ...BOX, data: [1, 2, 3], zoom: true, onViewChange });
  await zoomIn(el);
  expect(onViewChange).toHaveBeenCalled();
});

test('histogramChart errors name the chart, the fields and the prop to pass', () => {
  expect(() => histogramChart.spec({ data: [{ a: 1, b: 2 }] })).toThrow(
    /^histogramChart: "a", "b" are all fields of numbers, so x cannot be guessed\..*Pass x as one of them\.$/,
  );
  expect(() => histogramChart.spec({ data: [{ a: '5' }] })).toThrow(
    /no field of numbers for x; "a" holds numbers as text/,
  );
  expect(() => histogramChart.spec({ data: [{ a: 1 }], x: 'nope' as 'a' })).toThrow(/no field "nope"/);
  expect(() => histogramChart.spec({ data: [{ a: 'p' }], x: 'a' as never })).toThrow(
    /x "a" is text, not numbers/,
  );
  expect(() => histogramChart.spec({ data: [[1, 2]] } as object)).toThrow(/a list of pairs/);
  for (const k of ['y', 'label', 'value'])
    expect(() => histogramChart.spec({ data: [{ a: 1 }], [k]: 'a' })).toThrow(
      `histogramChart: use x for the values counted, not ${k}`,
    );
});

test('histogramChart sends nothing for an identical update, with edges made inline, and redraws what changed', () => {
  const data = new Float64Array([0.5, 1.5, 1.5]);
  const props = (to = 2) => ({ ...BOX, data, bins: [0, 1, to] });
  const el = host();
  const c = histogramChart(el, props());
  const spy = vi.spyOn(c.chart, 'update');
  c.update(props());
  expect(spy).not.toHaveBeenCalled();
  const before = drawn(el);
  c.update({ bins: [0, 0.2, 2] });
  expect(drawn(el)).not.toBe(before);
  c.update(props());
  expect(drawn(el)).toBe(before);
  data[1] = 0.5;
  data[2] = 0.5;
  c.update({ dataVersion: 1 });
  expect(drawn(el)).not.toBe(before);
});

test('histogramChart draws in the first colour and answers the tooltip with the bin, also after an update', () => {
  const el = host();
  const props = { ...BOX, data: [0, 1, 1, 1], bins: 2, colors: [RED, BLUE], legend: false };
  const c = histogramChart(el, props);
  const live = c.chart;
  expect([shows(el, RED), shows(el, BLUE)]).toEqual([true, false]);
  hover(el, 75, 75);
  expect(tipRows(el)).toEqual(['0.5 – 1 · count: 3']);
  c.update({ data: [0, 0.001, 0.001, 0.0015] });
  hover(el, 60, 90);
  expect(tipRows(el)).toEqual(['0.00075 – 0.0015 · count: 3']);
  c.update({ data: [0, 1.5e-22], bins: [0, 1e-22, 2e-22] });
  hover(el, 75, 75);
  expect(tipRows(el)).toEqual(['1e-22 – 2e-22 · count: 1']);
  c.update({ data: [0, 0.001, 0.001, 0.0015], bins: 2 });
  c.update({ xAxis: { format: v => `${v}s` }, yAxis: { format: v => `${v} rows` } });
  hover(el, 60, 90);
  expect(tipRows(el)).toEqual(['0.00075s – 0.0015s · count: 3 rows']);
  expect(c.chart).toBe(live);
  c.update({ tooltip: false });
  hover(el, 60, 90);
  expect(tipRows(el)).toBeUndefined();
});

const UNSORTED = [
  { day: '2024-01-03', a: 1, b: 10 },
  { day: '2024-01-01', a: 2, b: 20 },
  { day: '2024-01-02', a: 4, b: null },
];
const ysOf = (o: Options) => o.marks.map(m => Array.from(optionsOf(m).y));

test('cumulative: true draws each series as its running total in the x order drawn, on y and y2', () => {
  expect(ysOf(lineChart.spec({ data: UNSORTED, x: 'day', y: 'a', y2: 'b', cumulative: true }))).toEqual([
    [2, 6, 7],
    [20, 20, 30],
  ]);
  expect(ysOf(lineChart.spec({ data: UNSORTED, x: 'day', y: 'a', y2: 'b' }))).toEqual([
    [2, 4, 1],
    [20, Number.NaN, 10],
  ]);
  const stacked = areaChart.spec({ data: UNSORTED, x: 'day', y: ['a', 'b'], stack: true, cumulative: true });
  expect(ysOf(stacked)).toEqual([
    [2, 6, 7],
    [20, 20, 30],
  ]);
  expect(stacked.marks.map(m => areaOptions(m).stack)).toEqual(['stack', 'stack']);
  const sales = [
    { name: 'a', v: 1 },
    { name: 'b', v: 2 },
    { name: 'c', v: 3 },
  ];
  expect(ysOf(barChart.spec({ data: sales, cumulative: true }))).toEqual([[1, 3, 6]]);
  const combo = comboChart.spec({ data: UNSORTED, x: 'day', lines: 'a', bars: 'b', cumulative: true });
  const [bars, lines] = combo.marks;
  expect(Array.from(optionsOf(lines!).y)).toEqual([2, 6, 7]);
  // A bar keeps the row of its data, so the totals go back to the order of the rows.
  expect(Array.from(optionsOf(bars!).y)).toEqual([30, 20, 20]);
  expect(ysOf(comboChart.spec({ data: UNSORTED, x: 'day', y2Lines: 'a', cumulative: true }))).toEqual([
    [2, 6, 7],
  ]);
});

test('cumulative takes no errorBars, on lineChart and barChart', () => {
  for (const [chart, name] of [
    [lineChart, 'lineChart'],
    [barChart, 'barChart'],
  ] as const)
    expect(() =>
      chart.spec({ data: spans, x: 'dose', y: 'mean', errorBars: SPREAD, cumulative: true }),
    ).toThrow(
      new RegExp(`^${name}: errorBars do not apply to running totals. Leave out cumulative or errorBars.`),
    );
});

test('the running total is taken once per data change, not again for a zoom or a resize', async () => {
  const data = pair();
  const { el, c, seen } = builds_({ data, x: 'x', y: 'a', cumulative: true, zoom: true, ...BOX });
  const first = optionsOf(seen.at(-1)!.marks[0]!).y;
  expect(Array.from(first).slice(0, 4)).toEqual([0, 1, 3, 6]);
  await zoomIn(el);
  c.update({ width: 120 });
  expect(seen.length).toBeGreaterThan(1);
  expect(optionsOf(seen.at(-1)!.marks[0]!).y).toBe(first);
  data[1]!.a = 2;
  c.update({ dataVersion: 1 });
  const bumped = optionsOf(seen.at(-1)!.marks[0]!).y;
  expect(bumped).not.toBe(first);
  expect(Array.from(bumped).slice(0, 4)).toEqual([0, 2, 4, 7]);
  c.update({ data: pair(3) });
  expect(Array.from(optionsOf(seen.at(-1)!.marks[0]!).y)).toEqual([0, 1, 3]);
});

test("a cumulative tooltip gives the running total first and the row's own value second", () => {
  const el = host();
  const values = [1205, 35, 10];
  lineChart(el, { data: days(3, i => ({ v: values[i]! })), cumulative: true, ...BOX });
  for (const x of [45, 50, 60]) {
    hover(el, x, 50);
    expect(tipRows(el)).toEqual(['2024-01-02', 'v: 1,240 (+35)']);
  }
  const bars = host();
  barChart(bars, {
    data: [
      { name: 'a', value: 1 },
      { name: 'b', value: 2 },
      { name: 'c', value: 3 },
    ],
    cumulative: true,
    ...BOX,
    yAxis: { domain: [0, 6] },
  });
  hover(bars, 50, 90);
  expect(tipRows(bars)).toEqual(['b · value: 3 (+2)']);
  const plain = host();
  lineChart(plain, { data: days(3, i => ({ v: values[i]! })), ...BOX });
  hover(plain, 50, 50);
  expect(tipRows(plain)).toEqual(['2024-01-02', 'v: 35']);
  const long = host();
  lineChart(long, {
    data: [
      { x: 1, s: 'a', v: 1 },
      { x: 3, s: 'a', v: 1 },
      { x: 1, s: 'b', v: 1 },
      { x: 2, s: 'b', v: 2 },
      { x: 3, s: 'b', v: 3 },
    ],
    x: 'x',
    y: 'v',
    series: 's',
    cumulative: true,
    ...BOX,
  });
  hover(long, 55, 50);
  expect(tipRows(long)).toEqual(['2', 'a: 1.5', 'b: 3 (+2)']);
});

test('a cumulative chart gives each of two rows at one x its own change, in the table and on the keys', async () => {
  const el = host();
  const data = [
    { x: 1, v: 2 },
    { x: 1, v: 3 },
    { x: 2, v: 4 },
  ];
  lineChart(el, { ...A11Y_BOX, data, x: 'x', y: 'v', cumulative: true, table: true });
  viewData(el).click();
  expect(dataOf(el)).toMatchObject({
    body: [
      ['1', '2 (+2)'],
      ['1', '5 (+3)'],
      ['2', '9 (+4)'],
    ],
  });
  groupOf(el).focus();
  await keys('{Home}');
  expect(said(el)).toEqual(['1', 'v: 2 (+2)']);
  await keys('{Shift>}{ArrowRight}{/Shift}');
  expect(said(el)).toEqual(['1', 'v: 5 (+3)']);
});

test('a cumulative chart reads no change beside the running totals a page step passes over', async () => {
  const el = host();
  const data = Array.from({ length: 41 }, (_, x) => ({ x, v: x + 1 }));
  lineChart(el, { ...A11Y_BOX, data, x: 'x', y: 'v', cumulative: true });
  groupOf(el).focus();
  await keys('{Home}', '{PageUp}');
  expect(said(el)).toEqual(['4', 'v: 15 (+5)', 'v, passed over: 3 to 10']);
});

test('a cumulative wide chart snaps to the x column its series share without building a union', () => {
  const el = host();
  const sort = vi.spyOn(Float64Array.prototype, 'sort');
  lineChart(el, {
    data: [
      { x: 1, a: 1, b: 1 },
      { x: 3, a: 1, b: 3 },
    ],
    x: 'x',
    y: ['a', 'b'],
    cumulative: true,
    ...BOX,
  });
  expect(sort).not.toHaveBeenCalled();
  sort.mockRestore();
  hover(el, 40, 50);
  expect(tipRows(el)).toEqual(['1', 'a: 1 (+1)', 'b: 1 (+1)']);
});

test('turning cumulative on and off with update snaps the tooltip to rows and stops snapping it', () => {
  const el = host();
  const c = lineChart(el, { data: days(3, i => ({ v: [1205, 35, 10][i]! })), ...BOX });
  c.update({ cumulative: true });
  hover(el, 45, 50);
  expect(tipRows(el)).toEqual(['2024-01-02', 'v: 1,240 (+35)']);
  c.update({ cumulative: false });
  hover(el, 45, 50);
  expect(tipRows(el)).toEqual(['2024-01-01', 'v: 152']);
});

test("histogramChart cumulative: true holds the running count and 'share' the share of all values", () => {
  const data = [0, 0.5, 1, 1];
  expect(barsOf(histogramChart.spec({ data, bins: 2, cumulative: true })).y2).toEqual([1, 4]);
  expect(barsOf(histogramChart.spec({ data, bins: 2, cumulative: 'share' })).y2).toEqual([0.25, 1]);
  expect(barsOf(histogramChart.spec({ data, bins: 2 })).y2).toEqual([1, 3]);
  expect(histogramChart.spec({ data, cumulative: true })).toMatchObject({ y: { label: 'cumulative count' } });
  expect(histogramChart.spec({ data, cumulative: 'share' })).toMatchObject({
    y: { label: 'cumulative share' },
  });
  const labelled = histogramChart.spec({ data, cumulative: 'share', yAxis: { label: 'Pages' } });
  expect(labelled).toMatchObject({ y: { label: 'Pages' } });
  expect(barsOf(histogramChart.spec({ data: [Number.NaN], bins: 2, cumulative: 'share' })).y2).toEqual([
    0, 0,
  ]);

  const el = host();
  const c = histogramChart(el, { ...BOX, data, bins: 2, cumulative: true, yAxis: { domain: [0, 4] } });
  hover(el, 75, 75);
  expect(tipRows(el)).toEqual(['≤ 1 · count: 4, 100%']);
  hover(el, 25, 90);
  expect(tipRows(el)).toEqual(['< 0.5 · count: 1, 25%']);
  c.update({ cumulative: 'share', yAxis: { domain: [0, 1] } });
  hover(el, 25, 90);
  expect(tipRows(el)).toEqual(['< 0.5 · count: 1, 25%']);
});

test('a cumulative share reads the same with and without a locale where it rounds a tie', () => {
  for (const [part, all, text] of [
    [23, 160, '14.37%'],
    [29, 800, '3.62%'],
    [3, 4000, '0.08%'],
  ] as const) {
    const data = Array.from({ length: all }, (_, i) => +(i >= part));
    for (const locale of [undefined, 'en-US']) {
      const el = host();
      histogramChart(el, {
        ...BOX,
        data,
        bins: 2,
        cumulative: 'share',
        locale,
        yAxis: { domain: [0, part / all] },
      });
      hover(el, 25, 99);
      expect(tipRows(el), `${part} of ${all} in ${locale}`).toEqual([`< 0.5 · count: ${part}, ${text}`]);
    }
  }
});

type Trip = { day: string; minutes: number };
const trips = (): Trip[] => [
  { day: 'Tue', minutes: 10 },
  { day: 'Mon', minutes: 1 },
  { day: 'Tue', minutes: 20 },
  { day: 'Mon', minutes: 3 },
  { day: 'Tue', minutes: 30 },
];
const boxesOf = (o: Options) => {
  const { x, min, q1, median, q3, max } = only(o).options as Record<string, Col>;
  return {
    at: Array.from(x!),
    five: [min, q1, median, q3, max].map(c => Array.from(c!)),
    names: (o.x as BandAxis).categories,
  };
};
const fives = (...groups: number[][]) => Object.values(fiveNumbers(groups)).map(c => Array.from(c));

test('boxPlotChart draws one box with no text field, of numbers, or with x null', () => {
  const one = { at: [0], five: fives([1, 2, 3, 10]), names: [''] };
  const minutes = [1, 2, 3, 10];
  const rows = minutes.map((m, i) => ({ id: `r${i}`, minutes: m }));
  for (const spec of [
    boxPlotChart.spec({ data: minutes }),
    boxPlotChart.spec({ data: new Float32Array(minutes) }),
    boxPlotChart.spec({ data: minutes.map(m => ({ minutes: m })) }),
    boxPlotChart.spec({ data: { minutes } }),
    boxPlotChart.spec({ data: rows, x: null }),
  ])
    expect(boxesOf(spec)).toEqual(one);
  expect(boxPlotChart.spec({ data: rows, x: null })).toMatchObject({
    x: { label: '' },
    y: { label: 'minutes', domain: 'nice' },
  });
  expect(only(boxPlotChart.spec({ data: rows, x: null }))).toMatchObject({ type: 'box', label: 'minutes' });
});

test('boxPlotChart groups by the sole text field or the x named, in order of first appearance', () => {
  const rows = trips();
  const two = { at: [0, 1], five: fives([10, 20, 30], [1, 3]), names: ['Tue', 'Mon'] };
  for (const spec of [
    boxPlotChart.spec({ data: rows }),
    boxPlotChart.spec({ data: rows, x: 'day', y: 'minutes' }),
    boxPlotChart.spec({ data: rows, x: d => d.day, y: d => d.minutes }),
    boxPlotChart.spec({ data: { day: rows.map(r => r.day), minutes: rows.map(r => r.minutes) } }),
    boxPlotChart.spec({ data: rows.map(r => [r.day, r.minutes] as [string, number]) }),
  ])
    expect(boxesOf(spec)).toEqual(two);
  expect(boxPlotChart.spec({ data: rows })).toMatchObject({ x: { label: 'day' }, y: { label: 'minutes' } });
  expect(boxPlotChart.spec({ data: rows, x: d => d.day, y: d => d.minutes })).toMatchObject({
    x: { label: '' },
    y: { label: '' },
    marks: [{ label: 'y' }],
  });
  const numbered = rows.map(r => ({ hour: r.day === 'Tue' ? 9 : 8, minutes: r.minutes }));
  expect(boxesOf(boxPlotChart.spec({ data: numbered, x: 'hour' }))).toEqual({ ...two, names: ['9', '8'] });
  const dated = rows.map(r => ({ ...r, day: r.day === 'Tue' ? '2026-11-02' : '2026-11-01' }));
  expect(boxesOf(boxPlotChart.spec({ data: dated, x: 'day' })).names).toEqual(['2026-11-02', '2026-11-01']);
});

test('boxPlotChart drops a row without a group and leaves a group without values empty', () => {
  const data = [...trips(), { day: null, minutes: 99 }, { day: 'Wed', minutes: null }];
  const { five, names } = boxesOf(boxPlotChart.spec({ data }));
  expect(names).toEqual(['Tue', 'Mon', 'Wed']);
  expect(five).toEqual(fives([10, 20, 30], [1, 3], []));
});

test('boxPlotChart errors name the chart, the fields and the props to pass', () => {
  const rows = trips();
  const ids = rows.map((r, i) => ({ id: `r${i}`, minutes: r.minutes }));
  expect(() => boxPlotChart.spec({ data: ids })).toThrow(
    /^boxPlotChart: no value of "id" repeats.*Pass x as the field of groups, or x: null for one box\.$/,
  );
  expect(() =>
    boxPlotChart.spec({ data: [...ids, { id: null, minutes: 1 }, { id: null, minutes: 2 }] }),
  ).toThrow(/no value of "id" repeats/);
  expect(boxesOf(boxPlotChart.spec({ data: ids, x: 'id' })).names).toHaveLength(5);
  expect(() => boxPlotChart.spec({ data: rows.map(r => ({ ...r, town: 'A' })) })).toThrow(
    /^boxPlotChart: "day", "town" are all fields of text.*Pass x as one of them, or x: null for one box\.$/,
  );
  expect(() => boxPlotChart.spec({ data: rows.map(r => ({ ...r, km: 1 })) })).toThrow(
    /"minutes", "km" are all fields of numbers, so y cannot be guessed/,
  );
  expect(() => boxPlotChart.spec({ data: rows, y: 'day' as 'minutes' })).toThrow(
    /y "day" is text, not numbers/,
  );
  expect(() => boxPlotChart.spec({ data: rows, x: 'nope' as 'day' })).toThrow(/no field "nope".*Pass x as/);
  expect(() => boxPlotChart.spec({ data: rows, value: 'minutes' } as object)).toThrow(
    'boxPlotChart: use x and y, not label and value',
  );
  for (const zoomed of [true, false])
    expect(() => boxPlotChart.spec({ data: rows, zoom: zoomed } as object)).toThrow('boxPlotChart: zoom');
});

test('histogramChart and boxPlotChart with no data choose nothing and throw nothing, and later data draws', () => {
  for (const data of [undefined, null, []]) {
    expect(histogramChart.spec({ data, x: 'a', y: 'b', bins: 1e9 } as object).marks).toEqual([]);
    const spec = (props: object) => boxPlotChart.spec({ data, x: 'a', value: 'b', ...props } as object);
    expect(spec({}).marks).toEqual([]);
    expect(spec({ zoom: true }).use!.length).toBe(spec({}).use!.length);
  }
  const [bars, box] = [host(), host()];
  const h = histogramChart(bars, { ...BOX, colors: [RED] });
  const b = boxPlotChart(box, { ...BOX, colors: [RED] });
  expect([shows(bars, RED), shows(box, RED)]).toEqual([false, false]);
  h.update({ data: trips() });
  b.update({ data: trips() });
  expect([shows(bars, RED), shows(box, RED)]).toEqual([true, true]);
});

test('boxPlotChart takes axis settings and a fill, and sends nothing for an identical update', () => {
  const data = trips();
  const props = (from = 0.6) => ({
    ...BOX,
    data,
    fill: gradient(from, 0.05),
    yAxis: { step: 5, label: 'Min' },
  });
  expect(boxPlotChart.spec({ ...props(), xAxis: { label: 'Day' } })).toMatchObject({
    x: { label: 'Day' },
    y: { label: 'Min', step: 5 },
    marks: [{ options: { fill: gradient(0.6, 0.05) } }],
  });
  expect(only(boxPlotChart.spec({ data })).options).not.toHaveProperty('fill');
  const el = host();
  const c = boxPlotChart(el, props());
  const spy = vi.spyOn(c.chart, 'update');
  c.update(props());
  expect(spy).not.toHaveBeenCalled();
  const before = drawn(el);
  c.update(props(0.9));
  expect(keysOf(spy)).toEqual([['marks']]);
  expect(drawn(el)).not.toBe(before);
});

test('boxPlotChart draws in the first colour and answers the tooltip with the group and its five numbers', () => {
  const el = host();
  const c = boxPlotChart(el, {
    ...BOX,
    data: trips(),
    colors: [RED, BLUE],
    legend: false,
    yAxis: { domain: [0, 40] },
  });
  const live = c.chart;
  expect([shows(el, RED), shows(el, BLUE)]).toEqual([true, false]);
  hover(el, 25, 50);
  expect(tipRows(el)).toEqual(['Tue · minutes: min 10, q1 15, median 20, q3 25, max 30']);
  c.update({
    data: trips().map(r => ({ ...r, day: 'All' })),
    yAxis: { domain: [0, 40], format: v => `${v}m` },
  });
  hover(el, 50, 75);
  expect(tipRows(el)).toEqual(['All · minutes: min 1m, q1 3m, median 10m, q3 20m, max 30m']);
  c.update({ x: null });
  hover(el, 50, 75);
  expect(tipRows(el)).toEqual(['minutes: min 1m, q1 3m, median 10m, q3 20m, max 30m']);
  expect(c.chart).toBe(live);
});

test('types: histogramChart and boxPlotChart check field names and props', () => {
  const rows = trips();
  const columns = { day: ['p'], minutes: new Float64Array([1]) };
  expectTypeOf(
    histogramChart.spec({ data: rows, x: 'minutes', bins: 4, zoom: true }),
  ).toEqualTypeOf<Options>();
  histogramChart.spec({ data: columns, x: 'minutes', bins: new Float32Array(2) });
  histogramChart.spec({ x: 'anything' });
  boxPlotChart.spec({ data: rows, x: 'day', y: d => d.minutes, fill: RED });
  boxPlotChart.spec({ data: columns, x: null, y: 'minutes' });
  boxPlotChart.spec({ x: 'anything' });
  const later = histogramChart(host(), {});
  later.update({ data: rows, x: 'minutes' });
  const xAxis = { label: 'Minutes', step: 1, format: String, fit: 'all', domain: 'data' } as const;
  histogramChart.spec({ data: rows, x: 'minutes', xAxis, view: {}, onViewChange: () => {} });
  histogramChart.spec({ data: columns, xAxis });
  histogramChart.spec({ data: [1, 2], xAxis });
  histogramChart.spec({ xAxis });
  const wrong = () => {
    // @ts-expect-error the values are never dates
    histogramChart.spec({ data: rows, xAxis: { unit: 'day' } });
    // @ts-expect-error the values are never dates
    histogramChart.spec({ data: columns, xAxis: { every: 2 } });
    // @ts-expect-error the values are never dates
    histogramChart.spec({ data: [1, 2], xAxis: { utc: false } });
    // @ts-expect-error the values are never dates
    histogramChart.spec({ xAxis: { unit: 'day' } });
    // @ts-expect-error the values are never dates
    later.update({ xAxis: { utc: false } });
    // @ts-expect-error the values are never dates
    histogramChart.spec({ data: [1, 2], xAxis: { timeZone: 'Asia/Tokyo' } });
    // @ts-expect-error not a field of the rows
    histogramChart.spec({ data: rows, x: 'nope' });
    // @ts-expect-error a text field is not counted
    histogramChart.spec({ data: rows, x: 'day' });
    // @ts-expect-error a text column is not counted
    histogramChart.spec({ data: columns, x: 'day' });
    // @ts-expect-error numbers have no fields
    histogramChart.spec({ data: [1, 2], x: 'value' });
    // @ts-expect-error pairs are not one list of values
    histogramChart.spec({ data: [['a', 1]] });
    // @ts-expect-error a histogram has no y
    histogramChart.spec({ data: rows, y: 'minutes' });
    // @ts-expect-error not a field of the rows
    later.update({ data: rows, x: 'nope' });
    // @ts-expect-error not a field of the rows
    boxPlotChart.spec({ data: rows, x: 'nope' });
    // @ts-expect-error a text field is not a value
    boxPlotChart.spec({ data: rows, y: 'day' });
    // @ts-expect-error a text column is not a value
    boxPlotChart.spec({ data: columns, y: 'day' });
    // @ts-expect-error numbers have no fields
    boxPlotChart.spec({ data: [1, 2], x: null });
    // @ts-expect-error a category axis takes a title only
    boxPlotChart.spec({ data: rows, xAxis: { step: 1 } });
    // @ts-expect-error a box plot does not zoom
    boxPlotChart.spec({ data: rows, zoom: true });
    // @ts-expect-error a box plot does not zoom
    boxPlotChart.spec({ data: rows, view: {} });
  };
  expect(wrong).toBeTypeOf('function');
});

type Candle = { date: string; open: number; high: number; low: number; close: number };
const candles = (): Candle[] => [
  { date: '2026-11-03', open: 20, high: 90, low: 10, close: 70 },
  { date: '2026-11-06', open: 80, high: 85, low: 15, close: 30 },
  { date: '2026-11-05', open: 30, high: 60, low: 20, close: 50 },
];
const candlesOf = (o: Options) => {
  const m = only(o);
  expect(m.type).toBe('candlestick');
  const { x, open, high, low, close, width } = m.options as Record<
    'x' | 'open' | 'high' | 'low' | 'close',
    Col
  > & {
    width: number;
  };
  return { x: Array.from(x), prices: [open, high, low, close].map(c => Array.from(c)), width };
};
const WHOLE_DAY = 864e5;

test('candlestickChart matches the four prices by full name in any case, or takes the fields named', () => {
  const rows = candles();
  const prices = (['open', 'high', 'low', 'close'] as const).map(k => rows.map(r => r[k]));
  const x = rows.map(r => Date.parse(r.date));
  const expected = { x, prices, width: 0.6 * WHOLE_DAY };
  const [first, highest, lowest, last] = prices as [number[], number[], number[], number[]];
  for (const spec of [
    candlestickChart.spec({ data: rows }),
    candlestickChart.spec({
      data: rows.map(r => ({
        Close: r.close,
        volume: 5,
        LOW: r.low,
        High: r.high,
        OPEN: r.open,
        day: r.date,
      })),
    }),
    candlestickChart.spec({
      data: { date: x.map(t => new Date(t)), open: first, high: highest, low: lowest, close: last },
    }),
    candlestickChart.spec({
      data: rows.map(r => ({ o: r.open, h: r.high, l: r.low, c: r.close, t: r.date })),
      open: 'o',
      high: d => d.h,
      low: d => d.l,
      close: 'c',
      x: d => d.t,
    }),
    candlestickChart.spec({ data: rows.map(r => ({ ...r, Open: 1 })), open: 'open' }),
    candlestickChart.spec({ data: rows.map(r => ({ ...r, Open: null })), open: 'open' }),
  ])
    expect(candlesOf(spec)).toEqual(expected);
  const missing = candlestickChart.spec({ data: rows.map(r => ({ ...r, open: null })) });
  expect(candlesOf(missing).prices).toEqual([[NaN, NaN, NaN], highest, lowest, last]);
  expect(candlestickChart.spec({ data: rows })).toMatchObject({
    x: { label: 'date', utc: true },
    y: { label: '', domain: 'nice' },
    marks: [{ label: 'price' }],
  });
});

test('candlestickChart errors name the chart, the fields and the four props', () => {
  const rows = candles();
  const pass = 'Pass open, high, low and close as fields of numbers\\.$';
  expect(() =>
    candlestickChart.spec({
      data: rows.map(r => ({ t: r.date, o: r.open, h: r.high, l: r.low, c: r.close })),
    }),
  ).toThrow(
    new RegExp(`^candlestickChart: there is no field called open\\. The fields are t \\(time\\), o.*${pass}`),
  );
  expect(() =>
    candlestickChart.spec({ data: rows.map(({ date, open, high, close }) => ({ date, open, high, close })) }),
  ).toThrow(new RegExp(`there is no field called low\\..*${pass}`));
  expect(() => candlestickChart.spec({ data: rows.map(r => ({ ...r, CLOSE: 1 })) })).toThrow(
    new RegExp(`"close", "CLOSE" are all called close, so it cannot be guessed\\..*${pass}`),
  );
  expect(() => candlestickChart.spec({ data: rows.map(r => ({ ...r, open: 'x' })) })).toThrow(
    /open "open" is text, not numbers/,
  );
  expect(() => candlestickChart.spec({ data: rows.map(r => ({ ...r, OPEN: null })) })).toThrow(
    /"open", "OPEN" are all called open, so it cannot be guessed/,
  );
  expect(() => candlestickChart.spec({ data: rows.map(r => ({ ...r, open: {} })) })).toThrow(
    /"open" holds values that are not numbers, dates or text.*Pass open as another field/,
  );
  expect(() => candlestickChart.spec({ data: rows.map(r => ({ ...r, date: 1 })) })).toThrow(
    /no field of dates or text for x/,
  );
  expect(() => candlestickChart.spec({ data: rows, x: 'nope' as 'date' })).toThrow(/no field "nope"/);
  expect(() => candlestickChart.spec({ data: [[1, 2]] } as object)).toThrow(/has no candles/);
  for (const k of ['y', 'series', 'label', 'value'])
    expect(() => candlestickChart.spec({ data: rows, [k]: 'open' })).toThrow(
      `candlestickChart: use x, open, high, low and close, not ${k}`,
    );
});

test('candlestickChart prefers dates over text, gives each text row a category and takes a number x named', () => {
  const rows = candles().map(({ open, high, low, close }, i) => ({
    week: ['Mon', 'Tue', 'Mon'][i]!,
    n: i * 5,
    open,
    high,
    low,
    close,
  }));
  const spec = candlestickChart.spec({ data: rows });
  expect(candlesOf(spec)).toMatchObject({ x: [0, 1, 2], width: 0.6 });
  expect(spec.x).toMatchObject({ label: 'week', categories: ['Mon', 'Tue', 'Mon'] });
  const dated = candlestickChart.spec({ data: rows.map((r, i) => ({ ...r, at: candles()[i]!.date })) });
  expect(dated.x).toMatchObject({ label: 'at', utc: true });
  const numbered = candlestickChart.spec({ data: rows, x: 'n' });
  expect(candlesOf(numbered)).toMatchObject({ x: [0, 5, 10], width: 3 });
  expect(numbered.x).toMatchObject({ label: 'n', domain: 'nice' });
  const gap = candlestickChart.spec({ data: rows.map((r, i) => ({ ...r, week: i === 1 ? null : r.week })) });
  expect(candlesOf(gap)).toMatchObject({ x: [0, Number.NaN, 2], width: 0.6 });
  expect(gap.x).toMatchObject({ categories: ['Mon', '', 'Mon'] });
});

test('candlestickChart is 0.6 of the smallest gap wide, and a candle alone 0.6 of a day or a unit of axis', () => {
  const at = (...times: (string | null)[]) => times.map(date => ({ ...candles()[0]!, date }));
  const width = (...times: (string | null)[]) =>
    candlesOf(candlestickChart.spec({ data: at(...times) })).width;
  expect(width('2026-11-02T12:00', null, '2026-11-02T10:00', '2026-11-02T12:00', '2026-11-02T10:30')).toBe(
    0.6 * 18e5,
  );
  const t = Date.parse('2026-11-02');
  for (const times of [['2026-11-02'], ['2026-11-02', '2026-11-02', null]]) {
    expect(width(...times)).toBe(0.6 * WHOLE_DAY);
    expect(candlestickChart.spec({ data: at(...times) }).x).toMatchObject({
      domain: [t - WHOLE_DAY / 2, t + WHOLE_DAY / 2],
    });
  }
  expect(candlestickChart.spec({ data: at('2026-11-02'), xAxis: { domain: [0, t] } }).x).toMatchObject({
    domain: [0, t],
  });
  expect(candlestickChart.spec({ data: candles() }).x).toMatchObject({ domain: 'data' });
  const el = host();
  candlestickChart(el, { ...BOX, data: at('2026-11-02'), colors: [RED], yAxis: { domain: [0, 100] } });
  expect([10, 50, 90].map(x => pixel(el, x, 45)[0] === 255)).toEqual([false, true, false]);
  const numbered = (n: number, count = 1) => Array.from({ length: count }, () => ({ ...candles()[0]!, n }));
  for (const data of [numbered(5), numbered(5, 2)]) {
    const spec = candlestickChart.spec({ data, x: 'n' });
    expect(candlesOf(spec).width).toBe(0.6);
    expect(spec.x).toMatchObject({ domain: [4.5, 5.5] });
  }
  expect(candlestickChart.spec({ data: numbered(5), x: 'n', xAxis: { domain: [0, 10] } }).x).toMatchObject({
    domain: [0, 10],
  });
  const el2 = host();
  candlestickChart(el2, {
    ...BOX,
    data: numbered(5),
    x: 'n',
    colors: [RED],
    yAxis: { domain: [0, 100] },
  });
  expect([10, 50, 90].map(x => pixel(el2, x, 45)[0] === 255)).toEqual([false, true, false]);
  const text = candlestickChart.spec({ data: [{ ...candles()[0]!, date: 'Mon' }] });
  expect(candlesOf(text)).toMatchObject({ x: [0], width: 0.6 });
});

test('candlestickChart draws up and down in their colours, else in the first of colors', () => {
  const el = host();
  const c = candlestickChart(el, { ...BOX, data: candles(), up: RED, down: BLUE, legend: false });
  expect([shows(el, RED), shows(el, BLUE)]).toEqual([true, true]);
  c.update({ up: undefined, down: undefined, colors: ['#00ff00', RED] });
  expect([shows(el, '#00ff00'), shows(el, RED), shows(el, BLUE)]).toEqual([true, false, false]);
  const { options } = only(candlestickChart.spec({ data: candles() }));
  expect(options).not.toHaveProperty('up');
  expect(options).not.toHaveProperty('down');
  expect(options).toMatchObject({ color: palette[0] });
});

test('candlestickChart passes the axis settings on, reads local time with utc false, and zooms', async () => {
  const format = (v: number) => `$${v}`;
  const spec = candlestickChart.spec({
    data: candles(),
    xAxis: { label: 'Day', unit: 'day', every: 2, utc: false },
    yAxis: { label: 'Price', step: 20, format },
  });
  expect(spec).toMatchObject({
    x: { label: 'Day', unit: 'day', every: 2, utc: false },
    y: { label: 'Price', step: 20, format },
  });
  expect(candlesOf(spec).x[0]).toBe(new Date(2026, 10, 3).getTime());
  const weeks = candles().map((r, i) => ({ ...r, date: `week ${i}` }));
  for (const data of [candles(), weeks]) {
    const el = host();
    const onViewChange = vi.fn();
    candlestickChart(el, { ...BOX, data, zoom: true, onViewChange });
    await zoomIn(el);
    expect(onViewChange).toHaveBeenCalled();
  }
});

test('candlestickChart answers the tooltip with the date and the four prices, also after an update', () => {
  const el = host();
  const props = { ...BOX, data: candles(), yAxis: { domain: [0, 100] as [number, number] } };
  const c = candlestickChart(el, props);
  const live = c.chart;
  hover(el, 8, 50);
  expect(tipRows(el)).toEqual(['2026-11-03 · open 20, high 90, low 10, close 70']);
  c.update({ data: candles().map((r, i) => ({ ...r, date: `2026-11-03T10:0${i}`, close: 1234.567 })) });
  hover(el, 8, 50);
  expect(tipRows(el)).toEqual(['2026-11-03 10:00 · open 20, high 90, low 10, close 1,234.57']);
  const folded = candles().map((r, i) => ({ ...r, date: `2026-11-01T0${5 + i}:30Z` }));
  c.update({ data: folded, xAxis: { utc: false } });
  hover(el, 8, 50);
  expect(tipRows(el)).toEqual(['2026-11-01 01:30 UTC-04:00 · open 20, high 90, low 10, close 70']);
  c.update({ data: candles().map((r, i) => ({ ...r, date: `week ${i}` })) });
  c.update({ yAxis: { ...props.yAxis, format: v => `$${v}` } });
  hover(el, 50, 50);
  expect(tipRows(el)).toEqual(['week 1 · open $80, high $85, low $15, close $30']);
  expect(c.chart).toBe(live);
  c.update({ tooltip: false });
  hover(el, 50, 50);
  expect(tipRows(el)).toBeUndefined();
});

test('candlestickChart sends nothing for an identical update and redraws what changed', () => {
  const rows = candles();
  const data = {
    date: rows.map(r => r.date),
    open: rows.map(r => r.open),
    high: rows.map(r => r.high),
    low: rows.map(r => r.low),
    close: Float64Array.from(rows, r => r.close),
  };
  const props = () => ({ ...BOX, data, down: RED, xAxis: { label: 'Day' } });
  const el = host();
  const c = candlestickChart(el, props());
  const spy = vi.spyOn(c.chart, 'update');
  c.update(props());
  expect(spy).not.toHaveBeenCalled();
  const before = drawn(el);
  data.close[0] = 40;
  c.update({ dataVersion: 1 });
  expect(drawn(el)).not.toBe(before);
  c.update({ down: BLUE });
  expect(keysOf(spy)).toEqual([['marks'], ['marks']]);
});

test('candlestickChart keeps the categories of unchanged data', () => {
  const data = candles().map((r, i) => ({ ...r, date: `week ${i}` }));
  const c = candlestickChart(host(), { ...BOX, data, xAxis: { label: 'a' } });
  const spy = vi.spyOn(c.chart, 'update');
  for (const label of ['b', 'c']) c.update({ xAxis: { label } });
  expect(keysOf(spy)).toEqual([['x'], ['x']]);
  const [first, second] = spy.mock.calls.map(([o]) => (o.x as { categories?: string[] }).categories);
  expect(first).toEqual(['week 0', 'week 1', 'week 2'].slice(0, data.length));
  expect(second).toBe(first);
});

test('candlestickChart with no data chooses nothing and throws nothing, and later data draws', () => {
  for (const data of [undefined, null, []])
    expect(candlestickChart.spec({ data, x: 'a', open: 'b', y: 'c' } as object).marks).toEqual([]);
  const el = host();
  const c = candlestickChart(el, { ...BOX, colors: [RED] });
  expect(shows(el, RED)).toBe(false);
  c.update({ data: candles() });
  expect(shows(el, RED)).toBe(true);
});

test('types: candlestickChart checks field names and props', () => {
  const rows = candles();
  const columns = { day: ['p'], open: [1], high: [2], low: [0], close: new Float64Array([1]) };
  expectTypeOf(
    candlestickChart.spec({
      data: rows,
      x: 'date',
      open: 'open',
      high: d => d.high,
      up: RED,
      down: BLUE,
      zoom: true,
    }),
  ).toEqualTypeOf<Options>();
  candlestickChart.spec({ data: columns, x: 'day', close: 'close', xAxis: { unit: 'day' }, view: {} });
  candlestickChart.spec({ x: 'anything', open: 'anything' });
  candlestickChart.spec({ data: [], x: 'anything' });
  const later = candlestickChart(host(), {});
  later.update({ data: rows, x: 'date' });
  const wrong = () => {
    // @ts-expect-error not a field of the rows
    candlestickChart.spec({ data: rows, x: 'nope' });
    // @ts-expect-error a text field is not a price
    candlestickChart.spec({ data: rows, open: 'date' });
    // @ts-expect-error a text column is not a price
    candlestickChart.spec({ data: columns, high: 'day' });
    // @ts-expect-error not a column
    candlestickChart.spec({ data: columns, low: 'nope' });
    // @ts-expect-error numbers have no candles
    candlestickChart.spec({ data: [1, 2] });
    // @ts-expect-error pairs have no candles
    candlestickChart.spec({ data: [['a', 1]] });
    // @ts-expect-error a candlestick chart has no y
    candlestickChart.spec({ data: rows, y: 'close' });
    // @ts-expect-error not a field of the rows
    later.update({ data: rows, close: 'nope' });
  };
  expect(wrong).toBeTypeOf('function');
});

type Flow = { from: string; to: string; amount: number };
const flows = (): Flow[] => [
  { from: 'Salary', to: 'Budget', amount: 4200 },
  { from: 'Freelance', to: 'Budget', amount: 800 },
  { from: 'Budget', to: 'Home', amount: 3000 },
];
const linksOf = (o: Options) => {
  const m = only(o);
  expect(m.type).toBe('sankey');
  const { nodes, source, target, value, colors, ...rest } = m.options as {
    nodes: string[];
    source: Col;
    target: Col;
    value: Col;
    colors: string[];
  };
  return {
    links: { nodes, source: Array.from(source), target: Array.from(target), value: Array.from(value) },
    colors,
    rest,
  };
};

test('sankeyChart guesses source, target and value, or takes the fields named', () => {
  const rows = flows();
  const expected = {
    nodes: ['Salary', 'Budget', 'Freelance', 'Home'],
    source: [0, 2, 1],
    target: [1, 1, 3],
    value: [4200, 800, 3000],
  };
  const columns = {
    from: rows.map(r => r.from),
    to: rows.map(r => r.to),
    amount: Float64Array.from(rows, r => r.amount),
  };
  for (const spec of [
    sankeyChart.spec({ data: rows }),
    sankeyChart.spec({ data: columns }),
    sankeyChart.spec({
      data: rows.map(({ from, to, amount }) => ({ id: 7, to, from, amount })),
      source: 'from',
      value: 'amount',
    }),
    sankeyChart.spec({ data: rows, source: d => d.from, target: d => d.to, value: d => d.amount }),
  ])
    expect(linksOf(spec).links).toEqual(expected);
  const back = sankeyChart.spec({ data: rows.slice(0, 1), source: 'to' });
  expect(linksOf(back).links).toMatchObject({ nodes: ['Budget', 'Salary'], source: [0], target: [1] });
  const numbered = sankeyChart.spec({ data: [{ a: 1, b: 2, n: 5 }], source: 'a', target: 'b' });
  expect(linksOf(numbered).links.nodes).toEqual(['1', '2']);
  expect(sankeyChart.spec({ data: rows }).frame).toBe('blank');
  expect(linksOf(sankeyChart.spec({ data: rows })).colors).toEqual(palette.slice(0, 4));
  expect(linksOf(sankeyChart.spec({ data: rows, colors: [RED, BLUE] })).colors).toEqual([
    RED,
    BLUE,
    RED,
    BLUE,
  ]);
});

test('sankeyChart drops a link without an end and passes blend and text to the mark', () => {
  const rows = [{ from: null, to: 'Budget', amount: 1 }, ...flows(), { from: 'Home', to: '', amount: 2 }];
  expect(linksOf(sankeyChart.spec({ data: rows })).links).toEqual(
    linksOf(sankeyChart.spec({ data: flows() })).links,
  );
  const rest = (props: object) => linksOf(sankeyChart.spec({ data: flows(), ...props })).rest;
  expect(rest({})).toEqual({ key: 'sankey', label: 'amount' });
  expect(rest({ text: true, blend: true })).toEqual({ key: 'sankey', label: 'amount', blend: true });
  expect(rest({ text: false })).toEqual({ key: 'sankey', label: 'amount', text: false });
});

const NODES = { width: 300, height: 200, animate: false };
/** The node labels a sankey writes, top to bottom. */
const nodeTexts = (el: HTMLElement) =>
  [...el.querySelectorAll('div')]
    .filter(d => d.style.whiteSpace === 'nowrap' && d.style.textAlign === 'center')
    .map(d => d.textContent);

test("sankeyChart text writes each node's total in the locale, its share of the first column, or what a function returns", () => {
  const written = (props: object) =>
    (linksOf(sankeyChart.spec({ data: flows(), ...props })).rest as { text?: unknown }).text;
  expect(written({ text: 'value' })).toEqual(['4,200', '5,000', '800', '3,000']);
  expect(written({ text: 'value', locale: 'de-DE' })).toEqual(['4.200', '5.000', '800', '3.000']);
  expect(written({ text: 'share' })).toEqual(['84%', '100%', '16%', '60%']);
  expect(written({ text: 'share', locale: 'de-DE' })).toEqual(
    ['84', '100', '16', '60'].map(s => nb(`${s}_%`)),
  );
  const seen: unknown[] = [];
  expect(written({ text: (node: object) => (seen.push(node), 'n') })).toEqual(['n', 'n', 'n', 'n']);
  expect(seen).toEqual([
    { name: 'Salary', value: 4200, share: 0.84 },
    { name: 'Budget', value: 5000, share: 1 },
    { name: 'Freelance', value: 800, share: 0.16 },
    { name: 'Home', value: 3000, share: 0.6 },
  ]);
  expect(linksOf(sankeyChart.spec({ data: flows(), text: 'name' })).rest).toEqual({
    key: 'sankey',
    label: 'amount',
  });
  const el = host();
  sankeyChart(el, { ...NODES, data: flows(), text: 'share' });
  expect(nodeTexts(el).sort()).toEqual(['100%', '16%', '60%', '84%']);
  const names = host();
  sankeyChart(names, { ...NODES, data: flows(), text: 'name' });
  expect(nodeTexts(names).sort()).toEqual(['Budget', 'Freelance', 'Home', 'Salary']);
});

test('sankeyChart text: a total past the largest number, a first column of 0, and a tie rounded alike with and without a locale', () => {
  const written = (data: object[], props: object) =>
    (linksOf(sankeyChart.spec({ data, ...props })).rest as { text?: unknown }).text;
  const huge = [
    { from: 'A', to: 'B', n: 1e308 },
    { from: 'A', to: 'C', n: 1e308 },
  ];
  expect(written(huge, { text: 'share' })).toEqual(['100%', '50%', '50%']);
  expect((written(huge, { text: 'value' }) as string[])[0]).toBe('over 1.79e+308');
  const nothing = [{ from: 'A', to: 'B', n: 0 }];
  expect(written(nothing, { text: 'share' })).toEqual(['', '']);
  expect(written(nothing, { text: 'value' })).toEqual(['0', '0']);
  const shares: unknown[] = [];
  written(nothing, { text: ({ share }: { share?: number }) => (shares.push(share), '') });
  expect(shares).toEqual([undefined, undefined]);
  const el = host();
  sankeyChart(el, { ...NODES, data: nothing, text: 'share' });
  expect(nodeTexts(el)).toEqual([]);
  // A first column of 8 (1 + 3 + 4) gives A 12.5% and C 37.5%, both on the tie.
  const ties = [
    { from: 'A', to: 'X', n: 1 },
    { from: 'C', to: 'X', n: 3 },
    { from: 'D', to: 'X', n: 4 },
  ];
  expect(written(ties, { text: 'share' })).toEqual(['13%', '100%', '38%', '50%']);
  expect(written(ties, { text: 'share', locale: 'en-US' })).toEqual(written(ties, { text: 'share' }));
  // 3 and 5 over the largest, 5, would give 0.6 / 1.6, a hair under 0.375.
  const inexact = [
    { from: 'A', to: 'X', n: 3 },
    { from: 'C', to: 'X', n: 5 },
  ];
  expect(written(inexact, { text: 'share' })).toEqual(['38%', '100%', '63%']);
  expect(written(inexact, { text: 'share', locale: 'en-US' })).toEqual(['38%', '100%', '63%']);
});

test('sankeyChart text share is the exact ratio of the totals, past the largest number and below the smallest', () => {
  const shares = (data: object[]) => {
    const seen: unknown[] = [];
    sankeyChart.spec({ data, text: ({ share }: { share?: number }) => (seen.push(share), '') });
    return seen;
  };
  const written = (data: object[]) =>
    (linksOf(sankeyChart.spec({ data, text: 'share' })).rest as { text?: unknown }).text;
  const near = [
    { from: 'A', to: 'X', n: 3749999999999 },
    { from: 'C', to: 'X', n: 6250000000001 },
  ];
  expect(shares(near)).toEqual([0.3749999999999, 1, 0.6250000000001]);
  expect(written(near)).toEqual(['37%', '100%', '63%']);
  const apart = [
    { from: 'A', to: 'B', n: 1e-300 },
    { from: 'B', to: 'C', n: 1e300 },
  ];
  expect(shares(apart)).toEqual([1, Infinity, Infinity]);
  expect((written(apart) as string[])[0]).toBe('100%');
  const split = [
    { from: 'A', to: 'B', n: 1e308 },
    { from: 'B', to: 'C', n: 1e308 },
    { from: 'B', to: 'D', n: 1e308 },
  ];
  expect(shares(split)).toEqual([1, 2, 1, 1]);
  const tiny = [
    { from: 'A', to: 'B', n: 1e-320 },
    { from: 'B', to: 'C', n: 1e308 },
    { from: 'B', to: 'D', n: 1e308 },
  ];
  expect(shares(tiny)).toEqual([1, Infinity, Infinity, Infinity]);
  const over = [
    { from: 'A', to: 'C', n: 1.5e308 },
    { from: 'B', to: 'C', n: 1.5e308 },
  ];
  expect(shares(over)).toEqual([0.5, 1, 0.5]);
});

test('sankeyChart drops a node text too wide for the chart whole, as it drops a name', () => {
  const el = host();
  const long = 'w'.repeat(120);
  sankeyChart(el, { ...NODES, data: flows(), text: ({ name }) => (name === 'Salary' ? long : name) });
  expect(nodeTexts(el).sort()).toEqual(['Budget', 'Freelance', 'Home']);
});

test('sankeyChart refuses another string as text, at build and at update, and keeps its chart', () => {
  const message = `sankeyChart: text takes true, false, 'name', 'value', 'share' or a function, not "percent"`;
  expect(() => sankeyChart.spec({ data: flows(), text: 'percent' as 'share' })).toThrow(message);
  expect(() => sankeyChart.spec({ text: 'percent' as 'share' })).toThrow(message);
  const el = host();
  const c = sankeyChart(el, { ...NODES, data: flows(), text: 'value' });
  const before = nodeTexts(el);
  expect(() => c.update({ text: 'percent' as 'share' })).toThrow(message);
  expect(nodeTexts(el)).toEqual(before);
});

test('sankeyChart rewrites its values when the locale changes, and its text leaves the tooltip, live region and table as they were', async () => {
  const el = host();
  const c = sankeyChart(el, { ...NODES, data: flows(), text: 'value' });
  expect(nodeTexts(el).sort()).toEqual(['3,000', '4,200', '5,000', '800']);
  c.update({ locale: 'de-DE' });
  expect(nodeTexts(el).sort()).toEqual(['3.000', '4.200', '5.000', '800']);

  const read = async (text?: 'value' | 'share') => {
    const at = host();
    sankeyChart(at, { ...NODES, data: flows(), text, table: true });
    hover(at, 3, 100);
    const tip = tipRows(at);
    hover(at, -50, -50);
    viewData(at).click();
    const table = dataOf(at);
    groupOf(at).focus();
    await keys('{Home}');
    return [tip, table, said(at)];
  };
  const plain = await read();
  expect(plain[0]).toBeDefined();
  expect(await read('value')).toEqual(plain);
  expect(await read('share')).toEqual(plain);
});

test('toBlob draws the shares a sankeyChart writes on its nodes', async () => {
  const inked = async (text: 'share' | false) => {
    const el = host();
    const c = sankeyChart(el, { ...NODES, data: flows(), text, theme: 'light' });
    const png = await decode(await toBlob(c, { scale: 1 }));
    let dark = 0;
    // Right of the first column's nodes, where their labels start.
    for (let y = 0; y < 200; y++) for (let x = 20; x < 60; x++) if (png.at(x, y)[0]! < 128) dark++;
    return dark;
  };
  expect(await inked(false)).toBe(0);
  expect(await inked('share')).toBeGreaterThan(10);
});

const FUNNEL = [
  { from: 'Visit', to: 'Failed', n: 20 },
  { from: 'Visit', to: 'Paid', n: 50 },
  { from: 'Visit', to: 'Pending', n: 30 },
  { from: 'Paid', to: 'Done', n: 50 },
  { from: 'Pending', to: 'Later', n: 30 },
];
const TALL = { width: 300, height: 400, margin: ZERO, animate: false };
/** The node names of a sankey, each column top to bottom, columns left to right. */
const stackedIn = (el: HTMLElement) => {
  const placed = [...el.querySelectorAll('div')]
    .filter(d => d.style.whiteSpace === 'nowrap' && d.style.textAlign === 'center')
    .map(d => ({ text: d.textContent, box: d.getBoundingClientRect() }));
  const byColumn = new Map<number, typeof placed>();
  for (const p of placed) {
    const x = Math.round((p.box.left + p.box.right) / 2 / 100);
    byColumn.set(x, [...(byColumn.get(x) ?? []), p]);
  }
  return [...byColumn.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, c]) => c.sort((a, b) => a.box.top - b.box.top).map(p => p.text));
};

test('sankeyChart order puts the nodes it names at the top of their columns, in its order, and the rest below by their links', () => {
  const laid = (order?: unknown) => {
    const el = host();
    sankeyChart(el, { ...TALL, data: FUNNEL, order: order as string[] });
    return stackedIn(el);
  };
  const plain = laid();
  expect(plain).toEqual([['Visit'], ['Failed', 'Paid', 'Pending'], ['Done', 'Later']]);
  expect(laid(['Paid', 'Pending', 'Failed'])).toEqual([
    ['Visit'],
    ['Paid', 'Pending', 'Failed'],
    ['Done', 'Later'],
  ]);
  expect(laid(['Failed', 'Pending'])).toEqual([['Visit'], ['Failed', 'Pending', 'Paid'], ['Done', 'Later']]);
  expect(laid(['Later', 'Paid'])).toEqual([['Visit'], ['Paid', 'Failed', 'Pending'], ['Later', 'Done']]);
  expect(laid(['Paid', 'Failed', 'Paid'])).toEqual(laid(['Paid', 'Failed']));
  expect(laid(['Visit', 'Paid', 'Pending', 'Failed', 'Later', 'Done'])).toEqual([
    ['Visit'],
    ['Paid', 'Pending', 'Failed'],
    ['Later', 'Done'],
  ]);
  for (const nothing of [[], ['Nobody'], null]) expect(laid(nothing)).toEqual(plain);
  const rest = (props: object) => linksOf(sankeyChart.spec({ data: FUNNEL, ...props })).rest;
  expect(rest({ order: ['Paid'] })).toEqual({ key: 'sankey', label: 'n', order: ['Paid'] });
  expect(rest({ order: null })).toEqual({ key: 'sankey', label: 'n' });
});

test('sankeyChart order: links stack in the order of their far ends, and hover and colours by name go by node', () => {
  const el = host();
  sankeyChart(el, { ...TALL, data: FUNNEL, order: ['Paid', 'Pending', 'Failed'], colors: { Failed: RED } });
  const seen: string[] = [];
  for (let y = 1; y < 400; y += 2) {
    hover(el, 20, y);
    const link = tipRows(el)?.[0]?.split(':')[0];
    if (link && seen.at(-1) !== link) seen.push(link);
  }
  expect(seen).toEqual(['Visit → Paid', 'Visit → Pending', 'Visit → Failed']);
  hover(el, 150, 395);
  expect(tipRows(el)).toEqual(['Failed: 20']);
  const tint = (order?: string[]) =>
    linksOf(sankeyChart.spec({ data: FUNNEL, order, colors: { Failed: RED } })).colors;
  expect(tint(['Paid', 'Failed'])).toEqual(tint());
  expect(tint()[1]).toBe(RED);
  expect(shows(el, RED)).toBe(true);
});

test('sankeyChart refuses an order that is not a list of names, at build and at update, and keeps its chart', () => {
  const message = 'sankeyChart: order takes a list of node names';
  for (const order of ['Paid', [1], ['Paid', 2], { Paid: 0 }, Object.assign([], { 1: 'Paid' }), 0])
    expect(() => sankeyChart.spec({ data: FUNNEL, order: order as string[] })).toThrow(message);
  expect(() => sankeyChart.spec({ order: 'Paid' as unknown as string[] })).toThrow(message);
  const el = host();
  const c = sankeyChart(el, { ...TALL, data: FUNNEL, order: ['Paid'] });
  const before = stackedIn(el);
  expect(() => c.update({ order: 'Failed' as unknown as string[] })).toThrow(message);
  expect(stackedIn(el)).toEqual(before);
});

test('sankeyChart re-lays for a new order and sends nothing for an equal copy', () => {
  const el = host();
  const c = sankeyChart(el, { ...TALL, data: FUNNEL, order: ['Paid', 'Failed'] });
  const spy = vi.spyOn(c.chart, 'update');
  c.update({ order: ['Paid', 'Failed'] });
  expect(spy).not.toHaveBeenCalled();
  c.update({ order: ['Pending', 'Failed'] });
  expect(stackedIn(el)[1]).toEqual(['Pending', 'Failed', 'Paid']);
  c.update({ order: undefined });
  expect(stackedIn(el)[1]).toEqual(['Failed', 'Paid', 'Pending']);
  expect(keysOf(spy)).toEqual([['marks'], ['marks']]);
});

const SHOP = [
  { from: 'visit', to: 'other_pay', n: 20 },
  { from: 'visit', to: 'paid', n: 50 },
  { from: 'paid', to: 'other_ship', n: 10 },
  { from: 'paid', to: 'done', n: 40 },
];
const sankeyText = (o: Options) => linksOf(o) as ReturnType<typeof linksOf> & { rest: { text?: unknown } };
const SHOP_LABELS = {
  visit: 'Visit',
  other_pay: 'Other',
  paid: 'Paid',
  other_ship: 'Other',
  nobody: 'Nobody',
};
/** What a sankey's tooltip says, the pointer swept down each of its columns and between them. */
const tipsOf = (el: HTMLElement) => {
  const seen = new Set<string>();
  for (const x of [3, 50, 150, 250, 297])
    for (let y = 1; y < 400; y += 2) {
      hover(el, x, y);
      for (const row of tipRows(el) ?? []) seen.add(row);
    }
  return [...seen].sort();
};

test('sankeyChart labels writes a name per node id, and two ids of one label stay two nodes, coloured and ordered by id', () => {
  const spec = (props: object) => sankeyText(sankeyChart.spec({ data: SHOP, ...props }));
  const named = spec({ labels: SHOP_LABELS, colors: { other_pay: RED }, order: ['other_ship'] });
  expect(named.links.nodes).toEqual(['visit', 'other_pay', 'paid', 'other_ship', 'done']);
  expect(named.rest).toEqual({
    key: 'sankey',
    label: 'n',
    order: ['other_ship'],
    text: ['Visit', 'Other', 'Paid', 'Other', 'done'],
  });
  expect(named.colors).toEqual([palette[0], RED, palette[2], palette[3], palette[4]]);
  expect(spec({ labels: { paid: 'Paid' }, text: 'name' }).rest.text).toEqual([
    'visit',
    'other_pay',
    'Paid',
    'other_ship',
    'done',
  ]);
  for (const labels of [undefined, null])
    expect(spec({ labels }).rest).toEqual({ key: 'sankey', label: 'n' });
  expect(spec({ labels: SHOP_LABELS, text: false }).rest).toEqual({ key: 'sankey', label: 'n', text: false });
  expect(spec({ labels: SHOP_LABELS, text: 'value' }).rest.text).toEqual(spec({ text: 'value' }).rest.text);
  const seen: unknown[] = [];
  spec({ labels: SHOP_LABELS, text: (node: { name: string }) => (seen.push(node.name), node.name) });
  expect(seen).toEqual(['Visit', 'Other', 'Paid', 'Other', 'done']);

  const el = host();
  sankeyChart(el, { ...TALL, data: SHOP, labels: SHOP_LABELS, order: ['other_ship'] });
  expect(stackedIn(el)).toEqual([['Visit'], ['Other', 'Paid'], ['Other', 'done']]);
  const moved = host();
  sankeyChart(moved, { ...TALL, data: SHOP, labels: SHOP_LABELS, order: ['done'] });
  expect(stackedIn(moved)[2]).toEqual(['done', 'Other']);
  // An id an object would inherit a name from is still an id the labels leave out.
  const odd = sankeyText(sankeyChart.spec({ data: [{ a: 'constructor', b: 'toString', n: 1 }], labels: {} }));
  expect(odd.rest.text).toEqual(['constructor', 'toString']);
  const numbered = sankeyChart.spec({
    data: [{ a: 1, b: 2, n: 5 }],
    source: 'a',
    target: 'b',
    labels: { 2: '' },
  });
  expect(sankeyText(numbered).rest.text).toEqual(['1', '']);
  for (const labels of [
    Object.assign(Object.create(null) as object, { paid: 'Paid' }),
    Object.defineProperty({}, 'paid', { value: 'Paid' }),
  ])
    expect(spec({ labels }).rest.text).toEqual(['visit', 'other_pay', 'Paid', 'other_ship', 'done']);
});

test('sankeyChart lays out its marks again for new labels only when the mark writes names', () => {
  const memos = new Map<string, { deps: readonly unknown[]; value: unknown }>();
  let made = 0;
  const memo = <T>(name: string, deps: readonly unknown[], make: () => T): T => {
    const was = memos.get(name);
    if (was?.deps.length === deps.length && was.deps.every((d, i) => Object.is(d, deps[i])))
      return was.value as T;
    if (name === 'marks') made++;
    const value = make();
    memos.set(name, { deps, value });
    return value;
  };
  const data = source(SHOP) as Source<never>;
  const remakes = (text: unknown) => {
    memos.clear();
    made = 0;
    for (const labels of [{ visit: 'Visit' }, { visit: 'Start' }, undefined])
      sankeyBuild({ data: SHOP, text, labels } as never, { source: data, theme: light, memo });
    return made - 1;
  };
  for (const text of [false, 'value', 'share']) expect(remakes(text), String(text)).toBe(0);
  for (const text of [true, 'name', String]) expect(remakes(text), String(text)).toBe(2);
});

test('sankeyChart labels is what the tooltip of a node and a link, the live region and the table write', async () => {
  const read = async (labels?: Record<string, string>) => {
    const el = host();
    sankeyChart(el, { ...TALL, data: SHOP, labels, table: true });
    const tips = tipsOf(el);
    hover(el, -50, -50);
    viewData(el).click();
    const table = dataOf(el)!.body;
    groupOf(el).focus();
    await keys('{Home}');
    return { tips, table, said: said(el).join(' ') };
  };
  const ids = await read();
  expect(ids.tips).toContain('visit → other_pay: 20');
  const named = await read(SHOP_LABELS);
  expect(named.tips).toEqual(
    [
      'Visit: 70',
      'Other: 20',
      'Paid: 50',
      'Other: 10',
      'done: 40',
      'Visit → Other: 20',
      'Visit → Paid: 50',
      'Paid → Other: 10',
      'Paid → done: 40',
    ].sort(),
  );
  expect(named.table).toEqual([
    ['Visit', '70', '', ''],
    ['Other', '20', '', ''],
    ['Paid', '50', '', ''],
    ['Other', '10', '', ''],
    ['done', '40', '', ''],
    ['', '20', 'Visit', 'Other'],
    ['', '50', 'Visit', 'Paid'],
    ['', '10', 'Paid', 'Other'],
    ['', '40', 'Paid', 'done'],
  ]);
  expect(named.said).toContain('Visit: 70');
  expect(named.said).not.toContain('visit');
});

test('sankeyChart with text: false renames its open table for new labels, and sends nothing for an equal copy', () => {
  for (const text of [false, 'value', true] as const) {
    const el = host();
    const c = sankeyChart(el, { ...TALL, data: SHOP, text, table: true, labels: { visit: 'Visit' } });
    viewData(el).click();
    const spy = vi.spyOn(c.chart, 'update');
    const first = () => dataOf(el)!.body[0]![0];
    expect(first()).toBe('Visit');
    c.update({ labels: { visit: 'Visit' } });
    expect(spy).not.toHaveBeenCalled();
    c.update({ labels: { visit: 'Start' } });
    expect(first(), String(text)).toBe('Start');
    c.update({ labels: undefined });
    expect(first(), String(text)).toBe('visit');
    expect(keysOf(spy), String(text)).toEqual(text === true ? [['marks'], ['marks']] : []);
  }
});

test('sankeyChart refuses labels that are not an object of names, at build and at update, and keeps its chart', () => {
  const message = 'sankeyChart: labels takes an object of names by node id';
  for (const labels of [
    'Visit',
    ['Visit'],
    { visit: 1 },
    { visit: null },
    { visit: 'Visit', paid: 2 },
    Object.defineProperty({ visit: 'Visit' }, 'paid', { value: 7 }),
    new Map([['visit', 'Visit']]),
    new (class {
      visit = 'Visit';
    })(),
    0,
    true,
  ])
    for (const data of [SHOP, undefined])
      expect(() => sankeyChart.spec({ data, labels: labels as unknown as Record<string, string> })).toThrow(
        message,
      );
  const el = host();
  const c = sankeyChart(el, { ...TALL, data: SHOP, labels: { visit: 'Visit' } });
  const before = stackedIn(el);
  expect(() => c.update({ labels: ['Visit'] as unknown as Record<string, string> })).toThrow(message);
  expect(stackedIn(el)).toEqual(before);
});

test('sankeyChart errors name the chart, the fields and the props to pass', () => {
  const rows = flows();
  expect(() => sankeyChart.spec({ data: rows.map(({ from, amount }) => ({ from, amount })) })).toThrow(
    /^sankeyChart: there is no field of text left for target\. The fields are from \(text\), amount \(number\)\. Pass target as/,
  );
  expect(() => sankeyChart.spec({ data: rows.map(r => ({ ...r, rate: 1 })) })).toThrow(
    /"amount", "rate" are all fields of numbers, so value cannot be guessed/,
  );
  expect(() => sankeyChart.spec({ data: rows, target: 'nope' as 'to' })).toThrow(/no field "nope"/);
  expect(() => sankeyChart.spec({ data: [['a', 1]] } as object)).toThrow(/has no links/);
  for (const k of ['x', 'y', 'label', 'series'])
    expect(() => sankeyChart.spec({ data: rows, [k]: 'from' })).toThrow(
      `sankeyChart: use source, target and value, not ${k}`,
    );
  expect(() => sankeyChart.spec({ data: rows, zoom: true } as object)).toThrow(
    'sankeyChart: zoom does not apply, as there are no axes',
  );
  expect(() => sankeyChart.spec({ data: [{ from: 'a', to: 'a', n: 1 }] })).toThrow(
    /^sankeyChart: a links to itself/,
  );
  const circle = [
    { from: 'a', to: 'b', n: 1 },
    { from: 'b', to: 'a', n: 1 },
  ];
  expect(() => sankeyChart.spec({ data: circle })).toThrow(/^sankeyChart: the links go round in a circle/);
});

test('sankeyChart sends nothing for an identical update and redraws what changed', () => {
  const data = flows();
  const props = () => ({ ...BOX, data, text: false, colors: [RED, BLUE] });
  const el = host();
  const c = sankeyChart(el, props());
  const spy = vi.spyOn(c.chart, 'update');
  c.update(props());
  expect(spy).not.toHaveBeenCalled();
  const before = drawn(el);
  data[0]!.amount = 1;
  c.update({ dataVersion: 1 });
  expect(drawn(el)).not.toBe(before);
  c.update({ blend: true });
  expect(keysOf(spy)).toEqual([['marks'], ['marks']]);
});

test('sankeyChart answers the tooltip with a node and its flow, or a link, also after new data', () => {
  const el = host();
  const c = sankeyChart(el, { ...BOX, data: [{ a: 'In', b: 'Out', n: 1234.567 }], text: false });
  const live = c.chart;
  hover(el, 3, 50);
  expect(tipRows(el)).toEqual(['In: 1,234.57']);
  hover(el, 50, 50);
  expect(tipRows(el)).toEqual(['In → Out: 1,234.57']);
  c.update({
    data: [
      { a: 'New', b: 'Out', n: 5 },
      { a: 'New', b: 'Out', n: -2 },
      { a: 'Out', b: 'End', n: 7 },
    ],
  });
  hover(el, 50, 50);
  expect(tipRows(el)).toEqual(['Out: 7']);
  expect(c.chart).toBe(live);
  c.update({ tooltip: false });
  hover(el, 50, 50);
  expect(tipRows(el)).toBeUndefined();
});

test('hovering a sankeyChart link dims the links off its path and keeps the ones it feeds', () => {
  const el = host();
  sankeyChart(el, {
    width: 300,
    height: 120,
    animate: false,
    text: false,
    data: [
      { a: 'A', b: 'B', n: 1 },
      { a: 'A', b: 'C', n: 1 },
      { a: 'B', b: 'D', n: 1 },
      { a: 'C', b: 'E', n: 1 },
      { a: 'A', b: 'Z', n: 0 },
    ],
  });
  const found = new Map<string, [number, number][]>();
  for (let y = 2; y < 120; y += 3)
    for (let x = 2; x < 300; x += 3) {
      hover(el, x, y);
      const link = tipRows(el)?.[0]?.match(/^(. → .):/)?.[1];
      if (!link) continue;
      if (!found.has(link)) found.set(link, []);
      found.get(link)!.push([x, y]);
    }
  hover(el, -50, -50);
  expect([...found.keys()].sort()).toEqual(['A → B', 'A → C', 'B → D', 'C → E']);
  const middle = (link: string) => {
    const at = found.get(link)!;
    return at[Math.floor(at.length / 2)]!;
  };
  const alpha = (link: string) => pixel(el, ...middle(link))[3]!;
  const idle = { on: alpha('C → E'), off: [alpha('A → B'), alpha('B → D')] };
  expect(idle.on).toBeGreaterThan(0);
  hover(el, ...middle('A → C'));
  expect(alpha('C → E')).toBe(idle.on);
  expect(alpha('A → B')).toBeLessThan(idle.off[0]!);
  expect(alpha('B → D')).toBeLessThan(idle.off[1]!);
});

test('sankeyChart with no data chooses nothing and throws nothing, and later data draws', () => {
  for (const data of [undefined, null, []])
    expect(sankeyChart.spec({ data, source: 'a', x: 'b' } as object).marks).toEqual([]);
  const el = host();
  const c = sankeyChart(el, { ...BOX, colors: [RED], legend: false });
  expect(shows(el, RED)).toBe(false);
  c.update({ data: flows() });
  expect(shows(el, RED)).toBe(true);
});

const disk = (): Nested[] => [
  {
    name: 'Media',
    children: [
      { name: 'Photos', value: 60 },
      { name: 'Video', value: 20 },
    ],
  },
  { name: 'Code', value: 20 },
];
const treeOf = (o: Options) => {
  const m = only(o);
  const { nodes, parent, value, colors, ...rest } = m.options as {
    nodes: string[];
    parent: Col;
    value: Col;
    colors: string[];
  };
  return { type: m.type, nodes, parent: Array.from(parent), value: Array.from(value), colors, rest };
};
const TREES = [
  ['treemapChart', treemapChart, 'treemap', 'blank'],
  ['sunburstChart', sunburstChart, 'sunburst', 'polar'],
] as const;

for (const [name, chart, type, frame] of TREES) {
  test(`${name} takes one root or a list of roots, with a colour per branch`, () => {
    const spec = chart.spec({ data: disk() });
    expect(spec.frame).toBe(frame);
    expect(treeOf(spec)).toEqual({
      type,
      nodes: ['Media', 'Photos', 'Video', 'Code'],
      parent: [-1, 0, 0, -1],
      value: [0, 60, 20, 20],
      colors: palette.slice(0, 2),
      rest: { key: type },
    });
    const root = { name: 'Disk', children: [...disk(), { name: 'Rest', value: 1 }] };
    expect(treeOf(chart.spec({ data: root }))).toMatchObject({
      nodes: ['Disk', 'Media', 'Photos', 'Video', 'Code', 'Rest'],
      parent: [-1, 0, 1, 1, 0, 0],
      colors: palette.slice(0, 3),
    });
    expect(treeOf(chart.spec({ data: root, colors: [RED, BLUE] })).colors).toEqual([RED, BLUE, RED]);
    const same = { name: 'Same', value: 1 };
    expect(treeOf(chart.spec({ data: [same, same] as readonly Nested[] })).nodes).toEqual(['Same', 'Same']);
    const el = host();
    chart(el, { ...BOX, data: disk(), colors: [RED, BLUE], text: false });
    expect([shows(el, RED), shows(el, BLUE)]).toEqual([true, true]);
  });

  test(`${name} draws a lone node in the first colour`, () => {
    const solo = { name: 'Solo', value: 7 };
    for (const data of [solo, [{ ...solo, children: [] }]])
      for (const props of [{}, { shade: 1 }]) {
        const el = host();
        chart(el, { ...BOX, data, colors: [RED], text: false, ...props });
        expect(shows(el, RED)).toBe(true);
      }
    expect(treeOf(chart.spec({ data: solo })).colors).toEqual(palette.slice(0, 1));
  });

  test(`${name} passes shade and text to the mark`, () => {
    const rest = (props: object) => treeOf(chart.spec({ data: disk(), ...props })).rest;
    expect(rest({ shade: 0.3, text: true })).toEqual({ key: type, shade: 0.3 });
    expect(rest({ text: false })).toEqual({ key: type, text: false });
  });

  test(`${name} errors name the chart and the shape of the data`, () => {
    const shape = `${name}: data must be a root { name, value, children } or a list of roots`;
    const bad: unknown[] = [
      [1, 2],
      [['a', 1]],
      [null],
      { name: ['a'], value: [1] },
      [{ folder: 'a', size: 1 }],
      { name: 'a', children: [null] },
      { name: 'a', children: 5 },
    ];
    for (const data of bad) expect(() => chart.spec({ data } as object)).toThrow(shape);
    const loop: Nested = { name: 'Loop', children: [] };
    loop.children!.push(loop);
    expect(() => chart.spec({ data: loop })).toThrow(`${name}: Loop is among its own children`);
    for (const k of ['x', 'y', 'series', 'label', 'value', 'source', 'target'])
      expect(() => chart.spec({ data: disk(), [k]: 'name' })).toThrow(
        `${name}: ${k} does not apply, as data is a tree of { name, value, children }`,
      );
    expect(() => chart.spec({ data: disk(), xAxis: {} } as object)).toThrow(
      `${name}: xAxis does not apply, as there are no axes`,
    );
  });

  test(`${name} with no data draws an empty frame, and later data draws`, () => {
    for (const data of [undefined, null, [], {}])
      expect(chart.spec({ data, x: 'a' } as object).marks).toEqual([]);
    const el = host();
    const c = chart(el, { ...BOX, colors: [RED], legend: false });
    expect(shows(el, RED)).toBe(false);
    c.update({ data: disk() });
    expect(shows(el, RED)).toBe(true);
    c.update({ data: null });
    expect(shows(el, RED)).toBe(false);
  });

  test(`${name} sends nothing for an identical update and sees an in-place change after a dataVersion bump`, () => {
    for (const data of [disk(), { name: 'Disk', children: disk() }]) {
      const props = () => ({ ...BOX, data, text: false, colors: [RED, BLUE] });
      const el = host();
      const c = chart(el, props());
      const spy = vi.spyOn(c.chart, 'update');
      c.update(props());
      expect(spy).not.toHaveBeenCalled();
      const before = drawn(el);
      (Array.isArray(data) ? data[0]! : data.children[0]!).children![0]!.value = 1;
      c.update(props());
      expect(drawn(el)).toBe(before);
      c.update({ dataVersion: 1 });
      expect(drawn(el)).not.toBe(before);
      c.update({ shade: 0.3 });
      expect(keysOf(spy)).toEqual([['marks'], ['marks']]);
    }
  });

  test(`${name} answers the tooltip with the path to a node and its size, also after new data`, () => {
    const el = host();
    const c = chart(el, { ...BOX, data: { name: 'All', children: [{ name: 'One', value: 1234.567 }] } });
    const live = c.chart;
    hover(el, 85, 50);
    expect(tipRows(el)).toEqual(['All · One: 1,234.57']);
    c.update({ data: [{ name: 'Solo', value: 7, children: [] }] });
    hover(el, 60, 50);
    expect(tipRows(el)).toEqual(['Solo: 7']);
    expect(c.chart).toBe(live);
    c.update({ tooltip: false });
    hover(el, 60, 50);
    expect(tipRows(el)).toBeUndefined();
  });
}

test('sunburstChart gives a parent in the tooltip the sum of what is under it', () => {
  const el = host();
  const kids = [
    { name: 'a', value: 3 },
    { name: 'b', value: -5 },
    { name: 'c', value: 4, children: [{ name: 'd', value: 2 }] },
  ];
  sunburstChart(el, { ...BOX, data: { name: 'All', value: 100, children: kids } });
  hover(el, 50, 50);
  expect(tipRows(el)).toEqual(['All: 5']);
});

test('a total past the largest number says so in the tooltip of a parent and of a flow node', () => {
  const tree = host();
  const kids = [
    { name: 'a', value: 1e308 },
    { name: 'b', value: 1e308 },
  ];
  sunburstChart(tree, { ...BOX, data: { name: 'All', children: kids } });
  hover(tree, 50, 50);
  expect(tipRows(tree)).toEqual(['All: over 1.79e+308']);
  const flow = host();
  const data = kids.map(k => ({ from: k.name, to: 'Out', n: k.value }));
  sankeyChart(flow, { ...BOX, data, text: false });
  hover(flow, 97, 50);
  expect(tipRows(flow)).toEqual(['Out: over 1.79e+308']);
  const ru = host();
  sankeyChart(ru, { ...BOX, data, text: false, locale: 'ru-RU' });
  hover(ru, 97, 50);
  expect(tipRows(ru)).toEqual(['Out: over 1,79E308']);
  const ruTree = host();
  sunburstChart(ruTree, { ...BOX, data: { name: 'All', children: kids }, locale: 'ru-RU' });
  hover(ruTree, 50, 50);
  expect(tipRows(ruTree)).toEqual(['All: over 1,79E308']);
  const [later, laterTree] = [host(), host()];
  sankeyChart(later, { ...BOX, data, text: false }).update({ locale: 'ru-RU' });
  hover(later, 97, 50);
  expect(tipRows(later)).toEqual(['Out: over 1,79E308']);
  sunburstChart(laterTree, { ...BOX, data: { name: 'All', children: kids } }).update({ locale: 'ru-RU' });
  hover(laterTree, 50, 50);
  expect(tipRows(laterTree)).toEqual(['All: over 1,79E308']);
});

test('types: sankeyChart checks field names; the tree charts take a nested tree and no fields', () => {
  const rows = flows();
  const columns = { a: ['x'], b: ['y'], n: new Float64Array([1]) };
  expectTypeOf(
    sankeyChart.spec({ data: rows, source: 'from', target: d => d.to, value: 'amount', blend: true }),
  ).toEqualTypeOf<Options>();
  sankeyChart.spec({ data: columns, source: 'a', target: 'b', value: 'n', text: false });
  sankeyChart.spec({ source: 'anything' });
  sankeyChart.spec({ data: [], source: 'anything' });
  const later = sankeyChart(host(), {});
  later.update({ data: rows, source: 'from' });
  const inferred = { name: 'Disk', children: [{ name: 'a', value: 1 }, { name: 'b' }] };
  const root: Nested = inferred;
  for (const chart of [treemapChart, sunburstChart] as const) {
    expectTypeOf(chart.spec({ data: root, shade: 0.3, text: false })).toEqualTypeOf<Options>();
    chart.spec({ data: inferred });
    chart.spec({ data: [root] as readonly Nested[] });
    const c = chart(host(), {});
    c.update({ data: root, colors: [RED] });
    c.update({ data: [root], shade: 0.5 });
    const wrongTree = () => {
      // @ts-expect-error a node has a name
      chart.spec({ data: [{ folder: 'a', size: 1 }] });
      // @ts-expect-error numbers are not a tree
      chart.spec({ data: [1, 2] });
      // @ts-expect-error columns are not a tree
      chart.spec({ data: { name: ['a'], value: [1] } });
      // @ts-expect-error a tree has no fields to name
      chart.spec({ data: root, value: 'value' });
      // @ts-expect-error there are no axes
      chart.spec({ data: root, zoom: true });
      // @ts-expect-error a node has a name
      c.update({ data: [{ folder: 'a' }] });
    };
    expect(wrongTree).toBeTypeOf('function');
  }
  const wrong = () => {
    // @ts-expect-error not a field of the rows
    sankeyChart.spec({ data: rows, source: 'nope' });
    // @ts-expect-error a text field is not a value
    sankeyChart.spec({ data: rows, value: 'from' });
    // @ts-expect-error not a column
    sankeyChart.spec({ data: columns, target: 'nope' });
    // @ts-expect-error a text column is not a value
    sankeyChart.spec({ data: columns, value: 'a' });
    // @ts-expect-error numbers have no links
    sankeyChart.spec({ data: [1, 2] });
    // @ts-expect-error pairs have no links
    sankeyChart.spec({ data: [['a', 1]] });
    // @ts-expect-error a sankey has no x
    sankeyChart.spec({ data: rows, x: 'from' });
    // @ts-expect-error not a field of the rows
    later.update({ data: rows, target: 'nope' });
  };
  expect(wrong).toBeTypeOf('function');
});

const CLIMATE = [
  { month: 'Jan', temperature: 3, rain: 78 },
  { month: 'Feb', temperature: 4, rain: 61 },
  { month: 'Mar', temperature: 7, rain: 55 },
];
const MIXED = days(3, i => ({ a: i + 1, b: 2, c: 10 * (i + 1), d: 30 }));

test('comboChart draws the bars of rain on y2 under the line of temperature over a band x', () => {
  const spec = comboChart.spec({
    data: CLIMATE,
    lines: 'temperature',
    y2Bars: 'rain',
    y2Axis: { label: 'Rain (mm)' },
    colors: [RED, BLUE],
  });
  expect(spec.x).toMatchObject({ label: 'month', categories: ['Jan', 'Feb', 'Mar'] });
  expect([spec.y, spec.y2]).toEqual([
    { label: 'temperature', title: false, domain: 'nice' },
    { label: 'Rain (mm)', domain: 'nice' },
  ]);
  expect(spec.marks.map(m => [m.type, m.label, m.yAxis ?? 'y', m.color, numbers(barOptions(m).y)])).toEqual([
    ['bar', 'rain', 'y2', BLUE, [78, 61, 55]],
    ['line', 'temperature', 'y', RED, [3, 4, 7]],
  ]);
  expect(spec.marks.map(m => numbers(barOptions(m).x))).toEqual([
    [0, 1, 2],
    [0, 1, 2],
  ]);
  expect(spec.marks[0]!.options).not.toHaveProperty('width');
  expect(comboChart.spec({ data: CLIMATE, lines: 'temperature', y2Axis: {} })).not.toHaveProperty('y2');
});

test('lineChart and comboChart pass y2Axis align on to the second axis, and zero is at one height', () => {
  for (const axes of [{ y2Axis: { scale: 'log' } }, { yAxis: { scale: 'log' } }] as const)
    expect(() =>
      lineChart.spec({
        data: BOTH,
        y: 'sun',
        y2: 'rain',
        ...axes,
        y2Axis: { ...axes.y2Axis, align: 'zero' },
      }),
    ).toThrow(/^lineChart: y2Axis\.align 'zero' does not apply to a log (scale|y)$/);
  expect(lineChart.spec({ data: BOTH, y: 'sun', y2: 'rain', y2Axis: { align: 'zero' } }).y2).toMatchObject({
    align: 'zero',
  });
  expect(
    comboChart.spec({ data: CLIMATE, lines: 'temperature', y2Bars: 'rain', y2Axis: { align: 'zero' } }).y2,
  ).toMatchObject({
    align: 'zero',
  });
  const onLayout = vi.fn<(layout: Layout) => void>();
  lineChart(host(), {
    data: BOTH.map((r, i) => ({ ...r, sun: r.sun - 2, rain: r.rain + i })),
    y: 'sun',
    y2: 'rain',
    y2Axis: { align: 'zero' },
    ...BOX,
    onLayout,
  });
  const layout = onLayout.mock.lastCall![0];
  expect(layout.yPx!(0, 'y2')).toBeCloseTo(layout.yPx!(0));
});

test('comboChart takes all four props, one field or a list, with the bars first and colours in prop order', () => {
  const spec = comboChart.spec({
    data: MIXED,
    lines: 'a',
    bars: ['b'],
    y2Lines: d => d.c,
    y2Bars: 'd',
    colors: ['#000001', '#000002', '#000003', '#000004'],
  });
  expect(spec.marks.map(m => [m.type, m.label, m.yAxis ?? 'y', m.color])).toEqual([
    ['bar', 'b', 'y', '#000002'],
    ['bar', 'd', 'y2', '#000004'],
    ['line', 'a', 'y', '#000001'],
    ['line', 'y3', 'y2', '#000003'],
  ]);
  expect(spec.x).toMatchObject({ label: 'date', utc: true });
  expect(comboChart.spec({ data: { n: [1, 2], v: [3, 4] }, bars: 'v' }).x).toMatchObject({ label: 'n' });
  expect(comboChart.spec({ data: [{ n: 1, v: 2 }], y2Bars: 'v' }).x).toMatchObject({ label: 'n' });
  const indexed = comboChart.spec({ data: [{ v: 2 }, { v: 3 }], bars: 'v' });
  expect(indexed.x).toMatchObject({ label: '' });
  expect(numbers(barOptions(indexed.marks[0]!).x)).toEqual([0, 1]);
});

test('comboChart draws lines over bars, and bars of both axes side by side', () => {
  const el = host();
  comboChart(el, {
    data: [
      { name: 'p', bar: 3, other: 30, line: 2 },
      { name: 'q', bar: 3, other: 30, line: 2 },
    ],
    lines: 'line',
    bars: 'bar',
    y2Bars: 'other',
    ...BOX,
    legend: false,
    colors: [PURE, RED, BLUE],
    yAxis: { domain: [0, 4] },
    y2Axis: { domain: [0, 40] },
  });
  expect(near(pixel(el, 15, 90), [...rgb(RED), 255])).toBe(true);
  expect(near(pixel(el, 35, 90), [...rgb(BLUE), 255])).toBe(true);
  expect(pixel(el, 35, 50)[1]).toBeGreaterThan(150);
  expect(pixel(el, 35, 20)[3]).toBe(0);
});

test('comboChart bars on a number or time x take 0.6 of the smallest gap together, a lone one of a day or 1', () => {
  const widths = (o: Options) =>
    o.marks.filter(m => m.type === 'bar').map(m => (m.options as { width?: number }).width);
  const dates = ['2024-01-01', '2024-01-02', '2024-01-02', '2024-01-05'].map(date => ({ date, v: 1, w: 2 }));
  expect(widths(comboChart.spec({ data: dates, bars: ['v', 'w'] }))).toEqual([0.6 * DAY, 0.6 * DAY]);
  const unordered = comboChart.spec({ data: { n: [5, 1, 3], v: [50, 10, 30] }, x: 'n', bars: 'v' });
  expect(widths(unordered)[0]).toBeCloseTo(1.2);
  expect(numbers(barOptions(unordered.marks[0]!).y)).toEqual([50, 10, 30]);
  const lone = comboChart.spec({ data: dates.slice(0, 1), bars: 'v' });
  const start = Date.UTC(2024, 0, 1);
  expect(widths(lone)).toEqual([0.6 * DAY]);
  expect(lone.x).toMatchObject({ domain: [start - DAY / 2, start + DAY / 2] });
  expect(widths(comboChart.spec({ data: { n: [4], v: [1] }, x: 'n', bars: 'v' }))).toEqual([0.6]);
  expect(
    comboChart.spec({ data: { n: [4], v: [1] }, x: 'n', bars: 'v', xAxis: { domain: [0, 9] } }).x,
  ).toMatchObject({ domain: [0, 9] });
  expect(comboChart.spec({ data: { n: [4], v: [1] }, x: 'n', lines: 'v' }).x).toMatchObject({
    domain: 'nice',
  });

  const el = host();
  const props = {
    data: { n: [0, 10], v: [1, 1], w: [1, 1] },
    x: 'n',
    bars: ['v', 'w'],
    ...BOX,
    legend: false,
    colors: [RED, BLUE],
    xAxis: { domain: [-5, 15] as [number, number] },
    yAxis: { domain: [0, 1] as [number, number] },
  } as const;
  const c = comboChart(el, props);
  expect([8, 12, 22, 28, 38, 42].map(x => pixel(el, x, 55)[3] === 255)).toEqual([
    false,
    true,
    true,
    true,
    true,
    false,
  ]);
  expect(isRed(el, 20, 50)).toBe(true);
  expect(isRed(el, 30, 50)).toBe(false);
  c.update({ hidden: ['w'] });
  expect(isRed(el, 30, 50)).toBe(true);
});

test('comboChart stacks the bars of one axis and not its lines', () => {
  const spec = comboChart.spec({ data: MIXED, lines: 'a', bars: ['b', 'd'], y2Lines: 'c', stack: true });
  expect(spec.marks.map(m => [m.type, barOptions(m).stack, barOptions(m).dodge])).toEqual([
    ['bar', 'stack', undefined],
    ['bar', 'stack', undefined],
    ['line', undefined, undefined],
    ['line', undefined, undefined],
  ]);
  expect(() => comboChart.spec({ data: MIXED, lines: 'a', y2Bars: ['b', 'd'], stack: true })).not.toThrow();
  const both = { bars: 'b', y2Bars: 'd', stack: true } as const;
  expect(() => comboChart.spec({ data: MIXED, ...both })).toThrow(
    /^comboChart: stack does not apply to bars on both y and y2\. Leave out stack or y2Bars\.$/,
  );
  expect(() => comboChart.spec({ data: null, ...both })).not.toThrow();

  const el = host();
  comboChart(el, {
    data: MIXED,
    bars: ['a', 'b'],
    stack: true,
    ...BOX,
    legend: false,
    colors: [RED, BLUE],
    yAxis: { domain: [0, 10], format: v => `${v} mm` },
  });
  expect(tallShare(el, 50, RED)).toBeCloseTo(0.2, 1);
  expect(tallShare(el, 50, BLUE)).toBeCloseTo(0.2, 1);
  hover(el, 50, 90);
  expect(tipRows(el)).toEqual(['2024-01-02', 'a: 2 mm', 'b: 2 mm']);
});

test('comboChart errors name the four props, and nothing throws without data', () => {
  const bad = (props: object) => () => comboChart.spec({ data: MIXED, ...props } as never);
  for (const props of [{}, { lines: [], bars: [] }])
    expect(bad(props)).toThrow(
      /^comboChart: none of lines, bars, y2Lines and y2Bars is given\. The fields are date \(time\).*Pass at least one/,
    );
  expect(bad({ lines: 'a', y2Bars: ['b', 'a'] })).toThrow(
    /"a" is named in both lines and y2Bars.*Pass it in one/,
  );
  expect(bad({ bars: ['a', 'a'] })).toThrow(/"a" is named twice in bars.*Pass it once\.$/);
  expect(bad({ bars: 'date' })).toThrow(/^comboChart: bars "date" is time, not numbers/);
  expect(bad({ lines: 'a', y2Bars: 'nope' })).toThrow(/no field "nope".*Pass y2Bars as one of these fields/);
  expect(bad({ y2Lines: () => 'a' })).toThrow(/the accessor y2Lines is text/);
  for (const k of ['y', 'y2', 'series', 'errorBars'])
    expect(bad({ [k]: 'a' })).toThrow(`comboChart: use lines, bars, y2Lines and y2Bars, not ${k}`);
  expect(bad({ data: [1, 2], lines: 'value' })).toThrow(/^comboChart: a list of numbers or pairs/);
  expect(bad({ bars: 'a', yAxis: LOG })).toThrow(
    "comboChart: yAxis.scale 'log' does not apply, as bars start at zero, which it cannot show",
  );
  expect(bad({ lines: 'a', y2Bars: 'b', y2Axis: LOG })).toThrow(/^comboChart: y2Axis.scale 'log'/);
  const across = comboChart.spec({ data: GROWTH, x: 'week', lines: 'users', y2Bars: 'other', yAxis: LOG });
  expect(across.y).toMatchObject({ base: 10 });
  expect(numbers(optionsOf(across.marks[1]!).y)).toEqual([2, Number.NaN, 3]);
  for (const data of [null, undefined, []]) {
    expect(comboChart.spec({ data }).marks).toEqual([]);
    expect(comboChart.spec({ data, lines: 'a', y2Bars: ['b', 'b'] }).y2).toMatchObject({ domain: 'nice' });
    expect(comboChart.spec({ data, y: 'a' } as never).marks).toEqual([]);
  }
  comboChart(host(), { data: null, bars: 'a' });
});

test('comboChart tooltip gives every series at the nearest row in the format of its axis', () => {
  const formats = {
    yAxis: { domain: [0, 8] as [number, number], format: (v: number) => `${v} °C` },
    y2Axis: { domain: [0, 100] as [number, number], format: (v: number) => `${v} mm` },
  };
  const el = host();
  const c = comboChart(el, {
    data: CLIMATE,
    lines: 'temperature',
    y2Bars: 'rain',
    ...BOX,
    legend: false,
    ...formats,
  });
  for (const x of [38, 50, 60]) {
    hover(el, x, 60);
    expect(tipRows(el)).toEqual(['Feb', 'rain: 61 mm', 'temperature: 4 °C']);
  }
  c.update({ y2Axis: { ...formats.y2Axis, format: v => `${v / 10} cm` } });
  hover(el, 50, 60);
  expect(tipRows(el)).toEqual(['Feb', 'rain: 6.1 cm', 'temperature: 4 °C']);

  const timed = host();
  comboChart(timed, {
    data: MIXED.map(d => ({ ...d, b: d.a === 2 ? null : d.b })),
    lines: 'a',
    bars: 'b',
    ...BOX,
    legend: false,
  });
  for (const x of [35, 65]) {
    hover(timed, x, 50);
    expect(tipRows(timed)).toEqual(['2024-01-02', 'b: –', 'a: 2']);
  }
});

test('comboChart tooltip on the boundary of two categories gives the title and the values of one row', () => {
  const el = host();
  const data = [
    { name: 'p', a: 1, b: 10 },
    { name: 'q', a: 2, b: 20 },
  ];
  comboChart(el, { data, lines: 'a', bars: 'b', ...BOX, legend: false });
  const rows = [
    ['p', 'b: 10', 'a: 1'],
    ['q', 'b: 20', 'a: 2'],
  ];
  for (const x of [49, 50]) {
    hover(el, x, 60);
    expect(rows).toContainEqual(tipRows(el));
  }
  hover(el, 51, 60);
  expect(tipRows(el)).toEqual(rows[1]);
});

test('comboChart fits a window to its lines as drawn at the edges, as lineChart does', () => {
  const props = { data: { n: [0, 10, 20], v: [0, 1, 1000] }, x: 'n', ...BOX, legend: false } as const;
  const fit = { yAxis: { fit: 'window' } } as const;
  for (const x of [
    [9, 16],
    [-5, 4],
  ] as [number, number][]) {
    const [combo, plain] = [host(), host()];
    comboChart(combo, { ...props, ...fit, lines: 'v', view: { x } });
    lineChart(plain, { ...props, ...fit, y: 'v', view: { x } });
    expect(drawn(combo)).toBe(drawn(plain));
  }
});

test('comboChart bars of an unsorted x with gaps are clicked, selected and hovered by their row in the data', () => {
  const props = {
    data: { n: [null, 5, 1, null, 3], v: [1000, 50, 10, 1000, 30], w: [9, 5, 1, 9, 3] },
    x: 'n',
    bars: 'v',
    ...BOX,
    legend: false,
    xAxis: { domain: [0, 6] as [number, number] },
    yAxis: { domain: [0, 50] as [number, number] },
  } as const;
  for (const stack of [false, true]) {
    const el = host();
    const onClick = vi.fn();
    comboChart(el, { ...props, stack, lines: 'w', onClick });
    for (const [px, row] of [
      [83, 1],
      [17, 2],
      [50, 4],
    ] as const) {
      click(el, px, 95);
      expect(onClick.mock.lastCall![0]).toMatchObject({ row, x: props.data.n[row] });
      hover(el, px, 95);
      expect(tipRows(el)).toEqual([
        String(props.data.n[row]),
        `v: ${props.data.v[row]}`,
        `w: ${props.data.w[row]}`,
      ]);
    }
    const [plain, picked] = [host(), host()];
    comboChart(plain, { ...props, stack });
    comboChart(picked, { ...props, stack, dim: false, selected: [{ id: 'v', rows: [1] }] });
    const differs = (from: number) =>
      [...Array(33).keys()].some(i => !near(pixel(plain, from + i, 95), pixel(picked, from + i, 95)));
    expect([0, 33, 66].map(differs)).toEqual([false, false, true]);
  }
});

test('comboChart bars on a text x with a gap are clicked and selected by their row in the data', () => {
  const props = {
    data: { name: [null, 'p', 'q'], v: [1000, 50, 40] },
    x: 'name',
    bars: 'v',
    ...BOX,
    legend: false,
    yAxis: { domain: [0, 50] as [number, number] },
  } as const;
  for (const stack of [false, true]) {
    const onClick = vi.fn();
    const [el, picked] = [host(), host()];
    comboChart(el, { ...props, stack, onClick });
    for (const [px, row] of [
      [25, 1],
      [75, 2],
    ] as const) {
      click(el, px, 95);
      expect(onClick.mock.lastCall![0]).toMatchObject({ row });
    }
    comboChart(picked, { ...props, stack, dim: false, selected: [{ id: 'v', rows: [1] }] });
    const differs = (from: number) =>
      [...Array(50).keys()].some(i => !near(pixel(el, from + i, 95), pixel(picked, from + i, 95)));
    expect([0, 50].map(differs)).toEqual([true, false]);
  }
});

test('comboChart lists two or more series in the legend, and takes rules, zones and brush', () => {
  const box = { width: 300, height: 200 };
  const legendOf_ = (props: object) => {
    const el = host();
    comboChart(el, { data: CLIMATE, lines: 'temperature', y2Bars: 'rain', ...box, ...props });
    return entriesOf(el).map(e => e.textContent);
  };
  expect(legendOf_({})).toEqual(['rain', 'temperature']);
  expect(legendOf_({ legend: false })).toEqual([]);
  expect(legendOf_({ y2Bars: undefined })).toEqual([]);
  const spec = comboChart.spec({
    data: CLIMATE,
    lines: 'temperature',
    y2Bars: 'rain',
    rules: [{ x: 'Feb' }],
    zones: [{ x: ['Jan', 'Feb'] }],
  });
  expect(spec.marks.map(m => m.key)).toEqual(['zone:0', 'series:rain', 'series:temperature', 'rule:0']);
  expect(spec.marks[0]!.options).toMatchObject({ x1: -0.5, x2: 1.5 });
  const onBrush = vi.fn();
  const el = host();
  comboChart(el, { data: MIXED, bars: 'a', ...BOX, brush: true, onBrush });
  drag(el, [20, 50], [80, 50]);
  expect(onBrush).toHaveBeenCalledTimes(1);
});

test('comboChart identity: an equal copy sends nothing, and a field moved between the props moves', () => {
  for (const x of ['month', 'n']) {
    const data = CLIMATE.map((d, n) => ({ ...d, n }));
    type Row = (typeof data)[number];
    const props = (): ComboProps<Row[]> => ({
      data,
      x: x as 'n',
      lines: ['temperature'],
      y2Bars: ['rain'],
      y2Axis: { step: 20 },
      zones: [{ y: [1, 2] }],
    });
    const el = host();
    const c = comboChart(el, { ...BOX, ...props() });
    const update = vi.spyOn(c.chart, 'update');
    c.update(props());
    expect(update).not.toHaveBeenCalled();
    const fresh = (p: ComboProps<Row[]>) => {
      const one = host();
      comboChart(one, { ...BOX, ...props(), ...p });
      return drawn(one);
    };
    for (const p of [
      { lines: 'temperature', bars: 'rain', y2Bars: undefined },
      { lines: ['temperature', 'rain'], bars: undefined, y2Bars: undefined },
      { lines: 'temperature', bars: undefined, y2Bars: 'rain' },
    ] as ComboProps<Row[]>[]) {
      c.update(p);
      expect(drawn(el)).toBe(fresh(p));
    }
  }
});

test('types: comboChart takes number fields of rows and columns', () => {
  const cols = { t: [1], v: [1], w: [1], note: ['a'] };
  comboChart.spec({ data: cols, x: 't', lines: 'v', y2Bars: ['w'], y2Axis: { scale: 'linear' } });
  comboChart.spec({ data: CLIMATE, lines: [d => d.temperature], y2Bars: 'rain', stack: true });
  comboChart.spec({ lines: 'anything', y2Bars: ['other'] });
  const later = comboChart(host(), {});
  later.update({ data: CLIMATE, bars: 'rain' });
  const wrong = () => {
    // @ts-expect-error not a field of the rows
    comboChart.spec({ data: CLIMATE, lines: 'nope' });
    // @ts-expect-error a text field is not drawn
    comboChart.spec({ data: CLIMATE, bars: 'month' });
    // @ts-expect-error not a column of numbers
    comboChart.spec({ data: cols, y2Lines: ['w', 'note'] });
    // @ts-expect-error a field list holds fields of the rows
    comboChart.spec({ data: CLIMATE, y2Bars: ['rain', 'nope'] });
    // @ts-expect-error the fields are named by lines and bars
    comboChart.spec({ data: CLIMATE, y: 'rain' });
    // @ts-expect-error numbers have no fields to name
    comboChart.spec({ data: [1, 2], lines: 'value' });
    // @ts-expect-error not a field of the rows
    later.update({ data: CLIMATE, bars: 'nope' });
  };
  expect(wrong).toBeTypeOf('function');
});

test('an easy chart sees a changed variable once its theme is replaced by an equal one', () => {
  const el = host();
  el.style.setProperty('--c', '#00ff00');
  const theme = { ...light };
  const props = { ...BOX, data: BOTH, y: ['sun', 'rain'] as const, colors: ['var(--c)'], theme };
  const c = lineChart(el, props);
  const { chart } = c;
  const swatch = () => getComputedStyle(entriesOf(el)[0]!.firstElementChild!).backgroundColor;
  const update = vi.spyOn(chart, 'update');
  el.style.setProperty('--c', '#0000ff');
  c.update({ theme });
  expect(update).not.toHaveBeenCalled();
  expect(swatch()).toBe('rgb(0, 255, 0)');
  c.update({ theme: { ...theme } });
  expect(keysOf(update)).toEqual([['theme']]);
  expect(swatch()).toBe('rgb(0, 0, 255)');
  expect(c.chart).toBe(chart);
});

test('an inline theme of equal colours leaves an update of the data a data change', () => {
  const whys: string[] = [];
  const theme = () => ({ ...dark, grid: '#262626' });
  const grab: Feature = c => (c.onPaint((draw, why) => (whys.push(why), draw())), { destroy() {} });
  const m = mount(host(), { ...explicit(), theme: theme(), use: [grab] });
  const marks = explicit().marks;
  m.update({ theme: theme(), marks });
  m.update({ theme: theme() });
  m.update({ theme: theme(), marks: [line({ x: [0, 10], y: [0, 1], color: '#ff0000' })] });
  expect(whys.at(-1)).toBe('data');
  expect(whys).not.toContain('size');
});

test('lineChart and mount pass onLayout on, and a chart recreated for a changed feature reports its layout again', () => {
  const onLayout = vi.fn<(layout: Layout) => void>();
  const c = lineChart(host(), { data: pair(), y: 'a', ...BOX, onLayout });
  expect(onLayout).toHaveBeenCalledTimes(1);
  expect(onLayout.mock.calls[0]![0]).toMatchObject({ frame: 'axes', x: { domain: [0, 10] } });
  c.update({ zoom: true });
  expect(onLayout).toHaveBeenCalledTimes(2);
  expect(lineChart.spec({ data: pair(), y: 'a', onLayout })).toHaveProperty('onLayout', onLayout);

  const mounted = vi.fn<(layout: Layout) => void>();
  const m = mount(host(), { ...explicit(), onLayout: mounted });
  expect(mounted).toHaveBeenCalledTimes(1);
  m.update({ width: 300 });
  expect(mounted).toHaveBeenCalledTimes(2);
  expect(mounted.mock.lastCall![0].width).toBe(300);
});

test('a new inline onLayout on every update is not called for it, and the newest one is called for a new layout', () => {
  const fns = [vi.fn(), vi.fn(), vi.fn()];
  const c = lineChart(host(), { data: pair(), y: 'a', ...BOX, onLayout: fns[0] });
  for (const onLayout of fns.slice(1)) c.update({ onLayout });
  expect(fns.map(f => f.mock.calls.length)).toEqual([1, 0, 0]);
  c.update({ width: 333 });
  expect(fns.map(f => f.mock.calls.length)).toEqual([1, 0, 1]);
  c.update({ onLayout: undefined });
  c.update({ onLayout: fns[0] });
  expect(fns.map(f => f.mock.calls.length)).toEqual([2, 0, 1]);
});

test('an update made from onLayout applies on top of the update that reported it, recreated or not', () => {
  for (const partial of [{ width: 300 }, { zoom: true }]) {
    const el = host();
    const onLayout = vi.fn<(layout: Layout) => void>();
    const c = lineChart(el, { data: pair(), y: 'a', ...BOX, onLayout });
    onLayout.mockImplementationOnce(() => c.update({ height: 250 }));
    c.update(partial);
    expect(el.childElementCount).toBe(1);
    expect(onLayout.mock.lastCall![0]).toMatchObject({ height: 250 });
    const calls = onLayout.mock.calls.length;
    c.update({ height: 250 });
    expect(onLayout).toHaveBeenCalledTimes(calls);
    c.update({ height: 260 });
    expect(onLayout.mock.lastCall![0]).toMatchObject({ height: 260 });
  }
});

test('a chart recreated from onLayout during a zoom keeps the zoomed window', async () => {
  const el = host();
  const onLayout = vi.fn<(layout: Layout) => void>();
  const onViewChange = vi.fn<(v: { x: Span }) => void>();
  const c = lineChart(el, { data: pair(), y: 'a', ...BOX, zoom: true, onLayout, onViewChange });
  const was = c.chart;
  onLayout.mockClear();
  onLayout.mockImplementationOnce(() => c.update({ tooltip: false }));
  await zoomIn(el);
  expect(c.chart).not.toBe(was);
  expect(onViewChange).toHaveBeenCalledTimes(1);
  const [{ x }] = onViewChange.mock.lastCall!;
  expect(x[1] - x[0]).toBeLessThan(10);
  expect(onLayout).toHaveBeenCalledTimes(2);
  for (const [layout] of onLayout.mock.calls) expect(layout.x!.domain).toEqual(x);
});

test('a chart recreated in onViewChange reports only the layout of the new one', async () => {
  const el = host();
  const onLayout = vi.fn<(layout: Layout) => void>();
  const c = lineChart(el, { data: pair(), y: 'a', ...BOX, zoom: true, onLayout });
  c.update({ onViewChange: () => c.update({ tooltip: false, width: 300 }) });
  onLayout.mockClear();
  await zoomIn(el);
  expect(onLayout.mock.calls.map(([l]) => l.width)).toEqual([300]);
});

test('an onLayout that throws in an update leaves the chart updated and live', () => {
  const el = host();
  const onLayout = vi.fn<(layout: Layout) => void>();
  const c = lineChart(el, { data: pair(), y: 'a', ...BOX, onLayout });
  onLayout.mockImplementationOnce(boom);
  const was = c.chart;
  expect(() => c.update({ width: 300 })).toThrow('boom');
  expect(c.chart).toBe(was);
  expect(el.childElementCount).toBe(1);
  c.update({ width: 310 });
  expect(onLayout.mock.lastCall![0].width).toBe(310);
});

test('a failed update reports the layout of the chart that replaced it', () => {
  const onLayout = vi.fn<(layout: Layout) => void>();
  const m = mount(host(), { ...explicit(), onLayout });
  expect(() => m.update({ width: 300, marks: [throwing] })).toThrow('boom');
  expect(onLayout).toHaveBeenCalledTimes(2);
  expect(onLayout.mock.lastCall![0].width).toBe(200);
});

test('lineChart and mount pass onHover on, and a new inline one on every update is not called for it', () => {
  const el = host();
  const fns = [vi.fn(), vi.fn()];
  const c = lineChart(el, { data: pair(), y: 'a', ...BOX, onHover: fns[0] });
  hover(el, 60, 60);
  expect(fns[0]!.mock.calls).toEqual([[{ px: 60, py: 60, hit: null }]]);
  c.update({ onHover: fns[1] });
  expect(fns[1]).not.toHaveBeenCalled();
  hover(el, 61, 60);
  expect(fns.map(f => f.mock.calls.length)).toEqual([1, 1]);
  expect(lineChart.spec({ data: pair(), y: 'a', onHover: fns[0] })).toHaveProperty('onHover', fns[0]);

  const mounted = vi.fn();
  const box = host();
  mount(box, { ...explicit(), onHover: mounted });
  hover(box, 60, 60);
  expect(mounted).toHaveBeenCalledTimes(1);
});

const scattered = (props: Partial<ScatterChartProps<{ x: number; y: number }[]>> = {}) => {
  const el = host();
  const onHover = vi.fn<(hover: Hover | null) => void>();
  const data = [0, 5, 10].map(v => ({ x: v, y: v }));
  const onLayout = vi.fn<(layout: Layout) => void>();
  const c = scatterChart(el, { data, x: 'x', y: 'y', ...BOX, margin: ZERO, onHover, onLayout, ...props });
  const { width, height } = onLayout.mock.lastCall![0];
  hover(el, width / 2, height / 2);
  expect(onHover.mock.lastCall![0]).toMatchObject({ hit: { row: 1, px: width / 2 } });
  return { el, c, onHover, onLayout, data, width, height };
};

test('onHover does not report inline accessors or rows made anew with equal values', () => {
  const props = () => ({
    data: [0, 5, 10].map(v => ({ x: v, y: v })),
    x: (d: { x: number }) => d.x,
    y: (d: { y: number }) => d.y,
  });
  const { c, onHover } = scattered(props());
  onHover.mockClear();
  onHover.mockImplementation(() => onHover.mock.calls.length < 10 && c.update(props()));
  c.update(props());
  expect(onHover).not.toHaveBeenCalled();
});

test('onHover does not report views of equal columns made anew', () => {
  const el = host();
  const onHover = vi.fn<(hover: Hover | null) => void>();
  const v = Float64Array.of(0, 5, 10);
  const data = () => ({ x: v.subarray(0), y: v.subarray(0) });
  const c = scatterChart(el, { data: data(), x: 'x', y: 'y', ...BOX, margin: ZERO, onHover });
  onHover.mockImplementation(() => {
    if (onHover.mock.calls.length < 10) c.update({ data: data() });
  });
  hover(el, BOX.width / 2, BOX.height / 2);
  expect(onHover.mock.lastCall![0]!.hit).not.toBeNull();
  expect(onHover).toHaveBeenCalledTimes(1);
});

test('onHover reports a renamed slice of a pie, and not rows made anew with equal values', () => {
  const rows = (second = 'b') => [
    { name: 'a', n: 1 },
    { name: second, n: 1 },
  ];
  const el = host();
  const onHover = vi.fn<(hover: Hover | null) => void>();
  const c = pieChart(el, { data: rows(), value: 'n', label: 'name', ...BOX, legend: false, onHover });
  onHover.mockImplementation(() => {
    if (onHover.mock.calls.length < 10) c.update({ data: rows() });
  });
  hover(el, 70, 50);
  expect(onHover.mock.lastCall![0]!.hit).not.toBeNull();
  c.update({ data: rows() });
  expect(onHover).toHaveBeenCalledTimes(1);
  onHover.mockReset();
  c.update({ data: rows('c') });
  expect(onHover).toHaveBeenCalledTimes(1);
  expect(onHover.mock.lastCall![0]!.hit!.mark.entries).toMatchObject([{ label: 'a' }, { label: 'c' }]);
});

test('an update made from onHover applies on top of the update that reported it', () => {
  const { c, data, onHover, width, height } = scattered();
  onHover.mockImplementationOnce(() => c.update({ height: height + 20 }));
  c.update({ width: width + 10 });
  expect(onHover.mock.lastCall![0]!.hit).toMatchObject({ px: width / 2 + 5, py: height / 2 + 10 });
  const calls = onHover.mock.calls.length;
  c.update({ data, height: height + 20 });
  expect(onHover).toHaveBeenCalledTimes(calls);
});

test('onHover after an update comes after onLayout, keeps the newest hover when onLayout updates or throws, and stops with destroy', () => {
  const { c, onHover, onLayout, width } = scattered();
  const anchors = () => onHover.mock.calls.map(([h]) => h!.hit!.px);
  onHover.mockClear();
  onLayout.mockImplementationOnce(() => c.update({ width: width + 20 }));
  c.update({ width: width + 10 });
  expect(anchors()).toEqual([width / 2 + 10]);
  onHover.mockClear();
  onLayout.mockImplementationOnce(boom);
  expect(() => c.update({ width: width + 10 })).toThrow('boom');
  expect(anchors()).toEqual([width / 2 + 5]);
  onHover.mockClear();
  onLayout.mockImplementationOnce(() => c.destroy());
  c.update({ width });
  expect(onHover).not.toHaveBeenCalled();
});

test('the overlay is the same element with its children through a recreation, a failed one and the retry', () => {
  const el = host();
  const c = lineChart(el, { data: pair(), y: 'a', ...BOX });
  const { overlay } = c;
  expect(c.chart.overlay).toBe(overlay);
  const child = overlay.appendChild(document.createElement('b'));
  const kept = (was: typeof c.chart) => {
    expect(c.chart).not.toBe(was);
    expect(c.overlay).toBe(overlay);
    expect(c.chart.overlay).toBe(overlay);
    expect(overlay.parentNode).toBe(el.firstElementChild);
    expect([...overlay.childNodes]).toEqual([child]);
  };
  let was = c.chart;
  c.update({ tooltip: false });
  kept(was);
  was = c.chart;
  c.update({ tooltip: true });
  kept(was);
  was = c.chart;
  expect(() => c.update({ zoom: true, yAxis: { format: boom } })).toThrow('boom');
  kept(was);
  was = c.chart;
  c.update({ zoom: true, yAxis: {} });
  kept(was);
  c.destroy();
  expect(overlay.isConnected).toBe(false);
});

test('a press on an overlay child is held, and its click kept from the chart, when the chart is made again from it', () => {
  const el = host();
  const [onHover, onPointerChange, onClick] = [vi.fn(), vi.fn(), vi.fn()];
  const c = lineChart(el, { data: pair(), y: 'a', ...BOX, zoom: true, onHover, onPointerChange, onClick });
  const child = c.overlay.appendChild(document.createElement('b'));
  const send = (target: Element, type: string, buttons: number) => {
    const spot = { buttons, ...middleOf(el.firstElementChild!) };
    target.dispatchEvent(type === 'click' ? new MouseEvent(type, spot) : new PointerEvent(type, spot));
  };
  child.addEventListener('pointerdown', () => c.update({ zoom: false }), { once: true });
  const was = c.chart;
  send(child, 'pointerdown', 1);
  expect(c.chart).not.toBe(was);
  const root = el.firstElementChild!;
  for (const target of [child, root]) send(target, 'pointermove', 1);
  expect(onHover).not.toHaveBeenCalled();
  expect(onPointerChange).not.toHaveBeenCalled();
  expect(tipOf(el)()).toBe(false);
  for (const type of ['pointerup', 'click']) send(root, type, 0);
  expect(onClick).not.toHaveBeenCalled();
  expect(onHover).toHaveBeenCalledTimes(1);
  expect(onPointerChange).toHaveBeenCalledTimes(1);
  expect(tipOf(el)()).toBe(true);
  send(root, 'pointermove', 0);
  expect(onHover).toHaveBeenCalledTimes(1);
  send(root, 'pointerdown', 1);
  for (const type of ['pointerup', 'click']) send(root, type, 0);
  expect(onClick).toHaveBeenCalledTimes(1);
});

test('a release is listened for on the document only while a child of the overlay is pressed, by the live chart', () => {
  const docs = documentListeners();
  const el = host();
  const c = lineChart(el, { data: pair(), y: 'a', ...BOX, zoom: true });
  const child = c.overlay.appendChild(document.createElement('b'));
  const idle = docs.left().length;
  const send = (type: string, pointerId: number) =>
    child.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId }));
  expect(docs.left().some(([type]) => type === 'pointermove')).toBe(false);
  for (const id of [1, 2]) send('pointerdown', id);
  expect(docs.left()).toHaveLength(idle + 3);
  c.update({ zoom: false });
  expect(docs.left()).toHaveLength(idle + 3);
  send('pointerup', 1);
  expect(docs.left()).toHaveLength(idle + 3);
  send('pointerup', 2);
  expect(docs.left()).toHaveLength(idle);

  // The old chart's root is still on the event's path here.
  el.addEventListener('pointerdown', () => c.update({ zoom: true }), { once: true, capture: true });
  send('pointerdown', 1);
  expect(docs.left()).toHaveLength(idle + 3);
  send('pointerup', 1);
  expect(docs.left()).toHaveLength(idle);
  send('pointerdown', 1);
  c.destroy();
  expect(docs.left()).toEqual([]);
});

test('an overlay first read while no chart is live is the one of the next chart', () => {
  let fail = false;
  const c = create<TestProps>(host(), { data: pair(), y: ['a', 'b'] }, (p, ctx) => {
    const b = testBuild(p, ctx);
    return { ...b, use: () => (fail ? [boom] : b.use()) };
  });
  fail = true;
  expect(() => c.update({ zoom: true })).toThrow('boom');
  const { overlay } = c;
  expect(overlay.isConnected).toBe(false);
  fail = false;
  c.update({ zoom: true });
  expect(c.overlay).toBe(overlay);
  expect(c.chart.overlay).toBe(overlay);
  expect(overlay.isConnected).toBe(true);
});

test('mount keeps the overlay and its children through updates and its rollback', () => {
  const el = host();
  const m = mount(el, explicit());
  const { overlay } = m;
  const child = overlay.appendChild(document.createElement('b'));
  m.update({ width: 300, theme: dark });
  const was = m.chart;
  expect(() => m.update({ marks: [throwing] })).toThrow('boom');
  expect(m.chart).not.toBe(was);
  expect(m.overlay).toBe(overlay);
  expect(m.chart.overlay).toBe(overlay);
  expect(overlay.parentNode).toBe(el.firstElementChild);
  expect([...overlay.childNodes]).toEqual([child]);
});

test('a chart made again under a hover reports one null, also after a failure, and none with nothing hovered', () => {
  const { c, el, onHover, width, height } = scattered();
  const recreated = (change: () => void) => {
    onHover.mockClear();
    change();
    expect(onHover.mock.calls).toEqual([[null]]);
    onHover.mockClear();
  };
  recreated(() => c.update({ zoom: true }));
  c.update({ zoom: false });
  expect(onHover).not.toHaveBeenCalled();
  const again = () => hover(el, width / 2, height / 2);
  again();
  recreated(() => expect(() => c.update({ zoom: true, yAxis: { format: boom } })).toThrow('boom'));
  again();
  recreated(() => expect(() => c.update({ yAxis: { format: boom } })).toThrow('boom'));
  again();
  const next = vi.fn();
  c.update({ zoom: true, onHover: next });
  expect(next.mock.calls).toEqual([[null]]);
});

const EMPTY_KINDS = [
  ['lineChart', lineChart, { data: ramp(3) }],
  ['areaChart', areaChart, { data: ramp(3) }],
  ['barChart', barChart, { data: ramp(3) }],
  ['scatterChart', scatterChart, { data: ramp(3) }],
  ['comboChart', comboChart, { data: ramp(3), bars: 'a' }],
  ['pieChart', pieChart, { data: visits(), value: 'visits' }],
  ['funnelChart', funnelChart, { data: visits(), value: 'visits' }],
  ['radialBarChart', radialBarChart, { data: visits(), value: 'visits' }],
  ['radarChart', radarChart, { data: ratings(), x: 'feature', y: ['a', 'b'] }],
  ['heatmapChart', heatmapChart, { data: [{ d: 'a', h: 'b', v: 1 }], x: 'd', y: 'h', value: 'v' }],
  ['histogramChart', histogramChart, { data: [1, 2, 3] }],
  ['boxPlotChart', boxPlotChart, { data: [1, 2, 3] }],
  [
    'candlestickChart',
    candlestickChart,
    { data: [{ t: 0, o: 1, h: 2, l: 0, c: 1 }], x: 't', open: 'o', high: 'h', low: 'l', close: 'c' },
  ],
  ['sankeyChart', sankeyChart, { data: [{ source: 'a', target: 'b', value: 1 }] }],
  ['treemapChart', treemapChart, { data: disk() }],
  ['sunburstChart', sunburstChart, { data: disk() }],
] as const;
type Loose = (el: HTMLElement, props: object) => EasyChart<object>;
const emptyText = (el: HTMLElement, text = 'No data') =>
  [...el.querySelectorAll('div')].find(d => d.textContent === text && !d.children.length);

test.each(EMPTY_KINDS)(
  '%s writes empty in the middle of the frame while it has no data',
  (_, chart, given) => {
    for (const data of [undefined, null, []]) {
      const el = host();
      const c = (chart as unknown as Loose)(el, { ...BOX, empty: 'No data', data });
      const text = emptyText(el)!;
      expect(text.style.visibility).toBe('');
      const [box, frame] = [text.getBoundingClientRect(), el.getBoundingClientRect()];
      expect(box.left + box.width / 2 - frame.left).toBeCloseTo(50, 0);
      expect(box.top + box.height / 2 - frame.top).toBeCloseTo(50, 0);
      c.update(given);
      expect(emptyText(el)).toBeUndefined();
      c.update({ data });
      expect(emptyText(el)).toBeDefined();
      c.update({ empty: undefined });
      expect(emptyText(el)).toBeUndefined();
    }
    const spec = (chart as unknown as { spec: (p: object) => Options }).spec;
    expect(spec({ ...given, empty: 'No data' }).marks.some(m => m.type === 'empty')).toBe(false);
    expect(spec({ data: null }).marks.some(m => m.type === 'empty')).toBe(false);
  },
);

const BIG = 1234.5;
const ROWS = [
  { x: 1000.25, a: BIG, b: 2345.75 },
  { x: 2000.5, a: 2345.75, b: BIG },
];
const PARTS = {
  data: [
    { n: 'a', v: BIG },
    { n: 'b', v: 2345.75 },
  ],
  label: 'n',
  value: 'v',
};
const TREE = {
  name: 'root',
  children: [
    { name: 'a', value: BIG },
    { name: 'b', value: 2345.75 },
  ],
};
const LOCALE_KINDS = [
  ['lineChart', lineChart, { data: ROWS }],
  ['areaChart', areaChart, { data: ROWS }],
  ['barChart', barChart, { data: ROWS }],
  ['scatterChart', scatterChart, { data: ROWS }],
  ['comboChart', comboChart, { data: ROWS, bars: 'a' }],
  ['pieChart', pieChart, PARTS],
  ['funnelChart', funnelChart, PARTS],
  ['radialBarChart', radialBarChart, PARTS],
  [
    'radarChart',
    radarChart,
    {
      data: [
        { f: 'a', y: BIG },
        { f: 'b', y: 2345.75 },
        { f: 'c', y: 1000.25 },
      ],
      x: 'f',
      y: 'y',
    },
  ],
  [
    'heatmapChart',
    heatmapChart,
    {
      data: [
        { d: 'a', h: 'b', v: BIG },
        { d: 'b', h: 'b', v: 1234.75 },
      ],
      x: 'd',
      y: 'h',
      value: 'v',
    },
  ],
  ['histogramChart', histogramChart, { data: [1000.25, 1000.75, 1001.25] }],
  ['boxPlotChart', boxPlotChart, { data: [BIG, 2345.75, 1000.25] }],
  [
    'candlestickChart',
    candlestickChart,
    {
      data: [{ t: 1000.5, o: BIG, h: 2345.75, l: 1000.25, c: 1500.5 }],
      x: 't',
      open: 'o',
      high: 'h',
      low: 'l',
      close: 'c',
    },
  ],
  ['sankeyChart', sankeyChart, { data: [{ source: 'a', target: 'b', value: BIG }] }],
  ['treemapChart', treemapChart, { data: TREE }],
  ['sunburstChart', sunburstChart, { data: TREE }],
  ['mount', mount, { marks: [line({ x: [1000.25, 2000.5], y: [BIG, 2345.75], label: 'a', color: RED })] }],
] as const;
/** '_' for the no-break space ru-RU groups digits with. */
const nb = (s: string) => s.replaceAll('_', '\u00a0');
// The chart's text, then the tooltip's: recorded before locale existed, without the axis titles 0.9 dropped, and in ru-RU.
const LOCALE_TEXT: Record<string, [none: string[], ru: string[]]> = {
  lineChart: [
    ['10001500200015002000ab', '1,014.88 / a: 1,250.75 / b: 2,329.5'],
    ['1_0001_5002_0001_5002_000ab', '1_005,11 / a: 1_239,9 / b: 2_340,35'],
  ],
  areaChart: [
    ['10001500200005001000150020002500ab', '1,014.88 / a: 1,250.75 / b: 2,329.5'],
    ['1_0001_5002_00005001_0001_5002_0002_500ab', '1_005,11 / a: 1_239,9 / b: 2_340,35'],
  ],
  barChart: [
    ['1000.252000.505001000150020002500ab', '1000.25 · b: 2,345.75'],
    ['1000.252000.505001_0001_5002_0002_500ab', '1000.25 · b: 2_345,75'],
  ],
  scatterChart: [
    ['1000150020001200140016001800200022002400', 'a: 2,000.5, 2,345.75'],
    ['1_0001_5002_0001_2001_4001_6001_8002_0002_2002_400', 'a: 2_000,5, 2_345,75'],
  ],
  comboChart: [
    ['10001500200005001000150020002500', '1,000.25 / a: 1,234.5'],
    ['1_0001_5002_00005001_0001_5002_0002_500', '1_000,25 / a: 1_234,5'],
  ],
  pieChart: [
    ['ab66%34%', 'b: 2,345.75'],
    ['ab66_%34_%', 'b: 2_345,75'],
  ],
  funnelChart: [
    ['aba 100%b 190%', 'a: 1,234.5'],
    ['aba 100_%b 190_%', 'a: 1_234,5'],
  ],
  radialBarChart: [
    ['abab', 'a: 1,234.5'],
    ['abab', 'a: 1_234,5'],
  ],
  radarChart: [
    ['abc25001000', 'a · y: 1,234.5'],
    ['abc2_5001_000', 'a · y: 1_234,5'],
  ],
  heatmapChart: [
    ['abbv 1234.51234.8', 'a · b · v: 1,234.5'],
    ['abbv 1_234,51_234,8', 'a · b · v: 1_234,5'],
  ],
  histogramChart: [
    ['1000.5100100.20.40.60.81', '1,000.25 – 1,000.58 · count: 1'],
    ['1_000,51_00100,20,40,60,81', '1_000,25 – 1_000,58 · count: 1'],
  ],
  boxPlotChart: [
    ['100015002000', 'value: min 1,000.25, q1 1,117.38, median 1,234.5, q3 1,790.13, max 2,345.75'],
    ['1_0001_5002_000', 'value: min 1_000,25, q1 1_117,38, median 1_234,5, q3 1_790,13, max 2_345,75'],
  ],
  candlestickChart: [
    ['10001000.51001100015002000', '1000.5 · open 1,234.5, high 2,345.75, low 1,000.25, close 1,500.5'],
    ['1_0001_000,51_0011_0001_5002_000', '1000.5 · open 1_234,5, high 2_345,75, low 1_000,25, close 1_500,5'],
  ],
  sankeyChart: [
    ['ab', 'a: 1,234.5'],
    ['ab', 'a: 1_234,5'],
  ],
  treemapChart: [
    ['ba', 'root · b: 2,345.75'],
    ['ba', 'root · b: 2_345,75'],
  ],
  sunburstChart: [
    ['rootba', 'root · b: 2,345.75'],
    ['rootba', 'root · b: 2_345,75'],
  ],
  mount: [
    ['1000150020001200140016001800200022002400', ''],
    ['1_0001_5002_0001_2001_4001_6001_8002_0002_2002_400', ''],
  ],
};
/** The chart's text, then the tooltip's at the first point, scanning the chart in rows, where one shows. */
const textsOf = (el: HTMLElement) => {
  const all = [...el.firstElementChild!.children]
    .filter(c => (c as HTMLElement).style.zIndex !== '100' && c.getAttribute('role') !== 'group')
    .map(c => c.textContent)
    .join('');
  for (let y = 5; y < 200; y += 5)
    for (let x = 5; x < 300; x += 5) {
      hover(el, x, y);
      const rows = tipRows(el);
      if (!rows) return [all, ''];
      if (tipOf(el)()) return [all, rows.join(' / ')];
    }
  return [all, ''];
};

test.each(LOCALE_KINDS)(
  '%s with no locale writes every number as before it had one',
  (name, chart, props) => {
    const el = host();
    (chart as unknown as Loose)(el, { width: 300, height: 200, animate: false, ...props });
    expect(textsOf(el)).toEqual(LOCALE_TEXT[name]![0]);
  },
);

test.each(LOCALE_KINDS)(
  "%s with a locale writes ticks, values, shares and edges in that locale's separators",
  (name, chart, props) => {
    const el = host();
    (chart as unknown as Loose)(el, { width: 300, height: 200, animate: false, locale: 'ru-RU', ...props });
    expect(textsOf(el)).toEqual(LOCALE_TEXT[name]![1]!.map(nb));
  },
);

test.each(LOCALE_KINDS)(
  '%s writes all its text in the family of its element, at the size --swiftplot-font-size gives',
  (_, chart, props) => {
    const el = host();
    el.style.cssText = 'font-family: monospace; font-size: 20px; --swiftplot-font-size: 14px';
    (chart as unknown as Loose)(el, { width: 300, height: 200, animate: false, ...props });
    const own = [...el.querySelectorAll<HTMLElement>('*')].filter(e =>
      [...e.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent!.trim()),
    );
    expect(own).not.toEqual([]);
    for (const e of own)
      expect([e.textContent, getComputedStyle(e).fontFamily]).toEqual([e.textContent, 'monospace']);
    expect(getComputedStyle(el.firstElementChild!).fontSize).toBe('14px');
  },
);

/** A host inside an element with this style, which goes when the test ends. */
const under = (css: string) => {
  const outer = document.body.appendChild(document.createElement('div'));
  outer.style.cssText = css;
  onTestFinished(() => outer.remove());
  return outer.appendChild(document.createElement('div'));
};
const internalsOf = (c: { chart: object }) => captures.get(c.chart as never)!() as Internals;
const BOXED = '--swiftplot-text: #102030; --swiftplot-surface: #fedcba; --swiftplot-border: #abcdef';
const BOXED_THEME = { text: '#102030', surface: '#fedcba', border: '#abcdef' };
/** A property on the page's root until the test ends. */
const rooted = (name: string, value: string) => {
  document.documentElement.style.setProperty(name, value);
  onTestFinished(() => {
    document.documentElement.style.removeProperty(name);
  });
};
const tipBox = (el: HTMLElement) => [...el.querySelectorAll('div')].find(d => d.style.zIndex === '100')!;

test.each(LOCALE_KINDS)(
  '%s takes --swiftplot-text, -surface and -border from an ancestor into its theme and its export',
  async (_, chart, props) => {
    const c = (chart as unknown as Loose)(under(BOXED), {
      width: 300,
      height: 200,
      animate: false,
      ...props,
    });
    expect(internalsOf(c).theme()).toEqual({ ...light, ...BOXED_THEME });
    expect((await decode(await toBlob(c, { scale: 1 }))).at(1, 1)).toEqual([...rgb('#fedcba'), 255]);
  },
);

test.each(LOCALE_KINDS)(
  '%s with no variable set has the light or the dark theme itself',
  (_, chart, props) => {
    for (const theme of [light, dark]) {
      const c = (chart as unknown as Loose)(host(), {
        width: 300,
        height: 200,
        animate: false,
        ...props,
        theme: theme === dark ? 'dark' : 'light',
      });
      expect(internalsOf(c).theme()).toBe(theme);
      c.destroy();
    }
  },
);

test('--swiftplot-muted and -grid colour the tick marks and the grid lines; unset, neither colour is drawn', () => {
  const css = '--swiftplot-muted: #ff00ff; --swiftplot-grid: #00ff00';
  for (const [el, set] of [
    [under(css), true],
    [host(), false],
  ] as const) {
    lineChart(el, {
      width: 300,
      height: 200,
      animate: false,
      data: pair(),
      y: ['a', 'b'],
      colors: [RED, BLUE],
    });
    expect([shows(el, '#ff00ff'), shows(el, '#00ff00')]).toEqual([set, set]);
  }
});

test("pieChart's centre caption takes --swiftplot-muted or the theme's muted, and its value its own colour and font", () => {
  const centre = (el: HTMLElement, theme?: { muted: string }) => {
    pieChart(el, {
      ...BOX,
      width: 300,
      height: 300,
      data: visits(),
      value: 'visits',
      inner: 0.6,
      text: false,
      theme: theme && { text: '#444', grid: '#eee', surface: '#fff', border: '#ccc', ...theme },
      center: { value: '7', caption: 'users', color: RED, font: 'serif' },
    });
    return [...el.querySelectorAll<HTMLElement>('div')]
      .filter(d => d.textContent === '7' || d.textContent === 'users')
      .filter(d => !d.children.length)
      .map(d => [d.textContent, d.style.color, d.style.fontFamily]);
  };
  expect(centre(under('--swiftplot-muted: #ff00ff'))).toEqual([
    ['7', 'rgb(255, 0, 0)', 'serif'],
    ['users', 'rgb(255, 0, 255)', ''],
  ]);
  expect(centre(under('--swiftplot-muted: #ff00ff'), { muted: '#00ff00' })[1]).toEqual([
    'users',
    'rgb(0, 255, 0)',
    '',
  ]);
});

test("the tooltip's box takes --swiftplot-text, -surface and -border", () => {
  const el = under(BOXED);
  lineChart(el, { width: 300, height: 200, animate: false, data: pair(), y: ['a', 'b'] });
  hover(el, 150, 100);
  const s = getComputedStyle(tipBox(el));
  expect([s.color, s.backgroundColor, s.borderTopColor]).toEqual([
    'rgb(16, 32, 48)',
    'rgb(254, 220, 186)',
    'rgb(171, 205, 239)',
  ]);
});

test('--swiftplot-color-2 alone colours the second series on the canvas, in the legend and in the tooltip', () => {
  const el = under('--swiftplot-color-2: #ff00ff');
  lineChart(el, { width: 300, height: 200, animate: false, data: pair(), y: ['a', 'b'] });
  const want = [`rgb(${rgb(palette[0]!).join(', ')})`, 'rgb(255, 0, 255)'];
  expect([shows(el, palette[0]!), shows(el, '#ff00ff')]).toEqual([true, true]);
  expect(entriesOf(el).map(e => getComputedStyle(e.firstElementChild!).backgroundColor)).toEqual(want);
  hover(el, 150, 100);
  expect(
    tipRowsOf(el)
      .slice(1)
      .map(r => getComputedStyle(swatchOf(r)!).backgroundColor),
  ).toEqual(want);
});

test("a pie's slices take the palette's variables; a heatmap's colour scale and a chart given colors do not", () => {
  const css = '--swiftplot-color-1: #ff00ff; --swiftplot-color-2: #00ffff';
  const pie = under(css);
  (pieChart as unknown as Loose)(pie, { width: 300, height: 200, animate: false, ...PARTS });
  expect([shows(pie, '#ff00ff'), shows(pie, '#00ffff'), shows(pie, palette[0]!)]).toEqual([
    true,
    true,
    false,
  ]);
  const heat = under(css);
  heatmapChart(heat, {
    width: 300,
    height: 200,
    animate: false,
    data: [
      { d: 'a', h: 'b', v: 1 },
      { d: 'b', h: 'b', v: 2 },
    ],
    x: 'd',
    y: 'h',
    value: 'v',
  });
  expect([shows(heat, '#ff00ff'), shows(heat, '#00ffff')]).toEqual([false, false]);
  const given = under(css);
  lineChart(given, {
    width: 300,
    height: 200,
    animate: false,
    data: pair(),
    y: ['a', 'b'],
    colors: [RED, BLUE],
  });
  expect([shows(given, '#ff00ff'), shows(given, '#00ffff'), shows(given, RED)]).toEqual([false, false, true]);
});

test('mounting reads the computed style of the element once, and a re-read by the watcher with nothing changed builds and paints nothing', async () => {
  const el = under('--swiftplot-text: #102030; --swiftplot-color-1: #ff00ff');
  const spy = vi.spyOn(window, 'getComputedStyle');
  const { c } = easy({ data: pair(), y: ['a', 'b'] }, el);
  expect(spy.mock.calls.map(([e]) => e)).toEqual([el]);
  // The watcher on <html> wakes every chart other tests left mounted, so only this chart's reads count.
  const onEl = () => spy.mock.calls.filter(([e]) => el.contains(e)).length;
  expect(built[0]!.color).toBe('#ff00ff');
  const whys: string[] = [];
  grabbed.onPaint((draw, why) => (whys.push(why), draw()));
  const was = builds;
  marker('data-unrelated', '1');
  await twoFrames();
  expect(onEl()).toBe(2);
  expect(builds).toBe(was);
  expect(whys).toEqual([]);
  c.destroy();
});

/** A rule of the page until the test ends. */
const sheeted = (css: string) => {
  const sheet = document.head.appendChild(document.createElement('style'));
  sheet.textContent = css;
  onTestFinished(() => sheet.remove());
};
const FRUIT = ['apple crumble', 'pears', 'quince jelly'];
const widestOf = (family: string) => {
  const pen = document.createElement('canvas').getContext('2d')!;
  pen.font = `12px ${family}`;
  return Math.max(...FRUIT.map(s => pen.measureText(s).width));
};
/** Lying bars with the fruit down the left, so the left margin is the widest fruit in the chart's font. */
const fruitBars = (el: HTMLElement, props: object = {}) => {
  const onLayout = vi.fn();
  const c = barChart(el, {
    width: 300,
    height: 200,
    animate: false,
    horizontal: true,
    data: FRUIT.map((f, i) => ({ f, v: i + 1, w: 3 - i })),
    x: 'f',
    y: ['v', 'w'],
    onLayout,
    ...props,
  });
  return { c, left: () => (onLayout.mock.lastCall![0] as Layout).margin.left };
};
const fruitText = (el: HTMLElement) => [...el.querySelectorAll('div')].find(d => d.textContent === 'pears')!;

test('a class toggled on an ancestor changes the text family at once, and the colours, scheme, canvas and layout on refresh()', ({
  skip,
}) => {
  if (Math.abs(widestOf('monospace') - widestOf('system-ui, sans-serif')) < 2)
    return skip('monospace measures as system-ui here');
  sheeted(
    '.re-base { font-family: system-ui, sans-serif; color-scheme: light } .re-base.re-on { --swiftplot-text: #102030; color-scheme: dark; font-family: monospace }',
  );
  const el = under('');
  el.parentElement!.className = 're-base';
  const { c, left } = fruitBars(el);
  const before = {
    left: left(),
    picture: drawn(el),
    theme: internalsOf(c).theme(),
    color: getComputedStyle(fruitText(el)).color,
  };
  expect(before.theme).toBe(light);
  expect(shows(el, palette[1]!)).toBe(true);
  el.parentElement!.classList.add('re-on');
  expect(getComputedStyle(fruitText(el)).fontFamily).toBe('monospace');
  expect(getComputedStyle(fruitText(el)).color).toBe(before.color);
  expect([left(), drawn(el), internalsOf(c).theme()]).toEqual([before.left, before.picture, light]);
  c.refresh();
  expect(internalsOf(c).theme()).toEqual({ ...dark, text: '#102030' });
  expect(getComputedStyle(fruitText(el)).color).toBe('rgb(16, 32, 48)');
  expect([shows(el, paletteDark[1]!), shows(el, palette[1]!)]).toEqual([true, false]);
  expect(left() - before.left).toBe(
    Math.ceil(widestOf('monospace')) - Math.ceil(widestOf('system-ui, sans-serif')),
  );
  c.destroy();
});

test('a wider family set on an ancestor thins the category labels only on refresh()', ({ skip }) => {
  const names = Array.from({ length: 30 }, (_, i) => `name ${String.fromCharCode(97 + (i % 26))}${i}`);
  const shown = (el: HTMLElement) =>
    [...el.querySelectorAll('div')].filter(d => names.includes(d.textContent!)).length;
  const bars = (el: HTMLElement, width: number) =>
    barChart(el, {
      width,
      height: 200,
      animate: false,
      data: names.map((n, i) => ({ n, v: i + 1 })),
      x: 'n',
      y: 'v',
    });
  const thinnedIn = (family: string, width: number) => {
    const el = under(`font-family: ${family}`);
    const c = bars(el, width);
    const n = shown(el);
    c.destroy();
    el.parentElement!.remove();
    return n;
  };
  let width = 200;
  while (width <= 1000 && thinnedIn('monospace', width) === thinnedIn('system-ui, sans-serif', width))
    width += 10;
  if (width > 1000) return skip('monospace thins these names as system-ui does here');
  const families = ['monospace', 'system-ui, sans-serif'].toSorted(
    (a, b) => thinnedIn(b, width) - thinnedIn(a, width),
  );
  const [from, to] = [families[0]!, families[1]!];
  const [before, after] = [thinnedIn(from, width), thinnedIn(to, width)];
  expect(after).toBeLessThan(before);
  const el = under(`font-family: ${from}`);
  const c = bars(el, width);
  expect(shown(el)).toBe(before);
  el.parentElement!.style.fontFamily = to;
  expect(shown(el)).toBe(before);
  c.refresh();
  expect(shown(el)).toBe(after);
  c.destroy();
});

test('refresh() takes each late change alone: the family, the size token, a palette variable and a var() colour', ({
  skip,
}) => {
  if (Math.abs(widestOf('monospace') - widestOf('system-ui, sans-serif')) < 2)
    return skip('monospace measures as system-ui here');
  const grown = widestOf('monospace') - widestOf('system-ui, sans-serif');
  const cases: [
    prop: string,
    value: string,
    props: object,
    changed: (el: HTMLElement, moved: number) => boolean,
  ][] = [
    ['font-family', 'monospace', {}, (_, moved) => Math.abs(moved - grown) <= 1],
    ['--swiftplot-font-size', '14px', {}, el => getComputedStyle(el.firstElementChild!).fontSize === '14px'],
    ['--swiftplot-color-1', '#ff00ff', {}, el => shows(el, '#ff00ff')],
    ['--brand', '#ff00ff', { colors: ['var(--brand)'] }, el => shows(el, '#ff00ff')],
  ];
  for (const [prop, value, props, changed] of cases) {
    const el = under('font-family: system-ui, sans-serif; --brand: #00ff00');
    const { c, left } = fruitBars(el, props);
    const was = [left(), drawn(el)];
    el.parentElement!.style.setProperty(prop, value);
    expect([prop, left(), drawn(el)]).toEqual([prop, ...was]);
    c.refresh();
    expect([
      prop,
      changed(el, left() - (was[0] as number)),
      drawn(el) !== was[1] || left() !== was[0],
    ]).toEqual([prop, true, true]);
    c.destroy();
  }
});

test('refresh() with nothing changed reads the computed style of the element once and builds and paints nothing', () => {
  const el = under('--swiftplot-text: #102030; --swiftplot-color-1: #ff00ff');
  const { c } = easy({ data: pair(), y: ['a', 'b'] }, el);
  const spy = vi.spyOn(window, 'getComputedStyle');
  const whys: string[] = [];
  grabbed.onPaint((draw, why) => (whys.push(why), draw()));
  const was = builds;
  c.refresh();
  expect(spy.mock.calls.map(([e]) => e)).toEqual([el]);
  expect(builds).toBe(was);
  expect(whys).toEqual([]);
  c.destroy();
  c.refresh();
  expect(spy).toHaveBeenCalledTimes(1);
});

test('refresh() with unchanged var() colours reads the element once and one probe per distinct expression, and paints nothing', () => {
  const el = under('--brand: #ff00ff; --mark: #00ff00');
  const data = pair().map(r => ({ ...r, c: r.a / 2 }));
  const { c } = easy(
    { data, y: ['a', 'b', 'c'], colors: ['var(--brand)', 'var(--mark)', 'var(--brand)'] },
    el,
  );
  const spy = vi.spyOn(window, 'getComputedStyle');
  const whys: string[] = [];
  grabbed.onPaint((draw, why) => (whys.push(why), draw()));
  const was = builds;
  c.refresh();
  const read = spy.mock.calls.map(([e]) => e);
  expect(read[0]).toBe(el);
  expect(read).toHaveLength(1 + 2);
  expect(read.slice(1).every(e => e !== el && !e.isConnected)).toBe(true);
  expect(builds).toBe(was);
  expect(whys).toEqual([]);
  c.destroy();
});

test.each(LOCALE_KINDS)(
  '%s refreshes its theme from a variable set on an ancestor after mount',
  (_, chart, props) => {
    const el = under('');
    const c = (chart as unknown as Loose)(el, { width: 300, height: 200, animate: false, ...props });
    el.parentElement!.style.setProperty('--swiftplot-surface', '#fedcba');
    expect(internalsOf(c).theme()).toBe(light);
    c.refresh();
    expect(internalsOf(c).theme()).toEqual({ ...light, surface: '#fedcba' });
    c.destroy();
    expect(() => c.refresh()).not.toThrow();
  },
);

test('a theme change whose update throws once is taken by the next refresh()', () => {
  const el = under('');
  let fail = false;
  const format = (v: number) => {
    if (fail) {
      fail = false;
      throw new Error('format failed');
    }
    return String(v);
  };
  const c = lineChart(el, {
    width: 300,
    height: 200,
    animate: false,
    data: pair(),
    y: 'a',
    yAxis: { format },
  });
  el.parentElement!.style.setProperty('--swiftplot-surface', '#fedcba');
  fail = true;
  expect(() => c.refresh()).toThrow('format failed');
  expect(internalsOf(c).theme()).toBe(light);
  c.refresh();
  expect(internalsOf(c).theme()).toEqual({ ...light, surface: '#fedcba' });
  c.destroy();
});

test('an onHover that throws in a refresh() keeps its new theme and palette, and the next refresh() can go back', () => {
  const { el, c, onHover } = scattered();
  el.style.setProperty('--swiftplot-surface', '#fedcba');
  el.style.setProperty('--swiftplot-color-1', '#ff00ff');
  onHover.mockImplementationOnce(boom);
  expect(() => c.refresh()).toThrow('boom');
  expect(internalsOf(c).theme()).toEqual({ ...light, surface: '#fedcba' });
  expect(shows(el, '#ff00ff')).toBe(true);
  el.style.removeProperty('--swiftplot-surface');
  el.style.removeProperty('--swiftplot-color-1');
  c.refresh();
  expect(internalsOf(c).theme()).toBe(light);
  expect(shows(el, '#ff00ff')).toBe(false);
  expect(onHover.mock.lastCall![0]!.hit!.color).not.toBe('#ff00ff');
});

test("a theme object and a colors array are used as given whatever the variables say; 'dark' and 'auto' resolving dark start from the dark theme", () => {
  const css = `${BOXED}; --swiftplot-color-2: #ff00ff`;
  const own = { ...light, text: '#010101' };
  easy({ data: pair(), y: ['a', 'b'], theme: own }, under(css));
  expect(grabbed.theme()).toBe(own);
  expect(built.slice(0, 2).map(m => m.color)).toEqual([palette[0], '#ff00ff']);
  easy({ data: pair(), y: ['a', 'b'], colors: [RED, BLUE] }, under(css));
  expect(built.slice(0, 2).map(m => m.color)).toEqual([RED, BLUE]);
  for (const [el, theme] of [
    [under(css), 'dark'],
    [under(`color-scheme: dark; ${css}`), 'auto'],
  ] as const) {
    easy({ data: pair(), y: ['a', 'b'], theme }, el);
    expect(grabbed.theme()).toEqual({ ...dark, ...BOXED_THEME });
    expect(built.slice(0, 2).map(m => m.color)).toEqual([paletteDark[0], '#ff00ff']);
  }
});

test('a variable holding light-dark(), oklch() or another variable is drawn as that colour', () => {
  const draw = (css: string, colors?: string[]) => {
    const el = under(css);
    lineChart(el, { width: 300, height: 200, animate: false, data: pair(), y: 'a', colors, legend: false });
    return el;
  };
  const dual = '--swiftplot-color-1: light-dark(#ff0000, #0000ff)';
  expect(shows(draw(`color-scheme: light; ${dual}`), '#ff0000')).toBe(true);
  expect(shows(draw(`color-scheme: dark; ${dual}`), '#0000ff')).toBe(true);
  expect(shows(draw('--brand: #ff00ff; --swiftplot-color-1: var(--brand)'), '#ff00ff')).toBe(true);
  expect(drawn(draw('--swiftplot-color-1: oklch(0.6 0.2 30)'))).toBe(drawn(draw('', ['oklch(0.6 0.2 30)'])));
});

test('light-dark() in a variable follows a switch of the scheme on <html>', async () => {
  rooted('color-scheme', 'light');
  rooted('--swiftplot-color-1', 'light-dark(#ff0000, #0000ff)');
  const el = host();
  lineChart(el, { width: 300, height: 200, animate: false, data: pair(), y: 'a', legend: false });
  expect(shows(el, '#ff0000')).toBe(true);
  rooted('color-scheme', 'dark');
  await twoFrames();
  expect([shows(el, '#ff0000'), shows(el, '#0000ff')]).toEqual([false, true]);
});

test('a variable set on <html> after the chart is made is followed by the watch on the root', async () => {
  const el = host();
  const c = lineChart(el, { width: 300, height: 200, animate: false, data: pair(), y: ['a', 'b'] });
  expect(shows(el, '#ff00ff')).toBe(false);
  rooted('--swiftplot-text', '#102030');
  rooted('--swiftplot-color-1', '#ff00ff');
  await twoFrames();
  expect(internalsOf(c).theme()).toEqual({ ...light, text: '#102030' });
  expect(shows(el, '#ff00ff')).toBe(true);
  expect(getComputedStyle(entriesOf(el)[0]!).color).toBe('rgb(16, 32, 48)');
  c.destroy();
});

test('a variable equal to the slot it sets leaves the built-in theme itself, and so does its removal', async () => {
  rooted('--swiftplot-text', light.text);
  const c = lineChart(host(), { width: 300, height: 200, animate: false, data: pair(), y: 'a' });
  expect(internalsOf(c).theme()).toBe(light);
  document.documentElement.style.removeProperty('--swiftplot-text');
  await twoFrames();
  expect(internalsOf(c).theme()).toBe(light);
  c.destroy();
});

test('a switch that changes only the palette also reads again the variables of a theme given as an object', async () => {
  switched();
  const style = document.head.appendChild(document.createElement('style'));
  style.textContent = ':root.dark { --swiftplot-color-1: #ff0000 }';
  onTestFinished(() => style.remove());
  const el = host();
  lineChart(el, {
    width: 300,
    height: 200,
    animate: false,
    data: pair(),
    y: 'a',
    legend: false,
    theme: { ...light, grid: 'var(--s)' },
  });
  expect([shows(el, '#00ff00'), shows(el, '#ff0000')]).toEqual([true, false]);
  marker('dark');
  await twoFrames();
  expect([shows(el, '#00ff00'), shows(el, '#0000ff'), shows(el, '#ff0000')]).toEqual([false, true, true]);
});

test('.spec() and plot() ignore the variables', () => {
  rooted('--swiftplot-text', '#102030');
  rooted('--swiftplot-color-1', '#ff00ff');
  const spec = lineChart.spec({ data: pair(), y: 'a' });
  expect(spec.theme).toBeUndefined();
  expect(spec.marks[0]!.color).toBe(palette[0]);
  expect(lineChart.spec({ data: pair(), y: 'a', theme: 'dark' }).theme).toBe(dark);
  const chart = plot(host(), {
    width: 100,
    height: 100,
    marks: [line({ x: [0, 1], y: [0, 1], color: RED })],
  });
  expect(internalsOf({ chart }).theme()).toBe(light);
});

test('update({ locale }) writes the numbers again without new data, and as before once it goes', () => {
  for (const [name, chart, props] of LOCALE_KINDS.filter(([n]) => n === 'lineChart' || n === 'pieChart')) {
    const el = host();
    const c = (chart as unknown as Loose)(el, { width: 300, height: 200, animate: false, ...props });
    c.update({ locale: 'ru-RU' });
    expect(textsOf(el)).toEqual(LOCALE_TEXT[name]![1]!.map(nb));
    c.update({ locale: undefined });
    expect(textsOf(el)).toEqual(LOCALE_TEXT[name]![0]);
  }
});

test('a format the app passes wins over the locale, and the locale writes the dates', () => {
  const format = (v: number) => `${v} u`;
  const data = days(3, i => ({ a: BIG + i }));
  const [plain, ru, own] = [host(), host(), host()];
  for (const [el, locale] of [
    [plain, undefined],
    [ru, 'ru-RU'],
  ] as const)
    lineChart(el, { width: 300, height: 200, animate: false, data, locale, yAxis: { format } });
  const [text, tip] = textsOf(ru);
  expect(text).toContain('1234.5 u');
  expect(tip).toMatch(/a: 1234\.5\d* u/);
  const [plainText, plainTip] = textsOf(plain);
  expect(plainText).toContain('Jan');
  expect(text).not.toContain('Jan');
  expect(tip!.split(' / ')[0]).toBe(ruDate(Date.parse(plainTip!.split(' / ')[0]!)));
  const day = (t: number) => `d${new Date(t).getUTCDate()}`;
  lineChart(own, { width: 300, height: 200, animate: false, data, locale: 'ru-RU', xAxis: { format: day } });
  expect(textsOf(own)[0]).toContain('d2');
  expect(textsOf(own)[0]).not.toContain(ruDay(Date.UTC(2024, 0, 2)));
});

const NOV = [
  { date: '2026-11-02', v: 1 },
  { date: '2026-11-03', v: 3 },
  { date: '2026-11-04', v: 2 },
];
const NOV_DAYS = NOV.map(r => Date.parse(r.date));
const inRu =
  (fields: Intl.DateTimeFormatOptions, utc = true) =>
  (t: number) =>
    new Intl.DateTimeFormat('ru-RU', { ...fields, ...(utc && { timeZone: 'UTC' }) }).format(t);
const DATE = { year: 'numeric', month: 'short', day: 'numeric' } as const;
const ruDay = inRu({ day: 'numeric', month: 'short' });
const ruDate = inRu(DATE);

test('lineChart with only a locale writes its date ticks, tooltip title, live region and table in it, in UTC and local time', async () => {
  const local = NOV.map(r => new Date(`${r.date}T00:00`).getTime());
  for (const [utc, at, write] of [
    [true, NOV_DAYS, ruDate],
    [false, local, inRu(DATE, false)],
  ] as const) {
    const el = host();
    lineChart(el, { ...A11Y_BOX, data: NOV, locale: 'ru-RU', table: true, xAxis: { utc } });
    const [text, tip] = textsOf(el);
    expect(text).toContain(inRu({ day: 'numeric', month: 'short' }, utc)(at[0]!));
    expect(text).not.toContain('Nov');
    const titles = at.map(write);
    expect(titles).toContain(tip!.split(' / ')[0]);
    groupOf(el).focus();
    await keys('{ArrowRight}');
    expect(titles).toContain(said(el)[0]);
    viewData(el).click();
    expect(dataOf(el)!.body.map(r => r[0])).toEqual(titles);
  }
});

test.each([
  ['areaChart', areaChart, { data: NOV }],
  ['comboChart', comboChart, { data: NOV, bars: 'v' }],
  ['scatterChart', scatterChart, { data: NOV, x: 'date', y: 'v' }],
  [
    'candlestickChart',
    candlestickChart,
    { data: NOV.map(r => ({ day: r.date, open: 1, high: 3, low: 0, close: r.v })) },
  ],
] as const)('%s writes its date ticks and tooltip title in the locale', (_, chart, props) => {
  const el = host();
  (chart as unknown as Loose)(el, { ...A11Y_BOX, locale: 'ru-RU', ...props });
  const [text, tip] = textsOf(el);
  expect(text).toContain(ruDay(NOV_DAYS[0]!));
  expect(text).not.toContain('Nov');
  expect(NOV_DAYS.some(t => tip!.includes(ruDate(t)))).toBe(true);
  expect(tip).not.toContain('2026-11');
});

test.each([
  ['barChart', barChart, { data: NOV }],
  ['heatmapChart', heatmapChart, { data: NOV.map(r => ({ ...r, h: 'a' })), x: 'date', y: 'h', value: 'v' }],
  ['pieChart', pieChart, { data: NOV, label: 'date', value: 'v' }],
  ['radarChart', radarChart, { data: NOV, x: 'date', y: 'v' }],
  ['boxPlotChart', boxPlotChart, { data: [...NOV, ...NOV], x: 'date', y: 'v' }],
  [
    'sankeyChart',
    sankeyChart,
    { data: NOV.map(r => ({ from: r.date, to: 'b', v: r.v })), source: 'from', target: 'to', value: 'v' },
  ],
] as const)('%s names its date categories in the locale, and as before without one', (_, chart, props) => {
  const [plain, ru] = [host(), host()];
  for (const [el, locale] of [
    [plain, undefined],
    [ru, 'ru-RU'],
  ] as const)
    (chart as unknown as Loose)(el, { ...A11Y_BOX, locale, ...props });
  const [plainText] = textsOf(plain);
  const [text, tip] = textsOf(ru);
  expect(plainText).toContain('2026-11-0');
  expect(text).not.toContain('2026-11-0');
  expect(NOV_DAYS.some(t => `${text}${tip}`.includes(ruDate(t)))).toBe(true);
});

test('a mounted barChart on date rows names its categories again when the locale changes or goes', () => {
  const el = host();
  const c = barChart(el, { ...A11Y_BOX, data: NOV });
  const [before, tip] = textsOf(el);
  const titles = (write: (t: number) => string) => NOV_DAYS.map(write);
  const shown = () => textsOf(el).join(' / ');
  c.update({ locale: 'ru-RU' });
  expect(titles(ruDate).some(t => shown().includes(t))).toBe(true);
  c.update({ locale: ['de-DE'] });
  const de = (t: number) => new Intl.DateTimeFormat('de-DE', { ...DATE, timeZone: 'UTC' }).format(t);
  expect(titles(de).some(t => shown().includes(t))).toBe(true);
  expect(titles(ruDate).some(t => shown().includes(t))).toBe(false);
  c.update({ locale: undefined });
  expect(textsOf(el)).toEqual([before, tip]);
});

test('dates a locale would write alike stay apart, by milliseconds and across a clock change', () => {
  const titles = (ts: number[], utc: boolean) => ts.map(timeTitle([ts], utc, true, 'ru-RU'));
  const ms = [Date.UTC(2026, 10, 2, 10, 0, 0, 1), Date.UTC(2026, 10, 2, 10, 0, 0, 2)];
  const clock = { ...DATE, hour: '2-digit', minute: '2-digit' } as const;
  expect(titles(ms, true)).toEqual(ms.map(inRu({ ...clock, second: '2-digit', fractionalSecondDigits: 3 })));
  expect(new Set(titles(ms, true)).size).toBe(2);
  // America/New_York (vitest.config.ts) repeats 01:30 on 2026-11-01.
  const fold = [Date.UTC(2026, 10, 1, 5, 30), Date.UTC(2026, 10, 1, 6, 30)];
  expect(titles(fold, false)).toEqual(fold.map(inRu({ ...clock, timeZoneName: 'shortOffset' }, false)));
  expect(new Set(titles(fold, false)).size).toBe(2);
  const bars = barChart.spec({ data: ms.map((t, i) => ({ at: new Date(t), v: i + 1 })), locale: 'ru-RU' });
  expect(bars.x).toMatchObject({ categories: titles(ms, true) });
  expect(timeTitle([[NaN, 9e15]], true, true, 'ru-RU')(9e15)).toBe('');
  expect(timeTitle([[NaN]], true, true, 'ru-RU')(NaN)).toBe('');
  for (const utc of [true, false]) {
    const years = [-1, 0, 1, 2].map(y => calendar(utc).instant([y, 0, 1]));
    const named = titles(years, utc);
    expect(new Set(named).size).toBe(4);
    expect(named.slice(2)).toEqual(years.slice(2).map(inRu(DATE, utc)));
    expect(named.slice(0, 2)).toEqual(years.slice(0, 2).map(inRu({ ...DATE, era: 'short' }, utc)));
  }
});

const TOKYO = { timeZone: 'Asia/Tokyo' } as const;
const tokyoDay = (d: number) => calendar('Asia/Tokyo').instant([2026, 10, d]);
// Tokyo's midnights of 2026-11-02, -03 and -04, without an offset, with one, and in UTC.
const TOKYO_ROWS = [
  { date: '2026-11-02', v: 1 },
  { date: '2026-11-03T00:00+09:00', v: 3 },
  { date: '2026-11-03T15:00Z', v: 2 },
];
const TOKYO_TITLES = ['2026-11-02', '2026-11-03', '2026-11-04'];

test('lineChart with xAxis.timeZone reads dates without an offset in it and writes ticks, title, live region and table in it', async () => {
  expect(Array.from(optionsOf(lineChart.spec({ data: TOKYO_ROWS, xAxis: TOKYO }).marks[0]!).x)).toEqual(
    [2, 3, 4].map(tokyoDay),
  );
  const el = host();
  const onLayout = vi.fn<(layout: Layout) => void>();
  lineChart(el, { ...A11Y_BOX, data: TOKYO_ROWS, table: true, xAxis: TOKYO, onLayout });
  const { ticks } = onLayout.mock.lastCall![0].x!;
  expect(ticks.map(t => t.label)).toContain('Nov 3');
  expect(ticks.every(t => calendar('Asia/Tokyo').fields(t.value)[3] === 0)).toBe(true);
  const [, tip] = textsOf(el);
  expect(TOKYO_TITLES).toContain(tip!.split(' / ')[0]);
  groupOf(el).focus();
  await keys('{ArrowRight}');
  expect(TOKYO_TITLES.some(t => said(el)[0]!.startsWith(t))).toBe(true);
  viewData(el).click();
  expect(dataOf(el)!.body.map(r => r[0])).toEqual(TOKYO_TITLES);
});

test.each([
  ['areaChart', areaChart, { data: TOKYO_ROWS }],
  ['comboChart', comboChart, { data: TOKYO_ROWS, bars: 'v' }],
  ['scatterChart', scatterChart, { data: TOKYO_ROWS, x: 'date', y: 'v' }],
  [
    'candlestickChart',
    candlestickChart,
    { data: TOKYO_ROWS.map(r => ({ day: r.date, open: 1, high: 3, low: 0, close: r.v })) },
  ],
] as const)('%s with xAxis.timeZone writes its ticks and tooltip title in the zone', (_, chart, props) => {
  const el = host();
  const onLayout = vi.fn<(layout: Layout) => void>();
  (chart as unknown as Loose)(el, { ...A11Y_BOX, ...props, xAxis: TOKYO, onLayout });
  const { domain, ticks } = onLayout.mock.lastCall![0].x!;
  expect(domain[0]).toBeLessThanOrEqual(tokyoDay(2));
  expect(ticks.every(t => calendar('Asia/Tokyo').fields(t.value)[3] === 0)).toBe(true);
  const [, tip] = textsOf(el);
  expect(TOKYO_TITLES.some(t => tip!.includes(t))).toBe(true);
  expect(tip).not.toMatch(/\d\d:\d\d/);
});

test('barChart names date categories in xAxis.timeZone, and in UTC without it whatever utc says', () => {
  const evening = [
    { date: '2026-11-02T20:00Z', v: 1 },
    { date: '2026-11-03T20:00Z', v: 2 },
  ];
  const categories = (xAxis?: object) => (barChart.spec({ data: evening, xAxis }).x as BandAxis).categories;
  expect(categories(TOKYO)).toEqual(['2026-11-03 05:00', '2026-11-04 05:00']);
  expect(categories()).toEqual(['2026-11-02 20:00', '2026-11-03 20:00']);
  expect(categories({ utc: false })).toEqual(categories());
  expect((barChart.spec({ data: TOKYO_ROWS, xAxis: TOKYO }).x as BandAxis).categories).toEqual(TOKYO_TITLES);
});

// America/New_York (vitest.config.ts) leaves summer time on 2026-11-01, between the second and the third of these.
const FALL = [30, 31, 32, 33].map(d => Date.UTC(2026, 9, d, 14, 4));
const FALL_DATES = ['2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02'];
const FALL_ROWS = FALL.map((t, i) => ({ date: new Date(t), v: i + 1 }));
const NY = 'America/New_York';

test('a time title drops the time of day for rows a day apart, by the clock or by the wall clock, and keeps it otherwise', () => {
  const titles = (ts: number[], zone: boolean | string, ...rest: [boolean?, string?, XAxisProps['unit']?]) =>
    ts.map(timeTitle([ts], zone, ...rest));
  for (const zone of [true, false, NY]) {
    expect(titles(FALL, zone)).toEqual(FALL_DATES);
    expect(titles(FALL, zone, false, 'en-US')).toEqual([
      'Oct 30, 2026',
      'Oct 31, 2026',
      'Nov 1, 2026',
      'Nov 2, 2026',
    ]);
    expect(timeTitle([FALL, FALL], zone)(FALL[0]!)).toBe('2026-10-30');
    expect(titles([FALL[0]!, FALL[1]!, FALL[2]! + 6e4], zone)[2]).toMatch(/^2026-11-01 \d\d:05$/);
    expect(titles([FALL[0]!, FALL[0]! + 36e5], zone)[1]).toMatch(/^2026-10-30 \d\d:04$/);
  }
  const nine = [31, 32, 33].map(d => calendar(NY).instant([2026, 9, d, 9]));
  for (const zone of [false, NY]) expect(titles(nine, zone)).toEqual(FALL_DATES.slice(1));
  expect(titles(nine, true)).toEqual(['2026-10-31 13:00', '2026-11-01 14:00', '2026-11-02 14:00']);
  const fold = [Date.UTC(2026, 10, 1, 5, 30), Date.UTC(2026, 10, 1, 6, 30)];
  const late = [Date.UTC(2026, 10, 1, 4, 30), Date.UTC(2026, 10, 2, 4, 30)];
  for (const zone of [false, NY]) {
    expect(titles(fold, zone)).toEqual(['2026-11-01 01:30', '2026-11-01 01:30']);
    expect(titles(fold, zone, false, 'en-US')).toEqual(['Nov 1, 2026, 01:30 AM', 'Nov 1, 2026, 01:30 AM']);
    expect(titles(late, zone)).toEqual(['2026-11-01 00:30', '2026-11-01 23:30']);
  }
  expect(titles(late, true)).toEqual(['2026-11-01', '2026-11-02']);
  const before = [Date.UTC(1960, 0, 1, 14, 4), Date.UTC(1960, 0, 2, 14, 4)];
  expect(titles(before, true)).toEqual(['1960-01-01', '1960-01-02']);
  expect(timeTitle([[]], true)).toBeTypeOf('function');
  expect(titles(NOV_DAYS, true)).toEqual(NOV.map(r => r.date));
});

test('xAxis.unit of a day or coarser writes dates alone whatever the rows, and an hour or finer keeps the time on daily rows', () => {
  const hourly = [0, 1, 2].map(h => Date.UTC(2026, 10, 2, h));
  for (const unit of ['day', 'month', 'year'] as const) {
    expect(hourly.map(timeTitle([hourly], true, false, undefined, unit))).toEqual(
      Array(3).fill('2026-11-02'),
    );
    expect(hourly.map(timeTitle([hourly], true, true, 'en-US', unit))).toEqual(Array(3).fill('Nov 2, 2026'));
  }
  for (const unit of ['hour', 'minute', 'second'] as const)
    expect(FALL.map(timeTitle([FALL], true, false, undefined, unit))).toEqual(
      FALL_DATES.map(d => `${d} 14:04`),
    );
  expect(NOV_DAYS.map(timeTitle([NOV_DAYS], true, false, undefined, 'hour'))).toEqual(
    NOV.map(r => `${r.date} 00:00`),
  );
  // Two offsets on one date would mark the times apart; written as dates, they are alike.
  const fold = [Date.UTC(2026, 10, 1, 5, 30), Date.UTC(2026, 10, 1, 6, 30)];
  for (const zone of [false, NY]) {
    expect(fold.map(timeTitle([fold], zone, true, undefined, 'day'))).toEqual(['2026-11-01', '2026-11-01']);
    expect(fold.map(timeTitle([fold], zone, true, 'en-US', 'day'))).toEqual(['Nov 1, 2026', 'Nov 1, 2026']);
  }
});

test('lineChart writes daily rows stamped at one time as dates in its tooltip title, live region and table, with and without a locale', async () => {
  const english = ['Oct 30, 2026', 'Oct 31, 2026', 'Nov 1, 2026', 'Nov 2, 2026'];
  for (const [xAxis, locale, want] of [
    [{}, undefined, FALL_DATES],
    [{ utc: false }, undefined, FALL_DATES],
    [{ timeZone: NY }, undefined, FALL_DATES],
    [{}, 'en-US', english],
    [{ timeZone: NY }, 'en-US', english],
  ] as const) {
    const el = host();
    lineChart(el, { ...A11Y_BOX, data: FALL_ROWS, x: 'date', y: 'v', xAxis, locale, table: true });
    const [, tip] = textsOf(el);
    expect(want).toContain(tip!.split(' / ')[0]);
    groupOf(el).focus();
    await keys('{ArrowRight}');
    expect(want).toContain(said(el)[0]);
    viewData(el).click();
    expect(dataOf(el)!.body.map(r => r[0])).toEqual(want);
  }
});

test('lineChart with two series on the same daily times writes dates, and its titles follow xAxis.unit on update()', () => {
  const el = host();
  const data = FALL_ROWS.flatMap(r => [
    { ...r, s: 'a' },
    { ...r, s: 'b' },
  ]);
  const c = lineChart(el, { ...A11Y_BOX, data, x: 'date', y: 'v', series: 's', table: true });
  const table = () => {
    viewData(el).click();
    const cells = dataOf(el)!.body.map(r => r[0]);
    viewData(el).click();
    return cells;
  };
  expect(table()).toEqual(FALL_DATES);
  c.update({ xAxis: { unit: 'hour' } });
  expect(table()).toEqual(FALL_DATES.map(d => `${d} 14:04`));
  c.update({ data: data.map(r => ({ ...r, date: new Date(+r.date + (r.v === 4 ? 6e4 : 0)) })), xAxis: {} });
  expect(table().at(-1)).toBe('2026-11-02 14:05');
  c.update({ xAxis: { unit: 'day' } });
  expect(table().at(-1)).toBe('2026-11-02');
});

test.each([
  ['areaChart', areaChart, { data: FALL_ROWS }],
  ['comboChart', comboChart, { data: FALL_ROWS, bars: 'v' }],
  ['scatterChart', scatterChart, { data: FALL_ROWS, x: 'date', y: 'v' }],
  [
    'candlestickChart',
    candlestickChart,
    { data: FALL_ROWS.map(r => ({ day: r.date, open: 1, high: 3, low: 0, close: r.v })) },
  ],
] as const)(
  '%s writes daily rows as dates in its tooltip title, and with the time under xAxis.unit hour',
  (_, chart, props) => {
    for (const [xAxis, timed] of [
      [{ timeZone: NY }, false],
      [{ utc: false, unit: 'hour' }, true],
    ] as const) {
      const el = host();
      (chart as unknown as Loose)(el, { ...A11Y_BOX, ...props, xAxis });
      const [, tip] = textsOf(el);
      expect(FALL_DATES.some(t => tip!.includes(t))).toBe(true);
      expect(/\d\d:\d\d/.test(tip!)).toBe(timed);
    }
  },
);

test("a candlestick's open table goes from dates to times as xAxis.unit goes from day to hour, and keeps seconds apart", () => {
  const candle = (t: number) => ({ day: new Date(t), open: 1, high: 3, low: 0, close: 2 });
  const el = host();
  const c = candlestickChart(el, {
    ...A11Y_BOX,
    data: FALL.map(candle),
    xAxis: { unit: 'day' },
    table: true,
  });
  viewData(el).click();
  const shown = () => dataOf(el)!.body.map(r => r[0]);
  expect(shown()).toEqual(FALL_DATES);
  c.update({ xAxis: { unit: 'hour' } });
  expect(shown()).toEqual(FALL_DATES.map(d => `${d} 14:04`));
  c.update({ data: [0, 1e3, 2e3].map(s => candle(FALL[0]! + s)), xAxis: {} });
  expect(shown()).toEqual(['2026-10-30 14:04:00', '2026-10-30 14:04:01', '2026-10-30 14:04:02']);
});

test("daily dates keep their time in a bar's category names and a sankey's node names, so colours by name match", () => {
  const names = FALL_DATES.map(d => `${d} 14:04`);
  expect((barChart.spec({ data: FALL_ROWS, x: 'date', y: 'v' }).x as BandAxis).categories).toEqual(names);
  const spec = sankeyChart.spec({
    data: FALL_ROWS.map(r => ({ from: r.date, to: 'b', v: r.v })),
    source: 'from',
    target: 'to',
    value: 'v',
    colors: { [names[0]!]: RED },
  });
  expect(linksOf(spec).links.nodes).toEqual([names[0], 'b', ...names.slice(1)]);
  expect(linksOf(spec).colors[0]).toBe(RED);
});

test('xAxis.timeZone reads dashFrom, rules and zones given as strings, and error bars along y follow the dated x', () => {
  const spec = lineChart.spec({
    data: TOKYO_ROWS.map(r => ({ ...r, lo: 0, hi: 4 })),
    x: 'date',
    y: 'v',
    xAxis: TOKYO,
    errorBars: { low: 'lo', high: 'hi' },
    dashFrom: '2026-11-03',
    rules: [{ x: '2026-11-03' }, { x: '2026-11-03T00:00Z' }],
    zones: [{ x: ['2026-11-02', '2026-11-04'] }],
  });
  const of = (type: string) =>
    spec.marks.filter(m => m.type === type).map(m => m.options as Record<string, unknown>);
  expect(of('line')[0]!.dashFrom).toBe(tokyoDay(3));
  expect(of('rule').map(o => o.x)).toEqual([tokyoDay(3), Date.UTC(2026, 10, 3)]);
  expect(of('zone').map(o => [o.x1, o.x2])).toEqual([[tokyoDay(2), tokyoDay(4)]]);
  expect(Array.from(of('errorBars')[0]!.x as Col)).toEqual([2, 3, 4].map(tokyoDay));
});

test('an update of xAxis.timeZone reads the rows again and rewrites the ticks and titles', () => {
  const el = host();
  const onLayout = vi.fn<(layout: Layout) => void>();
  const c = lineChart(el, { ...A11Y_BOX, data: TOKYO_ROWS, onLayout });
  const shown = () => {
    const { domain, ticks } = onLayout.mock.lastCall![0].x!;
    return { domain: [...domain], labels: ticks.map(t => t.label), tip: textsOf(el)[1]!.split(' / ')[0] };
  };
  const utc = shown();
  expect(utc.domain).toEqual([Date.UTC(2026, 10, 2), Date.UTC(2026, 10, 3, 15)]);
  c.update({ xAxis: TOKYO });
  const tokyo = shown();
  expect(tokyo.domain).toEqual([tokyoDay(2), tokyoDay(4)]);
  expect(TOKYO_TITLES).toContain(tokyo.tip);
  expect(tokyo.labels).not.toEqual(utc.labels);
  c.update({ xAxis: {} });
  expect(shown()).toEqual(utc);
  expect(() => c.update({ xAxis: { utc: true, timeZone: 'Asia/Tokyo' } })).toThrow(
    'lineChart: xAxis.utc and timeZone do not go together',
  );
  expect(() => c.update({ xAxis: { timeZone: 'Asia/Tokio' } })).toThrow(
    'lineChart: xAxis.timeZone "Asia/Tokio" is not a time zone',
  );
  expect(shown()).toEqual(utc);
});

test('mount({ locale }) writes a time axis in the locale', () => {
  const el = host();
  const domain: [number, number] = [Date.UTC(2026, 10, 1), Date.UTC(2026, 10, 8)];
  mount(el, {
    ...A11Y_BOX,
    locale: 'ru-RU',
    x: time({ label: '', domain }),
    y: { domain: [0, 1], label: '' },
    marks: [line({ x: domain, y: [0, 1], color: RED })],
  });
  const [text] = textsOf(el);
  expect(text).not.toContain('Nov');
  expect(text).toContain(ruDay(Date.UTC(2026, 10, 2)));
});

const RUB = { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 } as const;
const PRICED = [
  { n: 1, v: 1000 },
  { n: 2, v: 2500 },
  { n: 3, v: 4000 },
];

test('yAxis.format as Intl options writes the ticks, the tooltip, the live region and the table in the locale', async () => {
  const ru = new Intl.NumberFormat('ru-RU', RUB);
  const rub = (v: number) => ru.format(v);
  const priced = (n: string) => `v: ${rub(PRICED.find(r => String(r.n) === n)!.v)}`;
  const el = host();
  const chart = lineChart(el, {
    ...A11Y_BOX,
    data: PRICED,
    x: 'n',
    y: 'v',
    locale: 'ru-RU',
    table: true,
    yAxis: { format: RUB },
  });
  const [text] = textsOf(el);
  expect(text).toContain(rub(2000));
  hover(el, internalsOf(chart).xPx(2), 100);
  expect(tipRows(el)).toEqual(['2', priced('2')]);
  groupOf(el).focus();
  await keys('{ArrowRight}');
  const [at, read] = said(el);
  expect(read).toBe(priced(at!));
  viewData(el).click();
  expect(dataOf(el)!.body.map(r => r.at(-1))).toEqual(PRICED.map(r => rub(r.v)));
});

test('format as Intl options: percent, compact and currency, in en-US without a locale, on every axis that takes numbers', () => {
  const y = (format: Intl.NumberFormatOptions, locale?: string) =>
    lineChart.spec({ data: PRICED, x: 'n', y: 'v', locale, yAxis: { format } }).y!.format!;
  const percent = y({ style: 'percent' });
  expect([0, 0.075, -0.5, 1.25].map(percent)).toEqual(['0%', '8%', '-50%', '125%']);
  expect(y({ notation: 'compact' })(1_234_567)).toBe('1.2M');
  expect(y({ style: 'currency', currency: 'EUR' })(1234.5)).toBe('€1,234.50');
  expect(y({ style: 'currency', currency: 'EUR' }, 'de-DE')(-1234.5)).toBe(
    new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(-1234.5),
  );
  expect(y({})(1234.5678)).toBe('1,234.568');
  const options = { format: { style: 'percent' } } as const;
  const half = (a: Axis | undefined) => a!.format!(0.5);
  expect(half(scatterChart.spec({ data: [{ a: 0.5, b: 1 }], x: 'a', y: 'b', xAxis: options }).x)).toBe('50%');
  expect(half(lineChart.spec({ data: PRICED, x: 'n', y: 'v', yAxis: { ...options, scale: 'log' } }).y)).toBe(
    '50%',
  );
  const twin = lineChart.spec({ data: [{ n: 1, v: 2, w: 3 }], x: 'n', y: 'v', y2: 'w', y2Axis: options });
  expect([half(twin.y2), twin.y!.format]).toEqual(['50%', undefined]);
  const lying = barChart.spec({ data: [{ c: 'a', v: 1 }], x: 'c', y: 'v', horizontal: true, xAxis: options });
  expect(half(lying.x)).toBe('50%');
  for (const spec of [
    histogramChart.spec({ data: [1, 2], yAxis: options }),
    boxPlotChart.spec({
      data: [
        { t: 'a', v: 1 },
        { t: 'a', v: 2 },
      ],
      x: 't',
      y: 'v',
      yAxis: options,
    }),
    candlestickChart.spec({
      data: [{ day: '2026-11-01', open: 1, high: 2, low: 0, close: 1 }],
      yAxis: options,
    }),
  ])
    expect(half(spec.y)).toBe('50%');
});

test("a histogram's bin edges and counts in the tooltip take format options", () => {
  const el = host();
  histogramChart(el, {
    width: 300,
    height: 200,
    margin: ZERO,
    animate: false,
    data: [0.1, 0.2, 0.6],
    bins: [0, 0.5, 1],
    xAxis: { format: { style: 'percent' } },
    yAxis: { format: { minimumFractionDigits: 1 } },
  });
  hover(el, 75, 195);
  expect(tipRows(el)![0]).toBe('0% – 50% · count: 2.0');
});

test('barChart text takes Intl options, in the locale, else in en-US', () => {
  const data = [
    { c: 'a', p: 1234.5 },
    { c: 'b', p: -3 },
  ];
  const usd = { style: 'currency', currency: 'USD' } as const;
  const texts = (props: object) => {
    const el = host();
    barChart(el, { ...TEXT_BOX, data, x: 'c', y: 'p', text: usd, ...props });
    return barTexts(el).map(l => l.text);
  };
  expect(texts({})).toEqual(['$1,234.50', '-$3.00']);
  const inDe = new Intl.NumberFormat('de-DE', usd);
  const de = (v: number) => inDe.format(v);
  expect(texts({ locale: 'de-DE' })).toEqual([de(1234.5), de(-3)]);
  expect(texts({ yAxis: { format: (v: number) => `${v}%` } })).toEqual(['$1,234.50', '-$3.00']);
  expect(() => barChart.spec({ data, x: 'c', y: 'p', text: { style: 'currency' } })).toThrow(
    'barChart: text takes options Intl.NumberFormat accepts',
  );
});

test('format options: an equal copy sends nothing, and other options or another locale write the axis again', () => {
  const props = () =>
    ({
      data: PRICED,
      x: 'n',
      y: 'v',
      yAxis: { format: { style: 'currency', currency: 'EUR' } },
      text: { style: 'percent' },
    }) as const;
  const c = barChart(host(), { ...BOX, ...props() });
  const update = vi.spyOn(c.chart, 'update');
  c.update(props());
  expect(update).not.toHaveBeenCalled();
  for (const change of [
    { yAxis: { format: { style: 'currency', currency: 'USD' } } },
    { text: { style: 'percent', minimumFractionDigits: 1 } },
    { locale: 'de-DE' },
  ] as const) {
    c.update(change);
    expect(update).toHaveBeenCalledTimes(1);
    update.mockClear();
  }
});

test('format options Intl reads through the prototype or a non-enumerable key count when the options change', () => {
  const data = [{ c: 'a', p: 0.5 }];
  const hidden = Object.defineProperty({}, 'style', { value: 'percent' });
  for (const percent of [Object.create({ style: 'percent' }), hidden]) {
    const el = host();
    const c = barChart(el, { ...TEXT_BOX, data, x: 'c', y: 'p', text: percent });
    expect(barTexts(el).map(l => l.text)).toEqual(['50%']);
    c.update({ text: {} });
    expect(barTexts(el).map(l => l.text)).toEqual(['0.5']);
  }
});

test('format options with an unrelated throwing getter still write the label', () => {
  const el = host();
  const text = {
    style: 'percent',
    get other() {
      throw new Error('read');
    },
  } as Intl.NumberFormatOptions;
  barChart(el, { ...TEXT_BOX, data: [{ c: 'a', p: 0.5 }], x: 'c', y: 'p', text });
  expect(barTexts(el).map(l => l.text)).toEqual(['50%']);
});

test('format options make one Intl.NumberFormat per new locale and options, and none for an equal copy', () => {
  const kept = new Map<string, unknown>();
  const memo = <T>(name: string, _deps: readonly unknown[], make: () => T): T =>
    (kept.get(name) ?? kept.set(name, make()).get(name)) as T;
  const made = vi.spyOn(Intl, 'NumberFormat');
  for (const locale of [undefined, 'en-US', 'de-DE'])
    for (const options of [{ style: 'percent' }, { style: 'percent' }, { minimumFractionDigits: 1 }] as const)
      formatter('f', options, locale, memo);
  expect(made).toHaveBeenCalledTimes(6);
  made.mockRestore();
});

test('format options Intl rejects throw at build and at update, and the chart before the update stays', () => {
  const bad = { yAxis: { format: { style: 'currency' } } } as const;
  const props = { ...BOX, data: PRICED, x: 'n', y: 'v', yAxis: { format: { style: 'percent' } } } as const;
  expect(() => lineChart(host(), { ...props, ...bad })).toThrow(
    'lineChart: yAxis.format takes options Intl.NumberFormat accepts: ',
  );
  for (const [chart, name] of [
    [histogramChart, 'histogramChart'],
    [candlestickChart, 'candlestickChart'],
  ] as const)
    expect(() => (chart.spec as (p: object) => unknown)({ data: [1, 2], ...bad })).toThrow(
      `${name}: yAxis.format takes options`,
    );
  const el = host();
  const c = lineChart(el, props);
  const [shown, chart] = [el.textContent, c.chart];
  expect(() => c.update(bad)).toThrow('lineChart: yAxis.format takes options');
  expect([el.textContent, c.chart]).toEqual([shown, chart]);
  const update = vi.spyOn(c.chart, 'update');
  c.update({ yAxis: { format: { style: 'percent' } } });
  expect(update).not.toHaveBeenCalled();
});

test('a bad locale with format options throws as it does without them', () => {
  const bad = { locale: 'xx_invalid!' } as const;
  const thrown = (made: () => unknown) => {
    try {
      made();
    } catch (e) {
      return `${(e as Error).name}: ${(e as Error).message}`;
    }
    return 'nothing thrown';
  };
  const props = { ...BOX, data: PRICED, x: 'n', y: 'v', ...bad } as const;
  const plain = thrown(() => lineChart(host(), props));
  expect(plain).toMatch(/^RangeError: /);
  expect(thrown(() => lineChart(host(), { ...props, yAxis: { format: { style: 'percent' } } }))).toBe(plain);
  expect(thrown(() => barChart(host(), { ...props, text: { style: 'percent' } }))).toBe(plain);
  expect(thrown(() => histogramChart.spec({ data: [1, 2], ...bad }))).toBe(plain);
  for (const chart of [histogramChart, candlestickChart] as const) {
    const spec = chart.spec as (p: object) => unknown;
    expect(thrown(() => spec({ data: [1, 2], ...bad, yAxis: { format: { style: 'percent' } } }))).toBe(plain);
  }
  const c = lineChart(host(), {
    ...BOX,
    data: PRICED,
    x: 'n',
    y: 'v',
    yAxis: { format: { style: 'percent' } },
  });
  expect(thrown(() => c.update(bad))).toBe(plain);
});

test('format options throw on dates and categories, where a function is still taken as before', () => {
  const options = { format: { style: 'percent' } } as const;
  const dated = days(2, i => ({ v: i }));
  const throws = (made: () => unknown, message: string) => expect(made).toThrow(message);
  throws(
    () => lineChart.spec({ data: dated, xAxis: options }),
    'lineChart: xAxis.format as options does not apply to dates',
  );
  throws(
    () => barChart.spec({ data: [{ c: 'a', v: 1 }], x: 'c', y: 'v', xAxis: options }),
    'barChart: xAxis.format as options does not apply to categories',
  );
  throws(
    () => barChart.spec({ data: [{ c: 'a', v: 1 }], x: 'c', y: 'v', horizontal: true, yAxis: options }),
    'barChart: yAxis.format as options does not apply to categories',
  );
  throws(
    () => scatterChart.spec({ data: [{ a: 1, t: 'p' }], x: 'a', y: 't', yAxis: options }),
    'scatterChart: yAxis.format as options does not apply to categories',
  );
  throws(
    () =>
      candlestickChart.spec({
        data: [{ day: '2026-11-01', open: 1, high: 2, low: 0, close: 1 }],
        xAxis: options,
      }),
    'candlestickChart: xAxis.format as options does not apply to dates',
  );
  throws(
    () => comboChart.spec({ data: [{ t: 'a', v: 1 }], x: 't', lines: 'v', xAxis: options }),
    'comboChart: xAxis.format as options does not apply to categories',
  );
  expect(() => lineChart.spec({ data: dated, xAxis: { format: String } })).not.toThrow();
  expect(() =>
    barChart.spec({ data: [{ c: 'a', v: 1 }], x: 'c', y: 'v', xAxis: { format: String } }),
  ).not.toThrow();
  const el = host();
  const c = (lineChart as unknown as Loose)(el, { ...BOX, data: PRICED, x: 'n', y: 'v', xAxis: options });
  const shown = el.textContent;
  expect(() => c.update({ data: dated, x: 'date' })).toThrow(
    'lineChart: xAxis.format as options does not apply to dates',
  );
  expect(el.textContent).toBe(shown);
});

test('an update that throws once built keeps the tooltip, the keys and the table on the last good data', async () => {
  const el = host();
  const c = (lineChart as unknown as Loose)(el, {
    ...A11Y_BOX,
    data: PRICED,
    x: 'n',
    y: 'v',
    table: true,
    xAxis: { format: { style: 'percent' } },
  });
  const read = async () => {
    hover(el, 10, 100);
    hover(el, 150, 100);
    const tip = tipRows(el);
    groupOf(el).focus();
    await keys('{End}');
    const spoken = said(el);
    viewData(el).click();
    const table = dataOf(el);
    viewData(el).click();
    (document.activeElement as HTMLElement).blur();
    return { tip, spoken, table };
  };
  const good = await read();
  expect(good.tip).toEqual(['1.9', 'v: 2,350']);
  expect(good.table!.body).toHaveLength(3);
  const words = [
    { c: 'a', v: 7 },
    { c: 'b', v: 8 },
    { c: 'c', v: 9 },
  ];
  const bad: [object, string][] = [
    [{ data: words, x: 'c' }, 'lineChart: xAxis.format as options does not apply to categories'],
    [
      { data: days(3, i => ({ v: i })), x: 'date' },
      'lineChart: xAxis.format as options does not apply to dates',
    ],
    [{ data: words, x: 'c', xAxis: undefined, grid: 'z' }, "grid takes true, false, 'x', 'y' or 'both'"],
    [{ data: words, x: 'c', xAxis: undefined, follow: true }, 'lineChart: follow does not apply to a text x'],
  ];
  for (const [props, message] of bad) {
    expect(() => c.update(props)).toThrow(message);
    expect(await read()).toEqual(good);
  }
});

test('a histogram update that throws once built keeps the keys and the table on the last good data', async () => {
  const el = host();
  const c = histogramChart(el, { ...A11Y_BOX, data: [1, 2, 2, 3], table: true });
  const read = async () => {
    groupOf(el).focus();
    await keys('{End}');
    const spoken = said(el);
    viewData(el).click();
    const table = dataOf(el);
    viewData(el).click();
    return { spoken, table };
  };
  const good = await read();
  expect(good.table!.body.length).toBeGreaterThan(0);
  expect(() => c.update({ data: [100, 500, 900], grid: 'z' as never })).toThrow(
    "grid takes true, false, 'x', 'y' or 'both'",
  );
  expect(await read()).toEqual(good);
});

test.each([
  [
    'lineChart',
    (el: HTMLElement) => lineChart(el, { ...A11Y_BOX, data: PRICED, x: 'n', y: 'v', table: true }),
    { data: [{ n: 1, v: 7 }] },
  ],
  [
    'candlestickChart',
    (el: HTMLElement) => candlestickChart(el, { ...A11Y_BOX, data: candles(), table: true }),
    { data: candles().slice(1) },
  ],
  [
    'histogram',
    (el: HTMLElement) => histogramChart(el, { ...A11Y_BOX, data: [1, 2, 2, 3], table: true }),
    { data: [100, 500, 900] },
  ],
] as const)(
  'a %s update that throws anywhere keeps the keys and the table on the last good text',
  async (_, make, next) => {
    const el = host();
    const c = make(el) as { update(p: object): void };
    const read = async () => {
      groupOf(el).focus();
      await keys('{End}');
      const spoken = said(el);
      viewData(el).click();
      const table = dataOf(el);
      viewData(el).click();
      (document.activeElement as HTMLElement).blur();
      return { spoken, table };
    };
    const good = await read();
    expect(good.table!.body.length).toBeGreaterThan(0);
    const boom = () => {
      throw new Error('boom');
    };
    const bad: [object, string][] = [
      [{ zoom: { min: 5, max: 1 }, yAxis: { format: () => 'rejected' } }, 'zoom() min 5 is above max 1'],
      [{ yAxis: { format: boom } }, 'boom'],
      [{ zoom: true, yAxis: { format: boom } }, 'boom'],
    ];
    for (const [props, message] of bad) {
      expect(() => c.update({ ...next, ...props })).toThrow(message);
      expect(await read()).toEqual(good);
    }
  },
);

test('an error message writes its numbers as in en-US whatever the locale', () => {
  expect(() => histogramChart(host(), { locale: 'ru-RU', data: [1, 2], bins: 2_000_000 })).toThrow(
    '2,000,000 bins are over the limit of 1,000,000',
  );
});

test('adjacent histogram bins keep edges apart in a locale', () => {
  const el = host();
  histogramChart(el, {
    width: 300,
    height: 200,
    margin: ZERO,
    animate: false,
    locale: 'ru-RU',
    data: [1000, 1000.001, 1000.002, 1000.003],
    bins: [1000, 1000.001, 1000.002, 1000.003],
  });
  const tips = new Set<string>();
  for (let x = 2; x < 300; x += 4) {
    hover(el, x, 195);
    if (tipOf(el)()) tips.add(tipRows(el)![0]!);
  }
  expect([...tips]).toEqual([
    nb('1_000 – 1_000,001 · count: 1'),
    nb('1_000,001 – 1_000,002 · count: 1'),
    nb('1_000,002 – 1_000,003 · count: 2'),
  ]);
});

test('empty stays shown over a rule label that covers it', () => {
  const el = host();
  const text = 'a rule label that reaches past the middle';
  const props = {
    ...BOX,
    width: 300,
    data: null,
    yAxis: { domain: [0, 1] as [number, number] },
    rules: [{ y: 0.5, text }],
  };
  lineChart(el, props);
  expect(emptyText(el, text)).toBeDefined();
  const both = host();
  lineChart(both, { ...props, empty: 'No data' });
  expect(emptyText(both, text)).toBeUndefined();
  expect(emptyText(both)!.style.visibility).toBe('');
});

test('empty takes no legend entry, no tooltip and no click hit, and leaves the axes as without it', () => {
  const onClick = vi.fn();
  const layouts: Layout[][] = [[], []];
  const [el, plain] = [host(), host()];
  const c = lineChart(el, {
    ...BOX,
    empty: 'No data',
    legend: true,
    onClick,
    onLayout: l => layouts[0]!.push(l),
  });
  const d = lineChart(plain, { ...BOX, onLayout: l => layouts[1]!.push(l) });
  const blank = lineChart.spec({ empty: 'No data', data: null }).marks.find(m => m.type === 'empty')!;
  for (const k of ['label', 'entries', 'ramp']) expect(blank).not.toHaveProperty(k);
  hover(el, 50, 50);
  hover(plain, 50, 50);
  expect(tipRows(el)).toEqual(tipRows(plain));
  click(el, 50, 50);
  expect(onClick).toHaveBeenCalledWith(null, expect.anything());
  for (const chart of [c, d]) {
    chart.update({
      data: [
        { x: 5, a: 100 },
        { x: 9, a: 300 },
      ],
    });
    chart.update({ data: [] });
  }
  expect(JSON.stringify(layouts[0]!.at(-1))).toBe(JSON.stringify(layouts[1]!.at(-1)));
  expect(emptyText(el)).toBeDefined();
});

test('empty beside a rule keeps the axes the data left, and once the rules go resets them, as without it', () => {
  const layouts: Layout[][] = [[], []];
  const kept: string[] = [];
  for (const [i, empty] of [
    [0, 'No data'],
    [1, undefined],
  ] as const) {
    const c = lineChart(host(), {
      ...BOX,
      empty,
      rules: [{ y: 200 }],
      data: [
        { x: 5, a: 100 },
        { x: 9, a: 300 },
      ],
      onLayout: l => layouts[i]!.push(l),
    });
    c.update({ data: [] });
    kept.push(JSON.stringify(layouts[i]!.at(-1)));
    c.update({ rules: [] });
  }
  expect(kept[0]).toBe(kept[1]);
  expect(JSON.stringify(layouts[0]!.at(-1))).toBe(JSON.stringify(layouts[1]!.at(-1)));
  expect(JSON.stringify(layouts[0]!.at(-1))).not.toBe(kept[0]);
});

test('empty shows once a reveal ends, on the first paint and after the data leaves', async () => {
  const el = host();
  const c = barChart(el, { ...SIZE, empty: 'No data' });
  await vi.waitFor(() => expect(emptyText(el)?.style.visibility).toBe(''));
  c.update({ data: ramp(3) });
  await nextFrame();
  c.update({ data: [] });
  await vi.waitFor(() => expect(emptyText(el)?.style.visibility).toBe(''));
});

test('a donut with center and empty writes only empty while it has no data', () => {
  const el = host();
  const c = pieChart(el, { ...BOX, inner: 0.6, center: 'All', empty: 'No data' });
  expect(emptyText(el)).toBeDefined();
  expect(emptyText(el, 'All')).toBeUndefined();
  c.update({ data: visits(), value: 'visits', text: false });
  expect(emptyText(el)).toBeUndefined();
  expect(emptyText(el, 'All')).toBeDefined();
});

test('types: an axis constant typed with the exported axis types needs no cast', () => {
  const x: XAxisProps = { domain: [0, 'nice'] };
  const y: YAxisProps = { domain: [0, 'nice'] };
  const y2: Y2AxisProps = { domain: ['data', 100], align: 'zero' };
  const data = [{ a: 1, b: 2 }];
  expect(lineChart.spec({ data, y: 'a', y2: 'b', xAxis: x, yAxis: y, y2Axis: y2 }).y).toMatchObject({
    domain: [0, 'nice'],
  });
  expect(barChart.spec({ data, y: 'a', y2: 'b', yAxis: y, y2Axis: y2 }).y).toMatchObject({
    domain: [0, 'nice'],
  });
  const logY: ScaledYAxisProps = { domain: [1, 1000], scale: 'log' };
  const logY2: ScaledY2AxisProps = { scale: 'log' };
  expect(lineChart.spec({ data, y: 'a', y2: 'b', yAxis: logY, y2Axis: logY2 }).y).toMatchObject({
    base: 10,
  });
});

const DAU = days(3, i => ({ dau: i + 1, mau: 10 * (i + 1) }));
const labelled = { field: 'dau', label: 'DAU' } as const;

test('a series given as { field, label } shows the label in the legend, the tooltip and the default description', () => {
  const el = host();
  lineChart(el, { data: DAU, ...BOX, y: [labelled, 'mau'], yAxis: { domain: [0, 40] } });
  expect(entriesOf(el).map(e => e.textContent)).toEqual(['DAU', 'mau']);
  hover(el, 50, 50);
  expect(tipRows(el)).toEqual(['2024-01-02', 'DAU: 2', 'mau: 20']);
  expect(el.querySelector('canvas')!.getAttribute('aria-label')).toBe('date: DAU, mau');

  const mixed = lineChart.spec({ data: DAU, y: ['mau', labelled] });
  expect(mixed.marks.map(m => [m.label, m.group])).toEqual([
    ['mau', 'mau'],
    ['DAU', 'dau'],
  ]);
  expect(mixed.marks.map(m => m.color)).toEqual(
    lineChart.spec({ data: DAU, y: ['mau', 'dau'] }).marks.map(m => m.color),
  );
  expect(lineChart.spec({ data: DAU, y: labelled }).y).toMatchObject({ label: 'DAU' });
  expect(lineChart.spec({ data: DAU, y: 'mau', y2: { field: 'dau', label: 'DAU' } }).y2).toMatchObject({
    label: 'DAU',
  });
});

test('hidden and the legend go by the field name of a labelled series', () => {
  const el = host();
  const onHiddenChange = vi.fn();
  const props = { data: DAU, ...BOX, y: [labelled, 'mau'], colors: [RED, BLUE], onHiddenChange } as const;
  lineChart(el, { ...props, hidden: ['dau'] });
  expect([shows(el, RED), shows(el, BLUE)]).toEqual([false, true]);
  const toggled = host();
  lineChart(toggled, props);
  hideFirst(toggled);
  expect(onHiddenChange).toHaveBeenLastCalledWith(['dau']);
  expect([shows(toggled, RED), shows(toggled, BLUE)]).toEqual([false, true]);
});

test('a labelled series reads its own values: running totals, a log axis and y2 give the text they give unlabelled', () => {
  const rename = (rows: (string | null)[] | undefined, from: string, to: string) =>
    rows?.map(r => r?.replace(`${from}:`, `${to}:`));

  const cumulative = (y: LineChartProps<{ date: string; v: number }[]>['y']) => {
    const el = host();
    lineChart(el, { data: days(3, i => ({ v: [1205, 35, 10][i]! })), y, cumulative: true, ...BOX });
    hover(el, 50, 50);
    return tipRows(el);
  };
  expect(cumulative('v')).toEqual(['2024-01-02', 'v: 1,240 (+35)']);
  expect(cumulative({ field: 'v', label: 'Total' })).toEqual(rename(cumulative('v'), 'v', 'Total'));

  const growth = [{ week: 1, users: 100.123456789012 }];
  const logged = (y: ScatterChartProps<typeof growth>['y']) => {
    const el = host();
    scatterChart(el, {
      data: growth,
      x: 'week',
      y,
      ...BOX,
      xAxis: { domain: [0, 4] },
      yAxis: { scale: 'log', format: String, domain: [1, 1e4] },
    });
    hover(el, 25, 50);
    return tipRows(el);
  };
  expect(logged('users')).toEqual(['users: 1, 100.123456789012']);
  expect(logged({ field: 'users', label: 'Users' })).toEqual(rename(logged('users'), 'users', 'Users'));

  const second = (y2: BarChartProps<{ name: string; p: number; q: number }[]>['y2']) => {
    const el = host();
    barChart(el, {
      data: [{ name: 'a', p: 2, q: 30 }],
      y: 'p',
      y2,
      ...BOX,
      legend: false,
      yAxis: { domain: [0, 4], format: v => `${v} h` },
      y2Axis: { domain: [0, 40], format: v => `${v} mm` },
    });
    hover(el, 70, 90);
    return tipRows(el);
  };
  expect(second('q')).toEqual(['a · q: 30 mm']);
  expect(second({ field: 'q', label: 'Rain' })).toEqual(['a · Rain: 30 mm']);
});

test('two fields labelled alike stay two series, each with its own running total', () => {
  const el = host();
  const data = days(3, i => ({ a: i + 1, b: 10 * (i + 1) }));
  const y = [
    { field: 'a', label: 'Total' },
    { field: 'b', label: 'Total' },
  ] as const;
  lineChart(el, { data, y, cumulative: true, ...BOX, width: 300, height: 300 });
  expect(entriesOf(el).map(e => e.textContent)).toEqual(['Total', 'Total']);
  hover(el, 150, 150);
  expect(tipRows(el)).toEqual(['2024-01-02', 'Total: 3 (+2)', 'Total: 30 (+20)']);
  expect(lineChart.spec({ data, y }).marks.map(m => m.group)).toEqual(['a', 'b']);
});

test("the tooltip's value and text get the label, and an easy chart's format one number", () => {
  const x = Float64Array.of(0, 1, 2);
  const y = Float64Array.of(1, 2, 3);
  const value = vi.fn(String);
  const text = vi.fn(String);
  const options = {
    ...SIZE,
    x: { label: '', domain: [0, 2] },
    y: { label: '', domain: [0, 4] },
  } satisfies Partial<Options>;
  const lined = host();
  plot(lined, {
    ...options,
    marks: [line({ key: 'l', label: 'DAU', group: 'dau', x, y, color: RED })],
    use: [tooltip({ mode: 'x', title: String, value })],
  });
  hover(lined, 50, 50);
  expect(value).toHaveBeenLastCalledWith(2, 'y', 'DAU');
  const dotted = host();
  plot(dotted, {
    ...options,
    marks: [dots({ key: 'd', label: 'DAU', group: 'dau', x, y, r: Float64Array.of(4, 4, 4), color: RED })],
    use: [tooltip({ mode: 'nearest', text })],
  });
  hover(dotted, 50, 50);
  expect(text.mock.lastCall?.[0]).toBe('DAU');

  const format = vi.fn((v: number) => String(v));
  const el = host();
  lineChart(el, { data: DAU, ...BOX, y: [labelled, 'mau'], yAxis: { domain: [0, 40], format } });
  format.mockClear();
  hover(el, 50, 50);
  expect(format.mock.calls).toEqual([[2], [20]]);
  for (const args of format.mock.calls) expect(args).toEqual([expect.any(Number)]);
});

test('an accessor with a label is named by it; a labelled field that is not one throws as a bad name does', () => {
  const spec = lineChart.spec({ data: DAU, y: [{ field: d => d.dau * 2, label: 'Double' }, 'mau'] });
  expect(spec.marks.map(m => [m.label, m.group])).toEqual([
    ['Double', 'Double'],
    ['mau', 'mau'],
  ]);
  expect(lineChart.spec({ data: DAU, y: { field: d => d.dau, label: 'Daily' } }).y).toMatchObject({
    label: 'Daily',
  });

  const messageOf = (f: () => unknown) => {
    try {
      f();
    } catch (e) {
      return (e as Error).message;
    }
    throw new Error('did not throw');
  };
  expect(messageOf(() => lineChart.spec({ data: DAU, y: { field: 'nope', label: 'Nope' } as never }))).toBe(
    messageOf(() => lineChart.spec({ data: DAU, y: 'nope' as never })),
  );
  const unlabelled = messageOf(() => lineChart.spec({ data: DAU, y: { field: 'dau' } as never }));
  expect(unlabelled).toMatch(
    /^lineChart: y \{"field":"dau"\} .+\. The fields are date \(time\), dau \(number\), mau \(number\)\. Pass y as one of these fields\.$/,
  );

  const line = lineChart(host(), { data: DAU, ...BOX, y: 'dau' });
  expect(() => line.update({ data: DAU, ...BOX, y: { field: 'dau' } as never })).toThrow(
    /y \{"field":"dau"\}/,
  );
  const radar = radarChart(host(), { data: LABELLED_DATA, ...BOX, x: 'name', y: 'a' });
  expect(() => radar.update({ data: LABELLED_DATA, ...BOX, x: 'name', y: { field: 'a' } as never })).toThrow(
    /y \{"field":"a"\}/,
  );
  const combo = comboChart(host(), { data: DAU, ...BOX, lines: 'dau' });
  expect(() => combo.update({ data: DAU, ...BOX, lines: { field: 'dau' } as never })).toThrow(
    /lines \{"field":"dau"\}/,
  );
});

test('a labelled accessor named like a field toggles apart from it, and with series the ids are the groups', () => {
  const y = ['mau', { field: (d: (typeof DAU)[0]) => d.dau, label: 'mau' }] as const;
  expect(lineChart.spec({ data: DAU, y }).marks.map(m => [m.label, m.group])).toEqual([
    ['mau', 'mau'],
    ['mau', 'mau (2)'],
  ]);
  const el = host();
  const onHiddenChange = vi.fn();
  lineChart(el, { data: DAU, y, ...BOX, colors: [RED, BLUE], onHiddenChange });
  hideFirst(el);
  expect(onHiddenChange).toHaveBeenLastCalledWith(['mau']);
  hideFirst(el);
  entriesOf(el)[1]!.click();
  expect(onHiddenChange).toHaveBeenLastCalledWith(['mau (2)']);
  expect([shows(el, RED), shows(el, BLUE)]).toEqual([true, false]);

  const long = [
    { x: 1, s: 'a', v: 1 },
    { x: 1, s: 'b', v: 2 },
  ];
  const grouped = lineChart.spec({ data: long, x: 'x', y: { field: 'v', label: 'Value' }, series: 's' });
  expect(grouped.marks.map(m => [m.label, m.group])).toEqual([
    ['a', 'a'],
    ['b', 'b'],
  ]);
  expect(grouped.y).toMatchObject({ label: 'Value' });
});

const LABELLED_DATA = [
  { name: 'p', x: 1, a: 1, b: 2 },
  { name: 'q', x: 2, a: 2, b: 1 },
  { name: 'r', x: 3, a: 3, b: 3 },
];
const NUMBERS = LABELLED_DATA.map(({ x, a, b }) => ({ x, a, b }));
const ALPHA = { field: 'a', label: 'Alpha' } as const;
test.each([
  ['line', (el: HTMLElement) => lineChart(el, { data: NUMBERS, ...BOX, x: 'x', y: [ALPHA, 'b'] })],
  ['area', (el: HTMLElement) => areaChart(el, { data: NUMBERS, ...BOX, x: 'x', y: [ALPHA, 'b'] })],
  ['bar', (el: HTMLElement) => barChart(el, { data: LABELLED_DATA, ...BOX, x: 'name', y: [ALPHA, 'b'] })],
  ['scatter', (el: HTMLElement) => scatterChart(el, { data: NUMBERS, ...BOX, x: 'x', y: ALPHA, y2: 'b' })],
  ['combo', (el: HTMLElement) => comboChart(el, { data: NUMBERS, ...BOX, x: 'x', lines: ALPHA, bars: 'b' })],
  ['radar', (el: HTMLElement) => radarChart(el, { data: LABELLED_DATA, ...BOX, x: 'name', y: [ALPHA, 'b'] })],
] as const)('%s shows the label of a labelled series in its legend', (_, draw) => {
  const el = host();
  draw(el);
  expect(
    entriesOf(el)
      .map(e => e.textContent)
      .sort(),
  ).toEqual(['Alpha', 'b']);
});

test('types: a series takes { field, label } where it names a series, and nowhere else', () => {
  type Row = { date: string; api: number; lag: number | null; note: string; open: number };
  const rows: Row[] = [];
  lineChart.spec({ data: rows, y: [{ field: 'api', label: 'API' }, 'lag'] });
  lineChart.spec({ data: rows, y: { field: d => d.api, label: 'API' }, y2: { field: 'lag', label: 'Lag' } });
  // @ts-expect-error a text field is not a y, labelled or not
  lineChart.spec({ data: rows, y: { field: 'note', label: 'Note' } });
  // @ts-expect-error a label is required beside the field
  lineChart.spec({ data: rows, y: { field: 'api' } });
  const columns = { t: [] as number[], '2024': [] as number[], name: [] as string[] };
  lineChart.spec({ data: columns, x: 't', y: { field: '2024', label: 'This year' } });
  // @ts-expect-error not a column of numbers
  lineChart.spec({ data: columns, y: { field: 'name', label: 'Name' } });
  lineChart.spec({ y: { field: 'api', label: 'API' } });
  const later = lineChart(host(), {});
  later.update({ data: rows, y: [{ field: 'api', label: 'API' }] });
  areaChart.spec({ data: rows, y: [{ field: 'api', label: 'API' }] });
  barChart.spec({ data: rows, y: { field: 'api', label: 'API' } });
  comboChart.spec({
    data: rows,
    lines: { field: 'api', label: 'API' },
    y2Bars: [{ field: 'lag', label: 'Lag' }],
  });
  radarChart.spec({ data: rows, x: 'note', y: [{ field: 'api', label: 'API' }] });
  scatterChart.spec({ data: rows, y: 'note' });
  scatterChart.spec({ data: rows, y: { field: 'note', label: 'Note' } });
  scatterChart.spec({ data: rows, y: 'api', r: 'lag', errorBars: { low: 'lag', high: d => d.api } });
  // @ts-expect-error r takes a field, not a labelled one
  scatterChart.spec({ data: rows, r: { field: 'lag', label: 'Lag' } });
  // @ts-expect-error error bounds take a field, not a labelled one
  lineChart.spec({ data: rows, y: 'api', errorBars: { low: { field: 'lag', label: 'Lag' }, high: 'api' } });
  barChart.spec({ data: rows, y: 'api', errorBars: { low: 'lag', high: 'api' } });
  // @ts-expect-error error bounds take a field, not a labelled one
  barChart.spec({ data: rows, y: 'api', errorBars: { low: 'lag', high: { field: 'api', label: 'API' } } });
  pieChart.spec({ data: rows, value: 'api' });
  // @ts-expect-error a pie's value is not a series
  pieChart.spec({ data: rows, value: { field: 'api', label: 'API' } });
  candlestickChart.spec({ data: rows, open: 'open' });
  // @ts-expect-error a price is not a series
  candlestickChart.spec({ data: rows, open: { field: 'open', label: 'Open' } });
});

const textOf = (build: Build<never>, props: object) => {
  const b = build(props as never, {
    source: source((props as { data?: Data }).data) as Source<never>,
    theme: light,
    memo: (_name, _deps, make) => make(),
  });
  b.adopt?.();
  return b.text!;
};

test('an easy chart makes its text without a tooltip: a time chart its date title, a combo its snapping', () => {
  const dated = textOf(xy('lineChart') as Build<never>, { data: days(3, i => ({ v: i })), tooltip: false });
  expect(dated.mode === 'x' && dated.title(Date.UTC(2024, 0, 3))).toBe('2024-01-03');
  const combo = textOf(comboBuild as Build<never>, { data: ramp(3), lines: 'a', tooltip: false });
  expect(combo.mode === 'x' && combo.snap!(0.8)).toBe(1);
});

test('a slice gives its name, value and share as cells, and a heatmap cell its column, row and value', () => {
  const pie = textOf(pieBuild as Build<never>, { data: visits(), value: 'visits', locale: 'ru-RU' });
  if (pie.mode !== 'nearest') throw new Error('pie is not nearest');
  expect(pie.text('direct', 0.5, 0.5, 1, 'visits')).toBe('direct: 1');
  expect(pie.cells!('direct', 0.5, 0.5, 1, 'visits')).toEqual([
    { header: 'source', value: 'direct' },
    { header: 'visits', value: '1' },
    { header: 'share', value: '50\u00a0%' },
  ]);
  const thirds = textOf(pieBuild as Build<never>, { data: [1, 6, 1] });
  if (thirds.mode !== 'nearest') throw new Error('pie is not nearest');
  expect(thirds.cells!('', 0.5, 0.5, 0, 'value')[2]).toEqual({ header: 'share', value: '12%' });
  const huge = textOf(pieBuild as Build<never>, { data: [Number.MAX_VALUE, Number.MAX_VALUE] });
  if (huge.mode !== 'nearest') throw new Error('pie is not nearest');
  expect(huge.cells!('', 0.5, 0.5, 0, 'value')[2]).toEqual({ header: 'share', value: '50%' });
  const reused = Float64Array.of(1, 1);
  const before = textOf(pieBuild as Build<never>, { data: reused });
  if (before.mode !== 'nearest') throw new Error('pie is not nearest');
  expect(before.cells!('', 0.5, 0.5, 0, 'value')[2]).toEqual({ header: 'share', value: '50%' });
  reused[0] = 3;
  const after = textOf(pieBuild as Build<never>, { data: reused });
  if (after.mode !== 'nearest') throw new Error('pie is not nearest');
  expect(after.cells!('', 0.5, 0.5, 0, 'value')[2]).toEqual({ header: 'share', value: '75%' });
  const cells = textOf(heatmapBuild as Build<never>, {
    data: [{ d: 'a', h: 'b', v: 1234.5 }],
    x: 'd',
    y: 'h',
    value: 'v',
  });
  if (cells.mode !== 'nearest') throw new Error('heatmap is not nearest');
  expect(cells.text('v', 0, 0, 0, 'v')).toBe('a · b · v: 1,234.5');
  expect(cells.cells!('v', 0, 0, 0, 'v')).toEqual([
    { header: 'd', value: 'a' },
    { header: 'h', value: 'b' },
    { header: 'v', value: '1,234.5' },
  ]);
});

const NEAREST_BUILDS: [string, Build<never>, object][] = [
  ['scatterChart', xy('scatterChart', 'scatter') as Build<never>, { data: ramp(3) }],
  ['barChart', xy('barChart', 'bar') as Build<never>, { data: ramp(3) }],
  ['pieChart', pieBuild as Build<never>, { data: visits(), value: 'visits' }],
  ['funnelChart', funnelBuild as Build<never>, { data: visits(), value: 'visits' }],
  ['radialBarChart', radialBarBuild as Build<never>, { data: visits(), value: 'visits' }],
  ['radarChart', radarBuild as Build<never>, { data: ratings(), x: 'feature', y: ['a', 'b'] }],
  [
    'heatmapChart',
    heatmapBuild as Build<never>,
    { data: [{ d: 'a', h: 'b', v: 1 }], x: 'd', y: 'h', value: 'v' },
  ],
  ['histogramChart', buildHistogram as Build<never>, { data: [1, 2, 3] }],
  ['cumulative histogramChart', buildHistogram as Build<never>, { data: [1, 2, 3], cumulative: true }],
  ['boxPlotChart', buildBoxPlot as Build<never>, { data: [1, 2, 3] }],
  [
    'candlestickChart',
    candlestickBuild as Build<never>,
    { data: [{ t: 0, o: 1, h: 2, l: 0, c: 1 }], x: 't', open: 'o', high: 'h', low: 'l', close: 'c' },
  ],
  ['sankeyChart', sankeyBuild as Build<never>, { data: [{ source: 'a', target: 'b', value: 1 }] }],
  ['treemapChart', treemapBuild as Build<never>, { data: disk() }],
  ['sunburstChart', sunburstBuild as Build<never>, { data: disk() }],
];

test.each(NEAREST_BUILDS)(
  '%s gives the values its tooltip text holds as cells under headers',
  (_, build, props) => {
    const t = textOf(build, props);
    if (t.mode !== 'nearest') throw new Error('not nearest');
    for (const row of [0, 1]) {
      const args = ['L', 0, 1, row, 'L'] as const;
      const text = t.text(...args);
      const cells = t.cells!(...args);
      expect(cells.length).toBeGreaterThanOrEqual(2);
      for (const c of cells) {
        expect(typeof c.header).toBe('string');
        if (c.header !== 'share') expect(text).toContain(c.value);
      }
    }
  },
);

const plotText = { mode: 'x', title: String, value: String } as const;
/** Each kind with its props, and the props that leave a11y out. */
const A11Y_KINDS: [string, unknown, object, object][] = [
  ...LOCALE_KINDS.map(([name, chart, given]): [string, unknown, object, object] =>
    name === 'mount'
      ? [
          name,
          chart,
          { ...given, use: [tooltip(plotText), a11y(plotText)] },
          { ...given, use: [tooltip(plotText)] },
        ]
      : [name, chart, given, { ...given, a11y: false }],
  ),
  [
    'scatterChart with ticks',
    scatterChart,
    { data: ROWS, shape: 'tick' },
    { data: ROWS, shape: 'tick', a11y: false },
  ],
];
const A11Y_BOX = { width: 300, height: 200, animate: false };
/** Tabs from just before the chart until focus leaves the elements before its plot. */
async function tabTo(el: HTMLElement) {
  const before = el.parentNode!.insertBefore(document.createElement('button'), el);
  before.focus();
  for (let i = 0; i < 10 && document.activeElement !== groupOf(el); i++) await userEvent.tab();
  before.remove();
  return document.activeElement;
}

test.each(A11Y_KINDS)(
  "%s is reached by Tab and announces on Right the tooltip's text there; a11y: false leaves no trace",
  async (_, chart, given, without) => {
    const el = host();
    (chart as Loose)(el, { ...A11Y_BOX, ...given });
    expect(await tabTo(el)).toBe(groupOf(el));
    expect(await keys('{ArrowRight}')).toBe(true);
    expect(said(el).join('')).not.toBe('');
    expect(said(el)).toEqual(tipRows(el));

    const [on, off] = [host(), host()];
    (chart as Loose)(on, { ...A11Y_BOX, ...given });
    (chart as Loose)(off, { ...A11Y_BOX, ...without });
    expect(off.querySelector('[role=group], [aria-live], canvas[aria-hidden]')).toBeNull();
    groupOf(on).remove();
    on.querySelector('canvas')!.removeAttribute('aria-hidden');
    expect(off.innerHTML).toBe(on.innerHTML);
  },
);

test('a combo chart steps along x and reads its lines and its bars', async () => {
  const el = host();
  comboChart(el, { ...A11Y_BOX, data: ROWS, bars: 'a', lines: 'b' });
  groupOf(el).focus();
  await keys('{ArrowRight}');
  expect(said(el)).toEqual(['1,000.25', 'a: 1,234.5', 'b: 2,345.75']);
  await keys('{ArrowRight}');
  expect(said(el)).toEqual(['2,000.5', 'a: 2,345.75', 'b: 1,234.5']);
});

test('a combo chart of an unsorted x with gaps reads, rings and reports the same bar on each key', async () => {
  const data = { n: [null, 3, 1, null, 2], v: [99, 30, 10, 99, 20] };
  for (const stack of [false, true]) {
    const el = host();
    const onHover = vi.fn();
    comboChart(el, { ...A11Y_BOX, data, x: 'n', bars: 'v', stack, onHover });
    const ring = groupOf(el).querySelector<HTMLElement>('div[style*="border-radius"]')!;
    groupOf(el).focus();
    for (const [key, row] of [
      ['{Home}', 2],
      ['{ArrowRight}', 4],
      ['{ArrowRight}', 1],
    ] as const) {
      await keys(key);
      expect(said(el)).toEqual([String(data.n[row]), `v: ${data.v[row]}`]);
      const { hit } = onHover.mock.lastCall![0]!;
      expect(hit.row).toBe(row);
      expect(parseFloat(ring.style.left)).toBeCloseTo(hit.px, 0);
    }
  }
});

test('a stacked combo bar drawn wholly outside the y domain is not stepped to', async () => {
  const el = host();
  const onHover = vi.fn();
  comboChart(el, {
    ...A11Y_BOX,
    data: [{ n: 1, a: 10, b: 2 }],
    x: 'n',
    bars: ['a', 'b'],
    stack: true,
    yAxis: { domain: [0, 5] },
    onHover,
  });
  groupOf(el).focus();
  await keys('{ArrowRight}');
  expect(said(el)).toEqual(['1', 'a: 10', 'b: 2']);
  expect(onHover.mock.lastCall![0]!.hit.row).toBe(0);
  const calls = onHover.mock.calls.length;
  await keys('{ArrowDown}');
  expect(said(el)).toEqual(['1', 'a: 10', 'b: 2']);
  expect(onHover.mock.calls.length).toBe(calls);
});

test('with tooltip: false a time chart announces a date and a combo reads the snapped row', async () => {
  const dated = host();
  lineChart(dated, { ...A11Y_BOX, data: days(3, i => ({ v: i })), tooltip: false });
  groupOf(dated).focus();
  await keys('{ArrowRight}', '{ArrowRight}');
  expect(said(dated)).toEqual(['2024-01-02', 'v: 1']);
  const combo = host();
  comboChart(combo, { ...A11Y_BOX, data: ROWS, bars: 'a', lines: 'b', tooltip: false });
  groupOf(combo).focus();
  await keys('{ArrowRight}', '{ArrowRight}');
  expect(said(combo)).toEqual(['2,000.5', 'a: 2,345.75', 'b: 1,234.5']);
});

test('the label a screen reader gets is on the group alone, and update({ a11y }) turns it off and on', () => {
  const el = host();
  const heard = () => [...el.querySelectorAll('[aria-label]')].filter(e => !e.closest('[aria-hidden=true]'));
  const c = lineChart(el, { ...A11Y_BOX, data: ROWS, description: 'Sales' });
  expect(heard()).toEqual([groupOf(el)]);
  expect(groupOf(el).getAttribute('aria-label')).toBe('Sales');
  const first = c.chart;
  c.update({ a11y: false });
  expect(c.chart).not.toBe(first);
  expect(el.querySelector('[role=group]')).toBeNull();
  expect(heard()).toEqual([el.querySelector('canvas')]);
  c.update({ a11y: true });
  expect(heard()).toEqual([groupOf(el)]);
});

test('mount() takes a11y() as a feature', async () => {
  const el = host();
  mount(el, { ...explicit(), description: 'Half', use: [a11y({ mode: 'x', title: String, value: String })] });
  expect(groupOf(el).getAttribute('aria-label')).toBe('Half');
  groupOf(el).focus();
  await keys('{ArrowRight}');
  expect(said(el)).toEqual([String(XS[0]), 'a: 0.5']);
});

/** A tip whose text starts with `p`, so a test can tell which closure wrote it. */
const tipFrom = (p: string) =>
  ({ mode: 'x', title: (x: number) => `${p}${x}`, value: (y: number) => `${p}${y}` }) as const;
const press = (el: HTMLElement, key = 'ArrowRight') =>
  groupOf(el).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

test('mount() given a11y: tip reads as with use: [a11y(tip)], and update turns it off and on and keeps a new tip of one mode', async () => {
  const [prop, used] = [host(), host()];
  const m = mount(prop, { ...explicit(), description: 'Half', a11y: tipFrom('p') });
  mount(used, { ...explicit(), description: 'Half', use: [a11y(tipFrom('p'))] });
  for (const el of [prop, used]) {
    expect(groupOf(el).tabIndex).toBe(0);
    expect(groupOf(el).getAttribute('aria-label')).toBe('Half');
    groupOf(el).focus();
    expect(await keys('{ArrowRight}')).toBe(true);
  }
  expect(said(prop)).toEqual(['p0', 'a: p0.5']);
  expect(said(prop)).toEqual(said(used));

  const first = m.chart;
  m.update({ a11y: tipFrom('q') });
  expect(m.chart).toBe(first);
  press(prop);
  expect(said(prop)).toEqual([`q${XS[1]}`, 'a: q0.5']);

  m.update({ a11y: undefined });
  expect(prop.querySelector('[role=group], [aria-live], canvas[aria-hidden]')).toBeNull();
  m.update({ a11y: tipFrom('q') });
  const back = m.chart;
  expect(groupOf(prop).textContent).toContain('Left and right arrows step along x');
  m.update({ a11y: { mode: 'nearest', text: label => label } });
  expect(m.chart).not.toBe(back);
  expect(groupOf(prop).textContent).toContain('Left and right arrows step through the rows.');
});

test('mount() keeps the tip it drew with when an update with a new tip throws', () => {
  const el = host();
  const m = mount(el, { ...explicit(), a11y: tipFrom('p') });
  expect(() => m.update({ a11y: tipFrom('q'), grid: 'z' as never })).toThrow();
  press(el);
  expect(said(el)).toEqual(['p0', 'a: p0.5']);
});

test('mount() given table: tip or { tip, label, x } shows the View data button, and update turns it off and on', () => {
  const el = host();
  const m = mount(el, { ...explicit(), table: tipFrom('p') });
  expect(viewData(el).textContent).toBe('View data');
  viewData(el).click();
  expect(dataOf(el)!.head).toEqual(['', 'a']);
  expect(dataOf(el)!.body[0]).toEqual(['p0', 'p0.5']);

  m.update({ table: undefined });
  expect(viewData(el)).toBeNull();
  m.update({ table: { tip: tipFrom('q'), label: 'Rows', x: 'day' } });
  expect(viewData(el).textContent).toBe('Rows');
  viewData(el).click();
  expect(dataOf(el)!.head).toEqual(['day', 'a']);
  expect(dataOf(el)!.body[0]).toEqual(['q0', 'q0.5']);

  const kept = m.chart;
  m.update({ table: { tip: tipFrom('r'), label: 'Rows', x: 'day' } });
  expect(m.chart).toBe(kept);
  expect(dataOf(el)!.body[0]).toEqual(['r0', 'r0.5']);
  m.update({ table: { tip: tipFrom('r'), label: 'Values', x: 'day' } });
  expect(m.chart).not.toBe(kept);
  expect(viewData(el).textContent).toBe('Values');
});

test('mount() given a new table tip of the same mode redraws the open table on the page it shows', () => {
  const el = host();
  const xs = Float64Array.from({ length: 150 }, (_, i) => i);
  const marks = [line({ key: 'a', label: 'a', x: xs, y: new Float64Array(150).fill(0.5), color: RED })];
  const m = mount(el, { ...explicit(), marks, table: tipFrom('p') });
  viewData(el).click();
  [...el.querySelectorAll('button')].find(b => b.textContent === 'Next')!.click();
  expect(dataOf(el)!.body[0]).toEqual(['p100', 'p0.5']);
  const kept = m.chart;
  m.update({ table: tipFrom('q') });
  expect(m.chart).toBe(kept);
  expect(viewData(el).getAttribute('aria-expanded')).toBe('true');
  expect(dataOf(el)!.body[0]).toEqual(['q100', 'q0.5']);
  expect(el.textContent).toContain('Rows 101–150 of 150');
});

test("an easy chart's open table shows a new y format at once", () => {
  const el = host();
  const data = [
    { x: 0, y: 1 },
    { x: 1, y: 2 },
  ];
  const c = lineChart(el, {
    ...A11Y_BOX,
    data,
    x: 'x',
    y: 'y',
    table: true,
    yAxis: { format: v => `${v} kg` },
  });
  viewData(el).click();
  expect(dataOf(el)!.body[0]![1]).toBe('1 kg');
  c.update({ yAxis: { format: v => `${v} lb` } });
  expect(dataOf(el)!.body[0]![1]).toBe('1 lb');
});

test('an update whose formatter throws for an open table row throws and keeps the last working text, on mount() as on an easy chart', () => {
  const failing = () => {
    throw new Error('no text');
  };
  const [plain, easy] = [host(), host()];
  const m = mount(plain, { ...explicit(), table: tipFrom('p') });
  const c = lineChart(easy, {
    ...A11Y_BOX,
    data: [
      { x: 0, y: 1 },
      { x: 1, y: 2 },
    ],
    x: 'x',
    y: 'y',
    table: true,
    yAxis: { format: v => `${v} kg` },
  });
  viewData(plain).click();
  viewData(easy).click();
  expect(() => m.update({ table: { ...tipFrom('p'), value: failing } })).toThrow('no text');
  expect(() => c.update({ yAxis: { format: failing } })).toThrow('no text');
  for (const el of [plain, easy]) {
    expect(viewData(el).getAttribute('aria-expanded')).toBe('false');
    viewData(el).click();
  }
  expect(dataOf(plain)!.body[0]![0]).toBe('p0');
  expect(dataOf(easy)!.body[0]![1]).toBe('1 kg');
  m.update({ table: tipFrom('q') });
  expect(dataOf(plain)!.body[0]![0]).toBe('q0');
});

test('mount() given a11y or table both as a prop and in use installs both', () => {
  const el = host();
  mount(el, {
    ...explicit(),
    a11y: tipFrom('p'),
    table: tipFrom('p'),
    use: [a11y(tipFrom('p')), tableOf(tipFrom('p'))],
  });
  expect(el.querySelectorAll('[role=group]')).toHaveLength(2);
  expect(el.querySelectorAll('button[aria-expanded]')).toHaveLength(2);
});

const dotted = () => [
  dots({ key: 'a', label: 'a', x: XS, y: HALF, r: new Float64Array(11).fill(3), color: RED }),
  dots({ key: 'b', label: 'b', x: XS, y: QUARTER, r: new Float64Array(11).fill(3), color: BLUE }),
];
const counted = () => {
  const made = { features: 0, updates: 0 };
  const probe: Feature = () => (made.features++, { update: () => void made.updates++, destroy() {} });
  return { made, probe };
};

test('mount() given tooltip shows its text, and a new tip of one mode is read by the open tooltip and the next on the same chart', () => {
  const el = host();
  const m = mount(el, { ...explicit(), tooltip: tipFrom('p') });
  const [chart, canvas] = [m.chart, el.querySelector('canvas')];
  hover(el, 100, 50);
  expect(tipRows(el)).toEqual([`p${5 * DAY}`, 'a: p0.5']);

  const sized = (names: string[]) =>
    ({
      mode: 'x',
      title: (x: number) => names[x / DAY]!,
      value: (y: number) => `${y * 100}%`,
      snap: (x: number) => Math.floor(x / DAY / 2) * 2 * DAY,
    }) as const;
  const names = Array.from({ length: 11 }, (_, i) => `arm ${i}`);
  m.update({ tooltip: sized(names) });
  expect(tipRows(el)).toEqual(['arm 4', 'a: 50%']);
  hover(el, 130, 50);
  expect(tipRows(el)).toEqual(['arm 6', 'a: 50%']);
  m.update({ tooltip: sized(names.map(n => n.toUpperCase())) });
  expect(tipRows(el)).toEqual(['ARM 6', 'a: 50%']);
  m.update({ tooltip: tipFrom('q') });
  expect(tipRows(el)).toEqual([`q${6.5 * DAY}`, 'a: q0.5']);
  expect([m.chart, el.querySelector('canvas')]).toEqual([chart, canvas]);

  const near = (p: string) =>
    ({ mode: 'nearest', text: (label: string, x: number) => `${p}${label} ${x / DAY}` }) as const;
  m.update({ tooltip: near('p'), marks: dotted() });
  const rebuilt = m.chart;
  expect(rebuilt).not.toBe(chart);
  hover(el, 100, 50);
  expect(tipRows(el)).toEqual(['pa 5']);
  m.update({ tooltip: near('q') });
  expect(tipRows(el)).toEqual(['qa 5']);
  expect(m.chart).toBe(rebuilt);

  m.update({ tooltip: undefined });
  expect(tipRows(el)).toBeUndefined();
  hover(el, 100, 50);
  expect(tipRows(el)).toBeUndefined();
});

test('mount() given one tip as tooltip, a11y and table reads a new one in all three, and an equal copy runs no feature update()', () => {
  const el = host();
  const { made, probe } = counted();
  const all = (tip: ReturnType<typeof tipFrom>) => ({ tooltip: tip, a11y: tip, table: tip });
  const p = tipFrom('p');
  const m = mount(el, { ...explicit(), ...all(p), use: [probe] });
  hover(el, 100, 50);
  viewData(el).click();
  const updates = made.updates;
  m.update(all({ ...p }));
  expect(made).toEqual({ features: 1, updates });
  m.update(all(tipFrom('q')));
  expect(made.features).toBe(1);
  expect(tipRows(el)).toEqual([`q${5 * DAY}`, 'a: q0.5']);
  expect(dataOf(el)!.body[0]).toEqual(['q0', 'q0.5']);
  press(el);
  expect(said(el)).toEqual(['q0', 'a: q0.5']);
});

test('mount() given only a11y runs no feature update() for a new tip of the same mode', () => {
  const { made, probe } = counted();
  const m = mount(host(), { ...explicit(), a11y: tipFrom('p'), use: [probe] });
  const updates = made.updates;
  m.update({ a11y: tipFrom('q') });
  expect(made).toEqual({ features: 1, updates });
});

test('mount() keeps the tooltip it drew with when an update with a new tip throws, or its formatter throws on the open tooltip', () => {
  const el = host();
  const m = mount(el, { ...explicit(), tooltip: tipFrom('p') });
  expect(() => m.update({ tooltip: tipFrom('q'), grid: 'z' as never })).toThrow();
  hover(el, 100, 50);
  expect(tipRows(el)).toEqual([`p${5 * DAY}`, 'a: p0.5']);
  const failing = () => {
    throw new Error('no text');
  };
  expect(() => m.update({ tooltip: { ...tipFrom('q'), title: failing } })).toThrow('no text');
  hover(el, 100, 50);
  expect(tipRows(el)).toEqual([`p${5 * DAY}`, 'a: p0.5']);
});

test('mount() given tooltip both as a prop and in use installs both', () => {
  const el = host();
  mount(el, { ...explicit(), tooltip: tipFrom('p'), use: [tooltip(tipFrom('p'))] });
  expect([...el.querySelectorAll('div')].filter(d => d.style.zIndex === '100')).toHaveLength(2);
});

test("mount() puts an app's legend before the tooltip: an entry pointed at focuses its series and hides the tip, which the plot brings back", () => {
  const el = host();
  mount(el, {
    ...explicit(),
    marks: twoLines(),
    dim: 0.3,
    tooltip: tipFrom('p'),
    use: [legend({ toggle: false }), grab],
  });
  const focus = vi.spyOn(grabbed, 'focus');
  const shown = tipOf(el);
  hover(el, 100, 50);
  expect(shown()).toBe(true);
  const entry = entriesOf(el)[1]!;
  entry.dispatchEvent(new PointerEvent('pointermove', middleOf(entry)));
  expect([shown(), focus.mock.lastCall?.[0]]).toEqual([false, 'b']);
  hover(el, 100, 50);
  expect([shown(), focus.mock.lastCall?.[0]]).toEqual([true, 'a']);
});

test.each(['x', 'nearest'] as const)(
  'mount(): a %s tooltip pinned while the pointer is on a legend entry reads a new tip where it is, and the entry keeps the focus',
  mode => {
    const el = host();
    const tip = (p: string) =>
      mode === 'x' ? tipFrom(p) : ({ mode: 'nearest', text: (label: string) => `${p}${label}` } as const);
    const m = mount(el, {
      ...explicit(),
      marks: mode === 'x' ? twoLines() : dotted(),
      dim: 0.3,
      tooltip: tip('p'),
      use: [legend({ toggle: false }), grab],
    });
    // The legend looks up the entry under the pointer with elementFromPoint, which finds nothing off-screen.
    el.scrollIntoView();
    const focus = vi.spyOn(grabbed, 'focus');
    hover(el, 100, 50);
    click(el, 100, 50);
    const entry = entriesOf(el)[1]!;
    entry.dispatchEvent(new PointerEvent('pointermove', middleOf(entry)));
    const [calls, place] = [focus.mock.calls.length, tipBox(el).style.transform];
    expect(focus.mock.lastCall?.[0]).toBe('b');
    m.update({ tooltip: tip('q') });
    expect(tipRows(el)).toEqual(mode === 'x' ? [`q${5 * DAY}`, 'a: q0.5', 'b: q0.25'] : ['qa']);
    expect([tipOf(el)(), tipBox(el).style.transform, focus.mock.calls.length]).toEqual([true, place, calls]);
  },
);

test('mount(): a nearest tooltip pinned on coincident dots keeps the dot it was pinned on when its text changes under a legend entry of the other series', () => {
  const el = host();
  const tip = (p: string) => ({ mode: 'nearest', text: (label: string) => `${p}${label}` }) as const;
  const r = new Float64Array(11).fill(3);
  const m = mount(el, {
    ...explicit(),
    marks: [
      dots({ key: 'a', label: 'a', x: XS, y: HALF, r, color: RED }),
      dots({ key: 'b', label: 'b', x: XS, y: HALF, r, color: BLUE }),
    ],
    dim: 0.3,
    tooltip: tip('p'),
    use: [legend({ toggle: false }), grab],
  });
  el.scrollIntoView();
  hover(el, 100, 50);
  click(el, 100, 50);
  const pinned = tipRows(el)!;
  expect(pinned).toHaveLength(1);
  for (const entry of entriesOf(el)) {
    entry.dispatchEvent(new PointerEvent('pointermove', middleOf(entry)));
    m.update({ tooltip: tip('q') });
    expect(tipRows(el)).toEqual(pinned.map(r => r.replace('p', 'q')));
    m.update({ tooltip: tip('p') });
  }
});

/** Each kind with table on. */
const TABLE_KINDS: [string, unknown, object][] = [
  ...LOCALE_KINDS.map(([name, chart, given]): [string, unknown, object] =>
    name === 'mount'
      ? [name, chart, { ...given, use: [tableOf(plotText)] }]
      : [name, chart, { ...given, table: true }],
  ),
  ['scatterChart with ticks', scatterChart, { data: ROWS, shape: 'tick', table: true }],
];

test.each(TABLE_KINDS)('%s with table shows its data in a table', (_, chart, given) => {
  const el = host();
  const c = (chart as Loose)(el, { ...A11Y_BOX, ...given });
  viewData(el).click();
  const shown = dataOf(el)!;
  expect(shown.body.length).toBeGreaterThan(0);
  expect(shown.body.flat().join('|')).toMatch(/1,?234\.5|1,?000\.25/);
  if (_ === 'mount') return;
  c.update({ table: false });
  expect(viewData(el)).toBeNull();
});

test("a bar chart's table has a row per category, each series in its own column", () => {
  const el = host();
  const data = [
    { m: 'Jan', a: 10, b: 12 },
    { m: 'Feb', a: 20, b: 22 },
  ];
  barChart(el, { ...A11Y_BOX, data, x: 'm', y: ['a', 'b'], table: true });
  viewData(el).click();
  expect(dataOf(el)).toMatchObject({
    head: ['m', 'a', 'b'],
    body: [
      ['Jan', '10', '12'],
      ['Feb', '20', '22'],
    ],
  });
});

test("a bar chart's table gives two fields of one label a column each, keeps the categories in order and hides paging on one page", () => {
  const el = host();
  const data = [
    { m: 'Jan', a: 10, b: 12 },
    { m: 'Feb', b: 22 },
    { m: 'Mar', a: 30, b: 32 },
  ];
  const y = [
    { field: 'a', label: 'Sales' },
    { field: 'b', label: 'Sales' },
  ] as const;
  barChart(el, { ...A11Y_BOX, data, x: 'm', y: [...y], table: true });
  viewData(el).click();
  expect(dataOf(el)).toMatchObject({
    head: ['m', 'Sales', 'Sales'],
    body: [
      ['Jan', '10', '12'],
      ['Feb', '', '22'],
      ['Mar', '30', '32'],
    ],
  });
  const next = [...el.querySelectorAll('button')].find(b => b.textContent === 'Next')!;
  expect(next.checkVisibility()).toBe(false);
});

test("a bar chart's table keeps x in one column when the x axis's title is a series' label", () => {
  const el = host();
  const data = [
    { m: 'Jan', a: 10, b: 12 },
    { m: 'Feb', a: 20, b: 22 },
  ];
  barChart(el, {
    ...A11Y_BOX,
    data,
    x: 'm',
    xAxis: { label: 'Sales' },
    y: [
      { field: 'a', label: 'Sales' },
      { field: 'b', label: 'Cost' },
    ],
    table: true,
  });
  viewData(el).click();
  expect(dataOf(el)).toMatchObject({
    head: ['Sales', 'Sales', 'Cost'],
    body: [
      ['Jan', '10', '12'],
      ['Feb', '20', '22'],
    ],
  });
});

test("a heatmap's and a pie's table head their cells and give each value a cell of its own", () => {
  const heat = host();
  heatmapChart(heat, {
    ...A11Y_BOX,
    ...(LOCALE_KINDS.find(([n]) => n === 'heatmapChart')![2] as object),
    table: true,
  } as never);
  viewData(heat).click();
  expect(dataOf(heat)).toEqual({
    caption: expect.any(String),
    head: ['d', 'h', 'v'],
    body: [
      ['a', 'b', '1,234.5'],
      ['b', 'b', '1,234.75'],
    ],
  });
  const pie = host();
  pieChart(pie, { ...A11Y_BOX, data: PARTS.data, label: 'n', value: 'v', table: true });
  viewData(pie).click();
  expect(dataOf(pie)).toEqual({
    caption: expect.any(String),
    head: ['n', 'v', 'share'],
    body: [
      ['a', '1,234.5', '34%'],
      ['b', '2,345.75', '66%'],
    ],
  });
});

test('with tooltip off a time chart lists dates, and a combo with tooltip and a11y off lists every x of its series', () => {
  const dated = host();
  lineChart(dated, { ...A11Y_BOX, data: days(3, i => ({ v: i })), tooltip: false, table: true });
  viewData(dated).click();
  expect(dataOf(dated)!.head).toEqual(['date', 'v']);
  expect(dataOf(dated)!.body).toEqual([
    ['2024-01-01', '0'],
    ['2024-01-02', '1'],
    ['2024-01-03', '2'],
  ]);
  const combo = host();
  const data: { date: string; a?: number; b?: number }[] = [
    ...days(2, i => ({ a: i + 1 })),
    ...days(3, i => ({ b: i + 10 })).slice(1),
  ];
  comboChart(combo, { ...A11Y_BOX, data, bars: 'a', lines: 'b', tooltip: false, a11y: false, table: true });
  viewData(combo).click();
  expect(dataOf(combo)!.body).toEqual([
    ['2024-01-01', '1', ''],
    ['2024-01-02', '2', '11'],
    ['2024-01-03', '', '12'],
  ]);
});

test('toBlob of a WebGL scatter asked a few frames later has its dot, which the live layer has lost by then', async () => {
  const el = host();
  // On screen, or the page never shows the frame and the layer keeps its drawing.
  el.style.cssText = 'position:fixed;left:0;top:0';
  const data = Array.from({ length: 30_000 }, () => ({ h: 5, w: 5 }));
  const chart = scatterChart(el, { data, ...BOX, ...DOMAINS, colors: [RED] });
  onTestFinished(() => {
    chart.destroy();
    el.remove();
  });
  expect(el.querySelectorAll('canvas')).toHaveLength(2);
  expect(pixel(el, 50, 50, 1)).toEqual([255, 0, 0, 255]);
  await twoFrames();
  expect(pixel(el, 50, 50, 1)[3]).toBe(0);
  expect((await decode(await toBlob(chart, { scale: 1 }))).at(50, 50)).toEqual([255, 0, 0, 255]);
});

test("toBlob takes an easy chart's handle, and exports the chart a feature toggle put in its place", async () => {
  const el = host();
  const data = [
    { x: 0, a: 1, b: 2 },
    { x: 10, a: 3, b: 4 },
  ];
  const c = lineChart(el, {
    width: 300,
    height: 200,
    animate: false,
    data,
    y: ['a', 'b'],
    colors: [RED, BLUE],
    legend: false,
  });
  expect((await decode(await toBlob(c, { scale: 1 }))).width).toBe(300);
  const before = c.chart;
  c.update({ legend: true });
  expect(c.chart).not.toBe(before);
  const png = await decode(await toBlob(c, { scale: 1 }));
  const swatch = [...el.querySelectorAll('span')].find(s => s.style.backgroundColor)!;
  const [o, r] = [el.firstElementChild!.getBoundingClientRect(), swatch.getBoundingClientRect()];
  expect(png.at(r.left - o.left + r.width / 2, r.top - o.top + r.height / 2)).toEqual([255, 0, 0, 255]);
  await expect(toBlob(before)).rejects.toThrow(/not registered with this copy/);
});

test('whenSettled of an easy chart with animate: false resolves at once, and of one that animates waits', async () => {
  const data = [
    { x: 0, a: 1 },
    { x: 10, a: 3 },
  ];
  const charts = [
    lineChart(host(), { width: 300, height: 200, data, y: 'a', animate: false }),
    lineChart(host(), { width: 300, height: 200, data, y: 'a' }),
  ];
  const settled = charts.map(c => {
    const state = { done: false };
    void whenSettled(c).then(() => (state.done = true));
    return state;
  });
  await new Promise(r => setTimeout(r));
  expect(settled.map(s => s.done)).toEqual([true, false]);
});

test("whenSettled takes an easy chart's handle and waits on the chart a feature toggle put in its place", async () => {
  const el = host();
  const c = lineChart(el, {
    width: 300,
    height: 200,
    data: [
      { x: 0, a: 1, b: 2 },
      { x: 10, a: 3, b: 4 },
    ],
    y: ['a', 'b'],
    colors: [RED, BLUE],
    legend: false,
  });
  const picture = () => {
    const canvas = el.querySelector('canvas')!;
    return canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data.join();
  };
  const before = c.chart;
  const waiting = whenSettled(c);
  c.update({ legend: true });
  expect(c.chart).not.toBe(before);
  const entering = picture();
  await waiting;
  const settled = picture();
  expect(settled).not.toBe(entering);
  await new Promise(r => setTimeout(r, 400));
  expect(picture()).toBe(settled);
  await expect(whenSettled(before)).rejects.toThrow(/^whenSettled: this chart is not registered/);
});

test('whenSettled right after the class dark goes on the page resolves on the repaint it queued, with no frame run', async () => {
  switched();
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
  onTestFinished(() => void vi.useRealTimers());
  const el = host();
  const c = lineChart(el, { ...BOX, data: BOTH, y: 'sun', colors: ['var(--s)'] });
  const lit = (channel: 1 | 2) => {
    const canvas = el.querySelector('canvas')!;
    const data = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
    return data.some((v, i) => i % 4 === channel && v > 200 && data[i + (channel === 1 ? 1 : -1)]! < 50);
  };
  expect([lit(1), lit(2)]).toEqual([true, false]);
  document.documentElement.classList.add('dark');
  onTestFinished(() => document.documentElement.classList.remove('dark'));
  await whenSettled(c);
  expect([lit(1), lit(2)]).toEqual([false, true]);
});

type Got = {
  key?: string;
  group?: string;
  row?: number;
  source?: number;
  x: number;
  y: number;
  value?: number;
};
type Handlers = { onClick: NonNullable<Base['onClick']>; onHover: NonNullable<Base['onHover']> };
/** Every distinct hit that clicks across the chart give, after checking that hovers give the same ones. */
const hitsOf = (draw: (el: HTMLElement, on: Handlers) => unknown): Got[] => {
  const el = host();
  const id = (h: Got) => `${h.key}/${h.row}/${h.source}`;
  const [clicked, hovered] = [new Map<string, Got>(), new Set<string>()];
  const got = (h: Hit & { mark: Mark }): Got => ({
    key: h.mark.key,
    group: h.mark.group,
    row: h.row,
    source: h.source,
    x: h.x,
    y: h.y,
    value: h.value,
  });
  draw(el, {
    onClick: h => h && clicked.set(id(got(h)), got(h)),
    onHover: v => v?.hit && hovered.add(id(got(v.hit))),
  });
  for (let y = 1; y < 100; y += 3)
    for (let x = 1; x < 100; x += 3) {
      click(el, x, y);
      hover(el, x, y);
    }
  expect([...hovered].sort()).toEqual([...clicked.keys()].sort());
  return [...clicked.values()];
};
const sourcesOf = (hits: Got[]) => [...new Set(hits.map(h => h.source!))].sort((a, b) => a - b);

test('scatterChart hits name their row in the data, with series, a missing x and an unsorted x', () => {
  const data = [
    { x: null, y: 9, s: 'a' },
    { x: 3, y: 30, s: 'b' },
    { x: 1, y: 10, s: 'a' },
    { x: 2, y: 20, s: 'b' },
    { x: 0, y: 0, s: 'a' },
  ];
  const hits = hitsOf((el, on) => scatterChart(el, { data, x: 'x', y: 'y', series: 's', ...BOX, ...on }));
  for (const h of hits) expect(data[h.source!]).toEqual({ x: h.x, y: h.y, s: h.group });
  expect(sourcesOf(hits)).toEqual([1, 2, 3, 4]);
  expect(hits.some(h => h.row !== h.source)).toBe(true);

  const pairs: [number, number][] = [
    [2, 8],
    [0, 2],
    [1, 5],
  ];
  const paired = hitsOf((el, on) => scatterChart(el, { data: pairs, ...BOX, ...on }));
  for (const h of paired) expect(pairs[h.source!]).toEqual([h.x, h.y]);
  expect(sourcesOf(paired)).toEqual([0, 1, 2]);
});

test('barChart hits name their row in the data, dodged and stacked, the last row of a category winning', () => {
  const data = [
    { c: 'p', s: 'a', v: 1 },
    { c: 'q', s: 'b', v: 2 },
    { c: 'p', s: 'b', v: 3 },
    { c: null, s: 'a', v: 9 },
    { c: 'q', s: 'a', v: 4 },
    { c: 'p', s: 'a', v: 5 },
  ];
  for (const stack of [false, true]) {
    const hits = hitsOf((el, on) =>
      barChart(el, { data, x: 'c', y: 'v', series: 's', stack, ...BOX, legend: false, ...on }),
    );
    for (const h of hits) {
      const row = data[h.source!]!;
      expect([row.c, row.s, row.v]).toEqual([['p', 'q'][h.row!], h.group, h.value ?? h.y]);
    }
    expect(sourcesOf(hits)).toEqual([1, 2, 4, 5]);
  }

  const columns = { c: [null, 'p', 'q'], v: [9, 1, 2] };
  const wide = hitsOf((el, on) => barChart(el, { data: columns, x: 'c', y: 'v', ...BOX, ...on }));
  for (const h of wide) expect([h.source, columns.v[h.source!]]).toEqual([h.row! + 1, h.y]);
  expect(sourcesOf(wide)).toEqual([1, 2]);

  const numbers = [5, 3, 8];
  const listed = hitsOf((el, on) => barChart(el, { data: numbers, ...BOX, ...on }));
  for (const h of listed) expect(numbers[h.source!]).toBe(h.y);
  expect(sourcesOf(listed)).toEqual([0, 1, 2]);
});

test('comboChart bars give their row in the data as source, with a missing x', () => {
  const data = { n: [null, 5, 1, null, 3], v: [1000, 50, 10, 1000, 30], w: [9, 5, 1, 9, 3] };
  for (const stack of [false, true]) {
    const hits = hitsOf((el, on) =>
      comboChart(el, {
        data,
        x: 'n',
        bars: 'v',
        lines: 'w',
        stack,
        ...BOX,
        legend: false,
        xAxis: { domain: [0, 6] },
        yAxis: { domain: [0, 50] },
        ...on,
      }),
    );
    for (const h of hits)
      expect([h.source, data.n[h.source!], data.v[h.source!]]).toEqual([h.row, h.x, h.value ?? h.y]);
    expect(sourcesOf(hits)).toEqual([1, 2, 4]);
  }
});

test('pie, funnel, radial bar, radar and candlestick hits give the row they draw as source', () => {
  const data = [
    { name: 'a', n: 3 },
    { name: 'b', n: 5 },
    { name: 'c', n: 2 },
  ];
  for (const chart of [pieChart, funnelChart, radialBarChart]) {
    const hits = hitsOf((el, on) =>
      chart(el, { data, label: 'name', value: 'n', ...BOX, legend: false, ...on }),
    );
    for (const h of hits) expect(data[h.source!]!.name).toBe(['a', 'b', 'c'][h.row!]);
    expect(sourcesOf(hits)).toEqual([0, 1, 2]);
  }
  const spokes = [
    { k: 'a', p: 4, q: 1 },
    { k: 'b', p: 4, q: 1 },
    { k: 'c', p: 4, q: 1 },
  ];
  const radar = hitsOf((el, on) => radarChart(el, { data: spokes, x: 'k', y: ['p', 'q'], ...BOX, ...on }));
  for (const h of radar) expect(h.source).toBe(h.row);
  expect(sourcesOf(radar)).toEqual([0, 1, 2]);
  const days = ['2024-01-01', '2024-01-02', '2024-01-03'];
  const candles = days.map((day, i) => ({ day, open: i, close: i + 2, low: i - 1, high: i + 3 }));
  const candle = hitsOf((el, on) => candlestickChart(el, { data: candles, x: 'day', ...BOX, ...on }));
  for (const h of candle) expect(Date.parse(candles[h.source!]!.day)).toBe(h.x);
  expect(sourcesOf(candle)).toEqual([0, 1, 2]);
});

test('a heatmap cell gives the row it shows, the last of those at the cell', () => {
  const data = [
    { x: 'a', y: 'u', v: 2 },
    { x: 'a', y: 'u', v: 9 },
    { x: null, y: 'u', v: 7 },
    { x: 'b', y: 'u', v: 1 },
  ];
  let shown: Hover | undefined;
  const hits = hitsOf((el, on) =>
    heatmapChart(el, {
      data,
      ...BOX,
      ...on,
      onHover: v => {
        on.onHover(v);
        if (v?.hit?.row === 0) shown = v;
      },
    }),
  );
  expect(hits.map(h => [h.row, h.source]).sort((a, b) => a[0]! - b[0]!)).toEqual([
    [0, 1],
    [1, 3],
  ]);
  expect(shown?.hit).toMatchObject({ row: 0, source: 1 });
  const el = host();
  heatmapChart(el, { data, ...BOX, legend: false });
  hover(el, 25, 50);
  expect(tipRows(el)).toEqual(['a · u · v: 9']);
});

test('a sankey link gives its row in the data, counted with the rows dropped for a missing end; a node gives none', () => {
  const data = [
    { from: null, to: 'b', n: 5 },
    { from: 'a', to: 'b', n: 3 },
  ];
  const hits = hitsOf((el, on) =>
    sankeyChart(el, { data, source: 'from', target: 'to', value: 'n', ...BOX, ...on }),
  );
  expect(hits.filter(h => h.row! >= 2).map(h => h.source)).toEqual([1]);
  const nodes = hits.filter(h => h.row! < 2);
  expect(nodes.length).toBeGreaterThan(0);
  for (const h of nodes) expect(h).toHaveProperty('source', undefined);
});

test('a histogram bin, a box plot group, a treemap and a sunburst node give no source', () => {
  const tree = {
    name: 'r',
    children: [
      { name: 'a', value: 1 },
      { name: 'b', value: 2 },
    ],
  };
  const bins = hitsOf((el, on) =>
    histogramChart(el, { data: [1, 1, 9], bins: 4, cumulative: true, ...BOX, ...on }),
  );
  expect(bins.map(h => [h.row, h.x]).sort((a, b) => a[0]! - b[0]!)).toEqual([
    [0, 2],
    [1, 4],
    [2, 6],
    [3, 8],
  ]);
  for (const h of bins) expect(h).toHaveProperty('source', undefined);
  const charts: ((el: HTMLElement, on: Handlers) => unknown)[] = [
    (el, on) =>
      boxPlotChart(el, {
        data: [
          { g: 'a', v: 1 },
          { g: 'a', v: 3 },
          { g: 'b', v: 2 },
        ],
        x: 'g',
        y: 'v',
        ...BOX,
        ...on,
      }),
    (el, on) => treemapChart(el, { data: tree, ...BOX, ...on }),
    (el, on) => sunburstChart(el, { data: tree, ...BOX, ...on }),
  ];
  for (const draw of charts) {
    const hits = hitsOf(draw);
    expect(hits.length).toBeGreaterThan(0);
    for (const h of hits) expect(h).toHaveProperty('source', undefined);
  }
});

test('onHover gives the new source when new data moves the row under a pointer at rest and leaves its dot as drawn', () => {
  type Row = { s?: string; x: number; y: number };
  const cases: { props: { series?: 's' }; before: Row[]; after: Row[] }[] = [
    {
      props: {},
      before: [
        { x: 0, y: 0 },
        { x: 10, y: 10 },
      ],
      after: [
        { x: Number.NaN, y: 5 },
        { x: 0, y: 0 },
        { x: 10, y: 10 },
      ],
    },
    {
      props: { series: 's' },
      before: [
        { s: 'a', x: 0, y: 0 },
        { s: 'a', x: 10, y: 10 },
        { s: 'b', x: 5, y: 5 },
      ],
      after: [
        { s: 'a', x: 0, y: 0 },
        { s: 'b', x: 5, y: 5 },
        { s: 'a', x: 10, y: 10 },
      ],
    },
  ];
  for (const { props, before, after } of cases) {
    const el = host();
    const onHover = vi.fn();
    const c = scatterChart(el, {
      data: before,
      x: 'x',
      y: 'y',
      ...props,
      ...BOX,
      ...DOMAINS,
      colors: [RED, BLUE],
      legend: false,
      onHover,
    });
    hover(el, 99, 1);
    expect(onHover.mock.lastCall![0].hit).toMatchObject({ x: 10, y: 10, source: 1 });
    const calls = onHover.mock.calls.length;
    c.update({ data: after });
    expect(onHover.mock.calls.length).toBe(calls + 1);
    expect(onHover.mock.lastCall![0].hit).toMatchObject({ x: 10, y: 10, source: 2 });
    expect(after[onHover.mock.lastCall![0].hit.source]).toMatchObject({ x: 10, y: 10 });
  }
});

test('onHover turned off, the pointer leaving and onHover back on with new data gives no stale hit', () => {
  const before = [
    { x: 0, y: 0 },
    { x: 10, y: 10 },
  ];
  const after = [{ x: Number.NaN, y: 5 }, ...before];
  const el = host();
  const first = vi.fn();
  const c = scatterChart(el, {
    data: before,
    x: 'x',
    y: 'y',
    ...BOX,
    ...DOMAINS,
    legend: false,
    onHover: first,
  });
  hover(el, 99, 1);
  expect(first.mock.lastCall![0].hit).toMatchObject({ x: 10, y: 10, source: 1 });
  c.update({ onHover: undefined });
  el.firstElementChild!.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
  const second = vi.fn();
  c.update({ onHover: second, data: after });
  expect(second).not.toHaveBeenCalled();
  hover(el, 99, 1);
  expect(second.mock.lastCall![0].hit).toMatchObject({ x: 10, y: 10, source: 2 });
});

test('onHover turned off from onLayout while a hover is queued gives no stale hit when it is back on', () => {
  const before = [
    { x: 0, y: 0 },
    { x: 10, y: 10 },
  ];
  const el = host();
  const first = vi.fn();
  const onLayout = vi.fn();
  const c = scatterChart(el, {
    data: before,
    x: 'x',
    y: 'y',
    ...BOX,
    ...DOMAINS,
    legend: false,
    onHover: first,
    onLayout,
  });
  hover(el, 99, 1);
  expect(first.mock.lastCall![0].hit).toMatchObject({ x: 10, y: 10, source: 1 });
  const calls = first.mock.calls.length;
  onLayout.mockImplementationOnce(() => c.update({ onHover: undefined }));
  c.update({ data: [{ x: Number.NaN, y: 5 }, ...before], height: 120 });
  expect(onLayout).toHaveBeenCalledTimes(2);
  expect(first).toHaveBeenCalledTimes(calls);
  el.firstElementChild!.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
  const second = vi.fn();
  c.update({ onHover: second, data: [{ x: Number.NaN, y: 5 }, { x: Number.NaN, y: 5 }, ...before] });
  expect(second).not.toHaveBeenCalled();
});

test('a row the data does not have gives no source, and spec() passes onClick and onHover as given', () => {
  let answer: number | undefined;
  const build: Build<ControllerProps & { data: number[] }> = (_, { theme }) => ({
    options: {
      ...SIZE,
      theme,
      marks: [dots({ key: 'd', x: [0, 1, 2], y: [0, 1, 2], r: [4, 4, 4], color: RED })],
    },
    features: null,
    use: () => [],
    rowOf: () => answer,
  });
  const onClick = vi.fn();
  const el = host();
  create(el, { data: [1, 2, 3], onClick }, build);
  for (const [given, source] of [
    [-1, undefined],
    [3, undefined],
    [1.5, undefined],
    [Number.NaN, undefined],
    [undefined, undefined],
    [2, 2],
  ] as const) {
    answer = given;
    click(el, 50, 50);
    expect(onClick.mock.lastCall![0]).toMatchObject({ row: 1 });
    expect(onClick.mock.lastCall![0].source).toBe(source);
  }

  const [f, g] = [vi.fn(), vi.fn()];
  expect(barChart.spec({ data: [1, 2], onClick: f, onHover: g })).toMatchObject({ onClick: f, onHover: g });
});

const RISE = [
  { x: 0, y: 0 },
  { x: 10, y: 100 },
];
const TWO = [
  { c: 'a', v: 20 },
  { c: 'b', v: 100 },
];
const withAxes: [string, (el: HTMLElement, p: object) => PublicChart<object>, object][] = [
  ['lineChart', lineChart as never, { data: RISE, x: 'x', y: 'y' }],
  ['areaChart', areaChart as never, { data: RISE, x: 'x', y: 'y' }],
  ['barChart', barChart as never, { data: TWO, x: 'c', y: 'v' }],
  ['scatterChart', scatterChart as never, { data: RISE, x: 'x', y: 'y' }],
  [
    'comboChart',
    comboChart as never,
    { data: TWO.map(r => ({ ...r, w: r.v / 2 })), x: 'c', bars: 'v', lines: 'w' },
  ],
  ['histogramChart', histogramChart as never, { data: [1, 9, 9, 9, 9, 9, 9, 9] }],
  [
    'boxPlotChart',
    boxPlotChart as never,
    {
      data: [1, 2, 3, 4, 5].flatMap(v => [
        { g: 'a', v },
        { g: 'b', v: v * 20 },
      ]),
      x: 'g',
      y: 'v',
    },
  ],
  ['candlestickChart', candlestickChart as never, { data: candles(), x: 'date' }],
  [
    'heatmapChart',
    heatmapChart as never,
    {
      data: [
        { x: 'a', y: 1, v: 1 },
        { x: 'b', y: 1, v: 2 },
        { x: 'b', y: 2, v: 3 },
      ],
      x: 'x',
      y: 'y',
      value: 'v',
    },
  ],
];
/** An opaque grey, as the tick marks are drawn, which no series colour is. */
const grey = (p: number[]) => p[3] === 255 && p[0]! < 200 && p[0] === p[1] && p[1] === p[2];
const KEPT = { width: 300, height: 200, animate: false, legend: false };
/** The axis text of a chart: tick labels and titles, by the side they are drawn on. */
const axisTextOf = (el: HTMLElement) => {
  const divs = [...el.querySelectorAll('div')].filter(d => !d.children.length && d.textContent);
  const by = (f: (t: string) => boolean) => divs.filter(d => f(d.style.transform)).map(d => d.textContent);
  return {
    xTicks: by(t => /^translate\(-50%(, 0px)?\)$/.test(t)),
    xTitle: by(t => t === 'translate(-50%, -100%)'),
    yTicks: by(t => t.startsWith('translate(-100%')),
    yTitle: by(t => t.includes('rotate(-90deg)')),
  };
};
/** Device pixels of the grid's colour in the column just inside the plot's left edge. */
const gridAt = (el: HTMLElement, layout: Layout) => tall(columnOf(el, layout.margin.left + 2), light.grid);
const shownAndHidden = (
  draw: (el: HTMLElement, p: object) => PublicChart<object>,
  props: object,
  hide: object,
) =>
  [{}, hide].map(extra => {
    const el = host();
    const onLayout = vi.fn<(layout: Layout) => void>();
    draw(el, { ...props, ...KEPT, onLayout, ...extra });
    return {
      el,
      layout: onLayout.mock.lastCall![0],
      text: axisTextOf(el),
      named: el.querySelector('canvas')!.getAttribute('aria-label'),
    };
  });

test.each(withAxes)(
  '%s with yAxis: false draws no y text, title or grid lines, keeps x and narrows the left margin',
  (_, draw, props) => {
    const [shown, hidden] = shownAndHidden(draw, { ...props, yAxis: { label: 'up' } }, { yAxis: false });
    expect(shown!.text.yTicks.length).toBeGreaterThan(0);
    expect(shown!.text.yTitle).toEqual(['up']);
    expect(gridAt(shown!.el, shown!.layout)).toBeGreaterThan(0);
    expect(hidden!.text.yTicks).toEqual([]);
    expect(hidden!.text.yTitle).toEqual([]);
    expect(gridAt(hidden!.el, hidden!.layout)).toBe(0);
    expect(hidden!.text.xTicks.length).toBeGreaterThan(0);
    expect(hidden!.layout.margin.left).toBe(14);
    expect(shown!.layout.margin.left).toBeGreaterThan(14);
    expect(shown!.named).toContain('up');
    expect(hidden!.named).toBe(shownAndHidden(draw, props, {})[0]!.named);
  },
);

test.each(withAxes)(
  '%s with xAxis: false draws no x text, title or tick marks, keeps y and its grid, and narrows the bottom margin',
  (_, draw, props) => {
    const [shown, hidden] = shownAndHidden(draw, { ...props, xAxis: { label: 'across' } }, { xAxis: false });
    const ticks = (s: typeof shown) => {
      const { el, layout } = s!;
      const below = layout.height - layout.margin.bottom + 2;
      return Array.from({ length: layout.width }, (_, x) => pixel(el, x, below)).filter(grey).length;
    };
    expect(shown!.text.xTicks.length).toBeGreaterThan(0);
    expect(shown!.text.xTitle).toEqual(['across']);
    expect(ticks(shown)).toBeGreaterThan(0);
    expect(hidden!.text.xTicks).toEqual([]);
    expect(hidden!.text.xTitle).toEqual([]);
    expect(ticks(hidden)).toBe(0);
    expect(hidden!.text.yTicks).toEqual(shown!.text.yTicks);
    expect(gridAt(hidden!.el, hidden!.layout)).toBeGreaterThan(0);
    expect([shown!.layout.margin.bottom, hidden!.layout.margin.bottom]).toEqual([44, 26]);
    expect(shown!.named).toContain('across');
    expect(hidden!.named).toBe(shownAndHidden(draw, props, {})[0]!.named);
  },
);

test.each(withAxes)(
  '%s writes no axis title it was not given and keeps no room for one, and its description still names the axes',
  (_, draw, props) => {
    const spec = (draw as unknown as { spec(p: object): Options }).spec(props);
    const names = { xAxis: { label: spec.x!.label }, yAxis: { label: spec.y!.label } };
    const [none] = shownAndHidden(draw, props, {});
    const [given] = shownAndHidden(draw, { ...props, ...names }, {});
    const [empty] = shownAndHidden(draw, { ...props, xAxis: { label: '' }, yAxis: { label: '' } }, {});
    const [, off] = shownAndHidden(
      draw,
      { ...props, ...names },
      { xAxis: { label: false }, yAxis: { label: false } },
    );
    expect([none!.text.xTitle, none!.text.yTitle]).toEqual([[], []]);
    expect([given!.text.xTitle, given!.text.yTitle]).toEqual(
      [[spec.x!.label], [spec.y!.label]].map(t => t.filter(Boolean)),
    );
    for (const same of [empty!, off!]) {
      expect(same.text).toEqual(none!.text);
      expect(same.layout.margin).toEqual(none!.layout.margin);
    }
    expect(none!.layout.margin.bottom).toBe(26);
    expect(given!.layout.margin.bottom).toBe(44);
    expect(given!.layout.margin.left > none!.layout.margin.left).toBe(!!spec.y!.label);
    expect(none!.named).toBe(given!.named);
    expect(off!.named).toBe(given!.named);
  },
);

test('a histogram, a box plot, a candlestick and a heatmap name their axes as before and title none of them', () => {
  const named = (o: Options) => [o.x!.label, o.x!.title, o.y!.label, o.y!.title];
  expect(named(histogramChart.spec({ data: [1, 2, 2] }))).toEqual(['value', false, 'count', false]);
  expect(named(histogramChart.spec({ data: [1, 2, 2], cumulative: 'share' }))).toEqual([
    'value',
    false,
    'cumulative share',
    false,
  ]);
  expect(named(boxPlotChart.spec({ data: [1, 2, 3] }))).toEqual(['', undefined, 'value', false]);
  expect(named(candlestickChart.spec({ data: candles(), x: 'date' }))).toEqual([
    'date',
    false,
    '',
    undefined,
  ]);
  const heat = [{ x: 'a', y: 'p', v: 1 }];
  expect(named(heatmapChart.spec({ data: heat, x: 'x', y: 'y', value: 'v' }))).toEqual([
    'x',
    false,
    'y',
    false,
  ]);
  expect(named(heatmapChart.spec({ data: heat, x: 'x', y: 'y', value: 'v', xAxis: { label: 'X' } }))).toEqual(
    ['X', undefined, 'y', false],
  );
});

test("an xy chart's axes are titled only by a label or a single series' own label, on wide and long data", () => {
  const titles = (o: Options) => [o.x!.label, o.x!.title, o.y!.label, o.y!.title, o.y2?.label, o.y2?.title];
  const wide = [
    { x: 1, a: 2, b: 3, c: 4 },
    { x: 2, a: 3, b: 4, c: 5 },
  ];
  const long = [
    { x: 1, s: 'p', v: 2 },
    { x: 2, s: 'q', v: 3 },
  ];
  for (const chart of [lineChart, areaChart, barChart, scatterChart] as const) {
    const one = chart.spec({ data: wide, x: 'x', y: 'a' });
    expect(titles(one)).toEqual(['x', false, 'a', false, undefined, undefined]);
    expect(titles(chart.spec({ data: wide, x: 'x', y: { field: 'a', label: 'Apples' } }))).toEqual([
      'x',
      false,
      'Apples',
      undefined,
      undefined,
      undefined,
    ]);
    expect(
      titles(chart.spec({ data: wide, x: 'x', y: { field: 'a', label: 'Apples' }, yAxis: { label: false } })),
    ).toEqual(['x', false, 'Apples', false, undefined, undefined]);
    expect(
      titles(chart.spec({ data: wide, x: 'x', y: 'a', xAxis: { label: 'Day' }, yAxis: { label: 'Up' } })),
    ).toEqual(['Day', undefined, 'Up', undefined, undefined, undefined]);
    expect(titles(chart.spec({ data: wide, x: 'x', y: 'a', yAxis: { label: '' } }))).toEqual([
      'x',
      false,
      '',
      undefined,
      undefined,
      undefined,
    ]);
    expect(titles(chart.spec({ data: wide, x: r => r.x, y: r => r.a }))).toEqual([
      '',
      undefined,
      '',
      undefined,
      undefined,
      undefined,
    ]);
    expect(titles(chart.spec({ data: [3, 1, 2] }))).toEqual([
      '',
      undefined,
      'value',
      false,
      undefined,
      undefined,
    ]);
    expect(titles(chart.spec({ data: long, x: 'x', y: 'v', series: 's' }))).toEqual([
      'x',
      false,
      'v',
      false,
      undefined,
      undefined,
    ]);
    expect(
      titles(chart.spec({ data: long, x: 'x', y: { field: 'v', label: 'Volume' }, series: 's' })),
    ).toEqual(['x', false, 'Volume', undefined, undefined, undefined]);
  }
  for (const chart of [lineChart, areaChart, barChart] as const) {
    expect(titles(chart.spec({ data: wide, x: 'x', y: ['a', { field: 'b', label: 'Bees' }] }))).toEqual([
      'x',
      false,
      '',
      undefined,
      undefined,
      undefined,
    ]);
    expect(titles(chart.spec({ data: wide, x: 'x', y: 'a', y2: 'b' }))).toEqual([
      'x',
      false,
      'a',
      false,
      'b',
      false,
    ]);
    expect(titles(chart.spec({ data: wide, x: 'x', y: 'a', y2: { field: 'b', label: 'Bees' } }))).toEqual([
      'x',
      false,
      'a',
      false,
      'Bees',
      undefined,
    ]);
    expect(
      titles(
        chart.spec({
          data: wide,
          x: 'x',
          y: 'a',
          y2: { field: 'b', label: 'Bees' },
          y2Axis: { label: false },
        }),
      ),
    ).toEqual(['x', false, 'a', false, 'Bees', false]);
    expect(
      titles(chart.spec({ data: wide, x: 'x', y: 'a', y2: ['b', 'c'], y2Axis: { label: 'More' } })),
    ).toEqual(['x', false, 'a', false, 'More', undefined]);
  }
  expect(titles(lineChart.spec({ data: wide, x: 'x', y: 'a', yAxis: { scale: 'log' } }))).toEqual([
    'x',
    false,
    'a',
    false,
    undefined,
    undefined,
  ]);
  expect(
    titles(
      lineChart.spec({ data: wide, x: 'x', y: { field: 'a', label: 'Apples' }, yAxis: { scale: 'log' } }),
    ),
  ).toEqual(['x', false, 'Apples', undefined, undefined, undefined]);
  const days = [{ d: '2026-11-01', a: 1 }];
  expect(titles(lineChart.spec({ data: days, x: 'd', y: 'a' }))).toEqual([
    'd',
    false,
    'a',
    false,
    undefined,
    undefined,
  ]);
  expect(titles(lineChart.spec({ data: days, x: 'd', y: 'a', xAxis: { label: 'Day' } }))).toEqual([
    'Day',
    undefined,
    'a',
    false,
    undefined,
    undefined,
  ]);
  const text = [{ x: 1, t: 'p' }];
  expect(titles(scatterChart.spec({ data: text, x: 'x', y: 't' }))).toEqual([
    'x',
    false,
    't',
    false,
    undefined,
    undefined,
  ]);
  expect(titles(scatterChart.spec({ data: text, x: 'x', y: { field: 't', label: 'Kind' } }))).toEqual([
    'x',
    false,
    'Kind',
    undefined,
    undefined,
    undefined,
  ]);
  expect(
    titles(
      lineChart.spec({
        data: [] as { a: number; b: number }[],
        y: { field: 'a', label: 'Apples' },
        y2: { field: 'b', label: 'Bees' },
      }),
    ),
  ).toEqual(['', undefined, 'Apples', undefined, 'Bees', undefined]);
  expect(
    titles(
      lineChart.spec({
        data: [] as { a: number }[],
        y: { field: 'a', label: 'Apples' },
        yAxis: { label: false },
      }),
    ),
  ).toEqual(['', undefined, 'Apples', false, undefined, undefined]);
  expect(titles(lineChart.spec({ data: [] as { a: number; b: number }[], y: 'a', y2: 'b' }))).toEqual([
    '',
    undefined,
    '',
    undefined,
    'b',
    false,
  ]);
  expect(
    titles(
      lineChart.spec({ data: [] as { a: number; b: number }[], y: [{ field: 'a', label: 'Apples' }, 'b'] }),
    ),
  ).toEqual(['', undefined, '', undefined, undefined, undefined]);
});

test("update() keeps a single series' own label as the y title from no rows to rows and back, unless label is false", () => {
  const el = host();
  const onLayout = vi.fn<(layout: Layout) => void>();
  const rows = [] as { x: number; a: number }[];
  const c = lineChart(el, { ...KEPT, data: rows, x: 'x', y: { field: 'a', label: 'Apples' }, onLayout });
  const now = () => [axisTextOf(el).yTitle, onLayout.mock.lastCall![0].margin.left];
  const empty = now();
  expect(empty[0]).toEqual(['Apples']);
  c.update({
    data: [
      { x: 0, a: 1 },
      { x: 1, a: 2 },
    ],
  });
  expect(now()).toEqual(empty);
  c.update({ data: rows });
  expect(now()).toEqual(empty);
  c.update({ yAxis: { label: false } });
  const off = now();
  expect(off[0]).toEqual([]);
  expect(off[1]).toBeLessThan(empty[1] as number);
  c.update({
    data: [
      { x: 0, a: 1 },
      { x: 1, a: 2 },
    ],
  });
  expect(now()).toEqual(off);
  c.update({ data: rows });
  expect(now()).toEqual(off);
});

test("horizontal bars title the values by the series' own label or xAxis.label, and the categories by yAxis.label", () => {
  const titles = (o: Options) => [o.x!.label, o.x!.title, o.y!.label, o.y!.title];
  const bars = (p: object) => titles(barChart.spec({ data: TWO, x: 'c', horizontal: true, ...p }));
  expect(bars({ y: 'v' })).toEqual(['v', false, 'c', false]);
  expect(bars({ y: { field: 'v', label: 'Votes' } })).toEqual(['Votes', undefined, 'c', false]);
  expect(bars({ y: { field: 'v', label: 'Votes' }, xAxis: { label: false } })).toEqual([
    'Votes',
    false,
    'c',
    false,
  ]);
  expect(bars({ y: 'v', xAxis: { label: 'Share' }, yAxis: { label: 'Team' } })).toEqual([
    'Share',
    undefined,
    'Team',
    undefined,
  ]);
  expect(bars({ y: 'v', xAxis: { label: false }, yAxis: { label: false } })).toEqual([
    'v',
    false,
    'c',
    false,
  ]);
  const el = host();
  barChart(el, { ...KEPT, data: TWO, x: 'c', y: { field: 'v', label: 'Votes' }, horizontal: true });
  expect([axisTextOf(el).xTitle, axisTextOf(el).yTitle]).toEqual([['Votes'], []]);
  expect(el.querySelector('canvas')!.getAttribute('aria-label')).toBe('Votes by c: Votes');
});

test('an axis with no title still heads the tooltip and the table with its name', () => {
  const el = host();
  scatterChart(el, { ...A11Y_BOX, data: RISE, x: 'x', y: 'y', table: true });
  expect(axisTextOf(el).xTitle).toEqual([]);
  expect(el.querySelector('canvas')!.getAttribute('aria-label')).toBe('y by x: y');
  viewData(el).click();
  expect(dataOf(el)).toMatchObject({ head: ['x', 'y'] });
  const bars = host();
  barChart(bars, { ...A11Y_BOX, data: TWO, x: 'c', y: 'v', xAxis: { label: false }, table: true });
  viewData(bars).click();
  expect(dataOf(bars)).toMatchObject({ head: ['c', 'v'] });
  const tipWith = (draw: (at: HTMLElement) => unknown) => {
    const at = host();
    draw(at);
    return textsOf(at)[1];
  };
  const off = { xAxis: { label: false }, yAxis: { label: false } } as const;
  const dots = { ...A11Y_BOX, data: RISE, x: 'x' as const, y: 'y' as const };
  expect(tipWith(at => scatterChart(at, dots))).toBe('y: 10, 100');
  expect(tipWith(at => scatterChart(at, { ...dots, ...off }))).toBe('y: 10, 100');
  const columns = { ...A11Y_BOX, data: TWO, x: 'c' as const, y: 'v' as const };
  expect(tipWith(at => barChart(at, columns))).toBe('b · v: 100');
  expect(tipWith(at => barChart(at, { ...columns, ...off }))).toBe('b · v: 100');
});

test("update() moves an axis' title and its room from a label to false, to none and back", () => {
  const el = host();
  const onLayout = vi.fn<(layout: Layout) => void>();
  const c = lineChart(el, { ...KEPT, data: RISE, x: 'x', y: 'y', xAxis: { label: 'x' }, onLayout });
  const now = () => [axisTextOf(el).xTitle, onLayout.mock.lastCall![0].margin.bottom];
  expect(now()).toEqual([['x'], 44]);
  c.update({ xAxis: { label: false } });
  expect(now()).toEqual([[], 26]);
  c.update({ xAxis: {} });
  expect(now()).toEqual([[], 26]);
  c.update({ xAxis: { label: 'x' } });
  expect(now()).toEqual([['x'], 44]);
});

test('plot() and mount() draw no title for an axis with title: false, which its label still names', () => {
  const drawn = (draw: typeof plot, title?: false) => {
    const el = host();
    const onLayout = vi.fn<(layout: Layout) => void>();
    draw(el, {
      width: 300,
      height: 200,
      x: { domain: 'nice', label: 'Across', ...(title === false && { title }) },
      y: { domain: 'nice', label: 'Up', ...(title === false && { title }) },
      marks: [line({ x: [0, 1], y: [0, 1], label: 'a', color: RED })],
      onLayout,
    });
    return {
      text: axisTextOf(el),
      margin: onLayout.mock.lastCall![0].margin,
      named: el.querySelector('canvas')!.getAttribute('aria-label'),
    };
  };
  for (const draw of [plot, mount as unknown as typeof plot]) {
    const [shown, off] = [drawn(draw), drawn(draw, false)];
    expect([shown.text.xTitle, shown.text.yTitle]).toEqual([['Across'], ['Up']]);
    expect([off.text.xTitle, off.text.yTitle]).toEqual([[], []]);
    expect(off.margin.bottom).toBe(26);
    expect(off.margin.left).toBeLessThan(shown.margin.left);
    expect(off.named).toBe('Up by Across: a');
    expect(shown.named).toBe(off.named);
  }
});

test.each(withAxes)(
  '%s places its marks on the bounds of the axis shown when either axis is hidden',
  (_, draw, props) => {
    const margin = { top: 10, right: 20, bottom: 30, left: 40 };
    const [shown, ...hidden] = [{}, { xAxis: false }, { yAxis: false }, { xAxis: false, yAxis: false }].map(
      extra => shownAndHidden(draw, { ...props, margin }, extra)[1]!,
    );
    for (const h of hidden) {
      expect(h.layout.x!.domain).toEqual(shown!.layout.x!.domain);
      expect(h.layout.y!.domain).toEqual(shown!.layout.y!.domain);
    }
  },
);

test('a one-category bar chart under fixed margins draws its bar at the same pixels with the category axis shown or hidden', () => {
  const margin = { top: 10, right: 10, bottom: 30, left: 40 };
  const bar = (extra: object) => {
    const el = host();
    barChart(el, { data: [{ c: 'only', v: 5 }], x: 'c', y: 'v', colors: [RED], margin, ...KEPT, ...extra });
    const row = Array.from({ length: 300 }, (_, x) => near(pixel(el, x, 150), [...rgb(RED), 255]));
    return { left: row.indexOf(true), right: row.lastIndexOf(true), tall: tall(columnOf(el, 150), RED) };
  };
  const shown = bar({});
  expect(shown.right - shown.left).toBeGreaterThan(50);
  expect(shown.tall).toBeGreaterThan(50);
  expect(bar({ xAxis: false })).toEqual(shown);
});

test.each(withAxes)(
  '%s with grid: false draws no grid lines and keeps its tick marks and text',
  (_, draw, props) => {
    const [shown, plain] = shownAndHidden(draw, props, { grid: false });
    expect(gridAt(shown!.el, shown!.layout)).toBeGreaterThan(0);
    expect(gridAt(plain!.el, plain!.layout)).toBe(0);
    expect(plain!.text).toEqual(shown!.text);
    expect(plain!.layout.margin).toEqual(shown!.layout.margin);
  },
);

/** Device pixels of the grid's colour in the row just under the plot's top edge, which only vertical lines cross. */
const acrossAt = (el: HTMLElement, layout: Layout) => {
  const c = el.querySelector('canvas')!;
  const y = Math.round((layout.margin.top + 2) * devicePixelRatio);
  const d = c.getContext('2d')!.getImageData(0, y, c.width, 1).data;
  return Array.from({ length: c.width }, (_, i) => [...d.subarray(i * 4, i * 4 + 4)]).filter(p =>
    near(p, [...rgb(light.grid), 255]),
  ).length;
};
const gridOn = (el: HTMLElement, layout: Layout) => ({
  x: acrossAt(el, layout) > 0,
  y: gridAt(el, layout) > 0,
});

test.each(withAxes)(
  "%s draws grid: 'x' at the x ticks, 'y' at the y ticks, 'both' both, true and none the y lines, through updates",
  (_, draw, props) => {
    const el = host();
    const onLayout = vi.fn<(layout: Layout) => void>();
    const c = draw(el, { ...props, ...KEPT, onLayout, grid: 'x' });
    const lines = () => gridOn(el, onLayout.mock.lastCall![0]);
    expect(lines()).toEqual({ x: true, y: false });
    c.update({ grid: 'y' });
    expect(lines()).toEqual({ x: false, y: true });
    c.update({ grid: 'both' });
    expect(lines()).toEqual({ x: true, y: true });
    c.update({ grid: true });
    expect(lines()).toEqual({ x: false, y: true });
    c.update({ grid: undefined });
    expect(lines()).toEqual({ x: false, y: true });
    c.update({ grid: false });
    expect(lines()).toEqual({ x: false, y: false });
  },
);

test.each(withAxes)(
  "%s with grid: 'both' loses the lines of the axis it hides and keeps the other's",
  (_, draw, props) => {
    const [noX, noY] = [{ xAxis: false }, { yAxis: false }].map(hide => {
      const el = host();
      const onLayout = vi.fn<(layout: Layout) => void>();
      draw(el, { ...props, ...KEPT, onLayout, grid: 'both', ...hide });
      return gridOn(el, onLayout.mock.lastCall![0]);
    });
    expect(noX).toEqual({ x: false, y: true });
    expect(noY).toEqual({ x: true, y: false });
  },
);

test.each(withAxes)(
  '%s throws on another string as grid, built and updated, and keeps what it drew',
  (_, draw, props) => {
    const message = "grid takes true, false, 'x', 'y' or 'both'";
    for (const wrong of ['', 'X', 'z', 'both '])
      expect(() => draw(host(), { ...props, ...KEPT, grid: wrong })).toThrow(message);
    const el = host();
    const c = draw(el, { ...props, ...KEPT, grid: 'x' });
    const before = el.querySelector('canvas')!.toDataURL();
    expect(() => c.update({ grid: 'Y' })).toThrow(message);
    expect(el.querySelector('canvas')!.toDataURL()).toBe(before);
  },
);

test('spec() throws on another string as grid, as the chart does, and keeps the no-axes error where there are no axes', () => {
  const message = "grid takes true, false, 'x', 'y' or 'both'";
  for (const wrong of ['', 'X', 'z', 'both '])
    expect(() => lineChart.spec({ data: [1, 2], grid: wrong as never })).toThrow(message);
  expect(lineChart.spec({ data: [1, 2], grid: 'x' }).grid).toBe('x');
  expect(() =>
    pieChart.spec({ data: [{ name: 'a', n: 1 }], label: 'name', value: 'n', grid: 'z' } as never),
  ).toThrow('grid does not apply, as there are no axes');
});

const AB = [
  { x: 1, a: 1, b: 3 },
  { x: 2, a: 2, b: 1 },
  { x: 3, a: 3, b: 2 },
];
const FOCUS_KINDS: [string, (el: HTMLElement, p: object) => PublicChart<object>, object][] = [
  ['lineChart', lineChart as never, { data: AB, x: 'x', y: ['a', 'b'], ...KEPT }],
  ['areaChart', areaChart as never, { data: AB, x: 'x', y: ['a', 'b'], ...KEPT }],
  ['barChart', barChart as never, { data: AB, x: 'x', y: ['a', 'b'], ...KEPT }],
  [
    'scatterChart',
    scatterChart as never,
    {
      data: AB.flatMap(r => [
        { x: r.x, y: r.a, s: 'a' },
        { x: r.x, y: r.b, s: 'b' },
      ]),
      x: 'x',
      y: 'y',
      series: 's',
      ...KEPT,
    },
  ],
  ['comboChart', comboChart as never, { data: AB, x: 'x', lines: 'a', bars: 'b', ...KEPT }],
  [
    'radarChart',
    radarChart as never,
    { data: AB.map(r => ({ ...r, x: `${r.x}` })), x: 'x', y: ['a', 'b'], ...KEPT },
  ],
  [
    'mount',
    mount as never,
    {
      width: 300,
      height: 200,
      dim: 0.3,
      x: { domain: [0, 1], label: '' },
      y: { domain: [0, 1], label: '' },
      marks: [
        line({ x: [0, 1], y: [0, 1], label: 'a', color: RED, width: 4 }),
        line({ x: [0, 1], y: [1, 0], label: 'b', color: BLUE, width: 4 }),
      ],
    },
  ],
];
const FOCUS_THROWS = 'focused does not apply, as its ids are the parts of one mark';

test.each(FOCUS_KINDS)(
  '%s draws focused over the other series, dimmed, until null; an unknown id or an update without it changes nothing',
  (_, draw, props) => {
    const el = host();
    const shot = () => el.querySelector('canvas')!.toDataURL();
    const c = draw(el, props);
    const plain = shot();
    c.update({ focused: 'a' });
    const a = shot();
    expect(a).not.toBe(plain);
    c.update({ focused: 'b' });
    expect(shot()).not.toBe(a);
    c.update({ focused: 'nobody' });
    expect(shot()).toBe(plain);
    c.update({ focused: 'a' });
    c.update({ focused: undefined });
    expect(shot()).toBe(a);
    const other = host();
    draw(other, { ...props, focused: 'a' });
    expect(other.querySelector('canvas')!.toDataURL()).toBe(a);
    c.update({ focused: null });
    expect(shot()).toBe(plain);
  },
);

test.each(FOCUS_KINDS.filter(([name]) => name !== 'mount'))(
  '%s made again for a feature keeps focused',
  (_, draw, props) => {
    const shotOf = (extra: object) => {
      const el = host();
      draw(el, { ...props, ...extra });
      return el.querySelector('canvas')!.toDataURL();
    };
    const el = host();
    const c = draw(el, { ...props, focused: 'a' });
    const first = c.chart;
    c.update({ legend: true });
    expect(c.chart).not.toBe(first);
    expect(el.querySelector('canvas')!.toDataURL()).toBe(shotOf({ legend: true, focused: 'a' }));
    expect(el.querySelector('canvas')!.toDataURL()).not.toBe(shotOf({ legend: true }));
  },
);

test('an update of focused alone reaches the core as it is and keeps a tooltip held by a tap and a brush', async () => {
  const onBrush = vi.fn();
  const el = host();
  const c = lineChart(el, { data: AB, x: 'x', y: ['a', 'b'], ...KEPT, brush: true, onBrush });
  const spy = vi.spyOn(c.chart, 'update');
  tap(el, 150, 100);
  const shown = tipOf(el);
  expect(shown()).toBe(true);
  c.update({ focused: 'a' });
  expect(shown()).toBe(true);
  c.update({ focused: 'a' });
  expect(keysOf(spy)).toEqual([['focused']]);

  drag(el, [60, 100], [200, 100]);
  expect(onBrush).toHaveBeenCalledTimes(1);
  c.update({ focused: 'b' });
  await nextFrame();
  expect(onBrush).toHaveBeenCalledTimes(1);
});

test.each(
  LOCALE_KINDS.filter(([name]) =>
    [
      'pieChart',
      'funnelChart',
      'radialBarChart',
      'sankeyChart',
      'treemapChart',
      'sunburstChart',
      'heatmapChart',
      'histogramChart',
      'boxPlotChart',
      'candlestickChart',
    ].includes(name),
  ) as unknown as [string, (el: HTMLElement, p: object) => PublicChart<object>, object][],
)(
  '%s throws on a focused id made, updated or as a spec, keeps what it drew, and takes null',
  (_, draw, given) => {
    const props = { ...given, ...KEPT };
    expect(() => draw(host(), { ...props, focused: 'a' })).toThrow(FOCUS_THROWS);
    expect(() => (draw as unknown as { spec(p: object): unknown }).spec({ ...given, focused: 'a' })).toThrow(
      FOCUS_THROWS,
    );
    const el = host();
    const c = draw(el, { ...props, focused: null });
    const before = el.querySelector('canvas')!.toDataURL();
    expect(() => c.update({ focused: 'a' })).toThrow(FOCUS_THROWS);
    expect(el.querySelector('canvas')!.toDataURL()).toBe(before);
    expect(() => c.update({ focused: null, colors: [RED, BLUE] })).not.toThrow();
  },
);

test("with horizontal, grid: 'y' draws the lines at the categories and 'x' those at the value ticks, as true does", () => {
  const lines = (grid: unknown) => {
    const el = host();
    const onLayout = vi.fn<(layout: Layout) => void>();
    barChart(el, {
      ...KEPT,
      data: SIDED,
      x: 'c',
      y: 'v',
      horizontal: true,
      xAxis: { domain: [-4, 4], step: 1 },
      onLayout,
      grid: grid as never,
    });
    return gridOn(el, onLayout.mock.lastCall![0]);
  };
  expect(lines(true)).toEqual({ x: true, y: false });
  expect(lines(undefined)).toEqual({ x: true, y: false });
  expect(lines('x')).toEqual({ x: true, y: false });
  expect(lines('y')).toEqual({ x: false, y: true });
  expect(lines('both')).toEqual({ x: true, y: true });
});

test("mount() takes grid: 'x', 'y' and 'both', and throws on another string, as plot() does", () => {
  const el = host();
  const onLayout = vi.fn<(layout: Layout) => void>();
  const marks = [line({ x: [0, 10], y: [0, 100], color: RED })];
  const c = mount(el, { ...KEPT, marks, onLayout, grid: 'x' });
  const lines = () => gridOn(el, onLayout.mock.lastCall![0]);
  expect(lines()).toEqual({ x: true, y: false });
  c.update({ grid: 'both' });
  expect(lines()).toEqual({ x: true, y: true });
  c.update({ grid: 'y' });
  expect(lines()).toEqual({ x: false, y: true });
  expect(() => c.update({ grid: 'z' as never })).toThrow("grid takes true, false, 'x', 'y' or 'both'");
  expect(() => mount(host(), { ...KEPT, marks, grid: 'z' as never })).toThrow(
    "grid takes true, false, 'x', 'y' or 'both'",
  );
});

test("grid: 'x', 'y' and 'both' throw on the charts without axes, as grid: false does", () => {
  const rows = [{ name: 'a', n: 1 }];
  for (const [name, chart] of [
    ['pieChart', pieChart],
    ['funnelChart', funnelChart],
  ] as const)
    for (const grid of ['x', 'y', 'both'] as const)
      expect(() => chart.spec({ data: rows, label: 'name', value: 'n', grid } as never)).toThrow(
        `${name}: grid does not apply, as there are no axes`,
      );
});

test('grid, xAxis: false and yAxis: false follow an update, both ways', () => {
  const el = host();
  const onLayout = vi.fn<(layout: Layout) => void>();
  const c = lineChart(el, { data: RISE, x: 'x', y: 'y', ...KEPT, onLayout });
  const grid = () => gridAt(el, onLayout.mock.lastCall![0]);
  const lines = grid();
  expect(lines).toBeGreaterThan(0);
  c.update({ grid: false });
  expect(grid()).toBe(0);
  c.update({ grid: undefined });
  expect(grid()).toBe(lines);
  c.update({ yAxis: false, xAxis: false });
  expect(axisTextOf(el)).toEqual({ xTicks: [], xTitle: [], yTicks: [], yTitle: [] });
  expect(grid()).toBe(0);
  c.update({ yAxis: undefined, xAxis: undefined });
  expect(axisTextOf(el).yTicks.length).toBeGreaterThan(0);
  expect(grid()).toBe(lines);
});

test('mount() takes grid: false and an axis given hidden, as plot() does', () => {
  const el = host();
  const onLayout = vi.fn<(layout: Layout) => void>();
  const marks = [line({ x: [0, 10], y: [0, 100], color: RED })];
  const c = mount(el, { ...KEPT, marks, onLayout });
  const grid = () => gridAt(el, onLayout.mock.lastCall![0]);
  expect(grid()).toBeGreaterThan(0);
  c.update({ grid: false });
  expect(grid()).toBe(0);
  expect(axisTextOf(el).yTicks.length).toBeGreaterThan(0);
  c.update({ grid: true, y: { domain: 'nice', label: '', hidden: true } });
  expect(grid()).toBe(0);
  expect(axisTextOf(el).yTicks).toEqual([]);
  expect(onLayout.mock.lastCall![0].y!.domain).toEqual([0, 100]);
});

const turnedTicks = (el: HTMLElement, deg: number) =>
  [...el.querySelectorAll('div')].filter(d => d.style.transform.includes(`rotate(${deg}deg) translate`));

test.each(withAxes)('%s with xAxis: { rotate: -45 } turns every x tick label', (_, draw, props) => {
  const el = host();
  draw(el, { ...props, ...KEPT, xAxis: { rotate: -45 } });
  expect(turnedTicks(el, -45).length).toBeGreaterThan(0);
  expect(axisTextOf(el).xTicks).toEqual([]);
});

test('xAxis.rotate follows an update under a given margin, and a rotate outside -90 to 90 throws from update()', () => {
  const el = host();
  const margin = { top: 10, right: 10, bottom: 60, left: 40 };
  const c = lineChart(el, { data: RISE, x: 'x', y: 'y', ...KEPT, margin, xAxis: { rotate: -45 } });
  const count = turnedTicks(el, -45).length;
  expect(count).toBeGreaterThan(0);
  c.update({ xAxis: { rotate: 45 } });
  expect(turnedTicks(el, 45)).toHaveLength(count);
  expect(turnedTicks(el, -45)).toEqual([]);
  expect(() => c.update({ xAxis: { rotate: 100 } })).toThrow('rotate takes -90 to 90');
  expect(() => lineChart(host(), { data: RISE, x: 'x', y: 'y', xAxis: { rotate: -100 } })).toThrow(
    'rotate takes -90 to 90',
  );
  c.update({ xAxis: {} });
  expect(axisTextOf(el).xTicks).toHaveLength(count);
});

test('mount() takes an x axis rotate, as plot() does', () => {
  const el = host();
  const marks = [line({ x: [0, 10], y: [0, 100], color: RED })];
  const x = { domain: 'nice' as const, label: '' };
  const c = mount(el, { ...KEPT, marks, x: { ...x, rotate: -90 } });
  expect(turnedTicks(el, -90).length).toBeGreaterThan(1);
  c.update({ x });
  expect(turnedTicks(el, -90)).toEqual([]);
});

test('grid, xAxis: false and yAxis: false throw on the charts without axes', () => {
  const rows = [{ name: 'a', from: 'a', to: 'b', n: 1, s: 1, t: 2 }];
  const tree = { name: 'r', children: [{ name: 'a', value: 1 }] };
  const charts: [string, { spec(p: object): Options }, object][] = [
    ['pieChart', pieChart as never, { data: rows, label: 'name', value: 'n' }],
    ['funnelChart', funnelChart as never, { data: rows, label: 'name', value: 'n' }],
    ['radialBarChart', radialBarChart as never, { data: rows, label: 'name', value: 'n' }],
    ['radarChart', radarChart as never, { data: rows, x: 'name', y: ['s', 't'] }],
    ['sankeyChart', sankeyChart as never, { data: rows, source: 'from', target: 'to', value: 'n' }],
    ['treemapChart', treemapChart as never, { data: tree }],
    ['sunburstChart', sunburstChart as never, { data: tree }],
  ];
  for (const [name, chart, props] of charts) {
    expect(chart.spec(props).marks.length).toBeGreaterThan(0);
    for (const wrong of [{ grid: false }, { grid: true }, { xAxis: false }, { yAxis: false }])
      expect(() => chart.spec({ ...props, ...wrong })).toThrow(
        `${name}: ${Object.keys(wrong)[0]} does not apply, as there are no axes`,
      );
  }
});

const barTexts = (el: HTMLElement) =>
  [...el.querySelectorAll('div')]
    .filter(d => !d.children.length && d.style.lineHeight === '16px' && d.style.position === 'absolute')
    .map(d => ({
      text: d.textContent!,
      mid: parseFloat(d.style.left) + parseFloat(d.style.width) / 2,
      top: parseFloat(d.style.top),
    }))
    .sort((a, b) => a.mid - b.mid);
const TEXT_BOX = { width: 400, height: 300, animate: false, legend: false } as const;

test("barChart text: true writes each dodged bar's value in the y axis's format, else in the locale", () => {
  const data = [
    { c: 'a', p: 1234.5, q: 2 },
    { c: 'b', p: 3, q: 4 },
  ];
  const texts = (props: object) => {
    const el = host();
    barChart(el, { ...TEXT_BOX, data, x: 'c', y: ['p', 'q'], text: true, ...props });
    return barTexts(el).map(l => l.text);
  };
  expect(texts({})).toEqual(['1,234.5', '2', '3', '4']);
  expect(texts({ locale: 'de-DE' })).toEqual(['1.234,5', '2', '3', '4']);
  expect(texts({ locale: 'de-DE', yAxis: { format: (v: number) => `${v}%` } })).toEqual([
    '1234.5%',
    '2%',
    '3%',
    '4%',
  ]);
  expect(texts({ text: undefined })).toEqual([]);
});

test("barChart text on y2: a y2 bar's label takes y2Axis.format, a y bar's yAxis.format", () => {
  const el = host();
  barChart(el, {
    ...TEXT_BOX,
    data: [{ c: 'a', p: 1, q: 2 }],
    x: 'c',
    y: 'p',
    y2: 'q',
    yAxis: { format: v => `L${v}` },
    y2Axis: { format: v => `R${v}` },
    text: true,
  });
  expect(barTexts(el).map(l => l.text)).toEqual(['L1', 'R2']);
});

test('barChart text on a stack prints the net sum of its shown series at the end its sign points to', () => {
  const seen: [number, number | undefined][] = [];
  const stack = (up: number, down: number, hidden?: string[]) => {
    const el = host();
    barChart(el, {
      ...TEXT_BOX,
      data: [{ c: 'a', up, down }],
      x: 'c',
      y: ['up', 'down'],
      stack: true,
      hidden,
      text: (v, source) => (seen.push([v, source]), `net ${v}`),
    });
    return barTexts(el).map(l => [l.text, l.top < 150 ? 'top' : 'bottom']);
  };
  expect(stack(5, -3)).toEqual([['net 2', 'top']]);
  expect(stack(-5, -3)).toEqual([['net -8', 'bottom']]);
  expect(stack(5, -3, ['up'])).toEqual([['net -3', 'bottom']]);
  expect(stack(5, -3, ['down'])).toEqual([['net 5', 'top']]);
  expect(seen).toEqual([
    [2, undefined],
    [-8, undefined],
    [-3, undefined],
    [5, undefined],
  ]);
});

test("a legend click on a stack's first series changes the sum the text gets and moves the label", () => {
  const el = host();
  barChart(el, {
    ...TEXT_BOX,
    legend: true,
    data: [{ c: 'a', up: 5, down: -3 }],
    x: 'c',
    y: ['up', 'down'],
    stack: true,
    yAxis: { domain: [-5, 5] },
    text: true,
  });
  const before = barTexts(el);
  expect(before.map(l => l.text)).toEqual(['2']);
  hideFirst(el);
  const after = barTexts(el);
  expect(after.map(l => l.text)).toEqual(['-3']);
  expect(after[0]!.top).toBeGreaterThan(before[0]!.top);
});

test("barChart text as a function gets each bar's value and its row in data, and '' writes none", () => {
  const show = (data: unknown, props: object = {}) => {
    const el = host();
    barChart(el, {
      ...TEXT_BOX,
      data,
      x: 'c',
      y: 'v',
      text: (v: number, source: number | undefined) => (v === 7 ? '' : `${v}@${source}`),
      ...props,
    } as never);
    return barTexts(el).map(l => l.text);
  };
  expect(
    show(
      [
        { c: 'a', s: 'x', v: 1 },
        { c: 'a', s: 'y', v: 2 },
        { c: 'b', s: 'x', v: 3 },
        { c: 'b', s: 'y', v: 4 },
      ],
      { series: 's' },
    ),
  ).toEqual(['1@0', '2@1', '3@2', '4@3']);
  expect(
    show([
      { c: 'a', v: 1 },
      { c: null, v: 9 },
      { c: 'b', v: 2 },
      { c: 'd', v: 7 },
    ]),
  ).toEqual(['1@0', '2@2']);
  expect(show({ c: ['a', 'b'], v: [5, 6] })).toEqual(['5@0', '6@1']);
});

test('a cumulative bar a series has no row for gives the text function no source', () => {
  const el = host();
  const data = [
    { c: 'a', s: 'x', v: 1 },
    { c: 'b', s: 'x', v: 3 },
    { c: 'b', s: 'y', v: 2 },
  ];
  barChart(el, {
    ...TEXT_BOX,
    data,
    x: 'c',
    y: 'v',
    series: 's',
    cumulative: true,
    text: (v, source) => `${v}@${source === undefined ? '-' : data[source]!.c}`,
  });
  expect(
    barTexts(el)
      .map(l => l.text)
      .sort(),
  ).toEqual(['0@-', '1@a', '2@b', '4@b']);
});

test('barChart labels follow update() of the data, the text, the format and the locale, and go with text', () => {
  const el = host();
  const c = barChart(el, { ...TEXT_BOX, data: [{ c: 'a', v: 1000 }], x: 'c', y: 'v', text: true });
  const texts = () => barTexts(el).map(l => l.text);
  expect(texts()).toEqual(['1,000']);
  c.update({ data: [{ c: 'a', v: 2000 }] });
  expect(texts()).toEqual(['2,000']);
  c.update({ locale: 'de-DE' });
  expect(texts()).toEqual(['2.000']);
  c.update({ yAxis: { format: v => `${v} kg` } });
  expect(texts()).toEqual(['2000 kg']);
  c.update({ text: v => `v${v}` });
  expect(texts()).toEqual(['v2000']);
  c.update({ text: v => `w${v}` });
  expect(texts()).toEqual(['w2000']);
  c.update({ text: undefined });
  expect(texts()).toEqual([]);
  c.update({ text: true });
  expect(texts()).toEqual(['2000 kg']);
});

test("ctsim's two bar shapes are one barChart each: labelled with no y axis or grid and turned names, and lying with labels", () => {
  const ages = [
    { group: '18 to 24 years', share: 12 },
    { group: '25 to 34 years', share: 31 },
    { group: '35 to 44 years', share: 27 },
    { group: '45 years or more', share: 30 },
  ];
  const upright = host();
  const onLayout = vi.fn<(layout: Layout) => void>();
  barChart(upright, {
    ...TEXT_BOX,
    onLayout,
    data: ages,
    x: 'group',
    y: 'share',
    text: v => `${v}%`,
    yAxis: false,
    grid: false,
    xAxis: { rotate: -45 },
  });
  const labels = barTexts(upright);
  expect(labels.map(l => l.text)).toEqual(['12%', '31%', '27%', '30%']);
  for (const l of labels) expect(l.top).toBeGreaterThanOrEqual(0);
  expect(axisTextOf(upright).yTicks).toEqual([]);
  expect(gridAt(upright, onLayout.mock.lastCall![0])).toBe(0);
  expect(turnedTicks(upright, -45).map(d => d.textContent)).toEqual(ages.map(a => a.group));

  const lying = host();
  barChart(lying, {
    ...TEXT_BOX,
    data: [
      { answer: 'Yes', count: 1250 },
      { answer: 'No', count: 40 },
    ],
    x: 'answer',
    y: 'count',
    horizontal: true,
    text: true,
  });
  expect(
    barTexts(lying)
      .map(l => l.text)
      .sort(),
  ).toEqual(['1,250', '40']);
  expect(axisTextOf(lying).yTicks).toEqual(['Yes', 'No']);
});

test('comboChart takes no text: its bars stay unlabelled', () => {
  const el = host();
  comboChart(el, { ...TEXT_BOX, data: [{ m: 'a', v: 3 }], x: 'm', bars: 'v', text: true } as never);
  expect(barTexts(el)).toEqual([]);
  expect(el.textContent).not.toContain('3a');
});

test('bar labels add nothing to the data table, and the page text holds each label once', () => {
  const data = [
    { m: 'Jan', a: 10 },
    { m: 'Feb', a: 20 },
  ];
  const tabled = (text?: (v: number) => string) => {
    const el = host();
    barChart(el, { ...A11Y_BOX, data, x: 'm', y: 'a', table: true, text });
    viewData(el).click();
    return el;
  };
  const labelled = tabled(v => `#${v}`);
  expect(barTexts(labelled).map(l => l.text)).toEqual(['#10', '#20']);
  expect(dataOf(labelled)).toEqual(dataOf(tabled()));
  for (const t of ['#10', '#20']) expect(labelled.textContent!.split(t)).toHaveLength(2);
});

const LYING = { ...BOX, legend: false, colors: [RED, BLUE] } as const;
const SIDED = [
  { c: 'a', v: 2 },
  { c: 'b', v: -1 },
];
const isColor = (p: number[], hex: string) => near(p, [...rgb(hex), 255]);
/** The tick labels on the left, top to bottom. */
const leftTicks = (el: HTMLElement) =>
  [...el.querySelectorAll('div')]
    .filter(d => !d.children.length && d.style.transform.startsWith('translate(-100%'))
    .sort((a, b) => parseFloat(a.style.top) - parseFloat(b.style.top))
    .map(d => d.textContent);

test('barChart horizontal lays the categories down the left, the first at the top, and the values along the bottom', () => {
  const el = host();
  barChart(el, { ...LYING, data: SIDED, x: 'c', y: 'v', horizontal: true, xAxis: { domain: [-2, 2] } });
  expect(isColor(pixel(el, 90, 25), RED)).toBe(true);
  expect(isColor(pixel(el, 40, 25), RED)).toBe(false);
  expect(isColor(pixel(el, 30, 75), RED)).toBe(true);
  expect(isColor(pixel(el, 60, 75), RED)).toBe(false);

  const upright = host();
  barChart(upright, { ...LYING, data: SIDED, x: 'c', y: 'v', yAxis: { domain: [-2, 2] } });
  expect(isColor(pixel(upright, 25, 10), RED)).toBe(true);
  expect(isColor(pixel(upright, 90, 25), RED)).toBe(false);

  const named = host();
  const long = 'a category with a long name';
  barChart(named, {
    ...KEPT,
    data: [
      { c: long, v: 3 },
      { c: 'b', v: 1 },
      { c: 'c', v: 2 },
    ],
    x: 'c',
    y: 'v',
    horizontal: true,
  });
  expect(leftTicks(named)).toEqual([long, 'b', 'c']);
  expect(axisTextOf(named).xTicks).toContain('2');
});

test('with horizontal, xAxis styles the values and yAxis the categories', () => {
  const el = host();
  const onLayout = vi.fn<(layout: Layout) => void>();
  barChart(el, {
    ...KEPT,
    data: SIDED,
    x: 'c',
    y: 'v',
    horizontal: true,
    onLayout,
    text: true,
    xAxis: { format: v => `${v}%`, label: 'Share', domain: [-4, 4], rotate: -45 },
    yAxis: { label: 'Team' },
  });
  const turned = turnedTicks(el, -45).map(d => d.textContent);
  expect(turned).toContain('4%');
  expect(turned).not.toContain('a');
  expect(axisTextOf(el).xTitle).toEqual(['Share']);
  expect(axisTextOf(el).yTitle).toEqual(['Team']);
  expect(leftTicks(el)).toEqual(['a', 'b']);
  expect(onLayout.mock.lastCall![0].x!.domain).toEqual([-4, 4]);
  expect(
    barTexts(el)
      .map(l => l.text)
      .sort(),
  ).toEqual(['-1%', '2%']);
  expect(() => barChart.spec({ data: SIDED, horizontal: true, yAxis: { domain: [0, 'nice'] } })).toThrow(
    'barChart: yAxis.domain with one open end does not apply to categories',
  );
  expect(() =>
    barChart.spec({ data: SIDED, horizontal: true, xAxis: { domain: [0, 'nice'] } }),
  ).not.toThrow();
});

test('with horizontal, series dodge with the first on top in each category, and stack lays them end to end', () => {
  const data = [
    { c: 'a', s: 'p', v: 1 },
    { c: 'a', s: 'q', v: 2 },
  ];
  const dodged = host();
  barChart(dodged, {
    ...LYING,
    data,
    x: 'c',
    y: 'v',
    series: 's',
    horizontal: true,
    xAxis: { domain: [0, 4] },
  });
  expect(isColor(pixel(dodged, 10, 30), RED)).toBe(true);
  expect(isColor(pixel(dodged, 10, 70), BLUE)).toBe(true);
  expect(isColor(pixel(dodged, 40, 70), BLUE)).toBe(true);
  expect(isColor(pixel(dodged, 40, 30), RED)).toBe(false);

  const stacked = host();
  barChart(stacked, {
    ...LYING,
    data,
    x: 'c',
    y: 'v',
    series: 's',
    stack: true,
    horizontal: true,
    xAxis: { domain: [0, 4] },
  });
  expect(isColor(pixel(stacked, 10, 50), RED)).toBe(true);
  expect(isColor(pixel(stacked, 40, 50), BLUE)).toBe(true);
  expect(isColor(pixel(stacked, 60, 50), BLUE)).toBe(true);
  expect(isColor(pixel(stacked, 80, 50), BLUE)).toBe(false);
});

/** Whether a pixel within two CSS pixels up or down of y at x is inked in this colour, if only in part. */
const INK = '#123456';
const around = (el: HTMLElement, x: number, y: number, hex: string) =>
  [-2, -1, 0, 1, 2].some(d => {
    const p = pixel(el, x, y + d);
    return p[3]! > 0 && rgb(hex).every((v, i) => Math.abs(p[i]! - v) <= 3);
  });

test('with horizontal, errorBars lie across the value end of their own bar, dodged or alone', () => {
  const data = [
    { c: 'a', s: 'p', v: 2, lo: 1, hi: 3 },
    { c: 'a', s: 'q', v: 0.4, lo: 0.3, hi: 0.5 },
  ];
  const props: BarChartProps<typeof data> = {
    ...LYING,
    data,
    x: 'c',
    y: 'v',
    series: 's',
    horizontal: true,
    errorBars: { low: 'lo', high: 'hi' },
    xAxis: { domain: [0, 4] },
    theme: { ...light, text: INK },
  };
  const both = host();
  barChart(both, props);
  expect(around(both, 62, 30, INK)).toBe(true);
  expect(around(both, 62, 70, INK)).toBe(false);
  expect(around(both, 11, 70, INK)).toBe(true);
  const alone = host();
  barChart(alone, { ...props, hidden: ['p'] });
  expect(around(alone, 11, 50, INK)).toBe(true);
  expect(around(alone, 62, 50, INK)).toBe(false);
});

test('with horizontal, text sits white inside a bar it fits and beside one it does not, in the theme colour', () => {
  const el = host();
  barChart(el, {
    ...TEXT_BOX,
    data: [
      { c: 'a', v: 100 },
      { c: 'b', v: 2 },
      { c: 'c', v: -100 },
      { c: 'd', v: -2 },
    ],
    x: 'c',
    y: 'v',
    horizontal: true,
    text: true,
    margin: ZERO,
    xAxis: { domain: [-200, 200] },
  });
  const divs = [...el.querySelectorAll('div')].filter(
    d => !d.children.length && d.style.lineHeight === '16px' && d.style.position === 'absolute',
  );
  const at = (t: string) => {
    const d = divs.find(d => d.textContent === t)!;
    return {
      left: parseFloat(d.style.left),
      right: parseFloat(d.style.left) + parseFloat(d.style.width),
      color: d.style.color,
      top: parseFloat(d.style.top),
    };
  };
  const [big, small, below, short] = [at('100'), at('2'), at('-100'), at('-2')];
  expect(big.right).toBeLessThanOrEqual(300);
  expect(big.left).toBeGreaterThan(200);
  expect(big.color).toBe('rgb(255, 255, 255)');
  expect(small.left).toBeGreaterThan(201);
  expect(small.color).not.toBe('rgb(255, 255, 255)');
  expect(below.left).toBeGreaterThanOrEqual(100);
  expect(below.right).toBeLessThan(200);
  expect(below.color).toBe('rgb(255, 255, 255)');
  expect(short.right).toBeLessThan(199);
  expect(short.color).not.toBe('rgb(255, 255, 255)');
  expect(big.top).toBeLessThan(small.top);
  expect(small.top).toBeLessThan(below.top);
  expect(below.top).toBeLessThan(short.top);
});

test('barChart inks a value inside a bar dimmed by a hovered series or bar for the dimmed fill, and again once let go', () => {
  const PALE = '#fde68a';
  const inkOf = (el: HTMLElement, t: string) =>
    [...el.querySelectorAll('div')].find(
      d => !d.children.length && d.textContent === t && d.style.lineHeight === '16px',
    )!.style.color;
  const props = {
    ...TEXT_BOX,
    x: 'c',
    y: 'v',
    horizontal: true,
    text: true,
    margin: ZERO,
    theme: dark,
  } as const;
  const dodged = host();
  barChart(dodged, {
    ...props,
    data: [
      { c: 'a', s: 'p', v: 100 },
      { c: 'a', s: 'q', v: 99 },
    ],
    series: 's',
    colors: [PALE, PALE],
    xAxis: { domain: [0, 100] },
  });
  const one = host();
  barChart(one, {
    ...props,
    data: [
      { c: 'a', v: 100 },
      { c: 'b', v: 99 },
    ],
    colors: [PALE],
    xAxis: { domain: [0, 100] },
  });
  for (const el of [dodged, one]) {
    const full = inkOf(el, '100');
    expect(full).not.toBe('rgb(255, 255, 255)');
    const root = hover(el, 200, 225);
    expect([inkOf(el, '100'), inkOf(el, '99')]).toEqual(['rgb(255, 255, 255)', full]);
    root.dispatchEvent(new PointerEvent('pointerleave'));
    expect([inkOf(el, '100'), inkOf(el, '99')]).toEqual([full, full]);
  }
});

test('barChart inks a value inside a bar for its dimmed fill once an eased dim settles, and back once it eases out', async () => {
  const el = host();
  const c = barChart(el, {
    ...TEXT_BOX,
    animate: true,
    data: [
      { c: 'a', v: 100 },
      { c: 'b', v: 99 },
    ],
    x: 'c',
    y: 'v',
    horizontal: true,
    text: true,
    margin: ZERO,
    theme: dark,
    colors: ['#fde68a'],
    xAxis: { domain: [0, 100] },
  });
  await whenSettled(c);
  const ink = () =>
    [...el.querySelectorAll('div')].find(
      d => !d.children.length && d.textContent === '100' && d.style.lineHeight === '16px',
    )!.style.color;
  const full = ink();
  const root = hover(el, 200, 225);
  await whenSettled(c);
  expect(ink()).toBe('rgb(255, 255, 255)');
  root.dispatchEvent(new PointerEvent('pointerleave'));
  await whenSettled(c);
  expect(ink()).toBe(full);
});

test('barChart and pieChart write inside a light bar or slice in a dark ink and inside a dark one in white', () => {
  const inks = (el: HTMLElement) =>
    [...el.querySelectorAll('div')]
      .filter(d => !d.children.length && d.style.lineHeight === '16px' && d.style.position === 'absolute')
      .map(d => [d.textContent, d.style.color]);
  const [pale, navy, dark, white] = ['#fde68a', '#1e3a8a', 'rgb(68, 68, 68)', 'rgb(255, 255, 255)'];
  for (const [color, ink] of [
    [pale, dark],
    [navy, white],
  ]) {
    const el = host();
    barChart(el, {
      ...TEXT_BOX,
      data: [{ c: 'a', v: 100 }],
      x: 'c',
      y: 'v',
      horizontal: true,
      text: true,
      margin: ZERO,
      colors: [color!],
      xAxis: { domain: [0, 100] },
    });
    expect(inks(el)).toEqual([['100', ink]]);
  }
  const pie = host();
  pieChart(pie, {
    ...TEXT_BOX,
    data: [
      { name: 'p', n: 1 },
      { name: 'q', n: 1 },
    ],
    value: 'n',
    label: 'name',
    text: true,
    colors: [pale, navy],
  });
  expect(inks(pie)).toHaveLength(2);
  expect(inks(pie)).toEqual(
    expect.arrayContaining([
      ['50%', dark],
      ['50%', white],
    ]),
  );
});

test("with horizontal, the tooltip gives the category and the bar's own value, dodged, negative or stacked", () => {
  const data = [
    { c: 'a', s: 'p', v: -1 },
    { c: 'a', s: 'q', v: 2 },
  ];
  const dodged = host();
  barChart(dodged, {
    ...LYING,
    data,
    x: 'c',
    y: 'v',
    series: 's',
    horizontal: true,
    xAxis: { domain: [-2, 2] },
  });
  hover(dodged, 40, 30);
  expect(tipRows(dodged)).toEqual(['a · p: -1']);
  hover(dodged, 75, 70);
  expect(tipRows(dodged)).toEqual(['a · q: 2']);

  const stacked = host();
  const up = data.map(d => ({ ...d, v: Math.abs(d.v) }));
  barChart(stacked, {
    ...LYING,
    data: up,
    x: 'c',
    y: 'v',
    series: 's',
    stack: true,
    horizontal: true,
    xAxis: { domain: [0, 4] },
  });
  hover(stacked, 50, 50);
  expect(tipRows(stacked)).toEqual(['a · q: 2']);
  hover(stacked, 10, 50);
  expect(tipRows(stacked)).toEqual(['a · p: 1']);
});

const ruled = (el: HTMLElement, hex: string) =>
  [...el.querySelectorAll('div')].filter(d =>
    d.style.borderLeft.endsWith('rgb(' + rgb(hex).join(', ') + ')'),
  );

test('with horizontal, an x rule and an x zone are a value line and a value band across the categories', () => {
  const el = host();
  barChart(el, {
    ...LYING,
    data: [{ c: 'a', v: 1 }],
    x: 'c',
    y: 'v',
    horizontal: true,
    xAxis: { domain: [0, 4] },
    rules: [{ x: 3, color: BLUE }],
    zones: [{ x: [1, 2], color: BLUE }],
  });
  const [line] = ruled(el, BLUE);
  expect([parseFloat(line!.style.left), parseFloat(line!.style.height)]).toEqual([75, 100]);
  expect(pixel(el, 37, 95)[3]).toBeGreaterThan(0);
  expect(pixel(el, 60, 95)[3]).toBe(0);
  expect(pixel(el, 20, 95)[3]).toBe(0);
});

test('with horizontal, a y rule or zone and a category as x throw, and update() checks them as the first render does', () => {
  const base = { data: [{ c: 'a', v: 1 }], x: 'c', y: 'v', horizontal: true } as const;
  const wrong = [
    [{ rules: [{ y: 1 }] }, 'barChart: rules[0] takes only x, in numbers, on a horizontal chart'],
    [
      { zones: [{ x: [0, 1] }, { y: [0, 1] }] },
      'barChart: zones[1] takes only x, in numbers, on a horizontal chart',
    ],
    [{ rules: [{ x: 'a' }] }, 'barChart: rules[0] takes only x, in numbers, on a horizontal chart'],
    [{ zones: [{ x: [0, 'a'] }] }, 'barChart: zones[0] takes only x, in numbers, on a horizontal chart'],
  ] as const;
  for (const [props, message] of wrong) {
    expect(() => barChart.spec({ ...base, ...props } as never)).toThrow(message);
    const c = barChart(host(), { ...base, ...BOX });
    expect(() => c.update(props as never)).toThrow(message);
    expect(() => barChart.spec({ ...base, horizontal: false, ...props } as never)).not.toThrow();
  }
  const wrongTypes = () => {
    // @ts-expect-error a rule on y takes a number
    lineChart.spec({ data: BOTH, rules: [{ y: 'a' }] });
  };
  expect(wrongTypes).toBeTypeOf('function');
});

test('with horizontal, zoom and brush act on y unless given axes, and a release reports the categories brushed', async () => {
  const data = Array.from({ length: 10 }, (_, i) => ({ c: 'c' + i, v: i + 1 }));
  const onViewChange = vi.fn();
  const zoomed = host();
  barChart(zoomed, { ...LYING, data, x: 'c', y: 'v', horizontal: true, zoom: true, onViewChange });
  await zoomIn(zoomed);
  const view = onViewChange.mock.lastCall![0];
  expect(view.y[1] - view.y[0]).toBeLessThan(10);
  expect(view.x).toEqual([0, 10]);

  const onBrush = vi.fn();
  const brushed = host();
  barChart(brushed, { ...LYING, data, x: 'c', y: 'v', horizontal: true, brush: true, onBrush });
  drag(brushed, [50, 10], [50, 50]);
  const range = onBrush.mock.lastCall![0];
  expect(range.x).toEqual([0, 10]);
  expect(range.y[0]).toBeCloseTo(0.5, 1);
  expect(range.y[1]).toBeCloseTo(4.5, 1);

  const onHover = vi.fn();
  const top = host();
  barChart(top, { ...LYING, data, x: 'c', y: 'v', horizontal: true, view: { y: [0, 2] }, onHover });
  expect(leftTicks(top)).toEqual(['c0', 'c1', 'c2']);
  hover(top, 5, 10);
  expect(onHover.mock.lastCall![0].hit).toMatchObject({ y: 0, source: 0 });

  onViewChange.mockClear();
  const along = host();
  barChart(along, { ...LYING, data, x: 'c', y: 'v', horizontal: true, zoom: { axes: 'x' }, onViewChange });
  await zoomIn(along);
  expect(onViewChange.mock.lastCall![0].y).toEqual([9.5, -0.5]);
});

test('a scatter zooms x and y unless given axes', async () => {
  const data = Array.from({ length: 11 }, (_, i) => ({ x: i, y: i }));
  const onViewChange = vi.fn();
  const both = host();
  scatterChart(both, { ...LYING, data, zoom: true, onViewChange });
  await zoomIn(both);
  const view = onViewChange.mock.lastCall![0];
  narrower(view.x, [0, 10]);
  narrower(view.y, [0, 10]);

  onViewChange.mockClear();
  const along = host();
  scatterChart(along, { ...LYING, data, zoom: { axes: 'x' }, onViewChange });
  await zoomIn(along);
  expect(onViewChange.mock.lastCall![0].y).toEqual([0, 10]);
});

test('with horizontal, the bars grow into view from the left', async () => {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  onTestFinished(() => void vi.useRealTimers());
  const el = host();
  barChart(el, {
    ...SIZE,
    legend: false,
    colors: [RED],
    data: [{ c: 'a', v: 4 }],
    x: 'c',
    y: 'v',
    horizontal: true,
    xAxis: { domain: [0, 4] },
    animate: { duration: 600 },
  });
  vi.advanceTimersByTime(100);
  expect(isColor(pixel(el, 5, 40), RED)).toBe(true);
  expect(pixel(el, 95, 40)[3]).toBe(0);
  vi.advanceTimersByTime(600);
  expect(isColor(pixel(el, 95, 40), RED)).toBe(true);
});

test('with horizontal, onHover and onClick hits carry the row of the data as source', () => {
  const data = [
    { c: 'p', s: 'a', v: 1 },
    { c: 'q', s: 'b', v: 2 },
    { c: null, s: 'a', v: 9 },
    { c: 'q', s: 'a', v: 3 },
  ];
  const hits = hitsOf((el, on) =>
    barChart(el, { ...BOX, data, x: 'c', y: 'v', series: 's', horizontal: true, ...on }),
  );
  for (const h of hits) expect(data[h.source!]).toMatchObject({ s: h.group, v: h.x });
  expect(sourcesOf(hits)).toEqual([0, 1, 3]);
});

const helpOf = (el: HTMLElement) =>
  document.getElementById(groupOf(el).getAttribute('aria-describedby')!)!.textContent;
const LYING_ROWS = [
  { c: 'a', s: 'p', v: 1 },
  { c: 'a', s: 'q', v: 4 },
  { c: 'b', s: 'p', v: 2 },
  { c: 'b', s: 'q', v: 5 },
  { c: 'c', s: 'p', v: 3 },
  { c: 'c', s: 'q', v: 6 },
];

test('with horizontal, up and down step the categories, left and right change series, and the ring sits on the bar', async () => {
  const el = host();
  const onHover = vi.fn();
  barChart(el, { ...A11Y_BOX, data: LYING_ROWS, x: 'c', y: 'v', series: 's', horizontal: true, onHover });
  expect(helpOf(el)).toBe(
    'Up and down arrows step through the rows. Page Up and Page Down jump, Home and End go to the ends, left and right arrows change series.',
  );
  const ring = groupOf(el).querySelector<HTMLElement>('div[style*="border-radius"]')!;
  groupOf(el).focus();
  const steps = [
    ['{ArrowDown}', ['a · p: 1']],
    ['{ArrowDown}', ['b · p: 2']],
    ['{ArrowRight}', ['q', 'b · q: 5']],
    ['{ArrowUp}', ['a · q: 4']],
    ['{ArrowLeft}', ['p', 'a · p: 1']],
    ['{End}', ['c · p: 3']],
    ['{PageUp}', ['b · p: 2']],
    ['{PageDown}', ['c · p: 3']],
  ] as const;
  let last = Infinity;
  for (const [key, text] of steps) {
    await keys(key);
    expect(said(el)).toEqual(text);
    const { hit } = onHover.mock.lastCall![0]!;
    expect(parseFloat(ring.style.top)).toBeCloseTo(hit.py, 0);
    expect(parseFloat(ring.style.left)).toBeLessThan(hit.px);
    expect(hit.py).not.toBe(last);
    last = hit.py;
  }
});

const ABC = [
  { g: 'A', v: 2, lo: 1, hi: 3 },
  { g: 'B', v: 5, lo: 4, hi: 6 },
  { g: 'C', v: 8, lo: 7, hi: 9 },
];
/** The centres of three category rows, first to last, in a 100 px plot. */
const BANDS = [100 / 6, 50, 500 / 6];
const bandsOf = (reverse?: boolean) => (reverse ? BANDS.toReversed() : BANDS);
const ABC_PROPS = {
  ...BOX,
  data: ABC,
  x: 'v' as const,
  y: 'g' as const,
  xAxis: { domain: [0, 10] as [number, number] },
  colors: [RED],
  legend: false,
};
const inked = (el: HTMLElement, x: number, y: number) => pixel(el, x, Math.round(y))[3]! > 0;
const lastLayout = (spy: { mock: { lastCall?: unknown[] } }) => spy.mock.lastCall![0] as Layout;

test('a text y reads top-down on a scatter, by name and by accessor, and yAxis.reverse puts the first at the bottom', () => {
  for (const by of [{ y: 'g' as const }, { y: (d: (typeof ABC)[number]) => d.g }])
    for (const reverse of [undefined, false, true]) {
      const el = host();
      const onLayout = vi.fn();
      scatterChart(el, { ...ABC_PROPS, ...by, yAxis: { reverse }, onLayout });
      const layout = lastLayout(onLayout);
      const rows = bandsOf(reverse);
      [0, 1, 2].forEach(i => expect(layout.yPx!(i)).toBeCloseTo(rows[i]!, 6));
      expect(layout.y!.domain).toEqual(reverse ? [-0.5, 2.5] : [2.5, -0.5]);
      expect([20, 50, 80].map((x, i) => isRed(el, x, Math.round(rows[i]!)))).toEqual([true, true, true]);
      expect(isRed(el, 20, Math.round(rows[2]!))).toBe(false);
    }
});

test('a heatmap of text rows has its first row at the top, one of numbers or dates its lowest at the bottom, and yAxis.reverse flips text', () => {
  const cells = (ys: unknown[]) => [
    { x: 'a', y: ys[0], v: 1 },
    { x: 'b', y: ys[1], v: 2 },
  ];
  const props = { ...BOX, x: 'x', y: 'y', value: 'v', grid: false, legend: false } as const;
  /** Whether the first row's cell, in the left column, is painted at the top. */
  const firstOnTop = (data: object[], yAxis?: object) => {
    const el = host();
    const onLayout = vi.fn();
    heatmapChart(el, { ...props, data, yAxis, onLayout } as never);
    const top = [inked(el, 25, 25), inked(el, 75, 25)];
    const bottom = [inked(el, 25, 75), inked(el, 75, 75)];
    expect([...top, ...bottom].filter(Boolean)).toHaveLength(2);
    return { top: top[0] && bottom[1], domain: lastLayout(onLayout).y!.domain };
  };
  expect(firstOnTop(cells(['P', 'Q']))).toEqual({ top: true, domain: [1.5, -0.5] });
  expect(firstOnTop(cells(['Q', 'P']))).toEqual({ top: true, domain: [1.5, -0.5] });
  expect(firstOnTop(cells(['P', 'Q']), { reverse: true })).toEqual({ top: false, domain: [-0.5, 1.5] });
  expect(firstOnTop(cells(['P', 'Q']), { reverse: false })).toEqual({ top: true, domain: [1.5, -0.5] });
  for (const ys of [
    [1, 2],
    [2, 1],
    ['2026-11-01', '2026-11-02'],
    ['2026-11-02', '2026-11-01'],
  ]) {
    const lowest = ys[0]! < ys[1]!;
    expect(firstOnTop(cells(ys))).toEqual({ top: !lowest, domain: [-0.5, 1.5] });
  }
});

test('horizontal bars put their first category at the top whatever it is read from, and yAxis.reverse at the bottom', () => {
  for (const cs of [
    ['a', 'b'],
    ['2026-11-01', '2026-11-02'],
    [1, 2],
  ])
    for (const reverse of [undefined, true]) {
      const el = host();
      const data = [
        { c: cs[0], v: 2 },
        { c: cs[1], v: 1 },
      ];
      barChart(el, {
        ...LYING,
        data,
        x: 'c',
        y: 'v',
        horizontal: true,
        xAxis: { domain: [0, 2] },
        yAxis: { reverse },
      });
      const [first, second] = reverse ? [75, 25] : [25, 75];
      expect([isColor(pixel(el, 90, first), RED), isColor(pixel(el, 90, second), RED)], String(cs)).toEqual([
        true,
        false,
      ]);
      expect(isColor(pixel(el, 40, second), RED)).toBe(true);
    }
});

test('horizontal dodged bars and their error bars mirror inside each category with yAxis.reverse, the first series lowest', () => {
  const data = [
    { c: 'a', s: 'p', v: 1, lo: 0.5, hi: 1.5 },
    { c: 'a', s: 'q', v: 4, lo: 3.5, hi: 4.5 },
  ];
  for (const reverse of [undefined, true]) {
    const el = host();
    barChart(el, {
      ...LYING,
      data,
      x: 'c',
      y: 'v',
      series: 's',
      horizontal: true,
      xAxis: { domain: [0, 10] },
      errorBars: { low: 'lo', high: 'hi' },
      yAxis: { reverse },
    });
    const [p, q] = reverse ? [70, 30] : [30, 70];
    expect([isColor(pixel(el, 5, p - 15), RED), isColor(pixel(el, 5, q + 15), BLUE)]).toEqual([true, true]);
    const barred = (y: number) => [-2, -1, 0, 1, 2].some(d => inked(el, 43, y + d));
    expect([barred(q), barred(p)]).toEqual([true, false]);
  }
});

test('with yAxis.reverse the legend of lying bars lists the series from the top: dodged, stacks in groups, one stack', () => {
  const data = ['p', 'q', 'r'].map((s, i) => ({ c: 'a', s, v: i + 1 }));
  const listed = (el: HTMLElement) => entriesOf(el).map(e => e.textContent);
  const lying = (more: object) => {
    const el = host();
    const c = barChart(el, {
      ...LYING,
      legend: true,
      data,
      x: 'c',
      y: 'v',
      series: 's',
      horizontal: true,
      ...more,
    });
    return [el, c] as const;
  };
  const [dodged, chart] = lying({ yAxis: { reverse: true } });
  expect(listed(dodged)).toEqual(['r', 'q', 'p']);
  entriesOf(dodged)[0]!.click();
  expect(entriesOf(dodged).map(e => e.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'true']);
  entriesOf(dodged)[0]!.click();
  chart.update({ hidden: ['q'] });
  expect(listed(dodged)).toEqual(['r', 'q', 'p']);
  chart.update({ yAxis: { reverse: false } });
  expect(listed(dodged)).toEqual(['p', 'q', 'r']);
  chart.update({ yAxis: { reverse: true } });
  expect(listed(dodged)).toEqual(['r', 'q', 'p']);
  expect(listed(lying({})[0])).toEqual(['p', 'q', 'r']);
  const grouped = { stack: true, group: { p: 'g', q: 'g' }, yAxis: { reverse: true } };
  expect(listed(lying(grouped)[0])).toEqual(['r', 'p', 'q']);
  expect(listed(lying({ stack: true, yAxis: { reverse: true } })[0])).toEqual(['p', 'q', 'r']);
  const upright = host();
  barChart(upright, { ...LYING, legend: true, data, x: 'c', y: 'v', series: 's' });
  expect(listed(upright)).toEqual(['p', 'q', 'r']);
});

test('an update of yAxis.reverse redraws on the scatter, the heatmap and horizontal bars, and an equal copy sends nothing', () => {
  const [dots, map, bars] = [host(), host(), host()];
  const charts: [PublicChart<object>, (y: number) => boolean][] = [
    [scatterChart(dots, ABC_PROPS) as never, y => isRed(dots, 20, Math.round(y))],
    [
      heatmapChart(map, {
        ...BOX,
        data: ABC,
        x: 'g',
        y: 'g',
        value: 'v',
        grid: false,
        legend: false,
      }) as never,
      y => inked(map, 100 / 6, y),
    ],
    [
      barChart(bars, {
        ...LYING,
        data: ABC.map(r => ({ ...r, v: 10 - r.v })),
        x: 'g',
        y: 'v',
        horizontal: true,
        xAxis: { domain: [0, 10] },
      }) as never,
      y => isRed(bars, 70, Math.round(y)),
    ],
  ];
  for (const [c, first] of charts) {
    const spy = vi.spyOn(c.chart, 'update');
    expect([first(BANDS[0]!), first(BANDS[2]!)]).toEqual([true, false]);
    c.update({ yAxis: { reverse: true } });
    expect(keysOf(spy)).toEqual([['y']]);
    expect([first(BANDS[0]!), first(BANDS[2]!)]).toEqual([false, true]);
    c.update({ yAxis: { reverse: true } });
    expect(spy).toHaveBeenCalledTimes(1);
    c.update({ yAxis: { reverse: false } });
    expect([first(BANDS[0]!), first(BANDS[2]!)]).toEqual([true, false]);
  }
});

test('yAxis.reverse throws on a y of numbers or dates and on upright bars, at build and on update; false throws nowhere', () => {
  const textY = /^(scatterChart|heatmapChart): yAxis.reverse applies to a text y$/;
  const upright = /^barChart: yAxis.reverse applies to horizontal bars$/;
  const numbers = { data: [{ v: 1, n: 2 }], x: 'v', y: 'n' } as const;
  const grid = (y: unknown) => ({ data: [{ x: 'a', y, v: 1 }], x: 'x', y: 'y', value: 'v' }) as const;
  const wrong: [(o: object) => unknown, object, RegExp][] = [
    [scatterChart.spec as never, numbers, textY],
    [heatmapChart.spec as never, grid(1), textY],
    [heatmapChart.spec as never, grid('2026-11-01'), textY],
    [barChart.spec as never, { data: TWO, x: 'c', y: 'v' }, upright],
    [barChart.spec as never, {}, upright],
  ];
  for (const [spec, props, message] of wrong) {
    expect(() => spec({ ...props, yAxis: { reverse: true } })).toThrow(message);
    expect(() => spec({ ...props, yAxis: { reverse: false } })).not.toThrow();
    expect(() => spec(props)).not.toThrow();
  }
  expect(() =>
    scatterChart.spec({ data: [{ at: '2026-01-02', n: 1 }], x: 'n', y: 'at', yAxis: { reverse: true } }),
  ).toThrow(/^scatterChart: y "at" is time, not numbers or text/);
  const mounted: [PublicChart<object>, HTMLElement, number, number][] = [];
  const dots = host();
  mounted.push([
    scatterChart(dots, { ...BOX, ...numbers, xAxis: { domain: [0, 2] }, yAxis: { domain: [0, 4] } }) as never,
    dots,
    50,
    50,
  ]);
  const map = host();
  mounted.push([heatmapChart(map, { ...BOX, ...grid(1) }) as never, map, 50, 50]);
  const bars = host();
  mounted.push([
    barChart(bars, { ...BOX, data: TWO, x: 'c', y: 'v', yAxis: { domain: [0, 100] } }) as never,
    bars,
    75,
    50,
  ]);
  for (const [c, el, x, y] of mounted) {
    const live = c.chart;
    expect(inked(el, x, y)).toBe(true);
    expect(() => c.update({ yAxis: { reverse: true } })).toThrow(/yAxis.reverse applies to/);
    expect(inked(el, x, y)).toBe(true);
    expect(c.chart).toBe(live);
  }
});

test('a scatter and a heatmap mounted empty with yAxis.reverse take text data, refuse numbers and keep the last data they took', () => {
  const textY = /: yAxis.reverse applies to a text y$/;
  const scatter = host();
  const dots = scatterChart(scatter, { ...ABC_PROPS, data: undefined, yAxis: { reverse: true } });
  const map = host();
  const grid = heatmapChart(map, {
    ...BOX,
    x: 'g',
    y: 'g',
    value: 'v',
    grid: false,
    legend: false,
    yAxis: { reverse: true },
  });
  for (const [c, first] of [
    [dots, () => isRed(scatter, 20, Math.round(BANDS[2]!))],
    [grid, () => inked(map, 100 / 6, BANDS[2]!)],
  ] as const) {
    const numbers = ABC.map(r => ({ ...r, g: r.v }));
    expect(() => c.update({ data: numbers } as never)).toThrow(textY);
    expect(first()).toBe(false);
    c.update({ data: ABC } as never);
    expect(first()).toBe(true);
    expect(() => c.update({ data: numbers } as never)).toThrow(textY);
    expect(first()).toBe(true);
    c.update({ data: [] } as never);
    expect(first()).toBe(false);
  }
});

test("lying error bars, a y rule and a y zone at a slot land on that category's row on a scatter, both ways", () => {
  for (const reverse of [undefined, true]) {
    const rows = bandsOf(reverse);
    const barred = host();
    scatterChart(barred, {
      ...ABC_PROPS,
      grid: false,
      errorBars: { low: 'lo', high: 'hi' },
      yAxis: { reverse },
    });
    const near = (y: number) => [-1, 0, 1].some(d => pixel(barred, 12, Math.round(y) + d)[3]! > 0);
    expect([near(rows[0]!), near(rows[1]!), near(rows[2]!)]).toEqual([true, false, false]);
    const placed = host();
    scatterChart(placed, {
      ...ABC_PROPS,
      grid: false,
      zones: [{ y: [-0.5, 0.5], color: BLUE }],
      rules: [{ y: 2, color: BLUE }],
      yAxis: { reverse },
    });
    expect([0, 1, 2].map(i => inked(placed, 5, rows[i]!))).toEqual([true, false, false]);
    const [line] = [...placed.querySelectorAll('div')].filter(d =>
      d.style.borderTop.endsWith('rgb(' + rgb(BLUE).join(', ') + ')'),
    );
    expect(Math.abs(parseFloat(line!.style.top) - rows[2]!)).toBeLessThan(1);
  }
});

test("a hit, the tooltip and a heatmap's cell name what is under the pointer, both ways", () => {
  for (const reverse of [undefined, true]) {
    const rows = bandsOf(reverse);
    const onHover = vi.fn();
    const el = host();
    scatterChart(el, { ...ABC_PROPS, yAxis: { reverse }, onHover });
    hover(el, 20, rows[0]!);
    expect(tipRows(el)).toEqual(['g: 2, A']);
    expect(lastHit(onHover)).toMatchObject({ y: 0, source: 0 });
    hover(el, 80, rows[2]!);
    expect(tipRows(el)).toEqual(['g: 8, C']);
    const map = host();
    heatmapChart(map, { ...BOX, data: ABC, x: 'g', y: 'g', value: 'v', legend: false, yAxis: { reverse } });
    hover(map, 100 / 6, rows[0]!);
    expect(tipRows(map)).toEqual(['A · A · v: 2']);
    hover(map, 500 / 6, rows[2]!);
    expect(tipRows(map)).toEqual(['C · C · v: 8']);
  }
});

test('a wheel zoom on a text y keeps the row under the pointer, and a y brush reports and shows the categories brushed, both ways', async () => {
  for (const reverse of [undefined, true]) {
    const rows = bandsOf(reverse);
    const zoomed = host();
    const c = scatterChart(zoomed, { ...ABC_PROPS, yAxis: { reverse }, zoom: true });
    wheel(zoomed, 50, rows[0]!, -300, { ctrlKey: true });
    await nextFrame();
    const i = internalsOf(c);
    narrower(
      i.view().y.toSorted((a, b) => a - b),
      [-0.5, 2.5],
    );
    expect(i.yValue(rows[0]!)).toBeCloseTo(0, 1);

    const onBrush = vi.fn();
    const brushed = host();
    scatterChart(brushed, { ...ABC_PROPS, yAxis: { reverse }, brush: { axes: 'y' }, zoom: true, onBrush });
    drag(brushed, [50, reverse ? 99 : 1], [50, reverse ? 34 : 66]);
    const { y } = onBrush.mock.lastCall![0];
    expect(y[0]).toBeCloseTo(-0.5, 1);
    expect(y[1]).toBeCloseTo(1.5, 1);
    expect(leftTicks(brushed)).toEqual(reverse ? ['B', 'A'] : ['A', 'B']);
  }
});

const sorted = (s: readonly number[]) => s.toSorted((a, b) => a - b);

test("a y window is reported in the band's order on a scatter and horizontal bars, and a controlled view.y fed back shows the same rows", async () => {
  for (const reverse of [undefined, true]) {
    const onLayout = vi.fn();
    barChart(host(), { ...LYING, data: ABC, x: 'g', y: 'v', horizontal: true, yAxis: { reverse }, onLayout });
    expect(lastLayout(onLayout).y!.domain).toEqual(reverse ? [-0.5, 2.5] : [2.5, -0.5]);
    for (const draw of [
      (el: HTMLElement, p: object) =>
        scatterChart(el, { ...ABC_PROPS, zoom: true, yAxis: { reverse }, ...p }),
      (el: HTMLElement, p: object) =>
        barChart(el, {
          ...LYING,
          data: ABC,
          x: 'g',
          y: 'v',
          horizontal: true,
          zoom: true,
          yAxis: { reverse },
          ...p,
        }),
    ]) {
      const onViewChange = vi.fn();
      const el = host();
      const c = draw(el, { onViewChange });
      await zoomIn(el);
      const [a, b] = onViewChange.mock.lastCall![0].y as number[];
      expect(reverse ? a! < b! : a! > b!).toBe(true);
      const fed = draw(host(), { view: { y: [a, b] } });
      expect(sorted(internalsOf(fed).view().y)).toEqual(sorted(internalsOf(c).view().y));
    }
  }
});

test('after a zoom on y the same categories stay in view when yAxis.reverse flips, alone or in an update that rebuilds the chart', async () => {
  for (const start of [undefined, true])
    for (const rebuild of [false, true]) {
      const el = host();
      const c = scatterChart(el, { ...ABC_PROPS, zoom: true, yAxis: { reverse: start } });
      wheel(el, 50, bandsOf(start)[0]!, -300, { ctrlKey: true });
      await nextFrame();
      const shown = sorted(internalsOf(c).view().y);
      narrower(shown, [-0.5, 2.5]);
      const live = c.chart;
      c.update({ yAxis: { reverse: !start }, ...(rebuild && { table: true }) });
      expect(c.chart !== live).toBe(rebuild);
      expect(sorted(internalsOf(c).view().y)).toEqual(shown);
      c.update({ table: !rebuild });
      expect(sorted(internalsOf(c).view().y)).toEqual(shown);
      c.update({ yAxis: { reverse: start } });
      expect(sorted(internalsOf(c).view().y)).toEqual(shown);
    }
});

test('a controlled view.y released before yAxis.reverse flips shows the same rows; one kept through the flip is read as given', () => {
  for (const given of [
    [0.5, 2.5],
    [2.5, 0.5],
  ] as [number, number][]) {
    const c = scatterChart(host(), { ...ABC_PROPS, view: { y: given } });
    expect(sorted(internalsOf(c).view().y)).toEqual([0.5, 2.5]);
    c.update({ view: undefined });
    c.update({ yAxis: { reverse: true } });
    expect(sorted(internalsOf(c).view().y)).toEqual([0.5, 2.5]);
    c.update({ yAxis: { reverse: undefined } });
    expect(sorted(internalsOf(c).view().y)).toEqual([0.5, 2.5]);
  }
  const descending = scatterChart(host(), { ...ABC_PROPS, view: { y: [2, 1] } });
  expect(sorted(internalsOf(descending).view().y)).toEqual([1, 2]);
  descending.update({ yAxis: { reverse: true } });
  expect(sorted(internalsOf(descending).view().y)).toEqual([-0.5, 2.5]);
  const ascending = scatterChart(host(), { ...ABC_PROPS, view: { y: [1, 2] } });
  ascending.update({ yAxis: { reverse: true } });
  expect(sorted(internalsOf(ascending).view().y)).toEqual([1, 2]);
  const under = scatterChart(host(), { ...ABC_PROPS, yAxis: { reverse: true }, view: { y: [2, 1] } });
  expect(sorted(internalsOf(under).view().y)).toEqual([-0.5, 2.5]);
  const sentUnder = vi.spyOn(under.chart, 'update');
  under.update({ view: undefined });
  expect(sorted(internalsOf(under).view().y)).toEqual([-0.5, 2.5]);
  under.update({ data: [] });
  under.update({ data: ABC });
  expect(sorted(internalsOf(under).view().y)).toEqual([-0.5, 2.5]);
  expect(sentUnder.mock.calls.some(([p]) => 'view' in p)).toBe(false);
  const lying = barChart(host(), {
    ...LYING,
    data: ABC,
    x: 'g',
    y: 'v',
    horizontal: true,
    yAxis: { reverse: true },
    view: { y: [2, 1] },
  });
  lying.update({ view: undefined });
  expect(sorted(internalsOf(lying).view().y)).toEqual([-0.5, 2.5]);
  const topDown = scatterChart(host(), { ...ABC_PROPS, view: { y: [1, 2] } });
  const sentTopDown = vi.spyOn(topDown.chart, 'update');
  topDown.update({ view: undefined });
  expect(sorted(internalsOf(topDown).view().y)).toEqual([1, 2]);
  expect(sentTopDown.mock.calls.some(([p]) => 'view' in p)).toBe(false);
});

test('a stored y window holds only what the band shows: it turns when the known direction flips and is dropped where the ascending band ignored it, on a scatter and lying bars', async () => {
  const charts = {
    scatter: (el: HTMLElement, p: object) => scatterChart(el, { ...ABC_PROPS, zoom: true, ...p }),
    lying: (el: HTMLElement, p: object) =>
      barChart(el, { ...LYING, data: ABC, x: 'g', y: 'v', horizontal: true, zoom: true, ...p }),
  };
  const sent = (c: { chart: { update: (p: object) => void } }) => vi.spyOn(c.chart, 'update');
  const viewSent = (s: ReturnType<typeof sent>) => s.mock.calls.some(([p]) => 'view' in (p as object));
  for (const draw of Object.values(charts)) {
    for (const start of [undefined, true])
      for (const via of ['empty', 'rebuild', 'in place'] as const) {
        const el = host();
        const c = draw(el, { yAxis: { reverse: start } });
        wheel(el, 50, bandsOf(start)[0]!, -300, { ctrlKey: true });
        await nextFrame();
        const shown = sorted(internalsOf(c).view().y);
        narrower(shown, [-0.5, 2.5]);
        if (via === 'empty') c.update({ data: [] });
        c.update({ data: ABC, yAxis: { reverse: !start }, ...(via === 'rebuild' && { table: true }) });
        expect(sorted(internalsOf(c).view().y)).toEqual(shown);
        c.update({ yAxis: { reverse: start } });
        expect(sorted(internalsOf(c).view().y)).toEqual(shown);
      }
    for (const rebuild of [false, true]) {
      const under = draw(host(), { yAxis: { reverse: true }, view: { y: [2, 1] } });
      expect(sorted(internalsOf(under).view().y)).toEqual([-0.5, 2.5]);
      const s = sent(under);
      under.update({ view: undefined });
      under.update({ data: [] });
      under.update({ data: ABC });
      expect(sorted(internalsOf(under).view().y)).toEqual([-0.5, 2.5]);
      expect(viewSent(s)).toBe(false);
      under.update({ yAxis: { reverse: undefined }, ...(rebuild && { table: true }) });
      expect(sorted(internalsOf(under).view().y)).toEqual([-0.5, 2.5]);
      under.update({ yAxis: { reverse: true } });
      expect(sorted(internalsOf(under).view().y)).toEqual([-0.5, 2.5]);

      const released = draw(host(), { yAxis: { reverse: true }, view: { y: [2, 1] } });
      released.update({ view: undefined });
      released.update({ yAxis: { reverse: undefined }, ...(rebuild && { table: true }) });
      expect(sorted(internalsOf(released).view().y)).toEqual([-0.5, 2.5]);

      const empty = draw(host(), { data: [], yAxis: { reverse: true }, view: { y: [2, 1] } });
      empty.update({ view: undefined });
      empty.update({ data: ABC });
      expect(sorted(internalsOf(empty).view().y)).toEqual([-0.5, 2.5]);
      empty.update({ yAxis: { reverse: undefined }, ...(rebuild && { table: true }) });
      expect(sorted(internalsOf(empty).view().y)).toEqual([-0.5, 2.5]);

      const top = draw(host(), { view: { y: [2, 1] } });
      top.update({ view: undefined });
      top.update({ yAxis: { reverse: true }, ...(rebuild && { table: true }) });
      expect(sorted(internalsOf(top).view().y)).toEqual([1, 2]);
      top.update({ yAxis: { reverse: undefined } });
      expect(sorted(internalsOf(top).view().y)).toEqual([1, 2]);

      const kept = draw(host(), { yAxis: { reverse: true }, view: { y: [2, 1] } });
      kept.update({ yAxis: { reverse: undefined }, ...(rebuild && { table: true }) });
      expect(sorted(internalsOf(kept).view().y)).toEqual([1, 2]);
      kept.update({ view: undefined });
      expect(sorted(internalsOf(kept).view().y)).toEqual([1, 2]);
    }
  }
});

test('a stored y window survives an empty update that also flips yAxis.reverse, and comes back with the data in a rebuild, on a scatter and lying bars', async () => {
  const charts = {
    scatter: (el: HTMLElement, p: object) => scatterChart(el, { ...ABC_PROPS, zoom: true, ...p }),
    lying: (el: HTMLElement, p: object) =>
      barChart(el, { ...LYING, data: ABC, x: 'g', y: 'v', horizontal: true, zoom: true, ...p }),
  };
  for (const draw of Object.values(charts))
    for (const start of [undefined, true]) {
      const el = host();
      const zoomed = draw(el, { yAxis: { reverse: start } });
      wheel(el, 50, bandsOf(start)[0]!, -300, { ctrlKey: true });
      await nextFrame();
      const released = draw(host(), {
        yAxis: { reverse: start },
        view: { y: start ? [-0.5, 0.5] : [0.5, -0.5] },
      });
      released.update({ view: undefined });
      for (const c of [zoomed, released]) {
        const shown = sorted(internalsOf(c).view().y);
        narrower(shown, [-0.5, 2.5]);
        c.update({ data: [], yAxis: { reverse: !start } });
        c.update({ data: ABC, table: true });
        expect(sorted(internalsOf(c).view().y)).toEqual(shown);
        c.update({ yAxis: { reverse: start } });
        expect(sorted(internalsOf(c).view().y)).toEqual(shown);
      }
    }
});

test('a released descending window with the band swapped to ascending shows the whole domain on mount() and plot(), as before', () => {
  const y = (reverse: boolean) => band({ label: '', categories: ['A', 'B', 'C'], reverse });
  const marks = [dots({ x: [1, 2, 3], y: [0, 1, 2], r: [4, 4, 4], color: RED })];
  const m = mount(host(), {
    ...BOX,
    x: { domain: [0, 4], label: '' },
    y: y(true),
    marks,
    view: { y: [2, 1] },
  });
  expect(sorted(internalsOf(m).view().y)).toEqual([1, 2]);
  m.update({ view: undefined });
  m.update({ y: y(false) });
  expect(sorted(internalsOf(m).view().y)).toEqual([-0.5, 2.5]);
  const chart = plot(host(), {
    ...BOX,
    x: { domain: [0, 4], label: '' },
    y: y(true),
    marks,
    view: { y: [2, 1] },
  });
  chart.update({ y: y(false) });
  expect(sorted(internalsOf({ chart }).view().y)).toEqual([-0.5, 2.5]);
});

test('with horizontal and yAxis.reverse, up and down move the way they point, Home and End go to the first and last category', async () => {
  const el = host();
  const onHover = vi.fn();
  barChart(el, {
    ...A11Y_BOX,
    data: LYING_ROWS,
    x: 'c',
    y: 'v',
    series: 's',
    horizontal: true,
    yAxis: { reverse: true },
    onHover,
  });
  const ring = groupOf(el).querySelector<HTMLElement>('div[style*="border-radius"]')!;
  groupOf(el).focus();
  const steps = [
    ['{ArrowDown}', ['a · p: 1'], 0],
    ['{ArrowUp}', ['b · p: 2'], -1],
    ['{ArrowUp}', ['c · p: 3'], -1],
    ['{ArrowDown}', ['b · p: 2'], 1],
    ['{ArrowRight}', ['q', 'b · q: 5'], -1],
    ['{ArrowLeft}', ['p', 'b · p: 2'], 1],
    ['{PageDown}', ['a · p: 1'], 1],
    ['{PageUp}', ['b · p: 2'], -1],
    ['{End}', ['c · p: 3'], -1],
    ['{Home}', ['a · p: 1'], 1],
  ] as const;
  let last = NaN;
  for (const [key, text, way] of steps) {
    await keys(key);
    expect(said(el), key).toEqual(text);
    const { hit } = onHover.mock.lastCall![0]!;
    expect(parseFloat(ring.style.top)).toBeCloseTo(hit.py, 0);
    if (way) expect(Math.sign(hit.py - last), key).toBe(way);
    last = hit.py;
  }
});

test('on upright bars and a line chart up and down still change series', async () => {
  const charts = [
    [
      (el: HTMLElement) => barChart(el, { ...A11Y_BOX, data: LYING_ROWS, x: 'c', y: 'v', series: 's' }),
      'p',
      'q',
    ],
    [(el: HTMLElement) => lineChart(el, { ...A11Y_BOX, data: pair(3), y: ['a', 'b'] }), 'a', 'b'],
  ] as const;
  for (const [draw, one, other] of charts) {
    const el = host();
    draw(el);
    groupOf(el).focus();
    await keys('{ArrowRight}', '{ArrowDown}');
    expect(said(el)[0]).toBe(other);
    await keys('{ArrowUp}');
    expect(said(el)[0]).toBe(one);
  }
});

test('a scatter and a heatmap step their marks, and tables list their rows, in one order whatever way y runs', async () => {
  const twice = [...ABC, { g: 'A', v: 6, lo: 5, hi: 7 }].map((r, i) => ({ ...r, s: i % 2 ? 'odd' : 'even' }));
  const charts: [string, (el: HTMLElement, reverse?: boolean) => unknown][] = [
    [
      'two in a category',
      (el, reverse) =>
        scatterChart(el, { ...A11Y_BOX, data: twice, x: 'v', y: 'g', table: true, yAxis: { reverse } }),
    ],
    [
      'split by series',
      (el, reverse) =>
        scatterChart(el, {
          ...A11Y_BOX,
          data: twice,
          x: 'v',
          y: 'g',
          series: 's',
          table: true,
          yAxis: { reverse },
        }),
    ],
    [
      'three columns',
      (el, reverse) =>
        heatmapChart(el, {
          ...A11Y_BOX,
          data: twice,
          x: 'g',
          y: 's',
          value: 'v',
          table: true,
          yAxis: { reverse },
        }),
    ],
  ];
  for (const [name, draw] of charts) {
    const read = async (reverse?: boolean) => {
      const el = host();
      draw(el, reverse);
      groupOf(el).focus();
      const heard = [];
      for (const key of [
        '{ArrowRight}',
        '{ArrowRight}',
        '{ArrowRight}',
        '{ArrowDown}',
        '{ArrowRight}',
        '{End}',
        '{ArrowLeft}',
      ]) {
        await keys(key);
        heard.push(said(el).join(' / '));
      }
      viewData(el).click();
      return { heard, table: dataOf(el)!.body };
    };
    expect(await read(true), name).toEqual(await read());
  }
});

test('on WebGL a text y has its dots and lying error bars, and horizontal bars their category, painted and hit at its row, both ways', () => {
  const many = Array.from({ length: 30_000 }, (_, i) => ABC[i % 3]!);
  for (const reverse of [undefined, true]) {
    const rows = bandsOf(reverse);
    const onHover = vi.fn();
    const el = host();
    scatterChart(el, {
      ...ABC_PROPS,
      data: many,
      grid: false,
      errorBars: { low: 'lo', high: 'hi' },
      yAxis: { reverse },
      onHover,
    });
    expect(el.querySelectorAll('canvas')).toHaveLength(2);
    const at = (x: number, y: number) => isColor(pixel(el, x, Math.round(y), 1), RED);
    expect([at(20, rows[0]!), at(20, rows[2]!), at(80, rows[2]!), at(80, rows[0]!)]).toEqual([
      true,
      false,
      true,
      false,
    ]);
    expect([-1, 0, 1].some(d => pixel(el, 12, Math.round(rows[0]!) + d, 1)[3]! > 0)).toBe(true);
    expect([-1, 0, 1].some(d => pixel(el, 12, Math.round(rows[2]!) + d, 1)[3]! > 0)).toBe(false);
    hover(el, 12, rows[0]!);
    expect(lastHit(onHover)).toMatchObject({ y: 0, mark: { type: 'errorBars' } });
    hover(el, 20, rows[0]! + 8);
    expect(lastHit(onHover)).toMatchObject({ y: 0, mark: { type: 'dots' } });

    const bars = host();
    const onBar = vi.fn();
    const data = Array.from({ length: 10_000 }, (_, i) => ({ c: 'c' + i, v: i < 100 ? 10 : 1 }));
    barChart(bars, {
      ...LYING,
      data,
      x: 'c',
      y: 'v',
      horizontal: true,
      xAxis: { domain: [0, 10] },
      yAxis: { reverse },
      onHover: onBar,
    });
    expect(bars.querySelectorAll('canvas')).toHaveLength(2);
    const [first, last] = reverse ? [99.5, 0.5] : [0.5, 99.5];
    expect([pixel(bars, 95, first, 1)[3]! > 0, pixel(bars, 95, last, 1)[3]! > 0]).toEqual([true, false]);
    hover(bars, 95, first);
    expect(lastHit(onBar)!.y).toBeLessThan(100);
  }
});

test('with horizontal, the data table is the one the upright chart gives', () => {
  const tabled = (horizontal: boolean) => {
    const el = host();
    barChart(el, { ...A11Y_BOX, data: LYING_ROWS, x: 'c', y: 'v', series: 's', table: true, horizontal });
    viewData(el).click();
    return dataOf(el);
  };
  const upright = tabled(false);
  expect(upright!.body.length).toBe(3);
  expect(upright!.caption).toBe('v by c: p, q');
  expect(tabled(true)).toEqual(upright);
});

test('with horizontal, xAxis: false hides the values and yAxis: false the categories', () => {
  const drawn = (props: object) => {
    const el = host();
    barChart(el, { ...KEPT, data: SIDED, x: 'c', y: 'v', horizontal: true, ...props });
    return { left: leftTicks(el), bottom: axisTextOf(el).xTicks };
  };
  const shown = drawn({});
  expect(shown.left).toEqual(['a', 'b']);
  expect(shown.bottom.length).toBeGreaterThan(0);
  expect(drawn({ xAxis: false })).toEqual({ left: ['a', 'b'], bottom: [] });
  expect(drawn({ yAxis: false })).toEqual({ left: [], bottom: shown.bottom });
});

test('a window zoomed on both axes is dropped when update() lays the bars down or stands them up', async () => {
  const el = host();
  const onViewChange = vi.fn();
  const onLayout = vi.fn<(layout: Layout) => void>();
  const props = {
    ...LYING,
    data: SIDED,
    x: 'c',
    y: 'v',
    zoom: { axes: 'xy' },
    onViewChange,
    onLayout,
  } as const;
  const c = barChart(el, { ...props, horizontal: true });
  const whole = () => {
    const { x, y } = onLayout.mock.lastCall![0];
    return { x: x!.domain, y: y!.domain };
  };
  const lying = whole();
  await zoomIn(el);
  expect(whole()).not.toEqual(lying);
  c.update({ horizontal: false });
  const upright = whole();
  const fresh = host();
  barChart(fresh, { ...props });
  expect(upright).toEqual(whole());
  c.update({ horizontal: true });
  expect(whole()).toEqual(lying);
});

test('with horizontal, the grid lines stand at the value ticks, none lies across a category, and grid: false hides them', () => {
  const drawn = (extra: object) => {
    const el = host();
    const onLayout = vi.fn<(layout: Layout) => void>();
    barChart(el, {
      ...KEPT,
      data: SIDED,
      x: 'c',
      y: 'v',
      horizontal: true,
      xAxis: { domain: [-4, 4], step: 1 },
      onLayout,
      ...extra,
    });
    const { xPx } = onLayout.mock.lastCall![0];
    const most = (v: number) => Math.max(...[-1, 0, 1].map(d => tall(columnOf(el, xPx!(v) + d), light.grid)));
    return { atTick: most(2), between: most(3) };
  };
  const shown = drawn({});
  expect(shown.atTick).toBeGreaterThan(100);
  expect(shown.between).toBe(0);
  expect(drawn({ grid: false })).toEqual({ atTick: 0, between: 0 });
});

test('with horizontal, the description names the values by the categories, as the upright chart does', () => {
  const named = (horizontal: boolean) => {
    const el = host();
    barChart(el, { ...LYING, data: SIDED, x: 'c', y: 'v', horizontal });
    return el.querySelector('canvas')!.getAttribute('aria-label');
  };
  expect(named(true)).toBe('v by c: v');
  expect(named(false)).toBe('v by c: v');
});

test('horizontal throws on a combo and with y2 or y2Axis, from update() too', () => {
  const data = [{ c: 'a', v: 1, w: 2 }];
  for (const horizontal of [true, false])
    expect(() => comboChart.spec({ data, x: 'c', bars: 'v', horizontal } as never)).toThrow(
      "comboChart: horizontal does not apply, as a combo's bars stand upright",
    );
  const message = 'barChart: horizontal does not apply with y2 or y2Axis, as lying bars have one value axis';
  expect(() => barChart.spec({ data, x: 'c', y: 'v', y2: 'w', horizontal: true })).toThrow(message);
  for (const y2Axis of [{}, false] as const)
    expect(() => barChart.spec({ data, x: 'c', y: 'v', y2Axis, horizontal: true })).toThrow(message);
  const c = barChart(host(), { ...BOX, data, x: 'c', y: 'v', y2: 'w' });
  expect(() => c.update({ horizontal: true })).toThrow(message);
});

test('update() lays the bars down and stands them up again, with the keys, zoom and help text following', async () => {
  const el = host();
  const onViewChange = vi.fn();
  const onLayout = vi.fn<(layout: Layout) => void>();
  const c = barChart(el, { ...LYING, data: SIDED, x: 'c', y: 'v', zoom: true, onViewChange, onLayout });
  const upright = helpOf(el);
  const whole = () => {
    const { x, y } = onLayout.mock.lastCall![0];
    return { x: x!.domain, y: y!.domain };
  };
  const first = whole();
  c.update({ horizontal: true });
  expect(helpOf(el)).toContain('Up and down arrows step through the rows.');
  await zoomIn(el);
  expect(onViewChange.mock.lastCall![0].x).toEqual([-1, 2]);
  c.update({ horizontal: false });
  expect(whole()).toEqual(first);
  expect(helpOf(el)).toBe(upright);
  onViewChange.mockClear();
  await zoomIn(el);
  expect(onViewChange.mock.lastCall![0].y).toEqual([-1, 2]);
});

type Dashed = { color: string; dash?: number[]; dashFrom?: number; shape?: string };
const byGroup = (o: Options): Record<string, Dashed> =>
  Object.fromEntries(o.marks.map(m => [m.group!, m.options as Dashed]));
const ARMS = [
  { t: 0, arm: 'control', v: 1 },
  { t: 0, arm: 'treated', v: 2 },
  { t: 1, arm: 'control', v: 2 },
  { t: 1, arm: 'treated', v: 3 },
  { t: 1, arm: 'placebo', v: 1 },
];

test('lineChart: dash dashes every line, dashes go by place, repeated, or by series id, and dashFrom reaches each', () => {
  const wide = pair(3);
  const dashOf = (p: LineChartProps<typeof wide>) =>
    Object.values(byGroup(lineChart.spec({ data: wide, y: ['a', 'b', 'x'], ...p }))).map(o => o.dash);
  expect(dashOf({})).toEqual([undefined, undefined, undefined]);
  expect(dashOf({ dash: [4, 2] })).toEqual([
    [4, 2],
    [4, 2],
    [4, 2],
  ]);
  expect(
    dashOf({
      dashes: [
        [1, 1],
        [0, 6],
      ],
    }),
  ).toEqual([
    [1, 1],
    [0, 6],
    [1, 1],
  ]);
  expect(dashOf({ dash: [4, 2], dashes: { b: [0, 6], gone: [9, 9] } })).toEqual([
    [4, 2],
    [0, 6],
    [4, 2],
  ]);
  expect(dashOf({ dashes: [] })).toEqual([undefined, undefined, undefined]);
  for (const data of [ARMS, [...ARMS].reverse()]) {
    const lines = byGroup(
      lineChart.spec({ data, x: 't', y: 'v', series: 'arm', dashes: { treated: [2, 2] } }),
    );
    expect(Object.keys(lines).sort()).toEqual(['control', 'placebo', 'treated']);
    expect(lines.treated!.dash).toEqual([2, 2]);
    expect([lines.control!.dash, lines.placebo!.dash]).toEqual([undefined, undefined]);
  }
  const from = byGroup(lineChart.spec({ data: wide, y: ['a', 'b'], dashFrom: 1 }));
  expect([from.a!.dashFrom, from.b!.dashFrom]).toEqual([1, 1]);
  expect(lineChart.spec({ data: wide }).marks[0]!.options).not.toHaveProperty('dashFrom');
  const dated = lineChart.spec({ data: days(3, i => ({ v: i })), dashFrom: '2024-01-02' });
  expect((dated.marks[0]!.options as Dashed).dashFrom).toBe(Date.UTC(2024, 0, 2));
});

test('dash, dashes, dashFrom and shapes given loose, as from JSON, throw their own errors', () => {
  const wide = pair(3);
  const lined = (p: object) => () => lineChart.spec({ data: wide, y: ['a', 'b'], ...p });
  const combo = (p: object) => () => comboChart.spec({ data: wide, x: 'x', lines: 'a', bars: 'b', ...p });
  const dashed = 'dash takes lengths of 0 or more, not all 0';
  for (const p of [{ dashes: [4, 2] }, { dashes: { a: 4 } }, { dash: 4 }, { dash: '4' }]) {
    expect(lined(p), JSON.stringify(p)).toThrow(`lineChart: ${dashed}`);
    expect(combo(p), JSON.stringify(p)).toThrow(`comboChart: ${dashed}`);
  }
  for (const dashes of [4, 'x', true]) {
    expect(lined({ dashes })).toThrow('lineChart: dashes takes a list, or an object by series id');
    expect(combo({ dashes })).toThrow('comboChart: dashes takes a list, or an object by series id');
  }
  for (const shapes of ['star', 5])
    expect(() =>
      scatterChart.spec({ data: ARMS, x: 't', y: 'v', series: 'arm', shapes: shapes as never }),
    ).toThrow('scatterChart: shapes takes a list, or an object by series id');
  for (const dashFrom of [{}, [1], true, null])
    expect(lined({ dashFrom })).toThrow('lineChart: dashFrom takes a finite x');
  expect(combo({ dashFrom: 'nowhere' })).toThrow('comboChart: dashFrom takes a finite x');
  expect(lined({ dash: null, dashes: null })).not.toThrow();
  const c = lineChart(host(), { ...BOX, data: wide, y: ['a', 'b'] });
  expect(() => c.update({ dashes: [4, 2] as never })).toThrow(`lineChart: ${dashed}`);
  expect(() => c.update({ dashes: 4 as never })).toThrow('dashes takes a list, or an object by series id');
  for (const loose of ['4,2', ['4', '2'], [new Number(4), 2]]) {
    const one = lineChart(host(), { ...BOX, data: wide, y: 'a', dashes: [[4, 2]] });
    expect(() => one.update({ dashes: [loose] as never }), JSON.stringify(loose)).toThrow(dashed);
  }
});

test("comboChart dashes its lines, by the series' place among all of them or by id, and never its bars", () => {
  const data = pair(3);
  const spec = (p: Partial<ComboProps<typeof data>>) =>
    byGroup(comboChart.spec({ data, x: 'x', lines: 'a', bars: 'b', y2Lines: 'x', ...p }));
  const placed = spec({
    dashes: [
      [1, 1],
      [2, 2],
      [3, 3],
    ],
    dashFrom: 1,
  });
  expect([placed.a!.dash, placed.b!.dash, placed.x!.dash]).toEqual([[1, 1], undefined, [3, 3]]);
  expect([placed.a!.dashFrom, placed.b!.dashFrom, placed.x!.dashFrom]).toEqual([1, undefined, 1]);
  const named = spec({ dash: [5, 5], dashes: { x: [0, 6] } });
  expect([named.a!.dash, named.b!.dash, named.x!.dash]).toEqual([[5, 5], undefined, [0, 6]]);
});

test('dash, dashes and dashFrom: an equal copy sends nothing and a change redraws', () => {
  const data = pair(3);
  const props = (): LineChartProps<typeof data> => ({
    data,
    y: ['a', 'b'],
    dash: [4, 2],
    dashes: { b: [0, 6] },
    dashFrom: 1,
  });
  const c = lineChart(host(), { ...BOX, ...props() });
  const update = vi.spyOn(c.chart, 'update');
  c.update(props());
  expect(update).not.toHaveBeenCalled();
  for (const change of [
    { dash: [4, 3] },
    { dashes: { a: [0, 6] } },
    { dashFrom: 2 },
    { dashes: undefined },
  ]) {
    c.update(change);
    expect(update).toHaveBeenCalledTimes(1);
    expect(Object.keys(update.mock.calls[0]![0])).toEqual(['marks']);
    update.mockClear();
  }
});

test("scatterChart: shape draws every dot's glyph, 'dot' a circle, and shapes go by place or by series id", () => {
  const glyphs = (p: Partial<ScatterProps<typeof ARMS>>) =>
    Object.values(byGroup(scatterChart.spec({ data: ARMS, x: 't', y: 'v', series: 'arm', ...p }))).map(
      o => o.shape,
    );
  expect(glyphs({ shape: 'square' })).toEqual(['square', 'square', 'square']);
  expect(glyphs({})).toEqual([undefined, undefined, undefined]);
  expect(glyphs({ shape: 'dot' })).toEqual([undefined, undefined, undefined]);
  expect(glyphs({ shapes: ['star', 'triangle'] })).toEqual(['star', 'triangle', 'star']);
  expect(glyphs({ shape: 'square', shapes: { treated: 'star', gone: 'triangle' } })).toEqual([
    'square',
    'star',
    'square',
  ]);
  expect(glyphs({ shape: 'circle' })).toEqual(['circle', 'circle', 'circle']);
  expect(() => scatterChart.spec({ data: ARMS, x: 't', y: 'v', shape: 'hexagon' as never })).toThrow(
    "scatterChart: shape takes 'circle', 'square', 'triangle' or 'star'",
  );
});

test("scatterChart: shape 'tick' takes no shapes, and keeps its other checks", () => {
  const data = pair(3);
  expect(() => scatterChart.spec({ data, x: 'x', y: 'a', shape: 'tick', shapes: ['star'] })).toThrow(
    "scatterChart: shapes does not apply to shape 'tick'",
  );
  expect(() => scatterChart.spec({ data, x: 'x', y: 'a', shape: 'tick', ring: 1 })).toThrow(
    "scatterChart: ring does not apply to shape 'tick'",
  );
  expect(scatterChart.spec({ data, x: 'x', y: 'a', shape: 'tick' }).marks[0]!.type).toBe('ticks');
});

test('a series per cohort and arm takes its glyph from shapes and its colour from colors, both by id', () => {
  const data = ['a-control', 'a-treated', 'b-control', 'b-treated'].map((g, i) => ({ g, x: i, y: i }));
  const marks = byGroup(
    scatterChart.spec({
      data,
      x: 'x',
      y: 'y',
      series: 'g',
      shapes: { 'a-control': 'square', 'a-treated': 'square', 'b-control': 'star', 'b-treated': 'star' },
      colors: { 'a-control': RED, 'b-control': RED, 'a-treated': BLUE, 'b-treated': BLUE },
    }),
  );
  expect(Object.entries(marks).map(([g, o]) => [g, o.shape, o.color])).toEqual([
    ['a-control', 'square', RED],
    ['a-treated', 'square', BLUE],
    ['b-control', 'star', RED],
    ['b-treated', 'star', BLUE],
  ]);
});

test('colors by id: a listed series takes its colour, the rest their slot, an unknown id nothing, on every series chart', () => {
  const slots = (n: number) => palette.slice(0, n);
  const data = pair(3);
  const colorsOf = (o: Options) => o.marks.filter(m => m.group !== undefined).map(m => m.color);
  const theme = 'light' as const;
  for (const chart of [lineChart, areaChart, barChart] as const)
    expect(
      colorsOf(chart.spec({ data, x: 'x', y: ['a', 'b'], theme, colors: { b: RED, gone: BLUE } })),
    ).toEqual([slots(1)[0], RED]);
  expect(
    colorsOf(
      scatterChart.spec({ data: ARMS, x: 't', y: 'v', series: 'arm', theme, colors: { placebo: RED } }),
    ),
  ).toEqual([...slots(2), RED]);
  expect(
    colorsOf(comboChart.spec({ data, x: 'x', lines: 'a', bars: 'b', theme, colors: { a: RED } })).sort(
      (a, b) => a!.localeCompare(b!),
    ),
  ).toEqual([RED, palette[1]!].sort((a, b) => a.localeCompare(b)));
  const radar = radarChart.spec({ data: ratings(), x: 'feature', y: ['a', 'b'], theme, colors: { b: RED } });
  expect(radar.marks.slice(1).map(m => m.color)).toEqual([palette[0], RED]);
  const pie = pieChart.spec({
    data: visits(),
    label: 'source',
    value: 'visits',
    theme,
    colors: { direct: RED },
  });
  expect(partOf(pie).colors).toEqual([palette[0], RED]);
  const funnel = funnelChart.spec({
    data: visits(),
    label: 'source',
    value: 'visits',
    theme,
    colors: { search: RED },
  });
  expect(partOf(funnel).colors).toEqual([RED, palette[1]]);
  expect(partOf(pieChart.spec({ data: [1, 2], theme, colors: { a: RED } })).colors).toEqual(slots(2));
});

test('colors by id leave an unlisted series on --swiftplot-color-N, in the legend too', () => {
  const el = under('--swiftplot-color-2: #ff00ff');
  lineChart(el, {
    width: 300,
    height: 200,
    animate: false,
    data: pair(),
    y: ['a', 'b', 'x'],
    colors: { x: RED },
  });
  expect(entriesOf(el).map(e => getComputedStyle(e.firstElementChild!).backgroundColor)).toEqual([
    `rgb(${rgb(palette[0]!).join(', ')})`,
    'rgb(255, 0, 255)',
    'rgb(255, 0, 0)',
  ]);
});

test('candlestick, histogram, box plot and heatmap take colors as a list only', () => {
  const day = { day: '2026-11-02', open: 1, high: 2, low: 0, close: 1, t: 'a', s: 'b', v: 1 };
  const colors = { a: RED };
  for (const [made, why] of [
    [() => candlestickChart.spec({ data: [day], x: 'day', colors } as never), 'there is one series'],
    [() => histogramChart.spec({ data: [1, 2], colors } as never), 'there is one series'],
    [() => boxPlotChart.spec({ data: [1, 2], colors } as never), 'there is one series'],
    [
      () => heatmapChart.spec({ data: [day], x: 't', y: 's', value: 'v', colors } as never),
      'the cells take their colours from color',
    ],
  ] as const)
    expect(made).toThrow(`colors by id does not apply, as ${why}; pass a list`);
  for (const chart of [candlestickChart, histogramChart, boxPlotChart, heatmapChart])
    expect(() => chart.spec({ data: [], colors } as never)).toThrow('colors by id does not apply');
  expect(() => histogramChart.spec({ data: [1, 2], colors: [RED] })).not.toThrow();
  expect(() => heatmapChart.spec({ data: [day], x: 't', y: 's', value: 'v', colors: [RED] })).not.toThrow();
});

test('a sankey takes colors by node name whatever order the links name the nodes in, the rest on their slots', () => {
  const links = [
    { from: 'Visit', to: 'Paid', amount: 2 },
    { from: 'Visit', to: 'Failed', amount: 1 },
    { from: 'Visit', to: 'Left', amount: 1 },
  ];
  for (const data of [links, [...links].reverse()]) {
    const { links: l, colors } = linksOf(
      sankeyChart.spec({ data, theme: 'light', colors: { Paid: RED, Failed: BLUE } }),
    );
    const byNode = Object.fromEntries(l.nodes.map((n, i) => [n, colors[i]]));
    expect([byNode.Paid, byNode.Failed]).toEqual([RED, BLUE]);
    expect(byNode.Visit).toBe(palette[l.nodes.indexOf('Visit')]);
    expect(byNode.Left).toBe(palette[l.nodes.indexOf('Left')]);
  }
});

test('a treemap and a sunburst take colors by the name of the top branch', () => {
  const roots = [
    { name: 'x', value: 1 },
    { name: 'y', value: 2, children: [{ name: 'z', value: 2 }] },
  ];
  const lone = { name: 'all', children: roots };
  for (const chart of [treemapChart, sunburstChart])
    for (const data of [roots, lone]) {
      const m = chart.spec({ data, theme: 'light', colors: { y: RED, z: BLUE, all: BLUE } }).marks[0]!;
      expect((m.options as { colors: string[] }).colors).toEqual([palette[0], RED]);
    }
  const one = treemapChart.spec({ data: { name: 'all', value: 1 }, theme: 'light', colors: { all: RED } });
  expect((one.marks[0]!.options as { colors: string[] }).colors).toEqual([RED]);
});

test("barChart color gives each bar its row's colour by field or by accessor, in the order of the data, lying, labelled and cumulative", () => {
  const rows = [
    { ink: '#00ff00', c: 'b', v: 2 },
    { ink: '#123456', c: null, v: 9 },
    { ink: '#0000ff', c: 'a', v: 1 },
    { c: 'z', v: 3 },
    { ink: '', c: 'd', v: 4 },
  ];
  const drawn = (p: Partial<BarChartProps<typeof rows>>) => {
    const spec = barChart.spec({ data: rows, y: 'v', colors: [RED], ...p });
    const bars = spec.marks.find(m => m.type === 'bar')!;
    return { categories: (spec.x as BandAxis).categories, colors: (bars.options as BarOptions).colors };
  };
  // The colour field is no x candidate, and leaves no text to read as long data.
  expect(drawn({ color: 'ink' })).toEqual({
    categories: ['b', 'a', 'z', 'd'],
    colors: ['#00ff00', '#0000ff', RED, RED],
  });
  for (const more of [{ horizontal: true }, { text: true }, { cumulative: true }])
    expect([more, drawn({ x: 'c', color: 'ink', ...more }).colors]).toEqual([
      more,
      ['#00ff00', '#0000ff', RED, RED],
    ]);
  // Without the field named as color, a text field left over still reads as long data, as on 0.8.0.
  const bare = rows.map(({ c, v }) => ({ c, v }));
  const seen: number[] = [];
  const read = (p: Partial<BarChartProps<typeof bare>>) => {
    const bars = barChart.spec({ data: bare, x: 'c', y: 'v', colors: [RED], ...p }).marks[0]!;
    return (bars.options as BarOptions).colors;
  };
  expect(read({ color: (r, i) => (seen.push(i), i % 2 ? BLUE : r.c === 'b' ? '#00ff00' : null) })).toEqual([
    '#00ff00',
    RED,
    BLUE,
    RED,
  ]);
  expect(seen).toEqual([0, 1, 2, 3, 4]);
  expect(read({})).toBeUndefined();
  // A column with no colour at all reads as no values, not as numbers.
  expect(read({ color: () => '' })).toEqual([RED, RED, RED, RED]);
  expect(
    barChart.spec({ data: { c: ['a', 'b'], v: [1, 2], ink: [RED, BLUE] }, color: 'ink' }).marks[0]!.options,
  ).toMatchObject({ colors: [RED, BLUE] });
  expect(() => barChart.spec({ data: [], color: 'ink' } as never)).not.toThrow();
});

test('barChart color takes one y and no series or stack, and a field of CSS colours, on build and on update', () => {
  const rows = [{ c: 'a', v: 1, w: 2, ink: RED }];
  const spec = (p: Record<string, unknown>) => () =>
    barChart.spec({ data: rows, x: 'c', y: 'v', color: 'ink', ...p } as never);
  const one = /^barChart: color takes one y, without series or stack/;
  expect(spec({ y: ['v', 'w'] })).toThrow(one);
  expect(spec({ y2: 'w' })).toThrow(one);
  expect(spec({ data: [{ ...rows[0], s: 'p' }], series: 's' })).toThrow(one);
  expect(spec({ stack: true })).toThrow(one);
  expect(spec({ data: [], y: ['v', 'w'] })).toThrow(one);
  expect(spec({ data: [{ c: 'a', v: 1 }], color: 'v' })).toThrow(
    /color "v" is number, not CSS colours as text\..*Pass color as a field of CSS colours\.$/,
  );
  expect(spec({ data: [{ c: 'a', v: 1 }], color: () => 1 })).toThrow(
    /the accessor color is number, not CSS colours as text/,
  );
  expect(spec({ color: 'nope' })).toThrow(/there is no field "nope"/);
  expect(spec({})).not.toThrow();

  const el = host();
  const chart = barChart(el, { data: rows, x: 'c', y: 'v', color: 'ink', ...BOX });
  onTestFinished(() => chart.destroy());
  expect(() => chart.update({ color: 'ink', stack: true } as never)).toThrow(one);
  expect(() => chart.update({ data: [{ c: 'a', v: 1, w: 2 }], color: 'w' } as never)).toThrow(
    /color "w" is number, not CSS colours as text/,
  );
});

test('barChart color paints each bar in its colour, a variable resolved, answers the tooltip in it, and toBlob draws it', async () => {
  const el = host();
  el.style.setProperty('--ink', '#00ff00');
  const data = [
    { c: 'a', v: 1, ink: RED },
    { c: 'b', v: 1, ink: BLUE },
    { c: 'c', v: 1, ink: 'var(--ink)' },
  ];
  const chart = barChart(el, {
    data,
    color: 'ink',
    ...BOX,
    xAxis: false,
    yAxis: false,
    grid: false,
  });
  onTestFinished(() => chart.destroy());
  const at = [17, 50, 83];
  expect(at.map(x => pixel(el, x, 95))).toEqual([
    [...rgb(RED), 255],
    [...rgb(BLUE), 255],
    [0, 255, 0, 255],
  ]);
  const image = await decode(await toBlob(chart, { scale: 1 }));
  expect(at.map(x => image.at(x, 95))).toEqual([
    [...rgb(RED), 255],
    [...rgb(BLUE), 255],
    [0, 255, 0, 255],
  ]);
  hover(el, 83, 95);
  expect(tipRowsOf(el).map(r => swatchOf(r)?.style.backgroundColor)).toContain('rgb(0, 255, 0)');
});

const followed = [
  ['lineChart', lineChart, {}],
  ['areaChart', areaChart, {}],
  ['scatterChart', scatterChart, { y: 'a' }],
  ['comboChart', comboChart, { lines: 'a' }],
  ['comboChart with bars', comboChart, { bars: 'a' }],
  ['candlestickChart', candlestickChart, { open: 'a', high: 'a', low: 'a', close: 'a' }],
] as const;
type Followed = { chart: object; update(p: object): void; destroy(): void };
const upToRows = (end: number) => Array.from({ length: end + 1 }, (_, x) => ({ x, a: 1 + (x % 3) }));
const insideOf = (c: Followed) => captures.get(c.chart as never)!(true) as Internals;

test.each(followed)(
  '%s with follow: true follows new data, uncontrolled and with the view echoed',
  async (_, chart, fields) => {
    for (const controlled of [false, true]) {
      const el = host();
      el.style.cssText = 'width:300px;height:200px';
      const onViewChange = vi.fn();
      const draw = chart as unknown as (el: HTMLElement, p: object) => Followed;
      const props = { ...fields, x: 'x', follow: true, zoom: true, animate: false, onViewChange };
      const c = draw(el, { data: upToRows(10), ...props });
      const end = 10;
      if (controlled) {
        onViewChange.mockImplementation(view => c.update({ view }));
        c.update({ view: { x: [end - 5, end] } });
      } else insideOf(c).propose({ x: [end - 5, end] });
      onViewChange.mockClear();
      for (const last of [12, 14]) {
        c.update({ data: upToRows(last) });
        await nextFrame();
        const [lo, hi] = insideOf(c).view().x;
        expect([controlled, hi]).toEqual([controlled, last]);
        expect(hi - lo).toBeCloseTo(5, 9);
      }
      expect(onViewChange).toHaveBeenCalledTimes(2);
      c.destroy();
      el.remove();
    }
  },
);

test('scatterChart with lying error bars follows the dots, not the high end of their intervals', async () => {
  const el = host();
  el.style.cssText = 'width:300px;height:200px';
  const rows = (end: number) => upToRows(end).map(r => ({ ...r, low: r.x - 1, high: r.x + 1 }));
  const c = scatterChart(el, {
    data: rows(10),
    x: 'x',
    y: 'a',
    errorBars: { low: 'low', high: 'high', axis: 'x' },
    follow: true,
    zoom: true,
    animate: false,
  });
  onTestFinished(() => c.destroy());
  insideOf(c).propose({ x: [5, 10] });
  c.update({ data: rows(12) });
  await nextFrame();
  expect(insideOf(c).view().x).toEqual([7, 12]);
});

test('follow moves the window once while the new data animates in, and the animation leaves it there', async () => {
  const el = host();
  el.style.cssText = 'width:300px;height:200px';
  const onViewChange = vi.fn();
  const c = lineChart(el, {
    data: upToRows(10),
    follow: true,
    zoom: true,
    view: { x: [5, 10] },
    onViewChange,
  });
  await twoFrames();
  c.update({ data: upToRows(12) });
  await nextFrame();
  expect(insideOf(c).view().x).toEqual([7, 12]);
  await new Promise(r => setTimeout(r, 400));
  await nextFrame();
  expect(insideOf(c).view().x).toEqual([7, 12]);
  expect(onViewChange.mock.calls.map(([v]) => v.x)).toEqual([[7, 12]]);
  c.destroy();
});

test('follow: false given by update() stops following, and true starts again', async () => {
  const el = host();
  el.style.cssText = 'width:300px;height:200px';
  const c = lineChart(el, {
    data: upToRows(10),
    follow: true,
    zoom: true,
    animate: false,
    view: { x: [5, 10] },
  });
  c.update({ follow: false, data: upToRows(12) });
  await nextFrame();
  expect(insideOf(c).view().x).toEqual([5, 10]);
  c.update({ follow: true, view: { x: [7, 12] } });
  c.update({ data: upToRows(13) });
  await nextFrame();
  expect(insideOf(c).view().x).toEqual([8, 13]);
  c.destroy();
});

test('follow throws on charts with no newest x along their axis and on those without axes, at build and at update', () => {
  const rows = [
    { t: 'a', s: 'b', v: 1 },
    { t: 'a', s: 'd', v: 2 },
  ];
  const root = { name: 'all', children: [{ name: 'a', value: 1 }] };
  for (const [chart, props, says] of [
    [barChart, {}, 'barChart: follow does not apply to bars'],
    [histogramChart, { x: 'v' }, 'histogramChart: follow does not apply to bins'],
    [boxPlotChart, { x: 't', y: 'v' }, 'boxPlotChart: follow does not apply to boxes'],
    [heatmapChart, { x: 't', y: 's', value: 'v' }, 'heatmapChart: follow does not apply to a grid of cells'],
    [pieChart, { label: 't', value: 'v' }, 'pieChart: follow does not apply, as there are no axes'],
    [funnelChart, { label: 't', value: 'v' }, 'funnelChart: follow does not apply, as there are no axes'],
    [
      radialBarChart,
      { label: 't', value: 'v' },
      'radialBarChart: follow does not apply, as there are no axes',
    ],
    [radarChart, { x: 't', y: 'v' }, 'radarChart: follow does not apply, as there are no axes'],
    [
      sankeyChart,
      { source: 't', target: 's', value: 'v' },
      'sankeyChart: follow does not apply, as there are no axes',
    ],
    [treemapChart, { data: root }, 'treemapChart: follow does not apply, as there are no axes'],
    [sunburstChart, { data: root }, 'sunburstChart: follow does not apply, as there are no axes'],
  ] as const) {
    const { spec } = chart as unknown as { spec: (p: object) => unknown };
    expect(() => spec({ data: rows, ...props, follow: true }), says).toThrow(says);
    expect(() => spec({ data: rows, ...props, follow: false }), says).toThrow(says);
  }
  const named = rows.map(({ t, v }) => ({ t, v, open: v, high: v, low: v, close: v }));
  for (const [chart, props, name] of [
    [lineChart, {}, 'lineChart'],
    [areaChart, {}, 'areaChart'],
    [comboChart, { lines: 'v' }, 'comboChart'],
    [candlestickChart, { x: 't' }, 'candlestickChart'],
  ] as const) {
    const { spec } = chart as unknown as { spec: (p: object) => unknown };
    expect(() => spec({ data: named, ...props, follow: true })).toThrow(
      `${name}: follow does not apply to a text x`,
    );
  }
  expectTypeOf<LineChartProps<{ x: number }[]>>().toHaveProperty('follow');
  expectTypeOf<BarChartProps<{ x: number }[]>>().not.toHaveProperty('follow');
  const c = barChart(host(), { data: rows.map(({ t, v }) => ({ t, v })) });
  expect(() => c.update({ follow: true } as never)).toThrow('barChart: follow does not apply to bars');
  c.destroy();
});

test('lineChart hit gives onHover and onClick the row of the line with its source, and keeps the x tooltip', () => {
  const data = [
    { t: 6, v: 2 },
    { t: 2, v: 8 },
    { t: 4, v: 5 },
  ];
  const tips: unknown[] = [];
  for (const hit of [false, true]) {
    const [onHover, onClick] = [vi.fn(), vi.fn()];
    const el = host();
    lineChart(el, { data, x: 't', y: 'v', hit, ...BOX, ...DOMAINS, onHover, onClick });
    hover(el, 21, 23);
    tips.push(tipRows(el));
    click(el, 21, 23);
    if (!hit) {
      expect([lastHit(onHover), onClick.mock.lastCall![0]]).toEqual([null, null]);
      continue;
    }
    expect(lastHit(onHover)).toMatchObject({ row: 0, source: 1, x: 2, y: 8, mark: { type: 'line' } });
    expect(onClick.mock.lastCall![0]).toMatchObject({ row: 0, source: 1 });
    hover(el, 50, 50);
    expect(lastHit(onHover)).toMatchObject({ row: 1, source: 2 });
  }
  expect(tips[1]).toEqual(tips[0]);
});

test('lineChart hit answers by series and by y with the source of the row', () => {
  const [bySeries, byY] = [vi.fn(), vi.fn()];
  const long = host();
  lineChart(long, {
    data: [
      { t: 2, v: 8, s: 'a' },
      { t: 2, v: 1, s: 'b' },
      { t: 6, v: 2, s: 'a' },
      { t: 6, v: 3, s: 'b' },
    ],
    x: 't',
    y: 'v',
    series: 's',
    hit: true,
    ...BOX,
    ...DOMAINS,
    onHover: bySeries,
  });
  const el = host();
  lineChart(el, {
    data: [
      { t: 2, a: 8, b: 1 },
      { t: 6, a: 2, b: 3 },
    ],
    x: 't',
    y: ['a', 'b'],
    hit: true,
    ...BOX,
    ...DOMAINS,
    onHover: byY,
  });
  hover(long, 21, 89);
  expect(lastHit(bySeries)).toMatchObject({ row: 0, source: 1, mark: { key: 'series:b' } });
  hover(el, 59, 71);
  expect(lastHit(byY)).toMatchObject({ row: 1, source: 1, mark: { key: 'series:b' } });
});

test("lineChart hit's keys report the row to onHover at its point", async () => {
  const onHover = vi.fn();
  const el = host();
  lineChart(el, {
    data: [
      { t: 6, v: 2 },
      { t: 2, v: 8 },
    ],
    x: 't',
    y: 'v',
    hit: true,
    ...A11Y_BOX,
    onHover,
  });
  groupOf(el).focus();
  await keys('{Home}');
  const first = onHover.mock.lastCall![0] as Hover;
  expect(first.hit).toMatchObject({ row: 0, source: 1, x: 2, y: 8 });
  expect([first.hit!.px, first.hit!.py]).toEqual([first.px, first.py]);
  await keys('{ArrowRight}');
  expect(lastHit(onHover)).toMatchObject({ row: 1, source: 0 });
});

test("comboChart's lines take hit, and its bars still answer first", () => {
  const onHover = vi.fn();
  const el = host();
  comboChart(el, {
    data: [
      { x: 2, a: 9, b: 4 },
      { x: 8, a: 1, b: 4 },
    ],
    x: 'x',
    lines: 'a',
    bars: 'b',
    hit: true,
    ...BOX,
    ...DOMAINS,
    onHover,
  });
  hover(el, 50, 50);
  expect(lastHit(onHover)).toMatchObject({ row: 0, source: 0, mark: { type: 'line' } });
  hover(el, 80, 88);
  expect(lastHit(onHover)).toMatchObject({ row: 1, source: 1, mark: { type: 'bar' } });
});

test('types: hit is for lines and a combo, not areas', () => {
  lineChart.spec({ data: [1, 2], hit: true });
  comboChart.spec({ data: [{ x: 1, a: 1 }], x: 'x', lines: 'a', hit: true });
  // @ts-expect-error an area answers no pointer
  areaChart.spec({ data: [1, 2], hit: true });
});

/** The device pixels the first canvas inks, as [left, top, right, bottom], and its size. */
const inkOf = (el: HTMLElement) => {
  const c = el.querySelector('canvas')!;
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
  const box = [Infinity, Infinity, -1, -1];
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++)
      if (d[(y * c.width + x) * 4 + 3]! > 0)
        [box[0], box[1], box[2], box[3]] = [
          Math.min(box[0]!, x),
          Math.min(box[1]!, y),
          Math.max(box[2]!, x),
          y,
        ];
  return { box, edges: [0, 0, c.width - 1, c.height - 1] };
};
const wordsOf = (el: HTMLElement) =>
  [...el.querySelectorAll('div')].filter(d => !d.children.length && !d.hidden && d.textContent);
/** Whether every text the chart writes lies whole inside it. */
const whole = (el: HTMLElement) => {
  const r = el.querySelector('canvas')!.getBoundingClientRect();
  return wordsOf(el).every(d => {
    const t = d.getBoundingClientRect();
    return (
      t.left >= r.left - 0.5 && t.right <= r.right + 0.5 && t.top >= r.top - 0.5 && t.bottom <= r.bottom + 0.5
    );
  });
};
const SPARK = [
  { x: 0.3, a: 1, b: 3 },
  { x: 4, a: 5, b: 2 },
  { x: 9.7, a: 2, b: 6 },
];
const TILE = { width: 120, height: 32, animate: false } as const;

test.each([24, 32, 40])(
  'a sparkline lineChart %i px tall draws to the edges with no axis, grid, legend or title, and keeps the tooltip and the live region',
  async height => {
    const el = host();
    lineChart(el, { ...TILE, height, data: SPARK, x: 'x', y: ['a', 'b'], sparkline: true });
    const { box, edges } = inkOf(el);
    expect(box).toEqual(edges);
    expect(wordsOf(el)).toEqual([]);
    expect(entriesOf(el)).toEqual([]);
    const spec = lineChart.spec({ data: SPARK, x: 'x', y: ['a', 'b'], sparkline: true });
    expect(spec).toMatchObject({
      x: { domain: 'data', hidden: true },
      y: { domain: 'data', hidden: true },
      grid: false,
    });
    hover(el, 60, height / 2);
    expect(tipRows(el)).toHaveLength(3);
    groupOf(el).focus();
    await keys('{ArrowRight}');
    expect(said(el)).toEqual(['0.3', 'a: 1', 'b: 3']);
  },
);

test('a sparkline areaChart fills from its top edge to the bottom one, edge to edge, for positive values', () => {
  const el = host();
  areaChart(el, { ...TILE, data: [2, 5, 3], sparkline: true });
  const { box, edges } = inkOf(el);
  expect(box).toEqual(edges);
  expect(pixel(el, 60, 31)[3]).toBeGreaterThan(0);
  expect(wordsOf(el)).toEqual([]);
});

test('a sparkline of a constant series draws one level line in the middle', () => {
  const el = host();
  lineChart(el, { ...TILE, data: [3, 3, 3], sparkline: true });
  const { box, edges } = inkOf(el);
  expect([box[0], box[2]]).toEqual([edges[0], edges[2]]);
  expect(box[1]).toBeGreaterThanOrEqual(14 * devicePixelRatio);
  expect(box[3]).toBeLessThanOrEqual(18 * devicePixelRatio);
});

test('sparkline last puts a dot on the last point with a value, whole inside the chart, which answers no pointer', () => {
  const data = [
    { x: 0, a: 1 },
    { x: 1, a: 2 },
    { x: 2, a: 4 },
    { x: 3, a: null },
  ];
  const spec = lineChart.spec({ data, x: 'x', y: 'a', sparkline: { last: true } });
  expect(spec.marks.map(m => [m.type, m.channels.x, m.channels.y])).toEqual([
    ['line', [Float64Array.from([0, 1, 2, 3])], [Float64Array.from([1, 2, 4, NaN])]],
    ['dots', [[2]], [[4]]],
  ]);
  const el = host();
  const onHover = vi.fn();
  const onLayout = vi.fn<(layout: Layout) => void>();
  const c = lineChart(el, {
    ...TILE,
    data,
    x: 'x',
    y: 'a',
    colors: [RED],
    sparkline: { last: true },
    onHover,
    onLayout,
  });
  expect(onLayout.mock.lastCall![0].margin).toEqual({ top: 3, right: 3, bottom: 3, left: 3 });
  const i = internalsOf(c);
  const [cx, cy] = [i.xPx(2), i.yPx(4)];
  expect(cy).toBe(3);
  expect(isColor(pixel(el, cx, cy), RED)).toBe(true);
  expect(wordsOf(el)).toEqual([]);
  hover(el, cx, cy);
  expect(onHover.mock.lastCall![0].hit).toBeNull();
});

test.each([
  ['lineChart', lineChart],
  ['areaChart', areaChart],
] as const)(
  '%s sparkline last stays dimmed beside a selected row of its series, as for any other row',
  (_, chart) => {
    const data = [
      { x: 0, a: 1 },
      { x: 1, a: 2 },
      { x: 2, a: 4 },
    ];
    const drawn = (rows: number[]) => {
      const el = host();
      const c = chart(el, {
        ...TILE,
        data,
        x: 'x',
        y: 'a',
        colors: [RED],
        sparkline: { last: true },
        selected: [{ id: 'a', rows }],
      });
      const i = internalsOf(c);
      const [cx, cy] = [i.xPx(2), i.yPx(4)];
      return [pixel(el, cx, cy), pixel(el, cx + 3, cy)];
    };
    const first = drawn([0]);
    expect(isColor(first[0]!, RED)).toBe(false);
    expect(first).toEqual(drawn([1]));
    expect(isColor(drawn([9])[0]!, RED)).toBe(true);
  },
);

test('a sparkline with no rows writes empty, and with one row draws its last dot whole', () => {
  const el = host();
  const c = lineChart(el, { ...TILE, data: [] as number[], sparkline: { last: true }, empty: 'No data' });
  expect(wordsOf(el).map(d => d.textContent)).toEqual(['No data']);
  c.update({ data: [5] });
  expect(wordsOf(el)).toEqual([]);
  const { box, edges } = inkOf(el);
  expect(box[2]).toBeGreaterThan(0);
  expect(box[0]! > edges[0]! && box[1]! > edges[1]! && box[2]! < edges[2]! && box[3]! < edges[3]!).toBe(true);
});

test('sparkline last on stacked areas sits on the top of each layer, also with one hidden', () => {
  const data = [
    { a: 1, b: 2 },
    { a: 2, b: 3 },
  ];
  const tops = (props: object) => {
    const c = areaChart(host(), {
      ...TILE,
      data,
      y: ['a', 'b'],
      stack: true,
      sparkline: { last: true },
      ...props,
    });
    return internalsOf(c)
      .marks()
      .filter(m => m.type === 'dots')
      .map(m => [m.group, m.channels.y[0]![0]]);
  };
  expect(tops({})).toEqual([
    ['a', 2],
    ['b', 5],
  ]);
  expect(tops({ hidden: ['a'] })).toEqual([['b', 3]]);
});

test('sparkline last on stacked areas follows stack turned on and off by update', () => {
  const c = areaChart(host(), {
    ...TILE,
    data: [
      { x: 0, a: 1, b: 1 },
      { x: 1, a: 2, b: 3 },
    ],
    x: 'x',
    y: ['a', 'b'],
    sparkline: { last: true },
  });
  const tops = () =>
    internalsOf(c)
      .marks()
      .filter(m => m.type === 'dots')
      .map(m => m.channels.y[0]![0]);
  expect(tops()).toEqual([2, 3]);
  c.update({ stack: true });
  expect(tops()).toEqual([2, 5]);
  c.update({ stack: false });
  expect(tops()).toEqual([2, 3]);
});

test.each(['x', 'y', 'both', true] as const)(
  'a sparkline given grid %s draws its lines with no axis text or tick marks; a hidden axis elsewhere still takes them',
  grid => {
    const css = '--swiftplot-muted: #ff00ff; --swiftplot-grid: #00ff00';
    const el = under(css);
    lineChart(el, { ...TILE, height: 64, data: SPARK, x: 'x', y: 'a', colors: [RED], sparkline: true, grid });
    expect([shows(el, '#00ff00'), shows(el, '#ff00ff')]).toEqual([true, false]);
    expect(wordsOf(el)).toEqual([]);
    const plain = under(css);
    lineChart(plain, { ...TILE, height: 64, data: SPARK, x: 'x', y: 'a', colors: [RED], sparkline: true });
    expect(shows(plain, '#00ff00')).toBe(false);
    const hidden = under(css);
    lineChart(hidden, {
      ...TILE,
      data: SPARK,
      x: 'x',
      y: 'a',
      colors: [RED],
      xAxis: false,
      yAxis: false,
      grid,
    });
    expect(shows(hidden, '#00ff00')).toBe(false);
  },
);

test('sparkline beside xAxis shows that axis with its end labels whole', () => {
  const el = host();
  lineChart(el, { ...TILE, data: SPARK, x: 'x', y: 'a', sparkline: true, xAxis: {} });
  expect(axisTextOf(el).xTicks.length).toBeGreaterThan(1);
  expect(axisTextOf(el).yTicks).toEqual([]);
  expect(inkOf(el).box[2]).toBeGreaterThan(0);
  expect(whole(el)).toBe(true);
});

test.each([
  ['yAxis', { y: 'a', yAxis: {} }],
  ['y2Axis', { y: 'b', y2: 'a', y2Axis: {} }],
] as const)(
  'sparkline beside %s draws a 32 px tile with every label whole, and a 64 px one with two',
  (_, props) => {
    for (const height of [32, 64]) {
      const el = host();
      lineChart(el, { ...TILE, height, data: SPARK, x: 'x', sparkline: true, ...props });
      expect(inkOf(el).box[2]).toBeGreaterThan(0);
      expect(whole(el)).toBe(true);
      expect(wordsOf(el).length).toBeGreaterThanOrEqual(height === 64 ? 2 : 0);
    }
  },
);

test('sparkline hides the axis of a y2 series unless given y2Axis, and keeps a domain and a margin given', () => {
  const spec = lineChart.spec({ data: SPARK, x: 'x', y: 'a', y2: 'b', sparkline: true });
  expect(spec.y2).toMatchObject({ domain: 'data', hidden: true });
  const el = host();
  lineChart(el, { ...TILE, data: SPARK, x: 'x', y: 'a', y2: 'b', sparkline: true });
  expect(wordsOf(el)).toEqual([]);

  const kept = lineChart.spec({ data: SPARK, x: 'x', y: 'a', sparkline: true, yAxis: { domain: [0, 10] } });
  expect(kept.y).toMatchObject({ domain: [0, 10] });
  expect(kept.y!.hidden).toBeUndefined();
  const onLayout = vi.fn<(layout: Layout) => void>();
  lineChart(host(), { ...TILE, data: SPARK, x: 'x', y: 'a', sparkline: true, margin: { top: 5 }, onLayout });
  expect(onLayout.mock.lastCall![0].margin).toEqual({ top: 5, right: 0.75, bottom: 0.75, left: 0.75 });
});

test('sparkline false or left out builds as before; turned on and off by update; an equal copy of last sends nothing', () => {
  const props = { data: SPARK, x: 'x', y: ['a', 'b'] } as const;
  const plain = (o: Options) => JSON.stringify({ ...o, use: undefined });
  expect(plain(lineChart.spec({ ...props, sparkline: false }))).toEqual(plain(lineChart.spec(props)));
  expect(plain(areaChart.spec({ ...props, sparkline: false }))).toEqual(plain(areaChart.spec(props)));
  expect('compact' in lineChart.spec(props)).toBe(false);

  const el = host();
  const onLayout = vi.fn<(layout: Layout) => void>();
  const c = lineChart(el, { ...TILE, height: 100, ...props, onLayout });
  const before = { margin: onLayout.mock.lastCall![0].margin, texts: wordsOf(el).length };
  expect(before.texts).toBeGreaterThan(0);
  c.update({ sparkline: { last: true } });
  expect(wordsOf(el)).toEqual([]);
  expect(onLayout.mock.lastCall![0].margin).toEqual({ top: 3, right: 3, bottom: 3, left: 3 });
  const spy = vi.spyOn(c.chart, 'update');
  c.update({ sparkline: { last: true } });
  expect(spy).not.toHaveBeenCalled();
  c.update({ sparkline: false });
  expect(onLayout.mock.lastCall![0].margin).toEqual(before.margin);
  expect(wordsOf(el).length).toBe(before.texts);
});

test("a sparkline's spec draws through plot() with the same layout, and plot() takes compact on its own and by update", () => {
  const margins = (draw: (el: HTMLElement, onLayout: (l: Layout) => void) => void) => {
    const onLayout = vi.fn<(layout: Layout) => void>();
    draw(host(), onLayout);
    const { margin, x, y } = onLayout.mock.lastCall![0];
    return { margin, x: x!.domain, y: y!.domain };
  };
  for (const extra of [
    { sparkline: true },
    { sparkline: { last: true } },
    { sparkline: true, yAxis: {}, grid: true },
  ] as const) {
    const props = { ...TILE, data: SPARK, x: 'x', y: ['a', 'b'], ...extra } as const;
    const spec = lineChart.spec(props);
    expect(spec.compact).toBe(true);
    expect(margins((el, onLayout) => plot(el, { ...spec, onLayout }))).toEqual(
      margins((el, onLayout) => lineChart(el, { ...props, onLayout })),
    );
  }

  const onLayout = vi.fn<(layout: Layout) => void>();
  const hidden = { domain: 'data', label: '', hidden: true } as const;
  const options = {
    ...TILE,
    height: 100,
    x: hidden,
    y: hidden,
    marks: [line({ x: [0, 1], y: [0, 1], color: RED })],
    onLayout,
  };
  const c = plot(host(), options);
  const full = onLayout.mock.lastCall![0].margin;
  c.update({ compact: true });
  expect(onLayout.mock.lastCall![0].margin).toEqual({ top: 0.75, right: 0.75, bottom: 0.75, left: 0.75 });
  c.update({ compact: false });
  expect(onLayout.mock.lastCall![0].margin).toEqual(full);
  expect(full).not.toEqual({ top: 0.75, right: 0.75, bottom: 0.75, left: 0.75 });
  plot(host(), { ...options, compact: true, frame: 'blank', onLayout });
  expect(onLayout.mock.lastCall![0].margin).toEqual({ top: 8, right: 8, bottom: 8, left: 8 });
  expectTypeOf({ compact: true, marks: [] } satisfies Options).toMatchTypeOf<Options>();
});

test('types: sparkline is for lines and areas, and other kinds build as without it', () => {
  lineChart.spec({ data: [1, 2], sparkline: { last: true } });
  areaChart.spec({ data: [1, 2], sparkline: true });
  const data = [{ x: 'a', v: 1 }];
  expect(JSON.stringify({ ...barChart.spec({ data, sparkline: true } as never), use: 0 })).toBe(
    JSON.stringify({ ...barChart.spec({ data }), use: 0 }),
  );
  // @ts-expect-error bars take no sparkline
  barChart.spec({ data, sparkline: true });
});

const DAY_MS = 864e5;
/** n daily rows from 2024-01-01, written as dates. */
const daily = (n: number, f: (i: number) => number | null, from = Date.UTC(2024, 0, 1)) =>
  Array.from({ length: n }, (_, i) => ({
    date: new Date(from + i * DAY_MS).toISOString().slice(0, 10),
    v: f(i),
  }));
const dayOf = (iso: string) => Date.parse(iso);
const COMPARED = { x: 'date', y: 'v', compare: { days: 30 } } as const;
/** 100 on the earlier days and 127 on the current ones. */
const GROWN = daily(60, i => (i < 30 ? 100 : 127));
const linesOf = (o: Options) => o.marks.filter(m => m.type === 'line');
const alphaOf = (m: Mark) => (m.options as { alpha?: number }).alpha;

test('compare draws the newest days as the series and the days before at the same x, dashed and faded in its colour', () => {
  const data = daily(60, i => i);
  const spec = lineChart.spec({ data, ...COMPARED });
  const [now, then] = linesOf(spec);
  expect([now!.key, then!.key, now!.label, then!.label]).toEqual([
    'series:v',
    'series:previous',
    'v',
    'Previous',
  ]);
  expect(Array.from(optionsOf(now!).y)).toEqual(Array.from({ length: 30 }, (_, i) => 30 + i));
  expect(Array.from(optionsOf(then!).y)).toEqual(Array.from({ length: 30 }, (_, i) => i));
  expect(Array.from(optionsOf(then!).x)).toEqual(Array.from(optionsOf(now!).x));
  expect(then!.options).toMatchObject({ color: palette[0], alpha: 0.5, dash: [6, 6] });
  expect(now!.options).not.toHaveProperty('dash');
  expect(now!.options).not.toHaveProperty('alpha');
  expect(then!.group).toBe('previous');
  const listed = linesOf(lineChart.spec({ data, ...COMPARED, colors: [RED, BLUE] }));
  expect(listed.map(m => [m.color, alphaOf(m)])).toEqual([
    [RED, undefined],
    [RED, 0.5],
  ]);
  const named = linesOf(lineChart.spec({ data, ...COMPARED, colors: { v: RED, previous: BLUE } }));
  expect(named.map(m => [m.color, alphaOf(m)])).toEqual([
    [RED, undefined],
    [BLUE, undefined],
  ]);
  expect((named[1]!.options as Dashed).dash).toEqual([6, 6]);
  const dashOf = (o: Options) => linesOf(o).map(m => (m.options as Dashed).dash);
  expect(
    dashOf(
      lineChart.spec({
        data,
        ...COMPARED,
        dashes: [
          [2, 2],
          [8, 4],
        ],
      }),
    ),
  ).toEqual([
    [2, 2],
    [6, 6],
  ]);
  expect(dashOf(lineChart.spec({ data, ...COMPARED, dashes: [[2, 2]], dash: [3, 1] }))).toEqual([
    [2, 2],
    [3, 1],
  ]);
  expect(dashOf(lineChart.spec({ data, ...COMPARED, dashes: [] }))).toEqual([undefined, [6, 6]]);
  expect(dashOf(lineChart.spec({ data, ...COMPARED, dashes: { previous: [8, 4] } }))).toEqual([
    undefined,
    [8, 4],
  ]);

  const el = host();
  const c = lineChart(el, { ...A11Y_BOX, data: daily(60, i => (i < 30 ? i : 100 + i)), ...COMPARED });
  const view = internalsOf(c).view();
  expect(view.x).toEqual([dayOf('2024-01-31'), dayOf('2024-02-29')]);
  expect(view.y[0]).toBeLessThanOrEqual(0);
  expect(view.y[1]).toBeGreaterThanOrEqual(159);
  expect(entriesOf(el).map(e => e.textContent)).toEqual(['v', 'Previous']);
  c.update({ compare: { days: 30, label: 'Last month' } });
  expect(entriesOf(el).map(e => e.textContent)).toEqual(['v', 'Last month']);
});

test('a new compare label keeps the id and the shifted rows', () => {
  const { c, seen } = builds_({ data: GROWN, ...COMPARED } as never);
  const before = linesOf(seen.at(-1)!)[1]!;
  c.update({ compare: { days: 30, label: 'Before' } } as never);
  const after = linesOf(seen.at(-1)!)[1]!;
  expect([after.key, after.group, after.label]).toEqual(['series:previous', 'previous', 'Before']);
  expect(optionsOf(after).x).toBe(optionsOf(before).x);
  expect(optionsOf(after).y).toBe(optionsOf(before).y);
});

test('a compared tooltip snaps to a day and adds the earlier date and the change, as the live region and the table do', async () => {
  const el = host();
  const c = lineChart(el, { ...A11Y_BOX, data: GROWN, ...COMPARED, table: true });
  hover(el, internalsOf(c).xPx(dayOf('2024-02-14')) + 1, 100);
  expect(tipRows(el)).toEqual(['2024-02-14', 'v: 127', 'Previous: 100 (2024-01-15, +27%)']);
  groupOf(el).focus();
  await keys('{Home}');
  expect(said(el)).toEqual(['2024-01-31', 'v: 127', 'Previous: 100 (2024-01-01, +27%)']);
  viewData(el).click();
  const body = dataOf(el)!.body;
  expect(body).toHaveLength(30);
  expect(body[14]).toEqual(['2024-02-14', '127', '100 (2024-01-15, +27%)']);

  const de = host();
  const d = lineChart(de, {
    ...A11Y_BOX,
    data: GROWN,
    ...COMPARED,
    locale: 'de-DE',
    yAxis: { format: v => `${v} €` },
  });
  hover(de, internalsOf(d).xPx(dayOf('2024-02-14')), 100);
  const rows = tipRows(de)!;
  expect(rows[1]).toBe('v: 127 €');
  expect(rows[2]).toMatch(/^Previous: 100 € \(.+, \+27\xa0%\)$/);
});

test('compare with hit: the earlier line answers with its own row, dated days before the x it is drawn at', () => {
  const onHover = vi.fn();
  const el = host();
  const c = lineChart(el, {
    ...BOX,
    data: GROWN,
    ...COMPARED,
    hit: true,
    onHover,
    yAxis: { domain: [90, 140] },
  });
  const i = internalsOf(c);
  hover(el, i.xPx(dayOf('2024-02-10')), i.yPx(100, 'y'));
  const hit = lastHit(onHover)!;
  expect(hit.mark.key).toBe('series:previous');
  expect(hit.source).toBe(10);
  expect(dayOf(GROWN[hit.source!]!.date)).toBe(hit.x - 30 * DAY_MS);
});

test('compare with errorBars draws the earlier bounds on the earlier rows, faded in its colour', () => {
  const data = daily(60, i => i)
    .map((r, i) => ({ ...r, lo: i - 1, hi: i + 2 }))
    .reverse();
  const spec = lineChart.spec({ data, ...COMPARED, errorBars: { low: 'lo', high: 'hi' } });
  const [now, then] = spec.marks.filter(m => m.type === 'errorBars');
  const earlier = Array.from({ length: 30 }, (_, i) => i);
  expect(errorsOf(spec)).toEqual([
    ['v', numbers(optionsOf(linesOf(spec)[0]!).x), earlier.map(i => i + 29), earlier.map(i => i + 32)],
    ['previous', numbers(optionsOf(linesOf(spec)[0]!).x), earlier.map(i => i - 1), earlier.map(i => i + 2)],
  ]);
  expect(then!.options).toMatchObject({ color: palette[0], alpha: 0.5 });
  expect(now!.options).not.toHaveProperty('alpha');

  const onHover = vi.fn();
  const el = host();
  const rows = GROWN.map(r => ({ ...r, lo: r.v! - 5, hi: r.v! + 5 }));
  const c = lineChart(el, { ...BOX, data: rows, ...COMPARED, errorBars: { low: 'lo', high: 'hi' }, onHover });
  const i = internalsOf(c);
  hover(el, i.xPx(dayOf('2024-02-10')), i.yPx(104, 'y'));
  const hit = lastHit(onHover)!;
  expect(hit.mark.type).toBe('errorBars');
  expect(hit.mark.group).toBe('previous');
  expect(hit.source).toBe(10);
});

test('compare reads each series at its own rows: a missing earlier day or value writes no Previous row, and a missing current day is not snapped to', () => {
  const values = GROWN.map(r => ({ ...r }));
  values[12]!.v = null;
  const data = values.filter((_, i) => i !== 10 && i !== 11 && i !== 45);
  const el = host();
  const c = lineChart(el, { ...BOX, data: [...data].reverse(), ...COMPARED, join: true });
  const [now, then] = linesOf(lineChart.spec({ data: [...data].reverse(), ...COMPARED }));
  expect(optionsOf(then!).x).toHaveLength(28);
  expect(optionsOf(now!).x).toHaveLength(29);
  const at = (iso: string) => internalsOf(c).xPx(dayOf(iso));
  for (const iso of ['2024-02-10', '2024-02-11', '2024-02-12']) {
    hover(el, at(iso), 50);
    expect(tipRows(el)).toEqual([iso, 'v: 127']);
  }
  hover(el, at('2024-02-15'), 50);
  expect(tipRows(el)![0]).not.toBe('2024-02-15');
  expect(tipRows(el)![1]).toBe('v: 127');
  hover(el, at('2024-02-13'), 50);
  expect(tipRows(el)).toEqual(['2024-02-13', 'v: 127', 'Previous: 100 (2024-01-14, +27%)']);
});

test('compare: an earlier 0 shows no percent, a negative one a change over its magnitude; dashFrom leaves the earlier line dashed', () => {
  const el = host();
  const data = daily(4, i => [0, -100, 5, 50][i]!);
  lineChart(el, { ...A11Y_BOX, data, x: 'date', y: 'v', compare: { days: 2 }, table: true });
  viewData(el).click();
  expect(dataOf(el)!.body).toEqual([
    ['2024-01-03', '5', '0 (2024-01-01)'],
    ['2024-01-04', '50', '-100 (2024-01-02, +150%)'],
  ]);
  const falls = host();
  const fell = daily(2, i => [200, 50][i]!);
  lineChart(falls, { ...A11Y_BOX, data: fell, x: 'date', y: 'v', compare: { days: 1 }, table: true });
  viewData(falls).click();
  expect(dataOf(falls)!.body).toEqual([['2024-01-02', '50', '200 (2024-01-01, -75%)']]);
  const past = byGroup(lineChart.spec({ data: GROWN, ...COMPARED, dashFrom: '2025-01-01' }));
  expect(past.v!.dashFrom).toBe(dayOf('2025-01-01'));
  expect(past.previous).toMatchObject({ dash: [6, 6] });
  expect(past.previous).not.toHaveProperty('dashFrom');
});

test('compare draws only the last two periods, and no earlier line from fewer rows than a period', () => {
  const [now, then] = linesOf(lineChart.spec({ data: daily(90, i => i), ...COMPARED }));
  expect(Array.from(optionsOf(now!).y)).toEqual(Array.from({ length: 30 }, (_, i) => 60 + i));
  expect(Array.from(optionsOf(then!).y)).toEqual(Array.from({ length: 30 }, (_, i) => 30 + i));
  const short = linesOf(lineChart.spec({ data: daily(20, i => i), ...COMPARED }));
  expect(short.map(m => m.key)).toEqual(['series:v']);
  expect(optionsOf(short[0]!).y).toHaveLength(20);
});

test('compare moves half-hourly rows by a calendar day in the zone and keeps them ascending across a spring gap', () => {
  const start = Date.UTC(2024, 2, 8, 5);
  const data = Array.from({ length: 142 }, (_, i) => ({ t: new Date(start + i * 18e5).toISOString(), v: i }));
  const zone = { timeZone: 'America/New_York' };
  const then = optionsOf(
    linesOf(lineChart.spec({ data, x: 't', y: 'v', compare: { days: 1 }, xAxis: zone }))[1]!,
  );
  const xs = Array.from(then.x);
  expect(xs.every((v, i) => !i || v >= xs[i - 1]!)).toBe(true);
  const noon = data.findIndex(r => r.t === '2024-03-09T17:00:00.000Z');
  expect(then.y[xs.indexOf(Date.parse('2024-03-10T16:00:00.000Z'))]).toBe(noon);
  const gap = data.findIndex(r => r.t === '2024-03-09T07:30:00.000Z');
  expect(then.y[xs.indexOf(Date.parse('2024-03-10T07:30:00.000Z'))]).toBe(gap);
  const el = host();
  const c = lineChart(el, { ...A11Y_BOX, data, x: 't', y: 'v', compare: { days: 1 }, xAxis: zone });
  hover(el, internalsOf(c).xPx(Date.parse('2024-03-10T07:30:00.000Z')), 100);
  const later = data.findIndex(r => r.t === '2024-03-09T08:30:00.000Z');
  expect(tipRows(el)![2]).toMatch(new RegExp(`^Previous: ${later} \\(`));
});

test('compare leaves out a row before the previous period that the spring gap moves into the window', () => {
  const zone = { timeZone: 'America/New_York' };
  const at = ['2024-03-09T07:30:00Z', '2024-03-09T08:00:00Z', '2024-03-09T08:30:00Z', '2024-03-09T17:00:00Z'];
  const data = [...at, '2024-03-10T16:00:00Z', '2024-03-11T07:00:00Z'].map((t, v) => ({ t, v }));
  const then = optionsOf(
    linesOf(lineChart.spec({ data, x: 't', y: 'v', compare: { days: 1 }, xAxis: zone }))[1]!,
  );
  expect(Array.from(then.x)).toEqual([
    Date.parse('2024-03-10T07:30:00Z'),
    Date.parse('2024-03-10T16:00:00Z'),
  ]);
  expect(Array.from(then.y)).toEqual([2, 3]);
});

test('compare keeps the previous rows after a newest time that falls in the spring gap two days before', () => {
  const zone = { timeZone: 'America/New_York' };
  const at = ['2024-03-10T06:00:00Z', '2024-03-10T06:30:00Z', '2024-03-10T07:00:00Z', '2024-03-10T07:30:00Z'];
  const data = [...at, '2024-03-11T06:30:00Z', '2024-03-11T07:00:00Z', '2024-03-12T06:30:00Z'].map(
    (t, v) => ({ t, v }),
  );
  const then = optionsOf(
    linesOf(lineChart.spec({ data, x: 't', y: 'v', compare: { days: 1 }, xAxis: zone }))[1]!,
  );
  expect(Array.from(then.x)).toEqual(
    ['2024-03-11T07:00:00Z', '2024-03-11T07:30:00Z', '2024-03-12T06:30:00Z'].map(Date.parse),
  );
  expect(Array.from(then.y)).toEqual([2, 3, 4]);
});

/** Rows every step ms from from to to, each valued by its index, compared in New York. */
const nyCompared = (from: string, to: string, step: number, days: number) => {
  const data: { t: string; v: number }[] = [];
  for (let t = Date.parse(from); t <= Date.parse(to); t += step)
    data.push({ t: new Date(t).toISOString(), v: data.length });
  const spec = lineChart.spec({
    data,
    x: 't',
    y: 'v',
    compare: { days },
    xAxis: { timeZone: 'America/New_York' },
  });
  const [now, then] = linesOf(spec).map(m => optionsOf(m));
  const wall = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/New_York',
    dateStyle: 'short',
    timeStyle: 'short',
  });
  const walls = data.map(r => wall.format(Date.parse(r.t)));
  return {
    now: Array.from(now!.y),
    was: Array.from(then!.y),
    wasX: Array.from(then!.x),
    index: (t: string) => data.findIndex(r => Date.parse(r.t) === Date.parse(t)),
    /** The rows whose wall time is after lo and, given, not after hi. */
    within: (lo: string, hi = '9') => walls.flatMap((w, i) => (w > lo && w <= hi ? [i] : [])),
  };
};

test.each([
  [
    'newest at 02:00 the day after the spring gap',
    '2024-03-09T05:00:00Z',
    '2024-03-11T06:00:00Z',
    36e5,
    1,
    '2024-03-11 02:00',
  ],
  [
    'newest a day after the gap, cut on its first time',
    '2024-03-09T05:00:00Z',
    '2024-03-11T07:00:00Z',
    18e5,
    1,
    '2024-03-11 03:00',
  ],
  [
    'newest a day after the gap, cut just before it',
    '2024-03-09T05:00:00Z',
    '2024-03-11T05:30:00Z',
    18e5,
    1,
    '2024-03-11 01:30',
  ],
  [
    'newest whose 2 × days back is in the spring gap',
    '2024-03-09T05:00:00Z',
    '2024-03-14T06:30:00Z',
    18e5,
    2,
    '2024-03-14 02:30',
  ],
  [
    'newest in the repeated autumn hour',
    '2024-11-01T04:00:00Z',
    '2024-11-03T06:15:00Z',
    9e5,
    1,
    '2024-11-03 01:15',
  ],
  [
    'cut in the repeated autumn hour',
    '2024-11-02T04:00:00Z',
    '2024-11-04T06:15:00Z',
    9e5,
    1,
    '2024-11-04 01:15',
  ],
])('compare puts a row by its wall time in exactly one period: %s', (_, from, to, step, days, newest) => {
  const c = nyCompared(from, to, step, days);
  const back = (n: number) => {
    const [d, time] = newest.split(' ');
    return `${new Date(Date.parse(d!) - n * days * DAY_MS).toISOString().slice(0, 10)} ${time}`;
  };
  expect(c.now).toEqual(c.within(back(1)));
  expect([...c.was].sort((a, b) => a - b)).toEqual(c.within(back(2), back(1)));
  expect(c.wasX.every((v, i) => !i || v >= c.wasX[i - 1]!)).toBe(true);
});

test('compare keeps the 03:00 row of the spring gap day in the current series when the newest row is 02:00 the day after', () => {
  const c = nyCompared('2024-03-09T05:00:00Z', '2024-03-11T06:00:00Z', 36e5, 1);
  expect(c.now[0]).toBe(c.index('2024-03-10T07:00:00Z'));
  expect(c.now).toHaveLength(24);
  expect(c.was).toEqual(Array.from({ length: 23 }, (_, i) => 3 + i));
  expect(c.wasX[0]).toBe(Date.parse('2024-03-10T07:00:00Z'));
});

test('compare leaves out a previous row the spring gap moves past the newest one, so x ends at the newest row', () => {
  const [from, to] = ['2024-03-08T05:00:00Z', '2024-03-10T07:00:00Z'];
  const c = nyCompared(from, to, 18e5, 1);
  expect(c.was).not.toContain(c.index('2024-03-09T07:30:00Z'));
  expect(c.was.at(-1)).toBe(c.index('2024-03-09T08:00:00Z'));
  expect(c.wasX.at(-1)).toBe(Date.parse(to));
  const data: { t: string; v: number }[] = [];
  for (let t = Date.parse(from); t <= Date.parse(to); t += 18e5)
    data.push({ t: new Date(t).toISOString(), v: data.length });
  const chart = lineChart(host(), {
    ...BOX,
    data,
    x: 't',
    y: 'v',
    compare: { days: 1 },
    xAxis: { timeZone: 'America/New_York' },
  });
  expect(internalsOf(chart).view().x[1]).toBe(Date.parse(to));
});

test('a compared table sets each earlier row of a day beside the current row on its line, the tooltip the last two', () => {
  const rows = (was: number[], now: number[]) => [
    ...was.map(v => ({ date: '2024-01-01', v })),
    ...now.map(v => ({ date: '2024-01-02', v })),
  ];
  const tableOf = (was: number[], now: number[]) => {
    const el = host();
    const c = lineChart(el, {
      ...A11Y_BOX,
      data: rows(was, now),
      x: 'date',
      y: 'v',
      compare: { days: 1 },
      table: true,
    });
    viewData(el).click();
    return { el, c, body: dataOf(el)!.body };
  };
  expect(tableOf([10, 20], [15, 40]).body).toEqual([
    ['2024-01-02', '15', '10 (2024-01-01, +50%)'],
    ['2024-01-02', '40', '20 (2024-01-01, +100%)'],
  ]);
  const more = tableOf([10, 20, 30], [15, 40]);
  expect(more.body).toEqual([
    ['2024-01-02', '15', '10 (2024-01-01, +50%)'],
    ['2024-01-02', '40', '20 (2024-01-01, +100%)'],
    ['2024-01-02', '', '30 (2024-01-01)'],
  ]);
  hover(more.el, internalsOf(more.c).xPx(dayOf('2024-01-02')), 100);
  expect(tipRows(more.el)).toEqual(['2024-01-02', 'v: 40', 'Previous: 30 (2024-01-01, +33%)']);
  expect(tableOf([10], [15, 40]).body).toEqual([
    ['2024-01-02', '15', '10 (2024-01-01, +50%)'],
    ['2024-01-02', '40', ''],
  ]);
});

test('a focused current row is compared with the earlier row shown beside it, the pointer with the last', async () => {
  const el = host();
  const c = lineChart(el, {
    ...A11Y_BOX,
    data: [10, 20, 15, 40].map((v, i) => ({ date: i < 2 ? '2024-01-01' : '2024-01-02', v })),
    x: 'date',
    y: 'v',
    compare: { days: 1 },
  });
  groupOf(el).focus();
  await keys('{Home}');
  const first = ['2024-01-02', 'v: 15', 'Previous: 20 (2024-01-01, -25%)'];
  expect(said(el)).toEqual(first);
  expect(tipRows(el)).toEqual(first);
  await keys('{ArrowRight}');
  const last = ['2024-01-02', 'v: 40', 'Previous: 20 (2024-01-01, +100%)'];
  expect(said(el)).toEqual(last);
  expect(tipRows(el)).toEqual(last);
  groupOf(el).blur();
  hover(el, internalsOf(c).xPx(dayOf('2024-01-02')), 100);
  expect(tipRows(el)).toEqual(last);
});

test.each(['2024-10-01T00:00:00Z', '2024-10-01T04:30:00Z'])(
  'daily rows stamped at %s are compared on every day in New York, across the change of offset',
  stamp => {
    const data = Array.from({ length: 60 }, (_, i) => ({
      date: new Date(Date.parse(stamp) + i * DAY_MS).toISOString(),
      v: i < 30 ? 100 : 127,
    }));
    const el = host();
    lineChart(el, { ...A11Y_BOX, data, ...COMPARED, table: true, xAxis: { timeZone: 'America/New_York' } });
    viewData(el).click();
    const body = dataOf(el)!.body;
    expect(body).toHaveLength(30);
    for (const row of body) expect(row[2]).toMatch(/, \+27%\)$/);
  },
);

test("compare: zoomed between two days, yAxis.fit 'window' fits the lines crossing the window", () => {
  const c = lineChart(host(), {
    ...BOX,
    data: daily(60, i => (i < 30 ? 2 * i : 10)),
    ...COMPARED,
    zoom: true,
    yAxis: { fit: 'window' },
    view: { x: [dayOf('2024-02-10') + DAY_MS / 2, dayOf('2024-02-12') + DAY_MS / 2] },
  });
  const [lo, hi] = internalsOf(c).view().y;
  expect(lo).toBeLessThanOrEqual(10);
  expect(hi).toBeGreaterThanOrEqual(25);
  expect(hi).toBeLessThan(58);
});

test('compare on a log y, beside sparkline, and over no rows, then rows, then none', () => {
  const el = host();
  const c = lineChart(el, { ...BOX, data: GROWN, ...COMPARED, yAxis: { scale: 'log' } });
  hover(el, internalsOf(c).xPx(dayOf('2024-02-14')), 50);
  expect(tipRows(el)).toEqual(['2024-02-14', 'v: 127', 'Previous: 100 (2024-01-15, +27%)']);
  const spark = lineChart.spec({ data: GROWN, ...COMPARED, sparkline: { last: true } });
  expect(spark.marks.map(m => m.key)).toEqual(['series:v', 'series:previous', 'last:v']);
  const e = lineChart(host(), { ...BOX, data: [] as typeof GROWN, ...COMPARED });
  e.update({ data: GROWN });
  expect(
    internalsOf(e)
      .marks()
      .map(m => m.key),
  ).toEqual(['series:v', 'series:previous']);
  e.update({ data: [] });
  expect(internalsOf(e).marks()).toEqual([]);
});

test('compare refuses days that are not a positive whole number, and with rows what it cannot compare, at build and at update', () => {
  const rows = daily(4, i => i).map(r => ({ ...r, w: 1, n: 1, previous: 1 }));
  const ok = { data: rows, x: 'date', y: 'v', compare: { days: 2 } } as const;
  const faults: [object, RegExp][] = [
    ...[0, -1, 1.5, '2', Number.NaN, undefined].map((days): [object, RegExp] => [
      { compare: { days } },
      /^lineChart: compare\.days takes a whole number of days above 0/,
    ]),
    [{ x: 'n' }, /^lineChart: compare needs dates on x/],
    [{ y: ['v', 'w'] }, /^lineChart: compare takes one y, not named previous/],
    [{ y: 'previous' }, /^lineChart: compare takes one y, not named previous/],
    [{ series: 's' }, /^lineChart: compare does not apply with series\. Leave out compare or series\.$/],
    [{ stack: true }, /^lineChart: compare does not apply with stack\./],
    [{ y2: 'w' }, /^lineChart: compare does not apply with y2\./],
    [{ cumulative: true }, /^lineChart: compare does not apply with cumulative\./],
  ];
  for (const [change, error] of faults)
    expect(() => lineChart.spec({ ...ok, ...change } as never)).toThrow(error);
  for (const days of [0, 1.5])
    expect(() => lineChart.spec({ ...ok, data: [], compare: { days } } as never)).toThrow(/compare\.days/);
  expect(() => lineChart.spec({ ...ok, data: [], x: 'n' } as never)).not.toThrow();

  const el = host();
  const chart = lineChart(el, { ...ok, ...BOX });
  onTestFinished(() => chart.destroy());
  const before = drawn(el);
  for (const [change, error] of faults) {
    expect(() => chart.update(change as never)).toThrow(error);
    expect(drawn(el)).toBe(before);
  }
  // @ts-expect-error areas take no compare
  areaChart.spec({ data: daily(4, i => i), compare: { days: 2 } });
});

test('hidden and focused take previous; compare, the data and the zone rebuild it, and an equal copy sends nothing', () => {
  const { c, seen } = builds_({
    ...BOX,
    data: GROWN,
    ...COMPARED,
    hidden: ['previous'],
    focused: 'previous',
  } as never);
  expect(internalsOf(c).hidden()).toEqual(['previous']);
  const earlier = () => optionsOf(linesOf(seen.at(-1)!)[1]!).x;
  const update = vi.spyOn(c.chart, 'update');
  c.update({ compare: { days: 30 } } as never);
  expect(update).not.toHaveBeenCalled();
  for (const change of [
    { compare: { days: 20 } },
    { data: daily(60, i => i) },
    { xAxis: { timeZone: 'America/New_York' } },
  ]) {
    const was = earlier();
    c.update(change as never);
    expect(earlier()).not.toBe(was);
  }
});

test('an easy chart eases the dim of a focus by default, and with animate: false dims at once', () => {
  onTestFinished(() => void vi.useRealTimers());
  vi.useFakeTimers({
    toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'],
  });
  const data = days(5, () => ({ api: 0.25, web: 0.55 }));
  const shown = (animate?: boolean) => {
    const el = host();
    const props = {
      data,
      ...SIZE,
      animate,
      legend: false,
      colors: [RED, BLUE],
      yAxis: { domain: [0, 1] as [number, number] },
    };
    const c = lineChart(el, props);
    vi.advanceTimersByTime(700);
    const y = Math.round(internalsOf(c).yPx(0.55));
    c.update({ ...props, focused: 'api' });
    const web = () => {
      return Math.max(...[-2, -1, 0, 1, 2].map(d => pixel(el, 50, y + d)[3]!));
    };
    const at = [web()];
    vi.advanceTimersByTime(60);
    at.push(web());
    vi.advanceTimersByTime(150);
    return [...at, web()];
  };
  const [first, partway, last] = shown();
  expect(first).toBeGreaterThan(150);
  expect(Math.abs(last! - first! * 0.3)).toBeLessThanOrEqual(1);
  expect(partway).toBeGreaterThan(last! + 10);
  expect(partway).toBeLessThan(first! - 10);
  expect(shown(false)).toEqual([last, last, last]);
});
