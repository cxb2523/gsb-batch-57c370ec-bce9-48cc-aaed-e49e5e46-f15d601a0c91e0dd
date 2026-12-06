import { barChart } from 'swiftplot/charts';

const months = [
  { month: 'Jan', web: 32, app: 18 },
  { month: 'Feb', web: 41, app: 22 },
  { month: 'Mar', web: 38, app: 29 },
  { month: 'Apr', web: 46, app: 31 },
  { month: 'May', web: 52, app: 36 },
  { month: 'Jun', web: 49, app: 42 },
];

const css = `
.charts {
  --swiftplot-text: light-dark(#1e293b, #e2e8f0);
  --swiftplot-muted: light-dark(#64748b, #94a3b8);
  --swiftplot-grid: light-dark(#e2e8f0, #1e293b);
  --swiftplot-color-1: #0d9488;
  --swiftplot-color-2: #f59e0b;
}
.charts .brand {
  --swiftplot-text: light-dark(#831843, #fbcfe8);
  --swiftplot-color-1: #db2777;
  --swiftplot-color-2: #4f46e5;
  --swiftplot-font-size: 14px;
  font-family: Georgia, serif;
}
`;

/** @param {HTMLElement} el */
export function mount(el) {
  const box = el.appendChild(document.createElement('div'));
  const style = box.appendChild(document.createElement('style'));
  const button = box.appendChild(document.createElement('button'));
  const row = box.appendChild(document.createElement('div'));
  const plain = row.appendChild(document.createElement('div'));
  const section = row.appendChild(document.createElement('section'));
  style.textContent = css;
  box.className = 'charts';
  box.style.cssText = 'display: flex; flex-direction: column; height: 100%';
  button.style.cssText = 'align-self: start; margin: 0 0 8px';
  row.style.cssText = 'flex: 1; min-height: 0; display: flex; gap: 12px';
  plain.style.cssText = section.style.cssText = 'flex: 1; min-width: 0';
  button.textContent = 'Brand the right chart';

  const left = barChart(plain, { data: months, x: 'month', y: ['web', 'app'] });
  const right = barChart(section, { data: months, x: 'month', y: ['web', 'app'], stack: true });
  button.onclick = () => {
    const on = section.classList.toggle('brand');
    button.textContent = on ? 'Plain again' : 'Brand the right chart';
    right.refresh();
  };
  return {
    destroy() {
      left.destroy();
      right.destroy();
      box.remove();
    },
  };
}

const el = document.getElementById('chart');
export const chart = el ? mount(el) : undefined;
