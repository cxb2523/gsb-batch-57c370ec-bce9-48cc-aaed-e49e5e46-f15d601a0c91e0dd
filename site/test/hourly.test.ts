import { afterEach, expect, test } from 'vitest';
import { byWeek, hourly } from '../src/examples/data/hourly';
import type { Rows } from '../src/examples/tree';

const proto = Intl.Locale.prototype;
const own = ['getWeekInfo', 'weekInfo'].map(k => [k, Object.getOwnPropertyDescriptor(proto, k)] as const);
afterEach(() =>
  own.forEach(([k, d]) =>
    d ? Object.defineProperty(proto, k, d) : delete (proto as unknown as Record<string, unknown>)[k],
  ),
);
const removeWeekInfo = () => {
  for (const [k] of own) delete (proto as unknown as Record<string, unknown>)[k];
};

const days = (rows: Rows) => [...new Set(rows.map(r => r.day))];
const key = (r: Rows[number]) => [r.day, r.hour, r.requests].join(' ');
// The printed code's byWeek, run as the reader's copy runs it.
const printed = (
  (await import(
    /* @vite-ignore */ `data:text/javascript,export default ${encodeURIComponent(byWeek.source)}`
  )) as {
    default: (rows: Rows, locale: string) => Rows;
  }
).default;
const first = (locale: string) => {
  const [page, code] = [byWeek.impl(hourly, locale), printed(hourly, locale)];
  expect(code, locale).toEqual(page);
  return days(page)[0];
};

// Each step of the order: the -u-fw- key, the engine's week info for the region, CLDR's, then Sunday.
const FIRST = {
  'en-US': 'Sun',
  en: 'Sun',
  'en-GB': 'Mon',
  ru: 'Mon',
  'zh-CN': 'Mon',
  zh: 'Mon',
  'he-IL': 'Sun',
  'ar-EG': 'Sat',
  'dv-MV': 'Fri',
  'en-US-u-fw-mon': 'Mon',
  'en-GB-u-fw-sun': 'Sun',
  'ar-EG-u-ca-islamic-fw-mon': 'Mon',
  'en-US-u-ca-gregory-fw-sat': 'Sat',
  'en-US-u-fw-xyz': 'Sun',
  'en-US-x-u-fw-mon': 'Sun',
  'en-GB-x-u-fw-sun': 'Mon',
  'en-US-u-fw-mon-x-u-fw-sun': 'Mon',
  und: 'Sun',
  '': 'Sun',
  'not a tag': 'Sun',
  'x-private': 'Sun',
};

test("the page runs the printed code, which starts on the locale's -u-fw- day, else its region's first day, else Sunday, with or without the engine's week info", () => {
  expect(String(byWeek.impl)).toBe(byWeek.source);
  const firsts = () => Object.keys(FIRST).map(first);
  expect(firsts()).toEqual(Object.values(FIRST));
  expect(days(byWeek.impl(hourly, 'dv-MV'))).toEqual(['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu']);
  // The engine's region is the -u-rg- key's, and a tag with no region is the world's.
  expect([first('en-US-u-rg-gbzzzz'), first('zxx')]).toEqual(['Mon', 'Mon']);
  removeWeekInfo();
  expect(new Intl.Locale('en-US')).not.toHaveProperty('getWeekInfo');
  expect(firsts()).toEqual(Object.values(FIRST));
  expect([first('en-US-u-rg-gbzzzz'), first('zxx')]).toEqual(['Sun', 'Sun']);
});

test('the printed code reads weekInfo where the engine has it in place of getWeekInfo(), behind the -u-fw- key', () => {
  delete (proto as unknown as Record<string, unknown>).getWeekInfo;
  Object.defineProperty(proto, 'weekInfo', { configurable: true, get: () => ({ firstDay: 7 }) });
  expect([first('en-GB'), first('en-GB-u-fw-tue')]).toEqual(['Sun', 'Tue']);
});

const tags = Object.keys(FIRST);

test('hourly, as hourly.json, starts on Monday; byWeek and its printed code move whole days and keep each value', () => {
  expect(days(hourly)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  expect(hourly).toHaveLength(7 * 24);
  const check = () => {
    for (const locale of tags) {
      const [drawn, code] = [byWeek.impl(hourly, locale), printed(hourly, locale)];
      expect([locale, days(drawn)[0]]).toEqual([locale, FIRST[locale as keyof typeof FIRST]]);
      expect(code, locale).toEqual(drawn);
      expect(drawn.map(key).sort()).toEqual(hourly.map(key).sort());
      expect(drawn.slice(0, 24).map(r => r.hour)).toEqual(hourly.slice(0, 24).map(r => r.hour));
    }
  };
  check();
  removeWeekInfo();
  check();
  expect([byWeek.impl([], 'en-US'), printed([], 'en-US')]).toEqual([[], []]);
});
