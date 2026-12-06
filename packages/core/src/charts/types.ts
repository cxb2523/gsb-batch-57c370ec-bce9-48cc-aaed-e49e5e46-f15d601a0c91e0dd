import type { AnimateOptions } from '../features/animate.js';
import type { BrushOptions } from '../features/brush.js';
import type { LegendOptions } from '../features/legend.js';
import type { ZoomOptions } from '../features/zoom.js';
import type { Center } from '../marks/arcs.js';
import type { LineOptions } from '../marks/line.js';
import type { Nested } from '../marks/tree.js';
import type { Gradient, Paint } from '../paint.js';
import type { ColorScale } from '../scales/color.js';
import type { TimeOptions } from '../scales/time.js';
import type { Theme } from '../theme.js';
import type { Axis, Col, DotShape, Options } from '../types.js';
import type { Accessor, Data } from './source.js';

type AxisProps = {
  /** The axis title, and the axis' name in the description, tooltip and table. Left out, there is no title unless a single y series given as `{ field, label }` titles the axis of its values, and the axis is named by its field. `false` hides the title and keeps that name. */
  label?: string | false;
};
export type YAxisProps = AxisProps & {
  /** Ticks at the multiples of this, thinned to every k-th when their labels do not fit; horizontal bars' categories ignore it. */
  step?: number;
  /** The text of each tick, and of the values in the tooltip: a function, or number format options such as `{ style: 'currency', currency: 'EUR' }` in the chart's `locale`, else in en-US. Horizontal bars' categories and a text y ignore a function and throw on options. */
  format?: ((v: number) => string) | Intl.NumberFormatOptions;
  /** Which series the automatic extent covers: those shown, all of them, or those inside the x window; horizontal bars' categories ignore it. @default 'shown' */
  fit?: Axis['fit'];
  /** 'nice' widens the extent to whole steps, 'data' keeps it exact; `[0, 'nice']` fixes one end and fits the other; horizontal bars' categories ignore it, but reject one open end. @default 'nice' */
  domain?: Axis['domain'];
};
type Reversed = {
  /** Runs the categories of y up from the bottom, the first lowest, where a list of them reads from the top: for an ordered scale such as Low, Medium, High. Horizontal bars' categories and a text y take it; a y of numbers or dates and upright bars throw. @default false */
  reverse?: boolean;
};
type TurnedAxisProps = AxisProps & {
  /** Turns the tick text by this many degrees, -90 to 90, each label ending at its tick. @default 0 */
  rotate?: number;
};
export type XAxisProps = TurnedAxisProps & {
  /** On numbers, ticks at the multiples of this, thinned to every k-th when their labels do not fit; dates, text and upright bars ignore it. */
  step?: number;
  /** On numbers and dates, the text of each tick and of x in a scatter's or histogram's tooltip; text and upright bars ignore it. On numbers it may be number format options as on `yAxis`, which dates, text and upright bars throw on. */
  format?: ((v: number) => string) | Intl.NumberFormatOptions;
  /** On numbers and dates, which series the automatic extent covers: those shown or all of them; text and upright bars ignore it. @default 'shown' */
  fit?: Axis['fit'];
  /** On numbers 'nice' (the default) widens to whole steps, 'data' keeps it exact and `[0, 'nice']` fixes one end; dates fit the data unless given `[from, to]` in ms; text and upright bars ignore it, but reject one open end. */
  domain?: Axis['domain'];
  /** Reads dates without a zone, and labels the axis, in UTC; `false` uses local time, except on bars, which are UTC unless given `timeZone`. @default true */
  utc?: boolean;
  /** An IANA zone, such as `'Europe/Paris'`, in place of `utc`: dates without an offset are read in it, and the axis, tooltip and table are written in it, bars' date categories too. With `utc`, or a name the browser does not know, it throws. */
  timeZone?: string;
  /** Puts date ticks on the boundaries of this unit, and writes the tooltip title, live region and table to it: `'day'` or coarser as dates, finer with the time. Left out, the step is chosen for the span shown, and titles are dates when no two different times fall on one date in the zone, and they are either at one time of day there or a whole number of days apart; a single row too. */
  unit?: TimeOptions['unit'];
  /** With `unit`, a tick every this many units. @default 1 */
  every?: number;
};

type Gridded = {
  /** Which grid lines to draw: 'x' the vertical ones at the x ticks, 'y' the horizontal ones at the y ticks, 'both' both, `true` those of the value axis, y or on horizontal bars x; `false` leaves them out and keeps the ticks and their text. A hidden axis takes its lines with it; another string throws. @default true */
  grid?: boolean | 'x' | 'y' | 'both';
};
export type Axes = Gridded & {
  /** Settings for the x axis; which apply depends on whether x is numbers, dates or text. `false` hides it: no ticks, tick text, title or grid lines, and the same domain as when it is shown; the plot grows into the room its tick text and title took, short of one line's height at the bottom, unless `margin` sets that side. */
  xAxis?: false | XAxisProps;
  /** Settings for the y axis. `false` hides it: no tick text, title or grid lines, and the same domain as when it is shown; the plot grows into the room its tick text and title took, unless `margin` sets that side. */
  yAxis?: false | YAxisProps;
  /** Zoom and pan, or their options. @default false */
  zoom?: boolean | ZoomOptions;
  /** The part of each axis shown, in its values; kept by the chart unless given. */
  view?: Options['view'];
  /** Called with the window shown once zoom, pan or `follow` has moved it; never for update(). */
  onViewChange?: Options['onViewChange'];
};

export type Following = {
  /** Keeps an x window on the newest data: when new data comes while the window's right edge is at the newest x, the window moves to the new end at the same width and `onViewChange` reports it. A window panned back stays, one panned to the end again follows, and nothing moves while a pointer is pressed on the chart; an x with no window (no `view.x`, not zoomed or panned) grows with the data as without it. An x of text throws. @default false */
  follow?: boolean;
};

type Aligned = {
  /** 'zero' puts zero at the same height on y and y2, widening each to take it in; a number given in `domain` is never moved, and both axes must be linear. */
  align?: 'zero';
};
export type ScaledYAxisProps = YAxisProps & {
  /** 'log' spaces equal ratios equally; a value at or below zero is then a gap, and `step` does not apply. @default 'linear' */
  scale?: 'linear' | 'log';
};
export type ScaledY2AxisProps = ScaledYAxisProps & Aligned;
export type ScaledAxes = {
  /** Settings for the y axis. `false` hides it: no tick text, title or grid lines, and the same domain as when it is shown; the plot grows into the room its tick text and title took, unless `margin` sets that side. */
  yAxis?: false | ScaledYAxisProps;
  /** Settings for the right-hand axis of `y2`, which is drawn only with it. */
  y2Axis?: ScaledY2AxisProps;
};

/** A date, as a Date, in ms or as an ISO string, a number, or a category: whichever the x axis shows. */
export type XValue = number | string | Date;
type Rule = {
  /** Written beside the line, where it fits. */
  text?: string;
  /** Draws the line dashed. @default false */
  dashed?: boolean;
  /** A CSS colour; the theme's text colour when left out. */
  color?: string;
} & (
  | {
      /** Where the line stands on the x axis; one not on it is not drawn. */
      x: XValue;
      y?: never;
    }
  | {
      /** Where the line lies on the y axis. */
      y: number;
      x?: never;
    }
);
type Zone = {
  /** Written in the band's top left corner, where it fits. */
  text?: string;
  /** A CSS colour, drawn faint; the theme's muted colour when left out. */
  color?: string;
} & (
  | {
      /** The band's two edges on the x axis; two categories cover both in full. */
      x: readonly [XValue, XValue];
      y?: never;
    }
  | {
      /** The band's two edges on the y axis. */
      y: readonly [number, number];
      x?: never;
    }
);
type Brush = {
  /** The axes a drag marks out a range on. @default 'x' */
  axes?: BrushOptions['axes'];
};
export type Overlays = {
  /** Lines across the plot over the data, each `{ x }` or `{ y }` with an optional `text`, `dashed` and `color`. */
  rules?: readonly Rule[];
  /** Shaded bands under the data, each `{ x: [from, to] }` or `{ y: [from, to] }` with an optional `text` and `color`. */
  zones?: readonly Zone[];
  /** A drag marks out a range, on x unless `{ axes }` says otherwise; with `zoom`, its release shows the range. @default false */
  brush?: boolean | Brush;
  /** Called with the range brushed, in axis values, on release, and with null once a range left standing is cleared. */
  onBrush?: BrushOptions['onSelect'];
};

export type Y2AxisProps = YAxisProps & Aligned;
export type SecondAxis = {
  /** Settings for the right-hand axis of `y2`, which is drawn only with it. */
  y2Axis?: Y2AxisProps;
};

/** One value per series: a list in order, repeated when shorter, or an object by series id, where an id no series has does nothing. */
export type PerSeries<T> = readonly T[] | Readonly<Record<string, T>>;

export type Base = {
  /** Bump after changing the data in place, so that it is converted again. */
  dataVersion?: number;
  /**
   * Series colours: a list in order, or an object by series id, a slice's, a stage's or a radial bar's by its name,
   * where a series left out keeps its slot. By default `--swiftplot-color-1` to `-8` where set, else `palette`, or `paletteDark` on the dark theme.
   */
  colors?: PerSeries<string>;
  /**
   * 'auto' follows the CSS `color-scheme` of the chart's element, then a `dark` or `light` marker on `<body>` or `<html>`
   * (a class, `data-theme` and the like), then the system when that `color-scheme` allows both light and dark, else light.
   * Except with a Theme object, `--swiftplot-text`, `-muted`, `-grid`, `-surface` and `-border` on the element replace those colours.
   * A change to those two elements' attributes is followed, and re-reads CSS variables, whatever the theme. @default 'auto'
   */
  theme?: 'auto' | 'light' | 'dark' | Theme;
  /** The hover tooltip, with each value in the format of its axis, else two decimals at most. @default true */
  tooltip?: boolean;
  /** Keyboard and screen-reader access: Tab focuses the plot, arrow keys step through the points, and a live region reads the tooltip's text. @default true */
  a11y?: boolean;
  /** A "View data" button, hidden until it has focus, that shows the chart's values as a table. @default false */
  table?: boolean;
  /** The legend, which hides and shows series, or its options; shown with two or more series. @default true */
  legend?: boolean | LegendOptions;
  /**
   * Animation, or its options: marks are revealed on the first paint and move or cross-fade when the data changes, and
   * the dim of a focus eases in and out. @default true
   */
  animate?: boolean | AnimateOptions;
  /**
   * The opacity of everything else while one series, or one part of a single series, is pointed at, eased to over 150 ms
   * under `animate`; `false` leaves it as it is. @default 0.3
   */
  dim?: number | false;
  /** Width in CSS pixels; the chart follows its container when it is left out. */
  width?: number;
  /** Height in CSS pixels; the chart follows its container when it is left out. */
  height?: number;
  /** CSS pixels around the plot area; a side left out is sized from the labels. */
  margin?: Options['margin'];
  /** What assistive technology reads for the chart; by default the axis labels and the series names. */
  description?: string;
  /**
   * The locale numbers and dates are written in, a language tag such as 'de-DE' or a list of them: ticks, tooltip
   * values, bin edges, shares and the ends of a colour strip, each to the precision it has without one, and dates on
   * ticks, in tooltips and as categories. A `format` you pass is left as it is. Left out, ticks are written as
   * `String` writes them, other numbers as in 'en-US', and dates with English month names on ticks and as
   * YYYY-MM-DD elsewhere.
   */
  locale?: string | readonly string[];
  /** Text written in the middle of the frame while there is no data to draw, such as 'No data'. */
  empty?: string;
  /** The series not drawn, by name; kept by the chart unless given. */
  hidden?: string[];
  /** Called with the hidden series once the legend has changed them; never for update(). */
  onHiddenChange?: Options['onHiddenChange'];
  /**
   * The series drawn on top at full strength, and the others at `dim`, by name, while the pointer and the legend
   * focus none: one they focus wins until they leave it; null for none. Not on charts of a single mark (pie, funnel,
   * radial bars, sankey, treemap, sunburst, heatmap, histogram, box plot, candlestick), which throw.
   */
  focused?: string | null;
  /** Rows the app has picked out: bars and dots outline them, while a line or an area redraws its series. */
  selected?: Options['selected'];
  /** Called for a click on the plot with what is within 20 px of it or a dot it is inside, or null, and the values there. */
  onClick?: Options['onClick'];
  /** A pointer to show as if the user's were there, such as another chart's. */
  pointer?: Options['pointer'];
  /** Called as the user's pointer moves over the plot, and with null as it leaves; never for update(). */
  onPointerChange?: Options['onPointerChange'];
  /** Called with the chart's geometry after the first paint and whenever it changes, for drawing your own nodes over the chart. */
  onLayout?: Options['onLayout'];
  /** Called as the user's pointer moves over the plot, in CSS pixels with what is within 20 px of it or a dot it is inside, and with null as it leaves. */
  onHover?: Options['onHover'];
};

/** The props of a chart of a single mark, which takes no `focused`. */
type Unfocused = Omit<Base, 'focused'>;
/** The props of a chart that draws one colour, or none, which take `colors` as a list only and no `focused`. */
type Uncoloured = Omit<Unfocused, 'colors'>;

type Name<T> = keyof T & string;
type OneOrMore<T> = T | readonly T[];
type NumberKey<R, N = number> = { [K in Name<R>]: NonNullable<R[K]> extends N ? K : never }[Name<R>];
type NumberColumn<C, N = number> = {
  [K in Name<C>]: C[K] extends ArrayLike<infer V> ? (NonNullable<V> extends N ? K : never) : never;
}[Name<C>];

export type Field<R> = Name<R> | Accessor<R>;
export type YField<R> = NumberKey<R> | Accessor<R>;
/** A series' field, or the field with the label the legend, the tooltip and the axis title show for it. */
export type Labelled<F> = F | { field: F; label: string };

/** The pairs tuple lets an array literal of pairs be inferred as tuples rather than as rows. */
export type Input = Data | readonly (readonly [unknown, unknown])[];

export type RowProps<R> = Axes &
  SecondAxis &
  Base & {
    /** Row objects; missing, null or empty draws an empty frame. */
    data?: readonly R[] | null;
    /** The x field, by name or as an accessor `(row, index) => value`; guessed when left out. */
    x?: Field<R>;
    /** The field or fields of numbers drawn, one series each, by name or accessor, or as `{ field, label }` to name the series; guessed when left out. */
    y?: OneOrMore<Labelled<YField<R>>>;
    /** The field or fields of numbers drawn against a right-hand axis, one more series each, by name or accessor, or as `{ field, label }`; never guessed, and not with `series` or `errorBars`. */
    y2?: OneOrMore<Labelled<YField<R>>>;
    /** For long data, the field whose distinct values each give a series. */
    series?: Field<R>;
  };
export type ColumnProps<C> = Axes &
  SecondAxis &
  Base & {
    /** An object of columns, arrays or typed arrays of one length; missing, null or empty draws an empty frame. */
    data?: C | null;
    /** The x column, by name; guessed when left out. */
    x?: Name<C>;
    /** The column or columns of numbers drawn, one series each, or as `{ field, label }` to name the series; guessed when left out. */
    y?: OneOrMore<Labelled<NumberColumn<C>>>;
    /** The column or columns of numbers drawn against a right-hand axis, one more series each, or as `{ field, label }`; never guessed, and not with `series` or `errorBars`. */
    y2?: OneOrMore<Labelled<NumberColumn<C>>>;
    /** For long data, the column whose distinct values each give a series. */
    series?: Name<C>;
  };
type Positional = { x?: never; y?: never; y2?: never; y2Axis?: never; series?: never };
export type NumberProps = Axes &
  Base &
  Positional & {
    /** Numbers drawn against their index as the series `value`; missing, null or empty draws an empty frame. */
    data?: ArrayLike<number | null | undefined> | null;
  };
export type PairProps = Axes &
  Base &
  Positional & {
    /** `[x, y]` pairs drawn as the series `y`; a row of any other length throws. */
    data?: readonly (readonly unknown[])[] | null;
  };
/** Before any data is given the fields cannot be checked. */
type LooseProps = Axes &
  SecondAxis &
  Base & {
    data?: null;
    x?: string;
    y?: OneOrMore<Labelled<string>>;
    y2?: OneOrMore<Labelled<string>>;
    series?: string;
  };

export type Props<D> = { data?: D | null } & (0 extends 1 & D
  ? LooseProps
  : [D] extends [ArrayLike<number | null | undefined>]
    ? NumberProps
    : [D] extends [readonly (readonly unknown[])[]]
      ? PairProps
      : [D] extends [readonly (infer R)[]]
        ? RowProps<R>
        : [D] extends [Record<string, ArrayLike<unknown>>]
          ? ColumnProps<D>
          : LooseProps);

type Curve = {
  /** How the points are joined: straight, stepped or smooth. @default 'linear' */
  curve?: LineOptions['curve'];
  /** Draws straight across a missing value instead of leaving a gap. @default false */
  join?: boolean;
};
type Dashed = {
  /** Dashes every line: lengths of dash and gap in CSS pixels, with round caps, so `[0, 6]` is dots. An empty list, a negative length or all 0 throws. */
  dash?: number[];
  /** A dash per line, as `colors` takes colours: a list in order, or an object by series id; a line left out takes `dash`. */
  dashes?: PerSeries<number[]>;
  /** Draws every line solid where x is below this value, a date, number or category as a rule's `x` takes it, and dashed where it is above, in its dash or else `[6, 6]`. */
  dashFrom?: number | string | Date;
};
type Sparkline = {
  /** A small chart for a tile, such as 120 × 32 px: no axis, grid or legend, each axis fitted to the data, and the plot out to the edges, short of half the line's width; the tooltip and the keys stay. An axis, `grid`, `legend` or `margin` given is kept, with room for the axis' labels. `{ last: true }` also puts a dot on each series' last point with a value, which answers no pointer. @default false */
  sparkline?: boolean | { last?: boolean };
};
type Compare = {
  /** Draws the `days` before the newest `days` under them, as a series with the id `previous`: each earlier row moved forward by `days`, dashed and in the series' colour faded, unless `colors` names `previous`. The x axis shows the newest `days`; the tooltip snaps to the series' rows and adds the earlier row's date and the change in percent. Takes dates as x and one y, without `series`, `y2` or `cumulative`; `label` names it in the legend and the tooltip, else "Previous". */
  compare?: { days: number; label?: string };
};
type LineHit = {
  /** Lets the pointer pick a line's rows: `onHover`, `onClick` and the cursor get the row of the line within 20 px of the pointer, a step's being the row whose level it holds there and another line's the nearer end of the segment, wherever no other mark answers; the tooltip still reads at the pointer's x. @default false */
  hit?: boolean;
};
export type ErrorBars<F> = {
  /** The field of numbers each error bar starts at, as a value on the y axis and not a distance from y; a row without it has no bar. */
  low: F;
  /** The field of numbers each error bar ends at, as a value on the y axis. */
  high: F;
  /** Half the length of the line across each end, in CSS pixels; 0 leaves the bare bar. @default 4 */
  cap?: number;
  /** The width of the lines in CSS pixels. @default 1 */
  width?: number;
};
export type ErrorBarsOn<F> = ErrorBars<F> & {
  /** The axis low and high are values on, the bars running along it. @default 'x' with a text y, else 'y' */
  axis?: 'x' | 'y';
};
/** One field of numbers as `y` takes it, without a label. */
type SeriesField<D> = NonNullable<Exclude<Props<D>['y'], readonly unknown[] | { label: string }>>;
export type LineProps<D> = Props<D> &
  Following &
  ScaledAxes &
  Overlays &
  Curve &
  Dashed &
  LineHit &
  Sparkline &
  Compare & {
    /** Shades the area under each line down to the bottom of the plot: `true` for a faint fade of its colour, or a gradient. @default false */
    fill?: boolean | Gradient;
    /** Draws each series as its running total in x order, a missing value adding zero, and takes no errorBars; the tooltip gives the total and then the row's own value. @default false */
    cumulative?: boolean;
    /** An upright bar from low to high at each x, under the line and in its colour; takes one y, with series or without. */
    errorBars?: ErrorBars<SeriesField<D>>;
  };
export type AreaProps<D> = Props<D> &
  Following &
  Overlays &
  Curve &
  Sparkline & {
    /** Stacks the series of each y axis, a missing value counting as zero; unstacked areas overlap, half transparent. @default false */
    stack?: boolean;
    /** Draws each series as its running total in x order, a missing value adding zero, before stack lays them on each other; the tooltip gives the total and then the row's own value. @default false */
    cumulative?: boolean;
  };
type GroupField<D> =
  | Exclude<NonNullable<Props<D>['series']>, (...args: never[]) => unknown>
  | Readonly<Record<string, string>>;
export type BarProps<D> = Props<D> &
  Overlays & {
    /** Stacks the series, not with `y2`; unstacked bars stand side by side. @default false */
    stack?: boolean;
    /** Stands stacks side by side, one per group in each category: an object from series id to group name, or with `series` the name of the field that gives each series its group. A series in no group stacks alone. Needs `stack`; not with `errorBars`, `color` or `y2`. */
    group?: GroupField<D>;
    /** Writes each bar's value over it in its axis's `format`, else in the `locale`; a stack gets one, the net sum of its shown series. A function makes the text from the value and the row's index in `data`, `undefined` for a stack or a cumulative bar with no row, and an empty string writes none; number format options write the value in the `locale`, else in en-US. @default false */
    text?: boolean | ((value: number, source: number | undefined) => string) | Intl.NumberFormatOptions;
    /** Draws each series as its running total in the order of its categories, a missing value adding zero, before stack lays them on each other, and takes no errorBars; the tooltip gives the total and then the row's own value. @default false */
    cumulative?: boolean;
    /** An upright bar from low to high over each bar, in the text colour, or a lying one with `horizontal`; takes one y, and no stacked series. The tooltip, the keys and the table write a bar's ends after its value, as `7 (5 – 8)` in the value axis' format. */
    errorBars?: ErrorBars<SeriesField<D>>;
    /** Each bar's own colour, in place of its series': the name of a field of CSS colours, or `(row, index) => string`. Takes one y and no `series` or `stack`; a row without one keeps the series' colour. Adds nothing to the legend. */
    color?: ColorField<D>;
    /** Lays the bars down: the categories of x run down the left, the first at the top, and the values of y along the bottom. `xAxis` then styles the values and `yAxis` the categories; rules and zones take a number as `x`, zoom and brush act on y, where category i sits at i counting from the top, or from the bottom with `yAxis.reverse`, and up and down arrows step the categories the way they point. Not with `y2`. @default false */
    horizontal?: boolean;
    /** Settings for the x axis; which apply depends on whether x is numbers, dates or text. `false` hides it: no ticks, tick text, title or grid lines, and the same domain as when it is shown; the plot grows into the room its tick text and title took, short of one line's height at the bottom, unless `margin` sets that side. */
    xAxis?: false | XAxisProps;
    /** Settings for the y axis. `false` hides it: no tick text, title or grid lines, and the same domain as when it is shown; the plot grows into the room its tick text and title took, unless `margin` sets that side. */
    yAxis?: false | (YAxisProps & Reversed);
  };
/** A field of CSS colours, or an accessor given the row and its index in `data` that returns one. */
type ColorField<D> = 0 extends 1 & D
  ? string
  : [D] extends [ArrayLike<number | null | undefined>]
    ? never
    : [D] extends [readonly (readonly unknown[])[]]
      ? never
      : [D] extends [readonly (infer R)[]]
        ? NumberKey<R, string> | ((row: R, index: number) => string | null | undefined)
        : [D] extends [Record<string, ArrayLike<unknown>>]
          ? NumberColumn<D, string>
          : string;
type NotNumbersOrText<D> = [D] extends [readonly (infer R)[]]
  ? Exclude<Name<R>, NumberKey<R, number | string>>
  : [D] extends [Record<string, ArrayLike<unknown>>]
    ? Exclude<Name<D>, NumberColumn<D, number | string>>
    : never;
export type ScatterProps<D> = {
  /** Row objects, an object of columns, numbers or pairs; missing, null or empty draws an empty frame. */
  data?: D | null;
} & Omit<Props<D>, 'y'> &
  Following &
  ScaledAxes &
  Overlays & {
    /** The one y field, of numbers, or of text for a band per category in order of first appearance, the first at the top, by name or, on rows, an accessor, or as `{ field, label }`; the next number field when left out. A text y takes only `label` and `reverse` from `yAxis`. */
    y?: Labelled<NonNullable<Exclude<Props<D>['x'], NotNumbersOrText<D>>>>;
    /** The glyph of every dot, `'dot'` being the circle; a tick is an upright line that answers the tooltip and clicks within 20 px of it but no selection, and takes no `ring`, no `shapes` and no field of `r`. @default 'dot' */
    shape?: 'dot' | 'tick' | DotShape;
    /** The width of each tick in CSS pixels, with `shape: 'tick'` only; a given width reaches half itself past the plot's edge, where a tick without one is cut in half. @default 1 */
    tickWidth?: number;
    /** A glyph per series, as `colors` takes colours: a list in order, or an object by series id; a series left out takes `shape`. */
    shapes?: PerSeries<DotShape>;
    /** The dot radius in CSS pixels, or a field of radii, where a row with a missing r is dropped; how far a tick reaches above and below its point. @default 4 */
    r?: number | SeriesField<D>;
    /** The dots' opacity, from 0 to 1. @default 1 */
    alpha?: number;
    /** Draws each dot as a ring of its colour this many CSS pixels wide; filled when left out. */
    ring?: number;
    /** A bar from low to high at each dot, under the dots and in their colour: upright, or lying down with `axis: 'x'` or a text y, where low and high are values on the x axis and x is numbers; takes one y, with series or without. The tooltip, the keys and the table write a dot's ends after the value they belong to, as `7 (5 – 8)` in that axis' format; lying, each dot has a table row of its own. */
    errorBars?: ErrorBarsOn<SeriesField<D>>;
    /** Settings for the y axis. `false` hides it: no tick text, title or grid lines, and the same domain as when it is shown; the plot grows into the room its tick text and title took, unless `margin` sets that side. */
    yAxis?: false | (ScaledYAxisProps & Reversed);
  };

export type PartRowProps<R> = Unfocused & {
  /** Row objects, one part each; missing, null or empty draws an empty frame. */
  data?: readonly R[] | null;
  /** The field that names each part, by name or as an accessor `(row, index) => value`; the first text field when left out. */
  label?: Field<R>;
  /** The field of numbers the parts stand for, by name or accessor; the only number field when left out. */
  value?: YField<R>;
};
export type PartColumnProps<C> = Unfocused & {
  /** An object of columns, arrays or typed arrays of one length, a part per index; missing, null or empty draws an empty frame. */
  data?: C | null;
  /** The column that names each part; the first text column when left out. */
  label?: Name<C>;
  /** The column of numbers the parts stand for; the only number column when left out. */
  value?: NumberColumn<C>;
};
type PositionalPart = { label?: never; value?: never };
export type PartNumberProps = Unfocused &
  PositionalPart & {
    /** Numbers, one unnamed part each; missing, null or empty draws an empty frame. */
    data?: ArrayLike<number | null | undefined> | null;
  };
export type PartPairProps = Unfocused &
  PositionalPart & {
    /** `[label, value]` pairs, one part each; a row of any other length throws. */
    data?: readonly (readonly unknown[])[] | null;
  };
type LoosePartProps = Unfocused & { data?: null; label?: string; value?: string };

export type PartProps<D> = { data?: D | null } & (0 extends 1 & D
  ? LoosePartProps
  : [D] extends [ArrayLike<number | null | undefined>]
    ? PartNumberProps
    : [D] extends [readonly (readonly unknown[])[]]
      ? PartPairProps
      : [D] extends [readonly (infer R)[]]
        ? PartRowProps<R>
        : [D] extends [Record<string, ArrayLike<unknown>>]
          ? PartColumnProps<D>
          : LoosePartProps);

export type PieProps<D> = PartProps<D> & {
  /** The hole's share of the radius, from 0 to 1; above 0 the pie is a donut. @default 0 */
  inner?: number;
  /** Writes each slice's share on it, and outside it at the end of a leader line where it has no room; `'outside'` writes each slice's name outside it, its share staying on it where there is room. The circle gives up the room the labels outside take. @default true */
  text?: boolean | 'outside';
  /** Each slice starts at this opacity, from 0 to 1, and reaches its full colour at its end; solid when left out. */
  sweep?: number;
  /**
   * Text in the middle of the donut, a value over a caption in the theme's muted colour, or a function
   * of the total of the positive values that returns either. A share it would cover is dropped; with `inner` 0 it is
   * drawn over the slices, though one with a caption needs a hole tall enough for both lines.
   */
  center?: string | Center | ((total: number) => string | Center);
  /** Outlines each slice in this CSS colour; a slice coloured `'none'` in `colors` is then an outline alone. */
  stroke?: string;
  /** The width of the outline in CSS pixels. @default 1 */
  strokeWidth?: number;
};
export type FunnelProps<D> = PartProps<D> & {
  /** Writes each stage's name and its share of the first stage. @default true */
  text?: boolean;
  /** One blend over the whole funnel in place of a colour per stage. */
  fill?: Gradient;
};
export type RadialBarProps<D> = PartProps<D> & {
  /** What three quarters of a turn stand for, capping larger values; the largest rounded up when left out. */
  max?: number;
  /** Each bar starts at this opacity, from 0 to 1, and reaches its full colour at its end; solid when left out. */
  sweep?: number;
  /** The share of the radius left empty in the middle. @default 0.3 */
  inner?: number;
};

export type RadarRowProps<R> = Base & {
  /** Row objects, one spoke each; missing, null or empty draws an empty frame. */
  data?: readonly R[] | null;
  /** The field that names each spoke, by name or as an accessor `(row, index) => value`; the first text field when left out. */
  x?: Field<R>;
  /** The field or fields of numbers drawn, one shape each, by name or accessor, or as `{ field, label }` to name the shape; every number field left when left out. */
  y?: OneOrMore<Labelled<YField<R>>>;
};
export type RadarColumnProps<C> = Base & {
  /** An object of columns, arrays or typed arrays of one length, a spoke per index; missing, null or empty draws an empty frame. */
  data?: C | null;
  /** The column that names each spoke; the first text column when left out. */
  x?: Name<C>;
  /** The column or columns of numbers drawn, one shape each, or as `{ field, label }` to name the shape; every number column left when left out. */
  y?: OneOrMore<Labelled<NumberColumn<C>>>;
};
type PositionalRadar = { x?: never; y?: never };
export type RadarNumberProps = Base &
  PositionalRadar & {
    /** Numbers, one unnamed spoke each, drawn as the shape `value`; missing, null or empty draws an empty frame. */
    data?: ArrayLike<number | null | undefined> | null;
  };
export type RadarPairProps = Base &
  PositionalRadar & {
    /** `[name, value]` pairs, one spoke each, drawn as the shape `y`; a row of any other length throws. */
    data?: readonly (readonly unknown[])[] | null;
  };
type LooseRadarProps = Base & { data?: null; x?: string; y?: OneOrMore<Labelled<string>> };

export type RadarProps<D> = { data?: D | null } & (0 extends 1 & D
  ? LooseRadarProps
  : [D] extends [ArrayLike<number | null | undefined>]
    ? RadarNumberProps
    : [D] extends [readonly (readonly unknown[])[]]
      ? RadarPairProps
      : [D] extends [readonly (infer R)[]]
        ? RadarRowProps<R>
        : [D] extends [Record<string, ArrayLike<unknown>>]
          ? RadarColumnProps<D>
          : LooseRadarProps) & {
    /** What the rim stands for, capping larger values; the largest rounded up to a whole step when left out. */
    max?: number;
    /** The opacity of each shape's filling, from 0 to 1; 0 leaves only the outline. @default 0.15 */
    fill?: number;
  };

export type HeatmapRowProps<R> = Uncoloured & {
  /** Row objects, one cell each, a later row for the same cell winning; a grid over 10,000,000 cells throws; missing, null or empty draws an empty frame. */
  data?: readonly R[] | null;
  /** The field whose distinct values are the columns, text in order of first appearance, numbers and dates ascending, by name or as an accessor `(row, index) => value`; the first field of text or dates left when left out. */
  x?: Field<R>;
  /** The field whose distinct values are the rows of the grid, text from the top down in order of first appearance, numbers and dates ascending from the bottom up, by name or accessor; the next field of text or dates when left out. */
  y?: Field<R>;
  /** The field of numbers the cells are coloured by, by name or accessor; the only number field left when left out. */
  value?: YField<R>;
};
export type HeatmapColumnProps<C> = Uncoloured & {
  /** An object of columns, arrays or typed arrays of one length, a cell per index, a later one for the same cell winning; a grid over 10,000,000 cells throws; missing, null or empty draws an empty frame. */
  data?: C | null;
  /** The column whose distinct values are the columns of the grid, text in order of first appearance, numbers and dates ascending; the first column of text or dates left when left out. */
  x?: Name<C>;
  /** The column whose distinct values are the rows of the grid, text from the top down in order of first appearance, numbers and dates ascending from the bottom up; the next column of text or dates when left out. */
  y?: Name<C>;
  /** The column of numbers the cells are coloured by; the only number column left when left out. */
  value?: NumberColumn<C>;
};
type LooseHeatmapProps = Uncoloured & {
  data?: readonly never[] | null;
  x?: string;
  y?: string;
  value?: string;
};

export type HeatmapProps<D> = { data?: D | null } & (0 extends 1 & D
  ? LooseHeatmapProps
  : [D] extends [ArrayLike<number | null | undefined> | readonly (readonly unknown[])[]]
    ? LooseHeatmapProps
    : [D] extends [readonly (infer R)[]]
      ? HeatmapRowProps<R>
      : [D] extends [Record<string, ArrayLike<unknown>>]
        ? HeatmapColumnProps<D>
        : LooseHeatmapProps) &
  Gridded & {
    /** The colours the values run through; from pale to dark blue over the values drawn when left out. */
    color?: ColorScale;
    /** Not used: the cells take their colours from `color`. */
    colors?: readonly string[];
    /** The strip of colours with the lowest and the highest value, or the legend's options. @default true */
    legend?: boolean | LegendOptions;
    /** The x axis, which names every column. `false` hides it: no ticks, tick text, title or grid lines, and the same domain as when it is shown; the plot grows into the room its tick text and title took, short of one line's height at the bottom, unless `margin` sets that side. */
    xAxis?: false | TurnedAxisProps;
    /** The y axis, which names every row of the grid. `false` hides it: no tick text, title or grid lines, and the same domain as when it is shown; the plot grows into the room its tick text and title took, unless `margin` sets that side. */
    yAxis?: false | (AxisProps & Reversed);
  };

type HistogramBase = Omit<Axes, 'xAxis'> &
  Uncoloured & {
    /** Settings for the x axis of the values counted. `false` hides it: no ticks, tick text, title or grid lines, and the same domain as when it is shown; the plot grows into the room its tick text and title took, short of one line's height at the bottom, unless `margin` sets that side. */
    xAxis?: false | Omit<XAxisProps, 'utc' | 'timeZone' | 'unit' | 'every'>;
  };
export type HistogramRowProps<R> = HistogramBase & {
  /** Row objects; missing, null or empty draws an empty frame. */
  data?: readonly R[] | null;
  /** The field of numbers counted, by name or as an accessor `(row, index) => value`; the only number field when left out. */
  x?: YField<R>;
};
export type HistogramColumnProps<C> = HistogramBase & {
  /** An object of columns, arrays or typed arrays of one length; missing, null or empty draws an empty frame. */
  data?: C | null;
  /** The column of numbers counted; the only number column when left out. */
  x?: NumberColumn<C>;
};
export type HistogramNumberProps = HistogramBase & {
  /** Numbers to count; missing, null or empty draws an empty frame. */
  data?: ArrayLike<number | null | undefined> | null;
  /** Not used: the numbers are the values counted. */
  x?: never;
};
type LooseHistogramProps = HistogramBase & { data?: readonly never[] | null; x?: string };

export type HistogramProps<D> = { data?: D | null } & (0 extends 1 & D
  ? LooseHistogramProps
  : [D] extends [ArrayLike<number | null | undefined>]
    ? HistogramNumberProps
    : [D] extends [readonly (readonly unknown[])[]]
      ? LooseHistogramProps
      : [D] extends [readonly (infer R)[]]
        ? HistogramRowProps<R>
        : [D] extends [Record<string, ArrayLike<unknown>>]
          ? HistogramColumnProps<D>
          : LooseHistogramProps) & {
    /** How many equal bins span the values, at most 1,000,000, or the bin edges in ascending order; Sturges' rule when left out. */
    bins?: number | Col;
    /** Each bar holds every value up to its bin's upper edge: `true` for the count, `'share'` for the share of all values counted, from 0 to 1. @default false */
    cumulative?: boolean | 'share';
    /** The bars' colour, as the first of a list. */
    colors?: readonly string[];
    /** The y axis of the counts, named `count`, `cumulative count` or `cumulative share` in the description and table unless given a label. `false` hides it: no tick text, title or grid lines, and the same domain as when it is shown; the plot grows into the room its tick text and title took, unless `margin` sets that side. */
    yAxis?: false | YAxisProps;
  };

type BoxPlotBase = Uncoloured &
  Gridded & {
    /** What the boxes are filled with: a colour, drawn faint, or a blend down each box; faint in the boxes' colour when left out. */
    fill?: Paint;
    /** The boxes' colour, as the first of a list. */
    colors?: readonly string[];
    /** The x axis, which names every box. `false` hides it: no ticks, tick text, title or grid lines, and the same domain as when it is shown; the plot grows into the room its tick text and title took, short of one line's height at the bottom, unless `margin` sets that side. */
    xAxis?: false | TurnedAxisProps;
    /** Settings for the y axis. `false` hides it: no tick text, title or grid lines, and the same domain as when it is shown; the plot grows into the room its tick text and title took, unless `margin` sets that side. */
    yAxis?: false | YAxisProps;
  };
export type BoxPlotRowProps<R> = BoxPlotBase & {
  /** Row objects, one value each; missing, null or empty draws an empty frame. */
  data?: readonly R[] | null;
  /** The field whose distinct values each give a box, in order of first appearance, by name or as an accessor `(row, index) => value`; the only text field when left out, where its values repeat; one box with no text field, or null. */
  x?: Field<R> | null;
  /** The field of numbers the boxes sum up, by name or accessor; the only number field when left out. */
  y?: YField<R>;
};
export type BoxPlotColumnProps<C> = BoxPlotBase & {
  /** An object of columns, arrays or typed arrays of one length; missing, null or empty draws an empty frame. */
  data?: C | null;
  /** The column whose distinct values each give a box, in order of first appearance; the only text column when left out, where its values repeat; one box with no text column, or null. */
  x?: Name<C> | null;
  /** The column of numbers the boxes sum up; the only number column when left out. */
  y?: NumberColumn<C>;
};
type PositionalBoxPlot = { x?: never; y?: never };
export type BoxPlotNumberProps = BoxPlotBase &
  PositionalBoxPlot & {
    /** Numbers, drawn as one box; missing, null or empty draws an empty frame. */
    data?: ArrayLike<number | null | undefined> | null;
  };
export type BoxPlotPairProps = BoxPlotBase &
  PositionalBoxPlot & {
    /** `[group, value]` pairs; a row of any other length throws. */
    data?: readonly (readonly unknown[])[] | null;
  };
type LooseBoxPlotProps = BoxPlotBase & { data?: null; x?: string | null; y?: string };

export type BoxPlotProps<D> = { data?: D | null } & (0 extends 1 & D
  ? LooseBoxPlotProps
  : [D] extends [ArrayLike<number | null | undefined>]
    ? BoxPlotNumberProps
    : [D] extends [readonly (readonly unknown[])[]]
      ? BoxPlotPairProps
      : [D] extends [readonly (infer R)[]]
        ? BoxPlotRowProps<R>
        : [D] extends [Record<string, ArrayLike<unknown>>]
          ? BoxPlotColumnProps<D>
          : LooseBoxPlotProps);

type CandlestickBase = Axes &
  Following &
  Uncoloured & {
    /** The colour of a candle whose close is not below its open; the first of `colors` when left out. */
    up?: string;
    /** The colour of a candle whose close is below its open; the first of `colors` when left out. */
    down?: string;
    /** The candles' colour where `up` or `down` is left out, as the first of a list. */
    colors?: readonly string[];
    /** The x axis: dates, a category per candle for text, or a scale of numbers. `false` hides it: no ticks, tick text, title or grid lines, and the same domain as when it is shown; the plot grows into the room its tick text and title took, short of one line's height at the bottom, unless `margin` sets that side. */
    xAxis?: false | XAxisProps;
  };
export type CandlestickRowProps<R> = CandlestickBase & {
  /** Row objects, one candle each; missing, null or empty draws an empty frame. */
  data?: readonly R[] | null;
  /** Where each candle stands, by name or as an accessor `(row, index) => value`; the first field of dates, else of text, when left out. */
  x?: Field<R>;
  /** The field of prices each candle opens at, by name or accessor; the one called open, in any case, when left out. */
  open?: YField<R>;
  /** The field of highest prices, by name or accessor; the one called high, in any case, when left out. */
  high?: YField<R>;
  /** The field of lowest prices, by name or accessor; the one called low, in any case, when left out. */
  low?: YField<R>;
  /** The field of prices each candle closes at, by name or accessor; the one called close, in any case, when left out. */
  close?: YField<R>;
};
export type CandlestickColumnProps<C> = CandlestickBase & {
  /** An object of columns, arrays or typed arrays of one length, a candle per index; missing, null or empty draws an empty frame. */
  data?: C | null;
  /** The column of where each candle stands; the first column of dates, else of text, when left out. */
  x?: Name<C>;
  /** The column of prices each candle opens at; the one called open, in any case, when left out. */
  open?: NumberColumn<C>;
  /** The column of highest prices; the one called high, in any case, when left out. */
  high?: NumberColumn<C>;
  /** The column of lowest prices; the one called low, in any case, when left out. */
  low?: NumberColumn<C>;
  /** The column of prices each candle closes at; the one called close, in any case, when left out. */
  close?: NumberColumn<C>;
};
type LooseCandlestickProps = CandlestickBase & {
  data?: readonly never[] | null;
  x?: string;
  open?: string;
  high?: string;
  low?: string;
  close?: string;
};

export type CandlestickProps<D> = { data?: D | null } & (0 extends 1 & D
  ? LooseCandlestickProps
  : [D] extends [ArrayLike<number | null | undefined> | readonly (readonly unknown[])[]]
    ? LooseCandlestickProps
    : [D] extends [readonly (infer R)[]]
      ? CandlestickRowProps<R>
      : [D] extends [Record<string, ArrayLike<unknown>>]
        ? CandlestickColumnProps<D>
        : LooseCandlestickProps);

type ComboBase = Axes &
  Following &
  ScaledAxes &
  Overlays &
  Base &
  Dashed &
  LineHit & {
    /** Series colours in the order `lines`, `bars`, `y2Lines`, `y2Bars`, or an object by series id; by default `--swiftplot-color-1` to `-8` where set, else `palette`, or `paletteDark` on the dark theme. `dash`, `dashes` and `dashFrom` apply to the lines, `dashes` in that order too. */
    colors?: PerSeries<string>;
    /** Stacks the bars, not with both `bars` and `y2Bars`; unstacked bars stand side by side. @default false */
    stack?: boolean;
    /** Stands stacks of bars side by side, one per group at each x: an object from series id to group name. A series in no group stacks alone. Needs `stack`; not with `y2Bars`. */
    group?: Readonly<Record<string, string>>;
    /** Draws each series as its running total in x order, or in the order of the categories for a text x, a missing value adding zero, before stack lays the bars on each other; the tooltip gives the total and then the row's own value. @default false */
    cumulative?: boolean;
    /** Settings for the x axis: a category per row for text, else a scale of dates or numbers, on which the bars of one x take 0.6 of the smallest gap. `false` hides it: no ticks, tick text, title or grid lines, and the same domain as when it is shown; the plot grows into the room its tick text and title took, short of one line's height at the bottom, unless `margin` sets that side. */
    xAxis?: false | XAxisProps;
    /** Settings for the y axis; a log scale is for lines alone. `false` hides it: no tick text, title or grid lines, and the same domain as when it is shown; the plot grows into the room its tick text and title took, unless `margin` sets that side. */
    yAxis?: false | ScaledYAxisProps;
    /** Settings for the right-hand axis of `y2Lines` and `y2Bars`, drawn only with one of them; a log scale is for lines alone. */
    y2Axis?: ScaledY2AxisProps;
  };
export type ComboRowProps<R> = ComboBase & {
  /** Row objects; missing, null or empty draws an empty frame. */
  data?: readonly R[] | null;
  /** The x field, by name or as an accessor `(row, index) => value`; the first field of dates, else of text, else of numbers left, else the row index, when left out. */
  x?: Field<R>;
  /** The field or fields of numbers drawn as lines, by name or accessor, or as `{ field, label }` to name the series. */
  lines?: OneOrMore<Labelled<YField<R>>>;
  /** The field or fields of numbers drawn as bars, by name or accessor, or as `{ field, label }` to name the series. */
  bars?: OneOrMore<Labelled<YField<R>>>;
  /** The field or fields of numbers drawn as lines against a right-hand axis, by name or accessor, or as `{ field, label }` to name the series. */
  y2Lines?: OneOrMore<Labelled<YField<R>>>;
  /** The field or fields of numbers drawn as bars against a right-hand axis, by name or accessor, or as `{ field, label }` to name the series. */
  y2Bars?: OneOrMore<Labelled<YField<R>>>;
};
export type ComboColumnProps<C> = ComboBase & {
  /** An object of columns, arrays or typed arrays of one length; missing, null or empty draws an empty frame. */
  data?: C | null;
  /** The x column; the first column of dates, else of text, else of numbers left, else the row index, when left out. */
  x?: Name<C>;
  /** The column or columns of numbers drawn as lines, or as `{ field, label }` to name the series. */
  lines?: OneOrMore<Labelled<NumberColumn<C>>>;
  /** The column or columns of numbers drawn as bars, or as `{ field, label }` to name the series. */
  bars?: OneOrMore<Labelled<NumberColumn<C>>>;
  /** The column or columns of numbers drawn as lines against a right-hand axis, or as `{ field, label }` to name the series. */
  y2Lines?: OneOrMore<Labelled<NumberColumn<C>>>;
  /** The column or columns of numbers drawn as bars against a right-hand axis, or as `{ field, label }` to name the series. */
  y2Bars?: OneOrMore<Labelled<NumberColumn<C>>>;
};
type LooseComboProps = ComboBase & {
  data?: readonly never[] | null;
  x?: string;
  lines?: OneOrMore<Labelled<string>>;
  bars?: OneOrMore<Labelled<string>>;
  y2Lines?: OneOrMore<Labelled<string>>;
  y2Bars?: OneOrMore<Labelled<string>>;
};

export type ComboProps<D> = { data?: D | null } & (0 extends 1 & D
  ? LooseComboProps
  : [D] extends [ArrayLike<number | null | undefined> | readonly (readonly unknown[])[]]
    ? LooseComboProps
    : [D] extends [readonly (infer R)[]]
      ? ComboRowProps<R>
      : [D] extends [Record<string, ArrayLike<unknown>>]
        ? ComboColumnProps<D>
        : LooseComboProps);

type SankeyBase = Unfocused & {
  /** The nodes' colours in the order the links first name them, repeated when there are fewer, or an object by node name, where a node left out keeps its slot. */
  colors?: PerSeries<string>;
  /** Each ribbon runs from the colour of the node it leaves into the colour of the one it reaches. @default false */
  blend?: boolean;
  /**
   * Writes beside each node its name (`true` or `'name'`), its total in the `locale` (`'value'`), its share as a percent
   * (`'share'`), or what a function of `{ name, value, share }` returns. A share is the node's total over the total of
   * the first column, the nodes no link reaches, 1 for the whole; with a first column of 0 it is undefined, and `'share'`
   * writes nothing.
   * @default true
   */
  text?:
    | boolean
    | 'name'
    | 'value'
    | 'share'
    | ((node: { name: string; value: number; share: number | undefined }) => string);
  /** Node names, each put in this order at the top of its column, above the nodes left out, which keep the order their links give them. A name no node has does nothing. */
  order?: readonly string[];
  /** Names the chart, the tooltip and the table write for the nodes, by node id, the name the links give a node; a node left out writes its id. `colors` and `order` still go by id. */
  labels?: Readonly<Record<string, string>>;
  /** Not used: the nodes are named on the chart. */
  legend?: boolean | LegendOptions;
};
export type SankeyRowProps<R> = SankeyBase & {
  /** Row objects, one link each, a row without a source or a target dropped; missing, null or empty draws an empty frame. */
  data?: readonly R[] | null;
  /** The field that names the node each link leaves, by name or as an accessor `(row, index) => value`; the first text field left when left out. */
  source?: Field<R>;
  /** The field that names the node each link reaches, by name or accessor; the next text field when left out. */
  target?: Field<R>;
  /** The field of numbers the ribbons are as wide as, by name or accessor; the only number field left when left out. */
  value?: YField<R>;
};
export type SankeyColumnProps<C> = SankeyBase & {
  /** An object of columns, arrays or typed arrays of one length, a link per index, one without a source or a target dropped; missing, null or empty draws an empty frame. */
  data?: C | null;
  /** The column that names the node each link leaves; the first text column left when left out. */
  source?: Name<C>;
  /** The column that names the node each link reaches; the next text column when left out. */
  target?: Name<C>;
  /** The column of numbers the ribbons are as wide as; the only number column left when left out. */
  value?: NumberColumn<C>;
};
type LooseSankeyProps = SankeyBase & {
  data?: readonly never[] | null;
  source?: string;
  target?: string;
  value?: string;
};

export type SankeyProps<D> = { data?: D | null } & (0 extends 1 & D
  ? LooseSankeyProps
  : [D] extends [ArrayLike<number | null | undefined> | readonly (readonly unknown[])[]]
    ? LooseSankeyProps
    : [D] extends [readonly (infer R)[]]
      ? SankeyRowProps<R>
      : [D] extends [Record<string, ArrayLike<unknown>>]
        ? SankeyColumnProps<D>
        : LooseSankeyProps);

type TreeProps = Unfocused & {
  /** A root `{ name, value, children }`, or a list of roots, where only a node without children counts by its value; missing, null or empty draws an empty frame. */
  data?: Nested | readonly Nested[] | null;
  /** A colour for each root, or for each child of a single root, repeated when there are fewer, or an object by the name of that branch, where a branch left out keeps its slot. */
  colors?: PerSeries<string>;
  /** Writes each node's name on it, where there is room. @default true */
  text?: boolean;
  /** Not used: the nodes are named on the chart. */
  legend?: boolean | LegendOptions;
};
export type TreemapProps = TreeProps & {
  /** Each branch starts at this opacity, from 0 to 1, at its top and reaches its full colour at the bottom; solid when left out. */
  shade?: number;
};
export type SunburstProps = TreeProps & {
  /** Each branch runs smoothly from its full colour at the centre to this opacity at the rim; lighter ring by ring when left out. */
  shade?: number;
};
