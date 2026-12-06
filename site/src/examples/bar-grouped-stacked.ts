import { units } from './data/units';
import { example } from './define';
import { omit } from './tree';

export default example({
  id: 'bar-grouped-stacked',
  title: 'Stacked bars in groups',
  summary:
    'Made-up phones and laptops sold in two regions each quarter: a stack per region, the regions side by side.',
  group: 'Bar',
  tags: ['compare', 'stack'],
  chart: 'barChart',
  palette: true,
  data: { file: 'units.json', rows: units },
  props: {
    x: 'quarter',
    y: [
      { field: 'northPhones', label: 'North, phones' },
      { field: 'northLaptops', label: 'North, laptops' },
      { field: 'southPhones', label: 'South, phones' },
      { field: 'southLaptops', label: 'South, laptops' },
    ],
    stack: true,
  },
  switches: [
    {
      prop: 'group',
      label: 'By region',
      kind: 'boolean',
      value: true,
      puts: {
        on: { northPhones: 'North', northLaptops: 'North', southPhones: 'South', southLaptops: 'South' },
        off: omit,
      },
    },
    { prop: 'text', label: 'Totals', kind: 'boolean', value: false },
  ],
  notes: [
    'group names a group for each series by its id, here its field: the series of one group stack, and the stacks of the groups stand side by side in each quarter.',
    'group needs stack: true. Without group every series stacks into one bar a quarter.',
    'With series, group takes the name of the field that gives each series its group; a series whose rows name two groups throws.',
    'text writes the total of each stack over it.',
  ],
});
