import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: (['jsdom', 'happy-dom'] as const).map(environment => ({
      extends: true,
      test: { name: environment, environment, include: ['test/dom/*.test.ts'] },
    })),
  },
});
