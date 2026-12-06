import { upTo } from '../marks/common.js';
import type { Hit, Internals, Mark, Sample } from '../types.js';
import type { Grouped } from './tooltip.js';

type Mode<M> = Extract<Grouped, { mode: M }>;

/** A line of a tooltip in mode 'x': the mark's label, its value as text, and its colour. */
type Line = { label: string; value: string; color: string };
/** One value of what is hit in mode 'nearest', under its header. */
export type Cell = { header: string; value: string };

/** What a sample reads as in real units: a band's thickness, else its value. */
export function reading(chart: Internals, k: Mark, s: number | Sample | undefined) {
  const on = chart.yAxis(k);
  return typeof s === 'number'
    ? chart.real(on, s)
    : s && (s.band ? chart.real(on, s.y2) - chart.real(on, s.y1) : chart.real(on, s.value ?? s.y2));
}

const one = (k: Mark) => k.channels.x.length === 1 && k.channels.y.length === 1;
/** Whether a mark's rows can be read: it gives `rows`, or has one x and one y. */
export const readable = (k: Mark) => !!k.rows || one(k);
/** The x of each of a mark's rows: its `rows`, else its one x column when it has one x and one y. */
export const xsOf = (k: Mark) => k.rows?.x ?? (one(k) ? k.channels.x[0]! : []);
/** What row i of a mark shows, read as a sample is. */
export const sampleOf = (k: Mark, i: number) => (k.rows ? k.rows.at(i) : k.channels.y[0]![i]);

/** A labelled mark's line for this sample: its reading, else a dash, as the value. */
export function lineOf(
  chart: Internals,
  t: Mode<'x'>,
  k: Mark,
  s: number | Sample | undefined,
  row?: number,
  paired?: (group: string) => number | undefined,
): Line {
  const value = reading(chart, k, s);
  const label = k.label!;
  return {
    label,
    value: value === undefined ? '–' : t.value(value, chart.yAxis(k), label, k.group ?? label, row, paired),
    color: k.color,
  };
}

/**
 * The text at x, in the marks' space as the tooltip shows it there: a title, then a line for each
 * shown mark with a label that reads its value at x. Every mark's reading is left in samples. The mark of
 * `own` reads that row's own value, so two rows at one x read apart, and the other marks are paired with it. A mark read `atRows` gives its last row at x,
 * and no line where it has none or that row has no value.
 */
export function atX(
  chart: Internals,
  t: Mode<'x'>,
  x: number,
  samples?: Map<Mark, number | Sample | undefined>,
  own?: { mark: Mark; row: number },
): { title: string; rows: Line[] } {
  // First: a title may note the x that the values after it read.
  const title = t.title(chart.real('x', x));
  const rows: Line[] = [];
  const paired = own && ((g: string) => (g === (own.mark.group ?? own.mark.label) ? own.row : undefined));
  for (const k of chart.marks()) {
    if (!k.sampleAtX) continue;
    const s = k.sampleAtX(x);
    samples?.set(k, s);
    if (k.label === undefined) continue;
    if (k === own?.mark) rows.push(lineOf(chart, t, k, sampleOf(k, own.row), own.row));
    else if (!k.atRows) rows.push(lineOf(chart, t, k, s));
    else {
      const xs = xsOf(k);
      const i = upTo(xs, x) - 1;
      const v = xs[i] === x ? sampleOf(k, i) : undefined;
      if (typeof v === 'number' ? Number.isFinite(v) : v) rows.push(lineOf(chart, t, k, v, i, paired));
    }
  }
  return { title, rows };
}

/** What is hit, in mode 'nearest': the tooltip's text, its colour, and its values as cells; text an app wrote is one cell. */
export function nearest(chart: Internals, t: Mode<'nearest'>, hit: Hit & { mark: Mark }) {
  // A mark made of named parts, such as slices, is spoken for by the part that was hit.
  const part = hit.row === undefined ? undefined : hit.mark.entries?.[hit.row];
  const { label = '', color } = part ?? hit.mark;
  const args = [
    label,
    chart.real('x', hit.x),
    chart.real(chart.yAxis(hit.mark), hit.value ?? hit.y),
    hit.row,
    hit.mark.group ?? label,
  ] as const;
  const text = t.text(...args);
  return {
    text,
    color: hit.color ?? color,
    cells: () => t.cells?.(...args) ?? [{ header: '', value: text }],
  };
}
