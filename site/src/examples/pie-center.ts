import { traffic } from './data/traffic';
import { example } from './define';
import { fn } from './tree';

export default example({
  id: 'pie-center',
  title: 'A total in the middle of a donut',
  summary: 'Visits by source as a ring, with their total written in the hole over a caption.',
  group: 'Pie and polar',
  tags: ['share'],
  chart: 'pieChart',
  palette: true,
  data: { file: 'traffic.json', rows: traffic },
  props: { inner: 0.6 },
  switches: [
    {
      prop: 'center',
      label: 'Centre',
      kind: 'choice',
      values: ['value and caption', 'one line'],
      value: 'value and caption',
      puts: {
        'value and caption': fn(
          "total => ({ value: total.toLocaleString('en-US'), caption: 'visits', color: '#0891b2', font: 'Georgia, serif' })",
          (total: number) => ({
            value: total.toLocaleString('en-US'),
            caption: 'visits',
            color: '#0891b2',
            font: 'Georgia, serif',
          }),
        ),
        'one line': fn('total => `${total} visits`', (total: number) => `${total} visits`),
      },
    },
  ],
  notes: [
    'center takes a string, { value, caption }, or a function of the total of the positive values that returns either.',
    'The value is drawn larger, over the caption at the size of the other labels. The caption is in the theme’s muted colour; color and font set the value’s, which is measured in that font.',
    'A share the centre would cover is dropped. A centre with a caption is left out whole when the hole is under 42 pixels across at the default 12px text, a limit that grows with the font size, or either line is wider than the chart; one line is drawn wherever it fits the chart.',
  ],
});
