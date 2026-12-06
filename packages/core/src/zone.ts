const H = 36e5;
const D = 864e5;

/** A zone's clock: wall fields `[year, month from 0, day, hour, minute, second, ms]` of an instant and back. */
export type Calendar = {
  /** The zone's name as Intl gives it. */
  zone: string;
  fields(t: number): number[];
  /** The instant of wall fields, which overflow as Date's setters do; a skipped time moves forward by the gap, a repeated one is the earlier. */
  instant(p: readonly number[]): number;
  /** The wall clock minus UTC at an instant, in ms. */
  offset(t: number): number;
};

// Date.UTC and new Date(y, ...) read the years 0 to 99 as 1900 to 1999; the setters do not.
const wall = ([y, mo = 0, d = 1, h = 0, mi = 0, s = 0, ms = 0]: readonly number[]) => {
  const t = new Date(0);
  t.setUTCFullYear(y!, mo, d);
  return t.setUTCHours(h, mi, s, ms);
};

const UTC: Calendar = {
  zone: 'UTC',
  fields: t => {
    const d = new Date(t);
    return [
      d.getUTCFullYear(),
      d.getUTCMonth(),
      d.getUTCDate(),
      d.getUTCHours(),
      d.getUTCMinutes(),
      d.getUTCSeconds(),
      d.getUTCMilliseconds(),
    ];
  },
  instant: wall,
  offset: () => 0,
};

const local = (zone: string): Calendar => {
  const fields = (t: number) => {
    const d = new Date(t);
    return [
      d.getFullYear(),
      d.getMonth(),
      d.getDate(),
      d.getHours(),
      d.getMinutes(),
      d.getSeconds(),
      d.getMilliseconds(),
    ];
  };
  return {
    zone,
    fields,
    instant: ([y, mo = 0, d = 1, h = 0, mi = 0, s = 0, ms = 0]) => {
      const t = new Date(0);
      t.setFullYear(y!, mo, d);
      return t.setHours(h, mi, s, ms);
    },
    // getTimezoneOffset() drops the seconds of an offset such as a local mean time's; Date reads t as whole ms.
    offset: t => wall(fields(t)) - new Date(t).getTime(),
  };
};

function zoned(name: string): Calendar {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: name,
    hourCycle: 'h23',
    era: 'short',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  });
  const exact = (t: number) => {
    const s = Math.floor(t / 1e3) * 1e3;
    if (!(Math.abs(s) <= 8.64e15)) return Number.NaN;
    const p: Record<string, string> = {};
    for (const { type, value } of f.formatToParts(s)) p[type] = value;
    const y = +p.year!;
    return wall([p.era === 'BC' ? 1 - y : y, +p.month! - 1, +p.day!, +p.hour!, +p.minute!, +p.second!]) - s;
  };
  const offset = hourly(exact);
  return {
    zone: f.resolvedOptions().timeZone,
    fields: t => UTC.fields(t + offset(t)),
    instant: p => {
      const w = wall(p);
      if (!Number.isFinite(w)) return Number.NaN;
      return instants({ offset }, w)[0] ?? w - offset(w - D);
    },
    offset,
  };
}

/** `exact` read once per UTC hour whose two ends agree, and at each instant of an hour whose ends differ. */
export function hourly(exact: (t: number) => number): (t: number) => number {
  // Zones change offset inside a UTC hour (Lord Howe at :30), so an hour keeps one offset only where its ends agree.
  const hours = new Map<number, number>();
  return t => {
    if (!Number.isFinite(t)) return Number.NaN;
    const h = Math.floor(t / H);
    let o = hours.get(h);
    if (o === undefined) {
      const first = exact(h * H);
      o = first === exact(h * H + H - 1) ? first : Number.NaN;
      // ponytail: dropped whole past 100,000 hours (11 years), an LRU if a chart ever spans more.
      if (hours.size >= 1e5) hours.clear();
      hours.set(h, o);
    }
    return Number.isNaN(o) ? exact(t) : o;
  };
}

/** Every instant whose wall fields on a clock are those of UTC instant `w`, earliest first: two where a change repeats them, none where one skips them. */
export function instants({ offset }: Pick<Calendar, 'offset'>, w: number): number[] {
  // The offsets a day either side are those in force before and after any change at this wall time.
  const found = [offset(w - D), offset(w + D)].filter(o => offset(w - o) === o).map(o => w - o);
  return [...new Set(found)].sort((a, b) => a - b);
}

/** The zone the system's clock is in, read now: Intl keeps the zone it was made in. */
export const systemZone = () => new Intl.DateTimeFormat().resolvedOptions().timeZone;

const named = new Map<string, Calendar>();
/**
 * UTC for `true`, the system's zone for `false`, read at each call through Date's own getters, else the zone
 * named, which stays that zone when the system's moves. Throws a RangeError for a name Intl does not know.
 */
export function calendar(zone: boolean | string): Calendar {
  if (zone === true || zone === 'UTC') return UTC;
  if (zone === false) {
    const system = systemZone();
    return system === 'UTC' ? UTC : local(system);
  }
  let c = named.get(zone);
  if (!c) named.set(zone, (c = zoned(zone)));
  return c.zone === 'UTC' ? UTC : c;
}

/**
 * What an axis is in: its `timeZone`, checked, else UTC unless `utc` is false. `where` starts the message of
 * a throw, for both given or a zone Intl does not know.
 */
export function zoneFrom(where: string, utc: boolean | undefined, timeZone: unknown): boolean | string {
  if (timeZone === undefined) return utc !== false;
  if (utc !== undefined) throw new Error(`${where}utc and timeZone do not go together. Pass one of them.`);
  const unknown = () =>
    new Error(
      `${where}timeZone ${JSON.stringify(timeZone)} is not a time zone. Pass an IANA name such as 'Europe/Paris'.`,
    );
  if (typeof timeZone !== 'string') throw unknown();
  try {
    return calendar(timeZone).zone;
  } catch {
    throw unknown();
  }
}
