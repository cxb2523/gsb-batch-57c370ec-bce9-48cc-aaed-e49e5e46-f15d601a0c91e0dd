import { expect, test } from 'vitest';

import type { Kinds } from '../src/charts/build.js';
import {
  areaChart,
  barChart,
  boxPlotChart,
  candlestickChart,
  comboChart,
  funnelChart,
  heatmapChart,
  histogramChart,
  lineChart,
  pieChart,
  radarChart,
  radialBarChart,
  sankeyChart,
  scatterChart,
  sunburstChart,
  treemapChart,
} from '../src/charts/index.js';
import { dark, light } from '../src/theme.js';
import { host, nextFrame } from './helpers.js';
import fixtures from './schema-fixtures.json';

type Drawn = {
  (el: HTMLElement, props: object): { destroy(): void };
  spec(props: object): { marks: { type: string }[] };
};
const charts = {
  line: lineChart,
  area: areaChart,
  bar: barChart,
  scatter: scatterChart,
  pie: pieChart,
  funnel: funnelChart,
  radialBar: radialBarChart,
  radar: radarChart,
  heatmap: heatmapChart,
  histogram: histogramChart,
  boxPlot: boxPlotChart,
  candlestick: candlestickChart,
  combo: comboChart,
  sankey: sankeyChart,
  treemap: treemapChart,
  sunburst: sunburstChart,
} satisfies Record<keyof Kinds<never>, unknown>;

const chrome = new Set(
  [light, dark]
    .flatMap(t => Object.values(t))
    .map(c => {
      const pen = document.createElement('canvas').getContext('2d')!;
      pen.fillStyle = c;
      return pen.fillStyle;
    }),
);
/** Whether the chart's canvas has a mostly opaque pixel in a colour other than the theme's own. */
const painted = (el: HTMLElement) => {
  const c = el.querySelector('canvas')!;
  const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
  const hex = (i: number) => '#' + [0, 1, 2].map(k => d[i + k]!.toString(16).padStart(2, '0')).join('');
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]! > 128 && !chrome.has(hex(i))) return true;
  return false;
};

test.each(fixtures.valid.map(f => [`${f.chart} ${JSON.stringify(f.props).slice(0, 60)}`, f] as const))(
  'a schema fixture draws: %s',
  async (_, { chart, props }) => {
    const draw = charts[chart as keyof Kinds<never>] as Drawn;
    const still = { ...props, animate: false };
    const marks = draw.spec(still).marks.filter(m => m.type !== 'empty');
    expect(marks.length).toBeGreaterThan(0);
    const el = host();
    el.style.cssText = 'width:300px;height:200px';
    const drawn = draw(el, still);
    await nextFrame();
    expect(painted(el)).toBe(true);
    drawn.destroy();
    el.remove();
  },
);
