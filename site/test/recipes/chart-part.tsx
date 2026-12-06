import type { UIToolInvocation } from 'ai';
import { useState, type ComponentType } from 'react';
import {
  AreaChart,
  BarChart,
  BoxPlotChart,
  CandlestickChart,
  ComboChart,
  FunnelChart,
  HeatmapChart,
  HistogramChart,
  LineChart,
  PieChart,
  RadarChart,
  RadialBarChart,
  SankeyChart,
  ScatterChart,
  SunburstChart,
  TreemapChart,
} from '@swiftplot/react';
import type { showChart } from './show-chart';

const charts = {
  line: LineChart,
  area: AreaChart,
  bar: BarChart,
  scatter: ScatterChart,
  pie: PieChart,
  funnel: FunnelChart,
  radialBar: RadialBarChart,
  radar: RadarChart,
  heatmap: HeatmapChart,
  histogram: HistogramChart,
  boxPlot: BoxPlotChart,
  candlestick: CandlestickChart,
  combo: ComboChart,
  sankey: SankeyChart,
  treemap: TreemapChart,
  sunburst: SunburstChart,
} as Record<string, ComponentType<Record<string, unknown>>>;

export function ChartPart({ part }: { part: UIToolInvocation<typeof showChart> }) {
  const [error, setError] = useState<string>();
  if (part.state !== 'output-available') return null;
  if (error) return <p role="alert">{error}</p>;
  const Chart = charts[part.output.chart]!;
  return <Chart {...part.output.props} onError={(e: unknown) => setError(String(e))} />;
}
