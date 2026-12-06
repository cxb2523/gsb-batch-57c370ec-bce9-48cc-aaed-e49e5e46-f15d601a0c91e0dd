import { requests } from './data/requests';
import { example } from './define';
import { omit } from './tree';

export default example({
  id: 'line-labels',
  title: 'Series named apart from their fields',
  summary:
    'Thirty made-up days of requests, with each series named for the reader rather than by its column.',
  group: 'Line',
  tags: ['time'],
  chart: 'lineChart',
  data: { file: 'requests.json', rows: requests },
  props: {},
  switches: [
    {
      prop: 'y',
      label: 'Labels',
      kind: 'boolean',
      value: true,
      puts: {
        on: [
          { field: 'api', label: 'API calls' },
          { field: 'web', label: 'Page views' },
          { field: 'jobs', label: 'Background jobs' },
        ],
        off: omit,
      },
    },
  ],
  notes: [
    'A series given as { field, label } is drawn from field and named label in the legend and the tooltip, and titles the y axis when it is the only series there.',
    'hidden and the series\' keys go by the field name, so hidden: ["jobs"] hides Background jobs; colors go by position, or by that name as an object.',
    'Labels off leaves y out: the series are guessed and named by their fields.',
  ],
});
