import { afterEach, expect, onTestFinished, test, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { barChart, fallback, lineChart, pieChart, sankeyChart, scatterChart } from '../src/charts/index.js';
import { define, type Kind, type Spec } from '../src/element/index.js';
import { toBlob, whenSettled } from '../src/index.js';
import { captures } from '../src/chart.js';
import { light } from '../src/theme.js';
import type { Internals } from '../src/types.js';
import { at, decode, entriesOf, middleOf, other, tipOf, wheel } from './helpers.js';
import { groupOf, keys, said } from './keyboard.js';
import fixtures from './schema-fixtures.json';

const SIZE = 'display:block;width:400px;height:300px';
const rows = [
  { x: 0, a: 1, b: 2 },
  { x: 1, a: 3, b: 1 },
  { x: 2, a: 2, b: 3 },
  { x: 3, a: 4, b: 2 },
];
const base = { data: rows, x: 'x', y: ['a', 'b'], animate: false };
const line = (props: Record<string, unknown> = {}): Spec => ({ chart: 'line', props: { ...base, ...props } });

const made: HTMLElement[] = [];
afterEach(() => {
  for (const el of made.splice(0)) el.remove();
  vi.restoreAllMocks();
});

function element(attach = true) {
  const el = document.createElement('swift-plot');
  el.style.cssText = SIZE;
  made.push(el);
  if (attach) document.body.append(el);
  return el;
}
const inner = (el: HTMLElement) => el.shadowRoot!.querySelector('div')!;
const canvasOf = (el: HTMLElement) => el.shadowRoot!.querySelector('canvas');
const drawn = (el: HTMLElement) => canvasOf(el)!.toDataURL();
const errorsOf = (el: HTMLElement) => {
  const messages: string[] = [];
  el.addEventListener('swift-plot-error', e => messages.push((e as ErrorEvent).message));
  return messages;
};

/** What the chart function draws for these props, at the element's size. */
function reference(chart: typeof lineChart, props: Record<string, unknown>) {
  const div = document.body.appendChild(document.createElement('div'));
  div.style.cssText = 'width:400px;height:300px';
  const c = chart(div, props as never);
  const url = div.querySelector('canvas')!.toDataURL();
  c.destroy();
  div.remove();
  return url;
}

test('set before define, the property wins over the attribute in either order and is picked up, drawn once with no error', () => {
  expect(customElements.get('swift-plot')).toBeUndefined();
  const [first, second, alone] = [element(), element(), element(false)];
  const errors = [first, second, alone].flatMap(errorsOf);
  const updates: ReturnType<typeof vi.fn>[] = [];
  const counted: Kind = (el, props) => {
    const c = lineChart(el, props);
    updates.push(vi.spyOn(c, 'update'));
    return c;
  };
  const [shown, other] = [line({ colors: ['#ff0000', '#0000ff'] }), line({ colors: ['#00aa00', '#aa00aa'] })];
  (first as { spec?: Spec }).spec = shown;
  first.setAttribute('spec', JSON.stringify(other));
  second.setAttribute('spec', JSON.stringify(other));
  (second as { spec?: Spec }).spec = shown;
  (alone as { spec?: Spec }).spec = shown;
  define({ line: counted });
  document.body.append(alone);
  expect(errors).toEqual([]);
  expect(updates).toHaveLength(3);
  for (const update of updates) expect(update).not.toHaveBeenCalled();
  const want = reference(lineChart, shown.props);
  for (const el of [first, second, alone]) {
    expect(el.spec).toBe(shown);
    expect(drawn(el)).toBe(want);
  }
});

test('set before define, an attribute set after define in the same task wins over the property', async () => {
  const { view, doc } = await other();
  const url = (p: string) => JSON.stringify(new URL(p, import.meta.url).href);
  const [mod, charts] = (await Promise.all([
    view.eval(`import(${url('../src/element/index.ts')})`),
    view.eval(`import(${url('../src/charts/index.ts')})`),
  ])) as [typeof import('../src/element/index.js'), typeof import('../src/charts/index.js')];
  const el = doc.body.appendChild(doc.createElement('swift-plot'));
  el.style.cssText = SIZE;
  const [red, green] = [line({ colors: ['#ff0000', '#0000ff'] }), line({ colors: ['#00aa00', '#aa00aa'] })];
  (el as { spec?: Spec }).spec = red;
  mod.define({ line: charts.lineChart });
  el.setAttribute('spec', JSON.stringify(green));
  expect(el.spec).toEqual(green);
});

test('a spec given as a property or as a JSON attribute draws what the chart function draws', () => {
  const el = element();
  el.spec = line();
  expect(drawn(el)).toBe(reference(lineChart, line().props));
  const other = element();
  other.setAttribute('spec', JSON.stringify(line({ colors: ['#ff0000', '#0000ff'] })));
  expect(drawn(other)).toBe(reference(lineChart, line({ colors: ['#ff0000', '#0000ff'] }).props));
});

test('the chart in the element takes the family of the page and --swiftplot-font-size through the shadow root', () => {
  const el = element();
  el.style.fontFamily = 'monospace';
  el.style.setProperty('--swiftplot-font-size', '14px');
  el.spec = line();
  const root = inner(el).firstElementChild!;
  const own = [...root.querySelectorAll('*')].filter(e =>
    [...e.childNodes].some(n => n.nodeType === Node.TEXT_NODE),
  );
  expect(own).not.toEqual([]);
  for (const e of own) expect(getComputedStyle(e).fontFamily).toBe('monospace');
  expect(getComputedStyle(root).fontSize).toBe('14px');
});

test('grid: false and a hidden axis in a spec draw what the chart function draws with them', () => {
  const el = element();
  for (const props of [{ grid: false }, { xAxis: false, yAxis: false }]) {
    el.spec = line(props);
    expect(drawn(el)).toBe(reference(lineChart, line(props).props));
    expect(drawn(el)).not.toBe(reference(lineChart, line().props));
  }
  expect(inner(el).textContent).not.toMatch(/\d/);
  el.spec = line();
  expect(inner(el).textContent).toMatch(/\d/);
});

test("grid: 'x', 'y' and 'both' in a JSON spec draw what the chart function draws with them", () => {
  const el = element();
  const urls = new Set<string>();
  for (const grid of ['x', 'y', 'both'] as const) {
    el.setAttribute('spec', JSON.stringify(line({ grid })));
    expect(drawn(el)).toBe(reference(lineChart, line({ grid }).props));
    urls.add(drawn(el));
  }
  expect(urls.size).toBe(3);
  const plain = reference(lineChart, line().props);
  expect([...urls].map(u => u === plain)).toEqual([false, true, false]);
});

test("an axis label of false in a spec hides the title a series' label gives, as the chart function does", () => {
  const el = element();
  const titled = line({ y: { field: 'a', label: 'Apples' } });
  el.setAttribute('spec', JSON.stringify(titled));
  expect(inner(el).textContent).toContain('Apples');
  const off = line({ y: { field: 'a', label: 'Apples' }, yAxis: { label: false } });
  el.setAttribute('spec', JSON.stringify(off));
  expect(inner(el).textContent).not.toContain('Apples');
  expect(canvasOf(el)!.getAttribute('aria-label')).toBe('Apples by x: Apples');
  expect(drawn(el)).toBe(reference(lineChart, off.props));
});

test('colors, dashes and shapes by id in a JSON spec draw what the chart function draws with them', () => {
  const el = element();
  const props = { colors: { b: '#ff0000' }, dash: [4, 2], dashes: { b: [0, 6] }, dashFrom: 1 };
  el.setAttribute('spec', JSON.stringify(line(props)));
  expect(drawn(el)).toBe(reference(lineChart, line(props).props));
  expect(drawn(el)).not.toBe(reference(lineChart, line().props));
  define({ scatter: scatterChart });
  const dots = {
    chart: 'scatter',
    props: { data: rows, x: 'x', y: 'a', animate: false, shapes: { a: 'star' } },
  };
  el.setAttribute('spec', JSON.stringify(dots));
  expect(drawn(el)).toBe(reference(scatterChart as never, dots.props));
  expect(drawn(el)).not.toBe(reference(scatterChart as never, { ...dots.props, shapes: undefined }));
});

test('a colour per bar in a JSON spec draws what barChart draws with it', () => {
  const el = element();
  define({ bar: barChart });
  const categories = rows.map((r, i) => ({ ...r, c: `c${i}` }));
  const props = {
    data: categories.map((r, i) => ({ ...r, ink: i % 2 ? '#ff0000' : '#0000ff' })),
    x: 'c',
    y: 'a',
  };
  el.setAttribute(
    'spec',
    JSON.stringify({ chart: 'bar', props: { ...props, color: 'ink', animate: false } }),
  );
  expect(drawn(el)).toBe(reference(barChart as never, { ...props, color: 'ink', animate: false }));
  expect(drawn(el)).not.toBe(
    reference(barChart as never, { data: categories, x: 'c', y: 'a', animate: false }),
  );
});

test('format as Intl options in a JSON spec draws a currency axis, as the chart function does', () => {
  const el = element();
  const props = { yAxis: { format: { style: 'currency', currency: 'EUR' } } };
  el.setAttribute('spec', JSON.stringify(line(props)));
  expect(inner(el).textContent).toContain('€3.00');
  expect(drawn(el)).toBe(reference(lineChart, line(props).props));
  expect(drawn(el)).not.toBe(reference(lineChart, line().props));
});

test('an x axis rotate in a spec turns the tick labels, as the chart function does', () => {
  const el = element();
  el.setAttribute('spec', JSON.stringify(line({ xAxis: { rotate: -45 } })));
  const turned = () =>
    [...inner(el).querySelectorAll('div')].filter(d =>
      d.style.transform.includes('rotate(-45deg) translate'),
    );
  expect(turned().length).toBeGreaterThan(1);
  el.spec = line();
  expect(turned()).toEqual([]);
});

test('once defined, the later of the property and the attribute wins, in both orders', () => {
  const [red, green] = [line({ colors: ['#ff0000', '#0000ff'] }), line({ colors: ['#00aa00', '#aa00aa'] })];
  const el = element();
  el.spec = red;
  el.setAttribute('spec', JSON.stringify(green));
  expect(drawn(el)).toBe(reference(lineChart, green.props));
  el.spec = red;
  expect(drawn(el)).toBe(reference(lineChart, red.props));
  el.setAttribute('spec', JSON.stringify(green));
  expect(el.spec).toEqual(green);
});

test('a spec of the same kind with other colours or other data of as many series keeps the canvas node', () => {
  const el = element();
  el.spec = line();
  const canvas = canvasOf(el);
  for (const next of [
    line({ colors: ['#ff0000', '#0000ff'] }),
    line({ data: rows.map(r => ({ ...r, a: r.a * 2 })) }),
  ]) {
    el.spec = next;
    expect(canvasOf(el)).toBe(canvas);
    expect(drawn(el)).toBe(reference(lineChart, next.props));
  }
});

test('data going from one series to two turns the legend on and replaces the canvas, as does toggling the legend', () => {
  const el = element();
  el.spec = line({ y: 'a' });
  const one = canvasOf(el);
  el.spec = line();
  expect(canvasOf(el)).not.toBe(one);
  expect(entriesOf(inner(el))).toHaveLength(2);
  const two = canvasOf(el);
  el.spec = line({ legend: false });
  expect(canvasOf(el)).not.toBe(two);
  expect(entriesOf(inner(el))).toHaveLength(0);
});

test('a spec that leaves out a prop the last one set returns it to its default', () => {
  const el = element();
  el.spec = line({ colors: ['#ff0000', '#0000ff'], yAxis: { domain: [0, 10] } });
  el.spec = line();
  expect(drawn(el)).toBe(reference(lineChart, base));
});

test('a prop deleted from the same spec object and set again returns to its default', () => {
  const el = element();
  const spec = line({ legend: false });
  el.spec = spec;
  delete spec.props.legend;
  el.spec = spec;
  expect(entriesOf(inner(el))).toHaveLength(2);
  expect(drawn(el)).toBe(reference(lineChart, base));
  spec.props.legend = false;
  el.spec = spec;
  expect(entriesOf(inner(el))).toHaveLength(0);
});

test('a spec object changed to throw and set again keeps the chart it drew, also once the element is put back', () => {
  const el = element();
  const errors = errorsOf(el);
  const spec = line();
  el.spec = spec;
  spec.props.y = 'nowhere';
  el.spec = spec;
  expect(errors).toHaveLength(1);
  expect(el.spec).toBe(spec);
  expect(drawn(el)).toBe(reference(lineChart, base));
  el.remove();
  document.body.append(el);
  expect(errors).toHaveLength(1);
  expect(drawn(el)).toBe(reference(lineChart, base));
});

test('a callback that throws something not an Error fires swift-plot-error with that value', () => {
  for (const thrown of [null, 'boom']) {
    const el = element();
    const events: ErrorEvent[] = [];
    el.addEventListener('swift-plot-error', e => events.push(e as ErrorEvent));
    el.spec = line();
    el.spec = line({
      onLayout() {
        throw thrown;
      },
    });
    expect(events).toHaveLength(1);
    expect(events[0]!.error).toBe(thrown);
    expect(events[0]!.message).toBe(String(thrown));
  }
});

test('after a spec that hid a series and zoomed, one with no hidden and no view shows them all and the whole domain', () => {
  const el = element();
  el.spec = line({ hidden: ['a'], view: { x: [1, 2] } });
  expect(drawn(el)).toBe(reference(lineChart, { ...base, hidden: ['a'], view: { x: [1, 2] } }));
  el.spec = line();
  expect(drawn(el)).toBe(reference(lineChart, base));
});

test('after a spec that set selected and pointer, one without shows no selection and no tooltip and keeps the canvas', () => {
  const el = element();
  el.spec = line({ selected: [{ id: 'a', rows: [1] }], pointer: { x: 1, y: 2 } });
  const shown = tipOf(inner(el));
  expect(shown()).toBe(true);
  const canvas = canvasOf(el);
  el.spec = line();
  expect(shown()).toBe(false);
  expect(canvasOf(el)).toBe(canvas);
  expect(drawn(el)).toBe(reference(lineChart, base));
});

test('focused in a JSON spec draws what the chart function draws with it, one without clears it, and a pie draws', () => {
  define({ pie: pieChart });
  const el = element();
  el.setAttribute('spec', JSON.stringify(line({ focused: 'a' })));
  const focused = drawn(el);
  expect(focused).toBe(reference(lineChart, line({ focused: 'a' }).props));
  expect(focused).not.toBe(reference(lineChart, base));
  const canvas = canvasOf(el);
  el.spec = line();
  expect(canvasOf(el)).toBe(canvas);
  expect(drawn(el)).toBe(reference(lineChart, base));
  const errors = errorsOf(el);
  el.spec = { chart: 'pie', props: { data: [1, 2], animate: false } };
  expect(errors).toEqual([]);
  expect(drawn(el)).toBe(reference(pieChart as never, { data: [1, 2], animate: false }));
});

test('bad JSON, a spec that is not { chart, props } and props the chart throws on keep the last good chart and fire swift-plot-error', () => {
  const el = element();
  const errors = errorsOf(el);
  el.spec = line();
  const [canvas, before] = [canvasOf(el), drawn(el)];
  el.setAttribute('spec', '{ chart: ');
  el.spec = { chart: 'line' } as Spec;
  el.spec = { chart: 1, props: {} } as unknown as Spec;
  el.spec = line({ x: 'nowhere' });
  expect(errors).toHaveLength(4);
  expect(errors[0]).toMatch(/^swift-plot: the spec attribute is not JSON: /);
  expect(errors[1]).toBe('swift-plot: a spec is { chart: string, props: object }');
  expect(errors[2]).toBe(errors[1]);
  expect(errors[3]).toMatch(/nowhere/);
  expect(canvasOf(el)).toBe(canvas);
  expect(drawn(el)).toBe(before);
});

test('props the chart throws on leave the last good spec, which a move in the DOM draws again', () => {
  define({ pie: pieChart });
  const el = element();
  const errors = errorsOf(el);
  const good = line();
  el.spec = good;
  el.spec = line({ x: 'nowhere' });
  expect(el.spec).toBe(good);
  el.spec = { chart: 'pie', props: { data: rows, label: 'nowhere', animate: false } };
  expect(el.spec).toBe(good);
  document.body.append(el);
  expect(errors).toHaveLength(2);
  expect(drawn(el)).toBe(reference(lineChart, base));
});

test('a chart named after an Object.prototype member fires swift-plot-error once per spec and define() returns', () => {
  const names = ['toString', 'constructor', '__proto__', 'valueOf'];
  const els = names.map(chart => {
    const el = element();
    const errors = errorsOf(el);
    el.spec = { chart, props: base };
    return errors;
  });
  define({ unrelated: barChart });
  for (const errors of els) expect(errors).toHaveLength(1);
});

test('a line spec followed by a pie spec that throws leaves the line drawn and still taking updates', () => {
  define({ pie: pieChart });
  const el = element();
  const errors = errorsOf(el);
  el.spec = line();
  el.spec = { chart: 'pie', props: { data: rows, label: 'nowhere', animate: false } };
  expect(errors).toHaveLength(1);
  expect(drawn(el)).toBe(reference(lineChart, base));
  expect(el.shadowRoot!.querySelectorAll('canvas').length).toBeLessThanOrEqual(2);
  const next = line({ colors: ['#ff0000', '#0000ff'] });
  el.spec = next;
  expect(drawn(el)).toBe(reference(lineChart, next.props));
});

test('a pie spec followed by another draws the second, with no view or hidden it has no use for', () => {
  define({ pie: pieChart });
  const el = element();
  const errors = errorsOf(el);
  const slices = [
    { name: 'a', value: 3 },
    { name: 'b', value: 1 },
  ];
  el.spec = { chart: 'pie', props: { data: slices, animate: false } };
  const next = { data: slices, inner: 0.5, animate: false };
  el.spec = { chart: 'pie', props: next };
  expect(errors).toEqual([]);
  expect(drawn(el)).toBe(reference(pieChart as never, next));
});

test('a kind not registered fires swift-plot-error and draws once define() adds it, unless the spec moved on', () => {
  const el = element();
  const errors = errorsOf(el);
  el.spec = { chart: 'later', props: base };
  expect(errors).toEqual([
    'swift-plot: no chart is registered as "later"; add it with define({ later: ... })',
  ]);
  expect(canvasOf(el)).toBeNull();
  define({ later: barChart });
  expect(drawn(el)).toBe(reference(barChart, base));

  const moved = element();
  moved.spec = { chart: 'afterwards', props: base };
  moved.spec = line();
  define({ afterwards: barChart });
  expect(drawn(moved)).toBe(reference(lineChart, base));
});

test('toBlob of the element resolves the PNG of the chart it shows, also after another kind, and rejects with no chart', async () => {
  define({ bar: barChart });
  const el = element();
  el.spec = line();
  const png = async (target: Parameters<typeof toBlob>[0]) =>
    (await decode(await toBlob(target, { scale: 1 }))).all;
  const div = document.body.appendChild(document.createElement('div'));
  div.style.cssText = 'width:400px;height:300px';
  made.push(div);
  const expected = async (chart: typeof lineChart) => {
    const c = chart(div, base as never);
    const all = await png(c);
    c.destroy();
    return all;
  };
  expect(await png(el)).toEqual(await expected(lineChart));
  el.spec = { chart: 'bar', props: base };
  expect(await png(el)).toEqual(await expected(barChart));
  el.remove();
  await expect(toBlob(el)).rejects.toThrow(/^toBlob: no chart is mounted$/);
  await expect(toBlob(element())).rejects.toThrow(/^toBlob: no chart is mounted$/);
});

test('define() again adds kinds, and a name given another function keeps the first and warns once', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  define({ first: lineChart });
  define({ second: barChart });
  define({ first: barChart });
  define({ first: barChart });
  define({ first: pieChart as never });
  expect(warn).toHaveBeenCalledTimes(1);
  const [a, b] = [element(), element()];
  a.spec = { chart: 'first', props: base };
  b.spec = { chart: 'second', props: base };
  expect(drawn(a)).toBe(reference(lineChart, base));
  expect(drawn(b)).toBe(reference(barChart, base));
});

test('a second copy of the element module registers through the class already defined', async () => {
  const defined = customElements.get('swift-plot');
  const path = '../src/element/index.ts?copy';
  const copy = (await import(/* @vite-ignore */ path)) as typeof import('../src/element/index.js');
  expect(copy.define).not.toBe(define);
  copy.define({ copied: barChart });
  expect(customElements.get('swift-plot')).toBe(defined);
  const el = element();
  el.spec = { chart: 'copied', props: base };
  expect(drawn(el)).toBe(reference(barChart, base));
});

test('removing the element destroys its chart, and putting it back draws the current spec', () => {
  const el = element();
  el.spec = line();
  const root = inner(el).firstElementChild!;
  el.remove();
  expect(root.isConnected).toBe(false);
  expect(canvasOf(el)).toBeNull();
  el.spec = line({ colors: ['#ff0000', '#0000ff'] });
  document.body.append(el);
  expect(drawn(el)).toBe(reference(lineChart, line({ colors: ['#ff0000', '#0000ff'] }).props));
});

test('after a legend click and a wheel zoom, twice over, a spec with no hidden and no view shows every series and the whole domain', async () => {
  const el = element();
  const zoomed = line({ zoom: true });
  const whole = reference(lineChart, zoomed.props);
  el.spec = zoomed;
  for (let n = 0; n < 2; n++) {
    const entry = entriesOf(inner(el))[0]!;
    entry.dispatchEvent(new MouseEvent('click', middleOf(entry)));
    expect(drawn(el)).not.toBe(whole);
    el.spec = line({ zoom: true });
    expect(drawn(el)).toBe(whole);
    wheel(inner(el), 200, 150, -300, { ctrlKey: true });
    await new Promise(requestAnimationFrame);
    expect(drawn(el)).not.toBe(whole);
    el.spec = line({ zoom: true });
    expect(drawn(el)).toBe(whole);
  }
});

test('whenSettled of the element waits on the entrance of the chart it shows, and rejects with no chart', async () => {
  const el = element();
  el.spec = line({ animate: true });
  const entering = drawn(el);
  await whenSettled(el);
  const settled = drawn(el);
  expect(settled).not.toBe(entering);
  await new Promise(r => setTimeout(r, 400));
  expect(drawn(el)).toBe(settled);
  el.remove();
  await expect(whenSettled(el)).rejects.toThrow(/^whenSettled: no chart is mounted$/);
  await expect(whenSettled(element())).rejects.toThrow(/^whenSettled: no chart is mounted$/);
});

test('whenSettled of a card waits on a swift-plot under it, inside another shadow root too', async () => {
  const card = document.body.appendChild(document.createElement('div'));
  onTestFinished(() => card.remove());
  const shadow = card.appendChild(document.createElement('div')).attachShadow({ mode: 'open' });
  const el = shadow.appendChild(element());
  el.spec = line({ animate: true });
  const entering = drawn(el);
  await whenSettled(card);
  const settled = drawn(el);
  expect(settled).not.toBe(entering);
  await new Promise(r => setTimeout(r, 400));
  expect(drawn(el)).toBe(settled);
});

test("a chart made by one copy exports through that copy's toBlob and rejects through another's", async () => {
  const el = element();
  el.spec = line();
  const { view } = await other();
  const url = new URL('../src/index.ts', import.meta.url).href;
  const copy = (await view.eval(`import(${JSON.stringify(url)})`)) as typeof import('../src/index.js');
  expect(copy.toBlob).not.toBe(toBlob);
  await expect(toBlob(el)).resolves.toBeInstanceOf(Blob);
  await expect(copy.toBlob(el)).rejects.toThrow(
    'toBlob: this chart is not registered with this copy of swiftplot; check that it is still mounted and that toBlob is imported from the copy that made it',
  );
});

test('swiftplot/element/all registers the sixteen kinds, and each draws its schema fixtures', async () => {
  await import('../src/element/all.js');
  const kinds = new Set(fixtures.valid.map(f => f.chart));
  expect(kinds.size).toBe(16);
  for (const spec of fixtures.valid) {
    const el = element();
    const errors = errorsOf(el);
    el.spec = spec as Spec;
    expect(errors, spec.chart).toEqual([]);
    expect(canvasOf(el), spec.chart).not.toBeNull();
  }
});

const once = (f: () => void) => {
  let done = false;
  return () => {
    if (done) return;
    done = true;
    f();
  };
};

test('a spec whose first onLayout sets a newer spec shows the newer one, on a first draw and on a change of kind', () => {
  define({ bar: barChart });
  const next = line({ colors: ['#ff0000', '#0000ff'] });
  for (const before of [undefined, line()]) {
    const el = element();
    if (before) el.spec = before;
    el.spec = { chart: 'bar', props: { ...base, onLayout: once(() => (el.spec = next)) } };
    expect(el.spec).toBe(next);
    expect(el.shadowRoot!.children).toHaveLength(1);
    expect(drawn(el)).toBe(reference(lineChart, next.props));
  }
});

test('a spec whose first onLayout removes the element leaves no chart, on a first draw and on a change of kind', async () => {
  define({ bar: barChart });
  for (const before of [undefined, line()]) {
    const el = element();
    if (before) el.spec = before;
    el.spec = { chart: 'bar', props: { ...base, onLayout: once(() => el.remove()) } };
    expect(el.shadowRoot!.children).toHaveLength(0);
    await expect(toBlob(el)).rejects.toThrow(/^toBlob: no chart is mounted$/);
  }
});

test('an update whose onLayout sets a newer spec or removes the element is not overwritten by the older one', () => {
  const next = line({ colors: ['#ff0000', '#0000ff'] });
  const el = element();
  el.spec = line();
  el.spec = line({ legend: false, onLayout: once(() => (el.spec = next)) });
  expect(el.spec).toBe(next);
  expect(drawn(el)).toBe(reference(lineChart, next.props));

  const gone = element();
  gone.spec = line();
  gone.spec = line({ legend: false, onLayout: once(() => gone.remove()) });
  expect(gone.shadowRoot!.children).toHaveLength(0);
});

test('a spec that throws while the element is out of the DOM leaves the last good chart, drawn again when it is put back', async () => {
  const el = element();
  const errors = errorsOf(el);
  const good = line();
  el.spec = good;
  el.remove();
  el.spec = line({ x: 'nowhere' });
  document.body.append(el);
  expect(errors).toHaveLength(1);
  expect(el.spec).toBe(good);
  expect(drawn(el)).toBe(reference(lineChart, base));
  await expect(toBlob(el)).resolves.toBeInstanceOf(Blob);
});

test('a spec whose first onLayout sets one that throws keeps its chart, on a first draw and on a change of kind', () => {
  define({ bar: barChart });
  for (const before of [undefined, line()]) {
    const el = element();
    const errors = errorsOf(el);
    if (before) el.spec = before;
    const spec = {
      chart: 'bar',
      props: { ...base, onLayout: once(() => (el.spec = line({ x: 'nowhere' }))) },
    };
    el.spec = spec;
    expect(errors).toHaveLength(1);
    expect(el.spec).toBe(spec);
    expect(el.shadowRoot!.children).toHaveLength(1);
    expect(drawn(el)).toBe(reference(barChart, base));
  }
});

test('an update whose onLayout sets a spec that throws keeps the update and reports it as the spec', () => {
  const el = element();
  const errors = errorsOf(el);
  el.spec = line();
  const next = line({ legend: false, onLayout: once(() => (el.spec = line({ x: 'nowhere' }))) });
  el.spec = next;
  expect(errors).toHaveLength(1);
  expect(el.spec).toBe(next);
  expect(drawn(el)).toBe(reference(lineChart, { ...base, legend: false }));
});

test('an onLayout that sets a spec which draws, then one that throws, leaves the drawn one as the spec', () => {
  const el = element();
  const errors = errorsOf(el);
  el.spec = line();
  const shown = line({ colors: ['#ff0000', '#0000ff'] });
  el.spec = line({
    legend: false,
    onLayout: once(() => {
      el.spec = shown;
      el.spec = line({ x: 'nowhere' });
    }),
  });
  expect(errors).toHaveLength(1);
  expect(el.spec).toBe(shown);
  expect(drawn(el)).toBe(reference(lineChart, shown.props));
});

test('an onLayout of the app that throws after an update keeps the update as the spec', () => {
  const el = element();
  const errors = errorsOf(el);
  el.spec = line();
  const next = line({
    legend: false,
    onLayout: once(() => {
      throw new Error('app');
    }),
  });
  el.spec = next;
  expect(errors).toEqual(['app']);
  expect(el.spec).toBe(next);
  expect(drawn(el)).toBe(reference(lineChart, { ...base, legend: false }));
});

const FILL = '[data-swiftplot-fallback=fill] { height: 100% }';
const styled = (css: string) => {
  const style = document.head.appendChild(document.createElement('style'));
  style.textContent = css;
  onTestFinished(() => style.remove());
};
const parentOf = (height?: number) => {
  const parent = document.body.appendChild(document.createElement('div'));
  if (height !== undefined) parent.style.height = `${height}px`;
  made.push(parent);
  return parent;
};

test('the fallback probe marks a host fill in a parent with a height, fixed in one without, and none with a height of its own', () => {
  const install = vi.fn(() => styled(FILL));
  const [sized, bare] = [parentOf(180), parentOf()];
  const div = (p: HTMLElement) => p.appendChild(document.createElement('div'));
  const [filled, fixed, own] = [div(sized), div(bare), div(bare)];
  own.style.height = '50px';
  for (const el of [filled, fixed, own]) fallback(el, install);
  expect([filled, fixed, own].map(e => e.getAttribute('data-swiftplot-fallback'))).toEqual([
    'fill',
    'fixed',
    null,
  ]);
  expect(install.mock.calls).toEqual([[filled], [fixed]]);
  expect(filled.clientHeight).toBe(180);
});

test('a detached host is probed once laid out, with the install it was given', async () => {
  const install = vi.fn(() => styled(FILL));
  const el = document.createElement('div');
  fallback(el, install);
  expect(install).not.toHaveBeenCalled();
  parentOf(140).append(el);
  await expect.poll(() => el.getAttribute('data-swiftplot-fallback')).toBe('fill');
  expect(install).toHaveBeenCalledWith(el);
  expect(el.clientHeight).toBe(140);
});

/** A <swift-plot> with no CSS of its own, reporting each layout's height. */
function unstyled(parent: HTMLElement = document.body) {
  const el = document.createElement('swift-plot');
  made.push(el);
  const heights: number[] = [];
  el.spec = line({ onLayout: (l: { height: number }) => heights.push(l.height) });
  parent.append(el);
  return { el, heights };
}

test('<swift-plot> with no height from the page is a block of 300 px, or fills a sized parent, from its shadow sheet alone', () => {
  const styles = document.querySelectorAll('style').length;
  const { el, heights } = unstyled();
  expect(getComputedStyle(el).display).toBe('block');
  expect([el.clientHeight, heights.at(-1)]).toEqual([300, 300]);
  const filled = unstyled(parentOf(180));
  expect([filled.el.clientHeight, filled.heights.at(-1)]).toEqual([180, 180]);
  expect(document.querySelectorAll('style')).toHaveLength(styles);
  expect(el.shadowRoot!.querySelector('style')).toBeNull();
  el.hidden = true;
  expect(getComputedStyle(el).display).toBe('none');
});

test('<swift-plot> connected hidden, or under a hidden parent, fills its sized parent once shown', async () => {
  const el = document.createElement('swift-plot');
  el.hidden = true;
  made.push(el);
  const heights: number[] = [];
  el.spec = line({ onLayout: (l: { height: number }) => heights.push(l.height) });
  parentOf(180).append(el);
  el.hidden = false;
  await expect.poll(() => [el.clientHeight, heights.at(-1)]).toEqual([180, 180]);

  const parent = parentOf(140);
  parent.style.display = 'none';
  const under = unstyled(parent);
  parent.style.display = '';
  await expect.poll(() => [under.el.clientHeight, under.heights.at(-1)]).toEqual([140, 140]);
});

test('<swift-plot> removed before it was ever shown is no longer observed, and measures again when reconnected', async () => {
  const unobserve = vi.spyOn(ResizeObserver.prototype, 'unobserve');
  const el = document.createElement('swift-plot');
  el.hidden = true;
  made.push(el);
  const heights: number[] = [];
  el.spec = line({ onLayout: (l: { height: number }) => heights.push(l.height) });
  parentOf(180).append(el);
  el.remove();
  expect(unobserve).toHaveBeenCalledWith(el);

  parentOf(140).append(el);
  el.hidden = false;
  await expect.poll(() => [el.clientHeight, heights.at(-1)]).toEqual([140, 140]);
});

test("any rule of the page beats <swift-plot>'s own display and fallback height", () => {
  const { el } = unstyled();
  styled('swift-plot.ruled { display: flex; height: 120px }');
  el.className = 'ruled';
  expect(getComputedStyle(el).display).toBe('flex');
  expect(el.clientHeight).toBe(120);
});

/** Sends a pointer event to what is under the CSS pixel (x, y) of the element's chart. */
const sendUnder = (el: HTMLElement, type: string, x: number, y: number, init: MouseEventInit = {}) => {
  const where = { ...at(inner(el), x, y), ...init };
  const target = el.shadowRoot!.elementFromPoint(where.clientX, where.clientY)!;
  target.dispatchEvent(
    type === 'wheel'
      ? new WheelEvent(type, { deltaY: -200, ...where })
      : new PointerEvent(type, { pointerType: 'mouse', pointerId: 1, ...where }),
  );
  return target;
};
/** A child of the element over the middle of its plot, with a grandchild filling it. */
const slotted = (el: HTMLElement, pointerEvents?: string) => {
  const child = el.appendChild(document.createElement('div'));
  child.style.cssText = 'position:absolute;left:170px;top:110px;width:60px;height:60px';
  if (pointerEvents) child.style.pointerEvents = pointerEvents;
  const grandchild = child.appendChild(document.createElement('b'));
  grandchild.style.cssText = 'display:block;width:100%;height:100%';
  return { child, grandchild };
};

test('a child of <swift-plot> is drawn over the plot through the slot, and replacing its children keeps the canvas', () => {
  const el = element();
  el.spec = line();
  const { child } = slotted(el, 'auto');
  const overlay = child.assignedSlot!.parentElement!;
  expect(overlay.parentElement).toBe(inner(el).firstElementChild);
  const { clientX, clientY } = middleOf(child);
  expect(el.shadowRoot!.elementFromPoint(clientX, clientY)).toBe(child.firstElementChild);
  const [canvas, picture, slot] = [canvasOf(el), drawn(el), child.assignedSlot];
  el.innerHTML = '<p>note</p>';
  expect(canvasOf(el)).toBe(canvas);
  expect(drawn(el)).toBe(picture);
  expect(el.querySelector('p')!.assignedSlot).toBe(slot);
});

test('a hover goes through a child of <swift-plot> that takes no pointer, and onto one that does, as through an overlay child', () => {
  for (const pointerEvents of [undefined, 'auto']) {
    const el = element();
    const onHover = vi.fn();
    el.spec = line({ onHover });
    const { child, grandchild } = slotted(el, pointerEvents);
    const tip = tipOf(inner(el));
    expect(sendUnder(el, 'pointermove', 200, 140)).toBe(
      pointerEvents ? grandchild : inner(el).firstElementChild,
    );
    expect(tip()).toBe(true);
    expect(onHover.mock.lastCall![0]).toMatchObject({ px: 200, py: 140 });
    child.remove();
  }
});

test("a click, a wheel and a drag that start on a child of <swift-plot> stay the child's, wherever the press is released", async () => {
  const el = element();
  const [onClick, onBrush] = [vi.fn(), vi.fn()];
  el.spec = line({ zoom: true, brush: true, onClick, onBrush });
  const { child } = slotted(el, 'auto');
  const own = vi.fn();
  child.addEventListener('click', own);
  const whole = drawn(el);
  expect(sendUnder(el, 'wheel', 200, 140, { ctrlKey: true })).not.toBe(inner(el).firstElementChild);
  await new Promise(requestAnimationFrame);
  expect(drawn(el)).toBe(whole);
  sendUnder(el, 'pointerdown', 200, 140, { buttons: 1 });
  for (const type of ['pointermove', 'pointerup']) sendUnder(el, type, 300, 140);
  // The browser clicks the common ancestor of the two ends.
  inner(el).firstElementChild!.dispatchEvent(new MouseEvent('click', at(inner(el), 300, 140)));
  expect(onBrush).not.toHaveBeenCalled();
  expect(onClick).not.toHaveBeenCalled();
  sendUnder(el, 'click', 200, 140);
  expect(own).toHaveBeenCalledTimes(1);
  expect(onClick).not.toHaveBeenCalled();
});

test('<swift-plot> takes the CSS variables set on an ancestor, through its shadow root', async () => {
  const outer = document.body.appendChild(document.createElement('div'));
  outer.style.cssText =
    '--swiftplot-text: #102030; --swiftplot-surface: #fedcba; --swiftplot-border: #abcdef; --swiftplot-color-1: #ff00ff';
  onTestFinished(() => outer.remove());
  const el = element(false);
  outer.append(el);
  el.spec = line();
  expect((captures.get(inner(el).firstElementChild!)!() as Internals).theme()).toEqual({
    ...light,
    text: '#102030',
    surface: '#fedcba',
    border: '#abcdef',
  });
  expect((await decode(await toBlob(el, { scale: 1 }))).at(1, 1)).toEqual([254, 220, 186, 255]);
  expect(getComputedStyle(entriesOf(inner(el))[0]!.firstElementChild!).backgroundColor).toBe(
    'rgb(255, 0, 255)',
  );
  const plain = element();
  plain.spec = line();
  expect((captures.get(inner(plain).firstElementChild!)!() as Internals).theme()).toBe(light);
});

test("<swift-plot>'s refresh() reads an ancestor's variables again, and does nothing before a spec or once removed", () => {
  const outer = document.body.appendChild(document.createElement('div'));
  onTestFinished(() => outer.remove());
  define({ refreshed: lineChart });
  const el = element(false);
  expect(() => el.refresh()).not.toThrow();
  outer.append(el);
  expect(() => el.refresh()).not.toThrow();
  el.spec = { chart: 'refreshed', props: base };
  const theme = () => (captures.get(inner(el).firstElementChild!)!() as Internals).theme();
  outer.style.setProperty('--swiftplot-surface', '#fedcba');
  expect(theme()).toBe(light);
  el.refresh();
  expect(theme()).toEqual({ ...light, surface: '#fedcba' });
  el.remove();
  expect(() => el.refresh()).not.toThrow();
});

test("theme 'auto' follows .dark on <html> and reads again the page's CSS variables", async () => {
  styled(':root { --s: #00ff00 } :root.dark { --s: #0000ff }');
  const el = element();
  el.spec = line({ colors: ['var(--s)', '#ff0000'] });
  const light = drawn(el);
  const swatch = () => getComputedStyle(entriesOf(inner(el))[0]!.firstElementChild!).backgroundColor;
  expect(swatch()).toBe('rgb(0, 255, 0)');
  document.documentElement.classList.add('dark');
  onTestFinished(() => document.documentElement.classList.remove('dark'));
  await new Promise(requestAnimationFrame);
  await new Promise(requestAnimationFrame);
  expect(swatch()).toBe('rgb(0, 0, 255)');
  expect(drawn(el)).not.toBe(light);
  expect(drawn(el)).toBe(reference(lineChart, line({ colors: ['var(--s)', '#ff0000'] }).props));
});

test('inside the shadow root the legend takes Enter and keeps the focus, and a11y is reached by Tab and announces', async () => {
  const el = element();
  const onHover = vi.fn();
  el.spec = line({ onHover });
  const entry = entriesOf(inner(el))[1]!;
  entry.focus();
  const whole = drawn(el);
  expect(await keys('{Enter}')).toBe(true);
  expect(drawn(el)).not.toBe(whole);
  expect(el.shadowRoot!.activeElement).toBe(entriesOf(inner(el))[1]);
  await keys('{Enter}');
  expect(drawn(el)).toBe(whole);

  const before = el.parentNode!.insertBefore(document.createElement('button'), el);
  onTestFinished(() => before.remove());
  before.focus();
  for (let i = 0; i < 10 && el.shadowRoot!.activeElement !== groupOf(inner(el)); i++) await userEvent.tab();
  expect(el.shadowRoot!.activeElement).toBe(groupOf(inner(el)));
  expect(await keys('{ArrowRight}')).toBe(true);
  expect(said(inner(el)).join('')).not.toBe('');
  expect(onHover.mock.lastCall![0]).not.toBeNull();
});

test('onLayout and onHover given in spec.props are called, and a spec attribute set afterwards drops them', () => {
  const el = element();
  const [onLayout, onHover] = [vi.fn(), vi.fn()];
  el.spec = line({ onLayout, onHover });
  expect(onLayout).toHaveBeenCalled();
  sendUnder(el, 'pointermove', 200, 140);
  expect(onHover).toHaveBeenCalled();
  onLayout.mockClear();
  onHover.mockClear();
  el.setAttribute('spec', JSON.stringify(line({ colors: ['#ff0000', '#0000ff'] })));
  sendUnder(el, 'pointermove', 150, 140);
  sendUnder(el, 'pointermove', 250, 140);
  expect(onLayout).not.toHaveBeenCalled();
  expect(onHover).not.toHaveBeenCalled();
});

test('<swift-plot> hands onClick the row of the data a bar draws as source', () => {
  define({ bar: barChart });
  const el = element();
  const onClick = vi.fn();
  el.spec = {
    chart: 'bar',
    props: {
      data: { c: [null, 'p', 'q'], v: [9, 1, 2] },
      x: 'c',
      y: 'v',
      animate: false,
      margin: { top: 0, right: 0, bottom: 0, left: 0 },
      yAxis: { domain: [0, 2] },
      onClick,
    },
  };
  sendUnder(el, 'click', 300, 280);
  expect(onClick.mock.lastCall![0]).toMatchObject({ row: 1, source: 2 });
});

test('horizontal in a bar spec lays the bars down and gives the keys to step them', () => {
  const el = element();
  const props = { data: [{ c: 'a', v: 7 }], x: 'c', y: 'v', animate: false, legend: false };
  const help = 'Up and down arrows step through the rows.';
  el.spec = { chart: 'bar', props: { ...props, horizontal: true } };
  expect(inner(el).textContent).toContain(help);
  el.spec = { chart: 'bar', props };
  expect(inner(el).textContent).not.toContain(help);
});

test("text in a sankey spec writes each node's share, as sankeyChart does", () => {
  define({ sankey: sankeyChart });
  const el = element();
  const data = [
    { source: 'Visit', target: 'Paid', value: 96 },
    { source: 'Visit', target: 'Failed', value: 4 },
  ];
  el.spec = { chart: 'sankey', props: { data, animate: false, width: 300, height: 200, text: 'share' } };
  expect(inner(el).textContent).toContain('100%');
  expect(inner(el).textContent).toContain('96%');
});

test("text 'outside' in a pie spec writes the names outside with their leaders, as pieChart does", () => {
  const el = element();
  const data = [
    ['Yes', 1],
    ['No', 7],
  ];
  el.spec = { chart: 'pie', props: { data, animate: false, width: 300, height: 200, text: 'outside' } };
  expect(inner(el).textContent).toContain('Yes');
  expect(inner(el).textContent).toContain('No');
  expect(
    [...inner(el).querySelectorAll('div')].filter(d => d.style.transform.startsWith('rotate')),
  ).toHaveLength(2);
});

test('text in a bar spec writes the labels the chart function writes', () => {
  const el = element();
  const props = {
    data: [{ c: 'a', v: 7 }],
    x: 'c',
    y: 'v',
    animate: false,
    legend: false,
    xAxis: false,
    yAxis: false,
  };
  el.spec = { chart: 'bar', props: { ...props, text: true } };
  expect(inner(el).textContent).toContain('7');
  el.spec = { chart: 'bar', props };
  expect(inner(el).textContent).not.toContain('7');
});

test('the element eases the dim of a focus, as the chart function does', () => {
  vi.useFakeTimers({
    toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'],
  });
  onTestFinished(() => void vi.useRealTimers());
  define({ line: lineChart });
  const el = element();
  const data = rows.map(r => ({ ...r, a: 1.25, b: 2.75 }));
  const props = { ...base, data, animate: true, legend: false, yAxis: { domain: [0, 4] } };
  el.spec = { chart: 'line', props };
  vi.advanceTimersByTime(700);
  const chart = captures.get(inner(el).firstElementChild!)!(true) as Internals;
  const b = () => {
    const copy = document.createElement('canvas').getContext('2d')!;
    copy.drawImage(
      canvasOf(el)!,
      chart.xPx(1.5) * devicePixelRatio,
      chart.yPx(2.75) * devicePixelRatio,
      1,
      1,
      0,
      0,
      1,
      1,
    );
    return copy.getImageData(0, 0, 1, 1).data[3]!;
  };
  const full = b();
  el.spec = { chart: 'line', props: { ...props, focused: 'a' } };
  expect(full).toBeGreaterThan(150);
  expect(b()).toBe(full);
  vi.advanceTimersByTime(60);
  expect(b()).toBeGreaterThan(full * 0.3 + 10);
  expect(b()).toBeLessThan(full - 10);
  vi.advanceTimersByTime(150);
  expect(Math.abs(b() - full * 0.3)).toBeLessThanOrEqual(1);
});
