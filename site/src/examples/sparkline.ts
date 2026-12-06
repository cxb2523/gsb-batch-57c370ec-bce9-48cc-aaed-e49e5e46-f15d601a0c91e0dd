import { orders } from './data/orders';
import { example } from './define';

export default example({
  id: 'sparkline',
  title: 'A sparkline',
  summary:
    'Thirty made-up days of orders as a small line for a tile: no axes, grid or legend, and the tooltip kept.',
  group: 'Line',
  tags: ['time'],
  chart: 'lineChart',
  data: { file: 'orders.json', rows: orders },
  props: { x: 'date', y: 'orders' },
  switches: [
    {
      prop: 'sparkline',
      label: 'Last point',
      kind: 'boolean',
      value: true,
      puts: { on: { last: true }, off: true },
    },
    { prop: 'fill', label: 'Fill', kind: 'boolean', value: false },
  ],
  notes: [
    "sparkline is for a tile as small as 120 × 32 px: it hides the axes, the grid and the legend, fits each axis to the data and runs the plot out to the edges, short of half the line's width.",
    '{ last: true } puts a dot on the last point with a value, which answers no pointer. The tooltip and the keys stay.',
    'An axis, grid, legend or margin given is kept, with room for its labels. areaChart takes sparkline too.',
  ],
});
