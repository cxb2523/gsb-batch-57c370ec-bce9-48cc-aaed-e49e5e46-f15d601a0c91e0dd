import type { Options } from 'swiftplot';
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
  mount,
  pieChart,
  radarChart,
  radialBarChart,
  sankeyChart,
  scatterChart,
  sunburstChart,
  treemapChart,
  type AreaChartProps as AreaProps,
  type BarChartProps as BarProps,
  type BoxPlotChartProps as BoxPlotProps,
  type PlotOptions,
  type CandlestickChartProps as CandlestickProps,
  type ComboChartProps as ComboProps,
  type FunnelChartProps as FunnelProps,
  type HeatmapChartProps as HeatmapProps,
  type HistogramChartProps as HistogramProps,
  type LineChartProps as LineProps,
  type PieChartProps as PieProps,
  type RadarChartProps as RadarProps,
  type RadialBarChartProps as RadialBarProps,
  type SankeyChartProps as SankeyProps,
  type ScatterChartProps as ScatterProps,
  type SunburstChartProps as SunburstProps,
  type TreemapChartProps as TreemapProps,
} from 'swiftplot/charts';
import type { AllowedComponentProps, VNode, VNodeProps } from 'vue';

import { bind, type Mount, type OverlaySlot } from './bind.js';

export type {
  ScaledY2AxisProps,
  ScaledYAxisProps,
  XAxisProps,
  Y2AxisProps,
  YAxisProps,
} from 'swiftplot/charts';
/** The chart's change callbacks arrive as Vue listeners: `@click`, `@layout`, `@hover`, `@error` and `v-model:view`, `:hidden`, `:pointer`. */
export type Listeners = {
  onClick?: Options['onClick'];
  onLayout?: Options['onLayout'];
  onHover?: Options['onHover'];
  onError?: (error: unknown) => void;
  'onUpdate:view'?: Options['onViewChange'];
  'onUpdate:hidden'?: Options['onHiddenChange'];
  'onUpdate:pointer'?: Options['onPointerChange'];
  onViewChange?: never;
  onHiddenChange?: never;
  onPointerChange?: never;
};
/** The listeners of a chart whose axes do not move, so that has no view. */
export type StillListeners = Omit<Listeners, 'onUpdate:view'>;
export type LineChartProps<D = undefined> = LineProps<D> & Listeners;
export type AreaChartProps<D = undefined> = AreaProps<D> & Listeners;
export type BarChartProps<D = undefined> = BarProps<D> & Listeners;
export type ScatterChartProps<D = undefined> = ScatterProps<D> & Listeners;
export type PieChartProps<D = undefined> = PieProps<D> & StillListeners;
export type FunnelChartProps<D = undefined> = FunnelProps<D> & StillListeners;
export type RadialBarChartProps<D = undefined> = RadialBarProps<D> & StillListeners;
export type RadarChartProps<D = undefined> = RadarProps<D> & StillListeners;
export type HeatmapChartProps<D = undefined> = HeatmapProps<D> & StillListeners;
export type HistogramChartProps<D = undefined> = HistogramProps<D> & Listeners;
export type BoxPlotChartProps<D = undefined> = BoxPlotProps<D> & StillListeners;
export type CandlestickChartProps<D = undefined> = CandlestickProps<D> & Listeners;
export type ComboChartProps<D = undefined> = ComboProps<D> & Listeners;
export type SankeyChartProps<D = undefined> = SankeyProps<D> & StillListeners;
export type TreemapChartProps = TreemapProps & StillListeners;
export type SunburstChartProps = SunburstProps & StillListeners;
export type PlotProps = PlotOptions & Listeners;

export type HostProps = AllowedComponentProps &
  VNodeProps & {
    id?: string;
    /** A template ref gives the component, which is a `ChartRef` for `toBlob`: type it `ref<ChartRef | null>(null)`. */
    ref?: VNodeProps['ref'];
  };
type Context = { slots: { default?: OverlaySlot } };

const flag = { type: [Boolean, Object], default: undefined };
const bool = { type: Boolean, default: undefined };
const choice = { type: [Boolean, String], default: undefined };
const oneMark = {
  data: null,
  dataVersion: null,
  colors: null,
  theme: null,
  tooltip: bool,
  a11y: bool,
  table: bool,
  legend: flag,
  animate: flag,
  dim: { type: [Number, Boolean], default: undefined },
  width: null,
  height: null,
  margin: null,
  description: null,
  locale: null,
  empty: null,
  hidden: null,
  selected: null,
  pointer: null,
};
const base = { ...oneMark, focused: null };
const axes = { xAxis: null, yAxis: null, grid: choice, zoom: flag, view: null };
const overlays = { rules: null, zones: null, brush: flag };
const xy = { ...base, ...axes, ...overlays, x: null, y: null, y2: null, series: null, y2Axis: null };

export const LineChart = /*#__PURE__*/ bind(lineChart as Mount<LineProps<unknown>>, () => ({
  ...xy,
  follow: bool,
  curve: null,
  fill: flag,
  errorBars: null,
  join: bool,
  cumulative: bool,
  dash: null,
  dashes: null,
  dashFrom: null,
  hit: bool,
  sparkline: flag,
  compare: null,
})) as unknown as <D = undefined>(props: LineChartProps<D> & HostProps, ctx?: Context) => VNode;
export const AreaChart = /*#__PURE__*/ bind(areaChart as Mount<AreaProps<unknown>>, () => ({
  ...xy,
  follow: bool,
  curve: null,
  join: bool,
  stack: bool,
  cumulative: bool,
  sparkline: flag,
})) as unknown as <D = undefined>(props: AreaChartProps<D> & HostProps, ctx?: Context) => VNode;
export const BarChart = /*#__PURE__*/ bind(barChart as Mount<BarProps<unknown>>, () => ({
  ...xy,
  stack: bool,
  group: null,
  cumulative: bool,
  errorBars: null,
  text: { type: [Boolean, Function, Object], default: undefined },
  horizontal: bool,
  color: null,
})) as unknown as <D = undefined>(props: BarChartProps<D> & HostProps, ctx?: Context) => VNode;
export const ScatterChart = /*#__PURE__*/ bind(scatterChart as Mount<ScatterProps<unknown>>, () => ({
  ...xy,
  follow: bool,
  r: null,
  alpha: null,
  ring: null,
  shape: null,
  shapes: null,
  tickWidth: null,
  errorBars: null,
})) as unknown as <D = undefined>(props: ScatterChartProps<D> & HostProps, ctx?: Context) => VNode;
export const PieChart = /*#__PURE__*/ bind(pieChart as Mount<PieProps<unknown>>, () => ({
  ...oneMark,
  label: null,
  value: null,
  inner: null,
  text: { type: [Boolean, String], default: undefined },
  sweep: null,
  center: null,
  stroke: null,
  strokeWidth: null,
})) as unknown as <D = undefined>(props: PieChartProps<D> & HostProps, ctx?: Context) => VNode;
export const FunnelChart = /*#__PURE__*/ bind(funnelChart as Mount<FunnelProps<unknown>>, () => ({
  ...oneMark,
  label: null,
  value: null,
  text: bool,
  fill: null,
})) as unknown as <D = undefined>(props: FunnelChartProps<D> & HostProps, ctx?: Context) => VNode;
export const RadialBarChart = /*#__PURE__*/ bind(radialBarChart as Mount<RadialBarProps<unknown>>, () => ({
  ...oneMark,
  label: null,
  value: null,
  max: null,
  sweep: null,
  inner: null,
})) as unknown as <D = undefined>(props: RadialBarChartProps<D> & HostProps, ctx?: Context) => VNode;
export const RadarChart = /*#__PURE__*/ bind(radarChart as Mount<RadarProps<unknown>>, () => ({
  ...base,
  x: null,
  y: null,
  max: null,
  fill: null,
})) as unknown as <D = undefined>(props: RadarChartProps<D> & HostProps, ctx?: Context) => VNode;
export const HeatmapChart = /*#__PURE__*/ bind(heatmapChart as Mount<HeatmapProps<unknown>>, () => ({
  ...oneMark,
  x: null,
  y: null,
  value: null,
  color: null,
  xAxis: null,
  yAxis: null,
  grid: choice,
})) as unknown as <D = undefined>(props: HeatmapChartProps<D> & HostProps, ctx?: Context) => VNode;
export const HistogramChart = /*#__PURE__*/ bind(histogramChart as Mount<HistogramProps<unknown>>, () => ({
  ...oneMark,
  ...axes,
  x: null,
  bins: null,
  cumulative: choice,
})) as unknown as <D = undefined>(props: HistogramChartProps<D> & HostProps, ctx?: Context) => VNode;
export const BoxPlotChart = /*#__PURE__*/ bind(boxPlotChart as Mount<BoxPlotProps<unknown>>, () => ({
  ...oneMark,
  x: null,
  y: null,
  fill: null,
  xAxis: null,
  yAxis: null,
  grid: choice,
})) as unknown as <D = undefined>(props: BoxPlotChartProps<D> & HostProps, ctx?: Context) => VNode;
export const CandlestickChart = /*#__PURE__*/ bind(
  candlestickChart as Mount<CandlestickProps<unknown>>,
  () => ({
    ...oneMark,
    ...axes,
    follow: bool,
    x: null,
    open: null,
    high: null,
    low: null,
    close: null,
    up: null,
    down: null,
  }),
) as unknown as <D = undefined>(props: CandlestickChartProps<D> & HostProps, ctx?: Context) => VNode;
export const ComboChart = /*#__PURE__*/ bind(comboChart as Mount<ComboProps<unknown>>, () => ({
  ...base,
  ...axes,
  ...overlays,
  follow: bool,
  y2Axis: null,
  x: null,
  lines: null,
  bars: null,
  y2Lines: null,
  y2Bars: null,
  stack: bool,
  group: null,
  cumulative: bool,
  dash: null,
  dashes: null,
  dashFrom: null,
  hit: bool,
})) as unknown as <D = undefined>(props: ComboChartProps<D> & HostProps, ctx?: Context) => VNode;
export const SankeyChart = /*#__PURE__*/ bind(sankeyChart as Mount<SankeyProps<unknown>>, () => ({
  ...oneMark,
  source: null,
  target: null,
  value: null,
  blend: bool,
  text: { type: [Boolean, String, Function], default: undefined },
  order: null,
  labels: null,
})) as unknown as <D = undefined>(props: SankeyChartProps<D> & HostProps, ctx?: Context) => VNode;
export const TreemapChart = /*#__PURE__*/ bind(treemapChart as Mount<TreemapProps>, () => ({
  ...oneMark,
  text: bool,
  shade: null,
})) as unknown as (props: TreemapChartProps & HostProps, ctx?: Context) => VNode;
export const SunburstChart = /*#__PURE__*/ bind(sunburstChart as Mount<SunburstProps>, () => ({
  ...oneMark,
  text: bool,
  shade: null,
})) as unknown as (props: SunburstChartProps & HostProps, ctx?: Context) => VNode;
export const Plot = /*#__PURE__*/ bind(mount, () => ({
  width: null,
  height: null,
  margin: null,
  x: null,
  y: null,
  y2: null,
  grid: choice,
  compact: bool,
  valueAxis: null,
  frame: null,
  marks: null,
  use: null,
  tooltip: null,
  a11y: null,
  table: null,
  description: null,
  locale: null,
  dim: null,
  theme: null,
  view: null,
  hidden: null,
  focused: null,
  selected: null,
  pointer: null,
})) as unknown as (props: PlotProps & HostProps, ctx?: Context) => VNode;
