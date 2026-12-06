import { siteColors } from '../codegen/index';
import { plants } from './data/plants';
import { example } from './define';
import { omit } from './tree';

export default example({
  id: 'scatter-groups',
  title: 'Scatter by group',
  summary:
    'Seventy-two made-up plants of three kinds, by height and leaf length: each kind in its own colour.',
  group: 'Scatter',
  tags: ['compare', 'rows'],
  chart: 'scatterChart',
  data: { file: 'plants.json', rows: plants },
  props: {
    x: 'height',
    y: 'leaf',
    series: 'kind',
    alpha: 0.8,
    colors: { fern: siteColors[0]!, ivy: siteColors[1]!, palm: siteColors[2]! },
    xAxis: { label: 'Height (cm)' },
    yAxis: { label: 'Leaf length (cm)' },
  },
  switches: [
    { prop: 'legend', label: 'Legend', kind: 'boolean', value: true },
    {
      prop: 'ring',
      label: 'Rings',
      kind: 'boolean',
      value: false,
      puts: { on: 2, off: omit },
    },
  ],
  notes: [
    'series names the column that splits the rows into groups, each listed in the legend.',
    'colors takes an object by series id, here the kind, so a kind keeps its colour whatever order the rows come in; a list gives the colours in the order the groups first appear.',
    'Point at a dot or a legend entry and the other groups fade; click an entry to hide its group.',
    'The plants are made up for this page.',
  ],
});
