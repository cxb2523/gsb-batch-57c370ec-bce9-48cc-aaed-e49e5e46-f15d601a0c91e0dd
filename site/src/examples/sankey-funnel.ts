import { checkout } from './data/checkout';
import { example } from './define';
import { fn, omit } from './tree';

type Node = { name: string; value: number; share: number | undefined };

export default example({
  id: 'sankey-funnel',
  title: 'A checkout funnel as a sankey',
  summary:
    'Made-up carts of a week through checkout to paid or failed, each node with its count and its share of the carts.',
  group: 'Flow',
  tags: ['share'],
  chart: 'sankeyChart',
  data: { file: 'checkout.json', rows: checkout },
  props: { colors: { Paid: '#16a34a', Failed: '#dc2626' } },
  switches: [
    {
      prop: 'text',
      label: 'Node text',
      kind: 'choice',
      values: ['name, count and share', 'names', 'counts', 'shares'],
      value: 'name, count and share',
      puts: {
        'name, count and share': fn(
          '({ name, value, share }) => share === undefined ? `${name} ${value}` : `${name} ${value} · ${Math.round(share * 100)}%`',
          ({ name, value, share }: Node) =>
            share === undefined ? `${name} ${value}` : `${name} ${value} · ${Math.round(share * 100)}%`,
        ),
        names: omit,
        counts: 'value',
        shares: 'share',
      },
    },
    {
      prop: 'order',
      label: 'Paid on top',
      kind: 'boolean',
      value: true,
      puts: { on: ['Paid', 'Failed'], off: omit },
    },
    {
      prop: 'labels',
      label: 'Labels',
      kind: 'boolean',
      value: true,
      puts: { on: { 'cart-exit': 'Left', 'checkout-exit': 'Left' }, off: omit },
    },
  ],
  notes: [
    "text takes 'value' for each node's total, 'share' for its total over the first column's, the carts here, as a percent, or a function of { name, value, share } for all three.",
    'order puts the nodes it names at the top of their columns, in its order, above the rest, which keep the order their links give them.',
    'labels gives the name written for a node by its id, so the two nodes of people who left can both read Left; the links, colors and order still go by id.',
    'Pointing at a node keeps all that flows into it and out of it and dims the rest.',
  ],
});
