import { context } from './blank.js';
import { windowOf } from './color.js';
import type { Room } from './types.js';
import type { Calendar } from './zone.js';

/** A chart's font: its size in CSS pixels, the width of a string written in it, and the same size in another family. */
export type Font = { size: number; width: (s: string) => number; in(family: string): Font };

const PLAIN = /^[\d\s.,:%+−-]*$/;
const pens = new WeakMap<Document, CanvasRenderingContext2D | null>();

export const estimated = (s: string, size = 12) => (s.length * 7 * size) / 12;

/**
 * Widths in one family and size, measured on a canvas of `doc` and kept. Plain numbers are estimated, as the first
 * measurement on a page costs about 3 ms (13 ms at 4x CPU slowdown, measured 2026-11-25), which a chart of numbers
 * alone should not pay.
 */
export function fontOf(
  doc: Document | undefined,
  family: string,
  size = 12,
  exact = false,
  added?: () => void,
) {
  const css = `${size}px ${family}`;
  const widths = new Map<string, number>();
  const others = new Map<string, ReturnType<typeof fontOf>>();
  const measure = (s: string) => {
    if (!doc) return undefined;
    let pen = pens.get(doc);
    if (pen === undefined) pens.set(doc, (pen = context(doc.createElement('canvas'))));
    if (!pen) return undefined;
    pen.font = css;
    return pen.measureText(s).width;
  };
  return {
    family,
    size,
    width: (s: string) => {
      if (!exact && PLAIN.test(s)) return estimated(s, size);
      let w = widths.get(s);
      if (w === undefined) {
        w = measure(s);
        if (w === undefined) w = estimated(s, size);
        else added?.();
        if (widths.size >= 4096) widths.clear();
        widths.set(s, w);
      }
      return w;
    },
    /** Another family at this size, as a label in a font of its own; its numbers are measured too, as no estimate is in it. */
    in(f: string) {
      let other = others.get(f);
      if (!other) others.set(f, (other = fontOf(doc, f, size, true, added)));
      return other;
    },
    /** Measures again what was measured, as a font that has loaded since changes it; whether any width changed. */
    remeasure() {
      let changed = false;
      for (const [s, w] of widths) {
        const now = measure(s) ?? w;
        changed ||= now !== w;
        widths.set(s, now);
      }
      for (const other of others.values()) changed = other.remeasure() || changed;
      return changed;
    },
  };
}

let base: Font | undefined;
/** The width in 12px system-ui on this page, for a room that names no font. */
export const textWidth = (s: string) =>
  // oxlint-disable-next-line no-restricted-globals -- only for a scale called with no chart, which has no document of its own
  (base ??= fontOf(typeof document === 'undefined' ? undefined : document, 'system-ui,sans-serif')).width(s);

export const widthIn = (room?: Room) => room?.font?.width ?? textWidth;

const handed = new WeakMap<Element, CSSStyleDeclaration>();
/** The computed style of el, which the next font read of a chart on el takes instead of reading its own. */
export function styleOf(el: Element) {
  const style = windowOf(el).getComputedStyle(el);
  handed.set(el, style);
  return style;
}
/** The font of a chart on el, from the style styleOf last read on it, if not yet taken. */
export function fontAt(el: Element) {
  const style = handed.get(el) ?? windowOf(el).getComputedStyle(el);
  handed.delete(el);
  return fontFrom(style);
}

const warned = new Set<string>();
/** The family a chart's element has, and the size `--swiftplot-font-size` gives it: 12px unless a length in px. */
export function fontFrom(style: CSSStyleDeclaration) {
  const token = style.getPropertyValue('--swiftplot-font-size').trim();
  const px = /^\+?(\d*\.)?\d+(e[+-]?\d+)?px$/i.test(token) ? parseFloat(token) : NaN;
  const ok = px > 0 && px < Infinity;
  if (token && !ok && !warned.has(token)) {
    warned.add(token);
    console.warn(`swiftplot: --swiftplot-font-size "${token}" is not a length in px; 12px is used`);
  }
  return { family: style.fontFamily || 'sans-serif', size: ok ? px : 12 };
}

export type Locale = string | readonly string[] | undefined;

// ponytail: a new Intl.NumberFormat on each call, several per repaint with a locale; keep one per chart if a profile shows it.
/** Every digit String writes, in the locale's separators; String itself with no locale. */
export const numberText = (locale: Locale): ((v: number) => string) =>
  locale !== undefined
    ? // oxlint-disable-next-line typescript/unbound-method -- format is a getter that returns a bound function; the arrow costs plot-line its 15.6 KB
      new Intl.NumberFormat(locale as string[], { maximumSignificantDigits: 21 }).format
    : String;

const dated = new Map<string, Intl.DateTimeFormat>();
/** A timestamp as these fields in the locale and the clock's zone; one formatter per locale, zone and fields. */
export function dateText(
  locale: Locale,
  clock: Calendar,
  fields: Intl.DateTimeFormatOptions,
): (t: number) => string {
  const formatter = (options: Intl.DateTimeFormatOptions) => {
    const key = JSON.stringify([locale, options]);
    let f = dated.get(key);
    if (!f) dated.set(key, (f = new Intl.DateTimeFormat(locale as string[], options)));
    return f;
  };
  const options = { ...fields, timeZone: clock.zone };
  const f = formatter(options);
  return t => {
    const d = new Date(t);
    // Intl throws on a time Date cannot hold, which the English text writes as NaN.
    if (Number.isNaN(d.getTime())) return '';
    // Without an era Intl writes 1 BC (year 0) and 1 AD alike, where the English text writes the sign.
    const bc = fields.year && clock.fields(t)[0]! < 1;
    return (bc ? formatter({ ...options, era: 'short' }) : f).format(t);
  };
}

/** A share from 0 to 1 as a whole percent. */
export const percent = (locale: Locale) => (share: number) =>
  locale !== undefined
    ? new Intl.NumberFormat(locale as string[], { style: 'percent' }).format(Math.round(share * 100) / 100)
    : `${Math.round(share * 100)}%`;

export const widest = (labels: Iterable<string>, width: (s: string) => number) => {
  let w = 0;
  for (const l of labels) w = Math.max(w, width(l));
  return w;
};
