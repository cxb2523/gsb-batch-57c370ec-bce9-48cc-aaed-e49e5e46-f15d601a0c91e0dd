import { windowOf } from './color.js';

const FALLBACK = 'data-swiftplot-fallback';
const detached = new WeakMap<Window, ResizeObserver>();
const installs = new WeakMap<Element, ((el: HTMLElement) => void) | undefined>();

/**
 * Exported for `@swiftplot/react` and `@swiftplot/vue`; not part of the chart API.
 *
 * Marks a host with no height of its own `data-swiftplot-fallback="fill"` when its parent has a height, else
 * `"fixed"`, for the host's CSS to give it 100% or 300 px. `install` is called once the host is marked `fill`, to
 * put that CSS in place before the second reading. A detached or hidden host is marked once it is laid out;
 * the function returned stops waiting for that.
 */
export function fallback(el: HTMLElement, install?: (el: HTMLElement) => void) {
  const win = windowOf(el);
  const drop = () => {
    detached.get(win)?.unobserve(el);
    installs.delete(el);
  };
  let observer = detached.get(win);
  // Without a ResizeObserver (jsdom) a connected host never gets a box either, so it is marked as it is.
  if (!el.isConnected || (win.ResizeObserver && !el.getClientRects().length)) {
    if (!win.ResizeObserver) return drop;
    if (!observer) {
      observer = new win.ResizeObserver(entries => {
        for (const { target } of entries)
          if (target.isConnected && target.getClientRects().length)
            fallback(target as HTMLElement, installs.get(target));
      });
      detached.set(win, observer);
    }
    installs.set(el, install);
    observer.observe(el);
    return drop;
  }
  drop();
  const contain = el.style.contain;
  el.removeAttribute(FALLBACK);
  el.style.contain = 'size';
  const cs = win.getComputedStyle(el);
  for (const h of ['fill', 'fixed']) {
    if (el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) > 0) break;
    el.setAttribute(FALLBACK, h);
    if (h === 'fill') install?.(el);
  }
  el.style.contain = contain;
  return drop;
}
