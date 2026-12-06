import { useState } from 'react';
import { ScatterChart } from '@swiftplot/react';

const cafes = [
  { name: 'Alba', price: 2.4, rating: 3.9 },
  { name: 'Brew Lab', price: 3.1, rating: 4.4 },
  { name: 'Corner', price: 2.0, rating: 3.2 },
  { name: 'Drip', price: 3.6, rating: 4.7 },
  { name: 'Elm Street', price: 2.8, rating: 4.1 },
  { name: 'Fika', price: 3.9, rating: 4.2 },
  { name: 'Grind', price: 2.2, rating: 3.6 },
  { name: 'Harbour', price: 4.3, rating: 4.6 },
  { name: 'Ink', price: 3.3, rating: 3.8 },
  { name: 'Juniper', price: 4.0, rating: 4.9 },
];

export function Chart() {
  const [pinned, setPinned] = useState<{ row: number; source: number }[]>([]);
  return (
    <>
      <ScatterChart
        data={cafes}
        x="price"
        y="rating"
        r={6}
        height={320}
        selected={[{ id: 'rating', rows: pinned.map(p => p.row) }]}
        onClick={hit => {
          const row = hit?.row;
          const source = hit?.source;
          if (row === undefined || source === undefined) return;
          setPinned(was =>
            was.some(p => p.row === row) ? was.filter(p => p.row !== row) : [...was, { row, source }],
          );
        }}
      />
      <p>
        {pinned.length
          ? `Pinned: ${pinned.map(p => cafes[p.source]?.name).join(', ')}`
          : 'Click a dot to pin it.'}
      </p>
    </>
  );
}
