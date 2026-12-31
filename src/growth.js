// What grows, or was made to look as if it did (pure: the generator plants it, chunkgen.js has it meshed in the worker): the
// trees of the gardens, the ragged edge of their hedges, the sand; and what else in a room is painted by the vertex and not out of a
// texture: a blackboard that has been wiped, a sheet of paper on a wall.
//
// They are triangles in the mesh of their block, with their light in the vertices like everything else there: no draw call, no
// transparency, nothing cut out of a picture. A crown is a handful of lumps, and a few dozen sprays of leaves
// that stand off them, four corners each: it is the sprays that make it a tree against the light. Is it real? It has a trunk that goes
// through the ceiling, and leaves that shine a little and are all the same age.
//
// `c.grown` (genlib.js) is a list of { k, x, y, z, ... } in metres of the world:
//   tree    form, R (its crown), h (floor to the middle of that), r (its trunk), top (the ceiling: whatever is over it is cut off flat), seed, tint
//   hedges  (once to a zone) every cell floored with LEAF is the top of a hedge
//   sand    x0, z0, x1, z1: over the floor at y
//   sheet   a flat piece w by h, from (x, y, z) along (ux, uz): a picture (`pic`), or a board (`chalk`)
import { B, CELL } from './genlib.js';
import { makeRng, hash, frand, vnoise } from './rng.js';
import { piece } from './setpieces.js';
import { groundOf } from './relief.js';

export const LEAF = 10, GRASS = 23;            // layers (textures.js `playground`)
const BARK = 20, PALE = 5, DARK = 9, PICTURE = 11;
const PI = Math.PI, TAU = 2 * PI, SIDE = B * CELL;
// greens, as a tint of the leaves: the light goes with them
const TINTS = [[1, 1, 1], [1.12, 1.08, .8], [.8, .98, 1.05], [1.25, 1.12, .78], [.86, .92, .8]];

// ------------------------------------------------------------------------------------------
// Planting. (x, z): the cell its trunk stands in (or the first of the four, if it is thick); false if there is no room.
// o: form ('broad' | 'ball' | 'cone' | 'trunk' | 'bare'), R, h, thick, near (it may stand this close to something: cells)
// ------------------------------------------------------------------------------------------
export function plant(c, r, x, z, o = {}) {
  const n = o.thick ? 2 : 1, e = o.near ?? 2, i = c.inb(x, z) ? c.i(x, z) : -1;
  if (i < 0 || c.F[i] > 5000) return false;
  const y = c.F[i], floor = c.fm[i];
  for (let v = z - e; v < z + n + e; v++) for (let u = x - e; u < x + n + e; u++) {
    if (!c.inb(u, v) || u < 1 || v < 1) return false;
    const j = c.i(u, v);
    if (Math.abs(c.F[j] - y) > .01 || c.keep[j] || (c.decks && c.decks[0].F[j] < 5000)) return false;
  }
  const top = c.C[i], room = top - y, form = o.form || r.weighted([['broad', 60], ['ball', 14], ['cone', 14], ['bare', 6]]);
  const R = o.R || (form === 'broad' ? r.range(1.5, 2.3) : form === 'ball' ? r.range(.7, 1.05) : form === 'cone' ? r.range(.7, 1.1) : r.range(1.5, 2.2));
  // (its leaves begin over your head, or the ceiling is so low that they are in it)
  const h = o.h || (form === 'broad' ? Math.max(2.3 + .45 * R, Math.min(room - .1 * R, r.range(3, 3.9))) : form === 'ball' ? r.range(2.1, 2.7) : r.range(1.9, 2.5));
  const X = (c.gx0 + x + n / 2) * CELL, Z = (c.gz0 + z + n / 2) * CELL, wet = c.bal && c.bal[i] > y ? c.bal[i] - y : 0;
  c.grown.push({ k: 'tree', form, x: X, y, z: Z, R, h: h + wet, r: o.thick ? r.range(.3, .42) : r.range(.13, .2) * (form === 'ball' || form === 'cone' ? .55 : 1), top, seed: r.int(0, 1e9), tint: r.weighted([[0, 40], [1, 22], [2, 18], [3, 8], [4, 14]]), wet });
  // (no lamp in the middle of its leaves)
  if (form !== 'trunk' && y + h + wet + .6 * R > top) c.pending = c.pending.filter((l) => l.ghost || Math.hypot(l.x + l.w / 2 - x, l.z + l.d / 2 - z) * CELL > .75 * R + .5);
  const tall = Math.min(2.4 + wet, room - .2);
  piece(c, 'trunk', [x, z], [x + n - 1, z + n - 1], [0, 1], y, tall, floor);
  for (let v = z; v < z + n; v++) for (let u = x; u < x + n; u++) c.F[c.i(u, v)] += tall;
  return true;
}

// ------------------------------------------------------------------------------------------
// The mesh. put(V, T, layer): V a list of [x, y, z, u, v, r, g, b, a], T three numbers to a triangle. light(x, y, z): r, g, b, flicker.
// ------------------------------------------------------------------------------------------
// a ball of 80 triangles
const BALL = (() => {
  const g = (1 + Math.sqrt(5)) / 2, V = [[-1, g, 0], [1, g, 0], [-1, -g, 0], [1, -g, 0], [0, -1, g], [0, 1, g], [0, -1, -g], [0, 1, -g], [g, 0, -1], [g, 0, 1], [-g, 0, -1], [-g, 0, 1]].map((v) => { const l = Math.hypot(...v); return v.map((a) => a / l); });
  const T0 = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1], T = [], mid = new Map();
  const half = (a, b) => { const k = Math.min(a, b) * 100 + Math.max(a, b); if (!mid.has(k)) { const v = V[a].map((q, j) => q + V[b][j]), l = Math.hypot(...v); mid.set(k, V.push(v.map((q) => q / l)) - 1); } return mid.get(k); };
  for (let k = 0; k < T0.length; k += 3) { const [a, b, c] = T0.slice(k, k + 3), p = half(a, b), q = half(b, c), s = half(c, a); T.push(a, p, s, p, b, q, s, q, c, p, q, s); }
  return { V, T };
})();

export function meshGrown(grown, bi, bj, light, put, reg) {
  const mine = (x, z) => Math.floor(x / SIDE) === bi && Math.floor(z / SIDE) === bj;
  let lo = 1e9, hi = -1e9;
  const out = (V, T, layer) => { for (const v of V) { if (v[1] < lo) lo = v[1]; if (v[1] > hi) hi = v[1]; } put(V, T, layer); };
  for (const g of grown) {
    if (g.k === 'tree') { if (Math.abs(g.x - (bi + .5) * SIDE) < SIDE / 2 + 4 && Math.abs(g.z - (bj + .5) * SIDE) < SIDE / 2 + 4) tree(g, mine, light, out, (x, z) => { const h = groundOf(reg, Math.floor(x / CELL) - reg.x0 + (Math.floor(z / CELL) - reg.z0) * reg.w, x, z); return Math.abs(h - g.y) < .5 ? h : g.y; }); }
    else if (g.k === 'hedges') hedges(bi, bj, light, out, reg);
    else if (g.k === 'sand') sand(g, bi, bj, light, out);
    else if (mine(g.x + g.ux * g.w / 2 + g.nx * .1, g.z + g.uz * g.w / 2 + g.nz * .1)) sheet(g, light, out);
  }
  return [lo, hi];
}
// how much of the light a crown takes from the floor under it, at (x, z)
export function shade(grown, x, z) {
  let s = 1;
  for (const g of grown) if (g.k === 'tree' && g.form !== 'trunk') {
    const d = Math.hypot(x - g.x, z - g.z) / (g.R * (g.form === 'broad' ? 1.25 : 1.5));
    if (d < 1) s *= 1 - (g.form === 'bare' ? .16 : .44) * (1 - d * d) * (.8 + .4 * vnoise(g.seed & 1023, x * 2.3, z * 2.3));
  }
  return s;
}

const mul = (l, k, t = [1, 1, 1]) => [l[0] * k * t[0], l[1] * k * t[1], l[2] * k * t[2], l[3] * k];

// A spray: one flat bent leaf shape, four corners, seen from both sides. p: where it grows from, d: which way it points, n: which way it faces
function spray(V, T, p, d, n, len, wide, l, k0, k1, uv) {
  const s = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]], b = V.length, m = len * .42, w = wide / 2, up = len * .1;
  const at = (a, q, o) => [p[0] + d[0] * a + s[0] * q + n[0] * o, p[1] + d[1] * a + s[1] * q + n[1] * o, p[2] + d[2] * a + s[2] * q + n[2] * o];
  V.push([...at(0, 0, 0), uv[0], uv[1], ...mul(l, k0)], [...at(m, -w, up), uv[0] - w, uv[1] + m, ...mul(l, (k0 + k1) / 2)], [...at(len, 0, -up), uv[0], uv[1] + len, ...mul(l, k1)], [...at(m, w, up), uv[0] + w, uv[1] + m, ...mul(l, (k0 + k1) / 2)]);
  T.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 2, b + 1, b, b + 3, b + 2);
}
const unit3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

// a round thing that gets thinner along a line of points [x, y, z, radius]
function tube(P, sides, l, tint, out, own) {
  if (!own(P[0][0], P[0][2])) return;
  const V = [], T = [];
  let along = 0;
  P.forEach((p, k) => {
    const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], d = unit3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const s = unit3(Math.abs(d[1]) > .9 ? [1, -d[0] / d[1], 0] : [d[2], 0, -d[0]]), u = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]];
    if (k) along += Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]);
    for (let e = 0; e <= sides; e++) {
      const w = e / sides * TAU, co = Math.cos(w) * p[3], si = Math.sin(w) * p[3];
      V.push([p[0] + s[0] * co + u[0] * si, p[1] + s[1] * co + u[1] * si, p[2] + s[2] * co + u[2] * si, e / sides * Math.max(.25, TAU * P[0][3] * 1.6), along * .8, ...mul(l(p, w), 1, tint)]);
      if (k && e) { const n = sides + 1, q = (k - 1) * n + e - 1; T.push(q, q + n, q + 1, q + 1, q + n, q + n + 1); }
    }
  });
  // (whichever way round they came out, they are wanted from outside)
  const [a, b, c] = [V[T[0]], V[T[1]], V[T[2]]], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  if ((uy * vz - uz * vy) * (a[0] - P[0][0]) + (uz * vx - ux * vz) * (a[1] - P[0][1]) + (ux * vy - uy * vx) * (a[2] - P[0][2]) < 0) for (let k = 0; k < T.length; k += 3) [T[k + 1], T[k + 2]] = [T[k + 2], T[k + 1]];
  out(V, T, BARK);
}
// a ragged patch flat on a floor (up 1) or a ceiling (-1)
function patch(x, y, z, R, up, layer, l, tint, r, out) {
  const V = [[x, y, z, 0, 0, ...mul(l, 1, tint)]], T = [], n = 9;
  for (let k = 0; k < n; k++) { const a = k / n * TAU, q = R * r.range(.82, 1.15); V.push([x + q * Math.cos(a), y, z + q * Math.sin(a), Math.cos(a) * q, Math.sin(a) * q, ...mul(l, .8, tint)]); const e = 1 + (k + 1) % n; up > 0 ? T.push(0, e, k + 1) : T.push(0, k + 1, e); }
  out(V, T, layer);
}

const BARKS = [[.5, .46, .42], [.62, .6, .55], [.42, .34, .27], [.72, .7, .64]];
function tree(g, mine, light, out, ground) {
  const r = makeRng(g.seed), { x, y, z, R, form, top } = g, base = TINTS[g.tint], bark = BARKS[r.int(0, 3)];
  // the light round it: it stands in its own shadow, so ask a little way off
  const L = [0, 0, 0, 0];
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, l = light(x + Math.cos(a) * .9 * Math.max(.8, R * .6), y + .5, z + Math.sin(a) * .9 * Math.max(.8, R * .6)); for (let j = 0; j < 4; j++) L[j] += l[j] / 6; }
  const end = form === 'trunk' || form === 'bare' ? top + .05 : y + g.h, lean = form === 'ball' || form === 'cone' ? .02 : form === 'trunk' ? .05 : .13, wx = r.range(-lean, lean), wz = r.range(-lean, lean), kx = r.range(-lean, lean), kz = r.range(-lean, lean), tall = end - y;
  const at = (t) => [x + (wx * t + kx * Math.sin(t * PI)) * Math.min(tall, 4) * .5, y + tall * t, z + (wz * t + kz * Math.sin(t * PI)) * Math.min(tall, 4) * .5];
  // the trunk, wider at its foot
  const P = [], n = form === 'ball' ? 3 : 6;
  for (let k = 0; k <= n; k++) { const t = k / n; P.push([...at(t), g.r * (1 - .42 * t * Math.min(1, tall / 4) + .5 * Math.exp(-tall * t / .16))]); }
  const lit = (p, w) => mul(L, (.62 + .2 * Math.cos(w + g.seed)) * (form === 'broad' ? 1 - .45 * Math.max(0, Math.min(1, (p[1] - y - g.h + 1.5 * R) / R)) : 1));
  tube(P, g.r > .25 ? 10 : 7, lit, bark, out, mine);
  if (mine(x, z)) {
    if (!g.wet) patch(x, y + .017, z, g.r * 1.5 + .22, 1, BARK, mul(L, .42), [.6, .46, .34], r, (V, T, layer) => out(V.map(([a, , b, ...more]) => [a, ground(a, b) + .034, b, ...more]), T, layer));   // the hole in the grass, and what it stands in
    if (form === 'trunk' || form === 'bare') { const q = at(1); patch(q[0], top - .014, q[2], g.r * (form === 'trunk' ? 1.05 : .75) + .12, -1, DARK, mul(L, .5), [1, 1, 1], r, out); }
  }
  const branch = (from, to, r0, r1, own = mine) => { const m = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - .12 * Math.hypot(to[0] - from[0], to[2] - from[2]), (from[2] + to[2]) / 2]; tube([[...from, r0], [...m, (r0 + r1) / 2], [...to, r1]], 5, lit, bark, out, own); };
  if (form === 'trunk') {   // what it has of branches, just under the ceiling and through it
    for (let k = r.int(1, 3); k > 0; k--) { const a = r.range(0, TAU), t = r.range(.68, .84), q = at(t); branch(q, [q[0] + Math.sin(a) * .9, top + .05, q[2] + Math.cos(a) * .9], g.r * .45, g.r * .3); if (mine(x, z)) patch(q[0] + Math.sin(a) * .9, top - .016 - .004 * k, q[2] + Math.cos(a) * .9, g.r * .4 + .1, -1, DARK, mul(L, .5), [1, 1, 1], r, out); }
    // (the rest of it is up there: some of its leaves hang down through the hole)
    if (mine(x, z) && r() < .6) {
      const V = [], T = [], q = at(1);
      for (let k = r.int(5, 11); k > 0; k--) { const a = r.range(0, TAU), d = unit3([Math.sin(a), -r.range(.8, 2.4), Math.cos(a)]), e = g.r * r.range(.75, 1.1) + .06, n = unit3([Math.sin(a) * -d[1], Math.hypot(d[0], d[2]), Math.cos(a) * -d[1]]), one = r.range(.6, 1); spray(V, T, [q[0] + Math.sin(a) * e, top - .02, q[2] + Math.cos(a) * e], d, n, r.range(.22, .46), r.range(.14, .26), mul(L, 1, base), .4 * one, .85 * one, [r.range(0, 2), r.range(0, 2)]); }
      out(V, T, LEAF);
    }
    return;
  }
  if (form === 'bare') {    // no leaves at all
    const grow = (p, d, len, rad, deep) => {
      const q = [p[0] + d[0] * len, Math.min(top + .02, p[1] + d[1] * len), p[2] + d[2] * len];
      branch(p, q, rad, rad * .55, () => mine(x, z));
      if (deep < 3 && q[1] < top) for (let k = 0; k < (deep ? 2 : 3); k++) { const a = r.range(0, TAU), s = r.range(.45, .85); grow(q, unit3([d[0] + Math.sin(a) * s, d[1] + .1, d[2] + Math.cos(a) * s]), len * r.range(.62, .8), rad * .55, deep + 1); }
    };
    for (let k = 0; k < 6; k++) { const a = k * 2.4 + g.seed, t = .38 + k * .09, q = at(t); grow(q, unit3([Math.sin(a) * .8, .62, Math.cos(a) * .8]), R * .42, g.r * .5, 1); }
    return;
  }
  // ---- the lumps: [x, y, z, across, up]
  const [cx, cy, cz] = at(1), S = [];
  if (form === 'ball') S.push([cx, cy, cz, R, R * .96]);
  else if (form === 'cone') { const H = R * r.range(3, 4.2), foot = y + r.range(.35, .6); for (let k = 0; k < 4; k++) { const t = k / 4; S.push([x + wx * t, foot + H * (.17 + .72 * t), z + wz * t, R * (1 - .22 * k), H * .21]); } }
  else {
    S.push([cx, cy + .05 * R, cz, R * .66, R * .56]);
    const m = r.int(4, 6), a0 = r.range(0, TAU);
    for (let k = 0; k < m; k++) { const a = a0 + (k + r.range(-.2, .2)) / m * TAU, d = R * r.range(.5, .68), q = R * r.range(.36, .5); S.push([cx + d * Math.cos(a), cy + R * r.range(-.2, .26), cz + d * Math.sin(a), q, q * r.range(.72, .9)]); }
    for (let k = 0; k < 2; k++) { const a = r.range(0, TAU), q = R * r.range(.36, .46); S.push([cx + R * .26 * Math.cos(a), cy + R * r.range(.42, .6), cz + R * .26 * Math.sin(a), q, q * .8]); }
    for (let k = 1; k < 5; k++) { const s = S[k], q = at(r.range(.62, .8)); branch(q, [s[0], s[1] - s[4] * .3, s[2]], g.r * .42, g.r * .22, () => mine(x, z)); }
  }
  const mid = S.reduce((q, s) => q + s[1], 0) / S.length, low = Math.min(...S.map((s) => s[1] - s[4])), high = Math.min(top, Math.max(...S.map((s) => s[1] + s[4])));
  const inside = (p, but, k) => S.some((s, j) => j !== but && ((p[0] - s[0]) ** 2 + (p[2] - s[2]) ** 2) / (s[3] * s[3]) + ((p[1] - s[1]) / s[4]) ** 2 < k);
  // how much light there is at p, on something facing up by ny: from above, and less the deeper in it is
  const glow = (p, ny) => { const t = Math.max(0, Math.min(1, (p[1] - low) / Math.max(.3, high - low))), far = form === 'broad' ? Math.min(1, Math.hypot(p[0] - cx, (p[1] - mid) * 1.2, p[2] - cz) / R) : 1; return (.62 + .46 * t + .28 * Math.max(0, ny)) * (.62 + .38 * far); };   // (the lawn throws some of it back up)
  S.forEach((s, me) => {
    if (!mine(s[0], s[2])) return;   // (a lump is drawn by the block its middle is in)
    const V = [], T = [], put1 = new Map(), rough = r.int(0, 1e6), pts = BALL.V.map((v, k) => {
      const q = 1 + .2 * (frand(g.seed, me, k, rough) - .5) + .1 * (frand(g.seed, me, k, 5) - .5);
      return [s[0] + v[0] * s[3] * q, Math.min(top - .012, s[1] + v[1] * s[4] * q), s[2] + v[2] * s[3] * q];
    }), hid = pts.map((p) => p[1] > top - .02 ? 2 : inside(p, me, .82) ? 1 : 0);
    const tint = base.map((q) => q * (.9 + .2 * frand(g.seed, me, 9)));
    // (which way it is looked at decides which way its picture lies: a corner is wanted once for each)
    const corner = (k, ax) => { const id = k * 3 + ax; if (!put1.has(id)) { const p = pts[k]; put1.set(id, V.push([...p, ax === 0 ? p[2] : p[0], ax === 1 ? p[2] : p[1], ...mul(L, .82 * glow(p, BALL.V[k][1]), tint)]) - 1); } return put1.get(id); };
    for (let k = 0; k < BALL.T.length; k += 3) {
      const [a, b, c] = [BALL.T[k], BALL.T[k + 1], BALL.T[k + 2]];
      if (hid[a] && hid[b] && hid[c]) continue;
      const m = [0, 1, 2].map((j) => Math.abs(BALL.V[a][j] + BALL.V[b][j] + BALL.V[c][j])), ax = m[0] > m[1] && m[0] > m[2] ? 0 : m[1] > m[2] ? 1 : 2;
      T.push(corner(a, ax), corner(b, ax), corner(c, ax));
    }
    // ---- and the sprays that stand off it
    const many = Math.round((form === 'broad' ? 46 : 60) * Math.min(1.6, s[3] / .75));
    for (let k = 0; k < many; k++) {
      const v = 1 - 2 * (k + .5) / many, a = k * 2.39996 + rough, q = Math.sqrt(1 - v * v), d = [q * Math.cos(a), v, q * Math.sin(a)];
      const p = [s[0] + d[0] * s[3] * .93, s[1] + d[1] * s[4] * .93, s[2] + d[2] * s[3] * .93];
      if (p[1] > top - .16 || inside(p, me, .95)) continue;
      const w = [r.range(-1, 1), r.range(-1, .6), r.range(-1, 1)], dir = unit3([d[0] * .75 + w[0] * .7, d[1] * .6 + w[1] * .55 - .12, d[2] * .75 + w[2] * .7]);
      if (dir[1] > 0 && p[1] + dir[1] * .6 > top) dir[1] = 0;
      const t = unit3([w[1], -w[0] * .4 + .9, w[2] * .6]), e = t[0] * dir[0] + t[1] * dir[1] + t[2] * dir[2], nn = unit3([t[0] - e * dir[0], t[1] - e * dir[1], t[2] - e * dir[2]]);
      const len = r.range(.2, .4) * (form === 'broad' ? 1 : .7), k1 = glow(p, d[1]), one = r.range(.8, 1.3);
      spray(V, T, p, dir, nn, len, len * r.range(.6, .85), mul(L, 1, tint), k1 * .62 * one, k1 * 1.12 * one, [r.range(0, 2), r.range(0, 2)]);
    }
    if (T.length) out(V, T, LEAF);
  });
}

// What the shears have missed, along the top of every hedge and down its sides
function hedges(bi, bj, light, out, reg) {
  const V = [], T = [], { F, fm, w, x0, z0 } = reg;
  for (let z = bj * B; z < bj * B + B; z++) for (let x = bi * B; x < bi * B + B; x++) {
    const i = x - x0 + (z - z0) * w, f = F[i];
    if (f > 5000 || fm[i] !== LEAF) continue;
    const r = makeRng(hash(x, z, 4711));
    for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const j = i + dx + dz * w, h = f - F[j];
      if (h < .3) continue;
      const l = light((x + .5 + dx) * CELL, F[j] + .5, (z + .5 + dz) * CELL);
      for (let k = 0; k < 2 + (h > 1.6 ? 1 : 0); k++) {
        const t = r.range(0, 1) - .5, up = k ? r.range(.12, .95) * h : h - .02, p = [(x + .5 + dx * .49 - dz * t) * CELL, F[j] + up, (z + .5 + dz * .49 + dx * t) * CELL];
        const d = unit3([dx * .55 - dz * r.range(-.8, .8), k ? r.range(-.5, .5) : r.range(.2, .9), dz * .55 + dx * r.range(-.8, .8)]), n0 = unit3([dx * .5, .8, dz * .5]), e = n0[0] * d[0] + n0[1] * d[1] + n0[2] * d[2];
        const len = r.range(.13, .26), q = (.42 + .5 * up / h) * r.range(.75, 1.2);
        spray(V, T, p, d, unit3([n0[0] - e * d[0], n0[1] - e * d[1], n0[2] - e * d[2]]), len, len * .55, l, q * .6, q, [r.range(0, 2), r.range(0, 2)]);
      }
    }
  }
  if (T.length) out(V, T, LEAF);
}

// Sand: heaped a little, dug a little, nobody's castle left in it
function sand(g, bi, bj, light, out) {
  const n = 2, V = [], T = [], x0 = Math.max(g.x0, bi * B), z0 = Math.max(g.z0, bj * B), x1 = Math.min(g.x1, bi * B + B), z1 = Math.min(g.z1, bj * B + B), W = (x1 - x0) * n + 1, D = (z1 - z0) * n + 1;
  if (W < 2 || D < 2) return;
  for (let b = 0; b < D; b++) for (let a = 0; a < W; a++) {
    const x = x0 + a / n, z = z0 + b / n, e = Math.min(x - g.x0, g.x1 - x, z - g.z0, g.z1 - z), h = (.02 + .2 * Math.max(0, vnoise(g.seed, x / 2.6, z / 2.6) - .35)) * Math.min(1, e / 1.5) + .014, l = light(Math.min(x1 - .5, Math.max(x0 + .5, x)) * CELL, g.y + .3, Math.min(z1 - .5, Math.max(z0 + .5, z)) * CELL);
    const slope = vnoise(g.seed, (x + .5) / 2.6, z / 2.6) - vnoise(g.seed, (x - .5) / 2.6, z / 2.6);
    V.push([x * CELL, g.y + h, z * CELL, x * CELL, z * CELL, ...mul(l, (.62 + .38 * Math.min(1, e / 2)) * (1 + 1.3 * slope), [1.02, .8, .52])]);
    if (a && b) { const q = a + b * W; T.push(q, q - W - 1, q - 1, q, q - W, q - W - 1); }
  }
  out(V, T, PALE);
}

// A piece of paper on a wall with the painting on the wall painted on it; or a board, wiped with a wet cloth and not quite clean
function sheet(g, light, out) {
  const nu = g.chalk ? Math.ceil(g.w / .085) : 1, nv = g.chalk ? Math.ceil(g.h / .1) : 1, V = [], T = [], r = makeRng(g.seed), k = g.dim || 1;
  const L = [light(g.x + g.nx * .4, g.y, g.z + g.nz * .4), light(g.x + g.ux * g.w + g.nx * .4, g.y, g.z + g.uz * g.w + g.nz * .4)];
  // (strokes of the cloth: arcs from an elbow, each a little paler or darker than what it goes over; and what there was, gone to clouds)
  const strokes = Array.from({ length: 9 }, () => [r.range(0, g.w), r.range(-.9, -.1), r.range(.7, 1.9), r.range(.06, .16), r.range(-.5, 1)]), s1 = r.int(0, 1e6);
  for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) {
    const u = a / nu, v = b / nv, X = u * g.w, Y = v * g.h;
    let m = [1, 1, 1];
    if (g.chalk) {
      let q = .3 + 1.1 * Math.max(0, vnoise(s1, X * 1.7, Y * 2.2) - .35) + .5 * (vnoise(s1 + 1, X * 6, Y * 9) - .5) * vnoise(s1 + 2, X, Y);
      for (const [ex, ey, R, w, d] of strokes) q += .55 * d * Math.exp(-(((Math.hypot(X - ex, Y - ey) - R) / w) ** 2));
      q = Math.max(.1, q) * Math.min(1, .5 + 4 * Math.min(u, 1 - u, v, 1 - v)); m = [.09 + .2 * q, .16 + .22 * q, .125 + .2 * q];
    }
    const l = L[0].map((q, j) => q * (1 - u) + L[1][j] * u);
    V.push([g.x + g.ux * X, g.y + Y, g.z + g.uz * X, g.pic ? 4 * (.02 + .96 * u) : X, g.pic ? 4 * (.02 + .96 * v) : Y, ...mul(l, k, m)]);
    if (a && b) { const q = a + b * (nu + 1), n = nu + 1; g.uz * g.nx - g.ux * g.nz < 0 ? T.push(q, q - 1, q - n - 1, q, q - n - 1, q - n) : T.push(q, q - n - 1, q - 1, q, q - n, q - n - 1); }
  }
  out(V, T, g.pic ? PICTURE : PALE);
}
