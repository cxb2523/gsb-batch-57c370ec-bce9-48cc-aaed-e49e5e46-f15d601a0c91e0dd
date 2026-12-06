import { context } from '../blank.js';
import type { Feature } from '../types.js';
import { replays, settles } from './unprinted.js';

// A move falls back to the cross-fade when one repaint of the chart takes longer than this, in ms.
const REPAINT_BUDGET = 6;
// The dim of a focus eases over this many ms; when focus is lost it waits first, so crossing a gap does not flicker.
const EASE = 150;
const WAIT = 50;
const out = (t: number) => 1 - (1 - t) ** 3;

export type AnimateOptions = {
  /** Milliseconds; nothing animates when it is 0 or not finite. @default 300 */
  duration?: number;
  /**
   * How marks appear on the first paint: uncovered (the default), from the left, from the top where a
   * mark asks for it, or round the clock in a polar frame; or all at once from transparent.
   */
  enter?: 'reveal' | 'fade';
};

/**
 * Marks are uncovered (or fade in) on the first paint. When the data changes they
 * move to their new shape if every changed mark can (bars, row for row) and cross-fade otherwise.
 * The entrance and the cross-fade blend two pictures of the chart, so a frame costs the same
 * whatever the data size; a move repaints the chart each frame.
 * The dim of what a focus leaves out eases in over 150 ms, and out after a wait of 50 ms in which a focus that comes back
 * changes nothing; another series focused meanwhile is lit at once. Nothing animates for a resize, with reduced motion,
 * in a hidden tab, or while updates arrive less than `duration` ms apart, nor does a focus during the entrance, a move or a cross-fade;
 * a tab hidden meanwhile ends the animation on its last frame.
 * ponytail: marks on WebGL take part in the entrance, but swap at once when the data changes.
 */
export function animate({ duration = 300, enter = 'reveal' }: AnimateOptions = {}): Feature {
  if (!Number.isFinite(duration) || duration <= 0) return () => ({ destroy() {} });
  return chart => {
    const { canvas, win } = chart;
    const ctx = context(canvas);
    if (!ctx) return { destroy() {} };
    const motion = win.matchMedia('(prefers-reduced-motion: reduce)');
    const from = new OffscreenCanvas(0, 0);
    const to = new OffscreenCanvas(0, 0);
    let frame = 0;
    let last = -Infinity;
    let entered = false;
    let entering = false;
    let shown: (() => void) | undefined;
    let jump = () => {};
    let ended: Promise<void> | undefined;
    let end: (() => void) | undefined;
    let draw: (reveal?: number) => void = () => {};
    // How far the dim has come, as Internals.shade() takes it, and where its ease goes.
    let k = 0;
    let aim = 0;
    let easing = 0;
    let wait = 0;

    const done = () => {
      if (frame || easing || wait) return;
      const settle = end;
      ended = end = undefined;
      settle?.();
    };
    const cancel = () => {
      win.cancelAnimationFrame(easing);
      win.clearTimeout(wait);
      easing = wait = 0;
    };
    const land = () => {
      cancel();
      k = +chart.shade()[0];
    };
    const finish = () => {
      land();
      try {
        draw();
      } finally {
        done();
      }
    };
    const ease = () => {
      wait = 0;
      const [start, from] = [win.performance.now(), k];
      const tick = (now: number) => {
        easing = 0;
        const t = motion.matches ? 1 : Math.min(1, Math.max(0, (now - start) / EASE));
        if (t < 1) chart.shade((k = from + (aim - from) * out(t)));
        else land();
        const began = win.performance.now();
        try {
          draw();
        } catch (e) {
          land();
          done();
          throw e;
        }
        if (t === 1) done();
        else if (win.performance.now() - began < REPAINT_BUDGET) easing = win.requestAnimationFrame(tick);
        else finish();
      };
      easing = win.requestAnimationFrame(tick);
    };

    const keep = (picture: OffscreenCanvas) => {
      picture.width = canvas.width;
      picture.height = canvas.height;
      picture.getContext('2d')!.drawImage(canvas, 0, 0);
    };
    const stop = () => {
      win.cancelAnimationFrame(frame);
      frame = 0;
      entering = false;
      shown = undefined;
      from.width = to.width = 0;
      try {
        chart.morph(1);
      } finally {
        done();
      }
    };
    const run = (step: (t: number) => void, drawn = false) => {
      const start = win.performance.now();
      const show = (e: number) => {
        step(e);
        shown = () => step(e);
      };
      const tick = (now: number) => {
        const t = motion.matches ? 1 : Math.min(1, Math.max(0, (now - start) / duration));
        try {
          show(out(t));
        } catch (e) {
          // The frame's own error is the one reported; the last frame is put up only if it draws.
          if (t < 1)
            try {
              show(1);
            } catch {}
          try {
            stop();
          } catch {}
          throw e;
        }
        if (t < 1) frame = win.requestAnimationFrame(tick);
        else stop();
      };
      if (!drawn) show(0);
      jump = () => tick(Infinity);
      frame = win.requestAnimationFrame(tick);
    };
    // 'copy' replaces the canvas with what is drawn, so the pictures need no clearing first.
    const blend = (mix: (t: number) => void) => (t: number) => {
      ctx.save();
      ctx.globalCompositeOperation = 'copy';
      mix(t);
      ctx.restore();
    };
    // Additive, so a pixel that is the same in both pictures keeps its value throughout.
    const fade = blend(t => {
      ctx.globalAlpha = 1 - t;
      ctx.drawImage(from, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = t;
      ctx.drawImage(to, 0, 0);
    });
    // The chart says what a reveal has uncovered; here it becomes the clip for the canvas.
    const reveal = blend(t => {
      const scale = canvas.width / chart.size().width;
      ctx.drawImage(from, 0, 0);
      ctx.beginPath();
      for (const [x, y] of chart.revealed(t)) ctx.lineTo(x * scale, y * scale);
      ctx.clip();
      ctx.drawImage(to, 0, 0);
    });

    // An ease is printed where it goes, which is what the capture paints; the live frame is painted again after.
    replays.set(chart, () => (shown?.(), easing || wait ? draw : undefined));
    settles.set(chart, () => (frame || easing || wait ? (ended ??= new Promise(r => (end = r))) : undefined));
    // A hidden tab runs no frames, so what waits on the end would wait until the tab is shown.
    const hide = () => {
      if (!chart.doc.hidden) return;
      if (frame) jump();
      if (easing || wait) finish();
    };
    chart.doc.addEventListener('visibilitychange', hide);
    chart.onPaint((paint, why) => {
      draw = paint;
      const fading = !!(easing || wait);
      const [lit, moved] = chart.shade(fading ? k : undefined);
      const goal = +lit;
      // A resize, another series lit, or a selection that keeps the dim: the ease goes on.
      if (why !== 'data' && fading && goal === aim) return paint();
      if (moved && why === 'focus' && goal !== k && !frame && !chart.doc.hidden && !motion.matches) {
        cancel();
        aim = goal;
        chart.shade(k);
        try {
          paint();
        } catch (e) {
          land();
          done();
          throw e;
        }
        if (goal) ease();
        else wait = win.setTimeout(ease, WAIT);
        return;
      }
      cancel();
      if (fading) chart.shade();
      k = goal;
      // A focus change lands while the entrance runs: it goes into both pictures, which may have a new layout.
      if (why === 'focus' && entering && shown) {
        draw(0);
        keep(from);
        draw();
        keep(to);
        return shown();
      }
      const now = performance.now();
      const still =
        why !== 'data' || frame !== 0 || now - last < duration || chart.doc.hidden || motion.matches;
      stop();
      if (why === 'data') last = now;
      const first = !entered;
      entered = true;
      if (still) return draw();

      if (first) draw(0);
      keep(from);
      if (!first && chart.morph(0)) {
        draw();
        if (performance.now() - now < REPAINT_BUDGET) return run(t => (chart.morph(t), draw()), true);
        chart.morph(1);
      }
      draw();
      keep(to);
      if (!first) return run(fade);
      entering = true;
      run(enter === 'fade' ? t => (chart.reveal(1, t), fade(t)) : t => (chart.reveal(t), reveal(t)));
    });

    return {
      destroy() {
        cancel();
        stop();
        chart.doc.removeEventListener('visibilitychange', hide);
      },
    };
  };
}
