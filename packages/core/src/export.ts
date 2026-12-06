import { context } from './blank.js';
import { captures } from './chart.js';
import { flushFrames, replays, settles, unprinted } from './features/unprinted.js';
import type { Chart, Internals } from './types.js';

export type ToBlobOptions = {
  /**
   * Pixels of the picture per CSS pixel of the chart, finite and above 0.
   * @default the window's devicePixelRatio
   */
  scale?: number;
  /**
   * A CSS colour under everything the chart draws.
   * @default the theme's surface
   */
  background?: string;
};

const KEY: unique symbol = Symbol.for('swiftplot.chart');
/**
 * What the ref of a React or Vue chart component holds: hand it to `toBlob`.
 * The same object for the component's life, so it exports the chart live at the call, after any rebuild.
 */
export type ChartRef = {
  readonly [KEY]: () => HTMLElement | null;
  /** The mounted chart's `refresh()`: reads its element's styles again. Nothing while no chart is mounted. */
  refresh(): void;
};

const MOST = 16384;
const SIDES = ['Top', 'Right', 'Bottom', 'Left'] as const;
const TURNS: Record<string, number> = { 'to top': 0, 'to right': 90, 'to bottom': 180, 'to left': 270 };

const fail = (why: string, name = 'toBlob'): never => {
  throw new Error(`${name}: ${why}`);
};

const captureOf = (target: Parameters<typeof toBlob>[0], name: string) => {
  const none = 'no chart is mounted';
  if (target == null) fail(none, name);
  const el = KEY in target! ? target[KEY]() : undefined;
  if (el === null) fail(none, name);
  return el
    ? [...el.children].map(c => captures.get(c)).find(Boolean)
    : (captures.get(target as Chart) ?? ('chart' in target! ? captures.get(target.chart) : undefined));
};

const chartOf = (capture: ReturnType<typeof captureOf>, name: string, quiet?: boolean): Internals => {
  const chart = capture?.(quiet);
  if (chart === undefined)
    fail(
      `this chart is not registered with this copy of swiftplot; check that it is still mounted and that ${name} is imported from the copy that made it`,
      name,
    );
  return chart || fail('the chart has no room to draw', name);
};

const held = (target: object) => {
  const chart = (target as { chart?: Partial<Chart> | null }).chart;
  // `in` leaves the lazy overlay unmade; another library's chart has update and destroy too.
  return typeof chart?.update === 'function' && typeof chart.destroy === 'function' && 'overlay' in chart;
};

const under = (el: Element) => {
  const found: Internals[] = [];
  // Not by `children`, which a form's control of that name shadows.
  const walk = (root: Element | ShadowRoot) => {
    for (const node of root.querySelectorAll('*')) {
      const chart = captures.get(node)?.(true);
      if (chart) found.push(chart);
      if (node.shadowRoot) walk(node.shadowRoot);
    }
  };
  walk(el);
  if (el.shadowRoot) walk(el.shadowRoot);
  return found;
};

/**
 * Resolves once the chart shows its final picture: at once when nothing animates, else when the animation under way
 * ends. A chart made again meanwhile, as an easy chart is when a feature is toggled, is waited on in its turn. A repaint
 * put off to the next frame, of a theme switched on the page or of a wheel zoom, is made at once; it paints nothing
 * else, so an animation's frame on screen stays as it is; a tab hidden meanwhile ends the animation on its last frame.
 * @param target What `toBlob` takes, or any other element, such as the card an exporter captures: every chart under
 * it that this copy made, through open shadow roots, is waited on, one with no room to draw is passed over, and with none it resolves at once. For what `toBlob`
 * takes it rejects as `toBlob` does, by its own name: no chart mounted, a chart destroyed (also meanwhile) or one
 * with no room to draw.
 */
export async function whenSettled(
  target: Chart | { readonly chart: Chart } | ChartRef | Element | null,
): Promise<void> {
  const one =
    target == null ||
    !('querySelectorAll' in target) ||
    KEY in target ||
    captures.has(target) ||
    held(target);
  const current = () =>
    one
      ? [chartOf(captureOf(target as Exclude<typeof target, Element>, 'whenSettled'), 'whenSettled', true)]
      : under(target);
  for (;;) {
    // A page's theme switch queues its repaint from a MutationObserver, which runs only after this microtask.
    await Promise.resolve();
    for (const chart of current()) flushFrames(chart.win);
    const rest = current().flatMap(chart => settles.get(chart)?.() ?? []);
    if (!rest.length) return;
    // A chart under an element that is destroyed meanwhile is no longer under it.
    await (one ? rest[0] : Promise.allSettled(rest));
  }
}

/**
 * A PNG of the chart as it shows now: its marks, on the canvas and on WebGL, its axis text, labels, rules and
 * legend, without the tooltip, the crosshair, the keyboard ring, the data table, a brush's selection or the overlay's
 * nodes. A focus on its way in or out is printed as settled, at its final dim and in its final order on top. The
 * picture is taken in the call, so a change made after it does not show; fonts are the app's to wait for.
 * @param target The chart `plot()` or an easy chart returned, or a wrapper's `ChartRef`; `null` rejects.
 */
export async function toBlob(
  target: Chart | { readonly chart: Chart } | ChartRef | null,
  options: ToBlobOptions = {},
): Promise<Blob> {
  const capture = captureOf(target, 'toBlob');
  const { scale, background } = options;
  if (scale !== undefined && !(Number.isFinite(scale) && scale > 0))
    fail(`scale must be a finite number above 0, not ${scale}`);
  const chart = chartOf(capture, 'toBlob', true);
  let live: (() => void) | undefined;
  try {
    try {
      capture!();
    } finally {
      live = replays.get(chart)?.();
    }
    const { root, win } = chart;
    const { width: W, height: H } = chart.size();
    const k = scale ?? win.devicePixelRatio;
    const [w, h] = [Math.round(W * k), Math.round(H * k)];
    if (!(w >= 1 && h >= 1 && w <= MOST && h <= MOST))
      fail(`the picture would be ${w}×${h} px; each side must be 1 to ${MOST}`);
    const out = chart.doc.createElement('canvas');
    [out.width, out.height] = [w, h];
    const ctx = context(out) ?? fail('this window has no 2D canvas to draw on');
    ctx.scale(w / W, h / H);
    ctx.fillStyle = chart.color(background ?? chart.theme().surface);
    ctx.fillRect(0, 0, W, H);

    const origin = root.getBoundingClientRect();
    // ponytail: an ancestor's scale is undone; a rotated or skewed ancestor is not.
    const shown = chart.canvas.getBoundingClientRect();
    const [sx, sy] = [shown.width / W, shown.height / H];
    const local = (r: DOMRect) => ({
      left: (r.left - origin.left) / sx,
      top: (r.top - origin.top) / sy,
      width: r.width / sx,
      height: r.height / sy,
    });
    const center = (r: DOMRect) => {
      const l = local(r);
      return [l.left + l.width / 2, l.top + l.height / 2] as const;
    };
    // A box drawn about its centre: an element's bounding box is centred on the image of its own centre under any transform.
    const place = (r: DOMRect, m: DOMMatrix) => {
      ctx.translate(...center(r));
      ctx.transform(m.a, m.b, m.c, m.d, 0, 0);
    };
    const gradient = (css: string, w: number, h: number) => {
      const parts = /^linear-gradient\((.*)\)$/
        .exec(css)?.[1]!
        .split(/,(?![^(]*\))/)
        .map(p => p.trim());
      if (!parts) return undefined;
      const lead = parts[0]!;
      let angle = 180;
      if (lead.endsWith('deg')) angle = parseFloat(parts.shift()!);
      else if (lead.startsWith('to ')) angle = TURNS[parts.shift()!] ?? 180;
      const turn = (angle * Math.PI) / 180;
      const [dx, dy] = [Math.sin(turn), -Math.cos(turn)];
      const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
      const g = ctx.createLinearGradient(-dx * half, -dy * half, dx * half, dy * half);
      parts.forEach((p, i) => {
        const [, color, at] = /^(.*?)(?:\s+(-?[\d.]+)%)?$/.exec(p)!;
        g.addColorStop(
          at === undefined ? i / (parts.length - 1 || 1) : Math.min(Math.max(+at / 100, 0), 1),
          color!,
        );
      });
      return g;
    };
    const box = (e: HTMLElement, s: CSSStyleDeclaration) => {
      const [bw, bh] = [e.offsetWidth, e.offsetHeight];
      const [l, t] = [-bw / 2, -bh / 2];
      ctx.beginPath();
      ctx.roundRect(l, t, bw, bh, parseFloat(s.borderTopLeftRadius) || 0);
      ctx.fillStyle = s.backgroundColor;
      ctx.fill();
      const fill = gradient(s.backgroundImage, bw, bh);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      for (const [i, side] of SIDES.entries()) {
        const width = parseFloat(s[`border${side}Width`]);
        const style = s[`border${side}Style`];
        if (!width || style === 'none' || style === 'hidden') continue;
        const [x0, y0, x1, y1] = [
          [l, t + width / 2, l + bw, t + width / 2],
          [l + bw - width / 2, t, l + bw - width / 2, t + bh],
          [l, t + bh - width / 2, l + bw, t + bh - width / 2],
          [l + width / 2, t, l + width / 2, t + bh],
        ][i]!;
        ctx.beginPath();
        ctx.moveTo(x0!, y0!);
        ctx.lineTo(x1!, y1!);
        ctx.lineWidth = width;
        ctx.strokeStyle = s[`border${side}Color`];
        ctx.setLineDash(
          style === 'dashed' ? [3 * width, 3 * width] : style === 'dotted' ? [width, width] : [],
        );
        ctx.stroke();
      }
    };
    // The clips the chart sets: inset() once painted, polygon() while an entrance uncovers it.
    const clip = (s: CSSStyleDeclaration, l: ReturnType<typeof local>) => {
      const [, kind, args] = /^(inset|polygon)\((.*)\)$/.exec(s.clipPath) ?? [];
      if (!args) return;
      ctx.beginPath();
      if (kind === 'inset') {
        const [t, right = t, b = t, left = right] = args.split(' ').map(parseFloat) as [
          number,
          number?,
          number?,
          number?,
        ];
        ctx.rect(l.left + left, l.top + t, l.width - left - right, l.height - t - b);
      } else
        for (const p of args.split(',')) {
          const [x, y] = p.trim().split(' ').map(parseFloat) as [number, number];
          ctx.lineTo(l.left + x, l.top + y);
        }
      ctx.clip();
    };
    const paint = (e: Element, alpha: number, m: DOMMatrix) => {
      const s = win.getComputedStyle(e);
      if (s.display === 'none') return;
      const r = e.getBoundingClientRect();
      const shown = s.visibility === 'visible';
      const own = s.transform === 'none' ? m : m.multiply(new win.DOMMatrix(s.transform));
      ctx.save();
      ctx.globalAlpha = alpha *= Number(s.opacity);
      const l = local(r);
      clip(s, l);
      if (e.nodeName === 'CANVAS') {
        if (shown) ctx.drawImage(e as HTMLCanvasElement, l.left, l.top, l.width, l.height);
        ctx.restore();
        return;
      }
      if ('offsetWidth' in e) {
        const [bw, bh] = [(e as HTMLElement).offsetWidth, (e as HTMLElement).offsetHeight];
        if (shown) {
          ctx.save();
          place(r, own);
          box(e as HTMLElement, s);
          ctx.restore();
        }
        if (s.overflowX !== 'visible') {
          const kept = ctx.getTransform();
          place(r, own);
          ctx.beginPath();
          ctx.rect(-bw / 2, -bh / 2, bw, bh);
          ctx.setTransform(kept);
          ctx.clip();
        }
      }
      for (const n of e.childNodes) {
        if (n.nodeType === 1) paint(n as Element, alpha, own);
        const text = n.nodeType === 3 && shown && n.textContent!.replace(/\s+/g, ' ').trim();
        if (!text) continue;
        const range = e.ownerDocument.createRange();
        range.selectNodeContents(n);
        const at = range.getBoundingClientRect();
        ctx.save();
        place(at, own);
        ctx.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
        ctx.fillStyle = s.color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (s.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth) {
          const from = local(at);
          const room = local(r).left + e.clientLeft + e.clientWidth - from.left;
          let [lo, hi] = [0, text.length];
          while (lo < hi) {
            const mid = (lo + hi + 1) >> 1;
            if (ctx.measureText(`${text.slice(0, mid)}…`).width > room) hi = mid - 1;
            else lo = mid;
          }
          if (lo && text.charCodeAt(lo) >> 10 === 0x37) lo--;
          ctx.textAlign = 'left';
          ctx.fillText(`${text.slice(0, lo)}…`, -from.width / 2, 0);
        } else ctx.fillText(text, 0, 0);
        ctx.restore();
      }
      ctx.restore();
    };
    for (const e of root.children)
      if (e !== chart.overlay && !unprinted.has(e)) paint(e, 1, new win.DOMMatrix());

    return new Promise((resolve, reject) =>
      out.toBlob(
        b => (b ? resolve(b) : reject(new Error('toBlob: the browser could not encode the PNG'))),
        'image/png',
      ),
    );
  } finally {
    live?.();
  }
}
