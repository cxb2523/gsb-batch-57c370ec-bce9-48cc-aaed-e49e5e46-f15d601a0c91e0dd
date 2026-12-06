import { clamp } from '../chart.js';
import type { Internals, Span } from '../types.js';

export const SLOP_PX = 4;

export const unselect = (e: Event) => e.preventDefault();

/** Clears `drag.active` after the click the browser sends for this release, which a drag must not count as one. */
export const settle = (chart: Internals) =>
  chart.win.setTimeout(() => {
    chart.drag.active = false;
    chart.sync();
  }, 0);

/** Where a point of the page is on the chart in CSS pixels, and whether it is inside the plot rectangle. */
export function position(chart: Internals, clientX: number, clientY: number) {
  const { width, height } = chart.size();
  const m = chart.margin();
  const box = chart.root.getBoundingClientRect();
  const px = ((clientX - box.left) * width) / box.width;
  const py = ((clientY - box.top) * height) / box.height;
  const [w, h] = [width - m.left - m.right, height - m.top - m.bottom];
  const inside = px >= m.left && px <= m.left + w && py >= m.top && py <= m.top + h;
  return { px, py, inside, w, h, at: { x: (px - m.left) / w, y: 1 - (py - m.top) / h } };
}

/**
 * The presses on each overlay's children by pointer id, false once released with the click still to come, and what
 * the live chart does when they change: by overlay, which a chart made again takes over.
 */
export const presses = new WeakMap<HTMLElement, { held: Map<number, boolean>; changed(): void }>();

/** Whether this is the release of a press on an overlay child by a pointer that goes on hovering. */
export const released = ({ overlay }: Internals, e: PointerEvent) =>
  e.pointerType !== 'touch' && !!overlay && presses.get(overlay)?.held.get(e.pointerId) === false;

/**
 * Whether a click or a double click on the root ends a press that began on an overlay child and was released off it: the
 * browser sends it to the common ancestor of the two ends.
 */
export const strayed = ({ overlay }: Internals, e: MouseEvent) => {
  const held = overlay && presses.get(overlay)?.held;
  // Some browsers send a click as a MouseEvent, which does not name its pointer, and so are double clicks.
  const id = (e as Partial<PointerEvent>).pointerId;
  return !!held && (id === undefined ? held.size > 0 : held.has(id));
};

/** Whether a hover is the chart's own: on it or on the app's DOM over it, and not on a control such as a legend's. */
export const owns = (chart: Internals, target: EventTarget | null) =>
  target === chart.root || !!chart.overlay?.contains(target as Node | null);

/** Where a pointer event is in CSS pixels, and whether it is on the plot of a chart with axes itself, and not on the app's DOM over it. */
export function locate(chart: Internals, e: MouseEvent) {
  const { inside, ...where } = position(chart, e.clientX, e.clientY);
  return { ...where, over: inside && chart.frame() === 'axes' && e.target === chart.root };
}

export const widthOf = (chart: Internals, s: Span) => Math.abs(chart.real('x', s[1]) - chart.real('x', s[0]));

/** The width in axis units of the x span s once the chart fits it inside its domain: a span pushed off a log edge narrows or widens. */
export const fittedWidth = (chart: Internals, s: Span) => {
  const { x } = chart.domain();
  return widthOf(chart, clamp(s, x) ?? x);
};

/** The narrowest x span, in axis units, that zoom() lets a gesture reach on a chart; a brush's zoom keeps to it too. */
export const narrowest = new WeakMap<Internals, number>();

/** Where between lo and hi the increasing f reaches target, trying `guess` first: it is exact on a linear axis. */
export const reach = (f: (t: number) => number, target: number, lo: number, hi: number, guess: number) => {
  if (Math.abs(f(guess) - target) <= target * 1e-9) return guess;
  for (let i = 0; i < 60; i++) {
    const m = (lo + hi) / 2;
    if (f(m) < target) lo = m;
    else hi = m;
  }
  return (lo + hi) / 2;
};

/**
 * A zoom factor for the x span s about the value a, at the share `at` of the span, held so the span in axis units goes no
 * further past `min` or `max` than it already is: a pinch that moves to where a log axis is wider or narrower can need
 * a factor on the other side of 1.
 */
export const limited = (
  chart: Internals,
  s: Span,
  k: number,
  min = 0,
  max = Infinity,
  at = 0.5,
  a = s[0] + at * (s[1] - s[0]),
) => {
  const d = s[1] - s[0];
  const moved = a !== s[0] + at * d;
  if (!min && max === Infinity) return k;
  if (!moved && (k > 1 ? max === Infinity : !min)) return k;
  const w = widthOf(chart, s);
  if (!w) return k;
  const f = (t: number) => fittedWidth(chart, [a - at * d * t, a + (1 - at) * d * t]);
  const [low, high, now] = [Math.min(min, w), Math.max(max, w), f(k)];
  if (now >= low && now <= high) return k;
  const target = now > high ? high : low;
  const { x } = chart.domain();
  let [lo, hi] = [Math.min(k, 1), Math.max(Math.min(k, Math.abs((x[1] - x[0]) / d)), 1)];
  for (let i = 0; i < 60 && f(lo) > target; i++) lo /= 2;
  for (let i = 0; i < 60 && f(hi) < target; i++) hi *= 2;
  return reach(f, target, lo, hi, target / w);
};
