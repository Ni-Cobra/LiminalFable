// The slides of a block as triangles (pure; chunkgen.js calls it in the worker): round tubes and open chutes of coloured
// plastic along the line the generator drew (arch-play.js), a flange every metre and a half, a collar at the mouth.
// Everything is drawn twice, from inside and out. The plastic is one white layer: what gives it its colour is
// the light, which has come through it.
import { B, CELL } from './genlib.js';
import { PLASTIC, SEG } from './arch-play.js';

const AROUND = 16, FLANGE = 5;   // sides of a tube; lengths of SEG between flanges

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

// light(x, y, z): r, g, b, flicker there. quad(p, uv, lights): four corners in order, seen from the side they go round
// anticlockwise on
export function meshSlides(slides, bi, bj, light, quad) {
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
    for (let k = 0; k < n - 1; k++) {
      const mx = (pts[k * 3] + pts[k * 3 + 3]) / 2, mz = (pts[k * 3 + 2] + pts[k * 3 + 5]) / 2;
      if (mx < x0 || mx >= x0 + side || mz < z0 || mz >= z0 + side) continue;
      frameAt(pts, k, F); frameAt(pts, k + 1, G);
      lo = Math.min(lo, pts[k * 3 + 4]); hi = Math.max(hi, pts[k * 3 + 1] + 2 * r + 0.1);
      const lit = [k, k + 1].map((q) => light(pts[q * 3], pts[q * 3 + 1] + r, pts[q * 3 + 2]));
      // (lit from inside, in bands: something hangs in it every few metres)
      const lamp = (q) => glow * (0.16 + 0.5 * Math.pow(0.5 + 0.5 * Math.cos(q * SEG * Math.PI * 2 / 3.6), 2));
      // (w: what is left white of it, on the surface)
      const tint = (q, k1, k2, w) => { const here = lit[q - k], pale = w * (0.3 * here[0] + 0.5 * here[1] + 0.2 * here[2]); return colour.map((c, j) => c * (here[j] * k1 + lamp(q) * k2) + pale).concat(k1 * here[3] * (0.3 + 0.5 * colour[0]) * 0.6); };
      const k1 = tube ? 0.4 : 0.85, inA = tint(k, k1, 1.5, 0.012), inB = tint(k + 1, k1, 1.5, 0.012);
      const outA = tint(k, 0.8, 0.95, 0.035), outB = tint(k + 1, 0.8, 0.95, 0.035);
      const u0 = k / FLANGE, u1 = (k + 1) / FLANGE;
      for (let e = 0; e < N; e++) {
        const a = from + (to - from) * e / N, b = from + (to - from) * (e + 1) / N, va = a * r, vb = b * r;
        const uv = [[u0, va], [u0, vb], [u1, vb], [u1, va]];
        // (in a tube the light comes from over it, whatever side you are on)
        const top = tube ? 0.82 - 0.24 * Math.cos((a + b) / 2) : 1;
        const m = (l) => [l[0] * top, l[1] * top, l[2] * top, l[3] * top];
        const p = [at(F, k, a, 0), at(F, k, b, 0), at(G, k + 1, b, 0), at(G, k + 1, a, 0)];
        quad(p, uv, [m(inA), m(inA), m(inB), m(inB)], PLASTIC);
        const q = [at(F, k, a, 0.02), at(G, k + 1, a, 0.02), at(G, k + 1, b, 0.02), at(F, k, b, 0.02)];
        quad(q, [uv[0], uv[3], uv[2], uv[1]], [m(outA), m(outB), m(outB), m(outA)], PLASTIC);
        // a flange (or, the first of all, a collar wide enough to close the corners of the hole it comes through)
        if (k % FLANGE === 0) {
          const w = k ? 0.06 : 0.27, d = 0.16, g = (f, a1, o, t) => { const v = at(f, k, a1, o); return [v[0] + f.tx * t, v[1] + f.ty * t, v[2] + f.tz * t]; };
          const l = m(outA), flat = [[0.3, va], [0.3, vb], [0.36, vb], [0.36, va]], t0 = k ? 0 : 0.36;
          quad([g(F, a, 0.02, t0), g(F, a, w, t0), g(F, b, w, t0), g(F, b, 0.02, t0)], flat, [l, l, l, l], PLASTIC);
          quad([g(F, a, 0.02, t0 + d), g(F, b, 0.02, t0 + d), g(F, b, w, t0 + d), g(F, a, w, t0 + d)], flat, [l, l, l, l], PLASTIC);
          quad([g(F, a, w, t0), g(F, a, w, t0 + d), g(F, b, w, t0 + d), g(F, b, w, t0)], flat, [l, l, l, l], PLASTIC);
        }
      }
      if (!tube) for (const e of [-1, 1]) {   // the rolled edge of a chute
        const a = 1.92 * e, S = 6;
        for (let c = 0; c < S; c++) {
          const ring = (f, k1, h) => { const m = at(f, k1, a, 0.045), an = h * Math.PI * 2 / S, co = Math.cos(an) * 0.05, si = Math.sin(an) * 0.05; return [m[0] + f.sx * co + f.ux * si, m[1] + f.uy * si, m[2] + f.sz * co + f.uz * si]; };
          quad([ring(F, k, c), ring(F, k, c + 1), ring(G, k + 1, c + 1), ring(G, k + 1, c)], [[0.3, 0], [0.3, 0.1], [0.5, 0.1], [0.5, 0]], [outA, outA, outB, outB], PLASTIC);
        }
      }
    }
  }
  return [lo, hi];
}
