import { lineChart } from 'swiftplot/charts';

const months = [
  { month: 0, treated: 1, control: 1, treatedAtRisk: 120, controlAtRisk: 118 },
  { month: 2, treated: 0.97, control: 0.93, treatedAtRisk: 115, controlAtRisk: 108 },
  { month: 4, treated: 0.93, control: 0.86, treatedAtRisk: 108, controlAtRisk: 97 },
  { month: 6, treated: 0.9, control: 0.78, treatedAtRisk: 101, controlAtRisk: 86 },
  { month: 8, treated: 0.86, control: 0.71, treatedAtRisk: 94, controlAtRisk: 76 },
  { month: 10, treated: 0.83, control: 0.65, treatedAtRisk: 88, controlAtRisk: 67 },
  { month: 12, treated: 0.79, control: 0.58, treatedAtRisk: 80, controlAtRisk: 57 },
  { month: 14, treated: 0.76, control: 0.53, treatedAtRisk: 73, controlAtRisk: 50 },
  { month: 16, treated: 0.74, control: 0.49, treatedAtRisk: 66, controlAtRisk: 43 },
  { month: 18, treated: 0.71, control: 0.44, treatedAtRisk: 58, controlAtRisk: 36 },
  { month: 20, treated: 0.69, control: 0.41, treatedAtRisk: 50, controlAtRisk: 30 },
  { month: 22, treated: 0.67, control: 0.38, treatedAtRisk: 43, controlAtRisk: 24 },
  { month: 24, treated: 0.66, control: 0.36, treatedAtRisk: 37, controlAtRisk: 19 },
];

/** @param {import('swiftplot').Hover['hit'] | undefined} hit */
function describe(hit) {
  const row = hit?.source === undefined ? undefined : months[hit.source];
  if (!row) return 'Point at a step of either line.';
  const treated = hit?.mark.label === 'Treated';
  const survival = treated ? row.treated : row.control;
  const atRisk = treated ? row.treatedAtRisk : row.controlAtRisk;
  return `${hit?.mark.label}, month ${row.month}: ${Math.round(survival * 100)}% event-free, ${atRisk} at risk`;
}

/** @param {HTMLElement} el */
export function mount(el) {
  const box = el.appendChild(document.createElement('div'));
  const host = box.appendChild(document.createElement('div'));
  const note = box.appendChild(document.createElement('p'));
  box.style.cssText = 'display: flex; flex-direction: column; height: 100%';
  host.style.cssText = 'flex: 1; min-height: 0';
  note.style.cssText = 'margin: 8px 0 0; min-height: 1.5em';
  note.textContent = describe(null);

  const chart = lineChart(host, {
    data: months,
    x: 'month',
    y: [
      { field: 'treated', label: 'Treated' },
      { field: 'control', label: 'Control' },
    ],
    curve: 'step',
    hit: true,
    tooltip: false,
    xAxis: { label: 'Months' },
    yAxis: { domain: [0, 1], label: 'Event-free' },
    onHover(hover) {
      note.textContent = describe(hover?.hit);
    },
  });
  return {
    destroy() {
      chart.destroy();
      box.remove();
    },
  };
}

const el = document.getElementById('chart');
export const chart = el ? mount(el) : undefined;
