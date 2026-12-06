import { glLayer, program, rgba } from '../gl.js';
import type { Col, DotShape, GlLayer, Mark, Prepared, Resolved, View } from '../types.js';
import { base, corners, GLYPHS, hull } from './common.js';
import type { Common } from './common.js';
import { Path } from '../blank.js';

/** A dot at each point, each with its own radius. */
export type DotsOptions = Common & {
  /** The x of each point. */
  x: Col;
  /** The y of each point. */
  y: Col;
  /** The radius of each point in CSS pixels: of the circle, or of the circle a glyph's corners lie on. */
  r: Col;
  /** The glyph of every point, on the canvas and on WebGL. Throws on another string. @default 'circle' */
  shape?: DotShape;
  /** Draws each point as a ring of its colour this many CSS pixels wide, always on the canvas. */
  ring?: number;
  /** The middle of a ring point, a CSS colour; the theme's surface when left out. */
  fill?: string;
};

const TAU = 2 * Math.PI;
// Measured 2026-11-24: below this the canvas mounts sooner than WebGL can be set up, also at 4x CPU slowdown.
const GL_FROM = 20_000;

const origin = (c: Col) => {
  for (let i = 0; i < c.length; i++) if (Number.isFinite(c[i])) return c[i]!;
  return 0;
};

const programs = new WeakMap<WebGL2RenderingContext, ReturnType<typeof pointProgram>>();

function pointProgram(gl: WebGL2RenderingContext) {
  const p = program(
    gl,
    'in vec3 a;uniform vec4 m;uniform float dpr;out float size;void main(){gl_Position=vec4(a.x*m.x+m.y,a.y*m.z+m.w,0,1);size=a.z*2.0*dpr+1.0;gl_PointSize=size;}',
    'precision mediump float;uniform vec4 color;uniform float hole;uniform vec3 glyph;in float size;out vec4 o;void main(){if(size<=1.0)discard;vec2 p=gl_PointCoord-0.5;float d=length(p);if(glyph.x>0.0){float an=3.1415927/glyph.x;float R=0.5-0.5/size;float a=d>0.0?mod(atan(p.y,p.x)-glyph.z+an,2.0*an)-an:0.0;vec2 h=d*vec2(cos(a),abs(sin(a)))-vec2(R,0.0);vec2 e=vec2(glyph.y*cos(an)-1.0,glyph.y*sin(an))*R;float l=length(h-e*clamp(dot(h,e)/max(dot(e,e),1e-4),0.0,1.0));d=R+(e.x*h.y>e.y*h.x?-l:l);}d*=size;float al=clamp(size*0.5-d,0.0,1.0)*color.a;if(hole>0.0)al*=clamp(d-size*0.5+0.5+hole,0.0,1.0);if(al<=0.0)discard;o=vec4(color.rgb*al,al);}',
  );
  const a = gl.getAttribLocation(p, 'a');
  gl.enableVertexAttribArray(a);
  const uniform = (name: string) => gl.getUniformLocation(p, name);
  return {
    p,
    a,
    m: uniform('m'),
    dpr: uniform('dpr'),
    hole: uniform('hole'),
    color: uniform('color'),
    glyph: uniform('glyph'),
  };
}

export function dots(o: DotsOptions): Mark {
  const { x, y, r, color, alpha = 1, shape = 'circle' } = o;
  if (!['circle', ...Object.keys(GLYPHS)].includes(shape))
    throw new RangeError("shape takes 'circle', 'square', 'triangle' or 'star'");
  const n = x.length;
  const unit = corners(shape);
  // Chromium's closePath() takes time in the length of the whole path; going on to the second corner closes the glyph, its first join mitred.
  const round = unit && [...unit, unit[0]!, unit[1]!];
  const glyph: [number, number, number] = shape === 'circle' ? [0, 0, 0] : GLYPHS[shape];
  const [corner, inner] = glyph;
  const half = Math.PI / corner;
  // How far every edge lies from the middle, per unit of r: an outline w wide round the glyph is r grown by w / near.
  const near = corner
    ? (inner * Math.sin(half)) / Math.hypot(inner * Math.cos(half) - 1, inner * Math.sin(half))
    : 1;
  const buffers = new WeakMap<WebGL2RenderingContext, WebGLBuffer>();
  let reach = 0;
  for (let i = 0; i < n; i++) reach = Math.max(reach, r[i]!);
  const rim = (o.ring ?? 0) / 2 / near;
  const overhang = reach + rim;
  // Even-odd over the corners, as a star is not convex; (u, v) is from the middle in units of the grown radius.
  const inGlyph = (u: number, v: number) => {
    if (!unit) return true;
    let inside = false;
    for (let i = 0, j = unit.length - 1; i < unit.length; j = i++) {
      const [[xi, yi], [xj, yj]] = [unit[i]!, unit[j]!];
      if (yi > v !== yj > v && u < xi + ((xj - xi) * (v - yi)) / (yj - yi)) inside = !inside;
    }
    return inside;
  };

  // ponytail: linear scan per pointer move, fine at 100k points; a grid index when it shows in a profile.
  const answers = ({
    ox,
    kx,
    oy,
    ky,
    dpr,
    left,
    top,
    width,
    height,
  }: View): Pick<Prepared, 'hit' | 'row'> => ({
    hit(px, py, max) {
      const on = px * dpr >= left && px * dpr <= left + width && py * dpr >= top && py * dpr <= top + height;
      let best = Infinity;
      let at = -1;
      let inside = false;
      for (let i = 0; i < n; i++) {
        const cx = ox + x[i]! * kx;
        const cy = oy - y[i]! * ky;
        const d = (cx / dpr - px) ** 2 + (cy / dpr - py) ** 2;
        if (!(d < best)) continue;
        const shown = cx >= left && cx <= left + width && cy >= top && cy <= top + height;
        const grown = r[i]! + rim;
        const within =
          on && r[i]! > 0 && d < grown ** 2 && inGlyph((px - cx / dpr) / grown, (py - cy / dpr) / grown);
        if ((shown && d < max ** 2) || within) [best, at, inside] = [d, i, within];
      }
      return at < 0 ? null : { x: x[at]!, y: y[at]!, distance: Math.sqrt(best), row: at, inside };
    },
    row(i) {
      const cx = ox + x[i]! * kx;
      const cy = oy - y[i]! * ky;
      if (!(cx >= left && cx <= left + width && cy >= top && cy <= top + height)) return null;
      return { x: x[i]!, y: y[i]!, distance: 0, row: i, px: cx / dpr, py: cy / dpr };
    },
  });

  const prepareGl = (view: View, layer: GlLayer): Prepared => {
    const { gl } = layer;
    const u = programs.get(gl) ?? pointProgram(gl);
    programs.set(gl, u);
    // The offsets are subtracted in float64: a float32 attribute cannot hold e.g. millisecond timestamps.
    // They come from the data, not the domain, so a new view changes only the uniform and never the buffer.
    const x0 = origin(x);
    const y0 = origin(y);
    let buffer = buffers.get(gl);
    if (!buffer) {
      const data = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        data[3 * i] = x[i]! - x0;
        data[3 * i + 1] = y[i]! - y0;
        data[3 * i + 2] = Math.max(0, r[i]!);
      }
      buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      buffers.set(gl, buffer);
    }
    const { ctx, kx, ox, ky, oy, dpr } = view;
    const [red, green, blue, opacity = 1] = rgba(ctx, color);
    const ready = () => {
      const { width: w, height: h } = gl.canvas;
      gl.useProgram(u.p);
      gl.uniform4f(
        u.m,
        (kx * 2) / w,
        ((ox + x0 * kx) * 2) / w - 1,
        (ky * 2) / h,
        1 - ((oy - y0 * ky) * 2) / h,
      );
      gl.uniform1f(u.dpr, dpr);
      gl.uniform3f(u.glyph, ...glyph);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.vertexAttribPointer(u.a, 3, gl.FLOAT, false, 0, 0);
    };
    const own = () => {
      gl.uniform1f(u.hole, 0);
      gl.uniform4f(u.color, red!, green!, blue!, alpha * opacity);
    };
    return {
      // The alpha argument is unused: dense points saturate, so the layer's fade() dims a group instead.
      paint(_, row, rest = 1) {
        ready();
        own();
        gl.drawArrays(gl.POINTS, 0, n);
        if (row === undefined || rest === 1) return;
        layer.fade(rest);
        ready();
        own();
        gl.drawArrays(gl.POINTS, row, 1);
      },
      select(rows, outline) {
        ready();
        own();
        for (const i of rows) gl.drawArrays(gl.POINTS, i, 1);
        const [r2, g2, b2, a2 = 1] = rgba(ctx, outline);
        gl.uniform1f(u.hole, dpr);
        gl.uniform4f(u.color, r2!, g2!, b2!, a2);
        for (const i of rows) gl.drawArrays(gl.POINTS, i, 1);
      },
      ...answers(view),
    };
  };

  return {
    ...base('dots', o, [x], [y], [x]),
    ...(unit && { swatch: { shape } }),
    overhang,
    reach(wx, wy) {
      const at = (v: number, { lo, hi }: Resolved) => (v - lo) / (hi - lo || 1);
      const [us, vs, hs] = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
      for (let i = 0; i < n; i++) {
        const half = r[i]! + rim;
        const u = (us[i] = at(x[i]!, wx));
        const v = (vs[i] = at(y[i]!, wy));
        hs[i] = r[i]! > 0 && half < Infinity && u >= 0 && u <= 1 && v >= 0 && v <= 1 ? half : 0;
      }
      // An edge at the far end binds no margin on its own side, and on a hull it would hide those below it.
      return [us, vs].flatMap(p => [hull(p, hs, u => u < 1), hull(p, hs, u => u > 0)]);
    },
    prepare(view) {
      const { ctx, dpr, ox, kx, oy, ky, theme, left, top, width, height } = view;
      // A point further out than twice the overhang cannot reach the area its mark is cut to.
      const out = 2 * overhang * dpr;
      const trace = (path: Path2D, i: number, grow = 0) => {
        const px = ox + x[i]! * kx;
        const py = oy - y[i]! * ky;
        if (
          !(r[i]! > 0) ||
          px < left - out ||
          px > left + width + out ||
          py < top - out ||
          py > top + height + out
        )
          return;
        const radius = Math.max(0, r[i]! * dpr + grow / near);
        if (!unit) {
          path.moveTo(px + radius, py);
          return path.arc(px, py, radius, 0, TAU);
        }
        for (const [j, [cx, cy]] of round!.entries())
          if (j) path.lineTo(px + cx * radius, py + cy * radius);
          else path.moveTo(px + cx * radius, py + cy * radius);
      };
      const path = new Path();
      for (let i = 0; i < n; i++) trace(path, i);
      const fill = (shape: Path2D, a: number) => {
        ctx.globalAlpha = alpha * a;
        ctx.fillStyle = o.ring ? (o.fill ?? theme.surface) : color;
        ctx.fill(shape);
        if (!o.ring) return;
        ctx.strokeStyle = color;
        ctx.lineWidth = o.ring * dpr;
        ctx.stroke(shape);
      };
      return {
        paint(a, row, rest = 1) {
          if (row === undefined) return fill(path, a);
          fill(path, a * rest);
          const one = new Path();
          trace(one, row);
          fill(one, a);
        },
        select(rows, outline) {
          const some = new Path();
          const edge = new Path();
          for (const i of rows) {
            trace(some, i);
            trace(edge, i, ((o.ring ?? 0) / 2) * dpr);
          }
          fill(some, 1);
          ctx.save();
          ctx.clip(edge);
          ctx.globalAlpha = 1;
          ctx.strokeStyle = outline;
          ctx.lineWidth = 2 * dpr;
          ctx.stroke(edge);
          ctx.restore();
        },
        ...answers(view),
      };
    },
    gl: o.ring ? undefined : { layer: glLayer, from: GL_FROM, prepare: prepareGl },
    release(layer) {
      const buffer = layer && buffers.get(layer.gl);
      if (!buffer) return;
      layer.gl.deleteBuffer(buffer);
      buffers.delete(layer.gl);
    },
  };
}
