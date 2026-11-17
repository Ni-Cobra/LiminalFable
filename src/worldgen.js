// Procedural world generator (pure JS, no rendering) — runs in a worker and in Node tests.
//
// Representation: an infinite field of 0.5 m cells. Every cell has a floor height F and a ceiling
// height C; solid matter is everything outside [F, C]. Walls, stairs, pits, windows, door
// headers, light wells, pools... are all just different F/C patterns. On levels with `layers`
// a cell may carry a second open interval [F2, C2] above the first (a deck: gallery, bridge, roof).
//
// Layout:  blocks (24 m) -> zones (1x1, 2x1, 1x2 or 2x2 blocks) -> archetype interior.
//   * every zone has a base floor level taken from low frequency noise (so the world drifts up/down)
//   * every block edge between two zones owns one "portal" (door / opening / wide / grand) derived
//     from a hash of the edge, so both neighbours agree on it without generating each other
//   * level differences between zones are absorbed by a stair vestibule on the W/N side owner
//   * a "keep" mask reserves the vestibules; archetypes are free everywhere else but must be
//     walkable back to the keep area (checked by test/gen.test.mjs)
//   * each level bends these rules its own way (see LEVELS): the baths have no doors, the mall is
//     flat with a second storey that crosses zone walls, the estate has no zone walls at all, only
//     the hall's own partitions every two blocks
//
// Archetypes live here (the shared, older ones) and in arch-baths.js / arch-mall.js / arch-estate.js.

import { hash, frand, makeRng, vnoise } from './rng.js';
import { CELL, B, STEP, RG, SOLID, NOWATER, PIT_DEPTH, DOOR_H, SLAB, LAYER, Ctx, distField, lines, addWater } from './genlib.js';
import { BATHS } from './arch-baths.js';
import { MALL } from './arch-mall.js';
import { ESTATE, streets } from './arch-estate.js';

const START_CLEAR = 7, START_FAR = 8.5;   // blocks (24 m): 1.7x the old 4-5
export { CELL, B, STEP, RG, SOLID, NOWATER, PIT_DEPTH, DOOR_H, SLAB, LAYER };

// portals: [kind, weight, min width, max width]; patterns: weights of 1x1, 2x2, 2x1, 1x2 zones
export const LEVELS = [
  { // 0 — carpet, wallpaper, fluorescent tubes: a lattice of rooms behind doors
    water: false, levelAmp: 1.2,
    arch: [['maze', 26], ['offices', 18], ['pillars', 12], ['terrace', 9], ['plinths', 9], ['arcade', 8], ['hills', 7], ['void', 8]],
    startArch: 'maze', exitArch: 'pitroom', start: 'floor',
    palettes: [
      [{ floor: 0, floor2: 1, basin: 1, wall: 2, wall2: 5, ceil: 4 }, 40],
      [{ floor: 1, floor2: 0, basin: 0, wall: 3, wall2: 6, ceil: 4 }, 24],
      [{ floor: 7, floor2: 0, basin: 1, wall: 5, wall2: 6, ceil: 4 }, 14],
      [{ floor: 0, floor2: 7, basin: 1, wall: 6, wall2: 2, ceil: 5 }, 16],
    ],
    lightCols: [[1.0, 0.93, 0.72], [0.82, 1.0, 0.88], [1.0, 0.7, 0.42], [1, 1, 1]],
    lightColW: [[0, 74], [1, 16], [2, 10]],
    fakeDoors: { maze: 0.05, offices: 0.12, arcade: 0.03, pillars: 0.04 },
    portals: [['door', 30, 2, 2], ['opening', 32, 3, 6], ['wide', 24, 8, 16], ['grand', 14, 20, 30]],
    patterns: [34, 18, 24, 24],
  },
  { // 1 — tile, water, daylight wells: round pools, canals, curved halls; no doors anywhere
    water: true, levelAmp: 1.4,
    arch: [['baths', 18], ['canals', 15], ['meander', 16], ['cistern', 8], ['plinths', 11], ['terrace', 12], ['hills', 10], ['arcade', 8]],
    startArch: 'startpool', exitArch: 'ascent', start: 'pool',
    palettes: [
      [{ floor: 0, floor2: 7, basin: 1, wall: 2, wall2: 3, ceil: 4 }, 42],
      [{ floor: 7, floor2: 0, basin: 1, wall: 3, wall2: 2, ceil: 4 }, 18],
      [{ floor: 6, floor2: 0, basin: 6, wall: 6, wall2: 2, ceil: 5 }, 14],
      [{ floor: 0, floor2: 1, basin: 3, wall: 2, wall2: 1, ceil: 2 }, 26],
    ],
    lightCols: [[0.9, 1.0, 1.1], [0.25, 0.95, 0.85], [1.0, 0.8, 0.55], [1, 1, 1]],
    lightColW: [[0, 70], [2, 18], [1, 12]],
    fakeDoors: {},
    portals: [['opening', 28, 4, 6], ['wide', 44, 8, 16], ['grand', 28, 18, 30]],
    patterns: [26, 22, 26, 26],
  },
  { // 2 — a shopping mall after hours: flat, two storeys, galleries around skylit voids
    water: true, levelAmp: 0, layers: true, upper: 4.0, upP: 0.65, plinthUp: 0.5,
    arch: [['atrium', 40], ['anchor', 14], ['plinths', 10], ['terrace', 7], ['maze', 12], ['offices', 8]],
    startArch: 'atrium', exitArch: 'descent', start: 'floor',
    palettes: [
      [{ floor: 0, floor2: 1, basin: 14, wall: 2, wall2: 3, ceil: 4 }, 44],
      [{ floor: 1, floor2: 0, basin: 14, wall: 2, wall2: 3, ceil: 4 }, 26],
      [{ floor: 0, floor2: 6, basin: 14, wall: 3, wall2: 2, ceil: 4 }, 18],
    ],
    // back-of-house: block walls and sealed concrete
    archPal: {
      maze: { floor: 7, floor2: 7, basin: 7, wall: 12, wall2: 5, ceil: 5 },
      offices: { floor: 6, floor2: 7, basin: 7, wall: 5, wall2: 12, ceil: 4 },
    },
    lightCols: [[1.0, 0.95, 0.86], [0.8, 0.95, 1.15], [1.0, 0.55, 0.7], [1, 1, 1]],
    lightColW: [[0, 84], [2, 6], [1, 10]],
    fakeDoors: { maze: 0.06, offices: 0.1 },
    portals: [['door', 12, 2, 2], ['opening', 22, 4, 6], ['wide', 44, 8, 14], ['grand', 22, 16, 24]],
    patterns: [22, 22, 28, 28],
  },
  { // 3 — a housing estate at night, under a ceiling: no zone walls, streets on every block edge;
    // every two blocks the hall itself is partitioned by a wall with gates in it (`walls`)
    water: false, levelAmp: 0, layers: true, open: true, road: 5, post: streets, walls: { open: 0.3 },
    arch: [['lots', 66], ['park', 10], ['carpark', 10], ['hall', 8], ['close', 6]],
    startArch: 'lots', exitArch: 'home', start: 'road',
    palettes: [[{ floor: 0, floor2: 1, basin: 7, wall: 12, wall2: 2, ceil: 11 }, 1]],
    lightCols: [[1.0, 0.76, 0.46], [0.55, 0.72, 1.0], [1.0, 0.6, 0.28], [1, 1, 1]],
    lightColW: [[0, 1]],
    fakeDoors: {},
    portals: [['open', 1, 6, 10]],
    patterns: [30, 16, 27, 27],
  },
];

// how much likelier an archetype gets in a 1-, 2- or 4-block zone
const SIZEW = {
  void: [0.25, 1, 4], cistern: [0.25, 1, 4], pillars: [1, 1.6, 1.6], hills: [1, 1.6, 1.6],
  anchor: [0.5, 1.2, 2], close: [0, 0, 6], hall: [1, 1.5, 0.5], park: [0.6, 1, 2.5], carpark: [1, 1, 0.4],
};

const stairsCount = (delta) => Math.max(0, Math.ceil(Math.abs(delta) / STEP - 1e-6) - 1);

// ------------------------------------------------------------------------------------------
// Archetypes
// ------------------------------------------------------------------------------------------
const ARCH = {};

// Irregular lattice of partitions. A random spanning tree guarantees every room is reachable,
// then extra edges are opened / windowed so it never reads as a "maze puzzle".
ARCH.maze = {
  H: (r, lv) => (lv === 0 ? r.pick([2.4, 2.6, 2.6, 2.8]) : r.pick([2.8, 3.0, 3.4])),
  gen(c, r) {
    const { W, D, base } = c;
    const smin = r.pick([4, 4, 5, 6]), smax = smin + r.pick([2, 4, 6]);
    const xs = lines(r, W, smin, smax), zs = lines(r, D, smin, smax);
    const nx = xs.length - 1, nz = zs.length - 1;
    const rid = (i, j) => i + j * nx;
    const edges = [];
    for (let j = 0; j < nz; j++) for (let i = 1; i < nx; i++) edges.push({ v: 1, i, j, a: rid(i - 1, j), b: rid(i, j) });
    for (let j = 1; j < nz; j++) for (let i = 0; i < nx; i++) edges.push({ v: 0, i, j, a: rid(i, j - 1), b: rid(i, j) });
    r.shuffle(edges);
    const uf = new Int32Array(nx * nz).map((_, k) => k);
    const find = (a) => { while (uf[a] !== a) a = uf[a] = uf[uf[a]]; return a; };
    const deg = new Uint8Array(nx * nz);
    for (const e of edges) {
      const fa = find(e.a), fb = find(e.b);
      if (fa !== fb) { uf[fa] = fb; e.tree = true; deg[e.a]++; deg[e.b]++; }
    }
    const openP = r.range(0.22, 0.6), winP = 0.14;
    const vt = new Int8Array(nx * nz).fill(-1), ht = new Int8Array(nx * nz).fill(-1);
    const solidRoom = new Uint8Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++)
      if (deg[rid(i, j)] === 1 && r() < 0.1 && !c.anyKeep(xs[i] - 1, zs[j] - 1, xs[i + 1] + 2, zs[j + 1] + 2)) solidRoom[rid(i, j)] = 1;
    const stamp = (x0, z0, dx, dz, len, t) => {
      if (t === 0) return;
      let g0 = -1, g1 = -1, hdr = false, win = false;
      if (t === 1) { const gw = Math.min(len, r.int(2, 3)); g0 = r.int(0, len - gw); g1 = g0 + gw; hdr = r() < 0.5; }
      if (t === 3 && len >= 3) { g0 = 1; g1 = len - 1; win = true; }
      for (let k = 0; k < len; k++) {
        const x = x0 + dx * k, z = z0 + dz * k, i = c.i(x, z);
        if (k >= g0 && k < g1) {
          if (win) { c.F[i] = base + 1.0; c.C[i] = base + 2.0; c.fm[i] = LAYER.PLASTER; }
          else if (hdr) c.C[i] = Math.min(c.C[i], base + 2.2);
        } else c.setSolid(x, z);
      }
    };
    for (const e of edges) {
      let t;
      if (e.tree) t = r() < openP ? 0 : 1;
      else { const x = r(); t = x < openP * 0.6 ? 0 : x < openP * 0.6 + 0.14 ? 1 : x < 1 - winP ? 2 : 3; }
      if (solidRoom[e.a] || solidRoom[e.b]) t = 2;
      e.t = t;
      if (e.v) { vt[rid(e.i, e.j)] = t; stamp(xs[e.i], zs[e.j] + 1, 0, 1, zs[e.j + 1] - zs[e.j] - 1, t); }
      else { ht[rid(e.i, e.j)] = t; stamp(xs[e.i] + 1, zs[e.j], 1, 0, xs[e.i + 1] - xs[e.i] - 1, t); }
    }
    for (let j = 1; j < nz; j++) for (let i = 1; i < nx; i++) {
      const any = vt[rid(i, j - 1)] > 0 || vt[rid(i, j)] > 0 || ht[rid(i - 1, j)] > 0 || ht[rid(i, j)] > 0;
      if (any || r() < 0.5) c.setSolid(xs[i], zs[j]);
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      if (solidRoom[rid(i, j)]) { c.fillSolid(xs[i], zs[j], Math.min(W, xs[i + 1] + 1), Math.min(D, zs[j + 1] + 1)); continue; }
      if (r() < c.zd.lightP) c.panel((xs[i] + xs[i + 1] + 1) >> 1, (zs[j] + zs[j + 1] + 1) >> 1);
    }
  },
};

// Open hall with a grid of columns and (sometimes) a coffered ceiling.
ARCH.pillars = {
  H: (r) => r.pick([3.2, 3.6, 4.0, 4.8, 5.6]),
  gen(c, r) {
    const { W, D } = c;
    const P = r.pick([8, 10, 12, 14, 16]), s = r.pick([1, 2, 2, 3]);
    const ox = r.int(4, 3 + P), oz = r.int(4, 3 + P);
    const beams = r() < 0.5, drop = r.pick([0.4, 0.4, 0.8]);
    const md = (v, o) => (((v - o) % P) + P) % P;
    if (beams) for (let z = 1; z < D; z++) for (let x = 1; x < W; x++)
      if (md(x, ox) < s || md(z, oz) < s) c.C[c.i(x, z)] -= drop;
    for (let z = oz; z < D - s - 1; z += P) for (let x = ox; x < W - s - 1; x += P)
      if (!c.anyKeep(x - 1, z - 1, x + s + 1, z + s + 1)) c.fillSolid(x, z, x + s, z + s);
    const h = P >> 1;
    for (let z = oz - h; z < D - 2; z += P) for (let x = ox - h; x < W - 2; x += P)
      if (x > 2 && z > 2 && r() < c.zd.lightP) c.panel(x + (s >> 1), z + (s >> 1));
  },
};

// Concentric steps following the distance to the walkway: sunken theatres, ziggurats, moats.
ARCH.terrace = {
  H: (r, lv) => (lv === 2 ? r.pick([7.6, 8.0]) : r.pick([3.2, 3.6, 4.0, 4.4])),
  gen(c, r) {
    const { W, D, base } = c;
    c.ring(r.int(3, 5));
    const dist = distField(W, D, c.keep, true);
    const kind = r.pick(c.cfg.water ? ['pit', 'pit', 'moat', 'moat', 'zig'] : ['pit', 'pit', 'zig', 'moat', 'ridge']);
    const tw = r.pick([[1], [1, 1, 2], [2], [1, 1, 1, 6], [2, 2, 8], [3], [1, 4]]);
    const prof = new Int16Array(64);
    let d = 1, lvl = 0;
    const seg = (dir, count) => { for (let k = 0; k < count; k++) { lvl += dir; const w = r.pick(tw); for (let t = 0; t < w && d < 64; t++) prof[d++] = lvl; } };
    const flat = (w) => { for (let t = 0; t < w && d < 64; t++) prof[d++] = lvl; };
    if (kind === 'pit') seg(-1, r.int(4, 14));
    else if (kind === 'zig') seg(1, r.int(3, 9));
    else if (kind === 'moat') { const n = r.int(2, 6); seg(-1, n); flat(r.int(3, 7)); seg(1, n + r.int(0, 3)); }
    else { const n = r.int(2, 5); seg(1, n); flat(r.int(2, 4)); seg(-1, n + r.int(2, 8)); }
    while (d < 64) prof[d++] = lvl;
    let maxL = 0;
    const cmode = r.pick(['flat', 'flat', 'follow', 'mirror']);
    const H0 = c.H;
    for (let i = 0; i < W * D; i++) {
      if (c.keep[i]) continue;
      const L = prof[Math.min(63, Math.max(0, dist[i]))];
      c.F[i] = base + L * STEP;
      if (L > maxL) maxL = L;
      if (L < 0) c.fm[i] = c.pal.basin;
    }
    if (cmode === 'flat') { c.H = H0 + maxL * STEP; c.C.fill(base + c.H); }
    else for (let i = 0; i < W * D; i++) {
      const L = Math.round((c.F[i] - base) / STEP);
      if (cmode === 'follow') c.C[i] = c.F[i] + H0;
      else c.C[i] = Math.max(base + H0 + Math.round(Math.max(0, -L) * 0.5) * STEP, c.F[i] + 2.6);
    }
    if (c.cfg.water) addWater(c, base - r.pick([0.05, 0.05, 0.45, 0.85]));
    const P = r.pick([8, 10, 12]);
    c.lightGrid(r, P, P, c.zd.lightP);
  },
};

// Raised daises and sunken basins (pools on the tile level), each with stairs cut into a side.
ARCH.plinths = {
  H: (r, lv) => (lv === 2 ? r.pick([7.6, 8.0]) : r.pick([4.0, 4.4, 4.8, 5.6])),
  gen(c, r) {
    const { W, D, base } = c;
    const occ = new Uint8Array(c.keep);
    const water = c.cfg.water;
    const wl = base - 0.05;
    const free = (x0, z0, x1, z1) => {
      if (x0 < 3 || z0 < 3 || x1 > W - 2 || z1 > D - 2) return false;
      for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) if (occ[x + z * W]) return false;
      return true;
    };
    const count = r.int(2, 4) * c.zd.bw * c.zd.bh;
    let placed = 0;
    for (let tries = 0; tries < 60 && placed < count; tries++) {
      const w = r.int(8, 24), d = r.int(8, 24);
      const x0 = r.int(3, W - w - 3), z0 = r.int(3, D - d - 3);
      if (x0 < 3 || z0 < 3 || !free(x0 - 3, z0 - 3, x0 + w + 3, z0 + d + 3)) continue;
      for (let z = z0 - 2; z < z0 + d + 2; z++) for (let x = x0 - 2; x < x0 + w + 2; x++) occ[x + z * W] = 1;
      placed++;
      const up = r() < (c.cfg.plinthUp ?? (water ? 0.18 : 0.5));
      let mag = r.int(3, 9);
      mag = Math.min(mag, Math.min(w, d) - 3);
      if (up) mag = Math.min(mag, Math.floor((c.H - 2.4) / STEP + 1e-6));
      if (mag < 1) continue;
      const sign = up ? 1 : -1, top = base + sign * mag * STEP;
      for (let z = z0; z < z0 + d; z++) for (let x = x0; x < x0 + w; x++) {
        const i = c.i(x, z);
        c.F[i] = top; c.fm[i] = up ? c.pal.floor2 : c.pal.basin;
      }
      const sides = r.shuffle([0, 1, 2, 3]).slice(0, r() < 0.45 ? 2 : 1);
      for (const sd of sides) {
        const len = sd < 2 ? d : w;
        const sw = r.int(3, Math.max(3, Math.min(8, len - 2)));
        const off = r.int(1, Math.max(1, len - sw - 1));
        const cells = [];
        let clash = false;
        // a flight needs untouched floor two cells around it, or two flights could wall off a pocket
        for (let k = 1; k <= mag + 2; k++) for (let t = -2; t < sw + 2; t++) {
          let x, z;
          if (sd === 0) { x = x0 + k - 1; z = z0 + off + t; }
          else if (sd === 1) { x = x0 + w - k; z = z0 + off + t; }
          else if (sd === 2) { x = x0 + off + t; z = z0 + k - 1; }
          else { x = x0 + off + t; z = z0 + d - k; }
          if (x < x0 || z < z0 || x >= x0 + w || z >= z0 + d) continue;
          if (Math.abs(c.F[c.i(x, z)] - top) > 1e-3) clash = true;
          if (k <= mag && t >= 0 && t < sw) cells.push([x, z, k]);
        }
        if (!clash) for (const [x, z, k] of cells) c.F[c.i(x, z)] = base + sign * k * STEP;
      }
      if (!up && water) {
        for (let z = z0; z < z0 + d; z++) for (let x = x0; x < x0 + w; x++) { const i = c.i(x, z); if (c.F[i] < wl - 0.04) c.wat[i] = wl; }
        if (r() < 0.35) c.light(x0 + (w >> 1) - 1, z0 + (d >> 1) - 1, 2, 2, { floor: true, col: 1, E: 1.4, well: 0, dead: false });
      } else if (up && r() < 0.5) {
        const s = r.int(1, 2);
        c.fillSolid(x0 + (w >> 1), z0 + (d >> 1), x0 + (w >> 1) + s, z0 + (d >> 1) + s);
      }
    }
    const P = r.pick([8, 10, 12]);
    c.lightGrid(r, P, P, c.zd.lightP);
  },
};

// Recursive room subdivision with corridors, doors, interior windows; each room has its own finish.
ARCH.offices = {
  H: (r) => r.pick([2.6, 2.6, 2.8]),
  gen(c, r) {
    const { W, D, base } = c;
    const MIN = 5;
    const doors = [], rooms = [];
    const wallLine = (vert, s, a0, a1, extra) => {
      for (let a = a0; a < a1; a++) vert ? c.setSolid(s, a) : c.setSolid(a, s);
      const len = a1 - a0;
      const nd = 1 + (extra ? r.int(0, Math.max(0, Math.floor(len / 14))) : 0);
      const spans = [];
      for (let k = 0; k < nd; k++) {
        const dw = r() < 0.75 ? 2 : 3;
        const a = r.int(a0 + 1, Math.max(a0 + 1, a1 - dw - 1));
        doors.push({ vert, s, a, dw });
        spans.push([a - 2, a + dw + 2]);
      }
      if (len >= 10 && r() < 0.3) {
        const wlen = r.int(3, 6), a = r.int(a0 + 1, a1 - wlen - 1);
        if (!spans.some(([p, q]) => a < q && a + wlen > p))
          for (let t = 0; t < wlen; t++) {
            const i = vert ? c.i(s, a + t) : c.i(a + t, s);
            c.F[i] = base + 1.0; c.C[i] = base + 2.0; c.fm[i] = LAYER.PLASTER;
          }
      }
    };
    const split = (x0, z0, x1, z1, depth) => {
      const w = x1 - x0, d = z1 - z0;
      const canV = w >= 2 * MIN + 1, canH = d >= 2 * MIN + 1;
      if ((!canV && !canH) || (depth >= 2 && w * d < 260 && r() < 0.4) || (depth >= 1 && w * d < 100)) { rooms.push({ x0, z0, x1, z1 }); return; }
      const vert = canV && (!canH || (w > d ? r() < 0.8 : r() < 0.2));
      const a0 = vert ? x0 : z0, a1 = vert ? x1 : z1, p0 = vert ? z0 : x0, p1 = vert ? z1 : x1;
      const sub = (lo, hi) => (vert ? split(lo, z0, hi, z1, depth + 1) : split(x0, lo, x1, hi, depth + 1));
      if (a1 - a0 >= 2 * MIN + 7 && r() < 0.38) {
        const cw = r.int(3, 4), s = r.int(a0 + MIN, a1 - MIN - cw - 2);
        wallLine(vert, s, p0, p1, true); wallLine(vert, s + cw + 1, p0, p1, true);
        rooms.push(vert ? { x0: s + 1, z0, x1: s + cw + 1, z1, cor: 1 } : { x0, z0: s + 1, x1, z1: s + cw + 1, cor: 2 });
        sub(a0, s); sub(s + cw + 2, a1);
      } else {
        const s = r.int(a0 + MIN, a1 - MIN - 1);
        wallLine(vert, s, p0, p1, false);
        sub(a0, s); sub(s + 1, a1);
      }
    };
    split(1, 1, W, D, 0);
    for (const rm of rooms) {
      const wm = rm.cor ? c.pal.wall : r.pick([c.pal.wall, c.pal.wall, c.pal.wall2, LAYER.PLASTER]);
      const ch = rm.cor ? c.H : r.pick([2.4, c.H, c.H, c.H + 0.4]);
      const fm = !rm.cor && r() < 0.18 ? c.pal.floor2 : c.pal.floor;
      for (let z = rm.z0; z < rm.z1; z++) for (let x = rm.x0; x < rm.x1; x++) {
        const i = c.i(x, z);
        if (c.F[i] > 5000 || c.F[i] > base + 0.5) continue;
        c.C[i] = base + ch; c.wm[i] = wm; c.fm[i] = fm;
      }
      if (rm.cor) {
        const len = rm.cor === 1 ? rm.z1 - rm.z0 : rm.x1 - rm.x0;
        for (let t = 4; t < len - 2; t += 8)
          if (r() < c.zd.lightP + 0.2) rm.cor === 1 ? c.panel((rm.x0 + rm.x1) >> 1, rm.z0 + t) : c.panel(rm.x0 + t, (rm.z0 + rm.z1) >> 1);
      } else if (r() < c.zd.lightP) c.panel((rm.x0 + rm.x1) >> 1, (rm.z0 + rm.z1) >> 1);
    }
    for (const dr of doors) for (let t = 0; t < dr.dw; t++) for (let k = -2; k <= 2; k++) {
      const x = dr.vert ? dr.s + k : dr.a + t, z = dr.vert ? dr.a + t : dr.s + k;
      if (x < 1 || z < 1 || x >= W || z >= D) continue;
      const i = c.i(x, z);
      if (k === 0) { c.F[i] = base; c.C[i] = base + 2.2; c.fm[i] = c.pal.floor; }
      else if (c.F[i] > base + 0.5) { c.F[i] = base; c.C[i] = base + c.H; c.fm[i] = c.pal.floor; }
    }
  },
};

// Walls pierced by a rhythm of arches, optionally with stepped vaults between them.
ARCH.arcade = {
  H: (r) => r.pick([3.2, 3.6, 4.0, 4.4]),
  gen(c, r) {
    const { W, D, base } = c;
    const mode = r.pick(['x', 'z', 'both', 'both']);
    const P = r.pick([8, 10, 12, 14]), q = r.pick([4, 5, 6, 8]), pier = r.int(1, 2);
    const ah = Math.min(c.H - 0.4, r.pick([2.2, 2.4, 2.8]));
    const ox = r.int(0, P - 1), oz = r.int(0, P - 1), po = r.int(0, q - 1);
    const md = (v, m) => ((v % m) + m) % m;
    const vault = r() < 0.6 ? r.pick([1, 1, 2]) : 0;
    const H0 = c.H;
    for (let z = 1; z < D; z++) for (let x = 1; x < W; x++) {
      const gx = c.gx0 + x, gz = c.gz0 + z;
      const lx = mode !== 'z' ? md(gx - ox, P) : -1, lz = mode !== 'x' ? md(gz - oz, P) : -1;
      const onX = lx === 0, onZ = lz === 0;
      const i = c.i(x, z);
      if (onX || onZ) {
        const t = onX && onZ ? 0 : md((onX ? gz : gx) - po, q);
        if (t < pier) c.setSolid(x, z); else c.C[i] = base + ah;
      } else if (vault) {
        let dl = 99;
        if (lx > 0) dl = Math.min(dl, lx, P - lx);
        if (lz > 0) dl = Math.min(dl, lz, P - lz);
        c.C[i] = base + H0 + Math.min(dl - 1, 3) * STEP * vault;
      }
    }
    c.H = H0;
    const h = P >> 1;
    for (let z = 1; z < D; z++) for (let x = 1; x < W; x++) {
      const gx = c.gx0 + x, gz = c.gz0 + z;
      const cx = mode !== 'z' ? md(gx - ox, P) === h : md(gx, 8) === 4;
      const cz = mode !== 'x' ? md(gz - oz, P) === h : md(gz, 8) === 4;
      if (cx && cz && frand(c.zd.seed, gx, gz, 9) < c.zd.lightP) c.panel(x, z);
    }
  },
};

// A walkable stepped landscape: noise (or waves) forced to be 1-step Lipschitz so every cell
// can be walked onto from its neighbours. Carpeted dunes / tiled lagoons.
ARCH.hills = {
  H: (r) => r.pick([3.0, 3.4, 4.0]),
  gen(c, r) {
    const { W, D, base } = c, n = W * D;
    const amp = r.int(3, 8) * STEP, mode = r.pick(['dunes', 'dunes', 'waves']);
    const fq = 1 / r.range(9, 16), sd = r.int(0, 1e6);
    const ang = r() * Math.PI, ca = Math.cos(ang), sa = Math.sin(ang), lam = r.range(10, 22);
    const h = new Float32Array(n);
    const dk = distField(W, D, c.keep, false);
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const gx = c.gx0 + x, gz = c.gz0 + z;
      let v = mode === 'dunes'
        ? (vnoise(sd, gx * fq, gz * fq) * 0.7 + vnoise(sd + 1, gx * fq * 2.3, gz * fq * 2.3) * 0.3 - 0.5) * 2.8 * amp
        : Math.sin(((gx * ca + gz * sa) * Math.PI * 2) / lam) * amp;
      const lim = STEP * Math.max(0, dk[x + z * W]);
      h[x + z * W] = Math.max(-lim, Math.min(lim, v));
    }
    // min-plus envelope (two raster passes are exact for the Manhattan metric)
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const i = x + z * W;
      if (x > 0) h[i] = Math.min(h[i], h[i - 1] + STEP);
      if (z > 0) h[i] = Math.min(h[i], h[i - W] + STEP);
    }
    for (let z = D - 1; z >= 0; z--) for (let x = W - 1; x >= 0; x--) {
      const i = x + z * W;
      if (x < W - 1) h[i] = Math.min(h[i], h[i + 1] + STEP);
      if (z < D - 1) h[i] = Math.min(h[i], h[i + W] + STEP);
    }
    let maxH = 0;
    const follow = r() < 0.4, H0 = c.H;
    for (let i = 0; i < n; i++) {
      const k = Math.round(h[i] / STEP);
      c.F[i] = base + k * STEP;
      if (k > maxH) maxH = k;
      if (k < -1) c.fm[i] = c.pal.basin;
    }
    if (follow) for (let i = 0; i < n; i++) c.C[i] = c.F[i] + H0;
    else { c.H = H0 + maxH * STEP; c.C.fill(base + c.H); }
    if (c.cfg.water) addWater(c, base - r.pick([0.25, 0.25, 0.45]));
    const P = r.pick([8, 10, 12]);
    c.lightGrid(r, P, P, c.zd.lightP);
  },
};

// A huge dark hall with almost nothing in it.
ARCH.void = {
  H: (r) => r.pick([6.0, 7.0, 8.0, 9.0]),
  gen(c, r) {
    const { W, D, base } = c;
    const cx = (W >> 1) + r.int(-3, 3), cz = (D >> 1) + r.int(-3, 3);
    const piece = r.pick(['room', 'stair', 'monolith', 'ring', 'none', 'room', 'stair']);
    if (piece === 'room') {
      const hw = r.int(4, 7), hd = r.int(4, 7);
      const x0 = cx - hw, x1 = cx + hw, z0 = cz - hd, z1 = cz + hd;
      if (!c.anyKeep(x0 - 1, z0 - 1, x1 + 2, z1 + 2)) {
        for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
          const i = c.i(x, z);
          if (x === x0 || x === x1 || z === z0 || z === z1) c.setSolid(x, z);
          else { c.C[i] = base + 2.6; c.wm[i] = c.pal.wall2; c.fm[i] = c.pal.floor2; }
        }
        const sd = r.int(0, 3), t = r.int(-1, 1);
        for (let k = 0; k < 2; k++) {
          const x = sd === 0 ? x0 : sd === 1 ? x1 : cx + t + k, z = sd === 2 ? z0 : sd === 3 ? z1 : cz + t + k;
          const i = c.i(x, z);
          c.F[i] = base; c.C[i] = base + 2.2;
        }
        c.panel(cx, cz, { dead: false, flick: r() < 0.3, E: 1.2, well: 0, size: [2, 2] });
      }
    } else if (piece === 'stair') {
      const n = Math.floor((c.H - 2.2) / STEP + 1e-6), sw = r.int(3, 6);
      const vert = r() < 0.5, dir = r() < 0.5 ? 1 : -1;
      const len = n + 3;
      const a0 = (vert ? cz : cx) - dir * (len >> 1);
      const b0 = (vert ? cx : cz) - (sw >> 1);
      const cells = [];
      let ok = true;
      for (let k = 1; k <= len; k++) for (let t = 0; t < sw; t++) {
        const a = a0 + dir * k, b = b0 + t;
        const x = vert ? b : a, z = vert ? a : b;
        if (x < 4 || z < 4 || x > W - 5 || z > D - 5 || c.keep[c.i(x, z)]) ok = false;
        cells.push([x, z, Math.min(k, n)]);
      }
      if (ok) for (const [x, z, k] of cells) { const i = c.i(x, z); c.F[i] = base + k * STEP; c.fm[i] = c.pal.floor2; }
      if (ok && r() < 0.6) { const [x, z] = cells[cells.length - 1 - (sw >> 1)]; c.light(x - 1, z - 1, 2, 2, { dead: true, well: 0 }); }
    } else if (piece === 'monolith') {
      const hw = r.int(5, 9);
      if (!c.anyKeep(cx - hw - 1, cz - hw - 1, cx + hw + 1, cz + hw + 1)) c.fillSolid(cx - hw, cz - hw, cx + hw, cz + hw);
    } else if (piece === 'ring') {
      const rad = r.int(9, 14), np = r.int(8, 14);
      for (let k = 0; k < np; k++) {
        const x = Math.round(cx + Math.cos((k / np) * 6.283) * rad), z = Math.round(cz + Math.sin((k / np) * 6.283) * rad);
        if (x > 3 && z > 3 && x < W - 4 && z < D - 4 && !c.anyKeep(x - 1, z - 1, x + 3, z + 3)) c.fillSolid(x, z, x + 2, z + 2);
      }
      c.panel(cx, cz, { dead: false, E: 1.3, well: 0, size: [2, 2] });
    }
    const nl = r.int(1, 2) * c.zd.bw * c.zd.bh;
    for (let k = 0; k < nl; k++) c.panel(r.int(6, W - 6), r.int(6, D - 6), { dead: false, flick: r() < 0.25, E: 1.5, well: 0, size: [2, 2] });
    for (let k = 0; k < 6; k++) c.panel(r.int(6, W - 6), r.int(6, D - 6), { dead: true, well: 0, size: [2, 2] });
  },
};

// Level 0 exit: every tube is dead but one, and the carpet sags into a square of nothing.
ARCH.pitroom = {
  H: () => 3.0,
  gen(c, r) {
    const { W, D, base } = c;
    const { px, pz } = c.world.exitSpot(c.zd.bx, c.zd.bz);
    const P = 12, ox = r.int(5, 10), oz = r.int(5, 10);
    for (let z = oz; z < D - 3; z += P) for (let x = ox; x < W - 3; x += P) {
      if (Math.abs(x - px - 1) < 9 && Math.abs(z - pz - 1) < 9) continue;
      if (!c.anyKeep(x - 1, z - 1, x + 3, z + 3)) c.fillSolid(x, z, x + 2, z + 2);
    }
    for (let z = pz - 6; z < pz + 10; z++) for (let x = px - 6; x < px + 10; x++) {
      const dx = x < px ? px - x : x > px + 3 ? x - px - 3 : 0, dz = z < pz ? pz - z : z > pz + 3 ? z - pz - 3 : 0;
      const d = Math.max(dx, dz), i = c.i(x, z);
      if (d === 0) { c.F[i] = base - PIT_DEPTH; c.wm[i] = LAYER.DARK; c.fm[i] = LAYER.DARK; }
      else if (d === 1) c.F[i] = base - 2 * STEP;
      else if (d === 2) c.F[i] = base - STEP;
      if (d > 0 && d <= 4 + ((hash(c.zd.seed, x, z) & 3) === 0 ? 1 : 0)) c.fm[i] = LAYER.SPECIAL;
    }
    for (let z = 6; z < D - 3; z += 8) for (let x = 6; x < W - 3; x += 8) c.panel(x, z, { dead: true, well: 0, size: [2, 2] });
    const ang = r() * 6.283;
    c.panel(px + 2 + Math.round(Math.cos(ang) * 7), pz + 2 + Math.round(Math.sin(ang) * 7), { dead: false, flick: true, E: 0.9, well: 0, size: [2, 2] });
  },
};

// Level 1 arrival: a pool under the dark shaft you fell from.
ARCH.startpool = {
  H: () => 4.6,
  gen(c, r) {
    const { base } = c;
    const x0 = 19, z0 = 20, w = 24, d = 20, mag = 6, wl = base - 0.05;
    for (let z = z0; z < z0 + d; z++) for (let x = x0; x < x0 + w; x++) {
      const i = c.i(x, z);
      c.F[i] = base - mag * STEP; c.fm[i] = c.pal.basin;
    }
    for (let k = 1; k <= mag; k++) for (let t = 0; t < 6; t++) { const i = c.i(x0 + k - 1, z0 + 7 + t); c.F[i] = base - k * STEP; }
    for (let k = 1; k <= mag; k++) for (let t = 0; t < 5; t++) { const i = c.i(x0 + 12 + t, z0 + d - k); c.F[i] = Math.max(c.F[i], base - k * STEP); }
    addWater(c, wl);
    const sx = x0 + (w >> 1) - 2, sz = z0 + (d >> 1) - 2;
    for (let z = sz; z < sz + 4; z++) for (let x = sx; x < sx + 4; x++) { const i = c.i(x, z); c.C[i] = base + 60; c.wm[i] = LAYER.DARK; c.cm[i] = LAYER.DARK; }
    for (const [x, z] of [[8, 8], [40, 8], [8, 40], [40, 40], [24, 8], [8, 26], [42, 28], [26, 44]])
      c.light(x - 2, z - 2, 4, 4, { dead: false, well: 1.2, E: 1.25 });
    for (const [x, z] of [[14, 14], [36, 14], [14, 40], [36, 42]]) if (!c.anyKeep(x - 1, z - 1, x + 3, z + 3)) c.fillSolid(x, z, x + 2, z + 2);
  },
};

// Level 1 exit: a dark, ankle-deep hall and a stair climbing into white.
ARCH.ascent = {
  H: () => 3.6,
  gen(c, r) {
    const { W, D, base } = c;
    for (let i = 0; i < W * D; i++) if (!c.keep[i]) { c.F[i] = base - STEP; c.wat[i] = base - 0.05; c.fm[i] = c.pal.basin; }
    for (const [x, z, k] of c.world.ascentCells(c.zd.bx, c.zd.bz)) {
      const i = c.i(x, z), kk = Math.min(k, 22);
      c.F[i] = base - STEP + kk * 0.25; c.C[i] = Math.max(base + c.H, c.F[i] + 3.0);
      c.wat[i] = NOWATER; c.fm[i] = kk > 9 ? LAYER.SPECIAL : c.pal.floor;
      if (kk > 9) { c.wm[i] = LAYER.SPECIAL; c.cm[i] = LAYER.SPECIAL; }
    }
    const cells = c.world.ascentCells(c.zd.bx, c.zd.bz);
    for (let k = 9; k <= 25; k += 4) {
      const [x, z] = cells[(k - 1) * 4 + 1];
      const [x2, z2] = cells[(k - 1) * 4 + 2];
      c.light(Math.min(x, x2), Math.min(z, z2), x === x2 ? 1 : 2, x === x2 ? 2 : 1, { dead: false, col: 3, E: 0.4 + (k - 9) * 0.3, well: 0, emi: 2 + k * 0.5 });
    }
    for (let k = 0; k < 3; k++) c.panel(r.int(6, W - 6), r.int(6, D - 6), { dead: false, col: 1, E: 0.35, floor: true, well: 0, size: [2, 2] });
  },
};

// Sink the plain floor a step and cover it with a film of water (tile level only).
function flood(c) {
  const n = c.W * c.D, wl = c.base - 0.05;
  for (let i = 0; i < n; i++) {
    if (c.keep[i] || c.F[i] > 5000) continue;
    if (Math.abs(c.F[i] - c.base) < 0.01) { c.F[i] = c.base - STEP; c.fm[i] = c.pal.basin; }
    if (c.F[i] < wl - 0.04) c.wat[i] = wl;
  }
}

// Doors that lead nowhere: a door leaf painted on a straight piece of wall.
function fakeDoors(c, r, p) {
  const { W, D, F, C, base } = c;
  const ok = (x, z) => {
    if (!c.inb(x, z)) return false;
    const i = x + z * W;
    return Math.abs(F[i] - base) < 0.01 && C[i] >= base + 2.39 && !c.dd[i];
  };
  const S = (x, z) => c.sol(x, z);
  for (let z = 1; z < D; z++) for (let x = 1; x < W - 1; x++) {
    if (!((c.gx0 + x) & 1) && ok(x, z) && ok(x + 1, z)) {
      if (S(x - 1, z - 1) && S(x, z - 1) && S(x + 1, z - 1) && S(x + 2, z - 1) && r() < p) { c.dd[c.i(x, z)] |= 4; c.dd[c.i(x + 1, z)] |= 4; }
      else if (S(x - 1, z + 1) && S(x, z + 1) && S(x + 1, z + 1) && S(x + 2, z + 1) && r() < p) { c.dd[c.i(x, z)] |= 8; c.dd[c.i(x + 1, z)] |= 8; }
    }
    if (!((c.gz0 + z) & 1) && z < D - 1 && ok(x, z) && ok(x, z + 1)) {
      if (S(x - 1, z - 1) && S(x - 1, z) && S(x - 1, z + 1) && S(x - 1, z + 2) && r() < p) { c.dd[c.i(x, z)] |= 1; c.dd[c.i(x, z + 1)] |= 1; }
      else if (S(x + 1, z - 1) && S(x + 1, z) && S(x + 1, z + 1) && S(x + 1, z + 2) && r() < p) { c.dd[c.i(x, z)] |= 2; c.dd[c.i(x, z + 1)] |= 2; }
    }
  }
}

Object.assign(ARCH, BATHS, MALL, ESTATE);

// ------------------------------------------------------------------------------------------
// World
// ------------------------------------------------------------------------------------------
const NONE = { fade: 0, white: false, done: false };
const clamp01 = (v) => Math.max(0, Math.min(1, v));

export class World {
  constructor(level, seed) {
    this.level = level;
    this.cfg = LEVELS[level];
    this.seed = hash(seed >>> 0, level, 77);
    this.zones = new Map();
    this.byBlock = new Map();
    this.data = new Map();
    this.startBlock = this._pickStart();
  }

  // the exit block of region (rx, rz): one per region, except that there is none within
  // START_CLEAR blocks of the start (so the way out is far, but exits are as rare as ever elsewhere)
  rawExitBlock(rx, rz) {
    const h = hash(this.seed, rx, rz, 101);
    return [rx * RG + (h % RG), rz * RG + ((h >>> 8) % RG)];
  }
  exitBlock(rx, rz) {
    const e = this.rawExitBlock(rx, rz), s = this.startBlock;
    return Math.hypot(e[0] - s[0], e[1] - s[1]) < START_CLEAR ? null : e;
  }
  isExit(bi, bj) {
    const e = this.exitBlock(Math.floor(bi / RG), Math.floor(bj / RG));
    return !!e && e[0] === bi && e[1] === bj;
  }
  // the start is a block START_CLEAR to START_FAR blocks (about 170-205 m) from the nearest exit
  // that is left once the ones closer than that have been taken away
  _pickStart() {
    const exits = [];
    for (let rz = -4; rz <= 4; rz++) for (let rx = -4; rx <= 4; rx++) exits.push(this.rawExitBlock(rx, rz));
    const all = [];
    for (let bj = -RG; bj < 2 * RG; bj++) for (let bi = -RG; bi < 2 * RG; bi++) {
      let m = 99;
      for (const e of exits) { const d = Math.hypot(e[0] - bi, e[1] - bj); if (d >= START_CLEAR) m = Math.min(m, d); }
      all.push([bi, bj, m]);
    }
    let list = all.filter((c) => c[2] <= START_FAR);
    if (!list.length) { const lo = Math.min(...all.map((c) => c[2])); list = all.filter((c) => c[2] <= lo + 0.3); }
    return list[hash(this.seed, 5, 5, 5) % list.length];
  }
  isStart(bi, bj) { return this.startBlock[0] === bi && this.startBlock[1] === bj; }

  // where exactly the exit sits inside its block (local cells)
  exitSpot(bi, bj) {
    const h = hash(this.seed, bi, bj, 202);
    if (this.level === 0) return { px: 22 + (h % 13), pz: 22 + ((h >>> 8) % 13) };
    return { dir: (h >>> 4) % 4, lat: 19 + ((h >>> 8) % 20) };
  }
  // the 25-step, 4-wide flight of the stair (level 1, up) and of the escalator (level 2, down)
  ascentCells(bi, bj) {
    const { dir, lat } = this.exitSpot(bi, bj);
    const out = [];
    for (let k = 1; k <= 25; k++) for (let t = 0; t < 4; t++) {
      if (dir === 0) out.push([lat + t, 17 + k, k]);
      else if (dir === 1) out.push([lat + t, 44 - k, k]);
      else if (dir === 2) out.push([17 + k, lat + t, k]);
      else out.push([44 - k, lat + t, k]);
    }
    return out;
  }
  // world-space description of the exit of region (rx, rz)
  exitInfo(rx, rz) {
    const eb = this.exitBlock(rx, rz);
    if (!eb) return null;   // cleared away around the start
    const [bi, bj] = eb;
    const zd = this.zoneAt(bi, bj);
    const lv = this.level;
    if (lv === 0) {
      const { px, pz } = this.exitSpot(bi, bj);
      return { bi, bj, x: (bi * B + px + 2) * CELL, z: (bj * B + pz + 2) * CELL, y: zd.base, base: zd.base };
    }
    if (lv === 3) {
      const p = ARCH.home.plan(this.exitSpot(bi, bj).dir);
      const wx = (v) => (bi * B + v) * CELL, wz = (v) => (bj * B + v) * CELL;
      return {
        bi, bj, x: wx(p.cx), z: wz(p.cz), y: zd.base + 1, base: zd.base,
        x0: wx(p.x0), z0: wz(p.z0), x1: wx(p.x1), z1: wz(p.z1),
        ax: p.ax, sg: p.sg, line: p.ax ? wz(p.line) : wx(p.line), len: p.len * CELL,
      };
    }
    const cells = this.ascentCells(bi, bj);
    const k = lv === 1 ? 6 : 0;
    const a = cells[4 * k + 1], b = cells[4 * k + 2];
    return { bi, bj, x: (bi * B + (a[0] + b[0]) / 2 + 0.5) * CELL, z: (bj * B + (a[1] + b[1]) / 2 + 0.5) * CELL, y: zd.base + (lv === 1 ? 3 : 0), base: zd.base };
  }
  // how far through its exit a body at (x, y, z) is: the screen fades with it, then the level ends
  exitProgress(e, x, y, z) {
    const lv = this.level, half = (B * CELL) / 2;
    if (lv === 0) {
      const depth = e.base - y;
      if (depth <= 3 || Math.hypot(e.x - x, e.z - z) >= 6) return NONE;
      return { fade: Math.min(1, (depth - 3) / 20), white: false, done: depth > 30 };
    }
    if (Math.abs(x - (e.bi + 0.5) * B * CELL) >= half || Math.abs(z - (e.bj + 0.5) * B * CELL) >= half) return NONE;
    if (lv === 1) {
      const p = clamp01((y - (e.base + 1.2)) / 3.3);
      return { fade: Math.pow(p, 1.6), white: p > 0, done: p >= 1 };
    }
    if (lv === 2) {
      const p = clamp01((e.base - y - 1.0) / 3.6);
      return { fade: Math.pow(p, 1.3), white: false, done: p >= 1 };
    }
    if (x < e.x0 || x > e.x1 || z < e.z0 || z > e.z1) return NONE;
    const p = clamp01((e.sg * ((e.ax ? z : x) - e.line)) / e.len);
    return { fade: Math.pow(p, 1.5), white: p > 0, done: p >= 1 };
  }

  groupPattern(gi, gj) {
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const bi = gi * 2 + i, bj = gj * 2 + j;
      if (this.isExit(bi, bj) || this.isStart(bi, bj)) return 0;
    }
    const h = hash(this.seed, gi, gj, 303) % 100, p = this.cfg.patterns;
    return h < p[0] ? 0 : h < p[0] + p[1] ? 1 : h < p[0] + p[1] + p[2] ? 2 : 3;
  }

  zoneAt(bi, bj) {
    const bk = bi + ',' + bj;
    let zd = this.byBlock.get(bk);
    if (zd) return zd;
    const gi = Math.floor(bi / 2), gj = Math.floor(bj / 2);
    const p = this.groupPattern(gi, gj);
    let bx = bi, bz = bj, bw = 1, bh = 1;
    if (p === 1) { bx = gi * 2; bz = gj * 2; bw = 2; bh = 2; }
    else if (p === 2) { bx = gi * 2; bw = 2; }
    else if (p === 3) { bz = gj * 2; bh = 2; }
    const key = bx + ',' + bz;
    zd = this.zones.get(key);
    if (!zd) { zd = this._makeZone(bx, bz, bw, bh); this.zones.set(key, zd); }
    this.byBlock.set(bk, zd);
    return zd;
  }

  _makeZone(bx, bz, bw, bh) {
    const cfg = this.cfg, lv = this.level;
    const seed = hash(this.seed, bx, bz, 7);
    const r = makeRng(seed);
    const isExit = this.isExit(bx, bz), isStart = this.isStart(bx, bz);
    const big = bw * bh, si = big === 4 ? 2 : big === 2 ? 1 : 0;
    let arch;
    if (isExit) arch = cfg.exitArch;
    else if (isStart) arch = cfg.startArch;
    else arch = r.weighted(cfg.arch.map(([a, w]) => [a, SIZEW[a] ? w * SIZEW[a][si] : w]));
    const cx = bx + bw / 2, cz = bz + bh / 2;
    const base = Math.round(((vnoise(this.seed + 11, cx / 3.2, cz / 3.2) - 0.5) * 2 * cfg.levelAmp) / STEP) * STEP + 0;
    const H = Math.round(ARCH[arch].H(r, lv, big) / STEP) * STEP;
    const drawn = r.weighted(cfg.palettes);
    const pal = (cfg.archPal && cfg.archPal[arch]) || drawn;
    const mood = r();   // most places are evenly lit; some are failing
    const zd = {
      key: bx + ',' + bz, bx, bz, bw, bh, seed, arch, base, H, pal, isExit, isStart,
      lightCol: r.weighted(cfg.lightColW),
      E0: r.range(0.8, 1.25),
      lightP: mood < 0.2 ? r.range(0.25, 0.5) : r.range(0.6, 0.95),
      deadP: mood < 0.2 ? r.range(0.3, 0.6) : mood < 0.5 ? r.range(0.05, 0.2) : 0.03,
      flickP: mood < 0.3 ? r.range(0.08, 0.25) : r() < 0.25 ? 0.05 : 0,
      lsize: [2, 2], lwell: 0,
      flood: false,
      two: !!cfg.upper && H >= cfg.upper + 2.4,   // tall enough to carry the level's second storey
    };
    if (lv === 0) zd.lsize = r.pick([[2, 2], [2, 2], [1, 4], [4, 1], [2, 4]]);
    else if (lv === 1) {
      const wells = r() < 0.6;
      zd.lsize = wells ? r.pick([[4, 4], [4, 4], [2, 6], [6, 6]]) : [2, 2];
      zd.lwell = wells ? r.pick([0.8, 1.2, 1.6]) : 0;
      zd.flood = !isExit && !isStart && ['pillars', 'arcade'].includes(arch) && r() < 0.55;
      if (pal.floor === 6) { zd.lightP *= 0.5; zd.lightCol = r.pick([1, 1, 2]); }
    } else if (lv === 2) zd.lsize = r.pick([[2, 2], [2, 2], [2, 4], [4, 2]]);
    if (arch === 'void') { zd.deadP = 0; }
    return zd;
  }

  // Partition walls (levels with `walls`): the hall is divided along the edges of the 2x2-block
  // groups, which are always zone edges. kind 0 = the W edge of group (gi, gj), 1 = its N edge.
  // An edge is left open only if its hash beats every other edge of the two groups it separates,
  // so a group never has more than one open side and nobody can see further than the group next door.
  groupWall(kind, gi, gj) {
    const w = this.cfg.walls;
    if (!w) return false;
    const h = (k, i, j) => hash(this.seed, i, j, 411 + k);
    const me = h(kind, gi, gj);
    if (me / 4294967296 < w.open) return true;
    const others = kind === 0
      ? [h(0, gi - 1, gj), h(1, gi - 1, gj), h(1, gi - 1, gj + 1), h(0, gi + 1, gj), h(1, gi, gj), h(1, gi, gj + 1)]
      : [h(1, gi, gj - 1), h(0, gi, gj - 1), h(0, gi + 1, gj - 1), h(1, gi, gj + 1), h(0, gi, gj), h(0, gi + 1, gj)];
    for (const o of others) if (o >= me) return true;
    return false;
  }
  // does the W (side 0) or N (side 1) edge of block (bi, bj) stand on a partition wall?
  edgeWall(bi, bj, side) {
    if (!this.cfg.walls) return false;
    if (side === 0) return !(bi & 1) && this.groupWall(0, bi >> 1, bj >> 1);
    return !(bj & 1) && this.groupWall(1, bi >> 1, bj >> 1);
  }
  // how the wall along that group edge is finished (0 sky paint, 1 plaster, 2 brick) and the
  // spacing of its piers in cells (0 = none)
  wallStyle(kind, gi, gj) {
    const r = makeRng(hash(this.seed, gi, gj, 421 + kind));
    return { finish: r.weighted([[0, 62], [1, 22], [2, 16]]), piers: r.pick([0, 0, 8, 12, 12, 16]), doorP: r.pick([0, 0, 0.5, 1]) };
  }

  // portal on the W (side 0) or N (side 1) edge of block (bi, bj) — pure function of the edge
  portal(bi, bj, side) {
    const cfg = this.cfg;
    const r = makeRng(hash(this.seed, bi, bj, 31 + side));
    const x = r();
    let tot = 0, acc = 0, pick = cfg.portals[cfg.portals.length - 1];
    for (const p of cfg.portals) tot += p[1];
    for (const p of cfg.portals) { acc += p[1]; if (x < acc / tot) { pick = p; break; } }
    const w = pick[2] === pick[3] ? pick[2] : r.int(pick[2], pick[3]);
    const pos = cfg.open ? r.int(10, B - 10 - w) : r.int(16, B - 2 - w);
    const up = !!cfg.upper && r() < cfg.upP;   // the second storey crosses here too
    const p = { pos, w, kind: pick[0], up };
    if (cfg.walls && this.edgeWall(bi, bj, side)) {   // a gate through the partition wall
      p.wall = true;
      p.gh = r.pick([2.4, 2.8, 2.8, 3.2, 3.2, 4.0, 5.2, 99]);
      p.style = this.wallStyle(side, bi >> 1, bj >> 1);
    }
    return p;
  }

  zonePortals(zd) {
    const out = [];
    for (let j = 0; j < zd.bh; j++) {
      const bj = zd.bz + j;
      let p = this.portal(zd.bx, bj, 0);
      out.push({ ...p, side: 0, a: j * B + p.pos, blk: j, nb: this.zoneAt(zd.bx - 1, bj) });
      p = this.portal(zd.bx + zd.bw, bj, 0);
      out.push({ ...p, side: 1, a: j * B + p.pos, blk: j, nb: this.zoneAt(zd.bx + zd.bw, bj) });
    }
    for (let i = 0; i < zd.bw; i++) {
      const bi = zd.bx + i;
      let p = this.portal(bi, zd.bz, 1);
      out.push({ ...p, side: 2, a: i * B + p.pos, blk: i, nb: this.zoneAt(bi, zd.bz - 1) });
      p = this.portal(bi, zd.bz + zd.bh, 1);
      out.push({ ...p, side: 3, a: i * B + p.pos, blk: i, nb: this.zoneAt(bi, zd.bz + zd.bh) });
    }
    for (const p of out) {
      p.n = p.side === 0 || p.side === 2 ? stairsCount(p.nb.base - zd.base) : 0;
      p.up = p.up && zd.two && p.nb.two;   // both sides must be able to carry the deck
    }
    return out;
  }

  getData(zd) {
    let d = this.data.get(zd.key);
    if (d) { this.data.delete(zd.key); this.data.set(zd.key, d); return d; }
    d = this._generate(zd);
    this.data.set(zd.key, d);
    if (this.data.size > 110) this.data.delete(this.data.keys().next().value);
    return d;
  }

  _generate(zd) {
    const cfg = this.cfg;
    const c = new Ctx(this, zd);
    const r = makeRng(hash(zd.seed, 5));
    const { W, D, base } = c;
    const ports = this.zonePortals(zd);
    c.ports = ports;
    if (cfg.open) {
      // no walls between zones: a road runs along every zone edge instead
      for (let z = 0; z < D; z++) for (let x = 0; x < W; x++)
        if (Math.min(x, z, W - 1 - x, D - 1 - z) < cfg.road) c.keep[x + z * W] = 1;
    } else for (const p of ports) {
      const v = p.up ? 2 : 1;   // 2: the mouth also has a landing on the second storey
      if (p.side === 0) c.markKeep(1, p.a - 2, p.n + 4, p.a + p.w + 2, v);
      else if (p.side === 1) c.markKeep(W - 3, p.a - 2, W, p.a + p.w + 2, v);
      else if (p.side === 2) c.markKeep(p.a - 2, 1, p.a + p.w + 2, p.n + 4, v);
      else c.markKeep(p.a - 2, D - 3, p.a + p.w + 2, D, v);
    }
    ARCH[zd.arch].gen(c, r);
    if (zd.flood) flood(c);
    // vestibules stay clear and level
    const U = cfg.upper ? base + cfg.upper : 0;
    for (let i = 0; i < W * D; i++) if (c.keep[i]) {
      c.F[i] = base; c.C[i] = base + c.H; c.fm[i] = c.pal.floor; c.wm[i] = c.pal.wall; c.cm[i] = c.pal.ceil; c.wat[i] = NOWATER;
      if (!c.F2) continue;
      if (c.keep[i] === 2) {
        c.C[i] = U - SLAB; c.F2[i] = U; c.C2[i] = base + c.H;
        c.fm2[i] = c.pal.floor; c.wm2[i] = c.pal.wall; c.cm2[i] = c.pal.ceil;
      } else { c.F2[i] = SOLID; c.C2[i] = SOLID; }
    }
    if (!cfg.open) {
      for (let z = 0; z < D; z++) c.setSolid(0, z);
      for (let x = 0; x < W; x++) c.setSolid(x, 0);
      // carve own (W / N) portals, with stairs when the neighbour sits at another level
      for (const p of ports) {
        if (p.side !== 0 && p.side !== 2) continue;
        const nb = p.nb, n = p.n;
        let hdr = p.kind === 'door' ? 2.2 : Math.max(2.2, Math.min(nb.base + nb.H, base + c.H) - nb.base);
        if (p.up) hdr = Math.min(hdr, cfg.upper - SLAB);
        for (let t = 0; t < p.w; t++) {
          if (p.w >= 12 && t % 6 === 5 && t < p.w - 1) continue;
          for (let k = 0; k <= n; k++) {
            const x = p.side === 0 ? k : p.a + t, z = p.side === 0 ? p.a + t : k;
            const i = c.i(x, z);
            const f = k === 0 ? nb.base : nb.base + ((base - nb.base) * k) / (n + 1);
            c.F[i] = f;
            c.C[i] = k === 0 ? f + hdr : Math.max(base + c.H, f + 2.3);
            c.fm[i] = c.pal.floor; c.wm[i] = c.pal.wall; c.cm[i] = c.pal.ceil; c.wat[i] = NOWATER;
            if (p.up && k === 0) {
              c.F2[i] = U; c.C2[i] = Math.min(base + c.H, nb.base + nb.H, U + 3.0);
              c.fm2[i] = c.pal.floor; c.wm2[i] = c.pal.wall; c.cm2[i] = c.pal.ceil;
            }
          }
        }
      }
    }
    if (cfg.post) cfg.post(c, r);
    const fd = cfg.fakeDoors[zd.arch];
    if (fd) fakeDoors(c, r, fd);
    // finalize lights
    const lights = [];
    for (const l of c.pending) {
      const up = !!l.up && !!c.F2;
      const FF = up ? c.F2 : c.F, CC = up ? c.C2 : c.C, EM = up ? c.emi2 : c.emi, EC = up ? c.emc2 : c.emc;
      let ok = true, C0 = null, F0 = -1e9, decked = false;
      for (let z = l.z; z < l.z + l.d && ok; z++) for (let x = l.x; x < l.x + l.w; x++) {
        if (x < 1 || z < 1 || x >= W || z >= D) { ok = false; break; }
        const i = c.i(x, z);
        if (FF[i] > 5000 || CC[i] - FF[i] < 2.1 || EM[i] > 0) { ok = false; break; }
        if (C0 === null) C0 = CC[i]; else if (Math.abs(CC[i] - C0) > 1e-3) { ok = false; break; }
        if (l.floor && F0 > -1e8 && Math.abs(FF[i] - F0) > 1e-3) { ok = false; break; }
        F0 = Math.max(F0, FF[i]);
        if (!up && c.F2 && c.F2[i] < 5000) decked = true;
      }
      if (!ok) continue;
      const dead = l.dead === undefined ? r() < zd.deadP : l.dead;
      const flick = !dead && (l.flick === undefined ? r() < zd.flickP : l.flick);
      const col = l.col === undefined ? zd.lightCol : l.col;
      const well = l.floor || decked ? 0 : l.well || 0;   // no light well through a deck
      for (let z = l.z; z < l.z + l.d; z++) for (let x = l.x; x < l.x + l.w; x++) {
        const i = c.i(x, z);
        if (well) CC[i] += well;
        EM[i] = dead ? 0.045 : (l.emi || 3.2) * (l.floor ? 0.6 : 1);
        EC[i] = col | (l.floor ? 64 : 0) | (flick ? 128 : 0);
      }
      if (dead) continue;
      const area = Math.sqrt((l.w * l.d) / 4);
      if (l.floor) lights.push({ x: c.gx0 + l.x + l.w / 2, z: c.gz0 + l.z + l.d / 2, y: F0 + 0.4, pow: zd.E0 * (l.E || 1) * 5, col, flick, omni: true });
      else {
        const y = C0 + well * 0.5, h = Math.max(1.6, y - F0);
        lights.push({ x: c.gx0 + l.x + l.w / 2, z: c.gz0 + l.z + l.d / 2, y, pow: zd.E0 * (l.E || 1) * h * h * (0.75 + 0.25 * area), col, flick, omni: false });
      }
    }
    return {
      zd, W, D, gx0: c.gx0, gz0: c.gz0, F: c.F, C: c.C, fm: c.fm, wm: c.wm, cm: c.cm, wat: c.wat, emi: c.emi, emc: c.emc, dd: c.dd,
      F2: c.F2, C2: c.C2, fm2: c.fm2, wm2: c.wm2, cm2: c.cm2, emi2: c.emi2, emc2: c.emc2,
      keep: c.keep, lights, ports, H: c.H,
    };
  }

  // copy a rectangle of cells (global cell coords) out of the zone cache
  fillRegion(x0, z0, w, h) {
    const n = w * h, two = !!this.cfg.layers;
    const out = {
      x0, z0, w, h,
      F: new Float32Array(n), C: new Float32Array(n), wat: new Float32Array(n), emi: new Float32Array(n),
      fm: new Uint8Array(n), wm: new Uint8Array(n), cm: new Uint8Array(n), emc: new Uint8Array(n), dd: new Uint8Array(n),
      F2: null, C2: null, fm2: null, wm2: null, cm2: null, emi2: null, emc2: null,
    };
    if (two) {
      out.F2 = new Float32Array(n); out.C2 = new Float32Array(n); out.emi2 = new Float32Array(n);
      out.fm2 = new Uint8Array(n); out.wm2 = new Uint8Array(n); out.cm2 = new Uint8Array(n); out.emc2 = new Uint8Array(n);
    }
    const b0 = Math.floor(x0 / B), b1 = Math.floor((x0 + w - 1) / B), c0 = Math.floor(z0 / B), c1 = Math.floor((z0 + h - 1) / B);
    for (let bj = c0; bj <= c1; bj++) for (let bi = b0; bi <= b1; bi++) {
      const d = this.getData(this.zoneAt(bi, bj));
      const xa = Math.max(x0, bi * B), xb = Math.min(x0 + w, bi * B + B);
      const za = Math.max(z0, bj * B), zb = Math.min(z0 + h, bj * B + B);
      const len = xb - xa;
      for (let z = za; z < zb; z++) {
        const s = xa - d.gx0 + (z - d.gz0) * d.W, t = xa - x0 + (z - z0) * w;
        out.F.set(d.F.subarray(s, s + len), t); out.C.set(d.C.subarray(s, s + len), t);
        out.wat.set(d.wat.subarray(s, s + len), t); out.emi.set(d.emi.subarray(s, s + len), t);
        out.fm.set(d.fm.subarray(s, s + len), t); out.wm.set(d.wm.subarray(s, s + len), t);
        out.cm.set(d.cm.subarray(s, s + len), t); out.emc.set(d.emc.subarray(s, s + len), t);
        out.dd.set(d.dd.subarray(s, s + len), t);
        if (two) {
          out.F2.set(d.F2.subarray(s, s + len), t); out.C2.set(d.C2.subarray(s, s + len), t);
          out.emi2.set(d.emi2.subarray(s, s + len), t); out.emc2.set(d.emc2.subarray(s, s + len), t);
          out.fm2.set(d.fm2.subarray(s, s + len), t); out.wm2.set(d.wm2.subarray(s, s + len), t);
          out.cm2.set(d.cm2.subarray(s, s + len), t);
        }
      }
    }
    return out;
  }

  lightsIn(x0, z0, x1, z1) {
    const out = [], seen = new Set();
    const b0 = Math.floor(x0 / B), b1 = Math.floor((x1 - 1) / B), c0 = Math.floor(z0 / B), c1 = Math.floor((z1 - 1) / B);
    for (let bj = c0; bj <= c1; bj++) for (let bi = b0; bi <= b1; bi++) {
      const zd = this.zoneAt(bi, bj);
      if (seen.has(zd.key)) continue;
      seen.add(zd.key);
      for (const l of this.getData(zd).lights) if (l.x >= x0 && l.x < x1 && l.z >= z0 && l.z < z1) out.push(l);
    }
    return out;
  }

  // a quiet place to wake up in
  findStart() {
    const [bi, bj] = this.startBlock;
    const zd = this.zoneAt(bi, bj), d = this.getData(zd);
    const yaw = frand(this.seed, 9, 9, 9) * Math.PI * 2;
    if (this.cfg.start === 'pool') {
      return { x: (d.gx0 + 31) * CELL, z: (d.gz0 + 30) * CELL, y: zd.base + 15, yaw, falling: true };   // inside the dark shaft above the pool
    }
    if (this.cfg.start === 'road') {
      // on the centre line of the street (or beside the wall that stands on it), looking down its length
      const off = this.edgeWall(bi, bj, 0) ? 3 : 0;
      return { x: (d.gx0 + off) * CELL, z: (d.gz0 + 30) * CELL, y: zd.base, yaw: yaw < Math.PI ? 0 : Math.PI, falling: false };
    }
    const free = (x, z) => x > 0 && z > 0 && x < d.W && z < d.D && Math.abs(d.F[x + z * d.W] - zd.base) < 0.01 && d.C[x + z * d.W] - zd.base >= 2.2;
    const ok = (x, z) => {
      for (let b = -1; b < 3; b++) for (let a = -1; a < 3; a++) if (!free(x + a, z + b)) return false;
      return true;
    };
    for (let rad = 0; rad < 20; rad++) for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== rad) continue;
      const x = 24 + dx, z = 24 + dz;
      if (!ok(x, z)) continue;
      // face the longest clear line of sight
      let best = 0, by = yaw;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2, sx = -Math.sin(a), sz = -Math.cos(a);
        let t = 0;
        while (t < 60 && free(Math.floor(x + 1 + sx * t), Math.floor(z + 1 + sz * t))) t += 0.5;
        if (t > best) { best = t; by = a; }
      }
      return { x: (d.gx0 + x + 1) * CELL, z: (d.gz0 + z + 1) * CELL, y: zd.base, yaw: by, falling: false };
    }
    return { x: (d.gx0 + 24) * CELL, z: (d.gz0 + 24) * CELL, y: zd.base, yaw, falling: false };
  }
}
