import { expect, test } from 'vitest';

import { bare, line, plot, type Internals, type Options } from '../src/index.js';
import { host, pixel } from './helpers.js';

const RED = '#ff0000';
const frame = {
  width: 100,
  height: 100,
  margin: { top: 0, right: 0, bottom: 0, left: 0 },
  x: { domain: [0, 10], label: '' },
  y: { domain: [0, 1], label: '' },
} satisfies Partial<Options>;
const clear = { ...frame, x: bare([0, 10]), y: bare([0, 1]) };
/** Whether each CSS pixel column 0..99 carries ink, read a row inside the line's band where dashes leave gaps. */
const columns = (el: HTMLElement, y = 49) => Array.from({ length: 100 }, (_, x) => pixel(el, x, y)[3]! > 0);
const gap = (on: boolean[], from: number, to: number) => on.slice(from, to).some(v => !v);

const draw = (o: Partial<Parameters<typeof line>[0]>, more: Partial<Options> = {}) => {
  const el = host();
  plot(el, {
    ...clear,
    ...more,
    marks: [line({ x: [0, 5, 10], y: [0.5, 0.5, 0.5], color: RED, width: 2, ...o })],
  });
  return el;
};

test('a forward axis keeps the solid side solid and starts the dashes only past an interior dashFrom', () => {
  // dashFrom = 1/3 of the domain maps to CSS px 33.333..., not a whole pixel column.
  const el = draw({ dash: [4, 4], dashFrom: 10 / 3 });
  const on = columns(el);
  // Everything on the solid, low-x side up to the seam is inked.
  expect(on.slice(0, 32).every(Boolean)).toBe(true);
  // The high-x side is dashed, with both gaps and ink after the seam.
  expect(gap(on, 35, 99)).toBe(true);
  expect(on.slice(35, 99).some(Boolean)).toBe(true);
});

test('a reversed axis puts the solid, low-x side on the right and the dashes on the left, at the mapped seam', () => {
  const el = draw({ dash: [4, 4], dashFrom: 10 / 3 }, { x: bare([10, 0]) });
  const on = columns(el);
  // On a reversed axis x = 10/3 sits at CSS px 66.666...; the screen right of it (lower x) is solid.
  expect(on.slice(68, 99).every(Boolean)).toBe(true);
  // The screen left holds the dashed, higher-x values, gaps and all.
  expect(gap(on, 0, 65)).toBe(true);
  expect(on.slice(0, 65).some(Boolean)).toBe(true);
});

test.each([
  ['far above', 1e6, 'solid'],
  ['at the high-x edge', 10, 'solid'],
  ['far below', -1e6, 'dashed'],
  ['at the low-x edge', 0, 'dashed'],
] as const)('%s, on a forward axis, draws the whole line %s', (_, dashFrom, style) => {
  const on = columns(draw({ dash: [4, 4], dashFrom }));
  const solid = style === 'solid';
  expect(on.every(Boolean)).toBe(solid);
  if (!solid) expect(gap(on, 0, 99)).toBe(true);
});

test('a dashFrom outside the window draws one style across both axes, solid above and dashed below', () => {
  for (const domain of [
    [0, 10],
    [10, 0],
  ] satisfies [number, number][]) {
    const solidOn = columns(draw({ dash: [4, 4], dashFrom: 1e6 }, { x: bare(domain) }));
    const dashedOn = columns(draw({ dash: [4, 4], dashFrom: -1e6 }, { x: bare(domain) }));
    // Both ends of the line survive the edge clip, in one style on either axis direction.
    expect(solidOn[2]).toBe(true);
    expect(solidOn[97]).toBe(true);
    expect(solidOn.every(Boolean)).toBe(true);
    expect(dashedOn[2]).toBe(true);
    expect(dashedOn[97]).toBe(true);
    expect(gap(dashedOn, 0, 99)).toBe(true);
  }
});

test('a redraw after zooming places the seam exactly where a chart drawn on the zoomed view does', () => {
  const mark = (): Parameters<typeof line>[0] => ({
    x: [0, 5, 10],
    y: [0.5, 0.5, 0.5],
    color: RED,
    width: 2,
    dash: [4, 4],
    dashFrom: 7.5,
  });
  // A chart made directly on the zoomed window: dashFrom 7.5 is the middle of [5, 10], at CSS px 50.
  const direct = draw(mark(), { view: { x: [5, 10] } });
  // The same chart made on the full window and then zoomed by an update.
  const el = host();
  let internals!: Internals;
  const chart = plot(el, {
    ...clear,
    marks: [line(mark())],
    use: [c => ((internals = c), { destroy() {} })],
  });
  chart.update({ view: { x: [5, 10] } });
  expect(internals.xPx(7.5)).toBeCloseTo(50, 6);
  expect(columns(el)).toEqual(columns(direct));
  expect(columns(el).slice(0, 49).every(Boolean)).toBe(true);
  expect(gap(columns(el), 51, 99)).toBe(true);
  chart.destroy();
});

test('the seam follows ox, kx and dpr, so at dpr 2 it lands on twice the CSS-pixel position, unrounded', () => {
  const was = devicePixelRatio;
  try {
    // A third of the domain maps to 33.333... CSS px, 66.666... device px at dpr 2: never a whole device column.
    Object.defineProperty(window, 'devicePixelRatio', { value: 2, configurable: true });
    const el = draw({ dash: [4, 4], dashFrom: 10 / 3 });
    const canvas = el.querySelector('canvas')!;
    expect(canvas.width).toBe(200);
    // Read a CSS row inside the width-2 band; sampling each device column halves the CSS x each time.
    const on = Array.from({ length: 200 }, (_, x) => pixel(el, x / 2, 49.5)[3]! > 0);
    // The seam is 33.333... CSS px, i.e. 66.666... device px: solid up to it, dashes only past it.
    expect(on.slice(0, 65).every(Boolean)).toBe(true);
    expect(on.slice(70, 198).some(v => !v)).toBe(true);
    expect(on.slice(70, 198).some(Boolean)).toBe(true);
  } finally {
    Object.defineProperty(window, 'devicePixelRatio', { value: was, configurable: true });
  }
});
