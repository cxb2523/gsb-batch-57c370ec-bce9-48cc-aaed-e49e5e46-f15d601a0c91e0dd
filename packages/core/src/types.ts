import type { Font } from './text.js';
import type { Theme } from './theme.js';

export type Col = ArrayLike<number>;

/** Device pixels: px = ox + x * kx, py = oy - y * ky. left/top/width/height is the plot rectangle. */
export type View = {
  kx: number;
  ox: number;
  ky: number;
  oy: number;
  left: number;
  top: number;
  width: number;
  height: number;
  dpr: number;
  ctx: CanvasRenderingContext2D;
  theme: Theme;
  locale?: Options['locale'];
  /** The chart's font, which labels are measured in. */
  font: Font;
  /** The whole chart's width and height, which labels are kept within. */
  size: readonly [number, number];
  /** With frame 'polar', whether the mark is the only one drawn, and so may move its circle to make room beside it. */
  alone?: boolean;
};

/** A data point and its distance from the pointer in CSS pixels. */
export type Hit = {
  x: number;
  y: number;
  distance: number;
  /** The row's own value where y is not it, such as a stacked bar's, which y places at its top. */
  value?: number;
  /** Which row of the mark was hit, when it draws one shape per row. */
  row?: number;
  /**
   * On an easy chart, the index in `data` (for columns, into the columns) of the one row that was hit;
   * undefined where what was hit stands for no single row, such as a histogram bin or a stack's total.
   */
  source?: number;
  /** The colour of what was hit, where the rows of a mark differ in colour and are not its entries. */
  color?: string;
};

/**
 * Text a mark asks to have drawn at a point of the canvas, in device pixels like the rest of what
 * a mark computes. The chart draws it as DOM, leaves out what would run off the chart or onto a
 * label of higher priority, and shows it as a reveal uncovers it.
 */
export type Label = {
  x: number;
  y: number;
  text: string;
  /** The font size as a multiple of the chart's; 1 by default. */
  scale?: number;
  /** A CSS font-family in place of the chart's, which the label is measured in too. */
  font?: string;
  /** Which edge of the text sits at x; 'center' by default. */
  align?: 'start' | 'center' | 'end';
  color?: string;
  /** The higher wins a collision; ties go to the earlier label. */
  priority?: number;
  /** A line through the points (x1, y1), (x2, y2) and any after them, in the theme's muted colour, shown and left out with the label. */
  leader?: number[];
};

export type Prepared = {
  labels?: Label[];
  /** The circle a polar mark drew in, centre and radius, where it is not the one `Layout` gives by default. */
  circle?: readonly [cx: number, cy: number, r: number];
  /** Lines across the whole plot at a device pixel, drawn as DOM over every canvas and never dimmed. */
  rules?: { x?: number; y?: number; color: string; width: number; dashed: boolean }[];
  /**
   * With a row, that row is drawn at `alpha` and the mark's other rows at `alpha * rest`.
   * A mark that does not draw one shape per row ignores both. Without a row, `rest` is what the chart fades the
   * mark by after it is drawn at `alpha`, as on the WebGL layer. Each label's `color` is read again after each paint().
   */
  paint(alpha: number, row?: number, rest?: number): void;
  /** Draws these rows again over what paint() drew, at full strength, outlined inside in `outline`. */
  select?(rows: readonly number[], outline: string): void;
  /**
   * Present when the mark can move from the shape of the mark it replaced: sets what paint() draws,
   * from that shape (0) to its own (1). It starts at 1, and hit() always answers for 1.
   */
  morph?(t: number): void;
  /**
   * px, py and max are CSS pixels relative to the chart. A mark hit anywhere on its shape, not
   * at a point, reports `max` as its distance, so a point within reach wins over it. A dot the
   * pointer is inside reports the distance to its centre, past `max` too, and `inside: true`.
   */
  hit?(px: number, py: number, max: number): (Hit & { inside?: boolean }) | null;
  /** Row i as hit() reports it, at distance 0, with px and py a CSS pixel inside its shape; null where hit() never gives it, and for a dot centred outside the plot. */
  row?(i: number): Placed | null;
};

/** A hit with a CSS pixel, relative to the chart, inside what was hit. */
export type Placed = Hit & { px: number; py: number };

export type GlLayer = {
  gl: WebGL2RenderingContext;
  clear(): void;
  /** Scales everything drawn so far by k, so a focused group can be drawn on top at full strength. */
  fade(k: number): void;
  destroy(): void;
};

/**
 * Where a filled mark lies at an x. Its value is the real distance between the edges for a band,
 * else `value`, else y2.
 */
export type Sample = { y1: number; y2: number; band?: boolean; value?: number };

/** The glyph of a dot: a circle, or a square, triangle or star with its corners on that circle. */
export type DotShape = 'circle' | 'square' | 'triangle' | 'star';

/** A legend swatch drawn other than as a filled square. */
export type Swatch = {
  /** An outline in this CSS colour, round the mark's colour or round nothing where that is `'none'`. */
  outline?: string;
  /** A line dashed in this pattern, as `line({ dash })` takes it; dotted where every dash is 0. */
  dash?: number[];
  /** A dot's glyph, filled in the mark's colour. */
  shape?: DotShape;
};

export type Mark = {
  /** Names the implementation, e.g. 'line'. */
  type: string;
  /** Identity across update(); defaults to the position in `marks`. */
  key?: string;
  label?: string;
  /** Marks of one group are focused and dimmed together. */
  group?: string;
  color: string;
  /**
   * Compared shallowly, with `type`, across update(): an equal mark keeps its prepared geometry.
   * Values written into the same array are not seen; pass a new array or view to redraw.
   */
  options: object;
  /** Which y axis the mark is drawn against and fits; 'y' when left out, and whenever the chart has no `y2`. */
  yAxis?: 'y' | 'y2';
  points: number;
  /** Columns the 'nice' domains are computed from. */
  channels: { x: Col[]; y: Col[] };
  /**
   * Where the rows stand along x, the only columns follow() reads: `channels.x` can reach past them, as a candle's
   * half width or an error bar's ends do. A mark that stands at no x, as a level error bar or a rule does, gives none.
   * `channels.x` when left out.
   */
  places?: Col[];
  /**
   * Called once per view change; the result is kept and repainted. `previous` is the mark of the
   * same type and key that an update replaced with this one; it has been released by then.
   */
  prepare(view: View, previous?: Mark): Prepared;
  /**
   * Used instead of prepare() once the marks sharing the chart's layer hold enough points.
   * The first such mark's `layer` makes the chart's layer; a mark with another `layer` stays on canvas.
   */
  gl?: {
    layer: (canvas: HTMLCanvasElement) => GlLayer | null;
    prepare: (view: View, layer: GlLayer) => Prepared;
    /** The points at which this mark alone asks for the layer: 10,000 when left out. Marks add up by their shares. */
    from?: number;
    /** The mark belongs under those after it, so it stays on the canvas unless they are all on the layer. */
    under?: true;
  };
  /**
   * What the mark shows at x: a y, or for a filled mark its value and the y range it covers there.
   * A step holds its last sample from there on; a straight line has nothing outside its samples.
   * `straight` asks for a smooth curve as drawn where its rows share a pixel column: straight.
   */
  sampleAtX?(x: number, straight?: boolean): number | Sample | undefined;
  /**
   * The mark's rows in the space sampleAtX answers in: their x, ascending, and what row i shows, read as a sample is.
   * `row` is the index Internals.row() and hits know row i by, when it is not i.
   */
  rows?: { x: Col; at(i: number): number | Sample | undefined; row?(i: number): number };
  /**
   * The tooltip and the live region read the mark at its rows' own x only, where sampleAtX would interpolate between
   * them: at an x with no row, or a row with no value, they write no line for it.
   */
  atRows?: boolean;
  /** A chart has dropped the mark; `layer` is that chart's, so only what was made for it is freed. */
  release?(layer: GlLayer | null): void;
  /**
   * For a mark coloured by value: the colours, as the pixels of a ColorScale's table, and the
   * values that get the first and the last of them. A legend draws it as a strip.
   */
  ramp?(): { table: Uint32Array; lo: number; hi: number };
  /** Drawn at full strength whatever is focused, and always on the canvas: a grid behind other marks, say. */
  backdrop?: true;
  /**
   * How far past the plot area the mark may show, in CSS pixels: a point's radius, half a line's
   * width. Without it a point on the edge of the domain is cut in half.
   */
  overhang?: number;
  /**
   * How far the mark's rows reach from their places, for the whole domains the axes give, as the upper hulls of
   * their edges: on x those below u 1, those above u 0, then the same on y. The margins the chart sizes grow to keep
   * them whole.
   */
  reach?(x: Resolved, y: Resolved): Edge[][];
  /** CSS pixels the mark writes above the plot at a 12px font, which a top margin the chart sizes makes room for at its own size. */
  above?: number;
  /** A reveal uncovers the chart downwards when a mark asks for it; otherwise from the left. */
  reveal?: 'down';
  /**
   * The named parts of a mark that draws several, such as slices, in row order. A legend lists
   * these in place of the mark's own label, and pointing at one focuses that row.
   */
  entries?: { label: string; color: string; swatch?: Swatch }[];
  /** How a legend draws the mark's swatch, where its colour alone does not show it. */
  swatch?: Swatch;
  /** paint() draws the mark as one shape and ignores a row, so selecting any of its rows draws it whole. */
  oneShape?: true;
  /**
   * Laid out by the chart with the other shown marks of the same key, such as a stack: `lay` is
   * given them in listed order and returns the marks drawn in their place.
   */
  arrange?: { key: string; lay(members: readonly Mark[]): Mark[] };
};

/** The rough length of an axis in CSS pixels, whether its labels run along it (x) or across it (y), at most how many pixels along it one label takes, as a rotated one needs fewer, and the font its labels are measured in: 12px system-ui when left out. */
export type Room = { length: number; horizontal: boolean; slot?: number; font?: Font };

export type Tick = { value: number; label: string };
export type Resolved = { lo: number; hi: number; ticks: Tick[] };

/** What x, y and y2 take: a linear axis unless `scale` replaces it, as the axes time(), log(), band() and bare() return do. */
export type Axis = {
  /**
   * 'nice' widens the extent of the marks' columns to whole steps; 'data' keeps it exact. A pair with one number
   * fixes that end and fits the other, as `[0, 'nice']`, on a linear axis only.
   */
  domain: [number, number] | [number, 'nice' | 'data'] | ['nice' | 'data', number] | 'nice' | 'data';
  /** The axis' name, in the chart's description, tooltip and table, and its title; an empty string names none. */
  label: string;
  /** `false` draws no title and keeps no room for one, while `label` still names the axis. */
  title?: false;
  /** Draws no ticks, tick text, title or grid lines for this axis, which places the marks as it would shown; the label still names it in the chart's description. @default false */
  hidden?: boolean;
  /** Turns the tick text by this many degrees, -90 to 90, each label ending at its tick; on x only. @default 0 */
  rotate?: number;
  /**
   * Replaces the built-in linear scale. It receives the axis itself, so one function serves every
   * axis of its kind and two axes with equal fields compare as equal across update(); a function
   * giving the extent of the marks' columns on this axis, which scans them the first time it is
   * called; the room there is for ticks; the chart's text for a number, for an axis with no `format` of its
   * own; and the chart's `locale`. It runs again whenever that room may have changed.
   */
  scale?(
    axis: Axis,
    extent: () => [number, number],
    room?: Room,
    number?: (value: number) => string,
    locale?: string | readonly string[],
  ): Resolved;
  /**
   * Which marks the extent is taken from: those shown (the default), or all of them, hidden or not.
   * 'window', on a y axis with an automatic domain, takes it from the shown marks inside the x window
   * while there is one and y has no window of its own.
   */
  fit?: 'shown' | 'all' | 'window';
  /**
   * Ticks at the multiples of this, thinned to every k-th when their labels do not fit; 'nice' rounds to it.
   * A step that would give 990 ticks or more across what is shown gives way to the automatic one.
   */
  step?: number;
  /** The text of each tick, on the built-in scale and on time(); define it once, not anew in each update. */
  format?: (value: number) => string;
  /** A transformed axis, such as log(): a real value in the space the marks' columns are in, and back. */
  to?(real: number, axis: Axis): number;
  /** The inverse of `to`: a value in the marks' space back to the real one. */
  from?(v: number, axis: Axis): number;
};
export type Margin = { top: number; right: number; bottom: number; left: number };
export type Span = [number, number];
/** A thing at fraction u of an axis, 0 at its low end, that reaches half CSS pixels to either side of its place. */
export type Edge = { u: number; half: number };

/** The geometry of a chart, for an app drawing its own nodes over it; each change gives a new one, never mutated. Pixels are CSS pixels relative to the chart. */
export type Layout = {
  readonly width: number;
  readonly height: number;
  /** The plot rectangle is inside it. */
  readonly margin: Readonly<Margin>;
  readonly frame: NonNullable<Options['frame']>;
  /** What is shown on an axis, in real values, as the app passes them; the axes and the conversions are there only with frame 'axes'. */
  readonly x?: LayoutAxis;
  readonly y?: LayoutAxis;
  /** Only when there is a second axis. */
  readonly y2?: LayoutAxis;
  /** A real value as a pixel, also outside what is shown. */
  readonly xPx?: (x: number) => number;
  /** On `y` unless the second axis is named. */
  readonly yPx?: (y: number, axis?: 'y' | 'y2') => number;
  /** A pixel as a real value. */
  readonly xValue?: (px: number) => number;
  readonly yValue?: (px: number, axis?: 'y' | 'y2') => number;
  /**
   * Only with frame 'polar': the centre of the plot rectangle and half its shorter side, the circle a pie, radial bars
   * and a sunburst fill. A pie alone in its chart that writes labels outside its slices is smaller, in the room
   * they leave, and this is its circle. A radar draws inside it, its rim smaller by the room its spoke names take.
   */
  readonly cx?: number;
  readonly cy?: number;
  readonly r?: number;
};
export type LayoutAxis = { readonly domain: Readonly<Span>; readonly ticks: readonly Readonly<Tick>[] };

/**
 * The user's pointer, and the nearest thing within 20 px of it or a dot it is inside, or null. px and py are
 * the pointer in CSS pixels relative to the chart; the hit is the one onClick gets, in real values, and its own
 * px and py are where it is anchored, such as a dot's centre. onClick's second argument differs: it is values,
 * not pixels.
 */
export type Hover = { px: number; py: number; hit: (Hit & { mark: Mark; px: number; py: number }) | null };

export type Options = {
  /** The width in CSS pixels; when omitted the chart follows its container. */
  width?: number;
  /** The height in CSS pixels; when omitted the chart follows its container. */
  height?: number;
  /** CSS pixels around the plot area for ticks and labels. A side left out is sized from the labels. */
  margin?: Partial<Margin>;
  /** The horizontal axis; `{ domain: 'nice', label: '' }` when left out. */
  x?: Axis;
  /** The vertical axis; `{ domain: 'nice', label: '' }` when left out. */
  y?: Axis;
  /**
   * A second y axis, drawn on the right, for the marks given `yAxis: 'y2'`: it takes its extent from
   * those marks alone. Grid lines come from `y` only. Left out, there is none and every mark is on `y`.
   */
  y2?: Axis & {
    /**
     * 'zero' puts zero at the same height on y and y2, widening y2, and y where y2 cannot reach, to take it in;
     * with x zoomed, an axis fitted to the window widens and the other stays as shown.
     * It moves no number given in a `domain` and waits while either axis has a window of its own;
     * both axes must be linear.
     */
    align?: 'zero';
  };
  /**
   * Which grid lines to draw: 'x' at the x ticks, 'y' at the y ticks, 'both', `true` those of the value axis (`y`, or `x` when
   * `valueAxis` is 'x'), `false` none; another string throws. A hidden axis draws none of its own, unless `compact`. The tick marks of `x` stay either way. @default true
   */
  grid?: boolean | 'x' | 'y' | 'both';
  /**
   * For a small tile, as an easy chart's `sparkline` sets: each side with no tick text keeps only what the marks
   * overhang, and the top half a line where a y axis is shown; a side `margin` gives is kept. A hidden axis keeps the
   * grid lines `grid` asks for. Only with frame 'axes'. @default false
   */
  compact?: boolean;
  /** The axis the values run along: with 'x', as for lying bars, the grid lines stand at the x ticks and the description names x by y. @default 'y' */
  valueAxis?: 'x' | 'y';
  /**
   * 'polar' and 'blank' have no axes: a mark is given the plot rectangle only, and reports a hit
   * as fractions of it, x from the left and y from the bottom. 'polar' is for marks drawn round
   * a centre, such as arcs(); it differs from 'blank' in how a reveal uncovers it.
   * @default 'axes'
   */
  frame?: 'axes' | 'polar' | 'blank';
  /** What the chart draws, made by line(), bar() and the other mark functions. */
  marks: Mark[];
  /** Read once, when the chart is created. */
  use?: Feature[];
  /**
   * What assistive technology reads for the chart; by default the axis labels and the names of
   * the labelled marks. The data itself is not exposed.
   */
  description?: string;
  /**
   * The locale numbers and dates are written in, as `Intl` takes it: the ticks of a linear, log() or time() axis, the
   * shares arcs() and funnel() write, the rings of radar() and the ends of a legend's colour strip. An axis's own
   * `format` is left as it is. Left out, numbers are written as `String` writes them, shares as a whole percent and
   * dates with English month names and a 24-hour clock.
   */
  locale?: string | readonly string[];
  /**
   * Opacity multiplier for every other group while one is focused. Under animate() a change of focus eases to it over
   * 150 ms, and back 50 ms after focus is lost; an update of `dim` itself is painted at once. @default 1
   */
  dim?: number;
  /** `light` when left out. Replaced by another object, CSS variables are read again, and the chart is restyled if a colour changed. */
  theme?: Theme;
  /**
   * The part of each axis shown, in its values; a side left out shows the whole domain. It is shown
   * clamped to the domain but kept as given, so it comes back when the domain grows again.
   */
  view?: { x?: Span; y?: Span; y2?: Span };
  /**
   * Called with the window shown once a feature has moved it; never for update(). y is left out
   * when the y axis fits the x window and has no window of its own, and y2 likewise, or when there
   * is no second axis. A gesture on y moves y2 through the same pixels.
   */
  onViewChange?(view: { x: Span; y?: Span; y2?: Span }): void;
  /** The series not drawn, by the id a legend lists a mark under: its `group`, or its `label`. */
  hidden?: string[];
  /** Called with the hidden ids once a feature has changed them; never for update(). */
  onHiddenChange?(hidden: string[]): void;
  /**
   * The series drawn on top at full strength, and every other at `dim`, by the id `hidden` uses, while the
   * pointer and the legend focus nothing: one they focus wins until they leave it. null, an id no shown mark
   * has, and a `dim` of 1 dim nothing.
   */
  focused?: string | null;
  /**
   * Rows the app has picked out, by the id `hidden` uses: drawn at full strength, and every other row
   * at `dim`, while the pointer and the legend focus nothing. Bars and dots outline them; a mark drawn as one shape, such as
   * a line or an area, is drawn whole, and other marks draw the rows without an outline. Unknown ids
   * and rows are ignored. A translucent row is drawn over its dimmed copy, so it shows a little
   * stronger than when focused.
   */
  selected?: { id: string; rows: number[] }[] | null;
  /**
   * Called for a click on the plot, but not for one that ends a drag: with what is within 20 px of
   * it or a dot it is inside, or null, and the values at the click, y2 among them when there is a
   * second axis. A hit's y is on its mark's own axis. While it is set, the cursor is a pointer over a hit.
   */
  onClick?(hit: (Hit & { mark: Mark }) | null, at: { x: number; y: number; y2?: number }): void;
  /**
   * A pointer to show as if the user's were there, such as another chart's: a tooltip shows at it
   * while the user's own is not on the chart. Without y, an x tooltip focuses no series and a
   * nearest one shows nothing. The height may be given on the second axis instead, as y2; with both, y2 is used.
   */
  pointer?: { x: number; y?: number; y2?: number } | null;
  /** Called as the user's pointer moves over the plot, and with null once as it leaves or a drag starts; never for update(). */
  onPointerChange?(pointer: { x: number; y: number; y2?: number } | null): void;
  /**
   * Called with the chart's geometry after the first paint, inside plot(), and whenever the size, the
   * margin, what an axis shows, its ticks or its title change; also when it is set where there was
   * none, but not for another function in its place. Nothing is called while the chart has no room.
   */
  onLayout?(layout: Layout): void;
  /**
   * Called as the user's pointer, or the point a11y()'s keys chose, moves over the plot, and when what is under it
   * at rest changes, such as after a zoom or new data; with null once as it leaves the plot or a drag starts. A mark
   * that answers no pointer, such as a line without `hit`, gives a null hit. Nothing is called twice for the same pointer and hit.
   */
  onHover?(hover: Hover | null): void;
};

export type Chart = {
  update(options: Partial<Omit<Options, 'use'>>): void;
  destroy(): void;
  /** An element over the whole chart, under its tooltip, for the app's own DOM. Made when first read; it takes no pointer. */
  readonly overlay: HTMLElement;
};

/**
 * Wraps a repaint. `draw` paints the chart now; `draw(0)` paints it with no marks. `why` says what
 * changed: the data, the size, or only focus and dimming.
 */
export type Painter = (draw: (reveal?: number) => void, why: 'data' | 'size' | 'focus') => void;

/**
 * What a feature works with. Pixel values are CSS pixels relative to the chart. A feature is set
 * up before the first paint: the pixel helpers, hit(), view(), fit() and propose()
 * work from that paint on.
 */
export type Internals = {
  /** The document of the element the chart was made in, which creates its nodes and takes its listeners. */
  doc: Document;
  /**
   * That document's window, or this one when it has none: frames, timers, observers, media queries and
   * styles are asked of it.
   */
  win: Window & typeof globalThis;
  root: HTMLElement;
  /** The 2D canvas holding the grid and every mark that is not on WebGL. */
  canvas: HTMLCanvasElement;
  /** What Chart.overlay gave, once it was read. Set to carry over that of a chart this one replaces. */
  overlay: HTMLElement | undefined;
  /** One painter per chart; the last one set wins. */
  onPaint(painter: Painter | undefined): void;
  /**
   * Moves the marks changed by the last update between their previous shape (0) and their own (1).
   * False, and nothing moves, unless every changed mark can morph and none was added or removed.
   */
  morph(t: number): boolean;
  /**
   * Sets how far the dim has come, 0 at full strength to 1 at `dim`, on what is lit or, while nothing is, on what was
   * lit last; left out, the dim is where focus and selection put it, as without an ease. Gives whether they dim
   * anything, and whether the paint under way is a change of focus: of the pointer's, the legend's or `focused`.
   */
  shade(k?: number): [dimmed: boolean, moved: boolean];
  /**
   * The outline, in CSS pixels, of what a reveal has uncovered at this progress: the plot from
   * the left or from the top, or in a polar frame swept round from twelve o'clock.
   */
  revealed(progress: number): [number, number][];
  /**
   * Keeps room above the plot. `space` is asked on every layout, with the plot's left edge and
   * width in CSS pixels, for the height it needs; it must be cheap and measure nothing.
   * ponytail: one caller, and the top only; other sides when a feature needs them.
   */
  reserve(space: (left: number, width: number) => number): void;
  /**
   * Uncovers the WebGL layer and the marks' labels to this progress, at an opacity; the next
   * draw() shows all of them again.
   */
  reveal(progress: number, opacity?: number): void;
  layer<K extends keyof HTMLElementTagNameMap>(tag: K, css?: string): HTMLElementTagNameMap[K];
  /** The marks shown: those listed, less the hidden ones. */
  marks(): readonly Mark[];
  /** Every mark in `marks`, hidden or not. */
  listed(): readonly Mark[];
  hidden(): readonly string[];
  /** Hides these ids, shows the rest, and passes them to onHiddenChange; nothing when they are already hidden. */
  hide(ids: string[]): void;
  size(): { width: number; height: number };
  margin(): Margin;
  theme(): Theme;
  /** The font the chart's text is in, as read from where the chart stands. */
  font(): Font;
  locale(): Options['locale'];
  /** A CSS colour with its variables resolved, as the canvas draws it. */
  color(css: string): string;
  xPx(x: number): number;
  /** On `y` unless the second axis is named; a mark's own is yAxis(mark). */
  yPx(y: number, axis?: 'y' | 'y2'): number;
  xValue(px: number): number;
  yValue(px: number, axis?: 'y' | 'y2'): number;
  /** The y axis a mark is on: 'y2' only when the chart has one and the mark asks for it. */
  yAxis(mark: Mark): 'y' | 'y2';
  /** The window shown on each axis, in the marks' space; y2 only when there is a second axis. */
  view(): { x: Span; y: Span; y2?: Span };
  /** Whether the app's view or a gesture holds a window on this axis, which stays put as the domain grows, even one as wide as the domain. */
  windowed(axis: 'x' | 'y' | 'y2'): boolean;
  /** The whole domain on each axis: the widest window propose() shows. */
  domain(): { x: Span; y: Span; y2?: Span };
  /**
   * Shows this window, or with null the whole domain, clamped to the domain, and passes it to
   * onViewChange; a side left out keeps its window, and a side given as undefined shows its whole
   * domain. False, and nothing happens, when what is shown would not change. A y given without a y2
   * takes the second axis with it, through the same pixels. A side given just as it is shown, with no
   * window of its own, is not held: an axis fitted to its marks goes on fitting them.
   */
  propose(view: { x?: Span; y?: Span; y2?: Span } | null): boolean;
  /** The window propose() would show for this view, without showing it. */
  fit(view: { x?: Span; y?: Span; y2?: Span } | null): { x: Span; y: Span; y2?: Span };
  /** A value in the marks' space as the app sees it. */
  real(axis: 'x' | 'y' | 'y2', v: number): number;
  frame(): NonNullable<Options['frame']>;
  /**
   * Which feature a drag over the plot belongs to. `pan` is 'plain' when every drag pans and a brush
   * gets none, and 'shift' when a drag with shift held pans and a brush keeps the plain ones; with no
   * brush a plain drag then pans too, unless zoom() was given `drag: 'shift'`. `active` is set while
   * a drag or a gesture is under way, and until the click after its release has gone by.
   * `child` is set while a press that began on a child of the overlay is held.
   */
  drag: { brush: boolean; pan: 'plain' | 'shift' | false; active: boolean; readonly child: boolean };
  /** Runs every feature's update() and then reports the hover to the app, for a change under a resting pointer that the chart cannot see, such as the end of a drag. */
  sync(): void;
  /** `without` leaves out the marks of that type while the hit is chosen. */
  hit(px: number, py: number, max: number, without?: string): (Hit & { mark: Mark }) | null;
  /** Row i of a shown mark by index, so rows that share a pixel are each reached; null when it is not drawn. */
  row(mark: Mark, i: number): Placed | null;
  /**
   * The point the keys chose, set by the feature that steps through rows: until the user's pointer next moves it wins
   * over both pointers in the tooltip, the dimming and onHover. Asked each time, it gives null while its row is not drawn.
   */
  keyed?:
    | (() => { mark: Mark; row: number; px: number; py: number; hit: (Hit & { mark: Mark }) | null } | null)
    | null;
  /** The app's `pointer`, or null when there is none or its x is outside the plot; a y outside the plot is dropped. */
  pointer(): { x: number; y?: number } | null;
  /**
   * Dims everything outside the group. When the chart holds no second group to dim, a row focuses
   * that one row of its mark instead and dims the mark's other rows.
   */
  focus(group: string | null, row?: { mark: Mark; row: number }): void;
};

/**
 * update() runs whenever what is under a resting pointer may have changed: after the first paint, for
 * new options or a new size, a series hidden or shown, a new window, at the end of a drag, and at the
 * start and the end of a press on a child of the overlay. A theme that changes no colour is no new option.
 * letGo() runs before the repaint for each of these but the first paint, the end of a drag, a press and an
 * update of only `pointer` or callbacks, so a focus dropped there does not cut a data animation short.
 */
export type Feature = (chart: Internals) => { update?(): void; letGo?(): void; destroy(): void };
