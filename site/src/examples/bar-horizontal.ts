import { sales } from './data/sales';
import { example } from './define';
import { omit } from './tree';

export default example({
  id: 'bar-horizontal',
  title: 'Bars lying down',
  summary:
    'Made-up sales by region for each quarter, the quarters down the left and the bars reaching right.',
  group: 'Bar',
  tags: ['compare', 'stack'],
  chart: 'barChart',
  data: { file: 'sales.json', rows: sales },
  props: { horizontal: true },
  switches: [
    { prop: 'stack', label: 'Stack', kind: 'boolean', value: false },
    { prop: 'text', label: 'Values', kind: 'boolean', value: true },
    {
      prop: 'yAxis.reverse',
      label: 'Reversed',
      kind: 'boolean',
      value: false,
      puts: { on: true, off: omit },
    },
  ],
  notes: [
    'horizontal: true lays the bars down: the first category at the top, the values along the bottom.',
    'Reversed sets yAxis: { reverse: true }, which puts the first category at the bottom, for an ordered scale read upward; the series inside each category turn over with it, and the legend lists them as they then stand from the top.',
    'xAxis then styles the values and yAxis the categories; the up and down arrows step the categories the way they point.',
    'A value is written inside its bar where it fits, else beside it; a stack gets its total beside it, either one inside where beside would leave the plot.',
  ],
});
