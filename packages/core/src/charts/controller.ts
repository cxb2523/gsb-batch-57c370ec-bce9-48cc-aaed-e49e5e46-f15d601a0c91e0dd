import { plot } from '../chart.js';
import { equal } from '../equal.js';
import { light, type Theme } from '../theme.js';
import type { Chart, Feature, Hover, Internals, Layout, Mark, Options, Span } from '../types.js';
import type { Grouped } from '../features/tooltip.js';
import { themeOf } from './defaults.js';
import { source, type Data, type Source } from './source.js';
import type { Axes, Base } from './types.js';
import { systemZone } from '../zone.js';

export type ControllerProps = Omit<Base, 'tooltip' | 'a11y' | 'table'> &
  Pick<Axes, 'view' | 'onViewChange'> & { data?: unknown };
export type Context = {
  source: Source<never>;
  theme: Theme;
  /** The series colours when the props give none; the built-in palette of the theme when left out. */
  palette?: readonly string[];
  /** make() runs again only when deps differ, element by element, from the last call under this name. */
  memo: <T>(name: string, deps: readonly unknown[], make: () => T) => T;
};
type Passed =
  | 'view'
  | 'hidden'
  | 'selected'
  | 'focused'
  | 'pointer'
  | 'onViewChange'
  | 'onHiddenChange'
  | 'onClick'
  | 'onPointerChange'
  | 'onLayout'
  | 'onHover';
export type Built = {
  options: Omit<Options, 'use' | Passed>;
  /** Compared by value across updates: a change recreates the chart. */
  features: unknown;
  use(): Feature[];
  /** Compared by value across updates: a change that keeps the chart runs the features' update(), as an open table shows the text it read. */
  texts?: unknown;
  /** The chart's text, as its tooltip gives it, made whether or not a tooltip is installed. */
  text?: Grouped;
  /** The row of the data that row `row` of `mark` draws, where that is exactly one. */
  rowOf?(mark: Mark, row: number): number | undefined;
  /** What a `focused` id throws, on a chart whose ids are the parts of one mark. */
  unfocused?: string;
  /** Whether the y band runs top-down, on an easy chart whose y is a band: a window carried as it turns is put in its new order. */
  down?: boolean;
  /** Points `text` and the features use() made at this build's values: use() calls it, an update that keeps the chart, and a failed update for the build it keeps. */
  adopt?(): void;
};
export type Build<P> = (props: P, context: Context) => Built;
export type EasyChart<P> = {
  update(props: Partial<P>): void;
  destroy(): void;
  readonly chart: Chart;
  /** The chart's own overlay, the same element with its children when the chart is made again. */
  readonly overlay: HTMLElement;
  /**
   * Reads the element's styles again, for a change the chart cannot see, such as a class toggled on an ancestor:
   * `'auto'`, the font and the `--swiftplot-*` variables. Repaints only if something changed; nothing after destroy().
   * One computed-style read of the element, plus one per distinct `var()` or `light-dark()` colour the chart draws.
   */
  refresh(): void;
};

const STATE = ['view', 'hidden', 'selected', 'pointer', 'focused'] as const;
const CALLBACKS = ['onHiddenChange', 'onPointerChange'] as const;
/** Checked at every build and update, as `focused` alone rebuilds nothing. */
export const refuse = (p: Pick<Base, 'focused'>, b: Built) => {
  if (b.unfocused && p.focused != null) throw new Error(b.unfocused);
};
export const PASSED = new Set<string>([
  ...STATE,
  ...CALLBACKS,
  'onClick',
  'onViewChange',
  'onLayout',
  'onHover',
]);

/** As the core keeps a mark: by key, type and options. */
const sameMarks = (a: readonly Mark[], b: readonly Mark[]) =>
  a.length === b.length &&
  a.every((m, i) => m.key === b[i]!.key && m.type === b[i]!.type && equal(m.options, b[i]!.options));

const lengthsOf = (d: unknown) =>
  d == null
    ? []
    : typeof (d as ArrayLike<unknown>).length === 'number'
      ? [(d as ArrayLike<unknown>).length]
      : Object.values(d).map(c => (c as ArrayLike<unknown> | undefined)?.length);

type Read = { data: unknown; lengths: unknown[]; version: number | undefined; source: Source<never> };

export function create<P extends ControllerProps>(
  el: HTMLElement,
  initial: P,
  build: Build<P>,
): EasyChart<P> {
  let props = initial;
  let read: Read | undefined;
  const readSource = (p: P): Read => {
    const lengths = lengthsOf(p.data);
    const bumped = read && read.version !== p.dataVersion;
    if (read && !bumped && read.data === p.data && equal(read.lengths, lengths)) return read;
    return {
      data: p.data,
      lengths,
      version: p.dataVersion,
      source: source(
        p.data as Data | null | undefined,
        !!bumped || (!!read && !equal(read.lengths, lengths)),
      ) as Source<never>,
    };
  };

  const memos = new Map<string, { deps: readonly unknown[]; value: unknown }>();
  const memo = <T>(name: string, deps: readonly unknown[], make: () => T): T => {
    const hit = memos.get(name);
    if (hit && hit.deps.length === deps.length && hit.deps.every((d, i) => Object.is(d, deps[i])))
      return hit.value as T;
    const value = make();
    memos.set(name, { deps, value });
    return value;
  };

  let internals: Internals | undefined;
  let overlay: HTMLElement | undefined;
  const keep: Feature = c => {
    overlay ??= internals?.overlay;
    if (overlay) c.overlay = overlay;
    internals = c;
    return { destroy() {} };
  };
  let windowed: { x?: Span; y?: Span; y2?: Span } = {};
  const remember = (v: { x?: Span; y?: Span; y2?: Span }) => {
    const whole = internals!.domain();
    for (const k of ['x', 'y', 'y2'] as const) {
      const side = v[k];
      const all = whole[k]?.map(e => internals!.real(k, e));
      if (side && String(side) !== String(all)) windowed[k] = [...side];
      else delete windowed[k];
    }
  };
  const onViewChange = (v: { x: Span; y?: Span; y2?: Span }) => {
    remember(v);
    props.onViewChange?.(v);
  };

  // The app may update the chart from onLayout or onHover, which must not run inside an update still being applied.
  let applying = false;
  let pending: { layout?: Layout; hover?: Hover | null } = {};
  let hovered = false;
  let shown: Hover | null = null;
  let told: number | undefined;
  const sourced = <H extends { mark: Mark; row?: number }>(hit: H): H => {
    const at = hit.row === undefined ? undefined : built.rowOf?.(hit.mark, hit.row);
    return at !== undefined && Number.isInteger(at) && at >= 0 && at < read!.source.length
      ? { ...hit, source: at }
      : hit;
  };
  const tell = (hover: Hover | null) => {
    if (!props.onHover) return;
    hovered = !!hover;
    shown = hover;
    const hit = hover?.hit && sourced(hover.hit);
    told = hit?.source;
    props.onHover?.(hit ? { ...hover, hit } : hover);
  };
  const onClick: NonNullable<Options['onClick']> = (hit, at) => props.onClick?.(hit && sourced(hit), at);
  const onLayout = (layout: Layout) => {
    if (applying) pending.layout = layout;
    else props.onLayout?.(layout);
  };
  const onHover = (hover: Hover | null) => {
    if (applying) pending.hover = hover;
    else tell(hover);
  };
  // The hover is read after onLayout, as an update made from it reports a newer one itself.
  const flush = () => {
    const { layout } = pending;
    delete pending.layout;
    try {
      if (layout) props.onLayout?.(layout);
    } finally {
      const { hover } = pending;
      delete pending.hover;
      if (hover !== undefined && !destroyed) tell(hover);
    }
  };

  const wanted = (p: P, b: Built): Record<string, unknown> => {
    const w: Record<string, unknown> = {
      ...b.options,
      onViewChange,
      onLayout: p.onLayout && onLayout,
      onHover: p.onHover && onHover,
      onClick: p.onClick && onClick,
    };
    for (const k of CALLBACKS) w[k] = p[k];
    for (const k of STATE) if (p[k] !== undefined) w[k] = p[k];
    return w;
  };

  let theme: Theme;
  let palette: readonly string[];
  const onTheme = (t: Theme, p: readonly string[]) => {
    if (destroyed) return;
    const fresh = t !== theme;
    if (fresh || p !== palette) {
      const was = [theme, palette] as const;
      theme = t;
      palette = p;
      apply(props, read, () => ([theme, palette] = was));
      if (fresh) return;
    }
    // An equal copy is how the core is asked to read its CSS variables again; it repaints only if one changed.
    if (live) guarded(() => chart.update({ theme: { ...((sent.theme as Theme | undefined) ?? light) } }));
  };
  let themed = themeOf(el, props.theme, onTheme);
  ({ theme, palette } = themed);
  let built: Built;
  let sent: Record<string, unknown>;
  let chart: Chart;
  // A chart in the system's zone reads it at each build; an update after the zone moved builds again.
  let zone = systemZone();
  try {
    built = build(props, { source: (read = readSource(props)).source, theme, palette, memo });
    refuse(props, built);
    sent = wanted(props, built);
    chart = plot(el, { ...(sent as Options), use: [...built.use(), keep] });
  } catch (e) {
    themed.dispose();
    throw e;
  }
  if (props.view) remember(props.view);
  let down = built.down;
  let destroyed = false;
  let live = true;
  let held: readonly string[] = [];

  /** undo runs only when change() throws, as a throw from the callbacks flushed after it leaves the update applied. */
  function apply(next: P, r?: Read, undo?: () => void) {
    guarded(() => {
      try {
        change(next, r);
      } catch (e) {
        // A build's use() points the live text at it before its features can throw.
        built.adopt?.();
        undo?.();
        throw e;
      }
    });
  }

  function guarded(run: () => void) {
    applying = true;
    try {
      run();
    } finally {
      applying = false;
      flush();
    }
  }

  /** With r, the options are built again from it; without, only passed props changed. */
  function change(next: P, r?: Read) {
    refuse(next, built);
    let b = built;
    let t = themed;
    let th = theme;
    let pa = palette;
    let uses: Feature[] | undefined;
    if (r) {
      if (next.theme !== props.theme) ({ theme: th, palette: pa } = t = themeOf(el, next.theme, onTheme));
      try {
        b = build(next, { source: r.source, theme: th, palette: pa, memo });
        if (!equal(b.features, built.features)) uses = b.use();
      } catch (e) {
        if (t !== themed) t.dispose();
        throw e;
      }
    }
    const want = wanted(next, b);
    const hidden = live ? internals!.hidden() : held;
    // A window kept as bars lie down or stand up is in values the swapped axes do not have.
    const stale =
      b.options.valueAxis === built.options.valueAxis ? [] : (['x', 'y'] as const).filter(k => k in windowed);
    // An ascending band drops a descending window, where a top-down one takes either order. The last known direction
    // (no data has none) decides: a window turns when it flips, and one the ascending band dropped stays dropped.
    const flipped = b.down !== undefined && down !== undefined && b.down !== down && !!windowed.y;
    const dropped = flipped && down === false && windowed.y![0] > windowed.y![1];
    const dest = { ...windowed };
    for (const k of stale) delete dest[k];
    if (next.view === undefined && dropped) delete dest.y;
    else if (next.view === undefined && flipped && dest.y)
      dest.y = dest.y[0] > dest.y[1] === b.down ? dest.y : [dest.y[1], dest.y[0]];
    const carried = (p: P, w: typeof windowed) => {
      return {
        ...(p.view === undefined && Object.keys(w).length && { view: { ...w } }),
        ...(p.hidden === undefined && hidden.length && { hidden: [...hidden] }),
      };
    };
    const fail = (e: unknown): never => {
      if (t !== themed) t.dispose();
      pending = hovered ? { hover: null } : {};
      held = hidden;
      try {
        chart = plot(el, { ...sent, ...carried(props, windowed), use: [...built.use(), keep] } as Options);
        live = true;
      } catch {}
      throw e;
    };
    const drop = () => {
      if (!live) return;
      live = false;
      if (hovered) pending.hover = null;
      chart.destroy();
    };
    const commit = (s: Record<string, unknown>) => {
      props = next;
      if (r) read = r;
      built = b;
      theme = th;
      palette = pa;
      if (t !== themed) {
        themed.dispose();
        themed = t;
      }
      sent = s;
      if (b.down !== undefined) down = b.down;
      windowed = dest;
      if (!next.onHover) [shown, told, hovered] = [null, undefined, false];
    };
    if (!live) uses ??= b.use();
    if (uses) {
      try {
        drop();
        chart = plot(el, { ...want, ...carried(next, dest), use: [...uses, keep] } as Options);
        live = true;
      } catch (e) {
        fail(e);
      }
      commit(want);
      if (next.view) remember(next.view);
      return;
    }
    // view and hidden come back from the live chart through carried(); selected and pointer only from sent.
    const kept = { ...sent };
    for (const k of ['view', 'hidden'] as const) if (!(k in want)) delete kept[k];
    const partial: Record<string, unknown> = {};
    for (const k of new Set([...Object.keys(kept), ...Object.keys(want)])) {
      if (!(k in want) && (STATE as readonly string[]).includes(k)) continue;
      const [was, now] = [kept[k], want[k]];
      // A theme replaced by an equal one is how an app asks for changed CSS variables to be read again.
      const same =
        k === 'theme'
          ? was === now
          : k === 'marks'
            ? sameMarks(was as Mark[], now as Mark[])
            : equal(was, now);
      if (!same) partial[k] = now;
    }
    if ((stale.length || flipped) && next.view === undefined) partial.view = { ...dest };
    const reread = !equal(b.texts, built.texts);
    try {
      b.adopt?.();
      if (Object.keys(partial).length) chart.update(partial);
      if (reread) internals!.sync();
    } catch (e) {
      try {
        drop();
      } catch {}
      fail(e);
    }
    commit(Object.assign(kept, partial));
    // A stored window is held only where the band showed it, turned only when its direction flips, and kept through an
    // empty build, whose placeholder domain it may match: so only the app's own view is checked against the domain.
    if (next.view && partial.view) remember(partial.view as { x?: Span; y?: Span });
    // The core sees no new hover when the rows only moved within data; their source still changed.
    if (r && shown?.hit && pending.hover === undefined && sourced(shown.hit).source !== told)
      pending.hover = shown;
  }

  return {
    get chart() {
      return chart;
    },
    get overlay() {
      return (overlay ??= chart.overlay);
    },
    update(partial) {
      if (destroyed) return;
      const next = { ...props, ...partial };
      const now = systemZone();
      const changed =
        now !== zone ||
        Object.keys(partial).some(k => !PASSED.has(k) && props[k as keyof P] !== next[k as keyof P]);
      const r = readSource(next);
      apply(next, changed || r !== read ? r : undefined);
      zone = now;
      // As on plot(), an empty update measures the host again, where no ResizeObserver sees it change.
      if (!Object.keys(partial).length && live) guarded(() => chart.update({}));
    },
    refresh() {
      if (!destroyed) themed.refresh();
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      themed.dispose();
      if (live) chart.destroy();
    },
  };
}
