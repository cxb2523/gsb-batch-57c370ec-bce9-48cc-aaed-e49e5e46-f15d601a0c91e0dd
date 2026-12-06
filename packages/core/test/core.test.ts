import { afterEach, expect, expectTypeOf, onTestFinished, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import {
  a11y,
  animate,
  arcs,
  area,
  band,
  bands,
  bare,
  brand,
  brush,
  dark,
  gradient,
  bar,
  bin,
  cumulate,
  box,
  candlestick,
  dots,
  errorBars,
  fiveNumbers,
  follow,
  fromLinks,
  fromTree,
  funnel,
  heatmap,
  legend,
  light,
  line,
  log,
  palette,
  paletteDark,
  plot,
  radar,
  radialBars,
  rule,
  sankey,
  sequential,
  stack,
  sunburst,
  table,
  ticks,
  time,
  toBlob,
  tooltip,
  treemap,
  whenSettled,
  zone,
  zoom,
} from '../src/index.js';
import type {
  ArcsOptions,
  Axis,
  BarOptions,
  ChartRef,
  Col,
  Hover,
  Internals,
  Layout,
  Mark,
  Options,
} from '../src/index.js';
import type { GlLayer, Prepared, Span } from '../src/types.js';
import { columns, hull, span, turnAt, type Curve } from '../src/marks/common.js';
import { most } from '../src/chart.js';
import { scale } from '../src/scale.js';
import { calendar } from '../src/zone.js';
import { fontFrom, textWidth } from '../src/text.js';
import { atX, nearest } from '../src/features/describe.js';
import { tabled } from '../src/features/table.js';
import { comboChart } from '../src/charts/combo.js';
import {
  host,
  uiHost,
  other as framed,
  pixel,
  hover,
  touch,
  at,
  wheel,
  press,
  release,
  drag,
  click,
  doubleClick,
  pinch,
  tap,
  entriesOf,
  middleOf,
  nextFrame,
  tipOf,
  decode,
  twoFrames,
  leaderRuns,
  swatchOf,
  tipRow,
  tipRowsOf,
} from './helpers.js';
import { dataOf, groupOf, keys, said, viewData } from './keyboard.js';

const RED = '#ff0000';
const frame = {
  width: 100,
  height: 100,
  margin: { top: 0, right: 0, bottom: 0, left: 0 },
  x: { domain: [0, 10], label: '' },
  y: { domain: [0, 1], label: '' },
} satisfies Partial<Options>;
const { width: _w, height: _h, ...unsized } = frame;

const flat = (y: number) => line({ x: [0, 10], y: [y, y], curve: 'step', color: RED, width: 4 });
const pile = (n: number, color = RED) =>
  dots({
    x: new Float64Array(n).fill(5),
    y: new Float64Array(n).fill(0.5),
    r: new Float64Array(n).fill(3),
    color,
  });

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  document.body.replaceChildren();
});

test('columns keeps the min, max and last y of each pixel column', () => {
  const c = columns([0, 0.1, 0.2, 5], [1, 9, 4, 2], 0, 1, 10, 1);
  expect(c.n).toBe(2);
  expect([...c.col.subarray(0, 2)]).toEqual([0, 5]);
  expect([...c.lo.subarray(0, 2)]).toEqual([1, 8]);
  expect([...c.hi.subarray(0, 2)]).toEqual([9, 8]);
  expect([...c.last.subarray(0, 2)]).toEqual([6, 8]);
  expect([...columns([0, 0.1, 0.2, 5], [1, 9, 4, 2], 0, 1, 10, 1, true).first.subarray(0, 2)]).toEqual([
    9, 8,
  ]);
});

test('columns ends a run at a value that is not finite, splitting the pixel column it falls in', () => {
  const x = [0, 0.1, 0.2, 1, 1.1, 1.2, 2, 2.1, 3, 3.1, 4];
  const y = [NaN, 9, 4, 5, NaN, 7, 3, NaN, Infinity, NaN, 2];
  const c = columns(x, y, 0, 1, 10, 1, true);
  expect(c.n).toBe(5);
  expect(c.runs).toEqual([
    [0, 2, 3, false],
    [2, 4, 2, false],
    [4, 5, 1, false],
  ]);
  expect([...c.col.subarray(0, 5)]).toEqual([0, 1, 1, 2, 4]);
  expect([...c.lo.subarray(0, 5)]).toEqual([1, 5, 3, 7, 8]);
  expect([...c.hi.subarray(0, 5)]).toEqual([6, 5, 3, 7, 8]);
  expect([...c.first.subarray(0, 5)]).toEqual([1, 5, 3, 7, 8]);
  expect([...c.last.subarray(0, 5)]).toEqual([6, 5, 3, 7, 8]);
  expect(columns([0, 1, 2], [1, 1, 1], 0, 1, 10, 1, false, [0, NaN, 0]).runs).toEqual([
    [0, 1, 1, false],
    [1, 2, 1, false],
  ]);
  expect(
    columns([0, 1, 2, 3], [1, 1, NaN, 1], 0, 1, 10, 1, false, undefined, undefined, new Set([0])).runs,
  ).toEqual([
    [0, 1, 1, false],
    [1, 2, 1, true],
    [2, 3, 1, false],
  ]);
  expect(columns([0, 1], [NaN, NaN], 0, 1, 10, 1)).toMatchObject({ n: 0, runs: [] });
});

test('a nice domain widens to whole steps and an explicit one is kept', () => {
  expect(scale('nice', [3, 97])).toEqual({
    lo: 0,
    hi: 100,
    ticks: [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
  });
  expect(scale([0, 1], [5, 50])).toEqual({
    lo: 0,
    hi: 1,
    ticks: [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1],
  });
});

test('a domain with one end fixed rounds or keeps only the open end, which follows the data', () => {
  expect(scale([0, 'nice'], [13, 47])).toMatchObject({ lo: 0, hi: 50 });
  expect(scale(['nice', 100], [13, 47])).toMatchObject({ lo: 10, hi: 100 });
  expect(scale([0, 'data'], [13, 47])).toMatchObject({ lo: 0, hi: 47 });
  expect(scale(['data', 100], [13, 47])).toMatchObject({ lo: 13, hi: 100 });
  expect(scale('nice', [13, 47])).toMatchObject({ lo: 10, hi: 50 });
  expect(scale('data', [13, 47])).toMatchObject({ lo: 13, hi: 47 });
  expect(scale([0, 100], [13, 47])).toMatchObject({ lo: 0, hi: 100 });
  // @ts-expect-error one end at least is a number
  const open: Axis['domain'] = ['nice', 'data'];
  expect(open).toHaveLength(2);

  let internals!: Internals;
  const marks = (top: number) => [line({ x: [2.5, 7], y: [3, top], color: RED })];
  const chart = plot(host(), {
    ...frame,
    x: { domain: ['nice', 10], label: '' },
    y: { domain: [0, 'nice'], label: '' },
    marks: marks(47),
    use: [c => ((internals = c), { destroy() {} })],
  });
  expect(internals.domain()).toEqual({ x: [2, 10], y: [0, 50] });
  chart.update({ marks: marks(83) });
  expect(internals.domain()).toEqual({ x: [2, 10], y: [0, 90] });
  chart.update({ y: { domain: [5, 'nice'], label: '' } });
  expect(internals.domain().y).toEqual([5, 90]);
});

test.each([
  [
    [0, 'nice'],
    [0, 0],
  ],
  [
    [0, 'nice'],
    [-5, -1],
  ],
  [
    [0, 'data'],
    [-5, -1],
  ],
  [
    ['nice', 0],
    [0, 0],
  ],
  [
    ['nice', 0],
    [1, 5],
  ],
  [
    ['data', 0],
    [1, 5],
  ],
] as [Axis['domain'], [number, number]][])(
  'the fixed end of %j holds when the data %j meet or pass it, and the open end moves away',
  (domain, of) => {
    const { lo, hi } = scale(domain, of);
    expect(lo).toBeLessThan(hi);
    expect(typeof (domain as unknown[])[0] === 'number' ? lo : hi).toBe(0);
  },
);

test('a fixed end that is not finite beside an open one takes the end of the data', () => {
  expect(scale([Infinity, 'nice'], [13, 47])).toMatchObject({ lo: 13, hi: 50 });
  expect(scale([NaN, 'data'], [13, 47])).toMatchObject({ lo: 13, hi: 47 });
  let internals!: Internals;
  plot(host(), {
    ...frame,
    x: { domain: [0, 10], label: '' },
    y: { domain: [Infinity, 'nice'], label: '' },
    marks: [line({ x: [2, 7], y: [13, 47], color: RED })],
    use: [c => ((internals = c), { destroy() {} })],
  });
  expect(internals.domain().y).toEqual([13, 50]);
});

test('a half-open domain whose fixed end is not finite takes that end from the data, or spans a unit without data', () => {
  expect(scale([NaN, 'nice'], [13, 47])).toMatchObject({ lo: 13, hi: 50 });
  expect(scale(['data', Infinity], [13, 47])).toMatchObject({ lo: 13, hi: 47 });
  for (const domain of [
    [NaN, 'nice'],
    ['data', Infinity],
  ] as Axis['domain'][]) {
    const on = (marks: Mark[]) => windowed({ y: { domain, label: '' }, marks }).internals.domain().y;
    expect(on([line({ x: [2, 7], y: [13, 47], color: RED })]), String(domain)).toEqual([
      13,
      domain[0] === 'data' ? 47 : 50,
    ]);
    for (const marks of [[], [flat(5)]]) {
      const [lo, hi] = on(marks);
      expect([Number.isFinite(lo), Number.isFinite(hi), lo < hi], String(domain)).toEqual([true, true, true]);
    }
  }
});

test('the open end stays finite when padding past a fixed end would overflow', () => {
  const M = Number.MAX_VALUE;
  for (const [domain, of, lo, hi] of [
    [[1.5e308, 'data'], [0, 1], 1.5e308, M],
    [['data', -1.5e308], [0, 1], -M, -1.5e308],
    [[M, 'data'], [0, 1], M / 2, M],
    [['data', -M], [0, 1], -M, -M / 2],
  ] as [Axis['domain'], [number, number], number, number][]) {
    const s = scale(domain, of);
    expect([s.lo, s.hi]).toEqual([lo, hi]);
    expect(s.ticks.length).toBeGreaterThan(0);
  }
});

test('a log, time or band axis given a domain with one open end throws, naming the axis', () => {
  for (const domain of [
    [1, 'nice'],
    ['nice', 1],
  ] as never[]) {
    expect(() => log({ label: '', domain })).toThrow(
      'log() domain with one open end does not apply to a log scale',
    );
    const draw = (x: Axis) => plot(host(), { ...frame, x, marks: [flat(0.5)] });
    expect(() => draw(time({ label: '', domain }))).toThrow(
      'time() domain with one open end does not apply to dates',
    );
    expect(() => draw({ ...band({ label: '', categories: ['a', 'b'] }), domain })).toThrow(
      'band() domain with one open end does not apply to categories',
    );
  }
});

test('update() with a domain of one open end on time() or band() throws and leaves the chart as it was', async () => {
  const el = host();
  el.style.cssText = 'width:300px;height:200px';
  const letGo = vi.fn();
  const chart = plot(el, {
    ...unsized,
    x: time({ label: '', domain: [0, 10] }),
    marks: [flat(0.5)],
    use: [() => ({ letGo, destroy() {} })],
  });
  const drawn = el.textContent;
  for (const axis of [time({ label: '' }), band({ label: '', categories: ['a', 'b'] })])
    expect(() => chart.update({ x: { ...axis, domain: [0, 'nice'] } })).toThrow(
      'with one open end does not apply to',
    );
  expect(el.textContent).toBe(drawn);
  expect(letGo).not.toHaveBeenCalled();
  const errors: unknown[] = [];
  const caught = (e: ErrorEvent) => errors.push(e.error);
  window.addEventListener('error', caught);
  el.style.cssText = 'width:400px;height:300px';
  await expect.poll(() => pixel(el, 350, 150)).toEqual([255, 0, 0, 255]);
  window.removeEventListener('error', caught);
  expect(errors).toEqual([]);
  expect(el.textContent!.startsWith('00:00:00')).toBe(true);
});

test('a step line holds the previous sample and has none before the first', () => {
  const mark = line({ x: [1, 2, 3], y: [10, 20, 30], curve: 'step', color: RED });
  expect(mark.sampleAtX!(0.5)).toBeUndefined();
  expect(mark.sampleAtX!(2.5)).toBe(20);
  expect(mark.sampleAtX!(3)).toBe(30);
});

test('a line is drawn where the scales put it, and moves when the domain changes', () => {
  const el = host();
  const chart = plot(el, {
    ...frame,
    marks: [flat(0.5)],
  });
  expect(pixel(el, 50, 50)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 50, 25)[3]).toBe(0);

  chart.update({ y: { domain: [0, 2], label: '' } });
  expect(pixel(el, 50, 75)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 50, 50)).not.toEqual([255, 0, 0, 255]);

  chart.destroy();
  expect(el.childElementCount).toBe(0);
});

test('a chart without a size fills its container and follows it', async () => {
  const el = host();
  el.style.cssText = 'width:300px;height:200px';
  plot(el, { ...unsized, marks: [flat(0.5)] });
  expect(pixel(el, 150, 100)).toEqual([255, 0, 0, 255]);

  el.style.cssText = 'width:400px;height:300px';
  await expect.poll(() => pixel(el, 350, 150)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 150, 100)[3]).toBe(0);
});

/** Mounts a chart with no size in `inner`, placed in `outer` when given, and returns its canvas size on three frames. */
async function framesOf(outerCss: string | undefined, innerCss: string) {
  const outer = host();
  const el = outerCss === undefined ? outer : outer.appendChild(document.createElement('div'));
  if (outerCss !== undefined) outer.style.cssText = outerCss;
  el.style.cssText = innerCss;
  plot(el, { ...unsized, marks: [flat(0.5)] });
  const canvas = el.querySelector('canvas')!;
  const sizes: string[] = [];
  for (let i = 0; i < 3; i++) {
    await new Promise(requestAnimationFrame);
    sizes.push(`${canvas.style.width}x${canvas.style.height}`);
  }
  return { outer, el, canvas, sizes };
}

test('a chart without a size keeps the size of a flex item, a grid cell or a percent height', async () => {
  const flexed = await framesOf('display:flex;width:300px;height:200px', 'flex:1');
  expect(flexed.sizes).toEqual(['300pxx200px', '300pxx200px', '300pxx200px']);
  const grid = await framesOf('display:grid;grid-template-rows:1fr;width:300px;height:200px', '');
  expect(grid.sizes).toEqual(['300pxx200px', '300pxx200px', '300pxx200px']);
  const percent = await framesOf('width:300px;height:200px', 'height:50%');
  expect(percent.sizes).toEqual(['300pxx100px', '300pxx100px', '300pxx100px']);
});

test('a chart without a size shrinks with a flex or grid container', async () => {
  for (const css of ['display:flex;', 'display:grid;grid-template-rows:1fr;']) {
    const { outer, canvas } = await framesOf(`${css}width:300px;height:200px`, 'flex:1');
    outer.style.cssText = `${css}width:150px;height:80px`;
    await expect.poll(() => `${canvas.style.width}x${canvas.style.height}`).toBe('150pxx80px');
    await new Promise(requestAnimationFrame);
    expect(`${canvas.style.width}x${canvas.style.height}`).toBe('150pxx80px');
  }
});

test('a chart in a container with no height stays empty, and draws once the container has one', async () => {
  const { el, canvas, sizes } = await framesOf(undefined, 'width:300px');
  expect(sizes).toEqual(['300pxx0px', '300pxx0px', '300pxx0px']);
  expect(canvas.height).toBe(0);
  el.style.height = '200px';
  await expect.poll(() => canvas.height).toBeGreaterThan(0);
  expect(pixel(el, 150, 100)).toEqual([255, 0, 0, 255]);
});

test.each([
  ['a display: none host in an iframe of width 0', 'width:0', '', 'display:none;'],
  ['a display: none host in an iframe of 0 by 0', 'width:0;height:0', '', 'display:none;'],
  ['a host in a document whose root is display: none', '', 'display:none', ''],
])('%s takes no size from its inline style', async (_, frame, html, host) => {
  const { iframe, doc, el } = await framed();
  iframe.style.cssText += `;${frame}`;
  doc.documentElement.style.cssText = html;
  el.style.cssText = `${host}width:400px;height:200px`;
  const onLayout = vi.fn<(layout: Layout) => void>();
  plot(el, { ...unsized, marks: [flat(0.5)], onLayout });
  expect(onLayout).not.toHaveBeenCalled();
});

test('a chart created inside display: none draws once its container is shown', async () => {
  const el = host();
  el.style.cssText = 'display:none;width:300px;height:200px';
  let chart!: Internals;
  plot(el, {
    ...unsized,
    margin: undefined,
    marks: [flat(0.5)],
    use: [c => ((chart = c), { destroy() {} })],
  });
  const root = el.firstElementChild as HTMLElement;
  expect(el.querySelector('canvas')!.width).toBe(0);
  expect(root.style.visibility).toBe('hidden');
  el.style.display = '';
  await expect.poll(() => root.style.visibility).toBe('');
  expect(pixel(el, Math.round(chart.xPx(5)), Math.round(chart.yPx(0.5)))).toEqual([255, 0, 0, 255]);
  expect([...root.children[1]!.children].map(d => d.textContent)).toContain('10');
});

test('a chart hidden and shown again keeps its marks, labels and tooltip', async () => {
  const el = host();
  el.style.cssText = 'width:300px;height:200px';
  let chart!: Internals;
  plot(el, {
    ...unsized,
    margin: undefined,
    marks: [flat(0.25), dots({ x: [5], y: [0.5], r: [3], color: RED, label: 'A' })],
    use: [tooltip({ mode: 'nearest', text: label => `tip ${label}` }), c => ((chart = c), { destroy() {} })],
  });
  const canvas = el.querySelector('canvas')!;
  const ticks = el.firstElementChild!.children[1]!;
  const labels = () => [...ticks.children].map(d => [d.textContent, (d as HTMLElement).style.cssText]);
  const [x, line, dot] = [chart.xPx(5), chart.yPx(0.25), chart.yPx(0.5)].map(Math.round) as [
    number,
    number,
    number,
  ];
  const before = labels();
  expect(before.map(([text]) => text)).toContain('10');
  expect(pixel(el, x, line)).toEqual([255, 0, 0, 255]);

  el.style.display = 'none';
  await expect.poll(() => canvas.width).toBe(0);
  el.style.display = '';
  await expect.poll(() => canvas.width).toBeGreaterThan(0);
  expect(pixel(el, x, line)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, x, dot)).toEqual([255, 0, 0, 255]);
  expect(labels()).toEqual(before);
  expect(hover(el, x, dot).innerText).toContain('tip A');
});

test('a chart with no room for its tick labels is hidden and draws nothing, and draws once enlarged', () => {
  const long = 'a very long tick label';
  const el = host();
  let chart!: Internals;
  const c = plot(el, {
    ...frame,
    width: 40,
    height: 40,
    margin: undefined,
    marks: [flat(0.5)],
    y: { domain: [0, 1], label: '', scale: () => ({ lo: 0, hi: 1, ticks: [{ value: 0.5, label: long }] }) },
    use: [c => ((chart = c), { destroy() {} })],
  });
  const root = el.firstElementChild as HTMLElement;
  const canvas = el.querySelector('canvas')!;
  expect(chart.margin().left + chart.margin().right).toBeGreaterThanOrEqual(40);
  expect(root.style.visibility).toBe('hidden');
  expect(
    canvas
      .getContext('2d')!
      .getImageData(0, 0, canvas.width, canvas.height)
      .data.every(v => v === 0),
  ).toBe(true);

  c.update({ width: 400, height: 300 });
  expect(root.style.visibility).toBe('');
  expect(pixel(el, Math.round(chart.xPx(5)), Math.round(chart.yPx(0.5)))).toEqual([255, 0, 0, 255]);
});

test('at a fractional pixel density the canvas is rounded, not truncated, to whole device pixels', () => {
  const was = devicePixelRatio;
  try {
    for (const [dpr, width] of [
      [0.9, 101],
      [1.1, 107],
    ] as const) {
      Object.defineProperty(window, 'devicePixelRatio', { value: dpr, configurable: true });
      const el = host();
      const row = 50;
      const v = 1 - (row + 0.5) / (101 * dpr);
      plot(el, {
        ...frame,
        width,
        height: 101,
        marks: [line({ x: [0, 10], y: [v, v], curve: 'step', color: RED, width: 1 / dpr })],
      });
      const canvas = el.querySelector('canvas')!;
      expect(canvas.width).toBe(Math.round(width * dpr));
      expect(canvas.height).toBe(Math.round(101 * dpr));
      expect([...canvas.getContext('2d')!.getImageData(40, row - 1, 1, 3).data]).toEqual([
        0, 0, 0, 0, 255, 0, 0, 255, 0, 0, 0, 0,
      ]);
    }
  } finally {
    Object.defineProperty(window, 'devicePixelRatio', { value: was, configurable: true });
  }
});

test('update repaints after a resize that leaves the plot area unchanged', () => {
  const el = host();
  const chart = plot(el, {
    ...frame,
    marks: [flat(0.5)],
  });
  chart.update({ width: 120, margin: { top: 0, right: 20, bottom: 0, left: 0 } });
  expect(pixel(el, 50, 50)).toEqual([255, 0, 0, 255]);
});

test('update prepares a mark again only when its options or the view change', () => {
  let prepares = 0;
  const mark = (color: string, type = 'counted', options: object = { color }): Mark => ({
    type,
    color,
    options,
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare: () => (prepares++, { paint() {} }),
  });
  const chart = plot(host(), { ...frame, marks: [mark('red')] });
  expect(prepares).toBe(1);
  chart.update({ marks: [mark('red')] });
  chart.update({ dim: 0.5 });
  expect(prepares).toBe(1);
  chart.update({ marks: [mark('blue')] });
  expect(prepares).toBe(2);
  chart.update({ width: 200 });
  expect(prepares).toBe(3);
  chart.update({ marks: [mark('blue', 'other')] });
  expect(prepares).toBe(4);
  chart.update({ marks: [mark('blue', 'other', { a: undefined })] });
  chart.update({ marks: [mark('blue', 'other', { b: undefined })] });
  expect(prepares).toBe(6);
});

test('the nearest tooltip names the point under the pointer and hides away from it', () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: [dots({ x: [5], y: [0.5], r: [3], color: RED, label: 'A' })],
    use: [tooltip({ mode: 'nearest', text: (label, x, y) => `${label} at ${x}, ${y}` })],
  });
  const root = hover(el, 55, 52);
  expect(root.innerText).toContain('A at 5, 0.5');
  hover(el, 10, 10);
  expect(root.innerText).not.toContain('A at 5, 0.5');
});

test('a tapped tooltip stays after the finger lifts, until the touch is cancelled, the page is tapped elsewhere or the chart updates', () => {
  const cases = [
    {
      marks: [dots({ x: [5], y: [0.5], r: [3], color: RED, label: 'A' })],
      tip: tooltip({ mode: 'nearest', text: (label, x, y) => `${label} at ${x}, ${y}` }),
      at: [55, 52],
      text: 'A at 5, 0.5',
    },
    {
      marks: [line({ x: [0, 5], y: [0.2, 0.8], curve: 'step', color: RED, label: 'S' })],
      tip: tooltip({ mode: 'x', title: x => `x=${x.toFixed(0)}`, value: y => y.toFixed(1) }),
      at: [70, 50],
      text: 'x=7',
    },
  ];
  for (const { marks, tip, at, text } of cases) {
    const el = host();
    const chart = plot(el, { ...frame, marks, use: [tip] });
    const root = el.firstElementChild as HTMLElement;
    const box = root.getBoundingClientRect();
    const tap = () => touch(root, box.left + at[0]!, box.top + at[1]!);
    tap();
    expect(root.innerText).toContain(text);
    root.dispatchEvent(new PointerEvent('pointercancel', { pointerType: 'touch' }));
    expect(root.innerText).not.toContain(text);
    tap();
    expect(root.innerText).toContain(text);
    chart.update({ dim: 0.5 });
    expect(root.innerText).not.toContain(text);
    tap();
    expect(root.innerText).toContain(text);
    const control = host();
    control.addEventListener('pointerdown', e => e.stopPropagation());
    control.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
    expect(root.innerText).not.toContain(text);
    tap();
    expect(root.innerText).toContain(text);
    chart.update({ width: 200 });
    expect(root.innerText).not.toContain(text);
  }
});

test('a tapped x tooltip lets go of the line it focused when the y domain changes', () => {
  const el = host();
  let internals!: Internals;
  const chart = plot(el, {
    ...frame,
    dim: 0.3,
    marks: [
      line({ x: [0, 10], y: [0.25, 0.25], color: RED, width: 4, label: 'aa' }),
      line({ x: [0, 10], y: [0.75, 0.75], color: RED, width: 4, label: 'bb' }),
    ],
    use: [
      tooltip({ mode: 'x', title: x => `x=${x.toFixed(0)}`, value: y => y.toFixed(1) }),
      c => ((internals = c), { destroy() {} }),
    ],
  });
  const root = el.firstElementChild as HTMLElement;
  const box = root.getBoundingClientRect();
  touch(root, box.left + 30, box.top + internals.yPx(0.75));
  expect(pixel(el, 50, internals.yPx(0.25))[3]).toBeLessThan(100);
  chart.update({ y: { domain: [0, 2], label: '' } });
  expect(root.innerText).not.toContain('x=3');
  expect(pixel(el, 50, internals.yPx(0.25))).toEqual([255, 0, 0, 255]);
});

test('dots on WebGL land on the same pixels as on canvas, also after a resize', () => {
  const el = host();
  const n = 30_000;
  const chart = plot(el, {
    ...frame,
    marks: [
      dots({
        x: new Float64Array(n).fill(5),
        y: new Float64Array(n).fill(0.5),
        r: new Float64Array(n).fill(3),
        color: RED,
      }),
    ],
  });
  expect(el.querySelectorAll('canvas')).toHaveLength(2);
  expect(pixel(el, 50, 50, 1)).toEqual([255, 0, 0, 255]);

  chart.update({ width: 200 });
  expect(pixel(el, 100, 50, 1)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 50, 50, 1)[3]).toBe(0);
});

test('a flat series gets a domain with room around it', () => {
  expect(scale('nice', [5, 5])).toEqual({
    lo: 2.5,
    hi: 7.5,
    ticks: [2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5],
  });
});

test('a fixed domain that is empty spans one unit, and an end that is not finite takes the other end', () => {
  expect(scale([0, 0], [0, 0])).toMatchObject({ lo: 0, hi: 1 });
  expect(scale([5, 5], [5, 5])).toMatchObject({ lo: 5, hi: 6 });
  expect(scale([0, -Infinity], [0, -Infinity])).toMatchObject({ lo: 0, hi: 1 });
  expect(scale([3, 1], [3, 1])).toMatchObject({ lo: 3, hi: 1 });
  const { lo, hi } = scale([NaN, 5], [NaN, 5]);
  expect([Number.isFinite(lo), Number.isFinite(hi), hi - lo]).toEqual([true, true, 1]);
  for (const domain of [
    [1e300, 1e300],
    [Number.MAX_VALUE, Number.MAX_VALUE],
    [-Number.MAX_VALUE, NaN],
    [-Infinity, -Number.MAX_VALUE],
  ] as [number, number][]) {
    const { lo, hi } = scale(domain, domain);
    expect([Number.isFinite(lo), Number.isFinite(hi), lo !== hi], String(domain)).toEqual([true, true, true]);
  }
});

test('a chart on an empty or all-zero fixed domain shows zero to one and draws a bar of 0 on the baseline', () => {
  const rects = vi.spyOn(Path2D.prototype, 'rect');
  const dpr = devicePixelRatio;
  for (const y of [bare([0, 0]), { domain: [0, 0] as [number, number], label: '' }]) {
    rects.mockClear();
    const { internals } = windowed({ y, marks: [bar({ x1: [1], x2: [4], y: [0], color: RED })] });
    expect(internals.domain().y).toEqual([0, 1]);
    expect(internals.yPx(0)).toBe(100);
    expect(rects.mock.calls).toEqual([[10 * dpr, 100 * dpr, 30 * dpr, 0]]);
  }
  for (const domain of [
    [0, Math.max(...([] as number[]))],
    [NaN, 5],
  ] as [number, number][]) {
    const { internals } = windowed({ y: { domain, label: '' }, marks: [flat(0.5)] });
    expect(internals.domain().y.every(Number.isFinite), String(domain)).toBe(true);
    expect(internals.domain().y[1] - internals.domain().y[0], String(domain)).toBe(1);
  }
});

test('a domain from data keeps its padding, and log() takes a fixed empty domain', () => {
  expect(windowed({ y: bare() }).internals.domain().y).toEqual([0, 1]);
  expect(windowed({ y: bare(), marks: [flat(0.5)] }).internals.domain().y).toEqual([0.25, 0.75]);
  expect(scale('data', [5, 5])).toMatchObject({ lo: 2.5, hi: 7.5 });
  expect(() => windowed({ y: log({ label: '', domain: [10, 10] }), marks: [flat(0.5)] })).not.toThrow();
});

test('marks replaced while the chart is too small to draw appear when it grows back', () => {
  const el = host();
  const chart = plot(el, { ...frame, marks: [flat(0.55)] });
  chart.update({ width: 0, marks: [flat(0.25)] });
  chart.update({ width: 100 });
  expect(pixel(el, 50, 75)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 50, 45)[3]).toBe(0);
});

test('every mark a chart has held is released once, also those replaced while it was too small to draw', () => {
  const released: string[] = [];
  const mark = (name: string): Mark => ({
    type: 'tracked',
    color: RED,
    options: { name },
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare: () => ({ paint() {} }),
    release: () => released.push(name),
  });
  const chart = plot(host(), { ...frame, marks: [mark('a')] });
  chart.update({ width: 0, marks: [mark('b')] });
  chart.update({ marks: [mark('c')] });
  expect(released).toEqual(['a', 'b']);
  chart.destroy();
  expect(released).toEqual(['a', 'b', 'c']);
});

test('axis labels move with the domain even when the ticks stay the same', () => {
  const el = host();
  const chart = plot(el, { ...frame, width: 700, x: { domain: [0.1, 9.9], label: '' }, marks: [] });
  const left = () => [...el.querySelectorAll('div')].find(e => e.textContent === '2')!.style.left;
  const before = left();
  chart.update({ x: { domain: [0.2, 9.8], label: '' } });
  expect(left()).not.toBe(before);
});

test('focus dims the other groups and does not outlive its group or a dim of 1', () => {
  const el = host();
  const dot = (x: number, label: string) => dots({ x: [x], y: [0.55], r: [3], color: RED, label });
  const chart = plot(el, {
    ...frame,
    dim: 0.3,
    marks: [dot(2, 'A'), dot(8, 'B')],
    use: [tooltip({ mode: 'nearest', text: label => label })],
  });
  const root = hover(el, 20, 45);
  expect(pixel(el, 20, 45)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 80, 45)[3]).toBeLessThan(100);

  chart.update({ marks: [dot(8, 'B')] });
  expect(pixel(el, 80, 45)).toEqual([255, 0, 0, 255]);
  expect(root.innerText).not.toContain('A');

  chart.update({ marks: [dot(2, 'A'), dot(8, 'B')] });
  hover(el, 20, 45);
  chart.update({ dim: 1 });
  root.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
  chart.update({ dim: 0.3 });
  expect(pixel(el, 80, 45)).toEqual([255, 0, 0, 255]);
});

test('hovering a dot of the only group dims its other dots, and leaves the ungrouped marks', () => {
  const el = host();
  plot(el, {
    ...frame,
    dim: 0.3,
    marks: [
      dots({ x: [2, 6], y: [0.55, 0.55], r: [3, 3], color: RED, label: 'A' }),
      line({ x: [0, 10], y: [0.2, 0.2], color: RED }),
    ],
    use: [tooltip({ mode: 'nearest', text: label => label })],
  });
  const before = pixel(el, 80, 80)[3]!;
  hover(el, 20, 45);
  expect(pixel(el, 20, 45)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 60, 45)[3]).toBe(77);
  expect(pixel(el, 80, 80)[3]).toBe(before);
});

/** A red series at x 2 and a blue one at x 8, n dots each, and n of each at x 5, where blue is drawn over red. */
const seriesAB = (id: 'group' | 'label' | 'both', n = 1) => {
  const of = (at: number, color: string, name: string) => {
    const full = (v: number) => new Float64Array(2 * n).fill(v);
    const named = { ...(id !== 'label' && { group: name }), ...(id !== 'group' && { label: name }) };
    return dots({ x: full(at).fill(5, n), y: full(0.55), r: full(3), color, ...named });
  };
  return [of(2, RED, 'A'), of(8, BLUE, 'B')];
};

test('focused draws its series on top at full strength and the others at dim, by group or by label', () => {
  for (const id of ['group', 'label'] as const) {
    const el = host();
    const chart = plot(el, { ...frame, dim: 0.3, focused: 'A', marks: seriesAB(id) });
    expect([pixel(el, 20, 45), pixel(el, 50, 45)], id).toEqual([RED_PIXEL, RED_PIXEL]);
    expect(pixel(el, 80, 45)[3], id).toBe(77);
    for (const focused of [null, undefined, 'C', '']) {
      chart.update({ focused });
      expect([pixel(el, 20, 45), pixel(el, 80, 45), pixel(el, 50, 45)], String(focused)).toEqual([
        RED_PIXEL,
        BLUE_PIXEL,
        BLUE_PIXEL,
      ]);
    }
    chart.update({ focused: 'B' });
    expect(pixel(el, 20, 45)[3]).toBe(77);
    expect([pixel(el, 80, 45), pixel(el, 50, 45)]).toEqual([BLUE_PIXEL, BLUE_PIXEL]);
    chart.update({ hidden: ['B'] });
    expect(pixel(el, 20, 45)).toEqual(RED_PIXEL);
    chart.update({ hidden: [], focused: 'A', dim: 1 });
    expect([pixel(el, 20, 45), pixel(el, 80, 45), pixel(el, 50, 45)]).toEqual([
      RED_PIXEL,
      BLUE_PIXEL,
      BLUE_PIXEL,
    ]);
  }
});

test('focused draws its series on top at full strength on the WebGL layer too', () => {
  const el = host();
  const chart = plot(el, { ...frame, dim: 0.3, focused: 'A', marks: seriesAB('label', 10_000) });
  expect(el.querySelectorAll('canvas')[1]!.style.display).toBe('');
  expect([pixel(el, 20, 45, 1), pixel(el, 50, 45, 1)]).toEqual([RED_PIXEL, RED_PIXEL]);
  expect(pixel(el, 80, 45, 1)[3]).toBeLessThan(100);
  chart.update({ focused: null });
  expect([pixel(el, 20, 45, 1), pixel(el, 80, 45, 1), pixel(el, 50, 45, 1)]).toEqual([
    RED_PIXEL,
    BLUE_PIXEL,
    BLUE_PIXEL,
  ]);
});

test('of two marks with only a label under the pointer, the focused one answers though listed lower', () => {
  const { chart, internals } = windowed({ dim: 0.3, focused: 'A', marks: seriesAB('label') });
  expect(internals.hit(50, 45, 20)?.mark.label).toBe('A');
  chart.update({ focused: null });
  expect(internals.hit(50, 45, 20)?.mark.label).toBe('B');
});

test('the pointer or a legend entry on another series lights it instead, and focused shows again once it leaves', () => {
  for (const by of ['pointer', 'legend'] as const) {
    const { el, internals } = windowed({
      height: 140,
      dim: 0.3,
      focused: 'A',
      marks: seriesAB('both'),
      use: [
        by === 'pointer' ? tooltip({ mode: 'nearest', text: label => label }) : legend({ toggle: false }),
      ],
    });
    const [y, a, b] = [internals.yPx(0.55), internals.xPx(2), internals.xPx(8)];
    const lit = () => [pixel(el, a, y)[3], pixel(el, b, y)[3]];
    expect(lit(), by).toEqual([255, 77]);
    const entry = entriesOf(el)[1]!;
    if (by === 'legend') entry.dispatchEvent(new PointerEvent('pointermove', middleOf(entry)));
    else hover(el, b, y);
    expect(lit(), by).toEqual([77, 255]);
    if (by === 'legend') hover(el, a, y);
    else el.firstElementChild!.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
    expect(lit(), by).toEqual([255, 77]);
  }
});

test('an x tooltip on marks with a label and no group dims nothing, as without focused', () => {
  const el = host();
  plot(el, {
    ...frame,
    dim: 0.3,
    marks: seriesAB('label'),
    use: [tooltip({ mode: 'x', title: String, value: String })],
  });
  hover(el, 65, 45);
  expect([pixel(el, 20, 45), pixel(el, 80, 45)]).toEqual([RED_PIXEL, BLUE_PIXEL]);
});

test('an update of focused alone keeps a tip held by a tap and a shown brush', async () => {
  const el = host();
  const chart = plot(el, {
    ...frame,
    dim: 0.3,
    marks: seriesAB('group'),
    use: [tooltip({ mode: 'nearest', text: (_, x) => `${x} held` })],
  });
  const root = el.firstElementChild as HTMLElement;
  const box = root.getBoundingClientRect();
  touch(root, box.left + 20, box.top + 45);
  chart.update({ focused: 'B' });
  expect(root.innerText).toContain('2 held');

  const made = brushed({ dim: 0.3, marks: seriesAB('group') });
  drag(made.el, [30, 50], [70, 50]);
  made.onSelect.mockClear();
  made.chart.update({ focused: 'B' });
  await nextFrame();
  expect(made.onSelect).not.toHaveBeenCalled();
  expect(made.shade()).not.toBe(null);
});

test('a selection beside focused keeps its rows at full strength', () => {
  const el = host();
  plot(el, {
    ...frame,
    dim: 0.3,
    focused: 'A',
    selected: [{ id: 'B', rows: [0] }],
    marks: seriesAB('group'),
  });
  expect([pixel(el, 20, 45), pixel(el, 80, 45)]).toEqual([RED_PIXEL, BLUE_PIXEL]);
});

test('toBlob exports focused, the other series dimmed', async () => {
  const el = host();
  const chart = plot(el, { ...frame, dim: 0.3, focused: 'A', marks: seriesAB('group') });
  const png = await decode(await toBlob(chart, { scale: 1 }));
  expect([png.at(20, 45), png.at(50, 45)]).toEqual([RED_PIXEL, RED_PIXEL]);
  const [r, g, b] = png.at(80, 45);
  expect([r! > 150, g! > 150, b]).toEqual([true, true, 255]);
});

test('with an x tooltip a bar under the pointer is focused, as a line near it is', () => {
  const el = host();
  plot(el, {
    ...frame,
    dim: 0.3,
    marks: [
      bar({ x1: [1], x2: [4], y: [0.8], color: BLUE, label: 'Bars' }),
      line({ x: [0, 10], y: [0.9, 0.9], color: RED, label: 'Line' }),
    ],
    use: [tooltip({ mode: 'x', title: () => 'at', value: String })],
  });
  hover(el, 25, 60);
  expect(pixel(el, 25, 60)).toEqual([0, 0, 255, 255]);
  expect(pixel(el, 80, 10)[3]).toBeLessThan(100);
});

test('the x tooltip calls the methods of a class instance on it', () => {
  class Tip {
    mode = 'x' as const;
    unit = 'u';
    title(x: number) {
      return `x=${x.toFixed(0)}${this.unit}`;
    }
    value(y: number) {
      return `${y.toFixed(1)}${this.unit}`;
    }
    snap() {
      return 5;
    }
  }
  const el = host();
  plot(el, {
    ...frame,
    marks: [line({ x: [0, 5], y: [0.2, 0.8], curve: 'step', color: RED, label: 'S' })],
    use: [tooltip(new Tip())],
  });
  const root = hover(el, 70, 50);
  expect(root.innerText).toContain('x=5u');
  expect(root.innerText).toContain('S: 0.8u');
});

test('the x tooltip lists the sample of each line at the pointer', () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: [line({ x: [0, 5], y: [0.2, 0.8], curve: 'step', color: RED, label: 'S' })],
    use: [tooltip({ mode: 'x', title: x => `x=${x.toFixed(0)}`, value: y => y.toFixed(1) })],
  });
  const root = hover(el, 70, 50);
  expect(root.innerText).toContain('x=7');
  expect(root.innerText).toContain('S: 0.8');
  root.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
  expect(root.innerText).not.toContain('x=7');
});

test('a mode-x tooltip reads snap on every hover, so one removed or added after mount applies', () => {
  const el = host();
  const tip: Parameters<typeof tooltip>[0] & { mode: 'x' } = {
    mode: 'x',
    title: x => `x=${x.toFixed(0)}`,
    value: y => y.toFixed(1),
    snap: () => 2,
  };
  plot(el, {
    ...frame,
    marks: [line({ x: [0, 10], y: [0.5, 0.5], color: RED, label: 'S' })],
    use: [tooltip(tip)],
  });
  expect(hover(el, 70, 50).innerText).toContain('x=2');
  delete tip.snap;
  expect(hover(el, 60, 50).innerText).toContain('x=6');
  tip.snap = () => 4;
  expect(hover(el, 30, 50).innerText).toContain('x=4');
});

test('a dots mark shared by two WebGL charts survives the destruction of one', () => {
  const mark = pile(30_000);
  const first = plot(host(), { ...frame, marks: [mark] });
  const el = host();
  const second = plot(el, { ...frame, marks: [mark] });
  first.destroy();
  second.update({ dim: 0.5 });
  expect(pixel(el, 50, 50, 1)).toEqual([255, 0, 0, 255]);
});

/** The WebGL canvas of a chart, a promise of its context being lost, and a way to lose it. */
function losing(el: HTMLElement) {
  const layer = el.querySelectorAll('canvas')[1]!;
  const lost = new Promise(resolve => layer.addEventListener('webglcontextlost', resolve, { once: true }));
  const lose = () => layer.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext();
  return { layer, lost, lose };
}

test('a chart whose WebGL context is lost draws its marks on the canvas', async () => {
  const el = host();
  plot(el, { ...frame, marks: [pile(30_000)] });
  const { layer, lost, lose } = losing(el);
  expect(pixel(el, 50, 50)).not.toEqual([255, 0, 0, 255]);
  lose();
  await lost;
  expect(layer.style.display).toBe('none');
  expect(pixel(el, 50, 50)).toEqual([255, 0, 0, 255]);
});

test('a lost WebGL context releases only the marks that were on it, each once', async () => {
  const released: string[] = [];
  const kept: Mark = {
    type: 'kept',
    color: RED,
    options: {},
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare: () => ({ paint() {} }),
    release: () => released.push('kept'),
  };
  const piled = pile(30_000);
  const free = piled.release!.bind(piled);
  piled.release = layer => (released.push('piled'), free(layer));
  const el = host();
  const chart = plot(el, { ...frame, marks: [piled, kept] });
  const { lost, lose } = losing(el);
  lose();
  await lost;
  expect(released).toEqual(['piled']);
  chart.destroy();
  expect(released).toEqual(['piled', 'piled', 'kept']);
});

test('a lost WebGL context releases the marks that hold buffers on it, also when they are not drawn there', async () => {
  for (const hidden of [true, false]) {
    const released: string[] = [];
    const piled = pile(30_000);
    const free = piled.release!.bind(piled);
    piled.release = layer => (released.push(layer ? 'layer' : 'none'), free(layer));
    const el = host();
    const chart = plot(el, { ...frame, marks: [piled] });
    const { lost, lose } = losing(el);
    if (hidden) chart.update({ width: 0 });
    lose();
    if (!hidden) chart.update({ marks: [] });
    await lost;
    expect(released).toEqual(['layer']);
  }
});

test('a paint after a WebGL context is lost and before the event arrives draws on the canvas', async () => {
  for (const [change, x] of [
    [{ dim: 0.5 }, 50],
    [{ width: 120 }, 60],
  ] as const) {
    const el = host();
    const chart = plot(el, { ...frame, marks: [pile(30_000)] });
    const { lost, lose } = losing(el);
    lose();
    chart.update(change);
    expect(pixel(el, x, 50)).toEqual([255, 0, 0, 255]);
    await lost;
    expect(pixel(el, x, 50)).toEqual([255, 0, 0, 255]);
  }
});

test('a destroyed chart does not repaint when destroy() loses its WebGL context', async () => {
  let paints = 0;
  const counted: Mark = {
    type: 'counted',
    color: RED,
    options: {},
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare: () => ({ paint: () => paints++ }),
  };
  const el = host();
  const chart = plot(el, { ...frame, marks: [pile(30_000), counted] });
  const { lost } = losing(el);
  paints = 0;
  chart.destroy();
  await lost;
  expect(paints).toBe(0);
});

/** A WebGL dots mark whose layer is made by `wrap` from the usual one, and whose GPU prepare rejects a lost context. */
function wrapped(wrap: (layer: GlLayer) => GlLayer): Mark {
  const base = pile(30_000);
  const gl = base.gl!;
  return {
    ...base,
    gl: {
      ...gl,
      layer: canvas => wrap(gl.layer(canvas)!),
      prepare: (view, layer) => {
        if (layer.gl.isContextLost()) throw new Error('prepared on a lost context');
        return gl.prepare(view, layer);
      },
    },
  };
}

test('a chart whose WebGL layer comes with its context lost draws its marks on the canvas', () => {
  const el = host();
  const mark = wrapped(layer => {
    layer.gl.getExtension('WEBGL_lose_context')!.loseContext();
    return layer;
  });
  plot(el, { ...frame, marks: [mark] });
  expect(el.querySelectorAll('canvas')[1]!.style.display).toBe('none');
  expect(pixel(el, 50, 50)).toEqual([255, 0, 0, 255]);
});

test('a WebGL layer whose context is lost is destroyed once', async () => {
  let destroyed = 0;
  const mark = wrapped(layer => ({
    ...layer,
    destroy() {
      destroyed++;
      layer.destroy();
    },
  }));
  const el = host();
  const chart = plot(el, { ...frame, marks: [mark] });
  const { lost, lose } = losing(el);
  lose();
  await lost;
  chart.destroy();
  expect(destroyed).toBe(1);
});

test('every one of many WebGL charts shows its marks, and charts destroyed make room for as many new ones', async ({
  skip,
}) => {
  const task = () => new Promise(resolve => setTimeout(resolve));
  const make = (onLost: () => void) => {
    const el = host();
    const chart = plot(el, { ...frame, marks: [pile(30_000)] });
    const layer = el.querySelectorAll('canvas')[1]!;
    layer.addEventListener('webglcontextlost', onLost);
    return { el, chart, layer };
  };
  let lost = 0;
  const charts: ReturnType<typeof make>[] = [];
  while (!lost && charts.length < 40) {
    charts.push(make(() => lost++));
    await task();
  }
  if (!lost) {
    for (const { chart } of charts) chart.destroy();
    skip(
      'no WebGL context was lost after 40 charts, so the limit was not reached; the context-lost tests above cover the fallback',
    );
  }
  for (const { el, chart } of charts) {
    const layer = el.querySelectorAll('canvas')[1]!;
    if (layer.style.display === 'none') {
      expect(pixel(el, 50, 50)).toEqual([255, 0, 0, 255]);
      continue;
    }
    chart.update({ dim: 0.5 });
    expect(pixel(el, 50, 50, layer.style.display === 'none' ? 0 : 1)).toEqual([255, 0, 0, 255]);
  }

  const fitted = charts.length - lost;
  for (const { chart } of charts) chart.destroy();
  for (const { layer } of charts) expect(layer.getContext('webgl2')!.isContextLost()).toBe(true);
  let lostAgain = 0;
  const again: ReturnType<typeof make>[] = [];
  while (again.length < fitted) {
    again.push(make(() => lostAgain++));
    await task();
  }
  expect(lostAgain).toBe(0);
  for (const { layer } of again) {
    expect(layer.style.display).toBe('');
    expect(layer.getContext('webgl2')!.isContextLost()).toBe(false);
  }
  for (const { chart } of again) chart.destroy();
});

test('WebGL dots honour a colour with alpha', () => {
  const el = host();
  const n = 30_000;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  x[0] = 5;
  y[0] = 0.5;
  plot(el, {
    ...frame,
    marks: [dots({ x, y, r: new Float64Array(n).fill(3), color: 'rgba(255, 0, 0, 0.5)' })],
  });
  const [red, , , alpha] = pixel(el, 50, 50, 1);
  expect(red).toBeGreaterThan(250);
  expect(alpha).toBeGreaterThan(120);
  expect(alpha).toBeLessThan(136);

  const other = host();
  plot(other, { ...frame, marks: [pile(30_000, 'color(srgb 1 0 0)')] });
  expect(pixel(other, 50, 50, 1)).toEqual([255, 0, 0, 255]);
});

test('WebGL dots with a missing first y still draw the later points', () => {
  const el = host();
  const n = 30_000;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  y[0] = NaN;
  [x[1], y[1]] = [5, 0.5];
  plot(el, { ...frame, marks: [dots({ x, y, r: new Float64Array(n).fill(3), color: RED })] });
  expect(el.querySelectorAll('canvas')[1]!.style.display).toBe('');
  expect(pixel(el, 50, 50, 1)).toEqual([255, 0, 0, 255]);
});

test('dots move between canvas and WebGL as their number crosses the threshold', () => {
  const el = host();
  const chart = plot(el, { ...frame, marks: [pile(30_000)] });
  const glCanvas = el.querySelectorAll('canvas')[1]!;
  chart.update({ marks: [pile(1)] });
  expect(glCanvas.style.display).toBe('none');
  expect(pixel(el, 50, 50)).toEqual([255, 0, 0, 255]);
  chart.update({ marks: [pile(30_000)] });
  expect(glCanvas.style.display).toBe('');
  expect(pixel(el, 50, 50, 1)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 50, 48)[3]).toBe(0);
});

/** 20,000 dots, one of them at (7.3, 0.5) far from the first, and a window on it magnified k times. */
function magnified() {
  const n = 20_000;
  const [x, y] = [new Float64Array(n), new Float64Array(n)];
  [x[n - 1], y[n - 1]] = [7.3, 0.5];
  const mark = dots({ x, y, r: new Float64Array(n).fill(3), color: RED });
  return { mark, at: (k: number) => ({ x: [7.3 - 5 / k, 7.3 + 5 / k] as [number, number] }) };
}

test('WebGL dots under a window magnified 1000 times are drawn where they belong', () => {
  const el = host();
  const { mark, at } = magnified();
  plot(el, { ...frame, y: bare([0, 1]), view: at(1000), marks: [mark] });
  expect(el.querySelectorAll('canvas')[1]!.style.display).toBe('');
  expect(pixel(el, 50, 50, 1)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 46, 50, 1)[3]).toBe(0);
  expect(pixel(el, 54, 50, 1)[3]).toBe(0);
  expect(pixel(el, 50, 46, 1)[3]).toBe(0);
  expect(pixel(el, 50, 54, 1)[3]).toBe(0);
});

test('dots under a window magnified 100,000 times leave WebGL for the canvas, and come back without a release', () => {
  const el = host();
  const { mark, at } = magnified();
  let released = 0;
  const free = mark.release!.bind(mark);
  mark.release = layer => (released++, free(layer));
  const chart = plot(el, { ...frame, y: bare([0, 1]), view: at(1000), marks: [mark] });
  const glCanvas = el.querySelectorAll('canvas')[1]!;
  chart.update({ view: at(100_000) });
  expect(glCanvas.style.display).toBe('none');
  expect(pixel(el, 50, 50)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 46, 50)[3]).toBe(0);
  expect(pixel(el, 54, 50)[3]).toBe(0);
  expect(pixel(el, 50, 46)[3]).toBe(0);
  expect(pixel(el, 50, 54)[3]).toBe(0);
  chart.update({ view: at(1000) });
  expect(glCanvas.style.display).toBe('');
  expect(pixel(el, 50, 50, 1)).toEqual([255, 0, 0, 255]);
  expect(released).toBe(0);
});

test('a mark with another WebGL layer than the chart uses stays on canvas', () => {
  const calls: string[] = [];
  const other: Mark = {
    type: 'other',
    color: RED,
    options: {},
    points: 30_000,
    channels: { x: [], y: [] },
    places: [],
    prepare: () => (calls.push('canvas'), { paint() {} }),
    gl: { layer: () => null, prepare: () => (calls.push('gl'), { paint() {} }) },
  };
  plot(host(), { ...frame, marks: [pile(30_000), other] });
  expect(calls).toEqual(['canvas']);

  const el = host();
  plot(el, { ...frame, marks: [pile(1), other] });
  expect(el.querySelectorAll('canvas')).toHaveLength(1);
});

test('a point outside the plot area is not offered by the nearest tooltip', () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: [dots({ x: [-0.5], y: [0.55], r: [3], color: RED, label: 'Out' })],
    use: [tooltip({ mode: 'nearest', text: label => label })],
  });
  expect(hover(el, 5, 45).innerText).not.toContain('Out');
});

test('with dim at 1 a focused group is not drawn over the marks after it', () => {
  const el = host();
  const chart = plot(el, {
    ...frame,
    marks: [
      line({ x: [0, 10], y: [0.55, 0.55], curve: 'step', color: RED, width: 4, label: 'first' }),
      line({ x: [0, 10], y: [0.55, 0.55], curve: 'step', color: '#0000ff', width: 4, label: 'second' }),
    ],
    use: [tooltip({ mode: 'x', title: String, value: String })],
  });
  hover(el, 50, 45);
  chart.update({ width: 120 });
  expect(pixel(el, 50, 45)).toEqual([0, 0, 255, 255]);
});

test('the tooltip follows the pointer when an update moves the chart under it', () => {
  const el = host();
  const chart = plot(el, {
    ...frame,
    marks: [flat(0.5)],
    use: [tooltip({ mode: 'x', title: String, value: String })],
  });
  const root = hover(el, 70, 50);
  const cross = [...root.querySelectorAll('div')].find(e => e.style.borderLeftStyle === 'dashed')!;
  expect(cross.style.left).toBe('70px');
  el.style.marginLeft = '20px';
  chart.update({ dim: 0.9 });
  expect(cross.style.left).toBe('50px');
});

test('a mark listed twice is released once', () => {
  let released = 0;
  const mark: Mark = {
    type: 'twice',
    color: RED,
    options: {},
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare: () => ({ paint() {} }),
    release: () => released++,
  };
  plot(host(), { ...frame, marks: [mark, mark] }).destroy();
  expect(released).toBe(1);
});

test('a chart too small to draw paints nothing when a feature changes the focus', () => {
  let paints = 0;
  let internals!: Internals;
  const mark = (name: string): Mark => ({
    type: 'painted',
    color: RED,
    group: name,
    options: { name },
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare: () => ({ paint: () => paints++ }),
  });
  const chart = plot(host(), {
    ...frame,
    dim: 0.3,
    marks: [mark('a')],
    use: [chart => ((internals = chart), { destroy() {} })],
  });
  chart.update({ width: 0, marks: [mark('b')] });
  paints = 0;
  internals.focus('b');
  expect(paints).toBe(0);
});

test('a line is straight between its points unless it is a step', () => {
  const el = host();
  const chart = plot(el, { ...frame, marks: [line({ x: [0, 10], y: [0, 1], color: RED, width: 4 })] });
  expect(pixel(el, 50, 50)).toEqual([255, 0, 0, 255]);
  chart.update({ marks: [line({ x: [0, 10], y: [0, 1], curve: 'step', color: RED, width: 4 })] });
  expect(pixel(el, 50, 50)).not.toEqual([255, 0, 0, 255]);
});

test('a straight line keeps a spike that falls inside one pixel column', () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: [line({ x: [0, 5, 5.001, 5.002, 10], y: [0.55, 0.55, 0.9, 0.55, 0.55], color: RED, width: 4 })],
  });
  expect(pixel(el, 50, 15)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 40, 15)[3]).toBe(0);
});

test('a straight line is interpolated between its samples and has no value outside them', () => {
  const mark = line({ x: [1, 3], y: [10, 30], color: RED });
  expect(mark.sampleAtX!(2)).toBe(20);
  expect(mark.sampleAtX!(3)).toBe(30);
  expect(mark.sampleAtX!(0.5)).toBeUndefined();
  expect(mark.sampleAtX!(3.5)).toBeUndefined();
});

test('an area fills from zero to y, or between y1 and y2 along straight edges', () => {
  const el = host();
  const chart = plot(el, { ...frame, marks: [area({ x: [0, 10], y: [0.5, 0.5], color: RED })] });
  expect(pixel(el, 50, 75)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 50, 25)[3]).toBe(0);

  chart.update({ marks: [area({ x: [0, 10], y1: [0, 0.5], y2: [0.5, 1], color: RED })] });
  expect(pixel(el, 50, 55)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 50, 12)[3]).toBe(0);
  expect(pixel(el, 50, 88)[3]).toBe(0);
});

test('a bar covers its bounds in either order and nothing else', () => {
  const el = host();
  plot(el, {
    ...frame,
    y: { domain: [-1, 1], label: '' },
    marks: [bar({ x1: [2, 6], x2: [4, 8], y1: [0, 0], y2: [0.5, -0.5], color: RED })],
  });
  expect(pixel(el, 30, 35)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 30, 65)[3]).toBe(0);
  expect(pixel(el, 70, 65)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 70, 35)[3]).toBe(0);
  expect(pixel(el, 50, 35)[3]).toBe(0);
});

test('the nearest tooltip finds a bar under the pointer, and a dot on the bar wins over it', () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: [
      bar({ x1: [2], x2: [8], y1: [0], y2: [0.8], color: RED, label: 'bar' }),
      dots({ x: [5], y: [0.45], r: [3], color: '#0000ff', label: 'dot' }),
    ],
    use: [tooltip({ mode: 'nearest', text: label => label })],
  });
  expect(hover(el, 30, 75).innerText).toContain('bar');
  expect(hover(el, 52, 57).innerText).toContain('dot');
  expect(hover(el, 90, 75).innerText).not.toContain('bar');
});

test("a 'data' domain keeps the exact extent and ticks inside it", () => {
  expect(scale('data', [3, 97])).toEqual({ lo: 3, hi: 97, ticks: [10, 20, 30, 40, 50, 60, 70, 80, 90] });
});

test('time ticks fall on calendar boundaries and name the day at midnight', () => {
  const axis = time({ label: '' });
  const hours = axis.scale!(axis, () => [Date.UTC(2026, 0, 1), Date.UTC(2026, 0, 2)]);
  expect(hours.ticks.map(t => t.label)).toEqual([
    'Jan 1',
    '03:00',
    '06:00',
    '09:00',
    '12:00',
    '15:00',
    '18:00',
    '21:00',
    'Jan 2',
  ]);

  const months = axis.scale!(axis, () => [Date.UTC(2025, 10, 15), Date.UTC(2026, 3, 15)]);
  expect(months.ticks.map(t => t.label)).toEqual(['Dec', '2026', 'Feb', 'Mar', 'Apr']);
  expect(months.ticks.map(t => t.value)).toEqual([11, 12, 13, 14, 15].map(m => Date.UTC(2025, m, 1)));

  const years = axis.scale!(axis, () => [Date.UTC(2023, 5, 1), Date.UTC(2029, 5, 1)]);
  expect(years.ticks.map(t => t.label)).toEqual(['2024', '2025', '2026', '2027', '2028', '2029']);
  expect(years.ticks.map(t => t.value)).toEqual(
    [2024, 2025, 2026, 2027, 2028, 2029].map(y => Date.UTC(y, 0, 1)),
  );

  const leap = axis.scale!(axis, () => [Date.UTC(2024, 1, 20), Date.UTC(2024, 2, 5)]);
  expect(leap.ticks.map(t => t.label)).toEqual([
    'Feb 21',
    'Feb 23',
    'Feb 25',
    'Feb 27',
    'Mar 1',
    'Mar 3',
    'Mar 5',
  ]);

  const early = new Date(0);
  early.setUTCFullYear(50, 0, 1);
  early.setUTCDate(15);
  const year50 = axis.scale!(axis, () => [early.getTime(), early.getTime() + 90 * 864e5]);
  expect(year50.ticks.map(t => t.label)).toEqual(['Feb', 'Mar', 'Apr']);
  expect(new Date(year50.ticks[0]!.value).getUTCFullYear()).toBe(50);

  const weeks = axis.scale!(axis, () => [Date.UTC(2026, 0, 20), Date.UTC(2026, 1, 20)]);
  expect(weeks.ticks.map(t => t.label)).toEqual(['Jan 26', 'Feb 2', 'Feb 9', 'Feb 16']);
});

// The test browser runs in America/New_York (vitest.config.ts), where clocks went back on 2024-11-03 at 06:00 UTC.
test('local time ticks keep both occurrences of the hour a clock change repeats', () => {
  const axis = time({ label: '', utc: false });
  const { ticks } = axis.scale!(axis, () => [Date.UTC(2024, 10, 3, 5, 10), Date.UTC(2024, 10, 3, 6, 40)]);
  expect(ticks.map(t => t.label)).toEqual(['01:15', '01:30', '01:45', '01:00', '01:15', '01:30']);
});

test('fixed steps across a repeated and a skipped hour move on, and tick every aligned wall time once', () => {
  const ny = calendar('America/New_York');
  // Clocks went back at 06:00 UTC on 2026-11-01 (01:00 to 02:00 twice) and forward at 07:00 UTC on 2026-03-08.
  // Domains start before the change, inside the first and the second 01:00 to 02:00, and where 02:00 was skipped.
  const starts = [
    ...[0, 240, 330, 340, 390, 400].map(m => Date.UTC(2026, 10, 1) + m * 6e4),
    ...[0, 300, 410, 420].map(m => Date.UTC(2026, 2, 8) + m * 6e4),
  ];
  const units = [
    ['minute', 45],
    ['minute', 25],
    ['hour', 1],
    ['hour', 2],
    ['hour', 3],
  ] as const;
  // A day before clocks go back and right at the change, short and long domains keep every tick.
  const eve = Date.UTC(2026, 9, 31, 12);
  const first = Date.UTC(2026, 10, 1, 5, 59, 55);
  const cases = [
    ...units.flatMap(([unit, every]) =>
      starts.map(lo => [unit, every, lo, lo + (unit === 'minute' ? 4 : 24) * 36e5] as const),
    ),
    ...[eve, first].flatMap(lo => [
      ['second', 1, lo, lo + 8e3] as const,
      ['second', 5, lo, lo + 36e5] as const,
      ['minute', 1, lo, lo + 980 * 6e4] as const,
    ]),
  ];
  for (const [unit, every, lo, hi] of cases) {
    const wanted = [];
    for (let t = lo; t <= hi; t += unit === 'hour' ? 6e4 : 1e3) {
      const [, , , h, m, s] = ny.fields(t);
      const [v, below] = unit === 'second' ? [s!, 0] : unit === 'minute' ? [m!, s] : [h!, m! + s!];
      if (v % every === 0 && !below) wanted.push(t);
    }
    // The test browser's own zone is America/New_York too (vitest.config.ts).
    for (const axis of [
      time({ label: '', timeZone: 'America/New_York', unit, every }),
      time({ label: '', utc: false, unit, every }),
    ])
      expect(axis.scale!(axis, () => [lo, hi]).ticks.map(t => t.value)).toEqual(wanted);
  }
  for (const axis of [time({ label: '', timeZone: 'America/New_York' }), time({ label: '', utc: false })])
    expect(axis.scale!(axis, () => [eve, eve + 8e3]).ticks).toHaveLength(9);
  const utc = time({ label: '', unit: 'minute', every: 120 });
  const jan = Date.UTC(2026, 0, 1);
  expect(utc.scale!(utc, () => [jan, jan + 6 * 36e5]).ticks.map(t => (t.value - jan) / 36e5)).toEqual([
    0, 2, 4, 6,
  ]);
});

test('a fixed step near a clock change outside the domain walks only the ticks it shows', () => {
  // Clocks go back in New York at 06:00 UTC on 2026-11-01; Apia skipped 30 December 2011 at 10:00 UTC.
  const apia = Date.UTC(2011, 11, 30, 10) - 4e3;
  const samoa = time({ label: '', timeZone: 'Pacific/Apia', unit: 'second' });
  const cases: [ReturnType<typeof time>, number][] = [[samoa, apia]];
  for (const lo of [Date.UTC(2026, 9, 31, 12), Date.UTC(2026, 10, 1, 12)])
    for (const axis of [
      time({ label: '', utc: false, unit: 'second' }),
      time({ label: '', timeZone: 'America/New_York', unit: 'second' }),
    ])
      cases.push([axis, lo]);
  for (const [axis, lo] of cases) {
    const calls = vi.spyOn(Date.prototype, 'setUTCFullYear');
    const { ticks } = axis.scale!(axis, () => [lo, lo + 8e3]);
    expect(calls.mock.calls.length).toBeLessThan(30);
    calls.mockRestore();
    expect(ticks.map(t => t.value)).toEqual(Array.from({ length: 9 }, (_, i) => lo + i * 1e3));
  }
  expect(samoa.scale!(samoa, () => [apia, apia + 8e3]).ticks.map(t => t.label)).toEqual([
    '23:59:56',
    '23:59:57',
    '23:59:58',
    '23:59:59',
    '00:00:00',
    '00:00:01',
    '00:00:02',
    '00:00:03',
    '00:00:04',
  ]);
});

test('a step of whole days in hours ticks both occurrences of a repeated midnight, however far the domain runs on', () => {
  // Havana went back from 01:00 to 00:00 at 05:00 UTC on 2024-11-03, so its midnight came at 04:00 and 05:00 UTC.
  const axis = time({ label: '', timeZone: 'America/Havana', unit: 'hour', every: 8760 });
  const values = (lo: number, hi: number) => axis.scale!(axis, () => [lo, hi]).ticks.map(t => t.value);
  const [four, five, june] = [Date.UTC(2024, 10, 3, 4), Date.UTC(2024, 10, 3, 5), Date.UTC(2025, 5, 1)];
  expect(values(four, june)).toEqual([four, five]);
  expect(values(four, five)).toEqual([four, five]);
  expect(values(four + 18e5, june)).toEqual([five]);
  expect(values(five + 1, june)).toEqual([]);
});

test('local time ticks sit on local clock hours', () => {
  const axis = time({ label: '', utc: false });
  const { ticks } = axis.scale!(axis, () => [Date.UTC(2026, 0, 1, 1, 20), Date.UTC(2026, 0, 2, 1, 20)]);
  expect(ticks.length).toBeGreaterThan(6);
  for (const t of ticks) {
    const d = new Date(t.value);
    expect([d.getHours() % 3, d.getMinutes()]).toEqual([0, 0]);
  }
});

test('a named zone gives the fields of an instant and the instant of wall fields, to the millisecond', () => {
  const berlin = calendar('Europe/Berlin');
  // Clocks went forward at 01:00 UTC on 2026-03-29 and back at 01:00 UTC on 2026-10-25.
  expect(berlin.fields(Date.UTC(2026, 2, 29, 0, 59, 59, 999))).toEqual([2026, 2, 29, 1, 59, 59, 999]);
  expect(berlin.fields(Date.UTC(2026, 2, 29, 1))).toEqual([2026, 2, 29, 3, 0, 0, 0]);
  expect(berlin.fields(Date.UTC(2026, 9, 25, 0, 30))).toEqual([2026, 9, 25, 2, 30, 0, 0]);
  expect(berlin.fields(Date.UTC(2026, 9, 25, 1, 30))).toEqual([2026, 9, 25, 2, 30, 0, 0]);
  expect(berlin.instant([2026, 0, 15, 12, 0, 0, 250])).toBe(Date.UTC(2026, 0, 15, 11, 0, 0, 250));
  expect(berlin.instant([2026, 6, 15, 12, 0, 0, 250])).toBe(Date.UTC(2026, 6, 15, 10, 0, 0, 250));
  // A skipped wall time moves forward by the gap, a repeated one is the earlier, as Date does in the system's zone.
  expect(berlin.instant([2026, 2, 29, 2, 30])).toBe(Date.UTC(2026, 2, 29, 1, 30));
  expect(berlin.instant([2026, 9, 25, 2, 30])).toBe(Date.UTC(2026, 9, 25, 0, 30));
  expect(new Date(2026, 2, 8, 2, 30).getTime()).toBe(Date.UTC(2026, 2, 8, 7, 30));
  expect(new Date(2026, 10, 1, 1, 30).getTime()).toBe(Date.UTC(2026, 10, 1, 5, 30));
  // Fields overflow as Date's setters do.
  expect(berlin.instant([2026, 12, 0])).toBe(berlin.instant([2026, 11, 31]));

  const kathmandu = calendar('Asia/Kathmandu');
  expect(kathmandu.fields(Date.UTC(2026, 0, 1, 0, 0, 0, 1))).toEqual([2026, 0, 1, 5, 45, 0, 1]);
  expect(kathmandu.instant([2026, 0, 1, 5, 45, 0, 1])).toBe(Date.UTC(2026, 0, 1, 0, 0, 0, 1));
  expect(kathmandu.offset(0)).toBe(5.5 * 36e5);

  const plus3 = calendar('Etc/GMT-3');
  const wall = new Date(0).setUTCFullYear(-100, 5, 15) + 45_015_500;
  expect(plus3.instant([-100, 5, 15, 12, 30, 15, 500])).toBe(wall - 3 * 36e5);
  expect(plus3.fields(wall - 3 * 36e5)).toEqual([-100, 5, 15, 12, 30, 15, 500]);
  expect(plus3.fields(new Date(0).setUTCFullYear(0, 11, 31) + 22 * 36e5)).toEqual([1, 0, 1, 1, 0, 0, 0]);
  expect(plus3.fields(Number.NaN)[0]).toBeNaN();
  expect(plus3.instant([Number.NaN])).toBeNaN();
});

test('a zone that changes inside a UTC hour answers both sides of it, whichever is asked first', () => {
  // Lord Howe goes from +10:30 to +11 at 15:30 UTC, St John's from -3:30 to -2:30 at 05:30 UTC.
  const cases = [
    [
      'Australia/Lord_Howe',
      Date.UTC(2026, 9, 3, 15, 30),
      [2026, 9, 4, 1, 59, 59, 999],
      [2026, 9, 4, 2, 30, 0, 0],
    ],
    [
      'Australia/Lord_Howe',
      Date.UTC(2027, 9, 2, 15, 30),
      [2027, 9, 3, 1, 59, 59, 999],
      [2027, 9, 3, 2, 30, 0, 0],
    ],
    ['America/St_Johns', Date.UTC(2026, 2, 8, 5, 30), [2026, 2, 8, 1, 59, 59, 999], [2026, 2, 8, 3, 0, 0, 0]],
    [
      'America/St_Johns',
      Date.UTC(2027, 2, 14, 5, 30),
      [2027, 2, 14, 1, 59, 59, 999],
      [2027, 2, 14, 3, 0, 0, 0],
    ],
  ] as const;
  cases.forEach(([zone, change, before, after], i) => {
    const c = calendar(zone);
    const asked: [number, readonly number[]][] = [
      [change - 1, before],
      [change, after],
    ];
    for (const [t, fields] of i % 2 ? asked.toReversed() : asked)
      expect(c.fields(t), `${zone} ${t}`).toEqual(fields);
    expect(c.instant(after)).toBe(change);
    expect(c.instant(before)).toBe(change - 1);
  });
});

test('a named zone asks Intl at most twice per UTC hour of ordinary rows; UTC and the system zone never', () => {
  const spy = vi.spyOn(Intl.DateTimeFormat.prototype, 'formatToParts');
  onTestFinished(() => spy.mockRestore());
  const from = Date.UTC(2026, 5, 1);
  const rows = Array.from({ length: 200_000 }, (_, i) => from + i * 18_000);
  const hours = Math.floor(rows.at(-1)! / 36e5) - Math.floor(from / 36e5) + 1;
  const madrid = calendar('Europe/Madrid');
  const walls = rows.map(t => madrid.fields(t));
  expect(spy.mock.calls.length).toBeGreaterThan(0);
  expect(spy.mock.calls.length).toBeLessThanOrEqual(2 * hours);
  spy.mockClear();
  const lisbon = calendar('Europe/Lisbon');
  for (const w of walls) lisbon.instant(w);
  // An instant reads the offsets a day either side of its wall time as well.
  expect(spy.mock.calls.length).toBeLessThanOrEqual(2 * (hours + 48));
  spy.mockClear();
  for (const c of [calendar(true), calendar('UTC'), calendar(false)])
    for (const t of rows.slice(0, 1000)) c.instant(c.fields(t));
  expect(spy).not.toHaveBeenCalled();
});

test('time({ timeZone }) puts ticks on the midnights, month starts and hours of the zone across its clock changes', () => {
  const berlin = calendar('Europe/Berlin');
  const axis = (unit?: 'month' | 'hour') =>
    time({ label: '', timeZone: 'Europe/Berlin', ...(unit && { unit }) });
  const ticks = (a: ReturnType<typeof axis>, domain: [number, number], locale?: string) =>
    a.scale!(a, () => domain, undefined, undefined, locale).ticks;
  const days = ticks(axis(), [Date.UTC(2026, 2, 26, 12), Date.UTC(2026, 3, 1, 12)]);
  expect(days.map(t => t.label)).toEqual(['Mar 27', 'Mar 28', 'Mar 29', 'Mar 30', 'Mar 31', 'Apr 1']);
  expect(days.map(t => t.value)).toEqual([27, 28, 29, 30, 31, 32].map(d => berlin.instant([2026, 2, d])));
  const months = ticks(axis('month'), [Date.UTC(2026, 0, 15), Date.UTC(2026, 10, 15)]);
  expect(months.map(t => t.value)).toEqual(
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(m => berlin.instant([2026, m, 1])),
  );
  const back = ticks(axis('hour'), [Date.UTC(2026, 9, 24, 23, 10), Date.UTC(2026, 9, 25, 2, 50)]);
  expect(back.map(t => [t.label, t.value])).toEqual([
    ['02:00', Date.UTC(2026, 9, 25, 0)],
    ['02:00', Date.UTC(2026, 9, 25, 1)],
    ['03:00', Date.UTC(2026, 9, 25, 2)],
  ]);
  const forward = ticks(axis('hour'), [Date.UTC(2026, 2, 29, 0, 10), Date.UTC(2026, 2, 29, 2, 50)]);
  expect(forward.map(t => [t.label, t.value])).toEqual([
    ['03:00', Date.UTC(2026, 2, 29, 1)],
    ['04:00', Date.UTC(2026, 2, 29, 2)],
  ]);
  // Santiago's clocks skip midnight on 2026-09-06: that day starts at 01:00 and the next at midnight again.
  const santiago = calendar('America/Santiago');
  const skipped = time({ label: '', timeZone: 'America/Santiago', unit: 'day' });
  const around = ticks(skipped, [santiago.instant([2026, 8, 4, 12]), santiago.instant([2026, 8, 8, 12])]);
  expect(around.map(t => t.label)).toEqual(['Sep 5', 'Sep 6', 'Sep 7', 'Sep 8']);
  expect(around.map(t => santiago.fields(t.value)[3])).toEqual([0, 1, 0, 0]);
});

test('time({ timeZone }) writes its labels in the zone, with and without a locale', () => {
  const tokyo = time({ label: '', timeZone: 'Asia/Tokyo' });
  const evening: [number, number] = [Date.UTC(2026, 0, 1, 12), Date.UTC(2026, 0, 1, 18)];
  const labels = (a: typeof tokyo, domain: [number, number], locale?: string) =>
    a.scale!(a, () => domain, undefined, undefined, locale).ticks.map(t => t.label);
  expect(labels(tokyo, evening)).toEqual(['21:00', '22:00', '23:00', 'Jan 2', '01:00', '02:00', '03:00']);
  expect(labels(tokyo, evening, 'en-US')).toEqual(expect.arrayContaining(['9:00 PM', 'Jan 2', '3:00 AM']));
  // The era goes by the zone's year: 1 CE starts there three hours before it does in UTC.
  const plus3 = calendar('Etc/GMT-3');
  const years = time({ label: '', timeZone: 'Etc/GMT-3', unit: 'year' });
  const around = (y: number): [number, number] => [
    plus3.instant([y, 0, 1]) - 864e5,
    plus3.instant([y, 0, 1]) + 864e5,
  ];
  expect(labels(years, around(1), 'en-US')).toEqual(['1']);
  expect(labels(years, around(0), 'en-US')).toEqual(['1 BC']);
  expect(labels(years, around(1))).toEqual(['1']);
});

test("time() with utc true is timeZone 'UTC', and with utc false the system's zone, tick for tick", () => {
  const domains: [number, number][] = [
    [Date.UTC(2024, 10, 3, 5, 10), Date.UTC(2024, 10, 3, 6, 40)],
    [Date.UTC(2024, 10, 1), Date.UTC(2024, 10, 8)],
    [Date.UTC(2024, 0, 15), Date.UTC(2024, 11, 15)],
    [Date.UTC(1990, 0, 1), Date.UTC(2030, 0, 1)],
  ];
  const ticks = (a: ReturnType<typeof time>, domain: [number, number], locale?: string) =>
    a.scale!(a, () => domain, undefined, undefined, locale).ticks;
  for (const domain of domains)
    for (const locale of [undefined, 'en-US']) {
      expect(ticks(time({ label: '', timeZone: 'UTC' }), domain, locale)).toEqual(
        ticks(time({ label: '' }), domain, locale),
      );
      // The test browser runs in America/New_York (vitest.config.ts).
      expect(ticks(time({ label: '', timeZone: 'America/New_York' }), domain, locale)).toEqual(
        ticks(time({ label: '', utc: false }), domain, locale),
      );
    }
});

test('time() throws for utc with timeZone, and for a zone the browser does not know', () => {
  for (const utc of [true, false])
    expect(() => time({ label: '', utc, timeZone: 'Europe/Paris' })).toThrow(
      'time(): utc and timeZone do not go together',
    );
  for (const timeZone of ['Mars/Base', '', 'Europe/Pariss', 5, null])
    expect(() => time({ label: '', timeZone: timeZone as string })).toThrow(
      `time(): timeZone ${JSON.stringify(timeZone)} is not a time zone`,
    );
  expect(time({ label: '', utc: undefined, timeZone: 'europe/paris' }).timeZone).toBe('Europe/Paris');
  expect(time({ label: '' })).not.toHaveProperty('timeZone');
});

const dayTicks = (from: string, to: string, length: number, utc = true) => {
  const axis = time({ label: '', utc });
  return axis.scale!(axis, () => [Date.parse(`${from}T00:00Z`), Date.parse(`${to}T00:00Z`)], {
    length,
    horizontal: true,
  });
};
const gaps = (ticks: { value: number }[]) =>
  ticks.slice(1).map((t, i) => Math.round((t.value - ticks[i]!.value) / 864e5));

test('weekly ticks fall every 7 days on Mondays, across month starts, with no label pair overlapping', () => {
  for (const [from, to, length] of [
    ['2026-06-23', '2026-08-03', 530],
    ['2026-05-01', '2026-06-10', 530],
    ['2026-01-20', '2026-03-08', 600],
  ] as const) {
    const { lo, hi, ticks } = dayTicks(from, to, length);
    expect(ticks.length, from).toBeGreaterThan(3);
    expect(new Set(gaps(ticks)), from).toEqual(new Set([7]));
    for (const t of ticks) expect(new Date(t.value).getUTCDay(), t.label).toBe(1);
    const px = length / (hi - lo);
    for (let i = 1; i < ticks.length; i++) {
      const width = Math.max(ticks[i]!.label.length, ticks[i - 1]!.label.length) * 7;
      expect((ticks[i]!.value - ticks[i - 1]!.value) * px, ticks[i]!.label).toBeGreaterThanOrEqual(width);
    }
  }
});

test('local weekly ticks fall on local Mondays at midnight across a clock change', () => {
  const { ticks } = dayTicks('2026-02-20', '2026-03-31', 530, false);
  expect(ticks.length).toBeGreaterThan(3);
  for (const t of ticks) {
    const d = new Date(t.value);
    expect([d.getDay(), d.getHours(), d.getMinutes()], t.label).toEqual([1, 0, 0]);
  }
});

test("2-day ticks stay on odd days and drop a month's last day, a day before the next month's first", () => {
  const { ticks } = dayTicks('2026-07-21', '2026-08-05', 530);
  expect(ticks.map(t => t.label)).toEqual([
    'Jul 21',
    'Jul 23',
    'Jul 25',
    'Jul 27',
    'Jul 29',
    'Aug 1',
    'Aug 3',
    'Aug 5',
  ]);
  expect(gaps(ticks)).not.toContain(1);
});

test('every 20- to 60-day window ticks every Monday or every month start, with no shorter gap', () => {
  const start = Date.UTC(2026, 4, 1);
  for (let s = 0; s + 20 <= 180; s++) {
    for (let len = 20; len <= 60 && s + len <= 180; len++) {
      const [from, to] = [s, s + len].map(d => new Date(start + d * 864e5).toISOString().slice(0, 10));
      const { ticks } = dayTicks(from!, to!, 530);
      const where = `${from}..${to}`;
      expect(ticks.length, where).toBeGreaterThan(0);
      if (len <= 56) {
        expect(ticks.length, where).toBeGreaterThan(1);
        expect(new Set(gaps(ticks)), where).toEqual(new Set([7]));
        for (const t of ticks) expect(new Date(t.value).getUTCDay(), where).toBe(1);
      } else {
        for (const t of ticks) expect(new Date(t.value).getUTCDate(), where).toBe(1);
        const months = ticks.map(t => new Date(t.value).getUTCMonth());
        expect(months, where).toEqual(months.map((_, i) => months[0]! + i));
      }
    }
  }
});

test('a step puts ticks on its multiples, rounds a nice domain to them and thins to every k-th', () => {
  expect(scale([0, 10], [0, 1], undefined, { step: 2.5 }).ticks).toEqual([0, 2.5, 5, 7.5, 10]);
  expect(scale('nice', [3, 9], undefined, { step: 2.5 })).toEqual({
    lo: 2.5,
    hi: 10,
    ticks: [2.5, 5, 7.5, 10],
  });
  expect(scale([0, 1], [0, 1], undefined, { step: 0.1 }).ticks).toEqual([
    0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1,
  ]);
  expect(scale([0, 0.3], [0, 1], undefined, { step: 0.1 }).ticks).toEqual([0, 0.1, 0.2, 0.3]);
  expect(scale([2.1, 3], [0, 1], undefined, { step: 0.3 }).ticks).toEqual([2.1, 2.4, 2.7, 3]);
  expect(scale('nice', [0.3, 0.6], undefined, { step: 0.1 })).toEqual({
    lo: 0.3,
    hi: 0.6,
    ticks: [0.3, 0.4, 0.5, 0.6],
  });
  expect(scale('nice', [0.07, 0.09], undefined, { step: 0.01 })).toEqual({
    lo: 0.07,
    hi: 0.09,
    ticks: [0.07, 0.08, 0.09],
  });
  expect(scale('nice', [0.01, 0.07], undefined, { step: 0.01 })).toMatchObject({ lo: 0.01, hi: 0.07 });
  const wide = scale('nice', [1e15 + 0.75, 1e15 + 4.25], undefined, { step: 1 });
  expect(wide).toMatchObject({ lo: 1e15, hi: 1e15 + 5 });
  expect(wide.lo).toBeLessThanOrEqual(1e15 + 0.75);
  expect(wide.hi).toBeGreaterThanOrEqual(1e15 + 4.25);
  for (const [a, b, step] of [
    [1e15 - 0.5, 1e15 + 0.75, 0.3],
    [1e15 + 0.25, 1e15 + 2.5, 0.7],
    [-1e15 - 0.75, -1e15 + 0.5, 0.3],
    [3e15 + 0.5, 3e15 + 3, 1],
  ] as const) {
    const { lo, hi } = scale('nice', [a, b], undefined, { step });
    expect(lo).toBeLessThanOrEqual(a);
    expect(hi).toBeGreaterThanOrEqual(b);
    expect(a - lo).toBeLessThan(step);
    expect(hi - b).toBeLessThan(step);
  }
  expect(scale([1e15 + 1, 1e15 + 4], [0, 1], undefined, { step: 1 })).toEqual({
    lo: 1e15 + 1,
    hi: 1e15 + 4,
    ticks: [1e15 + 1, 1e15 + 2, 1e15 + 3, 1e15 + 4],
  });
  for (const step of [0, -2, NaN, Infinity]) {
    expect(scale('nice', [3, 97], { length: 300, horizontal: true }, { step })).toEqual(
      scale('nice', [3, 97], { length: 300, horizontal: true }),
    );
  }

  const el = host();
  plot(el, {
    ...frame,
    width: 150,
    x: { domain: [0, 10], label: '', step: 2.5 },
    y: { domain: [0, 1], label: '', scale: () => ({ lo: 0, hi: 1, ticks: [] }) },
    marks: [],
  });
  expect(['0', '2.5', '5', '7.5', '10'].map(s => !!textOf(el, s))).toEqual([true, false, true, false, true]);
});

test('a format labels the ticks, and the left margin is sized from what it gives', () => {
  const el = host();
  let chart!: Internals;
  const options = {
    ...frame,
    width: 400,
    height: 300,
    margin: undefined,
    y: { domain: [0, 100], label: '' },
    marks: [],
    use: [(c: Internals) => ((chart = c), { destroy() {} })],
  } satisfies Options;
  plot(host(), options);
  const plain = chart.margin().left;
  plot(el, { ...options, y: { ...options.y, format: v => v.toFixed(1) + '%' } });
  expect(textOf(el, '50.0%')).toBeDefined();
  expect(textOf(el, '50')).toBeUndefined();
  expect(plain).toBe(14 + 3 * 7);
  expect(chart.margin().left).toBe(14 + 6 * 7);
});

test('time ticks every so many of a unit fall on its boundaries and take the format', () => {
  const quarters = time({ label: '', every: 3, unit: 'month' });
  const two = quarters.scale!(quarters, () => [Date.UTC(2026, 0, 1), Date.UTC(2028, 0, 1)]);
  expect(two.ticks.map(t => t.value)).toEqual(
    [0, 3, 6, 9, 12, 15, 18, 21, 24].map(m => Date.UTC(2026, m, 1)),
  );
  expect(two.ticks.map(t => t.label).slice(0, 5)).toEqual(['2026', 'Apr', 'Jul', 'Oct', '2027']);

  const iso = (v: number) => new Date(v).toISOString().slice(0, 7);
  const named = time({ label: '', every: 3, unit: 'month', format: iso });
  const labels = named.scale!(named, () => [Date.UTC(2026, 0, 1), Date.UTC(2026, 6, 1)]).ticks.map(
    t => t.label,
  );
  expect(labels).toEqual(['2026-01', '2026-04', '2026-07']);

  // Counted from the start of each year, so a pan does not move them.
  const fives = time({ label: '', every: 5, unit: 'month' });
  const from = (lo: number) =>
    fives.scale!(fives, () => [lo, Date.UTC(2027, 11, 31)]).ticks.map(t => iso(t.value));
  expect(from(Date.UTC(2026, 0, 1)).slice(3)).toEqual(['2027-01', '2027-06', '2027-11']);
  expect(from(Date.UTC(2027, 0, 1))).toEqual(['2027-01', '2027-06', '2027-11']);

  const lo = Date.UTC(2026, 0, 1);
  const cases = [
    ['year', Date.UTC(2031, 0, 1), 6],
    ['month', Date.UTC(2027, 0, 1), 13],
    ['day', lo + 10 * 864e5, 11],
    ['hour', lo + 10 * 36e5, 11],
    ['minute', lo + 10 * 6e4, 11],
    ['second', lo + 10 * 1e3, 11],
  ] as const;
  for (const [unit, hi, count] of cases) {
    const axis = time({ label: '', unit });
    const { ticks } = axis.scale!(axis, () => [lo, hi]);
    expect(
      ticks.map(t => t.value),
      unit,
    ).toEqual(
      ticks.map((_, i) =>
        unit === 'year'
          ? Date.UTC(2026 + i, 0, 1)
          : unit === 'month'
            ? Date.UTC(2026, i, 1)
            : lo + ((hi - lo) / 10) * i,
      ),
    );
    expect(ticks, unit).toHaveLength(count);
  }
});

test('with a window, stepped ticks are the multiples of the step inside it', () => {
  const el = host();
  plot(el, {
    ...frame,
    height: 300,
    x: { domain: [0, 10], label: '', scale: () => ({ lo: 0, hi: 10, ticks: [] }) },
    y: { domain: [0, 100], label: '', step: 7 },
    view: { y: [20, 50] },
    marks: [],
  });
  expect(['14', '21', '28', '35', '42', '49', '56'].map(s => !!textOf(el, s))).toEqual([
    false,
    true,
    true,
    true,
    true,
    true,
    false,
  ]);
});

test('a pan keeps the same stepped ticks where the windows overlap', () => {
  const room = { length: 80, horizontal: false };
  expect(scale([20, 50], [0, 1], room, { step: 7 }).ticks).toEqual([28, 42]);
  expect(scale([21.5, 51.5], [0, 1], room, { step: 7 }).ticks).toEqual([28, 42]);

  const days = time({ label: '', every: 1, unit: 'day' });
  const shown = (from: number) =>
    days.scale!(days, () => [Date.UTC(2026, 0, from), Date.UTC(2026, 0, from + 10)], {
      length: 400,
      horizontal: true,
    }).ticks.map(t => new Date(t.value).getUTCDate());
  expect(shown(2)).toEqual([3, 5, 7, 9, 11]);
  expect(shown(3)).toEqual([3, 5, 7, 9, 11, 13]);
});

test('time steps of days of a week or more still start each month on its first', () => {
  const dates = (every: number, hi: number) => {
    const axis = time({ label: '', every, unit: 'day' });
    return axis.scale!(axis, () => [Date.UTC(2026, 0, 1), hi]).ticks.map(t =>
      new Date(t.value).toISOString().slice(5, 10),
    );
  };
  expect(dates(7, Date.UTC(2026, 1, 1))).toEqual(['01-01', '01-08', '01-15', '01-22', '02-01']);
  const firsts = Array.from({ length: 12 }, (_, m) => `${String(m + 1).padStart(2, '0')}-01`);
  expect(dates(40, Date.UTC(2026, 11, 31))).toEqual(firsts);
  expect(dates(30, Date.UTC(2026, 11, 31))).toEqual(firsts);
  expect(dates(365, Date.UTC(2026, 3, 1))).toEqual(['01-01', '02-01', '03-01', '04-01']);
});

test('thinned time ticks keep at least the thinning step apart where the step restarts', () => {
  const gaps = (unit: 'month' | 'day' | 'hour' | 'minute', lo: number, hi: number, length: number) => {
    const axis = time({ label: '', every: 1, unit });
    const ticks = axis.scale!(axis, () => [lo, hi], { length, horizontal: true }).ticks.map(t => t.value);
    return ticks.slice(1).map((t, i) => t - ticks[i]!);
  };
  const H = 36e5;
  const D = 24 * H;
  expect(Math.min(...gaps('day', Date.UTC(2026, 0, 1), Date.UTC(2026, 2, 1), 600))).toBe(6 * D);
  expect(Math.min(...gaps('hour', Date.UTC(2026, 0, 1), Date.UTC(2026, 0, 3), 600))).toBe(5 * H);
  expect(Math.min(...gaps('minute', Date.UTC(2026, 0, 1), Date.UTC(2026, 0, 1, 2), 1000))).toBe(7 * 6e4);
  expect(Math.min(...gaps('month', Date.UTC(2026, 0, 1), Date.UTC(2029, 0, 1), 400))).toBeGreaterThanOrEqual(
    5 * 28 * D,
  );

  const cases = [
    ['day', 3, Date.UTC(2026, 0, 1), Date.UTC(2026, 3, 1), 870, D, 2],
    ['day', 3, Date.UTC(2026, 0, 1), Date.UTC(2026, 11, 31), 700, D, 10],
    ['hour', 7, Date.UTC(2026, 0, 1), Date.UTC(2026, 0, 4), 400, H, 2],
    ['hour', 7, Date.UTC(2026, 0, 1), Date.UTC(2026, 0, 11), 640, H, 4],
  ] as const;
  for (const [unit, every, lo, hi, length, ms, k] of cases) {
    const axis = time({ label: '', every, unit });
    const all = axis.scale!(axis, () => [lo, hi]).ticks;
    const widest = Math.max(...all.map(t => t.label.length));
    expect(Math.ceil(all.length / k) * (widest * 7 + 16) <= length, `${every} ${unit}`).toBe(true);
    expect(Math.ceil(all.length / (k - 1)) * (widest * 7 + 16) > length, `${every} ${unit}`).toBe(true);
    const ticks = axis.scale!(axis, () => [lo, hi], { length, horizontal: true }).ticks.map(t => t.value);
    expect(ticks.length, `${every} ${unit}`).toBeGreaterThan(1);
    expect(
      Math.min(...ticks.slice(1).map((t, i) => t - ticks[i]!)),
      `${every} ${unit}`,
    ).toBeGreaterThanOrEqual(k * every * ms);
  }
});

test('thinned time ticks over long domains keep some ticks, at least the thinning step apart and still under a pan', () => {
  const H = 36e5;
  const D = 24 * H;
  const cases = [
    ['day', Date.UTC(2024, 0, 1), Date.UTC(2026, 0, 1), 500, D],
    ['hour', Date.UTC(2026, 0, 1), Date.UTC(2026, 0, 31), 600, H],
    ['minute', Date.UTC(2026, 0, 1), Date.UTC(2026, 0, 1, 12), 600, 6e4],
    ['month', Date.UTC(2014, 0, 1), Date.UTC(2026, 0, 1), 600, 28 * D],
  ] as const;
  for (const [unit, lo, hi, length, shortest] of cases) {
    const axis = time({ label: '', every: 1, unit });
    const shown = (shift: number) =>
      axis.scale!(axis, () => [lo + shift, hi + shift], { length, horizontal: true }).ticks.map(t => t.value);
    const all = axis.scale!(axis, () => [lo, hi]).ticks;
    const widest = Math.max(...all.map(t => t.label.length));
    let k = 1;
    while (Math.ceil(all.length / k) * (widest * 7 + 16) > length) k++;
    const ticks = shown(0);
    expect(ticks.length, unit).toBeGreaterThan(1);
    expect(Math.min(...ticks.slice(1).map((t, i) => t - ticks[i]!)), unit).toBeGreaterThanOrEqual(
      k * shortest,
    );
    const later = shown((hi - lo) / 4);
    const overlap = (ts: number[]) => ts.filter(t => t >= lo + (hi - lo) / 4 && t <= hi);
    expect(overlap(later), unit).toEqual(overlap(ticks));
  }
});

test('an update with a new axis of the same step and format, or a new equal time axis, prepares and paints nothing', () => {
  let prepares = 0;
  let paints = 0;
  const mark: Mark = {
    type: 'counted',
    color: RED,
    options: {},
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare: () => (prepares++, { paint: () => paints++ }),
  };
  const format = (v: number) => v + '%';
  const y = () => ({ domain: [0, 1], label: '', step: 0.25, format }) satisfies Axis;
  const x = () => time({ label: '', domain: [0, 1e10], every: 3, unit: 'month' });
  const chart = plot(host(), { ...frame, x: x(), y: y(), marks: [mark] });
  [prepares, paints] = [0, 0];
  chart.update({ x: x(), y: y() });
  expect([prepares, paints]).toEqual([0, 0]);
  chart.update({ y: { ...y(), step: 0.5 } });
  expect(paints).toBe(1);
  chart.update({ y: { ...y(), step: 0.5, format: v => v + '%' } });
  expect(paints).toBe(2);
  chart.update({ x: time({ label: '', domain: [0, 1e10], every: 2, unit: 'month' }) });
  expect(paints).toBe(3);
});

test('a band axis labels each category at its index and bars sit on them', () => {
  const el = host();
  plot(el, {
    ...frame,
    x: band({ label: '', categories: ['a', 'b', 'c'] }),
    marks: [bar({ x1: [0.6], x2: [1.4], y1: [0], y2: [0.5], color: RED })],
  });
  const label = (s: string) => [...el.querySelectorAll('div')].find(e => e.textContent === s)!.style.left;
  expect([label('a'), label('b'), label('c')].map(parseFloat).map(Math.round)).toEqual([17, 50, 83]);
  expect(pixel(el, 50, 75)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 30, 75)[3]).toBe(0);
});

test('update with an equal axis keeps the geometry and a changed one redraws', () => {
  let prepares = 0;
  const mark: Mark = {
    type: 'counted',
    color: RED,
    options: {},
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare: () => (prepares++, { paint() {} }),
  };
  const categories = ['a', 'b'];
  const chart = plot(host(), { ...frame, x: band({ label: '', categories }), marks: [mark] });
  chart.update({ x: band({ label: 'renamed', categories }) });
  expect(prepares).toBe(1);
  chart.update({ x: band({ label: '', categories: ['a', 'b', 'c'] }) });
  expect(prepares).toBe(2);
});

test('a bar too narrow for a pixel is drawn the same in either order, and one of no width is not', () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: [bar({ x1: [3.11, 7.12, 5], x2: [3.12, 7.11, 5], y1: [0, 0, 0], y2: [1, 1, 1], color: RED })],
    use: [tooltip({ mode: 'nearest', text: () => 'bar' })],
  });
  expect(pixel(el, 31, 55)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 71, 55)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 50, 55)[3]).toBe(0);
  expect(hover(el, 50, 55).innerText).not.toContain('bar');
});

test('the part of a bar outside the plot area is not offered by the nearest tooltip', () => {
  const el = host();
  plot(el, {
    ...frame,
    margin: { top: 0, right: 0, bottom: 0, left: 20 },
    marks: [bar({ x1: [-2], x2: [5], y1: [0], y2: [1], color: RED, label: 'bar' })],
    use: [tooltip({ mode: 'nearest', text: label => label })],
  });
  expect(hover(el, 40, 55).innerText).toContain('bar');
  expect(hover(el, 10, 55).innerText).not.toContain('bar');
});

test('a step line starts at the value it holds, not at the lowest of its first pixel column', () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: [line({ x: [5, 5.001, 10], y: [0.15, 0.75, 0.75], curve: 'step', color: RED, width: 4 })],
  });
  expect(pixel(el, 80, 25)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 50, 65)).toEqual([255, 0, 0, 255]);
});

test('where two bars overlap the pointer gets the one drawn on top, also while one is focused', () => {
  const el = host();
  plot(el, {
    ...frame,
    dim: 0.3,
    marks: [
      bar({ x1: [2], x2: [6], y1: [0], y2: [0.8], color: RED, label: 'under' }),
      bar({ x1: [4], x2: [8], y1: [0], y2: [0.8], color: '#0000ff', label: 'over' }),
    ],
    use: [tooltip({ mode: 'nearest', text: label => label })],
  });
  expect(hover(el, 50, 75).innerText).toContain('over');
  hover(el, 90, 75);
  expect(hover(el, 30, 75).innerText).toContain('under');
  expect(hover(el, 50, 75).innerText).toContain('under');
});

test('a custom scale reads its axis and is resolved again when the axis label changes', () => {
  const el = host();
  const scale: Axis['scale'] = axis => ({
    lo: 0,
    hi: 1,
    ticks: [{ value: 0.5, label: `tick of ${axis.label}` }],
  });
  const x = (label: string): Axis => ({ domain: [0, 1], label, scale });
  const chart = plot(el, { ...frame, x: x('one'), marks: [] });
  expect(el.innerText).toContain('tick of one');
  chart.update({ x: x('two') });
  expect(el.innerText).toContain('tick of two');
});

const plain = (o: Record<string, ArrayLike<number>>) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.from(v)]));

test('bin counts values into equal bins, the largest value included', () => {
  expect(plain(bin([0, 1, 2, 3, 4, 5, 6, 7, 8, 10], 2))).toEqual({
    x1: [0, 5],
    x2: [5, 10],
    y1: [0, 0],
    y2: [5, 5],
  });
  expect([...bin([1, 2, 3, 4, 5, 6, 7, 8]).y2]).toEqual([2, 2, 2, 2]);
  expect([...bin([0, 1, 2, 3, 10], 2.4).y2]).toEqual([4, 1]);
  expect([...bin([0, 1, 2, 3, 10], 0).y2]).toEqual([5]);
});

test('bin ignores NaN and infinite values, and copes with a constant or a huge extent', () => {
  expect([...bin([0, 1, NaN, Infinity, -Infinity]).y2]).toEqual([1, 1]);
  expect(plain(bin([3, 3, 3], 2))).toEqual({ x1: [1.5, 3], x2: [3, 4.5], y1: [0, 0], y2: [0, 3] });
  expect([...bin([-1e308, 0, 1e308], 2).y2]).toEqual([1, 2]);
  expect([...bin([-Infinity, 0, 1, Infinity], [-Infinity, 0, Infinity]).y2]).toEqual([0, 2]);
  expect([...bin([0, 1, 2], Infinity).y2]).toEqual([3]);
  for (const v of [Number.MAX_VALUE, -Number.MAX_VALUE]) {
    const top = bin([v], 2);
    expect(Array.from(top.x1).concat(top.x2[1]!).every(Number.isFinite)).toBe(true);
    expect(top.y2[0]! + top.y2[1]!).toBe(1);
  }
  const huge = bin([1e16, 1e16], 2);
  expect(huge.x2[0]).toBeGreaterThan(huge.x1[0]!);
  expect([...huge.y2]).toEqual([0, 2]);
});

test('bin with edges puts a value on an edge in the bin above and drops what is outside', () => {
  expect(plain(bin([0, 0.5, 1, 5, 10, 11, -1, NaN], [0, 1, 10]))).toEqual({
    x1: [0, 1],
    x2: [1, 10],
    y1: [0, 0],
    y2: [2, 3],
  });
});

test('stack layers series row by row, negatives downwards', () => {
  expect(
    stack([
      [1, -1, 2],
      [3, -2, NaN],
      [1, 1, 1],
    ]).map(plain),
  ).toEqual([
    { y1: [0, 0, 0], y2: [1, -1, 2] },
    { y1: [1, -1, 2], y2: [4, -3, 2] },
    { y1: [4, 0, 2], y2: [5, 1, 3] },
  ]);
});

test('cumulate adds up in array order, NaN and missing as zero, and fills out when it is long enough', () => {
  expect(Array.from(cumulate([1, 2, Number.NaN, -4, 5]))).toEqual([1, 3, 3, -1, 4]);
  expect(Array.from(cumulate([1, null, undefined, 2] as unknown as number[]))).toEqual([1, 1, 1, 3]);
  expect(cumulate([])).toEqual(new Float64Array(0));
  const out = new Float64Array([9, 9, 9, 9]);
  expect(cumulate([1, 2, 3], out)).toBe(out);
  expect(Array.from(out)).toEqual([1, 3, 6, 9]);
  const short = new Float64Array(2);
  const grown = cumulate([1, 2, 3], short);
  expect(grown).not.toBe(short);
  expect(Array.from(grown)).toEqual([1, 3, 6]);
});

test('cumulate over a million values', () => {
  const values = Float64Array.from({ length: 1_000_000 }, (_, i) => i % 7);
  const out = new Float64Array(values.length);
  cumulate(values, out);
  const start = performance.now();
  cumulate(values, out);
  console.info(`cumulate over 1,000,000 values: ${(performance.now() - start).toFixed(2)} ms`);
  expect(out.at(-1)).toBe(2_999_997);
});

test('a histogram is the bins handed to the bar mark', () => {
  const el = host();
  plot(el, {
    ...frame,
    y: { domain: [0, 4], label: '' },
    marks: [bar({ ...bin([1, 1, 1, 1, 9], [0, 5, 10]), color: RED })],
  });
  expect(pixel(el, 25, 15)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 75, 85)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 75, 65)[3]).toBe(0);
});

const RED_PIXEL = [255, 0, 0, 255];
const fakeClock = () =>
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });

const CURVES = ['linear', 'step', 'smooth'] as const;
const GAP_X = [0, 2, 4, 5, 6, 8, 10];
const clear = { ...frame, x: bare([0, 10]), y: bare([0, 1]) };
const gapped = (v: number, missing = NaN) => [v, v, v, missing, v, v, v];

test('a value that is not finite leaves a gap in a line, whatever its curve', () => {
  for (const curve of CURVES) {
    for (const missing of [NaN, Infinity, -Infinity]) {
      const el = host();
      plot(el, {
        ...clear,
        marks: [line({ x: GAP_X, y: gapped(0.5, missing), curve, color: RED, width: 4 })],
      });
      expect(pixel(el, 20, 50), curve).toEqual(RED_PIXEL);
      expect(pixel(el, 80, 50), curve).toEqual(RED_PIXEL);
      expect(pixel(el, 50, 50)[3], `${curve} ${missing}`).toBe(0);
    }

    const ends = host();
    plot(ends, {
      ...clear,
      marks: [line({ x: [0, 2, 8, 10], y: [NaN, 0.5, 0.5, NaN], curve, color: RED, width: 4 })],
    });
    expect(pixel(ends, 50, 50), curve).toEqual(RED_PIXEL);

    const lone = host();
    plot(lone, {
      ...clear,
      marks: [line({ x: [0, 2, 5, 8, 10], y: [0.5, NaN, 0.5, NaN, 0.5], curve, color: RED, width: 4 })],
    });
    for (const at of [1, 30, 50, 70, 99]) expect(pixel(lone, at, 50)[3], `${curve} ${at}`).toBe(0);
  }
});

test('a smooth line curves each run between gaps on its own', () => {
  const el = host();
  plot(el, {
    ...clear,
    width: 400,
    marks: [line({ x: GAP_X, y: [0, 1, 0, NaN, 0, 1, 0], curve: 'smooth', color: RED, width: 4 })],
  });
  for (const at of [40, 120, 280, 360]) {
    expect(pixel(el, at, 50), `straight at ${at}`).toEqual([0, 0, 0, 0]);
    expect(pixel(el, at, 38), `curved at ${at}`).toEqual(RED_PIXEL);
  }
  expect(pixel(el, 200, 99)[3]).toBe(0);

  const dense = host();
  plot(dense, {
    ...clear,
    width: 400,
    marks: [
      line({
        x: [0, 0.01, 1, 2, 4, 6, 8],
        y: [0, 1, 0, NaN, 0, 1, 0],
        curve: 'smooth',
        color: RED,
        width: 4,
      }),
    ],
  });
  expect(pixel(dense, 200, 50), 'straight after a run sharing a pixel').toEqual([0, 0, 0, 0]);
  expect(pixel(dense, 200, 38), 'curved after a run sharing a pixel').toEqual(RED_PIXEL);
});

const inked = (el: HTMLElement, from: number, to: number, y = 50) =>
  Array.from({ length: to - from }, (_, i) => pixel(el, from + i, y)[3]! > 0);
const dashed = (o: Partial<Parameters<typeof line>[0]>, more: Partial<Options> = {}) => {
  const el = host();
  plot(el, {
    ...clear,
    ...more,
    marks: [line({ x: [0, 5, 10], y: [0.5, 0.5, 0.5], color: RED, width: 2, ...o })],
  });
  return el;
};

test('dash leaves gaps along a straight, a step and a smooth line, at dpr 1 and 2', () => {
  const was = devicePixelRatio;
  try {
    for (const dpr of [1, 2]) {
      Object.defineProperty(window, 'devicePixelRatio', { value: dpr, configurable: true });
      for (const curve of CURVES) {
        // [4, 4] at width 2: a dash inks 8k - 1 to 8k + 5 with its round caps, leaving 8k + 5 to 8k + 7.
        const el = dashed({ curve, dash: [4, 4] });
        const at = `${curve} at dpr ${dpr}`;
        expect([pixel(el, 2, 50), pixel(el, 10, 50), pixel(el, 42, 50)], at).toEqual([
          RED_PIXEL,
          RED_PIXEL,
          RED_PIXEL,
        ]);
        expect([pixel(el, 5, 50)[3], pixel(el, 13, 50)[3], pixel(el, 45, 50)[3]], at).toEqual([0, 0, 0]);
      }
    }
  } finally {
    Object.defineProperty(window, 'devicePixelRatio', { value: was, configurable: true });
  }
});

test('dash [0, 6] at width 3 draws round dots', () => {
  const el = dashed({ dash: [0, 6], width: 3 });
  expect([6, 12, 48].map(x => pixel(el, x, 50)[3]! > 0)).toEqual([true, true, true]);
  expect([3, 9, 45].map(x => pixel(el, x, 50)[3])).toEqual([0, 0, 0]);
});

test('without dash a line ends square at its last point, unbroken, beside a dashed one', () => {
  const el = host();
  plot(el, {
    ...clear,
    marks: [
      line({ x: [0, 10], y: [0.5, 0.5], color: RED, width: 2, dash: [4, 4] }),
      line({ x: [2, 8], y: [0.25, 0.25], color: RED, width: 4 }),
    ],
  });
  expect(inked(el, 20, 80, 75).every(Boolean)).toBe(true);
  expect([pixel(el, 19, 75)[3], pixel(el, 80, 75)[3]]).toEqual([0, 0]);
});

test('dashFrom draws solid before its x and dashed after it, in dash or else a default', () => {
  for (const dash of [[4, 4], undefined]) {
    const el = dashed({ dash, dashFrom: 5 });
    expect(inked(el, 0, 50).every(Boolean), String(dash)).toBe(true);
    expect(
      inked(el, 50, 100).some(on => !on),
      String(dash),
    ).toBe(true);
    expect(inked(el, 50, 100).some(Boolean), String(dash)).toBe(true);
  }
});

test('dashFrom dashes where x is above it, on a reversed axis too', () => {
  const el = dashed({ dashFrom: 5 }, { x: bare([10, 0]) });
  expect(inked(el, 50, 100).every(Boolean)).toBe(true);
  expect(inked(el, 0, 50).some(on => !on)).toBe(true);
  expect(inked(el, 0, 50).some(Boolean)).toBe(true);
});

test('a dashFrom far past either end of the axis draws the line all solid or all dashed', () => {
  for (const domain of [
    [0, 10],
    [10, 0],
  ] satisfies [number, number][]) {
    const more = { x: bare(domain) };
    const solid = pixels(dashed({}, more));
    const dashes = pixels(dashed({ dash: [6, 6] }, more));
    expect(solid).not.toEqual(dashes);
    for (const [dashFrom, like] of [
      [Number.MAX_VALUE, solid],
      [-Number.MAX_VALUE, dashes],
      [1e6, solid],
      [-1e6, dashes],
    ] as const)
      expect(pixels(dashed({ dashFrom }, more)), `${dashFrom} on [${domain.join(', ')}]`).toEqual(like);
  }
});

test('dashFrom holds across a gap in the data and moves with a zoom', () => {
  const el = host();
  plot(el, {
    ...clear,
    marks: [line({ x: GAP_X, y: gapped(0.5), color: RED, width: 2, dash: [4, 4], dashFrom: 3 })],
  });
  expect(inked(el, 0, 30).every(Boolean)).toBe(true);
  expect(inked(el, 30, 40).some(on => !on)).toBe(true);
  expect(inked(el, 42, 59).some(Boolean)).toBe(false);
  expect(inked(el, 60, 100).some(on => !on)).toBe(true);
  expect(inked(el, 60, 100).some(Boolean)).toBe(true);

  const zoomed = dashed({ dash: [4, 4], dashFrom: 7.5 }, { view: { x: [5, 10] } });
  expect(inked(zoomed, 0, 50).every(Boolean)).toBe(true);
  expect(inked(zoomed, 50, 100).some(on => !on)).toBe(true);
});

test.each([[], [-1, 4], [NaN, 4], [Infinity, 4], [0], [0, 0]].map(d => [`[${d.join(', ')}]`, d] as const))(
  'line({ dash: %s }) throws',
  (_, dash) => {
    expect(() => line({ x: [0], y: [0], color: RED, dash })).toThrow(
      'dash takes lengths of 0 or more, not all 0',
    );
  },
);

test.each([4, '4', 0, {}])('line({ dash: %j }), not a list, throws', dash => {
  expect(() => line({ x: [0], y: [0], color: RED, dash: dash as never })).toThrow(
    'dash takes lengths of 0 or more, not all 0',
  );
});

test.each([NaN, Infinity, -Infinity])('line({ dashFrom: %s }) throws', dashFrom => {
  expect(() => line({ x: [0], y: [0], color: RED, dashFrom })).toThrow('dashFrom takes a finite x');
});

test('the legend swatch of a dashed line is a dashed line, dotted for dots, and solid with dashFrom', () => {
  const swatch = (o: Partial<Parameters<typeof line>[0]>) => {
    const el = host();
    plot(el, {
      ...frame,
      marks: [line({ x: [0, 10], y: [0, 1], color: RED, label: 'a', ...o })],
      use: [legend()],
    });
    const s = el.querySelector<HTMLElement>('span > span')!;
    return [s.style.borderBottom, s.style.backgroundColor, getComputedStyle(s).width];
  };
  expect(swatch({ dash: [4, 4] })).toEqual(['2px dashed rgb(255, 0, 0)', '', '10px']);
  expect(swatch({ dash: [4] })).toEqual(['2px dashed rgb(255, 0, 0)', '', '10px']);
  expect(swatch({ dash: [0, 6] })).toEqual(['2px dotted rgb(255, 0, 0)', '', '10px']);
  expect(swatch({ dash: [0, 6, 0] })).toEqual(['2px dashed rgb(255, 0, 0)', '', '10px']);
  for (const o of [{}, { dashFrom: 5 }, { dash: [4, 4], dashFrom: 5 }])
    expect(swatch(o)).toEqual(['', 'rgb(255, 0, 0)', '10px']);
});

test('a value missing from an area, or from either of its bounds, leaves it empty there', () => {
  for (const curve of CURVES) {
    for (const o of [
      { y: gapped(0.5) },
      { y1: gapped(0.2), y2: gapped(0.8, 0.8) },
      { y1: gapped(0.2, 0.2), y2: gapped(0.8) },
      { y1: gapped(0.2, Number.MAX_VALUE), y2: gapped(0.8, 0.8) },
    ]) {
      const el = host();
      plot(el, { ...clear, marks: [area({ x: GAP_X, ...o, curve, color: RED })] });
      expect(pixel(el, 20, 60), curve).toEqual(RED_PIXEL);
      expect(pixel(el, 80, 60), curve).toEqual(RED_PIXEL);
      expect(pixel(el, 50, 60)[3], `${curve} ${Object.keys(o).join()}`).toBe(0);
    }
  }
});

test('a shade under a line and a blended area close one shape per run around a gap', () => {
  const shaded = host();
  plot(shaded, { ...clear, marks: [line({ x: GAP_X, y: gapped(0.8), color: RED, width: 2, fill: true })] });
  expect(pixel(shaded, 20, 60)[3]).toBeGreaterThan(0);
  expect(pixel(shaded, 80, 60)[3]).toBeGreaterThan(0);
  expect(pixel(shaded, 50, 60)[3]).toBe(0);

  const blended = host();
  plot(blended, {
    ...clear,
    marks: [area({ x: GAP_X, y: gapped(0.8), color: RED, fill: gradient(0.4, 0) })],
  });
  expect(pixel(blended, 20, 30)[3]).toBeGreaterThan(0);
  expect(pixel(blended, 80, 30)[3]).toBeGreaterThan(0);
  expect(pixel(blended, 50, 30)[3]).toBe(0);

  const missing = host();
  plot(missing, {
    ...clear,
    marks: [area({ x: [0, 10], y1: [NaN, NaN], y2: [NaN, NaN], color: RED, fill: gradient(0.4, 0) })],
  });
  expect(pixel(missing, 50, 50)[3]).toBe(0);
});

test('with more points than pixels, a pixel inside a run of missing values is empty', () => {
  const x = Float64Array.from({ length: 10_000 }, (_, i) => i / 1000);
  const y = Float64Array.from(x, v => ((v >= 4 && v < 6) || (v >= 7 && v < 8) ? NaN : 0.5));
  const el = host();
  plot(el, { ...clear, marks: [line({ x, y, color: RED, width: 4 })] });
  expect(pixel(el, 20, 50)).toEqual(RED_PIXEL);
  expect(pixel(el, 65, 50)).toEqual(RED_PIXEL);
  expect(pixel(el, 50, 50)[3]).toBe(0);
  expect(pixel(el, 75, 50)[3]).toBe(0);
});

test('a stacked layer with a missing value has no thickness there, and the layer above still sits on it', () => {
  const x = [0, 5, 10];
  const [bottom, top] = stack([
    [0.3, NaN, 0.3],
    [0.4, 0.4, 0.4],
  ]);
  expect(bottom!.y2[1]).toBe(bottom!.y1[1]);
  expect(top!.y1[1]).toBe(bottom!.y2[1]);
  const el = host();
  plot(el, {
    ...clear,
    marks: [area({ x, ...bottom!, color: RED }), area({ x, ...top!, color: BLUE })],
  });
  expect(pixel(el, 50, 80)).toEqual([0, 0, 255, 255]);
  expect(pixel(el, 2, 85)).toEqual(RED_PIXEL);
  expect(pixel(el, 2, 50)).toEqual([0, 0, 255, 255]);
});

test('ticks({ width }) draws each tick that wide and one on the edge of the plot whole; 0 draws none', () => {
  const drawn = (width?: number) => {
    const el = host();
    plot(el, {
      ...clear,
      width: 120,
      margin: { top: 0, right: 10, bottom: 0, left: 10 },
      marks: [ticks({ x: [5, 10], y: [0.5, 0.5], size: 10, color: RED, width })],
    });
    return (x: number) => pixel(el, x, 50);
  };
  const wide = drawn(2);
  expect([wide(58)[3], wide(59), wide(60), wide(61)[3]]).toEqual([0, RED_PIXEL, RED_PIXEL, 0]);
  expect([wide(109), wide(110)]).toEqual([RED_PIXEL, RED_PIXEL]);
  const odd = drawn(3);
  expect([odd(59), odd(60)]).toEqual([RED_PIXEL, RED_PIXEL]);
  expect([odd(58), odd(61)].every(half)).toBe(true);
  expect([odd(57)[3], odd(62)[3]]).toEqual([0, 0]);
  const fine = drawn();
  expect([fine(59), fine(60), fine(109)].every(half)).toBe(true);
  expect(fine(110)[3]).toBe(0);
  const none = drawn(0);
  expect([none(59)[3], none(60)[3], none(109)[3]]).toEqual([0, 0, 0]);
});

test.each([-1, NaN, Infinity, '1' as unknown as number, null as unknown as number])(
  'ticks({ width: %s }) throws',
  width => {
    expect(() => ticks({ x: [1], y: [1], size: 3, color: RED, width })).toThrow('width takes 0 or more');
  },
);

const raised = { ...frame, x: bare([0, 10]), y: bare([-1, 1]) };
const half = (p: number[]) => p[3]! > 100 && p[3]! < 160;

test.each(['linear', 'step', 'smooth'] as const)(
  'area({ stroke }) draws the top edge of a %s area, not its sides or its baseline',
  curve => {
    const el = host();
    plot(el, {
      ...raised,
      marks: [area({ x: [2, 8], y: [0.5, 0.5], curve, color: RED, stroke: BLUE, strokeWidth: 2 })],
    });
    expect([pixel(el, 50, 23)[3], pixel(el, 50, 24), pixel(el, 50, 25), pixel(el, 50, 26)]).toEqual([
      0,
      BLUE_PIXEL,
      BLUE_PIXEL,
      RED_PIXEL,
    ]);
    expect([pixel(el, 50, 49), pixel(el, 50, 50)[3]]).toEqual([RED_PIXEL, 0]);
    expect([pixel(el, 19, 40)[3], pixel(el, 20, 40), pixel(el, 79, 40), pixel(el, 80, 40)[3]]).toEqual([
      0,
      RED_PIXEL,
      RED_PIXEL,
      0,
    ]);
  },
);

test('area({ stroke }) draws both edges of a band and neither side; strokeWidth 0 draws none', () => {
  const el = host();
  const between = (strokeWidth?: number) =>
    area({ x: [2, 8], y1: [-0.5, -0.5], y2: [0.5, 0.5], color: RED, stroke: BLUE, strokeWidth });
  plot(el, { ...raised, marks: [between(2)] });
  expect([pixel(el, 50, 24), pixel(el, 50, 25), pixel(el, 50, 50)]).toEqual([
    BLUE_PIXEL,
    BLUE_PIXEL,
    RED_PIXEL,
  ]);
  expect([pixel(el, 50, 74), pixel(el, 50, 75), pixel(el, 50, 76)[3]]).toEqual([BLUE_PIXEL, BLUE_PIXEL, 0]);
  expect([pixel(el, 19, 50)[3], pixel(el, 80, 50)[3]]).toEqual([0, 0]);
  const fine = host();
  plot(fine, { ...raised, marks: [between(undefined)] });
  expect([pixel(fine, 50, 24), pixel(fine, 50, 75)].every(half)).toBe(true);
  expect([pixel(fine, 50, 23)[3], pixel(fine, 50, 76)[3]]).toEqual([0, 0]);
  const none = host();
  plot(none, { ...raised, marks: [between(0)] });
  expect([pixel(none, 50, 24)[3], pixel(none, 50, 25), pixel(none, 50, 74), pixel(none, 50, 75)[3]]).toEqual([
    0,
    RED_PIXEL,
    RED_PIXEL,
    0,
  ]);
});

test('area({ stroke }) starts each edge afresh across a gap, so no side is drawn there', () => {
  const el = host();
  const y2 = [0.5, 0.5, NaN, 0.5, 0.5];
  plot(el, {
    ...raised,
    marks: [
      area({
        x: [1, 3, 5, 7, 9],
        y1: [-0.5, -0.5, -0.5, -0.5, -0.5],
        y2,
        color: RED,
        stroke: BLUE,
        strokeWidth: 2,
      }),
    ],
  });
  expect([pixel(el, 20, 24), pixel(el, 80, 75)]).toEqual([BLUE_PIXEL, BLUE_PIXEL]);
  const unstroked = [
    [50, 24],
    [50, 75],
    [30, 50],
    [69, 50],
    [9, 50],
    [90, 50],
  ] as const;
  expect(unstroked.map(([x, y]) => pixel(el, x, y)[3])).toEqual([0, 0, 0, 0, 0, 0]);
});

test('a stacked area strokes its top edge only: not the baseline, nor the edge it shares with the layer below', () => {
  const el = host();
  const layer = (color: string) =>
    area({ x: [2, 8], y: [0.4, 0.4], stack: 's', color, stroke: BLUE, strokeWidth: 2 });
  plot(el, { ...raised, marks: [layer(RED), layer(GREEN)] });
  expect([pixel(el, 50, 9), pixel(el, 50, 10), pixel(el, 50, 11)]).toEqual([
    BLUE_PIXEL,
    BLUE_PIXEL,
    GREEN_PIXEL,
  ]);
  expect([pixel(el, 50, 29), pixel(el, 50, 30), pixel(el, 50, 31)]).toEqual([
    GREEN_PIXEL,
    BLUE_PIXEL,
    RED_PIXEL,
  ]);
  expect([pixel(el, 50, 49), pixel(el, 50, 50)[3]]).toEqual([RED_PIXEL, 0]);
  expect([pixel(el, 19, 40)[3], pixel(el, 80, 20)[3]]).toEqual([0, 0]);
});

test.each([-1, NaN, Infinity, '1' as unknown as number, null as unknown as number])(
  'area({ strokeWidth: %s }) throws, stacked too',
  strokeWidth => {
    expect(() => area({ x: [1], y: [1], color: RED, strokeWidth })).toThrow('strokeWidth takes 0 or more');
    expect(() => area({ x: [1], y: [1], stack: 's', color: RED, strokeWidth })).toThrow(
      'strokeWidth takes 0 or more',
    );
  },
);

test('the x tooltip shows a dash for a line or an area at a gap', () => {
  const el = host();
  const x = [0, 4, 5, 6, 10];
  plot(el, {
    ...frame,
    marks: [
      line({ x, y: [0.5, 0.5, NaN, 0.5, 0.5], color: RED, label: 'L' }),
      area({ x, y: [0.3, 0.3, NaN, 0.3, 0.3], color: RED, label: 'A' }),
      area({ x, y1: [0, 0, NaN, 0, 0], y2: [0.2, 0.2, 0.2, 0.2, 0.2], color: RED, label: 'B' }),
    ],
    use: [tooltip({ mode: 'x', title: () => 'at', value: String })],
  });
  const root = hover(el, 45, 50);
  for (const label of ['L', 'A', 'B']) expect(root.innerText).toContain(`${label}: –`);
  hover(el, 20, 50);
  expect(root.innerText).toContain('L: 0.5');
  expect(root.innerText).toContain('B: 0.2');
});

test('a joined line or area is drawn straight across a gap, whatever its curve, and not past its ends', () => {
  for (const curve of CURVES) {
    const el = host();
    plot(el, {
      ...clear,
      marks: [line({ x: GAP_X, y: gapped(0.5), curve, join: true, color: RED, width: 4 })],
    });
    expect(pixel(el, 50, 50), curve).toEqual(RED_PIXEL);

    for (const o of [
      { y: gapped(0.5) },
      { y1: gapped(0.2), y2: gapped(0.8, 0.8) },
      { y1: gapped(0.2, 0.2), y2: gapped(0.8) },
    ]) {
      const filled = host();
      plot(filled, { ...clear, marks: [area({ x: GAP_X, ...o, curve, join: true, color: RED })] });
      expect(pixel(filled, 50, 60), `${curve} ${Object.keys(o).join()}`).toEqual(RED_PIXEL);
    }

    const ends = host();
    plot(ends, {
      ...clear,
      marks: [
        line({ x: [0, 2, 5, 8, 10], y: [NaN, 0.5, NaN, 0.5, NaN], curve, join: true, color: RED, width: 4 }),
      ],
    });
    expect(pixel(ends, 50, 50), curve).toEqual(RED_PIXEL);
    for (const at of [5, 95]) expect(pixel(ends, at, 50)[3], `${curve} ${at}`).toBe(0);

    const none = host();
    plot(none, {
      ...clear,
      marks: [line({ x: [0, 10], y: [NaN, NaN], curve, join: true, color: RED, width: 4 })],
    });
    for (const at of [1, 50, 99]) expect(pixel(none, at, 50)[3], `${curve} ${at}`).toBe(0);
  }
});

test('a joined line or area is drawn straight across a sloped gap, and with its curve beside it', () => {
  const x = [0, 2, 5, 8, 10];
  const y = [0.2, 0.2, NaN, 0.8, 1];
  for (const curve of CURVES) {
    const el = host();
    plot(el, { ...clear, marks: [line({ x, y, curve, join: true, color: RED, width: 4 })] });
    expect(pixel(el, 50, 50), curve).toEqual(RED_PIXEL);
    expect(pixel(el, 90, 20)[3], curve).toBe(curve === 'step' ? 255 : 0);

    const filled = host();
    plot(filled, { ...clear, marks: [area({ x, y, curve, join: true, color: RED })] });
    expect(pixel(filled, 50, 55), curve).toEqual(RED_PIXEL);
    expect(pixel(filled, 50, 45)[3], curve).toBe(0);

    const band = host();
    const y1 = [0, 0, NaN, 0.6, 0.8];
    plot(band, { ...clear, marks: [area({ x, y1, y2: y, curve, join: true, color: RED })] });
    expect(pixel(band, 50, 60), curve).toEqual(RED_PIXEL);
    for (const at of [45, 75]) expect(pixel(band, 50, at)[3], `${curve} ${at}`).toBe(0);
  }
});

test('a joined line or area bridges a gap from and to its actual end points when they share a pixel', () => {
  const x = [0, 2, 5, 8, 8.001, 10];
  const row = (v: number) => 100 - v * 100;
  for (const curve of CURVES) {
    const mark = line({ x, y: [0.2, 0.2, NaN, 0.8, 0.2, 0.2], curve, join: true, color: RED, width: 4 });
    const el = host();
    plot(el, { ...clear, marks: [mark] });
    expect(pixel(el, 50, row(mark.sampleAtX!(5) as number)), curve).toEqual(RED_PIXEL);

    const under = area({ x, y: [0.2, 0.2, NaN, 0.2, 0.8, 0.8], curve, join: true, color: RED });
    const filled = host();
    plot(filled, { ...clear, marks: [under] });
    const top = row((under.sampleAtX!(5) as { y2: number }).y2);
    expect(pixel(filled, 50, top + 5), curve).toEqual(RED_PIXEL);
    expect(pixel(filled, 50, top - 5)[3], curve).toBe(0);

    const y1 = [0.6, 0.6, NaN, 0.6, 0, 0];
    const between = area({
      x,
      y1,
      y2: x.map((_, i) => (i === 2 ? NaN : 0.9)),
      curve,
      join: true,
      color: RED,
    });
    const band = host();
    plot(band, { ...clear, marks: [between] });
    const bottom = row((between.sampleAtX!(5) as { y1: number }).y1);
    expect(pixel(band, 50, bottom - 5), curve).toEqual(RED_PIXEL);
    expect(pixel(band, 50, bottom + 5)[3], curve).toBe(0);
  }
});

test('a joined line or area still breaks where a finite value overflows once projected', () => {
  const x = [0, 5, 10];
  const y = [0.2, Number.MAX_VALUE, 0.8];
  for (const curve of CURVES) {
    const el = host();
    plot(el, { ...clear, marks: [line({ x, y, curve, join: true, color: RED, width: 4 })] });
    expect(pixel(el, 50, 50)[3], curve).toBe(0);

    const filled = host();
    plot(filled, { ...clear, marks: [area({ x, y, curve, join: true, color: RED })] });
    expect(pixel(filled, 50, 90)[3], curve).toBe(0);
  }
});

test('a joined line or area is sampled across a gap as it is drawn, and not past its ends', () => {
  const x = [0, 2, 4, 6, 8];
  const y = [1, 3, NaN, 8, 9];
  const joined = (curve: Curve) => line({ x, y, curve, join: true, color: RED });
  expect([3, 4, 5].map(v => joined('linear').sampleAtX!(v))).toEqual([4.25, 5.5, 6.75]);
  for (const curve of CURVES) {
    expect(
      [3, 4, 5].map(v => joined(curve).sampleAtX!(v)),
      curve,
    ).toEqual([4.25, 5.5, 6.75]);
    expect(area({ x, y, curve, join: true, color: RED }).sampleAtX!(4), curve).toEqual({
      y1: 0,
      y2: 5.5,
      band: false,
    });
  }
  expect(joined('step').sampleAtX!(7)).toBe(8);
  const long = { x: [0, 2, 4, 6, 8, 10], y: [1, 3, NaN, 8, 9, 9.5], curve: 'smooth' as const, color: RED };
  const run = line({ x: [6, 8, 10], y: [8, 9, 9.5], curve: 'smooth', color: RED });
  expect(line({ ...long, join: true }).sampleAtX!(7)).toBe(run.sampleAtX!(7));
  expect(run.sampleAtX!(7)).not.toBe(8.5);
  expect(
    area({ x, y1: [0, 0, NaN, 0, 0], y2: [2, 2, 2, 2, 2], join: true, color: RED }).sampleAtX!(4),
  ).toEqual({ y1: 0, y2: 2, band: true });

  const open = [NaN, 3, NaN, 8, NaN];
  for (const curve of CURVES) {
    const mark = line({ x, y: open, curve, join: true, color: RED });
    expect(mark.sampleAtX!(4), curve).toBeDefined();
    for (const v of [1, 7, 9]) expect(mark.sampleAtX!(v), `${curve} ${v}`).toBeUndefined();
    const filled = area({ x, y: open, curve, join: true, color: RED });
    for (const v of [1, 7, 9]) expect(filled.sampleAtX!(v), `area ${curve} ${v}`).toBeUndefined();
    expect(line({ x, y: x.map(() => NaN), curve, join: true, color: RED }).sampleAtX!(4)).toBeUndefined();
  }
});

test("with enter: 'fade' marks appear together, over a grid that is there from the start", () => {
  fakeClock();
  const el = host();
  plot(el, { ...frame, marks: [flat(0.55)], use: [animate({ duration: 600, enter: 'fade' })] });
  expect(pixel(el, 10, 45)[3]).toBe(0);
  expect(pixel(el, 50, 50)[3]).toBe(255);

  vi.advanceTimersByTime(100);
  const left = pixel(el, 10, 45)[3]!;
  expect(left).toBeGreaterThan(0);
  expect(left).toBeLessThan(255);
  expect(pixel(el, 97, 45)[3]).toBe(left);

  vi.advanceTimersByTime(600);
  expect(pixel(el, 97, 45)).toEqual(RED_PIXEL);
});

test('marks are revealed from the left on the first paint', () => {
  fakeClock();
  const el = host();
  plot(el, { ...frame, marks: [flat(0.55)], use: [animate({ duration: 600 })] });
  expect(pixel(el, 10, 45)[3]).toBe(0);
  expect(pixel(el, 50, 50)[3]).toBe(255);

  vi.advanceTimersByTime(100);
  expect(pixel(el, 10, 45)).toEqual(RED_PIXEL);
  expect(pixel(el, 97, 45)[3]).toBe(0);

  vi.advanceTimersByTime(600);
  expect(pixel(el, 97, 45)).toEqual(RED_PIXEL);
});

test('a data change cross-fades, leaves unchanged pixels alone, and a second update skips the fade', () => {
  fakeClock();
  const el = host();
  const chart = plot(el, { ...frame, marks: [flat(0.55)], use: [animate({ duration: 600 })] });
  vi.advanceTimersByTime(700);
  const grid = pixel(el, 50, 50);

  chart.update({ marks: [flat(0.25)] });
  expect(pixel(el, 50, 45)).toEqual(RED_PIXEL);
  expect(pixel(el, 50, 75)[3]).toBe(0);

  vi.advanceTimersByTime(150);
  const going = pixel(el, 50, 45)[3]!;
  const coming = pixel(el, 50, 75)[3]!;
  expect(going).toBeGreaterThan(0);
  expect(going).toBeLessThan(255);
  expect(coming).toBeGreaterThan(0);
  expect(coming).toBeLessThan(255);
  expect(pixel(el, 50, 50)).toEqual(grid);

  chart.update({ marks: [flat(0.85)] });
  expect(pixel(el, 50, 15)).toEqual(RED_PIXEL);
  expect(pixel(el, 50, 75)[3]).toBe(0);

  vi.advanceTimersByTime(700);
  chart.update({ marks: [flat(0.25)] });
  expect(pixel(el, 50, 15)).toEqual(RED_PIXEL);
  vi.advanceTimersByTime(700);
  expect(pixel(el, 50, 75)).toEqual(RED_PIXEL);
  expect(pixel(el, 50, 15)[3]).toBe(0);
});

test('nothing animates with a duration of zero, or once the chart is resized', () => {
  fakeClock();
  const still = host();
  plot(still, { ...frame, marks: [flat(0.55)], use: [animate({ duration: 0 })] });
  expect(pixel(still, 97, 45)).toEqual(RED_PIXEL);
  const endless = host();
  plot(endless, { ...frame, marks: [flat(0.55)], use: [animate({ duration: Infinity })] });
  expect(pixel(endless, 97, 45)).toEqual(RED_PIXEL);

  const el = host();
  const chart = plot(el, { ...frame, marks: [flat(0.55)], use: [animate({ duration: 600 })] });
  expect(pixel(el, 97, 45)[3]).toBe(0);
  chart.update({ width: 120 });
  expect(pixel(el, 115, 45)).toEqual(RED_PIXEL);
  vi.advanceTimersByTime(100);
  expect(pixel(el, 115, 45)).toEqual(RED_PIXEL);
});

test('the WebGL layer takes part in the entrance and an update in between does not undo it', () => {
  fakeClock();
  const fading = host();
  const chart = plot(fading, {
    ...frame,
    marks: [pile(30_000)],
    use: [animate({ duration: 300, enter: 'fade' })],
  });
  const layer = fading.querySelectorAll('canvas')[1]!;
  expect(layer.style.opacity).toBe('0');
  chart.update({});
  expect(layer.style.opacity).toBe('0');
  vi.advanceTimersByTime(400);
  expect(layer.style.opacity).toBe('');

  const el = host();
  const revealed = plot(el, {
    ...frame,
    marks: [pile(30_000)],
    use: [animate({ duration: 300 })],
  });
  const clip = el.querySelectorAll('canvas')[1]!.style;
  const outline = () => (clip.clipPath.match(/-?[\d.e-]+px/g) ?? []).map(parseFloat);
  expect(outline()).toEqual([0, 0, 0, 0, 0, 100, 0, 100]);
  revealed.update({});
  expect(outline()).toEqual([0, 0, 0, 0, 0, 100, 0, 100]);
  vi.advanceTimersByTime(400);
  expect(clip.clipPath).toBe('inset(0px)');
});

test('a chart first drawn by a resize cross-fades its next data change and does not replay the entrance', () => {
  fakeClock();
  const el = host();
  const chart = plot(el, { ...frame, width: 0, marks: [flat(0.55)], use: [animate({ duration: 600 })] });
  chart.update({ width: 100 });
  expect(pixel(el, 97, 45)).toEqual(RED_PIXEL);
  vi.advanceTimersByTime(700);
  chart.update({ marks: [flat(0.25)] });
  expect(pixel(el, 97, 45)).toEqual(RED_PIXEL);
});

const column = (y2: number) => bar({ x1: [2], x2: [4], y1: [0], y2: [y2], color: RED });

test('a bar grows to its new value: between the two heights it is solid or absent, never faint', () => {
  fakeClock();
  const el = host();
  const chart = plot(el, { ...frame, marks: [column(0.2)], use: [animate({ duration: 600 })] });
  vi.advanceTimersByTime(700);

  chart.update({ marks: [column(0.8)] });
  expect(pixel(el, 30, 85)).toEqual(RED_PIXEL);
  expect(pixel(el, 30, 55)[3]).toBe(0);

  vi.advanceTimersByTime(150);
  expect(pixel(el, 30, 55)).toEqual(RED_PIXEL);
  expect(pixel(el, 30, 35)[3]).toBe(0);

  chart.update({ dim: 0.5 });
  expect(pixel(el, 30, 35)).toEqual(RED_PIXEL);
});

test('bars cross-fade when their number changes, and jump without animate', () => {
  fakeClock();
  const el = host();
  const chart = plot(el, { ...frame, marks: [column(0.2)], use: [animate({ duration: 600 })] });
  vi.advanceTimersByTime(700);
  chart.update({ marks: [bar({ x1: [2, 6], x2: [4, 8], y1: [0, 0], y2: [0.8, 0.8], color: RED })] });
  vi.advanceTimersByTime(150);
  const faint = pixel(el, 30, 35)[3]!;
  expect(faint).toBeGreaterThan(0);
  expect(faint).toBeLessThan(255);

  const plain = host();
  const still = plot(plain, { ...frame, marks: [column(0.2)] });
  still.update({ marks: [column(0.8)] });
  expect(pixel(plain, 30, 35)).toEqual(RED_PIXEL);
});

test('a bar part-way through its move is finished when another update leaves it unchanged', () => {
  fakeClock();
  const el = host();
  const at = (x: number, y2: number, key: string) =>
    bar({ x1: [x], x2: [x + 2], y1: [0], y2: [y2], color: RED, key });
  const low = at(6, 0.2, 'b');
  const chart = plot(el, { ...frame, marks: [at(2, 0.2, 'a'), low], use: [animate({ duration: 600 })] });
  vi.advanceTimersByTime(700);
  const tall = at(2, 0.8, 'a');
  chart.update({ marks: [tall, low] });
  vi.advanceTimersByTime(150);
  expect(pixel(el, 30, 35)[3]).toBe(0);

  chart.update({ marks: [tall, at(6, 0.8, 'b')] });
  expect(pixel(el, 30, 35)).toEqual(RED_PIXEL);
  expect(pixel(el, 70, 35)).toEqual(RED_PIXEL);
});

test('a bar far outside the domain does not wrap round into view', () => {
  const el = host();
  plot(el, { ...frame, marks: [bar({ x1: [429496731], x2: [429496733], y1: [0], y2: [1], color: RED })] });
  expect(pixel(el, 24, 55)[3]).toBe(0);
});

test('a chart too slow to move its bars cross-fades from the picture it had', () => {
  fakeClock();
  const el = host();
  const slow: Mark = {
    type: 'slow',
    color: RED,
    options: {},
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare: () => ({ paint: () => vi.advanceTimersByTime(10) }),
  };
  const chart = plot(el, { ...frame, marks: [slow, column(0.2)], use: [animate({ duration: 600 })] });
  vi.advanceTimersByTime(700);
  chart.update({
    marks: [slow, bar({ x1: [2], x2: [4], y1: [0], y2: [0.8], color: '#0000ff' })],
  });
  expect(pixel(el, 30, 85)).toEqual(RED_PIXEL);
  expect(pixel(el, 30, 35)[3]).toBe(0);
});

test('a mark that can always morph is still cross-faded when it replaces an unrelated mark', () => {
  fakeClock();
  const el = host();
  const square = (key: string): Mark => ({
    type: 'square',
    key,
    color: RED,
    options: { key },
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare({ ctx, dpr }) {
      let t = 1;
      return {
        paint() {
          if (t < 1) return;
          ctx.fillStyle = RED;
          ctx.fillRect(25 * dpr, 41 * dpr, 10 * dpr, 8 * dpr);
        },
        morph: v => void (t = v),
      };
    },
  });
  const chart = plot(el, { ...frame, marks: [square('a')], use: [animate({ duration: 600 })] });
  vi.advanceTimersByTime(700);
  chart.update({ marks: [square('b')] });
  vi.advanceTimersByTime(150);
  expect(pixel(el, 30, 45)).toEqual(RED_PIXEL);
});

test('a mark removed while moving is finished before it is released', () => {
  fakeClock();
  const order: string[] = [];
  const mover = (name: string): Mark => ({
    type: 'mover',
    key: 'm',
    color: RED,
    options: { name },
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare: () => ({ paint() {}, morph: t => void (t === 1 && order.push(`${name} settled`)) }),
    release: () => order.push(`${name} released`),
  });
  const chart = plot(host(), { ...frame, marks: [mover('one')], use: [animate({ duration: 600 })] });
  vi.advanceTimersByTime(700);
  chart.update({ marks: [mover('two')] });
  vi.advanceTimersByTime(150);
  order.length = 0;
  chart.update({ marks: [] });
  expect(order).toEqual(['two settled', 'two released']);
});

test('removing one of two listings of the same mark cross-fades the update', () => {
  fakeClock();
  const el = host();
  const at = (x: number, y2: number, key: string) =>
    bar({ x1: [x], x2: [x + 2], y1: [0], y2: [y2], color: RED, key });
  const twice = at(2, 0.2, 'a');
  const chart = plot(el, {
    ...frame,
    marks: [twice, twice, at(6, 0.2, 'b')],
    use: [animate({ duration: 600 })],
  });
  vi.advanceTimersByTime(700);
  chart.update({ marks: [twice, at(6, 0.8, 'b')] });
  vi.advanceTimersByTime(150);
  const faint = pixel(el, 70, 35)[3]!;
  expect(faint).toBeGreaterThan(0);
  expect(faint).toBeLessThan(255);
});

test('a listing dropped and another added in one update cross-fade it, though the count is the same', () => {
  fakeClock();
  const el = host();
  const at = (x: number, y2: number, key: string) =>
    bar({ x1: [x], x2: [x + 1], y1: [0], y2: [y2], color: RED, key });
  const a = at(1, 0.2, 'a');
  const b = at(3, 0.2, 'b');
  const chart = plot(el, { ...frame, marks: [a, a, b, at(6, 0.2, 'c')], use: [animate({ duration: 600 })] });
  vi.advanceTimersByTime(700);
  chart.update({ marks: [a, b, b, at(6, 0.8, 'c')] });
  vi.advanceTimersByTime(150);
  const faint = pixel(el, 65, 35)[3]!;
  expect(faint).toBeGreaterThan(0);
  expect(faint).toBeLessThan(255);
});

test('the x tooltip gives each stacked area its own value and focuses the one under the pointer', () => {
  const el = host();
  const x = [0, 10];
  const [bottom, top] = stack([
    [0.3, 0.3],
    [0.4, 0.4],
  ]);
  plot(el, {
    ...frame,
    dim: 0.3,
    marks: [
      area({ x, ...bottom!, color: RED, label: 'Bottom' }),
      area({ x, ...top!, color: RED, label: 'Top' }),
      area({ x, y1: [0.9, 0.9], y2: [0.95, 0.95], color: RED, group: 'unlabelled' }),
    ],
    use: [tooltip({ mode: 'x', title: () => 'at', value: y => y.toFixed(1) })],
  });
  const root = hover(el, 50, 45);
  expect(root.innerText).toContain('Bottom: 0.3');
  expect(root.innerText).toContain('Top: 0.4');
  expect(root.innerText.match(/: /g)).toHaveLength(2);
  expect(pixel(el, 50, 45)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 50, 85)[3]).toBeLessThan(100);

  hover(el, 50, 85);
  expect(pixel(el, 50, 85)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 50, 45)[3]).toBeLessThan(100);
});

test('of two areas that overlap, the pointer focuses the lower one where it is inside both', () => {
  const el = host();
  const x = [0, 10];
  plot(el, {
    ...frame,
    dim: 0.3,
    marks: [
      area({ x, y: [0.3, 0.3], color: BLUE, label: 'Low' }),
      area({ x, y: [0.8, 0.8], color: RED, label: 'Tall' }),
    ],
    use: [tooltip({ mode: 'x', title: () => 'at', value: String })],
  });
  hover(el, 50, 85);
  expect(pixel(el, 50, 40)[3]).toBeLessThan(100);
  hover(el, 50, 40);
  expect(pixel(el, 50, 40)).toEqual([255, 0, 0, 255]);
});

test('a line within reach of the pointer is focused before the area it lies on', () => {
  const el = host();
  plot(el, {
    ...frame,
    dim: 0.3,
    marks: [
      area({ x: [0, 10], y: [0.8, 0.8], color: RED, label: 'fill' }),
      line({ x: [0, 10], y: [0.55, 0.55], color: '#0000ff', width: 4, label: 'line' }),
    ],
    use: [tooltip({ mode: 'x', title: () => 'at', value: String })],
  });
  hover(el, 50, 48);
  expect(pixel(el, 50, 85)[3]).toBeLessThan(100);
  hover(el, 50, 85);
  expect(pixel(el, 50, 85)).toEqual([255, 0, 0, 255]);
});

test('area focus follows what is drawn: below zero, never where it is flat or has ended', () => {
  const el = host();
  const x = [0, 10];
  const use = () => [tooltip({ mode: 'x' as const, title: () => 'at', value: (y: number) => y.toFixed(1) })];
  const base = { ...frame, dim: 0.3, y: { domain: [-1, 1] as [number, number], label: '' } };

  plot(el, {
    ...base,
    marks: [
      area({ x, y: [-0.6, -0.6], color: RED, label: 'below' }),
      area({ x, y: [0.6, 0.6], color: RED, label: 'above' }),
    ],
    use: use(),
  });
  expect(hover(el, 50, 65).innerText).toContain('below: -0.6');
  expect(pixel(el, 50, 35)[3]).toBeLessThan(100);

  const flat = host();
  plot(flat, {
    ...base,
    marks: [
      area({ x, y: [0.9, 0.9], color: RED, label: 'fill' }),
      area({ x, y1: [0, 0], y2: [0, 0], color: RED, label: 'flat' }),
    ],
    use: use(),
  });
  hover(flat, 50, 35);
  expect(pixel(flat, 50, 15)).toEqual([255, 0, 0, 255]);

  const ended = host();
  plot(ended, {
    ...base,
    marks: [
      area({ x: [0, 5], y: [0.6, 0.6], curve: 'step', color: RED, label: 'short' }),
      area({ x, y: [-0.6, -0.6], color: RED, label: 'other' }),
    ],
    use: use(),
  });
  expect(hover(ended, 80, 35).innerText).toContain('short: –');
  expect(pixel(ended, 50, 65)).toEqual([255, 0, 0, 255]);
});

test('a line 29 px from the pointer still wins over the area the pointer is in', () => {
  const el = host();
  plot(el, {
    ...frame,
    dim: 0.3,
    marks: [
      line({ x: [0, 10], y: [0.55, 0.55], color: '#0000ff', width: 2, label: 'line' }),
      area({ x: [0, 10], y: [0.8, 0.8], color: RED, label: 'fill' }),
    ],
    use: [tooltip({ mode: 'x', title: () => 'at', value: String })],
  });
  hover(el, 50, 74);
  expect(pixel(el, 50, 85)[3]).toBeLessThan(100);
});

test('with one series the hovered bar is picked out; with two the hovered series is', () => {
  const pair = (y2: number, color: string, label?: string) =>
    bar({ x1: [1, 5], x2: [3, 7], y1: [0, 0], y2: [y2, y2], color, label });
  const use = () => [tooltip({ mode: 'nearest' as const, text: () => 'tip' })];

  const one = host();
  plot(one, { ...frame, dim: 0.3, marks: [pair(0.8, RED), flat(0.95)], use: use() });
  hover(one, 20, 55);
  expect(pixel(one, 20, 55)).toEqual([255, 0, 0, 255]);
  expect(pixel(one, 60, 55)[3]).toBeLessThan(100);
  expect(pixel(one, 85, 5)).toEqual([255, 0, 0, 255]);
  hover(one, 60, 55);
  expect(pixel(one, 60, 55)).toEqual([255, 0, 0, 255]);
  expect(pixel(one, 20, 55)[3]).toBeLessThan(100);
  hover(one, 90, 55);
  expect(pixel(one, 20, 55)).toEqual([255, 0, 0, 255]);

  const two = host();
  plot(two, {
    ...frame,
    dim: 0.3,
    marks: [pair(0.8, RED, 'a'), bar({ x1: [8], x2: [10], y1: [0], y2: [0.8], color: RED, label: 'b' })],
    use: use(),
  });
  hover(two, 20, 55);
  expect(pixel(two, 60, 55)).toEqual([255, 0, 0, 255]);
  expect(pixel(two, 90, 55)[3]).toBeLessThan(100);
});

test('a pointer given at creation on a bar of a fixed-size chart does not skip the entrance', () => {
  fakeClock();
  const el = host();
  plot(el, {
    ...frame,
    dim: 0.3,
    marks: [column(0.8)],
    pointer: { x: 3, y: 0.4 },
    use: [tooltip({ mode: 'nearest', text: () => 'tip' }), animate({ duration: 600 })],
  });
  expect((el.firstElementChild as HTMLElement).innerText).toContain('tip');
  expect(pixel(el, 35, 55)[3]).toBe(0);
  vi.advanceTimersByTime(700);
  expect(pixel(el, 35, 55)).toEqual(RED_PIXEL);
});

test('an update of the focus and the layout during the entrance leaves the picture of the new layout', () => {
  fakeClock();
  const options = {
    ...frame,
    x: { domain: [0, 10], label: '' },
    marks: [column(0.8)],
  } satisfies Partial<Options>;
  const moved = { margin: { top: 0, right: 0, bottom: 60, left: 0 }, dim: 0.3 };
  const el = host();
  const chart = plot(el, {
    ...options,
    margin: { top: 0, right: 0, bottom: 20, left: 0 },
    use: [animate({ duration: 600 })],
  });
  vi.advanceTimersByTime(100);
  chart.update(moved);
  vi.advanceTimersByTime(700);
  const still = host();
  plot(still, { ...options, ...moved });
  expect(drift(pixels(el), pixels(still))).toBeLessThanOrEqual(6);
});

test('a pointer at rest on a bar does not cut the bar short when its data changes', () => {
  fakeClock();
  const el = host();
  const chart = plot(el, {
    ...frame,
    dim: 0.3,
    marks: [column(0.2)],
    use: [tooltip({ mode: 'nearest', text: () => 'tip' }), animate({ duration: 600 })],
  });
  vi.advanceTimersByTime(700);
  hover(el, 30, 85);
  chart.update({ marks: [column(0.8)] });
  vi.advanceTimersByTime(150);
  expect(pixel(el, 30, 55)).toEqual(RED_PIXEL);
  expect(pixel(el, 30, 35)[3]).toBe(0);
});

test('a tapped bar lets go of its focus without cutting the bar short when its data changes', () => {
  fakeClock();
  const el = host();
  const chart = plot(el, {
    ...frame,
    dim: 0.3,
    marks: [column(0.2)],
    use: [tooltip({ mode: 'nearest', text: () => 'tip' }), animate({ duration: 600 })],
  });
  vi.advanceTimersByTime(700);
  const root = el.firstElementChild as HTMLElement;
  const box = root.getBoundingClientRect();
  touch(root, box.left + 30, box.top + 85);
  expect(root.innerText).toContain('tip');
  chart.update({ marks: [column(0.8)] });
  expect(root.innerText).not.toContain('tip');
  vi.advanceTimersByTime(150);
  expect(pixel(el, 30, 55)).toEqual(RED_PIXEL);
  expect(pixel(el, 30, 35)[3]).toBe(0);
});

test('moving between bars of the focused series does not cut their move short', () => {
  fakeClock();
  const el = host();
  const pair = (y2: number) =>
    bar({ x1: [1, 5], x2: [3, 7], y1: [0, 0], y2: [y2, y2], color: RED, label: 'a' });
  const other = bar({ x1: [8], x2: [10], y1: [0], y2: [0.5], color: RED, label: 'b' });
  const chart = plot(el, {
    ...frame,
    dim: 0.3,
    marks: [pair(0.2), other],
    use: [tooltip({ mode: 'nearest', text: () => 'tip' }), animate({ duration: 600 })],
  });
  vi.advanceTimersByTime(700);
  hover(el, 20, 85);
  chart.update({ marks: [pair(0.8), other] });
  vi.advanceTimersByTime(150);
  hover(el, 60, 85);
  expect(pixel(el, 60, 55)).toEqual(RED_PIXEL);
  expect(pixel(el, 60, 35)[3]).toBe(0);
});

test('a margin left out is sized from the labels, and a side that is given is kept', () => {
  const left = (options: Partial<Options>) => {
    let chart!: Internals;
    plot(host(), { ...frame, marks: [], ...options, use: [c => ((chart = c), { destroy() {} })] });
    return chart.margin();
  };
  const small = left({ margin: undefined });
  const wide = left({ margin: undefined, y: { domain: [0, 1_000_000], label: '' } });
  const titled = left({ margin: undefined, y: { domain: [0, 1], label: 'Value' } });
  expect(wide.left).toBeGreaterThan(small.left);
  expect(titled.left).toBeGreaterThan(small.left);
  expect(left({ margin: { left: 5 } })).toEqual({ ...small, left: 5 });
});

test('bands gives each category its bar, and each slot of a group its share of it', () => {
  const round = (pair: Float64Array[]) => pair.map(c => Array.from(c, v => +v.toFixed(3)));
  expect(round(bands(3))).toEqual([
    [-0.4, 0.6, 1.6],
    [0.4, 1.4, 2.4],
  ]);
  expect(round(bands([2, 5], { slot: 1, of: 2 }))).toEqual([
    [2, 5],
    [2.4, 5.4],
  ]);
  expect(round(bands(1, { width: 1 }))).toEqual([[-0.5], [0.5]]);
});

test('a bar given a single y or x starts at zero', () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: [
      bar({ x1: [1], x2: [3], y: [0.5], color: RED }),
      bar({ x: [8], y1: [0.72], y2: [0.88], color: RED }),
    ],
  });
  expect(pixel(el, 20, 75)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 20, 35)[3]).toBe(0);
  expect(pixel(el, 5, 21)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 75, 21)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 85, 21)[3]).toBe(0);
});

test('the legend lists each labelled group once, makes room above the plot and focuses on hover', () => {
  const el = host();
  let chart!: Internals;
  const marks = [
    line({ x: [0, 10], y: [0.25, 0.25], color: RED, width: 4, label: 'first' }),
    area({ x: [0, 10], y1: [0.2, 0.2], y2: [0.3, 0.3], color: RED, group: 'first' }),
    line({ x: [0, 10], y: [0.75, 0.75], color: '#0000ff', width: 4, label: 'second' }),
    line({ x: [0, 10], y: [0.5, 0.5], color: RED }),
  ];
  plot(el, {
    ...frame,
    width: 300,
    dim: 0.3,
    marks,
    use: [
      legend(),
      tooltip({ mode: 'x', title: () => '', value: String }),
      c => ((chart = c), { destroy() {} }),
    ],
  });
  const items = [...el.querySelectorAll('span')].filter(s => s.children.length);
  expect(items.map(s => s.textContent)).toEqual(['first', 'second']);
  expect(chart.margin().top).toBe(24);

  const second = chart.yPx(0.75);
  items[0]!.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', bubbles: true }));
  expect(pixel(el, 150, second)[3]).toBeLessThan(100);
  items[0]!.firstElementChild!.dispatchEvent(
    new PointerEvent('pointermove', { pointerType: 'mouse', bubbles: true }),
  );
  expect(pixel(el, 150, second)[3]).toBeLessThan(100);
  el.firstElementChild!.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse' }));
  expect(pixel(el, 150, second)).toEqual([0, 0, 255, 255]);
});

test('the legend wraps onto as many rows as its entries need and reserves them all', () => {
  let chart!: Internals;
  const named = (label: string) => line({ x: [0, 10], y: [0.5, 0.5], color: RED, label });
  const el = host();
  plot(el, {
    ...frame,
    height: 300,
    marks: [named('a rather long name'), named('another long name'), named('third')],
    use: [legend(), c => ((chart = c), { destroy() {} })],
  });
  expect(chart.margin().top).toBe(64);
  expect(el.querySelectorAll('span > span')).toHaveLength(3);
});

const textOf = (el: HTMLElement, text: string) =>
  [...el.querySelectorAll('div')].find(d => !d.children.length && d.textContent === text)!;

test('twelve legend entries stay inside a 400 px chart, on as many rows as they take', () => {
  const el = host();
  let chart!: Internals;
  const named = (label: string) => line({ x: [0, 10], y: [0.5, 0.5], color: RED, label });
  plot(el, {
    ...frame,
    width: 400,
    height: 300,
    marks: Array.from({ length: 12 }, (_, i) => named(`entry ${String.fromCharCode(97 + i)}xxx`)),
    use: [legend(), c => ((chart = c), { destroy() {} })],
  });
  const root = el.firstElementChild!.getBoundingClientRect();
  expect(root.width).toBe(400);
  const items = [...el.querySelectorAll('span')].filter(s => s.children.length);
  expect(items).toHaveLength(12);
  for (const item of items) {
    const box = item.getBoundingClientRect();
    expect(box.left).toBeGreaterThanOrEqual(root.left);
    expect(box.right).toBeLessThanOrEqual(root.left + 400);
  }
  const tops = [...new Set(items.map(i => i.getBoundingClientRect().top))].sort((a, b) => a - b);
  expect(tops.slice(1).map((t, i) => t - tops[i]!)).toEqual([20, 20]);
  const first = items[0]!.parentElement!.getBoundingClientRect();
  const last = items.at(-1)!.parentElement!.getBoundingClientRect();
  expect(chart.margin().top).toBe(last.bottom - first.top + 4);
});

const moreOf = (el: HTMLElement) =>
  [...el.querySelectorAll('span')].find(s => !s.children.length && s.textContent!.startsWith('+'));

test('thirty legend entries in a chart 120 px tall take a third of it, the last row ending in "+N more" titled with the rest', async () => {
  const el = host();
  let chart!: Internals;
  const onHiddenChange = vi.fn();
  const names = Array.from({ length: 30 }, (_, i) => `series ${i}`);
  plot(el, {
    ...frame,
    width: 300,
    height: 120,
    marks: names.map(label => line({ x: [0, 10], y: [0.5, 0.5], color: RED, label })),
    onHiddenChange,
    use: [legend(), c => ((chart = c), { destroy() {} })],
  });
  expect(chart.margin().top).toBeLessThanOrEqual(40);
  const shown = entriesOf(el).map(s => s.textContent);
  expect(shown).toEqual(names.slice(0, shown.length));
  await nextFrame();
  await nextFrame();
  const more = moreOf(el)!;
  expect(more.textContent).toBe(`+${30 - shown.length} more`);
  expect(more.title).toBe(names.slice(shown.length).join(', '));
  expect(more.parentElement).toBe(entriesOf(el).at(-1)!.parentElement);
  expect(more.getAttribute('role')).toBeNull();
  expect(more.tabIndex).toBe(-1);
  const root = el.firstElementChild!.getBoundingClientRect();
  expect(more.getBoundingClientRect().right).toBeLessThanOrEqual(root.left + 300);
  more.dispatchEvent(new MouseEvent('click', middleOf(more)));
  expect(onHiddenChange).not.toHaveBeenCalled();
});

test('legend({ rows: 2 }) caps the legend at two rows', () => {
  const el = host();
  let chart!: Internals;
  plot(el, {
    ...frame,
    width: 300,
    height: 600,
    marks: Array.from({ length: 30 }, (_, i) =>
      line({ x: [0, 10], y: [0.5, 0.5], color: RED, label: `series ${i}` }),
    ),
    use: [legend({ rows: 2 }), c => ((chart = c), { destroy() {} })],
  });
  expect(chart.margin().top).toBe(44);
  expect(new Set(entriesOf(el).map(s => s.parentElement)).size).toBe(2);
  expect(moreOf(el)).toBeDefined();
});

test('legend({ rows: 1 }) with one long label on a narrow chart keeps "+N more" in sight', () => {
  const el = host();
  plot(el, {
    ...frame,
    width: 200,
    marks: ['a very long series label indeed', 'b', 'c'].map(label =>
      line({ x: [0, 10], y: [0.5, 0.5], color: RED, label }),
    ),
    use: [legend({ rows: 1 })],
  });
  const more = moreOf(el)!;
  expect(more.textContent).toBe('+2 more');
  const row = more.parentElement!.getBoundingClientRect();
  expect(more.getBoundingClientRect().right).toBeLessThanOrEqual(row.right);
  expect(entriesOf(el)[0]!.getBoundingClientRect().right).toBeLessThanOrEqual(
    more.getBoundingClientRect().left,
  );
});

test('legend({ rows: 1.5 }) caps the legend at one row', () => {
  const el = host();
  let chart!: Internals;
  plot(el, {
    ...frame,
    width: 300,
    height: 600,
    marks: Array.from({ length: 30 }, (_, i) =>
      line({ x: [0, 10], y: [0.5, 0.5], color: RED, label: `series ${i}` }),
    ),
    use: [legend({ rows: 1.5 }), c => ((chart = c), { destroy() {} })],
  });
  expect(chart.margin().top).toBe(24);
  expect(moreOf(el)).toBeDefined();
});

test('heatmap strips share the third of the height with the entries, those left out behind "+N more"', () => {
  const heatmaps = () =>
    ['Load', 'Heat', 'Wind'].map(label =>
      heatmap({ values: [0, 1], columns: 2, label, color: sequential({ stops: ['#ff0000', '#0000ff'] }) }),
    );
  const series = () =>
    Array.from({ length: 30 }, (_, i) =>
      line({ x: [0, 1], y: [0.5, 0.5], color: RED, label: `series ${i}` }),
    );
  const strips = (el: HTMLElement) => [...el.querySelectorAll('span')].filter(s => s.style.backgroundImage);
  const draw = (height: number, marks: Mark[]) => {
    const el = host();
    let chart!: Internals;
    plot(el, {
      ...frame,
      width: 300,
      height,
      x: { domain: 'data', label: '' },
      y: { domain: 'data', label: '' },
      marks,
      use: [legend(), c => ((chart = c), { destroy() {} })],
    });
    return { el, top: chart.margin().top };
  };
  const mixed = draw(120, [...heatmaps(), ...series()]);
  expect(mixed.top).toBeLessThanOrEqual(40);
  expect(strips(mixed.el)).toHaveLength(0);
  const shown = entriesOf(mixed.el).length;
  expect(moreOf(mixed.el)!.textContent).toBe(`+${30 - shown + 3} more`);
  expect(moreOf(mixed.el)!.title).toMatch(/, Load, Heat, Wind$/);
  const only = draw(120, heatmaps());
  expect(only.top).toBeLessThanOrEqual(40);
  expect(moreOf(only.el)!.textContent).toBe('+3 more');
  const roomy = draw(180, [...heatmaps(), ...series()]);
  expect(roomy.top).toBeLessThanOrEqual(60);
  expect(strips(roomy.el)).toHaveLength(1);
  expect(moreOf(roomy.el)!.title).toMatch(/, Heat, Wind$/);
});

test('a series behind "+N more" is still hidden and shown with hidden', () => {
  const el = host();
  let chart!: Internals;
  const marks = [
    ...Array.from({ length: 29 }, (_, i) =>
      line({ x: [0, 10], y: [0.2, 0.2], color: '#0000ff', label: `series ${i}` }),
    ),
    line({ x: [0, 10], y: [0.8, 0.8], color: RED, width: 4, label: 'last' }),
  ];
  const options = { ...frame, width: 300, height: 120, marks, use: [legend(), grab(c => (chart = c))] };
  const c = plot(el, { ...options, hidden: ['last'] });
  expect(entriesOf(el).map(s => s.textContent)).not.toContain('last');
  expect(pixel(el, 150, chart.yPx(0.8))).not.toEqual([255, 0, 0, 255]);
  c.update({ hidden: [] });
  expect(pixel(el, 150, chart.yPx(0.8))).toEqual([255, 0, 0, 255]);
});

test('the left margin holds the y tick labels: 7 px a character for plain numbers, as measured for text', () => {
  for (const [labels, plain] of [
    [['100000000000', '100000000001'], true],
    [['WWWWWWWWWWW0', 'WWWWWWWWWWW1'], false],
  ] as const) {
    const el = host();
    let chart!: Internals;
    plot(el, {
      ...frame,
      width: 400,
      height: 300,
      margin: undefined,
      marks: [],
      y: {
        domain: [0, 1],
        label: '',
        scale: () => ({ lo: 0, hi: 1, ticks: labels.map((label, value) => ({ value, label })) }),
      },
      use: [c => ((chart = c), { destroy() {} })],
    });
    if (plain) expect(chart.margin().left).toBe(14 + 12 * 7);
    else expect(chart.margin().left).toBeGreaterThan(14 + 12 * 7);
    if (plain) continue;
    const root = el.firstElementChild!.getBoundingClientRect();
    for (const label of labels)
      expect(textOf(el, label).getBoundingClientRect().left).toBeGreaterThanOrEqual(root.left);
  }
});

test('band tick labels of wide names thin until they clear each other', () => {
  const el = host();
  const categories = Array.from({ length: 6 }, (_, i) => `WWWWWWWWW${i}`);
  plot(el, {
    ...frame,
    width: 600,
    height: 300,
    margin: undefined,
    marks: [],
    x: band({ label: '', categories }),
  });
  const boxes = categories.flatMap(c => {
    const e = [...el.querySelectorAll('div')].find(d => d.textContent === c && !d.children.length);
    return e ? [e.getBoundingClientRect()] : [];
  });
  expect(boxes.length).toBeGreaterThan(1);
  expect(boxes.length).toBeLessThan(6);
  boxes.forEach((b, i) => i && expect(b.left).toBeGreaterThanOrEqual(boxes[i - 1]!.right));
});

test('the last x tick label ends inside the right edge on a linear, a time and a band axis', () => {
  const cases: [Axis, string, number][] = [
    [{ domain: [0, 1_000_000], label: '' }, '1000000', 1_000_000],
    [
      time({ label: '', domain: [Date.UTC(2026, 0, 1), Date.UTC(2026, 0, 1, 12)] }),
      '12:00',
      Date.UTC(2026, 0, 1, 12),
    ],
    [band({ label: '', categories: ['a', 'b', 'c'].map(c => c + 'x'.repeat(21)) }), 'c' + 'x'.repeat(21), 2],
  ];
  for (const [x, last, value] of cases) {
    const el = host();
    let chart!: Internals;
    plot(el, {
      ...frame,
      width: 400,
      height: 300,
      margin: undefined,
      x,
      marks: [],
      use: [c => ((chart = c), { destroy() {} })],
    });
    expect(chart.xPx(value) + measured(getComputedStyle(el).fontFamily, last) / 2).toBeLessThanOrEqual(400);
    const root = el.firstElementChild!.getBoundingClientRect();
    expect(root.width).toBe(400);
    expect(textOf(el, last).getBoundingClientRect().right).toBeLessThanOrEqual(root.left + 400);
  }
});

test('a legend label longer than the plot ends in an ellipsis on one row and is titled, one that fits is not', async () => {
  const el = host();
  let chart!: Internals;
  const long = 'x'.repeat(80);
  const named = (label: string) => line({ x: [0, 10], y: [0.5, 0.5], color: RED, label });
  const laid = async () => {
    await nextFrame();
    await nextFrame();
    return [...el.querySelectorAll('span')].find(s => s.children.length)!;
  };
  const c = plot(el, {
    ...frame,
    width: 400,
    height: 300,
    marks: [named(long)],
    use: [legend(), c => ((chart = c), { destroy() {} })],
  });
  expect(chart.margin().top).toBe(24);
  const root = el.firstElementChild!.getBoundingClientRect();
  const item = await laid();
  const row = item.parentElement!;
  expect(item.getBoundingClientRect().right).toBeLessThanOrEqual(root.left + 400);
  expect(item.getBoundingClientRect().width).toBe(row.getBoundingClientRect().width);
  expect(getComputedStyle(item).textOverflow).toBe('ellipsis');
  expect(item.scrollWidth).toBeGreaterThan(item.clientWidth);
  expect(item.title).toBe(long);

  c.update({ width: 1000 });
  expect((await laid()).hasAttribute('title')).toBe(false);

  c.update({ width: 400, marks: [named('short')] });
  const fits = await laid();
  expect(fits.hasAttribute('title')).toBe(false);
  expect(fits.scrollWidth).toBe(fits.clientWidth);
});

test('a legend title follows the rendered glyphs, not the width a label is estimated at', async () => {
  const el = host();
  const named = (label: string) => line({ x: [0, 10], y: [0.5, 0.5], color: RED, label });
  const laid = async () => {
    await nextFrame();
    await nextFrame();
    return [...el.querySelectorAll('span')].find(s => s.children.length)!;
  };
  // At 7 px a character 22 W fit in 200 px and 30 i do not; in the chart's proportional font it is the other way.
  const wide = 'W'.repeat(22);
  const c = plot(el, { ...frame, width: 200, height: 300, marks: [named(wide)], use: [legend()] });
  const cut = await laid();
  expect(cut.scrollWidth).toBeGreaterThan(cut.clientWidth);
  expect(cut.title).toBe(wide);

  c.update({ marks: [named('i'.repeat(30))] });
  const fits = await laid();
  expect(fits.scrollWidth).toBe(fits.clientWidth);
  expect(fits.hasAttribute('title')).toBe(false);

  c.update({ width: 60 });
  expect((await laid()).title).toBe('i'.repeat(30));
});

test('only the legend entries take the pointer, and the legend follows an update', () => {
  const el = host();
  let internals!: Internals;
  const named = (label: string) => line({ x: [0, 10], y: [0.5, 0.5], color: RED, label });
  const chart = plot(el, {
    ...frame,
    width: 300,
    marks: [named('one')],
    use: [legend(), c => ((internals = c), { destroy() {} })],
  });
  const root = el.firstElementChild!;
  const box = root.getBoundingClientRect();
  const item = [...el.querySelectorAll('span')].find(s => s.children.length)!;
  const spot = item.getBoundingClientRect();
  expect(document.elementFromPoint(spot.left + 2, spot.top + spot.height / 2)).toBe(item.firstElementChild);
  expect(document.elementFromPoint(box.left + 250, box.top + 12)).toBe(root);

  chart.update({ marks: [named('one'), named('two')] });
  expect([...el.querySelectorAll('span')].filter(s => s.children.length).map(s => s.textContent)).toEqual([
    'one',
    'two',
  ]);
  chart.update({ marks: [line({ x: [0, 10], y: [0.5, 0.5], color: RED })] });
  expect(el.querySelectorAll('span')).toHaveLength(0);
  expect(internals.margin().top).toBe(0);
});

test('an automatic margin survives an undefined side and makes room for a long first x tick', () => {
  const margin = (options: Partial<Options>) => {
    let chart!: Internals;
    plot(host(), { ...frame, marks: [], ...options, use: [c => ((chart = c), { destroy() {} })] });
    return chart.margin();
  };
  const auto = margin({ margin: undefined });
  expect(margin({ margin: { left: undefined } })).toEqual(auto);

  const long = 'a tick label of 26 letters';
  const el = host();
  let chart!: Internals;
  plot(el, {
    ...frame,
    width: 190,
    margin: undefined,
    marks: [],
    x: { domain: [0, 1], label: '', scale: () => ({ lo: 0, hi: 1, ticks: [{ value: 0, label: long }] }) },
    use: [c => ((chart = c), { destroy() {} })],
  });
  expect(chart.margin().left).toBeGreaterThanOrEqual(measured(getComputedStyle(el).fontFamily, long) / 2);
  expect(chart.margin().right).toBe(16);
  expect((el.firstElementChild as HTMLElement).style.visibility).toBe('');
});

test('the legend lets go of its focus when the hovered entry is taken away, and sets a colour only as a colour', () => {
  const el = host();
  const named = (label?: string) =>
    line({ x: [0, 10], y: [0.25, 0.25], color: RED, width: 4, label, group: 'a' });
  const other = line({
    x: [0, 10],
    y: [0.75, 0.75],
    color: 'red;background-image:url(x)',
    width: 4,
    label: 'b',
  });
  let internals!: Internals;
  const chart = plot(el, {
    ...frame,
    width: 300,
    dim: 0.3,
    marks: [named('a'), other],
    use: [legend(), c => ((internals = c), { destroy() {} })],
  });
  const items = [...el.querySelectorAll('span')].filter(s => s.children.length);
  expect((items[1]!.firstElementChild as HTMLElement).style.backgroundImage).toBe('');

  const y = internals.yPx(0.25);
  expect(pixel(el, 150, y)).toEqual([255, 0, 0, 255]);
  items[1]!.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', bubbles: true }));
  expect(pixel(el, 150, y)[3]).toBeLessThan(100);
  chart.update({
    marks: [named('a'), line({ x: [0, 10], y: [0.75, 0.75], color: RED, width: 4, group: 'b' })],
  });
  expect(pixel(el, 150, y)).toEqual([255, 0, 0, 255]);
});

test('a tapped legend entry keeps its series highlighted after the finger lifts, until the page is tapped elsewhere or the chart updates', () => {
  const el = host();
  let internals!: Internals;
  const chart = plot(el, {
    ...frame,
    width: 300,
    dim: 0.3,
    marks: [
      line({ x: [0, 10], y: [0.25, 0.25], color: RED, width: 4, label: 'aa' }),
      line({ x: [0, 10], y: [0.75, 0.75], color: RED, width: 4, label: 'bb' }),
    ],
    use: [legend({ toggle: false }), c => ((internals = c), { destroy() {} })],
  });
  const first = [...el.querySelectorAll('span')].find(s => s.children.length)!;
  const spot = first.getBoundingClientRect();
  touch(first, spot.left + spot.width / 2, spot.top + spot.height / 2);
  expect(pixel(el, 150, internals.yPx(0.75))[3]).toBeLessThan(100);
  expect(pixel(el, 150, internals.yPx(0.25))).toEqual([255, 0, 0, 255]);
  chart.update({ dim: 0.2 });
  expect(pixel(el, 150, internals.yPx(0.75))).toEqual([255, 0, 0, 255]);
  touch(first, spot.left + spot.width / 2, spot.top + spot.height / 2);
  expect(pixel(el, 150, internals.yPx(0.75))[3]).toBeLessThan(100);
  const control = host();
  control.addEventListener('pointerdown', e => e.stopPropagation());
  control.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
  expect(pixel(el, 150, internals.yPx(0.75))).toEqual([255, 0, 0, 255]);
});

test('a pen lifted off the chart leaves no tooltip or legend highlight behind', () => {
  const el = host();
  let internals!: Internals;
  plot(el, {
    ...frame,
    width: 300,
    dim: 0.3,
    marks: [
      line({ x: [0, 10], y: [0.25, 0.25], color: RED, width: 4, label: 'aa' }),
      line({ x: [0, 10], y: [0.75, 0.75], color: RED, width: 4, label: 'bb' }),
    ],
    use: [
      legend(),
      tooltip({ mode: 'x', title: x => `x=${x.toFixed(0)}`, value: y => y.toFixed(1) }),
      c => ((internals = c), { destroy() {} }),
    ],
  });
  const root = el.firstElementChild as HTMLElement;
  const box = root.getBoundingClientRect();
  touch(root, box.left + 210, box.top + internals.yPx(0.5), 'pen');
  expect(root.innerText).not.toContain('x=7');
  const first = [...el.querySelectorAll('span')].find(s => s.children.length)!;
  const spot = first.getBoundingClientRect();
  touch(first, spot.left + spot.width / 2, spot.top + spot.height / 2, 'pen');
  expect(pixel(el, 150, internals.yPx(0.75))).toEqual([255, 0, 0, 255]);
});

test('a tap on the plot does not let a pen that came straight onto a legend entry lose its highlight on an update', () => {
  const el = host();
  let internals!: Internals;
  const chart = plot(el, {
    ...frame,
    width: 300,
    dim: 0.3,
    marks: [
      line({ x: [0, 10], y: [0.25, 0.25], color: RED, width: 4, label: 'aa' }),
      line({ x: [0, 10], y: [0.75, 0.75], color: RED, width: 4, label: 'bb' }),
    ],
    use: [
      legend(),
      tooltip({ mode: 'x', title: x => `x=${x.toFixed(0)}`, value: y => y.toFixed(1) }),
      c => ((internals = c), { destroy() {} }),
    ],
  });
  const root = el.firstElementChild as HTMLElement;
  const box = root.getBoundingClientRect();
  touch(root, box.left + 210, box.top + internals.yPx(0.5));
  expect(root.innerText).toContain('x=7');
  const first = [...el.querySelectorAll('span')].find(s => s.children.length)!;
  const spot = first.getBoundingClientRect();
  const init = {
    bubbles: true,
    pointerType: 'pen',
    clientX: spot.left + spot.width / 2,
    clientY: spot.top + spot.height / 2,
  };
  first.dispatchEvent(new PointerEvent('pointermove', init));
  expect(pixel(el, 150, internals.yPx(0.75))[3]).toBeLessThan(100);
  chart.update({ dim: 0.2 });
  expect(pixel(el, 150, internals.yPx(0.75))[3]).toBeLessThan(100);
  expect(pixel(el, 150, internals.yPx(0.25))).toEqual([255, 0, 0, 255]);
});

test('a chart taken out of the page after a legend entry is tapped still updates', () => {
  const el = host();
  const chart = plot(el, {
    ...frame,
    width: 300,
    marks: [line({ x: [0, 10], y: [0.25, 0.25], color: RED, label: 'aa' })],
    use: [legend()],
  });
  const first = [...el.querySelectorAll('span')].find(s => s.children.length)!;
  const spot = first.getBoundingClientRect();
  touch(first, spot.left + spot.width / 2, spot.top + spot.height / 2);
  el.remove();
  expect(() => chart.update({ height: 120 })).not.toThrow();
});

test.each(['open', 'closed'] as const)(
  'in a %s shadow root a tapped tooltip and legend entry stay after the finger lifts and are let go on a resize',
  mode => {
    const el = host().attachShadow({ mode }).appendChild(document.createElement('div'));
    let internals!: Internals;
    const chart = plot(el, {
      ...frame,
      width: 300,
      dim: 0.3,
      marks: [
        dots({ x: [5], y: [0.5], r: [3], color: RED, label: 'A' }),
        line({ x: [0, 10], y: [0.25, 0.25], color: RED, width: 4, label: 'bb' }),
      ],
      use: [
        legend({ toggle: false }),
        tooltip({ mode: 'nearest', text: label => `tip ${label}` }),
        c => ((internals = c), { destroy() {} }),
      ],
    });
    const root = el.firstElementChild as HTMLElement;
    const box = root.getBoundingClientRect();
    touch(root, box.left + internals.xPx(5), box.top + internals.yPx(0.5));
    expect(root.innerText).toContain('tip A');
    const entry = [...el.querySelectorAll('span')].find(s => s.children.length)!;
    const spot = entry.getBoundingClientRect();
    touch(entry, spot.left + spot.width / 2, spot.top + spot.height / 2);
    expect(pixel(el, 150, internals.yPx(0.25))[3]).toBeLessThan(100);
    chart.update({ height: 120 });
    expect(pixel(el, 150, internals.yPx(0.25))).toEqual([255, 0, 0, 255]);
  },
);

const three = () => [
  line({ x: [0, 10], y: [0.25, 0.25], color: RED, width: 4, label: 'A' }),
  line({ x: [0, 10], y: [0.5, 0.5], color: RED, width: 4, label: 'B' }),
  line({ x: [0, 10], y: [0.75, 0.75], color: RED, width: 4, label: 'C' }),
];

test('the legend lists a hidden series dimmed and not pressed, and pointing at it focuses nothing', () => {
  const el = host();
  let internals!: Internals;
  plot(el, {
    ...frame,
    width: 300,
    dim: 0.3,
    hidden: ['B'],
    marks: three(),
    use: [legend(), grab(c => (internals = c))],
  });
  const [a, b] = entriesOf(el);
  expect(entriesOf(el).map(s => s.textContent)).toEqual(['A', 'B', 'C']);
  expect(b!.style.opacity).toBe('0.4');
  expect(a!.style.opacity).toBe('');
  expect(b!.getAttribute('aria-pressed')).toBe('false');
  expect(a!.getAttribute('aria-pressed')).toBe('true');
  b!.dispatchEvent(new PointerEvent('pointermove', middleOf(b!)));
  expect(pixel(el, 150, internals.yPx(0.25))).toEqual([255, 0, 0, 255]);
  a!.dispatchEvent(new PointerEvent('pointermove', middleOf(a!)));
  expect(pixel(el, 150, internals.yPx(0.75))[3]).toBeLessThan(100);
});

test('a click on a legend entry hides its series and a second shows it, each reported once, and the resting mouse dims nothing', () => {
  const el = host();
  let internals!: Internals;
  const onHiddenChange = vi.fn();
  plot(el, {
    ...frame,
    width: 300,
    dim: 0.3,
    marks: three(),
    onHiddenChange,
    use: [legend(), grab(c => (internals = c))],
  });
  const b = entriesOf(el)[1]!;
  expect(b.getAttribute('role')).toBe('button');
  expect(b.tabIndex).toBe(0);
  b.dispatchEvent(new PointerEvent('pointermove', middleOf(b)));
  expect(pixel(el, 150, internals.yPx(0.25))[3]).toBeLessThan(100);

  b.dispatchEvent(new MouseEvent('click', middleOf(b)));
  expect(onHiddenChange.mock.calls).toEqual([[['B']]]);
  expect(pixel(el, 150, internals.yPx(0.5))).not.toEqual([255, 0, 0, 255]);
  expect(pixel(el, 150, internals.yPx(0.25))).toEqual([255, 0, 0, 255]);
  expect(b.getAttribute('aria-pressed')).toBe('false');

  entriesOf(el)[1]!.dispatchEvent(new MouseEvent('click', middleOf(b)));
  expect(onHiddenChange.mock.calls).toEqual([[['B']], [[]]]);
  for (const y of [0.25, 0.5, 0.75]) expect(pixel(el, 150, internals.yPx(y))).toEqual([255, 0, 0, 255]);
});

test('a legend entry can be focused with the keyboard, and Enter and Space toggle it', () => {
  const el = host();
  let internals!: Internals;
  plot(el, { ...frame, width: 300, marks: three(), use: [legend(), grab(c => (internals = c))] });
  const b = entriesOf(el)[1]!;
  b.focus();
  expect(document.activeElement).toBe(b);
  const key = (k: string) => {
    const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
    document.activeElement!.dispatchEvent(e);
    return e;
  };
  key('Enter');
  expect(internals.hidden()).toEqual(['B']);
  expect(document.activeElement).toBe(b);
  expect(key(' ').defaultPrevented).toBe(true);
  expect(internals.hidden()).toEqual([]);
  expect(key('a').defaultPrevented).toBe(false);
  expect(internals.hidden()).toEqual([]);
});

test('a legend entry keeps the keyboard focus when hiding its series narrows the y tick labels', () => {
  const el = host();
  plot(el, {
    width: 300,
    height: 300,
    x: { domain: [0, 10], label: '' },
    marks: [
      line({ x: [0, 10], y: [0, 1], color: RED, label: 'A' }),
      line({ x: [0, 10], y: [0, 1000], color: RED, label: 'B' }),
    ],
    use: [legend()],
  });
  const b = entriesOf(el)[1]!;
  const box = b.parentElement!.parentElement!;
  const before = box.style.left;
  b.focus();
  b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  expect(box.style.left).not.toBe(before);
  expect(document.activeElement).toBe(b);
  b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  expect(box.style.left).toBe(before);
  expect(document.activeElement).toBe(b);
});

test('a legend entry keeps the keyboard focus when hiding its series moves the other entry onto its row', () => {
  const el = host();
  plot(el, {
    width: 300,
    height: 300,
    x: { domain: [0, 10], label: '' },
    marks: [
      line({ x: [0, 10], y: [0, 1], color: RED, label: '1'.repeat(13) }),
      line({ x: [0, 10], y: [0, 1e6], color: RED, label: '2'.repeat(14) }),
    ],
    use: [legend()],
  });
  const rows = () => entriesOf(el)[0]!.parentElement!.parentElement!.children.length;
  expect(rows()).toBe(2);
  entriesOf(el)[1]!.focus();
  const key = () =>
    document.activeElement!.dispatchEvent(
      new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }),
    );
  key();
  expect(rows()).toBe(1);
  expect(document.activeElement).toBe(entriesOf(el)[1]);
  key();
  expect(rows()).toBe(2);
  expect(document.activeElement).toBe(entriesOf(el)[1]);
});

test('a tap on a legend entry hides its series and holds no highlight after the finger lifts, while a mouse hover still highlights', () => {
  const el = host();
  let internals!: Internals;
  plot(el, { ...frame, width: 300, dim: 0.3, marks: three(), use: [legend(), grab(c => (internals = c))] });
  const [a, b] = entriesOf(el);
  const { clientX, clientY } = middleOf(b!);
  touch(b!, clientX, clientY);
  expect(pixel(el, 150, internals.yPx(0.25))).toEqual([255, 0, 0, 255]);
  const box = el.firstElementChild!.getBoundingClientRect();
  tap(el, clientX - box.left, clientY - box.top);
  expect(internals.hidden()).toEqual(['B']);
  for (const y of [0.25, 0.75]) expect(pixel(el, 150, internals.yPx(y))).toEqual([255, 0, 0, 255]);
  a!.dispatchEvent(new PointerEvent('pointermove', middleOf(a!)));
  expect(pixel(el, 150, internals.yPx(0.75))[3]).toBeLessThan(100);
});

test('with legend({ toggle: false }) a click on an entry changes nothing and an entry is no button', () => {
  const el = host();
  let internals!: Internals;
  const onHiddenChange = vi.fn();
  plot(el, {
    ...frame,
    width: 300,
    marks: three(),
    onHiddenChange,
    use: [legend({ toggle: false }), grab(c => (internals = c))],
  });
  const b = entriesOf(el)[1]!;
  b.dispatchEvent(new MouseEvent('click', middleOf(b)));
  b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  expect(internals.hidden()).toEqual([]);
  expect(onHiddenChange).not.toHaveBeenCalled();
  expect(['role', 'tabindex', 'aria-pressed'].map(n => b.getAttribute(n))).toEqual([null, null, null]);
});

test("a slice's legend entry does not toggle and still picks its slice out", () => {
  const el = host();
  let internals!: Internals;
  plot(el, {
    ...pie,
    width: 300,
    height: 320,
    dim: 0.2,
    marks: [arcs({ values: [1, 1], colors: [RED, BLUE], labels: ['one', 'two'] })],
    use: [legend(), grab(c => (internals = c))],
  });
  const two = entriesOf(el)[1]!;
  expect(two.getAttribute('role')).toBeNull();
  two.dispatchEvent(new MouseEvent('click', middleOf(two)));
  expect(internals.hidden()).toEqual([]);
  const middle = (el.querySelector('canvas')!.height / devicePixelRatio + 24) / 2;
  two.dispatchEvent(new PointerEvent('pointermove', middleOf(two)));
  expect(pixel(el, 80, middle)).toEqual([0, 0, 255, 255]);
  expect(pixel(el, 220, middle)[3]).toBeLessThan(100);
});

test('destroying a chart removes the document listeners its tooltip and legend added', () => {
  const add = vi.spyOn(document, 'addEventListener');
  const remove = vi.spyOn(document, 'removeEventListener');
  const chart = plot(host(), {
    ...frame,
    marks: [line({ x: [0, 10], y: [0.5, 0.5], color: RED, label: 'a' })],
    use: [legend(), tooltip({ mode: 'nearest', text: label => label })],
  });
  expect(add.mock.calls).toHaveLength(3);
  chart.destroy();
  expect(remove.mock.calls).toEqual(expect.arrayContaining(add.mock.calls));
});

test('the legend follows its entries when they move under a pointer at rest', () => {
  const el = host();
  let internals!: Internals;
  const a = line({ x: [0, 10], y: [0.25, 0.25], color: RED, width: 4, label: 'aa' });
  const b = line({ x: [0, 10], y: [0.75, 0.75], color: RED, width: 4, label: 'bb' });
  const chart = plot(el, {
    ...frame,
    width: 300,
    dim: 0.3,
    marks: [a, b],
    use: [legend(), c => ((internals = c), { destroy() {} })],
  });
  const first = [...el.querySelectorAll('span')].find(s => s.children.length)!;
  const spot = first.getBoundingClientRect();
  const [x, y] = [spot.left + spot.width / 2, spot.top + spot.height / 2];
  first.dispatchEvent(
    new PointerEvent('pointermove', { pointerType: 'mouse', bubbles: true, clientX: x, clientY: y }),
  );
  expect(pixel(el, 150, internals.yPx(0.75))[3]).toBeLessThan(100);

  chart.update({ marks: [b, a] });
  expect(pixel(el, 150, internals.yPx(0.75))).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 150, internals.yPx(0.25))[3]).toBeLessThan(100);

  chart.update({ marks: [line({ x: [0, 10], y: [0.25, 0.25], color: RED, width: 4 })] });
  expect(pixel(el, 150, internals.yPx(0.25))).toEqual([255, 0, 0, 255]);
});

test('a long label on a tick part-way along the axis is kept inside the chart, and no further', () => {
  let chart!: Internals;
  const long = 'x'.repeat(40);
  const el = host();
  plot(el, {
    ...frame,
    width: 300,
    margin: undefined,
    marks: [],
    x: {
      domain: [0, 1],
      label: '',
      scale: () => ({
        lo: 0,
        hi: 1,
        ticks: [
          { value: 0.2, label: long },
          { value: 0.5, label: 'm' },
        ],
      }),
    },
    use: [c => ((chart = c), { destroy() {} })],
  });
  const leftEdge = chart.xPx(0.2) - (measured(getComputedStyle(el).fontFamily, long) / 2 + 4);
  expect(leftEdge).toBeGreaterThanOrEqual(-0.01);
  expect(leftEdge).toBeLessThan(1);
  expect(chart.margin().right).toBe(16);
});

test('two long labels close together on the axis are both kept inside the chart', () => {
  let chart!: Internals;
  const long = 'x'.repeat(140);
  const el = host();
  const half = measured(getComputedStyle(el).fontFamily, long) / 2 + 4;
  plot(el, {
    ...frame,
    width: 1000,
    margin: undefined,
    marks: [],
    x: {
      domain: [0, 1],
      label: '',
      scale: () => ({
        lo: 0,
        hi: 1,
        ticks: [
          { value: 0.4, label: long },
          { value: 0.45, label: long },
        ],
      }),
    },
    use: [c => ((chart = c), { destroy() {} })],
  });
  expect(chart.xPx(0.4) - half).toBeGreaterThanOrEqual(-0.01);
  expect(chart.xPx(0.45) + half).toBeLessThanOrEqual(1000.01);
  expect((el.firstElementChild as HTMLElement).style.visibility).toBe('');
});

test('ticks thin out to fit the axis while the rounded bounds hold still', () => {
  const wide = scale('nice', [3, 97], { length: 800, horizontal: true });
  const narrow = scale('nice', [3, 97], { length: 120, horizontal: true });
  const short = scale('nice', [3, 97], { length: 70, horizontal: false });
  expect(wide.ticks).toEqual([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
  expect(narrow).toEqual({ lo: 0, hi: 100, ticks: [0, 50, 100] });
  expect(short.ticks).toEqual([0, 50, 100]);
  expect(scale('nice', [0, 5_000_000], { length: 300, horizontal: true }).ticks).toEqual([
    0, 2_000_000, 4_000_000,
  ]);

  const days = time({ label: '' });
  const span: [number, number] = [Date.UTC(2026, 0, 1), Date.UTC(2026, 0, 11)];
  expect(days.scale!(days, () => span, { length: 900, horizontal: true }).ticks).toHaveLength(11);
  const fortnight: [number, number] = [Date.UTC(2026, 0, 1), Date.UTC(2026, 0, 15)];
  expect(
    days.scale!(days, () => fortnight, { length: 200, horizontal: true }).ticks.map(t => t.label),
  ).toEqual(['Jan 5', 'Jan 12']);

  const names = band({ label: '', categories: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] });
  expect(names.scale!(names, () => [0, 1], { length: 600, horizontal: true }).ticks).toHaveLength(5);
  expect(
    names.scale!(names, () => [0, 1], { length: 200, horizontal: true }).ticks.map(t => t.label),
  ).toEqual(['Monday', 'Thursday']);
});

test('a chart ticks its axes again when it is resized', () => {
  const el = host();
  const chart = plot(el, { ...frame, width: 600, x: { domain: [0, 100], label: '' }, marks: [] });
  const labels = () =>
    [...el.querySelectorAll('div')].filter(d => !d.children.length && d.textContent).length;
  const many = labels();
  chart.update({ width: 120 });
  expect(labels()).toBeLessThan(many);
  chart.update({ width: 600 });
  expect(labels()).toBe(many);
});

test('a chart redraws at the new density when the screen density changes', () => {
  const was = devicePixelRatio;
  let changed!: () => void;
  vi.spyOn(window, 'matchMedia').mockImplementation(
    () =>
      ({
        addEventListener: (_: string, f: () => void) => void (changed = f),
        removeEventListener() {},
      }) as never,
  );
  const el = host();
  plot(el, { ...frame, marks: [flat(0.55)] });
  const canvas = el.querySelector('canvas')!;
  expect(canvas.width).toBe(100 * was);
  try {
    Object.defineProperty(window, 'devicePixelRatio', { value: was * 2, configurable: true });
    changed();
    expect(canvas.width).toBe(200 * was);
    expect(canvas.style.width).toBe('100px');
    expect(pixel(el, 50, 45)).toEqual([255, 0, 0, 255]);
  } finally {
    Object.defineProperty(window, 'devicePixelRatio', { value: was, configurable: true });
  }
});

test('a horizontal bar reports its value end, and the tooltip is told the row', () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: [bar({ x: [4, 8], y1: [0.1, 0.6], y2: [0.4, 0.9], color: RED })],
    use: [tooltip({ mode: 'nearest', text: (_, x, y, row) => `x ${x} y ${y.toFixed(2)} row ${row}` })],
  });
  expect(hover(el, 20, 25).innerText).toContain('x 8 y 0.75 row 1');
  expect(hover(el, 20, 75).innerText).toContain('x 4 y 0.25 row 0');
});

test('the chart is an image with a label that follows updates, and its tick labels are hidden from readers', () => {
  const el = host();
  const named = (label?: string) => line({ x: [0, 10], y: [0.5, 0.5], color: RED, label });
  const chart = plot(el, { ...frame, marks: [named()] });
  const canvas = el.querySelector('canvas')!;
  expect(canvas.getAttribute('role')).toBe('img');
  expect(canvas.ariaLabel).toBe('Chart');
  expect(el.querySelector('[aria-hidden="true"]')!.textContent).toContain('0');

  chart.update({
    x: { domain: [0, 10], label: 'Day' },
    y: { domain: [0, 1], label: 'Orders' },
    marks: [named('2025'), named('2026')],
  });
  expect(canvas.ariaLabel).toBe('Orders by Day: 2025, 2026');
  chart.update({ description: 'Orders fell in March' });
  expect(canvas.ariaLabel).toBe('Orders fell in March');
});

test('ticks end where numbers run out of precision, and drop to one when two would collide', () => {
  const huge = scale([1e16, 1e16 + 2], [0, 1]);
  expect(huge.ticks.length).toBeLessThan(20);
  expect(new Set(huge.ticks).size).toBe(huge.ticks.length);
  expect(scale([1_000_000, 1_000_010], [0, 1], { length: 20, horizontal: true }).ticks).toHaveLength(1);
  expect(scale([1, 4], [1, 4], { length: 10, horizontal: true }).ticks).toHaveLength(1);

  const axis = time({ label: '' });
  const day: [number, number] = [Date.UTC(2026, 0, 1), Date.UTC(2026, 0, 2)];
  expect(axis.scale!(axis, () => day, { length: 30, horizontal: true }).ticks).toHaveLength(1);
});

test('ticks are chosen for the room the margins and the legend really leave', () => {
  const el = host();
  const labels = () => [...el.querySelectorAll('[aria-hidden] div')].length;
  const chart = plot(el, { ...frame, width: 600, x: { domain: [0, 100], label: '' }, marks: [] });
  const many = labels();
  chart.update({ margin: { ...frame.margin, right: 500 } });
  expect(labels()).toBeLessThan(many);

  const tall = host();
  const named = (i: number) =>
    line({ x: [0, 10], y: [0.5, 0.5], color: RED, label: `a series with a long name ${i}` });
  const count = (use: Options['use']) => {
    tall.replaceChildren();
    plot(tall, { ...frame, width: 200, height: 330, marks: [0, 1, 2, 3, 4].map(named), use });
    return [...tall.querySelectorAll('[aria-hidden] div')].length;
  };
  expect(count([legend()])).toBeLessThan(count([]));
});

test('columns are scanned for an extent only when an axis needs one', () => {
  let reads = 0;
  const counted = new Proxy([0, 10], { get: (a, k) => (k === '0' && reads++, Reflect.get(a, k)) });
  const mark: Mark = {
    type: 'counted',
    color: RED,
    options: {},
    points: 2,
    channels: { x: [counted], y: [counted] },
    places: [],
    prepare: () => ({ paint() {} }),
  };
  const chart = plot(host(), { ...frame, marks: [mark] });
  chart.update({ x: { domain: [0, 5], label: 'renamed' } });
  expect(reads).toBe(0);
  chart.update({ x: { domain: 'nice', label: '' } });
  chart.update({ x: { domain: 'nice', label: 'renamed' } });
  chart.update({ marks: [mark] });
  expect(reads).toBe(1);
});

test('a custom scale whose bounds depend on the room is drawn with the bounds it was last asked for', () => {
  let chart!: Internals;
  let asked = 0;
  plot(host(), {
    ...frame,
    width: 400,
    margin: undefined,
    marks: [],
    x: {
      domain: 'data',
      label: '',
      scale: (_axis, _extent, room) => ({
        lo: 0,
        hi: (asked = room!.length),
        ticks: [{ value: 0, label: '0' }],
      }),
    },
    use: [c => ((chart = c), { destroy() {} })],
  });
  expect(asked).toBe(400 - chart.margin().left - chart.margin().right);
  expect(chart.xPx(asked)).toBeCloseTo(400 - chart.margin().right);
});

test('error bars draw a stem between their ends and a cap across each, upright or lying', () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: [
      errorBars({ x: [2], y1: [0.25], y2: [0.75], color: RED, width: 2, cap: 10 }),
      errorBars({ y: [0.45], x1: [5], x2: [9], color: RED, width: 2, cap: 10 }),
    ],
  });
  expect(pixel(el, 20, 55)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 13, 25)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 27, 75)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 13, 55)[3]).toBe(0);
  expect(pixel(el, 70, 55)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 50, 62)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 90, 48)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 70, 62)[3]).toBe(0);
});

test('fiveNumbers gives the quartiles of each group, interpolated, without what is not a number', () => {
  const stats = fiveNumbers([[5, 1, 3, 2, 4, NaN, Infinity], [10, 20], []]);
  expect(plain(stats)).toEqual({
    min: [1, 10, NaN],
    q1: [2, 12.5, NaN],
    median: [3, 15, NaN],
    q3: [4, 17.5, NaN],
    max: [5, 20, NaN],
  });
});

test('a box spans its quartiles with whiskers to the extremes and answers the tooltip with its median', () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: [
      box({ x: [5], min: [0.1], q1: [0.35], median: [0.55], q3: [0.75], max: [0.95], color: RED, width: 4 }),
    ],
    use: [tooltip({ mode: 'nearest', text: (_, x, y, row) => `median ${y} of row ${row}` })],
  });
  expect(pixel(el, 40, 35)[3]).toBeGreaterThan(40);
  expect(pixel(el, 40, 35)[3]).toBeLessThan(90);
  expect(pixel(el, 40, 35)).toEqual(pixel(el, 60, 58));
  expect(pixel(el, 50, 15)[3]).toBeGreaterThan(150);
  expect(pixel(el, 50, 80)[3]).toBeGreaterThan(150);
  expect(pixel(el, 40, 15)[3]).toBe(0);
  expect(pixel(el, 40, 45)[3]).toBeGreaterThan(200);
  expect(hover(el, 60, 62).innerText).toContain('median 0.55 of row 0');
  expect(hover(el, 60, 15).innerText).not.toContain('median');
});

test('rows with a number missing draw nothing and join nothing', () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: [
      errorBars({ x: [2, 8], y1: [0.25, NaN], y2: [0.45, 0.85], color: RED, width: 3, cap: 10 }),
      box({ x: [5], min: [0.05], q1: [NaN], median: [0.5], q3: [0.7], max: [0.95], color: RED, width: 2 }),
    ],
  });
  expect(pixel(el, 20, 65)).toEqual([255, 0, 0, 255]);
  for (const [x, y] of [
    [55, 35],
    [80, 25],
    [50, 85],
    [50, 15],
  ] as const)
    expect(pixel(el, x, y)[3]).toBe(0);
});

test('an automatic domain leaves out where and between what an incomplete error bar would stand', () => {
  const limits = (mark: Mark) => {
    let chart!: Internals;
    plot(host(), {
      ...frame,
      x: { domain: 'data', label: '' },
      y: { domain: 'data', label: '' },
      marks: [mark],
      use: [c => ((chart = c), { destroy() {} })],
    });
    return chart.domain();
  };
  const at = [0, 1e6, 10];
  for (const [from, to] of [
    [
      [1, NaN, 2],
      [2, 3, 4],
    ],
    [
      [1, 1, 2],
      [2, Infinity, 4],
    ],
  ] as const) {
    expect(limits(errorBars({ x: at, y1: from, y2: to, color: RED }))).toEqual({ x: [0, 10], y: [1, 4] });
    expect(limits(errorBars({ y: at, x1: from, x2: to, color: RED }))).toEqual({ x: [1, 4], y: [0, 10] });
  }
});

test('errorBars reads no more than the first row when made, and keeps the columns it is given when every row is whole or empty', () => {
  let reads = 0;
  const counted = (c: number[]) =>
    new Proxy(c, {
      get(t, k) {
        if (Number(k) > 0) reads++;
        return Reflect.get(t, k) as unknown;
      },
    });
  const at = counted([0, NaN, 10]);
  const from = counted([1, NaN, 2]);
  const to = counted([2, NaN, 4]);
  const upright = errorBars({ x: at, y1: from, y2: to, color: RED });
  const level = errorBars({ y: at, x1: from, x2: to, color: RED });
  expect(reads).toBe(0);
  expect(upright.channels.x[0]).toBe(at);
  expect(upright.channels.y[0]).toBe(from);
  expect(upright.channels.y[1]).toBe(to);
  expect(level.channels.y[0]).toBe(at);
});

test('an automatic x domain makes room for whole boxes, and hovering one dims the other', () => {
  const el = host();
  let chart!: Internals;
  const five = (v: number) => ({
    min: [v - 0.3, v - 0.3],
    q1: [v - 0.1, v - 0.1],
    median: [v, v],
    q3: [v + 0.1, v + 0.1],
    max: [v + 0.3, v + 0.3],
  });
  plot(el, {
    ...frame,
    width: 300,
    dim: 0.2,
    x: { domain: 'data', label: '' },
    marks: [box({ x: [1, 2], ...five(0.55), color: RED, width: 0.6 })],
    use: [tooltip({ mode: 'nearest', text: () => 'tip' }), c => ((chart = c), { destroy() {} })],
  });
  expect(chart.xPx(0.7)).toBeCloseTo(0);
  expect(chart.xPx(2.3)).toBeCloseTo(300);
  const [one, two] = [chart.xPx(1), chart.xPx(2)];
  expect(pixel(el, two - 20, 45)[3]).toBeGreaterThan(200);
  hover(el, one + 20, 40);
  expect(pixel(el, one - 20, 45)[3]).toBeGreaterThan(200);
  expect(pixel(el, two - 20, 45)[3]).toBeLessThan(100);
});

test('fiveNumbers interpolates between huge values of opposite sign', () => {
  expect(fiveNumbers([[-1e308, 1e308]]).median[0]).toBe(0);
});

test('two boxes at the same x are told apart on hover', () => {
  const el = host();
  plot(el, {
    ...frame,
    dim: 0.2,
    marks: [
      box({
        x: [5, 5],
        min: [0.05, 0.6],
        q1: [0.1, 0.65],
        median: [0.25, 0.75],
        q3: [0.35, 0.85],
        max: [0.4, 0.95],
        color: RED,
        width: 4,
      }),
    ],
    use: [tooltip({ mode: 'nearest', text: () => 'tip' })],
  });
  hover(el, 60, 22);
  expect(pixel(el, 40, 25)[3]).toBeGreaterThan(200);
  expect(pixel(el, 40, 75)[3]).toBeLessThan(100);
});

test('values that are not finite do not reach an automatic axis, and huge finite ones are drawn', () => {
  const el = host();
  let chart!: Internals;
  plot(el, {
    ...frame,
    x: { domain: 'data', label: '' },
    y: { domain: [0, 1.1e308], label: '' },
    marks: [
      errorBars({
        x: [1, Infinity, 3],
        y1: [9e307, 9e307, 9e307],
        y2: [1e308, 1e308, 1e308],
        color: RED,
        width: 4,
      }),
    ],
    use: [c => ((chart = c), { destroy() {} })],
  });
  expect(Number.isFinite(chart.xPx(1))).toBe(true);
  expect(chart.xPx(3)).toBeCloseTo(100);
  expect(pixel(el, chart.xPx(1) + 1, chart.yPx(9.5e307))).toEqual([255, 0, 0, 255]);
});

test('a colour scale runs from its first stop to its last', () => {
  const { table } = sequential({ stops: ['#f00', '#00ff00', '#0000ff'] });
  const bytes = (i: number) => [...new Uint8Array(new Uint32Array([table[i]!]).buffer)];
  expect(bytes(0)).toEqual([255, 0, 0, 255]);
  expect(bytes(255)).toEqual([0, 0, 255, 255]);
  expect(bytes(128)[1]).toBeGreaterThan(250);
});

test('a heatmap colours each cell by its value, leaves a missing one empty and answers for the cell hit', () => {
  const el = host();
  const auto = { domain: 'data' as const, label: '' };
  plot(el, {
    ...frame,
    x: auto,
    y: auto,
    marks: [
      heatmap({ values: [0, 10, NaN, 5], columns: 2, color: sequential({ stops: ['#ff0000', '#0000ff'] }) }),
    ],
    use: [tooltip({ mode: 'nearest', text: (_, x, y, row) => `cell ${row} at ${x}, ${y}` })],
  });
  expect(pixel(el, 25, 75)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 75, 75)).toEqual([0, 0, 255, 255]);
  expect(pixel(el, 25, 35)[3]).toBe(0);
  const half = pixel(el, 75, 25);
  expect(half[0]).toBeGreaterThan(100);
  expect(half[2]).toBeGreaterThan(100);
  expect(pixel(el, 52, 75)).toEqual([0, 0, 255, 255]);

  expect(hover(el, 75, 25).innerText).toContain('cell 3 at 1, 1');
  expect(hover(el, 25, 75).innerText).toContain('cell 0 at 0, 0');
  expect(hover(el, 25, 25).innerText).not.toContain('cell');
});

test('a heatmap can be given the outer edges of its grid and a fixed colour domain', () => {
  const el = host();
  plot(el, {
    ...frame,
    x: { domain: [0, 10], label: '' },
    y: { domain: [0, 1], label: '' },
    marks: [
      heatmap({
        values: [5, 5],
        columns: 2,
        x: [0, 5],
        y: [0, 0.5],
        color: sequential({ stops: ['#ff0000', '#0000ff'], domain: [5, 6] }),
      }),
    ],
  });
  expect(pixel(el, 25, 75)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 75, 75)[3]).toBe(0);
  expect(pixel(el, 25, 25)[3]).toBe(0);
});

test('a heatmap squeezed below a pixel a cell still shows a single hot column, and survives a bad column count', () => {
  const el = host();
  const auto = { domain: 'data' as const, label: '' };
  const values = new Float64Array(400);
  values[200] = 1;
  plot(el, {
    ...frame,
    x: auto,
    y: auto,
    marks: [heatmap({ values, columns: 400, color: sequential({ stops: ['#000000', '#ff0000'] }) })],
  });
  expect(pixel(el, 50, 55)[0]).toBeGreaterThan(20);
  expect(pixel(el, 20, 55)[0]).toBe(0);

  for (const columns of [0, 1.5, NaN]) {
    expect(() => plot(host(), { ...frame, marks: [heatmap({ values: [1, 2], columns })] })).not.toThrow();
  }
});

test('hover and paint agree on which cell a point belongs to', () => {
  const el = host();
  const auto = { domain: 'data' as const, label: '' };
  plot(el, {
    ...frame,
    x: auto,
    y: auto,
    marks: [heatmap({ values: [0, 1, 0], columns: 3, color: sequential({ stops: ['#ff0000', '#0000ff'] }) })],
    use: [tooltip({ mode: 'nearest', text: (_, x, y, row) => `cell ${row}` })],
  });
  expect(pixel(el, 32, 55)).toEqual([255, 0, 0, 255]);
  expect(hover(el, 32, 55).innerText).toContain('cell 0');
  expect(pixel(el, 34, 55)).toEqual([0, 0, 255, 255]);
  expect(hover(el, 34, 55).innerText).toContain('cell 1');
});

test('a heatmap draws only what is in view, however large or sparse the grid', () => {
  const el = host();
  const one = sequential({ stops: ['#ff0000', '#ff0000'] });
  expect(() =>
    plot(el, {
      ...frame,
      x: { domain: [0, 1], label: '' },
      marks: [heatmap({ values: [1], columns: 1e9, color: one })],
    }),
  ).not.toThrow();
  const wide = host();
  const values = new Float64Array(1_000_000).fill(1);
  plot(wide, {
    ...frame,
    x: { domain: [499_995, 500_005], label: '' },
    y: { domain: [-0.5, 0.5], label: '' },
    marks: [heatmap({ values, columns: 1_000_000, color: one })],
  });
  expect(pixel(wide, 50, 55)).toEqual([255, 0, 0, 255]);
  for (const columns of [Infinity, -3]) {
    expect(() => plot(host(), { ...frame, marks: [heatmap({ values: [1, 2], columns })] })).not.toThrow();
  }
  expect(sequential({ stops: [] }).table).toHaveLength(256);
});

test('a heatmap answers for the cell a pixel shows, and for its grid given backwards', () => {
  const auto = { domain: 'data' as const, label: '' };
  const use = () => [
    tooltip({
      mode: 'nearest' as const,
      text: (_: string, x: number, y: number, row?: number) => `cell ${row}`,
    }),
  ];
  const shared = host();
  const values = new Float64Array(400);
  values.set([NaN, 1, 0, 0]);
  plot(shared, {
    ...frame,
    x: auto,
    y: auto,
    marks: [heatmap({ values, columns: 400, color: sequential({ stops: ['#000000', '#ff0000'] }) })],
    use: use(),
  });
  expect(pixel(shared, 0, 55)).toEqual([255, 0, 0, 255]);
  expect(hover(shared, 0, 55).innerText).toContain('cell 1');

  const back = host();
  plot(back, {
    ...frame,
    x: { domain: [0, 2], label: '' },
    y: { domain: [0, 1], label: '' },
    marks: [
      heatmap({
        values: [0, 1],
        columns: 2,
        x: [2, 0],
        y: [0, 1],
        color: sequential({ stops: ['#ff0000', '#0000ff'] }),
      }),
    ],
    use: use(),
  });
  expect(pixel(back, 25, 55)).toEqual([0, 0, 255, 255]);
  expect(hover(back, 25, 55).innerText).toContain('cell 1');
  expect(pixel(back, 75, 55)).toEqual([255, 0, 0, 255]);
  expect(hover(back, 75, 55).innerText).toContain('cell 0');
  expect(hover(back, 75, 0).innerText).toContain('cell 0');
  expect(hover(back, 75, 100).innerText).toContain('cell 0');
});

test('hovering a heatmap cell dims the others, and colours span even the widest domain', () => {
  const el = host();
  const auto = { domain: 'data' as const, label: '' };
  plot(el, {
    ...frame,
    dim: 0.2,
    x: auto,
    y: auto,
    marks: [heatmap({ values: [1, 1], columns: 2, color: sequential({ stops: ['#ff0000', '#ff0000'] }) })],
    use: [tooltip({ mode: 'nearest', text: () => 'tip' })],
  });
  hover(el, 25, 55);
  expect(pixel(el, 25, 55)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 75, 55)[3]).toBeLessThan(100);

  const huge = host();
  plot(huge, {
    ...frame,
    x: auto,
    y: auto,
    marks: [
      heatmap({
        values: [-1e308, 0, 1e308],
        columns: 3,
        color: sequential({ stops: ['#ff0000', '#00ff00', '#0000ff'], domain: [-1e308, 1e308] }),
      }),
    ],
  });
  expect(pixel(huge, 15, 55)).toEqual([255, 0, 0, 255]);
  expect(pixel(huge, 50, 55)[1]).toBeGreaterThan(250);
  expect(pixel(huge, 85, 55)).toEqual([0, 0, 255, 255]);
});

const BLUE = '#0000ff';
const GREEN = '#00ff00';
const pie = {
  width: 100,
  height: 100,
  margin: { top: 0, right: 0, bottom: 0, left: 0 },
  frame: 'polar' as const,
};

test('slices start at twelve and run clockwise, each as wide as its share', () => {
  const el = host();
  plot(el, { ...pie, marks: [arcs({ values: [1, 1, 2], colors: [RED, BLUE, GREEN] })] });
  expect(pixel(el, 70, 30)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 70, 70)).toEqual([0, 0, 255, 255]);
  expect(pixel(el, 25, 50)).toEqual([0, 255, 0, 255]);
  expect(pixel(el, 3, 3)[3]).toBe(0);
  expect(el.querySelectorAll('[aria-hidden] div')).toHaveLength(2);
  expect(el.querySelector('[aria-hidden]')!.textContent).toBe('');
});

test('a frame without axes centres the pie with the same margin all round', () => {
  let chart!: Internals;
  plot(host(), {
    width: 200,
    height: 120,
    frame: 'polar',
    marks: [arcs({ values: [1], colors: [RED] })],
    use: [c => ((chart = c), { destroy() {} })],
  });
  expect(chart.margin()).toEqual({ top: 8, right: 8, bottom: 8, left: 8 });
});

test('one slice fills the pie or the ring; slices worth nothing draw nothing', () => {
  const whole = host();
  plot(whole, { ...pie, marks: [arcs({ values: [0, 5, -2, NaN], colors: [BLUE, RED, GREEN, GREEN] })] });
  for (const [x, y] of [
    [50, 50],
    [50, 10],
    [10, 50],
    [50, 90],
    [90, 50],
  ] as const) {
    expect(pixel(whole, x, y)).toEqual([255, 0, 0, 255]);
  }
  const ring = host();
  plot(ring, { ...pie, marks: [arcs({ values: [3], colors: [RED], inner: 0.5 })] });
  expect(pixel(ring, 50, 50)[3]).toBe(0);
  expect(pixel(ring, 50, 10)).toEqual([255, 0, 0, 255]);
  expect(pixel(ring, 50, 90)).toEqual([255, 0, 0, 255]);

  const none = host();
  expect(() =>
    plot(none, {
      ...pie,
      marks: [arcs({ values: [0, 0], colors: [RED] }), arcs({ values: [], colors: [] })],
    }),
  ).not.toThrow();
  expect(pixel(none, 50, 30)[3]).toBe(0);
});

const ringed = { ...pie, margin: { top: 10, right: 10, bottom: 10, left: 10 } };

test('arcs({ stroke, strokeWidth }) outlines each slice, its rim whole past the plot; strokeWidth 0 outlines none', () => {
  const drawn = (o: Partial<ArcsOptions>) => {
    const el = host();
    plot(el, { ...ringed, marks: [arcs({ values: [1, 1], colors: [RED, BLUE], ...o })] });
    return el;
  };
  const el = drawn({ stroke: GREEN, strokeWidth: 2 });
  expect([pixel(el, 88, 50), pixel(el, 89, 50), pixel(el, 90, 50), pixel(el, 91, 50)[3]]).toEqual([
    RED_PIXEL,
    GREEN_PIXEL,
    GREEN_PIXEL,
    0,
  ]);
  expect([pixel(el, 9, 50), pixel(el, 10, 50), pixel(el, 30, 50)]).toEqual([
    GREEN_PIXEL,
    GREEN_PIXEL,
    BLUE_PIXEL,
  ]);
  expect([pixel(el, 50, 30), pixel(el, 50, 70)]).toEqual([GREEN_PIXEL, GREEN_PIXEL]);
  for (const o of [{}, { stroke: GREEN, strokeWidth: 0 }]) {
    const plain = drawn(o);
    expect([pixel(plain, 89, 50), pixel(plain, 90, 50)[3], pixel(plain, 9, 50)[3]]).toEqual([
      RED_PIXEL,
      0,
      0,
    ]);
  }
});

test.each([0, 0.5])('one slice outlined, with inner %s, is drawn without a side at twelve', inner => {
  const el = host();
  plot(el, {
    ...ringed,
    marks: [arcs({ values: [0, 1, 0], colors: ['none'], stroke: GREEN, strokeWidth: 2, inner })],
  });
  const rim = [pixel(el, 50, 9), pixel(el, 50, 89), pixel(el, 9, 50)];
  expect(rim.every(([r, g, b, a]) => r === 0 && g === 255 && b === 0 && a! > 200)).toBe(true);
  expect([pixel(el, 50, 20)[3], pixel(el, 50, 50)[3]]).toEqual([0, 0]);
  expect(pixel(el, 50, 29)[3]! > 200).toBe(inner > 0);
});

test('arcs({ stroke }) outlines slices too thin to draw alone, gathered as one', () => {
  const values = [1, ...Array<number>(200).fill(0.005)];
  const rim = (stroke?: string) => {
    const el = host();
    plot(el, { ...ringed, marks: [arcs({ values, colors: [RED, BLUE], stroke })] });
    return pixel(el, 9, 50);
  };
  expect(rim()[3]).toBe(0);
  const [red, green, blue, alpha] = rim(GREEN);
  expect([red, green, blue, alpha! > 0]).toEqual([0, 255, 0, true]);
});

test("a mark's own swatch outlines its legend entry, in a variable's colour", () => {
  const el = host();
  el.style.setProperty('--edge', '#00ff00');
  const drawn = line({ x: [0, 10], y: [0, 1], color: RED, label: 'a' });
  plot(el, { ...frame, marks: [{ ...drawn, swatch: { outline: 'var(--edge)' } }], use: [legend()] });
  const swatch = el.querySelector<HTMLElement>('span > span')!;
  expect([swatch.style.border, getComputedStyle(swatch).width]).toEqual(['1px solid rgb(0, 255, 0)', '10px']);
});

test.each([-1, NaN, Infinity, '1' as unknown as number, null as unknown as number])(
  'arcs({ strokeWidth: %s }) throws',
  strokeWidth => {
    expect(() => arcs({ values: [1], colors: [RED], strokeWidth })).toThrow('strokeWidth takes 0 or more');
  },
);

test("a slice coloured 'none' is not filled, sweep or not, still answers the pointer, and its legend swatch is an outline", () => {
  const slices = (o: Partial<ArcsOptions>) =>
    arcs({ values: [1, 1], colors: ['none', BLUE], labels: ['a', 'b'], stroke: GREEN, strokeWidth: 2, ...o });
  for (const sweep of [undefined, 0.2]) {
    const el = host();
    plot(el, {
      ...ringed,
      marks: [slices({ sweep })],
      use: [tooltip({ mode: 'nearest', text: (_, x, y, row) => `slice ${row}` })],
    });
    expect([pixel(el, 70, 50)[3], pixel(el, 89, 50)]).toEqual([0, GREEN_PIXEL]);
    expect(pixel(el, 30, 50)[2]).toBe(255);
    expect(hover(el, 70, 50).innerText).toContain('slice 0');
    const listed = host();
    plot(listed, { ...ringed, marks: [slices({ sweep })], use: [legend()] });
    const [none, blue] = [...listed.querySelectorAll<HTMLElement>('span > span')];
    expect([none!.style.border, none!.style.backgroundColor]).toEqual(['1px solid rgb(0, 255, 0)', '']);
    expect([blue!.style.border, blue!.style.backgroundColor]).toEqual(['', 'rgb(0, 0, 255)']);
  }
  const bare = host();
  plot(bare, { ...ringed, marks: [slices({ stroke: undefined })] });
  expect([pixel(bare, 70, 50)[3], pixel(bare, 89, 50)[3], pixel(bare, 30, 50)]).toEqual([0, 0, BLUE_PIXEL]);
  for (const o of [{ stroke: undefined }, { strokeWidth: 0 }]) {
    const listed = host();
    plot(listed, { ...ringed, marks: [slices(o)], use: [legend()] });
    expect(listed.querySelector<HTMLElement>('span > span')!.style.border).toBe('');
  }
});

test('a slice answers the tooltip from its own area, not from the hole, and holds its starting edge', () => {
  const el = host();
  let chart!: Internals;
  plot(el, {
    ...pie,
    marks: [arcs({ values: [1, 1, 2], colors: [RED, BLUE, GREEN], inner: 0.4 })],
    use: [
      tooltip({ mode: 'nearest', text: (_, x, y, row) => `slice ${row}` }),
      c => ((chart = c), { destroy() {} }),
    ],
  });
  expect(hover(el, 70, 30).innerText).toContain('slice 0');
  expect(hover(el, 70, 70).innerText).toContain('slice 1');
  expect(hover(el, 20, 50).innerText).toContain('slice 2');
  expect(hover(el, 50, 50).innerText).not.toContain('slice');
  expect(hover(el, 2, 2).innerText).not.toContain('slice');
  expect(chart.hit(90, 50, 20)!.row).toBe(1);
  expect(chart.hit(50, 5, 20)!.row).toBe(0);

  const first = chart.hit(70, 30, 20)!;
  const [x, y] = [chart.xPx(first.x), chart.yPx(first.y)];
  expect(x).toBeCloseTo(50 + Math.SQRT1_2 * 35);
  expect(y).toBeCloseTo(50 - Math.SQRT1_2 * 35);
});

test('the legend lists the slices and pointing at one picks it out, also after new values', () => {
  const el = host();
  const slices = (values: number[]) => arcs({ values, colors: [RED, BLUE], labels: ['one', 'two'] });
  const chart = plot(el, {
    ...pie,
    width: 300,
    height: 320,
    dim: 0.2,
    marks: [slices([1, 1])],
    use: [legend()],
  });
  const items = () => [...el.querySelectorAll('span')].filter(s => s.children.length);
  expect(items().map(s => s.textContent)).toEqual(['one', 'two']);

  const canvas = el.querySelector('canvas')!;
  const middle = (canvas.height / devicePixelRatio + 24) / 2;
  items()[1]!.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', bubbles: true }));
  expect(pixel(el, 80, middle)).toEqual([0, 0, 255, 255]);
  expect(pixel(el, 220, middle)[3]).toBeLessThan(100);

  el.firstElementChild!.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse' }));
  chart.update({ marks: [slices([3, 1])] });
  items()[0]!.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', bubbles: true }));
  expect(pixel(el, 220, middle)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 80, 60)[3]).toBeLessThan(100);
});

test('the tooltip names and colours the slice that was hit', () => {
  const el = host();
  plot(el, {
    ...pie,
    marks: [arcs({ values: [1, 1], colors: [RED, BLUE], labels: ['right', 'left'] })],
    use: [tooltip({ mode: 'nearest', text: label => label })],
  });
  expect(hover(el, 25, 50).innerText).toContain('left');
  expect(swatchOf(tipRow(el, 'left'))!.style.backgroundColor).toBe('rgb(0, 0, 255)');
});

test.each(['none', 'scale(0.5)'])(
  'a tooltip wider than half the chart stays inside it wherever the pointer is, transform %s',
  transform => {
    const el = host();
    el.style.transform = transform;
    el.style.transformOrigin = '0 0';
    const scale = transform === 'none' ? 1 : 0.5;
    const text = (x: number) => `a tooltip of twenty at ${x}`;
    const at = [0.1, 4.5, 5.5, 9.9];
    plot(el, {
      ...frame,
      width: 200,
      marks: [dots({ x: at, y: at.map(() => 0.5), r: at.map(() => 3), color: RED, label: 'A' })],
      use: [tooltip({ mode: 'nearest', text: (_, x) => text(x) })],
    });
    for (const x of at) {
      const root = hover(el, x * 20 * scale, 50 * scale);
      const box = root.getBoundingClientRect();
      const tip = tipRow(el, text(x))!.parentElement!.getBoundingClientRect();
      expect(tip.width).toBeGreaterThan(box.width / 2);
      expect(tip.width).toBeLessThan(box.width);
      expect(tip.left).toBeGreaterThanOrEqual(box.left);
      expect(tip.right).toBeLessThanOrEqual(box.right);
    }
  },
);

test('a tooltip with text wider than the chart wraps inside it at either edge, even under nowrap', () => {
  const el = host();
  el.style.whiteSpace = 'nowrap';
  const text = 'a tooltip whose text is far wider than this narrow chart';
  plot(el, {
    ...frame,
    marks: [dots({ x: [0.1, 9.9], y: [0.5, 0.5], r: [3, 3], color: RED, label: 'A' })],
    use: [tooltip({ mode: 'nearest', text: () => text })],
  });
  for (const px of [1, 99]) {
    const box = hover(el, px, 50).getBoundingClientRect();
    const row = tipRow(el, text)!;
    const tip = row.parentElement!.getBoundingClientRect();
    expect(tip.left).toBeGreaterThanOrEqual(box.left);
    expect(tip.right).toBeLessThanOrEqual(box.right);
    expect(tip.top).toBeGreaterThanOrEqual(box.top);
    expect(tip.bottom).toBeLessThanOrEqual(box.bottom);
    expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
  }
});

test('a tooltip taller than the chart is cut off at its bottom', () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: Array.from({ length: 12 }, (_, i) =>
      line({ x: [0, 10], y: [i / 12, i / 12], color: RED, label: `series ${i}` }),
    ),
    use: [tooltip({ mode: 'x', title: x => `x=${x.toFixed(0)}`, value: y => y.toFixed(1) })],
  });
  const box = hover(el, 50, 50).getBoundingClientRect();
  const tip = textOf(el, 'x=5').parentElement!.getBoundingClientRect();
  expect(tip.top).toBeGreaterThanOrEqual(box.top);
  expect(tip.bottom).toBeLessThanOrEqual(box.bottom);
});

test('the x tooltip samples each line at its own x, and gives a dash where a line has no sample', () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: [
      line({ x: [0, 10], y: [0, 1], color: RED, label: 'A' }),
      line({ x: [2, 3, 6], y: [1, 0.9, 0.1], color: RED, label: 'B' }),
    ],
    use: [tooltip({ mode: 'x', title: () => 'at', value: y => y.toFixed(1) })],
  });
  const root = hover(el, 40, 50);
  expect(root.innerText).toContain('A: 0.4');
  expect(root.innerText).toContain('B: 0.6');
  for (const px of [10, 80]) {
    hover(el, px, 50);
    expect(root.innerText).toContain(`A: ${(px / 100).toFixed(1)}`);
    expect(root.innerText).toContain('B: –');
  }
});

test('two points at the same place give one tooltip, the one drawn on top', () => {
  const at = (label: string, color: string) => dots({ x: [5], y: [0.5], r: [3], color, label });
  for (const [below, above] of [
    [at('A', RED), at('B', BLUE)],
    [at('B', BLUE), at('A', RED)],
  ]) {
    const el = host();
    plot(el, {
      ...frame,
      marks: [below!, above!],
      use: [tooltip({ mode: 'nearest', text: label => label })],
    });
    hover(el, 50, 50);
    expect(el.querySelectorAll('canvas')).toHaveLength(1);
    expect(tipOf(el)()).toBe(true);
    expect(tipRowsOf(el).map(r => r.textContent)).toEqual([above!.label]);
    expect(swatchOf(tipRow(el, above!.label!))!.style.backgroundColor).toBe(
      above!.color === RED ? 'rgb(255, 0, 0)' : 'rgb(0, 0, 255)',
    );
  }
});

test('a heatmap squeezed to a fraction of a pixel a cell still shows its peak', () => {
  const el = host();
  plot(el, {
    ...frame,
    y: { domain: [0, 1], label: '' },
    marks: [
      heatmap({
        values: [0, 1, 0, 0],
        columns: 4,
        x: [0, 0.22 / devicePixelRatio],
        y: [0, 1],
        color: sequential({ stops: ['#000000', '#ff0000'] }),
      }),
    ],
  });
  const reds = [0, 1, 2].map(px => pixel(el, px / devicePixelRatio, 55)[0]!);
  expect(Math.max(...reds)).toBe(255);
});

test('a colour domain of the smallest possible width still spans the colours', () => {
  const el = host();
  const auto = { domain: 'data' as const, label: '' };
  plot(el, {
    ...frame,
    x: auto,
    y: auto,
    marks: [
      heatmap({
        values: [0, Number.MIN_VALUE],
        columns: 2,
        color: sequential({ stops: ['#ff0000', '#0000ff'] }),
      }),
    ],
  });
  expect(pixel(el, 25, 55)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 75, 55)).toEqual([0, 0, 255, 255]);
});

test('slices of enormous values still share the pie, and labels beyond the slices are dropped', () => {
  const el = host();
  const mark = arcs({ values: [1e308, 1e308], colors: [RED, BLUE], labels: ['a', 'b', 'c'] });
  plot(el, { ...pie, marks: [mark] });
  expect(pixel(el, 75, 50)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 25, 50)).toEqual([0, 0, 255, 255]);
  expect(mark.entries).toHaveLength(2);
});

test('pointing at a slice in the legend picks it out among other series too', () => {
  const el = host();
  let chart!: Internals;
  plot(el, {
    ...pie,
    width: 300,
    height: 324,
    dim: 0.2,
    marks: [
      bar({ x1: [0.4], x2: [0.6], y1: [0.4], y2: [0.6], color: GREEN, label: 'core' }),
      arcs({ values: [1, 1], colors: [RED, BLUE], labels: ['right', 'left'], group: '0/0', inner: 0.5 }),
      line({ x: [0, 1], y: [0.02, 0.02], color: GREEN, label: 'other', group: '1/0' }),
    ],
    use: [legend(), c => ((chart = c), { destroy() {} })],
  });
  const items = [...el.querySelectorAll('span')].filter(s => s.children.length);
  expect(items.map(s => s.textContent)).toEqual(['core', 'right', 'left', 'other']);
  const y = chart.yPx(0.5);
  const [right, left, centre] = [chart.xPx(0.9), chart.xPx(0.1), chart.xPx(0.5)];

  items[1]!.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', bubbles: true }));
  expect(pixel(el, right, y)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, left, y)[3]).toBeLessThan(100);
  expect(pixel(el, centre, y)[3]).toBeLessThan(100);

  items[0]!.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', bubbles: true }));
  expect(pixel(el, centre, y)).toEqual([0, 255, 0, 255]);
  expect(pixel(el, right, y)[3]).toBeLessThan(100);
});

test('a pie is revealed by a sweep from twelve round the clock', () => {
  fakeClock();
  const el = host();
  plot(el, { ...pie, marks: [arcs({ values: [1], colors: [RED] })], use: [animate({ duration: 600 })] });
  expect(pixel(el, 70, 30)[3]).toBe(0);
  vi.advanceTimersByTime(150);
  expect(pixel(el, 70, 30)).toEqual(RED_PIXEL);
  expect(pixel(el, 30, 70)[3]).toBe(0);
  expect(pixel(el, 30, 30)[3]).toBe(0);
  vi.advanceTimersByTime(600);
  expect(pixel(el, 30, 30)).toEqual(RED_PIXEL);
});

test('the WebGL layer dims with the rest when a slice is picked out, and is swept in a frame without axes', () => {
  fakeClock();
  const el = host();
  const n = 30_000;
  const centre = dots({
    x: new Float64Array(n).fill(0.5),
    y: new Float64Array(n).fill(0.5),
    r: new Float64Array(n).fill(4),
    color: GREEN,
    label: 'cloud',
  });
  let chart!: Internals;
  plot(el, {
    ...pie,
    width: 300,
    height: 324,
    dim: 0.2,
    marks: [
      arcs({ values: [1, 1], colors: [RED, BLUE], labels: ['right', 'left'], group: 'pie', inner: 0.5 }),
      centre,
    ],
    use: [legend(), animate({ duration: 400 }), c => ((chart = c), { destroy() {} })],
  });
  const layer = el.querySelectorAll('canvas')[1]!;
  expect(layer.style.clipPath).toContain('polygon');
  vi.advanceTimersByTime(100);
  expect(layer.style.clipPath).toContain('polygon');
  vi.advanceTimersByTime(400);
  expect(layer.style.clipPath).toBe('inset(20px 0px 0px)');

  const [x, y] = [chart.xPx(0.5), chart.yPx(0.5)];
  expect(pixel(el, x, y, 1)).toEqual([0, 255, 0, 255]);
  const right = [...el.querySelectorAll('span')].find(s => s.textContent === 'right')!;
  right.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', bubbles: true }));
  vi.advanceTimersByTime(200);
  expect(pixel(el, x, y, 1)[3]).toBeLessThan(100);
});

test('the sweep over the WebGL layer takes in each corner of a wide plot as it passes it', () => {
  const el = host();
  const n = 30_000;
  let chart!: Internals;
  plot(el, {
    ...pie,
    width: 1000,
    marks: [
      dots({
        x: new Float64Array(n).fill(0.5),
        y: new Float64Array(n).fill(0.5),
        r: new Float64Array(n).fill(2),
        color: RED,
      }),
    ],
    use: [c => ((chart = c), { destroy() {} })],
  });
  const layer = el.querySelectorAll('canvas')[1]!;
  const points = () => (layer.style.clipPath.match(/-?[\d.e-]+px/g) ?? []).map(parseFloat).map(Math.round);
  chart.reveal(0.25);
  expect(points()).toEqual([500, 50, 500, 0, 1000, 0, 1000, 50]);
  chart.reveal(0.6);
  expect(points()).toEqual([500, 50, 500, 0, 1000, 0, 1000, 100, 464, 100]);
  chart.reveal(1);
  expect(layer.style.clipPath).toBe('inset(0px)');
});

const labelsOf = (el: HTMLElement) =>
  [...el.querySelectorAll('div')].filter(
    d => !d.children.length && /%|\w/.test(d.textContent ?? '') && d.style.lineHeight,
  );
const leadersOf = (el: HTMLElement) =>
  [...el.querySelectorAll('div')].filter(d => d.style.transform.startsWith('rotate'));
// A leader's two ends, and a label's box, in CSS pixels.
const endsOf = (d: HTMLElement) => {
  const [l, t, w] = [d.style.left, d.style.top, d.style.width].map(parseFloat) as [number, number, number];
  const a = parseFloat(d.style.transform.slice('rotate('.length));
  const [dx, dy] = [(Math.cos(a) * w) / 2, (Math.sin(a) * w) / 2];
  return [l + w / 2 - dx, t - dy, l + w / 2 + dx, t + dy] as const;
};
const textBox = (d: HTMLElement) => {
  const [l, t, w, h] = [d.style.left, d.style.top, d.style.width, d.style.lineHeight].map(
    parseFloat,
  ) as number[];
  return { l: l!, t: t!, r: l! + w!, b: t! + h! };
};
const labelNamed = (el: HTMLElement, text: string) => labelsOf(el).find(d => d.textContent === text)!;

test('slices carry their share where it fits, and outside where it does not', () => {
  const el = host();
  plot(el, {
    ...pie,
    width: 300,
    height: 300,
    marks: [arcs({ values: [70, 28, 2], colors: [RED, BLUE, GREEN], text: true })],
  });
  const labels = labelsOf(el);
  expect(labels.map(d => d.textContent)).toEqual(['70%', '28%', '2%']);
  expect(leadersOf(el)).toHaveLength(1);
  const big = labels[0]!;
  expect(big.style.color).toBe('rgb(255, 255, 255)');
  expect(parseFloat(big.style.left) + parseFloat(big.style.width) / 2).toBeGreaterThan(150);

  const own = host();
  plot(own, {
    ...pie,
    width: 300,
    height: 300,
    marks: [
      arcs({
        values: [1, 1],
        colors: [RED, BLUE],
        text: row => ['left', 'a far longer name than fits in here at all'][1 - row]!,
      }),
    ],
  });
  expect(labelsOf(own).map(d => d.textContent)).toEqual(['left']);
});

test("a mark's labels are placed in CSS pixels whatever the density, dropped where they collide or leave the chart, and follow updates", () => {
  const noted = (labels: { x: number; y: number; text: string; priority?: number }[]): Mark => ({
    type: 'noted',
    color: RED,
    options: { labels },
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare: ({ dpr }) => ({ paint() {}, labels: labels.map(l => ({ ...l, x: l.x * dpr, y: l.y * dpr })) }),
  });
  const el = host();
  const chart = plot(el, {
    ...frame,
    width: 300,
    marks: [
      noted([
        { x: 100, y: 50, text: 'first' },
        { x: 110, y: 52, text: 'second', priority: 1 },
        { x: 295, y: 50, text: 'off the edge' },
        { x: 200, y: 20, text: 'third' },
      ]),
    ],
  });
  expect(labelsOf(el).map(d => d.textContent)).toEqual(['second', 'third']);
  const left = () => labelsOf(el).map(d => d.style.left);
  const before = left();

  const was = devicePixelRatio;
  let changed!: () => void;
  vi.spyOn(window, 'matchMedia').mockImplementation(
    () =>
      ({
        addEventListener: (_: string, f: () => void) => void (changed = f),
        removeEventListener() {},
      }) as never,
  );
  const dense = host();
  plot(dense, { ...frame, width: 300, marks: [noted([{ x: 200, y: 20, text: 'third' }])] });
  try {
    Object.defineProperty(window, 'devicePixelRatio', { value: was * 2, configurable: true });
    changed();
    expect(labelsOf(dense).map(d => d.style.left)).toEqual([before[1]]);
  } finally {
    Object.defineProperty(window, 'devicePixelRatio', { value: was, configurable: true });
  }

  chart.update({ marks: [noted([{ x: 100, y: 50, text: 'only' }])] });
  expect(labelsOf(el).map(d => d.textContent)).toEqual(['only']);
  chart.update({ marks: [] });
  expect(labelsOf(el)).toHaveLength(0);
});

test('a label appears when the reveal has uncovered all of it, as the pixel under it does', () => {
  fakeClock();
  const el = host();
  const noted: Mark = {
    type: 'noted',
    color: RED,
    options: {},
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare: ({ ctx, dpr }) => ({
      paint() {
        ctx.fillStyle = RED;
        ctx.fillRect(140 * dpr, 40 * dpr, 20 * dpr, 20 * dpr);
      },
      labels: [{ x: 150 * dpr, y: 50 * dpr, text: 'here' }],
    }),
  };
  const chart = plot(el, { ...frame, width: 300, marks: [noted], use: [animate({ duration: 600 })] });
  const label = labelsOf(el)[0]!;
  expect(label.style.visibility).toBe('hidden');
  vi.advanceTimersByTime(60);
  expect(pixel(el, 150, 45)[3]).toBe(0);
  expect(label.style.visibility).toBe('hidden');
  chart.update({});
  expect(label.style.visibility).toBe('hidden');
  vi.advanceTimersByTime(600);
  expect(pixel(el, 150, 45)).toEqual(RED_PIXEL);
  expect(label.style.visibility).toBe('');
});

const blank = {
  width: 100,
  height: 100,
  margin: { top: 0, right: 0, bottom: 0, left: 0 },
  frame: 'blank' as const,
};
const labelled = (
  labels: { x: number; y: number; text: string; scale?: number }[],
  extra: Partial<Mark> = {},
): Mark => ({
  type: 'labelled',
  color: RED,
  options: { labels },
  points: 0,
  channels: { x: [], y: [] },
  places: [],
  prepare: ({ ctx, dpr }) => ({
    paint() {
      ctx.fillStyle = RED;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    },
    labels: labels.map(l => ({ ...l, x: l.x * dpr, y: l.y * dpr })),
  }),
  ...extra,
});

test('a chart drawn part revealed is uncovered the same way on the canvas as for its labels', () => {
  const el = host();
  plot(el, {
    ...blank,
    marks: [
      labelled(
        [
          { x: 50, y: 20, text: 'top' },
          { x: 50, y: 80, text: 'low' },
        ],
        { reveal: 'down' },
      ),
    ],
    use: [chart => (chart.onPaint(draw => draw(0.5)), { destroy() {} })],
  });
  expect(pixel(el, 80, 25)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 20, 75)[3]).toBe(0);
  expect(labelsOf(el).map(d => [d.textContent, d.style.visibility])).toEqual([
    ['top', ''],
    ['low', 'hidden'],
  ]);
});

test('a label waits for the last wedge of a sweep to pass, and one at the edge of the plot is not kept waiting', () => {
  let chart!: Internals;
  const capture = (c: Internals) => ((chart = c), { destroy() {} });
  const round = host();
  plot(round, { ...pie, marks: [labelled([{ x: 50, y: 30, text: 'wide' }])], use: [capture] });
  chart.reveal(0.98);
  expect(labelsOf(round)[0]!.style.visibility).toBe('hidden');
  chart.reveal(1);
  expect(labelsOf(round)[0]!.style.visibility).toBe('');

  const across = host();
  plot(across, { ...blank, marks: [labelled([{ x: 20, y: 92, text: 'ab' }])], use: [capture] });
  chart.reveal(0.5);
  expect(labelsOf(across)[0]!.style.visibility).toBe('');
  chart.reveal(0.2);
  expect(labelsOf(across)[0]!.style.visibility).toBe('hidden');
});

test('a ring too thin to hold its label writes it outside', () => {
  const el = host();
  let layout!: Layout;
  plot(el, {
    ...pie,
    width: 300,
    height: 300,
    marks: [arcs({ values: [1], colors: [RED], inner: 0.99, text: true })],
    onLayout: l => (layout = l),
  });
  const [thin] = labelsOf(el);
  expect(thin!.textContent).toBe('100%');
  expect(textBox(thin!).r).toBeLessThan(layout.cx! - layout.r!);
  const thick = host();
  plot(thick, {
    ...pie,
    width: 300,
    height: 300,
    marks: [arcs({ values: [1], colors: [RED], inner: 0.5, text: true })],
  });
  expect(labelsOf(thick).map(d => d.textContent)).toEqual(['100%']);
});

const circleOf = (l: Layout) => [l.cx!, l.cy!, l.r!] as const;
const laidPie = (mark: Mark, o: Partial<Options> = {}) => {
  const el = uiHost();
  let layout!: Layout;
  let chart!: Internals;
  const ref = plot(el, {
    ...pie,
    width: 300,
    height: 300,
    marks: [mark],
    onLayout: l => (layout = l),
    use: [c => ((chart = c), { destroy() {} })],
    ...o,
  });
  return { el, ref, chart, circle: () => circleOf(layout), layout: () => layout };
};

test('a share with no room is written outside its slice on its side, at the end of a leader from the rim', () => {
  const { el, circle } = laidPie(arcs({ values: [2, 96, 2], colors: [RED, BLUE, GREEN], text: true }));
  const [cx, cy, r] = circle();
  expect(r).toBeLessThan(150);
  const [big, right, left] = labelsOf(el);
  expect([big, right, left].map(d => d!.textContent)).toEqual(['96%', '2%', '2%']);
  const inside = textBox(big!);
  expect(Math.hypot((inside.l + inside.r) / 2 - cx, (inside.t + inside.b) / 2 - cy)).toBeLessThan(r);
  expect(textBox(right!).l).toBeGreaterThan(cx + r);
  expect(textBox(left!).r).toBeLessThan(cx - r);
  const leaders = leadersOf(el).map(endsOf);
  expect(leaders).toHaveLength(2);
  for (const [[x1, y1, x2, y2], label] of [
    [leaders[0]!, textBox(right!)],
    [leaders[1]!, textBox(left!)],
  ] as const) {
    expect(Math.hypot(x1 - cx, y1 - cy)).toBeCloseTo(r, 0);
    expect(y1).toBeLessThan(cy);
    expect(y2).toBeCloseTo((label.t + label.b) / 2, 0);
    expect(Math.min(Math.abs(x2 - label.l), Math.abs(x2 - label.r))).toBeLessThan(5);
  }
});

test('thin neighbours written outside stack on their side in slice order, none over another', () => {
  for (const [values, rows, side] of [
    [[1, 1, 1, 1, 96], [0, 1, 2, 3], 1],
    [[96, 1, 1, 1, 1], [4, 3, 2, 1], -1],
  ] as const) {
    const { el, circle } = laidPie(
      arcs({ values: [...values], colors: [RED, BLUE], text: row => `s${row}` }),
    );
    const [cx, , r] = circle();
    const boxes = rows.map(row => textBox(labelNamed(el, `s${row}`)));
    for (const [i, b] of boxes.entries()) {
      expect(side > 0 ? b.l > cx + r : b.r < cx - r).toBe(true);
      // Style values are written to six significant digits, so labels that touch can read 1e-5 px apart either way.
      if (i) expect(b.t).toBeGreaterThanOrEqual(boxes[i - 1]!.b - 0.001);
    }
    expect(leaderRuns(el)).toHaveLength(4);
  }
});

test('a label packed far from its slice leaves the rim level first, so no leader crosses the circle', () => {
  const names = 'abcdefghijk'.split('');
  const small: number[] = Array(10).fill(1);
  for (const values of [
    [...small, 90],
    [90, ...small],
  ]) {
    const { el, circle } = laidPie(arcs({ values, colors: [RED, BLUE], labels: names, outside: true }), {
      width: 320,
      height: 200,
    });
    const [cx, cy, r] = circle();
    const leaders = leadersOf(el).map(endsOf);
    const shown = names.filter(n => labelsOf(el).some(d => d.textContent === n));
    expect(shown.length).toBeGreaterThan(4);
    for (const [x1, y1, x2, y2] of leaders) {
      const [dx, dy] = [x2 - x1, y2 - y1];
      const u = Math.min(1, Math.max(0, ((cx - x1) * dx + (cy - y1) * dy) / (dx * dx + dy * dy)));
      expect(Math.hypot(x1 + u * dx - cx, y1 + u * dy - cy)).toBeGreaterThan(r - 0.5);
    }
    expect(leaderRuns(el)).toHaveLength(shown.length);
    expect(leaders.length).toBeGreaterThan(shown.length);
  }
});

test('arcs({ outside }) writes every name outside, a 50/50 pie too, the shares staying inside or dropped', () => {
  const { el, circle } = laidPie(
    arcs({ values: [1, 1], colors: [RED, BLUE], labels: ['Yes', 'No'], text: true, outside: true }),
  );
  const [cx, cy, r] = circle();
  expect(labelsOf(el).map(d => d.textContent)).toEqual(['50%', '50%', 'Yes', 'No']);
  for (const share of labelsOf(el).slice(0, 2)) {
    const b = textBox(share);
    expect(Math.hypot((b.l + b.r) / 2 - cx, (b.t + b.b) / 2 - cy)).toBeLessThan(r);
  }
  expect(textBox(labelNamed(el, 'Yes')).l).toBeGreaterThan(cx + r);
  expect(textBox(labelNamed(el, 'No')).r).toBeLessThan(cx - r);
  expect(leadersOf(el)).toHaveLength(2);

  const thin = laidPie(
    arcs({ values: [99, 1], colors: [RED, BLUE], labels: ['a', 'b'], text: true, outside: true }),
  );
  expect(labelsOf(thin.el).map(d => d.textContent)).toEqual(['99%', 'a', 'b']);
  expect(leadersOf(thin.el)).toHaveLength(2);
});

test('a label outside that leaves the chart is dropped with its leader, and the margin given is kept', () => {
  const margin = { top: -150, right: 0, bottom: 0, left: 0 };
  const { el, layout } = laidPie(
    arcs({ values: [1, 98, 1], colors: [RED, BLUE], labels: ['first', 'most', 'last'], outside: true }),
    { margin },
  );
  expect(layout().margin).toEqual(margin);
  expect(labelsOf(el).map(d => d.textContent)).toEqual(['most']);
  const [leader] = leaderRuns(el);
  expect(leaderRuns(el)).toHaveLength(1);
  expect(endsOf(leader!.at(-1)!)[3]).toBeCloseTo(
    (textBox(labelNamed(el, 'most')).t + textBox(labelNamed(el, 'most')).b) / 2,
    0,
  );
});

test("a leader is in the theme's muted colour, not cut at the plot's edge, and stays whole through a focus", () => {
  const { el } = laidPie(
    arcs({ values: [1, 1], colors: [RED, BLUE], labels: ['Yes', 'No'], outside: true }),
    { margin: { top: 40, right: 40, bottom: 40, left: 40 }, dim: 0.2 },
  );
  const [leader] = leadersOf(el);
  expect(getComputedStyle(leader!).borderTopColor).toBe('rgb(136, 136, 136)');
  expect(getComputedStyle(leader!.parentElement!).clipPath).toBe('none');
  hover(el, 200, 150);
  for (const d of leadersOf(el)) {
    expect(getComputedStyle(d).visibility).toBe('visible');
    expect(getComputedStyle(d.parentElement!).opacity).toBe('1');
  }
  expect(leadersOf(el)).toHaveLength(2);
});

test('a label outside wider than a third of the plot is dropped, and the circle keeps its size', () => {
  const long = 'a name far wider than a third of this plot';
  const { el, circle } = laidPie(
    arcs({ values: [2, 98], colors: [RED, BLUE], text: row => (row ? 'x' : long) }),
  );
  expect(labelsOf(el).map(d => d.textContent)).toEqual(['x']);
  expect(leadersOf(el)).toHaveLength(0);
  expect(circle()).toEqual([150, 150, 150]);
});

test('a name outside up to a third of the plot wide is kept, the circle giving up its leader too', () => {
  const name = 'abcdefghijklmno';
  const { el, circle } = laidPie(
    arcs({ values: [1, 1], colors: [RED, BLUE], labels: [name, 'b'], outside: true }),
  );
  const [cx, , r] = circle();
  const box = textBox(labelNamed(el, name));
  expect(box.r - box.l).toBeGreaterThan(100 - 18);
  expect(box.r - box.l).toBeLessThanOrEqual(100);
  expect(leadersOf(el)).toHaveLength(2);
  expect(box.l).toBeGreaterThanOrEqual(cx + r + 15);
  expect(box.r).toBeLessThanOrEqual(300.5);
});

test.each(['a', 'ab', 'abc', 'abcd', 'abcdef', 'abcdefgh'])(
  'names %s outside a pie 100 px wide leave its circle at least two leaders across',
  name => {
    const { circle } = laidPie(
      arcs({ values: [1, 1], colors: [RED, BLUE], labels: [name, name], outside: true }),
      { width: 100, height: 100 },
    );
    expect(circle()[2]).toBeGreaterThanOrEqual(18);
  },
);

test('one name outside a pie 100 px wide is kept with its leader, the circle giving up only its own room', () => {
  const { el, circle } = laidPie(
    arcs({ values: [1, 1], colors: [RED, BLUE], labels: ['abcd', ''], outside: true }),
    { width: 100, height: 100 },
  );
  const [cx, , r] = circle();
  const box = textBox(labelNamed(el, 'abcd'));
  expect(box.r - box.l).toBeGreaterThan(20);
  expect(leadersOf(el)).toHaveLength(1);
  expect(r).toBeGreaterThanOrEqual(18);
  expect(box.l).toBeGreaterThanOrEqual(cx + r + 15);
  expect(box.r).toBeLessThanOrEqual(100.5);

  const both = laidPie(
    arcs({ values: [1, 1], colors: [RED, BLUE], labels: ['abcd', 'efgh'], outside: true }),
    { width: 100, height: 100 },
  );
  expect(labelsOf(both.el).map(d => d.textContent)).toEqual(['abcd']);
  expect(leadersOf(both.el)).toHaveLength(1);
});

test('a text callback is asked once per slice, so the string measured is the one written', () => {
  const asked: number[] = [];
  const { el } = laidPie(
    arcs({
      values: [1, 1],
      colors: [RED, BLUE],
      text: row => (asked.push(row), asked.length > 2 ? 'x'.repeat(400) : String(row)),
    }),
  );
  expect(asked).toEqual([0, 1]);
  expect(labelsOf(el).map(d => d.textContent)).toEqual(['0', '1']);
});

test("a donut's leaders start at its outer rim, and a slice coloured 'none' is named outside too", () => {
  const { el, circle } = laidPie(
    arcs({
      values: [1, 3],
      colors: ['none', BLUE],
      stroke: GREEN,
      labels: ['Yes', 'No'],
      inner: 0.6,
      outside: true,
    }),
  );
  const [cx, cy, r] = circle();
  expect(labelsOf(el).map(d => d.textContent)).toEqual(['No', 'Yes']);
  for (const [x1, y1] of leadersOf(el).map(endsOf)) expect(Math.hypot(x1 - cx, y1 - cy)).toBeCloseTo(r, 0);
  expect(leadersOf(el)).toHaveLength(2);
});

test('one arcs() in two charts of different sizes gives each its own circle and leaders', () => {
  const mark = arcs({ values: [1, 1], colors: [RED, BLUE], labels: ['Yes', 'No'], outside: true });
  const square = laidPie(mark);
  const wide = laidPie(mark, { width: 400, height: 200 });
  expect(square.circle()).not.toEqual(wide.circle());
  for (const { el, circle } of [square, wide]) {
    const [cx, cy, r] = circle();
    for (const [x1, y1] of leadersOf(el).map(endsOf)) expect(Math.hypot(x1 - cx, y1 - cy)).toBeCloseTo(r, 0);
  }
});

test('a pie under radial bars keeps its circle and writes nothing outside, and gets them back when alone', () => {
  const mark = arcs({ values: [2, 96, 2], colors: [RED, BLUE], text: true });
  const bars = radialBars({ values: [1], max: 1, colors: [GREEN], inner: 0.2 });
  const { el, ref, circle } = laidPie(mark, { marks: [mark, bars] });
  expect(circle()).toEqual([150, 150, 150]);
  expect(leadersOf(el)).toHaveLength(0);
  ref.update({ marks: [mark] });
  expect(circle()[2]).toBeLessThan(150);
  expect(leadersOf(el)).toHaveLength(2);
  ref.update({ marks: [mark, bars] });
  expect(circle()).toEqual([150, 150, 150]);
  expect(leadersOf(el)).toHaveLength(0);
  ref.update({ marks: [mark] });
  expect(circle()[2]).toBeLessThan(150);
});

test('hits and the layout are those of the circle drawn, at a fractional density with labels on one side', () => {
  const was = devicePixelRatio;
  try {
    Object.defineProperty(window, 'devicePixelRatio', { value: 1.5, configurable: true });
    const { el, chart, circle } = laidPie(
      arcs({ values: [1, 1, 1, 1, 96], colors: [RED], text: row => `s${row}` }),
    );
    const [cx, cy, r] = circle();
    expect(cx).toBeLessThan(150);
    expect(cy).toBe(150);
    const [x, y] = [Math.floor(cx), Math.floor(cy)];
    expect(pixel(el, Math.ceil(cx + r) - 3, y)).toEqual(RED_PIXEL);
    expect(pixel(el, Math.ceil(cx + r) + 1, y)[3]).toBe(0);
    expect(pixel(el, Math.floor(cx - r) + 2, y)).toEqual(RED_PIXEL);
    expect(pixel(el, Math.floor(cx - r) - 2, y)[3]).toBe(0);
    expect(pixel(el, x, Math.ceil(cy + r) + 1)[3]).toBe(0);
    expect(chart.hit(cx + r - 2, cy, 0)).toMatchObject({ row: 4 });
    expect(chart.hit(cx + r + 2, cy, 0)).toBeNull();
    expect(chart.hit(cx - r + 2, cy, 0)).toMatchObject({ row: 4 });
  } finally {
    Object.defineProperty(window, 'devicePixelRatio', { value: was, configurable: true });
  }
});

test('the entrance shows a leader with its label, and turns about the circle drawn up to its far side', () => {
  const { el, chart, circle } = laidPie(
    arcs({ values: [1, 3], colors: [RED, BLUE], labels: ['Yes', 'No'], outside: true }),
  );
  const [cx, cy] = circle();
  const label = textBox(labelNamed(el, 'Yes'));
  const leader = leadersOf(el).find(d => Math.abs(endsOf(d)[3] - (label.t + label.b) / 2) < 1)!;
  const [x1, y1, x2, y2] = endsOf(leader);
  const led = Math.max(turnAt(x1 - cx, y1 - cy), turnAt(x2 - cx, y2 - cy));
  const named = Math.max(
    ...[
      [label.l, label.t],
      [label.r, label.t],
      [label.r, label.b],
      [label.l, label.b],
    ].map(([x, y]) => turnAt(x! - cx, y! - cy)),
  );
  expect(named - led).toBeGreaterThan(0.01);
  chart.reveal((led + named) / 2);
  expect([leader.style.visibility, labelNamed(el, 'Yes').style.visibility]).toEqual(['hidden', 'hidden']);
  chart.reveal(named + 0.01);
  expect([leader.style.visibility, labelNamed(el, 'Yes').style.visibility]).toEqual(['', '']);
  expect(chart.revealed(0.5)[0]).toEqual([cx, cy]);
  chart.reveal(1);

  fakeClock();
  const drawn = uiHost();
  let layout!: Layout;
  plot(drawn, {
    ...pie,
    width: 300,
    height: 300,
    marks: [arcs({ values: [1, 1, 1, 1, 96], colors: [RED], text: row => `s${row}` })],
    onLayout: l => (layout = l),
    use: [animate({ duration: 600 })],
  });
  const [ox, oy, or] = circleOf(layout);
  const rim = (turn: number) =>
    [ox + Math.sin(turn * 2 * Math.PI) * (or - 6), oy - Math.cos(turn * 2 * Math.PI) * (or - 6)] as const;
  vi.advanceTimersByTime(150);
  expect(pixel(drawn, ...rim(0.5))).toEqual(RED_PIXEL);
  expect(pixel(drawn, ...rim(0.66))[3]).toBe(0);
  vi.advanceTimersByTime(250);
  expect(pixel(drawn, ...rim(0.92))).toEqual(RED_PIXEL);
  expect(pixel(drawn, ...rim(0.995))[3]).toBe(0);
});

test('the entrance shows a label that comes before its slice in the sweep only when the sweep reaches the slice', () => {
  const { el, chart, circle } = laidPie(
    arcs({
      values: [4, 2, 5, 1],
      colors: [RED, BLUE],
      labels: ['A', 'Lower right', 'C', 'Upper left'],
      outside: true,
    }),
  );
  const [cx, cy] = circle();
  for (const name of ['Lower right', 'Upper left']) {
    const label = labelNamed(el, name);
    const box = textBox(label);
    const leader = leadersOf(el).find(d => Math.abs(endsOf(d)[3] - (box.t + box.b) / 2) < 1)!;
    const [x1, y1] = endsOf(leader);
    const rim = turnAt(x1 - cx, y1 - cy);
    const named = Math.max(
      ...[
        [box.l, box.t],
        [box.r, box.t],
        [box.r, box.b],
        [box.l, box.b],
      ].map(([x, y]) => turnAt(x! - cx, y! - cy)),
    );
    expect(rim - named).toBeGreaterThan(0.02);
    for (const before of [(named + rim) / 2, rim - 1e-4]) {
      chart.reveal(before);
      expect([leader.style.visibility, label.style.visibility]).toEqual(['hidden', 'hidden']);
    }
    chart.reveal(rim + 1e-4);
    expect([leader.style.visibility, label.style.visibility]).toEqual(['', '']);
  }
  chart.reveal(1);
});

test('the entrance shows a label whose rim is on the edge of the plot', () => {
  const { el, chart } = laidPie(
    arcs({ values: [1, 2, 1], colors: [RED, BLUE], labels: ['A', 'Down', 'C'], outside: true }),
    { width: 400, height: 200 },
  );
  const label = labelNamed(el, 'Down');
  const box = textBox(label);
  const [, y1] = endsOf(leadersOf(el).find(d => Math.abs(endsOf(d)[3] - (box.t + box.b) / 2) < 1)!);
  expect(y1).toBeCloseTo(200, 3);
  chart.reveal(0.49);
  expect(label.style.visibility).toBe('hidden');
  chart.reveal(0.99);
  expect(label.style.visibility).toBe('');
  chart.reveal(1);
});

test('toBlob prints each leader once, with its label', async () => {
  const { ref, el, circle } = laidPie(
    arcs({ values: [1, 1], colors: [RED, BLUE], labels: ['Yes', 'No'], outside: true }),
  );
  const [cx, cy, r] = circle();
  const png = await decode(await toBlob(ref, { scale: 1 }));
  const at = Math.round(cx + r + 8);
  const column = [-1, 0, 1].map(dy => png.at(at, Math.floor(cy) + dy));
  expect(column.some(([red, green, blue]) => red === green && green === blue && red! < 230)).toBe(true);
  expect(png.at(at, Math.floor(cy) - 6)).toEqual(WHITE);
  expect(leadersOf(el)).toHaveLength(2);
});

test('a donut holds its own text or one of its total in the centre, and redraws it on update', () => {
  const el = host();
  const ring = (values: number[], center: string | ((total: number) => string)) =>
    arcs({ values, colors: [RED, BLUE], inner: 0.6, center });
  const chart = plot(el, { ...pie, width: 300, height: 300, marks: [ring([1, 1], 'Total')] });
  const [label] = labelsOf(el);
  expect(label!.textContent).toBe('Total');
  expect(parseFloat(label!.style.left) + parseFloat(label!.style.width) / 2).toBeCloseTo(150, 0);
  expect(parseFloat(label!.style.top) + 8).toBeCloseTo(150, 0);
  expect(label!.style.color).toBe('');
  const totals: number[] = [];
  const total = (n: number) => (totals.push(n), `${n} in all`);
  chart.update({ marks: [ring([0, 5, -2, NaN], total)] });
  expect(labelsOf(el).map(d => d.textContent)).toEqual(['5 in all']);
  chart.update({ marks: [ring([0, 0], total)] });
  expect(labelsOf(el).map(d => d.textContent)).toEqual(['0 in all']);
  expect(new Set(totals)).toEqual(new Set([5, 0]));
  chart.update({ marks: [ring([1], () => '')] });
  expect(labelsOf(el)).toHaveLength(0);
});

test('the centre text outranks a slice label it would cover, and is drawn over a pie with no hole', () => {
  const marks = (center?: string) => [arcs({ values: [1, 1], colors: [RED, BLUE], text: true, center })];
  const plain = uiHost();
  plot(plain, { ...pie, width: 300, height: 300, marks: marks() });
  expect(labelsOf(plain).map(d => d.textContent)).toEqual(['50%', '50%']);
  const short = uiHost();
  plot(short, { ...pie, width: 300, height: 300, marks: marks('All') });
  expect(labelsOf(short).map(d => d.textContent)).toEqual(['All', '50%', '50%']);
  const wide = uiHost();
  plot(wide, { ...pie, width: 300, height: 300, marks: marks('wide enough to cover both') });
  expect(labelsOf(wide).map(d => d.textContent)).toEqual(['wide enough to cover both']);
});

type Centre = Parameters<typeof arcs>[0]['center'];
const fontSize = (d: HTMLElement) => parseFloat(getComputedStyle(d).fontSize);

test('a donut centre with a caption draws its value over it in a larger font, and redraws on update', () => {
  const el = host();
  const ring = (center: Centre) => arcs({ values: [1, 1], colors: [RED, BLUE], inner: 0.6, center });
  const chart = plot(el, {
    ...pie,
    width: 300,
    height: 300,
    marks: [ring({ value: '1 240', caption: 'users' })],
  });
  const [value, caption] = labelsOf(el);
  expect([value!.textContent, caption!.textContent]).toEqual(['1 240', 'users']);
  expect(fontSize(value!)).toBeGreaterThan(fontSize(caption!));
  expect(fontSize(caption!)).toBe(12);
  const [v, c, at] = [value!, caption!, el].map(d => d.getBoundingClientRect());
  expect(v!.bottom).toBeLessThanOrEqual(c!.top);
  expect((v!.top + c!.bottom) / 2 - at!.top).toBeCloseTo(150, 0);
  expect((v!.left + v!.right) / 2 - at!.left).toBeCloseTo(150, 0);
  expect((c!.left + c!.right) / 2 - at!.left).toBeCloseTo(150, 0);
  chart.update({ marks: [ring(total => ({ value: `${total}`, caption: 'in all' }))] });
  expect(labelsOf(el).map(d => d.textContent)).toEqual(['2', 'in all']);
  chart.update({ marks: [ring({ value: '2', caption: 'total' })] });
  expect(labelsOf(el).map(d => d.textContent)).toEqual(['2', 'total']);
  chart.update({ marks: [ring(() => 'All')] });
  expect(labelsOf(el).map(d => d.textContent)).toEqual(['All']);
});

test('a donut centre whose value is too wide for a narrow chart leaves out its caption too', () => {
  const el = host();
  const center = { value: '1 240 000 users', caption: 'total' };
  plot(el, { ...pie, marks: [arcs({ values: [1, 1], colors: [RED, BLUE], inner: 0.6, center })] });
  expect(labelsOf(el)).toHaveLength(0);
});

test('a donut centre without a caption is the string form, over a pie with no hole too', () => {
  const html = (center: Centre, inner: number) => {
    const el = host();
    plot(el, {
      ...pie,
      width: 300,
      height: 300,
      marks: [arcs({ values: [1, 1], colors: [RED, BLUE], inner, center })],
    });
    return labelsOf(el).map(d => d.outerHTML);
  };
  for (const inner of [0, 0.6]) {
    expect(html({ value: 'All' }, inner)).toHaveLength(1);
    expect(html({ value: 'All' }, inner)).toEqual(html('All', inner));
    expect(html(() => ({ value: 'All' }), inner)).toEqual(html('All', inner));
  }
});

test('a donut centre with a caption drops a share either line covers, and is left out of a hole too short for it', () => {
  const texts = (center: Centre, inner = 0.4) => {
    const el = host();
    plot(el, {
      ...pie,
      width: 300,
      height: 300,
      marks: [arcs({ values: [1, 1], colors: [RED, BLUE], text: true, inner, center })],
    });
    return labelsOf(el).map(d => d.textContent);
  };
  // The shares sit 105 px either side of the centre and a line wider than the 300 px chart is left
  // out, so a line that covers them is sized by the host's font, inside that window.
  const spanning = (px: number) => {
    let s = 'wide';
    while (textWidth(s) < px) s += ' wide';
    return s;
  };
  const [value, caption] = [spanning(145), spanning(220)];
  expect(texts({ value: '7', caption: 'users' })).toEqual(['7', 'users', '50%', '50%']);
  expect(texts({ value, caption: 'users' })).toEqual([value, 'users']);
  expect(texts({ value: '7', caption })).toEqual(['7', caption]);
  expect(texts({ value: '7', caption: 'users' }, 0.1)).toEqual(['50%', '50%']);
  expect(texts({ value: '7', caption: 'users' }, 0)).toEqual(['50%', '50%']);
  expect(texts('7', 0.1)).toEqual(['7', '50%', '50%']);
  expect(texts({ value: '7' }, 0)).toEqual(['7', '50%', '50%']);
});

test("a donut centre's caption is in the theme's muted colour and its value in its own colour, following update", () => {
  const el = host();
  const ring = (center: Centre) => arcs({ values: [1, 1], colors: [RED, BLUE], inner: 0.6, center });
  const muted = { ...light, muted: '#123456' };
  const chart = plot(el, {
    ...pie,
    width: 300,
    height: 300,
    theme: muted,
    marks: [ring({ value: '7', caption: 'users' })],
  });
  const colours = () => labelsOf(el).map(d => [d.textContent, d.style.color]);
  expect(colours()).toEqual([
    ['7', ''],
    ['users', 'rgb(18, 52, 86)'],
  ]);
  chart.update({
    theme: { ...light, muted: '#654321' },
    marks: [ring({ value: '7', caption: 'users', color: RED })],
  });
  expect(colours()).toEqual([
    ['7', 'rgb(255, 0, 0)'],
    ['users', 'rgb(101, 67, 33)'],
  ]);
  chart.update({ marks: [ring({ value: '7', color: BLUE })] });
  expect(colours()).toEqual([['7', 'rgb(0, 0, 255)']]);
});

test("a donut centre's font sets the value's family, the caption keeping the chart's", () => {
  const el = uiHost();
  const ring = (center: Centre) => arcs({ values: [1, 1], colors: [RED, BLUE], inner: 0.6, center });
  const chart = plot(el, {
    ...pie,
    width: 300,
    height: 300,
    marks: [ring({ value: '7', caption: 'users', font: 'serif' })],
  });
  const families = () => labelsOf(el).map(d => [d.textContent, getComputedStyle(d).fontFamily]);
  const own = getComputedStyle(el).fontFamily;
  expect(families()).toEqual([
    ['7', 'serif'],
    ['users', own],
  ]);
  chart.update({ marks: [ring({ value: '7', font: 'serif' })] });
  expect(families()).toEqual([['7', 'serif']]);
  chart.update({ marks: [ring({ value: '7', caption: 'users' })] });
  expect(families()).toEqual([
    ['7', own],
    ['users', own],
  ]);
});

test("a donut centre's value is fitted in its own font, digits measured too, against the chart", ({
  skip,
}) => {
  // The chart's font estimates digits at 7 px; a family whose digits measure a glyph away from that decides the fit.
  const digits = '1234567890'.repeat(3);
  const est = (digits.length * 7 * 18) / 12;
  const family = ['monospace', 'serif', 'cursive'].find(f => Math.abs(measured(f, digits, 18) - est) >= 11);
  if (!family) return skip('no generic family measures digits a glyph away from the estimate here');
  const own = measured(family, digits, 18);
  const width = Math.round((own + est) / 2);
  const shown = (font?: string) => {
    const el = uiHost();
    plot(el, {
      ...pie,
      width,
      height: 300,
      marks: [
        arcs({
          values: [1, 1],
          colors: [RED, BLUE],
          inner: 0.6,
          center: { value: digits, caption: 'users', font },
        }),
      ],
    });
    return labelsOf(el).map(d => d.textContent);
  };
  const both = [digits, 'users'];
  expect([shown(), shown(family)]).toEqual(own > est ? [both, []] : [[], both]);
});

test('a donut centre with a caption fits against the chart, past the plot, with the margin on either side', () => {
  const ring = (value: string) =>
    arcs({ values: [1, 1], colors: [RED, BLUE], inner: 0.6, center: { value, caption: 'users' } });
  const sized = (px: number) => {
    let s = 'w';
    while (textWidth(s) * 1.5 < px) s += 'w';
    return s;
  };
  const texts = (value: string, margin: { left: number; right: number }) => {
    const el = uiHost();
    plot(el, {
      ...pie,
      width: 300,
      height: 300,
      margin: { top: 0, bottom: 0, ...margin },
      marks: [ring(value)],
    });
    return labelsOf(el).map(d => d.textContent);
  };
  // The plot is 220 wide and its centre 130 from one edge of the chart, 170 from the other.
  const [fits, over] = [sized(240), sized(265)];
  for (const margin of [
    { left: 60, right: 20 },
    { left: 20, right: 60 },
  ]) {
    expect(texts(fits, margin), JSON.stringify(margin)).toEqual([fits, 'users']);
    expect(texts(over, margin), JSON.stringify(margin)).toEqual([]);
  }
  const even = sized(270);
  expect(texts(even, { left: 30, right: 30 })).toEqual([even, 'users']);
});

test("a scaled label's box is as tall as its text, so a label under it is dropped", () => {
  const texts = (scale: number) => {
    const el = host();
    plot(el, {
      ...pie,
      width: 300,
      height: 300,
      marks: [
        labelled([
          { x: 150, y: 100, text: 'big', scale },
          { x: 150, y: 120, text: 'under' },
        ]),
      ],
    });
    return labelsOf(el).map(d => [d.textContent, parseFloat(d.style.top), parseFloat(d.style.lineHeight)]);
  };
  expect(texts(1)).toEqual([
    ['big', 92, 16],
    ['under', 112, 16],
  ]);
  expect(texts(3)).toEqual([['big', 76, 48]]);

  // A share whose box sits in the band only the scaled value's box covers, 27 px above the centre.
  const outer = 150;
  const far = (0.2 * outer + outer) / 2;
  const share = Math.acos(27 / far) / Math.PI;
  const wide = (() => {
    let s = 'w';
    while (textWidth(s) * 1.5 < 2 * far * Math.sin(share * Math.PI) + 40) s += 'w';
    return s;
  })();
  const donut = (value: string) => {
    const el = uiHost();
    plot(el, {
      ...pie,
      width: 300,
      height: 300,
      marks: [
        arcs({
          values: [share, 1 - share],
          colors: [RED, BLUE],
          inner: 0.2,
          text: () => 'it',
          center: { value, caption: 'users' },
        }),
      ],
    });
    return labelsOf(el).map(d => d.textContent);
  };
  expect(donut('7')).toEqual(['7', 'users', 'it', 'it']);
  expect(donut(wide)).toEqual([wide, 'users', 'it']);
});

/** A Figtree face twice as wide, added but not loaded, and a width between value at 18px in it and in monospace. */
async function wideCentre(value: string) {
  const name = `Centre${Math.random().toString(36).slice(2)}`;
  const wide = { sizeAdjust: '200%' } as FontFaceDescriptors;
  const face = new FontFace(name, `url(${FIGTREE})`, wide);
  document.fonts.add(face);
  onTestFinished(() => void document.fonts.delete(face));
  const probe = new FontFace(`${name}Probe`, await (await fetch(FIGTREE)).arrayBuffer(), wide);
  document.fonts.add(probe);
  onTestFinished(() => void document.fonts.delete(probe));
  await probe.load();
  const [late, fallback] = [measured(`${name}Probe`, value, 18), measured('monospace', value, 18)];
  expect(late).toBeGreaterThan(fallback + 10);
  return { name, face, width: Math.round((late + fallback) / 2) };
}

test("once a web font set as the centre value's own has loaded, the centre is fitted again in it", async () => {
  const value = 'eight chars';
  const { name, face, width } = await wideCentre(value);

  const el = uiHost();
  plot(el, {
    ...pie,
    width,
    height: 300,
    marks: [
      arcs({
        values: [1, 1],
        colors: [RED, BLUE],
        inner: 0.6,
        center: { value, caption: 'c', font: `${name}, monospace` },
      }),
    ],
  });
  expect(labelsOf(el).map(d => d.textContent)).toEqual([value, 'c']);
  await face.loaded;
  await document.fonts.ready;
  await nextFrame();
  expect(labelsOf(el).map(d => d.textContent)).toEqual([]);
});

test('a web font the centre value first asks for in update() fits the centre again once it has loaded', async () => {
  const value = 'eight chars';
  const { name, face, width } = await wideCentre(value);

  const donut = (font?: string) =>
    arcs({
      values: [1, 1],
      colors: [RED, BLUE],
      inner: 0.6,
      center: { value, caption: 'c', ...(font && { font }) },
    });
  const el = uiHost();
  const chart = plot(el, {
    ...pie,
    width: width,
    height: 300,
    marks: [donut('monospace')],
  });
  await document.fonts.ready;
  expect(labelsOf(el).map(d => d.textContent)).toEqual([value, 'c']);

  chart.update({ marks: [donut(`${name}, monospace`)] });
  expect(labelsOf(el).map(d => d.textContent)).toEqual([value, 'c']);
  await face.loaded;
  await document.fonts.ready;
  await nextFrame();
  expect(labelsOf(el).map(d => d.textContent)).toEqual([]);
});

test('a value in another subset of the same family fits the centre again once that subset has loaded', async () => {
  const name = `Subset${Math.random().toString(36).slice(2)}`;
  const upper = new FontFace(name, `url(${FIGTREE})`, { unicodeRange: 'U+0000-0060' });
  const lower = new FontFace(name, `url(${FIGTREE})`, {
    unicodeRange: 'U+0061-007A',
    sizeAdjust: '200%',
  } as FontFaceDescriptors);
  for (const face of [upper, lower]) {
    document.fonts.add(face);
    onTestFinished(() => void document.fonts.delete(face));
  }
  const probe = new FontFace(`${name}Probe`, await (await fetch(FIGTREE)).arrayBuffer(), {
    sizeAdjust: '200%',
  } as FontFaceDescriptors);
  document.fonts.add(probe);
  onTestFinished(() => void document.fonts.delete(probe));
  await probe.load();
  const value = 'eight chars';
  const [late, fallback] = [measured(`${name}Probe`, value, 18), measured('monospace', value, 18)];
  expect(late).toBeGreaterThan(fallback + 10);

  const donut = (v: string) =>
    arcs({
      values: [1, 1],
      colors: [RED, BLUE],
      inner: 0.6,
      center: { value: v, caption: 'c', font: `${name}, monospace` },
    });
  const el = uiHost();
  const chart = plot(el, {
    ...pie,
    width: Math.round((late + fallback) / 2),
    height: 300,
    marks: [donut('EIGHT')],
  });
  await upper.loaded;
  await document.fonts.ready;
  await nextFrame();
  expect(labelsOf(el).map(d => d.textContent)).toEqual(['EIGHT', 'c']);
  expect(lower.status).toBe('unloaded');

  chart.update({ marks: [donut(value)] });
  expect(labelsOf(el).map(d => d.textContent)).toEqual([value, 'c']);
  await lower.loaded;
  await document.fonts.ready;
  await nextFrame();
  expect(labelsOf(el).map(d => d.textContent)).toEqual([]);
});

test('a funnel narrows stage by stage, names its stages and answers for the one under the pointer', () => {
  const el = host();
  let chart!: Internals;
  plot(el, {
    ...blank,
    width: 300,
    height: 300,
    dim: 0.2,
    marks: [
      funnel({
        values: [100, 50, -5, NaN],
        colors: [RED, BLUE, GREEN],
        labels: ['Visits', 'Carts', 'Orders', 'Paid', 'extra'],
        text: true,
      }),
    ],
    use: [tooltip({ mode: 'nearest', text: label => `tip ${label}` }), c => ((chart = c), { destroy() {} })],
  });
  expect(pixel(el, 10, 5)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 290, 5)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 150, 100)).toEqual([0, 0, 255, 255]);
  expect(pixel(el, 30, 100)[3]).toBe(0);
  expect(pixel(el, 150, 200)[3]).toBe(0);
  expect(labelsOf(el).map(d => d.textContent)).toEqual(['Visits 100%', 'Carts 50%', 'Orders 0%', 'Paid 0%']);
  expect(chart.marks()[0]!.entries).toHaveLength(4);
  expect(chart.marks()[0]!.reveal).toBe('down');

  expect(hover(el, 150, 100).innerText).toContain('tip Carts');
  expect(pixel(el, 150, 100)).toEqual([0, 0, 255, 255]);
  expect(pixel(el, 150, 20)[3]).toBeLessThan(100);
  expect(hover(el, 20, 110).innerText).not.toContain('tip');

  for (const values of [[], [0, 0], [1e308, 1e308]]) {
    expect(() =>
      plot(host(), { ...blank, marks: [funnel({ values, colors: [RED], text: true })] }),
    ).not.toThrow();
  }
});

test('a sankey lays nodes out in columns, joins them with ribbons as wide as the flow, and names them', () => {
  const el = host();
  let chart!: Internals;
  const flows = fromLinks([
    { source: 'A', target: 'B', value: 3 },
    { source: 'A', target: 'C', value: 1 },
    { source: 'B', target: 'D', value: 3 },
  ]);
  expect(flows).toEqual({
    nodes: ['A', 'B', 'C', 'D'],
    source: [0, 0, 1],
    target: [1, 2, 3],
    value: [3, 1, 3],
  });
  plot(el, {
    ...blank,
    width: 312,
    height: 200,
    dim: 0.2,
    marks: [sankey({ ...flows, colors: [RED, BLUE, GREEN, BLUE] })],
    use: [
      tooltip({ mode: 'nearest', text: (_, x, y, row) => `row ${row}` }),
      c => ((chart = c), { destroy() {} }),
    ],
  });
  expect(pixel(el, 5, 100)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 155, 60)).toEqual([0, 0, 255, 255]);
  expect(pixel(el, 305, 60)).toEqual([0, 0, 255, 255]);
  const ribbon = pixel(el, 80, 60);
  expect(ribbon[3]).toBeGreaterThan(90);
  expect(ribbon[3]).toBeLessThan(140);
  expect(pixel(el, 155, 147)[3]).toBe(0);
  expect(
    labelsOf(el)
      .map(d => d.textContent)
      .sort(),
  ).toEqual(['A', 'B', 'C', 'D']);

  const c = Array.from({ length: 200 }, (_, y) => y).find(y => pixel(el, 155, y)[1] === 255)!;
  expect(pixel(el, 155, c + 1)).toEqual([0, 255, 0, 255]);
  expect(hover(el, 5, 100).innerText).toContain('row 0');
  expect(hover(el, 80, 60).innerText).toContain('row 4');
  expect(hover(el, 230, 60).innerText).toContain('row 6');
  expect(pixel(el, 230, 60)[3]).toBeGreaterThan(90);
  expect(pixel(el, 80, 60)[3]).toBeGreaterThan(90);
  expect(pixel(el, 5, 100)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 155, c + 1)[3]).toBeLessThan(60);
  expect(hover(el, 155, 147).innerText).not.toContain('row');
  expect(chart.marks()[0]!.points).toBe(7);

  expect(pixel(el, 155, c + 1)).toEqual([0, 255, 0, 255]);
  expect(hover(el, 305, 60).innerText).toContain('row 3');
  expect(pixel(el, 5, 100)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, 155, 60)).toEqual([0, 0, 255, 255]);
  expect(pixel(el, 80, 60)[3]).toBeGreaterThan(90);
  expect(pixel(el, 230, 60)[3]).toBeGreaterThan(90);
  expect(pixel(el, 155, c + 1)[3]).toBeLessThan(60);
});

test('a sankey refuses links it cannot place, and copes with empty and enormous flows', () => {
  const make = (source: number[], target: number[], value = source.map(() => 1)) =>
    sankey({ nodes: ['A', 'B', 'C'], source, target, value, colors: [RED] });
  expect(() => make([0, 1, 2], [1, 2, 0])).toThrow(/circle through (A, B, C|B, C, A|C, A, B)$/);
  expect(() => make([0, 1, 1], [1, 0, 2])).toThrow(/circle through (A, B|B, A)$/);
  expect(() => make([0], [0])).toThrow(/A links to itself/);
  expect(() => make([0], [7])).toThrow(/names node 7/);
  expect(() => make([0], [1.5])).toThrow(/names node 1.5/);
  for (const mark of [
    make([], []),
    make([0, 0], [1, 2], [1e308, 1e308]),
    make([0], [1], [NaN]),
    make([0], [1], [-4]),
  ]) {
    expect(() => plot(host(), { ...blank, marks: [mark] })).not.toThrow();
  }
  const el = host();
  plot(el, { ...blank, width: 300, height: 200, marks: [make([0, 0], [1, 2], [1e308, 1e308])] });
  expect(pixel(el, 5, 100)).toEqual([255, 0, 0, 255]);
});

test('a sankey writes the strings it is given on its nodes, on the canvas and on WebGL, and refuses a list of another length', () => {
  const flows = { nodes: ['A', 'B', 'C'], source: [0, 0], target: [1, 2], value: [1, 1], colors: [RED] };
  const el = host();
  plot(el, { ...blank, width: 300, height: 200, marks: [sankey({ ...flows, text: ['one', '', 'three'] })] });
  expect(
    labelsOf(el)
      .map(label => label.textContent)
      .sort(),
  ).toEqual(['one', 'three']);
  const gl = host();
  const spare = Array.from({ length: 2000 }, () => 0);
  plot(gl, {
    ...blank,
    marks: [
      sankey({
        ...flows,
        source: [0, 0, ...spare],
        target: [1, 2, ...spare.map(() => 1)],
        value: [1, 1, ...spare],
        text: ['a1', 'b1', 'c1'],
      }),
    ],
  });
  expect(pixel(gl, 5, 50, 1)).toEqual(RED_PIXEL);
  expect(labelsOf(gl).map(label => label.textContent)).toContain('b1');
  expect(() => sankey({ ...flows, text: ['one'] })).toThrow(
    'sankey: text has 1 strings, and there are 3 nodes',
  );
  expect(() => sankey({ ...flows, text: ['a', 'b', 'c', 'd'] })).toThrow(
    'text has 4 strings, and there are 3',
  );
  const none = { nodes: [], source: [], target: [], value: [], colors: [RED] };
  expect(() => plot(host(), { ...blank, marks: [sankey({ ...none, text: [] })] })).not.toThrow();
  expect(() => sankey({ ...none, text: ['a'] })).toThrow('text has 1 strings, and there are 0 nodes');
});

test('a sankey puts the nodes order names at the top of their columns, on the canvas and on WebGL, and refuses another order', () => {
  const flows = {
    nodes: ['In', 'B', 'C', 'D'],
    source: [0, 0, 0],
    target: [1, 2, 3],
    value: [1, 1, 1],
    colors: [RED, BLUE, GREEN, BLUE],
  };
  const topDown = (el: HTMLElement) =>
    labelsOf(el)
      .map(d => ({ text: d.textContent, top: d.getBoundingClientRect().top }))
      .sort((a, b) => a.top - b.top)
      .map(d => d.text)
      .filter(t => t !== 'In');
  const laid = (o: object) => {
    const el = host();
    plot(el, { ...blank, width: 300, height: 300, marks: [sankey({ ...flows, ...o })] });
    return el;
  };
  expect(topDown(laid({}))).toEqual(['B', 'C', 'D']);
  const ordered = laid({ order: ['D', 'B'] });
  expect(topDown(ordered)).toEqual(['D', 'B', 'C']);
  expect(pixel(ordered, 295, 20)).toEqual([0, 0, 255, 255]);
  expect(pixel(ordered, 295, 280)).toEqual([0, 255, 0, 255]);
  // Two nodes of one name are both pinned, in their own order.
  expect(topDown(laid({ nodes: ['In', 'B', 'D', 'D'], order: ['D'] }))).toEqual(['D', 'D', 'B']);

  const spare = Array.from({ length: 2000 }, () => 0);
  const gl = laid({
    source: [0, 0, 0, ...spare],
    target: [1, 2, 3, ...spare.map(() => 1)],
    value: [1, 1, 1, ...spare],
    order: ['D', 'B'],
  });
  expect(topDown(gl)).toEqual(['D', 'B', 'C']);
  expect(pixel(gl, 295, 20, 1)).toEqual(BLUE_PIXEL);
  expect(pixel(gl, 295, 280, 1)).toEqual(GREEN_PIXEL);

  for (const order of ['D', [3], Object.assign([], { 1: 'D' }), {}])
    expect(() => sankey({ ...flows, order: order as string[] })).toThrow(
      'sankey: order takes a list of node names',
    );
});

test("the legend shows a heatmap's colours as a strip between the ends of its domain", () => {
  const el = host();
  let chart!: Internals;
  const auto = { domain: 'data' as const, label: '' };
  plot(el, {
    ...frame,
    width: 300,
    x: auto,
    y: auto,
    marks: [
      heatmap({
        values: [2, 7.123456, NaN, 4],
        columns: 2,
        label: 'Load',
        color: sequential({ stops: ['#ff0000', '#0000ff'] }),
      }),
    ],
    use: [legend(), c => ((chart = c), { destroy() {} })],
  });
  const strip = [...el.querySelectorAll('span')].find(s => s.style.backgroundImage)!;
  expect(strip.style.backgroundImage).toMatch(
    /^linear-gradient\(to right, rgb\(255, 0, 0\).*rgb\(0, 0, 255\)\)$/,
  );
  expect(strip.parentElement!.textContent).toBe('Load 27.12');
  expect(chart.margin().top).toBe(24);
});

test('a crowded sankey keeps its flows and its nodes inside the plot', () => {
  const many = host();
  const fan = fromLinks(
    Array.from({ length: 12 }, (_, i) => ({ source: 'in', target: `out ${i}`, value: 1 })),
  );
  plot(many, { ...blank, marks: [sankey({ ...fan, colors: [RED], text: false })] });
  const across = Array.from({ length: 20 }, (_, i) => pixel(many, 50, 40 + i)[3]!);
  expect(Math.max(...across)).toBeGreaterThan(90);
  expect(Math.min(...across)).toBeLessThan(40);
  expect(pixel(many, 97, 1)[3]).toBe(255);
  expect(pixel(many, 97, 98)[3]).toBe(255);

  const long = host();
  let chart!: Internals;
  const chain = fromLinks(
    Array.from({ length: 11 }, (_, i) => ({ source: `n${i}`, target: `n${i + 1}`, value: 1 })),
  );
  plot(long, {
    ...blank,
    marks: [sankey({ ...chain, colors: [RED], text: false })],
    use: [c => ((chart = c), { destroy() {} })],
  });
  const rows = [2, 6.5, 98].map(x => chart.hit(x, 50, 5)?.row);
  expect(rows).toEqual([0, 12, 11]);
  expect(
    fromLinks([
      { source: 'A', target: 'B', value: 1 },
      { source: 'C', target: 'D', value: 1 },
    ]).nodes,
  ).toEqual(['A', 'B', 'C', 'D']);
  expect(() =>
    sankey({
      ...fromLinks(
        Array.from({ length: 10_000 }, (_, i) => ({ source: `${i}`, target: `${i + 1}`, value: 1 })),
      ),
      colors: [RED],
    }),
  ).not.toThrow();
});

test('a funnel is hit where it is painted, and keeps text off its sloping sides', () => {
  const el = host();
  let chart!: Internals;
  plot(el, {
    ...blank,
    marks: [funnel({ values: [1, 1], colors: [RED] })],
    use: [c => ((chart = c), { destroy() {} })],
  });
  expect(chart.hit(50, 49.5, 5)).toBeNull();
  expect(chart.hit(50, 48, 5)!.row).toBe(0);
  expect(chart.hit(50, 50, 5)!.row).toBe(1);

  const curved = host();
  plot(curved, {
    ...blank,
    marks: [funnel({ values: [1, 0.2], colors: [RED] })],
    use: [c => ((chart = c), { destroy() {} })],
  });
  // Half-widths of 50 and 10: a quarter of the way down a straight side is 40 out and the curve
  // 35.6; three quarters down they are 20 and 13.3.
  expect(chart.hit(82, 12, 5)!.row).toBe(0);
  expect(pixel(curved, 82, 12)).toEqual(RED_PIXEL);
  expect(chart.hit(88, 12, 5)).toBeNull();
  expect(pixel(curved, 88, 12)).not.toEqual(RED_PIXEL);
  expect(chart.hit(62, 37, 5)!.row).toBe(0);
  expect(chart.hit(66, 37, 5)).toBeNull();
  expect(pixel(curved, 66, 37)).not.toEqual(RED_PIXEL);

  const steep = host();
  plot(steep, {
    ...blank,
    width: 300,
    height: 120,
    marks: [funnel({ values: [1, 0.3, 0.05], colors: [RED], text: row => (row === 1 ? 'Carts step' : '') })],
  });
  const beside = labelsOf(steep);
  expect(beside.map(d => [d.textContent, d.style.color])).toEqual([['Carts step', '']]);
  // The second stage runs from y = 40 to 79 and from a half-width of 45 down to 7.5; the text is
  // 16 px tall about its middle, and must start to the right of the stage's edge at its top.
  // The half-widths are 150, 45 and 7.5, so the side leans by the harmonic mean of -105 and
  // -37.5 where the stage starts and is upright where it ends; a straight side would be 5 px out.
  const u = (59.5 - 8 - 40) / 39;
  const lean = (2 * 105 * 37.5) / -(105 + 37.5);
  const edgeAtTop =
    150 + 45 * (1 + 2 * u) * (1 - u) ** 2 + lean * u * (1 - u) ** 2 + 7.5 * u * u * (3 - 2 * u);
  expect(parseFloat(beside[0]!.style.left)).toBeGreaterThan(edgeAtTop + 7);
  expect(parseFloat(beside[0]!.style.left)).toBeLessThan(edgeAtTop + 9);

  const cramped = host();
  plot(cramped, {
    ...blank,
    width: 300,
    height: 40,
    marks: [funnel({ values: [1, 0], colors: [RED], text: row => (row ? '' : 'Stage') })],
  });
  expect(labelsOf(cramped)).toHaveLength(0);
});

test('the ends of a colour strip are told apart however close they are', () => {
  const el = host();
  const auto = { domain: 'data' as const, label: '' };
  plot(el, {
    ...frame,
    width: 300,
    x: auto,
    y: auto,
    marks: [heatmap({ values: [1000, 1001], columns: 2 })],
    use: [legend()],
  });
  const strip = [...el.querySelectorAll('span')].find(s => s.style.backgroundImage)!;
  expect(strip.parentElement!.textContent).toBe('10001001');
});

test('a radar draws rings and spokes once, a shape per series, and answers at its corners', () => {
  const el = host();
  let chart!: Internals;
  const axes = ['A', 'B', 'C', 'D'];
  const spy: Options['use'] = [c => ((chart = c), { destroy() {} })];
  plot(el, {
    ...pie,
    marks: radar({ axes, max: 1, series: [{ values: [1, 1, 1, 1], color: RED, label: 'a' }] }),
    use: spy,
  });
  // Names take 19 px at the sides and 22 px above and below, so the rim is 28 px out.
  expect(pixel(el, 50, 22)).toEqual(RED_PIXEL);
  const filled = pixel(el, 57, 56);
  expect(filled[0]).toBeGreaterThan(200);
  expect(filled[3]).toBeGreaterThan(20);
  expect(filled[3]).toBeLessThan(60);
  expect(pixel(el, 70, 30)[3]).toBe(0);
  expect(labelsOf(el).map(d => d.textContent)).toEqual(expect.arrayContaining([...axes, '1']));
  expect(chart.hit(78, 50, 5)).toMatchObject({ row: 1, mark: { label: 'a' } });
  expect(chart.hit(60, 60, 5)).toBeNull();

  const empty = host();
  plot(empty, { ...pie, marks: radar({ axes: [], series: [{ values: [], color: RED }] }) });
  expect(labelsOf(empty)).toHaveLength(0);
  expect(() =>
    plot(host(), {
      ...pie,
      marks: radar({ axes, series: [{ values: [NaN, -1, Infinity, 1e308], color: RED }] }),
    }),
  ).not.toThrow();
});

test('a radar keeps its grid while a series is dimmed, and moves every series when the rim changes', () => {
  const el = host();
  let chart!: Internals;
  const axes = ['A', 'B', 'C', 'D'];
  const a = { values: [0.5, 0.5, 0.5, 0.5], color: RED, label: 'a' };
  const b = { values: [0.25, 0.25, 0.25, 0.25], color: BLUE, label: 'b' };
  const drawn = plot(el, {
    ...pie,
    dim: 0.2,
    marks: radar({ axes, max: 1, series: [a, b] }),
    use: [
      tooltip({ mode: 'nearest', text: (label, _x, _y, row) => `${label} ${row}` }),
      c => ((chart = c), { destroy() {} }),
    ],
  });
  const spoke = pixel(el, 50, 30);
  expect(spoke[3]).toBeGreaterThan(0);
  expect(pixel(el, 57, 50)).toEqual([0, 0, 255, 255]);
  expect(hover(el, 64, 50).innerText).toContain('a 1');
  expect(pixel(el, 50, 30)).toEqual(spoke);
  expect(pixel(el, 57, 50)).not.toEqual([0, 0, 255, 255]);

  drawn.update({ marks: radar({ axes, series: [a, { ...b, values: [2, 2, 2, 2] }] }) });
  expect(chart.hit(64, 50, 3)).toBeNull();
  expect(chart.hit(57, 50, 3)).toMatchObject({ row: 1, mark: { label: 'a' } });
  expect(chart.hit(78, 50, 3)).toMatchObject({ row: 1, mark: { label: 'b' } });
});

test('radial bars bend each value round its own ring and leave the last quarter for names', () => {
  const el = host();
  let chart!: Internals;
  plot(el, {
    ...pie,
    width: 200,
    height: 200,
    dim: 0.2,
    marks: [radialBars({ values: [1, 0.5], max: 1, colors: [RED, BLUE], labels: ['x', 'y'] })],
    use: [
      tooltip({ mode: 'nearest', text: (label, _x, _y, row) => `${label} ${row}` }),
      c => ((chart = c), { destroy() {} }),
    ],
  });
  // Rings of 67 to 100 px and 32 to 65 px from the centre.
  expect(pixel(el, 183, 100)).toEqual(RED_PIXEL);
  expect(pixel(el, 100, 183)).toEqual(RED_PIXEL);
  expect(pixel(el, 40, 40)[3]).toBe(0);
  expect(pixel(el, 148, 100)).toEqual([0, 0, 255, 255]);
  const track = pixel(el, 100, 148);
  expect(track[3]).toBeGreaterThan(0);
  expect(track[3]).toBeLessThan(40);
  expect(labelsOf(el).map(d => d.textContent)).toEqual(['x', 'y']);
  expect(chart.hit(100, 148, 5)).toBeNull();
  expect(chart.hit(40, 40, 5)).toBeNull();
  expect(hover(el, 183, 100).innerText).toContain('x 0');
  expect(pixel(el, 183, 100)).toEqual(RED_PIXEL);
  expect(pixel(el, 148, 100)[3]).toBeLessThan(80);

  expect(() => plot(host(), { ...pie, marks: [radialBars({ values: [], colors: [] })] })).not.toThrow();
  expect(() =>
    plot(host(), { ...pie, marks: [radialBars({ values: [NaN, -1, Infinity, 1e308, 0], colors: [RED] })] }),
  ).not.toThrow();
});

test('a radar and radial bars put the largest and the smallest numbers there are on the rim', () => {
  for (const v of [1.79e308, 1e-110, Number.MIN_VALUE]) {
    const el = host();
    let chart!: Internals;
    plot(el, {
      ...pie,
      marks: radar({ axes: ['A', 'B', 'C', 'D'], series: [{ values: [v, v, v, v], color: RED }] }),
      use: [c => ((chart = c), { destroy() {} })],
    });
    expect(pixel(el, 50, 22)).toEqual(RED_PIXEL);
    expect(chart.hit(50, 22, 3)!.row).toBe(0);

    // The bar ends within 2 degrees of three quarters of a turn: there at 265 degrees, gone at 272.
    const bars = host();
    plot(bars, {
      ...pie,
      width: 200,
      height: 200,
      marks: [radialBars({ values: [v], colors: [RED] })],
      use: [c => ((chart = c), { destroy() {} })],
    });
    const round = (degrees: number) => {
      const angle = ((degrees - 90) * Math.PI) / 180;
      return [Math.round(100 + 83 * Math.cos(angle)), Math.round(100 + 83 * Math.sin(angle))] as const;
    };
    expect(pixel(bars, ...round(265))).toEqual(RED_PIXEL);
    expect(chart.hit(...round(265), 3)!.row).toBe(0);
    expect(pixel(bars, ...round(272))[3]).toBe(0);
    expect(chart.hit(...round(272), 3)).toBeNull();
  }
});

test('a radar with one long name keeps its shape, and is hit where its corner is painted', () => {
  for (const axes of [['Thirteen chars'], ['Thirteen chars', 'Another long one']]) {
    const el = host();
    let chart!: Internals;
    plot(el, {
      ...pie,
      width: 200,
      height: 200,
      marks: radar({ axes, max: 1, series: [{ values: [1, 1], color: RED }] }),
      use: [c => ((chart = c), { destroy() {} })],
    });
    // Upright spokes need 22 px above and below, whatever the length of their names.
    expect(pixel(el, 100, 22)).toEqual(RED_PIXEL);
    expect(chart.hit(100, 22, 3)!.row).toBe(0);
    expect(labelsOf(el).map(d => d.textContent)).toEqual(expect.arrayContaining(axes));
  }
});

test('a backdrop that could go on WebGL stays on the canvas and is not dimmed', () => {
  const el = host();
  let chart!: Internals;
  plot(el, {
    ...frame,
    dim: 0.2,
    marks: [
      { ...pile(30_000), backdrop: true },
      { ...flat(0.2), group: 'a' },
      { ...flat(0.8), group: 'b' },
    ],
    use: [c => ((chart = c), { destroy() {} })],
  });
  expect(el.querySelectorAll('canvas')).toHaveLength(1);
  expect(pixel(el, 50, 50)).toEqual(RED_PIXEL);
  const line = pixel(el, 30, 20);
  chart.focus('a');
  expect(pixel(el, 50, 50)).toEqual(RED_PIXEL);
  expect(pixel(el, 30, 20)[3]).toBeLessThan(line[3]!);
});

test('a sankey path does not pass through a link that carries nothing', () => {
  const el = host();
  let chart!: Internals;
  plot(el, {
    ...blank,
    width: 300,
    height: 100,
    dim: 0.2,
    marks: [
      sankey({
        nodes: ['A', 'B', 'C', 'D'],
        source: [0, 1, 2],
        target: [1, 2, 3],
        value: [1, 0, 1],
        colors: [RED],
        text: false,
      }),
    ],
    use: [c => ((chart = c), { destroy() {} })],
  });
  const find = (row: number) => {
    for (let y = 1; y < 100; y += 2)
      for (let x = 1; x < 300; x += 2) if (chart.hit(x, y, 0)?.row === row) return [x, y] as const;
    throw new Error(`row ${row} is nowhere`);
  };
  const [first, last, start] = [find(4), find(6), find(0)];
  const before = [pixel(el, ...first)[3]!, pixel(el, ...last)[3]!];
  chart.focus(null, { mark: chart.marks()[0]!, row: chart.hit(...start, 0)!.row! });
  expect(pixel(el, ...first)[3]).toBe(before[0]);
  expect(pixel(el, ...last)[3]).toBeLessThan(before[1]!);
});

const twigs = fromTree([
  {
    name: 'A',
    value: 99,
    children: [
      { name: 'a1', value: 2 },
      { name: 'a2', value: 2 },
    ],
  },
  { name: 'B', value: 4 },
]);
const rowOf = tooltip({ mode: 'nearest', text: (_l, _x, _y, row) => `row ${row}` });

test('a tree is given in columns, keeps nodes of one name apart and refuses what is not a tree', () => {
  expect(twigs).toEqual({ nodes: ['A', 'a1', 'a2', 'B'], parent: [-1, 0, 0, -1], value: [99, 2, 2, 4] });
  const others = fromTree({
    name: 'All',
    children: ['X', 'Y'].map(name => ({ name, children: [{ name: 'Other', value: 1 }] })),
  });
  expect(others.nodes).toEqual(['All', 'X', 'Other', 'Y', 'Other']);
  expect(others.parent).toEqual([-1, 0, 1, 0, 3]);

  const nodes = ['A', 'B', 'C'];
  for (const mark of [treemap, sunburst]) {
    expect(() => mark({ nodes, parent: [-1, 5, 0], value: [1, 1, 1], colors: [RED] })).toThrow(
      /B has parent 5/,
    );
    expect(() => mark({ nodes, parent: [-1, 0.5, 0], value: [1, 1, 1], colors: [RED] })).toThrow(
      /B has parent 0.5/,
    );
    expect(() => mark({ nodes, parent: [-1, 1, 0], value: [1, 1, 1], colors: [RED] })).toThrow(
      /B is its own parent/,
    );
    expect(() => mark({ nodes, parent: [-1, 2, 1], value: [1, 1, 1], colors: [RED] })).toThrow(
      /circle through (B, C|C, B)$/,
    );
    for (const frameOf of [blank, pie]) {
      expect(() =>
        plot(host(), { ...frameOf, marks: [mark({ nodes: [], parent: [], value: [], colors: [] })] }),
      ).not.toThrow();
      expect(() =>
        plot(host(), {
          ...frameOf,
          marks: [mark({ nodes, parent: [-1, 0, 0], value: [1, NaN, -Infinity], colors: [RED] })],
        }),
      ).not.toThrow();
    }
    // A chain 10,000 deep: nothing may recurse per level.
    const deep = Array.from({ length: 10_000 }, (_, i) => i);
    const chain = {
      nodes: deep.map(String),
      parent: deep.map(i => i - 1),
      value: deep.map(() => 1),
      colors: [RED],
    };
    expect(() => plot(host(), { ...blank, marks: [mark(chain)] })).not.toThrow();
  }
});

test('a treemap packs leaves inside their parents, by value, and is hit where it is painted', () => {
  const el = host();
  let chart!: Internals;
  plot(el, {
    ...blank,
    dim: 0.2,
    marks: [treemap({ ...twigs, colors: [RED, BLUE] })],
    use: [rowOf, c => ((chart = c), { destroy() {} })],
  });
  // A's own 99 is ignored, so A and B are halves: A above with a pixel round its two leaves,
  // which meet at x = 50, and B below from y = 50. Every leaf loses half a pixel all round.
  expect(pixel(el, 25, 25)).toEqual(RED_PIXEL);
  expect(pixel(el, 75, 25)).toEqual(RED_PIXEL);
  expect(pixel(el, 50, 75)).toEqual([0, 0, 255, 255]);
  expect(pixel(el, 25, 49)[3]).toBe(0);
  expect(pixel(el, 25, 0)[3]).toBe(0);
  expect(pixel(el, 25, 2)).toEqual(RED_PIXEL);
  expect(pixel(el, 25, 47)).toEqual(RED_PIXEL);
  expect(pixel(el, 25, 51)).toEqual([0, 0, 255, 255]);
  expect(chart.hit(48, 25, 0)!.row).toBe(1);
  expect(chart.hit(50, 25, 0)).toBeNull();
  expect(chart.hit(52, 25, 0)!.row).toBe(2);
  expect(chart.hit(25, 48, 0)!.row).toBe(1);
  expect(chart.hit(25, 49.5, 0)).toBeNull();
  expect(chart.hit(25, 51, 0)!.row).toBe(3);
  expect(
    labelsOf(el)
      .map(d => d.textContent)
      .sort(),
  ).toEqual(['B', 'a1', 'a2']);

  expect(hover(el, 25, 25).innerText).toContain('row 1');
  expect(pixel(el, 25, 25)).toEqual(RED_PIXEL);
  expect(pixel(el, 75, 25)[3]).toBeLessThan(80);
  expect(pixel(el, 50, 75)[3]).toBeLessThan(80);

  // Four equal leaves in a square are its four quarters.
  const four = host();
  plot(four, {
    ...blank,
    marks: [
      treemap({
        nodes: ['a', 'b', 'c', 'd'],
        parent: [-1, -1, -1, -1],
        value: [1, 1, 1, 1],
        colors: [RED, BLUE],
      }),
    ],
    use: [c => ((chart = c), { destroy() {} })],
  });
  expect(
    [
      chart.hit(25, 25, 0)!.row,
      chart.hit(25, 75, 0)!.row,
      chart.hit(75, 25, 0)!.row,
      chart.hit(75, 75, 0)!.row,
    ].sort((a, b) => a! - b!),
  ).toEqual([0, 1, 2, 3]);
});

test('a sunburst rings children round their parents, and is hit where it is painted', () => {
  const el = host();
  let chart!: Internals;
  plot(el, {
    ...pie,
    width: 200,
    height: 200,
    dim: 0.2,
    marks: [sunburst({ ...twigs, colors: [RED, BLUE] })],
    use: [rowOf, c => ((chart = c), { destroy() {} })],
  });
  // Two rings of 50 px. A is the right half of the inner one and B the left; a1 and a2 are the
  // upper and lower right quarters of the outer one, and nothing is outside B.
  expect(pixel(el, 125, 100)).toEqual(RED_PIXEL);
  expect(pixel(el, 75, 100)).toEqual([0, 0, 255, 255]);
  const outer = pixel(el, 153, 47);
  expect(outer[0]).toBe(255);
  expect(outer[3]).toBeGreaterThan(150);
  expect(outer[3]).toBeLessThan(210);
  expect(pixel(el, 25, 100)[3]).toBe(0);
  expect(chart.hit(125, 100, 0)!.row).toBe(0);
  expect(chart.hit(75, 100, 0)!.row).toBe(3);
  expect(chart.hit(25, 100, 0)).toBeNull();
  expect(chart.hit(5, 5, 0)).toBeNull();
  expect(chart.hit(175, 98, 0)!.row).toBe(1);
  expect(chart.hit(175, 100, 0)).toBeNull();
  expect(chart.hit(175, 102, 0)!.row).toBe(2);
  // Either side of the 50 px ring edge, 45 degrees round: 48 px out and 54 px out.
  expect(chart.hit(134, 66, 0)!.row).toBe(0);
  expect(chart.hit(138, 62, 0)!.row).toBe(1);
  expect(
    labelsOf(el)
      .map(d => d.textContent)
      .sort(),
  ).toEqual(['A', 'B', 'a1', 'a2']);

  // The node pointed at stays whole, the one it sits under fades half-way, the rest all the way.
  expect(hover(el, 153, 47).innerText).toContain('row 1');
  expect(pixel(el, 153, 47)).toEqual(outer);
  const under = pixel(el, 125, 100)[3]!;
  expect(under).toBeGreaterThan(120);
  expect(under).toBeLessThan(200);
  expect(pixel(el, 75, 100)[3]).toBeLessThan(80);
  expect(pixel(el, 153, 153)[3]).toBeLessThan(80);

  // A single root is a grey disc in the middle with its children round it in their colours.
  const one = host();
  plot(one, {
    ...pie,
    width: 200,
    height: 200,
    marks: [
      sunburst({
        ...fromTree({
          name: 'All',
          children: [
            { name: 'x', value: 1 },
            { name: 'y', value: 1 },
          ],
        }),
        colors: [RED, BLUE],
      }),
    ],
    use: [c => ((chart = c), { destroy() {} })],
  });
  expect(chart.hit(100, 100, 0)!.row).toBe(0);
  expect(chart.hit(100, 80, 0)!.row).toBe(0);
  expect(chart.hit(180, 100, 0)!.row).toBe(1);
  expect(chart.hit(20, 100, 0)!.row).toBe(2);
  expect(pixel(one, 100, 80)[0]).toBe(pixel(one, 100, 80)[2]);
  expect(pixel(one, 180, 100)[0]).toBe(255);
  expect(pixel(one, 20, 100)[2]).toBe(255);
  expect(labelsOf(one).map(d => d.textContent)).toContain('All');
});

test('trees cope with a nested object inside itself, an only child, an empty branch and an empty last child', () => {
  const loop: { name: string; children: unknown[] } = { name: 'L', children: [] };
  loop.children.push(loop);
  expect(() => fromTree(loop as Parameters<typeof fromTree>[0])).toThrow(/L is among its own children/);
  const shared = { name: 's', value: 1 };
  expect(fromTree(['a', 'b'].map(name => ({ name, children: [shared] }))).nodes).toEqual([
    'a',
    's',
    'b',
    's',
  ]);

  // An only child takes all of its parent's room, so the leaf of a long chain fills the plot.
  let chart!: Internals;
  const spy: Options['use'] = [c => ((chart = c), { destroy() {} })];
  const deep = Array.from({ length: 10_000 }, (_, i) => i);
  const chain = {
    nodes: deep.map(String),
    parent: deep.map(i => i - 1),
    value: deep.map(() => 1),
    colors: [RED],
  };
  const el = host();
  plot(el, { ...blank, marks: [treemap(chain)], use: spy });
  expect(pixel(el, 50, 50)).toEqual(RED_PIXEL);
  expect(pixel(el, 2, 2)).toEqual(RED_PIXEL);
  expect(chart.hit(50, 50, 0)!.row).toBe(9999);

  // A branch of no size, however deep, takes no ring: the fixture's outer ring stays 50 px wide.
  const empty = Array.from({ length: 1000 }, (_, i) => i);
  const withEmpty = {
    nodes: [...twigs.nodes, ...empty.map(i => `z${i}`)],
    parent: [...twigs.parent, ...empty.map(i => (i ? 3 + i : -1))],
    value: [...twigs.value, ...empty.map(() => 0)],
  };
  const rings = host();
  plot(rings, {
    ...pie,
    width: 200,
    height: 200,
    marks: [sunburst({ ...withEmpty, colors: [RED, BLUE] })],
    use: spy,
  });
  expect(pixel(rings, 153, 47)[0]).toBe(255);
  expect(pixel(rings, 153, 47)[3]).toBeGreaterThan(150);
  expect(chart.hit(153, 47, 0)!.row).toBe(1);
  expect(chart.hit(125, 100, 0)!.row).toBe(0);

  // Six equal nodes and one of no size: the sixth ends the turn and the seventh is not there.
  const asked: number[] = [];
  const seven = host();
  plot(seven, {
    ...pie,
    width: 200,
    height: 200,
    marks: [
      sunburst({
        nodes: ['a', 'b', 'c', 'd', 'e', 'f', 'g'],
        parent: [-1, -1, -1, -1, -1, -1, -1],
        value: [1, 1, 1, 1, 1, 1, 0],
        colors: [RED],
        text: row => (asked.push(row), ''),
      }),
    ],
    use: spy,
  });
  expect(asked.sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5]);
  expect(chart.hit(98, 20, 0)!.row).toBe(5);
  expect(chart.hit(102, 20, 0)!.row).toBe(0);
});

test('a point on the edge of the plot area is drawn whole, and a bar beside it is still cut there', () => {
  const el = host();
  plot(el, {
    ...frame,
    margin: { top: 10, right: 10, bottom: 10, left: 10 },
    marks: [
      bar({ x1: [0], x2: [4], y1: [0], y2: [2], color: BLUE }),
      dots({ x: [10], y: [1], r: [4], color: RED }),
    ],
  });
  expect(pixel(el, 92, 8)).toEqual(RED_PIXEL);
  expect(pixel(el, 20, 12)).toEqual([0, 0, 255, 255]);
  expect(pixel(el, 20, 8)).toEqual([0, 0, 0, 0]);
});

test('points drawn by WebGL overhang the plot area as far as on the canvas', () => {
  const el = host();
  plot(el, { ...frame, margin: { top: 10, right: 10, bottom: 10, left: 10 }, marks: [pile(30_000)] });
  expect(el.querySelectorAll('canvas')[1]!.style.clipPath).toBe('inset(7px)');
});

test('the margin a hull of edges needs is the one a walk over every edge finds', () => {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let round = 0; round < 200; round++) {
    const edges = Array.from({ length: 1 + Math.floor(random() * 40) }, () => ({
      u: Math.round(random() * 20) / 20,
      half: random() * 100,
    }));
    const left = (q: number) => (c: { u: number; half: number }) =>
      c.u < 1 ? (c.half - c.u * q) / (1 - c.u) : 0;
    const right = (q: number) => (c: { u: number; half: number }) =>
      c.u > 0 ? (c.half - (1 - c.u) * q) / c.u : 0;
    const ordered = [...edges].sort((p, q) => p.u - q.u || p.half - q.half);
    for (const list of [edges, ordered]) {
      const [us, hs] = [list.map(c => c.u), list.map(c => c.half)];
      const sides = [hull(us, hs, u => u < 1), hull(us, hs, u => u > 0)];
      for (const [i, of] of [left, right].entries())
        for (const q of [-50, 0, 30, 150, 400]) {
          const f = of(q);
          const found = sides[i]!.length ? f(most(sides[i]!, f)!) : 0;
          expect(Math.max(found, 0), `${round} ${q}`).toBeCloseTo(Math.max(0, ...edges.map(f)));
        }
    }
  }
});

const fitted = (options: Partial<Options>) => {
  const el = host();
  let c!: Internals;
  const chart = plot(el, {
    ...frame,
    width: 300,
    height: 300,
    margin: undefined,
    marks: [],
    ...options,
    use: [...(options.use ?? []), x => ((c = x), { destroy() {} })],
  });
  return { el, chart, c, shown: () => (el.firstElementChild as HTMLElement).style.visibility !== 'hidden' };
};
const cornered = (r: number, more: { ring?: number } = {}) =>
  dots({ x: [0, 10, 0, 10], y: [0, 0, 1, 1], r: [r, r, r, r], color: RED, ...more });
const isRed = ([r, g, , a]: number[]) => r! > 200 && g! < 60 && a! > 200;
// The far edge of each corner dot on its two outer sides, d px out from its centre.
const outerEdges = (c: Internals, d: number) =>
  [
    [0, 0, -1, 1],
    [10, 0, 1, 1],
    [0, 1, -1, -1],
    [10, 1, 1, -1],
  ].flatMap(([x, y, dx, dy]) => [
    [c.xPx(x!) + dx! * d, c.yPx(y!)],
    [c.xPx(x!), c.yPx(y!) + dy! * d],
  ]);

test('a dot of radius 32 at each corner of a fitted scatter is drawn whole, filled or ringed', () => {
  for (const ring of [undefined, 4]) {
    const { el, c } = fitted({ marks: [cornered(32, { ring })] });
    for (const [x, y] of outerEdges(c, ring ? 33 : 30))
      expect(isRed(pixel(el, x!, y!)), `${ring} at ${x}, ${y}`).toBe(true);
    const { top, right, bottom, left } = c.margin();
    expect(Math.min(top, right, bottom, left)).toBeGreaterThanOrEqual(32 + (ring ?? 0) / 2 - 1e-9);
  }
});

test('dots drawn by WebGL at the corners of a fitted scatter are drawn whole', () => {
  const n = 20_004;
  const [x, y, r] = [new Float64Array(n).fill(5), new Float64Array(n).fill(0.5), new Float64Array(n).fill(1)];
  x.set([0, 10, 0, 10]);
  y.set([0, 0, 1, 1]);
  r.set([32, 32, 32, 32]);
  const { el, c } = fitted({ marks: [dots({ x, y, r, color: RED })] });
  const layer = el.querySelectorAll('canvas')[1]!;
  for (const [px, py] of outerEdges(c, 30)) {
    expect(isRed(pixel(el, px!, py!, 1)), `${px}, ${py}`).toBe(true);
    expect(pixel(el, px!, py!)[3]).toBe(0);
  }
  const inset = layer.style.clipPath.match(/[\d.]+(?=px)/g)!.map(Number);
  const { top, right, bottom, left } = c.margin();
  for (const [i, side] of [top, right, bottom, left].entries())
    expect(inset[i]).toBeLessThanOrEqual(side - 32 + 1e-3);
});

test('a small dot at a corner and a large one in the middle leave the margins and the domain as they are', () => {
  const middle = (r: number) =>
    fitted({ marks: [dots({ x: [0, 5, 10], y: [0, 0.5, 1], r: [3, r, 3], color: RED })] }).c.margin();
  expect(middle(32)).toEqual(middle(3));
  const nice = (r: number) =>
    fitted({ x: { domain: 'nice', label: '' }, y: { domain: 'nice', label: '' }, marks: [cornered(r)] }).c;
  const [big, small] = [nice(32), nice(3)];
  expect(big.domain()).toEqual(small.domain());
  expect(big.margin()).not.toEqual(small.margin());
});

test('the margins dots take hold still while the view zooms and pans, by update and by gesture', async () => {
  const { el, chart, c } = fitted({ marks: [cornered(32)], use: [zoom()] });
  const margins = new Set([JSON.stringify(c.margin())]);
  for (const x of [
    [0, 5],
    [2, 7],
    [4.5, 5],
    [9, 10],
  ] as const) {
    chart.update({ view: { x: [...x] } });
    margins.add(JSON.stringify(c.margin()));
  }
  chart.update({ view: undefined });
  wheel(el, 150, 150, -300, { ctrlKey: true });
  await nextFrame();
  drag(el, [150, 150], [100, 150]);
  await nextFrame();
  expect(c.view().x).not.toEqual([0, 10]);
  margins.add(JSON.stringify(c.margin()));
  expect(margins.size).toBe(1);
});

test('the margins dots take follow their marks, rings, shown series, domain and frame', () => {
  const plain = fitted({ marks: [cornered(3)] }).c.margin();
  const { chart, c } = fitted({ marks: [cornered(32)] });
  const big = c.margin();
  chart.update({ marks: [cornered(3)] });
  expect(c.margin()).toEqual(plain);
  chart.update({ marks: [cornered(32, { ring: 8 })] });
  expect(c.margin().right).toBeCloseTo(big.right + 4);
  chart.update({
    marks: [dots({ x: [0, 10, 0, 10], y: [0, 0, 1, 1], r: [32, 32, 32, 32], color: RED, label: 'a' })],
  });
  expect(c.margin()).toEqual(big);
  chart.update({ hidden: ['a'] });
  expect(c.margin()).not.toEqual(big);
  chart.update({ hidden: [] });
  expect(c.margin()).toEqual(big);
  chart.update({ x: { domain: [10, 0], label: '' } });
  expect(c.margin()).toEqual(big);
  chart.update({ x: { domain: [0, 20], label: '' } });
  expect(c.margin().right).toBeLessThan(big.right);
  const unit = fitted({
    x: { domain: [0, 1], label: '' },
    marks: [dots({ x: [0, 1], y: [0, 1], r: [32, 32], color: RED })],
  });
  unit.chart.update({ frame: 'blank' });
  expect(unit.c.margin()).toEqual({ top: 8, right: 8, bottom: 8, left: 8 });
});

test('dots on y2 move to y when y2 is left out, and fit its domain', () => {
  const { chart, c } = fitted({
    y2: { domain: [0, 100], label: '' },
    marks: [dots({ x: [5, 5], y: [0, 100], r: [32, 32], color: RED, yAxis: 'y2' })],
  });
  expect(Math.min(c.margin().top, c.margin().bottom)).toBeGreaterThanOrEqual(32);
  const onY = fitted({ marks: [dots({ x: [5, 5], y: [0, 100], r: [32, 32], color: RED })] }).c.margin();
  chart.update({ y2: undefined });
  expect(c.margin()).toEqual(onY);
  expect(onY.top).toBeLessThan(32);
});

test('a side of margin that is given is kept exact while dots fit the others', () => {
  const { el, c } = fitted({ margin: { left: 5 }, marks: [cornered(32)] });
  expect(c.margin().left).toBe(5);
  const outer = outerEdges(c, 30).filter((_, i) => i % 4 !== 0);
  for (const [x, y] of outer) expect(isRed(pixel(el, x!, y!)), `${x}, ${y}`).toBe(true);
});

test('dots wider than the chart take at most half the plot the other margins leave, on each axis', () => {
  const at = (r: number) => fitted({ width: 100, height: 100, marks: [cornered(r)] });
  const plain = at(3).c.margin();
  for (const r of [500, 1e300]) {
    const { c, shown } = at(r);
    const m = c.margin();
    expect(shown(), String(r)).toBe(true);
    expect(100 - m.left - m.right, String(r)).toBeCloseTo((100 - plain.left - plain.right) / 2);
    expect(100 - m.top - m.bottom, String(r)).toBeCloseTo((100 - plain.top - plain.bottom) / 2);
  }
  expect(at(Infinity).c.margin()).toEqual(plain);
});

test('dots as wide as a number can be at both ends of a given domain keep finite margins and a plot', () => {
  const M = Number.MAX_VALUE;
  for (const size of [100, 300])
    for (const [x, y] of [
      [
        [0, 10],
        [0.5, 0.5],
      ],
      [
        [5, 5],
        [0, 1],
      ],
      [
        [0, 10, 0, 10],
        [0, 0, 1, 1],
      ],
    ] as [number[], number[]][]) {
      const { c, shown } = fitted({
        width: size,
        height: size,
        x: { domain: [0, 10], label: '' },
        y: { domain: [0, 1], label: '' },
        marks: [dots({ x, y, r: x.map(() => M), color: RED })],
      });
      const m = c.margin();
      const what = `${size} ${x.join(' ')}`;
      expect(shown(), what).toBe(true);
      for (const v of Object.values(m)) expect(Number.isFinite(v), what).toBe(true);
      expect(size - m.left - m.right, what).toBeGreaterThan(0);
      expect(size - m.top - m.bottom, what).toBeGreaterThan(0);
    }
});

test('two dots off the middle wider than the chart only grow its margins and keep a plot, on each axis', () => {
  for (const size of [100, 150])
    for (const [lo, hi] of [
      [0.4, 0.6],
      [0.45, 0.55],
    ] as const) {
      const at = (r: number) =>
        fitted({
          width: size,
          height: size,
          marks: [dots({ x: [10 * lo, 10 * hi], y: [lo, hi], r: [r, r], color: RED })],
        });
      const plain = at(1).c.margin();
      for (const r of [90, 165, 500]) {
        const { c, shown } = at(r);
        const m = c.margin();
        const what = `${size} ${lo} ${r}`;
        expect(shown(), what).toBe(true);
        for (const side of ['left', 'right', 'top', 'bottom'] as const)
          expect(m[side], `${what} ${side}`).toBeGreaterThanOrEqual(plain[side] - 1e-9);
        for (const [plot, rest] of [
          [size - m.left - m.right, size - plain.left - plain.right],
          [size - m.top - m.bottom, size - plain.top - plain.bottom],
        ]) {
          expect(plot, what).toBeGreaterThanOrEqual(rest! / 2 - 1e-6);
          expect(plot, what).toBeLessThan(rest!);
        }
      }
    }
});

test('dots in a frame without axes leave its margins as they are', () => {
  for (const frame of ['blank', 'polar'] as const)
    expect(fitted({ frame, marks: [cornered(32)] }).c.margin(), frame).toEqual({
      top: 8,
      right: 8,
      bottom: 8,
      left: 8,
    });
});

test('a large dot beside a given margin that leaves a sliver keeps the chart drawn, at mount and after a resize', () => {
  for (const [margin, mark, size] of [
    [{ left: 80 }, dots({ x: [10], y: [0.5], r: [40], color: RED }), 'width'],
    [{ top: 60 }, dots({ x: [5], y: [0], r: [40], color: RED }), 'height'],
  ] as const) {
    const { chart, c, shown } = fitted({ width: 100, height: 100, margin, marks: [mark] });
    for (const length of [100, 101]) {
      chart.update({ [size]: length });
      const m = c.margin();
      expect(shown(), `${size} ${length}`).toBe(true);
      expect(Math.min(c.size().width - m.left - m.right, c.size().height - m.top - m.bottom)).toBeGreaterThan(
        0,
      );
    }
  }
});

test('a dot outside a fixed domain moves no margin', () => {
  const at = (r: number) =>
    fitted({
      marks: [dots({ x: [-1, 11, 5, 5], y: [0.5, 0.5, -0.1, 1.1], r: [r, r, r, r], color: RED })],
    }).c.margin();
  expect(at(40)).toEqual(at(3));
});

test('dots at 0.20, 0.70 and 0.97 of a 200 px plot with hidden axes are all uncut', () => {
  const { c } = fitted({
    width: 200,
    height: 200,
    x: { domain: [0, 1], label: '', hidden: true },
    y: { domain: [0, 1], label: '', hidden: true },
    marks: [dots({ x: [0.2, 0.7, 0.97], y: [0.5, 0.5, 0.5], r: [65, 75, 41], color: RED })],
  });
  for (const [u, r] of [
    [0.2, 65],
    [0.7, 75],
    [0.97, 41],
  ] as const) {
    expect(c.xPx(u) - r, String(u)).toBeGreaterThanOrEqual(-1e-6);
    expect(c.xPx(u) + r, String(u)).toBeLessThanOrEqual(200 + 1e-6);
    expect(c.yPx(0.5) - r).toBeGreaterThanOrEqual(-1e-6);
    expect(c.yPx(0.5) + r).toBeLessThanOrEqual(200 + 1e-6);
  }
});

test("a dot at the domain's minimum beside a given left margin of 0 is cut on the left only", () => {
  const big = fitted({ margin: { left: 0 }, marks: [dots({ x: [0], y: [0.5], r: [32], color: RED })] });
  const small = fitted({ margin: { left: 0 }, marks: [dots({ x: [0], y: [0.5], r: [3], color: RED })] });
  expect(big.c.margin()).toEqual(small.c.margin());
  expect(isRed(pixel(big.el, big.c.xPx(0) + 30, big.c.yPx(0.5)))).toBe(true);
  expect(isRed(pixel(big.el, big.c.xPx(0) + 1, big.c.yPx(0.5) - 30))).toBe(true);
});

test('200,000 dots are read once per data change, and a pan visits a few edges of their hull per query', () => {
  const n = 200_000;
  const x = Float64Array.from({ length: n }, (_, i) => (10 * i) / (n - 1));
  const y = Float64Array.from({ length: n }, (_, i) => (i / (n - 1)) ** 3);
  // Sizes that grow toward the right edge put every dot on the hull.
  const sizes = {
    even: new Float64Array(n).fill(2),
    growing: Float64Array.from({ length: n }, (_, i) => 0.2 + 4 * Math.sqrt(i / (n - 1))),
  };
  for (const [name, r] of Object.entries(sizes)) {
    const counted = { reads: 0, queries: 0, visits: 0 };
    const mark = (sized = r) => {
      const k = dots({ x, y, r: sized, color: RED });
      const reach = k.reach!.bind(k);
      k.reach = (wx, wy) => {
        counted.reads++;
        return reach(wx, wy).map(
          h =>
            new Proxy(h, {
              get(t, p, receiver) {
                if (p === 'length') counted.queries++;
                else if (typeof p === 'string' && /^\d+$/.test(p)) counted.visits++;
                return Reflect.get(t, p, receiver) as unknown;
              },
            }),
        ) as ReturnType<typeof reach>;
      };
      return k;
    };
    const { chart, c } = fitted({
      y: { domain: 'nice', label: '', fit: 'window' },
      marks: [mark()],
    });
    expect(counted.reads, name).toBe(1);
    const lefts = new Set([c.margin().left]);
    Object.assign(counted, { queries: 0, visits: 0 });
    for (const view of [
      [0, 1],
      [4, 6],
      [8, 10],
    ] as const) {
      chart.update({ view: { x: [...view] } });
      lefts.add(c.margin().left);
    }
    expect(counted.reads, name).toBe(1);
    expect(lefts.size, name).toBeGreaterThan(1);
    expect(counted.queries, name).toBeGreaterThan(0);
    expect(counted.visits / counted.queries, name).toBeLessThanOrEqual(2 * Math.ceil(Math.log2(n)) + 2);
    chart.update({ marks: [mark(r.map(v => v + 1))] });
    expect(counted.reads, name).toBe(2);
  }
});

test('the nearest tooltip takes the colour of the node it names', () => {
  const el = host();
  plot(el, {
    ...blank,
    marks: [treemap({ nodes: ['a', 'b'], parent: [-1, -1], value: [1, 1], colors: [RED, BLUE] })],
    use: [tooltip({ mode: 'nearest', text: () => 'tip' })],
  });
  const tipColor = (x: number) => (hover(el, x, x), swatchOf(tipRow(el, 'tip'))!.style.backgroundColor);
  const painted = (x: number) => `rgb(${pixel(el, x, x).slice(0, 3).join(', ')})`;
  expect(tipColor(25)).toBe(painted(25));
  expect(tipColor(75)).toBe(painted(75));
  expect(tipColor(25)).not.toBe(tipColor(75));
});

test('a mark with more shapes than pixels fills a bounded number and still names the row pointed at', () => {
  const many = 10_000;
  const ones = new Float64Array(many).fill(1);
  const twigs = Array.from({ length: many * 2 }, (_, i) => `t${i}`);
  const cases: [
    name: string,
    options: Partial<Options>,
    x: number,
    y: number,
    rows: number[],
    far?: [number, number],
  ][] = [
    ['pie', { ...pie, marks: [arcs({ values: ones, colors: [RED, BLUE] })] }, 75, 50, [2499, 2500]],
    [
      'funnel',
      { ...blank, marks: [funnel({ values: ones.map((_, i) => many - i), colors: [RED, BLUE] })] },
      50,
      50,
      [5000],
      [50, 10],
    ],
    [
      'radial bars',
      { ...pie, marks: [radialBars({ values: ones, max: 1, colors: [RED, BLUE] })] },
      82,
      50,
      [5142, 5143],
    ],
    [
      'sunburst',
      {
        ...pie,
        marks: [
          sunburst({
            nodes: twigs.slice(0, many),
            parent: ones.map(() => -1),
            value: ones,
            colors: [RED, BLUE],
          }),
        ],
      },
      90,
      50,
      [2499, 2500],
    ],
    [
      'treemap',
      {
        ...blank,
        marks: [
          treemap({
            nodes: ['a', 'b', ...twigs],
            parent: [-1, -1, ...twigs.map((_, i) => i % 2)],
            value: [0, 0, ...twigs.map(() => 1)],
            colors: [RED, BLUE],
          }),
        ],
      },
      25,
      25,
      [0, 1],
    ],
  ];
  for (const [name, options, x, y, rows, [fx, fy] = [100 - x, 100 - y]] of cases) {
    const fills = vi.spyOn(CanvasRenderingContext2D.prototype, 'fill');
    const el = host();
    plot(el, {
      ...options,
      width: 100,
      height: 100,
      dim: 0.2,
      use: [tooltip({ mode: 'nearest', text: (_, _x, _y, row) => `row ${row}` })],
    } as Options);
    expect(fills.mock.calls.length, name).toBeLessThan(1000);
    const before = pixel(el, fx, fy)[3]!;
    expect(
      rows.map(row => `row ${row}`),
      name,
    ).toContain(hover(el, x, y).innerText.trim());
    expect(pixel(el, x, y)[3], name).toBeGreaterThan(pixel(el, fx, fy)[3]!);
    expect(pixel(el, fx, fy)[3], name).toBeLessThan(before);
    fills.mockRestore();
  }
});

test('a sankey of thousands of links is drawn by WebGL as it is on the canvas, and dims off the path', () => {
  const el = host();
  const spare = Array.from({ length: 2000 }, () => 0);
  plot(el, {
    ...blank,
    dim: 0.2,
    marks: [
      sankey({
        nodes: ['a', 'b', 'c'],
        source: [0, 0, ...spare],
        target: [1, 2, ...spare.map(() => 1)],
        value: [1, 1, ...spare],
        colors: [RED, BLUE],
      }),
    ],
    use: [tooltip({ mode: 'nearest', text: (_, _x, _y, row) => `row ${row}` })],
  });
  expect(pixel(el, 50, 25)).toEqual([0, 0, 0, 0]);
  const [red, green, blue, strength] = pixel(el, 50, 75, 1);
  expect([red, green, blue]).toEqual([255, 0, 0]);
  expect(strength).toBeGreaterThan(105);
  expect(strength).toBeLessThan(125);
  expect(pixel(el, 5, 50, 1)).toEqual(RED_PIXEL);
  expect(pixel(el, 95, 25, 1)).toEqual([0, 0, 255, 255]);
  expect(labelsOf(el).map(label => label.textContent)).toContain('b');
  expect(hover(el, 50, 25).innerText).toContain('row 3');
  expect(pixel(el, 50, 25, 1)[3]).toBeGreaterThan(105);
  expect(pixel(el, 50, 75, 1)[3]).toBeLessThan(35);
});

// Rows of rectangles for the WebGL painters: the first are given, the rest have no number and draw nothing.
const padded = (...first: number[]) => {
  const column = new Float64Array(10_000).fill(NaN);
  column.set(first);
  return column;
};

test('bars are drawn by WebGL from 10,000 of them, dim round the one pointed at, and stay under a line', () => {
  const el = host();
  const bars = bar({ x1: padded(2, 6), x2: padded(4, 8), y: padded(0.5, 1), color: BLUE });
  const chart = plot(el, {
    ...frame,
    dim: 0.2,
    marks: [bars],
    use: [tooltip({ mode: 'nearest', text: (_, _x, _y, row) => `row ${row}` })],
  });
  expect(pixel(el, 30, 75)).toEqual([0, 0, 0, 0]);
  expect(pixel(el, 30, 75, 1)).toEqual([0, 0, 255, 255]);
  expect(pixel(el, 30, 25, 1)).toEqual([0, 0, 0, 0]);
  expect(pixel(el, 70, 25, 1)).toEqual([0, 0, 255, 255]);
  expect(hover(el, 30, 75).innerText).toContain('row 0');
  expect(pixel(el, 30, 75, 1)).toEqual([0, 0, 255, 255]);
  expect(pixel(el, 70, 25, 1)[3]).toBe(51);

  chart.update({ marks: [bars, flat(0.5)] });
  expect(pixel(el, 30, 75)).toEqual([0, 0, 255, 255]);
  expect(pixel(el, 90, 50)).toEqual(RED_PIXEL);
  expect(el.querySelectorAll('canvas')[1]!.style.display).toBe('none');
});

test('error bars and a box are drawn by WebGL as on the canvas, under points on the same layer', () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: [
      errorBars({ x: padded(5), y1: padded(0.2), y2: padded(0.8), color: BLUE, width: 2 }),
      pile(10_000),
    ],
  });
  expect(pixel(el, 50, 50, 1)).toEqual(RED_PIXEL);
  expect(pixel(el, 50, 30, 1)).toEqual([0, 0, 255, 255]);
  expect(pixel(el, 47, 80, 1)).toEqual([0, 0, 255, 255]);
  expect(pixel(el, 47, 70, 1)).toEqual([0, 0, 0, 0]);

  const boxed = host();
  plot(boxed, {
    ...frame,
    marks: [
      box({
        x: padded(5),
        min: padded(0.1),
        q1: padded(0.3),
        median: padded(0.5),
        q3: padded(0.7),
        max: padded(0.9),
        color: RED,
        width: 4,
      }),
    ],
  });
  expect(pixel(boxed, 40, 40, 1)).toEqual([255, 0, 0, 64]);
  expect(pixel(boxed, 40, 50, 1)).toEqual(RED_PIXEL);
  expect(pixel(boxed, 50, 20, 1)).toEqual(RED_PIXEL);
  expect(pixel(boxed, 20, 50, 1)).toEqual([0, 0, 0, 0]);
});

test('bars too many for the pixels dim as one shape on WebGL, and are cut at the plot area beside error bars', () => {
  const n = 20_000;
  const el = host();
  const column = (at: (i: number) => number) => Float64Array.from({ length: n }, (_, i) => at(i));
  plot(el, {
    ...frame,
    dim: 0.2,
    margin: { top: 10, right: 10, bottom: 10, left: 10 },
    marks: [
      bar({
        x1: column(i => (i / n) * 10),
        x2: column(i => ((i + 1) / n) * 10),
        y: column(() => 2),
        color: BLUE,
      }),
      errorBars({ y: padded(0.5), x1: padded(2), x2: padded(8), color: RED, width: 2 }),
    ],
    use: [tooltip({ mode: 'nearest', text: () => 'tip' })],
  });
  expect(pixel(el, 50, 30, 1)).toEqual([0, 0, 255, 255]);
  expect(pixel(el, 50, 50, 1)).toEqual(RED_PIXEL);
  expect(pixel(el, 26, 47, 1)).toEqual(RED_PIXEL);
  expect(pixel(el, 50, 8, 1)).toEqual([0, 0, 0, 0]);
  hover(el, 30, 80);
  expect(pixel(el, 70, 30, 1)[3]).toBe(51);
});

test('a sankey of links too thin to show one by one still shows them together, and a radar of too many spokes its shape', () => {
  const many = 100_000;
  const el = host();
  plot(el, {
    ...blank,
    marks: [
      sankey({
        nodes: ['a', 'b'],
        source: new Float64Array(many),
        target: new Float64Array(many).fill(1),
        value: new Float64Array(many).fill(1),
        colors: [RED],
        text: false,
      }),
    ],
  });
  // Each link is a thousandth of a pixel; together they are one band as strong as a single link would be.
  const [, , , strength] = pixel(el, 50, 50, 1);
  expect(strength).toBeGreaterThan(60);
  expect(strength).toBeLessThan(130);

  const round = host();
  const fills = vi.spyOn(CanvasRenderingContext2D.prototype, 'arc');
  plot(round, {
    ...pie,
    marks: radar({
      axes: Array.from({ length: many }, () => ''),
      series: [{ values: new Float64Array(many).fill(1), color: RED }],
      max: 1,
      fill: 1,
    }),
  });
  expect(pixel(round, 50, 30)).toEqual(RED_PIXEL);
  expect(fills.mock.calls.length).toBeLessThan(1000);
});

test('a smooth line curves through its points, and a line drawn with the brand blend runs from cyan to violet', () => {
  const el = host();
  plot(el, {
    ...frame,
    x: bare([0, 10]),
    y: bare([0, 1]),
    marks: [line({ x: [0, 5, 10], y: [0, 1, 0], curve: 'smooth', color: RED, width: 4 })],
  });
  // Straight, the line is half-way up a quarter of the way along; curved, it is already higher.
  expect(pixel(el, 25, 50)).toEqual([0, 0, 0, 0]);
  expect(pixel(el, 25, 38)).toEqual(RED_PIXEL);
  expect(pixel(el, 50, 1)[3]).toBeGreaterThan(0);

  const blended = host();
  plot(blended, {
    ...frame,
    marks: [line({ x: [0, 10], y: [0.5, 0.5], color: RED, stroke: brand, width: 6 })],
  });
  const [left, right] = [pixel(blended, 3, 50), pixel(blended, 97, 50)];
  expect(left[1]).toBeGreaterThan(160);
  expect(right[0]).toBeGreaterThan(120);
  expect(right[1]).toBeLessThan(110);
});

test('an area fades towards its baseline on both sides of it, and a bare axis shows nothing', () => {
  const el = host();
  plot(el, {
    ...frame,
    x: bare([0, 10]),
    y: bare([-1, 1]),
    marks: [area({ x: [0, 5, 5, 10], y: [1, 1, -1, -1], color: RED, fill: gradient(1, 0) })],
  });
  expect(pixel(el, 25, 2)[3]).toBeGreaterThan(235);
  expect(pixel(el, 25, 47)[3]).toBeLessThan(25);
  expect(pixel(el, 75, 97)[3]).toBeGreaterThan(235);
  expect(pixel(el, 75, 53)[3]).toBeLessThan(25);
  expect(el.innerText.trim()).toBe('');
});

test('bars are rounded at their value end and blended alike on the canvas and on WebGL; ringed points are hollow', () => {
  const fill = gradient(RED, BLUE);
  const small = host();
  plot(small, {
    ...frame,
    marks: [bar({ x1: [2], x2: [8], y: [1], color: RED, radius: 10, fill })],
  });
  expect(pixel(small, 21, 1)).toEqual([0, 0, 0, 0]);
  expect(pixel(small, 50, 1)[0]).toBeGreaterThan(240);
  expect(pixel(small, 21, 98)[2]).toBeGreaterThan(240);

  const large = host();
  plot(large, { ...frame, marks: [bar({ x1: padded(2), x2: padded(8), y: padded(1), color: RED, fill })] });
  for (const y of [10, 50, 90]) {
    const [onCanvas, onLayer] = [pixel(small, 50, y), pixel(large, 50, y, 1)];
    onCanvas.forEach((channel, at) => expect(Math.abs(channel - onLayer[at]!)).toBeLessThan(8));
  }

  const ringed = host();
  plot(ringed, {
    ...frame,
    marks: [dots({ x: [5], y: [0.5], r: [10], color: RED, ring: 4 })],
  });
  expect(pixel(ringed, 50, 50)).toEqual([255, 255, 255, 255]);
  expect(pixel(ringed, 60, 50)).toEqual(RED_PIXEL);
});

test('below the baseline or on a reversed axis a fade and a blend still run from the value end to the baseline', () => {
  const el = host();
  plot(el, {
    ...frame,
    x: bare([0, 10]),
    y: bare([-1, 0]),
    marks: [area({ x: [0, 10], y: [-1, -1], color: RED, fill: gradient(1, 0) })],
  });
  expect(pixel(el, 50, 3)[3]).toBeLessThan(25);
  expect(pixel(el, 50, 97)[3]).toBeGreaterThan(235);

  const fill = gradient(RED, BLUE);
  for (const [domain, v, end] of [
    [[-1, 0], -1, 97],
    [[0, -1], -1, 3],
    [[1, 0], 1, 97],
  ] as const) {
    const [small, large] = [host(), host()];
    const axes = { ...frame, x: bare([0, 10]), y: bare([...domain]) };
    plot(small, { ...axes, marks: [bar({ x1: [2], x2: [8], y: [v], color: RED, fill })] });
    plot(large, { ...axes, marks: [bar({ x1: padded(2), x2: padded(8), y: padded(v), color: RED, fill })] });
    for (const [painted, nth] of [
      [small, 0],
      [large, 1],
    ] as const) {
      expect([domain, nth, pixel(painted, 50, end, nth)[0]! > 235]).toEqual([domain, nth, true]);
      expect([domain, nth, pixel(painted, 50, 100 - end, nth)[2]! > 235]).toEqual([domain, nth, true]);
    }
  }
});

test('a line shades what is under it only when asked, fading towards the bottom of the plot area', () => {
  const under = (fill?: boolean) => {
    const el = host();
    plot(el, {
      ...frame,
      x: bare([0, 10]),
      y: bare([0, 1]),
      marks: [line({ x: [0, 10], y: [0.8, 0.8], color: RED, width: 2, fill })],
    });
    return [pixel(el, 50, 25)[3]!, pixel(el, 50, 95)[3]!];
  };
  expect(under()).toEqual([0, 0]);
  const [near, far] = under(true);
  expect(near).toBeGreaterThan(30);
  expect(near).toBeLessThan(50);
  expect(far).toBeLessThan(6);
});

test('a gap sets touching bars apart alike on both painters, and bars that start at zero are rounded at the top only', () => {
  const [small, large] = [host(), host()];
  const axes = { ...frame, x: bare([0, 10]), y: bare([0, 1]) };
  plot(small, {
    ...axes,
    marks: [bar({ x1: [0, 5], x2: [5, 10], y1: [0, 0], y2: [1, 1], color: RED, gap: 4, radius: 10 })],
  });
  plot(large, {
    ...axes,
    marks: [
      bar({ x1: padded(0, 5), x2: padded(5, 10), y1: padded(0, 0), y2: padded(1, 1), color: RED, gap: 4 }),
    ],
  });
  for (const [painted, nth] of [
    [small, 0],
    [large, 1],
  ] as const) {
    expect(pixel(painted, 44, 50, nth)).toEqual(RED_PIXEL);
    expect(pixel(painted, 47, 50, nth)).toEqual([0, 0, 0, 0]);
    expect(pixel(painted, 51, 50, nth)).toEqual(RED_PIXEL);
  }
  expect(pixel(small, 1, 1)).toEqual([0, 0, 0, 0]);
  expect(pixel(small, 1, 98)).toEqual(RED_PIXEL);
});

test('a bar given a single x is rounded at its x end, whatever its y bounds', () => {
  for (const [x, domain, rounded, square] of [
    [10, [0, 10], 98, 1],
    [-10, [-10, 0], 1, 98],
  ] satisfies [number, [number, number], number, number][]) {
    for (const ys of [
      { y1: [0], y2: [1] },
      { y1: [0.2], y2: [1] },
    ]) {
      const el = host();
      plot(el, { ...frame, x: bare(domain), marks: [bar({ x: [x], ...ys, color: RED, radius: 10 })] });
      expect(pixel(el, rounded, 1)).toEqual([0, 0, 0, 0]);
      expect(pixel(el, square, 1)).toEqual(RED_PIXEL);
    }
  }
});

test('a sankey ribbon blends from its source to its target on both painters; a funnel and a donut take a blend', () => {
  const spare = Array.from({ length: 2000 }, () => 0);
  for (const [extra, nth] of [
    [[], 0],
    [spare, 1],
  ] as const) {
    const el = host();
    plot(el, {
      ...blank,
      marks: [
        sankey({
          nodes: ['a', 'b'],
          source: [0, ...extra],
          target: [1, ...extra.map(() => 1)],
          value: [1, ...extra],
          colors: [RED, BLUE],
          blend: true,
          text: false,
        }),
      ],
    });
    const [left, right] = [pixel(el, 18, 50, nth), pixel(el, 82, 50, nth)];
    expect(left[0]! - left[2]!).toBeGreaterThan(150);
    expect(right[2]! - right[0]!).toBeGreaterThan(150);
  }

  const narrowing = host();
  plot(narrowing, {
    ...blank,
    marks: [funnel({ values: [1, 1, 1, 1], colors: [GREEN], fill: gradient(RED, BLUE) })],
  });
  expect(pixel(narrowing, 50, 4)[0]).toBeGreaterThan(230);
  expect(pixel(narrowing, 50, 96)[2]).toBeGreaterThan(230);

  const ring = host();
  plot(ring, { ...pie, marks: [arcs({ values: [1], colors: [RED], inner: 0.5, sweep: 0.2 })] });
  // Just past twelve the single slice is faint; just before it, where it ends, it is full.
  expect(pixel(ring, 58, 14)[3]).toBeLessThan(80);
  expect(pixel(ring, 42, 14)[3]).toBeGreaterThan(230);
});

test('a shaded treemap is lighter at the top of a branch, and a swept radial bar at its start', () => {
  const map = host();
  plot(map, {
    ...blank,
    marks: [
      treemap({
        nodes: ['a', 'top', 'bottom'],
        parent: [-1, 0, 0],
        value: [0, 1, 1],
        colors: [RED],
        shade: 0.2,
        text: false,
      }),
    ],
  });
  const [high, low] = [pixel(map, 30, 6)[3]!, pixel(map, 70, 94)[3]!];
  expect(high).toBeLessThan(90);
  expect(low).toBeGreaterThan(230);

  const bars = host();
  plot(bars, { ...pie, marks: [radialBars({ values: [1], max: 1, colors: [RED], sweep: 0.2, inner: 0.5 })] });
  // The one bar runs three quarters of a turn from twelve: faint just after it, full near nine.
  expect(pixel(bars, 58, 12)[3]).toBeLessThan(90);
  expect(pixel(bars, 12, 58)[3]).toBeGreaterThan(215);
});

test('a shaded sunburst runs from its full colour at the centre to a fainter rim', () => {
  const el = host();
  plot(el, {
    ...pie,
    marks: [
      sunburst({
        nodes: ['a', 'b'],
        parent: [-1, -1],
        value: [1, 1],
        colors: [RED, BLUE],
        shade: 0.2,
        text: false,
      }),
    ],
  });
  expect(pixel(el, 56, 50)[3]).toBeGreaterThan(215);
  expect(pixel(el, 95, 50)[3]).toBeLessThan(95);
});

test('a box takes a blend, a heavier median and fainter whiskers alike on both painters, and round corners on the canvas', () => {
  const style = { color: RED, width: 4, fill: gradient(0.8, 0.2), medianWidth: 6, whiskers: 0.5 };
  const [small, large] = [host(), host()];
  const axes = { ...frame, x: bare([0, 10]), y: bare([0, 1]) };
  plot(small, {
    ...axes,
    marks: [
      box({ x: [5], min: [0.1], q1: [0.3], median: [0.5], q3: [0.7], max: [0.9], radius: 8, ...style }),
    ],
  });
  plot(large, {
    ...axes,
    marks: [
      box({
        x: padded(5),
        min: padded(0.1),
        q1: padded(0.3),
        median: padded(0.5),
        q3: padded(0.7),
        max: padded(0.9),
        ...style,
      }),
    ],
  });
  for (const [painted, nth] of [
    [small, 0],
    [large, 1],
  ] as const) {
    // Stronger under the top of the box than above its bottom, a median three pixels either side, a faint whisker.
    expect(pixel(painted, 40, 34, nth)[3]! - pixel(painted, 40, 66, nth)[3]!).toBeGreaterThan(90);
    expect(pixel(painted, 40, 52, nth)).toEqual(RED_PIXEL);
    expect(pixel(painted, 40, 48, nth)).toEqual(RED_PIXEL);
    const whisker = pixel(painted, 50, 20, nth)[3]!;
    expect(whisker).toBeGreaterThan(85);
    expect(whisker).toBeLessThan(145);
  }
  expect(pixel(small, 31, 31)[3]).toBeLessThan(60);
  expect(pixel(large, 31, 31, 1)[3]).toBeGreaterThan(150);
});

const channels = (hex: string) => {
  const full = hex.length === 4 ? hex.slice(1).replace(/./g, '$&$&') : hex.slice(1);
  return [0, 2, 4].map(at => parseInt(full.slice(at, at + 2), 16));
};
const rgb = (hex: string) => `rgb(${channels(hex).join(', ')})`;
const themed = (theme?: Options['theme']) => {
  const el = host();
  let chart!: Internals;
  const views: Parameters<Mark['prepare']>[0][] = [];
  const spy: Mark = {
    type: 'spy',
    color: RED,
    options: {},
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare: view => (views.push(view), { paint() {} }),
  };
  const one = (value: number, label: string): Axis => ({
    domain: [0, value * 2],
    label: '',
    scale: () => ({ lo: 0, hi: value * 2, ticks: [{ value, label }] }),
  });
  const drawn = plot(el, {
    width: 120,
    height: 120,
    margin: { top: 10, right: 10, bottom: 20, left: 20 },
    x: one(5, 'five'),
    y: one(0.5, 'half'),
    theme,
    marks: [line({ x: [0, 10], y: [0.2, 0.2], curve: 'step', color: RED, width: 4, label: 'a' }), spy],
    use: [
      legend(),
      tooltip({ mode: 'x', title: () => 'tip', value: String }),
      c => ((chart = c), { destroy() {} }),
    ],
  });
  const root = el.firstElementChild as HTMLElement;
  const read = () => {
    const [x, y] = [Math.round(chart.xPx(5)), Math.round(chart.yPx(0.5))];
    const text = (s: string) => [...root.querySelectorAll('div')].find(d => d.textContent === s)!;
    const tip = [...root.querySelectorAll('div')].find(d => d.style.zIndex === '100')!;
    const style = getComputedStyle(tip);
    return {
      grid: pixel(el, x + 20, y),
      tick: pixel(el, x, chart.size().height - chart.margin().bottom + 2),
      line: pixel(el, 30, Math.round(chart.yPx(0.2))),
      axis: getComputedStyle(text('half')).color,
      legend: getComputedStyle(root.querySelector('span')!.parentElement!).color,
      tip: [style.display, style.backgroundColor, style.borderTopColor],
    };
  };
  hover(el, 60, 60);
  return { drawn, read, views };
};

test('grid: false leaves out the grid lines and keeps the tick marks and labels; an update brings them back', () => {
  const el = host();
  let chart!: Internals;
  const drawn = plot(el, {
    width: 120,
    height: 120,
    margin: { top: 10, right: 10, bottom: 20, left: 20 },
    x: { domain: [0, 10], label: '' },
    y: { domain: [0, 1], label: '' },
    marks: [line({ x: [0, 10], y: [0.2, 0.2], color: RED })],
    grid: false,
    use: [c => ((chart = c), { destroy() {} })],
  });
  const read = () => ({
    grid: pixel(el, 60, Math.round(chart.yPx(0.5))),
    tick: pixel(el, Math.round(chart.xPx(5)), 102),
    labels: [...el.querySelectorAll('div')].map(d => d.textContent).filter(t => t === '5' || t === '0.5'),
  });
  const ticked = { tick: [...channels(light.muted), 255], labels: ['5', '0.5'] };
  expect(read()).toEqual({ grid: [0, 0, 0, 0], ...ticked });
  drawn.update({ grid: undefined });
  expect(read()).toEqual({ grid: [...channels(light.grid), 255], ...ticked });
  drawn.update({ grid: false });
  expect(read().grid).toEqual([0, 0, 0, 0]);
});

test("plot() draws grid: 'x', 'y' and 'both' by the screen's axes, true by valueAxis, and none for a hidden axis", () => {
  const el = host();
  let chart!: Internals;
  const onLayout = vi.fn<(layout: Layout) => void>();
  const axes = (hidden?: 'x' | 'y') => ({
    x: { domain: [0, 10] as Span, label: '', hidden: hidden === 'x' },
    y: { domain: [0, 1] as Span, label: '', hidden: hidden === 'y' },
  });
  const drawn = plot(el, {
    width: 120,
    height: 120,
    margin: { top: 10, right: 10, bottom: 20, left: 20 },
    ...axes(),
    marks: [line({ x: [0, 10], y: [0.05, 0.05], color: RED })],
    grid: 'x',
    onLayout,
    use: [c => ((chart = c), { destroy() {} })],
  });
  const { x, y } = onLayout.mock.lastCall![0];
  const [a, b] = [x!.ticks[1]!.value, x!.ticks[2]!.value].map(v => chart.xPx(v));
  const [c, d] = [y!.ticks[1]!.value, y!.ticks[2]!.value].map(v => chart.yPx(v));
  const ink = String([...channels(light.grid), 255]);
  const at = (px: number, py: number) => String(pixel(el, Math.round(px), Math.round(py))) === ink;
  const read = () => ({ x: at(a!, (c! + d!) / 2), y: at((a! + b!) / 2, c!) });
  expect(read()).toEqual({ x: true, y: false });
  drawn.update({ grid: 'y' });
  expect(read()).toEqual({ x: false, y: true });
  drawn.update({ grid: 'both' });
  expect(read()).toEqual({ x: true, y: true });
  drawn.update({ grid: true });
  expect(read()).toEqual({ x: false, y: true });
  drawn.update({ grid: undefined, valueAxis: 'x' });
  expect(read()).toEqual({ x: true, y: false });
  drawn.update({ grid: 'y' });
  expect(read()).toEqual({ x: false, y: true });
  drawn.update({ grid: 'both', valueAxis: undefined, ...axes('x') });
  expect(read()).toEqual({ x: false, y: true });
  drawn.update(axes('y'));
  expect(read()).toEqual({ x: true, y: false });
  drawn.update({ grid: false, ...axes() });
  expect(read()).toEqual({ x: false, y: false });
  drawn.update({ grid: 'x' });
  for (const wrong of ['', 'X', 'Y', 'both ']) {
    expect(() => drawn.update({ grid: wrong as never })).toThrow(
      "grid takes true, false, 'x', 'y' or 'both'",
    );
    expect(read()).toEqual({ x: true, y: false });
  }
  expect(() => plot(host(), { marks: [], grid: 'z' as never })).toThrow(
    "grid takes true, false, 'x', 'y' or 'both'",
  );
});

test('an axis given hidden draws no ticks, tick text or grid lines and keeps the bounds it has shown', () => {
  const el = host();
  let chart!: Internals;
  const onLayout = vi.fn<(layout: Layout) => void>();
  const axes = (hidden?: boolean) => ({
    x: { domain: 'nice' as const, label: '', hidden },
    y: { domain: 'nice' as const, label: '', hidden },
  });
  const drawn = plot(el, {
    width: 120,
    height: 120,
    margin: { top: 10, right: 10, bottom: 20, left: 20 },
    ...axes(),
    marks: [line({ x: [0, 9.3], y: [0.2, 0.93], color: RED })],
    onLayout,
    use: [c => ((chart = c), { destroy() {} })],
  });
  const { x, y } = onLayout.mock.lastCall![0];
  const [across, up] = [x!.ticks[1]!.value, y!.ticks[1]!.value];
  const read = () => ({
    grid: pixel(el, 100, Math.round(chart.yPx(up))),
    tick: pixel(el, Math.round(chart.xPx(across)), 102),
    text: [...el.querySelectorAll('div')].filter(d => d.textContent && !d.children.length).length,
    domains: [onLayout.mock.lastCall![0].x!.domain, onLayout.mock.lastCall![0].y!.domain],
  });
  const shown = read();
  expect(shown).toMatchObject({
    grid: [...channels(light.grid), 255],
    tick: [...channels(light.muted), 255],
  });
  expect(shown.text).toBeGreaterThan(4);
  expect(shown.domains).toEqual([
    [0, 10],
    [0.2, 1],
  ]);
  drawn.update(axes(true));
  expect(read()).toEqual({ grid: [0, 0, 0, 0], tick: [0, 0, 0, 0], text: 0, domains: shown.domains });
  expect(onLayout.mock.lastCall![0].y!.ticks).toEqual([]);
});

test('a theme colours the grid, the tick marks, the axis and legend text and the tooltip', () => {
  const { read } = themed(dark);
  expect(read()).toEqual({
    grid: [...channels(dark.grid), 255],
    tick: [...channels(dark.muted), 255],
    line: RED_PIXEL,
    axis: rgb(dark.text),
    legend: rgb(dark.text),
    tip: ['block', rgb(dark.surface), rgb(dark.border)],
  });
  expect(themed().read()).toMatchObject({
    grid: [...channels(light.grid), 255],
    tick: [...channels(light.muted), 255],
    axis: rgb(light.text),
    tip: ['block', rgb(light.surface), rgb(light.border)],
  });
});

test("a tooltip's rows are in the theme's text after a swatch of their mark's colour outlined in its border, on either theme and after an update", () => {
  const pale = '#fde68a';
  const read = (el: HTMLElement) => {
    const row = tipRow(el, 'A')!;
    const swatch = getComputedStyle(swatchOf(row)!);
    return [getComputedStyle(row).color, swatch.backgroundColor, swatch.outlineColor];
  };
  for (const [theme, other] of [
    [light, dark],
    [dark, light],
  ] as const) {
    const el = host();
    const chart = plot(el, {
      ...frame,
      theme,
      marks: [dots({ x: [5], y: [0.5], r: [3], color: pale, label: 'A' })],
      use: [tooltip({ mode: 'nearest', text: label => label })],
    });
    hover(el, 50, 50);
    expect(read(el)).toEqual([rgb(theme.text), rgb(pale), rgb(theme.border)]);
    chart.update({ theme: other });
    expect(read(el)).toEqual([rgb(other.text), rgb(pale), rgb(other.border)]);
  }
});

test("the x tooltip's title has no swatch and each line has its series' colour, in the theme's text", () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: [
      line({ x: [0, 10], y: [0, 1], color: RED, label: 'A' }),
      line({ x: [0, 10], y: [1, 0], color: BLUE, label: 'B' }),
    ],
    use: [tooltip({ mode: 'x', title: () => 'at', value: y => y.toFixed(1) })],
  });
  hover(el, 50, 50);
  const rows = tipRowsOf(el);
  expect(rows.map(r => [r.textContent, swatchOf(r)?.style.backgroundColor])).toEqual([
    ['at', undefined],
    ['A: 0.5', 'rgb(255, 0, 0)'],
    ['B: 0.5', 'rgb(0, 0, 255)'],
  ]);
  expect(rows.map(r => getComputedStyle(r).color)).toEqual(Array(3).fill(rgb(light.text)));
});

test.each([
  ['words', 'Treated '.repeat(24) + 'Control!'],
  ['one word', 'w'.repeat(200)],
])(
  'a tooltip row of 200 characters of %s keeps its swatch, hidden, empty and unadjusted, beside its first line',
  (_, text) => {
    const el = host();
    plot(el, {
      ...frame,
      width: 200,
      marks: [dots({ x: [5], y: [0.5], r: [3], color: RED, label: 'A' })],
      use: [tooltip({ mode: 'nearest', text: () => text })],
    });
    hover(el, 100, 50);
    const row = tipRow(el, text)!;
    const swatch = swatchOf(row)!;
    expect([
      swatch.getAttribute('aria-hidden'),
      swatch.textContent,
      getComputedStyle(swatch).forcedColorAdjust,
    ]).toEqual(['true', '', 'none']);
    const first = document.createRange();
    first.setStart(row.lastChild!, 0);
    first.setEnd(row.lastChild!, 1);
    const letter = first.getBoundingClientRect();
    const box = swatch.getBoundingClientRect();
    expect(row.getBoundingClientRect().height).toBeGreaterThan(letter.height * 2);
    expect(box.width).toBeGreaterThan(0);
    expect(box.top).toBeGreaterThanOrEqual(letter.top);
    expect(box.bottom).toBeLessThanOrEqual(letter.bottom);
    expect(box.right).toBeLessThanOrEqual(letter.left);
  },
);

test.each([
  ['light', light],
  ['dark', dark],
] as const)(
  "a tooltip swatch on the %s theme is the mark's colour as the browser resolves it; a url() paints nothing",
  (scheme, theme) => {
    const swatchFor = (color: string) => {
      const el = host();
      el.style.colorScheme = scheme;
      el.style.setProperty('--c', '#00ff00');
      plot(el, {
        ...frame,
        theme,
        marks: [dots({ x: [5], y: [0.5], r: [3], color, label: 'A' })],
        use: [tooltip({ mode: 'nearest', text: label => label })],
      });
      hover(el, 50, 50);
      const probe = el.appendChild(document.createElement('i'));
      probe.style.color = color;
      return { swatch: getComputedStyle(swatchOf(tipRow(el, 'A'))!), probe: getComputedStyle(probe).color };
    };
    const want = {
      '#fde68a': 'rgb(253, 230, 138)',
      'oklch(0.7 0.15 200)': 'oklch(0.7 0.15 200)',
      'var(--c)': 'rgb(0, 255, 0)',
      'light-dark(#ff0000, #0000ff)': scheme === 'light' ? 'rgb(255, 0, 0)' : 'rgb(0, 0, 255)',
    };
    for (const [color, seen] of Object.entries(want)) {
      const { swatch, probe } = swatchFor(color);
      expect([swatch.backgroundColor, probe], color).toEqual([seen, seen]);
    }
    const { swatch } = swatchFor(
      'url(data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7)',
    );
    expect([swatch.backgroundImage, swatch.backgroundColor]).toEqual(['none', 'rgba(0, 0, 0, 0)']);
  },
);

test('an update to another theme prepares the marks again and restyles the chart; the same theme prepares nothing', () => {
  const { drawn, read, views } = themed();
  const before = views.length;
  drawn.update({ theme: dark });
  expect(views.length).toBe(before + 1);
  expect(views.at(-1)!.theme).toBe(dark);
  expect(read()).toEqual({
    grid: [...channels(dark.grid), 255],
    tick: [...channels(dark.muted), 255],
    line: RED_PIXEL,
    axis: rgb(dark.text),
    legend: rgb(dark.text),
    tip: ['block', rgb(dark.surface), rgb(dark.border)],
  });
  drawn.update({ theme: dark });
  expect(views.length).toBe(before + 1);
  drawn.update({ theme: undefined });
  expect(views.length).toBe(before + 2);
  expect(read().grid).toEqual([...channels(light.grid), 255]);
});

test('a theme changed together with the marks or the dimming is painted as a resize', () => {
  const whys: string[] = [];
  const marks = (color: string) => [line({ x: [0, 10], y: [0.5, 0.5], color, width: 4 })];
  const chart = plot(host(), {
    ...frame,
    marks: marks(RED),
    use: [c => (c.onPaint((draw, why) => (whys.push(why), draw(1))), { destroy() {} })],
  });
  chart.update({ theme: dark, marks: marks('#0000ff') });
  chart.update({ theme: light, dim: 0.5 });
  expect(whys.slice(-2)).toEqual(['size', 'size']);
});

test("a radar's rings and scale labels, a radial bar's track and a ringed point's fill follow the theme", () => {
  const draw = (theme: Options['theme']) => {
    const [web, bars, ringed] = [host(), host(), host()];
    plot(web, { ...pie, theme, marks: radar({ axes: ['A', 'B', 'C', 'D'], max: 1, series: [] }) });
    plot(bars, { ...pie, theme, marks: [radialBars({ values: [0.5], max: 1, colors: [RED] })] });
    plot(ringed, { ...frame, theme, marks: [dots({ x: [5], y: [0.5], r: [10], color: RED, ring: 4 })] });
    // The spoke up from the centre straddles two pixel columns.
    const spoke = [pixel(web, 49, 40), pixel(web, 50, 40)].sort((a, b) => b[3]! - a[3]!)[0]!;
    const scaleLabel = labelsOf(web).find(d => d.textContent === '1')!;
    return { spoke, label: scaleLabel.style.color, track: pixel(bars, 10, 50), fill: pixel(ringed, 50, 50) };
  };
  const [day, night] = [draw(undefined), draw(dark)];
  expect(day.spoke[0]).toBeGreaterThan(200);
  expect(night.spoke[0]).toBeLessThan(80);
  expect(night.spoke[3]).toBeGreaterThan(100);
  expect([day.label, night.label]).toEqual([rgb(light.muted), rgb(dark.muted)]);
  expect(day.track[0]).toBeLessThan(100);
  expect(night.track[0]).toBeGreaterThan(160);
  expect(night.track[3]).toBe(day.track[3]);
  expect(night.track[3]).toBeGreaterThan(0);
  expect([day.fill, night.fill]).toEqual([
    [255, 255, 255, 255],
    [...channels(dark.surface), 255],
  ]);
});

test('the dark theme and its palette keep their contrast on the dark surface', () => {
  const luminance = (hex: string) => {
    const [r, g, b] = channels(hex).map(c => {
      const s = c / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((p, q) => q - p);
    return (hi! + 0.05) / (lo! + 0.05);
  };
  expect(paletteDark).toHaveLength(8);
  for (const c of paletteDark) expect(contrast(c, dark.surface)).toBeGreaterThanOrEqual(3);
  expect(contrast(dark.text, dark.surface)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(dark.muted, dark.surface)).toBeGreaterThanOrEqual(3);
});

function windowed(options: Partial<Options>) {
  const el = host();
  const whys: string[] = [];
  let internals!: Internals;
  const chart = plot(el, {
    ...frame,
    marks: [],
    ...options,
    use: [
      ...(options.use ?? []),
      c => ((internals = c), c.onPaint((draw, why) => (whys.push(why), draw())), { destroy() {} }),
    ],
  });
  return { el, chart, internals, whys };
}
/** The numbers in the axis layer, which with a bare y axis are the x tick labels. */
const tickValues = (el: HTMLElement) =>
  [...el.firstElementChild!.querySelector(':scope > div')!.children]
    .map(d => d.textContent ?? '')
    .filter(Boolean)
    .map(Number);

test('a zoom window shows its part of the domain, with ticks inside it and nothing past its edge', () => {
  const { el } = windowed({
    margin: { top: 0, right: 20, bottom: 20, left: 0 },
    y: bare([0, 1]),
    view: { x: [2, 4] },
    marks: [dots({ x: [3, 4.2], y: [0.5, 0.5], r: [3, 6], color: RED })],
  });
  expect(pixel(el, 40, 40)).toEqual(RED_PIXEL);
  expect(pixel(el, 88, 40)[3]).toBe(0);
  const ticks = tickValues(el);
  expect(ticks.length).toBeGreaterThan(1);
  for (const t of ticks) expect(t >= 2 && t <= 4).toBe(true);
});

test('a zoom window is moved inside the domain, cut to it, widened to a least span, or ignored', () => {
  const cases: [[number, number], [number, number]][] = [
    [
      [-5, 3],
      [0, 8],
    ],
    [
      [-50, 50],
      [0, 10],
    ],
    [
      [4, 2],
      [0, 10],
    ],
    [
      [NaN, 4],
      [0, 10],
    ],
    [
      [0, Infinity],
      [0, 10],
    ],
  ];
  for (const [want, shown] of cases)
    expect(windowed({ view: { x: want } }).internals.view().x).toEqual(shown);
  const [lo, hi] = windowed({ view: { x: [3, 3 + 1e-9] } }).internals.view().x;
  expect(hi - lo).toBeCloseTo(1e-5, 12);
  expect((lo + hi) / 2).toBeCloseTo(3, 8);
  const [farLo, farHi] = windowed({ view: { x: [1e12, 1e12] } }).internals.view().x;
  expect(farHi).toBe(10);
  expect(farHi - farLo).toBeCloseTo(1e-5, 12);
  const big = 1e15;
  const [bigLo, bigHi] = windowed({
    x: { domain: [big, big + 10], label: '' },
    view: { x: [big + 3, big + 3] },
  }).internals.view().x;
  expect(bigHi).toBeGreaterThan(bigLo);
  expect(bigLo).toBeGreaterThanOrEqual(big);
  expect(
    windowed({
      x: { domain: [big, big + 10], label: '' },
      view: { x: [big + 3, big + 3.25] },
    }).internals.view().x,
  ).toEqual([big + 3, big + 3.25]);
});

test('the window is kept across updates, and only a proposal reports it', () => {
  const calls: unknown[] = [];
  const { chart, internals, whys } = windowed({
    view: { x: [2, 4] },
    onViewChange: v => calls.push(v),
    marks: [flat(0.5)],
  });
  chart.update({ dim: 0.5 });
  expect(internals.view().x).toEqual([2, 4]);
  chart.update({ view: undefined });
  expect(internals.view().x).toEqual([0, 10]);
  chart.update({ view: { x: [1, 3] } });
  expect(internals.view().x).toEqual([1, 3]);
  expect(calls).toEqual([]);

  const paints = whys.length;
  expect(internals.propose({ x: [5, 7] })).toBe(true);
  expect(calls).toEqual([{ x: [5, 7], y: [0, 1] }]);
  expect(whys.slice(paints)).toEqual(['size']);
  expect(internals.propose({ x: [5, 7] })).toBe(false);
  expect(calls).toHaveLength(1);
  expect(whys).toHaveLength(paints + 1);
  expect(internals.propose(null)).toBe(true);
  expect(internals.view().x).toEqual([0, 10]);
});

test('a proposal past the edge is stored clamped, so the next one starts from what is shown', () => {
  const calls: { x: number[] }[] = [];
  const { internals } = windowed({ onViewChange: v => calls.push(v) });
  internals.propose({ x: [8, 14] });
  const [lo, hi] = calls[0]!.x;
  internals.propose({ x: [lo! - 1, hi! - 1] });
  expect(calls.map(c => c.x)).toEqual([
    [4, 10],
    [3, 9],
  ]);
});

test('a window the domain shrinks under is shown clamped and comes back when the domain grows', () => {
  const onViewChange = vi.fn();
  const reach = (x: number) => [line({ x: [0, x], y: [0.5, 0.5], color: RED })];
  const { chart, internals } = windowed({
    x: { domain: 'nice', label: '' },
    view: { x: [6, 9] },
    onViewChange,
    marks: reach(10),
  });
  chart.update({ marks: reach(5) });
  expect(internals.view().x).toEqual([2, 5]);
  chart.update({ marks: reach(10) });
  expect(internals.view().x).toEqual([6, 9]);
  expect(onViewChange).not.toHaveBeenCalled();
});

test('a window works on a time, a bare and a y axis, and a polar or blank frame ignores it', () => {
  const day = (d: number, h = 0) => Date.UTC(2026, 0, d, h);
  const timed = windowed({
    width: 300,
    x: time({ label: '' }),
    y: bare([0, 1]),
    view: { x: [day(10, 12), day(13, 12)] },
    marks: [line({ x: [day(1), day(32)], y: [0.5, 0.5], color: RED })],
  });
  const labels = [...timed.el.querySelectorAll('div')].filter(
    d => !d.children.length && (d.textContent ?? '').startsWith('Jan'),
  );
  expect(labels.map(d => d.textContent)).toEqual(['Jan 11', 'Jan 12', 'Jan 13']);
  expect(labels[1]!.style.left).toBe(`${timed.internals.xPx(day(12))}px`);

  const plain = windowed({
    x: bare([0, 10]),
    y: bare([0, 1]),
    view: { x: [2, 4] },
    marks: [dots({ x: [3], y: [0.5], r: [5], color: RED })],
  });
  expect(pixel(plain.el, 50, 50)).toEqual(RED_PIXEL);
  expect(tickValues(plain.el)).toEqual([]);

  const upright = windowed({ x: bare([0, 10]), view: { y: [0.25, 0.75] }, marks: [flat(0.6)] });
  expect(pixel(upright.el, 50, 30)).toEqual(RED_PIXEL);
  const ticks = tickValues(upright.el);
  expect(ticks.length).toBeGreaterThan(1);
  for (const t of ticks) expect(t >= 0.25 && t <= 0.75).toBe(true);

  for (const shape of ['polar', 'blank'] as const) {
    const { internals } = windowed({ frame: shape, view: { x: [0.2, 0.4], y: [0.5, 0.6] } });
    expect(internals.view()).toEqual({ x: [0, 1], y: [0, 1] });
    expect(internals.propose({ x: [0.2, 0.4] })).toBe(false);
  }
});

test('under animate() a new window is painted at once, also when the marks change with it', () => {
  fakeClock();
  const point = (r: number) => [dots({ x: [3], y: [0.5], r: [r], color: RED })];
  const el = host();
  let internals!: Internals;
  const chart = plot(el, {
    ...frame,
    marks: point(5),
    use: [animate({ duration: 600 }), c => ((internals = c), { destroy() {} })],
  });
  vi.advanceTimersByTime(1000);
  internals.propose({ x: [2.5, 4.5] });
  expect(pixel(el, 25, 50)).toEqual(RED_PIXEL);
  chart.update({ view: { x: [1, 5] }, marks: point(6) });
  expect(pixel(el, 50, 50)).toEqual(RED_PIXEL);
});

test('a new window that shows what is already shown paints nothing', () => {
  for (const [options, next] of [
    [{}, { x: [-60, 60] }],
    [{ frame: 'polar' }, { x: [0.2, 0.4] }],
    [{ frame: 'blank' }, { x: [0.2, 0.4] }],
  ] as const) {
    const { chart, whys } = windowed({ ...options, view: { x: [-50, 50] }, marks: [flat(0.5)] });
    const paints = whys.length;
    chart.update({ view: { x: [...next.x] } });
    expect(whys).toHaveLength(paints);
  }
});

test('under a window a bar is hit on its visible part only, and a point outside it not at all', () => {
  const tip = tooltip({ mode: 'nearest', text: label => label });
  const margin = { top: 0, right: 0, bottom: 0, left: 20 };
  const barred = windowed({
    margin,
    view: { x: [2, 4] },
    marks: [bar({ x1: [1], x2: [3], y1: [0], y2: [1], color: RED, label: 'bar' })],
    use: [tip],
  });
  expect(hover(barred.el, 40, 50).innerText).toContain('bar');
  expect(hover(barred.el, 10, 50).innerText).not.toContain('bar');
  const dotted = windowed({
    margin,
    view: { x: [2, 4] },
    marks: [dots({ x: [1.8], y: [0.5], r: [3], color: RED, label: 'dot' })],
    use: [tooltip({ mode: 'nearest', text: label => label })],
  });
  expect(hover(dotted.el, 12, 50).innerText).not.toContain('dot');
});

test('an update with an axis equal to the current one prepares and paints nothing', () => {
  let prepares = 0;
  const mark: Mark = {
    type: 'counted',
    color: RED,
    options: {},
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare: () => (prepares++, { paint() {} }),
  };
  const { chart, whys } = windowed({ x: { domain: [0, 10], label: 'X' }, marks: [mark] });
  const paints = whys.length;
  chart.update({ x: { domain: [0, 10], label: 'X' } });
  expect(prepares).toBe(1);
  expect(whys).toHaveLength(paints);
});

/** Every piece of text the chart draws, as boxes in the page. */
const texts = (el: HTMLElement) =>
  [...el.querySelectorAll('div')]
    .filter(d => !d.children.length && d.textContent)
    .map(d => ({ text: d.textContent!, box: d.getBoundingClientRect() }));

test('under a time window panned across the domain the margins hold still and no tick label leaves the chart', () => {
  const day = (d: number) => Date.UTC(2026, 0, d);
  const { el, chart, internals } = windowed({
    width: 400,
    margin: undefined,
    x: time({ label: '' }),
    marks: [line({ x: [day(1), day(366)], y: [0.5, 0.5], color: RED })],
  });
  const margins = new Set<string>();
  for (let i = 0; i < 20; i++) {
    chart.update({ view: { x: [day(1 + i * 17.5), day(13 + i * 17.5)] } });
    const { left, right } = internals.margin();
    margins.add(JSON.stringify({ left, right }));
    const outer = el.firstElementChild!.getBoundingClientRect();
    for (const { text, box } of texts(el)) {
      expect(box.left, text).toBeGreaterThanOrEqual(outer.left);
      expect(box.right, text).toBeLessThanOrEqual(outer.right);
    }
  }
  expect(margins.size).toBe(1);
});

test("a y window with longer tick labels than the whole domain's keeps them inside the chart", () => {
  const { el } = windowed({
    height: 400,
    margin: undefined,
    y: { domain: [0, 10], label: '' },
    view: { y: [2.25, 2.75] },
    marks: [flat(2.5)],
  });
  const outer = el.firstElementChild!.getBoundingClientRect();
  const labels = texts(el).filter(t => t.text.includes('.'));
  expect(labels.length).toBeGreaterThan(1);
  for (const { text, box } of labels) expect(box.left, text).toBeGreaterThanOrEqual(outer.left);
});

test("a y window with shorter tick labels than the whole domain's keeps the whole domain's left margin", () => {
  const left = (view?: { y: [number, number] }) => {
    const { el, internals } = windowed({
      height: 400,
      margin: undefined,
      y: { domain: [0, 10000], label: '' },
      view,
      marks: [flat(2.5)],
    });
    const outer = el.firstElementChild!.getBoundingClientRect();
    for (const { text, box } of texts(el)) expect(box.left, text).toBeGreaterThanOrEqual(outer.left);
    return internals.margin().left;
  };
  expect(left({ y: [2, 3] })).toBe(left());
});

test('a band window labels every category it shows where the whole axis labels every fourth', () => {
  const categories = Array.from({ length: 40 }, (_, i) => 'c' + String(i).padStart(2, '0'));
  const labelled = (view?: { x: [number, number] }) =>
    texts(windowed({ width: 400, x: band({ label: '', categories }), y: bare([0, 1]), view }).el).map(
      t => t.text,
    );
  expect(labelled()).toEqual(['c00', 'c04', 'c08', 'c12', 'c16', 'c20', 'c24', 'c28', 'c32', 'c36']);
  expect(labelled({ x: [9.5, 14.5] })).toEqual(['c10', 'c11', 'c12', 'c13', 'c14']);
});

test('a band window allows for the widths of the categories it shows, not of those outside it', () => {
  const categories = Array.from({ length: 40 }, (_, i) =>
    i ? 'c' + String(i).padStart(2, '0') : 'x'.repeat(60),
  );
  const { el } = windowed({
    width: 400,
    x: band({ label: '', categories }),
    y: bare([0, 1]),
    view: { x: [9.5, 14.5] },
  });
  expect(texts(el).map(t => t.text)).toEqual(['c10', 'c11', 'c12', 'c13', 'c14']);
});

test('a band scale given a reversed domain labels nothing', () => {
  const axis = band({ label: '', categories: ['a', 'b', 'c'] });
  for (const room of [undefined, { length: 400, horizontal: true }])
    expect(axis.scale!({ ...axis, domain: [2, 0] }, () => [0, 1], room).ticks).toEqual([]);
});

test('a window drops an edge label whose rendered width reaches past the chart', () => {
  const wide = 'W'.repeat(10);
  const { el } = windowed({
    width: 400,
    margin: { top: 0, right: 0, bottom: 20, left: 0 },
    x: band({ label: '', categories: Array.from({ length: 20 }, () => wide) }),
    y: bare([0, 1]),
    view: { x: [9.4, 14.4] },
  });
  const outer = el.firstElementChild!.getBoundingClientRect();
  const labels = texts(el);
  expect(labels.length).toBeGreaterThan(0);
  for (const { box } of labels) {
    expect(box.left).toBeGreaterThanOrEqual(outer.left);
    expect(box.right).toBeLessThanOrEqual(outer.right);
  }
});

test('a window equal to the whole domain it replaces still drops the edge labels that reach past the chart', () => {
  const { el, chart } = windowed({
    width: 200,
    margin: { top: 0, right: 0, bottom: 20, left: 0 },
    y: bare([0, 1]),
  });
  const outer = el.firstElementChild!.getBoundingClientRect();
  expect(texts(el).some(t => t.box.left < outer.left)).toBe(true);
  chart.update({ x: { domain: [0, 20], label: '' }, view: { x: [0, 10] } });
  for (const { text, box } of texts(el)) expect(box.left, text).toBeGreaterThanOrEqual(outer.left);
});

const near = (got: number[], want: number[]) => got.forEach((v, i) => expect(v).toBeCloseTo(want[i]!, 9));

/** Every pixel of a chart's 2D canvas. */
const pixels = (el: HTMLElement) => {
  const canvas = el.querySelector('canvas')!;
  return canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
};
/**
 * The largest difference in any channel of any pixel, with colour weighted by alpha. Chrome antialiases
 * the same edge up to 6 levels apart when the path holds more outside the canvas.
 */
const drift = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
  let most = 0;
  for (let i = 0; i < a.length; i += 4) {
    most = Math.max(most, Math.abs(a[i + 3]! - b[i + 3]!));
    for (let k = 0; k < 3; k++)
      most = Math.max(most, Math.abs(a[i + k]! * a[i + 3]! - b[i + k]! * b[i + 3]!) / 255);
  }
  return most;
};
const inkedColumn = (el: HTMLElement, x: number) =>
  Array.from({ length: 100 }, (_, y) => pixel(el, x, y)[3]!).some(a => a > 0);
const wavy = [0.5, 0.2, 0.8, 0.3, 0.9, 0.1, 0.6, 0.4, 0.7, 0.5, 0.3];
/** The mark as it draws without cutting its rows to the window: no row lies outside a plot this wide. */
const everyRow = (m: Mark): Mark => ({
  ...m,
  prepare: (v, p) => m.prepare({ ...v, left: -1e9, width: 2e9 }, p),
});

test.each([
  ['line', 'linear', 1, 45, 40],
  ['line', 'step', 1, 20, 70],
  ['line', 'smooth', 2, 45, 40],
  ['area', 'linear', 1, 47, 42],
  ['area', 'step', 1, 22, 72],
  ['area', 'smooth', 2, 47, 42],
] as const)(
  'a zoomed %s (%s) draws as the points in its window and %i beyond each edge do',
  (kind, curve, keep, edge, middle) => {
    for (const [lo, hi, inked] of [
      [2.5, 6.5, [0, edge]],
      [3.2, 3.8, [50, middle]],
    ] as const) {
      const draw = (from: number, to: number, all = false) => {
        const el = host();
        const x = Float64Array.from({ length: 11 }, (_, i) => i).slice(from, to);
        const y = Float64Array.from(wavy).slice(from, to);
        const mark = kind === 'line' ? line({ x, y, curve, color: RED }) : area({ x, y, curve, color: RED });
        plot(el, { ...frame, y: bare([0, 1]), view: { x: [lo, hi] }, marks: [all ? everyRow(mark) : mark] });
        return el;
      };
      const whole = draw(0, 11);
      expect(
        drift(pixels(whole), pixels(draw(Math.floor(lo) - keep + 1, Math.ceil(hi) + keep, true))),
      ).toBeLessThanOrEqual(8);
      expect(pixel(whole, inked[0], inked[1])[3]).toBeGreaterThan(0);
    }
  },
);

test('a zoomed curve reads the rows in its window, so many columns of rows beyond each edge, and whole columns', () => {
  const x = Float64Array.from({ length: 11 }, (_, i) => i);
  expect(span(x, 0, 10, 25, 65, 1)).toEqual([2, 8]);
  expect(span(x, 0, 10, 25, 65, 2)).toEqual([1, 9]);
  expect(span(x, 0, 10, 32, 38, 1)).toEqual([3, 5]);
  expect(span(x, 0, 10, -5, 200, 2)).toEqual([0, 11]);
  // Four rows to a pixel column: rows 250 to 253 make the column at the left edge, 650 to 653 the one at the right.
  const dense = Float64Array.from({ length: 1001 }, (_, i) => i / 100);
  expect(span(dense, 0, 25, 62.5, 162.5, 1)).toEqual([250, 654]);
  expect(span(dense, 0, 25, 62.5, 162.5, 2)).toEqual([246, 658]);
  expect(span(x, 100, -10, 35, 75, 1)).toEqual([2, 8]);
});

test.each(['line', 'area'] as const)('a %s on a reversed x axis draws as it does reading every row', kind => {
  const draw = (all: boolean) => {
    const el = host();
    const x = Float64Array.from({ length: 11 }, (_, i) => i);
    const mark = kind === 'line' ? line({ x, y: wavy, color: RED }) : area({ x, y: wavy, color: RED });
    plot(el, { ...frame, x: bare([10, 0]), y: bare([0, 1]), marks: [all ? everyRow(mark) : mark] });
    return el;
  };
  const reversed = draw(false);
  expect(drift(pixels(reversed), pixels(draw(true)))).toBeLessThanOrEqual(8);
  expect(inkedColumn(reversed, 50)).toBe(true);
});

test.each(['line', 'area'] as const)(
  'a %s filled with a blend spans the rows it draws, though a value beyond them overflows once projected',
  kind => {
    const el = host();
    const [x, y] = [
      [0, 5, 10],
      [0.5, 0.5, Number.MAX_VALUE],
    ];
    const fill = gradient(0.4, 0);
    const mark = kind === 'line' ? line({ x, y, fill, color: RED }) : area({ x, y, fill, color: RED });
    plot(el, { ...frame, y: bare([0, 1]), marks: [mark] });
    expect(pixel(el, 2, 75)[3]).toBeGreaterThan(0);
  },
);

test.each(['line', 'area'] as const)(
  'a zoomed %s with several points to a pixel column draws as the points round its window do',
  kind => {
    const draw = (from: number, to: number, all = false) => {
      const el = host();
      const x = Float64Array.from({ length: 1001 }, (_, i) => i / 100).slice(from, to);
      const y = Float64Array.from({ length: 1001 }, (_, i) => 0.5 + 0.3 * Math.sin(i / 7)).slice(from, to);
      const mark = kind === 'line' ? line({ x, y, color: RED }) : area({ x, y, color: RED });
      plot(el, { ...frame, y: bare([0, 1]), view: { x: [2.5, 6.5] }, marks: [all ? everyRow(mark) : mark] });
      return el;
    };
    const whole = draw(0, 1001);
    expect(drift(pixels(whole), pixels(draw(230, 671, true)))).toBeLessThanOrEqual(8);
    expect(inkedColumn(whole, 0)).toBe(true);
    expect(inkedColumn(whole, 99)).toBe(true);
  },
);

test.each(['line', 'area'] as const)(
  'a zoomed smooth %s curves through the points in its window though rows outside it share a pixel column',
  kind => {
    const draw = (from: number, curve: Curve = 'smooth', all = false) => {
      const el = host();
      const x = Float64Array.from([
        ...Array.from({ length: 100 }, (_, i) => i / 100),
        ...Array.from({ length: 10 }, (_, i) => i + 1),
      ]).slice(from);
      const y = Float64Array.from([...Array.from({ length: 100 }, () => 0.5), ...wavy.slice(1)]).slice(from);
      const mark = kind === 'line' ? line({ x, y, curve, color: RED }) : area({ x, y, curve, color: RED });
      plot(el, { ...frame, y: bare([0, 1]), view: { x: [3.5, 7.5] }, marks: [all ? everyRow(mark) : mark] });
      return el;
    };
    const whole = draw(0);
    expect(drift(pixels(whole), pixels(draw(100, 'smooth', true)))).toBeLessThanOrEqual(8);
    expect(drift(pixels(whole), pixels(draw(0, 'linear')))).toBeGreaterThan(8);
  },
);

test('zoomed points on the canvas draw as the points whose circles reach the plot do', () => {
  const draw = (rows: [number, number][], view: [number, number] = [2.5, 6.5]) => {
    const el = host();
    const x = Float64Array.from(rows, r => r[0]);
    const y = Float64Array.from(rows, r => r[1]);
    plot(el, {
      ...frame,
      y: bare([0, 1]),
      view: { x: view },
      marks: [dots({ x, y, r: new Float64Array(rows.length).fill(4), color: RED })],
    });
    return el;
  };
  const reaching: [number, number][] = [
    [2.4, 0.5],
    [3, 0.5],
    [4, 1.03],
    [5, 0.5],
    [6.6, 0.5],
  ];
  const whole = draw([[1, 0.5], [2, 0.5], ...reaching, [4, 1.2], [9, 0.5]]);
  expect(drift(pixels(whole), pixels(draw(reaching)))).toBeLessThanOrEqual(8);
  expect(pixel(whole, 0, 50)[3]).toBeGreaterThan(0);
  expect(pixel(whole, 37, 0)[3]).toBeGreaterThan(0);
  // No point inside [3.2, 3.8]; the circles at 3.18 and 3.82 reach in across its edges.
  const edges: [number, number][] = [
    [3.18, 0.5],
    [3.82, 0.5],
  ];
  const empty = draw([[2, 0.5], ...edges, [5, 0.5]], [3.2, 3.8]);
  expect(drift(pixels(empty), pixels(draw(edges, [3.2, 3.8])))).toBeLessThanOrEqual(8);
  expect(pixel(empty, 0, 50)[3]).toBeGreaterThan(0);
  expect(pixel(empty, 99, 50)[3]).toBeGreaterThan(0);
});

test('ctrl + wheel over the plot zooms about the pointer, is prevented and reports the window', async () => {
  const onViewChange = vi.fn();
  const { el, internals } = windowed({ use: [zoom()], onViewChange });
  const under = internals.xValue(30);
  expect(wheel(el, 30, 50, -100, { ctrlKey: true }).defaultPrevented).toBe(true);
  await nextFrame();
  const [lo, hi] = internals.view().x;
  expect(hi! - lo!).toBeLessThan(10);
  expect(Math.abs(internals.xPx(under) - 30)).toBeLessThan(1);
  expect(onViewChange).toHaveBeenCalledWith({ x: [lo, hi], y: [0, 1] });
});

test("a plain wheel is the page's unless wheel is 'plain', and then only while the window can move", async () => {
  const ctrl = windowed({ use: [zoom()] });
  expect(wheel(ctrl.el, 50, 50, -100).defaultPrevented).toBe(false);
  await nextFrame();
  expect(ctrl.internals.view().x).toEqual([0, 10]);
  for (let i = 0; i < 2; i++) {
    expect(wheel(ctrl.el, 50, 50, 100, { ctrlKey: true }).defaultPrevented).toBe(true);
    await nextFrame();
  }

  const { el, internals } = windowed({ use: [zoom({ wheel: 'plain' })] });
  expect(wheel(el, 50, 50, 100).defaultPrevented).toBe(false);
  expect(wheel(el, 50, 50, -100).defaultPrevented).toBe(true);
  await nextFrame();
  expect(internals.view().x[1]! - internals.view().x[0]!).toBeLessThan(10);
  expect(wheel(el, 50, 50, 10000).defaultPrevented).toBe(true);
  await nextFrame();
  expect(internals.view().x).toEqual([0, 10]);
  expect(wheel(el, 50, 50, 100).defaultPrevented).toBe(false);
  expect(wheel(el, 50, 50, -100000).defaultPrevented).toBe(true);
  await nextFrame();
  const [lo, hi] = internals.view().x;
  expect(hi! - lo!).toBeCloseTo(1e-5, 12);
  expect(wheel(el, 50, 50, -100).defaultPrevented).toBe(false);
  expect(wheel(el, 50, 50, 100).defaultPrevented).toBe(true);
  await nextFrame();
  expect(internals.view().x[1]! - internals.view().x[0]!).toBeGreaterThan(1e-5);
});

test("a plain wheel in is the page's at the least width after a pan, and on a chart created there", async () => {
  const { el, internals } = windowed({ use: [zoom({ wheel: 'plain' })] });
  wheel(el, 50, 50, -100000);
  await nextFrame();
  const [lo] = internals.view().x;
  drag(el, [50, 50], [30, 50]);
  await nextFrame();
  expect(internals.view().x[0]).not.toBe(lo);
  expect(wheel(el, 50, 50, -100).defaultPrevented).toBe(false);

  const made = windowed({ view: { x: [5, 5 + 1e-5] }, use: [zoom({ wheel: 'plain' })] });
  expect(wheel(made.el, 50, 50, -100).defaultPrevented).toBe(false);
});

test("a plain wheel out keeps zooming while a window against the domain's edge is narrower than the domain", async () => {
  const { el, internals } = windowed({ view: { x: [0, 5] }, use: [zoom({ wheel: 'plain' })] });
  const widths = [5];
  for (let i = 0; i < 2; i++) {
    expect(wheel(el, 50, 50, 100).defaultPrevented).toBe(true);
    await nextFrame();
    const [lo, hi] = internals.view().x;
    expect(lo).toBe(0);
    expect(hi! - lo!).toBeGreaterThan(widths.at(-1)!);
    widths.push(hi! - lo!);
  }
});

test('a wheel before the frame of a double click zooms from the whole domain', async () => {
  for (const axes of ['x', 'xy'] as const) {
    const { el, internals } = windowed({ view: { x: [2, 4], y: [0.25, 0.75] }, use: [zoom({ axes })] });
    doubleClick(el, 50, 50);
    expect(wheel(el, 50, 50, -100, { ctrlKey: true }).defaultPrevented).toBe(true);
    await nextFrame();
    const { x, y } = internals.view();
    expect(x[1]! - x[0]!).toBeCloseTo(10 * Math.exp(-0.2), 9);
    expect(y[1]! - y[0]!).toBeCloseTo(axes === 'x' ? 0.5 : Math.exp(-0.2), 9);
  }
});

test('a plain wheel in and back out within one frame leaves the whole domain', async () => {
  const { el, internals, whys } = windowed({ use: [zoom({ wheel: 'plain' })] });
  const before = whys.length;
  expect(wheel(el, 30, 50, -100).defaultPrevented).toBe(true);
  expect(wheel(el, 30, 50, 100).defaultPrevented).toBe(true);
  await nextFrame();
  expect(internals.view().x).toEqual([0, 10]);
  expect(whys).toHaveLength(before);
});

test('a wheel in reaches the least width about the pointer and then neither pans nor reports', async () => {
  const onViewChange = vi.fn();
  const { el, internals } = windowed({ view: { x: [2, 6] }, onViewChange, use: [zoom()] });
  const under = internals.xValue(20);
  wheel(el, 20, 50, -100000, { ctrlKey: true });
  await nextFrame();
  const shown = internals.view().x;
  expect(shown[1]! - shown[0]!).toBeCloseTo(1e-5, 12);
  expect(Math.abs(internals.xPx(under) - 20)).toBeLessThan(1);
  onViewChange.mockClear();
  expect(wheel(el, 20, 50, -100, { ctrlKey: true }).defaultPrevented).toBe(true);
  await nextFrame();
  expect(internals.view().x).toEqual(shown);
  expect(onViewChange).not.toHaveBeenCalled();
});

test("on a reversed x axis a wheel in reaches the least width about an off-centre pointer, then a plain wheel is the page's", async () => {
  const { el, internals } = windowed({ x: { domain: [10, 0], label: '' }, use: [zoom({ wheel: 'plain' })] });
  const under = internals.xValue(25);
  wheel(el, 25, 50, -100000);
  await nextFrame();
  const shown = internals.view().x;
  expect(shown[0]! - shown[1]!).toBeCloseTo(1e-5, 12);
  expect(Math.abs(internals.xPx(under) - 25)).toBeLessThan(1);
  expect(wheel(el, 25, 50, -100).defaultPrevented).toBe(false);
  await nextFrame();
  expect(internals.view().x).toEqual(shown);
});

test('a plain wheel zooms in far from zero down to the least window the chart shows', async () => {
  const { el, internals } = windowed({
    x: { domain: [1e15, 1e15 + 10], label: '' },
    view: { x: [1e15 + 4, 1e15 + 5] },
    use: [zoom({ wheel: 'plain' })],
  });
  expect(wheel(el, 50, 50, -100).defaultPrevented).toBe(true);
  await nextFrame();
  const [lo, hi] = internals.view().x;
  expect(hi! - lo!).toBeLessThan(1);
});

test('a press that can pan keeps the browser from starting a text selection', () => {
  const { el } = windowed({ use: [zoom()] });
  const select = () => {
    const e = new Event('selectstart', { bubbles: true, cancelable: true });
    el.firstElementChild!.dispatchEvent(e);
    return e.defaultPrevented;
  };
  press(el, 'pointerdown', 50, 50);
  expect(select()).toBe(true);
  release(el, 50, 50);
  expect(select()).toBe(false);
});

test('a wheel over the margin or the legend does nothing and is not prevented', async () => {
  const { el, internals } = windowed({
    margin: { top: 0, right: 0, bottom: 0, left: 30 },
    marks: [flat(0.5), line({ x: [0, 10], y: [0.2, 0.2], color: RED, label: 'named' })],
    use: [legend(), zoom()],
  });
  expect(wheel(el, 10, 50, -100, { ctrlKey: true }).defaultPrevented).toBe(false);
  const entry = [...el.querySelectorAll('span')].find(s => s.children.length)!;
  const box = entry.getBoundingClientRect();
  const over = new WheelEvent('wheel', {
    bubbles: true,
    cancelable: true,
    ctrlKey: true,
    deltaY: -100,
    clientX: box.left + box.width / 2,
    clientY: box.top + box.height / 2,
  });
  entry.dispatchEvent(over);
  expect(over.defaultPrevented).toBe(false);
  await nextFrame();
  expect(internals.view().x).toEqual([0, 10]);
});

test("a mouse drag pans by the distance dragged and stops at the domain's edge with its width kept", async () => {
  const { el, internals } = windowed({ width: 200, view: { x: [2, 4], y: [0.25, 0.75] }, use: [zoom()] });
  drag(el, [150, 20], [50, 80]);
  await nextFrame();
  near(internals.view().x, [3, 5]);
  expect(internals.view().y).toEqual([0.25, 0.75]);
  drag(el, [50, 50], [53, 50]);
  await nextFrame();
  near(internals.view().x, [3, 5]);
  drag(el, [190, 50], [-1000, 50]);
  await nextFrame();
  near(internals.view().x, [8, 10]);
  expect(internals.view().y).toEqual([0.25, 0.75]);
});

test("a drag back from past the edge moves the window by that drag's own distance", async () => {
  const { el, internals } = windowed({ width: 200, view: { x: [6, 8] }, use: [zoom()] });
  drag(el, [190, 50], [-310, 50]);
  await nextFrame();
  expect(internals.view().x).toEqual([8, 10]);
  drag(el, [50, 50], [100, 50]);
  await nextFrame();
  near(internals.view().x, [7.5, 9.5]);

  const quick = windowed({ width: 200, view: { x: [6, 8] }, use: [zoom()] });
  drag(quick.el, [190, 50], [-310, 50]);
  drag(quick.el, [50, 50], [100, 50]);
  await nextFrame();
  near(quick.internals.view().x, [7.5, 9.5]);
});

test('a double click shows the whole domain and reports it', async () => {
  const onViewChange = vi.fn();
  const { el, internals } = windowed({ view: { x: [2, 4] }, onViewChange, use: [zoom()] });
  doubleClick(el, 50, 50);
  await nextFrame();
  expect(internals.view().x).toEqual([0, 10]);
  expect(onViewChange).toHaveBeenCalledWith({ x: [0, 10], y: [0, 1] });
});

test('a drag hides the tooltip from the move that passes 4 px until a move after the release', async () => {
  const { el } = windowed({
    width: 200,
    view: { x: [2, 4] },
    marks: [line({ x: [0, 10], y: [0.5, 0.5], color: RED, label: 'named' })],
    use: [tooltip({ mode: 'x', title: String, value: String }), zoom()],
  });
  const tip = [...el.querySelectorAll('div')].find(d => d.style.zIndex === '100')!;
  const showing = () => tip.style.display !== 'none';
  press(el, 'pointermove', 100, 50);
  expect(showing()).toBe(true);
  press(el, 'pointerdown', 100, 50);
  press(el, 'pointermove', 102, 50);
  expect(showing()).toBe(true);
  press(el, 'pointermove', 110, 50);
  expect(showing()).toBe(false);
  press(el, 'pointermove', 120, 50);
  expect(showing()).toBe(false);
  await nextFrame();
  expect(showing()).toBe(false);
  release(el, 120, 50);
  press(el, 'pointermove', 121, 50);
  expect(showing()).toBe(false);
  await new Promise(r => setTimeout(r, 0));
  press(el, 'pointermove', 122, 50);
  expect(showing()).toBe(true);
});

test('wheel events within one frame repaint once', async () => {
  const { el, whys } = windowed({ use: [zoom()] });
  const before = whys.length;
  for (let i = 0; i < 3; i++) wheel(el, 50, 50, -50, { ctrlKey: true });
  expect(whys).toHaveLength(before);
  await nextFrame();
  expect(whys).toHaveLength(before + 1);
});

test('zoom() leaves a polar frame alone, and destroy() removes its listeners', async () => {
  const polar = windowed({ frame: 'polar', use: [zoom()] });
  expect(wheel(polar.el, 50, 50, -100, { ctrlKey: true }).defaultPrevented).toBe(false);
  await nextFrame();
  expect(polar.internals.view()).toEqual({ x: [0, 1], y: [0, 1] });

  const { el, chart } = windowed({ use: [zoom()] });
  const root = el.firstElementChild!;
  const fields = at(el, 50, 50);
  chart.destroy();
  const e = new WheelEvent('wheel', { ...fields, ctrlKey: true, deltaY: -100 });
  root.dispatchEvent(e);
  expect(e.defaultPrevented).toBe(false);
});

test('two fingers zoom about their midpoint and pan when they move together; one finger changes nothing', async () => {
  const { el, internals } = windowed({ width: 200, view: { x: [2, 6] }, use: [zoom()] });
  const mid = internals.xValue(100);
  pinch(el, [80, 50], [120, 50], [60, 50], [140, 50]);
  await nextFrame();
  const [lo, hi] = internals.view().x;
  expect(hi! - lo!).toBeCloseTo(2, 9);
  expect(Math.abs(internals.xPx(mid) - 100)).toBeLessThan(1);
  expect(internals.view().y).toEqual([0, 1]);

  const under = internals.xValue(100);
  pinch(el, [60, 50], [140, 50], [40, 50], [120, 50]);
  await nextFrame();
  const [lo2, hi2] = internals.view().x;
  expect(hi2! - lo2!).toBeCloseTo(2, 9);
  expect(Math.abs(internals.xPx(under) - 80)).toBeLessThan(1);

  const shown = internals.view().x;
  const finger = { pointerType: 'touch', pointerId: 3 };
  press(el, 'pointerdown', 100, 50, finger);
  press(el, 'pointermove', 60, 50, finger);
  press(el, 'pointermove', 20, 50, finger);
  press(el, 'pointerup', 20, 50, finger);
  await nextFrame();
  expect(internals.view().x).toEqual(shown);
});

test('zoom({ min }) stops the wheel at that span about the pointer, zoom({ max }) stops it zooming out, and a pan keeps the width', async () => {
  const { el, internals } = windowed({ use: [zoom({ min: 2 })] });
  const under = internals.xValue(30);
  for (let i = 0; i < 3; i++) {
    wheel(el, 30, 50, -1000, { ctrlKey: true });
    await nextFrame();
  }
  const [lo, hi] = internals.view().x;
  expect(hi! - lo!).toBeCloseTo(2, 9);
  expect(Math.abs(internals.xPx(under) - 30)).toBeLessThan(1);
  const held = internals.view().x;
  expect(wheel(el, 30, 50, -100, { ctrlKey: true }).defaultPrevented).toBe(true);
  await nextFrame();
  expect(internals.view().x).toEqual(held);
  drag(el, [50, 50], [30, 50]);
  await nextFrame();
  const [plo, phi] = internals.view().x;
  expect(plo).toBeGreaterThan(lo!);
  expect(phi! - plo!).toBeCloseTo(2, 9);

  const wide = windowed({ view: { x: [4, 6] }, use: [zoom({ max: 5 })] });
  for (let i = 0; i < 2; i++) {
    wheel(wide.el, 50, 50, 1000, { ctrlKey: true });
    await nextFrame();
  }
  const [wlo, whi] = wide.internals.view().x;
  expect(whi! - wlo!).toBeCloseTo(5, 9);
});

test('a pinch keeps to zoom({ min, max }) about the fingers', async () => {
  const { el, internals } = windowed({ width: 200, view: { x: [2, 6] }, use: [zoom({ min: 3, max: 6 })] });
  const mid = internals.xValue(100);
  pinch(el, [90, 50], [110, 50], [60, 50], [140, 50]);
  await nextFrame();
  const [lo, hi] = internals.view().x;
  expect(hi! - lo!).toBeCloseTo(3, 9);
  expect(Math.abs(internals.xPx(mid) - 100)).toBeLessThan(1);
  pinch(el, [40, 50], [160, 50], [95, 50], [105, 50]);
  await nextFrame();
  const [lo2, hi2] = internals.view().x;
  expect(hi2! - lo2!).toBeCloseTo(6, 9);
});

test('zoom limits on a time axis are milliseconds, a max wider than the domain is the domain, and min above max throws', async () => {
  const day = Date.UTC(2026, 0, 1);
  const hour = 3_600_000;
  const timed = windowed({
    x: time({ label: '', domain: [day, day + 24 * hour] }),
    use: [zoom({ min: hour })],
  });
  for (let i = 0; i < 4; i++) {
    wheel(timed.el, 50, 50, -1000, { ctrlKey: true });
    await nextFrame();
  }
  const [tlo, thi] = timed.internals.view().x;
  expect((thi! - tlo!) / hour).toBeCloseTo(1, 6);

  const roomy = windowed({ view: { x: [4, 6] }, use: [zoom({ max: 1000 })] });
  for (let i = 0; i < 3; i++) {
    wheel(roomy.el, 50, 50, 1000, { ctrlKey: true });
    await nextFrame();
  }
  expect(roomy.internals.view().x).toEqual([0, 10]);

  expect(() => zoom({ min: 5, max: 1 })).toThrow('zoom() min 5 is above max 1');
});

test('from a view past a zoom limit a gesture away from it does nothing and one towards it moves as usual', async () => {
  const outside = async (options: Partial<Options>, z: { min?: number; max?: number }, back: number) => {
    const { el, internals } = windowed({ x: { domain: [0, 100], label: '' }, ...options, use: [zoom(z)] });
    const was = internals.view().x;
    wheel(el, 50, 50, -back, { ctrlKey: true });
    await nextFrame();
    expect(internals.view().x).toEqual(was);
    wheel(el, 50, 50, back, { ctrlKey: true });
    await nextFrame();
    const [lo, hi] = internals.view().x;
    expect((hi! - lo!) / (was[1]! - was[0]!)).toBeCloseTo(Math.exp(back * 0.002), 6);
    return { el, internals, was };
  };
  const mounted = await outside({}, { max: 20 }, -100);
  expect(mounted.was).toEqual([0, 100]);
  expect(mounted.internals.view().x).not.toEqual([0, 100]);
  doubleClick(mounted.el, 50, 50);
  await nextFrame();
  expect(mounted.internals.view().x).toEqual([0, 100]);
  wheel(mounted.el, 50, 50, -100, { ctrlKey: true });
  await nextFrame();
  const [rlo, rhi] = mounted.internals.view().x;
  expect(rhi! - rlo!).toBeCloseTo(100 * Math.exp(-0.2), 6);
  await outside({ view: { x: [10, 90] } }, { max: 20 }, -100);
  await outside({ view: { x: [40, 45] } }, { min: 20 }, 100);
});

test('zoom({ min, max }) on a log x axis hold the span in axis values', async () => {
  const narrow = windowed({ x: log({ label: '', domain: [1, 1000] }), use: [zoom({ min: 100 })] });
  for (let i = 0; i < 4; i++) {
    wheel(narrow.el, 50, 50, -1000, { ctrlKey: true });
    await nextFrame();
  }
  const [lo, hi] = narrow.internals.view().x.map(v => narrow.internals.real('x', v));
  expect(hi! - lo!).toBeCloseTo(100, 6);

  const wide = windowed({
    x: log({ label: '', domain: [1, 1e6] }),
    view: { x: [10, 20] },
    use: [zoom({ max: 100 })],
  });
  for (let i = 0; i < 3; i++) {
    wheel(wide.el, 50, 50, 1000, { ctrlKey: true });
    await nextFrame();
  }
  const [wlo, whi] = wide.internals.view().x.map(v => wide.internals.real('x', v));
  expect(whi! - wlo!).toBeCloseTo(100, 6);

  const real = (c: { internals: Internals }) => c.internals.view().x.map(v => c.internals.real('x', v));
  const edge = windowed({
    x: log({ label: '', domain: [1, 1000] }),
    view: { x: [1, 10] },
    use: [zoom({ max: 20 })],
  });
  wheel(edge.el, 100, 50, 350, { ctrlKey: true });
  await nextFrame();
  const [elo, ehi] = real(edge);
  expect(elo).toBeCloseTo(1, 9);
  expect(ehi! - elo!).toBeCloseTo(20, 6);

  const paged = windowed({
    height: 800,
    x: log({ label: '', domain: [1, 1000] }),
    view: { x: [1, 10] },
    use: [zoom({ max: 20 })],
  });
  wheel(paged.el, 100, 50, 40, { ctrlKey: true, deltaMode: 2 });
  await nextFrame();
  const [glo, ghi] = real(paged);
  expect(glo).toBeCloseTo(1, 9);
  expect(ghi! - glo!).toBeCloseTo(20, 6);

  const pinched = windowed({
    x: log({ label: '', domain: [1, 1000] }),
    view: { x: [1, 10] },
    use: [zoom({ max: 20 })],
  });
  pinch(pinched.el, [60, 50], [100, 50], [90, 50], [100, 50]);
  await nextFrame();
  const [plo, phi] = real(pinched);
  expect(plo).toBeCloseTo(1, 9);
  expect(phi! - plo!).toBeCloseTo(20, 6);
});

test('a pinch that moves along a log x axis keeps to zoom({ min, max }) at where it moves to', async () => {
  const real = (c: { internals: Internals }) => c.internals.view().x.map(v => c.internals.real('x', v));
  const x = log({ label: '', domain: [1, 10000] });
  const out = windowed({ x, view: { x: [10, 100] }, use: [zoom({ max: 100 })] });
  const under = out.internals.xValue(75);
  pinch(out.el, [50, 50], [100, 50], [12.5, 50], [37.5, 50]);
  await nextFrame();
  const [olo, ohi] = real(out);
  expect(ohi! - olo!).toBeCloseTo(100, 6);
  expect(Math.abs(out.internals.xPx(under) - 25)).toBeLessThan(1);

  const into = windowed({ x, view: { x: [100, 1000] }, use: [zoom({ min: 500 })] });
  const held = into.internals.xValue(12.5);
  pinch(into.el, [0, 50], [25, 50], [50, 50], [100, 50]);
  await nextFrame();
  const [ilo, ihi] = real(into);
  expect(ihi! - ilo!).toBeCloseTo(500, 6);
  expect(Math.abs(into.internals.xPx(held) - 75)).toBeLessThan(1);
});

test('a brush narrower than zoom({ min }) shows min about its centre, and a reset shows the whole domain past max', async () => {
  const { el, internals } = brushed({ use: [zoom({ min: 4 })] }, 'x', true);
  drag(el, [30, 50], [50, 50]);
  near(internals.view().x, [1, 5]);

  const back = brushed({ use: [zoom({ min: 4 })] }, 'x', true);
  press(back.el, 'pointerdown', 30, 50);
  press(back.el, 'pointermove', 50, 50);
  release(back.el, 30, 50);
  near(back.internals.view().x, [0, 4]);

  const top = brushed({ x: log({ label: '', domain: [1, 1000] }), use: [zoom({ min: 500 })] }, 'x', true);
  drag(top.el, [104, 50], [110, 50]);
  const [tlo, thi] = top.internals.view().x.map(v => top.internals.real('x', v));
  expect(thi).toBeCloseTo(1000, 9);
  expect(thi! - tlo!).toBeCloseTo(500, 6);

  const sideways = brushed({ use: [zoom({ axes: 'y', min: 4 })] }, 'x', true);
  drag(sideways.el, [30, 50], [50, 50]);
  near(sideways.internals.view().x, [2, 4]);

  const limited = windowed({
    x: { domain: [0, 100], label: '' },
    view: { x: [40, 50] },
    use: [zoom({ max: 20 })],
  });
  doubleClick(limited.el, 50, 50);
  await nextFrame();
  expect(limited.internals.view().x).toEqual([0, 100]);
  wheel(limited.el, 50, 50, -500, { ctrlKey: true });
  await nextFrame();
  expect(limited.internals.view().x).not.toEqual([0, 100]);
  tap(limited.el, 50, 50);
  tap(limited.el, 50, 50);
  await nextFrame();
  expect(limited.internals.view().x).toEqual([0, 100]);
});

const tipped = (options: Partial<Options> = {}) =>
  windowed({
    width: 200,
    view: { x: [2, 4] },
    marks: [line({ x: [0, 10], y: [0.5, 0.5], color: RED, label: 'named' })],
    use: [tooltip({ mode: 'x', title: String, value: String }), zoom()],
    ...options,
  });

test('a second finger hides the tooltip the first showed, and a cancel ends the gesture', async () => {
  for (const cancelled of [1, 2]) {
    const { el } = tipped();
    const showing = tipOf(el);
    press(el, 'pointerdown', 100, 50, { pointerType: 'touch', pointerId: 1 });
    expect(showing()).toBe(true);
    press(el, 'pointerdown', 120, 50, { pointerType: 'touch', pointerId: 2 });
    expect(showing()).toBe(false);
    press(el, 'pointercancel', 100, 50, { pointerType: 'touch', pointerId: cancelled });
    await new Promise(r => setTimeout(r, 0));
    tap(el, 100, 50);
    expect(showing()).toBe(true);
  }
});

test('two taps close in time and place show the whole domain and no tooltip; others do not', async () => {
  const now = vi.spyOn(performance, 'now');
  const twice = async (ms: number, dx: number) => {
    const { el, internals } = tipped();
    const showing = tipOf(el);
    now.mockReturnValue(1000);
    tap(el, 100, 50);
    now.mockReturnValue(1000 + ms);
    tap(el, 100 + dx, 50);
    await nextFrame();
    return { x: internals.view().x, showing: showing() };
  };
  expect(await twice(200, 10)).toEqual({ x: [0, 10], showing: false });
  expect(await twice(400, 0)).toEqual({ x: [2, 4], showing: true });
  expect(await twice(200, 30)).toEqual({ x: [2, 4], showing: true });
});

test('a long press neither arms a double tap nor completes one', async () => {
  const now = vi.spyOn(performance, 'now');
  const finger = { pointerType: 'touch', pointerId: 1 };
  const twice = async (first: number, second: number) => {
    const { el, internals } = tipped();
    let t = 1000;
    for (const held of [first, second]) {
      now.mockReturnValue(t);
      press(el, 'pointerdown', 100, 50, finger);
      now.mockReturnValue((t += held));
      press(el, 'pointerup', 100, 50, finger);
      t += 100;
    }
    await nextFrame();
    return internals.view().x;
  };
  expect(await twice(50, 50)).toEqual([0, 10]);
  expect(await twice(50, 2000)).toEqual([2, 4]);
  expect(await twice(2000, 50)).toEqual([2, 4]);
  now.mockRestore();
});

test('a second touch that moves, is cancelled or gains a finger does not reset the view', async () => {
  const now = vi.spyOn(performance, 'now').mockReturnValue(1000);
  const finger = (pointerId: number) => ({ pointerType: 'touch', pointerId });
  const after = async (second: (el: HTMLElement) => void) => {
    const { el, internals } = tipped();
    tap(el, 100, 50);
    second(el);
    await nextFrame();
    return internals.view().x;
  };
  expect(
    await after(el => {
      press(el, 'pointerdown', 100, 50, finger(1));
      press(el, 'pointermove', 110, 50, finger(1));
      press(el, 'pointerup', 110, 50, finger(1));
    }),
  ).toEqual([2, 4]);
  expect(
    await after(el => {
      press(el, 'pointerdown', 100, 50, finger(1));
      press(el, 'pointercancel', 100, 50, finger(1));
    }),
  ).toEqual([2, 4]);
  expect(
    await after(el => {
      press(el, 'pointerdown', 100, 50, finger(1));
      press(el, 'pointerdown', 140, 50, finger(2));
      press(el, 'pointerup', 100, 50, finger(1));
      press(el, 'pointerup', 140, 50, finger(2));
    }),
  ).toEqual([2, 4]);
  now.mockRestore();
});

test('a pinch at the narrowest window keeps the value under a midpoint at a quarter of the plot', async () => {
  const { el, internals } = windowed({ width: 200, view: { x: [4, 4 + 1e-5] }, use: [zoom()] });
  const [lo, hi] = internals.view().x as [number, number];
  const under = lo + (hi - lo) / 4;
  const mid = internals.xPx(under);
  pinch(el, [mid - 10, 50], [mid + 10, 50], [mid - 30, 50], [mid + 30, 50]);
  await nextFrame();
  const [lo2, hi2] = internals.view().x as [number, number];
  expect(hi2 - lo2).toBeCloseTo(hi - lo, 12);
  expect(Math.abs(internals.xPx(under) - mid)).toBeLessThan(1);
});

test('after one finger of a pinch lifts, a new finger pinches with the one still down', async () => {
  const { el, internals } = windowed({ width: 200, view: { x: [2, 6] }, use: [zoom()] });
  const finger = (pointerId: number) => ({ pointerType: 'touch', pointerId });
  press(el, 'pointerdown', 80, 50, finger(1));
  press(el, 'pointerdown', 120, 50, finger(2));
  press(el, 'pointerup', 120, 50, finger(2));
  press(el, 'pointermove', 90, 50, finger(1));
  await nextFrame();
  expect(internals.view().x).toEqual([2, 6]);
  press(el, 'pointerdown', 130, 50, finger(3));
  press(el, 'pointermove', 50, 50, finger(1));
  press(el, 'pointermove', 170, 50, finger(3));
  press(el, 'pointerup', 50, 50, finger(1));
  press(el, 'pointerup', 170, 50, finger(3));
  await nextFrame();
  const [lo, hi] = internals.view().x as [number, number];
  expect(hi - lo).toBeCloseTo(4 / 3, 9);
});

test("zoom() sets touch-action: pan-x pan-y on the chart's root and gives it back on destroy()", () => {
  const { el, chart } = windowed({ use: [zoom()] });
  const root = el.firstElementChild as HTMLElement;
  expect(root.style.touchAction).toBe('pan-x pan-y');
  chart.destroy();
  expect(root.style.touchAction).toBe('');
  const bare = windowed({});
  expect((bare.el.firstElementChild as HTMLElement).style.touchAction).toBe('');
});

/** The brush's rectangle relative to the chart, as [left, top, width, height], or null while hidden. */
const shadeOf = (el: HTMLElement) => {
  const shade = [...el.querySelectorAll('div')].find(d => d.style.opacity === '0.2')!;
  return () => {
    if (shade.style.display === 'none') return null;
    const [r, b] = [shade.getBoundingClientRect(), el.firstElementChild!.getBoundingClientRect()];
    return [r.left - b.left, r.top - b.top, r.width, r.height];
  };
};
const brushed = (options: Partial<Options> = {}, axes?: 'x' | 'y' | 'xy', zoom?: boolean) => {
  const onSelect = vi.fn();
  const made = windowed({
    width: 120,
    height: 120,
    margin: { top: 10, right: 10, bottom: 10, left: 10 },
    ...options,
    use: [brush({ axes, zoom, onSelect }), ...(options.use ?? [])],
  });
  return { ...made, onSelect, shade: shadeOf(made.el) };
};
const spanOf = (onSelect: ReturnType<typeof vi.fn>) => {
  const { x, y } = onSelect.mock.calls.at(-1)![0] as { x: number[]; y: number[] };
  return { x, y };
};

/** A line through x = 0 to end, step 1, on an x fitted exactly to it, with zoom() and follow(). */
const upTo = (end: number, at = (i: number) => i) =>
  line({
    key: 'l',
    x: Array.from({ length: end + 1 }, (_, i) => at(i)),
    y: Array(end + 1).fill(0.5),
    color: RED,
  });
function following(options: Partial<Options> = {}) {
  const onViewChange = vi.fn();
  const w = windowed({
    x: { domain: 'data', label: '' },
    marks: [upTo(10)],
    onViewChange,
    ...options,
    use: [zoom(), follow()],
  });
  const to = (end: number, at?: (i: number) => number) => w.chart.update({ marks: [upTo(end, at)] });
  const moves = () => onViewChange.mock.calls.map(([v]) => v.x);
  return { ...w, onViewChange, to, moves };
}

test('follow() moves a window held at the newest x to the new end at its width, and leaves an automatic x growing', async () => {
  const held = following({ view: { x: [0, 10] } });
  const auto = following();
  held.to(12);
  auto.to(12);
  await nextFrame();
  expect(held.internals.view().x).toEqual([2, 12]);
  expect(held.moves()).toEqual([[2, 12]]);
  expect(auto.internals.view().x).toEqual([0, 12]);
  expect(auto.onViewChange).not.toHaveBeenCalled();
});

test('follow() moves nothing while a pointer is pressed, and the release catches up unless the window was panned away', async () => {
  const still = following({ view: { x: [5, 10] } });
  press(still.el, 'pointerdown', 50, 50);
  still.to(11);
  await nextFrame();
  still.to(12);
  await nextFrame();
  expect(still.internals.view().x).toEqual([5, 10]);
  expect(still.onViewChange).not.toHaveBeenCalled();
  release(still.el, 50, 50);
  await nextFrame();
  expect(still.internals.view().x).toEqual([7, 12]);
  expect(still.moves()).toEqual([[7, 12]]);

  const cancelled = following({ view: { x: [5, 10] } });
  const finger = { pointerType: 'touch', pointerId: 2 };
  press(cancelled.el, 'pointerdown', 50, 50, finger);
  cancelled.to(12);
  await nextFrame();
  expect(cancelled.onViewChange).not.toHaveBeenCalled();
  press(cancelled.el, 'pointercancel', 50, 50, finger);
  await nextFrame();
  expect(cancelled.moves()).toEqual([[7, 12]]);

  const panned = following({ view: { x: [5, 10] } });
  press(panned.el, 'pointerdown', 50, 50);
  panned.to(11);
  press(panned.el, 'pointermove', 60, 50);
  press(panned.el, 'pointermove', 70, 50);
  panned.to(12);
  release(panned.el, 70, 50);
  await nextFrame();
  await nextFrame();
  near(panned.internals.view().x, [4, 9]);
  expect(panned.moves()).toHaveLength(1);
  near(panned.moves()[0]!, [4, 9]);
});

test('follow() takes no right or middle mouse press as a hold, and a context menu or a lost focus ends a hold whose release never came', async () => {
  for (const button of [1, 2]) {
    const c = following({ view: { x: [5, 10] } });
    press(c.el, 'pointerdown', 50, 50, { button });
    c.to(12);
    await nextFrame();
    expect(c.moves()).toEqual([[7, 12]]);
  }
  const pen = following({ view: { x: [5, 10] } });
  press(pen.el, 'pointerdown', 50, 50, { pointerType: 'pen', button: 2 });
  pen.to(12);
  await nextFrame();
  expect(pen.onViewChange).not.toHaveBeenCalled();

  for (const end of [
    (el: HTMLElement) =>
      el.firstElementChild!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true })),
    () => window.dispatchEvent(new Event('blur')),
  ]) {
    const c = following({ view: { x: [5, 10] } });
    press(c.el, 'pointerdown', 50, 50);
    c.to(12);
    await nextFrame();
    expect(c.onViewChange).not.toHaveBeenCalled();
    end(c.el);
    await nextFrame();
    expect(c.moves()).toEqual([[7, 12]]);
    c.to(14);
    await nextFrame();
    expect(c.moves()).toEqual([
      [7, 12],
      [9, 14],
    ]);
  }
});

test('follow() leaves a window panned back, follows again once panned to the end, and never moves backward', async () => {
  const back = following({ view: { x: [3, 8] } });
  back.to(12);
  await nextFrame();
  expect(back.internals.view().x).toEqual([3, 8]);
  drag(back.el, [10, 50], [-1000, 50]);
  await nextFrame();
  near(back.internals.view().x, [7, 12]);
  back.onViewChange.mockClear();
  back.to(14);
  await nextFrame();
  near(back.internals.view().x, [9, 14]);
  expect(back.onViewChange).toHaveBeenCalledTimes(1);

  const past = following({ x: { domain: [0, 20], label: '' }, view: { x: [8, 16] } });
  past.to(12);
  await nextFrame();
  expect(past.internals.view().x).toEqual([8, 16]);
  past.to(18);
  await nextFrame();
  expect(past.internals.view().x).toEqual([10, 18]);
  past.to(15);
  await nextFrame();
  expect(past.internals.view().x).toEqual([10, 18]);
  expect(past.moves()).toEqual([[10, 18]]);
});

test("follow() goes to the newest x on a 'nice' axis, keeps its width over sparse data, and follows time and a reversed x", async () => {
  const nice = following({ x: { domain: 'nice', label: '' }, view: { x: [5, 10] } });
  nice.to(12, i => (i === 12 ? 12.5 : i));
  await nextFrame();
  expect(nice.internals.domain().x[1]).toBeGreaterThan(12.5);
  expect(nice.internals.view().x).toEqual([7.5, 12.5]);

  const sparse = following({ view: { x: [5, 10] } });
  sparse.to(11, i => (i === 11 ? 100 : i));
  await nextFrame();
  expect(sparse.internals.view().x).toEqual([95, 100]);

  const day = 86_400_000;
  const dated = following({
    x: time({ label: '' }),
    view: { x: [5 * day, 10 * day] },
    marks: [upTo(10, i => i * day)],
  });
  dated.to(12, i => i * day);
  await nextFrame();
  expect(dated.internals.view().x).toEqual([7 * day, 12 * day]);

  const reversed = following({ x: { domain: [20, 0], label: '' }, view: { x: [10, 5] } });
  reversed.to(12);
  await nextFrame();
  expect(reversed.internals.view().x).toEqual([12, 7]);
});

test('follow() takes the newest x from the shown series only, so a hidden one ahead does not hold the window', async () => {
  const ahead = (end: number) => line({ key: 'b', label: 'B', x: [0, end], y: [0.5, 0.5], color: RED });
  const c = following({ view: { x: [5, 10] }, marks: [upTo(10), ahead(13)], hidden: ['B'] });
  c.chart.update({ marks: [upTo(12), ahead(15)] });
  await nextFrame();
  expect(c.internals.hidden()).toEqual(['B']);
  expect(c.moves()).toEqual([[7, 12]]);
  // With every series hidden the x is fitted to all of them, and so is the newest x.
  const all = following({ view: { x: [5, 10] }, hidden: ['l'] });
  all.to(12);
  await nextFrame();
  expect(all.internals.hidden()).toEqual(['l']);
  expect(all.moves()).toEqual([[7, 12]]);
});

test('follow() takes a window within half a pixel of the newest x as at its end, also on a plot of no width', async () => {
  // 100 pixels across a width of 5: half a pixel is 0.025.
  const within = following({ view: { x: [4.98, 9.98] } });
  const short = following({ view: { x: [4.97, 9.97] } });
  const flat = following({ view: { x: [5, 10] } });
  const flatBack = following({ view: { x: [3, 8] } });
  for (const c of [within, short, flat, flatBack]) c.to(12);
  for (const c of [flat, flatBack]) c.chart.update({ width: 0 });
  await nextFrame();
  near(within.internals.view().x, [7, 12]);
  expect(short.internals.view().x).toEqual([4.97, 9.97]);
  expect(short.onViewChange).not.toHaveBeenCalled();
  expect(flat.moves()).toEqual([[7, 12]]);
  expect(flatBack.onViewChange).not.toHaveBeenCalled();
});

test('follow() on a chart of no width waits until it has room, and then catches up', async () => {
  const hidden = following({ width: 0, view: { x: [5, 10] } });
  hidden.to(12);
  await nextFrame();
  expect(hidden.onViewChange).not.toHaveBeenCalled();
  hidden.chart.update({ width: 100 });
  await nextFrame();
  expect(hidden.moves()).toEqual([[7, 12]]);
});

test('follow() takes no step for the first data of an empty chart, only for the next, and none once destroyed', async () => {
  const empty = following({ view: { x: [5, 10] }, x: { domain: [0, 20], label: '' }, marks: [] });
  empty.to(10);
  await nextFrame();
  expect(empty.internals.view().x).toEqual([5, 10]);
  expect(empty.onViewChange).not.toHaveBeenCalled();
  empty.to(12);
  await nextFrame();
  expect(empty.moves()).toEqual([[7, 12]]);

  const gone = following({ view: { x: [5, 10] } });
  gone.to(12);
  gone.chart.destroy();
  await nextFrame();
  expect(gone.onViewChange).not.toHaveBeenCalled();
});

const missingKinds = [
  ['line', (x: number[]) => line({ key: 'm', x, y: x.map(() => 0.5), color: RED })],
  ['area', (x: number[]) => area({ key: 'm', x, y: x.map(() => 0.5), color: RED })],
  ['dots', (x: number[]) => dots({ key: 'm', x, y: x.map(() => 0.5), r: x.map(() => 2), color: RED })],
  [
    'candlestick',
    (x: number[]) => {
      const at = x.map(() => 0.5);
      return candlestick({ key: 'm', x, open: at, high: at, low: at, close: at, color: RED });
    },
  ],
] as const;

test.each(missingKinds)(
  'follow() takes an x of %s with only missing values as no data, as it takes an empty chart',
  async (_, mark) => {
    const c = following({
      view: { x: [5, 10] },
      x: { domain: [0, 20], label: '' },
      marks: [mark([Number.NaN, Infinity, -Infinity])],
    });
    const to = (end: number) =>
      c.chart.update({ marks: [mark(Array.from({ length: end + 1 }, (_, i) => i))] });
    to(12);
    await nextFrame();
    expect(c.internals.view().x).toEqual([5, 10]);
    expect(c.onViewChange).not.toHaveBeenCalled();
    c.internals.propose({ x: [7, 12] });
    c.onViewChange.mockClear();
    to(14);
    await nextFrame();
    const [moved] = c.moves() as [number, number][];
    expect(c.moves()).toHaveLength(1);
    near(moved!, [9, 14]);
  },
);

const widened = [
  [
    'candlestick',
    0.6,
    (x: number[], width: number) => {
      const at = x.map(() => 0.5);
      return candlestick({ key: 'm', x, open: at, high: at, low: at, close: at, width, color: RED });
    },
  ],
  [
    'candlestick',
    2,
    (x: number[], width: number) => {
      const at = x.map(() => 0.5);
      return candlestick({ key: 'm', x, open: at, high: at, low: at, close: at, width, color: RED });
    },
  ],
  [
    'box',
    0.6,
    (x: number[], width: number) => {
      const at = x.map(() => 0.5);
      return box({ key: 'm', x, min: at, q1: at, median: at, q3: at, max: at, width, color: RED });
    },
  ],
  [
    'box',
    2,
    (x: number[], width: number) => {
      const at = x.map(() => 0.5);
      return box({ key: 'm', x, min: at, q1: at, median: at, q3: at, max: at, width, color: RED });
    },
  ],
  [
    'dodged bar',
    0.8,
    (x: number[], width: number) => bar({ key: 'm', x, y: x.map(() => 0.5), dodge: 'd', width, color: RED }),
  ],
  [
    'dodged bar',
    2,
    (x: number[], width: number) => bar({ key: 'm', x, y: x.map(() => 0.5), dodge: 'd', width, color: RED }),
  ],
  [
    'stacked bar',
    2,
    (x: number[], width: number) => bar({ key: 'm', x, y: x.map(() => 0.5), stack: 's', width, color: RED }),
  ],
  [
    'heatmap',
    1,
    (x: number[]) =>
      heatmap({
        key: 'm',
        values: x.map(() => 0.5),
        columns: x.length,
        color: sequential({ stops: ['#ff0000', '#0000ff'] }),
      }),
  ],
] as const;

test.each(widened)(
  'follow() takes the x a %s of width %s stands at as the newest, not its edge',
  async (_, width, mark) => {
    const c = following({
      view: { x: [5, 10] },
      x: { domain: [-5, 20], label: '' },
      marks: [
        mark(
          Array.from({ length: 11 }, (_, i) => i),
          width,
        ),
      ],
    });
    c.chart.update({
      marks: [
        mark(
          Array.from({ length: 12 }, (_, i) => i),
          width,
        ),
      ],
    });
    await nextFrame();
    expect(c.moves()).toHaveLength(1);
    near(c.moves()[0] as [number, number], [6, 11]);
  },
);

test('follow() takes the x an upright error bar stands at, and no x from the ends of a level one', async () => {
  const xs = (end: number) => Array.from({ length: end + 1 }, (_, i) => i);
  const upright = (end: number) => {
    const x = xs(end);
    return errorBars({ key: 'm', x, y1: x.map(() => 0.2), y2: x.map(() => 0.8), color: RED });
  };
  const level = (end: number) => {
    const x = xs(end);
    return errorBars({
      key: 'e',
      y: x.map(() => 0.5),
      x1: x.map(v => v - 1),
      x2: x.map(v => v + 1),
      color: RED,
    });
  };
  const beside = (end: number) => [
    level(end),
    dots({ key: 'd', x: xs(end), y: xs(end).map(() => 0.5), r: xs(end).map(() => 3), color: RED }),
  ];
  for (const marks of [(end: number) => [upright(end)], beside]) {
    const c = following({ view: { x: [5, 10] }, x: { domain: [-5, 20], label: '' }, marks: marks(10) });
    c.chart.update({ marks: marks(12) });
    await nextFrame();
    expect(c.moves()).toHaveLength(1);
    near(c.moves()[0] as [number, number], [7, 12]);
  }
  const alone = following({ view: { x: [5, 10] }, x: { domain: [-5, 20], label: '' }, marks: [level(10)] });
  alone.chart.update({ marks: [level(12)] });
  await nextFrame();
  expect(alone.onViewChange).not.toHaveBeenCalled();
});

test('follow() reads the x of a custom mark that gives no places, which still compiles as a Mark', async () => {
  const custom = (end: number): Mark => {
    const x = Array.from({ length: end + 1 }, (_, i) => i);
    return {
      type: 'custom',
      key: 'c',
      color: RED,
      options: { end },
      points: x.length,
      channels: { x: [x], y: [x.map(() => 0.5)] },
      prepare: () => ({ paint() {} }),
    };
  };
  const c = following({ view: { x: [5, 10] }, marks: [custom(10)] });
  c.chart.update({ marks: [custom(12)] });
  await nextFrame();
  expect(c.moves()).toEqual([[7, 12]]);
});

test("an x brush spans the plot's height and reports the span dragged once, on release, cut to the plot", () => {
  const { el, onSelect, shade } = brushed({}, 'x');
  press(el, 'pointerdown', 30, 40);
  press(el, 'pointermove', 50, 60);
  press(el, 'pointermove', 70, 80);
  expect(shade()).toEqual([30, 10, 40, 100]);
  expect(onSelect).not.toHaveBeenCalled();
  release(el, 70, 80);
  expect(onSelect).toHaveBeenCalledTimes(1);
  const { x, y } = spanOf(onSelect);
  expect(Math.abs(x[0]! - 2) + Math.abs(x[1]! - 6)).toBeLessThan(0.1);
  expect(y).toEqual([0, 1]);
  expect(shade()).toEqual([30, 10, 40, 100]);

  drag(el, [70, 50], [30, 50]);
  expect(onSelect).toHaveBeenCalledTimes(3);
  expect(onSelect.mock.calls[1]).toEqual([null]);
  near(spanOf(onSelect).x, x);
  drag(el, [50, 50], [500, 50]);
  near(spanOf(onSelect).x, [4, 10]);
  expect(shade()).toEqual([50, 10, 60, 100]);
  drag(el, [50, 50], [-500, 50]);
  near(spanOf(onSelect).x, [0, 4]);
});

test('a release away from the last move ends the brush where it lets go', () => {
  const { el, onSelect, shade } = brushed({}, 'x');
  press(el, 'pointerdown', 30, 50);
  press(el, 'pointermove', 50, 50);
  release(el, 70, 50);
  near(spanOf(onSelect).x, [2, 6]);
  expect(shade()).toEqual([30, 10, 40, 100]);
});

test('a brush whose onSelect(null) destroys the chart on a press leaves no gesture to report', () => {
  const { el, chart, onSelect } = brushed({}, 'x');
  drag(el, [30, 50], [70, 50]);
  onSelect.mockReset().mockImplementation(range => range === null && chart.destroy());
  const to = at(el, 90, 50);
  press(el, 'pointerdown', 50, 50);
  for (const type of ['pointermove', 'pointerup'])
    document.dispatchEvent(new PointerEvent(type, { ...to, pointerType: 'mouse', pointerId: 1 }));
  expect(onSelect.mock.calls).toEqual([[null]]);
});

test('a y brush spans the width and an xy brush both ways, in ascending values', () => {
  const y = brushed({}, 'y');
  drag(y.el, [30, 30], [70, 90]);
  expect(y.shade()).toEqual([10, 30, 100, 60]);
  const got = spanOf(y.onSelect);
  expect(got.x).toEqual([0, 10]);
  near(got.y, [0.2, 0.8]);
  const xy = brushed({}, 'xy');
  drag(xy.el, [70, 90], [30, 30]);
  expect(xy.shade()).toEqual([30, 30, 40, 60]);
  near(spanOf(xy.onSelect).x, [2, 6]);
  near(spanOf(xy.onSelect).y, [0.2, 0.8]);
});

test('a press without a drag clears a shown brush with one null, and Escape abandons a drag without a call', async () => {
  const { el, onSelect, shade } = brushed();
  click(el, 50, 50);
  expect(onSelect).not.toHaveBeenCalled();
  drag(el, [30, 50], [70, 50]);
  onSelect.mockClear();
  click(el, 50, 50);
  expect(onSelect.mock.calls).toEqual([[null]]);
  expect(shade()).toBe(null);
  click(el, 50, 50);
  expect(onSelect).toHaveBeenCalledTimes(1);

  onSelect.mockClear();
  press(el, 'pointerdown', 30, 50);
  press(el, 'pointermove', 60, 50);
  expect(shade()).not.toBe(null);
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  expect(shade()).toBe(null);
  press(el, 'pointermove', 80, 50);
  release(el, 80, 50);
  expect(shade()).toBe(null);
  expect(onSelect).not.toHaveBeenCalled();
});

test('a drag across an x brush with no width along x is a press', () => {
  const { el, onSelect, shade } = brushed({}, 'x');
  drag(el, [50, 20], [50, 90]);
  expect(shade()).toBe(null);
  expect(onSelect).not.toHaveBeenCalled();
});

test.each([
  ['brush first', true],
  ['zoom first', false],
])('with zoom() (%s) a plain drag brushes and shift + drag pans', async (_, first) => {
  const onSelect = vi.fn();
  const features = [brush({ onSelect }), zoom()];
  const { el, internals } = windowed({
    width: 200,
    view: { x: [2, 4] },
    use: first ? features : features.reverse(),
  });
  drag(el, [150, 50], [50, 50]);
  await nextFrame();
  expect(internals.view().x).toEqual([2, 4]);
  expect(onSelect).toHaveBeenCalledTimes(1);
  onSelect.mockClear();
  drag(el, [150, 50], [50, 50], { shiftKey: true });
  await nextFrame();
  near(internals.view().x, [3, 5]);
  expect(onSelect.mock.calls).toEqual([[null]]);
  expect(shadeOf(el)()).toBe(null);
});

test("beside zoom({ drag: 'pan' }) a brush takes no drag", async () => {
  const onSelect = vi.fn();
  const { el, internals } = windowed({
    width: 200,
    view: { x: [2, 4] },
    use: [brush({ onSelect }), zoom({ drag: 'pan' })],
  });
  drag(el, [150, 50], [50, 50]);
  await nextFrame();
  near(internals.view().x, [3, 5]);
  expect(onSelect).not.toHaveBeenCalled();
  expect(shadeOf(el)()).toBe(null);
});

test("zoom({ drag: 'pan' }) alone pans with a plain drag", async () => {
  const { el, internals } = windowed({ width: 200, view: { x: [2, 4] }, use: [zoom({ drag: 'pan' })] });
  drag(el, [150, 50], [50, 50]);
  await nextFrame();
  near(internals.view().x, [3, 5]);
});

test('a shown brush is cleared with one null by an update, a resize or a zoom step', async () => {
  for (const change of [
    (c: { chart: { update(o: Partial<Options>): void } }) => c.chart.update({}),
    (c: { chart: { update(o: Partial<Options>): void } }) => c.chart.update({ height: 140 }),
    (c: { el: HTMLElement }) => void wheel(c.el, 50, 50, -100, { ctrlKey: true }),
    (c: { el: HTMLElement }) => void wheel(c.el, 50, 50, -100, { metaKey: true }),
  ]) {
    const made = brushed({ use: [zoom()] });
    drag(made.el, [30, 50], [70, 50]);
    made.onSelect.mockClear();
    change(made as never);
    await nextFrame();
    expect(made.onSelect.mock.calls).toEqual([[null]]);
    expect(made.shade()).toBe(null);
  }
});

test('a brush that zooms to its selection leaves no rectangle', () => {
  let chart!: { update(o: Partial<Options>): void };
  const onSelect = vi.fn(
    (r: { x: [number, number]; y: [number, number] } | null) => r && chart.update({ view: r }),
  );
  const made = windowed({
    width: 120,
    height: 120,
    margin: { top: 10, right: 10, bottom: 10, left: 10 },
    use: [brush({ onSelect })],
  });
  chart = made.chart;
  drag(made.el, [30, 50], [70, 50]);
  near(made.internals.view().x, (onSelect.mock.calls[0]![0] as { x: number[] }).x);
  expect(Math.abs(made.internals.view().x[0]! - 2)).toBeLessThan(0.1);
  expect(onSelect.mock.calls.at(-1)).toEqual([null]);
  expect(onSelect).toHaveBeenCalledTimes(2);
  expect(shadeOf(made.el)()).toBe(null);
});

test('brush({ zoom: true }) reports the range once, then shows it on x alone and leaves no rectangle', () => {
  const { el, onSelect, shade, internals } = brushed({ view: { y: [0.2, 0.8] } }, 'x', true);
  const shown: number[][] = [];
  onSelect.mockImplementation(() => shown.push(internals.view().x));
  drag(el, [30, 50], [70, 50]);
  expect(onSelect).toHaveBeenCalledTimes(1);
  const { x, y } = spanOf(onSelect);
  expect(Math.abs(x[0]! - 2) + Math.abs(x[1]! - 6)).toBeLessThan(0.1);
  expect(y).toEqual([0.2, 0.8]);
  expect(shown).toEqual([[0, 10]]);
  near(internals.view().x, x);
  expect(internals.view().y).toEqual([0.2, 0.8]);
  expect(shade()).toBe(null);
  click(el, 50, 50);
  expect(onSelect).toHaveBeenCalledTimes(1);
});

test('brush({ zoom: true }) on a reversed x axis reports ascending values and shows the window reversed', () => {
  const { el, onSelect, internals } = brushed({ x: { domain: [10, 0], label: '' } }, 'x', true);
  drag(el, [50, 50], [90, 50]);
  const { x } = spanOf(onSelect);
  expect(Math.abs(x[0]! - 2) + Math.abs(x[1]! - 6)).toBeLessThan(0.1);
  near(internals.view().x, [x[1]!, x[0]!]);
});

test('brush({ zoom: true }) on xy sets both windows, a press sets none, and zoom() still resets on a double click', async () => {
  const xy = brushed({ use: [zoom({ axes: 'xy' })] }, 'xy', true);
  click(xy.el, 50, 50);
  expect(xy.internals.view()).toEqual({ x: [0, 10], y: [0, 1] });
  drag(xy.el, [70, 90], [30, 30]);
  near(xy.internals.view().x, [2, 6]);
  near(xy.internals.view().y, [0.2, 0.8]);
  click(xy.el, 50, 50);
  near(xy.internals.view().x, [2, 6]);
  doubleClick(xy.el, 50, 50);
  await nextFrame();
  expect(xy.internals.view()).toEqual({ x: [0, 10], y: [0, 1] });
  expect(xy.onSelect).toHaveBeenCalledTimes(1);

  const quiet = windowed({ use: [brush({ zoom: true })] });
  drag(quiet.el, [30, 50], [70, 50]);
  near(quiet.internals.view().x, [3, 7]);

  const onViewChange = vi.fn();
  const gone = brushed({ onViewChange }, 'x', true);
  gone.onSelect.mockImplementation(() => gone.chart.destroy());
  press(gone.el, 'pointerdown', 30, 50);
  press(gone.el, 'pointermove', 70, 50);
  press(gone.el, 'pointerup', 70, 50);
  expect(gone.onSelect).toHaveBeenCalledTimes(1);
  expect(onViewChange).not.toHaveBeenCalled();

  const plain = brushed({}, 'xy');
  drag(plain.el, [70, 90], [30, 30]);
  expect(plain.internals.view()).toEqual({ x: [0, 10], y: [0, 1] });
});

test('brushing hides the tooltip; a touch drag does not brush; a polar frame ignores it', async () => {
  const onSelect = vi.fn();
  const { el } = windowed({
    width: 200,
    marks: [line({ x: [0, 10], y: [0.5, 0.5], color: RED, label: 'named' })],
    use: [tooltip({ mode: 'x', title: String, value: String }), brush({ onSelect })],
  });
  const showing = tipOf(el);
  press(el, 'pointermove', 100, 50);
  expect(showing()).toBe(true);
  press(el, 'pointerdown', 100, 50);
  press(el, 'pointermove', 110, 50);
  expect(showing()).toBe(false);
  release(el, 110, 50);
  await new Promise(r => setTimeout(r, 0));
  press(el, 'pointermove', 120, 50);
  expect(showing()).toBe(true);

  onSelect.mockClear();
  const finger = { pointerType: 'touch', pointerId: 2 };
  press(el, 'pointerdown', 50, 50, finger);
  press(el, 'pointermove', 90, 50, finger);
  press(el, 'pointerup', 90, 50, finger);
  expect(onSelect).not.toHaveBeenCalled();

  const polar = brushed({ frame: 'polar' });
  drag(polar.el, [30, 50], [70, 50]);
  expect(polar.onSelect).not.toHaveBeenCalled();
  expect(polar.shade()).toBe(null);
});

const series = (name: string, y: number, color = RED) =>
  line({ x: [0, 10], y: [y, y], curve: 'step', color, width: 4, label: name });
const rise = (name: string, top: number) =>
  line({ x: [0, 10], y: [0, top], color: RED, width: 4, label: name });
const grab = (got: (c: Internals) => void) => (c: Internals) => (got(c), { destroy() {} });

test('a series hidden from the start is not drawn, sampled, hit or labelled, and is still named', () => {
  const el = host();
  let internals!: Internals;
  const note: Mark = {
    type: 'noted',
    group: 'B',
    color: RED,
    options: {},
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare: view => ({ paint() {}, labels: [{ x: 50 * view.dpr, y: 50 * view.dpr, text: 'note' }] }),
  };
  const marks = [
    series('A', 0.25),
    series('B', 0.75, BLUE),
    dots({ x: [5], y: [0.75], r: [3], color: BLUE, group: 'B' }),
    note,
  ];
  let shown!: Internals;
  plot(host(), { ...frame, marks, use: [grab(c => (shown = c))] });
  expect(shown.hit(50, shown.yPx(0.75), 20)).not.toBeNull();
  plot(el, {
    ...frame,
    hidden: ['B'],
    marks,
    use: [tooltip({ mode: 'x', title: () => 'title', value: String }), grab(c => (internals = c))],
  });
  expect(pixel(el, 50, internals.yPx(0.25))).toEqual(RED_PIXEL);
  expect(pixel(el, 50, internals.yPx(0.75))[3]).toBe(0);
  expect(el.textContent).not.toContain('note');
  expect(internals.hit(50, internals.yPx(0.75), 20)).toBeNull();
  expect(hover(el, 50, 50).textContent).toContain('A: 0.25');
  expect(el.textContent).not.toContain('B:');
  expect(el.querySelector('canvas')!.ariaLabel).toBe('A, B');
});

test('hiding a series re-fits a nice domain to what is shown, unless the axis fits all or is fixed', () => {
  const marks = [rise('a', 1), rise('b', 2), rise('c', 20)];
  const make = (y: Axis) => {
    let internals!: Internals;
    const el = host();
    plot(el, { ...frame, y, marks, use: [grab(c => (internals = c))] });
    return { el, internals };
  };
  const nice = make({ domain: 'nice', label: '' });
  expect(nice.internals.view().y[1]).toBe(20);
  nice.internals.hide(['c']);
  expect(nice.internals.view().y[1]).toBe(2);
  nice.internals.hide(['a', 'b', 'c']);
  expect(nice.internals.view().y[1]).toBe(2);
  expect(pixel(nice.el, 30, nice.internals.yPx(0.6))[3]).toBe(0);
  expect(pixel(nice.el, 30, nice.internals.yPx(0.3))[3]).toBe(0);

  const all = make({ domain: 'nice', label: '', fit: 'all' });
  all.internals.hide(['c']);
  expect(all.internals.view().y[1]).toBe(20);

  const fixed = make({ domain: [0, 50], label: '' });
  fixed.internals.hide(['c']);
  expect(fixed.internals.view().y).toEqual([0, 50]);
});

test('the hidden ids are read when given, not later through the caller array', () => {
  let internals!: Internals;
  const ids: string[] = [];
  const chart = plot(host(), {
    ...frame,
    hidden: ids,
    marks: [series('A', 0.25), series('B', 0.75), series('C', 0.5)],
    onHiddenChange: got => got.push('C'),
    use: [grab(c => (internals = c))],
  });
  ids.push('B');
  chart.update({ hidden: ids });
  expect(internals.marks().map(k => k.label)).toEqual(['A', 'C']);
  const given = ['A'];
  internals.hide(given);
  expect(internals.marks().map(k => k.label)).toEqual(['B', 'C']);
  chart.update({ height: 140 });
  expect(internals.marks().map(k => k.label)).toEqual(['B', 'C']);
  expect(internals.hidden()).toEqual(['A']);
  chart.update({ hidden: given });
  expect(internals.marks().map(k => k.label)).toEqual(['B']);
  expect(internals.hidden()).toEqual(['A', 'C']);
});

test('an axis of a chart hidden from the start keeps its first domain while its data changes', () => {
  let internals!: Internals;
  const chart = plot(host(), {
    ...frame,
    y: { domain: 'nice', label: '' },
    hidden: ['a'],
    marks: [rise('a', 2)],
    use: [grab(c => (internals = c))],
  });
  expect(internals.view().y[1]).toBe(2);
  chart.update({ marks: [rise('a', 20)] });
  expect(internals.view().y[1]).toBe(2);
});

test('hide() reports the hidden ids once, update() reports nothing, and unknown ids are kept', () => {
  const el = host();
  let internals!: Internals;
  const onHiddenChange = vi.fn();
  const chart = plot(el, {
    ...frame,
    marks: [series('A', 0.25), series('B', 0.75)],
    onHiddenChange,
    use: [grab(c => (internals = c))],
  });
  internals.hide(['B']);
  expect(onHiddenChange.mock.calls).toEqual([[['B']]]);
  expect(internals.hidden()).toEqual(['B']);
  chart.update({ hidden: ['nobody', 'A'] });
  expect(onHiddenChange).toHaveBeenCalledTimes(1);
  expect(internals.hidden()).toEqual(['nobody', 'A']);
  internals.hide(['A', 'nobody']);
  expect(onHiddenChange).toHaveBeenCalledTimes(1);
  expect(internals.listed()).toHaveLength(2);
  expect(internals.marks().map(k => k.label)).toEqual(['B']);
  expect(pixel(el, 50, internals.yPx(0.75))).toEqual(RED_PIXEL);
  expect(pixel(el, 50, internals.yPx(0.25))[3]).toBe(0);
});

test('hiding the focused series lights the rest, and one series left picks out its rows', () => {
  const el = host();
  let internals!: Internals;
  plot(el, {
    ...frame,
    dim: 0.3,
    marks: [series('A', 0.25), series('B', 0.75)],
    use: [grab(c => (internals = c))],
  });
  internals.focus('B');
  expect(pixel(el, 50, internals.yPx(0.25))[3]).toBeLessThan(100);
  internals.hide(['B']);
  expect(pixel(el, 50, internals.yPx(0.25))).toEqual(RED_PIXEL);

  const two = host();
  let chart!: Internals;
  plot(two, {
    ...frame,
    dim: 0.3,
    marks: [
      bar({ x1: [1, 5], x2: [3, 7], y1: [0, 0], y2: [0.8, 0.8], color: RED, label: 'a' }),
      bar({ x1: [8], x2: [10], y1: [0], y2: [0.8], color: RED, label: 'b' }),
    ],
    use: [tooltip({ mode: 'nearest', text: () => 'tip' }), grab(c => (chart = c))],
  });
  chart.hide(['b']);
  hover(two, 20, 55);
  expect(pixel(two, 20, 55)).toEqual(RED_PIXEL);
  expect(pixel(two, 60, 55)[3]).toBeLessThan(100);
});

test('a zoom window is clamped while a series is hidden and comes back when it is shown', () => {
  let internals!: Internals;
  const onViewChange = vi.fn();
  plot(host(), {
    ...frame,
    y: { domain: 'nice', label: '' },
    view: { y: [50, 90] },
    marks: [rise('low', 60), rise('tall', 100)],
    onViewChange,
    use: [grab(c => (internals = c))],
  });
  expect(internals.view().y).toEqual([50, 90]);
  internals.hide(['tall']);
  const [lo, hi] = internals.view().y;
  expect(hi).toBe(internals.domain().y[1]);
  expect(hi).toBeLessThan(90);
  expect(hi - lo).toBeCloseTo(40);
  internals.hide([]);
  expect(internals.view().y).toEqual([50, 90]);
  expect(onViewChange).not.toHaveBeenCalled();
});

test('a hidden WebGL mark is drawn again when shown, and released only when it leaves the marks or the chart', () => {
  const el = host();
  let internals!: Internals;
  const released: string[] = [];
  const at = (x: number, label: string, color: string) => {
    const k = dots({
      x: new Float64Array(20_000).fill(x),
      y: new Float64Array(20_000).fill(0.5),
      r: new Float64Array(20_000).fill(3),
      color,
      label,
    });
    const free = k.release!.bind(k);
    k.release = layer => (released.push(label), free(layer));
    return k;
  };
  const [a, b] = [at(3, 'A', RED), at(7, 'B', BLUE)];
  const chart = plot(el, { ...frame, marks: [a, b], use: [grab(c => (internals = c))] });
  expect(pixel(el, 70, 50, 1)).toEqual([0, 0, 255, 255]);
  internals.hide(['B']);
  expect(pixel(el, 70, 50, 1)[3]).toBe(0);
  expect(pixel(el, 30, 50, 1)).toEqual(RED_PIXEL);
  internals.hide([]);
  expect(pixel(el, 70, 50, 1)).toEqual([0, 0, 255, 255]);
  expect(released).toEqual([]);
  internals.hide(['B']);
  chart.update({ marks: [a] });
  expect(released).toEqual(['B']);
  chart.destroy();
  expect(released).toEqual(['B', 'A']);
});

test('under animate() hiding a series paints the final state at once', () => {
  fakeClock();
  const el = host();
  let internals!: Internals;
  plot(el, {
    ...frame,
    marks: [series('A', 0.25), series('B', 0.75)],
    use: [animate({ duration: 600 }), grab(c => (internals = c))],
  });
  vi.advanceTimersByTime(1000);
  internals.hide(['B']);
  expect(pixel(el, 50, internals.yPx(0.75))[3]).toBe(0);
  expect(pixel(el, 50, internals.yPx(0.25))).toEqual(RED_PIXEL);
});

test('under animate() the same hidden ids in another order leave a data change to cross-fade', () => {
  fakeClock();
  const el = host();
  let internals!: Internals;
  const chart = plot(el, {
    ...frame,
    hidden: ['B', 'A'],
    marks: [series('A', 0.5), series('B', 0.5), series('C', 0.25)],
    use: [animate({ duration: 600 }), grab(c => (internals = c))],
  });
  vi.advanceTimersByTime(1000);
  chart.update({ hidden: ['A', 'B'], marks: [series('A', 0.5), series('B', 0.5), series('C', 0.75)] });
  expect(pixel(el, 50, internals.yPx(0.25))).toEqual(RED_PIXEL);
});

const days = (n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => f(i));
const fitY = { domain: 'nice', label: '', fit: 'window' } satisfies Axis;
const climb = line({ x: days(180, i => i), y: days(180, i => 2 * i), color: RED, label: 'climb' });
const daily = (options: Partial<Options> = {}) =>
  windowed({ x: { domain: 'data', label: '' }, y: fitY, marks: [climb], ...options });

test("fit: 'window' fits y to the points inside the x window; without it y keeps the whole extent", () => {
  expect(daily({ view: { x: [50, 87.5] } }).internals.view().y).toEqual([100, 180]);
  expect(daily({ view: { x: [50, 87.5] }, y: { domain: 'nice', label: '' } }).internals.view().y).toEqual([
    0, 400,
  ]);
  expect(daily().internals.view().y).toEqual([0, 400]);
});

test("fit: 'window' counts a line's value at the window's edge, leaves out a hidden series and keeps a baseline", () => {
  const steep = line({ x: [0, 10, 20], y: [1000, 10, 20], color: RED });
  expect(windowed({ y: fitY, view: { x: [5, 10] }, marks: [steep] }).internals.view().y).toEqual([0, 550]);

  const high = line({ x: [0, 179], y: [1000, 1000], color: RED, label: 'high' });
  const { internals } = daily({ view: { x: [50, 87.5] }, marks: [climb, high] });
  expect(internals.view().y).toEqual([100, 1000]);
  internals.hide(['high']);
  expect(internals.view().y).toEqual([100, 180]);

  const bars = bar({ x1: days(10, i => i), x2: days(10, i => i + 1), y: days(10, i => 50 + i), color: RED });
  expect(windowed({ y: fitY, view: { x: [5, 8] }, marks: [bars] }).internals.view().y).toEqual([0, 60]);
  const filled = area({ x: days(10, i => i), y: days(10, i => 50 + i), color: RED });
  expect(windowed({ y: fitY, view: { x: [5, 8] }, marks: [filled] }).internals.view().y).toEqual([0, 60]);
});

test("a y window wins over fit: 'window', a fixed domain ignores it, and a reset gives the whole fit", async () => {
  expect(daily({ view: { x: [50, 87.5], y: [20, 30] } }).internals.view().y).toEqual([20, 30]);
  expect(daily({ view: { x: [50, 87.5] }, y: { ...fitY, domain: [0, 200] } }).internals.view().y).toEqual([
    0, 200,
  ]);

  const brushedY = brushed({ x: { domain: 'data', label: '' }, y: fitY, marks: [climb] }, 'xy', true);
  const [top, bottom] = [brushedY.internals.yValue(30), brushedY.internals.yValue(70)];
  drag(brushedY.el, [30, 30], [70, 70]);
  near(brushedY.internals.view().y, [bottom, top]);

  const onViewChange = vi.fn();
  const { el, internals } = daily({ use: [zoom()], onViewChange });
  expect(internals.propose({ x: [50, 87.5] })).toBe(true);
  expect(internals.propose({ x: [50, 87.5] })).toBe(false);
  expect(onViewChange.mock.calls).toEqual([[{ x: [50, 87.5] }]]);
  doubleClick(el, 50, 50);
  await nextFrame();
  expect(internals.view()).toEqual({ x: [0, 179], y: [0, 400] });
  expect(onViewChange).toHaveBeenLastCalledWith({ x: [0, 179] });
});

test("fit: 'window' over a window with no points keeps the last fitted y", () => {
  const gapped = dots({
    x: [0, 1, 2, 8, 9, 10],
    y: [10, 20, 30, 300, 400, 500],
    r: days(6, () => 2),
    color: RED,
  });
  const { internals } = windowed({ y: fitY, marks: [gapped] });
  internals.propose({ x: [0, 2.5] });
  expect(internals.view().y).toEqual([10, 30]);
  internals.propose({ x: [4, 6] });
  expect(internals.view().y).toEqual([10, 30]);
  expect(windowed({ y: fitY, view: { x: [4, 6] }, marks: [gapped] }).internals.view().y).toEqual([0, 500]);
  internals.propose(null);
  expect(internals.view().y).toEqual([0, 500]);
  internals.propose({ x: [4, 6] });
  expect(internals.view().y).toEqual([0, 500]);
});

test("fit: 'window' over a window with no points in replaced data gives the new data's whole fit", () => {
  const before = dots({ x: [0, 1, 2, 10], y: [10, 20, 30, 40], r: days(4, () => 2), color: RED });
  const after = dots({ x: [-1, 5, 10], y: [1000, 2000, 3000], r: days(3, () => 2), color: RED });
  const { chart, internals } = windowed({ y: fitY, marks: [before] });
  internals.propose({ x: [0, 2.5] });
  expect(internals.view().y).toEqual([10, 30]);
  chart.update({ marks: [after] });
  expect(internals.view().y).toEqual(
    windowed({ y: fitY, view: { x: [-1, 10] }, marks: [after] }).internals.view().y,
  );
});

test("a y window given as an option, also one equal to the whole y domain, wins over fit: 'window'; a y proposed as it is shown does not", () => {
  expect(daily({ view: { x: [50, 87.5], y: [0, 400] } }).internals.view().y).toEqual([0, 400]);
  const onViewChange = vi.fn();
  const { internals } = daily({ onViewChange });
  internals.propose({ x: [50, 87.5], y: [0, 400] });
  expect(internals.view().y).toEqual([100, 180]);
  expect(onViewChange).toHaveBeenLastCalledWith({ x: [50, 87.5] });
  internals.propose({ y: [100, 150] });
  expect(onViewChange).toHaveBeenLastCalledWith({ x: [50, 87.5], y: [100, 150] });
  internals.propose({ x: [50, 60], y: [100, 150] });
  expect(onViewChange).toHaveBeenLastCalledWith({ x: [50, 60], y: [100, 150] });
});

test("fit: 'window' panned from bars or an area to an empty gap keeps their fit, not their baseline", () => {
  const bars = bar({ x1: [0, 1, 8, 9], x2: [1, 2, 9, 10], y: [50, 60, 70, 80], color: RED });
  const filled = [
    area({ x: [0, 1, 2], y: [50, 55, 60], color: RED }),
    area({ x: [8, 9, 10], y: [70, 75, 80], color: RED }),
  ];
  for (const marks of [[bars], filled]) {
    const { internals } = windowed({ y: fitY, marks });
    internals.propose({ x: [0, 2] });
    expect(internals.view().y).toEqual([0, 60]);
    internals.propose({ x: [4, 6] });
    expect(internals.view().y).toEqual([0, 60]);
  }
});

const dataY = { domain: 'data', label: '', fit: 'window' } satisfies Axis;

test('a smooth line samples and fits as it is drawn, and a step line has no value past its end', () => {
  const curved = line({ x: [0, 1, 2], y: [0, 10, 0], curve: 'smooth', color: RED });
  expect(curved.sampleAtX!(0.5)).toBe(6.25);
  expect(windowed({ y: dataY, view: { x: [0, 0.5] }, marks: [curved] }).internals.view().y).toEqual([
    0, 6.25,
  ]);

  const stepped = line({ x: [0, 1, 2], y: [1, 2, 3], curve: 'step', color: RED });
  const far = dots({ x: [8, 10], y: [100, 200], r: [2, 2], color: RED });
  const { internals } = windowed({ y: dataY, marks: [stepped, far] });
  internals.propose({ x: [0, 1.5] });
  expect(internals.view().y).toEqual([1, 2]);
  internals.propose({ x: [4, 6] });
  expect(internals.view().y).toEqual([1, 2]);
});

test("fit: 'window' counts a smooth line's straight value at an edge where its rows share a pixel column", () => {
  const dense = line({ x: [0, 0.0001, 1, 2], y: [0, 0, 10, 0], curve: 'smooth', color: RED });
  expect(dense.sampleAtX!(0.25)).toBeCloseTo(1.56, 2);
  const { internals } = windowed({ y: dataY, view: { x: [0, 0.25] }, marks: [dense] });
  expect(internals.view().y[1]).toBeCloseTo(2.5, 2);
});

test("fit: 'window' leaves out a row of a band or bars with one of its values missing", () => {
  const banded = area({ x: [0, 1, 2, 3, 4], y1: [0, 0, NaN, 0, 0], y2: [1, 2, 10_000, 2, 1], color: RED });
  const barred = bar({
    x1: [0, 1, 2, 3],
    x2: [1, 2, 3, 4],
    y1: [0, 0, NaN, 0],
    y2: [1, 2, 10_000, 2],
    color: RED,
  });
  expect(windowed({ y: dataY, view: { x: [0.5, 3.5] }, marks: [banded] }).internals.view().y).toEqual([0, 2]);
  expect(windowed({ y: dataY, view: { x: [0.5, 3.5] }, marks: [barred] }).internals.view().y).toEqual([0, 2]);
});

test("a smooth band's tangents stop at a row where its other outline is missing", () => {
  const x = [0, 1, 2, 3];
  const [gap, peak] = [
    [NaN, 0, 0, 0],
    [0, 0, 10, 0],
  ];
  for (const [y1, y2, edge] of [
    [gap, peak, 'y2'],
    [peak, gap, 'y1'],
  ] as const) {
    const band = area({ x, y1, y2, curve: 'smooth', color: RED });
    expect(band.sampleAtX!(1.5)).toMatchObject({ [edge]: 6.25 });
    expect(band.sampleAtX!(1.5, true)).toMatchObject({ [edge]: 5 });
    expect(windowed({ y: dataY, view: { x: [1, 1.5] }, marks: [band] }).internals.view().y).toEqual([
      0, 6.25,
    ]);
  }
});

test("fit: 'window' scans a proposed x window once, and not at all under an explicit y", () => {
  const counted = {
    ...climb,
    sampleAtX: vi.fn((v: number, straight?: boolean) => climb.sampleAtX!(v, straight)),
  };
  const { internals } = daily({ marks: [counted] });
  internals.propose({ x: [50, 87.5] });
  expect(counted.sampleAtX).toHaveBeenCalledTimes(4);
  counted.sampleAtX.mockClear();
  internals.propose({ x: [60, 97.5], y: [0, 400] });
  expect(counted.sampleAtX).not.toHaveBeenCalled();
});

test("fit: 'window' counts every row at the window's left edge", () => {
  const upright = line({ x: [0, 1, 1, 2], y: [0, 100, 1, 2], color: RED });
  expect(windowed({ y: dataY, view: { x: [1, 2] }, marks: [upright] }).internals.view().y).toEqual([1, 100]);
});

test('fit previews the y a proposed x window or a cleared y window would show', () => {
  expect(daily().internals.fit({ x: [50, 87.5] }).y).toEqual([100, 180]);
  const { internals } = daily({ view: { x: [50, 87.5], y: [20, 30] } });
  expect(internals.fit({ y: undefined }).y).toEqual([100, 180]);
  internals.propose({ y: undefined });
  expect(internals.view().y).toEqual([100, 180]);
});

const clickable = (options: Partial<Options> = {}) => {
  const onClick = vi.fn();
  const dot = dots({ x: [2, 5], y: [0.9, 0.5], r: [3, 3], color: RED, label: 'A' });
  const block = bar({ x1: [1], x2: [2], y1: [0], y2: [0.3], color: RED, label: 'B' });
  const made = windowed({
    width: 120,
    height: 120,
    margin: { top: 10, right: 10, bottom: 10, left: 10 },
    marks: [dot, block],
    onClick,
    ...options,
  });
  return { ...made, onClick, dot, block };
};

test('a click calls onClick with the mark and row within 20 px and the real x and y, or with null on empty plot', () => {
  const { el, onClick, dot, block } = clickable();
  click(el, 75, 60);
  click(el, 25, 95);
  click(el, 90, 60);
  expect(
    onClick.mock.calls.map(([hit, at]) => [hit && { mark: hit.mark, row: hit.row, x: hit.x, y: hit.y }, at]),
  ).toEqual([
    [
      { mark: dot, row: 1, x: 5, y: 0.5 },
      { x: expect.closeTo(6.5), y: expect.closeTo(0.5) },
    ],
    [
      { mark: block, row: 0, x: expect.closeTo(1.5), y: expect.closeTo(0.3) },
      { x: expect.closeTo(1.5), y: expect.closeTo(0.15) },
    ],
    [null, { x: expect.closeTo(8), y: expect.closeTo(0.5) }],
  ]);
});

test('a click on the legend, in the margin, or ending a pan or a brush calls nothing; a double click calls twice', async () => {
  const shown = clickable({ use: [legend()] });
  shown.el.querySelector('span')!.dispatchEvent(new MouseEvent('click', at(shown.el, 75, 60)));
  click(shown.el, 5, 60);
  click(shown.el, 60, 115);
  expect(shown.onClick).not.toHaveBeenCalled();

  for (const use of [[zoom()], [brush({})]]) {
    const { el, onClick } = clickable({ view: { x: [2, 6] }, use });
    drag(el, [80, 60], [40, 60]);
    expect(onClick).not.toHaveBeenCalled();
    await new Promise(r => setTimeout(r, 0));
    click(el, 90, 30);
    expect(onClick).toHaveBeenCalledTimes(1);
  }

  const twice = clickable();
  doubleClick(twice.el, 90, 30);
  expect(twice.onClick).toHaveBeenCalledTimes(2);
});

test('update({ onClick: other }) makes the next click call other only', () => {
  const { el, chart, onClick } = clickable();
  const other = vi.fn();
  chart.update({ onClick: other });
  click(el, 90, 30);
  expect(onClick).not.toHaveBeenCalled();
  expect(other).toHaveBeenCalledTimes(1);
});

const crossOf = (el: HTMLElement) =>
  [...el.firstElementChild!.children].find(
    e => (e as HTMLElement).style.borderLeftStyle === 'dashed',
  ) as HTMLElement;
const twoLines = () => [
  line({ x: [0, 10], y: [0.25, 0.25], color: RED, width: 4, label: 'aa', group: 'aa' }),
  line({ x: [0, 10], y: [0.75, 0.75], color: RED, width: 4, label: 'bb', group: 'bb' }),
];
const xTip = () => tooltip({ mode: 'x', title: x => `x=${x.toFixed(0)}`, value: y => y.toFixed(2) });
const leave = (el: HTMLElement) =>
  el.firstElementChild!.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));

test('onPointerChange gets real values over the plot, null once for the margin, a leave or a drag, and nothing for update()', async () => {
  const onPointerChange = vi.fn();
  const { el, chart } = clickable({ onPointerChange, view: { x: [2, 6] }, use: [zoom()] });
  const values = () => onPointerChange.mock.calls.map(([p]) => p);
  hover(el, 75, 60);
  hover(el, 5, 60);
  hover(el, 5, 30);
  hover(el, 75, 60);
  leave(el);
  leave(el);
  expect(values()).toEqual([
    { x: expect.closeTo(4.6), y: expect.closeTo(0.5) },
    null,
    { x: expect.closeTo(4.6), y: expect.closeTo(0.5) },
    null,
  ]);
  onPointerChange.mockClear();
  drag(el, [80, 60], [40, 60]);
  expect(values()).toEqual([{ x: expect.closeTo(4.8), y: expect.closeTo(0.5) }, null]);
  await new Promise(r => setTimeout(r, 0));
  hover(el, 75, 60);
  expect(values()).toHaveLength(3);
  expect(values()[2]).toEqual({ x: expect.any(Number), y: expect.closeTo(0.5) });
  onPointerChange.mockClear();
  chart.update({ pointer: { x: 3 } });
  chart.update({ pointer: null });
  expect(onPointerChange).not.toHaveBeenCalled();
});

test('update({ pointer }) shows the x tooltip there, focusing a series only with a y, and nothing outside the window', () => {
  const el = host();
  let internals!: Internals;
  const chart = plot(el, {
    ...frame,
    dim: 0.3,
    marks: twoLines(),
    use: [xTip(), grab(c => (internals = c))],
  });
  const root = el.firstElementChild as HTMLElement;
  const strength = () => [pixel(el, 50, internals.yPx(0.25))[3], pixel(el, 50, internals.yPx(0.75))[3]];
  chart.update({ pointer: { x: 3 } });
  expect(root.innerText).toContain('x=3');
  expect(crossOf(el).style.display).toBe('');
  expect(crossOf(el).style.left).toBe('30px');
  expect(strength()).toEqual([255, 255]);
  chart.update({ pointer: { x: 4, y: 0.75 } });
  expect(root.innerText).toContain('x=4');
  expect(strength()[0]).toBeLessThan(100);
  expect(strength()[1]).toBe(255);
  chart.update({ pointer: null });
  expect(root.innerText).not.toContain('x=');
  expect(crossOf(el).style.display).toBe('none');
  expect(strength()).toEqual([255, 255]);
  chart.update({ view: { x: [5, 10] }, pointer: { x: 3 } });
  expect(root.innerText).not.toContain('x=');
});

test('update({ pointer }) shows the nearest tooltip only for a point with a y and a mark within reach', () => {
  const el = host();
  const chart = plot(el, {
    ...frame,
    marks: [dots({ x: [5], y: [0.5], r: [3], color: RED, label: 'A' })],
    use: [tooltip({ mode: 'nearest', text: (label, x, y) => `${label} at ${x}, ${y}` })],
  });
  const root = el.firstElementChild as HTMLElement;
  chart.update({ pointer: { x: 5 } });
  expect(root.innerText).not.toContain('A at');
  chart.update({ pointer: { x: 5, y: 0.5 } });
  expect(root.innerText).toContain('A at 5, 0.5');
  chart.update({ pointer: { x: 9, y: 0.1 } });
  expect(root.innerText).not.toContain('A at');
  chart.update({ pointer: { x: 5, y: 0.5 } });
  chart.update({ pointer: null });
  expect(root.innerText).not.toContain('A at');
});

test("while the mouse is over the chart the app's pointer is ignored, and it shows once the mouse leaves", () => {
  const el = host();
  const chart = plot(el, { ...frame, marks: twoLines(), use: [legend(), xTip()] });
  const root = el.firstElementChild as HTMLElement;
  chart.update({ pointer: { x: 3 } });
  hover(el, 70, 50);
  expect(root.innerText).toContain('x=7');
  chart.update({ pointer: { x: 4 } });
  expect(root.innerText).toContain('x=7');
  expect(root.innerText).not.toContain('x=4');
  el.querySelector('span')!.dispatchEvent(
    new PointerEvent('pointermove', { pointerType: 'mouse', bubbles: true }),
  );
  chart.update({ pointer: { x: 4 } });
  expect(root.innerText).not.toContain('x=');
  leave(el);
  expect(root.innerText).toContain('x=4');
});

test('two charts that pass each other their pointer both show it, and each callback runs once per move', () => {
  const [a, b] = [host(), host()];
  const charts: ReturnType<typeof plot>[] = [];
  const calls = [vi.fn(), vi.fn()];
  for (const [i, el] of [a, b].entries()) {
    charts.push(
      plot(el, {
        ...frame,
        marks: twoLines(),
        onPointerChange: p => (calls[i]!(p), charts[1 - i]!.update({ pointer: p })),
        use: [xTip()],
      }),
    );
  }
  hover(a, 30, 50);
  expect([crossOf(a).style.left, crossOf(b).style.left]).toEqual(['30px', '30px']);
  expect(crossOf(b).style.display).toBe('');
  expect(calls.map(c => c.mock.calls.length)).toEqual([1, 0]);
  leave(a);
  expect(crossOf(b).style.display).toBe('none');
  hover(b, 70, 50);
  expect([crossOf(a).style.left, crossOf(b).style.left]).toEqual(['70px', '70px']);
  expect(crossOf(a).style.display).toBe('');
  expect(calls.map(c => c.mock.calls.length)).toEqual([2, 1]);
});

test('a chart passed a pointer whose y is outside its y range still shows the crosshair at its x, with no series focused', () => {
  const [a, b] = [host(), host()];
  let internals!: Internals;
  const other = plot(b, { ...frame, dim: 0.3, marks: twoLines(), use: [xTip(), grab(c => (internals = c))] });
  plot(a, {
    ...frame,
    y: { domain: [0, 1000], label: '' },
    marks: twoLines(),
    onPointerChange: p => other.update({ pointer: p }),
    use: [xTip()],
  });
  hover(a, 30, 50);
  expect(crossOf(b).style.display).toBe('');
  expect(crossOf(b).style.left).toBe('30px');
  expect((b.firstElementChild as HTMLElement).innerText).toContain('x=3');
  expect([0.25, 0.75].map(y => pixel(b, 50, internals.yPx(y))[3])).toEqual([255, 255]);
});

test("the app's pointer moved after the mouse went onto a legend entry leaves the entry's highlight", () => {
  const el = host();
  let internals!: Internals;
  const chart = plot(el, {
    ...frame,
    dim: 0.3,
    marks: twoLines(),
    use: [legend(), xTip(), grab(c => (internals = c))],
  });
  chart.update({ pointer: { x: 3 } });
  const b = entriesOf(el)[1]!;
  b.dispatchEvent(new PointerEvent('pointermove', middleOf(b)));
  chart.update({ pointer: { x: 4 } });
  expect(pixel(el, 50, internals.yPx(0.25))[3]).toBeLessThan(100);
  expect(pixel(el, 50, internals.yPx(0.75))[3]).toBe(255);
});

test("a finger lifted from a legend entry that does not toggle shows the app's pointer again", () => {
  const el = host();
  const chart = plot(el, { ...frame, marks: twoLines(), use: [legend({ toggle: false }), xTip()] });
  const root = el.firstElementChild as HTMLElement;
  chart.update({ pointer: { x: 3 } });
  touch(entriesOf(el)[0]!);
  expect(crossOf(el).style.display).toBe('');
  expect(root.innerText).toContain('x=3');
});

test("once the user's pointer leaves or lifts, a tip it shows is held and anything else gives way to the app's pointer", async () => {
  const modes = [
    {
      tip: tooltip({ mode: 'nearest', text: (label, x) => `${label} at ${x}` }),
      app: [{ x: 8, y: 0.5 }, { x: 2, y: 0.5 }, 'A at 8', 'A at 2'],
      own: 'A at 5',
      bare: (c: Internals) => [c.xPx(5), c.yPx(0.95)] as const,
    },
    {
      tip: xTip(),
      app: [{ x: 8 }, { x: 2 }, 'x=8', 'x=2'],
      own: 'x=5',
      bare: (c: Internals) => [c.margin().left / 2, c.yPx(0.5)] as const,
    },
  ] as const;
  for (const { tip, app, own, bare: bareOf } of modes) {
    const el = host();
    let internals!: Internals;
    const chart = plot(el, {
      ...frame,
      margin: { top: 0, right: 0, bottom: 0, left: 20 },
      marks: [
        dots({ x: [2, 5, 8], y: [0.5, 0.5, 0.5], r: [3, 3, 3], color: RED, label: 'A' }),
        ...twoLines(),
      ],
      use: [legend({ toggle: false }), tip, zoom(), grab(c => (internals = c))],
    });
    const mark = [internals.xPx(5), internals.yPx(0.5)] as const;
    const bare = bareOf(internals);
    const root = el.firstElementChild as HTMLElement;
    const [first, second, firstText, secondText] = app;
    const showsApp = () => {
      expect(root.innerText).toContain(firstText);
      chart.update({ pointer: second });
      expect(root.innerText).toContain(secondText);
      chart.update({ pointer: first });
    };
    const finger = (x: number, y: number) => {
      const { clientX, clientY } = at(el, x, y);
      touch(root, clientX, clientY);
    };
    chart.update({ pointer: first });

    hover(el, mark[0], mark[1]);
    expect(root.innerText).toContain(own);
    leave(el);
    showsApp();

    press(el, 'pointerdown', mark[0], mark[1], { pointerType: 'touch' });
    expect(root.innerText).toContain(own);
    press(el, 'pointercancel', mark[0], mark[1], { pointerType: 'touch' });
    showsApp();

    finger(mark[0], mark[1]);
    expect(root.innerText).toContain(own);
    chart.update({ pointer: second });
    expect(root.innerText).toContain(own);
    expect(root.innerText).not.toContain(secondText);
    chart.update({ pointer: first, dim: 0.5 });
    showsApp();

    finger(bare[0], bare[1]);
    showsApp();

    touch(entriesOf(el)[0]!);
    showsApp();

    const settled = async () => {
      await new Promise(r => setTimeout(r, 0));
      showsApp();
    };
    drag(el, [mark[0], mark[1]], [mark[0] + 20, mark[1]]);
    leave(el);
    await settled();

    pinch(el, [mark[0] - 10, mark[1]], [mark[0] + 10, mark[1]], [mark[0] - 5, mark[1]], [...mark]);
    root.dispatchEvent(
      new PointerEvent('pointerleave', { ...at(el, mark[0], mark[1]), pointerType: 'touch' }),
    );
    await settled();
  }
});

test('a tip held by a tap survives updates of the pointer or callbacks alone, and is let go by any other', () => {
  const el = host();
  const chart = plot(el, {
    ...frame,
    marks: [dots({ x: [5], y: [0.5], r: [3], color: RED, label: 'A' })],
    use: [tooltip({ mode: 'nearest', text: (label, x, y) => `${label} at ${x}, ${y}` })],
  });
  const root = el.firstElementChild as HTMLElement;
  const box = root.getBoundingClientRect();
  const tap = () => touch(root, box.left + 55, box.top + 52);
  tap();
  chart.update({ pointer: null });
  chart.update({ onClick: vi.fn() });
  expect(root.innerText).toContain('A at 5, 0.5');
  chart.update({});
  expect(root.innerText).not.toContain('A at');
  tap();
  expect(root.innerText).toContain('A at 5, 0.5');
  chart.update({ pointer: null, dim: 0.5 });
  expect(root.innerText).not.toContain('A at');
});

const pinned = (tip: 'nearest' | 'x', options: Partial<Options> = {}) => {
  const el = host();
  let internals!: Internals;
  const chart = plot(el, {
    ...frame,
    margin: { top: 0, right: 0, bottom: 0, left: 20 },
    marks: [
      dots({ x: [2], y: [0.5], r: [3], color: RED, label: 'A' }),
      dots({ x: [8], y: [0.5], r: [3], color: RED, label: 'B' }),
    ],
    ...options,
    use: [
      tip === 'x' ? xTip() : tooltip({ mode: 'nearest', text: (label, x) => `${label} at ${x}` }),
      grab(c => (internals = c)),
      ...(options.use ?? []),
    ],
  });
  const spot = (x: number) => [internals.xPx(x), internals.yPx(0.5)] as const;
  const [a, b, bare] = [spot(2), spot(8), [10, 95] as const];
  const [first, second] = tip === 'x' ? ['x=2', 'x=8'] : ['A at 2', 'B at 8'];
  const root = el.firstElementChild as HTMLElement;
  const shows = (text: string) => {
    expect(root.innerText).toContain(text);
    expect(root.innerText).not.toContain(text === first ? second : first);
  };
  const shown = tipOf(el);
  return { el, chart, root, internals, a, b, bare, first, second, shows, shown };
};

test.each(['nearest', 'x'] as const)(
  'the %s tooltip clicked open stays as the mouse moves, until a click elsewhere, a press off the chart or Escape',
  tip => {
    const { el, a, b, bare, first, second, shows, shown } = pinned(tip, { use: [legend({ toggle: false })] });
    hover(el, ...a);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    shows(first);
    click(el, ...a);
    hover(el, ...b);
    shows(first);
    entriesOf(el)[1]!.dispatchEvent(new PointerEvent('pointermove', middleOf(entriesOf(el)[1]!)));
    press(el, 'pointerup', ...b);
    leave(el);
    shows(first);

    hover(el, ...b);
    click(el, ...b);
    hover(el, ...a);
    shows(second);

    click(el, ...bare);
    expect(shown()).toBe(false);
    hover(el, ...a);
    shows(first);

    click(el, ...a);
    host().dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }));
    expect(shown()).toBe(false);
    hover(el, ...b);
    shows(second);

    click(el, ...b);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(shown()).toBe(false);
    hover(el, ...a);
    shows(first);
  },
);

test('a pinned tip keeps its focus: a legend entry pointed at takes it, the plot gives it back, and an update there leaves it', () => {
  const { el, chart, internals, a, b, shows, shown } = pinned('nearest', {
    dim: 0.3,
    use: [legend({ toggle: false })],
  });
  const focus = vi.spyOn(internals, 'focus');
  hover(el, ...a);
  click(el, ...a);
  const entry = entriesOf(el)[1]!;
  entry.dispatchEvent(new PointerEvent('pointermove', middleOf(entry)));
  expect(focus.mock.lastCall?.[0]).toBe('B');
  hover(el, ...b);
  expect(focus.mock.lastCall?.[0]).toBe('A');
  shows('A at 2');
  entry.dispatchEvent(new PointerEvent('pointermove', middleOf(entry)));
  chart.update({ pointer: null });
  chart.update({ onClick: vi.fn() });
  expect([shown(), focus.mock.lastCall?.[0]]).toEqual([true, 'B']);
  chart.update({ dim: 0.2 });
  expect([shown(), focus.mock.lastCall?.[0]]).toEqual([false, 'B']);
});

test('a clicked tip stays on its point when the page scrolls under the mouse', () => {
  const { el, a, b, shows } = pinned('nearest');
  hover(el, ...a);
  click(el, ...a);
  el.style.marginTop = '40px';
  hover(el, ...b);
  shows('A at 2');
});

test('Escape lets a clicked tip go and leaves the legend its focus and the app no pointer over the user', () => {
  const { el, internals, a, shown } = pinned('nearest', {
    dim: 0.3,
    pointer: { x: 8, y: 0.5 },
    use: [legend({ toggle: false })],
  });
  const focus = vi.spyOn(internals, 'focus');
  hover(el, ...a);
  click(el, ...a);
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  expect(shown()).toBe(false);

  click(el, ...a);
  const entry = entriesOf(el)[1]!;
  entry.dispatchEvent(new PointerEvent('pointermove', middleOf(entry)));
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  expect([shown(), focus.mock.lastCall?.[0]]).toEqual([false, 'B']);
});

test.each([
  ['a pan', [zoom()], {}],
  ['a shift pan', [zoom({ drag: 'shift' })], { shiftKey: true }],
  ['a brush', [brush()], {}],
  ['a brush that zooms', [brush({ zoom: true }), zoom()], {}],
] as const)('a click that ends %s pins no tip', async (_, use, init) => {
  const { el, a, bare, shown } = pinned('nearest', { use: [...use] });
  hover(el, ...a);
  drag(el, [...a], [a[0] + 20, a[1]], init);
  await new Promise(r => setTimeout(r, 0));
  hover(el, ...bare);
  expect(shown()).toBe(false);
});

test('a click on a legend entry pins no tip', () => {
  const { el, a, b, second, shows } = pinned('nearest', { use: [legend({ toggle: false })] });
  hover(el, ...a);
  const entry = entriesOf(el)[0]!;
  for (const type of ['pointerdown', 'pointerup', 'click'])
    entry.dispatchEvent(new PointerEvent(type, middleOf(entry)));
  hover(el, ...b);
  shows(second);
});

test('onClick gets the click that pins the tip, and an update it makes keeps the pin', () => {
  let chart!: ReturnType<typeof plot>;
  const onClick = vi.fn<NonNullable<Options['onClick']>>(() => chart.update({ dim: 0.5 }));
  const made = pinned('nearest', { onClick });
  chart = made.chart;
  const { el, a, b, first, shows } = made;
  hover(el, ...a);
  click(el, ...a);
  expect(onClick.mock.calls[0]![0]).toMatchObject({ x: 2, y: 0.5 });
  hover(el, ...b);
  shows(first);
});

test('a clicked tip is let go by an update of the marks and not by one of the pointer, and goes with destroy()', () => {
  const { el, chart, root, a, b, first, second, shows, shown } = pinned('nearest');
  hover(el, ...a);
  click(el, ...a);
  chart.update({ pointer: null });
  hover(el, ...b);
  shows(first);
  chart.update({ marks: [dots({ x: [8], y: [0.5], r: [3], color: RED, label: 'B' })] });
  expect(shown()).toBe(false);
  hover(el, ...b);
  shows(second);
  click(el, ...b);
  chart.destroy();
  expect(root.isConnected).toBe(false);
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }));
});

const INK = [68, 68, 68, 255];
const twoBars = () => [
  bar({ x1: [0, 2, 4], x2: [1, 3, 5], y: [0.5, 0.5, 0.5], color: RED, label: 'a' }),
  bar({ x1: [6, 8], x2: [7, 9], y: [0.5, 0.5], color: RED, label: 'b' }),
];

test("selected draws its rows at full strength with an outline in the theme's text and every other row at dim", () => {
  const { el, chart } = windowed({ dim: 0.3, marks: twoBars(), selected: [{ id: 'a', rows: [2] }] });
  const alpha = (x: number) => pixel(el, x, 75)[3]!;
  expect(pixel(el, 45, 75)).toEqual(RED_PIXEL);
  expect(pixel(el, 40, 75)).toEqual(INK);
  expect([5, 25, 65, 85].map(alpha).every(a => a > 60 && a < 100)).toBe(true);
  chart.update({ selected: null });
  expect([5, 25, 45, 65, 85].map(x => pixel(el, x, 75))).toEqual(Array(5).fill(RED_PIXEL));
  expect(pixel(el, 40, 75)).toEqual(RED_PIXEL);
});

test('a selected bar on WebGL is drawn at full strength inside an outline, and the rest at dim', () => {
  const n = 20_000;
  const [x1, x2] = [new Float64Array(n), new Float64Array(n).fill(1)];
  [x1[2], x2[2]] = [4, 5];
  const marks = [bar({ x1, x2, y: new Float64Array(n).fill(0.5), color: RED, label: 'a' })];
  const { el } = windowed({ dim: 0.3, marks, selected: [{ id: 'a', rows: [2] }] });
  expect([pixel(el, 45, 75, 1), pixel(el, 40, 75, 1)]).toEqual([RED_PIXEL, INK]);
  expect(pixel(el, 5, 75, 1)[3]).toBeLessThan(100);
});

test.each([
  ['canvas', 5, 0],
  ['WebGL', 30_000, 1],
])(
  'selected dots on the %s are drawn over the rest at full strength; an unknown id or a row past the end changes nothing',
  (_, n, nth) => {
    const x = new Float64Array(n).fill(5);
    [x[1], x[3]] = [2, 8];
    const dotsA = dots({
      x,
      y: new Float64Array(n).fill(0.55),
      r: new Float64Array(n).fill(3),
      color: RED,
      label: 'A',
    });
    const dotB = dots({ x: [8], y: [0.55], r: [3], color: BLUE, label: 'B' });
    const { el, chart } = windowed({ dim: 0.3, marks: [dotsA, dotB], selected: [{ id: 'A', rows: [1, 3] }] });
    expect(el.querySelectorAll('canvas')).toHaveLength(nth + 1);
    expect([pixel(el, 20, 45, nth), pixel(el, 80, 45, nth)]).toEqual([RED_PIXEL, RED_PIXEL]);
    expect(pixel(el, 50, 45, nth)[3]).toBeLessThan(100);
    chart.update({
      selected: [
        { id: 'zz', rows: [1] },
        { id: 'A', rows: [n, -1, 1.5] },
      ],
    });
    expect([pixel(el, 50, 45, nth), pixel(el, 20, 45, nth)]).toEqual([RED_PIXEL, RED_PIXEL]);
    expect(pixel(el, 80, 45, nth)).toEqual([0, 0, 255, 255]);
  },
);

test('selecting several rows of an area draws it whole once, not once per row', () => {
  const shade = (rows: number[]) => {
    const marks = [area({ x: [0, 5, 10], y: [1, 1, 1], color: RED, alpha: 0.5, label: 'L' })];
    return pixel(windowed({ dim: 0.3, marks, selected: [{ id: 'L', rows }] }).el, 50, 50);
  };
  expect(shade([0, 1, 2])).toEqual(shade([0]));
});

test.each([
  [
    'canvas',
    'an area',
    () => area({ x: [0, 5, 10], y: [1, 1, 1], color: RED, alpha: 0.5, label: 'L' }),
    0,
    50,
  ],
  [
    'WebGL',
    'error bars',
    () =>
      errorBars({
        x: padded(5),
        y1: padded(0.2),
        y2: padded(0.8),
        color: RED,
        alpha: 0.5,
        width: 2,
        label: 'L',
      }),
    1,
    30,
  ],
])('on the %s %s both focused and selected is drawn once, as when only focused', (_, _what, mark, nth, y) => {
  const shade = (selected?: Options['selected']) =>
    pixel(windowed({ dim: 0.3, focused: 'L', marks: [mark()], selected }).el, 50, y, nth);
  expect(shade()[3]).toBeGreaterThan(0);
  expect(shade([{ id: 'L', rows: [0] }])).toEqual(shade());
});

test.each([
  ['canvas', 1, 0],
  ['WebGL', 20_000, 1],
])(
  'on the %s a selected row keeps its outline on top whether its series is focused or dimmed',
  (_, n, nth) => {
    const series = (label: string, color: string, row: [number, number], rest: [number, number]) => {
      const [x1, x2] = [new Float64Array(n).fill(rest[0]), new Float64Array(n).fill(rest[1])];
      [x1[0], x2[0]] = row;
      return bar({ x1, x2, y: new Float64Array(n).fill(0.5), color, label });
    };
    const marks = [series('a', RED, [4, 5], [0, 1]), series('b', BLUE, [3, 6], [8, 9])];
    const { el, chart } = windowed({ dim: 0.3, focused: 'b', marks, selected: [{ id: 'a', rows: [0] }] });
    expect(el.querySelectorAll('canvas')).toHaveLength(nth + 1);
    expect([pixel(el, 40, 75, nth), pixel(el, 45, 75, nth)]).toEqual([INK, RED_PIXEL]);
    chart.update({ focused: 'a' });
    expect([pixel(el, 40, 75, nth), pixel(el, 45, 75, nth)]).toEqual([INK, RED_PIXEL]);
    chart.update({ selected: [{ id: 'b', rows: [0] }] });
    expect([pixel(el, 30, 75, nth), pixel(el, 45, 75, nth)]).toEqual([INK, BLUE_PIXEL]);
  },
);

test('a translucent selected dot on WebGL keeps its colour inside the outline', () => {
  const n = 30_000;
  const marks = [
    dots({
      x: new Float64Array(n).fill(2),
      y: new Float64Array(n).fill(0.55),
      r: new Float64Array(n).fill(3),
      color: RED,
      alpha: 0.4,
      label: 'A',
    }),
  ];
  const { el } = windowed({ dim: 0.3, marks, selected: [{ id: 'A', rows: [0] }] });
  const [red, green] = pixel(el, 20, 45, 1);
  expect(red).toBeGreaterThan(200);
  expect(green).toBeLessThan(10);
});

test('a hovered mark focuses over a selection, leaving shows it again, and update({ selected }) only repaints', () => {
  const [onViewChange, onHiddenChange, onPointerChange] = [vi.fn(), vi.fn(), vi.fn()];
  const marks = twoBars();
  const { el, chart, whys } = windowed({
    dim: 0.3,
    marks,
    selected: [{ id: 'a', rows: [2] }],
    onViewChange,
    onHiddenChange,
    onPointerChange,
    use: [tooltip({ mode: 'nearest', text: label => label })],
  });
  const alphas = () => [5, 45, 65, 85].map(x => pixel(el, x, 75)[3]! > 200);
  hover(el, 65, 75);
  expect(alphas()).toEqual([false, false, true, true]);
  leave(el);
  expect(alphas()).toEqual([false, true, false, false]);
  onPointerChange.mockClear();
  const prepare = marks.map(k => vi.spyOn(k, 'prepare'));
  whys.length = 0;
  chart.update({ selected: [{ id: 'b', rows: [0] }] });
  expect(alphas()).toEqual([false, false, true, false]);
  expect(whys).toEqual(['focus']);
  for (const p of prepare) expect(p).not.toHaveBeenCalled();
  for (const f of [onViewChange, onHiddenChange, onPointerChange]) expect(f).not.toHaveBeenCalled();
});

test('at the default dim a hovered bar hides the outline of a selected one until the pointer leaves', () => {
  const { el } = windowed({
    marks: twoBars(),
    selected: [{ id: 'a', rows: [2] }],
    use: [tooltip({ mode: 'nearest', text: label => label })],
  });
  expect(pixel(el, 40, 75)).toEqual(INK);
  hover(el, 65, 75);
  expect(pixel(el, 40, 75)).toEqual(RED_PIXEL);
  leave(el);
  expect(pixel(el, 40, 75)).toEqual(INK);
});

test("with onClick the root's cursor is a pointer over a dot or bar within reach and the default elsewhere; without, it never changes", () => {
  const { el, chart, block } = clickable();
  const root = el.firstElementChild as HTMLElement;
  const cursorAt = (x: number, y: number) => (hover(el, x, y), root.style.cursor);
  expect([cursorAt(75, 60), cursorAt(90, 30), cursorAt(25, 95), cursorAt(5, 60)]).toEqual([
    'pointer',
    '',
    'pointer',
    '',
  ]);
  hover(el, 75, 60);
  leave(el);
  expect(root.style.cursor).toBe('');
  hover(el, 75, 60);
  chart.update({ onClick: undefined });
  expect(root.style.cursor).toBe('');
  chart.update({ onClick: vi.fn() });
  expect(root.style.cursor).toBe('pointer');
  chart.update({ marks: [block] });
  expect(root.style.cursor).toBe('');
  const plain = clickable({ onClick: undefined });
  hover(plain.el, 75, 60);
  hover(plain.el, 25, 95);
  expect((plain.el.firstElementChild as HTMLElement).style.cursor).toBe('');
});

test('the cursor follows what a resting pointer is over after hidden, view, a wheel zoom or a resize', async () => {
  const { el, chart } = clickable({ use: [zoom()] });
  const root = hover(el, 75, 60);
  chart.update({ hidden: ['A'] });
  expect(root.style.cursor).toBe('');
  chart.update({ hidden: [] });
  expect(root.style.cursor).toBe('pointer');
  chart.update({ view: { x: [4, 8] } });
  expect(root.style.cursor).toBe('');
  chart.update({ view: undefined });
  expect(root.style.cursor).toBe('pointer');
  wheel(el, 110, 60, -1000, { ctrlKey: true });
  await expect.poll(() => root.style.cursor).toBe('');

  const sized = clickable({ width: undefined, height: undefined });
  sized.el.style.cssText = 'width:120px;height:120px';
  await expect.poll(() => sized.internals.size().width).toBe(120);
  const resting = hover(sized.el, 75, 60);
  expect(resting.style.cursor).toBe('pointer');
  sized.el.style.width = '240px';
  await expect.poll(() => sized.internals.size().width).toBe(240);
  expect(resting.style.cursor).toBe('');
});

const bounds = (k: Mark) => {
  const { x1, x2, y1, y2 } = k.options as Record<string, ArrayLike<number> | undefined>;
  const all = (c?: ArrayLike<number>) => c && Array.from(c);
  return { x1: all(x1), x2: all(x2), y1: all(y1), y2: all(y2) };
};
const layer = (label: string, y: number[], options: Partial<Parameters<typeof area>[0]> = {}) =>
  area({ x: [0, 1, 2], y, stack: 'load', color: RED, label, ...options });

test('stacked areas are stacked over the shown ones in listed order, also when one is shown again', () => {
  const { internals } = windowed({
    marks: [layer('A', [1, 2, 3]), layer('B', [2, 2, 2]), layer('C', [3, 1, 1]), layer('D', [1, 1, 1])],
  });
  const drawn = () => internals.marks().map(k => ({ label: k.label, ...bounds(k) }));
  expect(drawn().map(k => k.y2)).toEqual([
    [1, 2, 3],
    [3, 4, 5],
    [6, 5, 6],
    [7, 6, 7],
  ]);
  internals.hide(['B']);
  const [a, c] = drawn();
  expect(c!.y1).toEqual(a!.y2);
  internals.hide(['A']);
  expect(drawn()[0]).toMatchObject({ label: 'B', y1: [0, 0, 0], y2: [2, 2, 2] });
  internals.hide([]);
  expect(drawn().map(k => [k.label, k.y1])).toEqual([
    ['A', [0, 0, 0]],
    ['B', [1, 2, 3]],
    ['C', [3, 4, 5]],
    ['D', [6, 5, 6]],
  ]);
});

test("the y extent follows the restacked top under the default fit and fit: 'window', the whole stack under fit: 'all'", () => {
  const marks = [layer('A', [1, 2, 3]), layer('B', [2, 2, 2]), layer('C', [3, 1, 1])];
  const fitted = (y: Axis, view?: Options['view']) => {
    const { internals } = windowed({ x: { domain: 'data', label: '' }, y, marks, view });
    internals.hide(['C']);
    return internals.view().y;
  };
  expect(fitted({ domain: 'data', label: '' })).toEqual([0, 5]);
  expect(fitted({ domain: 'data', label: '', fit: 'window' }, { x: [0, 1] })).toEqual([0, 4]);
  expect(fitted({ domain: 'data', label: '', fit: 'all' })).toEqual([0, 6]);

  const { internals } = windowed({
    y: { domain: 'data', label: '' },
    marks: [layer('A', [1, 1, 1]), layer('B', [-2, -2, -2]), layer('C', [1, 1, 1])],
  });
  expect(internals.view().y).toEqual([-2, 2]);
  internals.hide(['A']);
  expect(internals.view().y).toEqual([-2, 1]);
});

test('a stacked or dodged mark listed twice is laid out once per listing', () => {
  const a = area({ x: [0, 1], y: [1, 1], stack: 's', color: RED, label: 'A' });
  const b = area({ x: [0, 1], y: [2, 2], stack: 's', color: BLUE, label: 'B' });
  const { internals } = windowed({ y: { domain: 'data', label: '' }, marks: [a, b, a] });
  const layers = () => internals.marks().map(k => [bounds(k).y1, bounds(k).y2]);
  expect(layers()).toEqual([
    [
      [0, 0],
      [1, 1],
    ],
    [
      [1, 1],
      [3, 3],
    ],
    [
      [3, 3],
      [4, 4],
    ],
  ]);
  expect(internals.view().y).toEqual([0, 4]);
  internals.hide(['B']);
  expect(layers()).toEqual([
    [
      [0, 0],
      [1, 1],
    ],
    [
      [1, 1],
      [2, 2],
    ],
  ]);

  const d = bar({ x: [0], y: [1], dodge: 'd', color: RED });
  const slots = windowed({ x: { domain: [-0.5, 0.5], label: '' }, marks: [d, d] }).internals.marks();
  expect(slots.map(k => bounds(k).x1![0]!.toFixed(2))).toEqual(['-0.40', '0.00']);
});

test('hiding one of two dodged bar series gives the other the whole slot, centred on its category', () => {
  const series = (label: string, color: string) =>
    bar({ x: [0, 1, 2], y: [1, 1, 1], dodge: 'years', color, label });
  const { el, internals } = windowed({
    x: { domain: [-0.5, 2.5], label: '' },
    marks: [series('A', RED), series('B', BLUE)],
  });
  const slots = () =>
    internals
      .marks()
      .map(k => [k.label, ...[bounds(k).x1, bounds(k).x2].map(c => c!.map(v => +v.toFixed(2)))]);
  const both = [
    ['A', [-0.4, 0.6, 1.6], [0, 1, 2]],
    ['B', [0, 1, 2], [0.4, 1.4, 2.4]],
  ];
  expect(slots()).toEqual(both);
  internals.hide(['A']);
  expect(slots()).toEqual([['B', [-0.4, 0.6, 1.6], [0.4, 1.4, 2.4]]]);
  expect(pixel(el, 10, 50)).toEqual([0, 0, 255, 255]);
  internals.hide([]);
  expect(slots()).toEqual(both);
  expect(pixel(el, 10, 50)).toEqual(RED_PIXEL);
});

test('the x tooltip and onClick report a layer its own value, and the legend still lists a hidden layer', () => {
  const { el, internals } = windowed({
    x: { domain: [0, 2], label: '' },
    y: { domain: [0, 4], label: '' },
    marks: [layer('A', [1, 1, 1]), layer('B', [2, 2, 2])],
    use: [tooltip({ mode: 'x', title: () => 'at', value: String }), legend()],
  });
  const root = hover(el, 50, 80);
  expect(root.innerText).toContain('B: 2');
  internals.hide(['A']);
  expect([...el.querySelectorAll('[role=button]')].map(s => s.textContent)).toEqual(['A', 'B']);

  const onClick = vi.fn();
  const top = bar({ x: [0], y: [2], stack: 's', color: BLUE, label: 'B' });
  const clicked = windowed({
    x: { domain: [-0.5, 0.5], label: '' },
    y: { domain: [0, 4], label: '' },
    marks: [bar({ x: [0], y: [1], stack: 's', color: RED, label: 'A' }), top],
    onClick,
  });
  click(clicked.el, 50, 50);
  expect(onClick.mock.calls[0]![0]).toMatchObject({ mark: top, row: 0, y: 3, value: 2 });
});

test('the nearest tooltip on a stacked bar sits at the top of the bar and names its own value', () => {
  const layers = ['A', 'B', 'C'].map(label => bar({ x: [0], y: [5], stack: 's', color: RED, label }));
  const { el, internals } = windowed({
    x: { domain: [-0.5, 0.5], label: '' },
    y: { domain: [0, 15], label: '' },
    marks: layers,
    use: [tooltip({ mode: 'nearest', text: (label, _, y) => `${label} ${y}` })],
  });
  const root = hover(el, 50, Math.round(internals.yPx(12.5)));
  const tip = [...root.querySelectorAll('div')].find(d => d.textContent === 'C 5')!;
  expect(tip.style.transform).toContain(`${internals.yPx(15) + 12}px`);
});

test('width is the share of x the dodged or stacked bars of one place take together', () => {
  for (const [way, left, right] of [
    [{ dodge: 'd' }, 45, 54],
    [{ stack: 's' }, 45, 54],
  ] as const) {
    const el = host();
    const one = (color: string) =>
      bar({ x: [5], y: [0.5], width: 1, color, ...way } as Parameters<typeof bar>[0]);
    plot(el, { ...frame, marks: [one(RED), one(BLUE)] });
    expect([pixel(el, 43, 95), pixel(el, 57, 95)].map(p => p[3])).toEqual([0, 0]);
    expect([pixel(el, left, 95), pixel(el, right, 95)].map(p => p[3])).toEqual([255, 255]);
  }
});

test('a bar given stack or dodge as undefined is drawn by its own bounds', () => {
  expect(bar({ x: [0], y: [1], color: RED, stack: undefined }).arrange).toBeUndefined();
  expect(bar({ x: [0], y: [1], color: RED, dodge: undefined }).arrange).toBeUndefined();
  expect(bounds(bar({ x1: [0], x2: [1], y: [1], color: RED, stack: undefined })).x2).toEqual([1]);
});

function rejectsArrangedBounds() {
  // @ts-expect-error a bar given x1 and x2 is not stacked
  bar({ x1: [0], x2: [1], y: [1], stack: 's', color: RED });
  // @ts-expect-error a bar given y1 and y2 is not dodged
  bar({ x: [0], y1: [0], y2: [1], dodge: 'd', color: RED });
}
void rejectsArrangedBounds;

const grouped = (label: string, v: number[], color: string, way: object, more: object = {}) =>
  bar({ x: [0, 1], y: v, color, label, ...way, ...more } as BarOptions);
const twoPlaces = (c?: number[]) => c?.map(v => +v.toFixed(2));
const GROUPED = {
  x: { domain: [-0.5, 1.5], label: '' },
  y: { domain: [-4, 4], label: '' },
} satisfies Partial<Options>;

test('stacks in one dodge stand side by side in each category, each from the baseline, negatives down, upright and lying', () => {
  const drawn = (horizontal: boolean) => {
    const at = (label: string, v: number[], color: string, stack: string) =>
      bar({
        ...(horizontal ? { x: v, y: [0, 1] } : { x: [0, 1], y: v }),
        stack,
        dodge: 'd',
        horizontal,
        color,
        label,
      });
    const marks = [at('A1', [1, -1], RED, 'a'), at('B1', [3, 1], BLUE, 'b'), at('A2', [2, -2], GREEN, 'a')];
    const onClick = vi.fn();
    const { el, internals } = windowed({
      ...(horizontal ? { x: GROUPED.y, y: GROUPED.x } : GROUPED),
      marks,
      onClick,
    });
    return { el, internals, marks, onClick };
  };
  const upright = drawn(false);
  const shape = (k: Mark) => {
    const b = bounds(k);
    return [k.label, ...[b.x1, b.x2, b.y1, b.y2].map(twoPlaces)];
  };
  expect(upright.internals.marks().map(shape)).toEqual([
    ['A1', [-0.4, 0.6], [0, 1], [0, 0], [1, -1]],
    ['B1', [0, 1], [0.4, 1.4], [0, 0], [3, 1]],
    ['A2', [-0.4, 0.6], [0, 1], [1, -1], [3, -3]],
  ]);
  const lying = drawn(true);
  expect(lying.internals.marks().map(shape)).toEqual(
    upright.internals.marks().map(k => {
      const [label, x1, x2, y1, y2] = shape(k);
      return [label, y1, y2, x1, x2];
    }),
  );
  const { el } = upright;
  expect([
    pixel(el, 15, 25),
    pixel(el, 15, 45),
    pixel(el, 35, 20),
    pixel(el, 65, 70),
    pixel(el, 65, 55),
  ]).toEqual([GREEN_PIXEL, RED_PIXEL, BLUE_PIXEL, GREEN_PIXEL, RED_PIXEL]);
  expect([pixel(el, 85, 45), pixel(el, 85, 30)[3]]).toEqual([BLUE_PIXEL, 0]);
  for (let x = 2; x < 100; x += 5)
    for (let y = 4; y < 100; y += 5)
      expect([x, y, pixel(lying.el, 99 - y, 99 - x)]).toEqual([x, y, pixel(el, x, y)]);
});

test('members of stacks declared interleaved keep their own hits, rows, focus and colours', () => {
  const marks = [
    grouped('A1', [1, -1], RED, { stack: 'a', dodge: 'd' }),
    grouped('B1', [3, 1], BLUE, { stack: 'b', dodge: 'd' }),
    grouped('A2', [2, -2], GREEN, { stack: 'a', dodge: 'd' }),
  ];
  const onClick = vi.fn();
  const { el, internals } = windowed({ ...GROUPED, marks, onClick });
  for (const [px, py, mark, hit] of [
    [15, 25, marks[2], { row: 0, value: 2, y: 3 }],
    [65, 70, marks[2], { row: 1, value: -2, y: -3 }],
    [15, 45, marks[0], { row: 0, value: 1, y: 1 }],
    [35, 20, marks[1], { row: 0, value: 3, y: 3 }],
  ] as const) {
    onClick.mockClear();
    click(el, px, py);
    expect(onClick.mock.calls[0]![0]).toMatchObject({ mark, ...hit });
  }
  expect(internals.row(internals.marks()[2]!, 1)).toMatchObject({ row: 1, value: -2, y: -3 });

  const lit = windowed({ ...GROUPED, marks, focused: 'A2', dim: 0.3 }).el;
  expect(pixel(lit, 15, 25)).toEqual(GREEN_PIXEL);
  expect([pixel(lit, 15, 45), pixel(lit, 35, 20)]).not.toContainEqual(RED_PIXEL);
  expect(pixel(lit, 35, 20)).not.toEqual(BLUE_PIXEL);
});

test('stacks in a dodge take the widths and gaps of as many plain dodged bars', () => {
  const draw = (marks: Mark[]) => {
    const el = host();
    plot(el, { ...frame, x: { domain: [-0.5, 0.5], label: '' }, y: { domain: [0, 4], label: '' }, marks });
    return el;
  };
  const one = (v: number, color: string, way: object) =>
    bar({ x: [0], y: [v], color, gap: 3, ...way } as BarOptions);
  const stacks = draw([
    one(1, RED, { stack: 'a', dodge: 'd' }),
    one(2, RED, { stack: 'a', dodge: 'd' }),
    one(3, BLUE, { stack: 'b', dodge: 'd' }),
  ]);
  const plain = draw([one(3, RED, { dodge: 'd' }), one(3, BLUE, { dodge: 'd' })]);
  expect(pixel(stacks, 48, 80)[3]).toBe(0);
  for (let x = 0; x < 100; x += 1)
    for (let y = 2; y < 100; y += 7) expect([x, y, pixel(stacks, x, y)]).toEqual([x, y, pixel(plain, x, y)]);
});

test('a stack in a dodge writes one label, its shown net sum; hiding a member closes its stack and a whole stack frees its slot', () => {
  const text = (_: number, v: number) => String(v);
  const marks = [
    grouped('A1', [1, -1], RED, { stack: 'a', dodge: 'd' }, { text }),
    grouped('B1', [3, 1], BLUE, { stack: 'b', dodge: 'd' }, { text }),
    grouped('A2', [2, -2], GREEN, { stack: 'a', dodge: 'd' }, { text }),
  ];
  const { el, internals } = windowed({ ...GROUPED, marks });
  const written = () =>
    labelsOf(el)
      .map(d => d.textContent)
      .sort();
  const slots = () => internals.marks().map(k => [k.label, twoPlaces(bounds(k).x1), twoPlaces(bounds(k).y2)]);
  expect(written()).toEqual(['-3', '1', '3', '3']);
  internals.hide(['A2']);
  expect(slots()).toEqual([
    ['A1', [-0.4, 0.6], [1, -1]],
    ['B1', [0, 1], [3, 1]],
  ]);
  expect(written()).toEqual(['-1', '1', '1', '3']);
  internals.hide(['A1', 'A2']);
  expect(slots()).toEqual([['B1', [-0.4, 0.6], [3, 1]]]);
  expect(twoPlaces(bounds(internals.marks()[0]!).x2)).toEqual([0.4, 1.4]);
  expect(written()).toEqual(['1', '3']);
});

test('a dodge with one stack draws and writes as the stack alone, pixel for pixel', () => {
  const draw = (way: object) => {
    const el = host();
    const text = (_: number, v: number) => String(v);
    plot(el, {
      ...frame,
      ...GROUPED,
      marks: [grouped('A1', [1, -1], RED, way, { text }), grouped('A2', [2, -2], BLUE, way, { text })],
    });
    return el;
  };
  const [both, alone] = [draw({ stack: 's', dodge: 'd' }), draw({ stack: 's' })];
  expect(pixel(both, 15, 25)).toEqual(BLUE_PIXEL);
  for (let x = 0; x < 100; x += 1)
    for (let y = 1; y < 100; y += 3) expect([x, y, pixel(both, x, y)]).toEqual([x, y, pixel(alone, x, y)]);
  const placed = (el: HTMLElement) =>
    labelsOf(el).map(d => {
      const [box, at] = [d.getBoundingClientRect(), el.getBoundingClientRect()];
      return [d.textContent, box.left - at.left, box.top - at.top];
    });
  expect(placed(both)).toEqual(placed(alone));
});

test('in a dodge, stacks on y and on y2 take separate slots, and a plain dodged bar keeps its own hit and label', () => {
  const { internals } = windowed({
    ...GROUPED,
    y2: { domain: [-4, 4], label: '' },
    marks: [
      grouped('L', [1, 1], RED, { stack: 's', dodge: 'd' }),
      grouped('R', [2, 2], BLUE, { stack: 's', dodge: 'd' }, { yAxis: 'y2' }),
    ],
  });
  expect(internals.marks().map(k => [twoPlaces(bounds(k).x1), bounds(k).y1])).toEqual([
    [
      [-0.4, 0.6],
      [0, 0],
    ],
    [
      [0, 1],
      [0, 0],
    ],
  ]);

  const text = (_: number, v: number) => `v${v}`;
  const beside = (a: object, b: object) => {
    const p = grouped('P', [2, -1], GREEN, { dodge: 'd' }, { text });
    const onClick = vi.fn();
    const { el } = windowed({
      ...GROUPED,
      marks: [grouped('A', [1, 1], RED, a), grouped('B', [1, 1], BLUE, b), p],
      onClick,
    });
    const at = el.getBoundingClientRect();
    click(el, 37, 30);
    click(el, 88, 55);
    return {
      hits: onClick.mock.calls.map(([hit]) => ({ ...hit, mark: hit.mark === p })),
      labels: labelsOf(el).map(d => {
        const box = d.getBoundingClientRect();
        return [d.textContent, box.left - at.left, box.top - at.top];
      }),
    };
  };
  const mixed = beside({ stack: 'a', dodge: 'd' }, { stack: 'b', dodge: 'd' });
  expect(mixed.hits.map(h => [h.mark, h.row, 'value' in h])).toEqual([
    [true, 0, false],
    [true, 1, false],
  ]);
  expect(mixed.labels.map(l => l[0])).toEqual(['v2', 'v-1']);
  expect(mixed).toEqual(beside({ dodge: 'd' }, { dodge: 'd' }));
});

test('a dodge named y:g, a stack g and stacked areas are laid out apart', () => {
  const { internals } = windowed({
    ...GROUPED,
    marks: [
      grouped('G', [1, 1], RED, { stack: 'g' }),
      grouped('A', [1, 1], BLUE, { stack: 'a', dodge: 'y:g' }),
      grouped('B', [1, 1], BLUE, { stack: 'b', dodge: 'y:g' }),
      area({ x: [0, 1], y: [1, 1], stack: 'a', color: RED, label: 'S1' }),
      area({ x: [0, 1], y: [2, 2], stack: 'a', color: RED, label: 'S2' }),
    ],
  });
  expect(internals.marks().map(k => [k.label, twoPlaces(bounds(k).x1), bounds(k).y1, bounds(k).y2])).toEqual([
    ['G', [-0.4, 0.6], [0, 0], [1, 1]],
    ['A', [-0.4, 0.6], [0, 0], [1, 1]],
    ['B', [0, 1], [0, 0], [1, 1]],
    ['S1', undefined, [0, 0], [1, 1]],
    ['S2', undefined, [1, 1], [3, 3]],
  ]);
});

test("fit: 'all' fits the tallest stack of a dodge, with a member hidden", () => {
  const marks = [
    grouped('A1', [1, 1], RED, { stack: 'a', dodge: 'd' }),
    grouped('A2', [3, 3], RED, { stack: 'a', dodge: 'd' }),
    grouped('B1', [2, 2], BLUE, { stack: 'b', dodge: 'd' }),
  ];
  const fitted = (y: Axis) => {
    const { internals } = windowed({ x: GROUPED.x, y, marks });
    internals.hide(['A2']);
    return internals.view().y;
  };
  expect(fitted({ domain: 'data', label: '' })).toEqual([0, 2]);
  expect(fitted({ domain: 'data', label: '', fit: 'all' })).toEqual([0, 4]);
});

test('the same columns dodged or stacked with horizontal draw the upright bars turned onto a band y, rounded at the value end', () => {
  const [cats, a, b] = [
    [0, 1],
    [0.6, -0.4],
    [0.3, 0.2],
  ];
  const band: Axis = { domain: [-0.5, 1.5], label: '' };
  const value: Axis = { domain: [-1, 1], label: '' };
  for (const way of [{ dodge: 'd' }, { stack: 's' }]) {
    const drawn = (horizontal: boolean) => {
      const el = host();
      const series = (v: number[], color: string) =>
        bar({
          ...(horizontal ? { x: v, y: cats } : { x: cats, y: v }),
          color,
          radius: 6,
          horizontal,
          ...way,
        } as BarOptions);
      plot(el, {
        ...frame,
        x: horizontal ? value : band,
        y: horizontal ? band : value,
        marks: [series(a, RED), series(b, BLUE)],
      });
      return el;
    };
    const [upright, lying] = [drawn(false), drawn(true)];
    expect([way, pixel(upright, 5, 19)[3], pixel(upright, 5, 20)[3], pixel(upright, 5, 49)]).toEqual([
      way,
      0,
      0,
      RED_PIXEL,
    ]);
    const points = [
      [5, 19],
      [5, 20],
      [5, 49],
    ];
    for (let x = 2; x < 100; x += 5) for (let y = 2; y < 100; y += 5) points.push([x, y]);
    for (const [x, y] of points) {
      expect([way, x, y, pixel(lying, 99 - y!, 99 - x!)]).toEqual([way, x, y, pixel(upright, x!, y!)]);
    }
  }
});

test('a gap comes off the height of lying dodged bars, the far edge of each', () => {
  const el = host();
  plot(el, {
    ...frame,
    x: { domain: [0, 1], label: '' },
    y: { domain: [-0.5, 0.5], label: '' },
    marks: [RED, BLUE].map(color => bar({ x: [1], y: [0], dodge: 'd', gap: 2, horizontal: true, color })),
  });
  expect([47, 48, 49, 50, 87, 88].map(y => pixel(el, 50, y))).toEqual([
    BLUE_PIXEL,
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    RED_PIXEL,
    RED_PIXEL,
    [0, 0, 0, 0],
  ]);
});

test('an upright dodge named lying:d and a lying dodge named d are laid out apart, each on its own axis', () => {
  const el = host();
  plot(el, {
    ...frame,
    x: { domain: [-0.5, 0.5], label: '' },
    y: { domain: [-0.5, 0.5], label: '' },
    marks: [
      bar({ x: [0], y: [0.5], dodge: 'lying:d', color: RED }),
      bar({ x: [0.5], y: [0], dodge: 'd', horizontal: true, color: BLUE }),
    ],
  });
  expect([pixel(el, 20, 25), pixel(el, 75, 75), pixel(el, 20, 75)]).toEqual([
    RED_PIXEL,
    BLUE_PIXEL,
    [0, 0, 0, 0],
  ]);
});

test('a lying dodged or stacked bar answers hit, row and select for the bar under the pointer', () => {
  const cases = [
    [{ dodge: 'd' }, [30, 15], { x: 0.6, y: 1.2 }, [15, 65]],
    [{ stack: 's' }, [50, 25], { x: 0.8, y: 1, value: 0.6 }, [55, 75]],
  ] as const;
  for (const [way, [px, py], hit, dimmed] of cases) {
    const onClick = vi.fn();
    const series = (v: number[], color: string, label: string) =>
      bar({ x: v, y: [0, 1], horizontal: true, color, label, ...way } as BarOptions);
    const marks = [series([0.4, 0.2], RED, 'A'), series([0.3, 0.6], BLUE, 'B')];
    const { el, internals } = windowed({
      x: { domain: [0, 1], label: '' },
      y: { domain: [-0.5, 1.5], label: '' },
      marks,
      onClick,
      dim: 0.3,
      selected: [{ id: 'B', rows: [1] }],
    });
    expect([pixel(el, px, py), pixel(el, px, 5)]).toEqual([BLUE_PIXEL, INK]);
    expect(pixel(el, dimmed[0], dimmed[1])).not.toEqual(BLUE_PIXEL);
    expect(internals.row(internals.marks()[1]!, 1)).toMatchObject({ row: 1, px, py, ...hit });
    click(el, px, py);
    expect(onClick.mock.calls[0]![0]).toMatchObject({ mark: marks[1], row: 1, ...hit });
  }
});

test('a bar given four bounds and horizontal reports its value end on x, as a lying bar', () => {
  for (const [horizontal, hit] of [
    [true, { x: 8, y: 0.5 }],
    [false, { x: 5, y: 0.6 }],
  ] as const) {
    const onClick = vi.fn();
    const { el } = windowed({
      marks: [bar({ x1: [2], x2: [8], y1: [0.4], y2: [0.6], horizontal, color: RED })],
      onClick,
    });
    click(el, 50, 50);
    expect(onClick.mock.calls[0]![0]).toMatchObject({ row: 0, ...hit });
  }
});

test('10,000 lying dodged or stacked bars on WebGL have the canvas geometry, with negative and missing values, on y either way', () => {
  const anchors = {
    dodge: [
      [40, 55, RED_PIXEL],
      [40, 45, [0, 0, 0, 0]],
      [35, 17, BLUE_PIXEL],
    ],
    stack: [
      [40, 45, RED_PIXEL],
      [35, 30, BLUE_PIXEL],
      [90, 30, [0, 0, 0, 0]],
    ],
  } as const;
  for (const [way, y] of [
    [{ dodge: 'd' }, [-1, 3]],
    [{ stack: 's' }, [-1, 3]],
    [{ dodge: 'd' }, [3, -1]],
    [{ stack: 's' }, [3, -1]],
  ] as const) {
    const draw = (col: (...first: number[]) => Col) => {
      const el = host();
      const series = (v: number[], color: string) =>
        bar({ x: col(...v), y: col(0, 1, 2), horizontal: true, gap: 2, color, ...way } as BarOptions);
      plot(el, {
        ...frame,
        x: { domain: [-1, 1], label: '' },
        y: { domain: [...y], label: '' },
        marks: [series([0.6, -0.4, NaN], RED), series([0.3, NaN, -0.5], BLUE)],
      });
      return el;
    };
    const [small, large] = [draw((...v) => v), draw(padded)];
    expect(large.querySelectorAll('canvas')[1]!.style.display).toBe('');
    for (const [x, at, ink] of anchors['dodge' in way ? 'dodge' : 'stack']) {
      const py = y[0] < y[1] ? at : 99 - at;
      expect([way, x, py, pixel(small, x, py), pixel(large, x, py, 1)]).toEqual([way, x, py, ink, ink]);
    }
    for (let x = 2; x < 100; x += 5)
      for (let py = 2; py < 100; py += 5)
        expect([way, x, py, pixel(large, x, py, 1)]).toEqual([way, x, py, pixel(small, x, py)]);
  }
});

test('10,000 stacked bars in a dodge on WebGL have the canvas geometry, with negative and missing values, upright and lying', () => {
  for (const horizontal of [false, true]) {
    const draw = (col: (...first: number[]) => Col) => {
      const el = host();
      const series = (v: number[], color: string, stack: string) =>
        bar({
          ...(horizontal ? { x: col(...v), y: col(0, 1, 2) } : { x: col(0, 1, 2), y: col(...v) }),
          horizontal,
          gap: 2,
          color,
          stack,
          dodge: 'd',
        });
      const band: Axis = { domain: [-0.5, 2.5], label: '' };
      const value: Axis = { domain: [-1, 1], label: '' };
      plot(el, {
        ...frame,
        x: horizontal ? value : band,
        y: horizontal ? band : value,
        marks: [
          series([0.4, -0.4, NaN], RED, 'a'),
          series([0.3, NaN, -0.5], BLUE, 'b'),
          series([0.2, -0.3, 0.5], GREEN, 'a'),
        ],
      });
      return el;
    };
    const [small, large] = [draw((...v) => v), draw(padded)];
    expect(large.querySelectorAll('canvas')[1]!.style.display).toBe('');
    const [[gx, gy], [rx, ry]] = horizontal
      ? [
          [75, 90],
          [60, 90],
        ]
      : [
          [8, 25],
          [8, 40],
        ];
    expect([pixel(small, gx, gy), pixel(small, rx, ry)]).toEqual([GREEN_PIXEL, RED_PIXEL]);
    for (let x = 1; x < 100; x += 3)
      for (let y = 1; y < 100; y += 3)
        expect([horizontal, x, y, pixel(large, x, y, 1)]).toEqual([horizontal, x, y, pixel(small, x, y)]);
  }
});

test('update() with equal options keeps the laid-out marks, and hiding and showing frees what it lays out again', () => {
  const rows = 10_000;
  const [x, y] = [Float64Array.from({ length: rows }, (_, i) => i), new Float64Array(rows).fill(1)];
  const many = (label: string) => bar({ x, y, stack: 's', color: RED, label });
  const created = vi.spyOn(WebGL2RenderingContext.prototype, 'createBuffer');
  const deleted = vi.spyOn(WebGL2RenderingContext.prototype, 'deleteBuffer');
  const { el, chart, internals } = windowed({
    x: { domain: [-1, rows], label: '' },
    y: { domain: [0, 3], label: '' },
    marks: [many('A'), many('B')],
  });
  expect(el.querySelectorAll('canvas')[1]!.style.display).toBe('');
  const drawn = internals.marks();
  chart.update({ marks: [many('A'), many('B')] });
  expect(internals.marks().every((k, i) => k === drawn[i])).toBe(true);

  const live = () => created.mock.calls.length - deleted.mock.calls.length;
  try {
    internals.hide(['A']);
    internals.hide([]);
    const [settled, made] = [live(), created.mock.calls.length];
    for (let i = 0; i < 3; i++) {
      internals.hide(['A']);
      internals.hide([]);
    }
    expect(created.mock.calls.length).toBeGreaterThan(made);
    expect(live()).toBe(settled);
  } finally {
    chart.destroy();
    created.mockRestore();
    deleted.mockRestore();
  }
});

const ZONED = { ...frame, margin: { top: 10, right: 10, bottom: 10, left: 10 } };

test('a zone is under an opaque line listed before or after it, spans the plot, and is cut to it', () => {
  const flat = line({ x: [0, 10], y: [0.5, 0.5], color: RED, width: 6 });
  const band = () => zone({ x1: 2, x2: 6, color: BLUE, alpha: 0.5 });
  for (const marks of [
    [band(), flat],
    [flat, band()],
  ]) {
    const el = host();
    plot(el, { ...ZONED, marks });
    expect(pixel(el, 40, 50)).toEqual(RED_PIXEL);
    for (const y of [12, 30, 88]) {
      const [r, g, b, a] = pixel(el, 40, y);
      expect([r, g, b]).toEqual([0, 0, 255]);
      expect(Math.abs(a! - 128)).toBeLessThanOrEqual(2);
    }
    expect(pixel(el, 40, 5)[3]).toBe(0);
    expect(pixel(el, 40, 95)[3]).toBe(0);
    expect(pixel(el, 70, 30)[3]).toBe(0);
  }

  const part = host();
  plot(part, { ...ZONED, view: { x: [2, 6] }, marks: [zone({ x1: 0, x2: 4, color: BLUE, alpha: 1 })] });
  expect(pixel(part, 12, 30)).toEqual([0, 0, 255, 255]);
  expect(pixel(part, 48, 30)).toEqual([0, 0, 255, 255]);
  expect(pixel(part, 52, 30)[3]).toBe(0);
  expect(pixel(part, 5, 30)[3]).toBe(0);

  const out = host();
  plot(out, { ...ZONED, marks: [zone({ x1: 12, x2: 15, color: BLUE, alpha: 1, text: 'out' })] });
  for (const x of [5, 50, 92, 98]) expect(pixel(out, x, 30)[3]).toBe(0);
  expect(labelsOf(out).map(d => d.textContent)).not.toContain('out');
});

test('a zone does not widen a fitted domain, nor take it over when every series is hidden', () => {
  let internals!: Internals;
  plot(host(), {
    ...ZONED,
    y: { domain: 'nice', label: '' },
    marks: [line({ x: [0, 10], y: [0, 3], color: RED, label: 'a' }), zone({ y1: 8, y2: 10, color: BLUE })],
    use: [grab(c => (internals = c))],
  });
  expect(internals.domain().y).toEqual([0, 3]);
  internals.hide(['a']);
  expect(internals.domain().y).toEqual([0, 3]);
});

test('20,000 bars followed by a zone stay on WebGL, over the zone', () => {
  const n = 20_000;
  const el = host();
  const column = (at: (i: number) => number) => Float64Array.from({ length: n }, (_, i) => at(i));
  plot(el, {
    ...ZONED,
    y: { domain: [0, 4], label: '' },
    marks: [
      bar({ x1: column(i => (i ? 20 : 4)), x2: column(i => (i ? 21 : 6)), y: column(() => 2), color: BLUE }),
      zone({ y1: 1, y2: 3, color: RED, alpha: 1 }),
    ],
  });
  expect(el.querySelectorAll('canvas')[1]!.style.display).toBe('');
  expect(pixel(el, 50, 60, 1)).toEqual([0, 0, 255, 255]);
  expect(pixel(el, 50, 40, 1)[3]).toBe(0);
  expect(pixel(el, 50, 40)).toEqual(RED_PIXEL);
});

test('a zone with text is no series: no legend entry, no part in hover, and its strength beside a focused group', () => {
  const el = host();
  plot(el, {
    ...ZONED,
    dim: 0.3,
    marks: [
      zone({ y1: 0.9, y2: 1, color: BLUE, alpha: 1, text: 'target' }),
      bar({ x1: [1, 5], x2: [3, 7], y1: [0, 0], y2: [0.8, 0.8], color: RED, label: 'a' }),
    ],
    use: [legend(), tooltip({ mode: 'nearest', text: () => 'tip' })],
  });
  expect(entriesOf(el).map(s => s.textContent)).toEqual(['a']);
  expect(labelsOf(el).map(d => d.textContent)).toContain('target');
  hover(el, 26, 60);
  expect(pixel(el, 26, 60)).toEqual(RED_PIXEL);
  expect(pixel(el, 58, 60)[3]).toBeLessThan(100);

  const two = host();
  let chart!: Internals;
  plot(two, {
    ...ZONED,
    dim: 0.3,
    marks: [series('A', 0.25), series('B', 0.5), zone({ y1: 0.8, y2: 1, color: BLUE, alpha: 1 })],
    use: [grab(c => (chart = c))],
  });
  chart.focus('B');
  expect(pixel(two, 50, chart.yPx(0.25))[3]).toBeLessThan(100);
  expect(pixel(two, 50, chart.yPx(0.9))).toEqual([0, 0, 255, 255]);
});

test('a grouped backdrop stays under the other marks when its group is focused', () => {
  const el = host();
  let chart!: Internals;
  plot(el, {
    ...ZONED,
    dim: 0.3,
    marks: [
      { ...zone({ y1: 0, y2: 1, color: BLUE, alpha: 1 }), group: 'A' },
      { ...line({ x: [0, 10], y: [0.5, 0.5], color: RED, width: 6 }), group: 'B' },
    ],
    use: [grab(c => (chart = c))],
  });
  chart.focus('A');
  expect(pixel(el, 50, 50)[0]).toBeGreaterThan(50);
  expect(pixel(el, 50, 30)).toEqual([0, 0, 255, 255]);
});

test('a zone seen as a thin sliver at the right or bottom edge drops its text', () => {
  const wide = { ...ZONED, width: 200, height: 200, margin: { top: 10, right: 60, bottom: 60, left: 10 } };
  const right = host();
  plot(right, {
    ...wide,
    view: { x: [0, 10] },
    marks: [zone({ x1: 9.85, x2: 12, color: BLUE, text: 'edge' })],
  });
  expect(labelsOf(right).map(d => d.textContent)).not.toContain('edge');
  const bottom = host();
  plot(bottom, {
    ...wide,
    y: { domain: [0, 10], label: '' },
    marks: [zone({ y1: -1, y2: 0.15, color: BLUE, text: 'edge' })],
  });
  expect(labelsOf(bottom).map(d => d.textContent)).not.toContain('edge');
  const inside = host();
  plot(inside, { ...wide, marks: [zone({ x1: 2, x2: 6, color: BLUE, text: 'edge' })] });
  expect(labelsOf(inside).map(d => d.textContent)).toContain('edge');
});

test('a radar draws its rings under its series whatever their order', () => {
  const el = host();
  const axes = ['A', 'B', 'C', 'D'];
  plot(el, {
    ...pie,
    marks: radar({ axes, max: 1, series: [{ values: [1, 1, 1, 1], color: RED }] }).reverse(),
  });
  expect(pixel(el, 50, 22)).toEqual(RED_PIXEL);
});

const RULED = { ...ZONED, y: { domain: [0, 10], label: '' } } satisfies Partial<Options>;
const rulesOf = (el: HTMLElement) =>
  [...el.querySelectorAll('div')].filter(d => d.style.borderTopWidth || d.style.borderLeftWidth);
const boxOf = (el: HTMLElement, d: Element) => {
  const [a, b] = [d.getBoundingClientRect(), el.firstElementChild!.getBoundingClientRect()];
  return { left: a.left - b.left, top: a.top - b.top, width: a.width, height: a.height };
};

test('a rule is a line across the plot at each of its values, in its colour, width and dash', () => {
  const el = host();
  plot(el, { ...RULED, marks: [rule({ y: 5, color: BLUE })] });
  const [one, ...rest] = rulesOf(el);
  expect(rest).toEqual([]);
  expect(boxOf(el, one!)).toEqual({ left: 10, top: 50, width: 80, height: 1 });
  expect(getComputedStyle(one!).borderTopColor).toBe('rgb(0, 0, 255)');
  expect(getComputedStyle(one!).borderTopStyle).toBe('solid');

  const styled = host();
  plot(styled, { ...RULED, marks: [rule({ x: 5, color: BLUE, width: 2, dashed: true })] });
  const upright = rulesOf(styled)[0]!;
  expect(getComputedStyle(upright).borderLeftWidth).toBe('2px');
  expect(getComputedStyle(upright).borderLeftStyle).toBe('dashed');
  expect(boxOf(styled, upright)).toEqual({ left: 49, top: 10, width: 2, height: 80 });

  const many = host();
  plot(many, { ...RULED, view: { y: [0, 6] }, marks: [rule({ y: [2, 4, 8], color: BLUE })] });
  expect(rulesOf(many).map(d => Math.round(boxOf(many, d).top))).toEqual([63, 36]);

  const edge = host();
  plot(edge, { ...RULED, marks: [rule({ y: 0, color: BLUE })] });
  expect(boxOf(edge, rulesOf(edge)[0]!).top).toBe(89);
});

test('a rule does not widen a fitted domain, nor take it over when every series is hidden', () => {
  let internals!: Internals;
  plot(host(), {
    ...ZONED,
    y: { domain: 'nice', label: '' },
    marks: [line({ x: [0, 10], y: [0, 3], color: RED, label: 'a' }), rule({ y: 10, color: BLUE })],
    use: [grab(c => (internals = c))],
  });
  expect(internals.domain().y).toEqual([0, 3]);
  internals.hide(['a']);
  expect(internals.domain().y).toEqual([0, 3]);
});

test('the rules lie over every canvas and under the axis text, whichever layer is made first', () => {
  const n = 20_000;
  const column = (at: (i: number) => number) => Float64Array.from({ length: n }, (_, i) => at(i));
  const bars = bar({
    x1: column(i => (i / n) * 10),
    x2: column(i => ((i + 1) / n) * 10),
    y: column(() => 2),
    color: RED,
  });
  const check = (el: HTMLElement) => {
    const layers = [...el.firstElementChild!.children];
    const rules = layers.indexOf(rulesOf(el)[0]!.parentElement!);
    const canvases = [...el.querySelectorAll('canvas')].map(c => layers.indexOf(c));
    expect(canvases).toHaveLength(2);
    expect(Math.max(...canvases)).toBeLessThan(rules);
    expect(layers.slice(rules + 1).some(d => /\d/.test(d.textContent ?? ''))).toBe(true);
    expect(el.querySelectorAll('canvas')[1]!.style.display).toBe('');
    expect(losing(el).layer).toBe(el.querySelectorAll('canvas')[1]);
  };
  const first = host();
  plot(first, { ...RULED, marks: [bars, rule({ y: 5, color: BLUE })] });
  check(first);
  expect(rulesOf(first)[0]!.parentElement!.style.clipPath).toBe(
    first.querySelectorAll('canvas')[1]!.style.clipPath,
  );

  const later = host();
  const chart = plot(later, { ...RULED, marks: [rule({ y: 5, color: BLUE })] });
  chart.update({ marks: [bars, rule({ y: 5, color: BLUE })] });
  check(later);
  expect(rulesOf(later)[0]!.parentElement!.style.clipPath).toBe(
    later.querySelectorAll('canvas')[1]!.style.clipPath,
  );
});

test('the rules are clipped and faded with the WebGL layer during an entrance and follow a resize and a window', () => {
  fakeClock();
  const fading = host();
  plot(fading, {
    ...frame,
    marks: [pile(30_000), rule({ y: 0.5, color: BLUE })],
    use: [animate({ duration: 300, enter: 'fade' })],
  });
  const faded = rulesOf(fading)[0]!.parentElement!;
  expect(faded.style.opacity).toBe('0');
  vi.advanceTimersByTime(400);
  expect(faded.style.opacity).toBe('');

  const el = host();
  const chart = plot(el, {
    ...frame,
    marks: [pile(30_000), rule({ y: 0.5, color: BLUE })],
    use: [animate({ duration: 300 })],
  });
  const layer = rulesOf(el)[0]!.parentElement!;
  const gl = el.querySelectorAll('canvas')[1]!;
  expect(layer.style.clipPath).toContain('polygon');
  expect(layer.style.clipPath).toBe(gl.style.clipPath);
  vi.advanceTimersByTime(150);
  expect(layer.style.clipPath).toBe(gl.style.clipPath);
  vi.advanceTimersByTime(250);
  expect(layer.style.clipPath).toBe('inset(0px)');

  chart.update({ width: 200 });
  expect(boxOf(el, rulesOf(el)[0]!).width).toBe(200);
  chart.update({ view: { y: [0.25, 0.75] } });
  expect(boxOf(el, rulesOf(el)[0]!).top).toBe(50);
  chart.update({ view: { y: [0, 0.25] } });
  expect(rulesOf(el)).toEqual([]);

  const plain = host();
  plot(plain, { ...frame, marks: [rule({ y: 0.5, color: BLUE })], use: [animate({ duration: 300 })] });
  expect(rulesOf(plain)[0]!.parentElement!.style.clipPath).toContain('polygon');
});

test('a rule names itself at its end inside the plot, gives way to a stronger label, and is no series', () => {
  const el = host();
  let chart!: Internals;
  plot(el, {
    ...RULED,
    dim: 0.3,
    marks: [
      series('A', 2),
      series('B', 8),
      rule({ y: 3, color: BLUE, text: 'goal' }),
      rule({ x: 5, color: BLUE, text: 'now' }),
    ],
    use: [legend(), grab(c => (chart = c))],
  });
  const goal = labelsOf(el).find(d => d.textContent === 'goal')!;
  const [across, upright] = rulesOf(el).map(d => boxOf(el, d));
  const box = boxOf(el, goal);
  expect(box.left + box.width).toBeLessThanOrEqual(across!.left + across!.width);
  expect(box.left + box.width).toBeGreaterThan(across!.left + across!.width - 10);
  expect(box.top + box.height).toBeLessThanOrEqual(across!.top);
  const now = boxOf(
    el,
    labelsOf(el).find(d => d.textContent === 'now')!,
  );
  expect(now.left).toBeGreaterThanOrEqual(upright!.left + upright!.width);
  expect(now.top).toBeGreaterThanOrEqual(upright!.top);
  expect(entriesOf(el).map(s => s.textContent)).toEqual(['A', 'B']);
  chart.focus('A');
  for (const d of rulesOf(el)) {
    let at: HTMLElement | null = d;
    for (; at && at !== el; at = at.parentElement) expect(getComputedStyle(at).opacity).toBe('1');
  }

  const beaten = host();
  const high = [{ x: 80, y: 41, text: 'high', priority: 1 }];
  plot(beaten, { ...RULED, marks: [rule({ y: 5, color: BLUE, text: 'goal' }), labelled(high)] });
  const texts = labelsOf(beaten).map(d => d.textContent);
  expect(texts).toContain('high');
  expect(texts).not.toContain('goal');
});

test('a rule colour cannot add other styles to its line', () => {
  const el = host();
  plot(el, { ...RULED, marks: [rule({ y: 5, color: 'red;background:red' })] });
  expect(rulesOf(el)[0]!.style.background).toBe('');
});

test('a rule near the top or right edge of the plot keeps its text inside the plot', () => {
  const margin = { top: 30, right: 30, bottom: 10, left: 10 };
  const top = host();
  plot(top, { ...RULED, margin, marks: [rule({ y: 9.8, color: BLUE, text: 'goal' })] });
  const across = boxOf(top, rulesOf(top)[0]!);
  const goal = boxOf(
    top,
    labelsOf(top).find(d => d.textContent === 'goal')!,
  );
  expect(goal.top).toBeGreaterThanOrEqual(margin.top);
  expect(goal.top).toBeGreaterThanOrEqual(across.top);
  const right = host();
  plot(right, { ...RULED, margin, marks: [rule({ x: 9.5, color: BLUE, text: 'now' })] });
  const upright = boxOf(right, rulesOf(right)[0]!);
  const now = boxOf(
    right,
    labelsOf(right).find(d => d.textContent === 'now')!,
  );
  expect(now.left + now.width).toBeLessThanOrEqual(upright.left);
  expect(now.left).toBeGreaterThanOrEqual(margin.left);
});

test('a rule draws its text wholly inside the plot or not at all, in either direction', () => {
  const long = 'fourteen chars';
  const cases = [
    {
      width: 200,
      margin: { top: 10, right: 40, bottom: 10, left: 80 },
      mark: { y: 5 },
      text: long,
      shown: false,
    },
    {
      width: 200,
      margin: { top: 10, right: 40, bottom: 10, left: 80 },
      mark: { y: 5 },
      text: 'goal',
      shown: true,
    },
    { height: 30, mark: { y: 5 }, text: 'goal', shown: false },
    { height: 50, mark: { y: 9 }, text: 'goal', shown: true },
    { height: 30, mark: { x: 5 }, text: 'now', shown: false },
    { mark: { x: 5 }, text: long, shown: false },
    { mark: { x: 2 }, text: 'now', shown: true },
  ] as const;
  for (const c of cases) {
    const el = uiHost();
    const [width, height] = ['width' in c ? c.width : 100, 'height' in c ? c.height : 100];
    const margin = 'margin' in c ? c.margin : ZONED.margin;
    plot(el, { ...RULED, width, height, margin, marks: [rule({ ...c.mark, color: BLUE, text: c.text })] });
    const label = labelsOf(el).find(d => d.textContent === c.text);
    expect(!!label, JSON.stringify(c)).toBe(c.shown);
    if (!label) continue;
    const box = boxOf(el, label);
    expect(box.left).toBeGreaterThanOrEqual(margin.left);
    expect(box.top).toBeGreaterThanOrEqual(margin.top);
    expect(box.left + box.width).toBeLessThanOrEqual(width - margin.right);
    expect(box.top + box.height).toBeLessThanOrEqual(height - margin.bottom);
  }
});

const LOG_FRAME = { ...frame, x: bare([0, 10]) } satisfies Partial<Options>;
/** The y tick labels and their heights, on a chart whose x axis is bare. */
const yTicksOf = (el: HTMLElement) =>
  [...el.firstElementChild!.querySelector(':scope > div')!.children]
    .filter(d => d.textContent)
    .map(d => ({ label: d.textContent!, top: parseFloat((d as HTMLElement).style.top) }));

test('a log column keeps its array type, turns zero, negatives and NaN into NaN, and comes back through from', () => {
  const y = log({ label: '' });
  const typed = y.col(new Float64Array([1, 100, 0, -5, NaN]));
  expect(typed).toBeInstanceOf(Float64Array);
  expect([...typed]).toEqual([0, 2, NaN, NaN, NaN]);
  const plain = y.col([1000, 0]);
  expect(Array.isArray(plain)).toBe(true);
  expect(plain).toEqual([3, NaN]);
  for (const base of [10, 2, Math.E, 3]) {
    const a = log({ label: '', base });
    for (const v of [1e-7, 0.3, 1, 7, 123.456, 1e12]) {
      expect(+a.from!(a.to!(v, a), a).toPrecision(12), `${base} ${v}`).toBe(+v.toPrecision(12));
    }
  }
});

test('a nice log axis ticks each power evenly, adds 2 and 5 with room to spare, keeps exact data ends, and checks its domain', () => {
  const y = log({ label: '' });
  const ticked = (height: number, axis = y, values = [1, 1000]) => {
    const el = host();
    plot(el, {
      ...LOG_FRAME,
      height,
      y: axis,
      marks: [line({ x: [0, 10], y: axis.col(values), color: RED })],
    });
    return yTicksOf(el);
  };
  const decades = ticked(100);
  expect(decades.map(t => t.label)).toEqual(['1', '10', '100', '1000']);
  const tops = decades.map(t => t.top);
  for (let i = 1; i < 3; i++) expect(tops[i]! - tops[i + 1]!).toBeCloseTo(tops[0]! - tops[1]!, 2);
  expect(ticked(400).map(t => t.label)).toEqual([
    '1',
    '2',
    '5',
    '10',
    '20',
    '50',
    '100',
    '200',
    '500',
    '1000',
  ]);
  const two = log({ label: '', base: 2 });
  expect(ticked(400, two).map(t => t.label)).toEqual([
    '1',
    '2',
    '4',
    '8',
    '16',
    '32',
    '64',
    '128',
    '256',
    '512',
    '1024',
  ]);
  const exact = log({ label: '', domain: 'data' });
  const { internals } = windowed({
    ...LOG_FRAME,
    y: exact,
    marks: [line({ x: [0, 10], y: exact.col([2, 300]), color: RED })],
  });
  expect(internals.view().y).toEqual([Math.log10(2), Math.log10(300)]);
  expect(() => log({ label: '', domain: [0, 10] })).toThrow(/bound 0\b/);
  expect(() => log({ label: '', domain: [1, -5] })).toThrow(/bound -5\b/);
  expect(log({ label: '', domain: [1, 100] }).domain).toEqual([0, 2]);
});

test('a line on a log axis breaks at a zero as it does at NaN', () => {
  const y = log({ label: '', domain: [1, 100] });
  const drawn = (values: number[]) => {
    const el = host();
    plot(el, {
      ...LOG_FRAME,
      x: bare([0, 4]),
      y,
      marks: [line({ x: [0, 1, 2, 3, 4], y: y.col(values), color: RED, width: 4 })],
    });
    return el;
  };
  const zero = drawn([3, 3, 0, 3, 3]);
  const gap = drawn([3, 3, NaN, 3, 3]);
  expect(pixel(zero, 12, 76)).toEqual([255, 0, 0, 255]);
  expect(pixel(zero, 50, 76)[3]).toBe(0);
  for (const x of [12, 30, 50, 70, 88]) expect(pixel(zero, x, 76)).toEqual(pixel(gap, x, 76));
});

test('on a log axis every value the app is given or gives is a real one', async () => {
  const y = log({ label: '', domain: [1, 10000] });
  const options = { ...LOG_FRAME, y } satisfies Partial<Options>;
  const dot = dots({ x: [5], y: y.col([100]), r: [3], color: RED, label: 'dot' });
  const text = vi.fn(() => '');
  hover(windowed({ ...options, marks: [dot], use: [tooltip({ mode: 'nearest', text })] }).el, 50, 50);
  expect(text).toHaveBeenCalledWith('dot', 5, 100, 0);

  const [title, value] = [vi.fn(() => ''), vi.fn(() => '')];
  const flatLine = line({ x: [0, 10], y: y.col([100, 100]), color: RED, label: 'l' });
  hover(windowed({ ...options, marks: [flatLine], use: [tooltip({ mode: 'x', title, value })] }).el, 50, 50);
  expect(title).toHaveBeenCalledWith(5);
  expect(value).toHaveBeenCalledWith(100, 'y', 'l');

  const onClick = vi.fn();
  const onPointerChange = vi.fn();
  const onViewChange = vi.fn();
  const { el, internals } = windowed({ ...options, marks: [dot], onClick, onPointerChange, onViewChange });
  click(el, 50, 50);
  const [hit, at] = onClick.mock.calls.at(-1)! as [{ y: number }, { y: number }];
  expect(hit.y).toBe(100);
  expect(at.y).toBeCloseTo(100, 9);
  hover(el, 50, 25);
  expect(onPointerChange.mock.calls.at(-1)![0].y).toBeCloseTo(1000, 9);
  internals.propose({ y: [1, 2] });
  expect(onViewChange.mock.calls.at(-1)![0].y).toEqual([10, 100]);

  const onSelect = vi.fn();
  const brushed = windowed({ ...options, use: [brush({ axes: 'y', onSelect })] });
  drag(brushed.el, [50, 25], [50, 50]);
  const picked = onSelect.mock.calls.at(-1)![0].y as number[];
  expect(picked[0]).toBeCloseTo(100, 9);
  expect(picked[1]).toBeCloseTo(1000, 9);

  const shown = windowed({ ...options, view: { y: [10, 100] }, pointer: { x: 5, y: 100 } });
  expect(shown.internals.view().y).toEqual([1, 2]);
  expect(yTicksOf(shown.el).map(t => t.label)).toEqual(['10', '20', '50', '100']);
  expect(shown.internals.pointer()).toEqual({ x: 50, y: 0 });
});

test('on a log axis a band reports the real distance between its edges, a y-only area and a stacked bar their own value', () => {
  const y = log({ label: '', domain: [1, 10000] });
  const options = { ...LOG_FRAME, y } satisfies Partial<Options>;
  const band = area({ x: [0, 10], y1: y.col([10, 10]), y2: y.col([100, 100]), color: RED, label: 'band' });
  const value = vi.fn<(y: number) => string>(() => '');
  hover(
    windowed({ ...options, marks: [band], use: [tooltip({ mode: 'x', title: String, value })] }).el,
    50,
    50,
  );
  expect(value.mock.calls.at(-1)![0]).toBeCloseTo(90, 9);
  const plain = area({ x: [0, 10], y: y.col([100, 100]), color: RED, label: 'plain' });
  hover(
    windowed({ ...options, marks: [plain], use: [tooltip({ mode: 'x', title: String, value })] }).el,
    50,
    50,
  );
  expect(value.mock.calls.at(-1)![0]).toBeCloseTo(100, 9);

  const stacked = bar({ x: [5], y: y.col([1000]), stack: 's', color: RED, label: 'bar' });
  const text = vi.fn<(label: string, x: number, y: number) => string>(() => '');
  hover(windowed({ ...options, marks: [stacked], use: [tooltip({ mode: 'nearest', text })] }).el, 50, 50);
  expect(text.mock.calls.at(-1)![2]).toBeCloseTo(1000, 9);
  const onClick = vi.fn();
  click(windowed({ ...options, marks: [stacked], onClick }).el, 50, 50);
  expect(onClick.mock.calls.at(-1)![0].value).toBeCloseTo(1000, 9);
});

test('a wheel zoom on a log axis keeps the real value under the pointer and stays inside the limits', async () => {
  const y = log({ label: '', domain: [1, 10000] });
  const { el, internals } = windowed({ ...LOG_FRAME, y, use: [zoom({ axes: 'y' })] });
  const under = internals.real('y', internals.yValue(30));
  wheel(el, 50, 30, -200, { ctrlKey: true });
  await nextFrame();
  const [lo, hi] = internals.view().y;
  expect(hi! - lo!).toBeLessThan(4);
  expect(internals.real('y', internals.yValue(30))).toBeCloseTo(under, 6);
  wheel(el, 50, 30, 100000, { ctrlKey: true });
  await nextFrame();
  expect(internals.view().y).toEqual([0, 4]);
  expect(internals.real('y', internals.view().y[0]!)).toBe(1);

  const inside = windowed({ ...LOG_FRAME, y, view: { y: [20, 50] } });
  expect(yTicksOf(inside.el).length).toBeGreaterThan(1);
  const [a, b] = inside.internals.view().y;
  expect([10 ** a!, 10 ** b!].map(v => +v.toPrecision(12))).toEqual([20, 50]);
});

test('an update with an equal log axis prepares and paints nothing', () => {
  let prepares = 0;
  const mark: Mark = {
    type: 'counted',
    color: RED,
    options: {},
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare: () => (prepares++, { paint() {} }),
  };
  const { chart, whys } = windowed({ y: log({ label: 'Y' }), marks: [mark] });
  const paints = whys.length;
  chart.update({ y: log({ label: 'Y' }) });
  expect(prepares).toBe(1);
  expect(whys).toHaveLength(paints);
  chart.update({ y: log({ label: 'Y', base: 2 }) });
  expect(whys.length).toBeGreaterThan(paints);
});

test('nice log bounds enclose data tightly straddling a power, keep a span, and stop at a power that is the data', () => {
  for (const base of [10, 2, 3, Math.E]) {
    const y = log({ label: '', base });
    for (const [a, b] of [
      [9.999999999, 10.000000001],
      [base * (1 - 1e-15), base * (1 + 1e-15)],
    ]) {
      const [lo, hi] = y.col([a!, b!]);
      const r = y.scale!(y, () => [lo!, hi!]);
      expect(r.lo, `${base} ${a}`).toBeLessThanOrEqual(lo!);
      expect(r.hi, `${base} ${b}`).toBeGreaterThanOrEqual(hi!);
      expect(r.hi).toBeGreaterThan(r.lo);
    }
    const [lo, hi] = y.col([1, base ** 5]);
    expect(y.scale!(y, () => [lo!, hi!])).toMatchObject({ lo: 0, hi: 5 });
  }
});

test('a log axis with a base close to 1 spreads its ticks over a wide domain', () => {
  const y = log({ label: '', base: 1.001, domain: [1, 1e6] });
  const [lo, hi] = y.domain as [number, number];
  const ticks = y.scale!(y, () => [lo, hi], { length: 600, horizontal: true }).ticks;
  expect(ticks.length).toBeGreaterThan(1);
  expect(ticks[0]!.value).toBe(lo);
  expect(ticks.at(-1)!.value).toBeGreaterThan(lo + (hi - lo) * 0.75);
});

test('a log axis with a base close to 1 ends its ticks on a narrow window at a huge exponent', () => {
  const y = log({ label: '', base: 1 + Number.EPSILON, domain: [100, 100.000000000001] });
  const [lo, hi] = y.domain as [number, number];
  const ticks = y.scale!(y, () => [lo, hi], { length: 600, horizontal: true }).ticks;
  expect(ticks.length).toBeGreaterThan(0);
  expect(new Set(ticks.map(t => t.value)).size).toBe(ticks.length);
  for (const t of ticks) expect(t.value >= lo && t.value <= hi).toBe(true);
});

test('a window a gesture wrote on a log axis keeps its real values after a change of base', () => {
  const ten = log({ label: '', domain: [1, 1e6] });
  const { chart, internals } = windowed({ ...LOG_FRAME, y: ten });
  internals.propose({ y: [1, 2] });
  expect(internals.view().y).toEqual([1, 2]);
  chart.update({ y: log({ label: '', base: 2, domain: [1, 1e6] }) });
  const [a, b] = internals.view().y.map(v => internals.real('y', v));
  expect(a).toBeCloseTo(10, 9);
  expect(b).toBeCloseTo(100, 9);
});

test("a custom mark's sample on a linear axis shows its own value", () => {
  const mark: Mark = {
    type: 'custom',
    color: RED,
    label: 'c',
    options: {},
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare: () => ({ paint() {} }),
    sampleAtX: () => ({ value: 2, y1: 10, y2: 12 }),
  };
  const value = vi.fn<(y: number) => string>(() => '');
  hover(
    windowed({
      y: { domain: [0, 20], label: '' },
      marks: [mark],
      use: [tooltip({ mode: 'x', title: String, value })],
    }).el,
    50,
    50,
  );
  expect(value).toHaveBeenLastCalledWith(2, 'y', 'c');
});

test('a pointer given at creation shows its tooltip on a chart of fixed size, before any update', () => {
  const el = host();
  plot(el, { ...frame, marks: twoLines(), pointer: { x: 3 }, use: [xTip()] });
  expect((el.firstElementChild as HTMLElement).innerText).toContain('x=3');
  expect(crossOf(el).style.display).toBe('');
});

test.each([1, 2, 12])(
  "fit: 'window' counts a heatmap of %i cells by its bounds where it reaches into the x window",
  cells => {
    const heat = heatmap({ values: days(cells, i => i), columns: cells, x: [0, 10], y: [100, 200] });
    const dot = dots({ x: [3, 15], y: [150, 500], r: [3, 3], color: RED });
    const fitted = (x: [number, number], marks: Mark[]) =>
      windowed({ x: { domain: [0, 20], label: '' }, y: fitY, view: { x }, marks }).internals.view().y;
    expect(fitted([1, 5], [heat, dot])).toEqual([100, 200]);
    expect(fitted([1, 5], [heat])).toEqual([100, 200]);
    expect(fitted([12, 18], [heat, dot])).toEqual(fitted([12, 18], [dot]));
  },
);

test('a window in real values on a log axis of base below 1 is shown in either order, on x and y', () => {
  for (const k of ['x', 'y'] as const) {
    const auto = log({ label: '', base: 0.1 });
    const given = log({ label: '', base: 0.1, domain: [1, 100] });
    const ten = log({ label: '', domain: [1, 100] });
    const shown = (axis: typeof auto, view: [number, number]) => {
      const logged = axis.col([1, 100]);
      const marks = [
        line({ ...(k === 'x' ? { x: logged, y: [0, 1] } : { x: [0, 10], y: logged }), color: RED }),
      ];
      const { internals } = windowed({ [k]: axis, marks, view: { [k]: view } });
      return internals.view()[k].map(v => +v.toFixed(9));
    };
    expect(shown(auto, [10, 100]), k).toEqual([-2, -1]);
    expect(shown(auto, [100, 10]), k).toEqual([-2, -1]);
    expect(shown(given, [10, 100]), k).toEqual([-1, -2]);
    expect(shown(given, [100, 10]), k).toEqual([-1, -2]);
    expect(shown(ten, [10, 100]), k).toEqual([1, 2]);
    expect(shown(ten, [100, 10]), k).toEqual([0, 2]);
  }
  const onViewChange = vi.fn();
  const y = log({ label: '', base: 0.1 });
  const { chart, internals } = windowed({
    ...LOG_FRAME,
    y,
    marks: [line({ x: [0, 10], y: y.col([1, 100]), color: RED })],
    onViewChange,
  });
  internals.propose({ y: [-2, -1] });
  const reported = onViewChange.mock.lastCall![0].y as [number, number];
  expect(reported.map(v => +v.toPrecision(12))).toEqual([100, 10]);
  chart.update({ view: { y: [...reported] } });
  expect(internals.view().y.map(v => +v.toFixed(9))).toEqual([-2, -1]);
});

test.each([
  [0.1, [1, 100], ['1', '10', '100']],
  [0.5, [1, 1024], ['1', '2', '4', '8', '16', '32', '64', '128', '256', '512', '1024']],
  [10, [1000, 1], ['1', '10', '100', '1000']],
] as const)(
  'a log axis of base %s over %j, descending in log space, has one tick per power',
  (base, domain, labels) => {
    const y = log({ label: '', base, domain: [...domain] });
    const ticks = y.scale!(y, () => [0, 1]).ticks.map(t => t.label);
    expect(ticks.sort((a, b) => +a - +b)).toEqual(labels);
  },
);

test('a fitted window of a log axis of base below 1 has one tick per power', () => {
  const y = log({ label: '', base: 0.1, domain: [1, 10000] });
  const { el } = windowed({
    ...LOG_FRAME,
    height: 300,
    y,
    view: { y: [10, 1000] },
    marks: [line({ x: [0, 10], y: y.col([1, 10000]), color: RED })],
  });
  expect(
    yTicksOf(el)
      .map(t => t.label)
      .sort((a, b) => +a - +b),
  ).toEqual(['10', '100', '1000']);
});

test('a window of a log axis of base below 1 inside one power of the base still has ticks', () => {
  const y = log({ label: '', base: 0.1, domain: [5, 2] });
  expect(y.scale!(y, () => [0, 1]).ticks.map(t => t.label)).toContain('3');
});

test('a log x of base below 1 widens its right margin to fit the label at its right edge', () => {
  const el = host();
  let chart!: Internals;
  const x = log({ label: '', base: 0.1, domain: [1, 1000], format: v => `${v.toFixed(6)} kg` });
  plot(el, {
    ...frame,
    width: 400,
    height: 300,
    margin: undefined,
    x,
    marks: [],
    use: [c => ((chart = c), { destroy() {} })],
  });
  const last = '1000.000000 kg';
  expect(chart.xPx(-3) + measured(getComputedStyle(el).fontFamily, last) / 2).toBeLessThanOrEqual(400);
  const root = el.firstElementChild!.getBoundingClientRect();
  expect(textOf(el, last).getBoundingClientRect().right).toBeLessThanOrEqual(root.left + 400);
});

test('a log axis inside one power of the base spreads its ticks over the axis without overlap', () => {
  const y = log({ label: '', domain: [2, 90] });
  const { lo, hi, ticks } = y.scale!(y, () => [0, 1], { length: 100, horizontal: false });
  const at = ticks.map(t => ((t.value - lo) / (hi - lo)) * 100);
  expect(at[0]).toBeLessThanOrEqual(25);
  expect(at.at(-1)).toBeGreaterThanOrEqual(75);
  for (let i = 1; i < at.length; i++) expect(at[i]! - at[i - 1]!).toBeGreaterThanOrEqual(22);
});

test('a legend toggle after an update that dropped a mark still moves the restacked bars', () => {
  const layer = (label: string) => bar({ x: [0, 1], y: [1, 1], stack: 's', color: RED, label });
  const moves = (drop: boolean) => {
    const [a, b, c] = [layer('A'), layer('B'), dots({ x: [5], y: [0.5], r: [3], color: RED, label: 'C' })];
    const { chart, internals } = windowed({ y: { domain: [0, 3], label: '' }, marks: [a, b, c] });
    if (drop) chart.update({ marks: [a, b] });
    internals.hide(['A']);
    return internals.morph(0.5);
  };
  expect(moves(false)).toBe(true);
  expect(moves(true)).toBe(true);
});

test('a click on a polar or a blank frame calls onClick with the slice under it, and none in the margin', () => {
  for (const f of ['polar', 'blank'] as const) {
    const onClick = vi.fn();
    const slice = arcs({ values: [1], colors: [RED] });
    const { el } = windowed({
      frame: f,
      margin: { top: 10, right: 10, bottom: 10, left: 10 },
      marks: [slice],
      onClick,
    });
    click(el, 50, 50);
    click(el, 5, 50);
    expect(
      onClick.mock.calls.map(([hit]) => hit?.mark),
      f,
    ).toEqual([slice]);
  }
});

test.each(['down', 'right'] as const)(
  'a %s gradient on bars with values at or below zero on a log axis leaves gaps and draws the rest',
  toward => {
    const ax = log({ label: '', domain: [1, 100] });
    const [lows, highs] = [ax.col([0, 1, 0, 1]), ax.col([10, 0, -1, 10])];
    const [from, to] = [
      [0, 2, 4, 6],
      [1, 3, 5, 7],
    ];
    const upright = toward === 'down';
    const fill = gradient(RED, BLUE, toward);
    const marks = [
      bar(
        upright
          ? { x1: from, x2: to, y1: lows, y2: highs, fill, color: RED, label: 'a' }
          : { x1: lows, x2: highs, y1: from, y2: to, fill, color: RED, label: 'a' },
      ),
    ];
    const { el, internals } = windowed({
      dim: 0.3,
      ...(upright ? { y: ax } : { x: ax, y: { domain: [0, 10], label: '' } }),
      marks,
      selected: [{ id: 'a', rows: [0, 1, 2, 3] }],
    });
    const [drawn, gap] = upright
      ? [
          [65, 75],
          [5, 75],
        ]
      : [
          [25, 35],
          [25, 95],
        ];
    expect(pixel(el, drawn[0]!, drawn[1]!)[3]).toBe(255);
    expect(pixel(el, gap[0]!, gap[1]!)[3]).toBe(0);
    internals.focus(null, { mark: internals.marks()[0]!, row: 3 });
    expect(pixel(el, drawn[0]!, drawn[1]!)[3]).toBe(255);
  },
);

test('a step or a time unit too fine for the span gives way to the automatic ticks, and one just fine enough is kept', () => {
  const room = { length: 300, horizontal: true };
  const fine = scale([0, 989], [0, 1], room, { step: 1 });
  expect(fine.ticks).not.toEqual(scale([0, 989], [0, 1], room).ticks);
  expect(fine.ticks.at(-1)).toBeGreaterThan(800);
  for (const hi of [990, 5000])
    expect(scale([0, hi], [0, 1], room, { step: 1 }), String(hi)).toEqual(scale([0, hi], [0, 1], room));

  const lo = Date.UTC(2026, 0, 1);
  const ticks = (axis: ReturnType<typeof time>, s: number) =>
    axis.scale!(axis, () => [lo, lo + s], { length: 600, horizontal: true }).ticks;
  const auto = time({ label: '' });
  const seconds = time({ label: '', unit: 'second' });
  const kept = ticks(seconds, 989e3);
  expect(kept).not.toEqual(ticks(auto, 989e3));
  expect(kept.every(t => (t.value - lo) % 1e3 === 0)).toBe(true);
  expect(kept.at(-1)!.value - lo).toBeGreaterThanOrEqual(900e3);
  expect(ticks(seconds, 990e3)).toEqual(ticks(auto, 990e3));
  const fives = time({ label: '', unit: 'minute', every: 5 });
  expect(ticks(fives, 4950 * 6e4)).toEqual(ticks(auto, 4950 * 6e4));
  // @ts-expect-error every is read only with a unit
  time({ label: '', every: 3 });
});

test('a fixed time unit gives way at its 991st aligned tick, counting a step that does not divide its period', () => {
  const values = (axis: ReturnType<typeof time>, lo: number, hi: number) =>
    axis.scale!(axis, () => [lo, hi]).ticks.map(t => t.value);
  const auto = time({ label: '' });
  // Every 59 seconds ticks at :00 and :59 of each minute.
  const odd = time({ label: '', unit: 'second', every: 59 });
  const kept = values(odd, 0, 29699e3);
  expect(kept).toHaveLength(990);
  expect(kept.at(-1)).toBe(29699e3);
  for (const hi of [29700e3, 54e6]) expect(values(odd, 0, hi), String(hi)).toEqual(values(auto, 0, hi));
  const fives = time({ label: '', unit: 'month', every: 5 });
  const months = values(fives, 0, Date.UTC(2299, 10, 1));
  expect(months).toHaveLength(990);
  expect(months.at(-1)).toBe(Date.UTC(2299, 10, 1));
  const past = Date.UTC(2300, 0, 1);
  expect(values(fives, 0, past)).toEqual(values(auto, 0, past));
  // A step of 20 days ticks once a month, so the walk runs past 1000 steps to the end of the domain.
  const days = values(time({ label: '', unit: 'day', every: 20 }), 0, 19e3 * 864e5);
  expect(days.at(-1)).toBe(Date.UTC(2022, 0, 1));
});

test('a fixed step from a fractional timestamp ticks whole seconds on every clock', () => {
  for (const axis of [
    time({ label: '', unit: 'second' }),
    time({ label: '', utc: false, unit: 'second' }),
    time({ label: '', timeZone: 'America/New_York', unit: 'second' }),
    time({ label: '', timeZone: 'Asia/Kolkata', unit: 'second' }),
  ]) {
    const values = (lo: number, hi: number) => axis.scale!(axis, () => [lo, hi]).ticks.map(t => t.value);
    expect(values(0.5, 3000.5)).toEqual([1000, 2000, 3000]);
    expect(values(-2000.5, -0.5)).toEqual([-2000, -1000]);
    expect(values(-0.5, 2000.25)).toEqual([0, 1000, 2000]);
  }
});

test('time ticks stop at the ends of the Date range and none come from a domain wholly past them', () => {
  for (const axis of [
    time({ label: '', unit: 'second' }),
    time({ label: '', utc: false, unit: 'second' }),
    time({ label: '', timeZone: 'America/New_York', unit: 'second' }),
    time({ label: '', timeZone: 'Asia/Kolkata', unit: 'second' }),
    time({ label: '', unit: 'year' }),
  ]) {
    const ticks = (lo: number, hi: number) => axis.scale!(axis, () => [lo, hi]).ticks;
    const clock = calendar(axis.timeZone ?? axis.utc);
    for (const end of [8.64e15, -8.64e15]) {
      const name = `${clock.zone} ${axis.unit} ${end}`;
      const past = end + Math.sign(end) * 2000;
      const shown = ticks(Math.min(end, past), Math.max(end, past));
      // A clock whose wall time at an end lies past the Date range cannot read that end.
      const readable = axis.unit === 'second' && !Number.isNaN(clock.offset(end));
      expect(
        shown.map(t => t.value),
        name,
      ).toEqual(readable ? [end] : []);
      expect(
        shown.filter(t => t.label.includes('NaN')),
        name,
      ).toEqual([]);
    }
    expect(ticks(1e16, 1e16 + 5000)).toEqual([]);
    expect(ticks(-1e16 - 5000, -1e16)).toEqual([]);
  }
});

test('time() and log() pass fit on to the axis, so a time x holds still and a log y fits the window', () => {
  const series = (label: string, to: number) => line({ x: [0, to], y: [0.5, 0.5], color: RED, label });
  for (const fit of ['all', undefined] as const) {
    const { internals } = windowed({
      x: time({ label: '', fit }),
      marks: [series('A', 10), series('B', 20)],
      hidden: ['B'],
    });
    expect(internals.view().x, String(fit)).toEqual(fit ? [0, 20] : [0, 10]);
  }
  for (const fit of ['window', undefined] as const) {
    const y = log({ label: '', domain: 'data', fit });
    const { internals } = windowed({
      x: { domain: [0, 20], label: '' },
      y,
      view: { x: [0, 5] },
      marks: [line({ x: [0, 10, 20], y: y.col([1, 10, 100]), color: RED })],
    });
    const [a, b] = internals.view().y;
    expect(a, String(fit)).toBeCloseTo(0, 9);
    expect(b, String(fit)).toBeCloseTo(fit ? 0.5 : 2, 9);
  }
});

test('log().col() types a readonly or Col-typed array by what it may return', () => {
  const y = log({ label: '' });
  const fixed: readonly number[] = [1, 10];
  const held: Col = [1, 10];
  expectTypeOf(y.col(fixed)).toEqualTypeOf<number[]>();
  expectTypeOf(y.col(new Float64Array(2))).toEqualTypeOf<Float64Array>();
  expectTypeOf(y.col(held)).toEqualTypeOf<number[] | Float64Array>();
  expect(y.col(fixed)).toEqual([0, 1]);
  expect(Array.isArray(y.col(held))).toBe(true);
  expect(y.col({ length: 1, 0: 100 })).toBeInstanceOf(Float64Array);
});

// A rising candle at x 3 and a falling one at x 7, each 20 px wide: bodies from 40 to 80 and from 30 to 70 px down,
// wicks from 20 to 90 and from 10 to 80.
const candles = (rows: (...first: number[]) => Col = (...first) => first) =>
  candlestick({
    x: rows(3, 7),
    open: rows(0.2, 0.7),
    high: rows(0.8, 0.9),
    low: rows(0.1, 0.2),
    close: rows(0.6, 0.3),
    width: 2,
    color: BLUE,
    up: GREEN,
    down: RED,
  });
const GREEN_PIXEL = [0, 255, 0, 255];

test('a candle is a body from open to close on a wick from low to high, in the rising or the falling colour', () => {
  const el = host();
  plot(el, { ...frame, marks: [candles()] });
  expect(pixel(el, 25, 60)).toEqual(GREEN_PIXEL);
  expect(pixel(el, 30, 25)).toEqual(GREEN_PIXEL);
  expect(pixel(el, 30, 85)).toEqual(GREEN_PIXEL);
  expect(pixel(el, 25, 25)[3]).toBe(0);
  expect(pixel(el, 30, 95)[3]).toBe(0);
  expect(pixel(el, 65, 50)).toEqual(RED_PIXEL);
  expect(pixel(el, 70, 15)).toEqual(RED_PIXEL);
  expect(pixel(el, 65, 75)[3]).toBe(0);

  const dimmed = host();
  plot(dimmed, {
    ...frame,
    dim: 0.2,
    marks: [candles()],
    use: [tooltip({ mode: 'nearest', text: () => 'tip' })],
  });
  hover(dimmed, 30, 25);
  expect(pixel(dimmed, 25, 60)).toEqual(GREEN_PIXEL);
  // Off the grid line at 0.5, which lies under a dimmed candle.
  expect(pixel(dimmed, 65, 45)[3]).toBe(51);
});

test('a click anywhere on a candle, its wick or the space beside the wick names its row and colour, and the axis makes room for whole candles', () => {
  const el = host();
  const onClick = vi.fn();
  let chart!: Internals;
  plot(el, { ...frame, marks: [candles()], onClick, use: [c => ((chart = c), { destroy() {} })] });
  click(el, 30, 25);
  click(el, 72, 15);
  click(el, 65, 50);
  click(el, 50, 50);
  click(el, 85, 15);
  click(el, 82, 50);
  click(el, 84, 50);
  expect(onClick.mock.calls.map(([hit]) => hit && [hit.row, hit.color, hit.y])).toEqual([
    [0, GREEN, 0.6],
    [1, RED, 0.3],
    [1, RED, 0.3],
    null,
    null,
    [1, RED, 0.3],
    null,
  ]);

  const fitted = host();
  plot(fitted, {
    ...frame,
    x: { domain: 'data', label: '' },
    marks: [candles()],
    use: [c => ((chart = c), { destroy() {} })],
  });
  expect(chart.xPx(2)).toBeCloseTo(0);
  expect(chart.xPx(8)).toBeCloseTo(100);
});

test('10,000 candles are drawn by WebGL as on the canvas, and the one pointed at stands out', () => {
  const el = host();
  plot(el, {
    ...frame,
    dim: 0.2,
    marks: [candles(padded)],
    use: [tooltip({ mode: 'nearest', text: () => 'tip' })],
  });
  expect(pixel(el, 25, 60, 1)).toEqual(GREEN_PIXEL);
  expect(pixel(el, 30, 25, 1)).toEqual(GREEN_PIXEL);
  expect(pixel(el, 25, 25, 1)[3]).toBe(0);
  expect(pixel(el, 65, 50, 1)).toEqual(RED_PIXEL);
  expect(pixel(el, 70, 15, 1)).toEqual(RED_PIXEL);
  expect(pixel(el, 65, 75, 1)[3]).toBe(0);
  hover(el, 30, 25);
  expect(pixel(el, 25, 60, 1)).toEqual(GREEN_PIXEL);
  expect(pixel(el, 65, 50, 1)[3]).toBeLessThan(100);
});

test('a candle with a number missing draws nothing and answers no pointer', () => {
  const el = host();
  const onClick = vi.fn();
  plot(el, {
    ...frame,
    marks: [
      candlestick({
        x: [3, 7],
        open: [0.2, 0.7],
        high: [NaN, 0.9],
        low: [0.1, 0.2],
        close: [0.6, 0.3],
        width: 2,
        color: RED,
      }),
    ],
    onClick,
  });
  expect(pixel(el, 25, 60)[3]).toBe(0);
  expect(pixel(el, 65, 50)).toEqual(RED_PIXEL);
  click(el, 25, 60);
  expect(onClick.mock.calls[0]![0]).toBeNull();
});

const BLUE_PIXEL = [0, 0, 255, 255];
const second = (y: number[], more: object = {}) =>
  line({ x: [0, 10], y, curve: 'step', color: BLUE, width: 4, label: 'second', yAxis: 'y2', ...more });
const y2 = { domain: [0, 100], label: '' } satisfies Axis;

test('a mark given yAxis y2 is drawn against the second axis, and on y while the chart has none', () => {
  const el = host();
  const chart = plot(el, { ...frame, marks: [flat(0.5), second([0.25, 0.25])] });
  expect(pixel(el, 50, 75)).toEqual(BLUE_PIXEL);
  expect(pixel(el, 50, 50)).toEqual(RED_PIXEL);
  chart.update({ y2: { domain: [0, 0.3125], label: '' } });
  expect(pixel(el, 50, 20)).toEqual(BLUE_PIXEL);
  expect(pixel(el, 50, 75)[3]).toBe(0);
  expect(pixel(el, 50, 50)).toEqual(RED_PIXEL);
  chart.update({ y2: undefined });
  expect(pixel(el, 50, 75)).toEqual(BLUE_PIXEL);
});

test('each y axis takes its extent from its own marks, and the second has its ticks and label on the right', () => {
  const { el, internals, chart } = windowed({
    width: 300,
    height: 200,
    margin: {},
    y: { domain: 'data', label: '' },
    y2: { domain: 'data', label: 'Right' },
    marks: [line({ x: [0, 10], y: [0.2, 0.8], color: RED }), second([200, 800], { curve: 'linear' })],
  });
  expect(internals.domain()).toEqual({ x: [0, 10], y: [0.2, 0.8], y2: [200, 800] });
  const right = 300 - internals.margin().right;
  expect(internals.margin().right).toBe(14 + 3 * 7 + 20);
  const box = el.getBoundingClientRect();
  const found = texts(el).filter(t => ['400', 'Right'].includes(t.text));
  expect(found.map(t => t.text).sort()).toEqual(['400', 'Right']);
  for (const t of found) expect(t.box.left - box.left).toBeGreaterThanOrEqual(right);
  expect(internals.yPx(400, 'y2')).toBeCloseTo(internals.yPx(0.4));
  const tick = found.find(t => t.text === '400')!.box;
  expect(tick.top + tick.height / 2 - box.top).toBeCloseTo(internals.yPx(400, 'y2'), 0);
  chart.update({ hidden: ['second'] });
  expect(internals.domain()).toEqual({ x: [0, 10], y: [0.2, 0.8], y2: [200, 800] });
});

test('a y window takes y2 through the same pixels, both are reported, and y2 may be given a window of its own', () => {
  const onViewChange = vi.fn();
  const { internals, chart } = windowed({ y2, marks: [flat(0.5), second([25, 25])], onViewChange });
  expect(internals.propose({ y: [0.25, 0.75] })).toBe(true);
  expect(internals.view()).toEqual({ x: [0, 10], y: [0.25, 0.75], y2: [25, 75] });
  expect(onViewChange).toHaveBeenLastCalledWith({ x: [0, 10], y: [0.25, 0.75], y2: [25, 75] });
  internals.propose({ y: [0.5, 0.75] });
  expect(internals.view().y2).toEqual([50, 75]);
  internals.propose({ y: undefined });
  expect(internals.view()).toEqual({ x: [0, 10], y: [0, 1], y2: [0, 100] });
  chart.update({ view: { y2: [10, 20] } });
  expect(internals.view()).toEqual({ x: [0, 10], y: [0, 1], y2: [10, 20] });
  expect(onViewChange).toHaveBeenCalledTimes(3);
  internals.propose({ x: [2, 6], y: [0, 1] });
  expect(internals.view()).toEqual({ x: [2, 6], y: [0, 1], y2: [10, 20] });
  internals.propose({ y: [0.25, 0.75] });
  expect(internals.view().y2).toEqual([12.5, 17.5]);
});

test('with fit window each y axis fits its own marks inside the x window, and neither is reported as a window', () => {
  const onViewChange = vi.fn();
  const { internals } = windowed({
    onViewChange,
    y: { domain: 'data', label: '', fit: 'window' },
    y2: { domain: 'data', label: '', fit: 'window' },
    view: { x: [0, 5] },
    marks: [line({ x: [0, 10], y: [0.2, 0.8], color: RED }), second([0, 100], { curve: 'linear' })],
  });
  expect(internals.view().y).toEqual([0.2, 0.5]);
  expect(internals.view().y2).toEqual([0, 50]);
  internals.propose({ x: [0, 2.5] });
  expect(internals.view().y2).toEqual([0, 25]);
  expect(onViewChange).toHaveBeenLastCalledWith({ x: [0, 2.5] });
});

const aligned = { domain: 'nice', label: '', align: 'zero' } satisfies Options['y2'];
const zeroes = (internals: Internals): [number, number] => [internals.yPx(0), internals.yPx(0, 'y2')];
const level = (y: number[]) => line({ x: [0, 10], y, curve: 'linear', color: RED });
const nice = { domain: 'nice', label: '' } satisfies Axis;

test('align zero widens y2 alone so that zero is at the same height on both axes', () => {
  const mixed = windowed({
    y: nice,
    y2: aligned,
    marks: [level([-2, 8]), second([-10, 100], { curve: 'linear' })],
  });
  expect(mixed.internals.domain().y).toEqual([-2, 8]);
  const [lo, hi] = mixed.internals.domain().y2!;
  expect([lo, hi]).toEqual([expect.closeTo(-25), 100]);
  const [a, b] = zeroes(mixed.internals);
  expect(b).toBeCloseTo(a);
  expect(a).toBeCloseTo(80);

  const positive = windowed({
    y: nice,
    y2: aligned,
    marks: [level([2, 8]), second([10, 100], { curve: 'linear' })],
  });
  expect(positive.internals.domain()).toEqual({ x: [0, 10], y: [0, 8], y2: [0, 100] });
  const negative = windowed({
    y: nice,
    y2: aligned,
    marks: [level([-8, -2]), second([-100, -10], { curve: 'linear' })],
  });
  expect(negative.internals.domain()).toEqual({ x: [0, 10], y: [-8, 0], y2: [-100, 0] });
});

test('align zero widens y too when its zero is on an edge y2 cannot reach, so no data is cut', () => {
  const domains = (y: number[], y2: number[]) => {
    const { internals } = windowed({
      y: nice,
      y2: aligned,
      marks: [level(y), second(y2, { curve: 'linear' })],
    });
    const [a, b] = zeroes(internals);
    expect(b).toBeCloseTo(a);
    return internals.domain();
  };
  expect(domains([0, 10], [-1, 1])).toMatchObject({ y: [-10, 10], y2: [-1, 1] });
  expect(domains([-10, 0], [-1, 1])).toMatchObject({ y: [-10, 10], y2: [-1, 1] });
  expect(domains([-10, -2], [2, 10])).toMatchObject({ y: [-10, 10], y2: [-10, 10] });
  expect(domains([2, 10], [-10, -2])).toMatchObject({ y: [-10, 10], y2: [-10, 10] });
  expect(domains([0, 10], [-1, 3])).toMatchObject({ y: [expect.closeTo(-10 / 3), 10], y2: [-1, 3] });
});

test('align zero is skipped when it would move a fixed end, or while y or y2 has a window of its own', () => {
  const marks = [level([-2, 8]), second([-10, 100], { curve: 'linear' })];
  const of = (y2: Axis['domain'], more: Partial<Options> = {}) =>
    windowed({ y: nice, y2: { ...aligned, domain: y2 }, marks, ...more }).internals;
  expect(of([-5, 100]).domain()).toEqual({ x: [0, 10], y: [-2, 8], y2: [-5, 100] });
  expect(of([5, 100]).domain()).toEqual({ x: [0, 10], y: [-2, 8], y2: [5, 100] });
  expect(of([-5, 'nice']).domain()).toEqual({ x: [0, 10], y: [-2, 8], y2: [-5, 100] });
  const open = of(['nice', 100]).domain().y2!;
  expect(open[0]).toBeCloseTo(-25);
  const fixedY = windowed({ y: { domain: [-2, 8], label: '' }, y2: aligned, marks }).internals;
  expect(fixedY.domain().y2![0]).toBeCloseTo(-25);

  const plainY2 = of('nice', { y2: nice }).view().y2;
  const alignedY2 = of('nice').domain().y2!;
  for (const view of [{ y: [0, 4] }, { y2: [0, 50] }, { y: [0, 4], y2: alignedY2 }] as Options['view'][]) {
    const internals = of('nice', { view });
    const [a, b] = zeroes(internals);
    expect(Math.abs(a - b)).toBeGreaterThan(1);
    expect(internals.view()).toEqual({ x: [0, 10], y: view!.y ?? [-2, 8], y2: view!.y2 ?? plainY2 });
    expect(internals.fit({})).toEqual(internals.view());
  }
  const mixed = {
    marks: [
      line({ x: [0, 5, 10], y: [8, -2, 2], curve: 'linear', color: RED }),
      second([100, -10, 50], { x: [0, 5, 10], curve: 'linear' }),
    ],
  };
  const { y: equalY, y2: equalY2 } = of('nice', mixed).domain();
  const states = (k: 'y' | 'y2', equal: [number, number]) =>
    [
      { name: 'window', view: { [k]: k === 'y' ? [0, 4] : [0, 50] } },
      { name: 'equal', view: { [k]: equal } },
      { name: 'fitted', axis: { [k]: { ...(k === 'y' ? nice : aligned), fit: 'window' } } },
      { name: 'whole' },
    ] as { name: string; view?: Options['view']; axis?: Partial<Options> }[];
  for (const x of [undefined, [5, 10] as [number, number]])
    for (const sy of states('y', equalY))
      for (const sy2 of states('y2', equalY2!)) {
        const view = { ...(x && { x }), ...sy.view, ...sy2.view };
        const internals = of('nice', { ...mixed, ...sy.axis, ...sy2.axis, view });
        const shown = internals.view();
        const at = `x ${x ? 'window' : 'whole'}, y ${sy.name}, y2 ${sy2.name}`;
        if (view.y) expect(shown.y, at).toEqual(view.y);
        if (view.y2) expect(shown.y2, at).toEqual(view.y2);
        expect(internals.fit({ ...(x && { x }) }), at).toEqual(shown);
        if (sy.name !== 'window' && sy2.name !== 'window') {
          const [a, b] = zeroes(internals);
          expect(b, at).toBeCloseTo(a);
        }
      }
  const whole = of('nice');
  const predicted = whole.fit({ y: [0, 4], y2: undefined });
  whole.propose({ y: [0, 4], y2: undefined });
  expect(predicted).toEqual(whole.view());
  expect(whole.view().y2).toEqual(plainY2);
});

test('align zero keeps a window-fitted y or y2 aligned when the view onViewChange reported is fed back', () => {
  for (const k of ['y', 'y2'] as const)
    for (const echoWhole of [false, true]) {
      const at = `${k} fitted, other ${echoWhole ? 'given whole' : 'not given'}`;
      const onViewChange = vi.fn();
      const { chart, internals } = windowed({
        y: k === 'y' ? { ...nice, fit: 'window' } : nice,
        y2: k === 'y2' ? { ...aligned, fit: 'window' } : aligned,
        marks: [
          line({ x: [0, 5, 10], y: [8, -2, 2], curve: 'linear', color: RED }),
          second([100, -10, 50], { x: [0, 5, 10], curve: 'linear' }),
        ],
        onViewChange,
      });
      const other = k === 'y' ? 'y2' : 'y';
      internals.propose({ x: [5, 10], ...(echoWhole && { [other]: internals.domain()[other] }) });
      const shown = internals.view();
      expect(shown[other], at).toEqual(internals.domain()[other]);
      const [a, b] = zeroes(internals);
      expect(b, at).toBeCloseTo(a);
      const [reported] = onViewChange.mock.calls.at(-1)!;
      onViewChange.mockClear();
      chart.update({ view: reported });
      expect(internals.view(), at).toEqual(shown);
      expect(onViewChange, at).not.toHaveBeenCalled();
    }
});

test('align zero holds on a reversed y without moving its fixed ends', () => {
  const marks = [level([-2, 8]), second([-10, 100], { curve: 'linear' })];
  for (const domain of [
    [10, -10],
    [8, -2],
  ] as [number, number][]) {
    const { internals } = windowed({ y: { domain, label: '' }, y2: aligned, marks });
    const [a, b] = zeroes(internals);
    expect(b).toBeCloseTo(a);
    expect(internals.domain().y).toEqual(domain);
  }
});

test('align zero throws on a y or y2 that is not linear, naming the axis', () => {
  const marks = [level([1, 8]), second([1, 100], { curve: 'linear' })];
  const draw = (y: Axis, y2: Axis) => () =>
    plot(host(), { ...frame, y, y2: { ...y2, align: 'zero' }, marks });
  expect(draw(nice, log({ label: '' }))).toThrow(/^y2\.align 'zero' needs a linear y2,/);
  for (const y of [log({ label: '' }), time({ label: '' }), band({ label: '', categories: ['a', 'b'] })])
    expect(draw(y, nice)).toThrow(/^y2\.align 'zero' needs a linear y,/);
  expect(draw(nice, bare('nice'))).not.toThrow();
  const flatOf = (y2: Options['y2']) =>
    windowed({ y: nice, y2, marks: [level([-2, 8]), second([-10, 100], { curve: 'linear' })] });
  const { el, internals: flat } = flatOf({ ...bare('nice'), align: 'zero' });
  const [a, b] = zeroes(flat);
  expect(el.textContent).toBe(flatOf(bare('nice')).el.textContent);
  expect(b).toBeCloseTo(a);
  expect(flat.domain().y2![0]).toBeCloseTo(-25);
  const chart = plot(host(), { ...frame, y: nice, y2: aligned, marks });
  expect(() => chart.update({ y2: { ...log({ label: '' }), align: 'zero' } })).toThrow(/linear y2,/);
});

test('align zero holds after the marks change and while the x window moves', () => {
  const { internals, chart } = windowed({
    y: { ...nice, fit: 'window' },
    y2: { ...aligned, fit: 'window' },
    marks: [level([-2, 8]), second([-10, 100], { curve: 'linear' })],
  });
  const same = () => {
    const [a, b] = zeroes(internals);
    expect(b).toBeCloseTo(a);
  };
  same();
  chart.update({ marks: [level([-6, 4]), second([-10, 30], { curve: 'linear' })] });
  expect(internals.domain().y).toEqual([-6, 4]);
  same();
  internals.propose({ x: [5, 10] });
  expect(internals.view().y).toEqual([-1, 4]);
  same();
  internals.propose({ x: [6, 10] });
  same();
});

test('fit predicts the aligned spans shown while the x window moves, so a proposal that changes nothing is dropped', () => {
  for (const y2Fit of ['window', undefined] as const) {
    const onViewChange = vi.fn();
    const { internals } = windowed({
      y: { ...nice, fit: 'window' },
      y2: { ...aligned, fit: y2Fit },
      marks: [level([-6, 4]), second([-10, 30], { curve: 'linear' })],
      onViewChange,
    });
    internals.propose({ x: [5, 10] });
    expect(internals.fit({ x: [5, 10] }), y2Fit).toEqual(internals.view());
    expect(internals.fit({}), y2Fit).toEqual(internals.view());
    onViewChange.mockClear();
    expect(internals.propose({ x: [5, 10] }), y2Fit).toBe(false);
    expect(onViewChange).not.toHaveBeenCalled();
  }
});

test('a tooltip, a click and the pointer give a value on its mark’s own axis, and the values at the pointer on both', () => {
  const value = vi.fn((v: number) => String(v));
  const onClick = vi.fn();
  const onPointerChange = vi.fn();
  const { el, internals, chart } = windowed({
    y2,
    marks: [
      line({ x: [0, 10], y: [0.5, 0.5], color: RED, width: 4, label: 'first' }),
      second([25, 25]),
      dots({ x: [5], y: [25], r: [3], color: BLUE, label: 'dot', yAxis: 'y2' }),
    ],
    use: [tooltip({ mode: 'x', title: String, value })],
    onClick,
    onPointerChange,
  });
  hover(el, 50, 40);
  expect(value.mock.calls).toEqual([
    [0.5, 'y', 'first'],
    [25, 'y2', 'second'],
  ]);
  expect(onPointerChange).toHaveBeenLastCalledWith({ x: 5, y: 0.6, y2: 60 });
  click(el, 50, 75);
  const [hit, at] = onClick.mock.calls[0]!;
  expect([hit.mark.label, hit.y, at]).toEqual(['dot', 25, { x: 5, y: 0.25, y2: 25 }]);
  chart.update({ pointer: { x: 5, y2: 25 } });
  expect(internals.pointer()).toEqual({ x: 50, y: 75 });
});

test('bars or areas stacked under one name on the two y axes are two stacks, and dodged bars still share their slots', () => {
  const one = { domain: [0, 1], label: '' } satisfies Axis;
  const bars = host();
  plot(bars, {
    ...frame,
    y2: one,
    marks: [
      bar({ x: [5], y: [0.5], stack: 's', color: RED }),
      bar({ x: [5], y: [0.25], stack: 's', color: BLUE, yAxis: 'y2' }),
    ],
  });
  expect(pixel(bars, 50, 90)).toEqual(BLUE_PIXEL);
  expect(pixel(bars, 50, 60)).toEqual(RED_PIXEL);
  expect(pixel(bars, 50, 40)[3]).toBe(0);

  const areas = host();
  const level = (y: number, color: string, more: object = {}) =>
    area({ x: [0, 10], y: [y, y], stack: 's', color, alpha: 1, ...more });
  plot(areas, { ...frame, y2: one, marks: [level(0.5, RED), level(0.25, BLUE, { yAxis: 'y2' })] });
  expect(pixel(areas, 50, 90)).toEqual(BLUE_PIXEL);
  expect(pixel(areas, 50, 60)).toEqual(RED_PIXEL);
  expect(pixel(areas, 50, 40)[3]).toBe(0);

  const dodged = host();
  plot(dodged, {
    ...frame,
    y2: one,
    marks: [
      bar({ x: [5], y: [0.5], dodge: 'g', color: RED }),
      bar({ x: [5], y: [0.5], dodge: 'g', color: BLUE, yAxis: 'y2' }),
    ],
  });
  expect(pixel(dodged, 48, 90)).toEqual(RED_PIXEL);
  expect(pixel(dodged, 52, 90)).toEqual(BLUE_PIXEL);
});

test('a brush reports the second axis too, and a y rule may stand on it', () => {
  const onSelect = vi.fn();
  const { el } = windowed({
    y2,
    marks: [flat(0.5), rule({ y: 25, yAxis: 'y2', color: BLUE, width: 2 })],
    use: [brush({ axes: 'xy', onSelect })],
  });
  drag(el, [20, 20], [60, 60]);
  const range = onSelect.mock.calls[0]![0];
  expect(range.y.map((v: number) => +v.toFixed(6))).toEqual([0.4, 0.8]);
  expect(range.y2.map((v: number) => +v.toFixed(6))).toEqual([40, 80]);
  const [ruled] = rulesOf(el);
  expect(boxOf(el, ruled!).top + boxOf(el, ruled!).height / 2).toBeCloseTo(75, 0);
});

test('a second axis added or taken away by update() refits both axes to their own marks', () => {
  const { internals, chart } = windowed({
    y: { domain: 'data', label: '' },
    marks: [line({ x: [0, 10], y: [0.2, 0.8], color: RED }), second([200, 800], { curve: 'linear' })],
  });
  expect(internals.domain()).toEqual({ x: [0, 10], y: [0.2, 800] });
  chart.update({ y2: { domain: 'data', label: '' } });
  expect(internals.domain()).toEqual({ x: [0, 10], y: [0.2, 0.8], y2: [200, 800] });
  chart.update({ y2: undefined });
  expect(internals.domain()).toEqual({ x: [0, 10], y: [0.2, 800] });
});

test('beside a log y, a value on y2 stays as given in a tooltip, a click, the pointer, a window and a brush', () => {
  const y = log({ label: '', domain: [1, 10000] });
  const text = vi.fn(() => 'tip');
  const value = vi.fn(() => '');
  const onClick = vi.fn();
  const onPointerChange = vi.fn();
  const onViewChange = vi.fn();
  const onSelect = vi.fn();
  const marks = [
    dots({ x: [5], y: [25], r: [3], color: BLUE, label: 'dot', yAxis: 'y2' }),
    second([50, 50]),
    zone({ y1: 0, y2: 10, yAxis: 'y2', color: RED, alpha: 1 }),
  ];
  const options = { y, y2, marks, onClick, onPointerChange, onViewChange } satisfies Partial<Options>;
  const near = windowed({ ...options, use: [tooltip({ mode: 'nearest', text })] });
  expect(pixel(near.el, 20, 95)).toEqual(RED_PIXEL);
  expect(pixel(near.el, 20, 85)[3]).toBe(0);
  hover(near.el, 50, 75);
  expect(text).toHaveBeenCalledWith('dot', 5, 25, 0);
  const tip = tipRow(near.el, 'tip')!.getBoundingClientRect();
  const top = near.el.getBoundingClientRect().top;
  expect(Math.min(Math.abs(tip.top - top - 75), Math.abs(tip.bottom - top - 75))).toBeLessThan(20);
  expect(onPointerChange).toHaveBeenLastCalledWith({ x: 5, y: 10, y2: 25 });
  click(near.el, 50, 75);
  const [hit, at] = onClick.mock.calls[0]!;
  expect([hit.y, at.y2]).toEqual([25, 25]);
  near.chart.update({ pointer: { x: 5, y2: 25 } });
  expect(near.internals.pointer()).toEqual({ x: 50, y: 75 });
  near.internals.propose({ y: [1, 3] });
  expect(onViewChange).toHaveBeenLastCalledWith({ x: [0, 10], y: [10, 1000], y2: [25, 75] });

  hover(windowed({ ...options, use: [tooltip({ mode: 'x', title: String, value })] }).el, 50, 40);
  expect(value).toHaveBeenCalledWith(50, 'y2', 'second');

  const brushed = windowed({ ...options, use: [brush({ axes: 'xy', onSelect })] });
  drag(brushed.el, [20, 20], [60, 60]);
  expect(onSelect.mock.calls[0]![0].y2.map((v: number) => +v.toFixed(6))).toEqual([40, 80]);
});

test('dots stay on the canvas below 20,000 points and go to WebGL from there', () => {
  const [below, at] = [host(), host()];
  plot(below, { ...frame, marks: [pile(19_999)] });
  plot(at, { ...frame, marks: [pile(20_000)] });
  expect(below.querySelectorAll('canvas').length).toBe(1);
  expect(at.querySelectorAll('canvas').length).toBe(2);
});

const rounded = (v: object) =>
  JSON.parse(JSON.stringify(v, (_, n) => (typeof n === 'number' ? +n.toFixed(6) : n)));
// Two rising lines, one on each y axis, each axis fitted to the x window: [0.2, 0.5] and [0, 50] at the start.
const fittedPair = (more: Partial<Options> = {}) =>
  windowed({
    width: 200,
    y: { domain: 'data', label: '', fit: 'window' },
    y2: { domain: 'data', label: '', fit: 'window' },
    view: { x: [0, 5] },
    marks: [line({ x: [0, 10], y: [0.2, 0.8], color: RED }), second([0, 100], { curve: 'linear' })],
    use: [zoom({ axes: 'xy' })],
    ...more,
  });

test('a drag along both axes pans x alone until it leaves the level, so fitted y axes go on fitting, and then holds both', async () => {
  const onViewChange = vi.fn();
  const { el, internals } = fittedPair({ onViewChange });
  drag(el, [150, 50], [110, 57]);
  await nextFrame();
  expect(rounded(internals.view())).toEqual({ x: [1, 6], y: [0.26, 0.56], y2: [10, 60] });
  expect(rounded(onViewChange.mock.lastCall![0])).toEqual({ x: [1, 6] });

  drag(el, [150, 50], [150, 78]);
  await nextFrame();
  expect(rounded(internals.view())).toEqual({ x: [1, 6], y: [0.32, 0.62], y2: [20, 70] });
  expect(rounded(onViewChange.mock.lastCall![0])).toEqual({ x: [1, 6], y: [0.32, 0.62], y2: [20, 70] });

  drag(el, [150, 50], [110, 50]);
  await nextFrame();
  expect(rounded(internals.view())).toEqual({ x: [2, 7], y: [0.32, 0.62], y2: [20, 70] });
});

test('a drag that leaves the level on its way pans y from what was shown there, upwards as well, and stays lifted', async () => {
  const slanted = fittedPair();
  // Level at its midpoint, 12 px up at its end: y starts from the spans fitted to the x window of that moment.
  drag(slanted.el, [150, 50], [110, 38]);
  await nextFrame();
  expect(rounded(slanted.internals.view())).toEqual({ x: [1, 6], y: [0.218, 0.518], y2: [3, 53] });

  const back = fittedPair();
  press(back.el, 'pointerdown', 150, 50);
  press(back.el, 'pointermove', 150, 38);
  press(back.el, 'pointermove', 150, 46);
  release(back.el, 150, 46);
  await nextFrame();
  expect(rounded(back.internals.view())).toEqual({ x: [0, 5], y: [0.212, 0.512], y2: [2, 52] });
});

test('a lifted drag that cannot move an axis shown whole gives it no window', async () => {
  const { el, internals, chart } = windowed({
    y: { domain: 'data', label: '' },
    marks: [line({ x: [0, 10], y: [0.2, 0.8], color: RED })],
    use: [zoom({ axes: 'xy' })],
  });
  drag(el, [50, 50], [50, 80]);
  await nextFrame();
  chart.update({ marks: [line({ x: [0, 10], y: [0.2, 2], color: RED })] });
  expect(internals.view().y).toEqual([0.2, 2]);
});

test('a drag that pans y alone pans it from the first pixels', async () => {
  const { el, internals } = windowed({ view: { y: [0.25, 0.75] }, use: [zoom({ axes: 'y' })] });
  drag(el, [50, 50], [50, 56]);
  await nextFrame();
  expect(internals.view().y.map(v => +v.toFixed(6))).toEqual([0.28, 0.78]);
});

const LIME = [0, 255, 0, 255];
const MUTED = [...channels(light.muted), 255];
const varHost = (vars: Record<string, string> = { '--c': '#00ff00' }) => {
  const el = host();
  for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
  return el;
};
const thick = (color: string, label?: string) =>
  line({ x: [0, 10], y: [0.5, 0.5], curve: 'step', color, width: 10, label });
/** One bar over the middle fifth, and `n - 1` with no size at the left edge. */
const oneBar = (color: string, n: number) => {
  const only = (v: number) => Float64Array.from({ length: n }, (_, i) => (i ? 0 : v));
  return bar({ x1: only(4), x2: only(6), y1: only(0), y2: only(1), color });
};
const oneDot = (color: string, n: number) =>
  dots({
    x: Float64Array.from({ length: n }, (_, i) => (i ? 0 : 5)),
    y: new Float64Array(n).fill(0.5),
    r: new Float64Array(n).fill(6),
    color,
  });
const warnings = () => vi.spyOn(console, 'warn').mockImplementation(() => {});

test.each([
  ['a line', thick],
  ['a bar', (c: string) => oneBar(c, 1)],
  ['dots', (c: string) => oneDot(c, 1)],
])('%s draws a CSS variable colour on the canvas', (_, mark) => {
  const el = varHost();
  plot(el, { ...frame, marks: [mark('var(--c)')] });
  expect(pixel(el, 50, 50)).toEqual(LIME);
});

test.each([
  ['a bar', oneBar],
  ['dots', oneDot],
])('%s draws a CSS variable colour on WebGL, translucent ones too', (_, mark) => {
  const el = varHost();
  plot(el, { ...frame, marks: [mark('var(--c)', 20_000)] });
  expect(pixel(el, 50, 50, 1)).toEqual(LIME);

  const faint = varHost({ '--c': 'rgba(0, 0, 255, 0.5)' });
  plot(faint, { ...frame, marks: [mark('var(--c)', 20_000)] });
  const [r, g, b, a] = pixel(faint, 50, 50, 1);
  expect([r, g, b]).toEqual([0, 0, 255]);
  expect(Math.abs(a! - 128)).toBeLessThanOrEqual(1);
});

test('gradient stops, slices and ribbons draw CSS variable colours', () => {
  const blended = varHost();
  plot(blended, {
    ...frame,
    marks: [bar({ x1: [0], x2: [10], y1: [0], y2: [1], color: RED, fill: gradient('var(--c)', 'var(--c)') })],
  });
  expect(pixel(blended, 50, 50)).toEqual(LIME);

  const swept = varHost();
  plot(swept, { ...pie, marks: [arcs({ values: [1], colors: ['var(--c)'], sweep: 0.4 })] });
  const [r, g, b, a] = pixel(swept, 49, 5);
  expect([r, g, b]).toEqual([0, 255, 0]);
  expect(a).toBeGreaterThan(240);

  for (const blend of [false, true]) {
    const flowing = varHost();
    plot(flowing, {
      width: 100,
      height: 100,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
      frame: 'blank',
      marks: [
        sankey({ nodes: ['A', 'B'], source: [0], target: [1], value: [1], colors: ['var(--c)'], blend }),
      ],
    });
    expect(pixel(flowing, 5, 50)).toEqual(LIME);
    const ribbon = pixel(flowing, 50, 50);
    expect([ribbon[0], ribbon[2]]).toEqual([0, 0]);
    expect(ribbon[1]).toBeGreaterThan(250);
    expect(ribbon[3]).toBeGreaterThan(90);
  }
});

const shown = (color: string, mark: Mark, nth: number, at: [number, number], vars = {}, scheme = 'light') => {
  const el = varHost(vars);
  el.style.colorScheme = scheme;
  plot(el, { ...frame, ...(mark.type === 'sankey' && { frame: 'blank' as const }), marks: [mark] });
  return pixel(el, ...at, nth);
};
const sankeyOf = (color: string) =>
  sankey({ nodes: ['A', 'B'], source: [0], target: [1], value: [1], colors: [color], blend: true });
const wherever: [string, (c: string) => Mark, number, [number, number]][] = [
  ['a line', thick, 0, [50, 50]],
  ['WebGL bars', c => oneBar(c, 20_000), 1, [50, 50]],
  [
    'a gradient stop',
    c => bar({ x1: [4], x2: [6], y1: [0], y2: [1], color: '#888', fill: gradient(c, c) }),
    0,
    [50, 50],
  ],
  [
    "a bar's colour under a gradient",
    c => bar({ x1: [4], x2: [6], y1: [0], y2: [1], color: c, fill: gradient(1, 1) }),
    0,
    [50, 50],
  ],
  ['a sankey blend', sankeyOf, 0, [50, 50]],
];

test.each([
  ['a bare oklch()', 'oklch(0.8664 0.2948 142.5)', {}, 'light', '#00ff00'],
  ['oklch() behind a variable', 'var(--x)', { '--x': 'oklch(0.8664 0.2948 142.5)' }, 'light', '#00ff00'],
  ['a bare light-dark() under a light root', 'light-dark(#00ff00, #0000ff)', {}, 'light', '#00ff00'],
  ['a bare light-dark() under a dark root', 'light-dark(#00ff00, #0000ff)', {}, 'dark', '#0000ff'],
  ['a mixed-case Light-DARK() under a dark root', 'Light-DARK(#00ff00, #0000ff)', {}, 'dark', '#0000ff'],
  ['rgb() of bare channels', 'rgb(var(--x))', { '--x': '255 0 0' }, 'light', '#ff0000'],
  [
    'rgb() of bare channels and an opacity',
    'rgb(var(--x) / 0.5)',
    { '--x': '255 0 0' },
    'light',
    'rgba(255, 0, 0, 0.5)',
  ],
  ['hsl() of bare channels', 'hsl(var(--x))', { '--x': '120 100% 50%' }, 'light', '#00ff00'],
])(
  '%s draws as its hex on the canvas, on WebGL, in gradients and in a sankey blend',
  (_, color, vars, scheme, hex) => {
    const warn = warnings();
    const off = wherever.flatMap(([name, mark, nth, at]) => {
      const got = shown(color, mark(color), nth, at, vars, scheme);
      const want = shown(hex, mark(hex), nth, at);
      return want[3] && got.every((v, i) => Math.abs(v - want[i]!) <= 2) ? [] : [[name, got, want]];
    });
    expect(off).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  },
);

test("a custom mark's fill and stroke, and the theme's own colours, may be CSS variables", () => {
  const el = varHost({ '--c': '#00ff00', '--grid': '#0000ff', '--text': '#ff00ff' });
  const custom: Mark = {
    type: 'custom',
    color: 'var(--c)',
    options: {},
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare: ({ ctx, dpr }) => ({
      paint() {
        ctx.fillStyle = 'var(--c)';
        ctx.fillRect(0, 0, 10 * dpr, 10 * dpr);
        ctx.strokeStyle = 'var(--c)';
        ctx.lineWidth = 10 * dpr;
        ctx.strokeRect(30 * dpr, 30 * dpr, 40 * dpr, 40 * dpr);
      },
    }),
  };
  plot(el, {
    ...frame,
    y: {
      domain: [0, 1],
      label: '',
      scale: () => ({ lo: 0, hi: 1, ticks: [{ value: 0.2, label: 'fifth' }] }),
    },
    theme: { ...light, grid: 'var(--grid)', text: 'var(--text)' },
    marks: [custom],
  });
  expect(pixel(el, 5, 5)).toEqual(LIME);
  expect(pixel(el, 30, 50)).toEqual(LIME);
  expect(pixel(el, 90, 80)).toEqual([0, 0, 255, 255]);
  const tick = [...el.querySelectorAll('div')].find(d => d.textContent === 'fifth')!;
  expect(getComputedStyle(tick).color).toBe('rgb(255, 0, 255)');
});

test.each([
  ['var(--missing, #f00)', RED_PIXEL],
  ['var(--missing, currentColor)', [1, 2, 3, 255]],
  ['var(--black)', [0, 0, 0, 255]],
  ['var(--white)', [255, 255, 255, 255]],
  ['var(--clear)', [0, 0, 0, 0]],
])('%s has a value and draws it without a warning', (color, expected) => {
  const warn = warnings();
  const el = varHost({ '--black': '#000', '--white': '#fff', '--clear': 'transparent' });
  el.style.color = 'rgb(1, 2, 3)';
  plot(el, {
    ...frame,
    y: { ...frame.y, scale: () => ({ lo: 0, hi: 1, ticks: [] }) },
    marks: [thick(color)],
  });
  expect(pixel(el, 50, 50)).toEqual(expected);
  expect(warn).not.toHaveBeenCalled();
});

test.each([
  ['currentColor', 'var(--missing, currentColor)'],
  ['a property that does not inherit', 'var(--own)'],
  ['an escaped name of one', 'var(--own\\.b)'],
  ['a hex escape in its name', 'var(--o\\77 n)'],
  ['a hex escape for its dash', 'var(\\2d-own)'],
  ['one named in a fallback', 'var(--missing, var(--own))'],
  ['a color-scheme', 'var(--missing, light-dark(#f00, #0f0))'],
])("%s is the chart root's, whatever the page's rules give its children", (_, color) => {
  const style = document.createElement('style');
  style.textContent = `
    @property --own { syntax: '<color>'; inherits: false; initial-value: #f00; }
    @property --own\\.b { syntax: '<color>'; inherits: false; initial-value: #f00; }
    .rooted > div { color: #0f0; color-scheme: dark; --own: #0f0; --own\\.b: #0f0; }
    .rooted > div > div { color: #f00 !important; color-scheme: light; --own: #f00; --own\\.b: #f00; }
    .rooted * { flood-color: #f00 !important; lighting-color: #00f !important; }`;
  document.head.append(style);
  const el = host();
  el.className = 'rooted';
  plot(el, { ...frame, marks: [thick(color)] });
  style.remove();
  expect(pixel(el, 50, 50)).toEqual(LIME);
});

test.each(['var(--missing)', 'var(--word)', 'var(--channels)', 'var('])(
  '%s draws in muted and warns once, and the legend, tooltip, label and rule show the same colour',
  color => {
    const warn = warnings();
    const el = varHost({ '--word': 'banana', '--channels': '255 0 0' });
    const labelled: Mark = {
      type: 'labelled',
      color,
      options: {},
      points: 0,
      channels: { x: [], y: [] },
      places: [],
      prepare: ({ dpr }) => ({
        labels: [{ x: 100 * dpr, y: 60 * dpr, text: 'limit', color }],
        paint() {},
      }),
    };
    const chart = plot(el, {
      ...frame,
      width: 200,
      height: 200,
      marks: [thick(color, 'a'), rule({ x: 2, color }), labelled],
      use: [legend(), tooltip({ mode: 'x', title: () => 'tip', value: String })],
    });
    expect(pixel(el, 150, 112)).toEqual(MUTED);
    const swatch = el.querySelector<HTMLElement>('span > span')!;
    expect(getComputedStyle(swatch).backgroundColor).toBe(rgb(light.muted));
    hover(el, 100, 100);
    const shown = (text: string) =>
      getComputedStyle([...el.querySelectorAll('div')].findLast(d => d.textContent === text)!).color;
    expect(getComputedStyle(swatchOf(tipRow(el, 'a: 0.5'))!).backgroundColor).toBe(rgb(light.muted));
    expect(shown('limit')).toBe(rgb(light.muted));
    const upright = [...el.querySelectorAll('div')].find(d => d.style.borderLeftStyle === 'solid')!;
    expect(getComputedStyle(upright).borderLeftColor).toBe(rgb(light.muted));
    chart.update({ theme: { ...light } });
    chart.update({ marks: [thick(color, 'b')] });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toContain(color);
  },
);

test('a muted colour that has no value itself gives way to the light one', () => {
  warnings();
  const el = varHost();
  plot(el, { ...frame, theme: { ...light, muted: 'var(--missing)' }, marks: [thick('var(--gone)')] });
  expect(pixel(el, 50, 50)).toEqual(MUTED);
});

test('a chart made in a detached host draws a :root variable on the canvas and on WebGL', () => {
  document.documentElement.style.setProperty('--detached', '#00ff00');
  for (const [n, nth] of [
    [1, 0],
    [10_000, 1],
  ] as const) {
    const el = document.createElement('div');
    plot(el, { ...frame, marks: [oneBar('var(--detached)', n)] });
    expect(pixel(el, 50, 50, nth)).toEqual(LIME);
  }
  document.documentElement.style.removeProperty('--detached');
});

test.each([
  [1, 0],
  [10_000, 1],
])('a changed variable is seen once the theme is replaced, not before (%d bars)', (n, nth) => {
  const el = varHost();
  const marks = () => [oneBar('var(--c)', n)];
  const same = marks();
  const chart = plot(el, { ...frame, marks: same, use: [legend()], theme: light });
  el.style.setProperty('--c', '#0000ff');
  chart.update({ marks: same, theme: light });
  chart.update({ dim: 0.5 });
  expect(pixel(el, 50, 50, nth)).toEqual(LIME);
  chart.update({ theme: { ...light } });
  expect(pixel(el, 50, 50, nth)).toEqual([0, 0, 255, 255]);
});

test('a theme replaced by an equal one that resolves as before repaints and lets go of nothing', () => {
  const whys: string[] = [];
  const letGo = vi.fn();
  let prepared = 0;
  const el = varHost();
  const own = { ...light, grid: 'var(--c)' };
  const marks = () => [thick('var(--c)')];
  const counted: Mark = { ...anyhow({}), prepare: () => (prepared++, { paint() {} }) };
  const chart = plot(el, {
    ...frame,
    theme: own,
    marks: [counted],
    use: [c => (c.onPaint((draw, why) => (whys.push(why), draw())), { letGo, destroy() {} })],
  });
  chart.update({ theme: { ...own } });
  expect([whys, letGo.mock.calls.length, prepared]).toEqual([['data'], 0, 1]);
  chart.update({ theme: { ...own }, marks: marks() });
  expect(whys.splice(0)).toEqual(['data', 'data']);
  letGo.mockClear();
  el.style.setProperty('--c', '#0000ff');
  chart.update({ theme: { ...own }, marks: marks() });
  expect([whys.splice(0), letGo.mock.calls.length]).toEqual([['size'], 1]);
  own.grid = '#ff0000';
  chart.update({ theme: { ...own } });
  expect(whys.splice(0)).toEqual(['size']);
  own.muted = '#00ff00';
  chart.update({ theme: own });
  expect(whys.splice(0)).toEqual(['size']);
  own.muted = '#0000ff';
  chart.update({ theme: { ...own } });
  expect(whys).toEqual(['size']);
});

test('a theme written in place since the chart was made and passed as a new object restyles it', () => {
  const own = { ...light };
  const el = host();
  const chart = plot(el, { ...frame, theme: own, marks: [thick('var(--missing, #00ff00)')] });
  const axes = () => [...el.querySelectorAll('div')].some(d => d.style.color === 'rgb(255, 0, 0)');
  own.text = '#ff0000';
  chart.update({ theme: { ...own } });
  expect(axes()).toBe(true);
});

test('a theme replaced by an equal one alone hit tests nothing under a resting pointer and updates no feature', () => {
  const hit = vi.fn(() => ({ x: 5, y: 0.5, distance: 0, row: 0 }));
  const update = vi.fn();
  const { el, chart } = pointed({
    theme: { ...light },
    marks: [{ ...anyhow({}), label: 'A', prepare: () => ({ paint() {}, hit }) }],
    use: [tooltip({ mode: 'nearest', text: () => 'tip' }), () => ({ update, destroy() {} })],
  });
  hover(el, 60, 60);
  hit.mockClear();
  update.mockClear();
  chart.update({ theme: { ...light } });
  expect([hit.mock.calls.length, update.mock.calls.length]).toEqual([0, 0]);
  chart.update({ theme: { ...light, text: '#ff0000' } });
  expect(update).toHaveBeenCalledTimes(1);
});

test("a replaced theme restyles the legend's swatches in a variable's new colour", () => {
  const el = varHost();
  const chart = plot(el, { ...frame, marks: [thick('var(--c)', 'a')], use: [legend()] });
  const swatch = () => getComputedStyle(el.querySelector('span > span')!).backgroundColor;
  el.style.setProperty('--c', '#0000ff');
  chart.update({ dim: 0.5 });
  expect(swatch()).toBe('rgb(0, 255, 0)');
  chart.update({ theme: { ...light } });
  expect(swatch()).toBe('rgb(0, 0, 255)');
});

test('a missing variable throws nothing on the frames of an animation', async () => {
  warnings();
  const errors: unknown[] = [];
  const failed = (e: ErrorEvent) => (e.preventDefault(), errors.push(e.error));
  addEventListener('error', failed);
  const el = varHost();
  const flow = (value: number) =>
    sankey({
      nodes: ['A', 'B', 'C'],
      source: [0, 0],
      target: [1, 2],
      value: [value, 1],
      colors: ['var(--missing)'],
      blend: true,
      text: false,
    });
  const options = { width: 100, height: 100, frame: 'blank', margin: pie.margin } as const;
  const chart = plot(el, { ...options, marks: [flow(1)], use: [animate({ duration: 20 })] });
  await new Promise(done => setTimeout(done, 60));
  chart.update({ marks: [flow(2)] });
  await new Promise(done => setTimeout(done, 60));
  removeEventListener('error', failed);
  expect(errors).toEqual([]);
  expect(pixel(el, 5, 50)).toEqual(MUTED);
});

const laidOut = (options: Partial<Options> = {}) => {
  const onLayout = vi.fn<(layout: Layout) => void>();
  const made = windowed({ onLayout, ...options });
  const layout = () => onLayout.mock.calls.at(-1)![0];
  return { ...made, onLayout, layout };
};

test('onLayout fires once after the first paint, with the size, margin, domains and ticks, and px where the labels are', () => {
  const el = host();
  const painted: number[][] = [];
  const onLayout = vi.fn<(layout: Layout) => void>(() => void painted.push(pixel(el, 150, 41)));
  plot(el, {
    ...frame,
    width: 300,
    margin: { left: 40, bottom: 30 },
    y: { domain: [0, 1], label: '', format: v => `y ${v}` },
    y2: { domain: [0, 100], label: 'Right' },
    marks: [flat(0.5)],
    onLayout,
  });
  expect(onLayout).toHaveBeenCalledTimes(1);
  expect(painted).toEqual([RED_PIXEL]);
  const layout = onLayout.mock.calls[0]![0];
  expect(layout).toMatchObject({
    width: 300,
    height: 100,
    frame: 'axes',
    margin: { top: 12, left: 40, bottom: 30 },
    x: { domain: [0, 10] },
    y: { domain: [0, 1] },
    y2: { domain: [0, 100] },
  });
  expect(layout.x!.ticks).toContainEqual({ value: 4, label: '4' });
  const box = el.getBoundingClientRect();
  const label = (text: string) => texts(el).find(t => t.text === text)!.box;
  const x = label('4');
  expect(x.left + x.width / 2 - box.left).toBeCloseTo(layout.xPx!(4), 1);
  const y = label(layout.y!.ticks[0]!.label);
  expect(y.top + y.height / 2 - box.top).toBeCloseTo(layout.yPx!(layout.y!.ticks[0]!.value), 1);
  const right = label('100');
  expect(right.top + right.height / 2 - box.top).toBeCloseTo(layout.yPx!(100, 'y2'), 1);
});

test('the conversions of a layout go there and back on linear, log, time and band axes and on y2', () => {
  const day = Date.UTC(2026, 0, 1);
  const cases: [Axis, number][] = [
    [{ domain: [0, 10], label: '' }, 3],
    [log({ label: '', domain: [1, 1000] }), 20],
    [time({ label: '', domain: [day, day + 864e5 * 10] }), day + 864e5 * 4],
    [band({ label: '', categories: ['a', 'b', 'c'] }), 1],
  ];
  for (const [axis, v] of cases) {
    const { layout } = laidOut({ x: axis, y: axis, y2: axis });
    const { xPx, yPx, xValue, yValue } = layout();
    const near = (got: number) => expect(got / v).toBeCloseTo(1, 9);
    near(xValue!(xPx!(v)));
    near(yValue!(yPx!(v)));
    near(yValue!(yPx!(v, 'y2'), 'y2'));
  }
  const { layout } = laidOut({
    height: 300,
    y: log({ label: '', domain: [1, 1000] }),
    y2: { domain: [0, 100], label: '' },
  });
  const { y, yPx, yValue } = layout();
  expect(y!.domain).toEqual([1, 1000]);
  expect(y!.ticks.map(t => String(+t.value.toPrecision(12)))).toEqual(y!.ticks.map(t => t.label));
  expect(yPx!(10)).toBeCloseTo(200);
  expect(yPx!(10, 'y2')).toBeCloseTo(270);
  expect(yValue!(270, 'y2')).toBeCloseTo(10);
});

test('onLayout fires once per update that changes the geometry, and for a feature moving the window', () => {
  const { chart, internals, onLayout, layout } = laidOut({ margin: {}, marks: [flat(0.5)] });
  const wide = { domain: [0, 1], label: '', format: (v: number) => `a wider ${v}` } satisfies Axis;
  const before = layout().margin.left;
  for (const partial of [
    { width: 200 },
    { y: wide },
    { view: { x: [2, 6] } },
    { x: { domain: [0, 10], label: 'Title' } },
    { y2: { domain: [0, 100], label: '' } },
  ] as Partial<Options>[]) {
    onLayout.mockClear();
    chart.update(partial);
    expect(onLayout, JSON.stringify(partial)).toHaveBeenCalledTimes(1);
  }
  expect(layout().margin.left).toBeGreaterThan(before);
  expect(layout().x!.domain).toEqual([2, 6]);
  onLayout.mockClear();
  internals.propose({ x: [3, 5] });
  expect(onLayout).toHaveBeenCalledTimes(1);
  expect(layout().x!.domain).toEqual([3, 5]);
});

test('onLayout does not fire for what leaves the geometry alone, and fires when set where there was none', () => {
  const { chart, internals, onLayout } = laidOut({ marks: [flat(0.5)] });
  onLayout.mockClear();
  const other = vi.fn();
  chart.update({ marks: [flat(0.25)] });
  chart.update({ dim: 0.5 });
  internals.focus('A');
  chart.update({ pointer: { x: 3 } });
  chart.update({ theme: { ...light, grid: '#ff0000' } });
  chart.update({ onLayout: other });
  expect(onLayout).not.toHaveBeenCalled();
  expect(other).not.toHaveBeenCalled();
  chart.update({ width: 200 });
  expect(onLayout).not.toHaveBeenCalled();
  expect(other).toHaveBeenCalledTimes(1);
  chart.update({ onLayout: undefined });
  chart.update({ onLayout });
  expect(onLayout).toHaveBeenCalledTimes(1);
  expect(onLayout.mock.calls[0]![0].width).toBe(200);
});

test('an update of onLayout alone lets nothing go', () => {
  const letGo = vi.fn();
  const { chart } = laidOut({ use: [() => ({ letGo, destroy() {} })] });
  chart.update({ onLayout: vi.fn() });
  expect(letGo).not.toHaveBeenCalled();
});

test('an earlier layout converts by its own geometry and its own rule', () => {
  const { chart, layout } = laidOut({ y: { domain: [0, 1000], label: '' } });
  const first = layout();
  const [x, y] = [first.xPx!(5), first.yPx!(500)];
  chart.update({ width: 200, height: 200 });
  expect([first.width, first.xPx!(5), first.yPx!(500)]).toEqual([100, x, y]);
  expect([layout().xPx!(5), layout().yPx!(500)]).toEqual([100, 100]);
  const linear = layout();
  chart.update({ y: log({ label: '', domain: [10, 1000] }) });
  expect(linear.yPx!(500)).toBe(100);
  expect(linear.yValue!(100)).toBe(500);
  const ten = layout();
  expect(ten.yPx!(100)).toBeCloseTo(100);
  chart.update({ y: { domain: [0, 1000], label: '' } });
  expect(ten.yPx!(100)).toBeCloseTo(100);
  expect(ten.yValue!(100)).toBeCloseTo(100);
});

test('onLayout reports another frame, and another rule of an axis whose ticks and bounds stay', () => {
  const round = laidOut({ frame: 'polar', marks: [] });
  round.onLayout.mockClear();
  round.chart.update({ frame: 'blank' });
  expect(round.layout().frame).toBe('blank');

  const rule = (k: number): Axis => ({
    domain: [0, 10],
    label: '',
    to: v => v / k,
    from: v => v * k,
    scale: plain,
  });
  const plain = () => ({ lo: 0, hi: 10, ticks: [{ value: 0, label: 'zero' }] });
  const custom = laidOut({ x: rule(1) });
  custom.onLayout.mockClear();
  custom.chart.update({ x: rule(2) });
  expect(custom.onLayout).toHaveBeenCalledTimes(1);
  expect(custom.layout().xPx!(10)).toBe(50);

  const blind = (base: number) => ({ ...log({ label: '', base, format: () => '' }), scale: plain });
  const based = laidOut({ x: blind(10) });
  based.onLayout.mockClear();
  based.chart.update({ x: blind(2) });
  expect(based.onLayout).toHaveBeenCalledTimes(1);
  expect(based.layout().xValue!(100)).toBe(1024);
});

test('onLayout reports a changed parameter of a conversion that leaves the bounds and ticks where they are', () => {
  const fixed = {
    domain: [0, 1] as [number, number],
    label: '',
    to: (v: number, a: Axis) => v ** (a as Axis & { exp: number }).exp,
    from: (v: number, a: Axis) => v ** (1 / (a as Axis & { exp: number }).exp),
    scale: () => ({ lo: 0, hi: 1, ticks: [0, 1].map(value => ({ value, label: String(value) })) }),
  };
  const power = (exp: number) => ({ ...fixed, exp });
  const { chart, onLayout, layout } = laidOut({ x: power(0.5) });
  onLayout.mockClear();
  chart.update({ x: power(0.5) });
  expect(onLayout).not.toHaveBeenCalled();
  chart.update({ x: power(0.25) });
  expect(onLayout).toHaveBeenCalledTimes(1);
  expect(layout().xPx!(0.0625)).toBeCloseTo(50);
});

test('a conversion may read the standard fields of its axis, and fresh but equal ones report nothing', () => {
  const ends = { lo: 0, hi: 1, ticks: [0, 1].map(value => ({ value, label: String(value) })) };
  const to = (v: number, a: Axis) => v ** a.step!;
  const from = (v: number, a: Axis) => v ** (1 / a.step!);
  const power = (step: number): Axis => ({
    domain: [0, 1],
    label: '',
    step,
    to,
    from,
    scale: () => ends,
    format: v => String(v),
  });
  const { chart, onLayout, layout } = laidOut({ x: power(1) });
  onLayout.mockClear();
  chart.update({ x: power(1) });
  expect(onLayout).not.toHaveBeenCalled();
  chart.update({ x: power(2) });
  expect(onLayout).toHaveBeenCalledTimes(1);
  expect(layout().xPx!(0.5)).toBeCloseTo(25);
});

test('onLayout reports nothing for a converted axis given anew with its properties in another order', () => {
  const axis: Axis = { domain: [0, 10], label: '', to: v => v / 2, from: v => v * 2 };
  const { chart, onLayout } = laidOut({ x: axis });
  onLayout.mockClear();
  chart.update({ x: Object.fromEntries(Object.entries(axis).toReversed()) as unknown as Axis });
  expect(onLayout).not.toHaveBeenCalled();
});

test('onLayout reports nothing for a band axis given anew with equal categories', () => {
  const days = () => band({ label: '', categories: ['a', 'b', 'c'] });
  const { chart, onLayout } = laidOut({ x: days() });
  onLayout.mockClear();
  chart.update({ x: days() });
  expect(onLayout).not.toHaveBeenCalled();
});

test('onLayout is called after the features are up to date and onViewChange or onHiddenChange has run', () => {
  const order: string[] = [];
  const say = (what: string) => () => void order.push(what);
  const { chart, internals } = laidOut({
    margin: {},
    marks: [flat(0.5), line({ x: [0, 10], y: [0, 100], label: 'B', color: RED })],
    y: { domain: 'data', label: '' },
    use: [() => ({ update: say('sync'), destroy() {} })],
    onLayout: say('layout'),
    onViewChange: say('view'),
    onHiddenChange: say('hidden'),
  });
  expect(order.splice(0)).toEqual(['sync', 'layout']);
  internals.propose({ x: [3, 5] });
  expect(order.splice(0)).toEqual(['sync', 'view', 'layout']);
  internals.hide(['B']);
  expect(order.splice(0)).toEqual(['sync', 'hidden', 'layout']);
  chart.update({ width: 200 });
  expect(order).toEqual(['sync', 'layout']);
});

test('a layout is frozen all the way down, on copies', () => {
  const own = [{ value: 5, label: 'five' }];
  const { layout, internals } = laidOut({
    x: { domain: [0, 10], label: '', scale: () => ({ lo: 0, hi: 10, ticks: own }) },
  });
  const l = layout() as any;
  for (const write of [
    () => (l.width = 1),
    () => (l.margin.left = 1),
    () => (l.x.domain = [0, 1]),
    () => (l.x.domain[0] = 1),
    () => l.x.ticks.push({}),
    () => (l.x.ticks[0].value = 1),
    () => (l.xPx = undefined),
  ])
    expect(write).toThrow(TypeError);
  const round = laidOut({ frame: 'polar' }).layout() as any;
  expect(() => (round.r = 1)).toThrow(TypeError);
  own[0]!.label = 'six';
  own.push({ value: 6, label: 'six' });
  expect(l.x.ticks).toEqual([{ value: 5, label: 'five' }]);
  expect(Object.isFrozen(internals.margin())).toBe(false);
});

test('a blank frame gives the size, the margin and the frame only, and a polar one adds its circle', () => {
  const blank = laidOut({ frame: 'blank', margin: {} });
  expect(blank.layout()).toEqual({
    width: 100,
    height: 100,
    frame: 'blank',
    margin: { top: 8, right: 8, bottom: 8, left: 8 },
  });
  expect(Object.keys(blank.layout()).sort()).toEqual(['frame', 'height', 'margin', 'width']);
  expect(Object.keys(laidOut({}).layout())).not.toContain('cx');

  const round = laidOut({ frame: 'polar', margin: {} });
  expect(round.layout()).toEqual({
    width: 100,
    height: 100,
    frame: 'polar',
    margin: { top: 8, right: 8, bottom: 8, left: 8 },
    cx: 50,
    cy: 50,
    r: 42,
  });
  round.chart.update({ frame: 'blank' });
  expect(Object.keys(round.layout()).sort()).toEqual(['frame', 'height', 'margin', 'width']);
});

test('a polar layout has the centre and radius in CSS pixels at any density, with given margins and on a narrow plot', () => {
  const was = devicePixelRatio;
  const circle = (l: Layout) => [l.cx, l.cy, l.r];
  try {
    for (const dpr of [1, 2, 1.5]) {
      Object.defineProperty(window, 'devicePixelRatio', { value: dpr, configurable: true });
      expect(circle(laidOut({ frame: 'polar', margin: {} }).layout())).toEqual([50, 50, 42]);
      const odd = laidOut({ frame: 'polar', width: 201, height: 101, margin: { left: 30, top: 4 } });
      expect(circle(odd.layout())).toEqual([111.5, 48.5, 44.5]);
      odd.onLayout.mockClear();
      odd.chart.update({ margin: { left: 0, top: 0, right: 1, bottom: 1 } });
      expect(odd.onLayout).toHaveBeenCalledTimes(1);
      expect(circle(odd.layout())).toEqual([100, 50, 50]);
      const squeezed = laidOut({ frame: 'polar', margin: { left: 49, right: 49, top: 0, bottom: 0 } });
      expect(circle(squeezed.layout())).toEqual([50, 50, 1]);
    }
  } finally {
    Object.defineProperty(window, 'devicePixelRatio', { value: was, configurable: true });
  }
});

test('onLayout does not fire while the chart has no room, and fires when it gets room', () => {
  const { chart, onLayout, layout } = laidOut({ width: 0 });
  chart.update({ height: 50 });
  expect(onLayout).not.toHaveBeenCalled();
  chart.update({ width: 100 });
  expect(onLayout).toHaveBeenCalledTimes(1);
  expect(layout()).toMatchObject({ width: 100, height: 50 });
  chart.update({ width: 0 });
  expect(onLayout).toHaveBeenCalledTimes(1);
  chart.update({ width: 100 });
  expect(onLayout).toHaveBeenCalledTimes(2);
  // Taken away and set again while there is no room: the next layout is reported though it is as before.
  chart.update({ width: 0 });
  chart.update({ onLayout: undefined });
  chart.update({ onLayout });
  chart.update({ width: 100 });
  expect(onLayout).toHaveBeenCalledTimes(3);
});

test('an update made from onLayout reports its own layout, once', () => {
  const { chart, onLayout, layout } = laidOut();
  onLayout.mockClear();
  onLayout.mockImplementationOnce(() => chart.update({ height: 200 }));
  chart.update({ width: 200 });
  expect(onLayout).toHaveBeenCalledTimes(2);
  expect(layout()).toMatchObject({ width: 200, height: 200 });
});

const pointed = (options: Partial<Options> = {}) => {
  const onHover = vi.fn<(hover: Hover | null) => void>();
  const made = clickable({ onClick: undefined, onHover, ...options });
  const last = () => onHover.mock.lastCall![0]!;
  const reports = () => onHover.mock.calls.map(([h]) => h && [h.px, h.py, h.hit && h.hit.row]);
  return { ...made, onHover, last, reports };
};
const about = (v: number) => expect.closeTo(v, 5);

test('onHover gives the pointer and the hit at its anchor, null for empty plot, and null once off the plot or in a drag', async () => {
  const { el, dot, onHover, last, reports } = pointed({ use: [zoom()] });
  hover(el, 65, 60);
  expect(last()).toEqual({
    px: 65,
    py: 60,
    hit: { mark: dot, row: 1, x: 5, y: 0.5, px: 60, py: 60, distance: about(5) },
  });
  onHover.mockClear();
  hover(el, 65, 60);
  hover(el, 66, 60);
  hover(el, 95, 60);
  for (const y of [60, 30]) hover(el, 5, y);
  hover(el, 95, 60);
  for (let i = 0; i < 2; i++) leave(el);
  expect(reports()).toEqual([[66, 60, 1], [95, 60, null], null, [95, 60, null], null]);
  onHover.mockClear();
  drag(el, [75, 60], [40, 60]);
  expect(reports()).toEqual([[75, 60, 1], null]);
  await new Promise(r => setTimeout(r, 0));
  expect(reports()).toHaveLength(3);
  expect(reports()[2]!.slice(0, 2)).toEqual([40, 60]);
});

test('onHover reports real values and an anchor on the mark of each kind', () => {
  const lower = bar({ x: [2], y: [0.2], width: 4, color: RED, label: 'A', stack: 's' });
  const upper = bar({ x: [2], y: [0.3], width: 4, color: BLUE, label: 'B', stack: 's' });
  const stacked = pointed({ marks: [lower, upper] });
  hover(stacked.el, 30, 75);
  expect(stacked.last().hit).toMatchObject({ mark: upper, value: about(0.3), y: about(0.5), py: about(60) });

  const right = dots({ x: [5], y: [80], r: [3], color: RED, yAxis: 'y2' });
  const twoAxes = pointed({ marks: [right], y2: { domain: [0, 100], label: '' } });
  hover(twoAxes.el, 60, 31);
  expect(twoAxes.last().hit).toMatchObject({ mark: right, x: 5, y: 80, px: about(60), py: about(30) });

  const y = log({ label: '', domain: [1, 10_000] });
  const decades = pointed({ y, marks: [dots({ x: [5], y: y.col([100]), r: [3], color: RED })] });
  hover(decades.el, 61, 60);
  expect(decades.last().hit).toMatchObject({ y: about(100), px: about(60), py: about(60) });

  const pie = arcs({ values: [1, 1], colors: [RED, BLUE] });
  const round = pointed({ frame: 'polar', marks: [pie] });
  hover(round.el, 100, 50);
  const { hit } = round.last();
  expect(hit).toMatchObject({ mark: pie, row: 0 });
  expect(pixel(round.el, hit!.px, hit!.py)).toEqual(RED_PIXEL);
  expect(hit!.px).toBeGreaterThan(60);

  const bareLine = pointed({ marks: [flat(0.5)] });
  hover(bareLine.el, 60, 60);
  expect(bareLine.last()).toEqual({ px: 60, py: 60, hit: null });
});

test('under a resting pointer onHover reports the new hit after a zoom, a pan, new data and a resize', async () => {
  const { el, chart, internals, onHover, last } = pointed({ use: [zoom({ wheel: 'plain' })] });
  hover(el, 60, 60);
  const moved = (px: number) => {
    expect(onHover).toHaveBeenCalledTimes(1);
    expect(last().hit).toMatchObject({ px: about(px) });
    onHover.mockClear();
  };
  moved(60);
  chart.update({ view: { x: [0, 9] } });
  moved(10 + 500 / 9);
  internals.propose({ x: [0.5, 9.5] });
  moved(60);
  chart.update({ marks: [dots({ x: [5.5], y: [0.5], r: [3], color: RED })] });
  moved(10 + 500 / 9);
  chart.update({ width: 130 });
  moved(10 + (5 * 110) / 9);
  internals.propose(null);
  moved(10 + 5.5 * 11);
  wheel(el, 60, 60, -200);
  await nextFrame();
  expect(onHover).toHaveBeenCalledTimes(1);
  chart.update({ marks: [] });
  expect(last()).toEqual({ px: 60, py: 60, hit: null });
  chart.update({ width: 0 });
  expect(last()).toBeNull();
});

test('onHover does not report an update that leaves what is under the pointer alone, nor another callback', () => {
  const other = vi.fn();
  const { el, chart, dot, block, onHover } = pointed();
  hover(el, 60, 60);
  onHover.mockClear();
  chart.update({ pointer: { x: 3 } });
  chart.update({
    marks: [dot, block],
    x: { ...frame.x },
    margin: { top: 10, right: 10, bottom: 10, left: 10 },
  });
  chart.update({ dim: 0.5 });
  chart.update({ onHover: other });
  expect(onHover).not.toHaveBeenCalled();
  expect(other).not.toHaveBeenCalled();
  chart.update({ onHover: undefined });
  chart.update({ onHover });
  expect(onHover).toHaveBeenCalledTimes(1);
  leave(el);
  chart.update({ onHover: undefined });
  chart.update({ onHover });
  expect(onHover.mock.calls.slice(1)).toEqual([[null]]);
});

test('onHover does not report marks and data made anew with equal values, also from an update it makes itself', () => {
  const fresh = (label = 'A') => [
    dots({ x: [2, 5], y: [0.9, 0.5], r: [3, 3], color: RED, label }),
    bar({ x1: [1], x2: [2], y1: [0], y2: [0.3], color: RED, label: 'B' }),
  ];
  const { el, chart, onHover, last } = pointed({ marks: fresh() });
  onHover.mockImplementation(() => {
    if (onHover.mock.calls.length < 10) chart.update({ marks: fresh() });
  });
  hover(el, 60, 60);
  expect(onHover).toHaveBeenCalledTimes(1);
  chart.update({ marks: fresh() });
  expect(onHover).toHaveBeenCalledTimes(1);
  onHover.mockReset();
  chart.update({ marks: fresh('renamed') });
  expect(last().hit!.mark.label).toBe('renamed');

  const stacked = () =>
    [0.2, 0.3].map((h, i) =>
      bar({ x: [2], y: [h], width: 4, color: [RED, BLUE][i]!, label: 'AB'[i]!, stack: 's' }),
    );
  const bars = pointed({ marks: stacked() });
  hover(bars.el, 30, 75);
  bars.chart.update({ marks: stacked() });
  expect(bars.onHover).toHaveBeenCalledTimes(1);
  bars.chart.update({ marks: stacked().reverse() });
  expect(bars.onHover).toHaveBeenCalledTimes(2);
});

const flow = { source: [0], target: [1], value: [1] };
const twins = { parent: [-1, -1], value: [1, 1] };
test.each<[string, 'polar' | 'blank', [number, number], ((changed?: boolean) => Mark)[]]>([
  [
    'arcs',
    'polar',
    [40, 60],
    [
      c => arcs({ values: [1, 1], colors: [RED, BLUE], labels: ['a', c ? 'c' : 'b'], text: () => '' }),
      c => arcs({ values: [1, 1], colors: [RED, c ? GREEN : BLUE], labels: ['a', 'b'] }),
      c => arcs({ values: Float64Array.of(1, 1).map(v => (c ? v * 2 : v)), colors: [RED, BLUE] }),
    ],
  ],
  [
    'funnel',
    'blank',
    [60, 80],
    [c => funnel({ values: c ? [4, 3] : [4, 4], colors: [RED], labels: ['a', 'b'] })],
  ],
  [
    'radialBars',
    'polar',
    [60, 12],
    [c => radialBars({ values: [1, 1], max: 1, colors: [RED, BLUE], labels: [c ? 'c' : 'a', 'b'] })],
  ],
  ['sankey', 'blank', [12, 60], [c => sankey({ ...flow, nodes: [c ? 'c' : 'a', 'b'], colors: [RED] })]],
  ['treemap', 'blank', [30, 40], [c => treemap({ ...twins, nodes: [c ? 'c' : 'a', 'b'], colors: [RED] })]],
  ['sunburst', 'polar', [100, 50], [c => sunburst({ ...twins, nodes: [c ? 'c' : 'a', 'b'], colors: [RED] })]],
])(
  'onHover reports changed data of %s at the same anchor, and not equal data made anew',
  (_, kind, at, makes) => {
    for (const make of makes) {
      const { el, chart, onHover, last } = pointed({ frame: kind, marks: [make()] });
      onHover.mockImplementation(() => {
        if (onHover.mock.calls.length < 10) chart.update({ marks: [make()] });
      });
      hover(el, ...at);
      expect(last().hit).not.toBeNull();
      chart.update({ marks: [make()] });
      expect(onHover).toHaveBeenCalledTimes(1);
      onHover.mockReset();
      const changed = make(true);
      chart.update({ marks: [changed] });
      expect(onHover).toHaveBeenCalledTimes(1);
      expect(last().hit!.mark).toBe(changed);
    }
  },
);

test.each<[string, 'polar' | 'box', [number, number], (v: Float64Array) => Mark]>([
  ['heatmap', 'box', [30, 30], v => heatmap({ values: v, columns: 2, x: [0, 10], y: [0, 1] })],
  ['arcs', 'polar', [40, 60], v => arcs({ values: v, colors: [RED, BLUE, GREEN, RED] })],
])(
  'onHover reports data of %s written in place and passed as a new view or array, and no new view of equal data',
  (_, kind, at, make) => {
    for (const anew of [(v: Float64Array) => v.subarray(0), (v: Float64Array) => v.slice()]) {
      const v = Float64Array.of(1, 1, 1, 1);
      const { el, chart, onHover, last } = pointed({
        ...(kind === 'polar' && { frame: kind }),
        marks: [make(v)],
      });
      onHover.mockImplementation(() => {
        if (onHover.mock.calls.length < 10) chart.update({ marks: [make(anew(v))] });
      });
      hover(el, ...at);
      expect(last().hit).not.toBeNull();
      expect(onHover).toHaveBeenCalledTimes(1);
      for (const value of [2, 3]) {
        onHover.mockReset();
        v.fill(value);
        const changed = make(anew(v));
        chart.update({ marks: [changed] });
        expect(onHover).toHaveBeenCalledTimes(1);
        expect(last().hit!.mark).toBe(changed);
      }
    }
  },
);

test('onHover keeps no data of a mark it left, or with no listener, to compare a later one with', () => {
  const ways: ((
    chart: ReturnType<typeof plot>,
    mark: Mark,
    onHover: Options['onHover'],
  ) => [() => void, () => void])[] = [
    (chart, mark) => [() => chart.update({ marks: [] }), () => chart.update({ marks: [mark] })],
    (chart, _, onHover) => [() => chart.update({ onHover: undefined }), () => chart.update({ onHover })],
  ];
  for (const way of ways) {
    const v = Float64Array.of(1, 1, 1, 1);
    const make = (values: Float64Array) => arcs({ values, colors: [RED, BLUE, GREEN, RED] });
    const mark = make(v);
    const { el, chart, onHover, last } = pointed({ frame: 'polar', marks: [mark] });
    const [leave, back] = way(chart, mark, onHover);
    hover(el, 40, 60);
    leave();
    v.fill(2);
    onHover.mockClear();
    back();
    expect(onHover).toHaveBeenCalledTimes(1);
    expect(last().hit!.mark).toBe(mark);
    chart.update({ marks: [make(v.slice())] });
    expect(onHover).toHaveBeenCalledTimes(1);
  }
});

const anyhow = (options: object): Mark => ({
  type: 'own',
  color: RED,
  points: 1,
  channels: { x: [], y: [] },
  places: [],
  options,
  prepare: () => ({ paint() {}, hit: () => ({ x: 5, y: 0.5, distance: 0, row: 1500 }) }),
});

test('onHover reads a little of a long column as the pointer comes to its mark, and not its keys', () => {
  let reads = 0;
  const column = () =>
    new Proxy(
      Array.from({ length: 20_000 }, () => 1),
      {
        get: (t, k, self) => (reads++, Reflect.get(t, k, self)),
        ownKeys: t => ((reads += t.length), Reflect.ownKeys(t)),
      },
    );
  const { el, chart, onHover } = pointed({ marks: [anyhow({ values: column() })] });
  hover(el, 60, 60);
  expect(onHover).toHaveBeenCalledTimes(1);
  expect(reads).toBeLessThan(3000);
  reads = 0;
  chart.update({ marks: [anyhow({ values: column() })] });
  expect(onHover).toHaveBeenCalledTimes(1);
  expect(reads).toBeLessThan(60_000);
});

const under = (options: object) => {
  const at = { row: 1500 };
  const mark = {
    ...anyhow(options),
    prepare: () => ({ paint() {}, hit: () => ({ x: 5, y: 0.5, distance: 0, row: at.row }) }),
  };
  return { at, mark };
};

test('onHover reads no more than the row of a long column as the pointer moves over the same mark', () => {
  let reads = 0;
  const values = new Proxy(
    Array.from({ length: 20_000 }, () => 1),
    { get: (t, k, self) => (reads++, Reflect.get(t, k, self)) },
  );
  const { at, mark } = under({ values });
  const { el, onHover } = pointed({ marks: [mark] });
  hover(el, 60, 60);
  reads = 0;
  for (let i = 1; i <= 10; i++) {
    at.row = 1500 + i;
    hover(el, 60 + i, 60);
  }
  expect(onHover).toHaveBeenCalledTimes(11);
  expect(reads).toBeLessThan(100);
});

test('onHover follows the row the pointer moved to within a long column: equal data reports nothing, a write in place does', () => {
  const values = Float64Array.from({ length: 20_000 }, (_, i) => i);
  const { at, mark } = under({ values });
  const { el, chart, onHover } = pointed({ marks: [mark] });
  hover(el, 60, 60);
  at.row = 5003;
  hover(el, 61, 60);
  chart.update({ marks: [{ ...mark, options: { values: values.subarray(0) } }] });
  expect(onHover).toHaveBeenCalledTimes(2);
  values[5003] = 7;
  chart.update({ marks: [{ ...mark, options: { values: values.subarray(0) } }] });
  expect(onHover).toHaveBeenCalledTimes(3);
});

test('onHover does not read the columns of a mark replaced by an equal one as the pointer moves on', () => {
  const a = new Float64Array(20_000);
  const { at, mark } = under({ values: a });
  const { el, chart, onHover } = pointed({ marks: [mark] });
  hover(el, 60, 60);
  const b = a.slice();
  chart.update({ marks: [{ ...mark, options: { values: b } }] });
  a.fill(9);
  at.row = 5003;
  hover(el, 61, 60);
  expect(onHover).toHaveBeenCalledTimes(2);
  chart.update({ marks: [{ ...mark, options: { values: b.slice() } }] });
  expect(onHover).toHaveBeenCalledTimes(2);
});

test.each([
  ['typed array', (n: number) => new Float64Array(n).fill(1)],
  ['array', (n: number) => Array.from({ length: n }, () => 1)],
])('onHover reports a changed row of a long %s, and one hovered or all written in place', (_, make) => {
  for (const row of [0, 1500, 19_999, 7, 'all'] as const)
    for (const inPlace of [false, true]) {
      if (inPlace && row === 7) continue;
      const v = make(20_000);
      const { el, chart, onHover } = pointed({ marks: [anyhow({ values: v })] });
      hover(el, 60, 60);
      if (!inPlace) chart.update({ marks: [anyhow({ values: v.slice() })] });
      expect(onHover).toHaveBeenCalledTimes(1);
      const next = inPlace ? v : v.slice();
      if (row === 'all') next.fill(2);
      else next[row] = 2;
      chart.update({ marks: [anyhow({ values: next.slice() })] });
      expect(onHover, `${row} ${inPlace}`).toHaveBeenCalledTimes(2);
    }
});

test.each<[string, () => unknown, () => unknown]>([
  ['a date', () => new Date(5), () => new Date(6)],
  ['a map', () => new Map([['a', [new Date(5)]]]), () => new Map([['a', [new Date(6)]]])],
  ['a set', () => new Set([1, 2]), () => new Set([1, 3])],
  ['a URL', () => new URL('https://a.test/1'), () => new URL('https://a.test/2')],
  ['an instance with a cycle', () => new Own(1), () => new Own(2)],
])(
  'onHover reports %s changed in the options of a custom mark, and not an equal one made anew',
  (_, make, other) => {
    const { el, chart, onHover } = pointed({ marks: [anyhow({ value: make() })] });
    const again = (made: () => unknown) => () => {
      if (onHover.mock.calls.length < 10) chart.update({ marks: [anyhow({ value: made() })] });
    };
    onHover.mockImplementation(again(make));
    hover(el, 60, 60);
    expect(onHover).toHaveBeenCalledTimes(1);
    onHover.mockReset();
    onHover.mockImplementation(again(other));
    chart.update({ marks: [anyhow({ value: other() })] });
    expect(onHover).toHaveBeenCalledTimes(1);
  },
);

class Own {
  self = this;
  constructor(readonly v: number) {}
}

test('during a press on an overlay child onHover compares with the mark last seen, also one of equal data', () => {
  const { el, chart, onHover } = overlaid('auto', {
    marks: [anyhow({ values: new Float64Array(5000) })],
  });
  const a = new Float64Array(5000);
  chart.update({ marks: [anyhow({ values: a })] });
  sendUnder(el, 'pointermove', 60, 60);
  sendUnder(el, 'pointerdown', 60, 60, { buttons: 1 });
  chart.update({ marks: [anyhow({ values: new Float64Array(5000) })] });
  expect(onHover).toHaveBeenCalledTimes(1);
  a[3] = 1;
  chart.update({ marks: [anyhow({ values: a.subarray(0) })] });
  expect(onHover).toHaveBeenCalledTimes(2);
});

test('onHover names the bar on top once the tooltip has focused its series, from the first move', () => {
  const whole = (group: string, color: string) =>
    bar({ x1: [0], x2: [10], y1: [0], y2: [1], color, label: group, group });
  const [under, over] = [whole('A', RED), whole('B', BLUE)];
  const near = line({ x: [0, 10], y: [0.5, 0.5], color: RED, label: 'near', group: 'A' });
  const { el, last } = pointed({
    dim: 0.3,
    marks: [under, over, near],
    use: [tooltip({ mode: 'x', title: String, value: String })],
  });
  hover(el, 60, 60);
  expect(last().hit!.mark).toBe(under);
});

test('onHover reports the new value of a hit whose pixels a changed conversion leaves where they are', () => {
  const fixed = () => ({ lo: 0, hi: 1, ticks: [] });
  const rule = (k: number): Axis => ({
    domain: [0, 1],
    label: '',
    to: v => v / k,
    from: v => v * k,
    scale: fixed,
  });
  const { el, chart, onHover, last } = pointed({ y: rule(1) });
  hover(el, 60, 60);
  expect(last().hit).toMatchObject({ y: 0.5, py: 60 });
  chart.update({ y: rule(10) });
  expect(onHover).toHaveBeenCalledTimes(2);
  expect(last().hit).toMatchObject({ y: 5, py: 60 });
});

test('onHover works beside a tooltip and onClick, and costs no hit test over what onClick does', () => {
  const hit = vi.fn(() => ({ x: 5, y: 0.5, distance: 0, extra: {} }));
  const custom: Mark = {
    type: 'counted',
    color: RED,
    label: 'counted',
    options: {},
    points: 1,
    channels: { x: [], y: [] },
    places: [],
    prepare: () => ({ paint() {}, hit }),
  };
  const perMove = (options: Partial<Options>) => {
    const { el } = pointed({ marks: [custom], onHover: undefined, ...options });
    hit.mockClear();
    hover(el, 70, 60);
    return hit.mock.calls.length;
  };
  const onHover = vi.fn();
  expect(perMove({})).toBe(0);
  expect(perMove({ onHover })).toBe(1);
  expect(perMove({ onClick() {} })).toBe(1);
  expect(perMove({ onClick() {}, onHover })).toBe(1);

  const onClick = vi.fn();
  const use = [tooltip({ mode: 'nearest', text: label => label })];
  const { el, chart, ...made } = pointed({ marks: [custom], onClick, use });
  expect(hover(el, 70, 60).innerText).toContain('counted');
  click(el, 70, 60);
  expect(onClick).toHaveBeenCalledTimes(1);
  expect(made.last()).toMatchObject({ px: 70, hit: { mark: custom, px: 60 } });
  chart.update({ dim: 0.5 });
  expect(made.onHover).toHaveBeenCalledTimes(1);
});

test('onHover is called last: after the features, onViewChange or onHiddenChange, onPointerChange and onLayout', () => {
  const order: string[] = [];
  const say = (what: string) => () => void order.push(what);
  const { el, chart, internals } = pointed({
    use: [() => ({ update: say('sync'), destroy() {} })],
    onPointerChange: say('pointer'),
    onViewChange: say('view'),
    onHiddenChange: say('hidden'),
    onLayout: say('layout'),
    onHover: say('hover'),
  });
  order.length = 0;
  hover(el, 60, 60);
  expect(order.splice(0)).toEqual(['pointer', 'hover']);
  internals.propose({ x: [1, 9.5] });
  expect(order.splice(0)).toEqual(['sync', 'view', 'layout', 'hover']);
  internals.hide(['A']);
  expect(order.splice(0)).toEqual(['sync', 'hidden', 'hover']);
  chart.update({ hidden: [], width: 130 });
  expect(order).toEqual(['sync', 'layout', 'hover']);
});

test('an update made from onHover reports its own hover, once, and a destroyed chart reports none', () => {
  const { el, chart, onHover, last } = pointed();
  onHover.mockImplementationOnce(() => chart.update({ width: 130 }));
  hover(el, 60, 60);
  expect(onHover).toHaveBeenCalledTimes(2);
  expect(last().hit).toMatchObject({ px: 65 });

  const gone = pointed({ onPointerChange: () => gone.chart.destroy() });
  hover(gone.el, 60, 60);
  expect(gone.onHover).not.toHaveBeenCalled();
  const dropped = pointed({ onLayout: ({ width }) => width === 130 && dropped.chart.destroy() });
  hover(dropped.el, 60, 60);
  dropped.chart.update({ width: 130 });
  expect(dropped.onHover).toHaveBeenCalledTimes(1);
});

test('onHover keeps a resting pointer in a shadow tree through an update', () => {
  const shadow = host().attachShadow({ mode: 'open' });
  const el = shadow.appendChild(document.createElement('div'));
  const onHover = vi.fn();
  const chart = plot(el, { ...frame, marks: [pile(1)], onHover });
  hover(el, 50, 50);
  chart.update({ dim: 0.5 });
  expect(onHover.mock.calls.map(([h]) => h && h.px)).toEqual([50]);
});

const sendUnder = (el: HTMLElement, type: string, x: number, y: number, init: MouseEventInit = {}) => {
  const where = { ...at(el, x, y), ...init };
  const target = document.elementFromPoint(where.clientX, where.clientY)!;
  const pointer = { pointerType: 'mouse', pointerId: 1, ...where };
  target.dispatchEvent(
    type === 'wheel'
      ? new WheelEvent(type, { deltaY: -200, ...where })
      : type === 'dblclick'
        ? new MouseEvent(type, where)
        : new PointerEvent(type, pointer),
  );
  return target;
};
const overlaid = (pointerEvents: 'none' | 'auto', options: Partial<Options> = {}) => {
  const onClick = vi.fn();
  const made = pointed({ onClick, ...options });
  const child = made.chart.overlay.appendChild(document.createElement('div'));
  child.style.cssText = `position:absolute;left:50px;top:50px;width:20px;height:20px;pointer-events:${pointerEvents}`;
  return { ...made, onClick, child };
};

test('overlay is one div over the whole chart, above all it draws and under its tooltip, until destroy', () => {
  const { el, chart } = pointed({
    x: { domain: [0, 10], label: 'Time' },
    use: [tooltip({ mode: 'nearest', text: () => 'tip' })],
  });
  const root = el.firstElementChild!;
  const before = root.childElementCount;
  const { overlay } = chart;
  expect(chart.overlay).toBe(overlay);
  expect(root.childElementCount).toBe(before + 1);
  expect(overlay.tagName).toBe('DIV');
  expect(overlay.parentNode).toBe(root);
  expect(getComputedStyle(overlay).pointerEvents).toBe('none');
  expect(overlay.getBoundingClientRect()).toEqual(root.getBoundingClientRect());

  const cover = overlay.appendChild(document.createElement('div'));
  cover.style.cssText = 'position:absolute;inset:0;z-index:1000';
  chart.update({ marks: [pile(20_000), rule({ y: 0.5, color: RED, text: 'limit' })] });
  expect(el.querySelectorAll('canvas')).toHaveLength(2);
  hover(el, 60, 60);
  const all = [...root.querySelectorAll<HTMLElement>('*')];
  for (const e of all) e.style.pointerEvents = 'auto';
  const named = (text: string) => all.find(e => !e.children.length && e.textContent === text)!;
  const stacked = (e: Element) => {
    const { clientX, clientY } = middleOf(e);
    return document.elementsFromPoint(clientX, clientY);
  };
  const tip = tipRow(el, 'tip')!;
  expect(tip.contains(stacked(tip)[0]!)).toBe(true);
  for (const e of [named('limit'), named('Time'), ...el.querySelectorAll('canvas')]) {
    const order = stacked(e).filter(s => !tip.contains(s) && s !== tip.parentNode);
    expect(order[0]).toBe(cover);
    expect(order).toContain(e);
  }

  chart.destroy();
  expect(overlay.isConnected).toBe(false);
});

test('a hover, a click, a zoom and a brush go through the overlay and a child that takes no pointer', async () => {
  const onSelect = vi.fn();
  const { el, dot, last, onClick, internals, child } = overlaid('none', {
    use: [zoom(), brush({ axes: 'x', onSelect })],
  });
  child.style.inset = '0';
  child.style.width = child.style.height = 'auto';
  const root = el.firstElementChild!;
  expect(sendUnder(el, 'pointermove', 60, 60)).toBe(root);
  expect(last()).toMatchObject({ px: 60, hit: { mark: dot, row: 1 } });
  sendUnder(el, 'click', 60, 60);
  expect(onClick.mock.calls[0]![0]).toMatchObject({ mark: dot, row: 1 });
  sendUnder(el, 'pointerdown', 40, 60);
  for (const type of ['pointermove', 'pointerup']) sendUnder(el, type, 80, 60);
  expect(onSelect.mock.lastCall![0].x).toEqual([about(3), about(7)]);
  await new Promise(r => setTimeout(r, 0));
  sendUnder(el, 'wheel', 60, 60, { ctrlKey: true });
  await nextFrame();
  expect(internals.view().x[0]).toBeGreaterThan(0);
});

test('moving onto an interactive overlay child over a dot and off it reports no null hover and keeps the tooltip up', () => {
  const { el, child, dot, reports, last } = overlaid('auto', {
    use: [tooltip({ mode: 'nearest', text: () => 'tip' })],
  });
  const tip = tipOf(el);
  for (const x of [45, 55, 60, 65, 75]) {
    const target = sendUnder(el, 'pointermove', x, 60);
    expect(target).toBe(x > 50 && x < 70 ? child : el.firstElementChild);
    expect(last()).toMatchObject({ px: x, hit: { mark: dot, row: 1 } });
    expect(tip()).toBe(true);
  }
  expect(reports()).not.toContain(null);
});

test.each([true, false])(
  'an overlay child that stops its moves keeps none from the chart (legend first: %s)',
  first => {
    const onPointerChange = vi.fn();
    const use = [legend(), tooltip({ mode: 'nearest', text: (_, x) => `tip ${x}` })];
    const { el, child, internals, reports } = overlaid('auto', {
      margin: { top: 10, right: 10, bottom: 10, left: 10 },
      height: 140,
      dim: 0.3,
      onPointerChange,
      use: first ? use : use.reverse(),
    });
    child.addEventListener('pointermove', e => e.stopPropagation());
    child.style.top = `${internals.yPx(0.5) - 10}px`;
    const focus = vi.spyOn(internals, 'focus');
    const entry = [...el.querySelectorAll<HTMLElement>('[role=button]')].find(e => e.textContent === 'B')!;
    entry.dispatchEvent(new PointerEvent('pointermove', middleOf(entry)));
    expect(focus).toHaveBeenLastCalledWith('B', undefined);
    const where = middleOf(child);
    child.dispatchEvent(new PointerEvent('pointermove', where));
    expect(el.innerText).toContain('tip 5');
    expect(focus).toHaveBeenLastCalledWith('A', expect.anything());
    expect(reports()).toHaveLength(1);
    expect(onPointerChange).toHaveBeenCalledTimes(1);
  },
);

test('a hover on an overlay child stays when the child goes from under the pointer', () => {
  const { el, chart, child, reports } = overlaid('auto');
  expect(sendUnder(el, 'pointermove', 60, 60)).toBe(child);
  child.remove();
  chart.update({ dim: 0.5 });
  expect(reports()).toEqual([[60, 60, 1]]);
});

test('over an overlay child the cursor is its own and onPointerChange goes on', () => {
  const onPointerChange = vi.fn();
  const { el, child } = overlaid('auto', { onPointerChange });
  sendUnder(el, 'pointermove', 47, 60);
  expect(getComputedStyle(el.firstElementChild!).cursor).toBe('pointer');
  expect(sendUnder(el, 'pointermove', 60, 60)).toBe(child);
  expect(getComputedStyle(child).cursor).toBe('auto');
  expect(onPointerChange.mock.calls).toEqual([
    [{ x: about(3.7), y: about(0.5) }],
    [{ x: about(5), y: about(0.5) }],
  ]);
});

test('a wheel, a drag, a double click and a pinch on an overlay child do not reach the chart', async () => {
  const onSelect = vi.fn();
  const { el, child, internals } = overlaid('auto', { use: [zoom(), brush({ onSelect })] });
  const view = () => internals.view().x;
  const swipe = async (x: number, init: MouseEventInit = {}) => {
    const target = sendUnder(el, 'pointerdown', x, 60, { buttons: 1, ...init });
    for (const to of [60, 100]) sendUnder(el, 'pointermove', to, 60, { buttons: 1, ...init });
    sendUnder(el, 'pointerup', 100, 60, init);
    await nextFrame();
    return target;
  };
  const pinch = async (y: number) => {
    for (const [pointerId, x] of [
      [1, 55],
      [2, 65],
    ] as const)
      sendUnder(el, 'pointerdown', x, y, { pointerId, pointerType: 'touch' } as PointerEventInit);
    sendUnder(el, 'pointermove', 100, y, { pointerId: 2, pointerType: 'touch' } as PointerEventInit);
    for (const pointerId of [1, 2])
      sendUnder(el, 'pointerup', 100, y, { pointerId, pointerType: 'touch' } as PointerEventInit);
    await nextFrame();
  };
  const wheel = async (x: number) => {
    const target = sendUnder(el, 'wheel', x, 60, { ctrlKey: true });
    await nextFrame();
    return target;
  };

  expect(await wheel(60)).toBe(child);
  expect(view()).toEqual([0, 10]);
  await pinch(60);
  expect(view()).toEqual([0, 10]);
  await swipe(60);
  expect(onSelect).not.toHaveBeenCalled();
  await swipe(60, { shiftKey: true });
  expect(view()).toEqual([0, 10]);

  await wheel(40);
  const zoomed = view();
  expect(zoomed).not.toEqual([0, 10]);
  sendUnder(el, 'dblclick', 60, 60);
  await nextFrame();
  expect(view()).toEqual(zoomed);
  for (const [from, to] of [
    [60, 40],
    [40, 40],
  ] as const) {
    for (let i = 0; i < 2; i++) {
      sendUnder(el, 'pointerdown', from, 60, { buttons: 1 });
      sendUnder(el, 'pointerup', to, 60);
      sendUnder(el, 'click', to, 60);
    }
    sendUnder(el, 'dblclick', to, 60);
    await nextFrame();
    expect(view()).toEqual(from === 60 ? zoomed : [0, 10]);
  }
  await pinch(80);
  expect(view()).not.toEqual([0, 10]);
  await swipe(40);
  expect(onSelect).toHaveBeenCalled();
});

test('a pan begun on the plot goes on across an overlay child', async () => {
  const { el, child, internals } = overlaid('auto', { use: [zoom()] });
  sendUnder(el, 'wheel', 40, 60, { ctrlKey: true });
  await nextFrame();
  const lo = internals.view().x[0];
  sendUnder(el, 'pointerdown', 45, 60, { buttons: 1 });
  expect(sendUnder(el, 'pointermove', 60, 60, { buttons: 1 })).toBe(child);
  expect(sendUnder(el, 'pointerup', 65, 60)).toBe(child);
  await nextFrame();
  expect(internals.view().x[0]).toBeLessThan(lo);
});

test('a click on an overlay child reaches the child and not onClick, wherever its press is released', () => {
  const { el, child, onClick } = overlaid('auto');
  const own = vi.fn();
  child.addEventListener('click', own);
  const press = (x: number) => sendUnder(el, 'pointerdown', x, 60, { buttons: 1 });
  sendUnder(el, 'click', 60, 60);
  expect(onClick).not.toHaveBeenCalled();
  press(60);
  for (const type of ['pointerup', 'click']) sendUnder(el, type, 60, 60);
  expect(own).toHaveBeenCalledTimes(2);
  press(60);
  // The browser clicks the common ancestor of the two ends.
  for (const type of ['pointerup', 'click']) sendUnder(el, type, 45, 60);
  expect(onClick).not.toHaveBeenCalled();
  press(45);
  for (const type of ['pointerup', 'click']) sendUnder(el, type, 45, 60);
  expect(onClick).toHaveBeenCalledTimes(1);
});

test('while a press on an overlay child is held no hover is reported and the tooltip is down', () => {
  const onPointerChange = vi.fn();
  const { el, chart, child, reports } = overlaid('auto', {
    onPointerChange,
    use: [tooltip({ mode: 'nearest', text: () => 'tip' })],
  });
  child.addEventListener('pointerdown', e => e.stopPropagation());
  const tip = tipOf(el);
  sendUnder(el, 'pointermove', 60, 60);
  expect(tip()).toBe(true);
  const before = [reports(), onPointerChange.mock.calls.length];
  const held = () => expect([reports(), onPointerChange.mock.calls.length]).toEqual(before);
  sendUnder(el, 'pointerdown', 60, 60, { buttons: 1 });
  for (const x of [65, 75, 45]) sendUnder(el, 'pointermove', x, 60, { buttons: 1 });
  chart.update({ marks: [dots({ x: [2, 5], y: [0.9, 0.5], r: [3, 3], color: RED, label: 'A' })] });
  chart.update({ view: { x: [0, 9] } });
  chart.update({ view: undefined });
  held();
  // The row it names is gone, and the last hover with it.
  const gone = [...(before[0] as unknown[]), [60, 60, null]];
  for (let i = 0; i < 2; i++) {
    chart.update({ marks: [dots({ x: [2], y: [0.5], r: [3], color: RED })] });
    expect(reports()).toEqual(gone);
  }
  expect(onPointerChange.mock.calls.length).toBe(before[1]);
  expect(tip()).toBe(false);
  sendUnder(el, 'pointerup', 45, 60);
  expect(reports().at(-1)).toEqual([45, 60, 0]);
  expect(onPointerChange).toHaveBeenCalledTimes(2);
  expect(tip()).toBe(true);
  sendUnder(el, 'pointermove', 46, 60);
  expect(reports().at(-1)).toEqual([46, 60, 0]);
  expect(tip()).toBe(true);

  sendUnder(el, 'pointerdown', 60, 60, { buttons: 1 });
  leave(el);
  expect(reports().at(-1)).toBeNull();
});

test("a press on an overlay child keeps the app's pointer tooltip down until that pointer's release, also off the chart", () => {
  const { el, child } = overlaid('auto', {
    pointer: { x: 5, y: 0.5 },
    use: [tooltip({ mode: 'nearest', text: () => 'tip' })],
  });
  for (const type of ['pointerdown', 'pointermove'])
    child.addEventListener(type, e => {
      if ((e as PointerEvent).buttons) e.stopPropagation();
    });
  const tip = tipOf(el);
  const off = (type: string, pointerId: number) =>
    document.body.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId }));
  expect(tip()).toBe(true);
  for (const hovered of [false, true]) {
    if (hovered) sendUnder(el, 'pointermove', 60, 60);
    sendUnder(el, 'pointerdown', 60, 60, { buttons: 1 });
    expect(tip()).toBe(false);
    off('pointermove', 2);
    expect(tip()).toBe(false);
    off('pointerup', 1);
    expect(tip()).toBe(true);
  }
});

test.each(['pointercancel', 'pointermove'])(
  'a press on an overlay child ends with a %s off the chart, by its pointer and with no button held',
  type => {
    const onPointerChange = vi.fn();
    const { el, reports } = overlaid('auto', {
      pointer: { x: 5, y: 0.5 },
      onPointerChange,
      use: [tooltip({ mode: 'nearest', text: () => 'tip' })],
    });
    const tip = tipOf(el);
    const off = (pointerId: number, buttons: number, of = type) =>
      document.body.dispatchEvent(new PointerEvent(of, { bubbles: true, pointerId, buttons }));
    sendUnder(el, 'pointerdown', 60, 60, { buttons: 1 });
    off(2, 0);
    off(1, 1, 'pointermove');
    sendUnder(el, 'pointermove', 47, 60, { buttons: 1 });
    expect([tip(), reports(), onPointerChange.mock.calls.length]).toEqual([false, [], 0]);
    leave(el);
    off(1, 0);
    expect(tip()).toBe(true);
    sendUnder(el, 'pointermove', 47, 60);
    expect(reports()).toEqual([[47, 60, 1]]);
    expect(onPointerChange).toHaveBeenCalledTimes(1);
  },
);

test('of several pointers pressed on an overlay child each holds it, and keeps its click from the chart, for itself', () => {
  const { el, reports, onClick } = overlaid('auto', {
    pointer: { x: 5, y: 0.5 },
    use: [tooltip({ mode: 'nearest', text: () => 'tip' })],
  });
  const tip = tipOf(el);
  const send = (type: string, x: number, pointerId: number, pointerType = 'touch') => {
    const buttons = type === 'pointerdown' ? 1 : 0;
    const init: PointerEventInit = { pointerId, pointerType, buttons };
    sendUnder(el, type, x, 60, init);
  };
  for (const finger of [2, 3]) send('pointerdown', 60, finger);
  send('pointerup', 60, 3);
  expect(tip()).toBe(false);
  send('pointerdown', 45, 1, 'mouse');
  expect(tip()).toBe(false);
  for (const type of ['pointerup', 'click']) send(type, 45, 1, 'mouse');
  expect(onClick).toHaveBeenCalledTimes(1);
  send('pointermove', 47, 1, 'mouse');
  expect(reports()).toEqual([]);
  send('pointerup', 60, 2);
  send('click', 45, 2);
  expect(onClick).toHaveBeenCalledTimes(1);
  send('pointermove', 46, 1, 'mouse');
  expect(reports()).toEqual([[46, 60, 1]]);
  expect(tip()).toBe(true);
});

test("a feature's own control over the plot stays out of the hover, the click and the gestures beside an overlay", async () => {
  const { el, onClick, internals, last } = overlaid('auto', {
    use: [
      c => (
        c.layer('button', 'left:20px;top:30px;width:20px;height:20px;pointer-events:auto'),
        { destroy() {} }
      ),
      zoom(),
    ],
  });
  sendUnder(el, 'pointermove', 45, 60);
  expect(last()).not.toBeNull();
  expect(sendUnder(el, 'pointermove', 30, 40).tagName).toBe('BUTTON');
  expect(last()).toBeNull();
  sendUnder(el, 'click', 30, 40);
  sendUnder(el, 'wheel', 30, 40, { ctrlKey: true });
  await nextFrame();
  expect(onClick).not.toHaveBeenCalled();
  expect(internals.view().x).toEqual([0, 10]);
});

const nb = (s: string) => s.replaceAll('_', '\u00a0');
const tickTexts = (el: HTMLElement) =>
  [...el.firstElementChild!.children[1]!.children].map(d => d.textContent);

test("locale writes a linear and a log axis's ticks in its separators, to every digit String writes", () => {
  const el = host();
  const options = {
    width: 400,
    height: 300,
    x: log({ label: '', domain: [1, 10_000] }),
    y: { domain: [1000, 1001] as [number, number], step: 0.25, label: '' },
    marks: [],
  };
  const c = plot(el, options);
  expect(tickTexts(el)).toEqual(expect.arrayContaining(['10000', '1000.25', '1000.75']));
  c.update({ locale: 'ru-RU' });
  expect(tickTexts(el)).toEqual(expect.arrayContaining(['10_000', '1_000,25', '1_000,75'].map(nb)));
  expect(tickTexts(el)).not.toContain('1000.25');
});

test('time ticks in a locale take the fields of their step, in UTC and in local time', () => {
  const clock = { hour: 'numeric', minute: '2-digit' } as const;
  const day = { day: 'numeric', month: 'short' } as const;
  for (const utc of [true, false]) {
    const axis = time({ label: '', utc });
    const zone = utc ? { timeZone: 'UTC' } : {};
    const at = (y: number, mo: number, d = 1, h = 0, mi = 0, s = 0) =>
      utc ? Date.UTC(y, mo, d, h, mi, s) : new Date(y, mo, d, h, mi, s).getTime();
    const hours = (t: number) => (utc ? new Date(t).getUTCHours() : new Date(t).getHours());
    const check = (lo: number, hi: number, fields: (t: number) => Intl.DateTimeFormatOptions) => {
      const { ticks } = axis.scale!(axis, () => [lo, hi], undefined, undefined, 'ru-RU');
      expect(ticks.length).toBeGreaterThan(1);
      expect(ticks.map(t => t.value)).toEqual(axis.scale!(axis, () => [lo, hi]).ticks.map(t => t.value));
      expect(ticks.map(t => t.label)).toEqual(
        ticks.map(t => new Intl.DateTimeFormat('ru-RU', { ...fields(t.value), ...zone }).format(t.value)),
      );
      return ticks;
    };
    check(at(2023, 5), at(2029, 5), () => ({ year: 'numeric' }));
    check(at(2025, 10, 15), at(2026, 3, 15), () => ({ month: 'short', year: 'numeric' }));
    check(at(2026, 10, 1), at(2026, 10, 8), () => day);
    const ticks = check(at(2026, 0, 1), at(2026, 0, 2), t => (hours(t) ? clock : day));
    expect(ticks.filter(t => !hours(t.value))).toHaveLength(2);
    check(at(2026, 0, 1, 10), at(2026, 0, 1, 10, 0, 10), () => ({ ...clock, second: '2-digit' }));
  }
});

test('year ticks in a locale write the era before year 1, so year 0 and year 1 stay apart', () => {
  for (const utc of [true, false]) {
    const axis = time({ label: '', utc });
    const at = (y: number) => calendar(utc).instant([y, 0, 1]);
    const { ticks } = axis.scale!(axis, () => [at(-3), at(3)], undefined, undefined, 'en-US');
    const zone = utc ? { timeZone: 'UTC' } : {};
    const year = (t: number) => (utc ? new Date(t).getUTCFullYear() : new Date(t).getFullYear());
    expect(ticks.map(t => year(t.value))).toEqual([-3, -2, -1, 0, 1, 2, 3]);
    expect(ticks.map(t => t.label)).toEqual(
      ticks.map(t =>
        new Intl.DateTimeFormat('en-US', {
          year: 'numeric',
          ...(year(t.value) < 1 && { era: 'short' }),
          ...zone,
        }).format(t.value),
      ),
    );
    expect(new Set(ticks.map(t => t.label)).size).toBe(7);
  }
});

test('plot({ locale }) writes a time axis in it, update() writes it again and without one as before, and format wins', () => {
  const el = host();
  const domain: [number, number] = [Date.UTC(2026, 10, 1), Date.UTC(2026, 10, 8)];
  const options = {
    width: 400,
    height: 300,
    x: time({ label: '', domain }),
    y: { domain: [0, 1] as [number, number], label: '' },
    marks: [],
  };
  const c = plot(el, { ...options, locale: 'ru-RU' });
  const days = (locale: string) =>
    Array.from({ length: 8 }, (_, i) =>
      new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
        domain[0] + i * 864e5,
      ),
    );
  const shown = (locale: string) => tickTexts(el).filter(t => days(locale).includes(t!)).length;
  expect(shown('ru-RU')).toBeGreaterThan(1);
  c.update({ ...options, locale: 'de-DE' });
  expect(shown('de-DE')).toBeGreaterThan(1);
  expect(shown('ru-RU')).toBe(0);
  const english = host();
  plot(english, options);
  c.update({ ...options, locale: undefined });
  expect(tickTexts(el)).toEqual(tickTexts(english));
  expect(tickTexts(el)).toContain('Nov 1');
  c.update({ ...options, locale: 'ru-RU', x: time({ label: '', domain, format: () => 'd' }) });
  expect(tickTexts(el).filter(t => t === 'd').length).toBeGreaterThan(1);
  expect(shown('ru-RU')).toBe(0);
});

test('update() with a locale Intl rejects throws and leaves the chart drawing as it was', async () => {
  const el = host();
  el.style.cssText = 'width:300px;height:200px';
  const chart = plot(el, { ...unsized, locale: 'ru-RU', marks: [flat(0.5)] });
  const drawn = el.textContent;
  for (const locale of ['en_US', ['ru-RU', ''], ''])
    expect(() => chart.update({ locale })).toThrow(RangeError);
  expect(() => plot(host(), { ...unsized, locale: '', marks: [flat(0.5)] })).toThrow(RangeError);
  expect(el.textContent).toBe(drawn);
  const errors: unknown[] = [];
  const caught = (e: ErrorEvent) => errors.push(e.error);
  window.addEventListener('error', caught);
  el.style.cssText = 'width:400px;height:300px';
  await expect.poll(() => pixel(el, 350, 150)).toEqual([255, 0, 0, 255]);
  window.removeEventListener('error', caught);
  expect(errors).toEqual([]);
  expect(el.textContent).toContain('0,5');
});

test("locale writes radar's rings, arcs' and funnel's shares and a colour strip's ends, and update() writes them again", () => {
  const el = host();
  const c = plot(el, {
    width: 300,
    height: 300,
    frame: 'polar',
    marks: [
      ...radar({ axes: ['a', 'b', 'c'], series: [{ values: [1500, 1000, 500], color: RED }], max: 1500 }),
      arcs({ values: [1, 3], colors: [RED, RED], text: true }),
      funnel({ values: [4, 1], colors: [RED, RED], labels: ['p', 'q'], text: true }),
      heatmap({ values: [1234.5, 1234.75], columns: 2, color: sequential({ stops: [RED, '#0000ff'] }) }),
    ],
    use: [legend()],
  });
  const text = () => el.firstElementChild!.textContent;
  expect(text()).toContain('1500');
  expect(text()).toContain('25%');
  expect(text()).toContain('q 25%');
  expect(text()).toContain('1234.51234.8');
  c.update({ locale: 'ru-RU' });
  expect(text()).toContain(nb('1_500'));
  expect(text()).toContain(nb('25_%'));
  expect(text()).toContain(nb('q 25_%'));
  expect(text()).toContain(nb('1_234,51_234,8'));
  c.update({ locale: ['ru-RU'] });
  expect(text()).toContain(nb('1_500'));
});

test('a share in a locale rounds as without one', () => {
  const el = host();
  const marks = [funnel({ values: [200, 29], colors: [RED, RED], labels: ['p', 'q'], text: true })];
  const c = plot(el, { width: 300, height: 300, frame: 'polar', marks });
  expect(el.textContent).toContain('q 14%');
  c.update({ locale: 'ru-RU' });
  expect(el.textContent).toContain(nb('q 14_%'));
});

const internalsOf = (options: Partial<Options> & Pick<Options, 'marks'>) => {
  let chart!: Internals;
  const el = host();
  const made = plot(el, {
    ...frame,
    width: 200,
    height: 200,
    ...options,
    use: [...(options.use ?? []), (c: Internals) => ((chart = c), { destroy() {} })],
  });
  return { el, chart, made };
};
const tipText = (el: HTMLElement) =>
  [...[...el.querySelectorAll('div')].find(d => d.style.zIndex === '100')!.children].map(c => c.textContent);

test('describe gives the title and a row per labelled line at x, which joined are the tooltip, and none for a hidden one', () => {
  const t = { mode: 'x', title: (x: number) => `x=${x}`, value: (y: number) => `${y}: a, b` } as const;
  const lines = [
    line({ x: [0, 10], y: [0.2, 0.2], color: RED, label: 'a' }),
    line({ x: [0, 10], y: [0.6, 0.6], color: BLUE, label: 'b' }),
    line({ x: [0, 10], y: [0.9, 0.9], color: GREEN }),
  ];
  const { el, chart, made } = internalsOf({ marks: lines, use: [tooltip(t)] });
  hover(el, 100, 50);
  expect(atX(chart, t, 5)).toEqual({
    title: 'x=5',
    rows: [
      { label: 'a', value: '0.2: a, b', color: RED },
      { label: 'b', value: '0.6: a, b', color: BLUE },
    ],
  });
  const { title, rows } = atX(chart, t, 5);
  expect(tipText(el)).toEqual([title, ...rows.map(r => `${r.label}: ${r.value}`)]);
  made.update({ hidden: ['b'] });
  expect(atX(chart, t, 5).rows.map(r => r.label)).toEqual(['a']);
});

test.each<[string, Partial<Options> & Pick<Options, 'marks'>, [number, number]]>([
  ['a bar', { marks: [bar({ x1: [4], x2: [6], y: [0.5], color: RED, label: 'b' })] }, [100, 150]],
  [
    'a slice',
    { frame: 'polar', marks: [arcs({ values: [1, 3], colors: [RED, BLUE], labels: ['p', 'q'] })] },
    [150, 100],
  ],
  [
    'a heatmap cell',
    { marks: [heatmap({ values: [1, 2], columns: 2, x: [0, 10], y: [0, 1], label: 'h' })] },
    [150, 100],
  ],
])("describe gives %s the tooltip's text, and text an app wrote as one cell", (_, options, [px, py]) => {
  const t = { mode: 'nearest', text: (label: string, x: number, y: number) => `${label} ${x} ${y}` } as const;
  const { el, chart } = internalsOf({ ...options, use: [tooltip(t)] });
  hover(el, px, py);
  const said = nearest(chart, t, chart.hit(px, py, 20)!);
  expect(tipText(el)).toEqual([said.text]);
  expect(said.cells()).toEqual([{ header: '', value: said.text }]);
});

const lastMark = (chart: Internals) => chart.marks().at(-1)!;
const ROW_MARKS: [string, Partial<Options> & Pick<Options, 'marks'>, number[], number[]][] = [
  ['arcs', { frame: 'polar', marks: [arcs({ values: [1, 0, 2], colors: [RED, BLUE] })] }, [0, 2], [1]],
  ['bar', { marks: [bar({ x1: [1, 4, 7], x2: [3, 6, 9], y: [0.5, NaN, 0.8], color: RED })] }, [0, 2], [1]],
  [
    'stacked bar',
    {
      marks: [
        bar({ x: [2, 8], y: [0.3, 0.2], stack: 's', color: RED }),
        bar({ x: [2, 8], y: [0.4, 0.5], stack: 's', color: BLUE }),
      ],
    },
    [0, 1],
    [2],
  ],
  [
    'box',
    {
      marks: [
        box({
          x: [3, 7],
          min: [0.1, 0.1],
          q1: [0.3, NaN],
          median: [0.5, 0.5],
          q3: [0.7, 0.7],
          max: [0.9, 0.9],
          color: RED,
        }),
      ],
    },
    [0],
    [1],
  ],
  [
    'collapsed box',
    {
      marks: [box({ x: [5], min: [0.5], q1: [0.5], median: [0.5], q3: [0.5], max: [0.5], color: RED })],
    },
    [0],
    [],
  ],
  ['candlestick', { marks: [candles(first => [first, NaN] as unknown as Col)] }, [0], [1]],
  [
    'candle with its body above the plot',
    {
      marks: [candlestick({ x: [5], open: [8], high: [10], low: [0.5], close: [9], color: RED })],
    },
    [0],
    [],
  ],
  ['dots', { marks: [dots({ x: [2, 5, 20], y: [0.5, 0.2, 0.5], r: [3, 3, 3], color: RED })] }, [0, 1], [2]],
  ['funnel', { frame: 'blank', marks: [funnel({ values: [4, 2, 0], colors: [RED] })] }, [0, 1], [2]],
  [
    'heatmap',
    { marks: [heatmap({ values: [1, NaN, 3, 4], columns: 2, x: [0, 10], y: [0, 1] })] },
    [0, 2, 3],
    [1],
  ],
  [
    'radar',
    { frame: 'polar', marks: radar({ axes: ['a', 'b', 'c'], series: [{ values: [1, 2, 3], color: RED }] }) },
    [0, 1, 2],
    [3],
  ],
  [
    'radialBars',
    { frame: 'polar', marks: [radialBars({ values: [1, 0, 2], max: 2, colors: [RED] })] },
    [0, 2],
    [1],
  ],
  [
    'sankey',
    {
      frame: 'blank',
      marks: [
        sankey({ nodes: ['a', 'b', 'c'], source: [0, 0], target: [1, 2], value: [1, 0], colors: [RED] }),
      ],
    },
    [0, 1, 3],
    [2, 4],
  ],
  [
    'sunburst',
    {
      frame: 'polar',
      marks: [sunburst({ nodes: ['r', 'x', 'y'], parent: [-1, 0, 0], value: [0, 1, 0], colors: [RED] })],
    },
    [0, 1],
    [2],
  ],
  [
    'treemap',
    {
      frame: 'blank',
      marks: [treemap({ nodes: ['a', 'b'], parent: [-1, -1], value: [1, 0], colors: [RED] })],
    },
    [0],
    [1],
  ],
];
test.each(ROW_MARKS)(
  'the row lookup of %s gives what a hit at its pixel gives, and null for a row not drawn',
  (_, options, rows, missing) => {
    const { chart } = internalsOf(options);
    const mark = lastMark(chart);
    for (const i of rows) {
      const found = chart.row(mark, i)!;
      expect(found).toMatchObject({ row: i, distance: 0 });
      const { mark: on, ...hit } = chart.hit(found.px, found.py, 0.5)!;
      expect(on).toBe(mark);
      expect(found).toEqual({ ...hit, distance: 0, px: found.px, py: found.py });
    }
    for (const i of missing) expect(chart.row(mark, i)).toBeNull();
  },
);

test.each(ROW_MARKS)(
  'the row lookup of %s is null for a negative, fractional or past-the-end row',
  (_, options, rows) => {
    const { chart } = internalsOf(options);
    const mark = lastMark(chart);
    for (const i of [-1, -2, rows[0]! + 0.5, mark.points, mark.points + 1, NaN])
      expect(chart.row(mark, i), String(i)).toBeNull();
  },
);

test.each([
  ['the canvas', (v: number) => [v], 0],
  ['WebGL', (v: number) => padded(v), 1],
] as const)(
  "a candlestick's row lookup at dpr 1 lands inside its wick on %s when its edges add up to an odd pixel",
  (_, rows, layer) => {
    const was = devicePixelRatio;
    try {
      Object.defineProperty(window, 'devicePixelRatio', { value: 1, configurable: true });
      // The middle at 100.6 px and the body from 97 to 104: half of 97 + 104 and the middle round apart.
      const { el, chart } = internalsOf({
        marks: [
          candlestick({
            x: rows(5.03),
            open: rows(8),
            high: rows(10),
            low: rows(0.5),
            close: rows(9),
            width: 0.34,
            color: RED,
          }),
        ],
      });
      const { px, py } = chart.row(lastMark(chart), 0)!;
      expect(pixel(el, Math.floor(px), Math.floor(py), layer)).toEqual(RED_PIXEL);
    } finally {
      Object.defineProperty(window, 'devicePixelRatio', { value: was, configurable: true });
    }
  },
);

test.each([2, 20_000])('two of %i dots on one pixel are each reached by their row', n => {
  const { el, chart } = internalsOf({ marks: [pile(n)] });
  expect(el.querySelectorAll('canvas').length).toBe(n > 2 ? 2 : 1);
  const mark = lastMark(chart);
  expect(chart.hit(100, 100, 5)!.row).toBe(0);
  expect([0, 1].map(i => chart.row(mark, i))).toEqual(
    [0, 1].map(row => ({ x: 5, y: 0.5, distance: 0, row, px: 100, py: 100 })),
  );
});

const bubble = (n: number, x: number, r: number, label = 'big', color = RED) =>
  dots({
    x: new Float64Array(n).fill(x),
    y: new Float64Array(n).fill(0.5),
    r: new Float64Array(n).fill(r),
    color,
    label,
  });

test.each([
  ['the canvas', 1, 1],
  ['the canvas at dpr 2', 1, 2],
  ['WebGL', 20_000, 1],
] as const)(
  'on %s a dot of radius 32 answers hit, onHover, onClick and the tooltip 30 px from its centre, and not 33',
  (_, n, dpr) => {
    const was = devicePixelRatio;
    try {
      Object.defineProperty(window, 'devicePixelRatio', { value: dpr, configurable: true });
      const onClick = vi.fn();
      const onHover = vi.fn();
      const { el, chart } = internalsOf({
        marks: [bubble(n, 5, 32)],
        onClick,
        onHover,
        use: [tooltip({ mode: 'nearest', text: label => label })],
      });
      expect(el.querySelectorAll('canvas').length).toBe(n > 1 ? 2 : 1);
      expect(chart.hit(130, 100, 20)).toMatchObject({ row: 0, distance: 30 });
      expect(chart.hit(100, 133, 20)).toBeNull();
      const shown = tipOf(el);
      hover(el, 130, 100);
      expect(shown()).toBe(true);
      expect(tipText(el)).toEqual(['big']);
      expect(onHover).toHaveBeenLastCalledWith(
        expect.objectContaining({ hit: expect.objectContaining({ row: 0, distance: 30, px: 100, py: 100 }) }),
      );
      hover(el, 133, 100);
      expect(shown()).toBe(false);
      expect(onHover).toHaveBeenLastCalledWith(expect.objectContaining({ hit: null }));
      click(el, 130, 100);
      click(el, 133, 100);
      expect(onClick.mock.calls.map(([hit]) => hit && { row: hit.row, distance: hit.distance })).toEqual([
        { row: 0, distance: 30 },
        null,
      ]);
    } finally {
      Object.defineProperty(window, 'devicePixelRatio', { value: was, configurable: true });
    }
  },
);

test.each([2, 20_000])(
  'a dot of radius 3 of %i answers at 19 px and not at 21, also beside a bubble that contains the pointer',
  n => {
    const small = dots({ x: [6.5], y: [0.395], r: [3], color: BLUE, label: 'small' });
    for (const [marks, at21] of [
      [[pile(n), small], undefined],
      [[bubble(n, 5, 32), small], 'big'],
      [[small, bubble(n, 5, 32)], 'big'],
    ] as const) {
      const { chart } = internalsOf({ marks: [...marks] });
      const label = (px: number, py: number) => chart.hit(px, py, 20)?.mark.label;
      // The small dot is at (130, 121); the bubble's centre is (100, 100), 30 px from the pointer.
      expect(label(130, 102)).toBe('small');
      expect(chart.hit(130, 102, 20)!.distance).toBeCloseTo(19);
      expect(label(130, 100)).toBe(at21);
      expect(label(130, 142)).toBeUndefined();
    }
  },
);

test('a dot reports its centre distance, so a small dot nearer the pointer wins over the bubble the pointer is in', () => {
  const { chart } = internalsOf({
    marks: [bubble(1, 5, 32), dots({ x: [6.5], y: [0.5], r: [3], color: BLUE, label: 'small' })],
  });
  expect(chart.hit(125, 100, 20)).toMatchObject({ row: 0, distance: 5, mark: { label: 'small' } });
  expect(chart.hit(118, 100, 20)).toMatchObject({ row: 0, distance: 12, mark: { label: 'small' } });
  expect(chart.hit(116, 100, 0)).toMatchObject({ row: 0, distance: 16, mark: { label: 'big' } });
});

test.each([20, 0])(
  'with a limit of %i a bubble over a bar keeps the pointer it contains, and a bar over it takes it',
  max => {
    const block = bar({ x1: [0], x2: [10], y1: [0], y2: [1], color: GREEN, label: 'bar' });
    const over = internalsOf({ marks: [block, bubble(1, 5, 32)] }).chart;
    expect(over.hit(130, 100, max)).toMatchObject({ distance: 30, mark: { label: 'big' } });
    const under = internalsOf({ marks: [bubble(1, 5, 32), block] }).chart;
    expect(under.hit(130, 100, max)).toMatchObject({ distance: max, mark: { label: 'bar' } });
  },
);

test.each([20, 0])(
  'with a limit of %i the nearer centre of two dots the pointer is inside wins in either mark order',
  max => {
    const block = bar({ x1: [0], x2: [10], y1: [0], y2: [1], color: GREEN, label: 'bar' });
    const [far, near] = [bubble(1, 5, 40, 'far'), bubble(1, 5.25, 40, 'near', BLUE)];
    for (const marks of [
      [far, near],
      [near, far],
      [block, far, near],
      [block, near, far],
    ]) {
      const { chart } = internalsOf({ marks });
      expect(chart.hit(130, 100, max)).toMatchObject({ distance: 25, mark: { label: 'near' } });
    }
    const { chart } = internalsOf({ marks: [near, block, far] });
    expect(chart.hit(130, 100, max)).toMatchObject({ distance: 30, mark: { label: 'far' } });
  },
);

test.each([0, 20])(
  'with a limit of %i a small dot centred on the pointer wins over a bubble around it in either mark order',
  max => {
    const small = dots({ x: [6.5], y: [0.5], r: [3], color: BLUE, label: 'small' });
    for (const marks of [
      [bubble(1, 5, 40), small],
      [small, bubble(1, 5, 40)],
    ]) {
      const hit = internalsOf({ marks }).chart.hit(130, 100, max);
      expect(hit).toMatchObject({ distance: 0, mark: { label: 'small' } });
      expect(hit).not.toHaveProperty('inside');
    }
  },
);

test('a dot answers inside its ring and its fractional radius, and one of radius 0 or below never inside it', () => {
  for (const shape of ['circle', 'square', 'triangle', 'star'] as const) {
    const { chart } = internalsOf({
      marks: [dots({ x: [9, 9], y: [0.5, 0.2], r: [0, -2], ring: 6, shape, color: RED, label: 'ringed' })],
    });
    expect(chart.hit(181, 100, 0), shape).toBeNull();
    expect(chart.hit(181, 160, 0), shape).toBeNull();
    expect(chart.hit(180, 160, 20), shape).toMatchObject({ row: 1, distance: 0 });
  }
  const { chart } = internalsOf({
    marks: [
      dots({ x: [2], y: [0.5], r: [10], ring: 6, color: RED, label: 'ring' }),
      dots({ x: [5, 8, 8], y: [0.5, 0.5, 0.2], r: [2.5, 0, -5], color: BLUE, label: 'thin' }),
    ],
  });
  expect(chart.hit(52.9, 100, 0)).toMatchObject({ mark: { label: 'ring' }, row: 0 });
  expect(chart.hit(53.1, 100, 0)).toBeNull();
  expect(chart.hit(102.4, 100, 0)).toMatchObject({ mark: { label: 'thin' }, row: 0 });
  expect(chart.hit(102.6, 100, 0)).toBeNull();
  expect(chart.hit(160, 100, 0)).toBeNull();
  expect(chart.hit(160, 160, 0)).toBeNull();
  expect(chart.hit(160, 100, 20)).toMatchObject({ mark: { label: 'thin' }, row: 1, distance: 0 });
});

test('a glyph bigger than the reach answers inside where it is drawn, not across the circle through its corners', () => {
  // 40 px below the middle is inside a circle of radius 50, but past the triangle's side and the star's inner
  // corner, 25 px down, and the square's side, 35.4 px away.
  const hits = (shape: 'circle' | 'square' | 'triangle' | 'star') => {
    const { chart } = internalsOf({
      marks: [dots({ x: [5], y: [0.5], r: [50], shape, color: RED, label: shape })],
    });
    return [
      [100, 140],
      [140, 100],
      [100, 120],
      [100, 55],
      [130, 130],
    ].map(([x, y]) => chart.hit(x!, y!, 0)?.row ?? null);
  };
  expect(hits('circle')).toEqual([0, 0, 0, 0, 0]);
  expect(hits('square')).toEqual([null, null, 0, null, 0]);
  expect(hits('triangle')).toEqual([null, null, 0, 0, null]);
  expect(hits('star')).toEqual([null, null, 0, 0, null]);
});

test('a ringed star answers on its painted ring tip, which reaches past its radius plus half the ring', () => {
  const { chart } = internalsOf({
    marks: [dots({ x: [5], y: [0.5], r: [30], ring: 8, shape: 'star', color: RED, label: 'star' })],
  });
  expect(chart.hit(100, 63, 20)).toMatchObject({ row: 0, distance: 37 });
  expect(chart.hit(100, 61.5, 0)).toMatchObject({ row: 0, distance: 38.5 });
  expect(chart.hit(100, 60, 20)).toBeNull();
});

test('under a window a dot centred just outside the plot answers on its painted part only', () => {
  const view = { x: [6, 10] as Span };
  const { el, chart } = internalsOf({
    view,
    marks: [bubble(1, 5.8, 32)],
    use: [tooltip({ mode: 'nearest', text: label => label })],
  });
  expect(chart.hit(20, 100, 20)).toMatchObject({ row: 0, distance: 30 });
  expect(chart.hit(25, 100, 20)).toBeNull();
  hover(el, 20, 100);
  expect(tipText(el)).toEqual(['big']);
  const cap = internalsOf({ view, marks: [bubble(1, 5.98, 3, 'cap')] }).chart;
  expect(cap.hit(1, 100, 20)).toMatchObject({ row: 0, distance: expect.closeTo(2) });
  expect(cap.hit(3, 100, 20)).toBeNull();
  expect(cap.hit(1, 104, 20)).toBeNull();
});

test('with an x tooltip a dot under the pointer is focused, and one 20 px away is not', () => {
  const el = host();
  plot(el, {
    ...frame,
    dim: 0.3,
    marks: [
      dots({ x: [3], y: [0.5], r: [20], color: BLUE, label: 'Dot' }),
      line({ x: [0, 10], y: [0.9, 0.9], color: RED, label: 'Line' }),
    ],
    use: [tooltip({ mode: 'x', title: () => 'at', value: String })],
  });
  const line0 = pixel(el, 80, 10);
  hover(el, 45, 50);
  expect(pixel(el, 30, 50)).toEqual([0, 0, 255, 255]);
  expect(pixel(el, 80, 10)[3]).toBeLessThan(100);
  hover(el, 70, 50);
  expect(pixel(el, 80, 10)).toEqual(line0);
});

test('a tick answers the pointer within reach of its stem, and the row lookup from its data', () => {
  const { chart } = internalsOf({
    marks: [ticks({ x: [2, 5, 20], y: [0.5, 0.25, 0.5], size: 3, color: RED })],
  });
  const mark = lastMark(chart);
  expect(chart.hit(100, 150, 5)).toMatchObject({ x: 5, y: 0.25, distance: 0, row: 1 });
  expect(chart.hit(100, 172, 20)).toMatchObject({ row: 1, distance: 19 });
  expect(chart.hit(119, 150, 20)).toMatchObject({ row: 1, distance: 19 });
  expect([chart.hit(121, 150, 20), chart.hit(100, 174, 20), chart.hit(199, 100, 20)]).toEqual([
    null,
    null,
    null,
  ]);
  expect(chart.hit(100, 150, 0)).toBeNull();
  expect(chart.row(mark, 1)).toEqual({ x: 5, y: 0.25, distance: 0, row: 1, px: 100, py: 150 });
  expect(chart.row(mark, 2)).toBeNull();
  expect(chart.row(line({ x: [0], y: [0], color: RED }), 0)).toBeNull();
});

test('a tick answers where its stroke shows inside the plot, though its centre is outside; the row lookup does not', () => {
  const { chart } = internalsOf({
    width: 220,
    height: 220,
    margin: { top: 20, right: 0, bottom: 0, left: 20 },
    marks: [
      ticks({ x: [5], y: [1.01], size: 10, color: RED }),
      ticks({ x: [-0.05], y: [0.5], size: 3, width: 4, color: RED }),
      ticks({ x: [-0.05], y: [0.25], size: 3, color: RED }),
    ],
  });
  expect(chart.hit(120, 25, 20)).toMatchObject({ x: 5, y: 1.01, distance: 0, row: 0 });
  expect(chart.hit(121, 25, 0)).toBeNull();
  expect(chart.row(chart.marks()[0]!, 0)).toBeNull();
  expect(chart.hit(21, 120, 20)).toMatchObject({ x: -0.05, distance: 2 });
  expect(chart.hit(21, 170, 20)).toBeNull();
});

test('error bars answer within 4 px of a stem or cap and not at 6, at a reach of 0 only on the stroke, upright and level', () => {
  const { chart } = internalsOf({
    marks: [
      errorBars({ x: [5, 7], y1: [0.25, 0.25], y2: [0.75, NaN], color: RED }),
      errorBars({ y: [0.1], x1: [2.5], x2: [7.5], color: RED, point: [4], hitColor: BLUE }),
    ],
  });
  const at = (px: number, py: number, max = 20) => {
    const h = chart.hit(px, py, max);
    return h && { x: h.x, y: h.y, row: h.row, distance: h.distance, color: h.color };
  };
  const upright = { x: 5, y: 0.5, row: 0, color: undefined };
  expect(at(100, 100)).toEqual({ ...upright, distance: 0 });
  expect(at(104, 100)).toEqual({ ...upright, distance: 3.5 });
  expect(at(106, 100)).toBeNull();
  expect(at(103, 153)).toEqual({ ...upright, distance: 2.5 });
  expect(at(103, 156)).toBeNull();
  expect(at(100.4, 100, 0)).toEqual({ ...upright, distance: 0 });
  expect(at(101, 100, 0)).toBeNull();
  expect(at(140, 100)).toBeNull();
  const level = { x: 4, y: 0.1, row: 0, color: BLUE };
  expect(at(100, 184)).toEqual({ ...level, distance: 3.5 });
  expect(at(100, 186)).toBeNull();
  expect(at(153, 183)).toEqual({ ...level, distance: 2.5 });
  expect(at(156, 180)).toBeNull();
  expect(chart.hit(100, 100, 20)).not.toHaveProperty('value');
});

test('error bars answer where their strokes show inside the plot, though their centre is outside, on both renderers', () => {
  for (const column of [(...v: number[]) => v, padded]) {
    const { chart } = internalsOf({
      width: 220,
      height: 220,
      margin: { top: 20, right: 0, bottom: 0, left: 20 },
      marks: [
        errorBars({ x: column(-0.1), y1: column(0.25), y2: column(0.75), color: RED }),
        errorBars({ x: column(5), y1: column(1.02), y2: column(1.04), color: RED }),
        errorBars({ y: column(1.01), x1: column(4), x2: column(6), color: RED }),
      ],
    });
    const row = (px: number, py: number) => chart.hit(px, py, 20)?.row ?? null;
    const at = (px: number, py: number) => chart.hit(px, py, 20)?.x ?? null;
    expect([at(21, 70), at(21, 170), at(21, 120)]).toEqual([-0.1, -0.1, null]);
    expect(row(120, 20.5)).toBeNull();
    expect([at(100, 21), at(140, 21), at(120, 21)]).toEqual([5, 5, null]);
  }
});

test('an error bar given only bounds reports their middle, and its point where given, per row in hitColor', () => {
  const { chart } = internalsOf({
    y: { domain: [0, 10], label: '' },
    marks: [
      errorBars({ x: [0, 5], y1: [5, 2], y2: [8, 6], point: [NaN, 3], hitColor: [RED, BLUE], color: GREEN }),
    ],
  });
  expect(chart.hit(1, 70, 20)).toMatchObject({ x: 0, y: 6.5, row: 0, color: RED });
  expect(chart.hit(100, 140, 20)).toMatchObject({ x: 5, y: 3, row: 1, color: BLUE });
  expect(chart.row(lastMark(chart), 0)).toBeNull();
});

test('an error bar given only bounds near the largest double reports their middle, not Infinity', () => {
  const { chart } = internalsOf({
    y: { domain: [1e308, 1.7e308], label: '' },
    marks: [errorBars({ x: [0], y1: [1e308], y2: [1.6e308], color: GREEN })],
  });
  expect(chart.hit(1, 100, 20)).toMatchObject({ x: 0, y: 1.3e308, row: 0 });
});

test('error bars answer from one geometry on the canvas and on WebGL, beside the bar they stand on', () => {
  for (const column of [(...v: number[]) => v, padded]) {
    const { el, chart } = internalsOf({
      marks: [
        bar({ x1: column(4), x2: column(6), y: column(0.5), color: BLUE }),
        errorBars({ x: column(5), y1: column(0.3), y2: column(0.7), color: RED, width: 2 }),
      ],
    });
    const type = (px: number, py: number) => chart.hit(px, py, 20)?.mark.type;
    expect([type(106, 130), type(100, 130), type(103, 61), type(100, 20)]).toEqual([
      'bar',
      'errorBars',
      'errorBars',
      undefined,
    ]);
    expect(chart.hit(100, 130, 20)).toMatchObject({ x: 5, y: 0.5, row: 0, distance: 0 });
    if (column === padded) expect(pixel(el, 100, 70, 1)).toEqual(RED_PIXEL);
  }
});

test('a cap over a bar leaves the bar focused by an x-mode tooltip', () => {
  const el = host();
  plot(el, {
    ...frame,
    dim: 0.2,
    marks: [
      bar({ x1: [1], x2: [3], y: [0.8], color: BLUE, label: 'b', group: 'b' }),
      line({ x: [0, 10], y: [0.05, 0.05], color: RED, width: 4, label: 'l', group: 'l' }),
      errorBars({ x: [2], y1: [0.5], y2: [0.7], color: GREEN, group: 'e' }),
    ],
    use: [tooltip({ mode: 'x', title: () => 'at', value: String })],
  });
  hover(el, 20, 30);
  expect(pixel(el, 15, 50)).toEqual([0, 0, 255, 255]);
  expect(pixel(el, 80, 95)[3]).toBeLessThan(100);
});

const xText = { mode: 'x', title: (x: number) => `x=${x}`, value: (y: number) => y.toFixed(2) } as const;

test('a11y() makes the plot a focusable group labelled by the description, with key help, a polite live region and the canvas hidden', () => {
  const el = host();
  const chart = plot(el, { ...frame, description: 'Orders fell', marks: twoLines(), use: [a11y(xText)] });
  const group = groupOf(el);
  expect(group.tabIndex).toBe(0);
  expect(group.getAttribute('aria-roledescription')).toBe('chart');
  expect(group.getAttribute('aria-label')).toBe('Orders fell');
  const help = document.getElementById(group.getAttribute('aria-describedby')!)!;
  expect(help.textContent).toContain('arrows step along x');
  expect(group.querySelector('[aria-live]')!.getAttribute('aria-live')).toBe('polite');
  expect(el.querySelector('canvas')!.getAttribute('aria-hidden')).toBe('true');
  chart.update({ description: 'Orders rose' });
  expect(group.getAttribute('aria-label')).toBe('Orders rose');
  const other = host();
  plot(other, { ...frame, marks: twoLines(), use: [a11y(xText)] });
  expect(groupOf(other).getAttribute('aria-label')).toBe('aa, bb');
  expect(groupOf(other).getAttribute('aria-describedby')).not.toBe(help.id);
});

test('without a11y() the plot has no group, no live region and a canvas that is not hidden', () => {
  const el = host();
  plot(el, { ...frame, marks: twoLines(), use: [tooltip(xText)] });
  expect(el.querySelector('[role=group], [aria-live], [tabindex]')).toBeNull();
  expect(el.querySelector('canvas')!.hasAttribute('aria-hidden')).toBe(false);
});

test('a11y() keys step along x, page, go to the ends, change series and drop the point, only while the plot has focus', async () => {
  const el = host();
  const a = line({
    x: Array.from({ length: 21 }, (_, i) => i / 2),
    y: Array.from({ length: 21 }, (_, i) => i * 0.04),
    color: RED,
    label: 'a',
  });
  const b = line({ x: [1, 3, 5, 7, 9], y: [0.9, 0.8, 0.7, 0.6, 0.5], color: RED, label: 'b' });
  plot(el, { ...frame, marks: [a, b], use: [a11y(xText)] });
  groupOf(el).focus();
  expect(await keys('{ArrowRight}')).toBe(true);
  expect(said(el)).toEqual(['x=0', 'a: 0.00', 'b: –']);
  await keys('{ArrowRight}');
  expect(said(el)).toEqual(['x=0.5', 'a: 0.04', 'b: –']);
  await keys('{ArrowRight}', '{ArrowLeft}');
  expect(said(el)).toEqual(['x=0.5', 'a: 0.04', 'b: –']);
  await keys('{Shift>}{ArrowRight}{/Shift}');
  expect(said(el)).toEqual(['x=1', 'a: 0.08', 'b: 0.90']);
  await keys('{End}');
  expect(said(el)).toEqual(['x=10', 'a: 0.80', 'b: –']);
  await keys('{Home}');
  expect(said(el)).toEqual(['x=0', 'a: 0.00', 'b: –']);
  await keys('{PageUp}');
  expect(said(el)).toEqual(['x=1', 'a: 0.08', 'b: 0.90', 'a, passed over: 0.04 to 0.04']);
  await keys('{PageUp}', '{PageDown}');
  expect(said(el)).toEqual(['x=1', 'a: 0.08', 'b: 0.90', 'a, passed over: 0.12 to 0.12']);
  await keys('{ArrowDown}');
  expect(said(el)).toEqual(['b', 'x=1', 'a: 0.08', 'b: 0.90']);
  await keys('{ArrowRight}');
  expect(said(el)).toEqual(['x=3', 'a: 0.24', 'b: 0.80']);
  await keys('{ArrowUp}', '{ArrowRight}');
  expect(said(el)).toEqual(['x=3.5', 'a: 0.28', 'b: 0.78']);
  expect(await keys('{Escape}')).toBe(true);
  expect(said(el)).toEqual([]);
  expect(await keys('{Escape}')).toBe(false);
  await keys('{ArrowRight}');
  expect(said(el)).toEqual(['x=0', 'a: 0.00', 'b: –']);
  groupOf(el).blur();
  for (const k of ['{ArrowRight}', '{PageDown}', '{End}', '{ArrowDown}', '{Escape}'])
    expect(await keys(k)).toBe(false);
  expect(said(el)).toEqual(['x=0', 'a: 0.00', 'b: –']);
});

test('with 100,000 rows in 400 px a Right press moves a pixel and names the least and greatest value passed over', async () => {
  const el = host();
  const n = 100_000;
  const y = new Float64Array(n).fill(0.5);
  y[100] = 0.95;
  y[150] = 0.05;
  const x = Float64Array.from({ length: n }, (_, i) => i);
  plot(el, {
    ...frame,
    width: 400,
    x: { domain: [0, n - 1], label: '' },
    marks: [line({ x, y, color: RED, label: 'a' })],
    use: [a11y(xText)],
  });
  groupOf(el).focus();
  await keys('{ArrowRight}', '{ArrowRight}');
  expect(said(el)).toEqual(['x=250', 'a: 0.50', 'a, passed over: 0.05 to 0.95']);
  await keys('{Shift>}{ArrowRight}{/Shift}');
  expect(said(el)).toEqual(['x=251', 'a: 0.50']);
});

test('two rows at one x are two Shift steps, each read with its own value', async () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: [line({ x: [0, 1, 1, 2], y: [0.1, 0.2, 0.6, 0.3], color: RED, label: 'a' })],
    use: [a11y(xText)],
  });
  groupOf(el).focus();
  await keys('{ArrowRight}', '{Shift>}{ArrowRight}{/Shift}');
  expect(said(el)).toEqual(['x=1', 'a: 0.20']);
  await keys('{Shift>}{ArrowRight}{/Shift}');
  expect(said(el)).toEqual(['x=1', 'a: 0.60']);
  await keys('{Shift>}{ArrowRight}{/Shift}');
  expect(said(el)).toEqual(['x=2', 'a: 0.30']);
});

test("a stacked area reads its band's thickness, and the extremes it passes over are of that thickness", async () => {
  const el = host();
  const n = 1000;
  const low = new Float64Array(n).fill(0.3);
  const high = new Float64Array(n).fill(0.1);
  high[5] = 0.4;
  const [under, over] = stack([low, high]);
  const x = Float64Array.from({ length: n }, (_, i) => i);
  plot(el, {
    ...frame,
    x: { domain: [0, n - 1], label: '' },
    marks: [
      area({ x, ...under!, color: RED, label: 'low' }),
      area({ x, ...over!, color: RED, label: 'high' }),
    ],
    use: [a11y(xText)],
  });
  groupOf(el).focus();
  await keys('{ArrowRight}', '{ArrowDown}');
  expect(said(el)).toEqual(['high', 'x=0', 'low: 0.30', 'high: 0.10']);
  await keys('{ArrowRight}');
  expect(said(el)).toEqual(['x=10', 'low: 0.30', 'high: 0.10', 'high, passed over: 0.10 to 0.40']);
});

test('the point stays on its series when a series before it is hidden', async () => {
  const el = host();
  const of = (label: string, y: number) =>
    line({ x: [0, 1, 2], y: [y, y + 0.1, y + 0.2], color: RED, label });
  const c = line({ x: [0, 0.5, 1, 1.5, 2], y: [0.6, 0.65, 0.7, 0.75, 0.8], color: RED, label: 'c' });
  const chart = plot(el, { ...frame, marks: [of('a', 0.1), of('b', 0.4), c], use: [a11y(xText)] });
  groupOf(el).focus();
  await keys('{ArrowRight}', '{ArrowDown}');
  expect(said(el)).toEqual(['b', 'x=0', 'a: 0.10', 'b: 0.40', 'c: 0.60']);
  chart.update({ hidden: ['a'] });
  await keys('{ArrowRight}');
  expect(said(el)).toEqual(['x=1', 'b: 0.50', 'c: 0.70']);
  await keys('{ArrowUp}');
  expect(said(el)).toEqual(['x=1', 'b: 0.50', 'c: 0.70']);
});

test('a one-row area on a log y reads its value from 0, as the tooltip does', async () => {
  const el = host();
  const y = log({ label: '', domain: [1, 1000] });
  plot(el, {
    ...frame,
    y,
    marks: [area({ x: [5], y: y.col([100]), color: RED, label: 'a' })],
    use: [a11y({ mode: 'x', title: (x: number) => `x=${x}`, value: (v: number) => v.toFixed(0) })],
  });
  groupOf(el).focus();
  await keys('{ArrowRight}');
  expect(said(el)).toEqual(['x=5', 'a: 100']);
});

test.each([false, true])('combo bars, stacked %s, read their own row and x', async stacked => {
  const el = host();
  const spec = comboChart.spec({
    data: { d: [0, 1, 2], a: [0.1, 0.2, 0.3], b: [0.4, 0.3, 0.2] },
    x: 'd',
    bars: ['a', 'b'],
    stack: stacked,
  });
  plot(el, { ...spec, ...frame, x: spec.x, y: spec.y, use: [a11y(xText)] });
  groupOf(el).focus();
  await keys('{ArrowRight}');
  expect(said(el)).toEqual(['x=0', 'a: 0.10', 'b: 0.40']);
  await keys('{ArrowRight}', '{ArrowDown}', '{ArrowRight}');
  expect(said(el)).toEqual(['x=2', 'a: 0.30', 'b: 0.20']);
});

test('the point stays on a stacked series when one stacked under it is hidden', async () => {
  const el = host();
  const of = (label: string) =>
    area({ key: label, x: [0, 1, 2], y: [0.1, 0.2, 0.3], stack: 's', color: RED, label });
  const chart = plot(el, { ...frame, marks: [of('a'), of('b'), of('c')], use: [a11y(xText)] });
  groupOf(el).focus();
  await keys('{ArrowRight}', '{ArrowDown}', '{ArrowDown}');
  expect(said(el)).toEqual(['c', 'x=0', 'a: 0.10', 'b: 0.10', 'c: 0.10']);
  chart.update({ hidden: ['a'] });
  await keys('{ArrowRight}');
  expect(said(el)).toEqual(['x=1', 'b: 0.20', 'c: 0.20']);
  await keys('{ArrowUp}');
  expect(said(el)).toEqual(['b', 'x=1', 'b: 0.20', 'c: 0.20']);
});

test('the keys start on the first series with a point in the x window, and up and down pass over series with none', async () => {
  const el = host();
  const of = (label: string, x: number[], y: number[]) => line({ x, y, color: RED, label });
  plot(el, {
    ...frame,
    x: { domain: [0, 10], label: '' },
    marks: [
      of('out', [20, 30], [0.1, 0.2]),
      of('a', [1, 2], [0.3, 0.4]),
      of('gaps', [1, 2], [NaN, NaN]),
      of('c', [1, 2], [0.5, 0.6]),
    ],
    use: [a11y(xText)],
  });
  groupOf(el).focus();
  await keys('{ArrowRight}');
  expect(said(el)).toEqual(['a', 'x=1', 'out: –', 'a: 0.30', 'gaps: –', 'c: 0.50']);
  await keys('{Home}');
  expect(said(el)).toEqual(['x=1', 'out: –', 'a: 0.30', 'gaps: –', 'c: 0.50']);
  await keys('{ArrowDown}');
  expect(said(el)).toEqual(['c', 'x=1', 'out: –', 'a: 0.30', 'gaps: –', 'c: 0.50']);
  await keys('{ArrowUp}');
  expect(said(el)).toEqual(['a', 'x=1', 'out: –', 'a: 0.30', 'gaps: –', 'c: 0.50']);
  await keys('{ArrowUp}');
  expect(said(el)).toEqual(['a', 'x=1', 'out: –', 'a: 0.30', 'gaps: –', 'c: 0.50']);
});

test('a mark that reads at x but gives no rows is not stepped, so the keys over it alone scroll the page', async () => {
  const el = host();
  const x = [1, 2];
  const y = [0.3, 0.4];
  const unrowed = { ...line({ x, y, color: RED, label: 'u' }), channels: { x: [x], y: [y, y] } };
  const chart = plot(el, { ...frame, marks: [unrowed], use: [a11y(xText)] });
  groupOf(el).focus();
  for (const k of ['{ArrowRight}', '{Home}', '{ArrowDown}']) expect(await keys(k)).toBe(false);
  expect(said(el)).toEqual([]);
  chart.update({ marks: [unrowed, line({ x, y: [0.5, 0.6], color: RED, label: 'a' })] });
  expect(await keys('{ArrowRight}')).toBe(true);
  expect(said(el)).toEqual(['x=1', 'u: 0.30', 'a: 0.50']);
  expect(await keys('{ArrowUp}')).toBe(true);
  expect(said(el)).toEqual(['x=1', 'u: 0.30', 'a: 0.50']);
});

test('series that share a label are named with their place among them as up and down move between them', async () => {
  const el = host();
  const of = (label: string, group: string, y: number) =>
    line({ x: [0, 1], y: [y, y], color: RED, label, group });
  const chart = plot(el, {
    ...frame,
    marks: [of('Total', 't1', 0.1), of('Total', 't2', 0.2), of('Total', 't3', 0.3), of('Other', 'o', 0.4)],
    use: [a11y(xText)],
  });
  const lines = ['x=0', 'Total: 0.10', 'Total: 0.20', 'Total: 0.30', 'Other: 0.40'];
  groupOf(el).focus();
  await keys('{ArrowRight}', '{ArrowDown}');
  expect(said(el)).toEqual(['Total, 2 of 3', ...lines]);
  await keys('{ArrowDown}');
  expect(said(el)).toEqual(['Total, 3 of 3', ...lines]);
  await keys('{ArrowDown}');
  expect(said(el)).toEqual(['Other', ...lines]);
  chart.update({ hidden: ['t1'] });
  await keys('{ArrowUp}');
  expect(said(el)).toEqual(['Total, 2 of 2', 'x=0', 'Total: 0.20', 'Total: 0.30', 'Other: 0.40']);

  const blank = host();
  plot(blank, { ...frame, marks: [of('', 'b1', 0.1), of('', 'b2', 0.2)], use: [a11y(xText)] });
  groupOf(blank).focus();
  await keys('{ArrowRight}', '{ArrowDown}');
  expect(said(blank)).toEqual(['', 'x=0', ': 0.10', ': 0.20']);
});

test('a band row with one edge missing is a gap the keys step over', async () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: [area({ x: [0, 1, 2], y1: [0.1, NaN, 0.2], y2: [0.3, 0.6, 0.5], color: RED, label: 'a' })],
    use: [a11y(xText)],
  });
  groupOf(el).focus();
  await keys('{ArrowRight}', '{Shift>}{ArrowRight}{/Shift}');
  expect(said(el)).toEqual(['x=2', 'a: 0.30']);
});

const ringOf = (el: HTMLElement) =>
  [...el.querySelectorAll('div')].find(d => d.style.borderRadius === '50%')!;
/** The CSS pixel of the ring's centre in the chart, or null while it is hidden. */
const ringAt = (el: HTMLElement) => {
  const ring = ringOf(el);
  if (ring.style.display === 'none') return null;
  const r = ring.getBoundingClientRect();
  const box = el.firstElementChild!.getBoundingClientRect();
  return [r.left + r.width / 2 - box.left, r.top + r.height / 2 - box.top];
};
const keyedLines = () => [
  line({
    key: 'a',
    x: [2, 4, 6, 8],
    y: [0.25, 0.25, 0.25, 0.25],
    color: RED,
    width: 4,
    label: 'aa',
    group: 'aa',
  }),
  line({
    key: 'b',
    x: [2, 4, 6, 8],
    y: [0.75, 0.75, 0.75, 0.75],
    color: RED,
    width: 4,
    label: 'bb',
    group: 'bb',
  }),
];
const keyedChart = (options: Partial<Options> = {}) => {
  const el = host();
  let internals!: Internals;
  const onHover = vi.fn<(hover: Hover | null) => void>();
  const chart = plot(el, {
    ...frame,
    dim: 0.3,
    marks: keyedLines(),
    onHover,
    use: [tooltip(xText), a11y(xText), grab(c => (internals = c))],
    ...options,
  });
  const strength = () => [pixel(el, 50, internals.yPx(0.25))[3], pixel(el, 50, internals.yPx(0.75))[3]];
  const last = () => onHover.mock.lastCall![0];
  groupOf(el).focus();
  return { el, chart, onHover, last, strength };
};

test('a key press puts the ring, the tooltip, the crosshair and the dimming on its point, over a resting mouse', async () => {
  const { el, strength } = keyedChart();
  hover(el, 70, 50);
  expect(tipText(el)[0]).toBe('x=7');
  expect(ringAt(el)).toBeNull();
  await keys('{ArrowRight}');
  expect(ringAt(el)).toEqual([20, 75]);
  expect(tipText(el)).toEqual(['x=2', 'aa: 0.25', 'bb: 0.75']);
  expect(tipText(el)).toEqual(said(el));
  expect(crossOf(el).style.left).toBe('20px');
  expect(strength()[0]).toBe(255);
  expect(strength()[1]).toBeLessThan(100);
  await keys('{ArrowDown}');
  expect(ringAt(el)).toEqual([20, 25]);
  expect(strength()[0]).toBeLessThan(100);
  expect(strength()[1]).toBe(255);
});

test("the keyboard point wins over the app's pointer, which shows again after Escape", async () => {
  const { el, chart } = keyedChart();
  chart.update({ pointer: { x: 9 } });
  expect(tipText(el)[0]).toBe('x=9');
  await keys('{ArrowRight}', '{ArrowRight}');
  expect(tipText(el)).toEqual(['x=4', 'aa: 0.25', 'bb: 0.75']);
  chart.update({ pointer: { x: 8 } });
  expect(tipText(el)[0]).toBe('x=4');
  expect(crossOf(el).style.left).toBe('40px');
  await keys('{Escape}');
  expect(tipText(el)[0]).toBe('x=8');
  expect(ringAt(el)).toBeNull();
});

test('a pointer that moves takes the point over, one at rest does not, and a later key press takes it back from where it was', async () => {
  const { el, last } = keyedChart();
  hover(el, 70, 50);
  await keys('{ArrowRight}');
  expect(last()).toEqual({ px: 20, py: 75, hit: null });
  hover(el, 70, 50);
  expect(tipText(el)[0]).toBe('x=2');
  expect(ringAt(el)).toEqual([20, 75]);
  hover(el, 71, 50);
  expect(tipText(el)[0]).toBe('x=7.1');
  expect(ringAt(el)).toBeNull();
  expect(last()).toEqual({ px: 71, py: 50, hit: null });
  await keys('{ArrowRight}');
  expect(tipText(el)[0]).toBe('x=4');
  expect(ringAt(el)).toEqual([40, 75]);
  expect(last()).toEqual({ px: 40, py: 75, hit: null });
  el.firstElementChild!.dispatchEvent(new PointerEvent('pointerdown', at(el, 71, 50)));
  expect(tipText(el)[0]).toBe('x=7.1');
  expect(ringAt(el)).toBeNull();
});

test("onHover gets the keyed row's hit where its mark answers the row lookup", async () => {
  const el = host();
  const onHover = vi.fn<(hover: Hover | null) => void>();
  const spec = comboChart.spec({ data: { d: [0, 1, 2], a: [0.1, 0.2, 0.3] }, x: 'd', bars: ['a'] });
  let internals!: Internals;
  plot(el, {
    ...spec,
    ...frame,
    x: spec.x,
    y: spec.y,
    onHover,
    use: [a11y(xText), grab(c => (internals = c))],
  });
  groupOf(el).focus();
  await keys('{ArrowRight}', '{ArrowRight}');
  const hover = onHover.mock.lastCall![0]!;
  expect(hover.hit).toMatchObject({ row: 1, x: about(1), y: about(0.2) });
  const placed = internals.row(
    internals.marks().find(k => k.type === 'bar')!,
    1,
  )!;
  expect([hover.px, hover.py]).toEqual([placed.px, placed.py]);
  expect(ringAt(el)).toEqual([expect.closeTo(hover.px, 1), expect.closeTo(hover.py, 1)]);
});

test("a dodged bar's ring and onHover stand on that bar, not on its category's middle", async () => {
  const el = host();
  const onHover = vi.fn<(hover: Hover | null) => void>();
  const spec = comboChart.spec({
    data: { d: [0, 1, 2], a: [0.1, 0.2, 0.3], b: [0.4, 0.5, 0.6] },
    x: 'd',
    bars: ['a', 'b'],
  });
  plot(el, { ...spec, ...frame, x: spec.x, y: spec.y, onHover, use: [a11y(xText)] });
  groupOf(el).focus();
  await keys('{ArrowRight}', '{ArrowRight}');
  const a = onHover.mock.lastCall![0]!;
  await keys('{ArrowDown}');
  const b = onHover.mock.lastCall![0]!;
  expect(a.hit).toMatchObject({ row: 1, y: about(0.2) });
  expect(b.hit).toMatchObject({ row: 1, y: about(0.5) });
  expect(a.px).toBeLessThan(50);
  expect(b.px).toBeGreaterThan(50);
  expect(ringAt(el)).toEqual([expect.closeTo(b.px, 1), expect.closeTo(b.py, 1)]);
});

test('with a fixed y domain the keys step over a point drawn above the plot', async () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: [line({ x: [2, 4, 6], y: [0.25, 2, 0.25], color: RED, label: 'a' })],
    use: [a11y(xText)],
  });
  groupOf(el).focus();
  await keys('{ArrowRight}', '{ArrowRight}');
  expect(said(el)).toEqual(['x=6', 'a: 0.25']);
  await keys('{ArrowLeft}');
  expect(said(el)[0]).toBe('x=2');
});

test("new data at the keyboard point reads the row's new value in the live region, as in the tooltip", async () => {
  const { el, chart } = keyedChart();
  await keys('{ArrowRight}');
  expect(said(el)).toEqual(['x=2', 'aa: 0.25', 'bb: 0.75']);
  const [, b] = keyedLines();
  chart.update({
    marks: [line({ key: 'a', x: [2, 4], y: [0.5, 0.5], color: RED, label: 'aa', group: 'aa' }), b!],
  });
  expect(said(el)).toEqual(['x=2', 'aa: 0.50', 'bb: 0.75']);
  expect(said(el)).toEqual(tipText(el));
});

test('a zoom or new data keeps the keyboard point where its row is still drawn and drops it where not', async () => {
  const { el, chart, onHover, last } = keyedChart();
  await keys('{ArrowRight}');
  expect(last()).toEqual({ px: 20, py: 75, hit: null });
  chart.update({ view: { x: [0, 5] } });
  expect(last()).toEqual({ px: 40, py: 75, hit: null });
  expect(ringAt(el)).toEqual([40, 75]);
  expect(crossOf(el).style.left).toBe('40px');
  chart.update({ view: { x: [3, 10] } });
  expect(last()).toBeNull();
  expect(ringAt(el)).toBeNull();
  expect(tipOf(el)()).toBe(false);
  chart.update({ view: undefined });
  expect(last()).toEqual({ px: 20, py: 75, hit: null });
  onHover.mockClear();
  chart.update({ dim: 0.5 });
  expect(onHover).not.toHaveBeenCalled();
  const [, b] = keyedLines();
  chart.update({
    marks: [line({ key: 'a', x: [2, 4], y: [0.5, 0.5], color: RED, label: 'aa', group: 'aa' }), b!],
  });
  expect(last()).toEqual({ px: 20, py: 50, hit: null });
  expect(tipText(el)).toEqual(['x=2', 'aa: 0.50', 'bb: 0.75']);
  chart.update({ marks: [line({ key: 'a', x: [2], y: [0.5], color: RED, label: 'aa' }), b!] });
  expect(last()).toEqual({ px: 20, py: 50, hit: null });
  chart.update({ marks: [line({ key: 'a', x: [5], y: [0.5], color: RED, label: 'aa' }), b!] });
  expect(last()).toEqual({ px: 50, py: 50, hit: null });
  chart.update({ marks: [b!] });
  expect(last()).toBeNull();
  expect(tipOf(el)()).toBe(false);
});

test('a key press lets a pinned tooltip go', async () => {
  const { el } = keyedChart();
  hover(el, 70, 50);
  el.firstElementChild!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  el.firstElementChild!.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
  expect(tipText(el)[0]).toBe('x=7');
  await keys('{ArrowRight}');
  expect(tipText(el)[0]).toBe('x=2');
  await keys('{Escape}');
  expect(tipOf(el)()).toBe(false);
});

const nearText = {
  mode: 'nearest',
  text: (label: string, x: number, y: number, row?: number) => `${label} ${x} ${y} row ${row}`,
} as const;

test.each<(typeof ROW_MARKS)[number]>([
  ...ROW_MARKS,
  [
    'tick scatter',
    { marks: [ticks({ x: [2, 5, 20, 8], y: [0.5, 0.25, 0.5, 0.75], size: 3, color: RED })] },
    [0, 1, 3],
    [2],
  ],
])(
  "a11y() steps the rows of %s in order, passing those not drawn, and reads the tooltip's text there",
  async (_, options, rows) => {
    const onHover = vi.fn<(hover: Hover | null) => void>();
    const { el, chart } = internalsOf({ ...options, onHover, use: [tooltip(nearText), a11y(nearText)] });
    const mark = chart.marks().find(k => chart.row(k, rows[0]!) !== null)!;
    groupOf(el).focus();
    const step = async (key: string, i: number) => {
      expect(await keys(key)).toBe(true);
      const placed = chart.row(mark, i)!;
      expect(said(el)).toEqual([nearest(chart, nearText, { ...placed, mark }).text]);
      expect(said(el)[0]).toMatch(new RegExp(` row ${i}$`));
      expect(tipText(el)).toEqual(said(el));
      const hover = onHover.mock.lastCall![0]!;
      expect([hover.px, hover.py]).toEqual([placed.px, placed.py]);
      expect(hover.hit).toMatchObject({ row: i, x: placed.x, y: placed.y, mark: { color: mark.color } });
      expect(ringAt(el)).toEqual([expect.closeTo(placed.px, 1), expect.closeTo(placed.py, 1)]);
    };
    for (const i of rows) await step('{ArrowRight}', i);
    await step('{ArrowRight}', rows.at(-1)!);
    for (const i of rows.slice(0, -1).reverse()) await step('{ArrowLeft}', i);
    await step('{End}', rows.at(-1)!);
    await step('{Home}', rows[0]!);
  },
);

test.each([2, 20_000])(
  'two of %i dots on one pixel are two key steps, and onHover reports each row',
  async n => {
    const onHover = vi.fn<(hover: Hover | null) => void>();
    const { el } = internalsOf({ marks: [pile(n)], onHover, use: [a11y(nearText)] });
    groupOf(el).focus();
    const row = () => onHover.mock.lastCall![0]!.hit;
    await keys('{ArrowRight}');
    expect(row()).toMatchObject({ row: 0, px: 100, py: 100 });
    await keys('{ArrowRight}');
    expect(row()).toMatchObject({ row: 1, px: 100, py: 100 });
    expect(said(el)).toEqual([' 5 0.5 row 1']);
    await keys('{ArrowLeft}');
    expect(row()).toMatchObject({ row: 0, px: 100, py: 100 });
  },
);

test('a11y() in mode nearest passes a row that is not drawn, pages a tenth of the rows and changes mark with up and down', async () => {
  const el = host();
  const x = Array.from({ length: 21 }, (_, i) => i / 2);
  plot(el, {
    ...frame,
    marks: [
      dots({ x, y: x.map((_, i) => (i === 3 ? NaN : 0.5)), r: x.map(() => 3), color: RED, label: 'p' }),
      dots({ x: [1, 2], y: [0.25, 0.25], r: [3, 3], color: BLUE, label: 'q' }),
    ],
    use: [a11y(nearText)],
  });
  groupOf(el).focus();
  await keys('{ArrowRight}', '{ArrowRight}', '{ArrowRight}');
  expect(said(el)).toEqual(['p 1 0.5 row 2']);
  await keys('{ArrowRight}');
  expect(said(el)).toEqual(['p 2 0.5 row 4']);
  await keys('{PageUp}');
  expect(said(el)).toEqual(['p 3.5 0.5 row 7']);
  await keys('{PageDown}');
  expect(said(el)).toEqual(['p 2 0.5 row 4']);
  await keys('{ArrowDown}');
  expect(said(el)).toEqual(['q', 'q 2 0.25 row 1']);
  expect(await keys('{ArrowDown}')).toBe(true);
  expect(said(el)).toEqual(['q', 'q 2 0.25 row 1']);
  await keys('{ArrowUp}');
  expect(said(el)).toEqual(['p', 'p 2 0.5 row 4']);
});

test('a11y() in mode nearest changes mark from where the keyed row was last drawn after an update stops drawing it', async () => {
  const el = host();
  const p = (y0: number) => dots({ key: 'p', x: [1, 2], y: [y0, 0.5], r: [3, 3], color: RED, label: 'p' });
  const q = dots({ x: [1, 2], y: [0.25, 0.25], r: [3, 3], color: BLUE, label: 'q' });
  const chart = plot(el, { ...frame, marks: [p(0.5), q], use: [a11y(nearText)] });
  groupOf(el).focus();
  await keys('{ArrowRight}');
  expect(said(el)).toEqual(['p 1 0.5 row 0']);
  chart.update({ marks: [p(NaN), q] });
  expect(await keys('{ArrowDown}')).toBe(true);
  expect(said(el)).toEqual(['q', 'q 1 0.25 row 0']);
});

test('a11y() in mode nearest steps the new marks after the app updates the chart from onHover', async () => {
  const el = host();
  const p = (y: number) =>
    dots({ key: 'p', x: [1, 2, 3], y: [y, y, y], r: [3, 3, 3], color: RED, label: 'p' });
  let updated = false;
  const chart = plot(el, {
    ...frame,
    marks: [p(0.5)],
    onHover: () => {
      if (updated) return;
      updated = true;
      chart.update({ marks: [p(0.25)] });
    },
    use: [a11y(nearText)],
  });
  groupOf(el).focus();
  await keys('{ArrowRight}');
  expect(updated).toBe(true);
  expect(await keys('{ArrowRight}')).toBe(true);
  expect(said(el)).toEqual(['p 2 0.25 row 1']);
});

test('a11y() in mode nearest makes no row lookups for a key it does not step on, and scans a mark with no row drawn once per redraw', async () => {
  const { el, chart } = internalsOf({
    marks: [
      line({ x: [0, 5, 10], y: [0.2, 0.4, 0.6], color: BLUE, label: 'l' }),
      dots({ x: [2, 5], y: [0.5, 0.5], r: [3, 3], color: RED, label: 'p' }),
    ],
    use: [a11y(nearText)],
  });
  const [flatLine] = chart.marks();
  const row = vi.spyOn(chart, 'row');
  groupOf(el).focus();
  expect(await keys('a')).toBe(false);
  expect(row).not.toHaveBeenCalled();
  await keys('{ArrowRight}');
  expect(said(el)).toEqual(['p 2 0.5 row 0']);
  row.mockClear();
  await keys('{ArrowRight}');
  expect(said(el)).toEqual(['p 5 0.5 row 1']);
  expect(row.mock.calls.filter(([k]) => k === flatLine)).toEqual([]);
});

test('a11y() over a mark that answers neither lookup keeps the labelled group, with no stepping', async () => {
  const el = host();
  plot(el, { ...frame, description: 'Flat', marks: [flat(0.5)], use: [a11y(nearText)] });
  const group = groupOf(el);
  group.focus();
  expect(document.activeElement).toBe(group);
  expect(group.getAttribute('aria-label')).toBe('Flat');
  expect(await keys('{ArrowRight}')).toBe(false);
  expect(await keys('{End}')).toBe(false);
  expect(said(el)).toEqual([]);
  expect(ringAt(el)).toBeNull();
});

const ab = () => [
  line({ x: [0, 5, 10], y: [0.25, 0.5, 0.75], color: RED, label: 'a' }),
  line({ x: [0, 10], y: [1, 0], color: RED, label: 'b', group: 'b' }),
];

test('table() is a button in the tab order, hidden until focused, that shows the values by x and closes on a second press or Escape', async () => {
  const el = host();
  plot(el, { ...frame, description: 'Orders', marks: ab(), use: [table(xText)] });
  const button = viewData(el);
  expect(button.textContent).toBe('View data');
  expect(getComputedStyle(button).clipPath).toBe('inset(50%)');
  expect(dataOf(el)).toBeNull();
  const before = el.parentNode!.insertBefore(document.createElement('button'), el);
  before.focus();
  await userEvent.tab();
  expect(document.activeElement).toBe(button);
  expect(getComputedStyle(button).clipPath).toBe('none');
  await userEvent.keyboard('{Enter}');
  expect(dataOf(el)).toEqual({
    caption: 'Orders',
    head: ['', 'a', 'b'],
    body: [
      ['x=0', '0.25', '1.00'],
      ['x=5', '0.50', ''],
      ['x=10', '0.75', '0.00'],
    ],
  });
  expect(button.getAttribute('aria-expanded')).toBe('true');
  await userEvent.keyboard('{Enter}');
  expect(dataOf(el)).toBeNull();
  expect(document.activeElement).toBe(button);
  await userEvent.keyboard('{Enter}');
  expect(dataOf(el)).not.toBeNull();
  await userEvent.keyboard('{Escape}');
  expect(dataOf(el)).toBeNull();
  expect(document.activeElement).toBe(button);
  before.focus();
  expect(getComputedStyle(button).clipPath).toBe('inset(50%)');
});

test("table() heads x with its x option, such as the x axis's label", () => {
  const el = host();
  plot(el, { ...frame, x: { ...frame.x, label: 'Date' }, marks: ab(), use: [table(xText, { x: 'Date' })] });
  viewData(el).click();
  expect(dataOf(el)!.head).toEqual(['Date', 'a', 'b']);
});

test('table() takes its button text from label, and a formatter text goes whole into one cell', () => {
  const el = host();
  const odd = { mode: 'x', title: () => '1,5: ok', value: () => '1,5: ok' } as const;
  plot(el, { ...frame, marks: ab(), use: [table(odd, { label: 'Numbers' })] });
  expect(viewData(el).textContent).toBe('Numbers');
  viewData(el).click();
  expect(dataOf(el)!.body[0]).toEqual(['1,5: ok', '1,5: ok', '1,5: ok']);
});

test('table() shows 100 rows a page with previous and next, the window shown, no hidden series and no rows without data', () => {
  const el = host();
  let internals!: Internals;
  const n = 250;
  const long = line({
    x: Array.from({ length: n }, (_, i) => i),
    y: Array.from({ length: n }, () => 0.5),
    color: RED,
    label: 'a',
  });
  const chart = plot(el, {
    ...frame,
    x: { domain: [0, n - 1], label: '' },
    marks: [long, line({ x: [0, 1], y: [0, 0], color: RED, label: 'b', group: 'b' })],
    hidden: ['b'],
    use: [table(xText), grab(c => (internals = c))],
  });
  viewData(el).click();
  const nav = (name: string) => [...el.querySelectorAll('button')].find(b => b.textContent === name)!;
  const firsts = () => dataOf(el)!.body.map(r => r[0]);
  expect(dataOf(el)!.head).toEqual(['', 'a']);
  expect(dataOf(el)!.body).toHaveLength(100);
  expect(nav('Previous').disabled).toBe(true);
  expect(nav('Next').checkVisibility()).toBe(true);
  nav('Next').click();
  expect(firsts()[0]).toBe('x=100');
  nav('Next').click();
  expect(firsts()).toEqual(Array.from({ length: 50 }, (_, i) => `x=${200 + i}`));
  expect(nav('Next').disabled).toBe(true);
  nav('Previous').click();
  expect(firsts()[0]).toBe('x=100');
  internals.propose({ x: [2, 4] });
  expect(firsts()).toEqual(['x=2', 'x=3', 'x=4']);
  expect(nav('Next').closest('[hidden]')).not.toBeNull();
  expect(nav('Next').checkVisibility()).toBe(false);
  chart.update({ marks: [] });
  expect(dataOf(el)!.body).toEqual([]);
});

test("table() with an app's own text in mode nearest shows that text in one cell a row", () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: [dots({ x: [2, 8], y: [0.5, 0.25], r: [3, 3], color: RED })],
    use: [table(nearText)],
  });
  viewData(el).click();
  expect(dataOf(el)).toMatchObject({ head: [''], body: [[' 2 0.5 row 0'], [' 8 0.25 row 1']] });
});

test('table() in mode nearest with no key gives an unlabelled and a blank-labelled series one blank column, and a key two', () => {
  const marks = () => [
    dots({ x: [2], y: [0.5], r: [3], color: RED }),
    dots({ x: [8], y: [0.25], r: [3], color: RED, label: '' }),
  ];
  const text = (label: string, x: number) => `${label}x=${x}`;
  const el = host();
  plot(el, { ...frame, marks: marks(), use: [table({ mode: 'nearest', text })] });
  viewData(el).click();
  expect(dataOf(el)).toMatchObject({ head: [''], body: [['x=2'], ['x=8']] });
  const keyed = host();
  plot(keyed, { ...frame, marks: marks(), use: [tabled({ mode: 'nearest', text, key: x => x })] });
  viewData(keyed).click();
  expect(dataOf(keyed)).toMatchObject({
    head: ['', ''],
    body: [
      ['x=2', ''],
      ['', 'x=8'],
    ],
  });
});

test('table() formats nothing while closed, a page of rows when opened and one more page for next', () => {
  const el = host();
  const n = 100_000;
  const value = vi.fn((y: number) => y.toFixed(2));
  const title = vi.fn((x: number) => `x=${x}`);
  const xs = Float64Array.from({ length: n }, (_, i) => i);
  const chart = plot(el, {
    ...frame,
    x: { domain: [0, n - 1], label: '' },
    marks: [line({ x: xs, y: new Float64Array(n).fill(0.5), color: RED, label: 'a' })],
    use: [table({ mode: 'x', title, value })],
  });
  chart.update({ y: { domain: [0, 2], label: '' } });
  expect(value.mock.calls.length + title.mock.calls.length).toBe(0);
  viewData(el).click();
  expect(value).toHaveBeenCalledTimes(100);
  expect(title).toHaveBeenCalledTimes(100);
  [...el.querySelectorAll('button')].find(b => b.textContent === 'Next')!.click();
  expect(value).toHaveBeenCalledTimes(200);
  expect(dataOf(el)!.body[0]).toEqual(['x=100', '0.50']);
});

test('table() in mode nearest over two marks formats a page of rows when opened, on update and for next', () => {
  const n = 10_000;
  const xs = Float64Array.from({ length: n }, (_, i) => (i * 10) / n);
  const two = (label: string) => [
    dots({ x: xs, y: new Float64Array(n).fill(0.5), r: new Float64Array(n).fill(1), color: RED, label: 'a' }),
    dots({ x: xs, y: new Float64Array(n).fill(0.25), r: new Float64Array(n).fill(1), color: RED, label }),
  ];
  const text = vi.fn((label: string, x: number, y: number) => `${label} ${x} ${y}`);
  const cells = vi.fn((label: string, x: number, y: number) => [
    { header: 'x', value: String(x) },
    { header: label, value: String(y) },
  ]);
  const el = host();
  const chart = plot(el, {
    ...frame,
    marks: two('b'),
    use: [tabled({ mode: 'nearest', text, cells, key: x => x })],
  });
  chart.update({ y: { domain: [0, 2], label: '' } });
  expect(text.mock.calls.length + cells.mock.calls.length).toBe(0);
  viewData(el).click();
  // A page of 100 lines, two rows each, and each mark's first row to set the columns.
  expect(cells).toHaveBeenCalledTimes(202);
  expect(dataOf(el)!.body[1]).toEqual(['0.001', '0.5', '0.25']);
  chart.update({ y: { domain: [0, 1], label: '' } });
  expect(cells).toHaveBeenCalledTimes(404);
  [...el.querySelectorAll('button')].find(b => b.textContent === 'Next')!.click();
  expect(cells).toHaveBeenCalledTimes(606);

  const own = host();
  const said = vi.fn((label: string, x: number) => `${label} ${x}`);
  plot(own, { ...frame, marks: two('a'), use: [table({ mode: 'nearest', text: said })] });
  viewData(own).click();
  expect(said).toHaveBeenCalledTimes(100 + 2);
});

test('table() gives an x a series reads twice two rows, each reading on its own row and none under another x', () => {
  const el = host();
  const a = line({ x: [1, 1, 3], y: [0.1, 0.2, 0.3], color: RED, label: 'A' });
  const b = line({ x: [2, 3], y: [0.5, 0.6], color: RED, label: 'B', group: 'B' });
  plot(el, { ...frame, marks: [a, b], use: [table(xText)] });
  viewData(el).click();
  expect(dataOf(el)!.body).toEqual([
    ['x=1', '0.10', ''],
    ['x=1', '0.20', ''],
    ['x=2', '', '0.50'],
    ['x=3', '0.30', '0.60'],
  ]);
});

test('table() in mode x gives a mark that reads at x but gives no rows no column', () => {
  const el = host();
  const x = [1, 2];
  const y = [0.3, 0.4];
  const unrowed = { ...line({ x, y, color: RED, label: 'u' }), channels: { x: [x], y: [y, y] } };
  plot(el, {
    ...frame,
    marks: [unrowed, line({ x, y: [0.5, 0.6], color: RED, label: 'a' })],
    use: [table(xText)],
  });
  viewData(el).click();
  expect(dataOf(el)).toMatchObject({
    head: ['', 'a'],
    body: [
      ['x=1', '0.50'],
      ['x=2', '0.60'],
    ],
  });
});

const WHITE = [255, 255, 255, 255];
const flatIn = (y: number, color: string) => line({ x: [0, 10], y: [y, y], curve: 'step', color, width: 4 });
const sameImage = (a: Uint8ClampedArray, b: Uint8ClampedArray) =>
  a.length === b.length && a.every((v, i) => v === b[i]);
const inBox = (
  png: Awaited<ReturnType<typeof decode>>,
  r: { left: number; top: number; right: number; bottom: number },
) => {
  const seen: number[][] = [];
  for (let y = Math.ceil(r.top); y < Math.floor(r.bottom); y++)
    for (let x = Math.ceil(r.left); x < Math.floor(r.right); x++) seen.push(png.at(x, y));
  return seen;
};
const boxIn = (el: HTMLElement, e: Element) => {
  const [o, r] = [el.firstElementChild!.getBoundingClientRect(), e.getBoundingClientRect()];
  return { left: r.left - o.left, top: r.top - o.top, right: r.right - o.left, bottom: r.bottom - o.top };
};
const inky = (p: number[]) => p[3]! > 0 && p[0]! + p[1]! + p[2]! < 600;

test('toBlob resolves a PNG of the chart at its CSS size times scale, the line in its colour, on the theme surface', async () => {
  const el = host();
  const chart = plot(el, { ...frame, marks: [flat(0.5)] });
  const blob = await toBlob(chart, { scale: 2 });
  expect(blob.type).toBe('image/png');
  const png = await decode(blob);
  expect([png.width, png.height]).toEqual([200, 200]);
  expect(png.at(100, 100)).toEqual(RED_PIXEL);
  expect(png.at(100, 20)).toEqual(WHITE);
});

test('toBlob draws the y tick labels and the legend swatches', async () => {
  const el = host();
  const chart = plot(el, {
    width: 300,
    height: 200,
    marks: [line({ x: [0, 10], y: [0, 1], color: RED, width: 2, label: 'a' })],
    use: [legend()],
  });
  const png = await decode(await toBlob(chart, { scale: 1 }));
  const root = el.firstElementChild!;
  const tick = [...root.querySelectorAll('div')].find(d => d.style.transform === 'translate(-100%, -50%)')!;
  expect(inBox(png, boxIn(el, tick)).some(inky)).toBe(true);
  const swatch = [...root.querySelectorAll('span')].find(s => s.style.backgroundColor)!;
  const r = boxIn(el, swatch);
  expect(png.at((r.left + r.right) / 2, (r.top + r.bottom) / 2)).toEqual(RED_PIXEL);
});

test('toBlob draws the outlines of slices and an outlined legend swatch', async () => {
  const el = host();
  let inside!: Internals;
  const chart = plot(el, {
    ...ringed,
    height: 130,
    marks: [
      arcs({ values: [1, 1], colors: ['none', BLUE], labels: ['a', 'b'], stroke: GREEN, strokeWidth: 2 }),
    ],
    use: [legend(), c => ((inside = c), { destroy() {} })],
  });
  const png = await decode(await toBlob(chart, { scale: 1 }));
  const swatch = el.querySelector<HTMLElement>('span > span')!;
  const r = boxIn(el, swatch);
  const middle = (r.top + r.bottom) / 2;
  expect(inBox(png, r).some(([red, green, blue]) => green === 255 && red! < 100 && blue! < 100)).toBe(true);
  expect(png.at((r.left + r.right) / 2, middle)).toEqual(WHITE);
  const { top, bottom, right } = inside.margin();
  const [x, y] = [100 - right - 1, (top + 130 - bottom) / 2];
  expect([png.at(x, y), png.at(x - 20, y)]).toEqual([GREEN_PIXEL, WHITE]);
});

test('toBlob draws the dashed swatch of a dashed line', async () => {
  const el = host();
  const chart = plot(el, {
    width: 300,
    height: 200,
    marks: [line({ x: [0, 10], y: [0, 1], color: RED, width: 2, dash: [4, 4], label: 'a' })],
    use: [legend()],
  });
  const png = await decode(await toBlob(chart, { scale: 1 }));
  const r = boxIn(el, el.querySelector<HTMLElement>('span > span')!);
  const row = Math.floor(r.bottom - 1);
  const red = inBox(png, { ...r, top: row, bottom: row + 1 }).map(
    ([red, green, blue]) => red! > 200 && green! < 100 && blue! < 100,
  );
  expect([red.some(Boolean), red.some(on => !on)]).toEqual([true, true]);
  expect(png.at((r.left + r.right) / 2, r.top + 1)).toEqual(WHITE);
});

/** Offsets from the middle of a dot of radius 20 inside its glyph, and inside the circle but outside the glyph. */
const GLYPH_SAMPLES = {
  square: {
    inside: [
      [0, 0],
      [12, 12],
      [-12, -12],
      [0, -12],
    ],
    outside: [
      [0, -17],
      [17, 3],
      [-17, -3],
    ],
  },
  triangle: {
    inside: [
      [0, 0],
      [0, -16],
      [0, 7],
    ],
    outside: [
      [0, 16],
      [0, 13],
      [-12, -8],
      [12, -8],
    ],
  },
  star: {
    inside: [
      [0, 0],
      [0, -14],
      [0, 7],
    ],
    outside: [
      [0, 14],
      [8.82, -12.14],
      [-8.82, -12.14],
    ],
  },
} as const;

/** A dot of radius r at the middle of the frame, n times over, so 20,000 and more draw on WebGL. */
const glyphs = (n: number, o: Partial<Parameters<typeof dots>[0]> = {}, r = 20) =>
  dots({
    x: new Float64Array(n).fill(5),
    y: new Float64Array(n).fill(0.5),
    r: new Float64Array(n).fill(r),
    color: RED,
    ...o,
  });

test.each(Object.entries(GLYPH_SAMPLES))(
  'a %s dot fills its glyph and leaves the rest of its circle empty, on the canvas and on WebGL alike',
  (shape, { inside, outside }) => {
    for (const [n, nth] of [
      [1, 0],
      [20_000, 1],
    ] as const) {
      const el = host();
      plot(el, { ...frame, marks: [glyphs(n, { shape: shape as 'square' })] });
      expect(el.querySelectorAll('canvas'), shape).toHaveLength(nth + 1);
      for (const [dx, dy] of inside)
        expect(pixel(el, 50 + dx, 50 + dy, nth), `${shape} ${n} ${dx},${dy}`).toEqual(RED_PIXEL);
      for (const [dx, dy] of outside)
        expect(pixel(el, 50 + dx, 50 + dy, nth)[3], `${shape} ${n} ${dx},${dy}`).toBe(0);
    }
  },
);

test("shape 'circle' draws the pixels of a dot with no shape, on the canvas and on WebGL", () => {
  for (const n of [1, 20_000]) {
    const picture = (o: object) => {
      const el = host();
      plot(el, { ...frame, marks: [glyphs(n, o, 7.3)] });
      const source = el.querySelectorAll('canvas')[n > 1 ? 1 : 0]!;
      const copy = document.createElement('canvas');
      [copy.width, copy.height] = [source.width, source.height];
      const ctx = copy.getContext('2d')!;
      ctx.drawImage(source, 0, 0);
      return ctx.getImageData(0, 0, copy.width, copy.height).data;
    };
    const plain = picture({});
    expect(plain.some(v => v > 0)).toBe(true);
    expect(sameImage(picture({ shape: 'circle' }), plain), String(n)).toBe(true);
  }
});

test('glyph dots of every shape on one WebGL chart each keep their own, and a circle after a star stays round', () => {
  const at = (x: number, shape: 'circle' | 'star' | 'square') =>
    dots({
      x: new Float64Array(20_000).fill(x),
      y: new Float64Array(20_000).fill(0.5),
      r: new Float64Array(20_000).fill(20),
      color: RED,
      shape,
    });
  const el = host();
  plot(el, {
    ...frame,
    width: 300,
    x: { domain: [0, 30], label: '' },
    marks: [at(5, 'star'), at(15, 'circle'), at(25, 'square')],
  });
  expect(pixel(el, 50, 64, 1)[3]).toBe(0);
  expect(pixel(el, 150, 66, 1)).toEqual(RED_PIXEL);
  expect(pixel(el, 250, 33, 1)[3]).toBe(0);
  expect(pixel(el, 262, 62, 1)).toEqual(RED_PIXEL);
});

test('a glyph dot with r of 0, negative or fractional, or a missing row, draws without throwing', () => {
  for (const n of [3, 20_001]) {
    const r = new Float64Array(n).fill(0.5);
    [r[0], r[1]] = [0, -2];
    const y = new Float64Array(n).fill(0.5);
    y[2] = NaN;
    for (const shape of ['square', 'triangle', 'star'] as const) {
      const el = host();
      expect(() =>
        plot(el, { ...frame, marks: [dots({ x: new Float64Array(n).fill(5), y, r, color: RED, shape })] }),
      ).not.toThrow();
    }
  }
});

test.each([
  ['canvas', 1, 0],
  ['WebGL', 20_000, 1],
])(
  'a dot of every shape with r of 0 or negative paints nothing on the %s, also when selected',
  (_, n, nth) => {
    const dpr = devicePixelRatio;
    // The middle of a device pixel, where a point of size 1 covers the pixel.
    const mid = (Math.round(50 * dpr) + 0.5) / dpr;
    const block = (el: HTMLElement) => {
      const copy = document.createElement('canvas').getContext('2d')!;
      const side = Math.round(10 * dpr);
      const at = Math.round(45 * dpr);
      copy.drawImage(el.querySelectorAll('canvas')[nth]!, at, at, side, side, 0, 0, side, side);
      return [...copy.getImageData(0, 0, side, side).data];
    };
    const picture = (
      x: number,
      r: number,
      shape: 'circle' | 'square' | 'triangle' | 'star',
      selected: boolean,
      ring?: number,
    ) => {
      const el = host();
      plot(el, {
        ...frame,
        selected: selected ? [{ id: 'A', rows: [0] }] : [],
        marks: [
          dots({
            x: new Float64Array(n).fill(x),
            y: new Float64Array(n).fill(1 - mid / 100),
            r: new Float64Array(n).fill(r),
            color: RED,
            shape,
            ring,
            label: 'A',
          }),
        ],
      });
      return block(el);
    };
    for (const ring of n > 1 ? [undefined] : [undefined, 6])
      for (const shape of ['circle', 'square', 'triangle', 'star'] as const)
        for (const selected of [false, true]) {
          const blank = picture(100, 0, shape, selected, ring);
          for (const r of [0, -2])
            expect(picture(mid / 10, r, shape, selected, ring), `${shape} ${r} ${selected} ${ring}`).toEqual(
              blank,
            );
          expect(picture(mid / 10, 3, shape, selected, ring)).not.toEqual(blank);
        }
  },
);

test('a ring follows the glyph, and its mitred corner is not cut at the edge of the plot', () => {
  const el = host();
  plot(el, { ...frame, marks: [glyphs(1, { shape: 'square', ring: 4, fill: BLUE }, 14.142136)] });
  expect(pixel(el, 50, 40)).toEqual(RED_PIXEL);
  expect(pixel(el, 50, 50)).toEqual(BLUE_PIXEL);
  expect(pixel(el, 50, 35)[3]).toBe(0);
  const tip = host();
  plot(tip, {
    ...frame,
    margin: { top: 30, right: 0, bottom: 0, left: 0 },
    y: { domain: [0, 1], label: '' },
    marks: [dots({ x: [5], y: [1], r: [10], color: RED, shape: 'triangle', ring: 10 })],
  });
  expect(pixel(tip, 50, 13)).toEqual(RED_PIXEL);
  expect(pixel(tip, 50, 8)[3]).toBe(0);
});

test.each([
  ['canvas', 1, 0],
  ['WebGL', 20_000, 1],
])("a selected glyph dot on the %s is outlined along the glyph's edge, not its circle", (_, n, nth) => {
  const { el } = windowed({
    marks: [glyphs(n, { shape: 'square', label: 'A' }, 14.142136)],
    selected: [{ id: 'A', rows: [0] }],
  });
  for (const [x, y] of [
    [40, 53],
    [59, 53],
    [50, 40],
  ] as const)
    expect(pixel(el, x, y, nth)[1], `${x},${y}`).toBeGreaterThan(20);
  expect(pixel(el, 45, 50, nth)).toEqual(RED_PIXEL);
  expect(pixel(el, 37, 53, nth)[3]).toBe(0);
});

test('40,000 ringed glyph dots paint on the canvas in well under a second', () => {
  const el = host();
  const start = performance.now();
  plot(el, { ...frame, marks: [glyphs(40_000, { shape: 'star', ring: 1 }, 3)] });
  pixel(el, 50, 50);
  expect(performance.now() - start).toBeLessThan(1000);
});

test.each(['dot', 'tick', 'Square', ''])('dots({ shape: %j }) throws', shape => {
  expect(() => dots({ x: [0], y: [0], r: [3], color: RED, shape: shape as 'square' })).toThrow(
    "shape takes 'circle', 'square', 'triangle' or 'star'",
  );
});

test('the legend swatch of a glyph dot is the glyph; a circle or no shape keeps the square', () => {
  const swatch = (o: object) => {
    const el = host();
    plot(el, {
      ...frame,
      marks: [dots({ x: [5], y: [0.5], r: [3], color: RED, label: 'a', ...o })],
      use: [legend()],
    });
    const s = el.querySelector<HTMLElement>('span > span')!;
    return [s.style.backgroundColor, (s.style.clipPath.match(/-?[\d.e-]+px/g) ?? []).length];
  };
  expect(swatch({ shape: 'square' })).toEqual(['rgb(255, 0, 0)', 16]);
  expect(swatch({ shape: 'triangle' })).toEqual(['rgb(255, 0, 0)', 12]);
  expect(swatch({ shape: 'star' })).toEqual(['rgb(255, 0, 0)', 20]);
  for (const o of [{}, { shape: 'circle' }]) expect(swatch(o)).toEqual(['rgb(255, 0, 0)', 0]);
});

test('toBlob draws a WebGL glyph and the glyph of its legend swatch', async () => {
  const { el, chart, internals } = windowed({
    height: 140,
    marks: [glyphs(20_000, { shape: 'triangle', label: 'a' })],
    use: [legend()],
  });
  expect(el.querySelectorAll('canvas')).toHaveLength(2);
  const png = await decode(await toBlob(chart, { scale: 1 }));
  const [x, y] = [internals.xPx(5), internals.yPx(0.5)];
  expect([png.at(x, y - 16), png.at(x, y + 16)]).toEqual([RED_PIXEL, WHITE]);
  const r = boxIn(el, el.querySelector<HTMLElement>('span > span')!);
  const middle = (r.left + r.right) / 2;
  expect(png.at(middle, (r.top + r.bottom) / 2)).toEqual(RED_PIXEL);
  expect([png.at(r.left + 0.5, r.top + 0.5), png.at(middle, r.bottom - 1)]).toEqual([WHITE, WHITE]);
});

test('background fills what nothing draws on, the theme surface by default, and a dark theme exports dark', async () => {
  const el = host();
  const chart = plot(el, { ...frame, marks: [flat(0.5)] });
  expect((await decode(await toBlob(chart, { scale: 1 }))).at(50, 10)).toEqual(WHITE);
  expect((await decode(await toBlob(chart, { scale: 1, background: '#00ff00' }))).at(50, 10)).toEqual([
    0, 255, 0, 255,
  ]);
  const night = plot(host(), { ...frame, theme: dark, marks: [flat(0.5)] });
  expect((await decode(await toBlob(night, { scale: 1 }))).at(50, 10)).toEqual([26, 26, 26, 255]);
});

test('scale defaults to the window devicePixelRatio when toBlob is called', async () => {
  const el = host();
  const chart = plot(el, { ...frame, marks: [flat(0.5)] });
  vi.stubGlobal('devicePixelRatio', 3);
  try {
    const png = await decode(await toBlob(chart));
    expect([png.width, png.height]).toEqual([300, 300]);
  } finally {
    vi.unstubAllGlobals();
  }
});

test('a rotated y-axis title runs up the left edge, from bottom to top', async () => {
  const el = host();
  // A serif default, as on Linux, inks the dots nearly as much as the letters.
  el.style.fontFamily = 'sans-serif';
  const chart = plot(el, {
    width: 300,
    height: 240,
    x: { domain: [0, 10], label: '' },
    y: { domain: [0, 1], label: 'WWWWWWWW.........', format: () => '' },
    marks: [flat(0.9)],
  });
  const png = await decode(await toBlob(chart, { scale: 1 }));
  const title = [...el.querySelectorAll('div')].find(d => d.textContent === 'WWWWWWWW.........')!;
  const tall = boxIn(el, title);
  expect(tall.bottom - tall.top).toBeGreaterThan(tall.right - tall.left);
  const inked = inBox(png, tall).filter(inky).length;
  expect(inked).toBeGreaterThan(20);
  const mid = (tall.top + tall.bottom) / 2;
  const lower = inBox(png, { ...tall, top: mid }).filter(inky).length;
  const upper = inBox(png, { ...tall, bottom: mid }).filter(inky).length;
  expect(lower).toBeGreaterThan(upper * 1.4);
  // Where an unrotated title would run, right of the tall box, nothing is drawn.
  const half = (title as HTMLElement).offsetWidth / 2;
  const across = {
    left: tall.right + 1,
    right: (tall.left + tall.right) / 2 + half,
    top: mid - 6,
    bottom: mid + 6,
  };
  expect(inBox(png, across).filter(inky)).toEqual([]);
});

test('a dashed rule has gaps in the picture', async () => {
  const el = host();
  const chart = plot(el, { ...frame, marks: [rule({ y: 0.5, color: RED, width: 2, dashed: true })] });
  const png = await decode(await toBlob(chart, { scale: 1 }));
  const along = Array.from({ length: 80 }, (_, i) => png.at(10 + i, 50));
  const reddish = (p: number[]) => p[0]! > 200 && p[1]! < 120;
  expect(along.some(reddish)).toBe(true);
  expect(along.some(p => !reddish(p))).toBe(true);
});

test('a gradient legend strip differs from one end to the other', async () => {
  const el = host();
  const chart = plot(el, {
    ...frame,
    width: 300,
    height: 200,
    x: { domain: 'data', label: '' },
    y: { domain: 'data', label: '' },
    marks: [
      heatmap({
        values: [0, 1],
        columns: 2,
        label: 'Load',
        color: sequential({ stops: ['#ff0000', '#0000ff'] }),
      }),
    ],
    use: [legend()],
  });
  const png = await decode(await toBlob(chart, { scale: 1 }));
  const strip = [...el.querySelectorAll('span')].find(s => s.style.backgroundImage)!;
  const r = boxIn(el, strip);
  const y = (r.top + r.bottom) / 2;
  const [start, end] = [png.at(r.left + 3, y), png.at(r.right - 3, y)];
  expect(start[0]).toBeGreaterThan(200);
  expect(start[2]).toBeLessThan(60);
  expect(end[2]).toBeGreaterThan(200);
  expect(end[0]).toBeLessThan(60);
});

test('a zoomed WebGL mark leaves the margin clean, as the page clips it', async () => {
  const el = host();
  const n = 30_000;
  const chart = plot(el, {
    ...frame,
    width: 200,
    margin: { top: 0, right: 40, bottom: 0, left: 0 },
    view: { x: [4, 5] },
    marks: [
      dots({
        x: Float64Array.from({ length: n }, (_, i) => (i / n) * 10),
        y: new Float64Array(n).fill(0.5),
        r: new Float64Array(n).fill(3),
        color: RED,
      }),
    ],
  });
  expect(el.querySelectorAll('canvas')[1]!.style.display).toBe('');
  const png = await decode(await toBlob(chart, { scale: 1 }));
  expect(png.at(80, 50)).toEqual(RED_PIXEL);
  expect(png.at(190, 50)).toEqual(WHITE);
});

test('a WebGL dot is in the picture in its colour, also when asked after the frame it was drawn in', async () => {
  const el = host();
  const chart = plot(el, { ...frame, marks: [pile(30_000)] });
  expect(pixel(el, 50, 50, 1)).toEqual(RED_PIXEL);
  await twoFrames();
  // The WebGL drawing buffer is gone once the frame is shown, so toBlob must repaint before it copies.
  expect(pixel(el, 50, 50, 1)[3]).toBe(0);
  expect((await decode(await toBlob(chart, { scale: 1 }))).at(50, 50)).toEqual(RED_PIXEL);
});

test('the tooltip, the crosshair, the a11y ring, an open table and the overlay children are not in the picture', async () => {
  const text = { mode: 'x', title: (x: number) => x.toFixed(1), value: (y: number) => y.toFixed(1) } as const;
  const el = host();
  const chart = plot(el, {
    ...frame,
    width: 200,
    marks: [line({ x: [0, 10], y: [0.2, 0.8], color: RED, width: 2, label: 'a' })],
    use: [tooltip(text), a11y(text), table(text)],
  });
  const before = (await decode(await toBlob(chart, { scale: 1 }))).all;

  hover(el, 100, 50);
  expect(tipOf(el)()).toBe(true);
  expect(sameImage((await decode(await toBlob(chart, { scale: 1 }))).all, before)).toBe(true);

  const group = groupOf(el);
  group.focus();
  await userEvent.keyboard('{ArrowRight}');
  const ring = [...group.querySelectorAll('div')].find(d => d.style.borderRadius === '50%')!;
  expect(ring.style.display).not.toBe('none');
  expect(sameImage((await decode(await toBlob(chart, { scale: 1 }))).all, before)).toBe(true);

  const button = el.querySelector('button')!;
  button.click();
  expect(el.querySelector('table')).not.toBeNull();
  const mine = chart.overlay.appendChild(document.createElement('div'));
  mine.style.cssText = 'position:absolute;inset:0;background:#00f';
  expect(sameImage((await decode(await toBlob(chart, { scale: 1 }))).all, before)).toBe(true);
});

test('a chart mounted off screen exports at its own size', async () => {
  const el = host();
  el.style.cssText = 'position:absolute;left:-5000px;top:-5000px;width:300px;height:150px';
  const chart = plot(el, { ...unsized, marks: [flat(0.5)] });
  const png = await decode(await toBlob(chart, { scale: 1 }));
  expect([png.width, png.height]).toEqual([300, 150]);
  expect(png.at(150, 75)).toEqual(RED_PIXEL);
});

test.each([
  ['no room to draw', () => toBlob(plot(host(), { ...frame, width: 0, marks: [flat(0.5)] })), /no room/],
  [
    'a scale of 0',
    () => toBlob(plot(host(), { ...frame, marks: [flat(0.5)] }), { scale: 0 }),
    /scale must be/,
  ],
  [
    'a negative scale',
    () => toBlob(plot(host(), { ...frame, marks: [flat(0.5)] }), { scale: -1 }),
    /scale must be/,
  ],
  [
    'a NaN scale',
    () => toBlob(plot(host(), { ...frame, marks: [flat(0.5)] }), { scale: NaN }),
    /scale must be/,
  ],
  [
    'a picture over 16384 px',
    () => toBlob(plot(host(), { ...frame, marks: [flat(0.5)] }), { scale: 200 }),
    /1 to 16384/,
  ],
  ['null', () => toBlob(null), /^toBlob: no chart is mounted$/],
  [
    'a destroyed chart',
    () => {
      const chart = plot(host(), { ...frame, marks: [flat(0.5)] });
      chart.destroy();
      return toBlob(chart);
    },
    /not registered with this copy of swiftplot; check that it is still mounted/,
  ],
] as const)('toBlob rejects for %s', async (_, call, message) => {
  await expect(call()).rejects.toThrow(message);
});

const refTo = (find: () => HTMLElement | null) =>
  ({ [Symbol.for('swiftplot.chart')]: find }) as unknown as ChartRef;

test("toBlob of a wrapper's ref resolves the PNG of the chart live in the element its function returns", async () => {
  const el = host();
  const chart = plot(el, { ...frame, marks: [flatIn(0.5, RED)] });
  const ref = refTo(() => el);
  expect((await decode(await toBlob(ref, { scale: 1 }))).at(50, 50)).toEqual(RED_PIXEL);
  chart.destroy();
  await expect(toBlob(ref)).rejects.toThrow(/not registered with this copy/);
});

test('toBlob of a ref whose function returns null, or an element with no chart, rejects by name', async () => {
  await expect(toBlob(refTo(() => null))).rejects.toThrow(/^toBlob: no chart is mounted$/);
  await expect(toBlob(refTo(() => host()))).rejects.toThrow(/not registered with this copy of swiftplot/);
});

test('toBlob rejects when the encoder answers null', async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(done => done(null));
  const chart = plot(host(), { ...frame, marks: [flat(0.5)] });
  await expect(toBlob(chart)).rejects.toThrow('toBlob: the browser could not encode the PNG');
});

test('toBlob takes its picture in the call: data replaced and the chart destroyed after it do not show', async () => {
  const chart = plot(host(), { ...frame, marks: [flatIn(0.5, RED)] });
  const pending = toBlob(chart, { scale: 1 });
  chart.update({ marks: [flatIn(0.5, BLUE)] });
  chart.destroy();
  expect((await decode(await pending)).at(50, 50)).toEqual(RED_PIXEL);
});

test('a chart moved off WebGL to the canvas exports its new dot and none of the old', async () => {
  const el = host();
  const chart = plot(el, { ...frame, marks: [pile(30_000)] });
  expect(pixel(el, 51, 51, 1)).toEqual(RED_PIXEL);
  chart.update({
    marks: [dots({ x: [2], y: [0.5], r: [3], color: BLUE })],
  });
  const png = await decode(await toBlob(chart, { scale: 1 }));
  expect(png.at(20, 50)).toEqual(BLUE_PIXEL);
  expect(png.at(51, 51)).toEqual(WHITE);
});

test('a chart under a CSS-scaled ancestor exports the same picture as one that is not scaled', async () => {
  const options = {
    width: 200,
    height: 150,
    x: { domain: [0, 10], label: 'x' },
    y: { domain: [0, 1], label: 'y' },
    marks: [pile(30_000), line({ x: [0, 10], y: [0.2, 0.8], color: BLUE, width: 2, label: 'a' })],
    use: [legend()],
  } satisfies Options;
  const plain = plot(host(), options);
  const wrap = host();
  wrap.style.cssText = 'transform:scale(.5);transform-origin:0 0';
  const scaled = plot(wrap.appendChild(document.createElement('div')), options);
  const [a, b] = [
    await decode(await toBlob(plain, { scale: 1 })),
    await decode(await toBlob(scaled, { scale: 1 })),
  ];
  expect(sameImage(b.all, a.all)).toBe(true);
  const red = (png: typeof a) => png.all.some((v, i) => i % 4 === 0 && v === 255 && png.all[i + 1] === 0);
  expect(red(b)).toBe(true);
});

test('a chart in a host of fractional width exports its canvas 1:1', async () => {
  const el = host();
  el.style.cssText = 'width:300.5px;height:100px';
  const chart = plot(el, { ...unsized, marks: [line({ x: [0, 10], y: [0, 1], color: RED, width: 3 })] });
  const png = await decode(await toBlob(chart, { background: 'transparent' }));
  expect(sameImage(png.all, pixels(el))).toBe(true);
});

test('a legend entry cut to an ellipsis puts no ink between it and "+N more"', async () => {
  const el = host();
  const chart = plot(el, {
    ...frame,
    width: 200,
    marks: ['a very long series label indeed', 'b', 'c'].map(label =>
      line({ x: [0, 10], y: [0.5, 0.5], color: RED, label }),
    ),
    use: [legend({ rows: 1 })],
  });
  const png = await decode(await toBlob(chart, { scale: 1 }));
  const [entry, more] = [boxIn(el, entriesOf(el)[0]!), boxIn(el, moreOf(el)!)];
  expect(inBox(png, { ...entry, left: entry.left + 20 }).some(inky)).toBe(true);
  expect(inBox(png, { ...more, left: entry.right, right: more.left }).filter(inky)).toEqual([]);
  expect(inBox(png, more).some(inky)).toBe(true);
});

test.each([
  ['a long label', 'x'.repeat(10_000)],
  ['a label of emoji', '😀'.repeat(200)],
  ['a label of emoji after a letter', `a${'😀'.repeat(200)}`],
])(
  'toBlob cuts %s to its ellipsis in few measurements and never inside a surrogate pair',
  async (_, label) => {
    const chart = plot(host(), {
      ...frame,
      width: 200,
      marks: [line({ x: [0, 10], y: [0.5, 0.5], color: RED, label })],
      use: [legend()],
    });
    await nextFrame();
    const measured = vi
      .spyOn(CanvasRenderingContext2D.prototype, 'measureText')
      .mockImplementation(s => ({ width: s.length * 7 }) as TextMetrics);
    const drawn = vi.spyOn(CanvasRenderingContext2D.prototype, 'fillText');
    await toBlob(chart, { scale: 1 });
    expect(measured.mock.calls.length).toBeLessThanOrEqual(20);
    const cut = drawn.mock.calls.map(c => c[0]).find(t => t.endsWith('…'))!;
    expect(cut.length).toBeGreaterThan(1);
    expect(label.startsWith(cut.slice(0, -1))).toBe(true);
    expect(() => encodeURIComponent(cut)).not.toThrow();
  },
);

test('toBlob partway through an entrance exports the frame on screen and leaves it there', async () => {
  fakeClock();
  const el = host();
  const chart = plot(el, { ...frame, marks: [flat(0.55)], use: [animate({ duration: 600 })] });
  vi.advanceTimersByTime(100);
  const canvas = el.querySelector('canvas')!;
  const live = () => canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data;
  const before = live();
  expect(pixel(el, 10, 45)).toEqual(RED_PIXEL);
  expect(pixel(el, 97, 45)[3]).toBe(0);
  const png = await decode(await toBlob(chart, { scale: 1 }));
  expect(png.at(10, 45)).toEqual(RED_PIXEL);
  expect(png.at(97, 45)).toEqual(WHITE);
  expect(sameImage(live(), before)).toBe(true);
  vi.advanceTimersByTime(700);
  expect(pixel(el, 97, 45)).toEqual(RED_PIXEL);
});

test('toBlob partway through an entrance shows the WebGL layer as uncovered or faded so far', async () => {
  fakeClock();
  const el = host();
  const chart = plot(el, { ...frame, marks: [pile(30_000)], use: [animate({ duration: 600 })] });
  vi.advanceTimersByTime(100);
  const layer = el.querySelectorAll('canvas')[1]!.style;
  const clip = layer.clipPath;
  expect((await decode(await toBlob(chart, { scale: 1 }))).at(51, 51)).toEqual(WHITE);
  expect(layer.clipPath).toBe(clip);
  vi.advanceTimersByTime(700);
  expect((await decode(await toBlob(chart, { scale: 1 }))).at(51, 51)).toEqual(RED_PIXEL);

  const faded = host();
  const fading = plot(faded, {
    ...frame,
    marks: [pile(30_000)],
    use: [animate({ duration: 600, enter: 'fade' })],
  });
  vi.advanceTimersByTime(100);
  const opacity = faded.querySelectorAll('canvas')[1]!.style.opacity;
  const dot = (await decode(await toBlob(fading, { scale: 1 }))).at(51, 51);
  expect(dot[1]).toBeGreaterThan(0);
  expect(dot[1]).toBeLessThan(255);
  expect(faded.querySelectorAll('canvas')[1]!.style.opacity).toBe(opacity);
});

const imageOf = (el: HTMLElement) => {
  const c = el.querySelector('canvas')!;
  return c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
};
const stillOf = (y: number) => {
  const el = host();
  plot(el, { ...frame, marks: [flat(y)] });
  return imageOf(el);
};
const animated = (el = host()) =>
  plot(el, { ...frame, marks: [flat(0.55)], use: [animate({ duration: 600 })] });
const settling = (target: Parameters<typeof whenSettled>[0]) => {
  const state = { settled: false, picture: undefined as Uint8ClampedArray | undefined };
  const done = whenSettled(target).then(() => {
    state.settled = true;
  });
  return Object.assign(state, { done });
};

test('whenSettled resolves on the last frame of the entrance and not before, on the picture drawn without animate', async () => {
  fakeClock();
  const el = host();
  const chart = animated(el);
  const final = stillOf(0.55);
  let shown: Uint8ClampedArray | undefined;
  const wait = settling(chart);
  void wait.done.then(() => (shown = imageOf(el)));
  await vi.advanceTimersByTimeAsync(500);
  expect(wait.settled).toBe(false);
  expect(sameImage(imageOf(el), final)).toBe(false);
  await vi.advanceTimersByTimeAsync(200);
  expect(wait.settled).toBe(true);
  expect(sameImage(shown!, final)).toBe(true);
});

test.each([
  [
    'once its entrance has ended',
    () => {
      const chart = animated();
      vi.advanceTimersByTime(700);
      return chart;
    },
  ],
  ['without animate', () => plot(host(), { ...frame, marks: [flat(0.55)] })],
  [
    'with a duration of 0',
    () => plot(host(), { ...frame, marks: [flat(0.55)], use: [animate({ duration: 0 })] }),
  ],
  [
    'under reduced motion',
    () => {
      vi.spyOn(window, 'matchMedia').mockImplementation(
        q => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {} }) as never,
      );
      return animated();
    },
  ],
  [
    'in a hidden document',
    () => {
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      onTestFinished(() => void delete (document as { hidden?: boolean }).hidden);
      return animated();
    },
  ],
] as const)('whenSettled resolves at once %s', async (_, make) => {
  fakeClock();
  const wait = settling(make());
  await vi.advanceTimersByTimeAsync(1);
  expect(wait.settled).toBe(true);
});

test('a data update while whenSettled waits on the entrance resolves it on the new data, drawn whole', async () => {
  fakeClock();
  const el = host();
  const chart = animated(el);
  await vi.advanceTimersByTimeAsync(100);
  const wait = settling(chart);
  chart.update({ marks: [flat(0.25)] });
  await wait.done;
  expect(sameImage(imageOf(el), stillOf(0.25))).toBe(true);
});

test.each([
  ['the entrance', () => [flat(0.55)], undefined, {}],
  ['a faded entrance', () => [flat(0.55)], undefined, { enter: 'fade' }],
  ['the entrance of a WebGL layer', () => [pile(30_000)], undefined, {}],
  ['a cross-fade', () => [flat(0.55)], () => [flat(0.25)], {}],
  ['a bar move', () => [column(0.2)], () => [column(0.8)], {}],
] as const)(
  'a document hidden during %s ends it on its last frame, and whenSettled resolves',
  async (_, first, then, options) => {
    fakeClock();
    const el = host();
    const chart = plot(el, { ...frame, marks: first(), use: [animate({ duration: 600, ...options })] });
    if (then) {
      await vi.advanceTimersByTimeAsync(700);
      chart.update({ marks: then() });
    }
    await vi.advanceTimersByTimeAsync(100);
    const still = host();
    plot(still, { ...frame, marks: (then ?? first)() });
    const shown = (e: HTMLElement) => {
      const layer = e.querySelectorAll('canvas')[1]?.style;
      return [imageOf(e).join(), layer?.clipPath, layer?.opacity];
    };
    expect(shown(el)).not.toEqual(shown(still));
    const wait = settling(chart);
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    onTestFinished(() => void delete (document as { hidden?: boolean }).hidden);
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(1);
    expect(wait.settled).toBe(true);
    expect(shown(el)).toEqual(shown(still));
    await vi.advanceTimersByTimeAsync(700);
    expect(shown(el)).toEqual(shown(still));
  },
);

test('whenSettled of an element waits for the last chart left under it, past one with no room and one destroyed, and resolves at once with none', async () => {
  fakeClock();
  const card = host();
  const entering = (duration: number) =>
    plot(card.appendChild(document.createElement('div')).appendChild(document.createElement('div')), {
      ...frame,
      marks: [flat(0.55)],
      use: [animate({ duration })],
    });
  entering(600);
  entering(300);
  plot(card.appendChild(document.createElement('div')), { ...frame, width: 0, marks: [flat(0.5)] });
  const leaving = entering(900);
  const [wait, empty] = [settling(card), settling(host())];
  await vi.advanceTimersByTimeAsync(0);
  expect(empty.settled).toBe(true);
  await vi.advanceTimersByTimeAsync(450);
  expect(wait.settled).toBe(false);
  leaving.destroy();
  await vi.advanceTimersByTimeAsync(50);
  expect(wait.settled).toBe(false);
  await vi.advanceTimersByTimeAsync(200);
  expect(wait.settled).toBe(true);
});

test.each<[string, () => Element]>([
  [
    'an element holding a chart mounted elsewhere as its chart property',
    () => Object.assign(host(), { chart: animated() }),
  ],
  [
    "a card holding another library's chart, over the chart",
    () => {
      const card = Object.assign(host(), { chart: { update() {}, destroy() {} } });
      animated(card.appendChild(document.createElement('div')));
      return card;
    },
  ],
  [
    'a form with controls named chart and children, over the chart',
    () => {
      const form = host().appendChild(document.createElement('form'));
      for (const name of ['chart', 'chart', 'children'])
        form.appendChild(Object.assign(document.createElement('input'), { name }));
      animated(form.appendChild(document.createElement('div')));
      return form;
    },
  ],
])('whenSettled of %s waits for the entrance of that chart', async (_, make) => {
  fakeClock();
  const wait = settling(make());
  await vi.advanceTimersByTimeAsync(500);
  expect(wait.settled).toBe(false);
  await vi.advanceTimersByTimeAsync(200);
  expect(wait.settled).toBe(true);
});

test('whenSettled of an element holding a chart this copy did not make rejects as for that chart', async () => {
  const button = Object.assign(host(), { chart: { update() {}, destroy() {}, overlay: null } });
  await expect(whenSettled(button)).rejects.toThrow(
    /^whenSettled: this chart is not registered with this copy/,
  );
});

test('a chart destroyed while whenSettled waits rejects it by name', async () => {
  fakeClock();
  const chart = animated();
  const waiting = whenSettled(chart);
  chart.destroy();
  await expect(waiting).rejects.toThrow(
    /^whenSettled: this chart is not registered with this copy of swiftplot; check that it is still mounted and that whenSettled is imported from the copy that made it$/,
  );
});

test.each<[string, () => Parameters<typeof toBlob>[0]]>([
  ['null', () => null],
  ['a ref whose function returns null', () => refTo(() => null)],
  ['an element with no chart', () => refTo(() => host())],
  ['a chart with no room', () => plot(host(), { ...frame, width: 0, marks: [flat(0.5)] })],
])('whenSettled of %s rejects as toBlob does, by its own name', async (_, target) => {
  const reason = (p: Promise<unknown>) =>
    p.then(
      () => 'resolved',
      (e: Error) => e.message,
    );
  const [settled, exported] = await Promise.all([reason(whenSettled(target())), reason(toBlob(target()))]);
  expect(settled).toMatch(/^whenSettled: /);
  expect(settled.replaceAll('whenSettled', 'toBlob')).toBe(exported);
});

test('whenSettled of a ref whose chart is made again while it waits resolves at the end of the new chart', async () => {
  fakeClock();
  const el = host();
  const first = animated(el);
  await vi.advanceTimersByTimeAsync(100);
  const wait = settling(refTo(() => el));
  first.destroy();
  animated(el);
  await vi.advanceTimersByTimeAsync(500);
  expect(wait.settled).toBe(false);
  await vi.advanceTimersByTimeAsync(200);
  expect(wait.settled).toBe(true);
  expect(sameImage(imageOf(el), stillOf(0.55))).toBe(true);
});

test('whenSettled right after a wheel zoom resolves on the zoomed picture, with no frame run', async () => {
  fakeClock();
  const zoomed = () => {
    const { el, chart, internals } = windowed({ marks: [column(0.8)], use: [zoom()] });
    const before = imageOf(el);
    wheel(el, 30, 50, -100, { ctrlKey: true });
    expect(sameImage(imageOf(el), before)).toBe(true);
    return { el, chart, internals, before };
  };
  const framed = zoomed();
  vi.advanceTimersByTime(20);
  const settled = zoomed();
  await whenSettled(settled.chart);
  expect(settled.internals.view().x).toEqual(framed.internals.view().x);
  expect(sameImage(imageOf(settled.el), settled.before)).toBe(false);
  expect(sameImage(imageOf(settled.el), imageOf(framed.el))).toBe(true);
});

test("whenSettled reports a queued repaint's throw to the window, its own chart's too, and runs the other repaints", async () => {
  fakeClock();
  const errors: unknown[] = [];
  const failed = (e: ErrorEvent) => (e.preventDefault(), errors.push(e.error));
  addEventListener('error', failed);
  onTestFinished(() => removeEventListener('error', failed));
  const thrown = new Error('onViewChange failed');
  const target = windowed({ marks: [column(0.8)] });
  const failing = windowed({
    marks: [column(0.8)],
    use: [zoom()],
    onViewChange: () => {
      throw thrown;
    },
  });
  const other = windowed({ marks: [column(0.8)], use: [zoom()] });
  const before = other.internals.view().x;
  wheel(failing.el, 30, 50, -100, { ctrlKey: true });
  wheel(other.el, 30, 50, -100, { ctrlKey: true });
  await whenSettled(target.chart);
  expect(other.internals.view().x).not.toEqual(before);
  await new Promise(done => setTimeout(done));
  expect(errors).toEqual([thrown]);
  wheel(failing.el, 30, 50, -100, { ctrlKey: true });
  await whenSettled(failing.chart);
  await new Promise(done => setTimeout(done));
  expect(errors).toEqual([thrown, thrown]);
  vi.advanceTimersByTime(20);
  expect(errors).toHaveLength(2);
});

test.each([
  ['between its ends', (v: number) => v < 1, true],
  ['on its last frame too', () => true, false],
])(
  'a move whose morph throws %s ends at once: the error reaches the frame, whenSettled resolves, and the last frame is shown if it draws',
  async (_, throws, drawn) => {
    fakeClock();
    const boom = new Error('morph failed');
    const last = new Error('last frame failed');
    const state = { failing: false, moving: false };
    const square = (name: string, failing = false): Mark => ({
      type: 'square',
      key: 's',
      color: RED,
      options: { name },
      points: 0,
      channels: { x: [], y: [] },
      places: [],
      prepare({ ctx, dpr }) {
        let t = 1;
        return {
          paint() {
            if (t < 1) return;
            ctx.fillStyle = RED;
            ctx.fillRect(25 * dpr, 41 * dpr, 10 * dpr, 8 * dpr);
          },
          morph: v => {
            if (failing && state.failing && state.moving && v > 0 && throws(v)) throw v < 1 ? boom : last;
            state.moving = v === 0;
            t = v;
          },
        };
      },
    });
    const el = host();
    const chart = plot(el, { ...frame, marks: [square('a')], use: [animate({ duration: 600 })] });
    vi.advanceTimersByTime(700);
    state.failing = true;
    chart.update({ marks: [square('b', true)] });
    expect(pixel(el, 30, 45)[3]).toBe(0);
    const wait = settling(chart);
    expect(() => vi.advanceTimersByTime(20)).toThrow(boom);
    await vi.advanceTimersByTimeAsync(0);
    expect(wait.settled).toBe(true);
    expect(pixel(el, 30, 45)).toEqual(drawn ? RED_PIXEL : [0, 0, 0, 0]);
    const later = settling(chart);
    await vi.advanceTimersByTimeAsync(0);
    expect(later.settled).toBe(true);
    expect(() => vi.advanceTimersByTime(700)).not.toThrow();
    state.failing = false;
  },
);

test('whenSettled partway through an entrance leaves the frame on screen, on the canvas and on WebGL', async () => {
  fakeClock();
  const el = host();
  const chart = plot(el, { ...frame, marks: [flat(0.55), pile(30_000)], use: [animate({ duration: 600 })] });
  await vi.advanceTimersByTimeAsync(100);
  const before = imageOf(el);
  const layer = el.querySelectorAll('canvas')[1]!.style;
  const clip = layer.clipPath;
  const wait = settling(chart);
  await vi.advanceTimersByTimeAsync(1);
  expect(wait.settled).toBe(false);
  expect(sameImage(imageOf(el), before)).toBe(true);
  expect(layer.clipPath).toBe(clip);
});

test.each(['first', 'second'] as const)(
  'two charts in one element each export their own colour, the %s one destroyed',
  async gone => {
    const el = host();
    const red = plot(el, { ...frame, marks: [flatIn(0.5, RED)] });
    const blue = plot(el, { ...frame, marks: [flatIn(0.5, BLUE)] });
    const [kept, colour] = gone === 'first' ? [blue, BLUE_PIXEL] : [red, RED_PIXEL];
    (gone === 'first' ? red : blue).destroy();
    expect((await decode(await toBlob(kept, { scale: 1 }))).at(50, 50)).toEqual(colour);
    const other =
      gone === 'first'
        ? plot(el, { ...frame, marks: [flatIn(0.5, RED)] })
        : plot(el, { ...frame, marks: [flatIn(0.5, BLUE)] });
    const [a, b] = await Promise.all([toBlob(kept, { scale: 1 }), toBlob(other, { scale: 1 })]);
    expect((await decode(a)).at(50, 50)).toEqual(colour);
    expect((await decode(b)).at(50, 50)).toEqual(gone === 'first' ? RED_PIXEL : BLUE_PIXEL);
  },
);

/** Text at least `px` wide in the host's font, unique by its lead. */
const wideLabel = (lead: string, px: number) => {
  let s = lead;
  while (textWidth(s) < px) s += ' wide';
  return s;
};
const xTicksIn = (el: HTMLElement, names: readonly string[]) =>
  [...el.querySelectorAll('div')].filter(d => !d.children.length && names.includes(d.textContent!));
const rotatedBand = (rotate: number | undefined, extra: Partial<Options> = {}) => {
  const el = host();
  const categories = Array.from({ length: 12 }, (_, i) => wideLabel(`c${i}`, 60));
  const onLayout = vi.fn<(layout: Layout) => void>();
  const chart = plot(el, {
    width: 600,
    height: 400,
    x: { ...band({ label: '', categories }), ...(rotate !== undefined && { rotate }) },
    y: { domain: [0, 1], label: '' },
    marks: [],
    onLayout,
    ...extra,
  });
  return { el, chart, categories, ticks: xTicksIn(el, categories), layout: () => onLayout.mock.lastCall![0] };
};

test('xAxis rotate turns every tick label and shows all the categories the unrotated axis thinned', () => {
  const flat = rotatedBand(undefined);
  expect(flat.ticks.length).toBeLessThan(12);
  for (const deg of [-45, -90, 45]) {
    const { ticks } = rotatedBand(deg);
    expect(ticks).toHaveLength(12);
    for (const t of ticks) expect(t.style.transform).toContain(`rotate(${deg}deg)`);
  }
});

test('a rotate of 0 or none draws the axis text as before', () => {
  const html = (rotate?: number) => rotatedBand(rotate).el.firstElementChild!.children[1]!.innerHTML;
  expect(html(0)).toBe(html(undefined));
  const { ticks } = rotatedBand(0);
  expect(ticks.length).toBeGreaterThan(1);
  for (const t of ticks) expect(t.style.transform).toBe('translate(-50%, 0px)');
});

test('rotated tick labels grow the bottom margin when it is not given, stay inside the chart, and a given one is exact', () => {
  for (const deg of [-90, -45, 45]) {
    const { el, ticks, layout } = rotatedBand(deg);
    const { height, margin } = layout();
    expect(margin.bottom).toBeGreaterThan(60);
    for (const t of ticks) {
      const r = boxIn(el, t);
      expect(r.top).toBeGreaterThanOrEqual(height - margin.bottom);
      expect(r.bottom).toBeLessThanOrEqual(height);
      expect(r.left).toBeGreaterThanOrEqual(0);
      expect(r.right).toBeLessThanOrEqual(600);
    }
  }
  const given = { top: 10, right: 10, bottom: 30, left: 40 };
  expect(rotatedBand(-45, { margin: given }).layout().margin).toEqual(given);
});

test('a short first category beside a long second one keeps every rotated label inside the chart', () => {
  const long = wideLabel('long', 200);
  const short = Array.from({ length: 10 }, (_, i) => `c${i}`);
  for (const [rotate, categories] of [
    [-45, ['A', long, ...short]],
    [45, [...short, long, 'A']],
  ] as const) {
    const el = host();
    plot(el, {
      width: 600,
      height: 400,
      x: { ...band({ label: '', categories }), rotate },
      y: { domain: [0, 1], label: '' },
      marks: [],
    });
    const ticks = xTicksIn(el, categories);
    expect(ticks).toHaveLength(12);
    for (const t of ticks) {
      const r = boxIn(el, t);
      expect(r.left, t.textContent!).toBeGreaterThanOrEqual(0);
      expect(r.right, t.textContent!).toBeLessThanOrEqual(600);
    }
  }
});

test('a long rotated end label reaches inward from its own tick and leaves every slot standing', () => {
  const long = wideLabel('long', 340);
  const short = Array.from({ length: 11 }, (_, i) => `c${i}`);
  for (const [rotate, categories] of [
    [-45, [...short, long]],
    [45, [long, ...short]],
  ] as const) {
    const el = host();
    plot(el, {
      width: 600,
      height: 400,
      x: { ...band({ label: '', categories }), rotate },
      y: { domain: [0, 1], label: '' },
      marks: [],
    });
    const ticks = xTicksIn(el, categories);
    expect(ticks.map(t => t.textContent)).toEqual(categories);
    for (const t of ticks) {
      const r = boxIn(el, t);
      expect(r.left, t.textContent!).toBeGreaterThanOrEqual(0);
      expect(r.right, t.textContent!).toBeLessThanOrEqual(600);
    }
  }
});

test('under a window a rotated edge label is dropped only when its turned text leaves the chart', () => {
  const categories = Array.from({ length: 20 }, (_, i) => `${'W'.repeat(8)}${i}`);
  for (const rotate of [-45, 45, -90]) {
    let shown = 0;
    let nearest = Infinity;
    for (let s = 0; s < 1; s += 0.1) {
      const el = host();
      plot(el, {
        width: 400,
        height: 300,
        margin: { top: 0, right: 0, bottom: 20, left: 0 },
        x: { ...band({ label: '', categories }), rotate },
        y: { domain: [0, 1], label: '' },
        view: { x: [4.6 + s, 9.6 + s] },
        marks: [],
      });
      const ticks = xTicksIn(el, categories);
      shown += ticks.length;
      for (const t of ticks) {
        const r = boxIn(el, t);
        nearest = Math.min(nearest, r.left);
        expect(r.left, `${rotate} ${t.textContent}`).toBeGreaterThanOrEqual(0);
        expect(r.right, `${rotate} ${t.textContent}`).toBeLessThanOrEqual(400);
      }
    }
    expect(shown).toBeGreaterThan(0);
    if (rotate === -90) expect(nearest).toBeLessThan(textWidth(categories[0]!) / 2 - 8);
  }
});

test('a long rotated tick never reaches the axis title', () => {
  for (const rotate of [-90, -45]) {
    const el = host();
    const long = wideLabel('long', 160);
    plot(el, {
      width: 400,
      height: 400,
      x: { ...band({ label: 'Region', categories: ['a', long] }), rotate },
      y: { domain: [0, 1], label: '' },
      marks: [],
    });
    const [tick] = xTicksIn(el, [long]);
    const title = [...el.querySelectorAll('div')].find(d => d.textContent === 'Region')!;
    const [a, b] = [tick!, title].map(e => e.getBoundingClientRect());
    expect(a!.bottom).toBeLessThanOrEqual(b!.top);
  }
});

test('a linear and a time axis rotate their tick labels too', () => {
  for (const x of [
    { domain: [0, 100] as [number, number], label: '' },
    time({ label: '', domain: [Date.UTC(2024, 0, 1), Date.UTC(2024, 11, 1)] }),
  ]) {
    const el = host();
    plot(el, {
      width: 400,
      height: 300,
      x: { ...x, rotate: -45 },
      y: { domain: [0, 1], label: '' },
      marks: [],
    });
    const turned = [...el.querySelectorAll('div')].filter(d => d.style.transform.includes('rotate(-45deg)'));
    expect(turned.length).toBeGreaterThan(1);
  }
});

test('a rotate outside -90 to 90 throws, from plot() and from update(), which then changes nothing', () => {
  const options = (rotate: number): Options => ({ ...frame, x: { ...frame.x, rotate }, marks: [] });
  for (const rotate of [91, -91, NaN, Infinity])
    expect(() => plot(host(), options(rotate))).toThrow('rotate takes -90 to 90');
  const el = host();
  const chart = plot(el, options(-90));
  const before = el.innerHTML;
  expect(() => chart.update({ x: { ...frame.x, rotate: 120 } })).toThrow('rotate takes -90 to 90');
  expect(el.innerHTML).toBe(before);
});

test('toBlob draws a rotated tick label where the DOM shows it, turned the same way', async () => {
  const el = host();
  const long = wideLabel('far', 80);
  const chart = plot(el, {
    width: 400,
    height: 300,
    x: { ...band({ label: '', categories: ['a', long] }), rotate: -45 },
    y: { domain: [0, 1], label: '' },
    marks: [],
  });
  const png = await decode(await toBlob(chart, { scale: 1 }));
  const r = boxIn(el, xTicksIn(el, [long])[0]!);
  const [w, h] = [r.right - r.left, r.bottom - r.top];
  const inkIn = (x0: number, y0: number, x1: number, y1: number) =>
    inBox(png, {
      left: r.left + w * x0,
      top: r.top + h * y0,
      right: r.left + w * x1,
      bottom: r.top + h * y1,
    }).filter(inky).length;
  // Text rising to the right fills the box's bottom-left and top-right corners and leaves the other two empty.
  expect(inkIn(0, 0.75, 0.25, 1)).toBeGreaterThan(0);
  expect(inkIn(0.75, 0, 1, 0.25)).toBeGreaterThan(0);
  expect(inkIn(0, 0, 0.25, 0.25)).toBe(0);
  expect(inkIn(0.75, 0.75, 1, 1)).toBe(0);
  expect(inkIn(0.4, 0.4, 0.6, 0.6)).toBeGreaterThan(0);
});

const barLabels = (el: HTMLElement) =>
  labelsOf(el).map(d => {
    const l = parseFloat(d.style.left);
    return {
      text: d.textContent,
      mid: Math.round(l + parseFloat(d.style.width) / 2),
      left: Math.round(l * 10) / 10,
      top: parseFloat(d.style.top),
      color: d.style.color,
    };
  });
const WHITE_TEXT = 'rgb(255, 255, 255)';

test('bar text labels each upright bar above its end, a negative one below and a zero one at the baseline', () => {
  const el = host();
  const seen: [number, number][] = [];
  plot(el, {
    ...frame,
    y: { domain: [-2, 2], label: '' },
    marks: [
      bar({
        x1: [1, 4, 7],
        x2: [3, 6, 9],
        y: [1, -1, 0],
        color: RED,
        text: (i, v) => (seen.push([i, v]), `${i}:${v}`),
      }),
    ],
  });
  expect(seen).toEqual([
    [0, 1],
    [1, -1],
    [2, 0],
  ]);
  expect(barLabels(el).map(({ text, mid, top }) => [text, mid, top])).toEqual([
    ['0:1', 20, 9],
    ['2:0', 80, 34],
    ['1:-1', 50, 75],
  ]);

  const none = host();
  plot(none, { ...frame, marks: [bar({ x1: [1], x2: [3], y: [0.5], color: RED })] });
  expect(labelsOf(none)).toHaveLength(0);
});

test('a label on the tallest bar under a tight domain and a given top margin is drawn inside its end in white', () => {
  const el = uiHost();
  plot(el, { ...frame, marks: [bar({ x1: [4], x2: [6], y: [1], color: RED, text: () => 'top' })] });
  expect(barLabels(el)).toEqual([
    {
      text: 'top',
      mid: 50,
      left: Math.round((50 - textWidth('top') / 2) * 10) / 10,
      top: 0,
      color: WHITE_TEXT,
    },
  ]);
});

const plotted = (el: HTMLElement, options: Options) => {
  let chart!: Internals;
  plot(el, { ...options, use: [(c: Internals) => ((chart = c), { destroy() {} })] });
  return chart;
};

test('a label on the tallest bar under a default top margin sits above it, the margin grown by one label box', () => {
  const sized = { width: 100, height: 100, x: frame.x, y: frame.y };
  const plain = plotted(host(), { ...sized, marks: [bar({ x1: [4], x2: [6], y: [1], color: RED })] });
  const el = host();
  const chart = plotted(el, {
    ...sized,
    marks: [bar({ x1: [4], x2: [6], y: [1], color: RED, text: () => 'top' })],
  });
  const top = chart.margin().top;
  expect(top).toBe(plain.margin().top + 16);
  const [label] = barLabels(el);
  expect(label).toMatchObject({ text: 'top', top: top - 16, color: '' });
  expect(pixel(el, label!.mid, top + 1)).toEqual([255, 0, 0, 255]);
  expect(pixel(el, label!.mid, top - 1)).not.toEqual([255, 0, 0, 255]);
});

test('a label on a negative bar at the bottom of the domain is drawn inside its end, off the x tick text', () => {
  const el = host();
  const chart = plotted(el, {
    width: 100,
    height: 100,
    x: frame.x,
    y: { domain: [-2, 2], label: '' },
    marks: [bar({ x1: [3], x2: [7], y: [-2], color: RED, text: () => 'low' })],
  });
  expect(barLabels(el)).toEqual([
    expect.objectContaining({ text: 'low', top: 100 - chart.margin().bottom - 16, color: WHITE_TEXT }),
  ]);
});

test('a label on a short negative bar at a tight bottom sits inside its end in the text colour', () => {
  const el = host();
  const chart = plotted(el, {
    width: 100,
    height: 100,
    x: frame.x,
    y: { domain: [-0.1, 10], label: '' },
    marks: [bar({ x1: [4], x2: [6], y: [-0.1], color: RED, text: () => 'low' })],
  });
  expect(barLabels(el)).toEqual([
    expect.objectContaining({ text: 'low', top: 100 - chart.margin().bottom - 16, color: '' }),
  ]);
});

test('a narrow upright bar at a tight end of y, either sign, labels inside its end in the text colour', () => {
  const el = host();
  plot(el, {
    ...frame,
    y: { domain: [-2, 2], label: '' },
    marks: [
      bar({ x1: [2.9, 6.9], x2: [3.1, 7.1], y: [2, -2], color: RED, text: i => (i ? '-10.5' : '10.5') }),
    ],
  });
  expect(barLabels(el).map(l => [l.text, l.top, l.color])).toEqual([
    ['10.5', 0, ''],
    ['-10.5', 84, ''],
  ]);
});

test('a lying bar at either end of x whose label has no room beside it in the plot labels inside its end in the text colour', () => {
  const text = 'a long lying bar label';
  const w = textWidth(text);
  const el = uiHost();
  const chart = plotted(el, {
    width: 200,
    height: 100,
    x: { domain: [-5, 5], label: '' },
    y: { domain: [0, 1], label: '' },
    marks: [bar({ x: [5, -5], y1: [0.6, 0.1], y2: [0.9, 0.4], color: RED, text: () => text })],
  });
  const { left, right } = chart.margin();
  expect(w + 8).toBeGreaterThan((200 - left - right) / 2);
  const near = (v: number) => expect.closeTo(v, 0);
  expect(barLabels(el).map(l => [l.text, l.left, l.color])).toEqual([
    [text, near(200 - right - 4 - w), ''],
    [text, near(left + 4), ''],
  ]);
});

/** WCAG's contrast of a CSS rgb() text colour over a pixel, composited on `surface` as the chart's backdrop. */
const contrastOn = (text: string, [r, g, b, a]: number[], surface: number[]) => {
  const lum = (c: number[]) =>
    c
      .map(v => v / 255)
      .map(v => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i]!, 0);
  const shown = [r!, g!, b!].map((v, i) => (v * a!) / 255 + surface[i]! * (1 - a! / 255));
  const [p, q] = [lum(text.match(/\d+/g)!.map(Number)), lum(shown)];
  return (Math.max(p, q) + 0.05) / (Math.min(p, q) + 0.05);
};

test('a label inside a dimmed bar is inked for the dimmed fill, upright and lying, on the canvas and the WebGL layer', () => {
  const PALE = '#fde68a';
  const surface = [0x1a, 0x1a, 0x1a];
  for (const n of [1, 10_000])
    for (const lying of [false, true]) {
      const el = uiHost();
      const said = { color: PALE, label: 'A', text: () => 'in' };
      const a = lying
        ? bar({ ...said, x: [10], y1: [0.3], y2: [0.7] })
        : bar({ ...said, x1: [4], x2: [6], y: [1] });
      const zeros = new Float64Array(n);
      const b = bar({ x1: zeros, x2: zeros.map(() => 0.1), y: zeros, color: BLUE, label: 'B' });
      const chart = plot(el, { ...frame, theme: dark, dim: 0.3, marks: [a, b] });
      const nth = n > 1 ? 1 : 0;
      expect(el.querySelectorAll('canvas')[1]?.style.display ?? 'none', String(n)).toBe(n > 1 ? '' : 'none');
      const [x, y] = lying ? [80, 50] : [50, 50];
      const read = () => {
        const [label] = barLabels(el);
        return [label!.color, contrastOn(label!.color, pixel(el, x, y, nth), surface)] as const;
      };
      const [full, plain] = read();
      expect(full, `${n} ${lying}`).not.toBe(WHITE_TEXT);
      expect(plain).toBeGreaterThan(4.5);
      chart.update({ focused: 'B' });
      const [dimmed, faint] = read();
      expect(dimmed, `${n} ${lying}`).toBe(WHITE_TEXT);
      expect(faint).toBeGreaterThan(4.5);
      chart.update({ focused: 'A' });
      expect(read()[0]).toBe(full);
      chart.update({ focused: 'B', selected: [{ id: 'A', rows: [0] }] });
      expect(read()[0], 'selected').toBe(full);
      chart.update({ focused: null, selected: [] });
      expect(read()).toEqual([full, plain]);
    }
});

test('a paint inks the placed labels again without placing them, on the canvas and the WebGL layer', () => {
  for (const n of [1, 10_000]) {
    const el = uiHost();
    const a = bar({ color: '#fde68a', label: 'A', text: () => 'in', x1: [4], x2: [6], y: [1] });
    let reads = 0;
    const counted = (p: Prepared) => {
      const { labels } = p;
      return Object.defineProperty(p, 'labels', { get: () => (reads++, labels) });
    };
    const [canvas, gl] = [a.prepare.bind(a), a.gl!.prepare.bind(a.gl)];
    a.prepare = (...args) => counted(canvas(...args));
    a.gl!.prepare = (...args) => counted(gl(...args));
    const zeros = new Float64Array(n);
    const b = bar({ x1: zeros, x2: zeros.map(() => 0.1), y: zeros, color: BLUE, label: 'B' });
    const chart = plot(el, { ...frame, theme: dark, dim: 0.3, marks: [a, b] });
    expect(el.querySelectorAll('canvas')[1]?.style.display ?? 'none', String(n)).toBe(n > 1 ? '' : 'none');
    const [placed] = labelsOf(el);
    const full = placed!.style.color;
    reads = 0;
    chart.update({ focused: 'B' });
    expect(labelsOf(el)[0], String(n)).toBe(placed);
    expect(placed!.style.color).toBe(WHITE_TEXT);
    chart.update({ focused: null });
    expect(placed!.style.color).toBe(full);
    expect(reads, String(n)).toBe(0);
    chart.update({ width: 420 });
    expect(reads).toBeGreaterThan(0);
  }
});

test('a stack whose shown members are all missing at a category gets no label there', () => {
  const el = host();
  const seen: [number, number][] = [];
  const text = (i: number, v: number) => (seen.push([i, v]), `net ${v}`);
  plot(el, {
    ...frame,
    y: { domain: [-10, 10], label: '' },
    marks: [
      bar({ x: [2, 5, 8], y: [NaN, 2, NaN], stack: 's', color: RED, label: 'a', text }),
      bar({ x: [2, 5, 8], y: [NaN, 3, 4], stack: 's', color: BLUE, label: 'b', text }),
    ],
  });
  expect(barLabels(el).map(l => l.text)).toEqual(['net 5', 'net 4']);
});

test('bar labels that collide keep the larger value', () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: [bar({ x1: [1, 3], x2: [3, 5], y: [0.5, 0.6], color: RED, text: (_, v) => `value ${v}` })],
  });
  expect(barLabels(el).map(l => l.text)).toEqual(['value 0.6']);
});

test('a stack gets one label, the net sum of its shown members, at the end its sign points to', () => {
  const calls: number[] = [];
  const stacked = (hidden: string[]) => {
    const el = host();
    const text = (i: number, v: number) => (calls.push(v), `net ${v}`);
    plot(el, {
      ...frame,
      y: { domain: [-10, 10], label: '' },
      hidden,
      marks: [
        bar({ x: [5], y: [5], stack: 's', color: RED, label: 'up', text }),
        bar({ x: [5], y: [-3], stack: 's', color: BLUE, label: 'down', text }),
        bar({ x: [5], y: [1], stack: 's', color: GREEN, label: 'more', text }),
      ],
    });
    return barLabels(el).map(({ text, mid, top }) => [text, mid, top]);
  };
  expect(stacked([])).toEqual([['net 3', 50, 4]]);
  expect(calls).toEqual([3]);
  expect(stacked(['more'])).toEqual([['net 2', 50, 9]]);
  expect(stacked(['up'])).toEqual([['net -2', 50, 65]]);
  expect(stacked(['up', 'more'])).toEqual([['net -3', 50, 65]]);
  expect(calls).toEqual([3, 2, -2, -3]);
});

test('a lying stack labels its net sum beside the end its sign points to, never inside its last member', () => {
  const text = (_: number, v: number) => `net ${v}`;
  const stacked = (hidden: string[]) => {
    const el = uiHost();
    plot(el, {
      ...frame,
      width: 400,
      x: { domain: [-20, 20], label: '' },
      y: { domain: [-0.5, 0.5], label: '' },
      hidden,
      marks: [
        bar({ x: [12], y: [0], stack: 's', horizontal: true, color: RED, label: 'up', text }),
        bar({ x: [-8], y: [0], stack: 's', horizontal: true, color: BLUE, label: 'down', text }),
      ],
    });
    return barLabels(el).map(({ text, left, color }) => [text, left, color]);
  };
  const near = (v: number) => expect.closeTo(v, 0);
  expect(stacked([])).toEqual([['net 4', 324, '']]);
  expect(stacked(['down'])).toEqual([['net 12', 324, '']]);
  expect(stacked(['up'])).toEqual([['net -8', near(116 - textWidth('net -8')), '']]);
});

test.each([false, true])(
  'at an 11px font and no margin a zero bar keeps its label, upright and lying (axis titles: %s)',
  titled => {
    const label = titled ? 'title' : '';
    const labelled = (options: Partial<Options>) => {
      const el = host();
      el.style.setProperty('--swiftplot-font-size', '11px');
      plot(el, { width: 200, height: 150, marks: [], ...options });
      return barLabels(el).map(l => l.text);
    };
    const text = () => 'zero';
    expect(
      labelled({
        x: { domain: [0, 10], label },
        y: { domain: [0, 1], label },
        marks: [bar({ x: [5], y: [0], color: RED, text })],
      }),
    ).toEqual(['zero']);
    expect(
      labelled({
        x: { domain: [0, 10], label },
        y: { domain: [0, 1], label },
        marks: [bar({ x: [0], y: [0.5], horizontal: true, color: RED, text })],
      }),
    ).toEqual(['zero']);
    expect(
      labelled({
        x: { domain: [0, 10], label },
        y: { domain: [0, 0.7], label },
        marks: [bar({ x: [5], y: [0.7], color: RED, text: () => 'top' })],
      }),
    ).toEqual(['top']);
    expect(
      labelled({
        x: { domain: [0, 0.7], label },
        y: { domain: [0, 1], label },
        marks: [bar({ x: [0.7], y: [0.5], horizontal: true, color: RED, text: () => 'end' })],
      }),
    ).toEqual(['end']);
  },
);

test.each([
  [150.75, 1],
  [150.75, 2],
  [149.9999995, 1],
])('a zero bar keeps its label on a chart %d px tall with no bottom margin (dpr %d)', (height, dpr) => {
  vi.stubGlobal('devicePixelRatio', dpr);
  onTestFinished(() => void vi.unstubAllGlobals());
  const el = host();
  plot(el, {
    width: 200,
    height,
    margin: { top: 20, right: 0, bottom: 0, left: 0 },
    x: { domain: [0, 10], label: '' },
    y: { domain: [0, 1], label: '' },
    marks: [bar({ x: [5], y: [0], color: RED, text: () => 'zero' })],
  });
  expect(labelsOf(el).map(d => d.textContent)).toEqual(['zero']);
});

test.each([11, 13])(
  'an upright bar ending within a label of the canvas top keeps its label, inside (font %dpx)',
  size => {
    for (let end = 10; end <= 20; end += 0.25) {
      const el = host();
      el.style.setProperty('--swiftplot-font-size', `${size}px`);
      plot(el, {
        width: 200,
        height: 150,
        margin: { top: 0, right: 0, bottom: 20, left: 0 },
        x: { domain: [0, 10], label: '' },
        y: { domain: [0, 1], label: '' },
        marks: [bar({ x: [5], y: [1 - end / 130], color: RED, text: () => 'top' })],
      });
      expect(
        labelsOf(el).map(d => d.textContent),
        String(end),
      ).toEqual(['top']);
    }
  },
);

test.each([
  ['11px', ''],
  ['13px', 'title'],
])(
  "a zero bar's label ends at a baseline that falls between pixels (font %s, axis titles '%s')",
  (size, label) => {
    const el = host();
    el.style.setProperty('--swiftplot-font-size', size);
    let bottom = 0;
    plot(el, {
      width: 200,
      height: 150,
      x: { domain: [0, 10], label },
      y: { domain: [0, 1], label },
      marks: [bar({ x: [5], y: [0], color: RED, text: () => 'zero' })],
      onLayout: l => (bottom = l.height - l.margin.bottom),
    });
    expect(bottom % 1).not.toBe(0);
    const zero = labelsOf(el).find(d => d.textContent === 'zero')!;
    expect(parseFloat(zero.style.top) + zero.getBoundingClientRect().height).toBeLessThanOrEqual(
      bottom + 0.5,
    );
  },
);

test('a lying bar labels inside its far end in white when it fits with 8 px to spare, else beside it', () => {
  const w = textWidth('label');
  const [fits, tight] = [Math.ceil(w) + 10, Math.floor(w) + 6];
  const el = uiHost();
  plot(el, {
    ...frame,
    width: 200,
    x: { domain: [-100, 100], label: '' },
    marks: [
      bar({
        x: [fits, -fits, tight, -tight],
        y1: [0.78, 0.53, 0.28, 0.03],
        y2: [0.96, 0.71, 0.46, 0.21],
        color: RED,
        text: () => 'label',
      }),
    ],
  });
  const near = (v: number) => expect.closeTo(v, 0);
  expect(barLabels(el).map(({ left, top, color }) => [left, top, color])).toEqual([
    [near(100 + fits - 4 - w), 5, WHITE_TEXT],
    [near(100 + tight + 4), 55, ''],
    [near(100 - tight - 4 - w), 80, ''],
    [near(100 - fits + 4), 30, WHITE_TEXT],
  ]);
});

test('a bar label is white only when its text width by 16 px fits the drawn bar, upright or lying', () => {
  const label = (o: BarOptions) => {
    const el = host();
    plot(el, { ...frame, marks: [bar({ ...o, text: () => 'ab' })] });
    return barLabels(el).map(l => l.color);
  };
  const cases: [string, BarOptions, string][] = [
    ['upright, fits', { x1: [4], x2: [6], y: [1], color: RED }, WHITE_TEXT],
    ['upright, too short across', { x1: [4.95], x2: [5.05], y: [1], color: RED }, ''],
    ['upright, too thin', { x1: [4], x2: [6], y1: [0.9], y2: [1], color: RED }, ''],
    ['lying, fits', { x: [8], y1: [0.4], y2: [0.6], color: RED }, WHITE_TEXT],
    ['lying, too short', { x: [0.5], y1: [0.4], y2: [0.6], color: RED }, ''],
    ['lying, too thin', { x: [8], y1: [0.49], y2: [0.51], color: RED }, ''],
  ];
  for (const [name, o, color] of cases) expect([name, label(o)]).toEqual([name, [color]]);
});

const DARK_INK = 'rgb(68, 68, 68)';
const PALE = '#fde68a';
const NAVY = '#1e3a8a';
const insideBar = (
  o: Partial<BarOptions>,
  { lying = false, vars = {}, scheme = 'light', theme = light } = {},
) => {
  const el = varHost(vars);
  el.style.colorScheme = scheme;
  const at = lying ? { x: [8], y1: [0.4], y2: [0.6] } : { x1: [4], x2: [6], y: [1] };
  const chart = plot(el, {
    ...frame,
    theme,
    marks: [bar({ ...at, color: RED, ...o, text: () => 'ab' } as BarOptions)],
  });
  return { el, chart, colors: () => barLabels(el).map(l => l.color) };
};

test('a label inside a bar is dark on a light fill and white on a dark one, upright or lying', () => {
  const cases: [string, Partial<BarOptions>, string][] = [
    ['a light colour', { color: PALE }, DARK_INK],
    ['a dark colour', { color: NAVY }, WHITE_TEXT],
    ['white', { color: '#fff' }, DARK_INK],
    ['black', { color: '#000' }, WHITE_TEXT],
    ['the darkest grey that stays white', { color: '#919191' }, WHITE_TEXT],
    ['the lightest grey that turns dark', { color: '#929292' }, DARK_INK],
    ['a light colour the canvas reads as no hex', { color: 'rgba(253, 230, 138, 0.5)' }, DARK_INK],
    ['a light colour outside sRGB syntax', { color: 'color(display-p3 1 0.95 0.6)' }, DARK_INK],
    ['a variable that resolves light', { color: 'var(--pale)' }, DARK_INK],
    ['light-dark() on its light side', { color: `light-dark(${PALE}, ${NAVY})` }, DARK_INK],
    ['a light fill over a dark colour', { color: NAVY, fill: PALE }, DARK_INK],
    ['a dark fill over a light colour', { color: PALE, fill: NAVY }, WHITE_TEXT],
    ['a blend of a light colour', { color: PALE, fill: gradient(0.4, 1) }, DARK_INK],
    ['a blend of light stops over a dark colour', { color: NAVY, fill: gradient(PALE, PALE) }, DARK_INK],
    ['a blend of dark stops over white', { color: '#fff', fill: gradient('#444', '#444') }, WHITE_TEXT],
    ['transparent', { color: 'transparent' }, ''],
    ['none', { color: 'none' }, ''],
  ];
  for (const lying of [false, true])
    for (const [name, o, color] of cases)
      expect([lying, name, insideBar(o, { lying, vars: { '--pale': PALE } }).colors()]).toEqual([
        lying,
        name,
        [color],
      ]);
});

test('a label beside or above a light bar keeps the theme text colour', () => {
  const el = host();
  plot(el, {
    ...frame,
    y: { domain: [0, 2], label: '' },
    marks: [bar({ x1: [4], x2: [6], y: [1], color: PALE, text: () => 'ab' })],
  });
  expect(barLabels(el).map(l => l.color)).toEqual(['']);
  const lying = host();
  plot(lying, { ...frame, marks: [bar({ x: [0.5], y1: [0.4], y2: [0.6], color: PALE, text: () => 'ab' })] });
  expect(barLabels(lying).map(l => l.color)).toEqual(['']);
});

test('a label inside a blended bar takes the ink of the blend at its value end, upright or lying', () => {
  for (const lying of [false, true]) {
    const toward = lying ? 'right' : 'down';
    const ends = (from: string, to: string) =>
      insideBar({ color: RED, fill: gradient(from, to, toward) }, { lying }).colors();
    expect([lying, ends(PALE, NAVY), ends(NAVY, PALE)]).toEqual(
      lying ? [lying, [WHITE_TEXT], [DARK_INK]] : [lying, [DARK_INK], [WHITE_TEXT]],
    );
  }
});

test("with theme 'dark' a label inside a light bar is the dark ink, and one inside a bar with no fill the theme's text", () => {
  expect(insideBar({ color: PALE }, { theme: dark }).colors()).toEqual([DARK_INK]);
  expect(insideBar({ color: NAVY }, { theme: dark }).colors()).toEqual([WHITE_TEXT]);
  for (const color of ['transparent', 'none']) {
    const { el, colors } = insideBar({ color }, { theme: dark });
    expect(colors()).toEqual(['']);
    expect(getComputedStyle(labelsOf(el)[0]!).color).toBe('rgb(212, 212, 212)');
  }
});

test('a label inside a light-dark() bar follows the colour scheme, and a bar updated to another colour', () => {
  const { el, chart, colors } = insideBar({ color: `light-dark(${PALE}, ${NAVY})` });
  expect(colors()).toEqual([DARK_INK]);
  el.style.colorScheme = 'dark';
  chart.update({ theme: { ...light } });
  expect(colors()).toEqual([WHITE_TEXT]);
  chart.update({ marks: [bar({ x1: [4], x2: [6], y: [1], color: PALE, text: () => 'ab' })] });
  expect(colors()).toEqual([DARK_INK]);
});

test('a label inside a WebGL bar takes the ink of its colour', () => {
  for (const [color, ink] of [
    [PALE, DARK_INK],
    [NAVY, WHITE_TEXT],
  ] as const) {
    const el = host();
    const big = oneBar(color, 20_000).options as BarOptions;
    plot(el, { ...frame, marks: [bar({ ...big, text: i => (i ? '' : 'ab') })] });
    expect(barLabels(el).map(l => l.color)).toEqual([ink]);
    expect(pixel(el, 50, 50, 1)).toEqual(color === PALE ? [253, 230, 138, 255] : [30, 58, 138, 255]);
  }
});

test("a stack's total inside a member under the last is inked for that member's dimmed fill, the same box re-inked, on the canvas and the WebGL layer", () => {
  const surface = [0x1a, 0x1a, 0x1a];
  for (const n of [1, 10_000]) {
    const el = uiHost();
    const member = (label: string, color: string, y: number) =>
      bar({ x: [5], y: [y], width: 4, stack: 's', color, label, text: () => 'ab' });
    const zeros = new Float64Array(n);
    const many = bar({ x1: zeros, x2: zeros.map(() => 0.1), y: zeros, color: BLUE, label: 'C' });
    const chart = plot(el, {
      ...frame,
      y: { domain: [-1, 1], label: '' },
      theme: dark,
      dim: 0.3,
      marks: [member('A', PALE, 1), member('B', NAVY, -0.4), many],
    });
    const nth = n > 1 ? 1 : 0;
    expect(el.querySelectorAll('canvas')[1]?.style.display ?? 'none', String(n)).toBe(n > 1 ? '' : 'none');
    const read = () => {
      const [label] = barLabels(el);
      return [
        label!.color,
        contrastOn(label!.color, pixel(el, 50, 10, nth), surface),
        label!.top,
        label!.left,
      ] as const;
    };
    const [full, plain, top, left] = read();
    expect(full, String(n)).toBe(DARK_INK);
    expect(plain).toBeGreaterThan(4.5);
    chart.update({ focused: 'B' });
    const [dimmed, faint, ...at] = read();
    expect(dimmed, String(n)).toBe(WHITE_TEXT);
    expect(faint).toBeGreaterThan(4.5);
    expect(at).toEqual([top, left]);
    chart.update({ focused: 'A' });
    expect(read()[0]).toBe(full);
    chart.update({ focused: 'B', selected: [{ id: 'A', rows: [0] }] });
    expect(read()[0], 'selected').toBe(full);
    chart.update({ focused: null, selected: [] });
    expect(read()).toEqual([full, plain, top, left]);
  }
});

test('dodged bars and a stack write inside each bar in the ink of the bar the label ends in', () => {
  const dodged = host();
  plot(dodged, {
    ...frame,
    marks: [PALE, NAVY].map(color => bar({ x: [5], y: [1], width: 4, dodge: 'd', color, text: () => 'ab' })),
  });
  expect(barLabels(dodged).map(l => [l.mid < 50, l.color])).toEqual([
    [true, DARK_INK],
    [false, WHITE_TEXT],
  ]);
  const stacked = (colors: string[], values: number[], lying = false, gaps: (number | undefined)[] = []) => {
    const el = host();
    const values_ = { domain: [-1, 1] as [number, number], label: '' };
    plot(el, {
      ...frame,
      ...(lying ? { x: values_, y: { domain: [0, 10] as [number, number], label: '' } } : { y: values_ }),
      marks: colors.map((color, i) =>
        bar({
          ...(lying ? { y: [5], x: [values[i]!], horizontal: true } : { x: [5], y: [values[i]!] }),
          width: 4,
          gap: gaps[i],
          stack: 's',
          color,
          text: () => 'ab',
        }),
      ),
    });
    return barLabels(el).map(l => l.color);
  };
  for (const lying of [false, true]) {
    expect([lying, stacked([NAVY, PALE], [0.5, 0.5], lying)]).toEqual([lying, [DARK_INK]]);
    expect([lying, stacked([PALE, NAVY], [0.5, 0.5], lying)]).toEqual([lying, [WHITE_TEXT]]);
  }
  // The total ends in the last member on its side of zero, not in the last member, which lies on the other.
  expect(stacked([PALE, NAVY], [1, -0.4])).toEqual([DARK_INK]);
  expect(stacked([NAVY, PALE], [1, -0.4])).toEqual([WHITE_TEXT]);
  // The label is fitted on the member it is inked on, not on a sliver of the last one.
  for (const lying of [false, true]) {
    expect([lying, stacked([NAVY, PALE], [1, -0.01], lying)]).toEqual([lying, [WHITE_TEXT]]);
    expect([lying, stacked([PALE, NAVY], [1, -0.01], lying)]).toEqual([lying, [DARK_INK]]);
    expect([lying, stacked([NAVY, PALE], [-1, 0.01], lying)]).toEqual([lying, [WHITE_TEXT]]);
    // Each member keeps its own gap, none when it has none.
    expect([lying, stacked([NAVY, PALE], [1, -0.01], lying, [undefined, 40])]).toEqual([lying, [WHITE_TEXT]]);
    expect([lying, stacked([NAVY, PALE], [1, -0.01], lying, [40, 0])]).toEqual([lying, ['']]);
  }
});

test('a label inside a slice, a funnel stage, a treemap cell and a sunburst ring takes the ink of its own shade', () => {
  const inks = (options: Options) => {
    const el = host();
    plot(el, { width: 300, height: 300, margin: { top: 0, right: 0, bottom: 0, left: 0 }, ...options });
    return labelsOf(el).map(d => [d.textContent, d.style.color]);
  };
  const two = { values: [1, 1], colors: [PALE, NAVY], text: (i: number) => `n${i}` };
  const both = [
    ['n0', DARK_INK],
    ['n1', WHITE_TEXT],
  ];
  expect(inks({ frame: 'polar', marks: [arcs(two)] })).toEqual(both);
  expect(inks({ frame: 'blank', marks: [funnel(two)] })).toEqual(both);
  // A blend paints every stage from the first colour.
  expect(inks({ frame: 'blank', marks: [funnel({ ...two, fill: gradient(1, 0.6) })] })).toEqual([
    ['n0', DARK_INK],
    ['n1', DARK_INK],
  ]);
  // Each label is inked for the blend where it stands, not for the colour the blend leaves unused.
  expect(
    inks({ frame: 'blank', marks: [funnel({ ...two, colors: ['#fff'], fill: gradient('#444', '#444') })] }),
  ).toEqual([
    ['n0', WHITE_TEXT],
    ['n1', WHITE_TEXT],
  ]);
  expect(inks({ frame: 'blank', marks: [funnel({ ...two, fill: gradient(PALE, NAVY) })] })).toEqual([
    ['n0', DARK_INK],
    ['n1', WHITE_TEXT],
  ]);
  for (const [frame, mark] of [
    ['blank', treemap],
    ['polar', sunburst],
  ] as const) {
    const seen = inks({ frame, marks: [mark({ ...twigs, colors: [PALE, NAVY] })] });
    expect(seen.length).toBeGreaterThan(1);
    expect(seen).toContainEqual(['B', WHITE_TEXT]);
    for (const [text, color] of seen)
      expect([text, color]).toEqual([text, text === 'B' ? WHITE_TEXT : DARK_INK]);
  }
  // A lone root is grey, #999, which takes the dark ink.
  const lone = fromTree({ name: 'All', children: [{ name: 'X', value: 1 }] });
  expect(inks({ frame: 'polar', marks: [sunburst({ ...lone, colors: [NAVY] })] })).toEqual([
    ['All', DARK_INK],
    ['X', WHITE_TEXT],
  ]);
});

test("with theme 'dark' a label inside a light slice is the dark ink, and on dark slices white as on 0.8.0", () => {
  const el = host();
  plot(el, {
    ...pie,
    width: 300,
    height: 300,
    theme: dark,
    marks: [arcs({ values: [1, 1, 1], colors: [PALE, RED, BLUE], text: (i: number) => `n${i}` })],
  });
  expect(Object.fromEntries(labelsOf(el).map(d => [d.textContent, d.style.color]))).toEqual({
    n0: DARK_INK,
    n1: WHITE_TEXT,
    n2: WHITE_TEXT,
  });
});

test('a label inside a shape painted see-through takes the ink of its colour blended over the surface', () => {
  const half = 'rgba(253, 230, 138, 0.5)';
  // Over #1a1a1a at half its strength the light colour is a mid tone, which white reads better on.
  for (const [o, ink] of [
    [{ color: PALE, alpha: 0.5 }, WHITE_TEXT],
    [{ color: half }, WHITE_TEXT],
    [{ color: half, alpha: 0.5 }, WHITE_TEXT],
    [{ color: PALE, alpha: 0.99 }, DARK_INK],
    [{ color: PALE, alpha: 0 }, ''],
  ] as const)
    expect([o, insideBar(o, { theme: dark }).colors()]).toEqual([o, [ink]]);
  // Over white a dark colour at a third of its strength is a light tint.
  expect(insideBar({ color: NAVY, alpha: 0.3 }).colors()).toEqual([DARK_INK]);
  expect(insideBar({ color: NAVY, alpha: 0.3 }, { lying: true }).colors()).toEqual([DARK_INK]);
  const stacked = (alpha: number) => {
    const el = host();
    plot(el, {
      ...frame,
      theme: dark,
      y: { domain: [-1, 1], label: '' },
      marks: [NAVY, PALE].map((color, i) =>
        bar({ x: [5], y: [0.5], width: 4, stack: 's', color, alpha: i ? alpha : 1, text: () => 'ab' }),
      ),
    });
    return barLabels(el).map(l => l.color);
  };
  expect(stacked(1)).toEqual([DARK_INK]);
  expect(stacked(0.5)).toEqual([WHITE_TEXT]);
  const inks = (options: Options) => {
    const el = host();
    plot(el, {
      width: 300,
      height: 300,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
      theme: dark,
      ...options,
    });
    return labelsOf(el).map(d => d.style.color);
  };
  const one = { values: [1], colors: [PALE], text: () => 'n' };
  const lone = fromTree({ name: 'A', value: 1 });
  for (const [frame, make] of [
    ['polar', (alpha: number) => arcs({ ...one, alpha })],
    ['blank', (alpha: number) => funnel({ ...one, alpha })],
    ['blank', (alpha: number) => treemap({ ...lone, colors: [PALE], alpha })],
    ['polar', (alpha: number) => sunburst({ ...lone, colors: [PALE], alpha })],
  ] as const)
    for (const [alpha, ink] of [
      [1, DARK_INK],
      [0.5, WHITE_TEXT],
    ] as const) {
      const mark = make(alpha);
      expect([mark.type, alpha, inks({ frame, marks: [mark] })]).toEqual([mark.type, alpha, [ink]]);
    }
  expect(
    inks({ frame: 'polar', marks: [arcs({ ...one, values: [1, 1], colors: [PALE], sweep: 0 })] }),
  ).toEqual([WHITE_TEXT, WHITE_TEXT]);
  expect(inks({ frame: 'blank', marks: [treemap({ ...lone, colors: [PALE], shade: 0.2 })] })).toEqual([
    WHITE_TEXT,
  ]);
});

test("a deep sunburst's faded outer rings take the ink of the colour they are painted in, on either theme", () => {
  const chain = fromTree({
    name: 'A',
    children: [{ name: 'B', children: [{ name: 'C', children: [{ name: 'D', value: 1 }] }] }],
  });
  const inks = (colors: string[], o: { theme?: typeof dark; shade?: number } = {}) => {
    const el = host();
    plot(el, {
      width: 300,
      height: 300,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
      theme: o.theme,
      frame: 'polar',
      marks: [sunburst({ ...chain, colors, shade: o.shade })],
    });
    return Object.fromEntries(labelsOf(el).map(d => [d.textContent, d.style.color]));
  };
  // Rings painted at 1, 0.85, 0.7 and 0.55: over #1a1a1a only the last is dark enough for white.
  expect(inks([PALE], { theme: dark })).toEqual({ A: DARK_INK, B: DARK_INK, C: DARK_INK, D: WHITE_TEXT });
  // The lone root is grey. Over white the last palette colour fades from one white reads on to a tint the dark ink does.
  expect(inks([palette[7]!])).toEqual({ A: DARK_INK, B: WHITE_TEXT, C: WHITE_TEXT, D: DARK_INK });
  // A shade replaces the fade: the disc at the centre is full, the outer ring near the rim faint.
  expect(inks([PALE], { theme: dark, shade: 0.2 })).toEqual({
    A: DARK_INK,
    B: DARK_INK,
    C: WHITE_TEXT,
    D: WHITE_TEXT,
  });
});

test('every colour of both palettes keeps a white label inside its shape', () => {
  for (const color of [...palette, ...paletteDark])
    expect([color, insideBar({ color }).colors()]).toEqual([color, [WHITE_TEXT]]);
});

test('toBlob draws a label inside a bar in the ink chosen for it', async () => {
  for (const [color, ink] of [
    [PALE, (p: number[]) => p[0]! < 150 && p[1]! < 150 && p[2]! < 150],
    [NAVY, (p: number[]) => p[0]! > 240 && p[1]! > 240 && p[2]! > 240],
  ] as const) {
    const { el, chart } = insideBar({ color });
    const png = await decode(await toBlob(chart, { scale: 1 }));
    expect([color, inBox(png, boxIn(el, labelsOf(el)[0]!)).some(ink)]).toEqual([color, true]);
  }
});

test('on a reversed value axis a bar labels and rounds the end its value reaches on screen, upright or lying', () => {
  const w = textWidth('ab');
  expect(w + 8).toBeLessThanOrEqual(25);
  const near = (v: number) => expect.closeTo(v, 0);
  for (const lying of [false, true])
    for (const reversed of [false, true])
      for (const v of [5, -5]) {
        const el = uiHost();
        const values: Axis = { domain: reversed ? [10, -10] : [-10, 10], label: '' };
        plot(el, {
          ...frame,
          ...(lying ? { x: values } : { y: values }),
          marks: [
            bar({
              ...(lying ? { x: [v], y1: [0.4], y2: [0.6] } : { x1: [4], x2: [6], y: [v] }),
              radius: 6,
              color: RED,
              text: () => 'ab',
            }),
          ],
        });
        const ahead = v > 0 !== reversed;
        const end = lying ? (ahead ? 75 : 25) : ahead ? 25 : 75;
        const [tip, root] = ahead === lying ? [end - 1, 50] : [end, 49];
        const corners = lying
          ? [pixel(el, tip, 40)[3], pixel(el, root, 40)]
          : [pixel(el, 40, tip)[3], pixel(el, 40, root)];
        const placed = barLabels(el).map(l => (lying ? [l.left, l.top, l.color] : [l.mid, l.top, l.color]));
        const expected = lying
          ? [near(ahead ? end - 4 - w : end + 4), 42, WHITE_TEXT]
          : [50, ahead ? end - 16 : end, ''];
        expect([lying, reversed, v, corners, placed]).toEqual([
          lying,
          reversed,
          v,
          [0, RED_PIXEL],
          [expected],
        ]);
      }
});

test('a bar with a missing bound is not labelled, upright or lying', () => {
  const seen: number[] = [];
  const el = host();
  plot(el, {
    ...frame,
    marks: [
      bar({
        x1: [NaN, 2, 4],
        x2: [2, 3, 5],
        y1: [0, NaN, 0],
        y2: [1, 1, 0.5],
        color: RED,
        text: i => (seen.push(i), 'up'),
      }),
      bar({ x: [5, 5], y1: [NaN, 0.1], y2: [0.9, 0.2], color: BLUE, text: i => (seen.push(10 + i), 'side') }),
    ],
  });
  expect(seen).toEqual([2, 11]);
  expect(
    barLabels(el)
      .map(l => l.text)
      .sort(),
  ).toEqual(['side', 'up']);
});

test('a bar near the largest double keeps its label', () => {
  const el = host();
  plot(el, {
    ...frame,
    y: { domain: [0, 1.5e308], label: '' },
    marks: [bar({ x1: [4], x2: [6], y: [1e308], color: RED, text: () => 'huge' })],
  });
  expect(barLabels(el).map(l => l.text)).toEqual(['huge']);
});

test('bars drawn by WebGL carry their labels too', () => {
  const el = host();
  plot(el, {
    ...frame,
    marks: [
      bar({ x1: padded(2, 6), x2: padded(4, 8), y: padded(0.5, 1), color: BLUE, text: (_, v) => `${v}` }),
    ],
  });
  expect(pixel(el, 30, 75, 1)).toEqual([0, 0, 255, 255]);
  expect(barLabels(el).map(({ text, mid, top, color }) => [text, mid, top, color])).toEqual([
    ['1', 70, 0, WHITE_TEXT],
    ['0.5', 30, 34, ''],
  ]);
});

const FIGTREE = new URL('../../../site/public/fonts/figtree-normal.woff2', import.meta.url).href;
const UI = 'system-ui,sans-serif';
const measured = (family: string, s: string, size = 12, doc = document) => {
  const pen = doc.createElement('canvas').getContext('2d')!;
  pen.font = `${size}px ${family}`;
  return pen.measureText(s).width;
};
const widestIn = (family: string, labels: readonly string[], doc = document) =>
  Math.max(...labels.map(s => measured(family, s, 12, doc)));
/** A generic family whose width of these labels differs from system-ui's by at least one glyph; no named font is assumed. */
const otherFamily = (labels: readonly string[]) =>
  ['monospace', 'serif', 'cursive'].find(
    f => Math.abs(widestIn(f, labels) - widestIn(UI, labels)) >= measured(UI, 'x'),
  );
const inFamily = (family: string, css = '') => {
  const el = host();
  el.style.cssText = css;
  el.style.fontFamily = family;
  return el;
};
const FRUIT = ['apple crumble', 'pears', 'quince jelly'];
const fruity = (onLayout?: (l: Layout) => void): Options => ({
  width: 300,
  height: 200,
  x: { domain: [0, 10], label: '' },
  y: band({ label: '', categories: FRUIT }),
  marks: [line({ x: [0, 10], y: [0, 2], color: RED, label: 'fruit' })],
  onLayout,
});
const leftOf = (onLayout: ReturnType<typeof vi.fn>) => (onLayout.mock.lastCall![0] as Layout).margin.left;
/** Every element with text of its own: a text node among its children. */
const textLeaves = (el: HTMLElement) =>
  [...el.querySelectorAll<HTMLElement>('*')].filter(e =>
    [...e.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent!.trim()),
  );

test("a chart's text is in its element's family: tick labels, legend, tooltip, labels and the table", ({
  skip,
}) => {
  const family = otherFamily(FRUIT);
  if (!family) return skip('no generic family measures differently from system-ui here');
  const el = inFamily(family);
  plot(el, {
    ...fruity(),
    marks: [...fruity().marks, labelled([{ x: 150, y: 100, text: 'note' }])],
    use: [
      legend(),
      tooltip({ mode: 'x', title: String, value: String }),
      table({ mode: 'x', title: String, value: String }),
    ],
  });
  hover(el, 150, 100);
  const tip = [...el.querySelectorAll('div')].find(d => d.style.zIndex === '100')!;
  expect(tip.style.display).not.toBe('none');
  const leaves = textLeaves(el);
  for (const text of ['pears', 'fruit', 'note', 'View data'])
    expect(leaves.map(e => e.textContent)).toContain(text);
  expect(leaves.filter(e => tip.contains(e))).not.toEqual([]);
  const want = getComputedStyle(el).fontFamily;
  expect(want).not.toBe(getComputedStyle(uiHost()).fontFamily);
  for (const e of leaves)
    expect([e.textContent, getComputedStyle(e).fontFamily]).toEqual([e.textContent, want]);
});

test('margins, thinning and legend rows are measured in the family of the chart, and two charts with two fonts share no widths', ({
  skip,
}) => {
  const family = otherFamily(FRUIT);
  if (!family) return skip('no generic family measures differently from system-ui here');
  const [a, b] = [vi.fn(), vi.fn()];
  plot(inFamily(family), fruity(a));
  plot(uiHost(), fruity(b));
  expect(leftOf(a)).toBe(14 + Math.ceil(widestIn(family, FRUIT)));
  expect(leftOf(b)).toBe(14 + Math.ceil(widestIn(UI, FRUIT)));
  expect(leftOf(a)).not.toBe(leftOf(b));

  const names = Array.from({ length: 30 }, (_, i) => `name ${String.fromCharCode(97 + (i % 26))}${i}`);
  const wide = otherFamily(names);
  if (!wide) return skip('no generic family measures these names differently from system-ui here');
  const count = (length: number, fam: string) =>
    Math.ceil(
      names.length / Math.ceil(names.length / Math.max(1, Math.floor(length / (widestIn(fam, names) + 16)))),
    );
  const thinned = (el: HTMLElement, width: number) => {
    const onLayout = vi.fn();
    plot(el, {
      width,
      height: 100,
      x: band({ label: '', categories: names }),
      y: { domain: [0, 1], label: '' },
      marks: [],
      onLayout,
    });
    const { margin } = onLayout.mock.lastCall![0] as Layout;
    return [
      textLeaves(el).filter(e => names.includes(e.textContent!)).length,
      width - margin.left - margin.right,
    ] as const;
  };
  let width = 200;
  for (; width <= 1000; width += 10) {
    const [[shownOther, other], [shownUi, ui]] = [thinned(inFamily(wide), width), thinned(uiHost(), width)];
    expect(shownOther).toBe(count(other, wide));
    expect(shownUi).toBe(count(ui, UI));
    if (shownOther !== shownUi) break;
  }
  expect(width, 'some width thins the two families differently').toBeLessThanOrEqual(1000);

  const labels = ['alpha beta', 'gamma delta'];
  const need = (fam: string) => 16 * 2 + 14 + labels.reduce((s, l) => s + measured(fam, l), 0);
  const room = Math.round((need(family) + need(UI)) / 2) + 20;
  const rows = (el: HTMLElement) => {
    plot(el, {
      width: room,
      height: 200,
      margin: { top: 10, right: 10, bottom: 10, left: 10 },
      marks: labels.map(label => line({ x: [0, 1], y: [0, 1], color: RED, label })),
      use: [legend()],
    });
    return new Set(entriesOf(el).map(e => e.getBoundingClientRect().top)).size;
  };
  expect(rows(inFamily(family))).toBe(need(family) <= room - 20 ? 1 : 2);
  expect(rows(uiHost())).toBe(need(UI) <= room - 20 ? 1 : 2);
});

test('a chart in an iframe whose document alone has a font measures in that document', async () => {
  const { view, doc, el } = await framed();
  const face = new view.FontFace('OnlyThere', await (await fetch(FIGTREE)).arrayBuffer());
  doc.fonts.add(face);
  await face.load();
  el.style.fontFamily = 'OnlyThere, monospace';
  const onLayout = vi.fn();
  plot(el, fruity(onLayout));
  const there = widestIn('OnlyThere, monospace', FRUIT, doc);
  expect(there).not.toBe(widestIn('OnlyThere, monospace', FRUIT));
  expect(leftOf(onLayout)).toBe(14 + Math.ceil(there));
});

test('--swiftplot-font-size sets the size of the text, the estimate and the label boxes; unset it is 12px as before', () => {
  const sized = (css: string) => {
    const el = inFamily(UI, css);
    const onLayout = vi.fn();
    plot(el, {
      width: 300,
      height: 200,
      x: { domain: [0, 10], label: '' },
      y: { domain: [0, 1000], label: '' },
      marks: [labelled([{ x: 150, y: 100, text: 'note' }])],
      onLayout,
    });
    const tick = textLeaves(el).find(e => e.textContent === '1000')!;
    const note = textLeaves(el).find(e => e.textContent === 'note')!;
    return {
      left: leftOf(onLayout),
      bottom: (onLayout.mock.lastCall![0] as Layout).margin.bottom,
      size: getComputedStyle(tick).fontSize,
      box: [parseFloat(note.style.top), parseFloat(note.style.lineHeight)],
    };
  };
  expect(sized('--swiftplot-font-size: 14px')).toEqual({
    left: expect.closeTo((14 * 14) / 12 + Math.ceil((4 * 7 * 14) / 12), 9),
    bottom: expect.closeTo((10 * 14) / 12 + Math.ceil((16 * 14) / 12), 9),
    size: '14px',
    box: [expect.closeTo(100 - (8 * 14) / 12, 3), expect.closeTo((16 * 14) / 12, 3)],
  });
  const today = { left: 14 + 28, bottom: 26, size: '12px', box: [92, 16] };
  expect(sized('')).toEqual(today);
  expect(sized('font-size: 16px')).toEqual(today);
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  expect(sized('--swiftplot-font-size: 1.25em')).toEqual(today);
  expect(sized('--swiftplot-font-size: 1.25em')).toEqual(today);
  expect(warn).toHaveBeenCalledTimes(1);
  expect(warn.mock.calls[0]![0]).toMatch(/--swiftplot-font-size "1.25em"/);
  warn.mockRestore();

  const onLayout = vi.fn();
  plot(uiHost(), fruity(onLayout));
  expect(leftOf(onLayout)).toBe(14 + Math.ceil(Math.max(...FRUIT.map(textWidth))));
});

test("at a 16px --swiftplot-font-size the marks' labels keep their room: bar, donut centre, radar rim, treemap and funnel", () => {
  const BIG = '--swiftplot-font-size: 16px';
  const k = 16 / 12;
  const tops = (el: HTMLElement) =>
    Object.fromEntries(labelsOf(el).map(d => [d.textContent!, parseFloat(d.style.top)]));

  const upright = inFamily(UI, BIG);
  plot(upright, { ...frame, marks: [bar({ x1: [4], x2: [6], y: [0.5], color: RED, text: () => '10' })] });
  expect(tops(upright)).toEqual({ 10: expect.closeTo(50 - 16 * k, 3) });

  // '1000' is estimated at 7 px a digit: with its 8 px it fits the 40 px bar at 12px and not at 16px.
  const lying = (css: string) => {
    const el = inFamily(UI, css);
    plot(el, { ...frame, marks: [bar({ x: [4], y1: [0.3], y2: [0.7], color: RED, text: () => '1000' })] });
    return barLabels(el).map(l => [l.left, l.color]);
  };
  expect(lying('')).toEqual([[36 - 28, WHITE_TEXT]]);
  expect(lying(BIG)).toEqual([[Math.round((40 + 4 * k) * 10) / 10, '']]);

  const donut = inFamily(UI, BIG);
  plot(donut, {
    ...pie,
    width: 300,
    height: 300,
    marks: [
      arcs({ values: [1, 1], colors: [RED, BLUE], inner: 0.6, center: { value: '1240', caption: 'users' } }),
    ],
  });
  expect(tops(donut)).toEqual({
    1240: expect.closeTo(150 - 21 * k, 3),
    users: expect.closeTo(150 + 5 * k, 3),
  });

  const web = inFamily(UI, BIG);
  plot(web, {
    ...pie,
    width: 300,
    height: 300,
    marks: radar({ axes: ['A', 'B', 'C', 'D'], max: 1, series: [{ values: [1, 1, 1, 1], color: RED }] }),
  });
  const spokes = tops(web);
  expect(spokes['1'], 'the rim value').toBeDefined();
  expect(spokes['1']! - spokes.A!).toBeCloseTo(21 * k, 3);

  const leaf = (css: string) => {
    const el = inFamily(UI, css);
    plot(el, {
      ...blank,
      height: 24,
      marks: [treemap({ nodes: ['a'], parent: [-1], value: [1], colors: [RED] })],
    });
    return labelsOf(el).map(d => d.textContent);
  };
  expect(leaf('')).toEqual(['a']);
  expect(leaf(BIG)).toEqual([]);

  // Five stages of 100 px are 19 px tall each: room for a 16 px line box and not for a 21.3 px one.
  const stages = (css: string) => {
    const el = inFamily(UI, css);
    plot(el, { ...blank, marks: [funnel({ values: [1, 1, 1, 1, 1], colors: [RED], text: () => '1' })] });
    return labelsOf(el).length;
  };
  expect(stages('')).toBe(5);
  expect(stages(BIG)).toBe(0);
});

test("at a 16px --swiftplot-font-size every mark's labels keep their scaled gap from their own line or shape, inside the plot", () => {
  const BIG = '--swiftplot-font-size: 16px';
  const k = 16 / 12;
  const boxes = (options: Options) => {
    const el = inFamily(UI, BIG);
    plot(el, options);
    return Object.fromEntries(
      labelsOf(el).map(d => {
        const [l, t] = [parseFloat(d.style.left), parseFloat(d.style.top)];
        const [r, b] = [l + parseFloat(d.style.width), t + parseFloat(d.style.lineHeight)];
        return [d.textContent!, { l, t, r, b }];
      }),
    );
  };

  // RULED's plot is 10..90 both ways: x = 2 is at 26 px and y = 5 at 50 px.
  const upright = boxes({ ...RULED, marks: [rule({ x: 2, color: BLUE, text: 'now' })] });
  expect(upright.now).toMatchObject({ l: expect.closeTo(26 + 4 * k, 3), t: expect.closeTo(10 + 2 * k, 3) });
  const across = boxes({ ...RULED, marks: [rule({ y: 5, color: BLUE, text: 'goal' })] });
  expect(across.goal).toMatchObject({ r: expect.closeTo(90 - 4 * k, 3), b: expect.closeTo(50 - k, 3) });

  const zoned = boxes({ ...RULED, marks: [zone({ y1: 8, y2: 10, color: BLUE, text: 'peak' })] });
  expect(zoned.peak).toMatchObject({ l: expect.closeTo(10 + 4 * k, 3), t: expect.closeTo(10 + 2 * k, 3) });

  const leaf = boxes({
    ...blank,
    marks: [treemap({ nodes: ['a'], parent: [-1], value: [1], colors: [RED] })],
  });
  expect(leaf.a).toMatchObject({ l: expect.closeTo(0.5 + 4 * k, 3), t: expect.closeTo(0.5 + 2 * k, 3) });

  // The second stage is a fifth as wide, 60 px across on a 300 px plot: its text goes beside it.
  const stages = boxes({
    ...blank,
    width: 300,
    marks: [funnel({ values: [1, 0.2], colors: [RED], text: i => (i ? 'second stage' : '1') })],
  });
  expect(stages['second stage']).toMatchObject({ l: expect.closeTo(150 + 30 + 8 * k, 3) });

  const rings = boxes({
    ...pie,
    width: 300,
    height: 300,
    marks: [radialBars({ values: [1, 2], colors: [RED, BLUE], labels: ['one', 'two'] })],
  });
  expect(rings.one).toMatchObject({ r: expect.closeTo(150 - 6 * k, 3) });
  expect(rings.two).toMatchObject({ r: expect.closeTo(150 - 6 * k, 3) });

  // Nodes are 12 px thick: the first column's text starts after it, the last column's ends before it.
  const flows = boxes({
    ...blank,
    width: 300,
    marks: [sankey({ nodes: ['from', 'to'], source: [0], target: [1], value: [1], colors: [RED] })],
  });
  expect(flows.from).toMatchObject({ l: expect.closeTo(12 + 6 * k, 3) });
  expect(flows.to).toMatchObject({ r: expect.closeTo(300 - 12 - 6 * k, 3) });
});

test('at a 20px --swiftplot-font-size the y and y2 titles stay inside the chart, and the root resets variant and stretch', () => {
  const el = inFamily(UI, '--swiftplot-font-size: 20px; font-variant: small-caps; font-stretch: condensed');
  plot(el, {
    width: 300,
    height: 200,
    x: { domain: [0, 10], label: '' },
    y: { domain: [0, 1], label: 'left title' },
    y2: { domain: [0, 1], label: 'right title' },
    marks: [],
  });
  const at = el.getBoundingClientRect();
  const [left, right] = ['left title', 'right title'].map(t =>
    textLeaves(el)
      .find(e => e.textContent === t)!
      .getBoundingClientRect(),
  );
  expect(left!.left).toBeGreaterThanOrEqual(at.left);
  expect(right!.right).toBeLessThanOrEqual(at.right);
  const tick = getComputedStyle(textLeaves(el).find(e => e.textContent === '1')!);
  expect([tick.fontVariantCaps, tick.fontStretch]).toEqual(['normal', '100%']);
});

test('at 6px and 36px the y and y2 tick labels and the axis titles sit inside the chart, their gaps to the axes and edges scaled', () => {
  for (const size of [6, 36]) {
    const s = size / 12;
    const el = inFamily(UI, `--swiftplot-font-size: ${size}px`);
    const onLayout = vi.fn();
    plot(el, {
      width: 600,
      height: 600,
      x: { domain: [0, 10], label: 'across' },
      y: { domain: [0, 1000], label: '' },
      y2: { domain: [0, 1000], label: '' },
      marks: [],
      onLayout,
    });
    const { margin } = onLayout.mock.lastCall![0] as Layout;
    const at = el.firstElementChild!.getBoundingClientRect();
    const boxes = textLeaves(el).map(e => [e.textContent!, e.getBoundingClientRect()] as const);
    const ticks = boxes.filter(([t]) => t === '1000');
    expect(ticks.length, `${size}px`).toBe(2);
    const [[, l], [, r]] = ticks.sort((a, b) => a[1].left - b[1].left) as [
      [string, DOMRect],
      [string, DOMRect],
    ];
    expect(l.right - at.left).toBeCloseTo(margin.left - 8 * s, 0);
    expect(r.left - at.left).toBeCloseTo(600 - margin.right + 8 * s, 0);
    for (const [t, b] of boxes) {
      const where = `${size}px ${t}`;
      expect(b.left, where).toBeGreaterThanOrEqual(at.left - 0.5);
      expect(b.right, where).toBeLessThanOrEqual(at.right + 0.5);
      expect(b.top, where).toBeGreaterThanOrEqual(at.top - 0.5);
      expect(b.bottom, where).toBeLessThanOrEqual(at.bottom + 0.5);
    }
  }
});

test('rotated x tick labels under given margins move when the font size changes and the chart lays out again', () => {
  const el = inFamily(UI);
  const chart = plot(el, {
    width: 300,
    height: 400,
    margin: { top: 10, right: 10, bottom: 60, left: 30 },
    x: { ...band({ label: '', categories: ['a', 'b'] }), rotate: 45 },
    y: { domain: [0, 1], label: '' },
    marks: [],
  });
  const tops = () =>
    textLeaves(el).flatMap(e => (e.style.transform.includes('rotate') ? [parseFloat(e.style.top)] : []));
  const cos = Math.SQRT1_2;
  expect(tops()).toEqual([340 + 8 + 8 * cos, 340 + 8 + 8 * cos].map(v => expect.closeTo(v, 3)));
  el.style.setProperty('--swiftplot-font-size', '14px');
  chart.update({ theme: { ...light } });
  const half = (16 * 14) / 12 / 2;
  expect(tops()).toEqual(
    [340 + 8 * (14 / 12) + half * cos, 340 + 8 * (14 / 12) + half * cos].map(v => expect.closeTo(v, 3)),
  );
});

test('at 24px and 36px every x tick label stays inside the chart: wide and narrow end labels, upright and turned either way, under a window too', () => {
  const ends = (wide: boolean) => (v: number) =>
    v === 0 || v === 10 ? (wide ? 'WWWWWWWW' : 'iiiiiiii') : String(v);
  const laid = (size: number, rotate: number, wide: boolean, view?: Span) => {
    const el = inFamily(UI, `--swiftplot-font-size: ${size}px`);
    const onLayout = vi.fn();
    plot(el, {
      width: 1000,
      height: 600,
      x: { domain: [0, 10], label: '', rotate, step: 10, format: ends(wide) },
      y: { domain: [0, 1], label: '' },
      marks: [],
      onLayout,
      ...(view && { view: { x: view } }),
    });
    const at = el.firstElementChild!.getBoundingClientRect();
    const ticks = textLeaves(el).filter(e => /^(W+|i+)$/.test(e.textContent!));
    return { at, ticks, margin: (onLayout.mock.lastCall![0] as Layout).margin };
  };
  for (const size of [24, 36])
    for (const rotate of [0, 45, -45, 90, -90])
      for (const view of [undefined, [2, 10] as Span, [0, 8] as Span]) {
        const { at, ticks } = laid(size, rotate, true, view);
        expect(
          ticks.map(e => e.textContent),
          `${size}px ${rotate}° ${String(view)}`,
        ).toContain('WWWWWWWW');
        for (const e of ticks) {
          const r = e.getBoundingClientRect();
          const where = `${size}px ${rotate}° ${String(view)} ${e.textContent}`;
          expect(r.left, where).toBeGreaterThanOrEqual(at.left - 0.5);
          expect(r.right, where).toBeLessThanOrEqual(at.right + 0.5);
        }
      }
  const [wide, narrow] = [laid(24, 0, true), laid(24, 0, false)];
  expect(narrow.margin.left).toBeLessThan(wide.margin.left);
  expect(narrow.margin.right).toBeLessThan(wide.margin.right);
});

test('an upright bar label at 24px gets its whole box above the plot from the automatic top margin, and an explicit one is kept', () => {
  const top = (margin: Partial<Options['margin']>) => {
    const el = inFamily(UI, '--swiftplot-font-size: 24px');
    const onLayout = vi.fn();
    plot(el, {
      ...frame,
      width: 300,
      height: 300,
      margin: margin as Options['margin'],
      marks: [bar({ x1: [4], x2: [6], y: [1], color: RED, text: () => '10' })],
      onLayout,
    });
    const [label] = labelsOf(el);
    return {
      top: (onLayout.mock.lastCall![0] as Layout).margin.top,
      box: [parseFloat(label!.style.top), parseFloat(label!.style.top) + parseFloat(label!.style.lineHeight)],
      color: label!.style.color,
    };
  };
  expect(top({ right: 0, bottom: 0, left: 0 })).toEqual({ top: 24 + 32, box: [24, 56], color: '' });
  expect(top({ top: 10, right: 0, bottom: 0, left: 0 })).toMatchObject({ top: 10, color: WHITE_TEXT });
});

test('an update that fails validation leaves the font as it was, and an equal theme then applies a size changed meanwhile', () => {
  const opts: Options = {
    width: 300,
    height: 200,
    x: { domain: [0, 10], label: '' },
    y: { domain: [0, 1], label: '' },
    marks: [],
  };
  const placed = (el: HTMLElement) => textLeaves(el).map(e => [e.textContent, e.style.top, e.style.left]);
  const el = inFamily(UI);
  const chart = plot(el, opts);
  const root = el.firstElementChild as HTMLElement;
  const at12 = placed(el);
  el.style.setProperty('--swiftplot-font-size', '24px');
  expect(() => chart.update({ theme: { ...light }, x: { domain: [0, 10], label: '', rotate: 120 } })).toThrow(
    /rotate takes -90 to 90/,
  );
  expect(root.style.fontSize).toBe('12px');
  expect(placed(el)).toEqual(at12);
  chart.update({ theme: { ...light } });
  expect(root.style.fontSize).toBe('24px');
  const fresh = inFamily(UI, '--swiftplot-font-size: 24px');
  plot(fresh, opts);
  expect(placed(el)).toEqual(placed(fresh));
  expect(placed(el)).not.toEqual(at12);
});

test('legend rows grow with --swiftplot-font-size, set at the start or later, so entries are not cut and the plot starts below them', () => {
  const el = inFamily(UI);
  let chart!: Internals;
  const named = (label: string) => line({ x: [0, 10], y: [0.5, 0.5], color: RED, label });
  const shown = plot(el, {
    ...frame,
    width: 300,
    height: 300,
    marks: [named('Ågjy'), named('Qpq')],
    use: [legend(), c => ((chart = c), { destroy() {} })],
  });
  const fits = (rows: number) => {
    const items = [...el.querySelectorAll('span')].filter(s => s.children.length);
    expect(items).toHaveLength(2);
    for (const item of items) {
      const [box, row] = [item.getBoundingClientRect(), item.parentElement!.getBoundingClientRect()];
      expect(box.top).toBeGreaterThanOrEqual(row.top);
      expect(box.bottom).toBeLessThanOrEqual(row.bottom);
      expect(row.height).toBe(rows - 4);
      expect(chart.margin().top).toBeGreaterThanOrEqual(row.bottom - el.getBoundingClientRect().top);
    }
    expect(chart.margin().top).toBe(rows);
  };
  fits(24);
  el.style.setProperty('--swiftplot-font-size', '24px');
  shown.update({ theme: { ...light } });
  fits(44);
  const big = inFamily(UI, '--swiftplot-font-size: 32px');
  plot(big, {
    ...frame,
    width: 300,
    height: 300,
    marks: [named('Ågjy')],
    use: [legend(), c => ((chart = c), { destroy() {} })],
  });
  const item = [...big.querySelectorAll('span')].find(s => s.children.length)!;
  const [box, row] = [item.getBoundingClientRect(), item.parentElement!.getBoundingClientRect()];
  expect([box.top >= row.top, box.bottom <= row.bottom, row.height]).toEqual([
    true,
    true,
    expect.closeTo((20 * 32) / 12, 1),
  ]);
  expect(chart.margin().top).toBe((20 * 32) / 12 + 4);
});

test('--swiftplot-font-size takes only a CSS px length, its unit in any case', () => {
  const size = (token: string) =>
    fontFrom({ getPropertyValue: () => token, fontFamily: UI } as unknown as CSSStyleDeclaration).size;
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  expect(['14PX', '14Px', '+14px', '.5px', '1.5e1px'].map(size)).toEqual([14, 14, 14, 0.5, 15]);
  expect(warn).not.toHaveBeenCalled();
  expect(['14 px', '0x10px', '14.px', '1e1 px', '-14px', 'px'].map(size)).toEqual([12, 12, 12, 12, 12, 12]);
  expect(warn).toHaveBeenCalledTimes(6);
  warn.mockRestore();
});

test('a page that sets no font gets its own default family in the chart, measured in it', () => {
  const el = host();
  const onLayout = vi.fn();
  plot(el, fruity(onLayout));
  const family = getComputedStyle(document.body).fontFamily;
  expect(getComputedStyle(textLeaves(el).find(e => e.textContent === 'pears')!).fontFamily).toBe(family);
  expect(leftOf(onLayout)).toBe(14 + Math.ceil(widestIn(family, FRUIT)));
});

test('once a web font the chart asked for has loaded, the chart lays out once more, labels included, and not when no width changed', async () => {
  const name = `Late${Math.random().toString(36).slice(2)}`;
  const face = new FontFace(name, `url(${FIGTREE})`);
  document.fonts.add(face);
  onTestFinished(() => void document.fonts.delete(face));
  const probe = new FontFace(`${name}Probe`, await (await fetch(FIGTREE)).arrayBuffer());
  document.fonts.add(probe);
  onTestFinished(() => void document.fonts.delete(probe));
  await probe.load();
  const text = 'fourteen chars';
  const [late, fallback] = [measured(`${name}Probe`, text), measured('monospace', text)];
  expect(late).toBeLessThan(fallback - 8);

  const onLayout = vi.fn();
  plot(inFamily(`${name}, monospace`), fruity(onLayout));
  expect(leftOf(onLayout)).toBe(14 + Math.ceil(widestIn('monospace', FRUIT)));
  const margin = { top: 10, right: 10, bottom: 10, left: 10 };
  const ruled = inFamily(`${name}, monospace`);
  plot(ruled, {
    width: Math.round((late + fallback) / 2) + 20,
    height: 100,
    margin,
    x: { domain: [0, 10], label: '' },
    y: { domain: [0, 10], label: '' },
    marks: [rule({ y: 5, color: BLUE, text })],
  });
  expect(labelsOf(ruled).map(d => d.textContent)).toEqual([]);
  const still = vi.fn();
  plot(uiHost(), fruity(still));

  await face.loaded;
  await document.fonts.ready;
  await nextFrame();
  expect(onLayout).toHaveBeenCalledTimes(2);
  expect(leftOf(onLayout)).toBe(14 + Math.ceil(Math.max(...FRUIT.map(s => measured(`${name}Probe`, s)))));
  expect(labelsOf(ruled).map(d => d.textContent)).toEqual([text]);
  expect(still).toHaveBeenCalledTimes(1);
});

test('once a wider web font loads, a windowed chart with fixed margins drops the edge label that no longer fits', async () => {
  const name = `Wide${Math.random().toString(36).slice(2)}`;
  // TypeScript's FontFaceDescriptors lacks sizeAdjust, which Chromium supports.
  const wide = { sizeAdjust: '200%' } as FontFaceDescriptors;
  const face = new FontFace(name, `url(${FIGTREE})`, wide);
  document.fonts.add(face);
  onTestFinished(() => void document.fonts.delete(face));
  const probe = new FontFace(`${name}Probe`, await (await fetch(FIGTREE)).arrayBuffer(), wide);
  document.fonts.add(probe);
  onTestFinished(() => void document.fonts.delete(probe));
  await probe.load();
  const edge = 'mmmm end';
  const [late, fallback] = [measured(`${name}Probe`, edge), measured('monospace', edge)];
  expect(late).toBeGreaterThan(fallback + 8);
  const right = Math.round((late + fallback) / 4);
  const el = inFamily(`${name}, monospace`);
  plot(el, {
    width: 800,
    height: 100,
    margin: { top: 0, right, bottom: 20, left: 100 },
    x: { domain: [0, 20], label: '', step: 10, format: v => (v === 10 ? edge : 'a') },
    y: bare([0, 1]),
    view: { x: [0, 10] },
    marks: [],
  });
  const shown = () => texts(el).some(t => t.text === edge);
  expect(shown()).toBe(true);
  await face.loaded;
  await document.fonts.ready;
  await nextFrame();
  expect(shown()).toBe(false);
});

test('a web font picked by update() after the first font settled lays the chart out again once it loads, and a chart destroyed meanwhile does not', async () => {
  const name = `Later${Math.random().toString(36).slice(2)}`;
  const face = new FontFace(name, `url(${FIGTREE})`);
  document.fonts.add(face);
  onTestFinished(() => void document.fonts.delete(face));
  const onLayout = vi.fn();
  const el = uiHost();
  const chart = plot(el, fruity(onLayout));
  const gone = uiHost();
  const goneLayout = vi.fn();
  const ended = plot(gone, fruity(goneLayout));
  await document.fonts.ready;
  for (const e of [el, gone]) e.style.fontFamily = `${name}, monospace`;
  chart.update({ theme: { ...light } });
  ended.update({ theme: { ...light } });
  expect(leftOf(onLayout)).toBe(14 + Math.ceil(widestIn('monospace', FRUIT)));
  const calls = [onLayout.mock.calls.length, goneLayout.mock.calls.length];
  ended.destroy();
  await face.loaded;
  await document.fonts.ready;
  await nextFrame();
  expect(onLayout).toHaveBeenCalledTimes(calls[0]! + 1);
  expect(leftOf(onLayout)).toBe(14 + Math.ceil(widestIn(`${name}, monospace`, FRUIT)));
  expect(leftOf(onLayout)).not.toBe(14 + Math.ceil(widestIn('monospace', FRUIT)));
  expect(goneLayout).toHaveBeenCalledTimes(calls[1]!);
});

test('toBlob draws the text in the family the chart inherits', async ({ skip }) => {
  const family = otherFamily(FRUIT);
  if (!family) return skip('no generic family measures differently from system-ui here');
  const el = inFamily(family);
  const chart = plot(el, fruity());
  const fonts: string[] = [];
  const native = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'font')!;
  const spy = vi.spyOn(CanvasRenderingContext2D.prototype, 'font', 'set').mockImplementation(function (
    this: CanvasRenderingContext2D,
    v: string,
  ) {
    fonts.push(v);
    native.set!.call(this, v);
  });
  await toBlob(chart);
  spy.mockRestore();
  expect(fonts.length).toBeGreaterThan(0);
  for (const f of fonts) expect(f).toContain(getComputedStyle(el).fontFamily);
});

test("a page rule for the host's child root leaves the labels and the layout in the host's family", ({
  skip,
}) => {
  const family = otherFamily(FRUIT);
  if (!family) return skip('no generic family measures differently from system-ui here');
  const style = document.createElement('style');
  style.textContent = `.child-family > div { font-family: ${UI} }`;
  document.head.append(style);
  const el = inFamily(family);
  el.className = 'child-family';
  const onLayout = vi.fn();
  plot(el, fruity(onLayout));
  const pears = textLeaves(el).find(e => e.textContent === 'pears')!;
  const drawn = getComputedStyle(pears).fontFamily;
  style.remove();
  expect(drawn).toBe(getComputedStyle(el).fontFamily);
  expect(leftOf(onLayout)).toBe(14 + Math.ceil(widestIn(family, FRUIT)));
});

test('update() with a new theme object reads the font again and lays out in it; one that changes nothing lays out nothing', ({
  skip,
}) => {
  const family = otherFamily(FRUIT);
  if (!family) return skip('no generic family measures differently from system-ui here');
  const el = inFamily(family);
  const onLayout = vi.fn();
  const read = vi.spyOn(window, 'getComputedStyle');
  const chart = plot(el, fruity(onLayout));
  expect(read).toHaveBeenCalledTimes(1);
  chart.update({ theme: { ...light } });
  expect(read).toHaveBeenCalledTimes(2);
  read.mockRestore();
  expect(onLayout).toHaveBeenCalledTimes(1);
  el.style.fontFamily = UI;
  el.style.setProperty('--swiftplot-font-size', '14px');
  expect(leftOf(onLayout)).toBe(14 + Math.ceil(widestIn(family, FRUIT)));
  chart.update({ theme: { ...light } });
  expect(leftOf(onLayout)).toBeCloseTo(
    (14 * 14) / 12 + Math.ceil(Math.max(...FRUIT.map(s => measured(UI, s, 14)))),
    9,
  );
  expect(getComputedStyle(el.firstElementChild!).fontSize).toBe('14px');
});

const hueOf = ([r, g, b, a]: number[]) => {
  const [top, rest] = [Math.max(r!, g!, b!), r! + g! + b! - Math.max(r!, g!, b!)];
  if (a! < 100 || top - rest / 2 < 150) return String([r, g, b, a]);
  return top === r ? 'red' : top === g ? 'green' : 'blue';
};

test.each([
  ['canvas', false],
  ['WebGL', true],
])(
  "bar colors fill each bar in its row's colour on the %s, upright and lying, square, rounded and blended",
  (_, gl) => {
    const nth = +gl;
    const n = gl ? 10_000 : 3;
    // Above the WebGL threshold the colours alternate, a run of one row each.
    const colors = Array.from({ length: n }, (_, i) => (i === 2 ? 'var(--c)' : i % 2 ? BLUE : RED));
    const column = (...first: number[]) => (gl ? padded(...first) : first);
    for (const look of [{}, { radius: 4 }, { fill: gradient(1, 0.6) }] as Partial<BarOptions>[])
      for (const lying of [false, true]) {
        const el = varHost({ '--c': GREEN });
        const at = lying
          ? {
              x: column(10, 10, 10),
              y1: column(0.05, 0.4, 0.7),
              y2: column(0.25, 0.6, 0.95),
              horizontal: true,
            }
          : { x1: column(1, 4, 7), x2: column(3, 6, 9), y: column(1, 1, 1) };
        plot(el, { ...frame, marks: [bar({ ...at, ...look, color: RED, colors } as BarOptions)] });
        expect(el.querySelectorAll('canvas')).toHaveLength(nth + 1);
        const spots = lying
          ? [
              [50, 85],
              [50, 50],
              [50, 17],
            ]
          : [
              [20, 50],
              [50, 50],
              [80, 50],
            ];
        expect([look, lying, spots.map(([x, y]) => hueOf(pixel(el, x!, y!, nth)))]).toEqual([
          look,
          lying,
          ['red', 'blue', 'green'],
        ]);
      }
  },
);

test.each([
  ['canvas', 3, 0],
  ['WebGL', 10_000, 1],
])(
  'hovering a bar of many colours on the %s dims the rest; the hit and the tooltip carry its colour',
  (_, n, nth) => {
    const el = varHost({ '--c': GREEN });
    const colors = Array.from({ length: n }, (_, i) => (i === 2 ? 'var(--c)' : i % 2 ? BLUE : RED));
    const column = (...first: number[]) => (n > 3 ? padded(...first) : first);
    let chart!: Internals;
    plot(el, {
      ...frame,
      dim: 0.2,
      marks: [bar({ x1: column(1, 4, 7), x2: column(3, 6, 9), y: column(1, 1, 1), color: RED, colors })],
      use: [
        tooltip({ mode: 'nearest', text: (_, _x, _y, row) => `row ${row}` }),
        c => ((chart = c), { destroy() {} }),
      ],
    });
    expect(chart.hit(50, 50, 0)).toMatchObject({ row: 1, color: BLUE });
    expect(chart.hit(80, 50, 0)).toMatchObject({ row: 2, color: 'var(--c)' });
    hover(el, 80, 50);
    expect(swatchOf(tipRow(el, 'row 2'))!.style.backgroundColor).toBe('rgb(0, 255, 0)');
    expect(hueOf(pixel(el, 80, 50, nth))).toBe('green');
    // Read below the pointer, where the tooltip does not cover the bars.
    expect(pixel(el, 20, 90, nth)[3]).toBeLessThan(100);
    expect(pixel(el, 50, 90, nth)[3]).toBeLessThan(100);
    hover(el, 50, 50);
    expect(pixel(el, 50, 90, nth)).toEqual([0, 0, 255, 255]);
    expect(pixel(el, 80, 90, nth)[3]).toBeLessThan(100);
  },
);

test('a bar without colors reports no colour, a list of another length throws, and an update repaints new colours', () => {
  const el = host();
  let chart!: Internals;
  const marks = (colors?: string[]) => [
    bar({ x1: [1, 4], x2: [3, 6], y: [1, 1], color: RED, ...(colors && { colors }) }),
  ];
  const made = plot(el, { ...frame, marks: marks(), use: [c => ((chart = c), { destroy() {} })] });
  expect(chart.hit(50, 50, 0)).not.toHaveProperty('color');
  made.update({ marks: marks([BLUE, RED]) });
  expect([hueOf(pixel(el, 20, 50)), hueOf(pixel(el, 50, 50))]).toEqual(['blue', 'red']);
  expect(() => bar({ x1: [1, 4], x2: [3, 6], y: [1, 1], color: RED, colors: [RED] })).toThrow(
    'colors takes one colour per bar: 1 for 2 bars',
  );
  expect(() => bar({ x: [1, 4], y: [1, 1], stack: 's', color: RED, colors: [RED, RED, RED] })).toThrow(
    'colors takes one colour per bar: 3 for 2 bars',
  );
  expect(() =>
    plot(host(), { ...frame, marks: [bar({ x: [], y: [], color: RED, colors: [] })] }),
  ).not.toThrow();
});

test("a label inside a bar takes the ink of its own row's colour, a light and a dark bar in one series, and in a stack", () => {
  const inks = (marks: Mark[]) => {
    const el = host();
    plot(el, { ...frame, marks });
    return barLabels(el).map(l => [l.text, l.color]);
  };
  const text = (i: number) => `n${i}`;
  const both = [
    ['n0', DARK_INK],
    ['n1', WHITE_TEXT],
  ];
  expect(inks([bar({ x1: [1, 6], x2: [4, 9], y: [1, 1], color: RED, colors: [PALE, NAVY], text })])).toEqual(
    both,
  );
  expect(
    inks([
      bar({
        x: [8, 8],
        y1: [0.1, 0.6],
        y2: [0.4, 0.9],
        horizontal: true,
        color: RED,
        colors: [NAVY, PALE],
        text,
      }),
    ]),
  ).toEqual([
    ['n0', WHITE_TEXT],
    ['n1', DARK_INK],
  ]);
  // The total is inked on the member it ends in, in that member's colour for the row.
  const member = (colors: string[]) =>
    bar({ x: [2, 7], y: [0.5, 0.5], stack: 's', width: 3, color: RED, colors, text });
  expect(inks([member([NAVY, NAVY]), member([PALE, NAVY])])).toEqual(both);
});

test.each([
  ['canvas', 3, 0],
  ['WebGL', 10_000, 1],
])(
  'a selected bar of many colours on the %s is filled in its own colour inside the outline, and the rest dim as one colour',
  (_, n, nth) => {
    const column = (...first: number[]) => (n > 3 ? padded(...first) : first);
    const chosen = (colors?: string[]) =>
      windowed({
        dim: 0.3,
        marks: [
          bar({
            x1: column(1, 4, 7),
            x2: column(3, 6, 9),
            y: column(1, 1, 1),
            color: RED,
            colors,
            label: 'a',
          }),
        ],
        selected: [{ id: 'a', rows: [1] }],
      }).el;
    const el = chosen(Array.from({ length: n }, (_, i) => (i % 2 ? BLUE : RED)));
    expect(pixel(el, 50, 50, nth)).toEqual([0, 0, 255, 255]);
    expect(pixel(el, 20, 50, nth)).not.toEqual(RED_PIXEL);
    expect(pixel(el, 20, 50, nth)).toEqual(pixel(chosen(), 20, 50, nth));
  },
);

test.each([
  ['canvas', 3, 0, [242, 114, 114, 255], [121, 57, 185, 255], [185, 57, 121, 255]],
  ['WebGL', 10_000, 1, [255, 0, 0, 128], [85, 0, 170, 192], [170, 0, 85, 192]],
])(
  'bars of many colours that overlap on the %s show the later row on top, selected too, and a run of one colour paints a pixel once',
  (_, n, nth, red, blueOverRed, redOverBlue) => {
    const column = (...first: number[]) => (n > 3 ? padded(...first) : first);
    const at = (head: string[], o: { alpha?: number } = {}, rows?: number[]) => {
      const colors = Array.from({ length: n }, (_, i) => head[i] ?? (i % 2 ? BLUE : RED));
      const marks = [
        bar({
          x1: column(4, 4, 4),
          x2: column(6, 6, 6),
          y: column(1, 1, 1),
          color: RED,
          colors,
          label: 'a',
          ...o,
        }),
      ];
      return pixel(windowed({ marks, ...(rows && { selected: [{ id: 'a', rows }] }) }).el, 50, 50, nth);
    };
    expect(at([RED, BLUE, BLUE])).toEqual([0, 0, 255, 255]);
    expect(at([RED, BLUE, RED])).toEqual(RED_PIXEL);
    expect(at([BLUE, RED, RED])).toEqual(RED_PIXEL);
    expect(at([RED, BLUE, RED], {}, [0, 1])).toEqual([0, 0, 255, 255]);
    expect(at([BLUE, RED, BLUE], {}, [0, 1, 2])).toEqual([0, 0, 255, 255]);
    const off = (got: number[], want: number[]) => got.map((v, i) => Math.abs(v - want[i]!) <= 2);
    for (const [head, want] of [
      [[RED, RED, RED], red],
      [[RED, BLUE, BLUE], blueOverRed],
      [[BLUE, BLUE, RED], redOverBlue],
    ] as const)
      expect([head, off(at([...head], { alpha: 0.5 }), want)]).toEqual([head, [true, true, true, true]]);
  },
);

test.each([
  ['many colours', true],
  ['one colour', false],
])(
  'selected translucent bars of %s that overlap blend in row order on WebGL as on the canvas, over the same background',
  (_, many) => {
    const seen = (n: number, rows: number[]) => {
      const column = (...first: number[]) => (n > 3 ? padded(...first) : first);
      const colors = many ? Array.from({ length: n }, (_, i) => (i === 1 ? BLUE : RED)) : undefined;
      const marks = [
        bar({
          x1: column(4, 4, 4),
          x2: column(6, 6, 6),
          y: column(1, 1, 1),
          color: RED,
          colors,
          alpha: 0.5,
          label: 'a',
        }),
      ];
      const { el } = windowed({ marks, selected: [{ id: 'a', rows }] });
      const base = pixel(el, 50, 50, 0);
      if (n <= 3) return base;
      const top = pixel(el, 50, 50, 1);
      return base.map((v, i) => (i < 3 ? Math.round((top[i]! * top[3]! + v * (255 - top[3]!)) / 255) : 255));
    };
    for (const rows of [
      [0, 1],
      [1, 0],
      [0, 1, 2],
    ]) {
      const [canvas, webgl] = [seen(3, rows), seen(10_000, rows)];
      expect([rows, webgl.map((v, i) => Math.abs(v - canvas[i]!) <= 2)]).toEqual([
        rows,
        [true, true, true, true],
      ]);
    }
  },
);

test('bars of 140,000 alternating colours on a 16-bit depth buffer keep every row, the later on top, and a focused row over all', () => {
  const { prototype } = WebGL2RenderingContext;
  const native = <K extends 'getParameter' | 'depthRange'>(name: K) =>
    Object.getOwnPropertyDescriptor(prototype, name)!.value as WebGL2RenderingContext[K];
  const [getParameter, depthRange] = [native('getParameter'), native('depthRange')];
  // WebGL cannot ask for a 16-bit depth buffer; this context reports 16 bits and keeps depths to that step.
  vi.spyOn(prototype, 'getParameter').mockImplementation(function (this: WebGL2RenderingContext, p: number) {
    return p === this.DEPTH_BITS ? 16 : getParameter.call(this, p);
  });
  vi.spyOn(prototype, 'depthRange').mockImplementation(function (this: WebGL2RenderingContext, near, far) {
    const q = (v: number) => Math.round(v * 65535) / 65535;
    depthRange.call(this, q(near), q(far));
  });
  const n = 140_000;
  const column = (...set: [row: number, value: number][]) => {
    const c = new Float64Array(n).fill(NaN);
    for (const [i, v] of set) c[i] = v;
    return c;
  };
  const colors = Array.from({ length: n }, (_, i) => (i % 2 ? BLUE : RED));
  const marks = [
    bar({
      x1: column([0, 1], [255, 6], [256, 6], [301, 2]),
      x2: column([0, 5], [255, 8], [256, 8], [301, 3]),
      y: column([0, 1], [255, 1], [256, 1], [301, 1]),
      color: RED,
      colors,
      label: 'a',
    }),
  ];
  const { el } = windowed({ marks, dim: 0.2, use: [tooltip({ mode: 'nearest', text: () => '' })] });
  expect([pixel(el, 15, 50, 1), pixel(el, 25, 50, 1), pixel(el, 70, 50, 1)]).toEqual([
    RED_PIXEL,
    BLUE_PIXEL,
    RED_PIXEL,
  ]);
  hover(el, 15, 50);
  expect(pixel(el, 25, 50, 1)).toEqual(RED_PIXEL);
  const rows = Array.from({ length: 302 }, (_, i) => i);
  const chosen = windowed({ marks, selected: [{ id: 'a', rows }] }).el;
  expect([pixel(chosen, 15, 50, 1), pixel(chosen, 25, 50, 1), pixel(chosen, 70, 50, 1)]).toEqual([
    RED_PIXEL,
    BLUE_PIXEL,
    RED_PIXEL,
  ]);
});

test.each([1, 2])(
  'at dpr %i a line with hit answers within 20 px of a segment with the nearer end, and nothing past 20 px or with no hit',
  dpr => {
    vi.stubGlobal('devicePixelRatio', dpr);
    onTestFinished(() => void vi.unstubAllGlobals());
    const { chart } = internalsOf({
      marks: [
        line({ x: [0, 10], y: [0.5, 0.5], color: RED, hit: true }),
        line({ x: [0, 10], y: [0.9, 0.9], color: BLUE }),
      ],
    });
    expect(chart.hit(30, 120, 20)).toMatchObject({ row: 0, x: 0, y: 0.5, distance: 19.25 });
    expect(chart.hit(170, 80, 20)).toMatchObject({ row: 1, x: 10, y: 0.5 });
    expect([chart.hit(30, 122, 20), chart.hit(30, 20, 20)]).toEqual([null, null]);
    expect(chart.hit(30, 100.5, 0)).toMatchObject({ row: 0, distance: 0 });
  },
);

test('a step line answers in the middle of a plateau with the row that starts it, and on a riser with the last row at its x', () => {
  const { chart } = internalsOf({
    width: 400,
    marks: [line({ x: [0, 5, 5, 10], y: [0.25, 0.5, 0.75, 0.75], curve: 'step', color: RED, hit: true })],
  });
  const row = (px: number, py: number) => chart.hit(px, py, 20)?.row ?? null;
  expect([row(100, 150), row(200, 120), row(200, 60), row(300, 50), row(100, 120)]).toEqual([
    0,
    2,
    2,
    2,
    null,
  ]);
});

test('a sparse smooth line answers on the curve it draws, away from the chord between its points', () => {
  const { chart } = internalsOf({
    width: 400,
    height: 400,
    marks: [line({ x: [0, 5, 6], y: [0, 1, 0], curve: 'smooth', color: RED, hit: true })],
  });
  // Half-way along the first cubic, 22 px from the chord between (0, 400) and (200, 0).
  expect(chart.hit(100, 150, 20)).toMatchObject({ row: 1 });
  expect(chart.hit(100, 150, 20)!.distance).toBeLessThan(1);
});

test('three rows 0, 100, 0 in one pixel column answer at the spike with the middle one', () => {
  const { chart } = internalsOf({
    y: { domain: [0, 100], label: '' },
    marks: [line({ x: [0, 5, 5.01, 5.02, 10], y: [0, 0, 90, 0, 0], color: RED, hit: true })],
  });
  expect(chart.hit(100, 22, 20)).toMatchObject({ row: 2, y: 90 });
  expect(chart.hit(100, 198, 20)?.row).toBe(1);
});

test('a gap answers nothing, and with join the bridge answers with the input row', () => {
  const x = [0, 2, 5, 8, 10];
  const y = [0.5, 0.5, NaN, 0.5, 0.5];
  const gap = internalsOf({ marks: [line({ x, y, color: RED, hit: true })] }).chart;
  expect([gap.hit(100, 100, 20), gap.hit(50, 100, 20)?.row]).toEqual([null, 1]);
  const { chart } = internalsOf({ marks: [line({ x, y, color: RED, hit: true, join: true })] });
  expect([chart.hit(90, 100, 20)?.row, chart.hit(110, 100, 20)?.row, chart.hit(190, 100, 20)?.row]).toEqual([
    1, 3, 4,
  ]);
  expect([chart.row(lastMark(chart), 3), chart.row(lastMark(chart), 2)]).toEqual([
    { x: 8, y: 0.5, distance: 0, row: 3, px: 160, py: 100 },
    null,
  ]);
});

test.each([false, true])(
  'a gap at a repeated x answers with the row on the pointer’s side of it, with join %s',
  join => {
    const x = [0, 5, 5, 5, 10];
    const linear = internalsOf({
      marks: [line({ x, y: [0.2, 0.2, NaN, 0.8, 0.8], color: RED, hit: true, join })],
    });
    expect(linear.chart.hit(95, 160, 20)).toMatchObject({ row: 1, y: 0.2, distance: 0 });
    expect(linear.chart.hit(105, 40, 20)).toMatchObject({ row: 3, y: 0.8 });
    const step = internalsOf({
      marks: [line({ x, y: [0.2, 0.5, NaN, 0.8, 0.8], curve: 'step', color: RED, hit: true, join })],
    });
    expect(step.chart.hit(100, 130, 20)).toMatchObject({ row: 1, y: 0.5 });
    expect(step.chart.hit(150, 40, 20)).toMatchObject({ row: 3, y: 0.8 });
  },
);

test('a smooth line with a gap answers with the row of the nearer end on each side of it', () => {
  const { chart } = internalsOf({
    marks: [
      line({ x: [0, 4, 5, 6, 10], y: [0.2, 0.3, NaN, 0.7, 0.8], curve: 'smooth', color: RED, hit: true }),
    ],
  });
  expect([chart.hit(75, 142, 20)?.row, chart.hit(125, 62, 20)?.row, chart.hit(195, 42, 20)?.row]).toEqual([
    1, 3, 4,
  ]);
});

test('a line answers where it shows: not past the top of the plot, nor wholly above it', () => {
  const { chart } = internalsOf({
    marks: [
      line({ x: [0, 10], y: [0.5, 1.5], color: RED, hit: true }),
      line({ x: [0, 10], y: [1.05, 1.05], color: BLUE, hit: true }),
    ],
  });
  expect(chart.hit(60, 45, 20)).toMatchObject({
    row: 0,
    distance: expect.closeTo(Math.SQRT1_2 * 5 - 0.75, 5),
  });
  // The blue line is 12 px above the pointer, past the plot's top.
  expect(chart.hit(10, 2, 20)).toBeNull();
  // The red line leaves the plot at (100, 0); the pointer's foot on the whole segment, (105, -5), is past it.
  expect(chart.hit(112, 2, 20)).toMatchObject({
    row: 1,
    distance: expect.closeTo(Math.hypot(12, 2) - 0.75, 5),
  });
  expect(chart.hit(112, 2, 10)).toBeNull();
  // This one enters through the bottom at (100, 200); the foot (95, 205) is before it.
  const rising = internalsOf({ marks: [line({ x: [0, 10], y: [-0.5, 0.5], color: RED, hit: true })] }).chart;
  expect(rising.hit(88, 198, 20)).toMatchObject({
    row: 0,
    distance: expect.closeTo(Math.hypot(12, 2) - 0.75, 5),
  });
});

test.each(
  (['smooth', 'step', 'join'] as const).flatMap(kind => [
    [kind, 0, 2000],
    [kind, 2000, 0],
  ]),
)('a %s hit line on x %i to %i weighs only the columns within reach of the pointer', (kind, from, to) => {
  const n = 2000;
  const { chart } = internalsOf({
    width: n,
    x: { domain: [from, to], label: '' },
    marks: [
      line({
        x: Array.from({ length: n }, (_, i) => i),
        y: Array.from({ length: n }, (_, i) => (i % 4 === 3 ? NaN : 0.5)),
        curve: kind === 'join' ? 'linear' : kind,
        join: kind === 'join',
        color: RED,
        hit: true,
      }),
    ],
  });
  const hypot = vi.spyOn(Math, 'hypot');
  onTestFinished(() => hypot.mockRestore());
  expect(chart.hit(1000.2, 105, 20)).toMatchObject({ row: 1000, distance: expect.closeTo(4.25, 1) });
  expect(hypot.mock.calls.length).toBeLessThan(3000);
});

test('a long sparse smooth line answers on its curve between any two points and at both ends of the plot', () => {
  const n = 67;
  const mark = line({
    x: Array.from({ length: n }, (_, i) => i),
    y: Array.from({ length: n }, (_, i) => (i % 2 ? 0.8 : 0.2)),
    curve: 'smooth',
    color: RED,
    hit: true,
  });
  const { chart } = internalsOf({ width: 1980, x: { domain: [0, 66], label: '' }, marks: [mark] });
  for (const v of [0.05, 0.3, 10.37, 20.45, 33.81, 47.2, 65.7, 65.95]) {
    const hit = chart.hit(v * 30, (1 - (mark.sampleAtX!(v, false) as number)) * 200, 1);
    expect(hit, `at ${v}`).toMatchObject({ row: Math.round(v), distance: expect.closeTo(0, 0) });
  }
});

test('a lone point between gaps draws nothing and answers nothing', () => {
  const { chart } = internalsOf({
    marks: [line({ x: [0, 1, 5, 9, 10], y: [0.5, NaN, 0.5, NaN, 0.5], color: RED, hit: true })],
  });
  expect(chart.hit(100, 100, 20)).toBeNull();
});

test('a line answers alike on a reversed x and a log y, and gives each row its place', () => {
  const reversed = internalsOf({
    x: { domain: [10, 0], label: '' },
    marks: [line({ x: [0, 4, 10], y: [0.2, 0.8, 0.2], color: RED, hit: true })],
  }).chart;
  expect([
    reversed.hit(118, 42, 20)?.row,
    reversed.hit(5, 160, 20)?.row,
    reversed.hit(195, 160, 20)?.row,
  ]).toEqual([1, 2, 0]);
  const { chart } = internalsOf({
    y: log({ label: '', domain: [1, 100] }),
    marks: [line({ x: [0, 4, 10], y: [0, 1, 0], color: RED, hit: true })],
  });
  expect([chart.hit(82, 102, 20)?.row, chart.hit(5, 198, 20)?.row]).toEqual([1, 0]);
  expect(chart.row(lastMark(chart), 1)).toEqual({ x: 4, y: 1, distance: 0, row: 1, px: 80, py: 100 });
  const plain = internalsOf({ marks: [line({ x: [0, 10], y: [0.5, 0.5], color: RED })] }).chart;
  expect([plain.hit(30, 100, 20), plain.row(lastMark(plain), 0)]).toEqual([null, null]);
});

test('a hit line of 200,000 rows answers from its columns, reading two rows of its data', () => {
  const n = 200_000;
  let reads = 0;
  let counting = false;
  const counted = (f: (i: number) => number) =>
    new Proxy(
      Array.from({ length: n }, (_, i) => f(i)),
      {
        get(target, key, receiver) {
          if (counting && typeof key === 'string' && /^\d+$/.test(key)) reads++;
          return Reflect.get(target, key, receiver);
        },
      },
    );
  const onHover = vi.fn<(hover: Hover | null) => void>();
  const x = counted(i => i);
  const make = (shift: number) =>
    line({ x: counted(i => i + shift), y: counted(i => 0.25 + (i % 2) / 2), color: RED, hit: true });
  const { el, chart, made } = internalsOf({
    x: { domain: [0, n], label: '' },
    marks: [line({ x, y: counted(i => 0.25 + (i % 2) / 2), color: RED, hit: true })],
    onHover,
  });
  counting = true;
  const hit = chart.hit(100, 100, 20)!;
  counting = false;
  expect(reads).toBeLessThan(16);
  expect(Math.abs(hit.row! / 1000 - 100)).toBeLessThanOrEqual(0.5);
  hover(el, 100, 100);
  expect(onHover.mock.lastCall![0]!.hit!.row).toBe(hit.row);
  made.update({ marks: [make(50_000)] });
  expect(Math.abs(chart.hit(100, 100, 20)!.row! / 1000 - 50)).toBeLessThanOrEqual(0.5);
});

test.each([
  ['the canvas', 1],
  ['WebGL', 20_000],
] as const)(
  'on %s a dot within reach wins over a hit line through it, whichever is declared first',
  (_, n) => {
    const through = line({ x: [0, 10], y: [0.5, 0.5], color: BLUE, hit: true, label: 'line' });
    for (const marks of [
      [bubble(n, 5, 3, 'dot'), through],
      [through, bubble(n, 5, 3, 'dot')],
    ]) {
      const { chart } = internalsOf({ marks });
      const label = (px: number, py: number) => chart.hit(px, py, 20)?.mark.label;
      expect([label(100, 110), label(108, 100), label(40, 100)]).toEqual(['dot', 'dot', 'line']);
    }
  },
);

test("a combo's hit line gives the bar inside it and answers between bars, in both orders", () => {
  const bars = bar({ x1: [4], x2: [6], y: [0.5], color: RED, label: 'bar' });
  const through = line({ x: [0, 10], y: [0.3, 0.3], color: BLUE, hit: true, label: 'line' });
  for (const marks of [
    [bars, through],
    [through, bars],
  ]) {
    const { chart } = internalsOf({ marks });
    const label = (px: number, py: number) => chart.hit(px, py, 20)?.mark.label;
    expect([label(100, 140), label(85, 140), label(40, 140)]).toEqual(['bar', 'bar', 'line']);
  }
});

test('of two hit lines the nearer answers, whichever is drawn on top', () => {
  const a = line({ x: [0, 10], y: [0.5, 0.5], color: RED, hit: true, label: 'a' });
  const b = line({ x: [0, 10], y: [0.45, 0.45], color: BLUE, hit: true, label: 'b' });
  for (const marks of [
    [a, b],
    [b, a],
  ]) {
    const { chart } = internalsOf({ marks });
    expect([chart.hit(50, 104, 20)?.mark.label, chart.hit(50, 107, 20)?.mark.label]).toEqual(['a', 'b']);
  }
});

test('a hit line answers onHover and the nearest tooltip on plot(), and its rows reach the keys and the table', async () => {
  const onHover = vi.fn<(hover: Hover | null) => void>();
  const t = { mode: 'nearest', text: (label: string, x: number, y: number) => `${label} ${x} ${y}` } as const;
  const el = host();
  plot(el, {
    ...frame,
    width: 200,
    height: 200,
    marks: [line({ x: [0, 5, 10], y: [0.2, 0.8, 0.2], color: RED, hit: true, label: 'L' })],
    onHover,
    use: [tooltip(t), a11y(t), table(t)],
  });
  hover(el, 98, 42);
  expect(onHover.mock.lastCall![0]!.hit).toMatchObject({ row: 1, x: 5, y: 0.8, px: 100, py: 40 });
  expect(tipText(el)).toEqual(['L 5 0.8']);
  groupOf(el).focus();
  await keys('{ArrowRight}', '{ArrowRight}');
  expect(onHover.mock.lastCall![0]).toMatchObject({ px: 100, py: 40, hit: { row: 1 } });
  expect(ringAt(el)).toEqual([expect.closeTo(100, 1), expect.closeTo(40, 1)]);
  viewData(el).click();
  expect(dataOf(el)!.body).toEqual([['L 0 0.2'], ['L 5 0.8'], ['L 10 0.2']]);
});

const easeClock = () =>
  vi.useFakeTimers({
    toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'],
  });
/** A chart at dim 0.3 under animate(), past its entrance. */
const eased = (options: Partial<Options>, use: Options['use'] & {} = []) => {
  easeClock();
  const el = host();
  let internals!: Internals;
  const chart = plot(el, {
    ...frame,
    marks: [],
    dim: 0.3,
    ...options,
    use: [animate({ duration: 600 }), grab(c => (internals = c)), ...use],
  });
  vi.advanceTimersByTime(700);
  const alpha = (y: number, x = 50) => pixel(el, x, internals.yPx(y))[3]!;
  return { el, chart, internals, alpha };
};
const ABC = { marks: [series('A', 0.25), series('B', 0.55, BLUE), series('C', 0.85, GREEN)] };
const partway = (alpha: number) => alpha > 80 && alpha < 250;

test.each([
  ['the canvas', 1, 0],
  ['WebGL', 15_000, 1],
])(
  'on %s the dim eases in over 150 ms, and back after 50 ms with the focused series on top until it ends',
  (_, n, nth) => {
    const { el, internals } = eased({ marks: seriesAB('label', n) });
    const [a, b, both] = [20, 80, 50].map(x => () => pixel(el, x, 45, nth)) as [
      () => number[],
      () => number[],
      () => number[],
    ];
    expect(el.querySelectorAll('canvas').length).toBe(nth + 1);
    internals.focus('A');
    expect([a(), b(), both()]).toEqual([RED_PIXEL, BLUE_PIXEL, RED_PIXEL]);
    vi.advanceTimersByTime(60);
    expect(partway(b()[3]!)).toBe(true);
    expect(both()).toEqual(RED_PIXEL);
    vi.advanceTimersByTime(100);
    expect(b()[3]).toBeCloseTo(77, -0.5);
    internals.focus(null);
    vi.advanceTimersByTime(40);
    expect(b()[3]).toBeCloseTo(77, -0.5);
    vi.advanceTimersByTime(70);
    expect(partway(b()[3]!)).toBe(true);
    expect([a(), both()]).toEqual([RED_PIXEL, RED_PIXEL]);
    vi.advanceTimersByTime(120);
    expect([a(), b(), both()]).toEqual([RED_PIXEL, BLUE_PIXEL, BLUE_PIXEL]);
  },
);

test('focus moved to another series mid-ease lights it at once, and the third series does not jump', () => {
  const { internals, alpha } = eased(ABC);
  internals.focus('A');
  vi.advanceTimersByTime(60);
  const c = alpha(0.85);
  expect(partway(c)).toBe(true);
  internals.focus('B');
  expect([alpha(0.25), alpha(0.55), alpha(0.85)]).toEqual([c, 255, c]);
  vi.advanceTimersByTime(100);
  expect([alpha(0.25), alpha(0.55), alpha(0.85)]).toEqual([77, 255, 77]);
});

test('focus lost and back within the wait changes no pixel, and lost for 50 ms starts the way back', () => {
  const { el, internals, alpha } = eased(ABC);
  internals.focus('A');
  vi.advanceTimersByTime(200);
  const held = imageOf(el);
  internals.focus(null);
  for (let i = 0; i < 3; i++) {
    expect(sameImage(imageOf(el), held)).toBe(true);
    vi.advanceTimersByTime(16);
  }
  internals.focus('A');
  expect(sameImage(imageOf(el), held)).toBe(true);
  vi.advanceTimersByTime(300);
  expect(sameImage(imageOf(el), held)).toBe(true);
  internals.focus(null);
  vi.advanceTimersByTime(49);
  expect(alpha(0.55)).toBe(77);
  vi.advanceTimersByTime(40);
  expect(partway(alpha(0.55))).toBe(true);
});

test('a focused row, the focused prop and the legend focus ease too', () => {
  const rows = eased({
    marks: [bar({ x1: [0, 4, 8], x2: [2, 6, 10], y: [1, 1, 1], color: RED, label: 'only' })],
  });
  rows.internals.focus(null, { mark: rows.internals.marks()[0]!, row: 1 });
  vi.advanceTimersByTime(60);
  expect(partway(rows.alpha(0.25, 10))).toBe(true);
  expect(rows.alpha(0.25, 50)).toBe(255);
  vi.advanceTimersByTime(100);
  expect(rows.alpha(0.25, 10)).toBe(77);

  const prop = eased(ABC);
  prop.chart.update({ focused: 'A' });
  expect(prop.alpha(0.55)).toBe(255);
  vi.advanceTimersByTime(60);
  expect(partway(prop.alpha(0.55))).toBe(true);
  vi.advanceTimersByTime(100);
  expect(prop.alpha(0.55)).toBe(77);

  const keyed = eased(ABC, [legend()]);
  const entry = [...keyed.el.querySelectorAll('span')].find(s => s.textContent === 'A')!;
  entry.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', bubbles: true }));
  vi.advanceTimersByTime(60);
  expect(partway(keyed.alpha(0.55))).toBe(true);
  vi.advanceTimersByTime(100);
  expect(keyed.alpha(0.55)).toBe(77);
});

test('a first paint with focused given is dimmed at once, and a focus during the entrance switches at once', async () => {
  easeClock();
  let internals!: Internals;
  const given = host();
  plot(given, { ...frame, dim: 0.3, focused: 'A', ...ABC, use: [animate({ duration: 600 })] });
  vi.advanceTimersByTime(100);
  expect(pixel(given, 5, 45)[3]).toBe(77);

  const el = host();
  const chart = plot(el, {
    ...frame,
    dim: 0.3,
    ...ABC,
    use: [animate({ duration: 600 }), grab(c => (internals = c))],
  });
  vi.advanceTimersByTime(100);
  internals.focus('A');
  expect(pixel(el, 5, 45)[3]).toBe(77);
  const wait = settling(chart);
  await vi.advanceTimersByTimeAsync(450);
  expect(wait.settled).toBe(false);
  await vi.advanceTimersByTimeAsync(100);
  expect(wait.settled).toBe(true);
  expect(pixel(el, 50, 45)[3]).toBe(77);
});

test('an update of selected or of dim alone is painted at once, as is what a selection or focused shows once hover leaves', () => {
  const dimmed = eased(ABC);
  dimmed.internals.focus('A');
  vi.advanceTimersByTime(200);
  dimmed.chart.update({ dim: 0.6 });
  expect(dimmed.alpha(0.55)).toBe(153);

  const tip = tooltip({ mode: 'nearest', text: label => label });
  const picked = eased({ marks: twoBars() }, [tip]);
  const alphas = () => [5, 45, 65, 85].map(x => pixel(picked.el, x, 75)[3]! > 200);
  picked.chart.update({ selected: [{ id: 'a', rows: [2] }] });
  expect(alphas()).toEqual([false, true, false, false]);
  hover(picked.el, 65, 75);
  vi.advanceTimersByTime(200);
  expect(alphas()).toEqual([false, false, true, true]);
  leave(picked.el);
  expect(alphas()).toEqual([false, true, false, false]);
  vi.advanceTimersByTime(300);
  expect(alphas()).toEqual([false, true, false, false]);
  picked.chart.update({ selected: [] });
  expect(alphas()).toEqual([true, true, true, true]);

  const held = eased({ ...ABC, focused: 'A' });
  held.internals.focus('B');
  vi.advanceTimersByTime(200);
  held.internals.focus(null);
  expect([held.alpha(0.25), held.alpha(0.55)]).toEqual([255, 77]);
  vi.advanceTimersByTime(300);
  expect([held.alpha(0.25), held.alpha(0.55)]).toEqual([255, 77]);
});

test('with reduced motion, in a hidden tab, with dim 1, and without animate() the dim is final at once', () => {
  const real = window.matchMedia.bind(window);
  const media = vi
    .spyOn(window, 'matchMedia')
    .mockImplementation(q =>
      q.includes('reduced-motion')
        ? ({ matches: true, addEventListener() {}, removeEventListener() {} } as never)
        : real(q),
    );
  const still = eased(ABC);
  still.internals.focus('A');
  expect(still.alpha(0.55)).toBe(77);
  media.mockRestore();

  const hidden = eased(ABC);
  Object.defineProperty(document, 'hidden', { value: true, configurable: true });
  onTestFinished(() => void delete (document as { hidden?: boolean }).hidden);
  hidden.internals.focus('A');
  expect(hidden.alpha(0.55)).toBe(77);
  delete (document as { hidden?: boolean }).hidden;

  const plain = eased({ ...ABC, dim: 1 });
  plain.internals.focus('A');
  expect(plain.alpha(0.55)).toBe(255);
  expect(vi.getTimerCount()).toBe(0);

  const el = host();
  let internals!: Internals;
  plot(el, { ...frame, dim: 0.3, ...ABC, use: [grab(c => (internals = c))] });
  internals.focus('A');
  expect(pixel(el, 50, 45)[3]).toBe(77);
});

test('whenSettled waits for the ease, and for the wait before the way back, and not for a focus back within it', async () => {
  const { chart, internals, alpha } = eased(ABC);
  internals.focus('A');
  const into = settling(chart);
  await vi.advanceTimersByTimeAsync(100);
  expect(into.settled).toBe(false);
  await vi.advanceTimersByTimeAsync(80);
  expect(into.settled).toBe(true);

  internals.focus(null);
  const back = settling(chart);
  await vi.advanceTimersByTimeAsync(150);
  expect(back.settled).toBe(false);
  await vi.advanceTimersByTimeAsync(100);
  expect(back.settled).toBe(true);
  expect(alpha(0.55)).toBe(255);

  internals.focus('A');
  await vi.advanceTimersByTimeAsync(200);
  internals.focus(null);
  const returned = settling(chart);
  await vi.advanceTimersByTimeAsync(20);
  internals.focus('A');
  await vi.advanceTimersByTimeAsync(1);
  expect(returned.settled).toBe(true);
  expect(vi.getTimerCount()).toBe(0);
});

test('a paint that throws as a new ease starts resolves whenSettled and leaves the dim where it goes', async () => {
  let broken = false;
  const failing: Mark = {
    type: 'failing',
    color: RED,
    options: {},
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare: () => ({
      paint: () => {
        if (broken) throw new Error('paint failed');
      },
    }),
  };
  for (const back of [false, true]) {
    const { chart, internals, alpha } = eased({ marks: [...ABC.marks, failing] });
    internals.focus('A');
    if (back) {
      vi.advanceTimersByTime(200);
      internals.focus(null);
      vi.advanceTimersByTime(20);
    } else vi.advanceTimersByTime(60);
    const wait = settling(chart);
    await vi.advanceTimersByTimeAsync(1);
    expect(wait.settled).toBe(false);
    broken = true;
    expect(() => internals.focus(back ? 'B' : null)).toThrow('paint failed');
    broken = false;
    await vi.advanceTimersByTimeAsync(1);
    expect(wait.settled, String(back)).toBe(true);
    expect(internals.shade()[0], String(back)).toBe(back);
    expect(vi.getTimerCount()).toBe(0);
    expect(internals.shade()[1]).toBe(false);
    if (!back) {
      chart.update({ selected: [{ id: 'A', rows: [0] }] });
      expect(alpha(0.55)).toBe(77);
    }
    chart.destroy();
  }
});

test('toBlob prints the dim where it goes and leaves the live canvas as it was, also when it fails', async () => {
  const { el, chart, internals, alpha } = eased(ABC);
  const settled = host();
  const blue = async () => (await decode(await toBlob(chart, { scale: 1 }))).at(50, 45);
  plot(settled, { ...frame, dim: 0.3, focused: 'A', ...ABC });
  internals.focus('A');
  vi.advanceTimersByTime(60);
  const easing = imageOf(el);
  const dimmed = (
    await decode(await toBlob(plot(host(), { ...frame, dim: 0.3, focused: 'A', ...ABC }), { scale: 1 }))
  ).at(50, 45);
  expect(await blue()).toEqual(dimmed);
  expect(sameImage(imageOf(el), easing)).toBe(true);
  await expect(toBlob(chart, { scale: 1e6 })).rejects.toThrow('the picture would be');
  expect(sameImage(imageOf(el), easing)).toBe(true);
  const was = alpha(0.55);
  vi.advanceTimersByTime(16);
  expect(alpha(0.55)).toBeLessThan(was);
  expect(partway(alpha(0.55))).toBe(true);
  vi.advanceTimersByTime(200);

  internals.focus(null);
  vi.advanceTimersByTime(20);
  const waiting = imageOf(el);
  expect(await blue()).toEqual(BLUE_PIXEL);
  expect(sameImage(imageOf(el), waiting)).toBe(true);
  vi.advanceTimersByTime(300);
  expect(alpha(0.55)).toBe(255);
});

test('toBlob whose capture paint throws rejects and leaves the live canvas as it was, easing or waiting', async () => {
  let breaks = 0;
  const failing: Mark = {
    type: 'failing',
    color: RED,
    options: {},
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare: () => ({
      paint: () => {
        if (breaks && breaks--) throw new Error('paint failed');
      },
    }),
  };
  const edge = dots({ x: [5], y: [1], r: [6], color: BLUE, label: 'D' });
  const { el, chart, internals } = eased({
    marks: [...ABC.marks, edge, failing],
    margin: { ...frame.margin, top: 10 },
  });
  const check = async () => {
    const live = imageOf(el);
    breaks = 1;
    await expect(toBlob(chart, { scale: 1 })).rejects.toThrow('paint failed');
    expect(breaks).toBe(0);
    expect(pixel(el, 50, 7)[3]).toBeGreaterThan(0);
    expect(sameImage(imageOf(el), live)).toBe(true);
  };
  internals.focus('A');
  vi.advanceTimersByTime(60);
  await check();
  vi.advanceTimersByTime(200);
  internals.focus(null);
  vi.advanceTimersByTime(20);
  await check();
});

test('a bar update mid-ease moves its bars at the settled dim, and whenSettled waits for the move', async () => {
  const pair = (top: number) => [
    bar({ x1: [1], x2: [3], y1: [0], y2: [0.4], color: RED, label: 'A' }),
    bar({ x1: [6], x2: [8], y1: [0], y2: [top], color: BLUE, label: 'B' }),
  ];
  const { chart, internals, alpha } = eased({ marks: pair(0.4) });
  internals.focus('A');
  vi.advanceTimersByTime(60);
  expect(partway(alpha(0.2, 70))).toBe(true);
  chart.update({ marks: pair(0.8) });
  expect(alpha(0.2, 70)).toBe(77);
  const wait = settling(chart);
  await vi.advanceTimersByTimeAsync(150);
  expect([alpha(0.45, 70), alpha(0.7, 70)]).toEqual([77, 0]);
  expect(wait.settled).toBe(false);
  await vi.advanceTimersByTimeAsync(500);
  expect(wait.settled).toBe(true);
  expect([alpha(0.7, 70), alpha(0.2, 20)]).toEqual([77, 255]);
});

test('a resize mid-ease with focused held leaves the ease running', () => {
  const { chart, alpha } = eased(ABC);
  chart.update({ focused: 'A' });
  vi.advanceTimersByTime(60);
  const was = alpha(0.55);
  chart.update({ width: 120 });
  expect(alpha(0.55)).toBe(was);
  vi.advanceTimersByTime(16);
  expect(partway(alpha(0.55))).toBe(true);
  expect(alpha(0.55)).toBeLessThan(was);
  vi.advanceTimersByTime(150);
  expect(alpha(0.55)).toBe(77);
});

test('a line update mid-ease cross-fades pictures at the settled dim, and toBlob during it prints none half dimmed', async () => {
  const { chart, internals, alpha } = eased(ABC);
  internals.focus('A');
  vi.advanceTimersByTime(60);
  chart.update({ marks: [series('A', 0.25), series('B', 0.55, BLUE), series('C', 0.95, GREEN)] });
  expect(alpha(0.55)).toBe(77);
  vi.advanceTimersByTime(100);
  expect(alpha(0.55)).toBeCloseTo(77, -0.5);
  expect(alpha(0.25)).toBe(255);
  const still = plot(host(), { ...frame, dim: 0.3, focused: 'A', ...ABC });
  const [png, want] = await Promise.all([chart, still].map(async c => decode(await toBlob(c, { scale: 1 }))));
  // Two pictures blended rest a colour step off one painted once on some rasterizers; half dimmed is ~90 steps off.
  for (const [x, y] of [
    [50, 45],
    [50, 75],
  ] as const) {
    const [got, at] = [png!.at(x, y), want!.at(x, y)];
    expect(Math.max(...got.map((v, i) => Math.abs(v - at[i]!))), `${x}, ${y}`).toBeLessThanOrEqual(1);
  }
});

test('hiding the tab during the wait or the ease ends it and resolves whenSettled', async () => {
  for (const after of [20, 100]) {
    const { chart, internals, alpha } = eased(ABC);
    internals.focus('A');
    vi.advanceTimersByTime(200);
    internals.focus(null);
    vi.advanceTimersByTime(after);
    const wait = settling(chart);
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    delete (document as { hidden?: boolean }).hidden;
    await vi.advanceTimersByTimeAsync(1);
    expect(wait.settled).toBe(true);
    expect(alpha(0.55)).toBe(255);
    chart.destroy();
  }
});

test('no frame is asked for once the ease ends, or once the chart is destroyed mid-ease, and a slow repaint ends it', () => {
  const { internals } = eased(ABC);
  internals.focus('A');
  vi.advanceTimersByTime(200);
  expect(vi.getTimerCount()).toBe(0);
  for (const [lost, after] of [
    [false, 60],
    [true, 20],
    [true, 100],
  ] as const) {
    const { chart, internals: other } = eased(ABC);
    other.focus('A');
    if (lost) {
      vi.advanceTimersByTime(200);
      other.focus(null);
    }
    vi.advanceTimersByTime(after);
    expect(vi.getTimerCount()).toBeGreaterThan(0);
    chart.destroy();
    expect(vi.getTimerCount(), `${lost} ${after}`).toBe(0);
  }

  let slow = false;
  const lag: Mark = {
    type: 'lag',
    color: RED,
    options: {},
    points: 0,
    channels: { x: [], y: [] },
    places: [],
    prepare: () => ({ paint: () => void (slow && vi.advanceTimersByTime(10)) }),
  };
  const { alpha, internals: lagging } = eased({ marks: [...ABC.marks, lag] });
  lagging.focus('A');
  slow = true;
  vi.advanceTimersByTime(16);
  slow = false;
  expect(alpha(0.55)).toBe(77);
  expect(vi.getTimerCount()).toBe(0);
});

test('the dim a mark is painted at is exactly dim once settled, with or without animate()', () => {
  for (const use of [[], [animate({ duration: 600 })]]) {
    easeClock();
    const seen: number[] = [];
    const probe: Mark = {
      type: 'probe',
      color: RED,
      label: 'probe',
      options: {},
      points: 0,
      channels: { x: [], y: [] },
      places: [],
      prepare: () => ({ paint: (s: number) => void seen.push(s) }),
    };
    let internals!: Internals;
    plot(host(), {
      ...frame,
      dim: 0.3,
      marks: [series('A', 0.25), probe],
      use: [...use, grab(c => (internals = c))],
    });
    vi.advanceTimersByTime(700);
    internals.focus('A');
    vi.advanceTimersByTime(200);
    expect(seen.at(-1)).toBe(0.3);
  }
});
