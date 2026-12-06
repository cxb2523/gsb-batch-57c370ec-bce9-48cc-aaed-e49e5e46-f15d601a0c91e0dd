const first = Date.UTC(2026, 10, 30);

export const meter = Array.from({ length: 48 }, (_, h) => ({
  time: new Date(first + h * 3_600_000).toISOString().replace('.000', ''),
  kw:
    Math.round(
      (1.2 + 2.6 * Math.max(0, Math.sin((Math.PI * ((h % 24) - 7)) / 14)) + (h % 24 === 19 ? 1.1 : 0)) * 10,
    ) / 10,
}));
