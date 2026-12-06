import { lineChart } from 'swiftplot/charts';
import { define } from 'swiftplot/element';

define({ line: lineChart });

const weeks = [
  { week: 1, visits: 420, signups: 31 },
  { week: 2, visits: 465, signups: 38 },
  { week: 3, visits: 510, signups: 35 },
  { week: 4, visits: 488, signups: 42 },
  { week: 5, visits: 560, signups: 47 },
  { week: 6, visits: 602, signups: 51 },
  { week: 7, visits: 585, signups: 49 },
  { week: 8, visits: 640, signups: 58 },
];

/** @param {HTMLElement} el */
export function mount(el) {
  const plot = el.appendChild(document.createElement('swift-plot'));
  plot.style.cssText = 'display: block; height: 100%';
  plot.spec = { chart: 'line', props: { data: weeks, x: 'week', y: ['visits', 'signups'] } };
  return { destroy: () => plot.remove() };
}

const el = document.getElementById('chart');
export const chart = el ? mount(el) : undefined;
