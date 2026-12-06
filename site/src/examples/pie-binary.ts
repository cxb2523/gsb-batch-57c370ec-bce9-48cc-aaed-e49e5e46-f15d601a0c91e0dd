import { responders } from './data/responders';
import { example } from './define';
import { omit } from './tree';

export default example({
  id: 'pie-binary',
  title: 'Two-slice pie with outside labels',
  summary:
    'Made-up patients of a trial split into responders and non-responders, each named outside its slice.',
  group: 'Pie and polar',
  tags: ['share'],
  chart: 'pieChart',
  data: { file: 'responders.json', rows: responders },
  props: { legend: false },
  switches: [
    {
      prop: 'text',
      label: 'Text',
      kind: 'choice',
      values: ['names outside', 'shares'],
      value: 'names outside',
      puts: { 'names outside': 'outside', shares: omit },
    },
  ],
  notes: [
    "text: 'outside' names both slices outside the pie on leader lines and keeps each share on its slice, so a yes/no split needs no legend.",
  ],
});
