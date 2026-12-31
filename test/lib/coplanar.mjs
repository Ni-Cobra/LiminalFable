// Faces of a block's mesh that lie in one place and look the same way: whichever of them is drawn last there changes from frame to frame (z-fighting).
// Strips of wall overlap by a millimetre or two on purpose (`lap`, chunkgen.js): what is no wider than `thin` does not count.
// parts: the sides of the boxes that props and trim are put together from as well (code -1), where one of them lies in a wall or a floor, or in another.
// Returns [{ area (m2), at, codes }], the largest first. `slack`: how far apart (m) two planes may be and still fight
import { INSTANCE_FLOATS } from '../../src/details.js';
const cut = (P, a, b) => {   // the part of polygon P on the left of the line from a to b
  const out = [], side = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  for (let k = 0; k < P.length; k++) {
    const p = P[k], q = P[(k + 1) % P.length], s = side(p), t = side(q);
    if (s >= 0) out.push(p);
    if (s * t < 0) { const u = s / (s - t); out.push([p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]); }
  }
  return out;
};
const areaOf = (P) => { let s = 0; for (let k = 0; k < P.length; k++) { const p = P[k], q = P[(k + 1) % P.length]; s += p[0] * q[1] - q[0] * p[1]; } return s / 2; };
export function coplanar(c, { slack = .0025, least = .002, thin = .004, parts = false } = {}) {
  // (reckoned from a corner of the block: far from the middle of the world the plane of a small triangle is not exact enough)
  const planes = new Map(), found = [], O = [c.bi * 24, 0, c.bj * 24];
  const look = (P, code) => {
    const u = P[1].map((v, k) => v - P[0][k]), v = P[2].map((q, k) => q - P[0][k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n);
    if (l < 1e-4) return;
    const m = n.map((q) => q / l), ax = Math.abs(m[0]) > .7 ? 0 : Math.abs(m[1]) > .7 ? 1 : Math.abs(m[2]) > .5 ? 2 : Math.abs(m[0]) > Math.abs(m[2]) ? 0 : 2, d = m[0] * P[0][0] + m[1] * P[0][1] + m[2] * P[0][2];
    const flat = P.map((p) => (ax === 0 ? [p[1], p[2]] : ax === 1 ? [p[2], p[0]] : [p[0], p[1]])); if (m[ax] < 0) flat.reverse();
    const t = { flat, m, d, k: Math.abs(m[ax]), code, at: P[0] }, x0 = Math.min(...flat.map((p) => p[0])), x1 = Math.max(...flat.map((p) => p[0])), y0 = Math.min(...flat.map((p) => p[1])), y1 = Math.max(...flat.map((p) => p[1]));
    const near = new Set(), D = Math.round(d / .01), key = m.map((q) => Math.round(q * 50)).join();
    for (let y = Math.floor(y0); y <= y1; y++) for (let x = Math.floor(x0); x <= x1; x++) for (const e of [-1, 0, 1]) {
      const id = `${key}/${D + e}/${x}/${y}`, had = planes.get(id);
      if (had) for (const q of had) near.add(q);
      if (!e) had ? had.push(t) : planes.set(id, [t]);
    }
    for (const q of near) {
      if (Math.abs(m[0] * (q.at[0] - P[0][0]) + m[1] * (q.at[1] - P[0][1]) + m[2] * (q.at[2] - P[0][2])) > slack || q.m[0] * m[0] + q.m[1] * m[1] + q.m[2] * m[2] < .9999) continue;
      let S = t.flat; for (let k = 0; k < 3 && S.length; k++) S = cut(S, q.flat[k], q.flat[(k + 1) % 3]);
      const a = S.length > 2 ? areaOf(S) / t.k : 0;
      const wide = S.reduce((s, p) => Math.max(s, ...S.map((q) => Math.hypot(p[0] - q[0], p[1] - q[1]))), 1e-9);
      if (a > least && a / wide > thin) found.push({ area: a, at: t.at.map((v, k) => +(v + O[k]).toFixed(2)), codes: [q.code, t.code], n: m.map((v) => +v.toFixed(2)) });
    }
  };
  for (let i = 0, n = c.near ? c.near[1] : c.index.length; i < n; i += 3) look([0, 1, 2].map((k) => { const n = c.index[i + k] * 3; return [c.pos[n] - O[0], c.pos[n + 1], c.pos[n + 2] - O[2]]; }), c.info[c.index[i] * 4]);
  if (parts) for (let i = 0, a = c.boxes; i < a.length; i += INSTANCE_FLOATS) {
    const [x, y, z, w, h, d, p, q, r, s] = a.subarray(i, i + 10), half = [w / 2, h / 2, d / 2];
    const at = (v) => { const [e, f, g] = v.map((t, k) => t * half[k]), tx = 2 * (q * g - r * f), ty = 2 * (r * e - p * g), tz = 2 * (p * f - q * e); return [x - O[0] + e + s * tx + q * tz - r * ty, y + f + s * ty + r * tx - p * tz, z - O[2] + g + s * tz + p * ty - q * tx]; };
    for (let ax = 0; ax < 3; ax++) for (const w1 of [-1, 1]) {
      const c4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([m, n]) => { const v = [0, 0, 0]; v[ax] = w1; v[(ax + 1) % 3] = m * w1; v[(ax + 2) % 3] = n; return at(v); });
      look([c4[0], c4[1], c4[2]], -1); look([c4[0], c4[2], c4[3]], -1);
    }
  }
  return found.sort((a, b) => b.area - a.area);
}
// node test/lib/coplanar.mjs <level> [seeds] [blocks round the start, each way] [parts]: where it happens, by archetype
if (process.argv[1]?.endsWith('coplanar.mjs')) {
  const { World } = await import('../../src/worldgen.js'), { buildChunk } = await import('../../src/chunkgen.js'), sum = {};
  for (const seed of (process.argv[3] || '1234').split(',').map(Number)) {
    const w = new World(+process.argv[2], seed), [a, b] = w.startBlock, n = +(process.argv[4] || 3);
    for (let j = b - n; j <= b + n; j++) for (let i = a - n; i <= a + n; i++) {
      const z = w.zoneAt(i, j), bad = coplanar(buildChunk(w, i, j), { parts: process.argv[5] === 'parts' }), s = sum[z.arch] ||= { blocks: 0, bad: 0, area: 0, worst: null };
      s.blocks++; if (bad.length) { s.bad++; for (const q of bad) s.area += q.area; if (!s.worst || bad[0].area > s.worst.area) s.worst = { ...bad[0], block: [seed, i, j] }; }
    }
  }
  for (const [k, s] of Object.entries(sum)) console.log(k.padEnd(12), `${s.bad} of ${s.blocks} blocks, ${s.area.toFixed(2)} m2`, s.worst ? JSON.stringify(s.worst) : '');
}
