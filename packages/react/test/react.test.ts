import {
  Component,
  createElement as h,
  createRef,
  Fragment,
  lazy,
  StrictMode,
  Suspense,
  useState,
  type FunctionComponent,
  type ReactNode,
  version,
} from 'react';
import { createPortal, version as domVersion } from 'react-dom';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import {
  a11y,
  arcs,
  dark,
  dots,
  legend,
  light,
  line,
  toBlob,
  whenSettled,
  zoom,
  type ChartRef,
  type Feature,
  type Hover,
  type Layout,
} from 'swiftplot';
import { afterEach, expect, onTestFinished, test, vi } from 'vitest';

import siblingShipped from '../../vue/styles.css?raw';
import shipped from '../styles.css?raw';
import { said } from '../../core/test/keyboard.js';
import { bind } from '../src/bind.js';
import { BarChart, ComboChart, LineChart, PieChart, Plot, ScatterChart } from '../src/index.js';
import {
  act,
  callsWith,
  decode,
  failingOnB,
  fake,
  host,
  hover,
  nextFrame,
  other,
  pixel,
  render,
  texts,
  themeIn,
  twoFrames,
  varied,
  wheel,
} from './helpers.js';

type Props = {
  data?: unknown;
  label?: string;
  zoom?: boolean;
  width?: number;
  height?: number;
  onClick?: () => void;
};
type Row = { x: number; a: number };

/** The red line covers the pixel at least mostly (its edges are blended with the background). */
const red = (p: number[]) => p[0]! > 200 && p[1]! < 120 && p[2]! < 120;
const ZERO = { top: 0, right: 0, bottom: 0, left: 0 };
const rows = (f: (x: number) => number): Row[] => Array.from({ length: 11 }, (_, x) => ({ x, a: f(x) }));
// Drawn at once: these tests read pixels straight after the chart is made.
const look = {
  colors: ['#ff0000'],
  yAxis: { domain: [0, 1] as [number, number] },
  margin: ZERO,
  animate: false,
};
const canvasOf = (el: HTMLElement) => el.querySelector('canvas')!;
const heightOf = (el: HTMLElement) => [el.clientHeight, canvasOf(el).style.height];

const styles = document.head.appendChild(document.createElement('style'));
styles.textContent =
  '.tall, #detail { height: 450px } .over { height: 450px !important } .padded { padding: 16px 0 }' +
  ' .responsive { max-width: 100%; max-height: 100% }';

const mounted: (() => void)[] = [];
const mount = (node: ReactNode, container?: HTMLElement) => {
  const r = render(node, container);
  mounted.push(r.unmount);
  return r;
};
afterEach(() => {
  for (const unmount of mounted.splice(0)) unmount();
});

test.runIf(import.meta.env.VITE_PEER)('runs on the react and react-dom the config names', () => {
  expect([version, domVersion]).toEqual([import.meta.env.VITE_PEER, import.meta.env.VITE_PEER]);
});

// renderToString runs in a browser here, where bind's typeof document check picks useLayoutEffect, which
// React 18 warns about; a real server has no document and uses useEffect, and React 19 dropped the warning.
const serverErrors = (spy: { mock: { calls: unknown[][] } }) =>
  spy.mock.calls.filter(
    ([message]) =>
      !(version.startsWith('18.') && String(message).includes('useLayoutEffect does nothing on the server')),
  );

test('bind(fake) renders one div, creates the chart on it after mount and destroys it on unmount', () => {
  const { mount: chart, calls } = fake<Props>();
  const Chart = bind(chart);
  const props = { data: [1, 2], zoom: true };
  const r = render(h(Chart, props));
  expect([...r.container.children].map(c => c.tagName)).toEqual(['DIV']);
  expect(calls.create).toHaveLength(1);
  expect(calls.create[0]!.el).toBe(r.el);
  expect(calls.create[0]!.props).toStrictEqual(props);
  r.unmount();
  expect(calls.destroy).toBe(1);
  expect(r.container.innerHTML).toBe('');
});

test('update gets only the props that are other objects than last time, and undefined for a dropped one', () => {
  const { mount: chart, calls } = fake<Props>();
  const Chart = bind(chart);
  const props = { data: [1, 2], label: 'a', zoom: true };
  const r = mount(h(Chart, props));
  r.rerender(h(Chart, props));
  r.rerender(h(Chart, { ...props }));
  expect(calls.update).toEqual([]);
  r.rerender(h(Chart, { ...props, label: 'b' }));
  expect(calls.update).toStrictEqual([{ label: 'b' }]);
  r.rerender(h(Chart, { data: props.data, label: 'b' }));
  expect(calls.update).toStrictEqual([{ label: 'b' }, { zoom: undefined }]);
});

test('className, style and id go to the host only; ref and key never reach the chart', () => {
  const { mount: chart, calls } = fake<Props>();
  const Chart = bind(chart);
  const ref = createRef<HTMLDivElement>();
  const props = { data: [1], className: 'a', style: { color: 'red' }, id: 'c', ref, key: 'k' };
  const r = mount(h(Chart, props as Props));
  expect([r.el.className, r.el.style.color, r.el.id]).toEqual(['a', 'red', 'c']);
  expect(calls.create[0]!.props).toStrictEqual({ data: props.data });
  r.rerender(h(Chart, { ...props, className: 'b' } as Props));
  expect(r.el.className).toBe('b');
  expect(calls.update).toEqual([]);
  r.rerender(h(Chart, { ...props, className: 'b', width: 300 } as Props));
  r.rerender(
    h(Chart, { ...props, className: 'b', width: 300, style: { color: 'red', height: '50px' } } as Props),
  );
  r.rerender(
    h(Chart, { ...props, className: 'b', width: 300, style: { color: 'blue', height: '50px' } } as Props),
  );
  expect(calls.update).toStrictEqual([{}, {}]);
});

test('under StrictMode the discarded mount is destroyed and one chart is left', () => {
  const { mount: chart, calls } = fake<Props>();
  const Chart = bind(chart);
  const r = mount(h(StrictMode, null, h(Chart, { label: 'a' })));
  expect(calls.create).toHaveLength(2);
  expect(calls.destroy).toBe(1);
  expect(r.el.querySelectorAll('[data-fake]')).toHaveLength(1);
  r.rerender(h(StrictMode, null, h(Chart, { label: 'b' })));
  expect(r.el.querySelectorAll('[data-fake]')).toHaveLength(1);
  expect(calls.update).toStrictEqual([{ label: 'b' }]);
});

test('bind(lineChart) draws the data, redraws new data, reports and follows the view', async () => {
  const r = mount(h(LineChart<Row[]>, { data: rows(() => 0.5), width: 100, height: 100, ...look }));
  expect(red(pixel(r.el, 50, 50))).toBe(true);
  r.rerender(h(LineChart<Row[]>, { data: rows(() => 0.25), width: 100, height: 100, ...look }));
  expect(red(pixel(r.el, 50, 50))).toBe(false);
  expect(red(pixel(r.el, 50, 75))).toBe(true);

  const onViewChange = vi.fn();
  const zoomed = mount(
    h(LineChart<Row[]>, {
      data: rows(() => 0.5),
      width: 100,
      height: 100,
      margin: ZERO,
      zoom: true,
      onViewChange,
    }),
  );
  wheel(zoomed.el, 50, 50, -300, { ctrlKey: true });
  await twoFrames();
  expect(onViewChange).toHaveBeenCalled();

  const step = rows(x => (x <= 5 ? 0.5 : 0.25));
  const viewed = (x: [number, number]) =>
    h(LineChart<Row[]>, { data: step, width: 100, height: 100, view: { x }, ...look });
  const v = mount(viewed([0, 4]));
  expect(red(pixel(v.el, 50, 50))).toBe(true);
  v.rerender(viewed([6, 10]));
  expect(red(pixel(v.el, 50, 50))).toBe(false);
  expect(red(pixel(v.el, 50, 75))).toBe(true);
});

test('locale reaches the chart, as a LineChart prop and a Plot option, and a change writes the numbers again', () => {
  const nb = (s: string) => s.replaceAll('_', '\u00a0');
  const data = rows(x => 1000 + x * 100);
  const line = (locale?: string) =>
    h(LineChart<Row[]>, { data, width: 300, height: 200, animate: false, locale });
  const r = mount(line('ru-RU'));
  expect(r.el.textContent).toContain(nb('2_000'));
  r.rerender(line());
  expect(r.el.textContent).toContain('2000');
  const p = mount(
    h(Plot, {
      width: 100,
      height: 100,
      frame: 'polar',
      marks: [arcs({ values: [1, 1], colors: ['#ff0000', '#0000ff'], text: true })],
      locale: 'ru-RU',
    }),
  );
  expect(p.el.textContent).toContain(nb('50_%'));
});

test('follow reaches a LineChart: as data arrives a view held at the end moves to the new end', async () => {
  const onViewChange = vi.fn();
  const chart = (last: number) =>
    h(LineChart<Row[]>, {
      data: Array.from({ length: last + 1 }, (_, x) => ({ x, a: 0.5 })),
      width: 100,
      height: 100,
      ...look,
      zoom: true,
      follow: true,
      view: { x: [5, 10] },
      onViewChange,
    });
  const r = mount(chart(10));
  r.rerender(chart(12));
  await nextFrame();
  expect(onViewChange.mock.calls.map(([v]) => v.x)).toEqual([[7, 12]]);
});

test('focused reaches the chart as a LineChart prop and a Plot option, and null clears it', () => {
  const data = Array.from({ length: 11 }, (_, x) => ({ x, a: x / 10, b: 1 - x / 10 }));
  const chart = (focused?: string | null) =>
    h(LineChart<typeof data>, { data, y: ['a', 'b'], width: 300, height: 200, animate: false, focused });
  const shot = (el: HTMLElement) => canvasOf(el).toDataURL();
  const plain = shot(mount(chart()).el);
  const r = mount(chart('a'));
  expect(shot(r.el)).not.toBe(plain);
  r.rerender(chart(null));
  expect(shot(r.el)).toBe(plain);
  const marks = [
    dots({ x: [0.4, 0.5], y: [0.5, 0.5], r: [4, 4], color: '#ff0000', label: 'a' }),
    dots({ x: [0.6, 0.5], y: [0.5, 0.5], r: [4, 4], color: '#0000ff', label: 'b' }),
  ];
  const plot = (focused?: string) => h(Plot, { width: 100, height: 100, dim: 0.3, marks, focused });
  expect(shot(mount(plot('a')).el)).not.toBe(shot(mount(plot()).el));
});

test('CSS variables set on an ancestor reach a LineChart, and a Plot takes them into its theme and its export', async () => {
  const inside = varied();
  const r = mount(
    h(LineChart<Row[]>, { data: rows(() => 0.5), width: 100, height: 100, animate: false }),
    inside(),
  );
  expect(texts(r.el)).toContain('rgb(16, 32, 48)');
  const plotted = ref();
  const plot = (container?: HTMLElement) =>
    mount(
      h(Plot, {
        ref: plotted,
        width: 100,
        height: 100,
        marks: [dots({ x: [1], y: [1], r: [4], color: '#ff0000' })],
      }),
      container,
    );
  const p = plot(inside());
  expect(texts(p.el)).toContain('rgb(16, 32, 48)');
  expect(themeIn(p.el)).toEqual({ ...light, text: '#102030', surface: '#fedcba', border: '#abcdef' });
  expect((await decode(await toBlob(plotted.current, { scale: 1 }))).at(1, 1)).toEqual([254, 220, 186, 255]);
  expect(themeIn(plot().el)).toBe(light);
});

test('a11y reaches the chart as a LineChart prop, and a Plot takes a11y() in use', () => {
  const group = (el: HTMLElement) => el.querySelector('[role=group]');
  const line = (on?: boolean) =>
    h(LineChart<Row[]>, { data: rows(() => 0.5), width: 100, height: 100, animate: false, a11y: on });
  const r = mount(line(false));
  expect(group(r.el)).toBeNull();
  r.rerender(line());
  expect(group(r.el)).not.toBeNull();
  const p = mount(
    h(Plot, {
      width: 100,
      height: 100,
      marks: [dots({ x: [1], y: [1], r: [4], color: '#ff0000' })],
      use: [a11y({ mode: 'x', title: String, value: String })],
    }),
  );
  expect(group(p.el)).not.toBeNull();
});

test('a Plot rerendered with new inline a11y and table tips keeps its chart and zoom, and reads the new text', async () => {
  let made = 0;
  const count: Feature = () => (made++, { destroy() {} });
  const onViewChange = vi.fn();
  const marks = [line({ label: 'a', x: [0, 0.5, 1], y: [2, 3, 4], color: '#ff0000' })];
  const view = (p: string) => {
    const tip = { mode: 'x', title: (x: number) => `${p}${x}`, value: (y: number) => `${p}${y}` } as const;
    return h(Plot, {
      width: 100,
      height: 100,
      margin: ZERO,
      marks,
      use: [zoom(), count],
      onViewChange,
      a11y: tip,
      table: { tip, label: 'Rows' },
    });
  };
  const r = mount(view('p'));
  wheel(r.el, 50, 50, -300, { ctrlKey: true });
  await twoFrames();
  const zoomed = onViewChange.mock.calls.length;
  expect(zoomed).toBeGreaterThan(0);
  r.el.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click();
  r.rerender(view('q'));
  await twoFrames();
  expect([made, onViewChange.mock.calls.length]).toEqual([1, zoomed]);
  expect(r.el.querySelector('tbody td')!.textContent).toMatch(/^q/);
  r.el
    .querySelector('[role=group]')!
    .dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
  expect(said(r.el)).toEqual([expect.stringMatching(/^q/), expect.stringMatching(/^a: q/)]);
});

test('a Plot rerendered with new data and a new inline tooltip writes the new text on the same chart', () => {
  const tipRows = (el: HTMLElement) =>
    [...[...el.querySelectorAll('div')].find(d => d.style.zIndex === '100')!.children].map(
      c => c.textContent,
    );
  const view = (p: string, last: number) =>
    h(Plot, {
      width: 100,
      height: 100,
      margin: ZERO,
      x: { domain: [0, 1], label: '' },
      y: { domain: [0, 10], label: '' },
      marks: [line({ label: 'a', x: [0, 0.5, 1], y: [2, 3, last], color: '#ff0000' })],
      tooltip: {
        mode: 'x',
        title: x => `${p}${x}`,
        value: y => `${p}${y}`,
        snap: x => Math.round(x * 2) / 2,
      },
    });
  const r = mount(view('p', 4));
  const canvas = canvasOf(r.el);
  hover(r.el, 99, 50);
  expect(tipRows(r.el)).toEqual(['p1', 'a: p4']);
  r.rerender(view('q', 5));
  expect(canvasOf(r.el)).toBe(canvas);
  expect(tipRows(r.el)).toEqual(['q1', 'a: q5']);
  hover(r.el, 50, 50);
  expect(tipRows(r.el)).toEqual(['q0.5', 'a: q3']);
});

test('table reaches the chart as a LineChart prop', () => {
  const line = (on?: boolean) =>
    h(LineChart<Row[]>, { data: rows(() => 0.5), width: 100, height: 100, animate: false, table: on });
  const r = mount(line(true));
  expect(r.el.querySelector('button[aria-expanded]')).not.toBeNull();
  r.rerender(line());
  expect(r.el.querySelector('button[aria-expanded]')).toBeNull();
});

test('horizontal reaches the chart as a BarChart prop, and false stands the bars up again', () => {
  const data = [{ c: 'a', v: 3 }];
  const help = 'Up and down arrows step through the rows.';
  const bars = (horizontal?: boolean) =>
    h(BarChart<typeof data>, { data, x: 'c', y: 'v', width: 300, height: 200, animate: false, horizontal });
  const r = mount(bars(true));
  expect(r.el.textContent).toContain(help);
  r.rerender(bars(false));
  expect(r.el.textContent).not.toContain(help);
});

test('text reaches the chart as a BarChart prop, true or a function', () => {
  const data = [{ c: 'a', v: 3 }];
  const bars = (text?: boolean | ((v: number) => string)) =>
    h(BarChart<typeof data>, {
      data,
      x: 'c',
      y: 'v',
      width: 300,
      height: 200,
      animate: false,
      legend: false,
      xAxis: false,
      yAxis: false,
      text,
    });
  const r = mount(bars(v => `n=${v}`));
  expect(r.el.textContent).toContain('n=3');
  r.rerender(bars(true));
  expect(r.el.textContent).toContain('3');
  expect(r.el.textContent).not.toContain('n=3');
  r.rerender(bars());
  expect(r.el.textContent).not.toContain('3');
});

test("an axis label reaches the chart, and false hides the title a series' label gives", () => {
  const data = [
    { x: 0, a: 1 },
    { x: 1, a: 2 },
  ];
  const chart = (yAxis?: { label: string | false }) =>
    h(LineChart<typeof data>, {
      data,
      x: 'x',
      y: { field: 'a', label: 'Apples' },
      width: 300,
      height: 200,
      animate: false,
      yAxis,
    });
  const r = mount(chart());
  expect(r.el.textContent).toContain('Apples');
  r.rerender(chart({ label: false }));
  expect(r.el.textContent).not.toContain('Apples');
  r.rerender(chart({ label: 'Up' }));
  expect(r.el.textContent).toContain('Up');
});

test('a LineChart follows the class dark on the root with no prop change', async () => {
  const r = mount(h(LineChart<Row[]>, { data: rows(() => 0.5), width: 100, height: 100 }));
  const ink = () => [...r.el.querySelectorAll('div')].find(d => d.ariaHidden === 'true')!.style.color;
  const probe = document.createElement('i');
  probe.style.color = dark.text;
  expect(ink()).not.toBe(probe.style.color);
  document.documentElement.classList.add('dark');
  onTestFinished(() => document.documentElement.classList.remove('dark'));
  await twoFrames();
  expect(ink()).toBe(probe.style.color);
});

test('bind(pieChart) draws its parts, redraws new data and follows a prop of its own', () => {
  const parts = (a: number, b: number) => [
    { page: 'one', visits: a },
    { page: 'two', visits: b },
  ];
  const props = {
    width: 100,
    height: 100,
    margin: ZERO,
    colors: ['#ff0000', '#0000ff'],
    legend: false,
    animate: false,
  };
  const pie = (data: ReturnType<typeof parts>, inner?: number) =>
    h(PieChart<ReturnType<typeof parts>>, { ...props, data, text: false, inner });
  const redAt = (el: HTMLElement) => [red(pixel(el, 60, 40)), red(pixel(el, 78, 78)), red(pixel(el, 30, 50))];
  const r = mount(pie(parts(1, 1)));
  expect(redAt(r.el)).toEqual([true, true, false]);
  const next = parts(1, 3);
  r.rerender(pie(next));
  expect(redAt(r.el)).toEqual([true, false, false]);
  r.rerender(pie(next, 0.6));
  expect(red(pixel(r.el, 60, 40))).toBe(false);
  expect(red(pixel(r.el, 78, 22))).toBe(true);
  r.rerender(
    h(PieChart<ReturnType<typeof parts>>, {
      ...props,
      data: next,
      text: false,
      inner: 0.6,
      center: { value: '4', caption: 'in all', color: '#0000ff', font: 'serif' },
    }),
  );
  const value = [...r.el.querySelectorAll('div')].find(d => d.textContent === '4')!;
  expect([value.style.color, value.style.fontFamily]).toEqual(['rgb(0, 0, 255)', 'serif']);
});

test('onClick reaches the chart only while given: the cursor over a point is a pointer with it, not without', () => {
  const props = { data: rows(() => 0.5), width: 100, height: 100, ...look };
  const r = mount(h(ScatterChart<Row[]>, { ...props, onClick: () => {} }));
  const cursorAt = () => hover(r.el, 50, 50).style.cursor;
  expect(cursorAt()).toBe('pointer');
  r.rerender(h(ScatterChart<Row[]>, props));
  expect(cursorAt()).toBe('');
});

test('width and height size the host and the chart; a height from style wins over the prop, from a class over the fallback', async () => {
  const data = rows(() => 0.5);
  const sized = mount(h(LineChart<Row[]>, { data, width: 400, height: 200 }));
  expect([sized.el.style.width, sized.el.style.height]).toEqual(['400px', '200px']);
  expect([canvasOf(sized.el).style.width, canvasOf(sized.el).style.height]).toEqual(['400px', '200px']);

  expect(heightOf(mount(h(LineChart<Row[]>, { data, style: { height: 400 } })).el)).toEqual([400, '400px']);
  expect(heightOf(mount(h(LineChart<Row[]>, { data, className: 'tall' })).el)).toEqual([450, '450px']);

  const both = mount(h(LineChart<Row[]>, { data, height: 200, style: { height: 400 } }));
  expect(heightOf(both.el)).toEqual([400, '400px']);
  both.rerender(h(LineChart<Row[]>, { data, height: 250, style: { height: 400 } }));
  await twoFrames();
  expect(heightOf(both.el)).toEqual([400, '400px']);
  both.rerender(h(LineChart<Row[]>, { data, height: 250, style: { height: 350 } }));
  await twoFrames();
  expect(heightOf(both.el)).toEqual([350, '350px']);
  both.rerender(h(LineChart<Row[]>, { data, height: 250 }));
  await twoFrames();
  expect(heightOf(both.el)).toEqual([250, '250px']);
});

test('a class height that beats the height prop sizes host and canvas alike, and the prop returns when it goes', async () => {
  const data = rows(() => 0.5);
  const r = mount(h(LineChart<Row[]>, { data, height: 200 }));
  expect(heightOf(r.el)).toEqual([200, '200px']);
  r.rerender(h(LineChart<Row[]>, { data, height: 200, className: 'over' }));
  await twoFrames();
  expect(heightOf(r.el)).toEqual([450, '450px']);
  r.rerender(h(LineChart<Row[]>, { data, height: 200 }));
  await twoFrames();
  expect(heightOf(r.el)).toEqual([200, '200px']);
  expect(heightOf(mount(h(LineChart<Row[]>, { data, height: 200, className: 'over' })).el)).toEqual([
    450,
    '450px',
  ]);
});

test('a parent resize alone that CSS passes to the host resizes the canvas on both axes', async () => {
  const sizeOf = (el: HTMLElement) => [
    el.clientWidth,
    el.clientHeight,
    canvasOf(el).style.width,
    canvasOf(el).style.height,
  ];
  const parent = host();
  parent.style.cssText = 'width: 500px; height: 300px';
  const r = mount(
    h(LineChart<Row[]>, { data: rows(() => 0.5), width: 400, height: 200, className: 'responsive' }),
    parent,
  );
  expect(sizeOf(r.el)).toEqual([400, 200, '400px', '200px']);
  parent.style.cssText = 'width: 250px; height: 100px';
  await twoFrames();
  expect(sizeOf(r.el)).toEqual([250, 100, '250px', '100px']);
});

test('with no height anywhere the host fills a parent that has one, else is 300 px, before the chart is created', () => {
  const parent = host();
  parent.style.height = '240px';
  const filled = mount(h(LineChart<Row[]>, { data: rows(() => 0.5) }), parent);
  expect(heightOf(filled.el)).toEqual([240, '240px']);

  const bare = mount(h(LineChart<Row[]>, { data: rows(() => 0.5), ...look }));
  expect(heightOf(bare.el)).toEqual([300, '300px']);
  expect(red(pixel(bare.el, 50, 150))).toBe(true);
  expect(heightOf(mount(h(LineChart<Row[]>, { data: rows(() => 0.5), className: 'padded' })).el)).toEqual([
    332,
    '300px',
  ]);

  const { mount: chart, calls } = fake<Props>();
  const sized = host();
  sized.style.height = '240px';
  mount(h(bind(chart), {}), sized);
  mount(h(bind(chart), {}));
  expect(calls.create.map(c => c.height)).toEqual([240, 300]);
});

test('a host mounted under a hidden parent fills that parent once shown', async () => {
  const parent = host();
  parent.style.cssText = 'height: 240px; display: none';
  const onLayout = vi.fn();
  const r = mount(h(LineChart<Row[]>, { data: rows(() => 0.5), onLayout }), parent);
  parent.style.display = '';
  await settle();
  expect(heightOf(r.el)).toEqual([240, '240px']);
  expect(onLayout.mock.lastCall![0]).toMatchObject({ height: 240 });
});

test('the fallback gives way to a class or id added later, comes back when the id goes and when the height prop goes', async () => {
  const data = rows(() => 0.5);
  const r = mount(h(LineChart<Row[]>, { data }));
  expect(heightOf(r.el)).toEqual([300, '300px']);
  r.rerender(h(LineChart<Row[]>, { data, className: 'tall' }));
  await twoFrames();
  expect(heightOf(r.el)).toEqual([450, '450px']);

  const byId = mount(h(LineChart<Row[]>, { data }));
  byId.rerender(h(LineChart<Row[]>, { data, id: 'detail' }));
  await twoFrames();
  expect(heightOf(byId.el)).toEqual([450, '450px']);
  byId.rerender(h(LineChart<Row[]>, { data }));
  await twoFrames();
  expect(heightOf(byId.el)).toEqual([300, '300px']);

  const prop = mount(h(LineChart<Row[]>, { data, height: 200 }));
  expect(heightOf(prop.el)).toEqual([200, '200px']);
  prop.rerender(h(LineChart<Row[]>, { data }));
  await twoFrames();
  expect(heightOf(prop.el)).toEqual([300, '300px']);
});

test('the fallback gives way to a height a media query gives later with no prop change, and comes back when it goes', async () => {
  const later = document.head.appendChild(document.createElement('style'));
  const r = mount(h(LineChart<Row[]>, { data: rows(() => 0.5), className: 'later' }));
  expect(heightOf(r.el)).toEqual([300, '300px']);
  later.textContent = '@media (min-width: 0px) { .later { height: 450px } }';
  await twoFrames();
  expect(heightOf(r.el)).toEqual([450, '450px']);
  later.remove();
  await twoFrames();
  expect(heightOf(r.el)).toEqual([300, '300px']);
});

test('a host in a shadow root, or mounted detached and attached later to the page or a shadow root, falls back to 300 px', async () => {
  const shadow = () => host().attachShadow({ mode: 'open' });
  const inShadow = mount(
    h(LineChart<Row[]>, { data: rows(() => 0.5) }),
    shadow().appendChild(document.createElement('div')),
  );
  expect(heightOf(inShadow.el)).toEqual([300, '300px']);
  const containers = [document.createElement('div'), document.createElement('div')];
  const detached = containers.map(c => mount(h(LineChart<Row[]>, { data: rows(() => 0.5) }), c));
  expect(detached.map(d => canvases(d.el))).toEqual([1, 1]);
  document.body.append(containers[0]!);
  shadow().append(containers[1]!);
  await twoFrames();
  for (const d of detached) expect(heightOf(d.el)).toEqual([300, '300px']);
});

const LAYERED = 'style[data-swiftplot-fallback-layer]';

test("a chart in a portal to another window's document mounts there and falls back through that window", async () => {
  onTestFinished(() => {
    vi.restoreAllMocks();
  });
  const { view, doc, el } = await other();
  const styles = document.querySelectorAll(LAYERED).length;
  const [ourStyle, theirStyle] = [vi.spyOn(view, 'getComputedStyle'), vi.spyOn(window, 'getComputedStyle')];
  const ourWatch = vi.spyOn(view.MutationObserver.prototype, 'observe');
  const theirWatch = vi.spyOn(window.MutationObserver.prototype, 'observe');
  const r = render(createPortal(h(LineChart<Row[]>, { data: rows(() => 0.5) }), el));
  const chart = el.firstElementChild as HTMLElement;
  expect([chart.ownerDocument, canvases(chart)]).toEqual([doc, 1]);
  expect(heightOf(chart)).toEqual([100, '100px']);
  expect(doc.head.querySelectorAll(LAYERED)).toHaveLength(1);
  expect([callsWith(ourStyle, chart) > 0, callsWith(theirStyle, chart)]).toEqual([true, 0]);
  expect([callsWith(ourWatch, doc.head) > 0, callsWith(theirWatch, doc.head)]).toEqual([true, 0]);
  r.unmount();
  expect([el.children.length, r.container.children.length]).toEqual([0, 0]);
  expect(document.querySelectorAll(LAYERED)).toHaveLength(styles);
});

test('a detached host in this window and one in another each fall back once attached, through an observer of its own window', async () => {
  onTestFinished(() => {
    vi.restoreAllMocks();
  });
  const { view, doc } = await other();
  const ours = vi.spyOn(view.ResizeObserver.prototype, 'observe');
  const theirs = vi.spyOn(window.ResizeObserver.prototype, 'observe');
  const Chart = bind(fake<Props>().mount);
  const [here, there] = [document.createElement('div'), doc.createElement('div')];
  const [a, b] = [mount(h(Chart), here).el, mount(h(Chart), there).el];
  expect([callsWith(theirs, a), callsWith(ours, a), callsWith(ours, b), callsWith(theirs, b)]).toEqual([
    1, 0, 1, 0,
  ]);
  document.body.append(here);
  doc.body.append(there);
  await twoFrames();
  expect([a.clientHeight, b.clientHeight]).toEqual([300, 300]);
  here.remove();
});

const TAILWIND = '@layer theme, base, components, utilities;';
const UTILITY = ' @layer utilities { .layered { height: 450px } }';

test('the fallback gives way to a height from a cascade layer the app declared before the first chart, as Tailwind does', async () => {
  const root = host().attachShadow({ mode: 'open' });
  const app = root.appendChild(document.createElement('style'));
  app.textContent = TAILWIND;
  const r = mount(
    h(LineChart<Row[]>, { data: rows(() => 0.5), className: 'layered' }),
    root.appendChild(document.createElement('div')),
  );
  expect(heightOf(r.el)).toEqual([300, '300px']);
  app.textContent = TAILWIND + UTILITY;
  await twoFrames();
  expect(heightOf(r.el)).toEqual([450, '450px']);
});

test('the fallback gives way to a layered height from a sheet put first after the chart mounted', async () => {
  const root = host().attachShadow({ mode: 'open' });
  const r = mount(
    h(LineChart<Row[]>, { data: rows(() => 0.5), className: 'layered' }),
    root.appendChild(document.createElement('div')),
  );
  expect(heightOf(r.el)).toEqual([300, '300px']);
  root.prepend(Object.assign(document.createElement('style'), { textContent: TAILWIND + UTILITY }));
  await twoFrames();
  expect(heightOf(r.el)).toEqual([450, '450px']);
});

test('two copies of the wrapper share one fallback style and a script keeping its own sheet first does not spin', async () => {
  const copy = '../src/bind.js?copy';
  const other = ((await import(/* @vite-ignore */ copy)) as typeof import('../src/bind.js')).bind;
  expect(other).not.toBe(bind);
  const root = host().attachShadow({ mode: 'open' });
  const a = mount(
    h(LineChart<Row[]>, { data: rows(() => 0.5) }),
    root.appendChild(document.createElement('div')),
  );
  const b = mount(h(other(fake<Props>().mount)), root.appendChild(document.createElement('div')));
  expect(root.querySelectorAll('style[data-swiftplot-fallback-layer]')).toHaveLength(1);
  expect(root.firstChild).toBe(root.querySelector('style[data-swiftplot-fallback-layer]'));
  expect([a.el.clientHeight, b.el.clientHeight]).toEqual([300, 300]);
  const rival = document.createElement('style');
  new MutationObserver(() => root.firstChild !== rival && root.prepend(rival)).observe(root, {
    childList: true,
  });
  root.prepend(rival);
  await twoFrames();
  expect(root.firstChild).toBe(rival);
});

const nonced = (doc: Document, tag: string, nonce: string, attrs: Record<string, string> = {}) => {
  const e = doc.head.appendChild(doc.createElement(tag));
  for (const [k, v] of Object.entries({ ...attrs, nonce })) e.setAttribute(k, v);
};
const layered = (root: ParentNode) => root.querySelector<HTMLStyleElement>(LAYERED);

test('the fallback style holds the rule of the shipped styles.css, which both wrappers ship alike', () => {
  const root = host().attachShadow({ mode: 'open' });
  mount(h(LineChart<Row[]>, { data: rows(() => 0.5) }), root.appendChild(document.createElement('div')));
  expect(layered(root)!.textContent).toBe(shipped);
  expect(siblingShipped).toBe(shipped);
});

test("the fallback style takes the nonce of the first nonced style or stylesheet link, never a script's", async () => {
  const styled = await other();
  nonced(styled.doc, 'script', 'script');
  nonced(styled.doc, 'link', 'icon', { rel: 'icon' });
  nonced(styled.doc, 'style', 'style');
  nonced(styled.doc, 'link', 'link', { rel: 'stylesheet', href: 'data:text/css,' });
  mount(h(LineChart<Row[]>, { data: rows(() => 0.5) }), styled.el);
  const shadow = styled.doc.body.appendChild(styled.doc.createElement('div')).attachShadow({ mode: 'open' });
  mount(h(LineChart<Row[]>, { data: rows(() => 0.5) }), shadow.appendChild(styled.doc.createElement('div')));
  const linked = await other();
  nonced(linked.doc, 'link', 'link', { rel: 'stylesheet', href: 'data:text/css,' });
  nonced(linked.doc, 'style', 'style');
  mount(h(LineChart<Row[]>, { data: rows(() => 0.5) }), linked.el);
  const scripted = await other();
  nonced(scripted.doc, 'script', 'script');
  mount(h(LineChart<Row[]>, { data: rows(() => 0.5) }), scripted.el);
  expect([styled.doc.head, shadow, linked.doc.head, scripted.doc.head].map(r => layered(r)?.nonce)).toEqual([
    'style',
    'style',
    'link',
    '',
  ]);
});

test('with the shipped styles.css in its root a fresh host falls back on its first mount and adds no element', async () => {
  const root = host().attachShadow({ mode: 'open' });
  root.appendChild(document.createElement('style')).textContent = `${shipped}\ndiv { counter-reset: figure }`;
  const r = mount(
    h(LineChart<Row[]>, { data: rows(() => 0.5) }),
    root.appendChild(document.createElement('div')),
  );
  expect(heightOf(r.el)).toEqual([300, '300px']);
  expect(root.querySelectorAll('style')).toHaveLength(1);
  const { doc, el } = await other();
  doc.head.appendChild(doc.createElement('style')).textContent = shipped;
  const filled = mount(h(LineChart<Row[]>, { data: rows(() => 0.5) }), el);
  expect(filled.el.clientHeight).toBe(100);
  expect(layered(doc)).toBeNull();
});

test('the shipped styles.css in the document does not reach a shadow root, whose chart still adds its element', async () => {
  const { doc } = await other();
  doc.head.appendChild(doc.createElement('style')).textContent = shipped;
  const [bare, own] = [0, 1].map(() =>
    doc.body.appendChild(doc.createElement('div')).attachShadow({ mode: 'open' }),
  );
  own!.appendChild(doc.createElement('style')).textContent = shipped;
  const charts = [bare!, own!].map(
    root =>
      mount(h(LineChart<Row[]>, { data: rows(() => 0.5) }), root.appendChild(doc.createElement('div'))).el
        .clientHeight,
  );
  expect(charts).toEqual([300, 300]);
  expect([layered(doc), layered(own!), bare!.firstChild]).toEqual([null, null, layered(bare!)]);
});

test('a chart given a height by CSS inserts no fallback style', () => {
  const root = host().attachShadow({ mode: 'open' });
  root.appendChild(document.createElement('style')).textContent = '.sized { height: 200px }';
  const r = mount(
    h(LineChart<Row[]>, { data: rows(() => 0.5), className: 'sized' }),
    root.appendChild(document.createElement('div')),
  );
  expect(heightOf(r.el)).toEqual([200, '200px']);
  expect(root.querySelectorAll('style')).toHaveLength(1);
});

const unguessable = (): Row[] => [{ name: 'a' }, { name: 'b' }] as unknown as Row[];
const canvases = (el: Element) => el.querySelectorAll('canvas').length;

class Boundary extends Component<{ children: ReactNode }, { error?: unknown }> {
  override state: { error?: unknown } = {};
  static getDerivedStateFromError(error: unknown) {
    return { error };
  }
  override render() {
    return this.state.error ? h('p', null, 'failed') : this.props.children;
  }
}

test('an update that throws goes to onError, the previous chart stays drawn, and the next good props draw', () => {
  const onError = vi.fn();
  const props = { width: 100, height: 100, onError, ...look };
  const r = mount(h(LineChart<Row[]>, { data: rows(() => 0.5), ...props }));
  r.rerender(h(LineChart<Row[]>, { data: unguessable(), ...props }));
  expect(onError).toHaveBeenCalledOnce();
  expect(onError.mock.calls[0]![0]).toBeInstanceOf(Error);
  expect(red(pixel(r.el, 50, 50))).toBe(true);
  r.rerender(h(LineChart<Row[]>, { data: rows(() => 0.25), ...props }));
  expect(red(pixel(r.el, 50, 75))).toBe(true);
});

test('with no onError the nearest error boundary catches the error and no chart root is left', () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  const r = mount(h(Boundary, null, h(LineChart<Row[]>, { data: rows(() => 0.5) })));
  expect(canvases(r.container)).toBe(1);
  r.rerender(h(Boundary, null, h(LineChart<Row[]>, { data: unguessable() })));
  expect(r.container.innerHTML).toBe('<p>failed</p>');
  errors.mockRestore();
});

test('a failure already reported to onError reaches the boundary once onError is removed', () => {
  const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  const onError = vi.fn();
  const data = unguessable();
  const x = (r: Row) => r.x;
  const r = mount(h(Boundary, null, h(LineChart<Row[]>, { data, x, onError })));
  expect(onError).toHaveBeenCalledOnce();
  r.rerender(h(Boundary, null, h(LineChart<Row[]>, { data, x })));
  expect(r.container.innerHTML).toBe('<p>failed</p>');
  errors.mockRestore();
});

test('a first mount that throws goes to onError with an empty host, and the next prop change creates the chart', () => {
  const onError = vi.fn();
  const r = mount(h(LineChart<Row[]>, { data: unguessable(), onError }));
  expect(onError).toHaveBeenCalledOnce();
  expect(r.el.children).toHaveLength(0);
  r.rerender(h(LineChart<Row[]>, { data: rows(() => 0.5), onError }));
  expect(canvases(r.el)).toBe(1);
});

test('onError is called once per failed attempt, not on later renders with the same props', () => {
  const onError = vi.fn();
  const data = unguessable();
  const r = mount(h(LineChart<Row[]>, { data, onError }));
  r.rerender(h(LineChart<Row[]>, { data, onError }));
  r.rerender(h(LineChart<Row[]>, { data, onError: (e: unknown) => onError(e) }));
  expect(onError).toHaveBeenCalledOnce();
  r.rerender(h(LineChart<Row[]>, { data: [...unguessable(), ...unguessable()], onError }));
  expect(onError).toHaveBeenCalledTimes(2);
});

test('no loop: inline props and an onError that sets state report a failure once; other fields report again', () => {
  const onError = vi.fn();
  const data = [{ x: 1, c: 1 }] as unknown as Row[];
  let renders = 0;
  function App({ y }: { y: string[] }) {
    const [, setFailures] = useState(0);
    renders++;
    return h(LineChart<Row[]>, {
      data,
      x: (r: Row) => r.x,
      y: [...y] as never,
      xAxis: { format: (v: unknown) => String(v) },
      onClick: () => {},
      onError: (e: unknown) => {
        onError(e);
        setFailures(n => n + 1);
      },
    });
  }
  const r = mount(h(App, { y: ['a', 'b'] }));
  expect(onError).toHaveBeenCalledOnce();
  const settled = renders;
  r.rerender(h(App, { y: ['a', 'b'] }));
  expect(onError).toHaveBeenCalledOnce();
  expect(renders - settled).toBeLessThanOrEqual(2);
  r.rerender(h(App, { y: ['d', 'e'] }));
  expect(onError).toHaveBeenCalledTimes(2);
});

test('no loop: data and typed arrays rebuilt from the same rows on every render report once; new rows report again', () => {
  const onError = vi.fn();
  const Chart = bind<Props & { column?: Float64Array }>(() => {
    throw new Error('bad');
  });
  let renders = 0;
  function App({ source }: { source: object[] }) {
    const [, setFailures] = useState(0);
    renders++;
    return h(Chart, {
      data: source.filter(() => true),
      column: new Float64Array([1, 2]),
      onError: (e: unknown) => {
        onError(e);
        setFailures(n => n + 1);
      },
    });
  }
  const source = [{ x: 1 }];
  const r = mount(h(App, { source }));
  expect(onError).toHaveBeenCalledOnce();
  const settled = renders;
  r.rerender(h(App, { source }));
  expect(onError).toHaveBeenCalledOnce();
  expect(renders - settled).toBeLessThanOrEqual(2);
  r.rerender(h(App, { source: [{ x: 1 }, { x: 2 }] }));
  expect(onError).toHaveBeenCalledTimes(2);
});

/** A column the core reads by its length, not an array or a typed array. */
class Column {
  length: number;
  constructor(length: number) {
    this.length = length;
  }
}

/** Renders data(n) into a chart that always throws, with an onError that sets state. */
function reportsOf(data: (n: number) => unknown) {
  const onError = vi.fn();
  const Chart = bind<Props>(() => {
    throw new Error('bad');
  });
  let renders = 0;
  function App({ n }: { n: number }) {
    const [, setFailures] = useState(0);
    renders++;
    return h(Chart, {
      data: data(n),
      onError: (e: unknown) => {
        onError(e);
        setFailures(f => f + 1);
      },
    });
  }
  const r = mount(h(App, { n: 2 }));
  const settled = renders;
  r.rerender(h(App, { n: 2 }));
  const calls = [onError.mock.calls.length, renders - settled <= 2];
  r.rerender(h(App, { n: 1 }));
  return [...calls, onError.mock.calls.length];
}

test('no loop: an object of columns, copied rows and pairs rebuilt on every render report once; a new length reports again', () => {
  const xs = [1, 2];
  expect(reportsOf(n => ({ x: xs.slice(0, n), y: xs.slice(0, n) }))).toEqual([1, true, 2]);
  expect(reportsOf(n => xs.slice(0, n).map(x => ({ x })))).toEqual([1, true, 2]);
  expect(reportsOf(n => xs.slice(0, n).map(x => [x, x]))).toEqual([1, true, 2]);
  expect(reportsOf(n => ({ x: new Column(n) }))).toEqual([1, true, 2]);
});

test('a replaced accessor that throws another error is reported again; one that throws the same error is not', () => {
  const onError = vi.fn();
  const data = rows(() => 0.5);
  const thrower = (message: string) => () => {
    throw new Error(message);
  };
  const r = mount(h(LineChart<Row[]>, { data: data.filter(() => true), y: thrower('first'), onError }));
  r.rerender(h(LineChart<Row[]>, { data: data.filter(() => true), y: thrower('first'), onError }));
  expect(onError).toHaveBeenCalledOnce();
  r.rerender(h(LineChart<Row[]>, { data: data.filter(() => true), y: thrower('second'), onError }));
  expect(onError).toHaveBeenCalledTimes(2);
  expect(String(onError.mock.calls[1]![0])).toContain('second');
});

test('replacing a throwing accessor or formatter alone recovers the chart', () => {
  const onError = vi.fn();
  const data = rows(() => 0.5);
  const props = { data, width: 100, height: 100, onError, ...look };
  const bad = () => {
    throw new Error('bad');
  };
  const byY = mount(h(LineChart<Row[]>, { ...props, y: bad }));
  expect(onError).toHaveBeenCalledTimes(1);
  byY.rerender(h(LineChart<Row[]>, { ...props, y: (r: Row) => r.a }));
  expect(red(pixel(byY.el, 50, 50))).toBe(true);

  const byFormat = mount(h(LineChart<Row[]>, { ...props, xAxis: { format: bad } }));
  expect(onError).toHaveBeenCalledTimes(2);
  byFormat.rerender(h(LineChart<Row[]>, { ...props, xAxis: { format: String } }));
  expect(red(pixel(byFormat.el, 50, 50))).toBe(true);
});

test('after a failure a render that changes only a callback makes no attempt and sends the callback alone', () => {
  const { chart, calls } = failingOnB<Props>();
  const Chart = bind(chart);
  const onError = vi.fn();
  const r = mount(h(Chart, { label: 'A', onError }));
  r.rerender(h(Chart, { label: 'B', onError }));
  expect([calls.update.length, onError.mock.calls.length]).toEqual([1, 1]);
  const onClick = () => {};
  r.rerender(h(Chart, { label: 'B', onError, onClick }));
  r.rerender(h(Chart, { label: 'B', onError, onClick }));
  expect(calls.update).toStrictEqual([{ label: 'B' }, { onClick }]);
});

test('a callback replaced in an update that fails reaches the last good chart', () => {
  const { chart, calls } = failingOnB<Props>();
  const Chart = bind(chart);
  const onError = vi.fn();
  const onClick = () => {};
  const r = mount(h(Chart, { label: 'A', onError, onClick: () => {} }));
  r.rerender(h(Chart, { label: 'B', onError, onClick }));
  expect(calls.update).toStrictEqual([{ label: 'B', onClick }, { onClick }]);
});

test('going back to the last drawn props after a failed update sends one empty update so the chart is restored, resized or not', () => {
  const { chart, calls } = failingOnB<Props>();
  const Chart = bind(chart);
  const onError = vi.fn();
  const r = mount(h(Chart, { label: 'A', width: 100, onError }));
  r.rerender(h(Chart, { label: 'B', width: 100, onError }));
  r.rerender(h(Chart, { label: 'A', width: 200, onError }));
  expect(calls.update).toStrictEqual([{ label: 'B' }, {}]);
  expect(onError).toHaveBeenCalledOnce();
});

const clicked = () => {};
test.each([
  ['a first mount', [{ label: 'A', width: 100 }], []],
  [
    'an unchanged rerender',
    [
      { label: 'A', width: 100 },
      { label: 'A', width: 100 },
    ],
    [],
  ],
  [
    'a resize alone',
    [
      { label: 'A', width: 100 },
      { label: 'A', width: 200 },
    ],
    [{}],
  ],
  [
    'a height resize alone',
    [
      { label: 'A', height: 100 },
      { label: 'A', height: 50 },
    ],
    [{}],
  ],
  [
    'a prop update',
    [
      { label: 'A', width: 100 },
      { label: 'C', width: 100 },
    ],
    [{ label: 'C' }],
  ],
  [
    'a prop update with a resize',
    [
      { label: 'A', width: 100 },
      { label: 'C', width: 200 },
    ],
    [{ label: 'C' }, {}],
  ],
  [
    'a failing prop update with a resize',
    [
      { label: 'A', width: 100 },
      { label: 'B', width: 200 },
    ],
    [{ label: 'B' }, {}],
  ],
  [
    'a callback alone with a resize',
    [
      { label: 'A', width: 100 },
      { label: 'A', width: 200, onClick: clicked },
    ],
    [{ onClick: clicked }, {}],
  ],
  [
    'a held render with a resize',
    [
      { label: 'A', width: 100 },
      { label: 'B', width: 100 },
      { label: 'B', width: 200, onClick: clicked },
    ],
    [{ label: 'B' }, { onClick: clicked }, {}],
  ],
  [
    'a return to the last good props',
    [
      { label: 'A', width: 100 },
      { label: 'B', width: 100 },
      { label: 'A', width: 100 },
    ],
    [{ label: 'B' }, {}],
  ],
  [
    'a return to the last good props with a resize',
    [
      { label: 'A', height: 100 },
      { label: 'B', height: 100 },
      { label: 'A', height: 50 },
    ],
    [{ label: 'B' }, {}],
  ],
] as const)('%s sends an empty update at most once', (_, renders, updates) => {
  const { chart, calls } = failingOnB<Props>();
  const Chart = bind(chart);
  const onError = vi.fn();
  const r = mount(h(Chart, { ...renders[0], onError }));
  for (const props of renders.slice(1)) r.rerender(h(Chart, { ...props, onError }));
  expect(calls.update).toStrictEqual(updates);
});

test('a return to the last good props with a resize whose empty update throws is tried once and goes to onError', () => {
  const { chart, calls } = failingOnB<Props>();
  const sized = new Error('size');
  const Chart = bind((el: HTMLElement, props: Props) => {
    const c = chart(el, props);
    return {
      ...c,
      update(partial: Partial<Props>) {
        c.update(partial);
        if (!Object.keys(partial).length) throw sized;
      },
    };
  });
  const onError = vi.fn();
  const r = mount(h(Chart, { label: 'A', width: 100, onError }));
  r.rerender(h(Chart, { label: 'B', width: 100, onError }));
  r.rerender(h(Chart, { label: 'A', width: 200, onError }));
  r.rerender(h(Chart, { label: 'A', width: 200, onError }));
  expect(calls.update).toStrictEqual([{ label: 'B' }, {}]);
  expect(onError.mock.calls.map(([e]) => (e as Error).message)).toEqual(['B', 'size']);
});

test('bad B, good A, bad B reports both failures', () => {
  const { chart } = failingOnB<Props>();
  const Chart = bind(chart);
  const onError = vi.fn();
  const r = mount(h(Chart, { label: 'A', onError }));
  r.rerender(h(Chart, { label: 'B', onError }));
  r.rerender(h(Chart, { label: 'A', onError }));
  r.rerender(h(Chart, { label: 'B', onError }));
  expect(onError).toHaveBeenCalledTimes(2);
});

test('a resize whose update throws is tried once and goes to onError, after a failed prop update too', () => {
  const { chart, calls } = failingOnB<Props>();
  const sized = new Error('size');
  const Chart = bind((el: HTMLElement, props: Props) => {
    const c = chart(el, props);
    return {
      ...c,
      update(partial: Partial<Props>) {
        c.update(partial);
        if (!Object.keys(partial).length) throw sized;
      },
    };
  });
  const onError = vi.fn();
  const r = mount(h(Chart, { label: 'a', width: 100, onError }));
  r.rerender(h(Chart, { label: 'b', width: 200, onError }));
  r.rerender(h(Chart, { label: 'b', width: 200, onError }));
  expect(calls.update).toStrictEqual([{ label: 'b' }, {}]);
  expect(onError.mock.calls).toStrictEqual([[sized]]);
  r.rerender(h(Chart, { label: 'B', width: 300, onError }));
  expect(calls.update).toStrictEqual([{ label: 'b' }, {}, { label: 'B' }, {}]);
  expect(onError.mock.calls.map(([e]) => (e as Error).message)).toEqual(['size', 'B', 'size']);
});

test('under StrictMode a failing first mount calls onError once', () => {
  const onError = vi.fn();
  mount(h(StrictMode, null, h(LineChart<Row[]>, { data: unguessable(), onError })));
  expect(onError).toHaveBeenCalledOnce();
});

test('the error key never walks data: rows with a cycle or a throwing getter are reported, not thrown', () => {
  const onError = vi.fn();
  const cyclic = () => {
    const row: Record<string, unknown> = { name: 'a' };
    row.self = row;
    const data: unknown[] = [row, row];
    data.push(data);
    return data as Row[];
  };
  const throwing = {
    get a(): number {
      throw new Error('getter');
    },
  } as unknown as Row;
  const r = mount(h(LineChart<Row[]>, { data: cyclic(), onError }));
  r.rerender(h(LineChart<Row[]>, { data: cyclic(), onError }));
  r.rerender(h(LineChart<Row[]>, { data: [throwing], onError }));
  r.rerender(h(LineChart<Row[]>, { data: [throwing], onError }));
  expect(onError).toHaveBeenCalledTimes(2);
});

test('a throwing getter in a non-data prop reaches onError as the original error', () => {
  const onError = vi.fn();
  const error = new Error('format');
  const xAxis = {
    get format(): (v: unknown) => string {
      throw error;
    },
  };
  mount(h(LineChart<Row[]>, { data: rows(() => 0.5), xAxis, onError }));
  expect(onError).toHaveBeenCalledExactlyOnceWith(error);
});

test('Plot draws a pie and its legend; new, equal mark objects send the core nothing', () => {
  let made = 0;
  const letGo = vi.fn();
  const counted: Feature = () => (made++, { letGo, destroy() {} });
  const slices = (values: number[]) =>
    arcs({ values, colors: ['#ff0000', '#0000ff'], labels: ['one', 'two'] });
  const pie = (mark: ReturnType<typeof slices>) =>
    h(Plot, {
      width: 100,
      height: 124,
      margin: ZERO,
      frame: 'polar',
      marks: [mark],
      use: [legend(), counted],
    });
  const r = mount(pie(slices([1, 1])));
  expect(r.el.textContent).toBe('onetwo');
  const middle = (canvasOf(r.el).height / devicePixelRatio + 24) / 2;
  expect(red(pixel(r.el, 70, middle))).toBe(true);
  expect(red(pixel(r.el, 30, middle))).toBe(false);

  const same = slices([1, 1]);
  const prepared = vi.spyOn(same, 'prepare');
  r.rerender(pie(same));
  expect(prepared).not.toHaveBeenCalled();
  expect(letGo).not.toHaveBeenCalled();
  const other = slices([1, 3]);
  const changed = vi.spyOn(other, 'prepare');
  r.rerender(pie(other));
  expect(changed).toHaveBeenCalled();
  expect(letGo).toHaveBeenCalled();
  expect(made).toBe(1);
});

test('server markup is one sized, empty div that hydrates without a warning and then draws', () => {
  const data = rows(() => 0.5);
  const cases = [
    {
      node: h(LineChart<Row[]>, { data, width: 400, height: 200 }),
      html: '<div style="width:400px;height:200px"></div>',
      height: 200,
    },
    { node: h(LineChart<Row[]>, { data }), html: '<div></div>', height: 300 },
  ];
  const errors = vi.spyOn(console, 'error');
  const warnings = vi.spyOn(console, 'warn');
  onTestFinished(() => {
    errors.mockRestore();
    warnings.mockRestore();
  });
  const onRecoverableError = vi.fn();
  for (const { node, html, height } of cases) {
    expect(renderToString(node)).toBe(html);
    const container = host();
    container.innerHTML = html;
    const served = container.firstElementChild;
    let root!: Root;
    act(() => void (root = hydrateRoot(container, node, { onRecoverableError })));
    mounted.push(() => act(() => root.unmount()));
    expect(container.firstElementChild).toBe(served);
    expect(canvasOf(served as HTMLElement)).not.toBeNull();
    expect(served!.clientHeight).toBe(height);
  }
  expect([serverErrors(errors), warnings.mock.calls, onRecoverableError.mock.calls]).toEqual([[], [], []]);
});

const dot = () => [dots({ x: [5], y: [0.5], r: [4], color: '#ff0000' })];
const span = (hi: number) => ({ label: '', domain: [0, hi] as [number, number] });
const axes = { x: span(10), y: span(1) };
const plotted = { width: 200, height: 100, margin: ZERO, ...axes };
const marked = (layout: Layout, hover: Hover | null) =>
  h(
    Fragment,
    null,
    h('b', { style: { position: 'absolute', left: layout.xPx!(5), top: layout.yPx!(0.5) } }),
    hover?.hit && h('i', { style: { position: 'absolute', left: hover.hit.px, top: hover.hit.py } }),
    hover && h('u', null, JSON.stringify([hover.px, hover.py, !!hover.hit])),
  );
const spot = (el: Element, tag: string) => {
  const e = el.querySelector<HTMLElement>(tag);
  return e && [parseFloat(e.style.left), parseFloat(e.style.top)];
};
const near = (got: number[] | null, want: number[]) => {
  expect(got).toHaveLength(2);
  want.forEach((v, i) => expect(got![i]).toBeCloseTo(v, 1));
};
const settle = () => act(twoFrames);
const point = (el: HTMLElement, x: number, y: number) => act(() => void hover(el, x, y));
const leave = (el: HTMLElement) =>
  act(() => void el.firstElementChild!.dispatchEvent(new PointerEvent('pointerleave')));

test('children render inside the overlay of a Plot and follow a resize and a zoom', async () => {
  const marks = dot();
  const use = [zoom()];
  const node = (width: number) => h(Plot, { ...plotted, width, marks, use, children: marked });
  const r = mount(node(200));
  const marker = r.el.querySelector('b')!;
  const overlay = marker.parentElement!;
  expect(overlay.parentElement).toBe(r.el.firstElementChild);
  expect(overlay.style.pointerEvents).toBe('none');
  near(spot(r.el, 'b'), [100, 50]);
  r.rerender(node(400));
  await settle();
  near(spot(r.el, 'b'), [200, 50]);
  await act(async () => {
    wheel(r.el, 0, 50, -100, { ctrlKey: true });
    await twoFrames();
  });
  expect(spot(r.el, 'b')![0]).toBeGreaterThan(210);
  expect(r.el.querySelector('b')).toBe(marker);
});

test('a marker moves in the frame in which a zoom moves its dot', async () => {
  const r = mount(h(Plot, { ...plotted, marks: dot(), use: [zoom()], children: marked }));
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', false);
  try {
    wheel(r.el, 0, 50, -100, { ctrlKey: true });
    await nextFrame();
    expect(spot(r.el, 'b')![0]).toBeGreaterThan(110);
  } finally {
    vi.unstubAllGlobals();
  }
});

test('a hovered dot shows the overlay tooltip at its anchor until the pointer leaves; a line hovers with no hit', () => {
  const plotNode = mount(h(Plot, { ...plotted, marks: dot(), children: marked }));
  const scatter = mount(
    h(ScatterChart<Row[]>, { data: rows(() => 0.5), width: 200, height: 100, ...look, children: marked }),
  );
  for (const { el } of [plotNode, scatter]) {
    near(spot(el, 'b'), [100, 50]);
    point(el, 103, 52);
    near(spot(el, 'i'), [100, 50]);
    expect(el.querySelector('u')!.textContent).toBe('[103,52,true]');
    leave(el);
    expect([spot(el, 'i'), spot(el, 'u')]).toEqual([null, null]);
  }
  const line = mount(
    h(LineChart<Row[]>, { data: rows(() => 0.5), width: 200, height: 100, ...look, children: marked }),
  );
  point(line.el, 103, 52);
  expect(line.el.querySelector('u')!.textContent).toBe('[103,52,false]');
});

test('a LineChart and a ComboChart with hit give children the row of their line under the pointer', () => {
  for (const chart of [
    h(LineChart<Row[]>, {
      data: rows(() => 0.5),
      hit: true,
      width: 200,
      height: 100,
      ...look,
      children: marked,
    }),
    h(ComboChart<Row[]>, {
      data: rows(() => 0.5),
      x: 'x',
      lines: 'a',
      hit: true,
      width: 200,
      height: 100,
      ...look,
      children: marked,
    }),
  ]) {
    const { el } = mount(chart);
    point(el, 103, 52);
    expect(el.querySelector('u')!.textContent).toBe('[103,52,true]');
  }
});

test('a hit given to children names its row in data, counted with a row the chart drops', () => {
  const data = [{ x: Number.NaN, a: 0.5 }, ...rows(() => 0.5)];
  const r = mount(
    h(ScatterChart<Row[]>, {
      data,
      width: 200,
      height: 100,
      ...look,
      children: (_: Layout, hover: Hover | null) => h('s', null, String(hover?.hit?.source)),
    }),
  );
  point(r.el, 103, 52);
  expect(r.el.querySelector('s')!.textContent).toBe('6');
});

test('with children the app still gets its own onLayout and onHover, the latest ones', () => {
  const [first, second] = [0, 1].map(() => ({ onLayout: vi.fn(), onHover: vi.fn() }));
  const marks = dot();
  const node = (own: object) => h(Plot, { ...plotted, marks, ...own, children: marked });
  const r = mount(node(first!));
  expect(first!.onLayout).toHaveBeenCalledOnce();
  point(r.el, 103, 52);
  expect(first!.onHover).toHaveBeenCalledOnce();
  r.rerender(node(second!));
  leave(r.el);
  expect(first!.onHover).toHaveBeenCalledOnce();
  expect(second!.onHover.mock.calls).toEqual([[null]]);
  expect(second!.onLayout).not.toHaveBeenCalled();
});

test('the host is the same with and without children, and children that come and go recreate nothing', () => {
  let made = 0;
  const counted: Feature = () => (made++, { destroy() {} });
  const props = { ...plotted, marks: dot(), use: [counted], className: 'c' };
  const shell = (el: Element) => (el.cloneNode(false) as Element).outerHTML;
  for (const own of [{}, { onLayout: () => {}, onHover: () => {} }]) {
    made = 0;
    const r = mount(h(Plot, { ...props, ...own }));
    const { el } = r;
    const [canvas, html] = [canvasOf(el), shell(el)];
    expect(spot(el, 'b')).toBeNull();
    point(el, 103, 52);
    r.rerender(h(Plot, { ...props, ...own, children: marked }));
    near(spot(el, 'b'), [100, 50]);
    near(spot(el, 'i'), [100, 50]);
    expect(shell(el)).toBe(html);
    r.rerender(h(Plot, { ...props, ...own }));
    expect(spot(el, 'b')).toBeNull();
    leave(el);
    r.rerender(h(Plot, { ...props, ...own, children: marked }));
    near(spot(el, 'b'), [100, 50]);
    expect(spot(el, 'i')).toBeNull();
    expect([r.container.children.length, r.el, canvasOf(el), made]).toEqual([1, el, canvas, 1]);
  }
});

test('children that come back after a resize are first called with the layout as it is now', async () => {
  const marks = dot();
  const seen: number[] = [];
  const children = (layout: Layout) => (seen.push(layout.width), null);
  const node = (width: number, with_: boolean) =>
    h(Plot, { ...plotted, width, marks, ...(with_ && { children }) });
  const r = mount(node(200, true));
  r.rerender(node(200, false));
  r.rerender(node(400, false));
  await settle();
  r.rerender(node(400, true));
  expect([...new Set(seen)]).toEqual([200, 400]);
});

test('overlay nodes survive a feature change that makes the chart again, and the tooltip of the old chart goes', () => {
  const data = rows(() => 0.5);
  const node = (withZoom: boolean) =>
    h(ScatterChart<Row[]>, {
      data,
      width: 200,
      height: 100,
      ...look,
      zoom: withZoom,
      tooltip: false,
      children: marked,
    });
  const r = mount(node(false));
  const [canvas, marker] = [canvasOf(r.el), r.el.querySelector('b')!];
  point(r.el, 103, 52);
  expect(spot(r.el, 'i')).not.toBeNull();
  r.rerender(node(true));
  expect(canvasOf(r.el)).not.toBe(canvas);
  expect(r.el.querySelector('b')).toBe(marker);
  expect(marker.isConnected).toBe(true);
  expect(spot(r.el, 'i')).toBeNull();
});

const naming = (data: Row[]) => (layout: Layout, hover: Hover | null) =>
  h('i', null, `${layout.width} ${hover?.hit ? data[hover.hit.row!]!.x : 'none'}`);

test('children that index the app rows by the hovered row never meet rows or a frame the chart has not taken', () => {
  const few = [{ x: 0, a: 0.5 }];
  const many = rows(() => 0.5);
  const scatter = (data: Row[]) =>
    h(ScatterChart<Row[]>, { data, width: 200, height: 100, ...look, children: naming(data) });
  const plain = (data: Row[]) =>
    h(Plot, {
      ...plotted,
      marks: [dots({ x: data.map(d => d.x), y: data.map(d => d.a), r: data.map(() => 4), color: '#ff0000' })],
      children: naming(data),
    });
  const pressed = (data: Row[]) =>
    h(ScatterChart<Row[]>, {
      data,
      width: 200,
      height: 100,
      ...look,
      children: (l, hover) =>
        h('b', { style: { position: 'absolute', pointerEvents: 'auto' } }, naming(data)(l, hover)),
    });
  for (const node of [scatter, plain, pressed]) {
    const r = mount(node(many));
    point(r.el, 198, 50);
    expect(r.el.querySelector('i')!.textContent).toBe('200 10');
    const press = (type: string) =>
      act(
        () =>
          void r.el.querySelector('b')!.dispatchEvent(new PointerEvent(type, { bubbles: true, buttons: 1 })),
      );
    if (node === pressed) press('pointerdown');
    r.rerender(node(few));
    expect(r.el.querySelector('i')!.textContent).toBe('200 none');
    if (node === pressed) continue;
    r.rerender(node(many));
    expect(r.el.querySelector('i')!.textContent).toBe('200 10');
  }

  const pie = mount(
    h(Plot, {
      width: 200,
      height: 100,
      marks: [arcs({ values: [1, 2], colors: ['#ff0000', '#0000ff'] })],
      frame: 'polar',
      children: (l: Layout) => h('i', null, String('xPx' in l)),
    }),
  );
  pie.rerender(h(Plot, { ...plotted, marks: dot(), children: marked }));
  near(spot(pie.el, 'b'), [100, 50]);
});

test('while an update fails the overlay stays with the chart still drawn', () => {
  const onError = vi.fn();
  const node = (data: Row[]) =>
    h(ScatterChart<Row[]>, { data, width: 200, height: 100, ...look, onError, children: naming(data) });
  const r = mount(node(rows(() => 0.5)));
  point(r.el, 198, 50);
  for (let n = 0; n < 2; n++) {
    r.rerender(node(unguessable()));
    expect(onError).toHaveBeenCalledOnce();
    expect(r.el.querySelector('i')!.textContent).toBe('200 10');
  }
  r.rerender(node([{ x: 0, a: 0.5 }]));
  expect(r.el.querySelector('i')!.textContent).toBe('200 none');
});

test('a new children function is called once for each render of the app, and a hover calls it once', () => {
  const children = vi.fn(() => null);
  const props = { ...plotted, marks: dot() };
  const r = mount(h(Plot, { ...props, children }));
  children.mockClear();
  point(r.el, 103, 52);
  expect(children).toHaveBeenCalledOnce();
  const next = vi.fn(() => null);
  r.rerender(h(Plot, { ...props, children: next }));
  expect([children.mock.calls.length, next.mock.calls.length]).toEqual([1, 1]);
});

test('the server renders the host alone with children, it hydrates, and StrictMode shows one overlay', () => {
  const node = h(Plot, { ...plotted, marks: dot(), children: marked });
  const html = '<div style="width:200px;height:100px"></div>';
  const errors = vi.spyOn(console, 'error');
  onTestFinished(() => errors.mockRestore());
  expect(renderToString(node)).toBe(html);
  const container = host();
  container.innerHTML = html;
  let root!: Root;
  act(() => void (root = hydrateRoot(container, node)));
  mounted.push(() => act(() => root.unmount()));
  near(spot(container, 'b'), [100, 50]);

  const strict = mount(h(StrictMode, null, node));
  expect(strict.el.querySelectorAll('b')).toHaveLength(1);
  near(spot(strict.el, 'b'), [100, 50]);
  point(strict.el, 103, 52);
  near(spot(strict.el, 'i'), [100, 50]);
  strict.unmount();
  expect(serverErrors(errors)).toEqual([]);
});

test('children given while the chart has no room or failed to mount show once it draws', async () => {
  const hidden = host();
  hidden.style.display = 'none';
  const r = mount(h(Plot, { marks: dot(), ...axes, margin: ZERO, children: marked }), hidden);
  expect(spot(r.el, 'b')).toBeNull();
  hidden.style.display = '';
  await settle();
  expect(spot(r.el, 'b')![1]).toBeGreaterThan(0);

  const props = { width: 200, height: 100, ...look, onError: () => {}, children: marked };
  const failed = mount(h(LineChart<Row[]>, { ...props, data: unguessable() }));
  expect(spot(failed.el, 'b')).toBeNull();
  failed.rerender(h(LineChart<Row[]>, { ...props, data: rows(() => 0.5) }));
  near(spot(failed.el, 'b'), [100, 50]);
});

test('without a 2D context a hidden chart with a numeric size waits for its parent to show', async () => {
  const spy = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  onTestFinished(() => spy.mockRestore());
  const hidden = host();
  hidden.style.display = 'none';
  const onLayout = vi.fn();
  const data = [{ name: 'a', visits: 1 }];
  const r = mount(
    h(BarChart<typeof data>, { data, x: 'name', y: 'visits', width: 400, height: 200, onLayout }),
    hidden,
  );
  await settle();
  expect(onLayout).not.toHaveBeenCalled();
  hidden.style.display = '';
  await settle();
  expect(onLayout.mock.lastCall![0]).toMatchObject({ width: 400, height: 200 });
  expect(canvasOf(r.el).style.width).toBe('400px');
});

test('children for another frame, given as the chart loses its room, wait for the layout of that frame', async () => {
  const round = {
    marks: [arcs({ values: [1, 2], colors: ['#ff0000', '#0000ff'] })],
    frame: 'polar' as const,
    children: (l: Layout) => h('i', null, l.frame),
  };
  // Failing on a layout it was not written for, at any call.
  const strict = (l: Layout) => {
    expect(l.frame).toBe('axes');
    return marked(l, null);
  };
  const flat = { frame: 'axes' as const, marks: dot(), ...axes, margin: ZERO, children: strict };
  const size = { width: 200, height: 100 };
  const gone = { ...size, style: { display: 'none' } };
  const r = mount(h(Plot, { ...size, ...round }));
  expect(r.el.querySelector('i')!.textContent).toBe('polar');
  r.rerender(h(Plot, { ...gone, ...flat }));
  expect(r.el.querySelector('b')).toBeNull();
  await settle();
  expect(r.el.querySelector('b')).toBeNull();
  r.rerender(h(Plot, { ...gone, ...flat, children: l => (strict(l), h('s', null, l.width)) }));
  expect(r.el.querySelector('s')).toBeNull();
  // Shown by a resize alone, with no render to bring the children.
  r.el.style.display = '';
  await settle();
  expect(r.el.querySelector('s')!.textContent).toBe('200');
  expect(r.el.querySelector('i')).toBeNull();

  const again = mount(h(Plot, { ...size, ...round }));
  again.rerender(h(Plot, { ...gone, ...flat }));
  await settle();
  again.rerender(h(Plot, { ...size, ...flat }));
  await settle();
  near(spot(again.el, 'b'), [100, 50]);
});

test('children taken away while the chart has no room stay away when it draws', async () => {
  const marks = dot();
  const own = { ...plotted, marks, onLayout: () => {} };
  const gone = { style: { display: 'none' } };
  const r = mount(h(Plot, { ...own, children: marked }));
  r.rerender(h(Plot, { ...own, ...gone, children: marked }));
  await settle();
  r.rerender(h(Plot, { ...own, ...gone }));
  r.rerender(h(Plot, own));
  await settle();
  expect(spot(r.el, 'b')).toBeNull();
});

test('no loop: inline children, listeners that set state, data and axis conversions rebuilt in every render', () => {
  let [renders, draws] = [0, 0];
  function App() {
    const [, setLayout] = useState<Layout>();
    const [, setHover] = useState<Hover | null>(null);
    renders++;
    return h(Plot, {
      ...plotted,
      marks: dot(),
      onLayout: l => setLayout(l),
      onHover: v => setHover(v),
      children: (layout, at) => (draws++, marked(layout, at)),
    });
  }
  const r = mount(h(App));
  const settled = renders;
  point(r.el, 103, 52);
  near(spot(r.el, 'i'), [100, 50]);
  expect(renders - settled).toBeLessThanOrEqual(2);
  expect(draws).toBeLessThan(12);

  draws = 0;
  const inline = () =>
    h(Plot, {
      ...plotted,
      marks: dot(),
      x: { ...span(10), to: v => v, from: v => v },
      children: (layout, at) => (draws++, marked(layout, at)),
    });
  const own = mount(inline());
  const before = draws;
  own.rerender(inline());
  near(spot(own.el, 'b'), [100, 50]);
  expect(draws - before).toBeLessThanOrEqual(2);
});

const counting = () => {
  const n = { made: 0, paints: 0, gone: 0 };
  const use: Feature[] = [
    chart => {
      n.made++;
      chart.onPaint(draw => (n.paints++, draw()));
      return { destroy: () => void n.gone++ };
    },
  ];
  return { n, use };
};
function suspending() {
  let done = false;
  let resolve!: () => void;
  const promise = new Promise<void>(r => (resolve = r)).then(() => void (done = true));
  const Wait = () => {
    if (!done) throw promise;
    return null;
  };
  return { Wait, promise, resolve: () => act(async () => (resolve(), promise)) };
}
const logged = () => {
  const errors = vi.spyOn(console, 'error');
  const warnings = vi.spyOn(console, 'warn');
  onTestFinished(() => {
    errors.mockRestore();
    warnings.mockRestore();
  });
  return () => [...errors.mock.calls, ...warnings.mock.calls];
};
const unsized = { width: 200, margin: ZERO, ...axes, marks: dot() };
const waiting = h('p', null, 'waiting');
const beside = (use: Feature[], Wait: () => null) => (wait: boolean) =>
  h(Suspense, { fallback: waiting }, h(Plot, { ...unsized, use }), wait && h(Wait));
const sizeOf = (el: HTMLElement) => [...heightOf(el), el.clientWidth, canvasOf(el).style.width];

test('a sibling that suspends hides the chart, which React 18.3 and 19 both destroy while hidden: no paints, no fallback writes', async () => {
  const messages = logged();
  const { n, use } = counting();
  const { Wait } = suspending();
  const app = beside(use, Wait);
  const r = mount(app(false));
  await settle();
  const el = r.el;
  expect(n.paints).toBeGreaterThan(0);
  r.rerender(app(true));
  expect([r.el, el.style.display, r.container.querySelector('p')?.textContent]).toEqual([
    el,
    'none',
    'waiting',
  ]);
  const writes: MutationRecord[] = [];
  const watch = new MutationObserver(records => writes.push(...records));
  watch.observe(el, { attributes: true });
  watch.observe(document.head, { childList: true });
  const paints = n.paints;
  for (let i = 0; i < 3; i++) await settle();
  writes.push(...watch.takeRecords());
  watch.disconnect();
  expect([n.made, n.gone, n.paints - paints, writes.length, messages()]).toEqual([1, 1, 0, 0, []]);
});

test('the sibling resolving shows the same host at its size, with exactly one destroy and one creation on React 18.3 and 19', async () => {
  const messages = logged();
  const { n, use } = counting();
  const { Wait, resolve } = suspending();
  const app = beside(use, Wait);
  const r = mount(app(false));
  await settle();
  const el = r.el;
  const size = sizeOf(el);
  r.rerender(app(true));
  await resolve();
  await settle();
  expect([r.el, el.style.display, r.container.querySelector('p')]).toEqual([el, '', null]);
  expect(sizeOf(el)).toEqual(size);
  expect(el.querySelectorAll('canvas')).toHaveLength(1);
  expect([n.made, n.gone, messages()]).toEqual([2, 1, []]);
});

test('a boundary unmounted while suspended destroys the chart once and leaves no observer or listener', async () => {
  const observe = vi.spyOn(ResizeObserver.prototype, 'observe');
  const disconnect = vi.spyOn(ResizeObserver.prototype, 'disconnect');
  const add = vi.spyOn(MediaQueryList.prototype, 'addEventListener');
  const remove = vi.spyOn(MediaQueryList.prototype, 'removeEventListener');
  onTestFinished(() => [observe, disconnect, add, remove].forEach(s => s.mockRestore()));
  const messages = logged();
  const { n, use } = counting();
  const { Wait } = suspending();
  const app = beside(use, Wait);
  const r = render(app(false));
  await settle();
  r.rerender(app(true));
  r.unmount();
  expect(observe.mock.contexts.length).toBeGreaterThan(0);
  expect(observe.mock.contexts.every(o => disconnect.mock.contexts.includes(o))).toBe(true);
  const calls = (s: typeof add) => s.mock.calls.map(([type, f], i) => [s.mock.contexts[i], type, f]);
  const [added, removed] = [calls(add), calls(remove)];
  expect(added.length).toBeGreaterThan(0);
  expect(removed).toHaveLength(added.length);
  expect(added.every(a => removed.some(b => a.every((v, i) => v === b[i])))).toBe(true);
  expect([n.made, n.gone, r.container.innerHTML, messages()]).toEqual([1, 1, '', []]);
});

test('a chart whose own component comes through lazy() mounts once when it resolves', async () => {
  const messages = logged();
  const { n, use } = counting();
  const { promise, resolve } = suspending();
  const Lazy = lazy(() =>
    promise.then(() => ({ default: Plot as FunctionComponent<Record<string, unknown>> })),
  );
  const r = mount(h(Suspense, { fallback: waiting }, h(Lazy, { ...unsized, use })));
  expect([r.container.textContent, n.made]).toEqual(['waiting', 0]);
  await resolve();
  await settle();
  expect([r.container.querySelector('p'), r.el.querySelectorAll('canvas').length]).toEqual([null, 1]);
  expect([n.made, n.gone, messages()]).toEqual([1, 0, []]);
  expect(n.paints).toBeGreaterThan(0);
});

const ref = () => createRef<ChartRef>();
const two = [
  { x: 0, a: 0.2, b: 0.8 },
  { x: 10, a: 0.2, b: 0.8 },
];
const swatchAt = (el: HTMLElement, png: Awaited<ReturnType<typeof decode>>) => {
  const swatch = [...el.querySelectorAll('span')].find(s => s.style.backgroundColor)!;
  const [o, r] = [el.firstElementChild!.getBoundingClientRect(), swatch.getBoundingClientRect()];
  return png.at(r.left - o.left + r.width / 2, r.top - o.top + r.height / 2);
};

test('a ref on LineChart and on Plot gives an object toBlob exports a PNG of the chart from', async () => {
  const line = ref();
  mount(
    h(LineChart<Row[]>, {
      ref: line,
      data: rows(() => 0.5),
      x: 'x',
      y: 'a',
      width: 100,
      height: 100,
      ...look,
    }),
  );
  expect(red((await decode(await toBlob(line.current, { scale: 1 }))).at(50, 50))).toBe(true);
  const plotted = ref();
  mount(
    h(Plot, {
      ref: plotted,
      width: 100,
      height: 100,
      margin: ZERO,
      marks: [dots({ x: [0], y: [0], r: [50], color: '#0000ff' })],
    }),
  );
  expect((await decode(await toBlob(plotted.current, { scale: 1 }))).at(50, 50)).toEqual([0, 0, 255, 255]);
});

test('a Plot given a new key gives a new ref, and the object of the old one rejects', async () => {
  const at = ref();
  const view = (key: number) => h(Plot, { key, ref: at, width: 100, height: 100, marks: [] });
  const r = mount(view(1));
  const first = at.current!;
  r.rerender(view(2));
  expect(at.current).not.toBe(first);
  await expect(toBlob(at.current, { scale: 1 })).resolves.toBeInstanceOf(Blob);
  await expect(toBlob(first)).rejects.toThrow(/^toBlob: no chart is mounted$/);
});

test("an easy chart's ref stays one object across a data update and a legend toggle, and exports the chart rebuilt", async () => {
  const at = ref();
  const view = (data: typeof two, legend: boolean) =>
    h(LineChart<typeof two>, {
      ref: at,
      data,
      x: 'x',
      y: ['a', 'b'],
      width: 300,
      height: 200,
      colors: ['#ff0000', '#0000ff'],
      legend,
      animate: false,
    });
  const r = mount(view(two, false));
  const first = at.current;
  r.rerender(view([...two], false));
  expect(at.current).toBe(first);
  const before = toBlob(at.current, { scale: 1 });
  r.rerender(view(two, true));
  expect(at.current).toBe(first);
  const png = await decode(await toBlob(at.current, { scale: 1 }));
  expect(swatchAt(r.el, png)).toEqual([255, 0, 0, 255]);
  expect(swatchAt(r.el, await decode(await before))).not.toEqual([255, 0, 0, 255]);
});

test('a callback ref that exports the moment it gets the object exports the committed props, at mount and as a new callback on update', async () => {
  let made: Promise<Blob> | undefined;
  const view = (color: string) =>
    h(LineChart<Row[]>, {
      ref: (at: ChartRef | null) => {
        if (at) made = toBlob(at, { scale: 1 });
      },
      data: rows(() => 0.5),
      x: 'x',
      y: 'a',
      width: 100,
      height: 100,
      ...look,
      colors: [color],
    });
  const r = mount(view('#ff0000'));
  expect(red((await decode(await made!)).at(50, 50))).toBe(true);
  r.rerender(view('#0000ff'));
  const [R, G, B] = (await decode(await made!)).at(50, 50);
  expect([R! < 120, G! < 120, B! > 200]).toEqual([true, true, true]);
});

test('the ref holds one symbol and refresh, and its function returns the host element, nothing with destroy', () => {
  const at = ref();
  const r = mount(
    h(LineChart<Row[]>, { ref: at, data: rows(() => 0.5), x: 'x', y: 'a', width: 100, height: 100 }),
  );
  const object = at.current!;
  expect(Object.keys(object)).toEqual(['refresh']);
  const symbols = Object.getOwnPropertySymbols(object);
  expect(symbols).toEqual([Symbol.for('swiftplot.chart')]);
  const found = (object as unknown as Record<symbol, () => unknown>)[symbols[0]!]!();
  expect(found).toBe(r.el);
  expect(found).not.toHaveProperty('destroy');
});

test("ref.refresh() on a LineChart and on a Plot reads an ancestor's variables again, and does nothing once unmounted", () => {
  for (const [C, props] of [
    [LineChart<Row[]>, { data: rows(() => 0.5), x: 'x', y: 'a' }],
    [Plot, { marks: [] }],
  ] as const) {
    const outer = document.body.appendChild(document.createElement('div'));
    onTestFinished(() => outer.remove());
    const at = ref();
    const r = mount(
      h(C as typeof Plot, { ref: at, width: 100, height: 100, ...props } as never),
      outer.appendChild(document.createElement('div')),
    );
    outer.style.setProperty('--swiftplot-surface', '#fedcba');
    expect(themeIn(r.el)).toBe(light);
    at.current!.refresh();
    expect(themeIn(r.el)).toEqual({ ...light, surface: '#fedcba' });
    const kept = at.current!;
    r.unmount();
    expect(() => kept.refresh()).not.toThrow();
  }
});

test("whenSettled of an easy chart's ref waits on the chart a legend toggle rebuilds meanwhile, and rejects with none mounted", async () => {
  const at = ref();
  await expect(whenSettled(at.current)).rejects.toThrow(/^whenSettled: no chart is mounted$/);
  const view = (legend: boolean) =>
    h(LineChart<typeof two>, {
      ref: at,
      data: two,
      x: 'x',
      y: ['a', 'b'],
      width: 300,
      height: 200,
      colors: ['#ff0000', '#0000ff'],
      legend,
    });
  const r = mount(view(false));
  const picture = () => {
    const canvas = r.el.querySelector('canvas')!;
    return canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data.join();
  };
  const waiting = whenSettled(at.current);
  r.rerender(view(true));
  const entering = picture();
  await waiting;
  const settled = picture();
  expect(settled).not.toBe(entering);
  await new Promise(done => setTimeout(done, 400));
  expect(picture()).toBe(settled);
  const kept = at.current;
  r.unmount();
  await expect(whenSettled(kept)).rejects.toThrow(/^whenSettled: no chart is mounted$/);
});

test('with no chart mounted toBlob rejects by name: before mount, after unmount, and for an object kept past unmount', async () => {
  const at = ref();
  await expect(toBlob(at.current)).rejects.toThrow(/^toBlob: no chart is mounted$/);
  const r = render(
    h(LineChart<Row[]>, { ref: at, data: rows(() => 0.5), x: 'x', y: 'a', width: 100, height: 100 }),
  );
  const kept = at.current;
  r.unmount();
  expect(at.current).toBeNull();
  await expect(toBlob(at.current)).rejects.toThrow(/^toBlob: no chart is mounted$/);
  await expect(toBlob(kept)).rejects.toThrow(/^toBlob: no chart is mounted$/);
  expect(() =>
    renderToString(h(LineChart<Row[]>, { ref: at, data: rows(() => 0.5), x: 'x', y: 'a' })),
  ).not.toThrow();
});

test('a first mount that fails into onError leaves a ref that rejects as not mounted; props that work then export', async () => {
  const at = ref();
  const onError = vi.fn();
  const view = (y: string) =>
    h(LineChart<Row[]>, {
      ref: at,
      data: rows(() => 0.5),
      x: 'x',
      y: y as 'a',
      width: 100,
      height: 100,
      onError,
      ...look,
    });
  const r = mount(view('nope'));
  expect(onError).toHaveBeenCalledOnce();
  const first = at.current;
  await expect(toBlob(first)).rejects.toThrow(/^toBlob: no chart is mounted$/);
  r.rerender(view('a'));
  expect(at.current).toBe(first);
  expect(red((await decode(await toBlob(first, { scale: 1 }))).at(50, 50))).toBe(true);
});

test('children of a pie receive the centre and radius of its circle, and a Plot with axes none', () => {
  const circle = (l: Layout) => h('i', null, [l.cx, l.cy, l.r].join(' '));
  const size = { width: 200, height: 101, legend: false, animate: false } as const;
  const pie = mount(h(PieChart<number[]>, { ...size, data: [1, 2], children: circle }));
  expect(pie.el.querySelector('i')!.textContent).toBe('100 50.5 42.5');
  pie.rerender(h(PieChart<number[]>, { ...size, data: [1, 2], margin: { left: 30 }, children: circle }));
  expect(pie.el.querySelector('i')!.textContent).toBe('111 50.5 42.5');
  const flat = mount(h(Plot, { ...plotted, marks: dot(), children: circle }));
  expect(flat.el.querySelector('i')!.textContent).toBe('  ');
});
