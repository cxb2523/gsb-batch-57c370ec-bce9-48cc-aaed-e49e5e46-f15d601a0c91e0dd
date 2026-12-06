import { requests } from './data/requests';
import { example } from './define';

export default example({
  id: 'keyboard-table',
  title: 'Keyboard access and a data table',
  summary:
    'Thirty made-up days of requests that a keyboard can step through, read aloud by a screen reader, and show as a table.',
  group: 'Line',
  tags: ['time'],
  chart: 'lineChart',
  data: { file: 'requests.json', rows: requests },
  props: { table: true },
  switches: [],
  notes: [
    'Tab focuses the plot. Left and right arrows step along x, Shift with an arrow one row at a time, Page Up and Page Down jump, Home and End go to the ends, and up and down change series. Escape lets go.',
    'A live region reads what the tooltip shows at the point, so a screen reader says the date and each value.',
    'table: true adds a View data button, hidden until Tab reaches it, that shows the values as a table, 100 rows a page.',
    'a11y is on by default in every chart from data; a11y: false turns it off.',
  ],
});
