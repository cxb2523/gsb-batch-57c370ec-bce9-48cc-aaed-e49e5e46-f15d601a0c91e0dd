import { fn, type Rows } from '../tree';
import { seeded } from './seeded';

const noise = seeded(21);

const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

// CLDR 48's regions whose week does not start on Monday, for engines with no week info (Firefox).
const SUNDAY =
  'AG AS BD BR BS BT BW BZ CA CO DM DO ET GT GU HK HN ID IL IN IS JM JP KE KH KR LA MH MM MO MT MX MZ NI NP PA PE PH PK PR PT PY SA SG SV TH TT TW UM US VE VI WS YE ZA ZW';
const SATURDAY = 'AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY';

const source = `(rows, locale) => {
  const days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  let first = 6;
  try {
    const tag = new Intl.Locale(locale);
    const fw = /-u(?:-\\w{2,8})*?-fw-(mon|tue|wed|thu|fri|sat|sun)\\b/.exec(tag.toString().replace(/-x-.*/, ''))?.[1];
    const info = Object(tag).getWeekInfo?.() ?? Object(tag).weekInfo;
    const region = tag.maximize().region;
    first = fw
      ? days.indexOf(fw)
      : info
        ? info.firstDay - 1
        : !region || '${SUNDAY}'.split(' ').includes(region)
          ? 6
          : '${SATURDAY}'.split(' ').includes(region)
            ? 5
            : region === 'MV'
              ? 4
              : 0;
  } catch {}
  const order = [...days.slice(first), ...days.slice(0, first)];
  return [...rows].sort((a, b) => order.indexOf(a.day.toLowerCase()) - order.indexOf(b.day.toLowerCase()));
}`;

/**
 * The rows of each day together, from the first day of the week in the chart's locale: its -u-fw- key, else the
 * engine's week info for its region, else CLDR's, else Sunday. The page runs the very code it prints.
 */
// oxlint-disable-next-line typescript/no-implied-eval -- the page runs the exact code it prints, so the two cannot differ
export const byWeek = fn(source, new Function(`return ${source}`)() as (rows: Rows, locale: string) => Rows);

const hours = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'));

export const hourly = WEEK.flatMap(day =>
  hours.map((hour, h) => ({
    day,
    hour,
    requests: Math.round(
      (day === 'Sat' || day === 'Sun' ? 0.45 : 1) *
        (20 + 180 * Math.max(0, Math.sin((Math.PI * (h - 6)) / 16))) +
        noise() * 15,
    ),
  })),
);
