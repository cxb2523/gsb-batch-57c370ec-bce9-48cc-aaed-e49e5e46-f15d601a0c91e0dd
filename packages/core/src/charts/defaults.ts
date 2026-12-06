import { windowOf } from '../color.js';
import { equal } from '../equal.js';
import { nextFrame } from '../features/unprinted.js';
import { palette, paletteDark } from '../paint.js';
import { dateText, styleOf } from '../text.js';
import { dark, light, type Theme } from '../theme.js';
import { calendar, type Calendar } from '../zone.js';
import type { Col, Span } from '../types.js';
import type { Context } from './controller.js';
import type { Kind } from './source.js';
import type { Base, PerSeries, XAxisProps } from './types.js';

export const DAY = 864e5;

const numbers = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
export const formatNumber = (v: number) => numbers.format(v);
/** An easy chart's values: two decimals at most, in the locale's separators. */
export function numbersIn(locale: Base['locale']) {
  if (!locale) return formatNumber;
  const f = new Intl.NumberFormat(locale as string[], { maximumFractionDigits: 2 });
  return (v: number) => f.format(v);
}

export const numberOptions = (format: unknown): format is Intl.NumberFormatOptions =>
  typeof format === 'object' && format !== null;

/** Format options as a function, made again only when the locale or the options change in value. */
export function formatter(
  where: string,
  options: Intl.NumberFormatOptions,
  locale: Base['locale'],
  memo: Context['memo'],
): (v: number) => string {
  const kept = memo<{ given?: unknown; made?: (v: number) => string }>(where, [], () => ({}));
  // Intl reads options by lookup, so inherited, non-enumerable or getter-backed ones are read afresh, not compared.
  const plain =
    Object.getPrototypeOf(options) === Object.prototype &&
    Object.values(Object.getOwnPropertyDescriptors(options)).every(d => d.enumerable && 'value' in d);
  const given = plain && [Array.isArray(locale) ? [...locale] : locale, { ...options }];
  if (given && kept.made && equal(kept.given, given)) return kept.made;
  let f: Intl.NumberFormat;
  try {
    f = new Intl.NumberFormat((locale as string[] | undefined) || 'en-US', options);
  } catch (e) {
    try {
      new Intl.NumberFormat('en-US', options);
    } catch (bad) {
      throw new Error(`${where} takes options Intl.NumberFormat accepts: ${(bad as Error).message}`);
    }
    throw e;
  }
  kept.given = given;
  return (kept.made = (v: number) => f.format(v));
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

/** Whether f holds for every finite time of the columns, stopping at the first that fails. */
function every(columns: readonly Col[], f: (t: number) => boolean): boolean {
  for (const xs of columns)
    for (let i = 0; i < xs.length; i++) if (Number.isFinite(xs[i]) && !f(xs[i]!)) return false;
  return true;
}

/** No two instants on one date in the zone, and either one wall clock or whole days apart in time. */
function daily(columns: readonly Col[], clock: Calendar): boolean {
  let t0: number | undefined;
  let w0 = 0;
  let byTime = true;
  let byWall = true;
  const dates = new Map<number, number>();
  return every(columns, t => {
    const w = t + clock.offset(t);
    if (t0 === undefined) [t0, w0] = [t, w];
    byTime &&= (t - t0) % DAY === 0;
    byWall &&= (w - w0) % DAY === 0;
    const date = Math.floor(w / DAY);
    if (!(byTime || byWall) || (dates.get(date) ?? t) !== t) return false;
    dates.set(date, t);
    return true;
  });
}

const DATES = new Set(['year', 'month', 'day']);

/**
 * A title for each time of the columns: a date alone when they are daily, or when `step` is a day or coarser,
 * else with the time; `'midnight'` writes a date alone only when every time is at midnight, as names do.
 */
export function timeTitle(
  columns: readonly Col[],
  zone: boolean | string,
  distinct = false,
  locale?: Base['locale'],
  step?: XAxisProps['unit'] | 'midnight',
): (t: number) => string {
  const clock = calendar(zone);
  const utc = clock.zone === 'UTC';
  const midnight = (t: number) => {
    if (utc) return t % DAY === 0;
    const [, , , h, mi, s, ms] = clock.fields(t);
    return !h && !mi && !s && !ms;
  };
  const dateOnly =
    step === 'midnight' ? every(columns, midnight) : step ? DATES.has(step) : daily(columns, clock);
  const times = new Set<number>();
  // A unit of a day or more writes several times of one date alike, whatever their offsets.
  const byDate = dateOnly && (utc || step !== 'midnight');
  if (distinct && !byDate) every(columns, t => !!times.add(t));
  const offsets = Array.from(times, t => [t, clock.offset(t)] as const);
  // A fold's two times share a wall time; their offsets tell them apart.
  const collide = (unit: number) =>
    new Set(offsets.map(([t, o]) => `${Math.floor((t + o) / unit)} ${o}`)).size < times.size;
  const width = !collide(6e4) ? 5 : !collide(1e3) ? 8 : 12;
  const unit = dateOnly ? DAY : width === 5 ? 6e4 : width === 8 ? 1e3 : 1;
  const walls = new Map<number, number>();
  let zoned = false;
  if (!utc && !byDate)
    for (const [t, offset] of offsets) {
      const wall = Math.floor((t + offset) / unit);
      zoned ||= (walls.get(wall) ?? offset) !== offset;
      walls.set(wall, offset);
    }
  if (locale !== undefined) {
    return dateText(locale, clock, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      ...(!dateOnly && { hour: '2-digit', minute: '2-digit' }),
      ...(!dateOnly && width > 5 && { second: '2-digit' }),
      ...(!dateOnly && width > 8 && { fractionalSecondDigits: 3 }),
      ...(zoned && { timeZoneName: 'shortOffset' }),
    });
  }
  const suffix = (t: number) => {
    if (!zoned) return '';
    const offset = clock.offset(t) / 6e4;
    const size = Math.abs(offset);
    return ` UTC${offset < 0 ? '-' : '+'}${pad(Math.floor(size / 60))}:${pad(Math.floor(size % 60))}`;
  };
  return t => {
    const [y, mo, day, h, mi, s, ms] = clock.fields(t) as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    const date = `${y < 0 ? '-' : ''}${pad(Math.abs(y), 4)}-${pad(mo + 1)}-${pad(day)}`;
    const time = dateOnly ? '' : ` ${`${pad(h)}:${pad(mi)}:${pad(s)}.${pad(ms, 3)}`.slice(0, width)}`;
    return `${date}${time}${suffix(t)}`;
  };
}

export const namesOf = (
  kind: Kind | 'index',
  categories: readonly string[] | undefined,
  columns: readonly Col[],
  zone: boolean | string,
  locale: Base['locale'],
): ((v: number) => string) =>
  kind === 'text'
    ? v => categories![v]!
    : kind === 'time'
      ? timeTitle(columns, zone, true, locale, 'midnight')
      : String;

export const bandTitle = (categories: readonly string[], x: number) =>
  categories[Math.min(Math.max(Math.round(x), 0), categories.length - 1)]!;

/** 0.6 of the smallest gap between distinct x, or of fallback where there is none. */
export function spacing(x: Col, fallback: number): { width: number; lone?: Span } {
  const at = Float64Array.from(x).sort();
  let gap = Infinity;
  for (let i = 1; i < at.length; i++) {
    const d = at[i]! - at[i - 1]!;
    if (d > 0 && d < gap) gap = d;
  }
  return gap < Infinity
    ? { width: gap * 0.6 }
    : {
        width: fallback * 0.6,
        // A candle or bar alone would otherwise fill the axis, whose extent is its width.
        ...(at.length &&
          Number.isFinite(at[0]) && { lone: [at[0]! - fallback / 2, at[0]! + fallback / 2] as Span }),
      };
}

export type ThemeProp = 'auto' | 'light' | 'dark' | Theme | undefined;

const MARKERS = ['data-theme', 'data-mantine-color-scheme', 'data-bs-theme', 'data-color-scheme'];

/** The scheme a page's switch put on its body or root: a class, or one of the attributes kits use. */
const marked = (doc: Document): Theme | undefined => {
  for (const e of [doc.body, doc.documentElement]) {
    const word = (e ? [...MARKERS.map(a => e.getAttribute(a)), ...e.classList] : []).find(
      w => w === 'dark' || w === 'light',
    );
    if (word) return word === 'dark' ? dark : light;
  }
  return undefined;
};

const SLOTS = ['text', 'muted', 'grid', 'surface', 'border'] as const;

/** A copy of base with the slots the variables set, base itself when they change none of them; last when equal to it. */
function overridden<T extends object>(base: T, set: [keyof T, string][], last: T | undefined): T {
  if (!set.length) return base;
  const next = Array.isArray(base) ? ([...base] as T) : { ...base };
  for (const [k, v] of set) next[k] = v as T[keyof T];
  return equal(base, next) ? base : last && equal(last, next) ? last : next;
}

/**
 * 'auto' reads the element's computed color-scheme, then a marker on the page's root, then the system
 * setting. One computed style of the element also gives the variables `--swiftplot-text`, `-muted`, `-grid`,
 * `-surface`, `-border` and `--swiftplot-color-1..8`, which replace those slots of the theme and the palette;
 * a Theme object is used as given. onChange fires, at most once a frame, when the root's or the body's attributes
 * change, whatever the prop, when the system setting flips, and at once on refresh().
 */
export function themeOf(
  el: Element,
  prop: ThemeProp,
  onChange: (theme: Theme, palette: readonly string[]) => void,
): { theme: Theme; palette: readonly string[]; refresh(): void; dispose(): void } {
  const win = windowOf(el);
  const doc = el.ownerDocument;
  let mq: MediaQueryList | undefined;
  let theme: Theme | undefined;
  let colors: readonly string[] | undefined;
  const listen = () => {
    resolve();
    onChange(theme!, colors!);
  };
  const resolve = () => {
    const style = styleOf(el);
    const base = schemeOf(style);
    const read = (name: string) => style.getPropertyValue(`--swiftplot-${name}`).trim();
    theme =
      typeof prop !== 'object'
        ? overridden(
            base,
            SLOTS.map((k): [keyof Theme, string] => [k, read(k)]).filter(([, v]) => v),
            theme,
          )
        : base;
    const list = base === dark ? paletteDark : palette;
    colors = overridden(
      list,
      list.map((_, i): [number, string] => [i, read(`color-${i + 1}`)]).filter(([, v]) => v),
      colors,
    );
  };
  const schemeOf = (style: CSSStyleDeclaration): Theme => {
    if (prop === 'light') return light;
    if (prop === 'dark') return dark;
    if (prop !== undefined && prop !== 'auto') return prop;
    const words = style.colorScheme.split(/\s+/);
    const [d, l] = [words.includes('dark'), words.includes('light')];
    if (d !== l) return d ? dark : light;
    const found = marked(doc);
    if (found || !d) return found ?? light;
    if (!mq) {
      mq = win.matchMedia?.('(prefers-color-scheme: dark)');
      mq?.addEventListener('change', listen);
    }
    return mq?.matches ? dark : light;
  };
  let cancel: (() => void) | undefined;
  const watch = new win.MutationObserver(() => {
    cancel ??= nextFrame(win, () => {
      cancel = undefined;
      listen();
    });
  });
  for (const e of [doc.documentElement, doc.body]) if (e) watch.observe(e, { attributes: true });
  resolve();
  return {
    theme: theme!,
    palette: colors!,
    refresh: listen,
    dispose: () => {
      watch.disconnect();
      cancel?.();
      mq?.removeEventListener('change', listen);
    },
  };
}

/** Each series' value: the object's own entry for its id, else the list's entry at its place, repeated, else `or`. */
export function bySeries<T>(
  given: PerSeries<T> | undefined,
  ids: number | readonly string[],
  or: (i: number) => T,
): T[] {
  const n = typeof ids === 'number' ? ids : ids.length;
  return Array.from({ length: n }, (_, i) => {
    const id = typeof ids === 'number' ? undefined : ids[i]!;
    const own = isList(given)
      ? given[i % given.length]
      : given && id !== undefined && Object.hasOwn(given, id)
        ? given[id]
        : undefined;
    return own ?? or(i);
  });
}

/** Runs a step of the core under the chart's name, which takes the place of a name its error starts with. */
export function asChart<T>(name: string, step: () => T): T {
  try {
    return step();
  } catch (e) {
    throw new Error(`${name}: ${(e as Error).message.replace(/^\w+: /, '')}`, { cause: e });
  }
}

/** The per-series prop as given, after a check that it is a list or an object by id. */
export function perSeries<T>(
  name: string,
  prop: string,
  given: PerSeries<T> | undefined,
): PerSeries<T> | undefined {
  if (given != null && typeof given !== 'object')
    throw new Error(`${name}: ${prop} takes a list, or an object by series id`);
  return given;
}

const isList = <T>(v: PerSeries<T> | undefined): v is readonly T[] => Array.isArray(v);

/** Series colours by id, or for `n` series by place; one left out keeps its slot of the palette. */
export function colorsFor(
  theme: Theme | undefined,
  colors: PerSeries<string> | undefined,
  ids: number | readonly string[],
  slots: readonly string[] = theme === dark ? paletteDark : palette,
): string[] {
  return bySeries(colors, ids, i => slots[i % slots.length]!);
}

/** Whether a y band runs top-down: a list of categories reads from the top, numbers and dates upward; `reverse` flips a list. */
export function topDown(name: string, listed: boolean, reverse: boolean | undefined): boolean {
  if (reverse && !listed) throw new Error(`${name}: yAxis.reverse applies to a text y`);
  return listed !== !!reverse;
}

/** Throws on `colors` by id where the chart has no series to key them by. */
export function listOnly(name: string, colors: PerSeries<string> | undefined, why: string): void {
  if (colors && !isList(colors))
    throw new Error(`${name}: colors by id does not apply, as ${why}; pass a list`);
}

/** The colour of a chart of one series. */
export function oneColor(
  name: string,
  theme: Theme | undefined,
  colors: PerSeries<string> | undefined,
  slots: readonly string[] | undefined,
): string {
  listOnly(name, colors, 'there is one series');
  return colorsFor(theme, colors, 1, slots)[0]!;
}
