import { blank, context } from './blank.js';
import { extend, resolver, windowOf } from './color.js';
import { copied, keep, sameData } from './equal.js';
import { owns, position, presses, released, strayed } from './features/pointer.js';
import { circleIn, turnAt, upTo } from './marks/common.js';
import { extent, fixed, scale } from './scale.js';
import { resolve as bareScale } from './scales/bare.js';
import { fontAt, fontOf, numberText, widest as widestOf } from './text.js';
import { light, type Theme } from './theme.js';
import type {
  Axis,
  Chart,
  Edge,
  Feature,
  GlLayer,
  Hit,
  Hover,
  Internals,
  Layout,
  Margin,
  Mark,
  Options,
  Painter,
  Prepared,
  Resolved,
  Room,
  Span,
  View,
} from './types.js';

export const NEAREST_PX = 20;
/** By handle and by root element, gives a chart's internals, repainted now unless quiet: false while it has no room to draw, undefined once destroyed. */
export const captures = new WeakMap<Chart | Element, (quiet?: boolean) => Internals | false | undefined>();
const RELEASES = ['pointermove', 'pointerup', 'pointercancel'] as const;

// What an update of these alone leaves alone: a tip held by a tap stays.
const LIGHT = new Set([
  'pointer',
  'onClick',
  'onPointerChange',
  'onViewChange',
  'onHiddenChange',
  'onLayout',
  'onHover',
  'focused',
]);

// ponytail: measured crossover is somewhere between 10k and 100k points; tune per device if it matters.
const GL_FROM = 10_000;

const same = (a: object, b: object) => {
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every(
      k =>
        Object.hasOwn(b, k) &&
        Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
    )
  );
};

type Scaled = Resolved & { lines?: Resolved['ticks'] };
const AUTO: Axis = { domain: 'nice', label: '' };
const NONE: Axis = { domain: [0, 1], label: '', scale: () => ({ lo: 0, hi: 1, ticks: [] }) };
type Lit = readonly [id: string | null, of: (k: Mark) => string | undefined];
const groupOf = (k: Mark) => k.group;
const isLit = (k: Mark, lit: Lit | null) => !!lit && !k.backdrop && lit[1](k) === lit[0];
const bare = (o: Options) => o.frame === 'polar' || o.frame === 'blank';

/** The edge of a hull with the largest f, which along a hull rises and then falls. */
export const most = (cs: Edge[], f: (c: Edge) => number) => {
  let lo = 0;
  let hi = cs.length - 1;
  while (lo < hi) {
    const i = (lo + hi) >> 1;
    if (f(cs[i]!) < f(cs[i + 1]!)) lo = i + 1;
    else hi = i;
  }
  return cs[lo];
};
type YKey = 'y' | 'y2';
type Key = 'x' | YKey;
type Window = { x?: Span; y?: Span; y2?: Span };
const axisOf = (o: Options, which: Key) => (bare(o) ? NONE : (o[which] ?? AUTO));
const titleOf = (o: Options, which: Key) => {
  const a = axisOf(o, which);
  return a.hidden || a.title === false ? '' : a.label;
};
const sameAxis = (a: Axis, b: Axis) =>
  same({ ...a, domain: String(a.domain) }, { ...b, domain: String(b.domain) });
const within = (want: Span | undefined, [lo, hi]: Span, least = (hi - lo) * 1e-6): Span | undefined => {
  if (!want) return undefined;
  let [a, b] = want;
  if (!(a <= b) || !Number.isFinite(a) || !Number.isFinite(b)) return undefined;
  const w = Math.max(b - a, least);
  if (w >= hi - lo) return [lo, hi];
  const narrow = b - a < least;
  if (narrow) a = (a + b) / 2 - w / 2;
  const s: Span = !(a >= lo) ? [lo, lo + w] : a + w > hi ? [hi - w, hi] : narrow ? [a, a + w] : [a, b];
  // Far from zero the floor can be below one float step, so the edges round together.
  const step = Math.max(-lo, hi) * Number.EPSILON * 4;
  return s[0] < s[1] || least >= step ? s : within(want, [lo, hi], step);
};
const share = ([lo, hi]: Span) => -lo / (hi - lo);
const towards = ([lo, hi]: Span, f: number): Span => {
  const r = f / (1 - f);
  return -lo < r * hi ? [-r * hi, hi] : [lo, -lo / r];
};
/** Both spans widened to take in zero at one height, or undefined where that would move an end in `fixed`. */
const zeroed = (y: Span, y2: Span, fixed: [boolean, boolean][], lead = 0): [Span, Span] | undefined => {
  // A reversed span is negated, which keeps zero and its height, so the rest works on ascending spans.
  const turned = [y, y2].map(([lo, hi]) => lo > hi);
  const turn = (s: Span, i: number): Span => (turned[i] ? [-s[0], -s[1]] : s);
  const given = [y, y2].map(turn);
  const pair = given.map(([lo, hi]): Span => [Math.min(lo, 0), Math.max(hi, 0)]) as [Span, Span];
  const [fy, f2] = pair.map(share) as [number, number];
  const inside = (f: number) => f > 0 && f < 1;
  const [first, then] = lead ? [f2, fy] : [fy, f2];
  const t = inside(first) ? first : inside(then) ? then : 0.5;
  const out =
    fy === f2 ? pair : (pair.map((s, i) => ((i ? f2 : fy) === t ? s : towards(s, t))) as [Span, Span]);
  const moved = out.some((s, i) => s.some((v, end) => v !== given[i]![end] && fixed[i]![end]));
  return moved ? undefined : (out.map(turn) as [Span, Span]);
};
const ends = (domain: Axis['domain']): [boolean, boolean] =>
  typeof domain === 'string'
    ? [false, false]
    : [typeof domain[0] === 'number', typeof domain[1] === 'number'];
const linearOnly = (o: Options) => {
  if (o.y2?.align !== 'zero' || bare(o)) return;
  for (const k of ['y', 'y2'] as const)
    if (o[k]?.scale && o[k].scale !== bareScale)
      throw new Error(`y2.align 'zero' needs a linear ${k}, not log(), time() or band()`);
};
export const gridChecked = (grid: Options['grid']) => {
  if (typeof grid === 'string' && !['x', 'y', 'both'].includes(grid))
    throw new Error("grid takes true, false, 'x', 'y' or 'both'");
  return grid;
};
const checked = (o: Options) => {
  numberText(o.locale);
  if (!(Math.abs(o.x?.rotate ?? 0) <= 90)) throw new Error('rotate takes -90 to 90');
  gridChecked(o.grid);
  linearOnly(o);
  if (bare(o)) return;
  for (const k of ['x', 'y', 'y2'] as const) {
    const a = o[k];
    // The scale itself names a domain it cannot take; asked here, update() fails before it commits anything.
    if (a?.scale && a.scale !== bareScale && typeof a.domain !== 'string' && !fixed(a.domain))
      a.scale(a, () => [0, 1]);
  }
};
export const clamp = (want: Span | undefined, [p, q]: Span): Span | undefined => {
  if (p <= q) return within(want, [p, q]);
  const s = within(want && [Math.min(...want), Math.max(...want)], [q, p]);
  return s && [s[1], s[0]];
};

/**
 * Draws the marks into `el` on the axes given, with the features in `use`, and returns the chart to update or destroy.
 * @param el The element the chart fills.
 */
export function plot(el: HTMLElement, options: Options): Chart {
  checked(options);
  let o = options;
  const resolve = (a: Axis, of: () => [number, number], room: Room): Scaled => {
    const number = numberText(o.locale);
    const format = a.format ?? number;
    let s: Resolved;
    if (a.scale) s = a.scale(a, of, room, number, o.locale);
    else {
      const r = scale(a.domain, fixed(a.domain) ? a.domain : of(), room, { step: a.step, format });
      s = { ...r, ticks: r.ticks.map(value => ({ value, label: format(value) })) };
    }
    // Compact, a hidden axis loses its text and tick marks, not a grid the app gives.
    return a.hidden ? { ...s, ticks: [], ...(o.compact && { lines: s.ticks }) } : s;
  };
  const turn = () => {
    const deg = axisOf(o, 'x').rotate || 0;
    const r = (deg * Math.PI) / 180;
    return [deg, Math.abs(Math.sin(r)), Math.cos(r)] as const;
  };
  const doc = el.ownerDocument;
  const win = windowOf(el);
  let dpr = win.devicePixelRatio;
  const root = doc.createElement('div');
  root.style.cssText =
    'position:relative;font-family:inherit;font-style:normal;font-variant:normal;font-weight:400;font-stretch:normal;line-height:normal;pointer-events:auto';
  // A microtask, so that ready is taken after a new string's first width has asked for its face; once for a whole layout.
  let asking = false;
  const added = () => {
    if (asking) return;
    asking = true;
    void Promise.resolve().then(() => {
      asking = false;
      if ((doc.fonts as FontFaceSet | undefined)?.status === 'loading') reloaded();
    });
  };
  let font = fontOf(doc, '', 12, false, added);
  // The family is inherited; only the size is the chart's, so a page's 16px body leaves the chart at 12.
  const refont = () => {
    const { family, size } = fontAt(el);
    if (family === font.family && size === font.size) return false;
    font = fontOf(doc, family, size, false, added);
    root.style.fontSize = `${size}px`;
    return true;
  };
  let overlay: HTMLElement | undefined;
  const layer = <K extends keyof HTMLElementTagNameMap>(tag: K, css = '') => {
    const e = doc.createElement(tag);
    e.style.cssText = `position:absolute;pointer-events:none;${css}`;
    return root.insertBefore(e, overlay?.parentNode === root ? overlay : null);
  };
  const canvas = layer('canvas', 'left:0;top:0');
  const ctx: CanvasRenderingContext2D = context(canvas) ?? blank;
  const { color, forget, reread } = resolver(root, () => (o.theme ?? light).muted);
  if (ctx !== blank) extend(ctx, color);
  const axes = layer('div', 'inset:0');
  canvas.setAttribute('role', 'img');
  axes.ariaHidden = 'true';
  let glCanvas: HTMLCanvasElement | undefined;
  let gl: GlLayer | null | undefined;
  let makeGl: NonNullable<Mark['gl']>['layer'] | undefined;

  let W = -1;
  let H = -1;
  let marks = o.marks;
  const idOf = (k: Mark) => k.group ?? k.label;
  const sameIds = (a: readonly string[] = [], b: readonly string[] = []) => {
    const of = new Set(a);
    const to = new Set(b);
    return of.size === to.size && [...of].every(id => to.has(id));
  };
  let hiddenIds = [...(o.hidden ?? [])];
  type Laid = Map<string, { members: Mark[]; drawn: Mark[] }>;
  // What arranged marks are drawn as, kept while the shown members of their key stay the same.
  let laid: Laid = new Map();
  let declared = new Map<Mark, Mark>();
  const arrange = (shown: readonly Mark[], kept: Laid = new Map()) => {
    const next: Laid = new Map();
    for (const k of shown) {
      if (!k.arrange) continue;
      const g = next.get(k.arrange.key);
      if (g) g.members.push(k);
      else next.set(k.arrange.key, { members: [k], drawn: [] });
    }
    for (const [key, g] of next) {
      const was = kept.get(key);
      g.drawn =
        was && was.members.length === g.members.length && was.members.every((k, i) => k === g.members[i])
          ? was.drawn
          : g.members[0]!.arrange!.lay(g.members);
    }
    const taken = new Map<string, number>();
    const list = shown.map(k => {
      const g = k.arrange && next.get(k.arrange.key);
      if (!g) return k;
      const i = taken.get(k.arrange!.key) ?? 0;
      taken.set(k.arrange!.key, i + 1);
      return g.drawn[i]!;
    });
    return { list, next };
  };
  const showing = () => {
    const hidden = new Set(hiddenIds);
    const shown = hidden.size ? marks.filter(k => !hidden.has(idOf(k)!)) : marks;
    const { list, next } = arrange(shown, laid);
    let relaid = false;
    const drawn = new Set([...next.values()].flatMap(g => g.drawn));
    for (const [key, g] of laid) {
      const now = next.get(key);
      g.drawn.forEach((d, i) => {
        if (drawn.has(d)) return;
        relaid = true;
        drop(d);
        // The mark that now draws the same member, or the member its update replaced, moves from this one.
        const member = g.members[i]!;
        let nth = g.members.slice(0, i).filter(k => k === member).length;
        const j =
          now?.members.findIndex(k => (k === member || replaced.get(k) === member) && nth-- === 0) ?? -1;
        const to = j < 0 ? undefined : now!.drawn[j]!;
        if (!to) return;
        replaced.set(to, d);
        if (focusedRow?.mark === d) focusedRow = { ...focusedRow, mark: to };
      });
    }
    laid = next;
    declared = new Map([...next.values()].flatMap(g => g.drawn.map((d, i) => [d, g.members[i]!])));
    visible = list;
    return relaid;
  };
  let visible: Mark[] = [];
  // Every arranged mark laid out with none hidden, for an axis that fits them all.
  let everyLaid: Mark[] | undefined;
  const every = () => (everyLaid ??= marks.some(k => k.arrange) ? arrange(marks, laid).list : marks);
  const reshow = () => {
    const relaid = showing();
    delete extents.x;
    delete extents.y;
    delete extents.y2;
    scanned = {};
    return relaid;
  };
  let xs!: Scaled;
  let ys!: Scaled;
  let ys2: Resolved | undefined;
  let view!: View;
  // What a mark on y2 is given: the same plot with the second scale as its y.
  let view2!: View;
  const has2 = () => !!o.y2 && !bare(o);
  const onAxis = (k: Mark): YKey => (k.yAxis === 'y2' && has2() ? 'y2' : 'y');
  const keys = (): Key[] => (has2() ? ['x', 'y', 'y2'] : ['x', 'y']);
  let viewKey = '';
  let axesKey = '';
  let cache = new Map<Mark, { p: Prepared; gl: boolean }>();
  let flat: [Mark, Prepared][] = [];
  let onGl: [Mark, Prepared][] = [];
  // What holds buffers on the layer: a mark keeps them while hidden or moved to the canvas, until released.
  const placed = new Set<Mark>();
  let focused: string | null = null;
  let m: Margin = { top: 0, right: 0, bottom: 0, left: 0 };
  let above: Parameters<Internals['reserve']>[0] | undefined;
  let replaced = new Map<Mark, Mark>();
  let paired = true;
  let morphs: Prepared[] = [];
  // A kept mark may be part-way through a move that the next list of morphs no longer covers.
  const settle = () => {
    for (const p of morphs) p.morph!(1);
    morphs = [];
  };
  const drop = (k: Mark) => {
    // Before any release: finishing a move may still need what release() frees.
    settle();
    cache.delete(k);
    k.release?.(gl ?? null);
    placed.delete(k);
  };
  let drawable = false;

  const fit = (c: HTMLCanvasElement) => {
    c.width = Math.round(W * dpr);
    c.height = Math.round(H * dpr);
    c.style.width = `${W}px`;
    c.style.height = `${H}px`;
  };
  const measure = () => {
    root.style.width = o.width === undefined ? '100%' : `${o.width}px`;
    root.style.height = o.height === undefined ? '100%' : `${o.height}px`;
    // jsdom and happy-dom lay nothing out and name themselves in the user agent: there the host's own size in pixels,
    // as the framework wrappers set it from width and height. A browser host measuring zero is hidden and stays so.
    const emulated = /jsdom\/|HappyDOM\//.test(el.ownerDocument.defaultView?.navigator.userAgent ?? '');
    const px = (s: string) => (emulated && s.endsWith('px') ? parseFloat(s) : 0);
    const w = o.width ?? (root.clientWidth || px(el.style.width));
    const h = o.height ?? (root.clientHeight || px(el.style.height));
    if (w === W && h === H) return false;
    W = w;
    H = h;
    fit(canvas);
    if (glCanvas) fit(glCanvas);
    return true;
  };

  // The circle of a polar frame, in CSS pixels: the plot's, unless its mark has moved it.
  const circle = () => {
    const [cx, cy, r] =
      visible
        .map(k => cache.get(k)?.p.circle)
        .find(c => c)
        ?.map(v => v / dpr) ?? [];
    return r === undefined
      ? circleIn(m.left, m.top, W - m.left - m.right, H - m.top - m.bottom)
      : { cx: cx!, cy: cy!, r };
  };
  // What a reveal has uncovered at a progress, in CSS pixels: the one shape the canvas clip, the
  // WebGL clip and the labels all follow.
  const overhang = () => visible.reduce((most, k) => Math.max(most, k.overhang ?? 0), 0);
  const revealed = (t: number, over = overhang()): [number, number][] => {
    const [l, top, w, h] = [m.left, m.top, W - m.left - m.right, H - m.top - m.bottom];
    if (t >= 1 || o.frame !== 'polar') {
      const [across, down] = visible.some(k => k.reveal === 'down')
        ? [1, Math.min(t, 1)]
        : [Math.min(t, 1), 1];
      // The edge a reveal is moving stays where it is; the others let a mark overhang them.
      const [x0, y0] = [Math.max(l - over, 0), Math.max(top - over, 0)];
      const x1 = across < 1 ? l + w * across : Math.min(l + w + over, W);
      const y1 = down < 1 ? top + h * down : Math.min(top + h + over, H);
      return [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
      ];
    }
    // The circle's centre, twelve o'clock, each corner of the rectangle the sweep has passed, and
    // where its leading ray leaves the rectangle.
    const { cx, cy } = circle();
    const ray = (turn: number): [number, number] => {
      const [dx, dy] = [Math.sin(turn * 2 * Math.PI), -Math.cos(turn * 2 * Math.PI)];
      const far = Math.min(
        (dx > 0 ? l + w - cx : cx - l) / Math.abs(dx || 1e-9),
        (dy > 0 ? top + h - cy : cy - top) / Math.abs(dy || 1e-9),
      );
      return [cx + dx * far, cy + dy * far];
    };
    const passed = [
      [l + w, top],
      [l + w, top + h],
      [l, top + h],
      [l, top],
    ]
      .map(([x, y]) => turnAt(x! - cx, y! - cy))
      .filter(turn => turn < t);
    return [[cx, cy], ray(0), ...passed.map(ray), ray(t)];
  };
  const inside = (shape: [number, number][], x: number, y: number) => {
    let within = false;
    for (let i = 0, j = shape.length - 1; i < shape.length; j = i++) {
      const [[xi, yi], [xj, yj]] = [shape[i]!, shape[j]!];
      if (yi > y !== yj > y && x < xi + ((xj - xi) * (y - yi)) / (yj - yi)) within = !within;
    }
    return within;
  };
  const cross = (a: number[], b: number[], c: number[], d: number[]) => {
    const side = (p: number[], q: number[], r: number[]) =>
      Math.sign((q[0]! - p[0]!) * (r[1]! - p[1]!) - (q[1]! - p[1]!) * (r[0]! - p[0]!));
    return side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
  };
  // The whole of a box is uncovered when its corners are and no edge of the outline cuts through
  // it; the corners alone miss a wedge still to come that passes between them. The box is taken a
  // little smaller, so that one touching the edge of the plot counts as inside it.
  const uncovered = (shape: [number, number][], k: { l: number; t: number; r: number; b: number }) => {
    const [l, t, r, b] = [k.l + 0.5, k.t + 0.5, k.r - 0.5, k.b - 0.5];
    const corners = [
      [l, t],
      [r, t],
      [r, b],
      [l, b],
    ];
    return (
      corners.every(([x, y]) => inside(shape, x!, y!)) &&
      !shape.some((p, i) =>
        corners.some((q, j) => cross(p, shape[(i + 1) % shape.length]!, q, corners[(j + 1) % 4]!)),
      )
    );
  };

  // The marks' labels, as DOM in a layer made when the first one is asked for.
  type Box = {
    l: number;
    t: number;
    r: number;
    b: number;
    text: string;
    scale: number;
    color?: string;
    font?: string;
    leader?: number[];
    muted?: string;
  };
  let notes: HTMLDivElement | undefined;
  let noted = '[]';
  let boxes: (Box & { el: HTMLElement; lines?: HTMLElement[] })[] = [];
  // The labels the boxes are of, whose colour a paint() may change; where they sit changes only in prepare().
  let inks: { color?: string }[] = [];
  const reink = () =>
    boxes.forEach((k, i) => {
      const c = color(inks[i]!.color);
      if (c !== k.color) k.el.style.color = (k.color = c) ?? '';
    });
  const annotate = () => {
    // In the order of the marks, whichever layer each is drawn on: that order settles a tie.
    const wanted = [...new Set(visible)].flatMap(k => cache.get(k)?.p.labels ?? []);
    const kept: Box[] = [];
    const from: typeof inks = [];
    for (const label of wanted.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))) {
      const { text, scale = 1 } = label;
      const [x, y, w] = [
        label.x / dpr,
        label.y / dpr,
        (label.font ? font.in(label.font) : font).width(text) * scale,
      ];
      const half = (8 * font.size * scale) / 12;
      const l = label.align === 'start' ? x : label.align === 'end' ? x - w : x - w / 2;
      const box = {
        l,
        t: y - half,
        r: l + w,
        b: y + half,
        text,
        scale,
        color: color(label.color),
        font: label.font,
        ...(label.leader && { leader: label.leader.map(v => v / dpr), muted: color(theme().muted) }),
      };
      if (box.l < 0 || box.t < 0 || box.r > W || box.b > H) continue;
      if (kept.some(k => box.l < k.r && k.l < box.r && box.t < k.b && k.t < box.b)) continue;
      kept.push(box);
      from.push(label);
    }
    inks = from;
    const key = JSON.stringify(kept);
    if (key === noted) return;
    noted = key;
    boxes = kept.map(k => {
      const el = doc.createElement('div');
      el.textContent = k.text;
      el.style.cssText = `position:absolute;white-space:nowrap;font-size:${k.scale}em;line-height:${k.b - k.t}px;left:${k.l}px;top:${k.t}px;width:${k.r - k.l}px;text-align:center`;
      if (k.color) el.style.color = k.color;
      if (k.font) el.style.fontFamily = k.font;
      if (!k.leader) return { ...k, el };
      const lines = [];
      for (let j = 2; j < k.leader.length; j += 2) {
        const [x1, y1, x2, y2] = k.leader.slice(j - 2, j + 2) as [number, number, number, number];
        const line = doc.createElement('div');
        const long = Math.hypot(x2 - x1, y2 - y1);
        line.style.cssText = `position:absolute;left:${(x1 + x2 - long) / 2}px;top:${(y1 + y2) / 2}px;width:${long}px;border-top:1px solid ${k.muted};transform:rotate(${Math.atan2(y2 - y1, x2 - x1)}rad)`;
        lines.push(line);
      }
      return { ...k, el, lines };
    });
    notes ??= layer('div', `inset:0;color:${theme().text}`);
    notes.replaceChildren(...boxes.flatMap(k => [...(k.lines ?? []), k.el]));
    uncover();
  };

  // The marks' rules, as DOM between the canvases and the axis text, in a layer made when the first one is asked for.
  let lines: HTMLDivElement | undefined;
  let ruled = '[]';
  const rule = () => {
    const { left, top, width, height } = view;
    const wanted = [...new Set(visible)]
      .flatMap(k => cache.get(k)?.p.rules ?? [])
      .map(r => ({ ...r, color: color(r.color) }));
    const key = JSON.stringify(wanted.length ? [wanted, left, top, width, height] : []);
    if (key === ruled) return;
    ruled = key;
    if (!lines) {
      axes.before((lines = layer('div', 'inset:0')));
      clipped = '';
    }
    lines.replaceChildren(
      ...wanted.map(r => {
        const e = doc.createElement('div');
        const w = Number(r.width) / dpr;
        const along = (at: number, lo: number, size: number) =>
          Math.min(Math.max(Math.round(at - r.width / 2) / dpr, lo / dpr), (lo + size) / dpr - w);
        e.style.cssText =
          r.y === undefined
            ? `position:absolute;top:${top / dpr}px;height:${height / dpr}px;width:0;left:${along(r.x!, left, width)}px`
            : `position:absolute;left:${left / dpr}px;width:${width / dpr}px;height:0;top:${along(r.y, top, height)}px`;
        const side = r.y === undefined ? 'Left' : 'Top';
        e.style[`border${side}Width`] = `${w}px`;
        e.style[`border${side}Style`] = r.dashed ? 'dashed' : 'solid';
        e.style[`border${side}Color`] = r.color;
        return e;
      }),
    );
    uncover();
  };

  // An entrance uncovers the chart up to `shown`, or raises it from an opacity of `faded`. Layout
  // calls this with no argument, which must undo neither.
  let shown = 1;
  let faded = 1;
  let clipped = '';
  const uncover = (reveal = shown, opacity = faded) => {
    [shown, faded] = [reveal, opacity];
    const shape = reveal < 1 ? revealed(reveal) : undefined;
    if (notes) {
      notes.style.opacity = opacity === 1 ? '' : String(opacity);
      // A label shows once the whole of its box is uncovered and the sweep has passed the rim end of its
      // leader, so it never names what is not there yet. The rim is taken by its turn, as a point on the
      // plot's edge would never count as inside the outline.
      const { cx, cy } = circle();
      for (const k of boxes) {
        const [x = cx, y = cy] = k.leader ?? [];
        k.el.style.visibility =
          !shape || (uncovered(shape, k) && (!k.leader || turnAt(x - cx, y - cy) < reveal)) ? '' : 'hidden';
        for (const line of k.lines ?? []) line.style.visibility = k.el.style.visibility;
      }
    }
    if (!glCanvas && !lines) return;
    const css = shape
      ? `polygon(${shape.map(([x, y]) => `${x}px ${y}px`).join()})`
      : `inset(${[m.top, m.right, m.bottom, m.left].map(side => `${Math.max(side - overhang(), 0)}px`).join(' ')})`;
    for (const e of [glCanvas, lines]) {
      if (!e) continue;
      if (css !== clipped) e.style.clipPath = css;
      e.style.opacity = opacity === 1 ? '' : String(opacity);
    }
    clipped = css;
  };

  // A column set is scanned at most once per list of marks, and only if its axis asks.
  let extents: Partial<Record<Key | `${Key}All`, Span>> = {};
  // With every series hidden an axis keeps the extent it last had.
  const last: Partial<Record<Key, Span>> = {};
  const limits: Record<Key, Span> = { x: [0, 1], y: [0, 1], y2: [0, 1] };
  // The y spans before zero is aligned, shown whole beside a y or y2 window of its own.
  let plain: Record<YKey, Span> = { y: [0, 1], y2: [0, 1] };
  const wholes = {} as { x: Resolved; y: Resolved; y2?: Resolved };
  // A proposal's scan is kept for the display of the same window that follows it.
  let scanned: Partial<Record<YKey, { key: string; span: Span | undefined }>> = {};
  // Per y axis: whether it is fitted to the x window, what it fits when it is, and the last fit that found a mark.
  const fits: Record<
    YKey,
    { fitted: boolean; given?: boolean; fit?: { of: () => Span; room: Room }; last?: Span }
  > = {
    y: { fitted: false },
    y2: { fitted: false },
  };
  // The extent on one y axis of its shown marks between a and b on x, if any shows there. A connected mark's x
  // is ascending, so its rows are found by binary search, and its values at the two edges count too.
  // A row counts only where every value of it is a number, as a mark draws nothing of it otherwise.
  const scan = (which: YKey, a: number, b: number): Span | undefined => {
    let lo = Infinity;
    let hi = -Infinity;
    let seen = false;
    const add = (v: number) => {
      if (!Number.isFinite(v)) return;
      seen = true;
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    };
    for (const k of visible) {
      if (onAxis(k) !== which) continue;
      const n = k.points;
      const { x: X, y: Y } = k.channels;
      const rows = Y.filter(c => c.length === n);
      // A mark with no y per row, such as a heatmap, is given by its bounds and shows whole where it reaches into the window.
      if (!rows.length) {
        const [p, q] = X.length ? extent(X) : [a, b];
        if (p <= b && q >= a) for (const c of Y) for (let i = 0; i < c.length; i++) add(c[i]!);
        continue;
      }
      const [only] = rows;
      const take =
        rows.length === 1
          ? (i: number) => add(only![i]!)
          : (i: number) => {
              for (const c of rows) if (!Number.isFinite(c[i]!)) return;
              for (const c of rows) add(c[i]!);
            };
      seen = false;
      if (!X.some(c => c.length === n)) {
        for (let i = 0; i < n; i++) take(i);
      } else if (k.sampleAtX && X.length === 1) {
        const x = X[0]!;
        let from = upTo(x, a);
        while (from > 0 && x[from - 1] === a) from--;
        for (let i = from, to = upTo(x, b); i < to; i++) take(i);
        for (const v of [a, b]) {
          if (!(v <= x[n - 1]!)) continue;
          // Which of the two a smooth curve draws depends on the pixel columns, so both count.
          for (const s of [k.sampleAtX(v), k.sampleAtX(v, true)]) {
            if (typeof s === 'number') add(s);
            else if (s) {
              add(s.y1);
              add(s.y2);
            }
          }
        }
      } else {
        const across = X.filter(c => c.length === n || c.length === 1);
        for (let i = 0; i < n; i++) {
          let p = Infinity;
          let q = -Infinity;
          for (const c of across) {
            const v = c[c.length === 1 ? 0 : i]!;
            p = Math.min(p, v);
            q = Math.max(q, v);
          }
          if (p <= b && q >= a) take(i);
        }
      }
      // A column shorter than the rows, such as a bar's zero baseline, counts whole once the mark shows.
      if (seen) for (const c of Y) if (c.length !== n) for (let i = 0; i < c.length; i++) add(c[i]!);
    }
    return lo <= hi ? [lo, hi] : undefined;
  };
  const sorted = ([a, b]: Span): Span => [Math.min(a, b), Math.max(a, b)];
  const fitsWindow = (axis: Axis) => axis.fit === 'window' && !fixed(axis.domain);
  const scanOnce = (which: YKey, a: number, b: number) => {
    const key = `${a},${b}`;
    const kept = scanned[which];
    return kept?.key === key ? kept.span : (scanned[which] = { key, span: scan(which, a, b) }).span;
  };
  const windowExtent = (which: YKey, whole: () => Span): Span => {
    const [a, b] = sorted([xs.lo, xs.hi]);
    const f = fits[which];
    f.last = scanOnce(which, a, b) ?? f.last;
    return f.last ?? whole();
  };
  const extentOf = (which: Key) => {
    // Each y axis takes its extent from its own marks.
    const mine = (k: Mark) => which === 'x' || onAxis(k) === which;
    const cols = (list: readonly Mark[]) =>
      list.flatMap(k => (which === 'x' ? k.channels.x : mine(k) ? k.channels.y : []));
    return () =>
      axisOf(o, which).fit === 'all'
        ? (extents[`${which}All`] ??= extent(cols(every())))
        : (extents[which] ??=
            visible.some(k => !k.backdrop && mine(k)) || !marks.length
              ? (last[which] = extent(cols(visible)))
              : (last[which] ??= extent(cols(every()))));
  };
  const fitted = (
    which: Key,
    room: Room,
    of = extentOf(which),
    whole = resolve(axisOf(o, which), of, room),
  ) => {
    wholes[which] = whole;
    limits[which] = [whole.lo, whole.hi];
    const w = bare(o) ? undefined : windowAt(which);
    const f = which === 'x' ? undefined : fits[which];
    if (f) {
      f.fitted = false;
      f.given = !!w;
      f.fit = { of, room };
    }
    if (!w) {
      const axis = axisOf(o, which);
      if (which === 'x' || !f || !fitsWindow(axis)) return whole;
      f.fitted = true;
      if (xs !== wholes.x) return resolve(axis, () => windowExtent(which, of), room);
      f.last = of();
      return whole;
    }
    if (w[0] === whole.lo && w[1] === whole.hi) return whole;
    // The window's own bounds, not the scale's: a band scale keeps the bounds of all its categories.
    const { ticks, lines } = resolve({ ...axisOf(o, which), domain: w }, of, room);
    const inside = (ts: Resolved['ticks']) =>
      ts.filter(t => t.value >= Math.min(...w) && t.value <= Math.max(...w));
    return { lo: w[0], hi: w[1], ticks: inside(ticks), ...(lines && { lines: inside(lines) }) };
  };
  const zeroAligned = (
    y: Span,
    y2: Span,
    room: Room,
    given: (boolean | undefined)[] = [],
  ): [Resolved, Resolved] | undefined => {
    const both = zeroed(
      y,
      y2,
      (['y', 'y2'] as const).map((k, i): [boolean, boolean] =>
        given[i] ? [true, true] : ends(axisOf(o, k).domain),
      ),
      given[1] && !given[0] ? 1 : 0,
    );
    return (
      both &&
      ((['y', 'y2'] as const).map((k, i) =>
        resolve({ ...axisOf(o, k), domain: both[i]! }, extentOf(k), room),
      ) as [Resolved, Resolved])
    );
  };
  // Before the first layout the room is judged from the margins as given; after it, from the real
  // ones, which is what catches a legend or a wide label taking the room away.
  const rescale = (laidOut: boolean) => {
    const g = o.margin ?? {};
    const bottom = g.bottom ?? (titleOf(o, 'x') ? 44 : 26);
    const k = font.size / 12;
    const [w, h] = laidOut
      ? [W - m.left - m.right, H - m.top - m.bottom]
      : [W - (g.left ?? 44) - (g.right ?? (has2() ? 44 : 16)), H - (g.top ?? 12) - bottom];
    xs = fitted('x', { length: w, horizontal: true, slot: (22 * k) / turn()[1], font });
    const room = { length: h, horizontal: false, font };
    if (!has2() || o.y2?.align !== 'zero') {
      ys = fitted('y', room);
      ys2 = has2() ? fitted('y2', room) : undefined;
      return;
    }
    const of = { y: extentOf('y'), y2: extentOf('y2') };
    const align = (a: Resolved, b: Resolved) => zeroAligned([a.lo, a.hi], [b.lo, b.hi], room) ?? [a, b];
    const raw = { y: resolve(axisOf(o, 'y'), of.y, room), y2: resolve(axisOf(o, 'y2'), of.y2, room) };
    const [y, y2] = align(raw.y, raw.y2);
    ys = fitted('y', room, of.y, y);
    ys2 = fitted('y2', room, of.y2, y2);
    plain = { y: [raw.y.lo, raw.y.hi], y2: [raw.y2.lo, raw.y2.hi] };
    const own = (k: YKey, s: Resolved) => !fits[k].fitted && s !== wholes[k];
    if (own('y', ys) || own('y2', ys2)) {
      if (!fits.y.given && ys === wholes.y) ys = raw.y;
      if (!fits.y2.given && ys2 === wholes.y2) ys2 = raw.y2;
    } else if (ys !== wholes.y || ys2 !== wholes.y2) {
      // An axis shown whole holds still, so the span onViewChange reports for it reads back unchanged.
      const held = [fits.y.given || ys === wholes.y, fits.y2.given || ys2 === wholes.y2];
      const [y, y2] = zeroAligned([ys.lo, ys.hi], [ys2!.lo, ys2!.hi], room, held) ?? [ys, ys2];
      if (!held[0]) ys = y;
      if (!held[1]) ys2 = y2;
    }
  };

  // The theme last taken, kept from later writes in place.
  let taken = { ...(o.theme ?? light) };
  // The theme as given unless it names a variable, so a mark or a feature can tell one theme from another.
  let styled: Theme | undefined;
  const theme = () => {
    if (styled) return styled;
    const given = o.theme ?? light;
    const read = Object.fromEntries(Object.entries(given).map(([k, v]) => [k, color(v)])) as Theme;
    return (styled = same(given, read) ? given : read);
  };
  const real = (k: Key, v: number) => {
    const a = axisOf(o, k);
    return a.from ? a.from(v, a) : v;
  };
  // A window a gesture wrote is read back as the span it was made from, which a round trip through real values can miss by a float step.
  const exact = new WeakMap<Span, { axis: Axis; span: Span }>();
  const inward = (k: Key, v: number) => {
    const a = axisOf(o, k);
    return a.to ? a.to(v, a) : v;
  };
  const into = (k: Key, s: Span | undefined): Span | undefined => {
    const a = axisOf(o, k);
    if (!s || !a.to) return s;
    const e = exact.get(s);
    if (e && sameAxis(e.axis, a)) return e.span;
    const r: Span = [inward(k, s[0]), inward(k, s[1])];
    // A decreasing transform, such as a log base below 1, turns the window round; either order means the same window.
    return (s[0] - s[1]) * (r[0] - r[1]) < 0 ? sorted(r) : r;
  };
  const windowAt = (k: Key) => clamp(into(k, o.view?.[k]), limits[k]);
  const out = (k: Key, s: Span): Span => {
    const r: Span = [real(k, s[0]), real(k, s[1])];
    exact.set(r, { axis: axisOf(o, k), span: s });
    return r;
  };
  const xPx = (v: number) => (view.ox + v * view.kx) / dpr;
  const yPx = (v: number, axis?: YKey) => {
    const s = axis === 'y2' ? view2 : view;
    return (s.oy - v * s.ky) / dpr;
  };

  // The dots' reach on x and on y, from the whole domain so that it holds still under a window.
  let reaches: [unknown[], Edge[][][]] = [[], []];
  const reached = () => {
    const key = [visible, o.frame, ...[wholes.x, wholes.y, ys2 && wholes.y2].flatMap(w => [w?.lo, w?.hi])];
    if (key.every((v, i) => v === reaches[0][i])) return reaches[1];
    const hulls = visible.flatMap(k => (k.reach && !bare(o) ? [k.reach(wholes.x, wholes[onAxis(k)]!)] : []));
    return (reaches = [key, [0, 1, 2, 3].map(i => hulls.map(h => h[i]!))])[1];
  };
  const layout = () => {
    const [xLabel, yLabel] = [titleOf(o, 'x'), titleOf(o, 'y')];
    const [deg, sin, cos] = turn();
    const wx = wholes.x;
    const y2Label = ys2 ? titleOf(o, 'y2') : '';
    const given = o.margin ?? {};
    const wideX = deg
      ? widestOf(
          [...xs.ticks, ...wx.ticks].map(t => t.label),
          font.width,
        )
      : 0;
    const s = font.size / 12;
    const line = 16 * s;
    let widest = 0;
    if (given.left === undefined)
      for (const t of [...ys.ticks, ...wholes.y.ticks]) widest = Math.max(widest, font.width(t.label));
    let widest2 = 0;
    if (ys2 && given.right === undefined)
      for (const t of [...ys2.ticks, ...wholes.y2!.ticks]) widest2 = Math.max(widest2, font.width(t.label));
    m = bare(o)
      ? { top: given.top ?? 8, right: given.right ?? 8, bottom: given.bottom ?? 8, left: given.left ?? 8 }
      : {
          top: given.top ?? 12 * s,
          right: given.right ?? (ys2 ? 14 * s + Math.ceil(widest2) + (y2Label ? line + 4 * s : 0) : 16),
          bottom:
            given.bottom ??
            (xLabel ? 12 * s + line : 10 * s) + Math.max(line, Math.ceil(wideX * sin + line * cos)),
          left: given.left ?? 14 * s + Math.ceil(widest) + (yLabel ? line + 4 * s : 0),
        };
    // Compact sides without labels keep only what the marks overhang; a y axis' end labels reach half a line past the plot.
    if (o.compact && !bare(o)) {
      const edge = overhang();
      const shown = (k: Key) => !axisOf(o, k).hidden;
      const ends = shown('y') || (ys2 && shown('y2')) ? line / 2 : edge;
      if (given.top === undefined) m.top = ends;
      if (given.bottom === undefined && !shown('x')) m.bottom = ends;
      if (given.left === undefined && !shown('y')) m.left = edge;
      if (given.right === undefined && !(ys2 && shown('y2'))) m.right = edge;
    }
    // x tick labels are centred on their ticks, so the first and the last may reach past the chart.
    // A tick at fraction u of the axis sits at (1 - u) * left + u * (W - right). Each side is first
    // made the least that keeps its own label inside; if growing the right has pushed the first
    // label out again, both bind at once and the two equations are solved together. Under a window
    // this is done for the whole domain's ticks, so the margins hold still as the window moves.
    const span = wx.hi - wx.lo || 1;
    // A rotated label reaches out on one side only, its length times the cosine. Its slot does not grow
    // with the labels, so an inner one can reach past the end tick: each tick binds at its own place.
    const edges = (ts: { value: number; label: string }[], side: number): Edge[] =>
      ts.map(t => ({
        u: (t.value - wx.lo) / span,
        half: deg
          ? (deg * side > 0 ? font.width(t.label) * cos : 0) + line / 2
          : font.width(t.label) / 2 + 4 * s,
      }));
    const leftOf = (c: Edge, right: number, w = W) =>
      c.u < 1 ? (c.half - c.u * (w - right)) / (1 - c.u) : 0;
    const rightOf = (c: Edge, left: number, w = W) =>
      c.u > 0 ? w - (w - c.half - (1 - c.u) * left) / c.u : 0;
    const worst = (cs: Edge[], f: (c: Edge) => number) =>
      cs.reduce<Edge | undefined>((p, c) => (p && f(p) >= f(c) ? p : c), undefined);
    const both = (a: Edge, b: Edge, w = W): Span => {
      const p = a.half - a.u * w;
      const q = (1 - b.u) * w - b.half;
      return [(a.u * q - b.u * p) / (a.u - b.u), ((1 - a.u) * q - (1 - b.u) * p) / (a.u - b.u)];
    };
    // Dots bind as labels do, on both axes. A pass that binds one may cut another, so the passes repeat while a
    // margin moves; what dots add stops at half the plot the other margins leave, which keeps a plot to draw.
    const hold = (
      w: number,
      g: Span,
      free: boolean[],
      lows: Edge[][],
      highs: Edge[][],
      ls: Edge[] = [],
      rs: Edge[] = [],
    ): Span => {
      const [a0, b0] = g;
      const pick = (cs: Edge[], hulls: Edge[][], f: (c: Edge) => number) =>
        worst([...cs, ...hulls.flatMap(h => most(h, f) ?? [])], f);
      // Dots up to Number.MAX_VALUE wide would overflow the sums below to Infinity and then NaN.
      const fit = (v: number) => Math.min(Math.max(v, -1e300), 1e300);
      for (let pass = 0, was = ''; pass < (lows.length ? 8 : 1) && g.join() !== was; pass++) {
        was = g.join();
        let a = pick(ls, lows, c => leftOf(c, g[1], w));
        if (free[0] && a) g[0] = fit(Math.max(g[0], leftOf(a, g[1], w)));
        const b = pick(rs, highs, c => rightOf(c, g[0], w));
        if (!free[1] || !b || b.u <= 0) continue;
        g[1] = fit(Math.max(g[1], rightOf(b, g[0], w)));
        a = pick(ls, lows, c => leftOf(c, g[1], w));
        if (free[0] && a && a.u < b.u && leftOf(a, g[1], w) > g[0]) g = both(a, b, w).map(fit) as Span;
      }
      g = [Math.max(g[0], a0), Math.max(g[1], b0)];
      const grown = g[0] - a0 + g[1] - b0;
      const room = lows.length ? Math.max(0, w - a0 - b0) / 2 : Infinity;
      return grown > room ? [a0 + room * ((g[0] - a0) / grown), b0 + room * ((g[1] - b0) / grown)] : g;
    };
    const ls = edges(deg ? wx.ticks : wx.ticks.slice(0, 1), -1);
    const rs = edges(deg ? wx.ticks : wx.ticks.slice(-1), 1);
    const free = [given.left === undefined, given.right === undefined];
    const [xl, xh, yl, yh] = reached();
    [m.left, m.right] = hold(W, hold(W, [m.left, m.right], free, [], [], ls, rs), free, xl!, xh!, ls, rs);
    if (given.top === undefined) m.top += visible.reduce((most, k) => Math.max(most, k.above ?? 0), 0) * s;
    m.top += above?.(m.left, W - m.left - m.right) ?? 0;
    [m.bottom, m.top] = hold(
      H,
      [m.bottom, m.top],
      [given.bottom === undefined, given.top === undefined],
      yl!,
      yh!,
    );
    const left = m.left * dpr;
    const top = m.top * dpr;
    const width = (W - m.left - m.right) * dpr;
    const height = (H - m.top - m.bottom) * dpr;
    const kx = width / (xs.hi - xs.lo);
    const ky = height / (ys.hi - ys.lo);
    view = {
      kx,
      ox: left - xs.lo * kx,
      ky,
      oy: top + height + ys.lo * ky,
      left,
      top,
      width,
      height,
      dpr,
      ctx,
      theme: theme(),
      locale: o.locale,
      font,
      size: [W * dpr, H * dpr],
      alone: o.frame === 'polar' && new Set(visible).size < 2,
    };
    const ky2 = ys2 ? height / (ys2.hi - ys2.lo) : ky;
    view2 = ys2 ? { ...view, ky: ky2, oy: top + height + ys2.lo * ky2 } : view;
    axes.style.color = theme().text;
    if (notes) notes.style.color = theme().text;
    uncover();

    const key = JSON.stringify([
      W,
      H,
      m,
      xs,
      ys,
      ys2,
      xLabel,
      yLabel,
      y2Label,
      xs !== wx,
      deg,
      font.family,
      font.size,
    ]);
    if (key !== axesKey) {
      axesKey = key;
      // Axis text is DOM, not fillText: the first text drawn on a canvas cost ~20 ms at 4x CPU slowdown.
      const labels = doc.createDocumentFragment();
      const text = (s: string, x: number, y: number, transform: string) => {
        const e = doc.createElement('div');
        e.textContent = s;
        e.style.cssText = `position:absolute;white-space:nowrap;left:${x}px;top:${y}px;transform:${transform}`;
        labels.appendChild(e);
      };
      for (const t of xs.ticks) {
        const x = xPx(t.value);
        if (xs !== wx) {
          const w = font.width(t.label);
          const [l, r] = deg
            ? deg < 0
              ? [w * cos + line / 2, line / 2]
              : [line / 2, w * cos + line / 2]
            : [w / 2, w / 2];
          if (x < l || x > W - r) continue;
        }
        text(
          t.label,
          x,
          H - m.bottom + 8 * s + (deg && (line / 2) * cos),
          deg
            ? `translate(-50%,-50%) rotate(${deg}deg) translate(${deg < 0 ? -50 : 50}%,0)`
            : 'translate(-50%,0)',
        );
      }
      for (const t of ys.ticks) text(t.label, m.left - 8 * s, yPx(t.value), 'translate(-100%,-50%)');
      for (const t of ys2?.ticks ?? [])
        text(t.label, W - m.right + 8 * s, yPx(t.value, 'y2'), 'translate(0,-50%)');
      text(xLabel, m.left + width / dpr / 2, H - 2 * s, 'translate(-50%,-100%)');
      text(yLabel, line / 2 + 2 * s, m.top + height / dpr / 2, 'translate(-50%,-50%) rotate(-90deg)');
      if (y2Label)
        text(y2Label, W - line / 2 - 2 * s, m.top + height / dpr / 2, 'translate(-50%,-50%) rotate(90deg)');
      axes.replaceChildren(labels);
    }

    const described = () => {
      const names = [...new Set(marks.flatMap(k => k.label ?? []))].join(', ');
      const [xName, yName] = [axisOf(o, 'x').label, axisOf(o, 'y').label];
      const yNamed = [yName, ys2 ? axisOf(o, 'y2').label : ''].filter(Boolean).join(' and ');
      const [value, by] = o.valueAxis === 'x' ? [xName, yNamed] : [yNamed, xName];
      const axesNamed = value && by ? `${value} by ${by}` : value || by;
      return [axesNamed, names].filter(Boolean).join(': ') || 'Chart';
    };
    canvas.setAttribute('aria-label', o.description ?? described());

    viewKey = [
      kx,
      view.ox,
      ky,
      view.oy,
      view2.ky,
      view2.oy,
      left,
      top,
      width,
      height,
      String(o.locale),
      view.alone,
    ].join();
  };

  // The browser takes a context away when too many are open, so a lost layer gives its marks back to the canvas.
  const dropLost = () => {
    if (!gl?.gl.isContextLost()) return false;
    for (const k of placed) k.release?.(gl);
    placed.clear();
    gl.destroy();
    gl = null;
    return true;
  };
  const onLost = () => {
    if (dropLost() && drawable) {
      prepare(false);
      paint('size');
    }
  };

  const prepare = (viewChanged: boolean) => {
    // A backdrop stays on the canvas: the WebGL layer is dimmed as one when a group is focused.
    const make = makeGl ?? visible.find(k => k.gl && !k.backdrop)?.gl?.layer;
    const on = visible.map(k => !!k.gl && !k.backdrop && k.gl.layer === make);
    // The layer lies over the canvas, so a mark that belongs under those after it stays on the
    // canvas unless they are all on the layer too. A backdrop is painted under both.
    for (let at = visible.length - 1, clear = true; at >= 0; at--) {
      if (visible[at]!.backdrop) continue;
      if (visible[at]!.gl?.under && !clear) on[at] = false;
      clear &&= on[at]!;
    }
    const layered = new Map<Mark, boolean>();
    visible.forEach((k, i) => layered.has(k) || layered.set(k, on[i]!));
    const onLayer = (k: Mark) => layered.get(k)!;
    // ponytail: WebGL positions are 32-bit, a pixel off past ~4096x, so deeper zoom draws on the
    // canvas; 64-bit positions in the shader (a high and a low float) would lift this ceiling.
    const scales: [Resolved, Resolved][] = [
      [xs, wholes.x],
      [ys, wholes.y],
    ];
    if (ys2) scales.push([ys2, wholes.y2!]);
    const deep = scales.some(([s, whole]) => (whole.hi - whole.lo) / (s.hi - s.lo) > 4096);
    // Each mark fills its own share of the threshold, so a mark may ask for the layer sooner or later.
    let useGl =
      !deep &&
      ctx !== blank &&
      visible.reduce((sum, k) => sum + (onLayer(k) ? k.points / (k.gl!.from ?? GL_FROM) : 0), 0) >= 1;
    if (useGl && gl === undefined) {
      makeGl = make!;
      glCanvas = layer('canvas', 'left:0;top:0');
      glCanvas.ariaHidden = 'true';
      canvas.after(glCanvas);
      fit(glCanvas);
      clipped = '';
      uncover();
      gl = makeGl(glCanvas);
      glCanvas.addEventListener('webglcontextlost', onLost);
    }
    dropLost();
    useGl &&= !!gl;
    if (glCanvas) glCanvas.style.display = useGl ? '' : 'none';

    const old = cache;
    cache = new Map();
    flat = [];
    onGl = [];
    settle();
    several = new Set(visible.map(k => k.group).filter(g => g !== undefined)).size > 1;
    let all = paired;
    for (const k of visible) {
      const g = useGl && onLayer(k);
      let e = old.get(k);
      const changed = !e;
      if (!e || viewChanged || e.gl !== g) {
        const v = onAxis(k) === 'y2' ? view2 : view;
        e = { p: g ? k.gl!.prepare(v, gl!) : k.prepare(v, replaced.get(k)), gl: g };
        if (g) placed.add(k);
      }
      if (changed && e.p.morph && replaced.has(k)) morphs.push(e.p);
      else if (changed) all = false;
      cache.set(k, e);
      (g ? onGl : flat).push([k, e.p]);
    }
    flat = [...flat.filter(([k]) => k.backdrop), ...flat.filter(([k]) => !k.backdrop)];
    if (!all) morphs = [];
    replaced.clear();
    paired = true;
    annotate();
    rule();
  };

  const grid = () => {
    const { left, top, width, height, ox, kx, oy, ky } = view;
    ctx.lineWidth = dpr;
    ctx.strokeStyle = view.theme.grid;
    ctx.beginPath();
    const g = o.grid ?? true;
    const on = g === true ? (o.valueAxis ?? 'y') : g;
    if (on === 'x' || on === 'both')
      for (const t of xs.lines ?? xs.ticks) {
        const at = Math.round(ox + t.value * kx) + dpr / 2;
        ctx.moveTo(at, top);
        ctx.lineTo(at, top + height);
      }
    if (on === 'y' || on === 'both')
      for (const t of ys.lines ?? ys.ticks) {
        const at = Math.round(oy - t.value * ky) + dpr / 2;
        ctx.moveTo(left, at);
        ctx.lineTo(left + width, at);
      }
    ctx.stroke();
    ctx.strokeStyle = view.theme.muted;
    ctx.beginPath();
    for (const t of xs.ticks) {
      const x = Math.round(ox + t.value * kx) + dpr / 2;
      ctx.moveTo(x, top + height);
      ctx.lineTo(x, top + height + 5 * dpr);
    }
    ctx.stroke();
  };

  let focusedRow: { mark: Mark; row: number } | undefined;
  let several = false;
  // One row is picked out where there is no other series to set the hovered one against, or where
  // the row is a named part of its mark, such as a slice, which is then the thing pointed at.
  const drawnRow = () =>
    (o.dim ?? 1) !== 1 && focusedRow && (!several || focusedRow.mark.entries) ? focusedRow : undefined;
  const chosen = () => {
    if (!o.selected?.length) return undefined;
    const rows = new Map<Mark, number[]>();
    for (const k of visible) {
      const of = new Set(
        o.selected
          .flatMap(s => (s.id === idOf(k) ? s.rows : []))
          .filter(r => Number.isInteger(r) && r >= 0 && r < k.points),
      );
      if (of.size) rows.set(k, [...of]);
    }
    return rows.size ? rows : undefined;
  };
  const hovered = () => focused !== null || focusedRow !== undefined;
  // Hover lights a group alone, so a mark with only a label hovers as on 0.8.0; the app's id may be either.
  const drawnFocus = (): Lit | null => {
    if ((o.dim ?? 1) === 1 || drawnRow()) return null;
    if (focused !== null) return [focused, groupOf];
    const lit: Lit = [o.focused ?? null, idOf];
    return visible.some(k => isLit(k, lit)) ? lit : null;
  };

  const lighting = () => [drawnFocus(), drawnRow(), hovered() ? undefined : chosen()] as const;
  // While an ease of the dim runs: how far it is, 0 at full strength and 1 at `dim`; what was lit last is kept for its way back.
  let shade: number | undefined;
  let held: [Lit | null, typeof focusedRow] = [null, undefined];
  let moved = false;
  const unshade = () => {
    if (shade === undefined) return;
    shade = undefined;
    if (drawable) render();
  };

  const render = (reveal = 1, settled = false) => {
    let [lit, only, picked] = lighting();
    const k = settled ? undefined : shade;
    if (lit || only || picked) held = [lit, only];
    else if (k) [lit, only] = held;
    const [d, s] = [o.dim ?? 1, k ?? 1];
    const dim = 1 - s + s * d;
    uncover(reveal, 1);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    grid();
    if (!reveal) return;
    if (onGl.length && dropLost()) prepare(false);
    // Each mark is cut to the plot area and its own overhang, so a bar beside a point keeps its edge.
    const cut = (k: Mark, draw: () => void) => {
      ctx.save();
      ctx.beginPath();
      for (const [x, y] of revealed(reveal, k.overhang ?? 0)) ctx.lineTo(x * dpr, y * dpr);
      ctx.clip();
      try {
        draw();
      } finally {
        ctx.restore();
      }
    };
    const pick = (k: Mark, p: Prepared, rows: number[]) => {
      if (p.select) p.select(rows, view.theme.text);
      else if (k.oneShape) {
        if (!isLit(k, lit)) p.paint(1);
      } else for (const row of rows) p.paint(1, row, 0);
    };
    // Beside a focused row the other marks keep their strength, unless they are other series.
    const others = lit || (only && several) || picked ? dim : 1;
    const [under, over] = [flat.filter(([k]) => k.backdrop), flat.filter(([k]) => !k.backdrop)];
    for (const [k, p] of under) cut(k, () => p.paint(1));
    for (const [k, p] of over) {
      if (k === only?.mark) cut(k, () => p.paint(1, only.row, dim));
      else if (!isLit(k, lit)) cut(k, () => p.paint(others));
    }
    for (const [k, p] of over) if (isLit(k, lit)) cut(k, () => p.paint(1));
    for (const [k, p] of over) {
      const rows = picked?.get(k);
      if (rows) cut(k, () => pick(k, p, rows));
    }
    if (!onGl.length) return reink();
    gl!.clear();
    // What is to be dimmed is drawn first and faded as one, then what is focused goes on top.
    for (const [k, p] of onGl) if (k !== only?.mark && !isLit(k, lit)) p.paint(1, undefined, others);
    if (others !== 1) gl!.fade(dim);
    for (const [k, p] of onGl) {
      if (k === only?.mark) p.paint(1, only.row, dim);
      else if (isLit(k, lit)) p.paint(1);
    }
    for (const [k, p] of onGl) {
      const rows = picked?.get(k);
      if (rows) pick(k, p, rows);
    }
    reink();
  };

  let painter: Painter | undefined;
  const paint = (why: Parameters<Painter>[1]) => (painter ? painter(render, why) : render());

  // Nothing in it reads the chart later: what is captured are numbers and each axis's own conversions.
  const snapshot = (): Layout => {
    const frame = o.frame ?? 'axes';
    const size = { width: W, height: H, margin: Object.freeze({ ...m }), frame };
    if (frame === 'polar') return Object.freeze({ ...size, ...circle() });
    if (bare(o)) return Object.freeze(size);
    const side = (k: Key, { lo, hi, ticks }: Resolved, at: number, by: number) => {
      const a = axisOf(o, k);
      const [to, from, density] = [a.to?.bind(a), a.from?.bind(a), dpr];
      const value = (v: number) => (from ? from(v, a) : v);
      return {
        px: (v: number) => (at + (to ? to(v, a) : v) * by) / density,
        value: (px: number) => value((px * density - at) / by),
        axis: Object.freeze({
          domain: Object.freeze<Span>([value(lo), value(hi)]),
          ticks: Object.freeze(ticks.map(t => Object.freeze({ value: value(t.value), label: t.label }))),
        }),
      };
    };
    const x = side('x', xs, view.ox, view.kx);
    const y = side('y', ys, view.oy, -view.ky);
    const y2 = ys2 && side('y2', ys2, view2.oy, -view2.ky);
    const on = (axis?: YKey) => (axis === 'y2' && y2 ? y2 : y);
    return Object.freeze({
      ...size,
      x: x.axis,
      y: y.axis,
      ...(y2 && { y2: y2.axis }),
      xPx: x.px,
      yPx: (v: number, axis?: YKey) => on(axis).px(v),
      xValue: x.value,
      yValue: (px: number, axis?: YKey) => on(axis).value(px),
    });
  };
  let destroyed = false;
  let reported: readonly object[] | undefined;
  const reportLayout = () => {
    if (!o.onLayout) reported = undefined;
    if (!o.onLayout || !drawable || destroyed) return;
    const next = snapshot();
    // A conversion may read any field of its axis, such as the base of a log(). Not its scale or format, which
    // an app may give anew in each update: one made from onLayout would then report without end.
    const rule = (a: Axis) => (a.to || a.from ? { ...a, domain: String(a.domain), scale: 0, format: 0 } : {});
    const key = [[axesKey, JSON.stringify(next)], ...keys().map(k => rule(axisOf(o, k)))];
    if (reported?.length === key.length && key.every((r, i) => same(r, reported![i]!))) return;
    reported = key;
    o.onLayout(next);
  };
  // It runs the app's code, so each caller calls it last: the app may update or destroy the chart from it.
  const report = () => {
    reportLayout();
    reportHover();
  };

  const refresh = (data: boolean, also?: 'size' | 'focus', restyled = false, asked = false) => {
    const before = viewKey;
    const shown = () => [xs.lo, xs.hi, ys.lo, ys.hi, ys2?.lo, ys2?.hi].join();
    const was = asked && shown();
    rescale(false);
    layout();
    // The scales were resolved for a guessed room; resolved again for the real one, their ticks or
    // bounds may differ, and then so may the margins. Once more is enough to be right in all but contrived cases.
    const guessed = JSON.stringify([xs, ys, ys2, wholes]);
    rescale(true);
    if (JSON.stringify([xs, ys, ys2, wholes]) !== guessed) layout();
    if (asked && shown() !== was) also = 'size';
    const viewChanged = viewKey !== before || restyled;
    drawable = W > m.left + m.right && H > m.top + m.bottom;
    root.style.visibility = drawable ? '' : 'hidden';
    // Growing back always changes the view, so marks replaced while hidden are prepared then.
    if (!drawable) {
      reported = undefined;
      flat = [];
      onGl = [];
      cache.clear();
      settle();
      annotate();
      return false;
    }
    if (data || viewChanged) prepare(viewChanged);
    // A resize has already cleared the canvas, so it is 'size' even when the data changed too.
    if (data || viewChanged || also) paint(also === 'size' || !data ? (also ?? 'size') : 'data');
    return true;
  };

  const unfocusGone = () => {
    const gone = focusedRow !== undefined && !visible.includes(focusedRow.mark);
    if (gone) focusedRow = undefined;
    const lost = gone || (focused !== null && !visible.some(k => k.group === focused));
    if (lost) focused = null;
    return lost;
  };
  const focus: Internals['focus'] = (group, row) => {
    const [was, wasRow, wasHovered] = [drawnFocus(), drawnRow(), hovered()];
    focused = group;
    focusedRow = row && { mark: row.mark, row: row.row };
    // Only what is drawn counts: a new row inside a focused series changes nothing on screen.
    const now = drawnRow();
    const lit = drawnFocus();
    const same =
      lit?.[0] === was?.[0] &&
      lit?.[1] === was?.[1] &&
      now?.mark === wasRow?.mark &&
      now?.row === wasRow?.row;
    if (same && (hovered() === wasHovered || !chosen())) return;
    moved = true;
    try {
      if (drawable) paint('focus');
    } finally {
      moved = false;
    }
  };

  // In the marks' space, or with `stored` as o.view keeps it: in real values, a side not proposed as the app gave it.
  const wanted = (want: Window | null, stored = false) => {
    const next: Window = {};
    for (const k of keys()) {
      if (!want) continue;
      const given = o.view?.[k];
      const w = k in want ? clamp(want[k], limits[k]) : stored ? given : into(k, given);
      if (w) next[k] = stored && k in want ? out(k, w) : w;
    }
    return next;
  };
  // A y window takes y2 with it: the same pixels through the second scale, and the whole of it with the whole of y.
  const linked = (want: Window | null): Window | null => {
    if (!want || !ys2 || !('y' in want) || 'y2' in want) return want;
    const y = clamp(want.y, limits.y);
    // A y proposed as it is shown, as a pan along x does, leaves y2 its own window.
    if (y && y[0] === ys.lo && y[1] === ys.hi) return want;
    if (!y || (y[0] === limits.y[0] && y[1] === limits.y[1])) return { ...want, y2: undefined };
    const { lo, hi } = ys2;
    const through = (v: number) => lo + ((v - ys.lo) / (ys.hi - ys.lo)) * (hi - lo);
    return { ...want, y2: [through(y[0]), through(y[1])] };
  };
  // A side proposed just as it is shown, with no window of its own, gets none: an axis that follows its
  // marks goes on following them. update({ view }) is how an app holds a span that is already shown.
  const loose = (want: Window | null): Window | null => {
    if (!want) return want;
    const next = { ...want };
    const now = internals.view();
    for (const k of keys()) {
      if (next[k] === undefined || windowAt(k)) continue;
      const [w, shown] = [clamp(next[k], limits[k]), now[k]!];
      // Clamped at an edge, a span comes back a float step off the one shown.
      const slack = Math.abs(shown[1] - shown[0]) * 1e-9;
      if (w && Math.abs(w[0] - shown[0]) <= slack && Math.abs(w[1] - shown[1]) <= slack) delete next[k];
    }
    return next;
  };
  const internals: Internals = {
    doc,
    win,
    root,
    canvas,
    get overlay() {
      return overlay;
    },
    set overlay(e) {
      overlay = e;
      if (!e) return;
      root.append(e);
      adopt(e);
    },
    layer,
    onPaint(p) {
      painter = p;
    },
    shade(k) {
      shade = k;
      const [lit, only, picked] = lighting();
      return [(o.dim ?? 1) !== 1 && !!(lit || only || picked), moved];
    },
    morph(t) {
      for (const p of morphs) p.morph!(t);
      return morphs.length > 0;
    },
    revealed,
    reveal: uncover,
    reserve(space) {
      above = space;
    },
    marks: () => visible,
    listed: () => marks,
    hidden: () => hiddenIds,
    hide(ids) {
      if (sameIds(hiddenIds, ids)) return;
      unshade();
      letGo();
      hiddenIds = [...ids];
      const relaid = reshow();
      unfocusGone();
      if (refresh(true, relaid ? undefined : 'size')) sync();
      o.onHiddenChange?.(ids);
      report();
    },
    size: () => ({ width: W, height: H }),
    margin: () => m,
    theme,
    font: () => font,
    locale: () => o.locale,
    color,
    xPx,
    yPx,
    xValue: px => (px * dpr - view.ox) / view.kx,
    yValue(px, axis) {
      const s = axis === 'y2' ? view2 : view;
      return (s.oy - px * dpr) / s.ky;
    },
    yAxis: onAxis,
    windowed: k => !!windowAt(k),
    view: () => ({ x: [xs.lo, xs.hi], y: [ys.lo, ys.hi], ...(ys2 && { y2: [ys2.lo, ys2.hi] }) }),
    domain: () => ({ x: limits.x, y: limits.y, ...(ys2 && { y2: limits.y2 }) }),
    fit(asked) {
      if (bare(o)) return internals.view();
      const next = wanted(loose(linked(asked)));
      const x = clamp(next.x, limits.x) ?? limits.x;
      const isWhole = (s: Span, k: Key) => s[0] === limits[k][0] && s[1] === limits[k][1];
      const side = (which: YKey): { span: Span; given?: boolean; own?: boolean; moved?: boolean } => {
        const w = clamp(next[which], limits[which]);
        if (w) return { span: [...w], given: true, own: !isWhole(w, which) };
        const f = fits[which];
        if (isWhole(x, 'x') || !f.fit || !fitsWindow(axisOf(o, which))) return { span: [...limits[which]] };
        const { fit } = f;
        const s = resolve(
          axisOf(o, which),
          () => scanOnce(which, ...sorted(x)) ?? f.last ?? fit.of(),
          fit.room,
        );
        return { span: [s.lo, s.hi], moved: true };
      };
      const y = side('y');
      if (!ys2) return { x: [...x], y: y.span };
      const y2 = side('y2');
      if (o.y2?.align === 'zero' && (y.own || y2.own)) {
        const shown = (s: typeof y, k: YKey): Span => (s.given || s.moved ? s.span : [...plain[k]]);
        return { x: [...x], y: shown(y, 'y'), y2: shown(y2, 'y2') };
      }
      const again =
        o.y2?.align === 'zero' && (y.moved || y2.moved)
          ? zeroAligned(y.span, y2.span, fits.y.fit!.room, [!y.moved, !y2.moved])
          : undefined;
      if (!again) return { x: [...x], y: y.span, y2: y2.span };
      const [a, b] = again;
      return { x: [...x], y: y.moved ? [a.lo, a.hi] : y.span, y2: y2.moved ? [b.lo, b.hi] : y2.span };
    },
    propose(asked) {
      if (bare(o)) return false;
      const want = loose(linked(asked));
      const [shown, will] = [internals.view(), internals.fit(want)];
      if (keys().every(k => String(will[k]) === String(shown[k]))) return false;
      letGo();
      // A y2 window given while the chart has no second axis is kept for when it has one, unless y is shown whole again.
      const whole = !want || ('y' in want && want.y === undefined);
      const held = !has2() && !whole && o.view?.y2;
      o = { ...o, view: want ? { ...(held && { y2: held }), ...wanted(want, true) } : undefined };
      if (refresh(false, 'size')) sync();
      o.onViewChange?.({
        x: [real('x', xs.lo), real('x', xs.hi)],
        ...(!fits.y.fitted && { y: [real('y', ys.lo), real('y', ys.hi)] }),
        ...(ys2 && !fits.y2.fitted && { y2: [real('y2', ys2.lo), real('y2', ys2.hi)] }),
      });
      report();
      return true;
    },
    real,
    frame: () => o.frame ?? 'axes',
    drag: {
      brush: false,
      pan: false,
      active: false,
      get child() {
        return [...(pressed()?.held.values() ?? [])].includes(true);
      },
    },
    sync() {
      sync();
      reportHover();
    },
    // Topmost first. The nearest hit within max wins, ties to the higher; short of one, the topmost shape or dot the pointer
    // is inside, but a dot gives way to a nearer-centred dot the pointer is inside below it unless a shape lies between.
    // A line answers only where no other kind of mark does, the nearest line then.
    hit(px, py, max, without) {
      const lit = drawnFocus();
      let best: (Hit & { mark: Mark }) | null = null;
      let line: (Hit & { mark: Mark }) | null = null;
      let shut = false;
      for (const list of [onGl, flat]) {
        for (const top of [true, false]) {
          for (let i = list.length - 1; i >= 0; i--) {
            const [mark, p] = list[i]!;
            if (isLit(mark, lit) !== top || mark.type === without) continue;
            if (mark.type === 'line') {
              const near: number = line?.distance ?? Infinity;
              const h = p.hit?.(px, py, Math.min(near, max));
              if (h && h.distance < near) line = { ...h, mark };
              continue;
            }
            const reach: number = best ? Math.min(best.distance, max) : max;
            const h = p.hit?.(px, py, reach);
            if (!h) continue;
            const { inside, ...hit } = h;
            if (!best || h.distance < (inside && !shut ? best.distance : reach)) best = { ...hit, mark };
            shut ||= !inside;
          }
        }
      }
      return best ?? line;
    },
    row: (k, i) =>
      Number.isInteger(i) && i >= 0 && i < k.points ? (cache.get(k)?.p.row?.(i) ?? null) : null,
    pointer() {
      const p = o.pointer;
      if (!p || bare(o) || !drawable) return null;
      const x = xPx(inward('x', p.x));
      if (!(x >= m.left && x <= W - m.right)) return null;
      const on: YKey = p.y2 !== undefined && ys2 ? 'y2' : 'y';
      const v = p[on];
      if (v === undefined) return { x };
      const y = yPx(inward(on, v), on);
      return !(y >= m.top && y <= H - m.bottom) ? { x } : { x, y };
    },
    focus,
  };

  let pointed = false;
  const tell = (p: { x: number; y: number; y2?: number } | null) => {
    if (!p && !pointed) return;
    pointed = !!p;
    o.onPointerChange?.(p);
  };
  // Not the event itself, which loses its target after its dispatch inside a shadow tree, and not the target, which
  // the app may take out of the overlay from under the pointer.
  type Point = { clientX: number; clientY: number; own: boolean; direct: boolean };
  let at: Point | undefined;
  let under: ReturnType<typeof clicked>;
  const aim = () => {
    under = at && (o.onClick || o.onHover) ? clicked(at) : undefined;
    root.style.cursor = o.onClick && at?.direct && under?.hit ? 'pointer' : '';
  };
  let hoverKey: readonly unknown[] = [];
  let hoverMark: Mark | undefined;
  let hoverRow: number | undefined;
  let hoverData: ReturnType<typeof keep> | undefined;
  // The values themselves against the mark last seen, and the copy for what was written into that mark's since.
  const unchanged = (k: Mark) =>
    k === hoverMark ||
    (sameData(copied(k.options, hoverRow), hoverData?.data) && sameData(k.options, hoverMark?.options));
  const reportHover = () => {
    if (!o.onHover) {
      hoverKey = [];
      hoverMark = hoverData = undefined;
    }
    if (!o.onHover || destroyed) return;
    // A press on a child holds the hover, but not over data that no longer has what it names.
    if (internals.drag.child && at) {
      const [, , type, id] = hoverKey;
      const seen = marks.find((k, i) => k.type === type && (k.key ?? i) === id && unchanged(k));
      if (seen) hoverMark = seen;
      if (seen || !hoverMark) return;
    }
    let next: Hover | null = null;
    const u = internals.keyed?.() ?? under;
    if (u && drawable) {
      const { px, py, hit } = u;
      next = {
        px,
        py,
        hit: hit && {
          ...shaped(hit),
          px: internals.xPx(hit.x),
          py: internals.yPx(hit.y, onAxis(hit.mark)),
        },
      };
    }
    const h = next?.hit;
    const k = h?.mark;
    // Not the mark itself, which an app may make anew in each update: one made from onHover would report without end.
    const key = next
      ? [
          next.px,
          next.py,
          k?.type,
          k && (k.key ?? marks.indexOf(k)),
          k?.label,
          k?.color,
          h?.row,
          h?.px,
          h?.py,
          h?.x,
          h?.y,
          h?.value,
          h?.color,
          h?.distance,
        ]
      : [];
    const repeated = same(hoverKey, key) && (!k || unchanged(k));
    hoverMark = k;
    if (repeated) return;
    hoverRow = h?.row;
    if (k && hoverData?.of === k.options) hoverData.to(hoverRow);
    else hoverData = k && keep(k.options, hoverRow);
    hoverKey = key;
    o.onHover(next);
  };
  const pointOf = (e: MouseEvent): Point => ({
    clientX: e.clientX,
    clientY: e.clientY,
    own: owns(internals, e.target),
    direct: e.target === root,
  });
  const pressed = () => overlay && presses.get(overlay);
  let tracking = false;
  const track = () => {
    const on = internals.drag.child && !destroyed;
    if (on === tracking) return;
    tracking = on;
    for (const type of RELEASES)
      if (on) doc.addEventListener(type, release, true);
      else doc.removeEventListener(type, release, true);
  };
  const adopt = (e: HTMLElement) => {
    const changed = () => {
      track();
      if (!destroyed) sync();
    };
    presses.set(e, { held: presses.get(e)?.held ?? new Map<number, boolean>(), changed });
    track();
  };
  const press = (e: PointerEvent) => {
    const p = pressed();
    if (!p) return;
    const child = e.target !== root && owns(internals, e.target);
    for (const [id, held] of p.held) if (!held || id === e.pointerId) p.held.delete(id);
    if (child) p.held.set(e.pointerId, true);
    if (child) p.changed();
    else track();
  };
  const release = (e: PointerEvent) => {
    const p = pressed();
    if (!p?.held.get(e.pointerId) || e.buttons) return;
    p.held.set(e.pointerId, false);
    p.changed();
  };
  // Apart from release(): an event on the document has lost a target inside a shadow tree.
  const lifted = (e: PointerEvent) => {
    if (released(internals, e)) point(e);
  };
  const point = (e: PointerEvent) => {
    if (destroyed || internals.drag.child) return;
    at = pointOf(e);
    aim();
    const { px, py, inside } = position(internals, e.clientX, e.clientY);
    const over = at.own && inside && internals.frame() === 'axes';
    tell(over && !internals.drag.active ? valuesAt(px, py) : null);
    reportHover();
  };
  const valuesAt = (px: number, py: number) => ({
    x: real('x', internals.xValue(px)),
    y: real('y', internals.yValue(py)),
    ...(ys2 && { y2: real('y2', internals.yValue(py, 'y2')) }),
  });
  const unpoint = () => {
    at = undefined;
    aim();
    tell(null);
    reportHover();
  };
  // Capturing, so a child that stops its own events still holds its press; the release and the moves, too.
  root.addEventListener('pointerdown', press, true);
  root.addEventListener('pointerleave', unpoint);
  root.addEventListener('pointercancel', unpoint);

  const clicked = (e: Point) => {
    if (internals.drag.active || !e.own) return undefined;
    const { px, py, inside } = position(internals, e.clientX, e.clientY);
    if (!inside) return undefined;
    return { px, py, hit: internals.hit(px, py, NEAREST_PX) };
  };
  const shaped = (hit: Hit & { mark: Mark }) => {
    const on = onAxis(hit.mark);
    return {
      ...hit,
      mark: declared.get(hit.mark) ?? hit.mark,
      x: real('x', hit.x),
      y: real(on, hit.y),
      ...(hit.value !== undefined && { value: real(on, hit.value) }),
    };
  };
  root.addEventListener('click', e => {
    if (e.target !== root || strayed(internals, e)) return;
    const c = o.onClick && clicked(pointOf(e));
    if (!c) return;
    const { px, py, hit } = c;
    o.onClick!(hit && shaped(hit), valuesAt(px, py));
  });
  showing();
  const features: ReturnType<Feature>[] = [];
  const sync = () => {
    for (const f of features) f.update?.();
    aim();
  };
  const letGo = () => {
    for (const f of features) f.letGo?.();
  };
  let observer: ResizeObserver | undefined;
  let observing = false;
  const observe = () => {
    const auto = o.width === undefined || o.height === undefined;
    if (auto === observing) return;
    observing = auto;
    if (auto) observer?.observe(root);
    else observer?.disconnect();
  };
  // A density query matches one value only, so each change is listened for once and asked for again.
  let density: MediaQueryList | undefined;
  const redensify = () => {
    dpr = win.devicePixelRatio;
    fit(canvas);
    if (glCanvas) fit(glCanvas);
    watch();
    letGo();
    if (refresh(false, 'size')) sync();
    report();
  };
  const watch = () => {
    density = win.matchMedia?.(`(resolution: ${dpr}dppx)`);
    density?.addEventListener('change', redensify, { once: true });
  };
  // A web font still loading is measured as its fallback until then; ready is taken after a layout in a new font asked for it.
  const reloaded = () => {
    const was = font;
    void (doc.fonts as FontFaceSet | undefined)?.ready.then(() => {
      if (destroyed || font !== was || !font.remeasure()) return;
      axesKey = '';
      letGo();
      if (refresh(false, 'size', true)) sync();
      report();
    });
  };
  const teardown = () => {
    destroyed = true;
    let failed: { e: unknown } | undefined;
    const run = (f: () => void) => {
      try {
        f();
      } catch (e) {
        failed ??= { e };
      }
    };
    run(() => observer?.disconnect());
    run(() => density?.removeEventListener('change', redensify));
    track();
    for (const f of features) run(() => f.destroy());
    for (const k of new Set([...marks, ...declared.keys()])) run(() => k.release?.(gl ?? null));
    run(() => glCanvas?.removeEventListener('webglcontextlost', onLost));
    run(() => gl?.destroy());
    root.remove();
    if (failed) throw failed.e;
  };
  el.appendChild(root);
  try {
    refont();
    measure();
    for (const feature of o.use ?? []) features.push(feature(internals));
    // After the features, whose focus decides which of overlapping marks is on top.
    root.addEventListener('pointerup', lifted, true);
    root.addEventListener('pointerdown', point);
    root.addEventListener('pointermove', point, true);
    if (refresh(true)) sync();
    reloaded();
    observer =
      win.ResizeObserver &&
      new win.ResizeObserver(() => {
        letGo();
        if (refresh(false, measure() ? 'size' : undefined)) sync();
        report();
      });
    observe();
    watch();
    report();
  } catch (e) {
    try {
      teardown();
    } catch {}
    throw e;
  }

  const handle: Chart = {
    update(partial) {
      const next = { ...o, ...partial };
      checked(next);
      const given = partial.theme ?? light;
      const fresh = 'theme' in partial && given !== (o.theme ?? light);
      const refonted = fresh && refont();
      const restyled = fresh && (refonted || !same(given, taken) || reread());
      const keys = Object.keys(partial).filter(k => k !== 'theme' || restyled);
      if (!keys.length && 'theme' in partial) {
        o = next;
        return;
      }
      if (!keys.length || !keys.every(k => LIGHT.has(k))) letGo();
      const prev = o;
      o = next;
      const hid = 'hidden' in partial && !sameIds(partial.hidden, hiddenIds);
      if (hid) hiddenIds = [...(partial.hidden ?? [])];
      let data =
        !o.y2 !== !prev.y2 || (['x', 'y', 'y2'] as const).some(k => !sameAxis(axisOf(o, k), axisOf(prev, k)));
      // A move or cross-fade starts from the picture on screen, so a dim on its way is put where it goes first.
      if (data || hid) unshade();
      // A second axis that comes or goes moves marks from one axis to the other, so no extent scanned before holds.
      if (!o.y2 !== !prev.y2) {
        extents = {};
        scanned = {};
        delete last.y;
        delete last.y2;
        fits.y.last = fits.y2.last = undefined;
      }
      replaced = new Map();
      paired = true;
      let relaid = false;
      let reshown = false;
      if (partial.marks) {
        const before = marks;
        const byKey = new Map(before.map((k, i) => [k.key ?? i, k]));
        marks = partial.marks.map((k, i) => {
          const was = byKey.get(k.key ?? i);
          if (was?.type !== k.type) return k;
          if (same(was.options, k.options)) return was;
          replaced.set(k, was);
          return k;
        });

        if (marks.length !== before.length || marks.some((k, i) => k !== before[i])) {
          unshade();
          data = true;
          extents = {};
          everyLaid = undefined;
          fits.y.last = fits.y2.last = undefined;
          relaid = reshow();
          reshown = true;
        }
        const kept = new Set(marks);
        // Every old listing must be matched by exactly one new one, kept or paired: a mark may be
        // listed more than once, so this counts listings, not marks.
        const unmatched = new Map<Mark, number>();
        for (const k of before) unmatched.set(k, (unmatched.get(k) ?? 0) + 1);
        for (const k of marks) {
          const was = replaced.get(k) ?? k;
          unmatched.set(was, (unmatched.get(was) ?? 0) - 1);
        }
        paired = [...unmatched.values()].every(n => n === 0);
        for (const k of new Set(before)) if (!kept.has(k)) drop(k);
      }
      // The focused row follows its mark into the mark that replaced it, so a pointer at rest
      // on a bar asks for no new focus and does not cut the bar's move short.
      for (const [k, was] of replaced) if (was === focusedRow?.mark) focusedRow = { ...focusedRow, mark: k };
      if (hid && !reshown) relaid = reshow();
      data ||= hid;
      const lost = unfocusGone();
      observe();
      const resized = measure();
      if (restyled) {
        taken = { ...given };
        styled = undefined;
        forget();
      }
      // Ticks are DOM and change at once, so a new window must not cross-fade with new marks.
      const shifted = (['x', 'y', 'y2'] as const).some(k => String(o.view?.[k]) !== String(prev.view?.[k]));
      moved = (o.focused ?? null) !== (prev.focused ?? null);
      try {
        if (
          refresh(
            data,
            resized ||
              restyled ||
              (hid && !relaid) ||
              o.grid !== prev.grid ||
              o.valueAxis !== prev.valueAxis ||
              o.compact !== prev.compact
              ? 'size'
              : lost || o.dim !== prev.dim || o.selected !== prev.selected || moved
                ? 'focus'
                : undefined,
            restyled,
            shifted,
          )
        )
          sync();
        else aim();
      } finally {
        moved = false;
      }
      if (refonted) reloaded();
      report();
    },
    destroy: teardown,
    get overlay() {
      if (!overlay) adopt((overlay = layer('div', 'inset:0;isolation:isolate')));
      return overlay;
    },
  };
  const capture = (quiet?: boolean) =>
    destroyed ? undefined : drawable && (quiet || render(1, true), internals);
  captures.set(handle, capture).set(root, capture);
  return handle;
}
