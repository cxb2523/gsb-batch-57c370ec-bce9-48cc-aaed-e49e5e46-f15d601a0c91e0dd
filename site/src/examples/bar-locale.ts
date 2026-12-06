import { harvest } from './data/harvest';
import { example } from './define';
import { omit } from './tree';

export default example({
  id: 'bar-locale',
  title: 'Numbers and dates in a locale',
  summary:
    'A made-up harvest in tonnes by month, with the ticks, the months, the values on the bars and the tooltip written the way a reader of each locale writes them.',
  group: 'Bar',
  tags: ['compare', 'time'],
  chart: 'barChart',
  data: { file: 'harvest.json', rows: harvest },
  props: { text: { maximumFractionDigits: 0 } },
  switches: [
    {
      prop: 'locale',
      label: 'Locale',
      kind: 'choice',
      values: ['none', 'de-DE', 'fr-FR', 'en-IN'],
      value: 'de-DE',
      puts: { none: omit, 'de-DE': 'de-DE', 'fr-FR': 'fr-FR', 'en-IN': 'en-IN' },
    },
  ],
  notes: [
    'locale is a language tag, or a list of them, given to Intl: it sets the separators and the names of months, not the precision.',
    'Ticks, tooltip values, bin edges, shares, the ends of a colour strip and dates follow it: here each month is a category, written as that locale writes a date. A format function you pass does not.',
    'text takes Intl.NumberFormatOptions, as an axis’s format does: here whole tonnes, written in the locale, else in en-US.',
    'Left out, ticks are written as String writes them, other numbers as in en-US and dates as 2026-06-01.',
  ],
});
