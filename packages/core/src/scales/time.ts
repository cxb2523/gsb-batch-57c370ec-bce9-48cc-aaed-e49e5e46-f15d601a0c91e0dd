import { closed, niceStep, slot, spaced, thin } from '../scale.js';
import { dateText, estimated, widest as widestOf, widthIn, type Locale } from '../text.js';
import { calendar, hourly, instants, zoneFrom, type Calendar } from '../zone.js';
import type { Axis, Resolved, Room } from '../types.js';

const UNITS = ['year', 'month', 'day', 'hour', 'minute', 'second'] as const;
export type TimeAxis = Axis & {
  /** Whether tick boundaries and labels are in UTC rather than the browser's zone; `timeZone`, where set, decides instead. */
  utc: boolean;
  /** The IANA zone of tick boundaries and labels. */
  timeZone?: string;
  /** Ticks every this many units. */
  every?: number;
  /** The unit whose boundaries the ticks fall on. */
  unit?: (typeof UNITS)[number];
};
export type TimeOptions = {
  /** The axis title; an empty string shows none. */
  label: string;
  /** Millisecond timestamps; the extent of the data when omitted. */
  domain?: [number, number];
  /** Tick boundaries and labels in UTC (the default) or in the browser's zone. */
  utc?: boolean;
  /** Tick boundaries and labels in this IANA zone, such as `'Europe/Paris'`, in place of `utc`; both given, or a name the browser does not know, throws. */
  timeZone?: string;
  /** The text of each tick, from its timestamp; left out, the chart's `locale`, else English month names and a 24-hour clock. */
  format?: Axis['format'];
  /** Which marks the extent is taken from, as on any axis. @default 'shown' */
  fit?: Axis['fit'];
} & (
  | {
      /**
       * Ticks on the boundaries of this unit. Left out, the step is chosen for the span shown. A unit
       * that would give 990 ticks or more across what is shown gives way to that chosen step.
       */
      unit: (typeof UNITS)[number];
      /** Ticks every this many units, counted from the start of the next larger unit; 1 when left out. */
      every?: number;
    }
  | { unit?: undefined; every?: undefined }
);

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const S = 1e3;
const MIN = 6e4;
const H = 36e5;
const D = 864e5;
const Y = 365 * D;
const UNIT_MS = [Y, 30 * D, D, H, MIN, S];
// [field, count, approximate ms], field indexing [year, month, day, hour, minute, second].
// ponytail: nothing finer than a second.
const STEPS = [
  [5, 1, S],
  [5, 5, 5 * S],
  [5, 15, 15 * S],
  [5, 30, 30 * S],
  [4, 1, MIN],
  [4, 5, 5 * MIN],
  [4, 15, 15 * MIN],
  [4, 30, 30 * MIN],
  [3, 1, H],
  [3, 3, 3 * H],
  [3, 6, 6 * H],
  [3, 12, 12 * H],
  [2, 1, D],
  [2, 2, 2 * D],
  [2, 7, 7 * D],
  [1, 1, 30 * D],
  [1, 3, 91 * D],
  [1, 6, 182 * D],
] as const;

const pad = (n: number) => String(n).padStart(2, '0');

const CLOCK = { hour: 'numeric', minute: '2-digit' } as const;
const DAY = { day: 'numeric', month: 'short' } as const;
const FIELDS: Intl.DateTimeFormatOptions[] = [
  { year: 'numeric' },
  { month: 'short', year: 'numeric' },
  DAY,
  CLOCK,
  CLOCK,
  { ...CLOCK, second: '2-digit' },
];

// English month names and a 24-hour clock unless the axis has a format or the chart a locale.
function label(p: number[], field: number, t: number, clock: Calendar, locale: Locale) {
  const [y, mo, d, h, mi, s] = p;
  if (locale !== undefined)
    return dateText(locale, clock, field === 3 || field === 4 ? (h || mi ? CLOCK : DAY) : FIELDS[field]!)(t);
  const day = `${MONTHS[mo!]} ${d}`;
  if (field === 0) return String(y);
  if (field === 1) return mo ? MONTHS[mo]! : String(y);
  if (field === 2) return day;
  if (field === 5) return `${pad(h!)}:${pad(mi!)}:${pad(s!)}`;
  return h || mi ? `${pad(h!)}:${pad(mi!)}` : day;
}

function resolve(
  axis: TimeAxis,
  extent: () => [number, number],
  room?: Room,
  _number?: unknown,
  locale?: Locale,
): Resolved {
  closed(axis.domain, 'time() domain', 'dates');
  const { lo, hi, ticks, fixed, keep } = stepped(
    axis,
    typeof axis.domain === 'string' ? extent() : axis.domain,
    locale,
    room,
  );
  const widest = widestOf(
    ticks.map(t => t.label),
    axis.format || locale !== undefined ? widthIn(room) : s => estimated(s, room?.font?.size),
  );
  return {
    lo,
    hi,
    ticks: fixed ? spaced(ticks, widest, room, (t, _, k) => keep(t.value, k)) : thin(ticks, widest, room),
  };
}

function stepped(
  axis: TimeAxis,
  [lo, hi]: [number, number],
  locale: Locale,
  room?: Room,
): Resolved & { fixed: boolean; keep: (t: number, k: number) => boolean } {
  if (lo === hi) [lo, hi] = [lo - S, hi + S];
  const span = hi - lo;
  // A time label is about seven characters, so one fits every 64 px along x.
  const max = room ? Math.max(1, Math.min(10, Math.floor(room.length / slot(48, room)))) : 10;
  const unit = UNITS.indexOf(axis.unit!);
  const n = Math.floor(axis.every ?? 1);
  const every = Number.isSafeInteger(n) && n >= 1 ? n : 1;
  const fixed = unit >= 0 && span / (every * UNIT_MS[unit]!) < 990;
  // A step that does not divide its period ticks more often than it says, so a unit gives way at its 991st tick.
  const cap = fixed ? 991 : 1000;
  const [field, count] = fixed
    ? [unit, every]
    : (STEPS.find(s => span / s[2] <= max) ?? [0, Math.max(1, niceStep(span / Y, max))]);
  const clock = calendar(axis.timeZone ?? axis.utc);
  const read = (t: number) => clock.fields(t).slice(0, 6);
  const text = (p: number[], t: number) => axis.format?.(t) ?? label(p, field, t, clock, locale);

  const ticks: Resolved['ticks'] = [];
  const done = (): ReturnType<typeof stepped> =>
    fixed && ticks.length === cap
      ? stepped({ ...axis, unit: undefined }, [lo, hi], locale, room)
      : { lo, hi, ticks, fixed, keep };
  // Date holds instants within 8.64e15 ms of 1970, so ticks are looked for only there.
  const start = Math.max(lo, -8.64e15);
  const stop = Math.min(hi, 8.64e15);
  const from = field === 2 ? 1 : 0;
  // Thinned to every k-th step: within each period of the next larger unit, the multiples of k at least k
  // steps before the next period. When k steps outlast the shortest period, only the first of every m-th
  // period counted from 1970, m periods being at least k steps. Either way the pick depends on the tick alone.
  const shortest = [Infinity, 12, 28, 24, 60, 60][field]!;
  const keep = (t: number, k: number) => {
    if (k === 1) return true;
    const p = read(t);
    const index = (p[field]! - from) / count;
    if (k * count > shortest) {
      const day = calendar(true).instant([p[0]!, p[1]!, p[2]!]) / D;
      const period = [0, p[0]!, p[0]! * 12 + p[1]!, day, day * 24 + p[3]!, (day * 24 + p[3]!) * 60 + p[4]!][
        field
      ]!;
      return index === 0 && period % Math.ceil((k * count) / shortest) === 0;
    }
    const end = [Infinity, 12, read(clock.instant([p[0]!, p[1]! + 1, 0, 0, 0, 0]))[2]! + 1, 24, 60, 60][
      field
    ]!;
    return index % k === 0 && end - p[field]! >= k * count;
  };
  const floor = (p: number[]) => {
    for (let i = field + 1; i < 6; i++) p[i] = i === 2 ? 1 : 0;
    p[field] = from + Math.floor((p[field]! - from) / count) * count;
    return p;
  };
  if (!(start <= stop)) return done();
  if (field > 2) {
    // Ticks are the instants in [lo, hi] that read as an aligned wall time; at offset o they read inside
    // [lo + o, hi + o]. Offsets a day in from each end catch a change whose other offset is seen at neither.
    const big = UNIT_MS[field - 1]!;
    const top = big / UNIT_MS[field]!;
    const step = count < top ? count * UNIT_MS[field]! : Math.floor(count / top) * big;
    // The system zone's clock reads Date at every call; a walk asks the same hours many times.
    const offset = hourly(t => clock.offset(t));
    const anchor = Math.floor((start + offset(start)) / big) * big;
    const next = (w: number) => {
      const base = count < top ? Math.floor(w / big) * big : anchor;
      const v = base + Math.ceil((w - base) / step) * step;
      return count >= top || v - base < big ? v : base + big;
    };
    const offsets = new Set([start, Math.min(stop, start + D), Math.max(start, stop - D), stop].map(offset));
    const values = new Set<number>();
    let w = -Infinity;
    for (const o of [...offsets].filter(o => !Number.isNaN(o)).sort((a, b) => a - b))
      for (w = next(Math.max(w, start + o)); w <= stop + o && values.size < cap;) {
        for (const t of instants({ offset }, w)) if (t >= start && t <= stop) values.add(t);
        const v = next(w + 1);
        if (!(v > w)) break;
        w = v;
      }
    for (const t of [...values].sort((a, b) => a - b).slice(0, cap)) {
      const p = read(t);
      if (p.every(Number.isFinite)) ticks.push({ value: t, label: text(p, t) });
    }
    return done();
  }

  // Each step goes through Date, which is what keeps months and leap years right.
  let p = floor(read(start));
  if (field === 2 && count === 7 && !fixed) {
    p[2]! -= (new Date(calendar(true).instant(p)).getUTCDay() + 6) % 7;
    p = read(clock.instant(p));
  }
  for (let t = clock.instant(p); t <= stop && ticks.length < cap;) {
    // Steps of days restart with each month and of months with each year, so they stay on the same
    // days and months; a day closer than a step to the next month's first is dropped.
    const monthly = field === 2 && (fixed || count !== 7);
    const [year, month] = p;
    const ahead = [...p];
    ahead[field]! += count;
    const next = clock.instant(ahead);
    const first = monthly ? clock.instant([year!, month! + 1, 1, 0, 0, 0]) : Infinity;
    if (t >= start && !(p[2] !== 1 && next > first)) ticks.push({ value: t, label: text(p, t) });
    p = read(Math.min(next, first));
    // Where a zone skips midnight the boundary lands at 01:00; the next one must not inherit that hour.
    p[3] = p[4] = p[5] = 0;
    if (field === 1 && p[0] !== year) p[1] = 0;
    t = clock.instant(p);
  }
  return done();
}

/** An axis of millisecond timestamps, ticked on calendar boundaries and labelled as dates and times. */
export const time = ({
  label,
  domain,
  utc = true,
  utc: given,
  timeZone,
  every,
  unit,
  format,
  fit,
}: TimeOptions): TimeAxis => ({
  domain: domain ?? 'data',
  label,
  utc,
  ...(timeZone !== undefined && { timeZone: zoneFrom('time(): ', given, timeZone) as string }),
  every,
  unit,
  format,
  fit,
  scale: resolve,
});
