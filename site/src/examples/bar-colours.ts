import { sites } from './data/sites';
import { example } from './define';

export default example({
  id: 'bar-colours',
  title: 'A colour per bar',
  summary:
    'The made-up response at eight sites of a trial, each bar in the colour of the arm the site ran: blue treated, teal control.',
  group: 'Bar',
  tags: ['compare'],
  chart: 'barChart',
  data: { file: 'sites.json', rows: sites },
  props: { x: 'site', y: 'response', color: 'colour', yAxis: { label: 'Response (%)' } },
  switches: [
    { prop: 'horizontal', label: 'Lying', kind: 'boolean', value: false },
    { prop: 'text', label: 'Values', kind: 'boolean', value: true },
  ],
  notes: [
    'color gives each bar its own colour: here the name of a field of CSS colours, or else a function (row, index) => string.',
    'It takes one y and no series or stack, and adds nothing to the legend: say what the colours mean beside the chart.',
    'The tooltip marks a bar with a swatch of its own colour, and a value written inside a bar takes dark ink on a light colour and white on a dark one.',
    'The sites and their responses are made up for this page.',
  ],
});
