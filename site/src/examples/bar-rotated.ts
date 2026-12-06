import { siteColors } from '../codegen/index';
import { departments } from './data/departments';
import { example } from './define';

export default example({
  id: 'bar-rotated',
  title: 'Long names on a turned axis',
  summary:
    'Staff in ten made-up departments with long names, the names turned so that every one can be shown.',
  group: 'Bar',
  tags: ['compare'],
  chart: 'barChart',
  data: { file: 'departments.json', rows: departments },
  props: { xAxis: { label: '' }, yAxis: { label: 'Staff' }, colors: [siteColors[0]!] },
  switches: [
    {
      prop: 'xAxis.rotate',
      label: 'Rotate',
      kind: 'choice',
      values: ['0', '-45', '-90'],
      value: '-45',
      puts: { '0': 0, '-45': -45, '-90': -90 },
    },
  ],
  notes: [
    'xAxis.rotate turns the tick text by -90 to 90 degrees, each label ending at its tick.',
    'The labels are turned before they are thinned, so names too wide to stand side by side can all fit; a plot too narrow for the turned names still drops some.',
    'At 0 names are dropped once they collide. The bottom margin grows to fit the turned names.',
  ],
});
