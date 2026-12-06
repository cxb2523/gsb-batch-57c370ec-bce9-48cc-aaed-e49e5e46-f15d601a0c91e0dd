import { LineChart as ReactLine } from '@swiftplot/react';
import { LineChart as VueLine } from '@swiftplot/vue';
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { lineChart, type LineChartProps } from 'swiftplot/charts';
import { createApp, h, type Component } from 'vue';

type Row = { x: number; a: number; b: number };
const data: Row[] = Array.from({ length: 40 }, (_, i) => ({
  x: i,
  a: Math.sin(i / 5) * 10 + 20,
  b: Math.cos(i / 7) * 8 + 15,
}));
const props: LineChartProps<Row[]> = { data, x: 'x', y: ['a', 'b'], zoom: true, brush: true };
const box = (id: string) => document.getElementById(id)!;

lineChart(box('core'), props);
createRoot(box('react')).render(createElement(ReactLine<Row[]>, props));
createApp({ render: () => h(VueLine as Component, props) }).mount(box('vue'));
