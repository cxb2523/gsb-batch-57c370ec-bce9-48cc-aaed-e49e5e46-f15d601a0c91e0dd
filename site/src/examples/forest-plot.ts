import { siteColors } from '../codegen/index';
import { studies } from './data/studies';
import { example } from './define';
import { omit } from './tree';

export default example({
  id: 'forest-plot',
  title: 'A forest plot',
  summary: 'Made-up hazard ratios of five studies and their pooled estimate, each with its 95% interval.',
  group: 'Distribution',
  tags: ['compare'],
  chart: 'scatterChart',
  data: { file: 'studies.json', rows: studies },
  props: {
    x: 'ratio',
    y: 'study',
    errorBars: { low: 'low', high: 'high' },
    xAxis: { label: 'Hazard ratio' },
    colors: [siteColors[0]!],
  },
  switches: [
    {
      id: 'shape',
      label: 'Marker',
      kind: 'choice',
      values: ['square', 'tick', 'wide tick', 'dot'],
      value: 'square',
      sets: {
        square: [{ prop: 'shape', value: 'square' }],
        tick: [{ prop: 'shape', value: 'tick' }],
        'wide tick': [
          { prop: 'shape', value: 'tick' },
          { prop: 'tickWidth', value: 4 },
        ],
        dot: [],
      },
    },
    {
      prop: 'r',
      label: 'Large markers',
      kind: 'boolean',
      value: false,
      puts: { on: 7, off: omit },
    },
  ],
  notes: [
    'y is a column of text, so the error bars lie down and low and high are values on the x axis.',
    'A text y reads top-down, as a list does: the first study is at the top, in the order of the rows, as in a table beside the chart. yAxis: { reverse: true } would put it at the bottom.',
    'The tooltip, onHover and onClick answer on a marker and within 4 px of an error bar, with the row it stands for. The tooltip, the live region and the table write the interval after the estimate, as 0.72 (0.55 – 0.94).',
    "shape: 'tick' draws an upright tick at the estimate, which answers within 20 px of its centre line, as a dot does; a number r is its reach up and down, and tickWidth its width in px, 1 when left out: the wide tick marker sets 4.",
  ],
});
