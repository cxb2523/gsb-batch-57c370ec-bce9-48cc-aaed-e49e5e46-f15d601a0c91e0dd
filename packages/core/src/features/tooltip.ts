import { NEAREST_PX } from '../chart.js';
import type { Feature, Hit, Mark, Sample } from '../types.js';
import { atX, nearest, xsOf, type Cell } from './describe.js';
import { owns, position, released, strayed } from './pointer.js';
import { unprinted } from './unprinted.js';

/** A tooltip at the pointer: a row for each visible, labelled line or area at its x, or the text for what is nearest it. */
export type TooltipOptions =
  /** A row for each labelled line or area not hidden, at the pointer's x, with a crosshair; a band gives its thickness. */
  | {
      /** Shows each labelled line and area that is not hidden, at the pointer's x. */
      mode: 'x';
      /** The first line of the tooltip, for the x at the pointer. */
      title: (x: number) => string;
      /** A mark's value as text, after its label, for its y on the axis it is drawn against; label is the mark's label. */
      value: (y: number, axis: 'y' | 'y2', label: string) => string;
      /** The x to read the title and the marks at, such as the nearest row's, from the one at the pointer, both in the marks' space. */
      snap?: (x: number) => number;
    }
  /** x and y are where the mark says it was hit, y being the row's own value where it has one; row is its row there. */
  | {
      /** Shows what is nearest the pointer, within 20 CSS pixels, or a dot the pointer is inside. */
      mode: 'nearest';
      /** The tooltip's text, from the label of the mark or part hit, its x and y, and its row. */
      text: (label: string, x: number, y: number, row?: number) => string;
    };

type Mode<M> = Extract<TooltipOptions, { mode: M }>;
/** TooltipOptions whose formatters also get the mark's group, which tells apart marks of one label. */
export type Grouped =
  | (Omit<Mode<'x'>, 'value'> & {
      /**
       * row is the mark's row read, when one row is; -1 when the value is no one row's. In a table, or at a focused row,
       * paired gives the row each mark of a group shows on the same line, -1 where it shows none, and undefined for a mark not there.
       */
      value: (
        y: number,
        axis: 'y' | 'y2',
        label: string,
        group: string,
        row?: number,
        paired?: (group: string) => number | undefined,
      ) => string;
      /** The x axis's title, which heads x in a table. */
      xLabel?: () => string;
    })
  | (Omit<Mode<'nearest'>, 'text'> & {
      text: (label: string, x: number, y: number, row: number | undefined, group: string) => string;
      /** The values the text holds, each under its header, from the same arguments. */
      cells?: (label: string, x: number, y: number, row: number | undefined, group: string) => Cell[];
      /** In a table, rows of different labels with the same key share a line; without it, or where it answers undefined, each row has its own. */
      key?: (x: number, row: number | undefined) => number | undefined;
      /** Whether the rows run down the chart, as lying bars' categories do: up and down arrows step them. */
      lying?: () => boolean;
    });

type Row = { text: string; color?: string };

const FOCUS_PX = 30;

/** The app's formatters, called with the arguments they declare and no more. */
export const grouping = (t: TooltipOptions): Grouped =>
  t.mode === 'x'
    ? {
        mode: 'x',
        title: x => t.title(x),
        value: (y, axis, label) => t.value(y, axis, label),
        snap: x => t.snap?.(x) ?? x,
      }
    : { mode: 'nearest', text: (label, x, y, row) => t.text(label, x, y, row) };

export function tooltip(t: TooltipOptions): Feature {
  return grouped(grouping(t));
}

export function grouped(t: Grouped): Feature {
  return chart => {
    const { root, doc } = chart;
    const cross = chart.layer('div', 'display:none;border-left:1px dashed');
    const tip = chart.layer(
      'div',
      'display:none;left:0;top:0;border:1px solid;padding:4px 8px;box-sizing:border-box;width:max-content;max-width:100%;max-height:100%;overflow:hidden;white-space:normal;overflow-wrap:anywhere;z-index:100',
    );
    unprinted.add(cross).add(tip);
    const restyle = () => {
      const { text, muted, surface, border } = chart.theme();
      cross.style.borderLeftColor = muted;
      Object.assign(tip.style, { color: text, background: surface, borderColor: border });
    };
    restyle();
    // The pointer in the page and where the chart was then: a hover follows the page, a pin keeps to the chart.
    let at: [number, number, number, number] | null = null;
    let held = false;
    // The user's pointer is on the chart, maybe over another feature's layer, so the app's is not shown.
    let inside = false;
    let fromApp = false;
    // On another feature's layer, such as a legend, whose focus a tip let go must leave alone.
    let aside = false;
    // The hit the tip last showed: a pinned tip refreshed under a legend's focus would hit the focused series first.
    let last: (Hit & { mark: Mark }) | null = null;
    const conceal = () => {
      cross.style.display = tip.style.display = 'none';
    };
    const hide = () => {
      conceal();
      chart.focus(null);
    };
    const show = (x: number, y: number, rows: Row[]) => {
      const { width, height } = chart.size();
      const { border } = chart.theme();
      tip.replaceChildren(
        ...rows.map(r => {
          const e = doc.createElement('div');
          if (r.color) {
            // A flex row, as the line may break after an inline swatch and leave it alone above the text.
            e.style.cssText = 'display:flex;align-items:baseline';
            const swatch = e.appendChild(doc.createElement('span'));
            swatch.setAttribute('aria-hidden', 'true');
            swatch.style.cssText =
              'flex:none;width:0.6em;height:0.6em;margin-right:0.4em;border-radius:1px;outline:1px solid;outline-offset:-1px;forced-color-adjust:none';
            swatch.style.backgroundColor = chart.color(r.color);
            swatch.style.outlineColor = border;
          }
          e.append(r.text);
          return e;
        }),
      );
      const fx = x > width / 2;
      const fy = y > height / 2;
      tip.style.display = '';
      const left = fx ? `${x - 12}px - 100%` : `${x + 12}px`;
      const top = fy ? `${y - 12}px - 100%` : `${y + 12}px`;
      tip.style.transform = `translate(clamp(0px, ${left}, ${width}px - 100%), clamp(0px, ${top}, ${height}px - 100%))`;
    };
    const place = (quiet = false) => {
      const lose = quiet ? conceal : hide;
      const pinned = quiet && last && chart.marks().includes(last.mark) ? last : null;
      last = null;
      const { width, height } = chart.size();
      const key = chart.keyed?.();
      let px: number;
      let py: number | undefined;
      if (key) {
        if (held) [held, at] = [false, null];
        fromApp = true;
        ({ px, py } = key);
      } else if (at) {
        fromApp = false;
        const [x, y, left, top] = at;
        const box = held ? root.getBoundingClientRect() : { left, top };
        ({ px, py } = position(chart, x + box.left - left, y + box.top - top));
      } else {
        const p = inside ? null : chart.pointer();
        if (!p) {
          if (fromApp) {
            fromApp = false;
            lose();
          }
          return;
        }
        fromApp = true;
        ({ x: px, y: py } = p);
      }
      if (chart.drag.active || chart.drag.child) return lose();
      if (t.mode === 'nearest') {
        if (py === undefined) return lose();
        const hit = key ? key.hit : (pinned ?? chart.hit(px, py, NEAREST_PX));
        if (!hit) return lose();
        last = hit;
        // An error bar ignores a focused row, so the bar or dot under its stem is focused in its place.
        const lit = (hit.mark.type === 'errorBars' && chart.hit(px, py, 0, 'errorBars')) || hit;
        if (!quiet)
          chart.focus(
            lit.mark.group ?? null,
            lit.row === undefined ? undefined : { mark: lit.mark, row: lit.row },
          );
        const { text, color } = nearest(chart, t, hit);
        show(chart.xPx(hit.x), chart.yPx(hit.y, chart.yAxis(hit.mark)), [{ text, color }]);
        return;
      }
      const m = chart.margin();
      const off = py !== undefined && (py < m.top || py > height - m.bottom);
      if (!key && (px < m.left || px > width - m.right || off)) return lose();
      const under = chart.xValue(px);
      const v = key ? xsOf(key.mark)[key.row]! : (t.snap?.(under) ?? under);
      const samples = new Map<Mark, number | Sample | undefined>();
      const { title, rows: lines } = atX(chart, t, v, samples, key ?? undefined);
      const rows: Row[] = [
        { text: title },
        ...lines.map(l => ({ text: `${l.label}: ${l.value}`, color: l.color })),
      ];
      // A line within reach of the pointer is focused before the filled mark the pointer is in, and of
      // several filled marks the thinnest there, so each of overlapping areas has a part that picks it.
      let near = FOCUS_PX;
      let line: string | undefined;
      let fill: string | undefined;
      let thin = Infinity;
      for (const [k, s] of samples) {
        const on = chart.yAxis(k);
        if (s === undefined || k.group === undefined || py === undefined) continue;
        if (typeof s === 'number') {
          const gap = Math.abs(chart.yPx(s, on) - py);
          if (gap < near) [near, line] = [gap, k.group];
        } else {
          const a = chart.yPx(s.y1, on);
          const b = chart.yPx(s.y2, on);
          const span = Math.abs(a - b);
          if (span && py >= Math.min(a, b) && py <= Math.max(a, b) && span <= thin)
            [thin, fill] = [span, k.group];
        }
      }
      // A mark that answers the pointer where it is, such as a bar, is focused where neither applies.
      const group = key
        ? (key.mark.group ?? null)
        : (line ??
          fill ??
          (py === undefined ? undefined : chart.hit(px, py, 0, 'errorBars')?.mark.group) ??
          null);
      cross.style.display = '';
      cross.style.left = `${px}px`;
      cross.style.top = `${m.top}px`;
      cross.style.height = `${height - m.top - m.bottom}px`;
      show(px, m.top, rows);
      if (!quiet) chart.focus(group);
    };
    const move = (e: PointerEvent) => {
      inside = true;
      aside = !owns(chart, e.target);
      if (held) {
        if (!aside) place();
        return;
      }
      if (chart.drag.active || chart.drag.child) {
        at = null;
        return hide();
      }
      // Over another feature's layer, such as a legend, the focus is that feature's to set.
      if (aside) {
        at = null;
        fromApp = false;
        return conceal();
      }
      const { left, top } = root.getBoundingClientRect();
      at = [e.clientX, e.clientY, left, top];
      place();
    };
    const release = (e: PointerEvent) => {
      if (released(chart, e)) move(e);
    };
    const leave = () => {
      at = null;
      held = false;
      inside = false;
      hide();
    };
    const out = () => {
      leave();
      place();
    };
    // A lifted finger leaves the chart, and a tip it tapped open is meant to stay until a tap elsewhere.
    const lift = (e: PointerEvent) => {
      inside = aside = false;
      if (held) return;
      if (e.pointerType !== 'touch') return out();
      held = !!at && tip.style.display !== 'none';
      if (held) return;
      at = null;
      place();
    };
    // Capturing, so a control that stops the tap still dismisses, and a tap on the chart sets its own state after.
    const away = () => {
      if (at) out();
    };
    const pin = (e: MouseEvent) => {
      if (e.target !== root || strayed(chart, e) || chart.drag.active) return;
      held = !!at && tip.style.display !== 'none';
    };
    const letGo = () => {
      if (!held) return;
      held = false;
      at = null;
      if (aside) conceal();
      else hide();
    };
    const escape = (e: KeyboardEvent) => {
      if (held && e.key === 'Escape') {
        letGo();
        place();
      }
    };
    root.addEventListener('pointerdown', move);
    // Capturing, so a child that stops its own events still moves the tip and brings it back.
    root.addEventListener('pointermove', move, true);
    root.addEventListener('pointerup', release, true);
    root.addEventListener('pointerleave', lift);
    root.addEventListener('pointercancel', out);
    root.addEventListener('click', pin);
    doc.addEventListener('pointerdown', away, true);
    doc.addEventListener('keydown', escape);
    return {
      update() {
        restyle();
        place(!chart.keyed && held && aside);
      },
      // What a tap or a click pinned is let go: the chart under it is redrawn.
      letGo,
      destroy() {
        root.removeEventListener('pointerdown', move);
        root.removeEventListener('pointermove', move, true);
        root.removeEventListener('pointerup', release, true);
        root.removeEventListener('pointerleave', lift);
        root.removeEventListener('pointercancel', out);
        root.removeEventListener('click', pin);
        doc.removeEventListener('pointerdown', away, true);
        doc.removeEventListener('keydown', escape);
        cross.remove();
        tip.remove();
      },
    };
  };
}
