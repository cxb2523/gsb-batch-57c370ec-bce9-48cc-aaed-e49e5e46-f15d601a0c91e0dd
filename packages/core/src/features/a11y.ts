import type { Feature, Internals, Mark } from '../types.js';
import { atX, nearest, reading, readable, sampleOf, xsOf as xs } from './describe.js';
import { grouping, type Grouped, type TooltipOptions } from './tooltip.js';
import { unprinted } from './unprinted.js';

const KEYS = ['ArrowRight', 'ArrowLeft', 'PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown'];
const JUMPS = 'Page Up and Page Down jump, Home and End go to the ends';
const ENDS = `${JUMPS}, up and down arrows change series.`;
const HELP = {
  x: `Left and right arrows step along x, one row at a time with Shift. ${ENDS}`,
  nearest: `Left and right arrows step through the rows. ${ENDS}`,
  lying: `Up and down arrows step through the rows. ${JUMPS}, left and right arrows change series.`,
};

/**
 * Keyboard and screen-reader access: the plot becomes a focusable group labelled by the chart's description,
 * its keys step through the points of the lines and areas, or every mark's rows in mode 'nearest', and a polite live
 * region reads the tooltip's text there.
 */
export function a11y(text: TooltipOptions): Feature {
  return accessible(grouping(text));
}

export function accessible(t: Grouped): Feature {
  return chart => {
    const { canvas, doc } = chart;
    const group = chart.layer('div', 'inset:0');
    unprinted.add(group);
    const help = doc.createElement('div');
    const live = doc.createElement('div');
    help.hidden = true;
    help.id = `swiftplot-${Math.random().toString(36).slice(2)}`;
    help.textContent = HELP[t.mode];
    live.style.cssText =
      'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
    live.setAttribute('aria-live', 'polite');
    const ring = doc.createElement('div');
    ring.style.cssText =
      'position:absolute;display:none;width:12px;height:12px;box-sizing:border-box;border:2px solid;border-radius:50%;transform:translate(-50%,-50%)';
    group.append(help, live, ring);
    group.tabIndex = 0;
    group.setAttribute('role', 'group');
    group.setAttribute('aria-roledescription', 'chart');
    group.setAttribute('aria-describedby', help.id);
    canvas.setAttribute('aria-hidden', 'true');

    let at: { k: Mark; row: number } | null = null;
    let [left, right, top, bottom] = [0, 0, 0, 0];
    let said = '';
    const rowed = t.mode === 'nearest';
    const steppable = () =>
      chart.marks().filter(k => (rowed ? k.points : k.sampleAtX && k.label !== undefined && readable(k)));
    // The marks with a row drawn: update() follows every redraw and clears it, but not after say()'s own sync alone.
    let stepped: Mark[] | null = null;
    let redraws = 0;
    const count = (k: Mark) => (rowed ? k.points : xs(k).length);
    const pos = (k: Mark, i: number) => (rowed ? i : chart.xPx(xs(k)[i]!));
    // A row's own value, so two rows at one x read apart.
    const valueOf = (k: Mark, i: number) => reading(chart, k, sampleOf(k, i)) ?? NaN;
    const bounds = () => {
      const m = chart.margin();
      const { width, height } = chart.size();
      [left, right, top, bottom] = [
        m.left - 0.5,
        width - m.right + 0.5,
        m.top - 0.5,
        height - m.bottom + 0.5,
      ];
      return m;
    };
    const anchor = (k: Mark, i: number) => {
      const hit = chart.row(k, rowed ? i : (k.rows?.row?.(i) ?? i));
      // A sampled bar with no hit is not drawn; only a continuous mark falls back to its sample.
      if (hit || rowed || k.rows?.row) return { hit, px: hit?.px ?? NaN, py: hit?.py ?? NaN };
      const s = sampleOf(k, i);
      const y = typeof s === 'number' ? s : s?.y2;
      return { hit, px: chart.xPx(xs(k)[i]!), py: y === undefined ? NaN : chart.yPx(y, chart.yAxis(k)) };
    };
    const drawn = (k: Mark, i: number) => {
      if (rowed) return chart.row(k, i) !== null;
      const { px, py } = anchor(k, i);
      return px >= left && px <= right && py >= top && py <= bottom && Number.isFinite(valueOf(k, i));
    };
    /**
     * The first drawn row from `from` in `dir` at least `px` pixels away (rows in mode 'nearest'), else the last drawn one
     * there, with the least and greatest value of the drawn rows passed over on the way.
     */
    const go = (k: Mark, from: number, dir: 1 | -1, px: number) => {
      const start = pos(k, from);
      let to = -1;
      let lo = Infinity;
      let hi = -Infinity;
      let passed = [lo, hi] as const;
      for (let i = from + dir; i >= 0 && i < count(k); i += dir) {
        if (!drawn(k, i)) continue;
        to = i;
        passed = [lo, hi];
        if (!(Math.abs(pos(k, i) - start) < px)) break;
        if (rowed) continue;
        const v = valueOf(k, i);
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
      return to < 0 ? null : { row: to, passed };
    };
    const heard = (k: Mark, row: number) => {
      if (t.mode === 'nearest') {
        const placed = chart.row(k, row);
        return placed ? [nearest(chart, t, { ...placed, mark: k }).text] : [];
      }
      const { title, rows } = atX(chart, t, xs(k)[row]!, undefined, { mark: k, row });
      return [title, ...rows.map(l => `${l.label}: ${l.value}`)];
    };
    const tell = (lines: string[]) =>
      live.replaceChildren(
        ...lines.map(text => {
          const e = doc.createElement('div');
          e.textContent = text;
          return e;
        }),
      );
    const say = (
      list: Mark[],
      s: number,
      row: number,
      passed?: readonly [number, number] | null,
      named?: boolean,
    ) => {
      const k = list[s]!;
      const label = k.label;
      const lines = heard(k, row);
      said = lines.join('\n');
      if (named && label !== undefined) {
        const same = list.filter(m => m.label === label);
        lines.unshift(
          same.length > 1 && label ? `${label}, ${same.indexOf(k) + 1} of ${same.length}` : label,
        );
      }
      if (t.mode === 'x' && passed && passed[0] <= passed[1]) {
        const on = chart.yAxis(k);
        const format = (v: number) => t.value(v, on, label!, k.group ?? label!, -1);
        lines.push(`${label}, passed over: ${format(passed[0])} to ${format(passed[1])}`);
      }
      at = { k, row };
      tell(lines);
      chart.keyed = point;
      const kept = stepped;
      const was = redraws;
      chart.sync();
      // More than sync's own update() means the app redrew from onHover, so the list is stale.
      if (redraws === was + 1) stepped = kept;
    };
    // Stacked members are rebuilt when the shown ones change, so a point is found again by its mark's key.
    const found = (list = steppable()) => {
      const was = at?.k;
      const k =
        was && (list.find(k => k === was) ?? list.find(k => was.key !== undefined && k.key === was.key));
      return k && at!.row < count(k) ? { k, row: at!.row } : null;
    };
    const point: NonNullable<Internals['keyed']> = () => {
      const p = found();
      bounds();
      if (!p || !drawn(p.k, p.row)) return null;
      const { k, row } = p;
      const { hit, px, py } = anchor(k, row);
      return { mark: k, row, px, py, hit: hit && { ...hit, mark: k } };
    };
    let moved: number[] = [];
    let ringX = NaN;
    let ringY = NaN;
    const mark = (e?: PointerEvent) => {
      if (e) {
        if (!e.composedPath().includes(chart.root)) return;
        // Not for a move Chromium sends a resting mouse when the page under it changes.
        if (e.type === 'pointerdown' || moved[0] !== e.clientX || moved[1] !== e.clientY) chart.keyed = null;
        moved = [e.clientX, e.clientY];
      }
      const p = chart.keyed === point && point();
      ring.style.display = p ? '' : 'none';
      if (!p) return;
      ringX = p.px;
      ringY = p.py;
      Object.assign(ring.style, { left: `${p.px}px`, top: `${p.py}px`, borderColor: chart.theme().text });
      const lines = heard(p.mark, p.row);
      const text = lines.join('\n');
      if (text === said) return;
      said = text;
      tell(lines);
    };
    const lying = () => rowed && !!t.lying?.();
    // The rows of the next series nearest `to` across the steps: along x, or along y where the rows run down.
    const across = (list: Mark[], s: number, dir: 1 | -1, to: number, down: boolean) => {
      for (let j = s + dir; j >= 0 && j < list.length; j += dir) {
        const k = list[j]!;
        let best = -1;
        let gap = Infinity;
        for (let i = 0; i < count(k); i++) {
          const placed = rowed ? chart.row(k, i) : null;
          const d = Math.abs((rowed ? ((down ? placed?.py : placed?.px) ?? NaN) : pos(k, i)) - to);
          if (d < gap && drawn(k, i)) [best, gap] = [i, d];
        }
        if (best >= 0) return say(list, j, best, null, true);
      }
    };
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === 'Escape') {
        if (!at) return;
        at = null;
        live.replaceChildren();
        e.preventDefault();
        if (chart.keyed !== point) return;
        chart.keyed = null;
        return chart.sync();
      }
      if (!KEYS.includes(e.key)) return;
      // A mark with no row drawn is passed by, so a key with nowhere to go scrolls the page.
      const list = rowed ? (stepped ??= steppable().filter(k => go(k, -1, 1, 0))) : steppable();
      if (!list.length) return;
      e.preventDefault();
      const m = bounds();
      const edge = chart.size().width - m.right;
      at = found(list);
      const s = at ? list.indexOf(at.k) : 0;
      const k = list[s]!;
      const down = lying();
      const ahead =
        e.key === 'ArrowLeft' || e.key === (down ? 'PageUp' : 'PageDown') || e.key === 'ArrowUp' ? -1 : 1;
      // Rows that run up from the bottom step forward on the way up.
      const [y0, y1] = chart.domain().y;
      const dir =
        down && y0 < y1 && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' ? (-ahead as -1 | 1) : ahead;
      if (!at || e.key === 'Home' || e.key === 'End') {
        const back = e.key === 'End';
        const end = (j: number) => go(list[j]!, back ? count(list[j]!) : -1, back ? -1 : 1, 0);
        let j = s;
        let to = end(j);
        while (!at && !to && ++j < list.length) to = end(j);
        if (to) say(list, j, to.row, null, j !== s);
      } else if (
        down ? e.key === 'ArrowLeft' || e.key === 'ArrowRight' : e.key === 'ArrowUp' || e.key === 'ArrowDown'
      ) {
        // A kept row the update stopped drawing has no pixel, so the series change starts from where it was last drawn.
        const { px, py } = anchor(k, at.row);
        const from = down ? py : px;
        across(list, s, dir, Number.isNaN(from) ? (down ? ringY : ringX) : from, down);
      } else {
        const page = e.key === 'PageUp' || e.key === 'PageDown';
        const far = rowed ? Math.max(1, k.points / 10) : (edge - m.left) / 10;
        const to = go(k, at.row, dir, page ? far : e.shiftKey ? 0 : 1);
        if (to) say(list, s, to.row, to.passed);
      }
    };
    group.addEventListener('keydown', key);
    // On the element the chart is in, so a moved pointer takes the point back before the tooltip and the chart read it,
    // in any use order, with no listener on the document while the page has many charts.
    const scope = chart.root.parentNode!;
    const moves = mark as EventListener;
    scope.addEventListener('pointerdown', moves, true);
    scope.addEventListener('pointermove', moves, true);
    return {
      update() {
        group.setAttribute('aria-label', canvas.getAttribute('aria-label') ?? '');
        help.textContent = lying() ? HELP.lying : HELP[t.mode];
        stepped = null;
        redraws++;
        mark();
      },
      destroy() {
        if (chart.keyed === point) chart.keyed = null;
        group.removeEventListener('keydown', key);
        scope.removeEventListener('pointerdown', moves, true);
        scope.removeEventListener('pointermove', moves, true);
        group.remove();
        canvas.removeAttribute('aria-hidden');
      },
    };
  };
}
