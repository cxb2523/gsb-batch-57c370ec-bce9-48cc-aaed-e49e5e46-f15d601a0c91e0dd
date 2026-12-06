import { meter } from './data/meter';
import { example } from './define';
import { omit } from './tree';

export default example({
  id: 'time-zone',
  title: 'Dates in a chosen time zone',
  summary: "Two made-up days of a building's power use, hour by hour, read off in the time zone picked.",
  group: 'Line',
  tags: ['time'],
  chart: 'lineChart',
  data: { file: 'meter.json', rows: meter },
  props: { x: 'time', y: { field: 'kw', label: 'Power, kW' } },
  switches: [
    {
      prop: 'xAxis.timeZone',
      label: 'Time zone',
      kind: 'choice',
      values: ['UTC', 'America/New_York', 'Asia/Tokyo'],
      value: 'UTC',
      puts: { UTC: omit, 'America/New_York': 'America/New_York', 'Asia/Tokyo': 'Asia/Tokyo' },
    },
    {
      prop: 'xAxis.unit',
      label: 'Unit',
      kind: 'choice',
      values: ['auto', 'day'],
      value: 'auto',
      puts: { auto: omit, day: 'day' },
    },
  ],
  notes: [
    "xAxis.timeZone takes an IANA name: the ticks, the tooltip's title, the live region and the table are written in that zone, and a date string with no offset is read as a time there. Left out, the chart is in UTC, or in local time with utc: false; utc and timeZone together throw.",
    'The times here end in Z, so each row keeps its instant: the ticks move to the hours and midnights of the zone, and the text is written in it.',
    "unit: 'day' puts the ticks on midnights and writes the tooltip's title as a date with no time of day; left out, the title has a time unless the rows are daily.",
  ],
});
