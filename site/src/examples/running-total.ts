import { siteColors } from '../codegen/index';
import { orders } from './data/orders';
import { example } from './define';
import { omit } from './tree';

export default example({
  id: 'running-total',
  title: 'Running total',
  summary: 'A made-up shop’s orders on each day of a month, added up as the month goes on.',
  group: 'Line',
  tags: ['time'],
  chart: 'lineChart',
  data: { file: 'orders.json', rows: orders },
  props: {
    xAxis: { label: '' },
    yAxis: { label: 'Orders' },
    colors: [siteColors[0]!],
  },
  switches: [
    { prop: 'cumulative', label: 'Cumulative', kind: 'boolean', value: true, puts: { on: true, off: omit } },
  ],
  notes: [
    'cumulative draws each series as its running total in the order of x; a missing value adds nothing, so the line goes on flat.',
    "The tooltip snaps to the nearest day and gives the total so far, then the day's own orders, as 1,240 (+35).",
    'The total is added up once each time the data changes: a zoom, a pan or a resize draws it again without adding it up again.',
    'Turn Cumulative off to see the orders of each day.',
    'The orders are made up for this page.',
  ],
});
