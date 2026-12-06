import { closed, slot } from '../scale.js';
import { widest, widthIn } from '../text.js';
import type { Axis, Resolved, Room } from '../types.js';

export type BandAxis = Axis & {
  /** The categories in order; category i sits at i. */
  categories: readonly string[];
  /** Runs the categories the other way: on y, the first at the top. */
  reverse?: boolean;
};

function resolve({ categories, domain, reverse }: BandAxis, _extent: unknown, room?: Room): Resolved {
  closed(domain, 'band() domain', 'categories');
  const n = categories.length;
  const [a, b] =
    typeof domain === 'string' ? [0, n - 1] : reverse ? [Math.min(...domain), Math.max(...domain)] : domain;
  const [first, last] = [Math.max(0, Math.ceil(a)), Math.min(n - 1, Math.floor(b))];
  const shown = categories.slice(first, last + 1);
  // Every category is labelled when they fit; otherwise every second, third and so on.
  let every = Math.ceil(shown.length / 20) || 1;
  if (room) {
    // ponytail: only the 64 longest names by character count are measured, so a shorter name of
    // wider glyphs among more than that is missed; measure them all if that ever shows.
    const longest = shown.length > 64 ? shown.toSorted((a, b) => b.length - a.length).slice(0, 64) : shown;
    const each = slot(room.horizontal ? widest(longest, widthIn(room)) : 0, room);
    every = Math.ceil(shown.length / Math.max(1, Math.floor(room.length / each))) || 1;
  }
  const ticks = [];
  for (let value = Math.ceil(first / every) * every; value <= last; value += every)
    ticks.push({ value, label: categories[value]! });
  const end = Math.max(n, 1) - 0.5;
  return reverse ? { lo: end, hi: -0.5, ticks } : { lo: -0.5, hi: end, ticks };
}

/** Category i sits at x = i and owns the band from i - 0.5 to i + 0.5. */
export const band = (o: {
  /** The axis title; an empty string shows none. */
  label: string;
  /** The categories in order, each labelled where there is room. */
  categories: readonly string[];
  /** Runs the categories the other way: on y, the first at the top. */
  reverse?: boolean;
}): BandAxis => ({
  domain: 'data',
  ...o,
  scale: resolve,
});
