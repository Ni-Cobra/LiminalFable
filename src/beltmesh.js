// The belts of a block as triangles (pure; chunkgen.js calls it in the worker): the moving surface, and for a baggage belt its steel
// edges and what it stands on. Nothing of it moves: how fast a face runs goes with it (`aInfo.w`, from RUNS down: there is no water
// there), and the shader runs the picture on it past (materials.js).
import { B, CELL } from './genlib.js';
import { LIP, BED } from './belts.js';

export const BELT = 6, TREAD = 7, STEEL = 10;   // layers (textures.js `terminal`)
export const RUNS = -2e4;                       // aInfo.w of a face running at v m/s: RUNS - 1000 v

// light(x, y, z): r, g, b, flicker there. quad(p, uv, lights, layer, w): four corners, seen from the side they go round anticlockwise on
export function meshBelts(belts, bi, bj, light, quad) {
  const S = B * CELL, mine = (x, z) => Math.floor(x / S) === bi && Math.floor(z / S) === bj;
  let lo = 1e9, hi = -1e9;
  for (const b of belts) {
    const P = b.pts, n = P.length / 3 - 1;
    // across: a point `u` to the right of point k and `h` over the surface
    const dir = (k) => {
      const a = b.loop ? (k + n - 1) % n : Math.max(0, k - 1), c = b.loop ? (k % n) + 1 : Math.min(n, k + 1);
      const x = P[c * 3] - P[a * 3], z = P[c * 3 + 2] - P[a * 3 + 2], l = Math.hypot(x, z);
      return [x / l, z / l];
    };
    const at = (k, [tx, tz], u, h) => [P[k * 3] - tz * u, P[k * 3 + 1] + h, P[k * 3 + 2] + tx * u];
    const w = RUNS - 1000 * b.v, still = RUNS, H = b.half, R = b.walk ? H : H - LIP;
    for (let k = 0; k < n;) {
      // as long as it goes straight on, one piece (never over the edge of a block, nor more than two metres: it is lit at its ends)
      let e = k + 1;
      const t0 = dir(k), m = (j) => mine((P[j * 3] + P[j * 3 + 3]) / 2, (P[j * 3 + 2] + P[j * 3 + 5]) / 2), slope = P[k * 3 + 4] - P[k * 3 + 1];
      const own = m(k);
      while (e < n && e - k < 8 && m(e) === own && Math.abs(P[e * 3 + 4] - P[e * 3 + 1] - slope) < 1e-6) { const t = dir(e + 1 > n ? n : e + 1), q = dir(e); if (Math.abs(t[0] - t0[0]) + Math.abs(t[1] - t0[1]) > 1e-3 || Math.abs(q[0] - t0[0]) + Math.abs(q[1] - t0[1]) > 1e-3) break; e++; }
      if (!own) { k = e; continue; }
      const t1 = dir(e), c0 = at(k, t0, 0, .5), c1 = at(e, t1, 0, .5), l0 = light(c0[0], c0[1], c0[2]), l1 = light(c1[0], c1[1], c1[2]), L = [l0, l1, l1, l0];
      const s0 = k * b.d, s1 = e * b.d, dark = (l, f) => l.map((v) => v * f);
      quad([at(k, t0, -R, .004), at(e, t1, -R, .004), at(e, t1, R, .004), at(k, t0, R, .004)].reverse(), [[-R, s0], [-R, s1], [R, s1], [R, s0]].reverse(), [...L].reverse(), b.walk ? TREAD : BELT, w);
      lo = Math.min(lo, P[k * 3 + 1] - 1, P[e * 3 + 1] - 1); hi = Math.max(hi, P[k * 3 + 1] + 1, P[e * 3 + 1] + 1);
      if (!b.walk) for (const q of [-1, 1]) {
        const flip = (a) => (q > 0 ? [...a].reverse() : a);
        // the edge: up from the rubber, over, and down to the floor
        const strip = (u0, h0, u1, h1, ha0, ha1, f0, f1) => {
          const p = [at(k, t0, q * u0, h0[0]), at(e, t1, q * u0, h0[1]), at(e, t1, q * u1, h1[1]), at(k, t0, q * u1, h1[0])];
          quad(flip(p).reverse(), flip([[s0, ha0], [s1, ha0], [s1, ha1], [s0, ha1]]).reverse(), flip([dark(l0, f0), dark(l1, f0), dark(l1, f1), dark(l0, f1)]).reverse(), STEEL, still);
        };
        const foot = (j) => (b.floor + 2.75 > P[j * 3 + 1] ? b.floor - P[j * 3 + 1] : -BED - .015), f0 = foot(k), f1 = foot(e);
        strip(R, [0, 0], R, [.035, .035], 0, .05, .5, .8);
        strip(R, [.035, .035], H, [.035, .035], .05, .1, 1, 1);
        strip(H, [.035, .035], H, [-.1, -.1], .1, .24, .9, .8);
        strip(H, [-.1, -.1], H - .04, [-.1, -.1], .1, .14, .4, .3);
        strip(H - .04, [-.1, -.1], H - .04, [f0, f1], .24, 1, .62, .26);
      }
      // underneath, where it hangs in the air
      if (!b.walk && b.floor + 2.75 <= P[k * 3 + 1]) quad([at(k, t0, -H, -BED - .015), at(e, t1, -H, -BED - .015), at(e, t1, H, -BED - .015), at(k, t0, H, -BED - .015)], [[-H, s0], [-H, s1], [H, s1], [H, s0]], L.map((l) => dark(l, .35)), STEEL, still);
      k = e;
    }
    // its ends: a roller's worth of steel down to the floor
    if (!b.walk && !b.loop) for (const [k, q] of [[0, -1], [n, 1]]) {
      const t = dir(k), x = P[k * 3], z = P[k * 3 + 2];
      if (!mine(x - q * t[0] * .1, z - q * t[1] * .1)) continue;
      const l = light(x + q * t[0] * .3, P[k * 3 + 1] + .5, z + q * t[1] * .3), f = b.floor + 2.75 > P[k * 3 + 1] ? b.floor - P[k * 3 + 1] : -BED, d = l.map((v) => v * .5);
      const p = [at(k, t, -H, .035), at(k, t, H, .035), at(k, t, H, f), at(k, t, -H, f)], uv = [[-H, 0], [H, 0], [H, .4], [-H, .4]], li = [l, l, d, d];
      if (q > 0) quad(p.reverse(), uv.reverse(), li.reverse(), STEEL, still); else quad(p, uv, li, STEEL, still);
    }
  }
  return [lo, hi];
}
