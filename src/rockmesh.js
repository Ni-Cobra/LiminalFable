// Turns a 24 m cube of the gym's rock (rock.js) into what is drawn and what the main thread keeps:
//   1. light: floodlights fixed to its walls and roofs, traced through the rock to every corner of
//      every face, and a coarse grid of the same light spread through the air for the bounce
//   2. the mesh: the very faces rock.js gives everyone else, cut up where they are big
//   3. the holds bolted to every face you cannot walk on (holds.js), the lamps, and a few things
//      people have left lying about
//   4. the air over every cell, as heights: floor, ceiling, floor, ceiling ... (chunks.js)
// Pure (no three.js, no DOM).
import { B, CELL, basis } from './genlib.js';
import { S, N, SIDE, Cache, keyOf, mod, depth, through } from './rock.js';
import { faceHolds, tangents } from './holds.js';
import { batch, ACROSS } from './details.js';
import { loose, compose, rotation } from './props.js';
import { model, BALLS } from './models.js';
import { WHOLE } from './crafted.js';
import { hash, frand, makeRng, vnoise } from './rng.js';

const AMBIENT = [.029, .03, .032], REACH = 27;       // how far a lamp is worth following (m)
const GAIN = .5, BOUNCE = 1.2, STEEL = [.34, .35, .36], ROPES = [[.5, .06, .05], [.05, .2, .45], [.55, .4, .05]];
const linear = (c) => [((c >> 16) / 255) ** 2.2, ((c >> 8 & 255) / 255) ** 2.2, ((c & 255) / 255) ** 2.2];


// The shell and the pieces of a cube of 24 m and everything one cube round it, side by side: the light goes through them millions of times
class Around {
  constructor(rock, I, J, K) {
    const M = (this.M = 3 * N); this.i0 = (I - 1) * N; this.j0 = (J - 1) * N; this.k0 = (K - 1) * N;
    const V = (this.V = new Uint8Array(M * M * M)), P = (this.P = new Array(M * M * M).fill(null));
    for (let c = 0; c < 3; c++) for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) {
      const v = rock.block(I - 1 + a, J - 1 + b, K - 1 + c);
      if (!v.includes(1)) continue;
      const p = rock.index(I - 1 + a, J - 1 + b, K - 1 + c);
      for (let q = 0; q < v.length; q++) if (v[q]) { const o = a * N + q % N + (b * N + ((q / N) | 0) % N) * M + (c * N + ((q / N / N) | 0)) * M * M; V[o] = 1; P[o] = p[q]; }
    }
  }
  // does light come from (x, y, z), just off a face, to the lamp l, d metres off? (never mind the first bit: that is the face itself)
  sees(x, y, z, l, d) {
    const M = this.M, dx = (l.x - x) / d, dy = (l.y - y) / d, dz = (l.z - z) / d, end = d - .5;
    let t = Math.min(.35, d * .2), i = Math.floor((x + dx * t) / S) - this.i0, j = Math.floor((y + dy * t) / S) - this.j0, k = Math.floor((z + dz * t) / S) - this.k0;
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1, ax = Math.abs(S / (dx || 1e-9)), ay = Math.abs(S / (dy || 1e-9)), az = Math.abs(S / (dz || 1e-9));
    let tx = ((i + this.i0 + (dx > 0 ? 1 : 0)) * S - x) / (dx || 1e-9), ty = ((j + this.j0 + (dy > 0 ? 1 : 0)) * S - y) / (dy || 1e-9), tz = ((k + this.k0 + (dz > 0 ? 1 : 0)) * S - z) / (dz || 1e-9);
    if (!dx) tx = 1e9; if (!dy) ty = 1e9; if (!dz) tz = 1e9;
    while (t < end) {
      if (i < 0 || j < 0 || k < 0 || i >= M || j >= M || k >= M) return true;
      const o = i + j * M + k * M * M;
      if (!this.V[o]) return false;
      const e = Math.min(tx, ty, tz, end), p = this.P[o];
      if (p) for (const q of p) if (through(q.P, x, y, z, dx, dy, dz, t, e)) return false;
      t = e;
      if (tx <= ty && tx <= tz) { i += sx; tx += ax; } else if (ty <= tz) { j += sy; ty += ay; } else { k += sz; tz += az; }
    }
    return true;
  }
  // a place in the open in lattice cube (i, j, k), its middle or one near it, into `at`; false: there is none
  open(i, j, k, at) {
    const M = this.M, o = i - this.i0 + (j - this.j0) * M + (k - this.k0) * M * M;
    if (!this.V[o]) return false;
    const p = this.P[o];
    for (const [a, b, c] of p ? SPOTS : ONE) {
      at[0] = (i + .5) * S + a; at[1] = (j + .5) * S + b; at[2] = (k + .5) * S + c;
      if (!p || !p.some((q) => depth(q.P, at[0], at[1], at[2]) < .12)) return true;
    }
    return false;
  }
}
const ONE = [[0, 0, 0]], SPOTS = [...ONE];
for (const r of [.75, 1.3]) for (const [a, b, c] of [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [1, 1, 1], [-1, 1, 1], [1, 1, -1], [-1, 1, -1], [0, -1, 0]]) SPOTS.push([a * r, b * r, c * r]);

// which of the pieces of cube (I, J, K) a point is in
export const partOf = (I, J, K) => { const p = (v, n) => Math.max(0, Math.min(ACROSS - 1, Math.floor((v / SIDE - n) * ACROSS))); return (x, y, z) => p(x, I) + (p(y, J) + p(z, K) * ACROSS) * ACROSS; };

export class RockMesher {
  constructor(world) { this.world = world; this.rock = world.rock; this.lampsOf = new Cache(4000); this.grids = new Cache(1500); this.arounds = new Cache(60); }
  around(I, J, K) {
    const key = keyOf(I, J, K);
    return this.arounds.get(key) || this.arounds.put(key, new Around(this.rock, I, J, K));
  }
  // The steel under the ceilings of cube (I, J, K): lattice girders six metres apart, all one way in a layer of halls, a length of
  // them to a cube of the lattice, wherever there is a ceiling over it. Each: { x, y, z (the middle of it, between its chords), along (0: x, 1: z), n (which along), line, h: its hall }
  girders(I, J, K) {
    const { rock } = this, out = [], [q0, q1] = rock.layers(J * N, J * N + N);
    for (let q = q0; q <= q1; q++) {
      const h = rock.hall(I, q, K), y = h.t * S - 1.15;
      if (Math.floor(y / SIDE) !== J) continue;
      const along = hash(rock.seed + 16, q) & 1;
      for (let line = 1; line < N; line += 2) for (let n = 0; n < N; n++) {
        const i = I * N + (along ? line : n), k = K * N + (along ? n : line);
        if (rock.air(i, h.t - 1, k) && !rock.air(i, h.t, k)) out.push({ x: (i + .5) * S, y, z: (k + .5) * S, along, n, line, h });
      }
    }
    return out;
  }
  // The lamps of a cube: floodlights hung under the girders, a little to one side.
  // Each: { x, y, z (the middle of it), n, tu, tv, w, h, pow, col, dead, flick, rod: how far up it hangs from }
  lamps(I, J, K) {
    const key = keyOf(I, J, K);
    let out = this.lampsOf.get(key);
    if (out) return out;
    out = [];
    const { rock, world } = this, r = makeRng(hash(rock.seed + 11, I, J, K)), cols = world.cfg.lightCols;
    // some parts are lit as they were meant to be, in others half the floodlights were never replaced, and in the
    // rest there is one or two left in a whole hall (it changes slowly, over height as well: you see from the one into the other).
    // In some the lamps are all one colour
    const mood = this.mood(I, J, K), all = r() < .7 ? 0 : r.pick([1, 2]);
    const many = [2, 4, 7][mood], broken = [.3, .22, .06][mood], failing = [.1, .06, .012][mood];
    const find = this.girders(I, J, K).filter((g) => (g.n + (g.line >> 1)) % 2 === 0).map((g) => ({ g, s: frand(rock.seed + 13, g.h.id, g.n, g.line) })).sort((a, b) => b.s - a.s);
    for (const { g } of find) {
      if (out.length >= many) break;
      const y = g.y - .95, { x, z } = g;
      if (out.some((o) => Math.hypot(o.x - x, o.z - z) < 6.5 && Math.abs(o.y - y) < 4) || rock.value(x, y, z) < .5) continue;
      const side = r() < .5 ? -1 : 1, tilt = r.range(.25, .75) * side, l = Math.hypot(tilt, 1), n = g.along ? [tilt / l, -1 / l, 0] : [0, -1 / l, tilt / l], { tu, tv } = tangents(n);
      const v = this.power(x, y, z), dead = v < 0 || r() < broken, tall = (g.h.t - g.h.f) * S;
      out.push({ x, y, z, n, tu, tv, w: .95, h: .6, pow: r.range(4.6, 6.4) * tall * (mood ? 1 : 1.25), col: cols[all], dead, flick: !dead && (v === 0 || r() < failing), rod: .6 });
    }
    // over every doorway into the rooms there is one that always works
    for (let L = rock.floorAt(J * SIDE - 6); L <= rock.floorAt(J * SIDE + SIDE); L++) for (const m of rock.mouths(I, K, L)) {
      const y = m.y + m.h + .6, sg = m.side & 1 ? -1 : 1, t = (m.a + m.b) / 2;
      if (Math.floor(y / SIDE) !== J) continue;
      const x = m.side < 2 ? m.at + sg * .1 : t, z = m.side < 2 ? t : m.at + sg * .1, n = m.side < 2 ? [sg, 0, 0] : [0, 0, sg];
      out.push({ x, y, z, n, ...tangents(n), w: 1.1, h: .3, pow: 11, col: cols[1], dead: false, flick: false });
    }
    return this.lampsOf.put(key, out);
  }
  // how well lit cube (I, J, K) is: 0 hardly, 1 badly, 2 as it should be
  mood(I, J, K) {
    const s = this.rock.seed + 12, v = (vnoise(s, I / 1.7 + J * .61, K / 1.7) + vnoise(s + 1, J / 1.4 - K * .37, I / 2.1)) / 2;
    return v < .43 ? 0 : v < .53 ? 1 : 2;
  }
  // power cuts, as in the rooms: -1 out, 0 failing, 1 on
  power(x, y, z) {
    const s = this.rock.seed + 14, a = vnoise(s, x / 31, (y * .8 + z) / 31), b = vnoise(s + 1, (y * 1.1 - z) / 31, x / 47), v = (a + b) / 2;
    return v < .27 ? -1 : v < .295 ? 0 : 1;
  }
  // every working lamp of the cubes round (I, J, K) that gives some point of it as much as `least`
  near(I, J, K, least) {
    const out = [], off = (v, n) => Math.max(0, n * SIDE - v, v - (n + 1) * SIDE);
    for (let c = K - 1; c <= K + 1; c++) for (let b = J - 1; b <= J + 1; b++) for (let a = I - 1; a <= I + 1; a++) for (const l of this.lamps(a, b, c)) {
      if (!l.dead && Math.hypot(off(l.x, I), off(l.y, J), off(l.z, K)) < RockMesher.reach(l, least)) out.push(l);
    }
    return out;
  }
  // how far lamp l goes before it gives nothing `least` or brighter, even straight ahead (`falls`)
  static reach(l, least) {
    let d = 0;
    while (d < REACH && l.pow * GAIN * (1 - (d / REACH) ** 2) ** 2 / (d * d + 9) >= least) d += .5;
    return d + .1;
  }
  // what lamp l gives a point d metres away in direction (dx, dy, dz) from it, if nothing is in the way
  static falls(l, dx, dy, dz, d) {
    const c = (dx * l.n[0] + dy * l.n[1] + dz * l.n[2]) / d;
    if (c < -.05) return 0;
    const e = l.pow * (.3 + .7 * Math.max(0, c)) / (d * d + 9), w = 1 - (d / REACH) ** 2;
    return e * w * w * GAIN;
  }
  // the light in the air in the middle of every lattice cube of one cube of 24 m: r, g, b, flickering, and 1 if there is any air there
  grid(I, J, K) {
    const key = keyOf(I, J, K);
    let g = this.grids.get(key);
    if (g) return g;
    g = new Float32Array(N * N * N * 5);
    if (this.rock.block(I, J, K).includes(1)) {
      const A = this.around(I, J, K), L = this.near(I, J, K, .015), far = L.map((l) => RockMesher.reach(l, .015) ** 2), at = [0, 0, 0];
      for (let c = 0, q = 0; c < N; c++) for (let b = 0; b < N; b++) for (let a = 0; a < N; a++, q += 5) {
        if (!A.open(I * N + a, J * N + b, K * N + c, at)) continue;
        g[q + 4] = 1;
        const [x, y, z] = at;
        for (let h = 0; h < L.length; h++) {
          const l = L[h], dx = x - l.x, dy = y - l.y, dz = z - l.z, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > far[h]) continue;
          const d = Math.sqrt(d2) + .01, e = RockMesher.falls(l, dx, dy, dz, d);
          if (e < .015 || !A.sees(x, y, z, l, d)) continue;
          if (l.flick) g[q + 3] += e; else { g[q] += e * l.col[0]; g[q + 1] += e * l.col[1]; g[q + 2] += e * l.col[2]; }
        }
      }
    }
    return this.grids.put(key, g);
  }
  // ... and spread through the air round it
  spread(I, J, K) {
    const P = 4, M = N + 2 * P, size = M * M * M, open = new Uint8Array(size);
    let a = new Float32Array(size * 4), b = new Float32Array(size * 4);
    for (let z = 0, q = 0; z < M; z++) for (let y = 0; y < M; y++) for (let x = 0; x < M; x++, q++) {
      const i = x - P, j = y - P, k = z - P, g = this.grid(I + Math.floor(i / N), J + Math.floor(j / N), K + Math.floor(k / N)), o = (mod(i, N) + mod(j, N) * N + mod(k, N) * N * N) * 5;
      if (!g[o + 4]) continue;
      open[q] = 1;
      a[q * 4] = g[o]; a[q * 4 + 1] = g[o + 1]; a[q * 4 + 2] = g[o + 2]; a[q * 4 + 3] = g[o + 3];
    }
    const step = [1, -1, M, -M, M * M, -M * M];
    for (let it = 0; it < 4; it++) {
      for (let z = 1; z < M - 1; z++) for (let y = 1; y < M - 1; y++) for (let x = 1; x < M - 1; x++) {
        const q = x + y * M + z * M * M;
        if (!open[q]) continue;
        let r = a[q * 4] * 2, g = a[q * 4 + 1] * 2, u = a[q * 4 + 2] * 2, f = a[q * 4 + 3] * 2, n = 2;
        for (const s of step) { const p = q + s; n++; if (open[p]) { r += a[p * 4]; g += a[p * 4 + 1]; u += a[p * 4 + 2]; f += a[p * 4 + 3]; } else { r += a[q * 4] * .8; g += a[q * 4 + 1] * .8; u += a[q * 4 + 2] * .8; f += a[q * 4 + 3] * .8; } }
        b[q * 4] = r / n; b[q * 4 + 1] = g / n; b[q * 4 + 2] = u / n; b[q * 4 + 3] = f / n;
      }
      const t = a; a = b; b = t;
    }
    const X0 = I * N - P, Y0 = J * N - P, Z0 = K * N - P, out = [0, 0, 0, 0, 0];
    // (out[4]: how much of what is round the point is air)
    return (x, y, z) => {
      const X = x / S - .5 - X0, Y = y / S - .5 - Y0, Z = z / S - .5 - Z0, i = Math.max(1, Math.min(M - 3, Math.floor(X))), j = Math.max(1, Math.min(M - 3, Math.floor(Y))), k = Math.max(1, Math.min(M - 3, Math.floor(Z)));
      const u = X - i, v = Y - j, w = Z - k;
      let n = 0, all = 0;
      out[0] = out[1] = out[2] = out[3] = 0;
      for (let c = 0; c < 8; c++) {
        const p = i + (c & 1) + (j + ((c >> 1) & 1)) * M + (k + (c >> 2)) * M * M, e = Math.max(.02, (c & 1 ? u : 1 - u) * (c & 2 ? v : 1 - v) * (c & 4 ? w : 1 - w));
        all += e;
        if (!open[p]) continue;
        n += e; for (let h = 0; h < 4; h++) out[h] += a[p * 4 + h] * e;
      }
      if (n) for (let h = 0; h < 4; h++) out[h] /= n;
      out[4] = n / all;
      return out;
    };
  }

  build(I, J, K) {
    const { rock, world } = this, all = rock.facesOf(I, J, K), X0 = I * SIDE, Y0 = J * SIDE, Z0 = K * SIDE;
    const V = rock.block(I, J, K);
    if (!V.includes(1)) return { type: 'rock', I, J, K, empty: true, values: V.slice(), transfer: [] };
    const A = this.around(I, J, K), L = this.near(I, J, K, .012), far = L.map((l) => RockMesher.reach(l, .012) ** 2), soft = this.spread(I, J, K);
    // ---- the light where faces meet (the same for all of them but for the way they face)
    const seen = new Map();
    const lit = (x, y, z) => {
      const key = Math.round((x - X0) * 64) + 2048 * (Math.round((y - Y0) * 64) + 2048 * Math.round((z - Z0) * 64));
      let s = seen.get(key);
      if (s) return s;
      s = { l: [], b: soft(x, y, z).slice() };
      for (let h = 0; h < L.length; h++) {
        const l = L[h], dx = x - l.x, dy = y - l.y, dz = z - l.z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > far[h]) continue;
        const d = Math.sqrt(d2) + .01, e = RockMesher.falls(l, dx, dy, dz, d);
        if (e > .012 && A.sees(x, y, z, l, d)) s.l.push([l, e, -dx / d, -dy / d, -dz / d, d]);
      }
      seen.set(key, s);
      return s;
    };
    const res = [0, 0, 0, 0, 0, 0, 0];
    const shade = (x, y, z, n) => {
      const s = lit(x, y, z), b = s.b, ao = .42 + .58 * Math.min(1, b[4] * 1.35);
      let r = (b[0] * BOUNCE + AMBIENT[0]) * ao, g = (b[1] * BOUNCE + AMBIENT[1]) * ao, u = (b[2] * BOUNCE + AMBIENT[2]) * ao, f = b[3] * BOUNCE * ao, mx = 0, my = 0, mz = 0, sum = .02;
      for (const [l, e, dx, dy, dz, d] of s.l) {
        const c = dx * n[0] + dy * n[1] + dz * n[2], k = d < 1.5 ? .55 : Math.max(0, Math.min(1, (c + .12) / .5));
        if (!k) continue;
        const v = e * k * (.55 + .45 * Math.max(0, c));
        if (l.flick) f += v; else { r += v * l.col[0]; g += v * l.col[1]; u += v * l.col[2]; }
        const w = v * v; mx += dx * w; my += dy * w; mz += dz * w; sum += w;
      }
      res[0] = r; res[1] = g; res[2] = u; res[3] = f; res[4] = mx / sum; res[5] = my / sum; res[6] = mz / sum;
      return res;
    };
    // a bar of steel from one point to another
    const bar = (x0, y0, z0, x1, y1, z1, w, h, c = STEEL) => {
      const l = Math.hypot(x1 - x0, y1 - y0, z1 - z0), d = [(x1 - x0) / l, (y1 - y0) / l, (z1 - z0) / l], u = Math.abs(d[1]) > .9 ? [1, 0, 0] : [d[2], 0, -d[0]], m = Math.hypot(u[0], u[2]), a = [u[0] / m, 0, u[2] / m];
      const v = [d[1] * a[2] - d[2] * a[1], d[2] * a[0] - d[0] * a[2], d[0] * a[1] - d[1] * a[0]], b = soft((x0 + x1) / 2, (y0 + y1) / 2 - .5, (z0 + z1) / 2);
      boxes.push((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, w, h, l, ...basis(a, v, d), ...c, c === STEEL ? 2 : 0, b[0] * BOUNCE + AMBIENT[0], b[1] * BOUNCE + AMBIENT[1], b[2] * BOUNCE + AMBIENT[2], b[3] * BOUNCE, 0, -.3, 0, y0 - 9);
    };
    // ---- the mesh
    const pos = [], light = [], dir = [], info = [], idx = [], holds = [], boxes = [], rods = [], balls = [], props = [], crafts = [];
    const LONG = 3.2;
    for (const f of all) {
      const { n, v } = f, m = v.length / 3, { tu, tv } = tangents(n), code = f.finish * 4 + 3, base = pos.length / 3;
      let cx = 0, cy = 0, cz = 0, count = 0;
      const put = (x, y, z) => {
        const s = shade(x, y, z, n);
        pos.push(x, y, z); light.push(s[0], s[1], s[2], s[3]); dir.push(Math.round(127 * s[4]), Math.round(127 * s[5]), Math.round(127 * s[6]));
        info.push(code, x * tu[0] + y * tu[1] + z * tu[2], x * tv[0] + y * tv[1] + z * tv[2], -1e4 - f.paint);
        count++;
      };
      for (let q = 0; q < m; q++) {
        const a = q * 3, b = ((q + 1) % m) * 3, l = Math.hypot(v[b] - v[a], v[b + 1] - v[a + 1], v[b + 2] - v[a + 2]);
        cx += v[a] / m; cy += v[a + 1] / m; cz += v[a + 2] / m;
        put(v[a], v[a + 1], v[a + 2]);
        if (l > LONG) put((v[a] + v[b]) / 2, (v[a + 1] + v[b + 1]) / 2, (v[a + 2] + v[b + 2]) / 2);
      }
      if (count <= 4 && count === m) for (let q = 2; q < count; q++) idx.push(base, base + q - 1, base + q);
      else { put(cx, cy, cz); for (let q = 0; q < count - 1; q++) idx.push(base + count - 1, base + q, base + (q + 1) % (count - 1)); }
      if (!f.held || !f.set) continue;
      // ---- its holds, lit from the nearest corners of the face
      const last = pos.length / 3;
      for (const h of faceHolds(world.seed, f)) {
        let r = 0, g = 0, b = 0, e = 0, x = 0, y = 0, z = 0, sum = 0;
        for (let q = base; q < last; q++) {
          const w = 1 / (.05 + (pos[q * 3] - h.x) ** 2 + (pos[q * 3 + 1] - h.y) ** 2 + (pos[q * 3 + 2] - h.z) ** 2);
          sum += w; r += light[q * 4] * w; g += light[q * 4 + 1] * w; b += light[q * 4 + 2] * w; e += light[q * 4 + 3] * w;
          x += dir[q * 3] * w; y += dir[q * 3 + 1] * w; z += dir[q * 3 + 2] * w;
        }
        const c = linear(h.colour), t = compose(basis(h.tu, h.tv, n), [0, 0, Math.sin(h.roll / 2), Math.cos(h.roll / 2)]);
        holds.push(h.x, h.y, h.z, h.w, h.h, h.d, t[0], t[1], t[2], t[3], c[0], c[1], c[2], 10 + h.kind, r / sum, g / sum, b / sum, e / sum, x / sum / 127, y / sum / 127, z / sum / 127, h.y - 9);
      }
    }
    // ---- the lamps, and the steel they hang from
    for (const l of this.lamps(I, J, K)) {
      const q = basis(l.tu, l.tv, l.n), on = l.dead ? 0 : 1;
      const part = (u, v, t, w, h, d, c, mat, li) => boxes.push(l.x + l.tu[0] * u + l.tv[0] * v + l.n[0] * t, l.y + l.tu[1] * u + l.tv[1] * v + l.n[1] * t, l.z + l.tu[2] * u + l.tv[2] * v + l.n[2] * t, w, h, d, ...q, ...c, mat, ...li, l.n[0] * .4, l.n[1] * .4, l.n[2] * .4, l.y - 9);
      const s = shade(l.x, l.y, l.z, l.n).slice(0, 4), g = l.flick ? [0, 0, 0, 1] : on ? [...l.col, 0] : s.map((v) => v * .2);
      part(0, 0, -.03, l.w + .1, l.h + .1, .12, [.1, .105, .11], 2, s);
      part(0, 0, .028, l.w, l.h, .02, [.95, .97, 1], 4, g);
      if (l.rod) part(0, 0, -.16, l.w * .55, l.h * .7, .16, [.1, .105, .11], 2, s);
      if (l.rod) bar(l.x, l.y + .05, l.z, l.x, l.y + l.rod, l.z, .045, .045);
    }
    for (const g of this.girders(I, J, K)) {
      const a = g.along ? [0, 1] : [1, 0], H = .36, at = (u, v) => [g.x + a[0] * u, g.y + v, g.z + a[1] * u];
      bar(...at(-S / 2, H), ...at(S / 2, H), .11, .08); bar(...at(-S / 2, -H), ...at(S / 2, -H), .11, .08);
      bar(...at(-S / 2, -H), ...at(0, H), .045, .045); bar(...at(0, H), ...at(S / 2, -H), .045, .045);
      if (g.n % 3 === 1) bar(...at(0, H), ...at(0, 1.15), .05, .05);
    }
    { // (what the terraces hang from, and the ropes down the walls: two strands, a length of them at a time)
      const [q0, q1] = rock.layers(J * N, J * N + N);
      for (let q = q0 - 1; q <= q1; q++) {
        rock.pieces(I, q, K);
        for (const { at: [x, y0, z], top, colour } of rock.hall(I, q, K).ropes || []) for (let y = Math.max(y0 + .15, Y0); y < Math.min(top, Y0 + SIDE);) {
          const to = Math.min(y + S, top, Y0 + SIDE);
          if (rock.value(x, (y + to) / 2, z) > .06) for (const d of [-.05, .05]) bar(x + d, y, z + d, x + d, to, z + d, .018, .018, ROPES[colour]);
          y = to;
        }
      }
      for (let q = q0; q <= q1; q++) { for (const [x0, x1, z0, z1, lo, hi] of rock.hall(I, q, K).hung || []) { if (Math.floor((lo + hi) / 2 / SIDE) !== J) continue; for (const x of [x0 + .5, x1 - .5]) for (const z of [z0 + .5, z1 - .5]) if (rock.value(x, lo + .3, z) > 0) bar(x, lo, z, x, hi, z, .05, .05); } }
    }
    // ---- left lying about, wherever it is level
    const emitAt = (x, y, z, s) => (u, v, t, w, h, d, color, mat = 0, turn = 0, pitch = 0, round = false, local) => {
      const c = linear(color), q = local || rotation(turn, pitch);
      if (round === WHOLE) {   // (one that is modelled: as `whole` in details.js; h, color: its two colours, mat: which it is, d: a number of its own)
        let k = crafts.indexOf(mat); if (k < 0) k = crafts.push(mat) - 1;
        props.push(x + u, y + v, z + t, ...q, w, k, ...c, ...linear(h), d, s[0], s[1], s[2], s[3], s[4], s[5], s[6], y, 0, 0, 0, q[0] ** 2 + q[2] ** 2 < 1e-6 && Math.abs(v) < .02 ? 1 : 0); return;
      }
      if (mat === 5 || mat === 6 || mat === 8 || mat === 9) return;
      (round === 2 ? balls : round ? rods : boxes).push(x + u, y + v, z + t, w, h, d, ...q, ...c, mat, s[0], s[1], s[2], s[3], s[4], s[5], s[6], y);
    };
    for (const f of all) if (f.n[1] > .985) {
      const r = makeRng(hash(rock.seed + 15, f.id));
      if (r() > .02) continue;
      const m = f.v.length / 3;
      let x = 0, y = 0, z = 0;
      for (let q = 0; q < f.v.length; q += 3) { x += f.v[q] / m; y += f.v[q + 1] / m; z += f.v[q + 2] / m; }
      const s = shade(x, y, z, f.n).slice(), emit = emitAt(x, y, z, s);
      if (r() < .3) { const b = r.pick(BALLS.slice(0, 4)), D = b[1]; emit(0, D / 2, 0, D, D, D, b[3], b[2], r() * 6, r() * 6, 2); }
      else {
        const name = r.pick(['shoe', 'shoe', 'bottle', 'bottle', 'skipping', 'cone', 'kettlebell']);
        if (name === 'bottle' && r() < .5) { const way = rotation(r() * 6.28, Math.PI / 2); model(name, .075, .075, .24, r, (u, v, t, w, h, d, c, mat, yaw, pitch, round) => emit(u, v + .037, t, w, h, d, c, mat, 0, 0, round, way)); }   // (on its side)
        else loose(name, 'upright', r, emit);
      }
    }
    // ---- the air over every cell
    const counts = new Uint8Array(B * B), spans = [], glow = [], col = [], y1 = Y0 + SIDE;
    for (let z = 0; z < B; z++) for (let x = 0; x < B; x++) {
      const X = X0 + (x + .5) * CELL, Z = Z0 + (z + .5) * CELL;
      rock.column(X, Z, Y0, y1, col);
      let n = 0;
      for (let q = 0; q < col.length; q += 2) {
        if (col[q + 1] - col[q] < .05) continue;
        const y = Math.min(col[q] + 1.2, (col[q] + col[q + 1]) / 2), b = soft(X, y, Z);
        spans.push(col[q], col[q + 1]); n++;
        glow.push(Math.min(255, Math.round(255 * 1.3 * (.3 * b[0] + .5 * b[1] + .2 * b[2] + .5 * b[3] + AMBIENT[1]))));
      }
      counts[x + z * B] = n;
    }
    const mine = this.lamps(I, J, K).filter((l) => !l.dead), lights = new Float32Array(mine.length * 4);
    mine.forEach((l, k) => lights.set([l.x, l.y, l.z, l.flick ? 1 : 0], k * 4));
    const tiers = [], nv = pos.length / 3;
    const out = {
      type: 'rock', I, J, K, pos: Float32Array.from(pos), light: Float32Array.from(light), direction: Int8Array.from(dir), info: Float32Array.from(info),
      index: nv < 65536 ? Uint16Array.from(idx) : Uint32Array.from(idx),
      boxes: batch(boxes, tiers), rods: batch(rods, tiers), glass: batch([], tiers), leaves: batch([], tiers), holds: batch(holds, tiers, .085, .04, partOf(I, J, K)), balls: batch(balls, tiers, .1, .01), counts: tiers, props: Float32Array.from(props), crafts,
      values: V.slice(), spanCount: counts, spans: Float32Array.from(spans), glow: Uint8Array.from(glow), lights,
    };
    out.transfer = Object.values(out).filter((a) => ArrayBuffer.isView(a)).map((a) => a.buffer);
    return out;
  }
}
