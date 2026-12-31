// The slides of a block as triangles (pure; chunkgen.js calls it in the worker): round tubes and open chutes of coloured
// plastic along the line the generator drew (arch-play.js), a flange every metre and a half, a collar at the mouth.
// Everything is drawn twice, from inside and out. The plastic is one white layer: what gives it its colour is
// the light, which has come through it.
import { B, CELL } from './genlib.js';
import { PLASTIC, SEG } from './arch-play.js';
import { DUSK } from './arrival.js';

const AROUND = 20, FLANGE = 5;   // sides of a tube; lengths of SEG between flanges

// the frame of the line at point k: t along it, s to its right, u up from it
export function frameAt(pts, k, o) {
  const n = pts.length / 3, a = Math.max(0, k - 1) * 3, b = Math.min(n - 1, k + 1) * 3;
  let x = pts[b] - pts[a], y = pts[b + 1] - pts[a + 1], z = pts[b + 2] - pts[a + 2];
  const l = Math.hypot(x, y, z); x /= l; y /= l; z /= l;
  const h = Math.hypot(x, z) || 1;
  o.tx = x; o.ty = y; o.tz = z;
  o.sx = -z / h; o.sy = 0; o.sz = x / h;                       // t x up
  o.ux = -x * y / h; o.uy = h; o.uz = -z * y / h;
  return o;
}

// light(x, y, z): r, g, b, flicker there. quad(p, uv, lights, layer, facing): four corners in order, seen from the side they
// go round anticlockwise on; facing: the way out of the plastic at each corner (one vector for a flat piece), so that it is round
// (layer: that of the white plastic on this level)
export function meshSlides(slides, bi, bj, light, quad, layer = PLASTIC) {
  const x0 = bi * B * CELL, z0 = bj * B * CELL, side = B * CELL, F = {}, G = {};
  let lo = 1e9, hi = -1e9;
  for (const s of slides) {
    const { pts, r, tube, colour, glow } = s, n = pts.length / 3;
    const from = tube ? 0 : -1.92, to = tube ? Math.PI * 2 : 1.92, N = tube ? AROUND : 11;
    // a point of ring k (its frame in f), a round from the bottom, `out` further from the middle
    const at = (f, k, a, out) => {
      const c = -Math.cos(a) * (r + out) + r, q = Math.sin(a) * (r + out);
      return [pts[k * 3] + f.ux * c + f.sx * q, pts[k * 3 + 1] + f.uy * c, pts[k * 3 + 2] + f.uz * c + f.sz * q];
    };
    // a band round ring k from angle a to b, w out from the plastic, from t along to t + d
    const ring = (k, a, b, va, vb, f, light4, oA, oB, w, t, d) => {
      const g = (a1, o, u) => { const v = at(f, k, a1, o); return [v[0] + f.tx * u, v[1] + f.ty * u, v[2] + f.tz * u]; };
      const flat = [[0.3, va], [0.3, vb], [0.36, vb], [0.36, va]], t1 = [f.tx, f.ty, f.tz], along = [t1, t1, t1, t1], l = [light4, light4, light4, light4];
      quad([g(a, 0.02, t), g(a, w, t), g(b, w, t), g(b, 0.02, t)], flat, l, layer, along);
      quad([g(a, 0.02, t + d), g(b, 0.02, t + d), g(b, w, t + d), g(a, w, t + d)], flat, l, layer, along);
      quad([g(a, w, t), g(a, w, t + d), g(b, w, t + d), g(b, w, t)], flat, l, layer, [oA, oA, oB, oB]);
    };
    for (let k = 0; k < n - 1; k++) {
      const mx = (pts[k * 3] + pts[k * 3 + 3]) / 2, mz = (pts[k * 3 + 2] + pts[k * 3 + 5]) / 2;
      if (mx < x0 || mx >= x0 + side || mz < z0 || mz >= z0 + side) continue;
      frameAt(pts, k, F); frameAt(pts, k + 1, G);
      lo = Math.min(lo, pts[k * 3 + 4]); hi = Math.max(hi, pts[k * 3 + 1] + 2 * r + 0.1);
      const lit = [k, k + 1].map((q) => {
        const l = light(pts[q * 3], pts[q * 3 + 1] + r, pts[q * 3 + 2]);
        if (!s.own) return l;
        const [y0, y1] = s.own, u = Math.max(0, Math.min(1, (pts[q * 3 + 1] - y0) / (y1 - y0)));   // (from the light there is at y0 to none but its own at y1: arrival.js)
        return l.map((v, j) => v + ((DUSK[j] || 0) - v) * u);
      });
      // (lit from inside, in bands: something hangs in it every few metres)
      const lamp = (q) => glow * (0.16 + 0.5 * Math.pow(0.5 + 0.5 * Math.cos(q * SEG * Math.PI * 2 / 3.6), 2));
      // (w: what is left white of it, on the surface)
      const tint = (q, k1, k2, w) => { const here = lit[q - k], pale = w * (0.3 * here[0] + 0.5 * here[1] + 0.2 * here[2]); return colour.map((c, j) => c * (here[j] * k1 + lamp(q) * k2) + pale).concat(k1 * here[3] * (0.3 + 0.5 * colour[0]) * 0.6); };
      const k1 = tube ? 0.4 : 0.7, inA = tint(k, k1, 1.5, 0.006), inB = tint(k + 1, k1, 1.5, 0.006);
      const outA = tint(k, 0.62, 0.95, 0.01), outB = tint(k + 1, 0.62, 0.95, 0.01);
      const u0 = k / FLANGE, u1 = (k + 1) / FLANGE;
      for (let e = 0; e < N; e++) {
        const a = from + (to - from) * e / N, b = from + (to - from) * (e + 1) / N, va = a * r, vb = b * r;
        const uv = [[u0, va], [u0, vb], [u1, vb], [u1, va]];
        // (in a tube the light comes from over it, whatever side you are on)
        const top = tube ? 0.82 - 0.24 * Math.cos((a + b) / 2) : 1;
        const m = (l) => [l[0] * top, l[1] * top, l[2] * top, l[3] * top];
        const out = (f, an, m2) => { const c = -Math.cos(an) * m2, q = Math.sin(an) * m2; return [f.ux * c + f.sx * q, f.uy * c, f.uz * c + f.sz * q]; };
        const oA = out(F, a, 1), oB = out(F, b, 1), oC = out(G, b, 1), oD = out(G, a, 1);
        const p = [at(F, k, a, 0), at(F, k, b, 0), at(G, k + 1, b, 0), at(G, k + 1, a, 0)];
        quad(p, uv, [m(inA), m(inA), m(inB), m(inB)], layer, [oA, oB, oC, oD]);
        const q = [at(F, k, a, 0.02), at(G, k + 1, a, 0.02), at(G, k + 1, b, 0.02), at(F, k, b, 0.02)];
        quad(q, [uv[0], uv[3], uv[2], uv[1]], [m(outA), m(outB), m(outB), m(outA)], layer, [oA, oD, oC, oB]);
        // a flange
        if (k && k % FLANGE === 0) ring(k, a, b, va, vb, F, outA, oA, oB, 0.06, 0, 0.16);
      }
      // the mouth: a frame on either face of the panel it goes through, closing the corners of the hole (which is two cells wide,
      // arch-play.js `DOORWAY`), all the way round even where it is only a trough
      if (k === 0) for (let e = 0; e < 16; e++) {
        const a = e / 16 * Math.PI * 2, b = (e + 1) / 16 * Math.PI * 2, out = (an) => [F.sx * Math.sin(an), -Math.cos(an), F.sz * Math.sin(an)];
        for (const [t, d] of s.rims ? s.rims.map((t) => [t, 0.05]) : [[-0.05, 0.08], [0.46, 0.08]]) ring(0, a, b, a * r, b * r, F, tint(0, 0.62, 0.95, 0.01), out(a), out(b), 0.27, t, d);
      }
      if (!tube) for (const e of [-1, 1]) {   // the rolled edge of a chute
        const a = 1.92 * e, S = 6;
        for (let c = 0; c < S; c++) {
          const ring = (f, k1, h) => { const m = at(f, k1, a, 0.045), an = h * Math.PI * 2 / S, co = Math.cos(an) * 0.05, si = Math.sin(an) * 0.05; return [m[0] + f.sx * co + f.ux * si, m[1] + f.uy * si, m[2] + f.sz * co + f.uz * si]; };
          const face = (f, h) => { const an = h * Math.PI * 2 / S, co = Math.cos(an), si = Math.sin(an); return [f.sx * co + f.ux * si, f.uy * si, f.sz * co + f.uz * si]; };
          quad([ring(F, k, c), ring(F, k, c + 1), ring(G, k + 1, c + 1), ring(G, k + 1, c)], [[0.3, 0], [0.3, 0.1], [0.5, 0.1], [0.5, 0]], [outA, outA, outB, outB], layer, [face(F, c), face(F, c + 1), face(G, c + 1), face(G, c)]);
        }
      }
    }
  }
  return [lo, hi];
}
