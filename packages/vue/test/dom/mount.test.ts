import { expect, test, vi } from 'vitest';
import { line } from 'swiftplot';
import { h, nextTick, ref } from 'vue';

import { errors } from '../../../core/test/dom/errors.js';
import { BarChart, Plot } from '../../src/index.js';
import { render } from '../helpers.js';

type Fruit = { name: string; visits: number };
const fruit = (): Fruit[] => [
  { name: 'apples', visits: 3 },
  { name: 'pears', visits: 1 },
];

test('a chart given a numeric width and height shows its data and reports that size', () => {
  const seen = errors();
  const onLayout = vi.fn();
  const r = render(() =>
    h(BarChart<Fruit[]>, { data: fruit(), x: 'name', y: 'visits', width: 300, height: 200, onLayout }),
  );
  expect(r.el.textContent).toContain('apples');
  expect(onLayout).toHaveBeenCalled();
  expect(onLayout.mock.lastCall![0]).toMatchObject({ width: 300, height: 200 });
  r.unmount();
  expect(seen).toEqual([]);
});

test('a chart mounted into a detached container without a height mounts', () => {
  const seen = errors();
  const r = render(
    () => h(BarChart<Fruit[]>, { data: fruit(), x: 'name', y: 'visits' }),
    document.createElement('div'),
  );
  expect(r.el.textContent).toContain('apples');
  r.unmount();
  expect(seen).toEqual([]);
});

test('with CanvasRenderingContext2D but no context from getContext the chart still takes its numeric size', () => {
  const seen = errors();
  vi.stubGlobal('CanvasRenderingContext2D', class {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const onLayout = vi.fn();
  const r = render(() =>
    h(BarChart<Fruit[]>, { data: fruit(), x: 'name', y: 'visits', width: 300, height: 200, onLayout }),
  );
  expect(r.el.textContent).toContain('apples');
  expect(onLayout.mock.lastCall![0]).toMatchObject({ width: 300, height: 200 });
  r.unmount();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  expect(seen).toEqual([]);
});

const kept = fruit();
const marks = [line({ x: [0, 1], y: [0, 1], color: 'red' })];
test.each([
  ['a BarChart', (size: object) => h(BarChart<Fruit[]>, { data: kept, x: 'name', y: 'visits', ...size })],
  ['a Plot', (size: object) => h(Plot, { marks, ...size })],
] as const)('%s rerendered with only its width or its height changed takes the new size', async (_, make) => {
  const seen = errors();
  const onLayout = vi.fn();
  const size = ref({ width: 300, height: 200 });
  const r = render(() => make({ ...size.value, onLayout }));
  size.value = { width: 400, height: 200 };
  await nextTick();
  expect(onLayout.mock.lastCall![0]).toMatchObject({ width: 400, height: 200 });
  size.value = { width: 400, height: 250 };
  await nextTick();
  expect(onLayout.mock.lastCall![0]).toMatchObject({ width: 400, height: 250 });
  r.unmount();
  expect(seen).toEqual([]);
});

test('a resize rendered with data that fails resizes the chart that stays, and a rerender keeps that size', async () => {
  const seen = errors();
  const onLayout = vi.fn();
  const onError = vi.fn();
  const uneven = { name: ['apples', 'pears'], visits: [3] };
  const state = ref<{ width: number; data: object; step?: number }>({ width: 300, data: kept });
  const r = render(() =>
    h(BarChart, {
      data: state.value.data,
      x: 'name',
      y: 'visits',
      width: state.value.width,
      height: 200,
      onLayout,
      onError,
      'data-step': state.value.step,
    } as never),
  );
  state.value = { width: 400, data: uneven };
  await nextTick();
  expect(onError).toHaveBeenCalledOnce();
  expect(onLayout.mock.lastCall![0]).toMatchObject({ width: 400, height: 200 });
  const laidOut = onLayout.mock.calls.length;
  state.value = { width: 400, data: uneven, step: 2 };
  await nextTick();
  expect(onError).toHaveBeenCalledOnce();
  expect(onLayout).toHaveBeenCalledTimes(laidOut);
  expect(onLayout.mock.lastCall![0]).toMatchObject({ width: 400, height: 200 });
  expect(r.el.textContent).toContain('apples');
  r.unmount();
  expect(seen).toEqual([]);
});

test('a Plot given a11y and table writes the live region and the table', () => {
  const seen = errors();
  const tip = { mode: 'x', title: String, value: (y: number) => `=${y}` } as const;
  const props = {
    width: 300,
    height: 200,
    marks: [line({ label: 'a', x: [0, 1], y: [2, 3], color: 'red' })],
    a11y: tip,
    table: { tip, x: 'n' },
  };
  const r = render(() => h(Plot, props));
  r.el
    .querySelector('[role=group]')!
    .dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
  expect(r.el.querySelector('[aria-live]')!.textContent).toBe('0a: =2');
  r.el.querySelector<HTMLButtonElement>('button[aria-expanded]')!.click();
  const rows = [...r.el.querySelectorAll('tr')].map(t => [...t.children].map(c => c.textContent));
  expect(rows).toEqual([
    ['n', 'a'],
    ['0', '=2'],
    ['1', '=3'],
  ]);
  r.unmount();
  expect(seen).toEqual([]);
});
