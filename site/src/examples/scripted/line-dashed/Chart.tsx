import { useState } from 'react';
import { LineChart } from '@swiftplot/react';

const names = ['api', 'web', 'jobs'];
const days = Array.from({ length: 30 }, (_, i) => ({
  date: new Date(Date.UTC(2026, 10, 1 + i)),
  api: Math.round(120 + i * 3 + 30 * Math.sin(i / 3)),
  web: Math.round(80 + i * 1.5 + 18 * Math.cos(i / 4)),
  jobs: Math.round(40 + 12 * Math.sin(i / 2) + i),
}));
const today = new Date(Date.UTC(2026, 10, 20));
const dashes = { web: [8, 4], jobs: [0, 6] };

export function Chart() {
  const [focused, setFocused] = useState<string | null>(null);
  return (
    <>
      <p style={{ display: 'flex', gap: 8 }}>
        {names.map(name => (
          <button
            key={name}
            type="button"
            onPointerEnter={() => setFocused(name)}
            onPointerLeave={() => setFocused(null)}
            onFocus={() => setFocused(name)}
            onBlur={() => setFocused(null)}
          >
            {name}
          </button>
        ))}
      </p>
      <LineChart data={days} x="date" dashes={dashes} dashFrom={today} focused={focused} height={320} />
    </>
  );
}
