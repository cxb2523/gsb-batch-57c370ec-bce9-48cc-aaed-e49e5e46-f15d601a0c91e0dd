import { budget } from './data/budget';
import { example } from './define';
import { omit } from './tree';

export default example({
  id: 'sankey',
  title: 'Sankey',
  summary: "Where a month's income of 5,000 goes, from two sources through a budget to what it is spent on.",
  group: 'Flow',
  tags: ['share'],
  chart: 'sankeyChart',
  palette: true,
  data: { file: 'budget.json', rows: budget },
  props: {},
  switches: [
    {
      prop: 'text',
      label: 'Node text',
      kind: 'choice',
      values: ['names', 'values', 'shares'],
      value: 'names',
      puts: { names: omit, values: 'value', shares: 'share' },
    },
    { prop: 'blend', label: 'Blended ribbons', kind: 'boolean', value: false },
    {
      prop: 'colors',
      label: 'Savings in green',
      kind: 'boolean',
      value: false,
      puts: { on: { Savings: '#16a34a' }, off: omit },
    },
  ],
  notes: [
    'Each row of the data is one link: the first two text columns name the nodes it leaves and reaches, and the number column is its value.',
    'Each ribbon is as wide as its value, and each node as tall as the larger of what flows in and what flows out.',
    'colors takes an object by node name, where a node left out keeps its slot of the palette; a list gives the colours in the order the links first name the nodes.',
    'Pointing at a node or a link keeps all that flows into it and out of it and dims the rest; a link of 0 draws no ribbon and carries no path.',
    "text writes each node's name; 'value' writes its total, in the locale, and 'share' its total over the first column's, the income here, as a percent.",
    'blend runs each ribbon from the colour of the node it leaves into the colour of the one it reaches; left out, a ribbon keeps the colour it leaves.',
  ],
});
