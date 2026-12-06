import { useEffect, useRef, useState } from 'react';
import type { ChartRef } from 'swiftplot';
import { BarChart } from '@swiftplot/react';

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

export function Chart() {
  const [brand, setBrand] = useState(false);
  const right = useRef<ChartRef>(null);
  useEffect(() => right.current?.refresh(), [brand]);
  return (
    <div className="charts">
      <style>{css}</style>
      <button onClick={() => setBrand(!brand)}>{brand ? 'Plain again' : 'Brand the right chart'}</button>
      <div style={{ display: 'flex', gap: 12 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <BarChart data={months} x="month" y={['web', 'app']} height={320} />
        </div>
        <section className={brand ? 'brand' : undefined} style={{ flex: 1, minWidth: 0 }}>
          <BarChart ref={right} data={months} x="month" y={['web', 'app']} stack height={320} />
        </section>
      </div>
    </div>
  );
}
