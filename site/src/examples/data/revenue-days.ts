import { seeded } from './seeded';

const noise = seeded(47);
const first = Date.UTC(2026, 9, 5);

export const revenueDays = Array.from({ length: 60 }, (_, i) => ({
  date: new Date(first + i * 86_400_000).toISOString().slice(0, 10),
  revenue: Math.round(2400 + i * 18 + 380 * Math.sin(i / 3) + (i % 7 > 4 ? -600 : 0) + noise() * 260),
}));
