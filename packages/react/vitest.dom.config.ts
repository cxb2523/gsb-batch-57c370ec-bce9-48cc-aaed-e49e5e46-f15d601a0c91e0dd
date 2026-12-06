import { defineConfig } from 'vitest/config';

import base from './vitest.config.js';

export default defineConfig({
  resolve: base.resolve,
  test: {
    projects: (['jsdom', 'happy-dom'] as const).map(environment => ({
      extends: true,
      test: { name: environment, environment, include: ['test/dom/*.test.ts'] },
    })),
  },
});
