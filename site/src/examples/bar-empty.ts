import { siteColors } from '../codegen/index';
import { languages } from './data/languages';
import { example } from './define';
import { fn, omit, type Rows } from './tree';

const step = fn('data => (data.length ? [] : rows)', (data: Rows) => (data.length ? [] : languages));

export default example({
  id: 'bar-empty',
  title: 'No data yet',
  summary:
    'The survey of languages again, emptied and filled every two seconds: while it is empty the frame says so.',
  group: 'Bar',
  tags: ['compare'],
  chart: 'barChart',
  data: { file: 'languages.json', rows: languages },
  props: { yAxis: { label: 'Developers (%)' }, colors: [siteColors[0]!] },
  live: { every: 2000, step },
  switches: [
    {
      prop: 'empty',
      label: 'Empty text',
      kind: 'choice',
      values: ['No data', 'none'],
      value: 'No data',
      puts: { 'No data': 'No data', none: omit },
    },
  ],
  notes: [
    'A timer swaps the rows for an empty array and back every two seconds, and stops when the chart goes away.',
    'empty is the text written in the middle of the frame while there is nothing to draw; it goes as soon as the rows are back. Without it the frame is left blank.',
    'The shares are made up for this page.',
  ],
});
