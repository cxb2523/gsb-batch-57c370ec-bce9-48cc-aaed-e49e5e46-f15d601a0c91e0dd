import { normal, seeded } from './seeded';

const gauss = normal(seeded(31));
const groups = [
  ['A control', 52, -2],
  ['A treated', 50, 9],
  ['B control', 64, -1],
  ['B treated', 66, 14],
] as const;

export const trial = groups.flatMap(([group, baseline, change]) =>
  Array.from({ length: 12 }, () => ({
    group,
    baseline: Math.round((baseline + gauss() * 7) * 10) / 10,
    change: Math.round((change + gauss() * 4) * 10) / 10,
  })),
);
