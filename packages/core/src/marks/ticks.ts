import type { Col, Mark } from '../types.js';
import { base, toShown, widthOf } from './common.js';
import type { Common } from './common.js';
import { Path } from '../blank.js';

/** A vertical tick at each point. */
export type TicksOptions = Common & {
  /** The x of each tick. */
  x: Col;
  /** The y each tick is centred on. */
  y: Col;
  /** How far each tick reaches above and below its point, in CSS pixels. */
  size: number;
  /** The tick's width in CSS pixels. @default 1 */
  width?: number;
};

export function ticks(o: TicksOptions): Mark {
  const { x, y, color, size, alpha = 1 } = o;
  const width = widthOf('width', o.width);
  return {
    ...base('ticks', o, [x], [y], [x]),
    oneShape: true,
    // Only for a given width: a default tick on the plot's edge stays cut in half, as on 0.8.
    ...(o.width !== undefined && { overhang: width / 2 }),
    prepare({ ctx, dpr, ox, kx, oy, ky, left, top, width: wide, height }) {
      const h = size * dpr;
      const shown = (px: number, py: number) =>
        px >= left && px <= left + wide && py >= top && py <= top + height;
      const path = new Path();
      for (let i = 0; i < x.length; i++) {
        const px = ox + x[i]! * kx;
        const py = oy - y[i]! * ky;
        path.moveTo(px, py - h);
        path.lineTo(px, py + h);
      }
      return {
        paint(a) {
          if (!width) return;
          ctx.globalAlpha = alpha * a;
          ctx.lineWidth = width * dpr;
          ctx.strokeStyle = color;
          ctx.stroke(path);
        },
        hit(px, py, max) {
          if (!shown(px * dpr, py * dpr)) return null;
          const across: [number, number] = [left / dpr, (left + wide) / dpr];
          const down: [number, number] = [top / dpr, (top + height) / dpr];
          let best = Infinity;
          let at = -1;
          for (let i = 0; i < x.length; i++) {
            const [cx, cy] = [(ox + x[i]! * kx) / dpr, (oy - y[i]! * ky) / dpr];
            const d = toShown(py, px, cx, cy - size, cy + size, down, across, width / 2);
            if (d < max && d < best) [best, at] = [d, i];
          }
          return at < 0 ? null : { x: x[at]!, y: y[at]!, distance: best, row: at };
        },
        row(i) {
          const [px, py] = [ox + x[i]! * kx, oy - y[i]! * ky];
          if (!shown(px, py)) return null;
          return { x: x[i]!, y: y[i]!, distance: 0, row: i, px: px / dpr, py: py / dpr };
        },
      };
    },
  };
}
