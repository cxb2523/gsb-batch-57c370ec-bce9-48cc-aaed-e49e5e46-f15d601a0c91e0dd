import { siteColors } from '../codegen/index';
import { loads } from './data/loads';
import { example } from './define';
import { omit } from './tree';

export default example({
  id: 'histogram',
  title: 'Histogram',
  summary: 'Four hundred made-up page load times, counted into bins of equal width.',
  group: 'Distribution',
  tags: ['rows'],
  chart: 'histogramChart',
  data: { file: 'loads.json', rows: loads },
  props: { xAxis: { label: 'Load time (ms)' }, colors: [siteColors[1]!] },
  switches: [
    {
      prop: 'bins',
      label: 'Bins',
      kind: 'choice',
      values: ['10', '20', '40'],
      value: '20',
      puts: { '10': 10, '20': 20, '40': 40 },
    },
    {
      prop: 'cumulative',
      label: 'Cumulative',
      kind: 'choice',
      values: ['off', 'count', 'share'],
      value: 'off',
      puts: { off: omit, count: true, share: 'share' },
    },
  ],
  notes: [
    'The only number column is counted: its range is split into bins of equal width, one bar per bin.',
    'Given edges in place of a count, bins uses them as they are, for bins of uneven width.',
    "cumulative: true makes each bar the count of every page up to its upper edge, and 'share' that count over all the pages, from 0 to 1; the y axis is titled to match, and the tooltip gives the count and the share.",
    'The load times are random, made up for this page.',
  ],
});
