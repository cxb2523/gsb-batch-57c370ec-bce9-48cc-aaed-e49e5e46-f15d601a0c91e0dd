import type { Feature, Mark } from '../types.js';
import { lineOf, nearest, readable, reading, sampleOf, xsOf } from './describe.js';
import { grouping, type Grouped, type TooltipOptions } from './tooltip.js';
import { unprinted } from './unprinted.js';

const PAGE = 100;

/**
 * A button, hidden until it has focus, that shows the chart's values as a table over the plot: a row per x
 * in the window shown, or in mode 'nearest' a row per row drawn, 100 rows a page.
 */
export function table(
  text: TooltipOptions,
  options: {
    /** The button's text. @default 'View data' */
    label?: string;
    /** The header of the x column in mode 'x', such as the x axis's label. */
    x?: string;
  } = {},
): Feature {
  const t = grouping(text);
  const { x } = options;
  return tabled(t.mode === 'x' && x !== undefined ? { ...t, xLabel: () => x } : t, options.label);
}

export function tabled(t: Grouped, label = 'View data'): Feature {
  return chart => {
    const { doc } = chart;
    const button = chart.layer(
      'button',
      'left:4px;top:4px;z-index:102;pointer-events:auto;font:inherit;border:1px solid',
    );
    const panel = chart.layer(
      'div',
      'inset:0;z-index:101;overflow:auto;pointer-events:auto;box-sizing:border-box;padding:32px 8px 8px',
    );
    unprinted.add(button).add(panel);
    const nav = doc.createElement('div');
    const [back, status, next] = [
      doc.createElement('button'),
      doc.createElement('span'),
      doc.createElement('button'),
    ];
    let shown = doc.createElement('table');
    nav.style.cssText = 'gap:8px;align-items:center;margin-top:8px';
    back.textContent = 'Previous';
    next.textContent = 'Next';
    for (const b of [button, back, next]) b.type = 'button';
    back.style.font = next.style.font = 'inherit';
    nav.append(back, status, next);
    panel.append(shown, nav);
    panel.hidden = true;
    button.textContent = label;
    button.setAttribute('aria-expanded', 'false');

    // Mode 'x': each row's x, and per mark the index of its reading there or -1. Mode 'nearest': pairs of mark and
    // row, and the pairs each table row shows.
    let rows: { marks: Mark[]; xs: number[]; at: number[]; n: number; groups?: number[][] } | null = null;
    const series = (k: Mark) => k.group ?? k.label ?? '';
    let page = 0;
    let focused = false;

    const collect = () => {
      const marks = chart
        .marks()
        .filter(k => (t.mode === 'x' ? k.sampleAtX && k.label !== undefined && readable(k) : k.points));
      const xs: number[] = [];
      const at: number[] = [];
      if (t.mode === 'nearest') {
        // Rows of one key share a table row, the n-th row of a series at that key joining the n-th table row there.
        const groups: { key: number; rs: number[] }[] = [];
        const open = new Map<number, { gs: number[]; seen: Map<string, number> }>();
        marks.forEach((k, j) => {
          for (let i = 0; i < k.points; i++) {
            const placed = chart.row(k, i);
            if (!placed) continue;
            const r = at.push(j, i) / 2 - 1;
            const key = t.key?.(placed.x, placed.row);
            if (key === undefined) {
              groups.push({ key: 0, rs: [r] });
              continue;
            }
            let o = open.get(key);
            if (!o) open.set(key, (o = { gs: [], seen: new Map() }));
            const id = series(k);
            const c = o.seen.get(id) ?? 0;
            o.seen.set(id, c + 1);
            if (c < o.gs.length) groups[o.gs[c]!]!.rs.push(r);
            else o.gs.push(groups.push({ key, rs: [r] }) - 1);
          }
        });
        return {
          marks,
          xs,
          at,
          n: groups.length,
          groups: groups.sort((a, b) => a.key - b.key).map(g => g.rs),
        };
      }
      const [a, b] = chart.view().x;
      const [lo, hi] = a < b ? [a, b] : [b, a];
      const cols = marks.map(xsOf);
      const runs = cols.map((c, j) => {
        const run: number[] = [];
        for (let i = 0; i < c.length; i++)
          if (
            c[i]! >= lo &&
            c[i]! <= hi &&
            Number.isFinite(reading(chart, marks[j]!, sampleOf(marks[j]!, i)))
          )
            run.push(i);
        return run.sort((i, j) => c[i]! - c[j]! || i - j);
      });
      // A row per distinct x; an x a series reads k times gives k rows, its k-th reading on the k-th.
      let pos = runs.map(() => 0);
      for (;;) {
        let x = Infinity;
        runs.forEach((run, j) => {
          const i = run[pos[j]!];
          if (i !== undefined) x = Math.min(x, cols[j]![i]!);
        });
        if (x === Infinity) break;
        const ends = runs.map((run, j) => {
          let e = pos[j]!;
          while (e < run.length && cols[j]![run[e]!] === x) e++;
          return e;
        });
        const most = Math.max(...ends.map((e, j) => e - pos[j]!));
        for (let r = 0; r < most; r++) {
          xs.push(x);
          runs.forEach((run, j) => at.push(pos[j]! + r < ends[j]! ? run[pos[j]! + r]! : -1));
        }
        pos = ends;
      }
      return { marks, xs, at, n: xs.length };
    };

    const lines = (from: number, to: number): [string[], string[][]] => {
      const { marks, xs, at } = rows!;
      const body: string[][] = [];
      if (t.mode === 'x') {
        for (let r = from; r < to; r++) {
          const paired = (id: string) => {
            const j = marks.findIndex(k => series(k) === id);
            return j < 0 ? undefined : at[r * marks.length + j];
          };
          body.push([
            t.title(chart.real('x', xs[r]!)),
            ...marks.map((k, j) => {
              const i = at[r * marks.length + j]!;
              return i < 0 ? '' : lineOf(chart, t, k, sampleOf(k, i), i, paired).value;
            }),
          ]);
        }
        return [[t.xLabel?.() ?? '', ...marks.map(k => k.label!)], body];
      }
      // Columns by header, a header met twice in one row taking a second column and a series' own value (its last
      // cell under its label) one per series where a key merges series into one row; each mark's first row sets them first.
      const keys: string[] = [];
      const heads: string[] = [];
      const place = (r: number, line: string[] = []) => {
        const k = marks[at[2 * r]!]!;
        const seen = new Map<string, number>();
        const placed = chart.row(k, at[2 * r + 1]!);
        const cells = placed ? nearest(chart, t, { ...placed, mark: k }).cells() : [];
        const own = cells.findLastIndex(c => c.header === k.label);
        const keyed = !!placed && t.key?.(placed.x, placed.row) !== undefined;
        for (const [i, c] of cells.entries()) {
          const n = seen.get(c.header) ?? 0;
          seen.set(c.header, n + 1);
          const key = `${n}\0${c.header}${i === own && keyed ? `\0${series(k)}` : ''}`;
          let col = keys.indexOf(key);
          if (col < 0) {
            col = keys.push(key) - 1;
            heads.push(c.header);
          }
          line[col] = c.value;
        }
        return line;
      };
      for (let r = 0; r < at.length / 2; r++) if (!r || at[2 * r] !== at[2 * r - 2]) place(r);
      for (let r = from; r < to; r++) {
        const line: string[] = [];
        for (const q of rows!.groups![r]!) place(q, line);
        body.push(line);
      }
      return [heads, body.map(l => keys.map((_, c) => l[c] ?? ''))];
    };

    const render = () => {
      const { n } = rows!;
      const pages = Math.max(1, Math.ceil(n / PAGE));
      page = Math.min(page, pages - 1);
      const from = page * PAGE;
      const to = Math.min(n, from + PAGE);
      const [headers, body] = lines(from, to);
      const made = doc.createElement('table');
      made.style.cssText = 'border-collapse:collapse;font:inherit;color:inherit';
      made.createCaption().textContent = chart.canvas.getAttribute('aria-label') ?? '';
      const cell = (row: HTMLTableRowElement, tag: 'th' | 'td', text: string) => {
        const e = row.appendChild(doc.createElement(tag));
        e.textContent = text;
        e.style.cssText = 'padding:2px 8px;text-align:left;border-bottom:1px solid';
      };
      const head = made.createTHead().insertRow();
      for (const h of headers) cell(head, 'th', h);
      const tbody = made.createTBody();
      for (const line of body) {
        const row = tbody.insertRow();
        for (const v of line) cell(row, 'td', v);
      }
      shown.replaceWith(made);
      shown = made;
      nav.hidden = pages < 2;
      nav.style.display = nav.hidden ? 'none' : 'flex';
      status.textContent = n ? `Rows ${from + 1}–${to} of ${n}` : '';
      const [onBack, onNext] = [back.matches(':focus'), next.matches(':focus')];
      back.disabled = page === 0;
      next.disabled = page === pages - 1;
      if (onNext && next.disabled) back.focus();
      if (onBack && back.disabled) next.focus();
      restyle();
    };

    const restyle = () => {
      const { text, surface, border } = chart.theme();
      button.style.clipPath = focused || rows ? '' : 'inset(50%)';
      for (const e of [button, panel])
        Object.assign(e.style, { color: text, background: surface, borderColor: border });
      for (const e of shown.querySelectorAll<HTMLElement>('th, td')) e.style.borderColor = border;
    };

    const open = (on: boolean) => {
      rows = on ? collect() : null;
      page = 0;
      panel.hidden = !on;
      button.setAttribute('aria-expanded', String(on));
      if (on) return render();
      const empty = doc.createElement('table');
      shown.replaceWith(empty);
      shown = empty;
      restyle();
    };
    const turn = (by: number) => () => {
      page += by;
      render();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !rows) return;
      e.preventDefault();
      open(false);
      button.focus();
    };
    const focus = (on: boolean) => () => {
      focused = on;
      restyle();
    };
    button.addEventListener('click', () => open(!rows));
    button.addEventListener('focus', focus(true));
    button.addEventListener('blur', focus(false));
    back.addEventListener('click', turn(-1));
    next.addEventListener('click', turn(1));
    button.addEventListener('keydown', escape);
    panel.addEventListener('keydown', escape);
    restyle();
    return {
      update() {
        if (!rows) return restyle();
        rows = collect();
        render();
      },
      destroy() {
        button.remove();
        panel.remove();
      },
    };
  };
}
