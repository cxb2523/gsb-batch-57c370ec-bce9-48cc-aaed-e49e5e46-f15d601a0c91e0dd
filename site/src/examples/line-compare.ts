import { revenueDays } from './data/revenue-days';
import { example } from './define';
import { omit } from './tree';

export default example({
  id: 'line-compare',
  title: 'Compared with the previous period',
  summary:
    'Sixty made-up days of revenue: the newest thirty, and under them the thirty before, moved forward to match.',
  group: 'Line',
  tags: ['time'],
  chart: 'lineChart',
  data: { file: 'revenue-days.json', rows: revenueDays },
  props: { x: 'date', y: { field: 'revenue', label: 'Revenue' } },
  switches: [
    {
      prop: 'compare',
      label: 'Compare',
      kind: 'choice',
      values: ['30 days', '7 days', 'off'],
      value: '30 days',
      puts: { '30 days': { days: 30 }, '7 days': { days: 7 }, off: omit },
    },
    { prop: 'legend', label: 'Legend', kind: 'boolean', value: true },
  ],
  notes: [
    "compare: { days } draws the newest days of the data and, under them, the days before as the series previous, each row moved forward by days, dashed and in the line's colour faded.",
    'The data holds both periods: thirty days need sixty rows. Older rows are not drawn, and the x axis shows the newest days alone.',
    "The tooltip, the live region and the table add the earlier row's date and the change in percent. label names the earlier line, else Previous; colors takes previous by id.",
  ],
});
