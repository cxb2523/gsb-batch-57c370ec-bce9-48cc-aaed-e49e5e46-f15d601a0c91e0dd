import { JSDOM } from 'jsdom';
import { afterEach, expect, test, vi } from 'vitest';

import {
  band,
  dots,
  legend,
  light,
  line,
  plot,
  time,
  toBlob,
  tooltip,
  whenSettled,
} from '../../src/index.js';
import {
  areaChart,
  barChart,
  boxPlotChart,
  candlestickChart,
  comboChart,
  funnelChart,
  heatmapChart,
  histogramChart,
  lineChart,
  mount,
  pieChart,
  radarChart,
  radialBarChart,
  sankeyChart,
  scatterChart,
  sunburstChart,
  treemapChart,
} from '../../src/charts/index.js';
import { timeTitle } from '../../src/charts/defaults.js';
import { errors } from './errors.js';

type Loose = (el: HTMLElement, props: object) => { update(p: object): void; destroy(): void };

const SIZE = { width: 300, height: 200 };
const ramp = (n: number) => Array.from({ length: n }, (_, i) => ({ x: i, a: i / (n - 1), b: 1 - i / n }));
const fruit = () => [
  { name: 'apples', visits: 3 },
  { name: 'pears', visits: 1 },
];
const disk = () => [
  {
    name: 'Media',
    children: [
      { name: 'Photos', value: 60 },
      { name: 'Video', value: 20 },
    ],
  },
  { name: 'Apps', value: 40 },
];

const KINDS = [
  ['lineChart', lineChart, { data: ramp(5), y: ['a', 'b'] }],
  ['areaChart', areaChart, { data: ramp(5) }],
  ['barChart', barChart, { data: fruit(), x: 'name', y: 'visits' }],
  ['scatterChart', scatterChart, { data: ramp(5) }],
  ['comboChart', comboChart, { data: ramp(5), bars: 'a' }],
  ['pieChart', pieChart, { data: fruit(), value: 'visits' }],
  ['funnelChart', funnelChart, { data: fruit(), value: 'visits' }],
  ['radialBarChart', radialBarChart, { data: fruit(), value: 'visits' }],
  ['radarChart', radarChart, { data: fruit(), x: 'name', y: ['visits'] }],
  ['heatmapChart', heatmapChart, { data: [{ d: 'mon', h: 'am', v: 1 }], x: 'd', y: 'h', value: 'v' }],
  ['histogramChart', histogramChart, { data: [1, 2, 2, 3] }],
  ['boxPlotChart', boxPlotChart, { data: [1, 2, 3, 4, 9] }],
  [
    'candlestickChart',
    candlestickChart,
    { data: [{ t: 0, o: 1, h: 2, l: 0, c: 1 }], x: 't', open: 'o', high: 'h', low: 'l', close: 'c' },
  ],
  ['sankeyChart', sankeyChart, { data: [{ source: 'a', target: 'b', value: 1 }] }],
  ['treemapChart', treemapChart, { data: disk() }],
  ['sunburstChart', sunburstChart, { data: disk() }],
] as const;

const host = (doc = document) => doc.body.appendChild(doc.createElement('div'));
const text = (el: HTMLElement) => el.textContent ?? '';
const series = (el: HTMLElement) => [...el.querySelectorAll('[role=button]')].map(e => e.textContent);
const leaves = (el: HTMLElement) =>
  [...el.querySelectorAll('*')].filter(e => !e.children.length).map(e => e.textContent);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

test.runIf('jsdom' in globalThis)('the error spy sees what jsdom logs for getContext', () => {
  const seen = errors();
  document.createElement('canvas').getContext('2d');
  expect(seen.join()).toMatch(/getContext/);
});

test.each([
  ...KINDS,
  ['mount', mount, { marks: [line({ label: 'a', x: [0, 1], y: [0, 1], color: 'red' })], use: [legend()] }],
] as const)('%s is made, updated and destroyed without a canvas', (_, chart, given) => {
  const seen = errors();
  const el = host();
  const c = (chart as unknown as Loose)(el, { ...SIZE, ...given });
  c.update({ ...given, width: 240 });
  c.destroy();
  expect(el.childElementCount).toBe(0);
  expect(seen).toEqual([]);
});

test.each([
  ['lineChart', lineChart],
  ['areaChart', areaChart],
] as const)(
  'a sparkline %s with its last dot is made, turned off and on, and destroyed without a canvas',
  (_, chart) => {
    const seen = errors();
    const el = host();
    const given = { data: ramp(5), y: ['a', 'b'], sparkline: { last: true } };
    const c = (chart as unknown as Loose)(el, { ...SIZE, height: 32, ...given });
    c.update({ sparkline: false });
    c.update({ sparkline: true, yAxis: {} });
    c.destroy();
    expect(el.childElementCount).toBe(0);
    expect(seen).toEqual([]);
  },
);

test.each([
  ...KINDS,
  ['mount', mount, { marks: [line({ label: 'a', x: [0, 1], y: [0, 1], color: 'red' })] }],
] as const)('%s writes its text in --swiftplot-text set on its element', (_, chart, given) => {
  const seen = errors();
  const el = host();
  el.style.setProperty('--swiftplot-text', '#102030');
  (chart as unknown as Loose)(el, { ...SIZE, ...given });
  const colors = [...el.querySelectorAll('div')].map(d => d.style.color);
  expect(colors.filter(c => c === 'rgb(16, 32, 48)' || c === '#102030')).not.toEqual([]);
  expect(seen).toEqual([]);
});

test('plot() is made, updated and destroyed without a canvas', () => {
  const seen = errors();
  const el = host();
  const c = plot(el, { ...SIZE, marks: [line({ x: [0, 1], y: [0, 1], color: 'red' })] });
  c.update({ marks: [line({ x: [0, 1, 2], y: [0, 1, 2], color: 'red' })] });
  c.destroy();
  expect(seen).toEqual([]);
});

test('a dashed line and one dashed from an x are made and updated without a canvas', () => {
  const seen = errors();
  const el = host();
  const dashed = (n: number) => [
    line({ label: 'a', x: [0, 1, n], y: [0, 1, n], color: 'red', dash: [4, 4] }),
    line({ label: 'b', x: [0, 1, n], y: [1, 0, n], color: 'blue', dashFrom: 0.5 }),
  ];
  const c = plot(el, { ...SIZE, marks: dashed(2), use: [legend()] });
  c.update({ marks: dashed(3) });
  expect(el.querySelector<HTMLElement>('span > span')!.style.borderBottom).toContain('dashed');
  c.destroy();
  expect(seen).toEqual([]);
});

test('glyph dots are made and updated without a canvas, and the legend shows the glyph', () => {
  const seen = errors();
  const el = host();
  const shaped = (n: number) => [
    dots({ label: 'a', x: [0, 1, n], y: [0, 1, n], r: [3, 3, 3], color: 'red', shape: 'star' }),
  ];
  const c = plot(el, { ...SIZE, marks: shaped(2), use: [legend()] });
  c.update({ marks: shaped(3) });
  expect(el.querySelector<HTMLElement>('span > span')!.style.clipPath).toContain('polygon(');
  c.destroy();
  expect(seen).toEqual([]);
});

test('a two-series line chart lists its series and shows its ticks', () => {
  const el = host();
  lineChart(el, { ...SIZE, data: ramp(5), x: 'x', y: ['a', 'b'] });
  expect(series(el)).toEqual(['a', 'b']);
  expect(leaves(el)).toContain('4');
});

test.each([
  ['barChart', barChart, { data: fruit(), x: 'name', y: 'visits' }, 'apples'],
  ['pieChart', pieChart, { data: fruit(), value: 'visits' }, '75%'],
  ['heatmapChart', heatmapChart, { data: [{ d: 'mon', h: 'am', v: 1 }], x: 'd', y: 'h', value: 'v' }, 'mon'],
  ['radialBarChart', radialBarChart, { data: fruit(), value: 'visits' }, 'pears'],
] as const)('%s shows its label text', (_, chart, given, label) => {
  const el = host();
  (chart as unknown as Loose)(el, { ...SIZE, ...given });
  expect(text(el)).toContain(label);
});

test('one element carries the label for assistive technology', () => {
  const el = host();
  lineChart(el, { ...SIZE, data: ramp(5), x: 'x', y: 'a', description: 'Daily users' });
  const labelled = el.querySelectorAll('[aria-label]:not([aria-hidden=true])');
  expect(labelled).toHaveLength(1);
  expect(labelled[0]!.getAttribute('aria-label')).toBe('Daily users');
});

test('a Right key on the plot puts the point in the live region', () => {
  const el = host();
  lineChart(el, { ...SIZE, data: ramp(5), x: 'x', y: 'a' });
  const group = el.querySelector('[role=group]')!;
  group.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
  expect(el.querySelector('[aria-live]')!.textContent).toBe('0a: 0');
});

test('the data table opens and lists the rows', () => {
  const el = host();
  lineChart(el, { ...SIZE, data: ramp(3), x: 'x', y: 'a', table: true });
  el.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click();
  const rows = [...el.querySelectorAll('tbody tr')].map(r => [...r.children].map(c => c.textContent));
  expect(rows).toEqual([
    ['0', '0'],
    ['1', '0.5'],
    ['2', '1'],
  ]);
});

test('mount() given a11y and table props writes the live region and the table', () => {
  const seen = errors();
  const el = host();
  const tip = { mode: 'x', title: String, value: (y: number) => `=${y}` } as const;
  const marks = [line({ label: 'a', x: [0, 1], y: [2, 3], color: 'red' })];
  const c = mount(el, { ...SIZE, marks, a11y: tip, table: { tip, x: 'n' } });
  el.querySelector('[role=group]')!.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
  );
  expect(el.querySelector('[aria-live]')!.textContent).toBe('0a: =2');
  el.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click();
  const rows = [...el.querySelectorAll('tr')].map(r => [...r.children].map(c => c.textContent));
  expect(rows).toEqual([
    ['n', 'a'],
    ['0', '=2'],
    ['1', '=3'],
  ]);
  c.destroy();
  expect(seen).toEqual([]);
});

test('mount() given tooltip is made, given a new tip, one of the other mode and none, and destroyed without a canvas', () => {
  const seen = errors();
  const el = host();
  const tips = () => [...el.querySelectorAll('div')].filter(d => d.style.zIndex === '100').length;
  const marks = [line({ label: 'a', x: [0, 1], y: [2, 3], color: 'red' })];
  const c = mount(el, { ...SIZE, marks, tooltip: { mode: 'x', title: String, value: String } });
  expect(tips()).toBe(1);
  c.update({ tooltip: { mode: 'x', title: x => `t${x}`, value: String } });
  c.update({ tooltip: { mode: 'nearest', text: label => label } });
  expect(tips()).toBe(1);
  c.update({ tooltip: undefined });
  expect(tips()).toBe(0);
  c.destroy();
  expect(el.childElementCount).toBe(0);
  expect(seen).toEqual([]);
});

test('a tooltip row is made with its hidden, empty swatch of its colour without layout or a canvas', () => {
  const seen = errors();
  const el = host();
  plot(el, {
    ...SIZE,
    x: { domain: [0, 10], label: '' },
    y: { domain: [0, 1], label: '' },
    marks: [dots({ x: [5], y: [0.5], r: [3], color: 'red', label: 'a' })],
    pointer: { x: 5, y: 0.5 },
    use: [tooltip({ mode: 'nearest', text: label => label })],
  });
  const tip = [...el.querySelectorAll('div')].find(d => d.style.zIndex === '100')!;
  const swatch = tip.firstElementChild!.firstElementChild as HTMLElement;
  expect([
    tip.textContent,
    swatch.getAttribute('aria-hidden'),
    swatch.textContent,
    swatch.style.backgroundColor,
  ]).toEqual(['a', 'true', '', 'red']);
  expect(seen).toEqual([]);
});

test('toBlob rejects by name, without waiting for an encoder that never answers', async () => {
  const chart = lineChart(host(), { ...SIZE, data: ramp(3) });
  await expect(toBlob(chart)).rejects.toThrow('toBlob: this window has no 2D canvas to draw on');
});

test.each([
  ['no canvas', () => {}],
  [
    'no context from getContext',
    () => {
      vi.stubGlobal('CanvasRenderingContext2D', class {});
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    },
  ],
] as const)(
  'with %s whenSettled resolves at once for an animated chart and rejects one with no room',
  async (_, given) => {
    given();
    await expect(whenSettled(lineChart(host(), { ...SIZE, data: ramp(3) }))).resolves.toBeUndefined();
    await expect(whenSettled(lineChart(host(), { data: ramp(3) }))).rejects.toThrow(
      /^whenSettled: the chart has no room to draw$/,
    );
  },
);

test('with a 2D context from a canvas mock whenSettled resolves at once for a chart drawn without animate', async () => {
  // oxlint-disable-next-line typescript/no-explicit-any -- stands in for a whole 2D context, as vitest-canvas-mock does
  const mock: any = new Proxy(function () {}, {
    get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : mock),
    apply: () => mock,
    construct: () => mock,
    set: () => true,
  });
  vi.stubGlobal('CanvasRenderingContext2D', class {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mock);
  await expect(
    whenSettled(lineChart(host(), { ...SIZE, data: ramp(3), animate: false })),
  ).resolves.toBeUndefined();
});

test.each([
  ['no canvas', () => {}],
  [
    'a 2D context from a canvas mock',
    () => {
      class Context {
        kept = '#000000';
        get fillStyle() {
          return this.kept;
        }
        set fillStyle(v: string) {
          this.kept = v;
        }
        get strokeStyle() {
          return this.kept;
        }
        set strokeStyle(v: string) {
          this.kept = v;
        }
      }
      // oxlint-disable-next-line typescript/no-explicit-any -- stands in for the rest of a 2D context, as vitest-canvas-mock does
      const mock: any = new Proxy(new Context(), {
        get: (target, k, me) =>
          k in target ? Reflect.get(target, k, me) : k === Symbol.toPrimitive ? () => 0 : rest,
      });
      // oxlint-disable-next-line typescript/no-explicit-any -- as above
      const rest: any = new Proxy(function () {}, {
        get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : rest),
        apply: () => rest,
        construct: () => rest,
      });
      vi.stubGlobal('CanvasRenderingContext2D', Context);
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mock);
    },
  ],
] as const)("with %s a pie's names outside are written with a leader each", (_, given) => {
  given();
  const el = host();
  const onLayout = vi.fn();
  pieChart(el, {
    ...SIZE,
    data: fruit(),
    label: 'name',
    value: 'visits',
    text: 'outside',
    animate: false,
    onLayout,
  });
  expect(text(el)).toContain('apples');
  expect(text(el)).toContain('pears');
  const leaders = [...el.querySelectorAll('div')].filter(d => d.style.transform.startsWith('rotate'));
  expect(leaders).toHaveLength(2);
  for (const d of leaders) expect(parseFloat(d.style.width)).toBeGreaterThan(0);
  const { cx, r } = onLayout.mock.lastCall![0];
  expect(cx).toBeGreaterThan(0);
  expect(r).toBeLessThan(92);
});

test('onLayout is called with the given size', () => {
  const onLayout = vi.fn();
  lineChart(host(), { ...SIZE, data: ramp(5), onLayout });
  expect(onLayout).toHaveBeenCalledTimes(1);
  expect(onLayout.mock.calls[0]![0]).toMatchObject(SIZE);
});

test('dots wider than the chart lay out without a canvas, their margins finite and the plot kept', () => {
  const onLayout = vi.fn();
  const data = [0, 10].map(v => ({ x: v, y: v }));
  scatterChart(host(), { ...SIZE, data, x: 'x', y: 'y', r: 400, onLayout });
  const { margin, width, height } = onLayout.mock.lastCall![0];
  for (const side of Object.values(margin)) expect(Number.isFinite(side)).toBe(true);
  expect(width - margin.left - margin.right).toBeGreaterThan(0);
  expect(height - margin.top - margin.bottom).toBeGreaterThan(0);
});

test('with CanvasRenderingContext2D but no context from getContext the chart is the same', () => {
  const seen = errors();
  vi.stubGlobal('CanvasRenderingContext2D', class {});
  const get = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const el = host();
  const onLayout = vi.fn();
  const c = lineChart(el, { ...SIZE, data: ramp(5), x: 'x', y: ['a', 'b'], onLayout });
  expect(get).toHaveBeenCalled();
  expect(series(el)).toEqual(['a', 'b']);
  expect(onLayout.mock.lastCall![0]).toMatchObject(SIZE);
  c.destroy();
  expect(seen).toEqual([]);
});

test('without a canvas, a host sized by its inline style takes that size', () => {
  const el = host();
  el.style.cssText = 'width:300px;height:200px';
  const onLayout = vi.fn();
  lineChart(el, { data: ramp(5), x: 'x', y: ['a'], animate: false, onLayout });
  expect(onLayout.mock.lastCall![0]).toMatchObject(SIZE);
});

test('with a 2D context from a canvas mock, a host sized by its inline style takes that size', () => {
  // oxlint-disable-next-line typescript/no-explicit-any -- stands in for a whole 2D context, as vitest-canvas-mock does
  const mock: any = new Proxy(function () {}, {
    get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : mock),
    apply: () => mock,
    construct: () => mock,
    set: () => true,
  });
  vi.stubGlobal('CanvasRenderingContext2D', class {});
  const get = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mock);
  const el = host();
  el.style.cssText = 'width:300px;height:200px';
  const onLayout = vi.fn();
  lineChart(el, { data: ramp(5), x: 'x', y: ['a'], animate: false, onLayout });
  expect(get).toHaveBeenCalledWith('2d');
  expect(onLayout.mock.lastCall![0]).toMatchObject(SIZE);
});

const [DARK, WHITE] = [
  ['rgb(68, 68, 68)', '#444'],
  ['rgb(255, 255, 255)', '#fff'],
];
// What a label inside a bar or slice of each colour is written in, '' for the theme's text.
test.each([
  [
    'no canvas',
    false,
    undefined,
    { '#fde68a': WHITE, 'rgba(253, 230, 138, 0.5)': WHITE, none: WHITE, transparent: WHITE },
  ],
  // The theme's '#fff' comes back as given, which rgba() cannot read, so no colour can be judged.
  [
    'a canvas mock that keeps the colours it is given',
    true,
    undefined,
    { '#fde68a': WHITE, 'rgba(253, 230, 138, 0.5)': WHITE, none: [''], transparent: WHITE },
  ],
  // As under vitest-canvas-mock, which gives back '#rrggbb': a hex is judged, and no pixel is read for the rest.
  [
    'a canvas mock and a surface it can read',
    true,
    { ...light, surface: '#ffffff' },
    { '#fde68a': DARK, 'rgba(253, 230, 138, 0.5)': WHITE, none: [''], transparent: WHITE },
  ],
])(
  'with %s, labels inside bars and slices take the ink a stand-in for a canvas lets them',
  (_, mocked, theme, want) => {
    if (mocked) {
      // As vitest-canvas-mock does: a colour it cannot parse leaves the one before, and it has no pixels to read.
      class Context {
        kept = '#000000';
        get fillStyle() {
          return this.kept;
        }
        set fillStyle(v: string) {
          if (v !== 'none') this.kept = v;
        }
        get strokeStyle() {
          return this.kept;
        }
        set strokeStyle(v: string) {
          this.fillStyle = v;
        }
      }
      // oxlint-disable-next-line typescript/no-explicit-any -- stands in for the rest of a 2D context
      const mock: any = new Proxy(new Context(), {
        get: (target, k, me) =>
          k in target ? Reflect.get(target, k, me) : k === Symbol.toPrimitive ? () => 0 : rest,
      });
      // oxlint-disable-next-line typescript/no-explicit-any -- as above
      const rest: any = new Proxy(function () {}, {
        get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : rest),
        apply: () => rest,
        construct: () => rest,
      });
      vi.stubGlobal('CanvasRenderingContext2D', Context);
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(mock);
    }
    const inks = (el: HTMLElement) =>
      [...el.querySelectorAll('div')]
        .filter(d => !d.children.length && d.style.lineHeight && d.style.position === 'absolute')
        .map(d => d.style.color);
    for (const [color, ink] of Object.entries(want)) {
      const common = { ...SIZE, data: fruit(), text: true, colors: [color], theme, animate: false } as const;
      const bars = host();
      barChart(bars, { ...common, x: 'name', y: 'visits', horizontal: true });
      const pie = host();
      pieChart(pie, { ...common, value: 'visits', label: 'name' });
      const seen = [...inks(bars), ...inks(pie)];
      expect(seen.length).toBeGreaterThan(0);
      expect([color, seen.filter(s => !ink.includes(s))]).toEqual([color, []]);
    }
  },
);

test('a click between sankey nodes names no link, as no ribbon can be tested', () => {
  const onClick = vi.fn();
  const el = host();
  const data = [
    { source: 'a', target: 'b', value: 1 },
    { source: 'a', target: 'c', value: 3 },
  ];
  sankeyChart(el, { ...SIZE, data, onClick });
  const root = el.firstElementChild as HTMLElement;
  root.getBoundingClientRect = () => ({ left: 0, top: 0, ...SIZE, right: 300, bottom: 200 }) as DOMRect;
  root.dispatchEvent(new MouseEvent('click', { clientX: 150, clientY: 100 }));
  expect(onClick).toHaveBeenCalledTimes(1);
  expect(onClick.mock.calls[0]![0]).toBeNull();
});

// jsdom with a canvas backend can hand out a context while the window has no CanvasRenderingContext2D.
test('a getContext that works is not asked without CanvasRenderingContext2D', () => {
  const seen = errors();
  const get = vi
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockImplementation(() => ({}) as unknown as RenderingContext);
  const el = host();
  const c = lineChart(el, { ...SIZE, data: ramp(5), x: 'x', y: 'a', zoom: true });
  expect(get).not.toHaveBeenCalled();
  expect(text(el)).toContain('4');
  c.destroy();
  expect(seen).toEqual([]);
});

/** A window with no requestAnimationFrame, as jsdom makes without pretendToBeVisual. */
function still() {
  const dom = new JSDOM('<!doctype html><body>', { pretendToBeVisual: false });
  const win = dom.window as unknown as Window & typeof globalThis;
  expect('requestAnimationFrame' in win).toBe(false);
  return { dom, win, el: host(win.document) };
}

test('without requestAnimationFrame a chart mounts, follows the page theme and is destroyed', async () => {
  const { dom, win, el } = still();
  const seen = errors(dom);
  const c = lineChart(el, { ...SIZE, data: ramp(5), x: 'x', y: 'a', theme: 'auto' });
  const grid = () => [...el.querySelectorAll('div')].map(d => d.style.color).join();
  const light = grid();
  win.document.documentElement.style.colorScheme = 'dark';
  await new Promise(r => setTimeout(r));
  expect(grid()).not.toBe(light);
  c.destroy();
  expect(seen).toEqual([]);
});

test('without requestAnimationFrame a zoomable chart mounts and is destroyed', () => {
  const { dom, el } = still();
  const seen = errors(dom);
  lineChart(el, { ...SIZE, data: ramp(5), zoom: true }).destroy();
  expect(seen).toEqual([]);
});

test('without requestAnimationFrame a wheel zooms the view', () => {
  const { dom, win, el } = still();
  const seen = errors(dom);
  const onViewChange = vi.fn();
  lineChart(el, { ...SIZE, data: ramp(5), zoom: { wheel: 'plain' }, onViewChange });
  const root = el.firstElementChild as HTMLElement;
  root.getBoundingClientRect = () => ({ left: 0, top: 0, ...SIZE, right: 300, bottom: 200 }) as DOMRect;
  root.dispatchEvent(new win.WheelEvent('wheel', { clientX: 150, clientY: 100, deltaY: -300 }));
  expect(onViewChange).toHaveBeenCalledTimes(1);
  const [lo, hi] = onViewChange.mock.calls[0]![0].x;
  expect(hi - lo).toBeLessThan(4);
  expect(seen).toEqual([]);
});

test('without requestAnimationFrame follow moves the window a task after the data update, and an app echoing the view keeps the new data', async () => {
  const { dom, el } = still();
  const seen = errors(dom);
  const upTo = (last: number) => Array.from({ length: last + 1 }, (_, x) => ({ x, a: x % 2 }));
  const onViewChange = vi.fn((view: { x: [number, number] }) => c.update({ view }));
  const c = lineChart(el, {
    ...SIZE,
    data: upTo(10),
    zoom: true,
    follow: true,
    view: { x: [5, 10] },
    onViewChange,
  });
  const task = () => new Promise(r => setTimeout(r));
  c.update({ data: upTo(12) });
  expect(onViewChange).not.toHaveBeenCalled();
  await task();
  c.update({ data: upTo(14) });
  await task();
  expect(onViewChange.mock.calls.map(([v]) => v.x)).toEqual([
    [7, 12],
    [9, 14],
  ]);
  expect(text(el)).toContain('14');
  c.update({ follow: false });
  c.update({ data: upTo(16) });
  await task();
  expect(onViewChange).toHaveBeenCalledTimes(2);
  expect(text(el)).toMatch(/^91011121314/);
  c.destroy();
  expect(seen).toEqual([]);
});

test('with no canvas and no document.fonts the chart mounts and lays its labels out by the estimate', () => {
  expect('fonts' in document).toBe(false);
  const onLayout = vi.fn();
  const errored = errors();
  plot(host(), {
    ...SIZE,
    x: { domain: [0, 1], label: '' },
    y: band({ label: '', categories: ['apples', 'quince jelly'] }),
    marks: [line({ x: [0, 1], y: [0, 1], color: 'red' })],
    onLayout,
  });
  expect(onLayout.mock.lastCall![0].margin.left).toBe(14 + 12 * 7);
  expect(errored).toEqual([]);
});

test('a local-time chart with a locale writes its ticks and titles in the zone it is made in, after one made in another zone', () => {
  const was = process.env.TZ;
  const t = Date.UTC(2026, 0, 2, 0, 0);
  const inZone = <T>(zone: string, f: () => T) => {
    process.env.TZ = zone;
    return f();
  };
  const axis = time({ label: '', utc: false });
  const ticks = () =>
    axis.scale!(axis, () => [t, t + 9e6], undefined, undefined, 'en-US').ticks.map(k => k.label);
  const title = () => timeTitle([[t]], false, false, 'en-US')(t);
  const table = () => {
    const el = host();
    lineChart(el, {
      ...SIZE,
      data: [
        { x: new Date(t), y: 1 },
        { x: new Date(t + 9e6), y: 2 },
      ],
      x: 'x',
      y: 'y',
      xAxis: { utc: false },
      locale: 'en-US',
      table: true,
    });
    el.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click();
    return el.querySelector('tbody tr')!.children[0]!.textContent;
  };
  try {
    expect(inZone('UTC', ticks)).toEqual(expect.arrayContaining(['Jan 2', '1:00 AM']));
    expect(inZone('America/Los_Angeles', ticks)).toEqual(expect.arrayContaining(['4:00 PM', '5:00 PM']));
    expect(inZone('UTC', title)).toBe('Jan 2, 2026');
    expect(inZone('America/Los_Angeles', title)).toBe('Jan 1, 2026');
    expect(inZone('UTC', table)).toBe('Jan 2, 2026, 12:00 AM');
    expect(inZone('America/Los_Angeles', table)).toBe('Jan 1, 2026, 04:00 PM');
  } finally {
    if (was === undefined) delete process.env.TZ;
    else process.env.TZ = was;
  }
});

test('a mounted line chart in a named zone keeps it when the system zone moves away from it', () => {
  const was = process.env.TZ;
  try {
    process.env.TZ = 'America/New_York';
    const el = host();
    const c = lineChart(el, {
      ...SIZE,
      data: [
        { x: new Date(Date.UTC(2026, 0, 1, 12)), y: 1 },
        { x: new Date(Date.UTC(2026, 0, 1, 13)), y: 2 },
      ],
      x: 'x',
      y: 'y',
      xAxis: { timeZone: 'America/New_York' },
      table: true,
    });
    const first = () => {
      el.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click();
      const cell = el.querySelector('tbody tr')!.children[0]!.textContent;
      el.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click();
      return cell;
    };
    expect(first()).toBe('2026-01-01 07:00');
    process.env.TZ = 'Asia/Tokyo';
    c.update({});
    expect(first()).toBe('2026-01-01 07:00');
  } finally {
    if (was === undefined) delete process.env.TZ;
    else process.env.TZ = was;
  }
});

test('a mounted candlestick chart keeps a named zone and follows the system one when the system zone moves', () => {
  const was = process.env.TZ;
  try {
    process.env.TZ = 'America/New_York';
    const candles = (xAxis: { timeZone: string } | { utc: false }) => {
      const el = host();
      const c = candlestickChart(el, {
        ...SIZE,
        data: [0, 1].map(i => ({
          x: new Date(Date.UTC(2026, 0, 1, 12 + i)),
          open: 1,
          high: 2,
          low: 0,
          close: 1,
        })),
        x: 'x',
        xAxis,
        table: true,
      });
      const first = () => {
        el.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click();
        const cell = el.querySelector('tbody tr')!.children[0]!.textContent;
        el.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click();
        return cell;
      };
      return { c, first };
    };
    const named = candles({ timeZone: 'America/New_York' });
    const local = candles({ utc: false });
    expect([named.first(), local.first()]).toEqual(['2026-01-01 07:00', '2026-01-01 07:00']);
    process.env.TZ = 'Asia/Tokyo';
    named.c.update({});
    local.c.update({});
    expect([named.first(), local.first()]).toEqual(['2026-01-01 07:00', '2026-01-01 21:00']);
  } finally {
    if (was === undefined) delete process.env.TZ;
    else process.env.TZ = was;
  }
});

test('a mounted chart moved from the system zone to its name keeps that name when the system zone moves', () => {
  const was = process.env.TZ;
  try {
    process.env.TZ = 'America/New_York';
    const data = [0, 1].map(i => ({
      x: new Date(Date.UTC(2026, 0, 1, 12 + i)),
      y: 1,
      open: 1,
      high: 2,
      low: 0,
      close: 1,
    }));
    const line = host();
    const candles = host();
    const charts = [
      lineChart(line, { ...SIZE, data, x: 'x', y: 'y', xAxis: { utc: false }, table: true }),
      candlestickChart(candles, { ...SIZE, data, x: 'x', xAxis: { utc: false }, table: true }),
    ];
    const first = (el: HTMLElement) => {
      el.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click();
      const cell = el.querySelector('tbody tr')!.children[0]!.textContent;
      el.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click();
      return cell;
    };
    expect([first(line), first(candles)]).toEqual(['2026-01-01 07:00', '2026-01-01 07:00']);
    for (const c of charts) c.update({ xAxis: { timeZone: 'America/New_York' } });
    process.env.TZ = 'Asia/Tokyo';
    for (const c of charts) c.update({});
    expect([first(line), first(candles)]).toEqual(['2026-01-01 07:00', '2026-01-01 07:00']);
  } finally {
    if (was === undefined) delete process.env.TZ;
    else process.env.TZ = was;
  }
});

test('a candlestick table in local mean time tells apart seconds in the system zone as in its name', () => {
  const was = process.env.TZ;
  try {
    process.env.TZ = 'Europe/Paris';
    const lmt = Date.UTC(1900, 0, 1);
    const cells = (xAxis: { timeZone: string } | { utc: false }, ms: number[]) => {
      const el = host();
      candlestickChart(el, {
        ...SIZE,
        data: ms.map(t => ({ x: new Date(lmt + t), open: 1, high: 2, low: 0, close: 1 })),
        x: 'x',
        xAxis,
        table: true,
      });
      el.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click();
      return Array.from(el.querySelectorAll('tbody tr'), r => r.children[0]!.textContent);
    };
    for (const xAxis of [{ utc: false } as const, { timeZone: 'Europe/Paris' }]) {
      expect(cells(xAxis, [59e3, 61e3])).toEqual(['1900-01-01 00:10:20', '1900-01-01 00:10:22']);
      expect(cells(xAxis, [30e3, 45e3])).toEqual(['1900-01-01 00:09', '1900-01-01 00:10']);
    }
  } finally {
    if (was === undefined) delete process.env.TZ;
    else process.env.TZ = was;
  }
});

test('a mounted line chart in local time follows a change of the system zone on update()', () => {
  const was = process.env.TZ;
  try {
    process.env.TZ = 'UTC';
    const onLayout = vi.fn<(layout: { x?: { domain: readonly number[] } }) => void>();
    const parsed = host();
    const c = lineChart(parsed, {
      ...SIZE,
      data: [
        { x: '2026-01-02', y: 1 },
        { x: '2026-01-03', y: 2 },
      ],
      x: 'x',
      y: 'y',
      xAxis: { utc: false },
      onLayout,
    });
    expect(onLayout.mock.lastCall![0].x!.domain).toEqual([Date.UTC(2026, 0, 2), Date.UTC(2026, 0, 3)]);
    const dated = host();
    const d = lineChart(dated, {
      ...SIZE,
      data: [
        { x: new Date(Date.UTC(2026, 0, 1, 18)), y: 1 },
        { x: new Date(Date.UTC(2026, 0, 2, 18)), y: 2 },
      ],
      x: 'x',
      y: 'y',
      xAxis: { utc: false },
      table: true,
    });
    const first = () => {
      dated.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click();
      const cell = dated.querySelector('tbody tr')!.children[0]!.textContent;
      dated.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click();
      return cell;
    };
    expect(first()).toBe('2026-01-01');
    process.env.TZ = 'Asia/Tokyo';
    c.update({});
    d.update({});
    expect(onLayout.mock.lastCall![0].x!.domain).toEqual([
      Date.UTC(2026, 0, 1, 15),
      Date.UTC(2026, 0, 2, 15),
    ]);
    expect(first()).toBe('2026-01-02');
  } finally {
    if (was === undefined) delete process.env.TZ;
    else process.env.TZ = was;
  }
});
