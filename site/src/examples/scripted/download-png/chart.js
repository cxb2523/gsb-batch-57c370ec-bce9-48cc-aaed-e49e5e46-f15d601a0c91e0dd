import { toBlob } from 'swiftplot';
import { lineChart } from 'swiftplot/charts';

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

/** @param {Blob} blob */
function save(blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'weeks.png';
  a.click();
  URL.revokeObjectURL(a.href);
}

/** @param {HTMLElement} el */
export function mount(el) {
  const box = el.appendChild(document.createElement('div'));
  const button = box.appendChild(document.createElement('button'));
  const host = box.appendChild(document.createElement('div'));
  box.style.cssText = 'display: flex; flex-direction: column; height: 100%';
  button.style.cssText = 'align-self: start; margin: 0 0 8px';
  host.style.cssText = 'flex: 1; min-height: 0';
  button.textContent = 'Download PNG';

  const chart = lineChart(host, { data: weeks, x: 'week', y: ['visits', 'signups'] });
  button.onclick = async () => {
    await document.fonts.ready;
    save(await toBlob(chart, { scale: 2 }));
  };
  return {
    destroy() {
      chart.destroy();
      box.remove();
    },
  };
}

const el = document.getElementById('chart');
export const chart = el ? mount(el) : undefined;
