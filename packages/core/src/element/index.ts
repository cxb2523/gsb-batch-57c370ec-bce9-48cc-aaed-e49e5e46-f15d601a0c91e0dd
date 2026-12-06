import { plain } from '../equal.js';
import { fallback } from '../fallback.js';
import type { EasyChart } from '../charts/controller.js';
import type { ChartRef } from '../export.js';

/** What `<swift-plot>` draws: a chart name given to `define()`, and that chart's props. */
export type Spec = { chart: string; props: Record<string, unknown> };

/** A chart function of `swiftplot/charts`, such as `lineChart`. */
export type Kind = (el: HTMLElement, props: never) => EasyChart<never>;

/** The `<swift-plot>` element, which `toBlob` takes as it takes a chart. */
export interface SwiftPlotElement extends HTMLElement, ChartRef {
  /**
   * The chart shown. A `spec` attribute of the same JSON sets it too, and the later of the two wins; functions
   * (formatters, callbacks) can be given only here. Each spec replaces the last whole: a prop it leaves out is back
   * to its default.
   */
  spec: Spec | undefined;
}

declare global {
  interface HTMLElementTagNameMap {
    'swift-plot': SwiftPlotElement;
  }
}

const TAG = 'swift-plot';
const RESET = { hidden: [], view: {}, selected: null, pointer: null, focused: null };
// :host rules lose to any rule of the page, so they need no cascade layer.
const CSS = `:host{display:block}:host([hidden]){display:none}
:host([data-swiftplot-fallback=fill]){height:100%}:host([data-swiftplot-fallback=fixed]){height:300px}`;

/** A spec as set, with the chart name and props it had then: the app may change and set the same object again. */
type Taken = { given: Spec; chart: string; props: Record<string, unknown> };

const make = () =>
  class SwiftPlot extends HTMLElement {
    static observedAttributes = ['spec'];
    static #kinds = new Map<string, Kind>();
    static #waiting = new Set<SwiftPlot>();
    static #warned = new Set<string>();

    static register(kinds: Readonly<Record<string, Kind>>) {
      for (const [name, kind] of Object.entries(kinds)) {
        const had = SwiftPlot.#kinds.get(name);
        if (had && had !== kind) {
          if (SwiftPlot.#warned.has(name)) continue;
          SwiftPlot.#warned.add(name);
          console.warn(`swift-plot: "${name}" is already registered with another function, which stays`);
        } else SwiftPlot.#kinds.set(name, kind);
      }
      for (const el of SwiftPlot.#waiting) if (SwiftPlot.#kinds.has(el.#wanted!.chart)) el.#draw();
    }

    #wanted: Taken | undefined;
    #easy: EasyChart<never> | undefined;
    #kind: Kind | undefined;
    #host: HTMLElement | undefined;
    #applied: Record<string, unknown> = {};
    #shown: Taken | undefined;
    #drawing: { spec: Taken; draw: number } | undefined;
    #slot = this.ownerDocument.createElement('slot');
    #upgrading = false;
    #connected = false;
    #draws = 0;
    #unfallback: (() => void) | undefined;

    constructor() {
      super();
      const shadow = this.attachShadow({ mode: 'open' });
      // A constructed sheet rather than a <style>, which style-src 'self' blocks.
      const Sheet = this.ownerDocument.defaultView?.CSSStyleSheet;
      if (Sheet && shadow.adoptedStyleSheets) {
        const sheet = new Sheet();
        sheet.replaceSync(CSS);
        shadow.adoptedStyleSheets = [sheet];
      }
      // A property set before the class was defined is an own property hiding the accessor.
      if (Object.hasOwn(this, 'spec')) {
        const early = (this as { spec?: unknown }).spec;
        delete (this as { spec?: unknown }).spec;
        this.#upgrading = this.hasAttribute('spec');
        this.#take(early);
      }
    }

    get spec() {
      return this.#wanted?.given;
    }
    set spec(spec: Spec | undefined) {
      this.#take(spec);
    }

    [Symbol.for('swiftplot.chart')]() {
      return this.#easy ? this.#host! : null;
    }

    refresh() {
      this.#easy?.refresh();
    }

    attributeChangedCallback(_name: string, _old: string | null, value: string | null) {
      // Before upgrade, a property and an attribute cannot be ordered: the property wins over the call upgrade queues.
      if (this.#upgrading) return void (this.#upgrading = false);
      if (value === null) return;
      let spec: unknown;
      try {
        spec = JSON.parse(value);
      } catch (e) {
        return this.#fail(new Error(`swift-plot: the spec attribute is not JSON: ${(e as Error).message}`));
      }
      this.#take(spec);
    }

    connectedCallback() {
      this.#unfallback = fallback(this);
      this.#connected = true;
      this.#draw();
    }

    disconnectedCallback() {
      this.#unfallback?.();
      this.#draws++;
      SwiftPlot.#waiting.delete(this);
      this.#drop();
    }

    #take(spec: unknown) {
      const s = spec as Spec | undefined;
      if (!plain(s) || typeof s.chart !== 'string' || !plain(s.props) || Array.isArray(s.props))
        return this.#fail(new Error('swift-plot: a spec is { chart: string, props: object }'));
      this.#wanted = { given: s, chart: s.chart, props: { ...s.props } };
      this.#draw();
    }

    #draw() {
      const want = this.#wanted;
      // Before connectedCallback, an upgrade still has it to come: drawing now would draw twice.
      if (!want || !this.#connected || !this.isConnected) return;
      SwiftPlot.#waiting.delete(this);
      const kind = SwiftPlot.#kinds.get(want.chart);
      if (!kind) {
        SwiftPlot.#waiting.add(this);
        return this.#fail(
          new Error(
            `swift-plot: no chart is registered as "${want.chart}"; add it with define({ ${want.chart}: ... })`,
          ),
        );
      }
      // An onLayout or onHover the chart calls may set another spec or remove the element.
      const draw = ++this.#draws;
      const props = want.props;
      const live = () => draw === this.#draws;
      const outer = this.#drawing;
      this.#drawing = { spec: want, draw };
      let failed = false;
      let error: unknown;
      // The controller calls onLayout and onHover only once it has committed, so a throw from them is not a failed draw.
      let committed = false;
      const own = (f: unknown) =>
        typeof f === 'function'
          ? function (this: unknown, ...args: unknown[]) {
              try {
                return f.apply(this, args);
              } catch (e) {
                committed = true;
                throw e;
              }
            }
          : f;
      try {
        if (kind === this.#kind) {
          const easy = this.#easy!;
          const applied = this.#applied;
          // A spec set from a callback during this update must also clear the keys this one sets.
          this.#applied = { ...applied, ...props };
          // The controller keeps live state for a key left out, and skips one equal to what it last sent.
          easy.update({ hidden: undefined, view: undefined } as never);
          if (!live()) return;
          easy.update({
            ...Object.fromEntries(Object.keys(applied).map(k => [k, undefined])),
            ...RESET,
            ...props,
            onLayout: own(props.onLayout),
            onHover: own(props.onHover),
          } as never);
          if (!live()) return;
        } else {
          const host = this.shadowRoot!.appendChild(this.ownerDocument.createElement('div'));
          host.style.height = '100%';
          let easy: EasyChart<never>;
          try {
            easy = kind(host, props as never);
          } catch (e) {
            host.remove();
            throw e;
          }
          if (!live()) {
            easy.destroy();
            host.remove();
            return;
          }
          this.#drop();
          [this.#easy, this.#kind, this.#host] = [easy, kind, host];
          const o = easy.overlay;
          o.append(this.#slot);
          // Deliberate override: the chart asks the overlay whether it owns a hover or press, and contains() does not follow slots.
          o.contains = n => HTMLElement.prototype.contains.call(o, n) || this.contains(n);
        }
        this.#applied = props;
        this.#shown = want;
      } catch (e) {
        [failed, error] = [true, e];
        if (committed && live()) {
          this.#applied = props;
          this.#shown = want;
        }
      } finally {
        this.#drawing = outer;
      }
      if (!failed) return;
      // A spec that throws counts as never set: a draw it was set from goes on, else the last good spec stays.
      if (live() && !committed) {
        this.#draws--;
        if (!outer && !this.#easy && this.#shown === want) this.#shown = undefined;
        this.#wanted = outer && this.#draws === outer.draw ? outer.spec : this.#shown;
      }
      this.#fail(error);
      // Removal dropped the last good chart, so a spec that fails on the way back draws it again.
      const redraw = this.#wanted === this.#shown && this.#shown !== want;
      if (!outer && !this.#easy && redraw && this.#draws === draw - 1) this.#draw();
    }

    #drop() {
      this.#easy?.destroy();
      this.#host?.remove();
      this.#easy = this.#kind = this.#host = undefined;
      this.#applied = {};
    }

    #fail(error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      this.dispatchEvent(new ErrorEvent('swift-plot-error', { error, message }));
    }
  };

/**
 * Registers chart functions under the names a `<swift-plot>` spec gives as `chart`, and defines the element the
 * first time. Called again, or by another copy of swiftplot on the page, it adds to the same list; a name already
 * registered keeps its first function. An element that asked for a name not yet registered draws once it is.
 * @param kinds Each name with the chart function that draws it, such as `{ line: lineChart }`.
 */
export function define(kinds: Readonly<Record<string, Kind>>): void {
  const registry = globalThis.customElements;
  if (!registry) return;
  const defined = registry.get(TAG) as unknown as
    | { register(kinds: Readonly<Record<string, Kind>>): void }
    | undefined;
  if (defined) return defined.register(kinds);
  const made = make();
  made.register(kinds);
  registry.define(TAG, made);
}
