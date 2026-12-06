import { onTestFinished } from 'vitest';

import { captures } from '../src/chart.js';
import type { Internals } from '../src/types.js';

export function host() {
  return document.body.appendChild(document.createElement('div'));
}

/** A host in 12px system-ui, the font textWidth() measures in. */
export function uiHost() {
  const el = host();
  el.style.fontFamily = 'system-ui,sans-serif';
  return el;
}

/** A same-origin iframe with a host in it; the library stays loaded in this window. */
export async function other() {
  const iframe = document.createElement('iframe');
  iframe.style.cssText = 'display:block;width:200px;height:150px;border:0';
  iframe.srcdoc = '<!doctype html><body style="margin:0">';
  const loaded = new Promise(r => (iframe.onload = r));
  document.body.append(iframe);
  onTestFinished(() => iframe.remove());
  await loaded;
  const view = iframe.contentWindow as Window & typeof globalThis;
  const doc = iframe.contentDocument!;
  const el = doc.body.appendChild(doc.createElement('div'));
  el.style.cssText = 'width:100%;height:100px';
  return { iframe, view, doc, el };
}

/** RGBA of the CSS pixel (x, y) of the nth canvas. A WebGL canvas must be read in the task that drew it. */
export function pixel(el: HTMLElement, x: number, y: number, nth = 0) {
  const source = el.querySelectorAll('canvas')[nth]!;
  const copy = document.createElement('canvas').getContext('2d')!;
  copy.drawImage(source, x * devicePixelRatio, y * devicePixelRatio, 1, 1, 0, 0, 1, 1);
  return [...copy.getImageData(0, 0, 1, 1).data];
}

export function hover(el: HTMLElement, x: number, y: number) {
  const root = el.firstElementChild as HTMLElement;
  const box = root.getBoundingClientRect();
  root.dispatchEvent(
    new PointerEvent('pointermove', { pointerType: 'mouse', clientX: box.left + x, clientY: box.top + y }),
  );
  return root;
}

/** What a finger lifted from target sends: the leave reaches every element it was over. */
export function touch(target: Element, clientX = 0, clientY = 0, pointerType = 'touch') {
  const init = { bubbles: true, composed: true, pointerType, clientX, clientY };
  target.dispatchEvent(new PointerEvent('pointerdown', init));
  target.dispatchEvent(new PointerEvent('pointerup', init));
  for (let e: Element | null = target; e; e = e.parentElement) {
    e.dispatchEvent(new PointerEvent('pointerleave', { ...init, bubbles: false }));
  }
}

/** Event fields for the CSS pixel (x, y) of the chart in el. */
export function at(el: HTMLElement, x: number, y: number) {
  const box = el.firstElementChild!.getBoundingClientRect();
  return { bubbles: true, composed: true, cancelable: true, clientX: box.left + x, clientY: box.top + y };
}

export function wheel(el: HTMLElement, x: number, y: number, deltaY: number, init: WheelEventInit = {}) {
  const e = new WheelEvent('wheel', { ...at(el, x, y), deltaY, ...init });
  el.firstElementChild!.dispatchEvent(e);
  return e;
}

export function press(el: HTMLElement, type: string, x: number, y: number, init: PointerEventInit = {}) {
  el.firstElementChild!.dispatchEvent(
    new PointerEvent(type, { ...at(el, x, y), pointerType: 'mouse', pointerId: 1, ...init }),
  );
}

/** A release, and the click a browser sends after it to what is under the pointer. */
export function release(el: HTMLElement, x: number, y: number, init: PointerEventInit = {}) {
  press(el, 'pointerup', x, y, init);
  clickUnder(el, x, y, init);
}

export function clickUnder(el: HTMLElement, x: number, y: number, init: MouseEventInit = {}) {
  const e = at(el, x, y);
  const under = document.elementFromPoint(e.clientX, e.clientY) ?? el.firstElementChild!;
  under.dispatchEvent(new MouseEvent('click', { ...e, ...init }));
}

export function drag(el: HTMLElement, [x0, y0]: number[], [x1, y1]: number[], init: PointerEventInit = {}) {
  press(el, 'pointerdown', x0!, y0!, init);
  press(el, 'pointermove', (x0! + x1!) / 2, (y0! + y1!) / 2, init);
  press(el, 'pointermove', x1!, y1!, init);
  release(el, x1!, y1!, init);
}

export function click(el: HTMLElement, x: number, y: number) {
  press(el, 'pointerdown', x, y);
  release(el, x, y);
}

export function doubleClick(el: HTMLElement, x: number, y: number) {
  click(el, x, y);
  click(el, x, y);
  el.firstElementChild!.dispatchEvent(new MouseEvent('dblclick', { ...at(el, x, y), detail: 2 }));
}

/** Two fingers landing at a0 and b0, moving to a1 and b1, and lifting. */
export function pinch(el: HTMLElement, a0: number[], b0: number[], a1: number[], b1: number[]) {
  const finger = (pointerId: number) => ({ pointerType: 'touch', pointerId });
  press(el, 'pointerdown', a0[0]!, a0[1]!, finger(1));
  press(el, 'pointerdown', b0[0]!, b0[1]!, finger(2));
  press(el, 'pointermove', a1[0]!, a1[1]!, finger(1));
  press(el, 'pointermove', b1[0]!, b1[1]!, finger(2));
  press(el, 'pointerup', a1[0]!, a1[1]!, finger(1));
  press(el, 'pointerup', b1[0]!, b1[1]!, finger(2));
}

export function tap(el: HTMLElement, x: number, y: number) {
  const { clientX, clientY } = at(el, x, y);
  touch(el.firstElementChild!, clientX, clientY);
  clickUnder(el, x, y);
}

export const entriesOf = (el: HTMLElement) => [...el.querySelectorAll('span')].filter(s => s.children.length);
export const middleOf = (e: Element) => {
  const spot = e.getBoundingClientRect();
  return {
    bubbles: true,
    composed: true,
    pointerType: 'mouse',
    clientX: spot.left + spot.width / 2,
    clientY: spot.top + spot.height / 2,
  };
};

/** A PNG decoded, with the RGBA of a pixel and of every pixel. */
export async function decode(blob: Blob) {
  const bitmap = await createImageBitmap(blob);
  const ctx = Object.assign(document.createElement('canvas'), {
    width: bitmap.width,
    height: bitmap.height,
  }).getContext('2d')!;
  ctx.drawImage(bitmap, 0, 0);
  const all = ctx.getImageData(0, 0, bitmap.width, bitmap.height).data;
  return {
    width: bitmap.width,
    height: bitmap.height,
    all,
    at: (x: number, y: number) => [...ctx.getImageData(Math.floor(x), Math.floor(y), 1, 1).data],
  };
}

/** Each leader line's segments, in the order drawn: a run of turned divs ends at its label's div. */
export const leaderRuns = (el: HTMLElement) => {
  const runs: HTMLElement[][] = [];
  let run: HTMLElement[] = [];
  for (const d of el.querySelectorAll('div'))
    if (d.style.transform.startsWith('rotate')) run.push(d);
    else if (run.length) {
      runs.push(run);
      run = [];
    }
  return runs;
};
export const nextFrame = () => new Promise(requestAnimationFrame);

export const twoFrames = async () => {
  for (let i = 0; i < 2; i++) await nextFrame();
};

export const callsWith = (spy: { mock: { calls: unknown[][] } }, x: unknown) =>
  spy.mock.calls.filter(c => c[0] === x).length;

/** A wrapper's Mount that records its calls, the host's height when created, and marks the host with one element. */
export function fake<P>() {
  const calls = {
    create: [] as { el: HTMLElement; props: P; height: number }[],
    update: [] as Partial<P>[],
    destroy: 0,
  };
  const mount = (el: HTMLElement, props: P) => {
    calls.create.push({ el, props, height: el.clientHeight });
    const mark = el.appendChild(document.createElement('i'));
    mark.dataset.fake = '';
    return {
      overlay: document.createElement('div'),
      update: (partial: Partial<P>) => void calls.update.push(partial),
      refresh() {},
      destroy() {
        calls.destroy++;
        mark.remove();
      },
    };
  };
  return { mount, calls };
}

/** The tooltip's rows, in order; empty when it has none. */
export const tipRowsOf = (el: HTMLElement) =>
  [...([...el.querySelectorAll('div')].find(d => d.style.zIndex === '100')?.children ?? [])] as HTMLElement[];
/** The tooltip's row that reads text. */
export const tipRow = (el: HTMLElement, text: string) => tipRowsOf(el).find(r => r.textContent === text);
/** The swatch of the series' colour before a tooltip row's text, if it has one. */
export const swatchOf = (row: Element | undefined) =>
  row?.querySelector<HTMLElement>(':scope > span') ?? undefined;

export const tipOf = (el: HTMLElement) => {
  const tip = [...el.querySelectorAll('div')].find(d => d.style.zIndex === '100')!;
  return () => tip.style.display !== 'none';
};

/** A fake whose update throws for every partial that sets label to 'B'. */
export function failingOnB<P extends { label?: string }>() {
  const { mount: inner, calls } = fake<P>();
  const chart = (el: HTMLElement, props: P) => {
    const c = inner(el, props);
    return {
      overlay: c.overlay,
      update(partial: Partial<P>) {
        c.update(partial);
        if (partial.label === 'B') throw new Error('B');
      },
      refresh: () => c.refresh(),
      destroy: () => c.destroy(),
    };
  };
  return { chart, calls };
}

/** A host maker under an element that sets --swiftplot-text, -surface and -border. */
export const varied = () => {
  const outer = document.body.appendChild(document.createElement('div'));
  outer.style.cssText =
    '--swiftplot-text: #102030; --swiftplot-surface: #fedcba; --swiftplot-border: #abcdef';
  onTestFinished(() => outer.remove());
  return () => outer.appendChild(document.createElement('div'));
};
export const texts = (el: HTMLElement) => [...el.querySelectorAll('div')].map(d => d.style.color);
export const themeIn = (el: HTMLElement) =>
  ([...el.querySelectorAll('div')].map(d => captures.get(d)).find(Boolean)!() as Internals).theme();
