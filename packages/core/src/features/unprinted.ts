/** Layers toBlob() leaves out of the picture: what follows the pointer or the keys, and controls. */
export const unprinted = new WeakSet<Element>();

/**
 * Per chart, what puts back the frame an animation shows after toBlob() repaints the chart whole, and gives what
 * paints the live frame again once the picture is taken, where the picture differs from it.
 */
export const replays = new WeakMap<object, () => (() => void) | undefined>();

/** Per chart, the end of the animation it runs: nothing while none runs. */
export const settles = new WeakMap<object, () => Promise<void> | undefined>();

const queued = new WeakMap<object, Set<() => void>>();

/** Runs paint at the window's next animation frame, or at once without one; whenSettled() runs it sooner. Gives its cancel. */
export function nextFrame(win: Window, paint: () => void): (() => void) | undefined {
  if (!win.requestAnimationFrame) {
    paint();
    return undefined;
  }
  const set = queued.get(win) ?? new Set();
  queued.set(win, set);
  const cancel = () => {
    set.delete(run);
    win.cancelAnimationFrame(id);
  };
  const run = () => {
    cancel();
    paint();
  };
  const id = win.requestAnimationFrame(run);
  set.add(run);
  return cancel;
}

/** Runs now what nextFrame() queued in this window; one that throws is reported as its frame would have, not to the caller. */
export const flushFrames = (win: Window) => {
  for (const run of queued.get(win) ?? [])
    try {
      run();
    } catch (e) {
      win.setTimeout(() => {
        throw e;
      });
    }
};
