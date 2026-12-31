// Level 0's archetypes: the everyday ones (rooms behind doors, halls of columns, steps up and down), its way out
// (pitroom), and the rarer rooms with a logic of their own:
//   nested     a room inside a room inside a room: the same room every time, a fifth smaller, its
//              ceiling lower and its doors with it, down to one a chair just fits in
//   halfwalls  a whole floor of offices whose walls stop at the chest: you see all of it, and every
//              door in it standing up on its own, and still have to walk round
// and the furniture that goes into them once they are drawn (officeFurniture).
import { hash, frand, vnoise } from './rng.js';
import { relief } from './relief.js';
import { STEP, LAYER, PIT_DEPTH, distField, lines } from './genlib.js';
import { piece } from './setpieces.js';
import { officeTraces, stood } from './traces.js';
import { officeFinish, officeThings } from './extras.js';

export const CARPET = {};

// Irregular lattice of partitions. A random spanning tree guarantees every room is reachable,
// then extra edges are opened / windowed so it never reads as a "maze puzzle".
CARPET.maze = {
  H: (r) => r.pick([2.4, 2.6, 2.6, 2.8]),
  gen(c, r) {
    const { W, D, base } = c;
    const smin = r.pick([4, 4, 5, 6]), smax = smin + r.pick([2, 4, 6]);
    // (now and then every room is far longer one way than the other)
    const long = r() < 0.24 ? r.int(1, 2) : 0;
    const xs = long === 1 ? lines(r, W, smin * 3, smax * 3) : lines(r, W, smin, smax), zs = long === 2 ? lines(r, D, smin * 3, smax * 3) : lines(r, D, smin, smax);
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
CARPET.pillars = {
  H: (r) => r.pick([3.2, 3.6, 4.0, 4.8, 5.6]),
  gen(c, r) {
    const { W, D } = c;
    const P = r.pick([8, 10, 12, 14, 16]), s = r.pick([1, 2, 2, 3]);
    const ox = r.int(4, 3 + P), oz = r.int(4, 3 + P);
    const beams = r() < 0.5, drop = r.pick([0.4, 0.4, 0.8]);
    const md = (v, o) => (((v - o) % P) + P) % P;
    if (beams) for (let z = 1; z < D; z++) for (let x = 1; x < W; x++)
      if (md(x, ox) < s || md(z, oz) < s) c.C[c.i(x, z)] -= drop;
    // columns; or short fins of wall all turned one way; or columns two by two, a body's width between them
    const kind = r.weighted([['', 64], ['fins', 20], ['pairs', 16]]), across = r() < 0.5;
    const long = kind === 'fins' ? Math.max(s + 2, P - r.int(4, 5)) : kind === 'pairs' && P >= 12 ? 2 * s + 3 : s;
    const lx = across ? long : s, lz = across ? s : long;
    for (let z = oz; z < D - lz - 1; z += P) for (let x = ox; x < W - lx - 1; x += P) {
      if (c.anyKeep(x - 1, z - 1, x + lx + 1, z + lz + 1)) continue;
      c.fillSolid(x, z, x + lx, z + lz);
      if (kind === 'pairs' && long > s) for (let q = z + (across ? 0 : s); q < z + (across ? lz : lz - s); q++) for (let u = x + (across ? s : 0); u < x + (across ? lx - s : lx); u++) { const i = c.i(u, q); c.F[i] = c.base; c.C[i] = c.base + c.H - (beams ? drop : 0); }
    }
    const h = P >> 1;
    for (let z = oz - h; z < D - 2; z += P) for (let x = ox - h; x < W - 2; x += P)
      if (x > 2 && z > 2 && r() < c.zd.lightP) c.panel(x + (s >> 1), z + (s >> 1));
  },
};

// Concentric steps following the distance to the walkway: sunken theatres, ziggurats, moats.
CARPET.terrace = {
  H: (r) => r.pick([3.2, 3.6, 4.0, 4.4]),
  gen(c, r) {
    const { W, D, base } = c;
    c.ring(r.int(3, 5));
    const dist = distField(W, D, c.keep, true);
    const kind = r.pick(['pit', 'pit', 'zig', 'moat', 'ridge']);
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
    // (where every step of it would be as narrow as a stair, all round the room, half of them are no steps but a slope: a carpeted bowl, or a bank)
    if (Math.max(...tw) < 3 && c.zd.seed & 1024) relief(c, () => true);
    const P = r.pick([8, 10, 12]);
    c.lightGrid(r, P, P, c.zd.lightP);
  },
};

// Raised daises and sunken basins, each with stairs cut into a side.
CARPET.plinths = {
  H: (r) => r.pick([4.0, 4.4, 4.8, 5.6]),
  gen(c, r) {
    const { W, D, base } = c;
    const occ = new Uint8Array(c.keep);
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
      const up = r() < 0.5;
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
      if (up && r() < 0.5) {
        const s = r.int(1, 2);
        c.fillSolid(x0 + (w >> 1), z0 + (d >> 1), x0 + (w >> 1) + s, z0 + (d >> 1) + s);
      }
    }
    const P = r.pick([8, 10, 12]);
    c.lightGrid(r, P, P, c.zd.lightP);
  },
};

// Recursive room subdivision with corridors, doors, interior windows; each room has its own finish.
CARPET.offices = {
  H: (r) => r.pick([2.6, 2.6, 2.8]),
  gen(c, r) {
    const { W, D, base } = c;
    if (W >= 46 && D >= 46 && r() < 0.2) return cells(c, r);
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

// The same small office over and over: rows of them back to back off straight corridors, one door each, a desk in every one of
// them facing the same way (but now and then one that has been cleared out), and a way round the lot of them.
function cells(c, r) {
  const { W, D, base, pal } = c;
  const rw = r.int(6, 8), rd = r.int(6, 7), cw = r.int(3, 4), ring = 5, glaze = r() < 0.4, door = r.int(0, rw - 2);
  const unit = 2 * rd + 3 + cw, x0 = ring, x1 = W - ring - 1;
  const cols = Math.floor((x1 - x0 - 1) / (rw + 1));
  if (cols < 2) return;
  const X = x0 + ((x1 - x0 - cols * (rw + 1) - 1) >> 1);
  const rooms = [];
  for (let z = ring; z + 2 * rd + 3 <= D - ring; z += unit) {
    const walls = [z, z + rd + 1, z + 2 * rd + 2];
    for (const s of walls) for (let x = X; x <= X + cols * (rw + 1); x++) c.setSolid(x, s);
    for (let k = 0; k <= cols; k++) for (let q = z; q <= walls[2]; q++) c.setSolid(X + k * (rw + 1), q);
    for (let k = 0; k < cols; k++) for (const [from, way, at] of [[walls[0] + 1, -1, walls[0]], [walls[1] + 1, 1, walls[2]]]) {
      const rx = X + k * (rw + 1) + 1, wm = r() < 0.12 ? pal.wall2 : pal.wall;
      for (let q = from; q < from + rd; q++) for (let x = rx; x < rx + rw; x++) { const i = c.i(x, q); c.C[i] = base + c.H; c.wm[i] = wm; c.fm[i] = pal.floor; }
      for (let t = door; t < door + 2; t++) { const i = c.i(rx + t, at); c.F[i] = base; c.C[i] = base + 2.2; c.fm[i] = pal.floor; c.wm[i] = wm; }
      if (glaze && door > 2) for (let t = 0; t < door - 1; t++) { const i = c.i(rx + t, at); c.F[i] = base + 1.0; c.C[i] = base + 2.0; c.fm[i] = LAYER.PLASTER; }
      else if (glaze && rw - door > 4) for (let t = door + 3; t < rw; t++) { const i = c.i(rx + t, at); c.F[i] = base + 1.0; c.C[i] = base + 2.0; c.fm[i] = LAYER.PLASTER; }
      rooms.push({ x: rx, z: from, way });
      if (r() < c.zd.lightP * 0.8) c.panel(rx + (rw >> 1), from + (rd >> 1), { size: [2, 2] });
    }
  }
  for (let x = 3; x < W - 3; x += 8) for (const z of [3, D - 3]) if (r() < c.zd.lightP) c.panel(x, z, { size: [2, 2] });
  for (let z = 11; z < D - 10; z += 8) for (const x of [3, W - 3]) if (r() < c.zd.lightP) c.panel(x, z, { size: [2, 2] });
  // (against the wall across from the door)
  for (const m of rooms) {
    const t = r();
    if (t < 0.14) continue;
    const dz = m.way < 0 ? rd - 2 : 0, x = m.x + ((rw - 4) >> 1), z = m.z + dz;
    if (c.anyKeep(x - 1, z - 1, x + 5, z + 3)) continue;
    const name = t < 0.24 ? 'cartons' : 'desk', w = name === 'desk' ? 4 : 2, h = name === 'desk' ? 0.8 : 0.84;
    piece(c, name, [x, z], [x + w - 1, z + 1], [0, m.way], base, h, pal.floor);
    for (let q = z; q < z + 2; q++) for (let u = x; u < x + w; u++) c.F[c.i(u, q)] = base + h;
  }
}

// Walls pierced by a rhythm of arches, optionally with stepped vaults between them.
CARPET.arcade = {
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
// can be walked onto from its neighbours, and then drawn and walked as what it is (relief.js). Carpeted dunes.
CARPET.hills = {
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
    }
    if (follow) for (let i = 0; i < n; i++) c.C[i] = c.F[i] + H0;
    else { c.H = H0 + maxH * STEP; c.C.fill(base + c.H); }
    relief(c, () => true, h.map((v) => base + v));
    const P = r.pick([8, 10, 12]);
    c.lightGrid(r, P, P, c.zd.lightP);
  },
};

// A huge dark hall with almost nothing in it.
CARPET.void = {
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
        c.panel(cx, cz, { stay: true, flick: r() < 0.3, E: 1.2, well: 0, size: [2, 2] });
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
      c.panel(cx, cz, { stay: true, E: 1.3, well: 0, size: [2, 2] });
    }
    const nl = r.int(1, 2) * c.zd.bw * c.zd.bh;
    for (let k = 0; k < nl; k++) c.panel(r.int(6, W - 6), r.int(6, D - 6), { stay: true, flick: r() < 0.25, E: 1.5, well: 0, size: [2, 2] });
    for (let k = 0; k < 6; k++) c.panel(r.int(6, W - 6), r.int(6, D - 6), { dead: true, well: 0, size: [2, 2] });
  },
};

// Level 0 exit: every tube is dead but one, and the carpet sags into a square of nothing.
CARPET.pitroom = {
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
    c.panel(px + 2 + Math.round(Math.cos(ang) * 7), pz + 2 + Math.round(Math.sin(ang) * 7), { stay: true, flick: true, E: 0.9, well: 0, size: [2, 2] });
  },
};

// The records department. Banks of filing cabinets under a low ribbed ceiling, all
// facing the same end. Sometimes there is a gap and a solitary terminal in its place.
CARPET.records = {
  H: r => r.pick([3.2, 3.6, 4.2]),
  gen(c, r) {
    const across = r() < .5, A = across ? c.D : c.W, D = across ? c.W : c.D;
    const at = (u, v) => across ? [v, u] : [u, v];
    const kind = r.weighted([['files', 56], ['typing', 22], ['boxes', 22]]);
    const spacing = r.int(7, 10), length = kind === 'typing' ? 4 : r.int(3, 5) * 2;
    const front = across ? [1, 0] : [0, 1];
    for (let v = 5; v + 5 < D; v += spacing) {
      for (let u = 2; u < A; u++) c.C[c.i(...at(u, v))] -= .35;
      for (let u = 4; u + length < A - 3; u += length + (kind === 'typing' ? 3 : 4)) {
        const a = at(u, v), b = at(u + length - 1, v + 1);
        c.light(...at(u + 1, v + 3), across ? 1 : 4, across ? 4 : 1, { E: .78 });
        if (c.anyKeep(a[0] - 1, a[1] - 1, b[0] + 2, b[1] + 2)) continue;
        if (r() < .18) { piece(c, stood(c.pal.floor), a, b, front, c.base, .1, null); continue; }   // (these have gone, and left the carpet as it was)
        const desk = kind === 'typing' || r() < .14;
        const end = desk ? at(u + 3, v + 1) : b;
        // (packed: the cabinets gone, and what was in them in boxes)
        const boxed = kind === 'boxes' && !desk;
        const h = desk ? .8 : boxed ? r.pick([.87, 1.16]) : r.pick([1.36, 1.98, 1.98]);
        piece(c, desk ? 'desk' : boxed ? 'archive' : 'files', a, end, front, c.base, h, c.pal.floor);
        for (let z = a[1]; z <= end[1]; z++) for (let x = a[0]; x <= end[0]; x++) c.F[c.i(x, z)] += h;
      }
    }
  },
};

// Keep a flat two-cell bypass around every piece. Only the back edge may abut a wall,
// and only if it continues past BOTH ends. Don't stand in a light or beside a door.
export function officeFurniture(c, r) { const state = officeFinish(c, r); furniture(c, r); officeThings(officeTraces(c, r), state); }
function furniture(c, r) {
  const { W, D, base, zd } = c;
  if (!['maze', 'offices', 'pillars', 'arcade', 'halfwalls'].includes(zd.arch)) return;
  // (a wall that stops at the chest will do to stand things against)
  const backs = (x, z) => c.sol(x, z) || (zd.arch === 'halfwalls' && c.inb(x, z) && Math.abs(c.F[c.i(x, z)] - base - 1.05) < .06);
  const avoid = new Uint8Array(W * D);
  for (const l of c.pending) for (let z = l.z; z < l.z + l.d; z++)
    for (let x = l.x; x < l.x + l.w; x++) if (c.inb(x, z)) avoid[c.i(x, z)] = 1;
  const limit = c.props.length + (zd.arch === 'offices' ? 16 : zd.arch === 'pillars' ? 4 : 9) * zd.bw * zd.bh;
  for (let tries = 0; tries < W * D && c.props.length < limit; tries++) {
    const [dx, dz] = r.pick([[0, 1], [1, 0], [0, -1], [-1, 0]]);
    const x0 = r.int(3, W - 4), z0 = r.int(3, D - 4);
    const at = (u, v) => [x0 + dz * u + dx * v, z0 - dx * u + dz * v];
    const wall = backs(...at(0, -1));
    if (!wall && (tries < W * D / 2 || r() < .88)) continue;
    // (nobody puts a copier or a sofa out in the middle of a floor: they are asked for only where there is a wall, and twice as often there)
    const things = [['desk', 4, 2, .8], ['files', 2, 1, 1.36], ['chair', 2, 2, .91], ['cartons', 2, 1, .84], ['files', 4, 1, 1.98]];
    const [name, w, d, h] = r.pick(wall ? [...things, ['copier', 2, 2, 1.16], ['sofa', 4, 2, .45], ['copier', 2, 2, 1.16], ['sofa', 4, 2, .45]] : things);
    let ok = true;
    for (let u = -2; u < w + 2 && ok; u++) for (let v = wall ? -1 : -2; v < d + 2; v++) {
      const [x, z] = at(u, v), i = c.i(x, z);
      const inside = u >= 0 && u < w && v >= 0 && v < d;
      if (!c.inb(x, z) || (wall && v === -1 ? !backs(x, z) :
          Math.abs(c.F[i] - base) > .01 || c.C[i] < base + 2.19 || c.keep[i] || c.dd[i] ||
          (inside && (avoid[i] || (zd.isStart && Math.hypot(x - 24, z - 24) < 6))))) { ok = false; break; }
    }
    if (!ok) continue;
    piece(c, name, at(0, 0), at(w - 1, d - 1), [dx, dz], base, h, c.fm[c.i(x0, z0)]);
    for (let u = 0; u < w; u++) for (let v = 0; v < d; v++) c.F[c.i(...at(u, v))] = base + h;
  }
}

const round = (v) => Math.round(v / STEP) * STEP;

CARPET.nested = {
  H: (r, lv, big) => (big >= 4 ? r.pick([5.6, 6.4, 7.2]) : big === 2 ? r.pick([4.4, 5.2]) : r.pick([3.8, 4.4])),
  gen(c, r) {
    const { W, D, base, pal } = c;
    // the biggest box clear of every vestibule, with room to walk all the way round it
    const lo = [7, 7], hi = [W - 6, D - 6];
    c.reach.forEach((v, side) => { const a = side >> 1; if (side & 1) hi[a] = Math.min(hi[a], (a ? D : W) - v); else lo[a] = Math.max(lo[a], v + 1); });
    const mid = lo.map((v, a) => ((v + hi[a]) >> 1) | 1), size = mid.map((m, a) => Math.min(m - lo[a], hi[a] - m));   // (odd: lamps keep to the ceiling grid)
    // half the size of each room, walls included: always a share of the one round it
    const share = r.pick([0.74, 0.78, 0.82]);
    const inside = (out) => {
      const list = [out];
      for (;;) {
        const next = list.at(-1).map((h) => Math.min(h - 4, Math.round(h * share)));
        if (Math.min(...next) < 5) return list;
        list.push(next);
      }
    };
    // (the outermost gives up a little if that makes the last one small enough)
    const tight = (l) => Math.min(...l.at(-1)) + (l[0] === size ? 0 : 0.1) - l.length;
    const rooms = [0, 1, 2, 3].map((k) => inside(k ? size.map((h) => h - k) : size)).sort((a, b) => tight(a) - tight(b))[0];
    const n = rooms.length;
    // Every room has a door on two opposite sides, so there is always a way on. In line, they are all on one
    // axis and you look through the lot of them; by turns, you walk a quarter round between any two.
    const first = size[0] === size[1] ? r.int(0, 1) : size[0] > size[1] ? 0 : 1, turns = r() < 0.3;
    const slope = r.pick([-2, -1, 0, 1, 1, 2]);   // risers from each room to the next one in
    const F = [base], C = [base + c.H];
    for (let k = 1; k <= n; k++) {
      F[k] = F[k - 1] + slope * STEP;
      C[k] = Math.max(F[k] + 2.2, Math.min(C[k - 1] - STEP, F[k] + round(2.2 + (c.H - 2.2) * (1 - k / n) ** 1.3)));
    }
    rooms.forEach(([hx, hz], q) => {
      const k = q + 1, wm = k & 1 ? pal.wall2 : pal.wall, fm = k & 1 ? pal.floor2 : pal.floor;
      for (let z = mid[1] - hz; z < mid[1] + hz; z++) for (let x = mid[0] - hx; x < mid[0] + hx; x++) {
        const i = c.i(x, z);
        if (x === mid[0] - hx || x === mid[0] + hx - 1 || z === mid[1] - hz || z === mid[1] + hz - 1) { c.setSolid(x, z); continue; }
        c.F[i] = F[k]; c.C[i] = C[k]; c.wm[i] = wm; c.fm[i] = fm;
      }
      const axis = turns ? (first + q) & 1 : first, h = [hx, hz], w = Math.max(1, Math.round(h[1 - axis] * 0.2));
      const f = F[k] - Math.trunc(slope / 2) * STEP, top = Math.min(C[k], F[k] + Math.max(2, round((C[k] - F[k]) * 0.8)));
      for (const e of [mid[axis] - h[axis], mid[axis] + h[axis] - 1]) for (let t = -w; t < w; t++) {
        const a = mid[1 - axis] + t, i = axis ? c.i(a, e) : c.i(e, a);
        c.F[i] = f; c.C[i] = top; c.wm[i] = wm; c.fm[i] = fm;
      }
    });
    // A lamp over the middle of every side of every ring, and two in the last room, either side of what is in it
    const lamp = (x, z, o) => c.panel(x, z, { size: [2, 2], well: 0, ...o });
    for (let k = 0; k < n; k++) {
      const out = rooms[k], inn = rooms[k + 1];
      if (!inn) break;
      for (const a of [0, 1]) for (const s of [-1, 1]) {
        // (one row wide in a narrow ring, so that it is never hard up against the wall)
        const open = out[a] - inn[a] - 1, w = open < 4 ? 1 : 2, l = w === 1 ? 4 : 2, at = [0, 0], dim = [l, l];
        dim[a] = w; at[a] = mid[a] + (s < 0 ? -out[a] + 1 : inn[a]) + ((open - w) >> 1); at[1 - a] = mid[1 - a] - (l >> 1);
        c.light(...at, ...dim, turns || a === first ? { stay: true, flick: false } : {});
        for (const t of [-1, 1]) if (r() < c.zd.lightP * 0.6) {
          at[1 - a] = mid[1 - a] + t * (inn[1 - a] - 1) - (l >> 1);
          c.light(...at, ...dim);
        }
      }
    }
    for (const s of [-2, 3]) lamp(first ? mid[0] + s : mid[0], first ? mid[1] : mid[1] + s, { stay: true, flick: false, E: 1.3 });
    // (and a grid of them in the hall round it all)
    for (let z = 4; z < D - 2; z += 10) for (let x = 4; x < W - 2; x += 10)
      if ((Math.abs(x - mid[0]) > rooms[0][0] + 1 || Math.abs(z - mid[1]) > rooms[0][1] + 1) && r() < c.zd.lightP * 0.8) lamp(x, z);
    if (r() < 0.85) {
      piece(c, 'chair', [mid[0] - 1, mid[1] - 1], [mid[0], mid[1]], [0, 1], F[n], 0.91, c.fm[c.i(...mid)]);
      for (let z = -1; z < 1; z++) for (let x = -1; x < 1; x++) c.F[c.i(mid[0] + x, mid[1] + z)] += 0.91;
    }
  },
};

CARPET.halfwalls = {
  H: (r, lv, big) => (big >= 4 ? r.pick([3.2, 3.6, 4]) : r.pick([2.8, 3.2])),
  gen(c, r) {
    const { W, D, base, pal } = c, high = r.pick([1, 1.1]);
    const room = new Int16Array(W * D).fill(-1), rooms = [];
    const split = (x0, z0, x1, z1) => {
      const w = x1 - x0, d = z1 - z0, vert = w === d ? r() < 0.5 : w > d, len = vert ? w : d;
      if (len < 13 || (w * d < 130 && r() < 0.5)) { rooms.push([x0, z0, x1, z1]); return; }
      const cut = r.int(6, len - 7);
      // (now and then a corridor between the two halves)
      const way = len > 26 && r() < 0.6 ? r.int(3, 4) : 0, a = way ? Math.min(cut, len - way - 8) : cut;
      if (vert) { split(x0, z0, x0 + a, z1); if (way) rooms.push([x0 + a + 1, z0, x0 + a + 1 + way, z1]); split(x0 + a + 1 + (way && way + 1), z0, x1, z1); }
      else { split(x0, z0, x1, z0 + a); if (way) rooms.push([x0, z0 + a + 1, x1, z0 + a + 1 + way]); split(x0, z0 + a + 1 + (way && way + 1), x1, z1); }
    };
    split(1, 1, W, D);
    rooms.forEach(([x0, z0, x1, z1], k) => {
      const wm = r.pick([pal.wall, pal.wall, pal.wall2, LAYER.PLASTER]), fm = r() < 0.3 ? pal.floor2 : pal.floor;
      for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) { const i = c.i(x, z); room[i] = k; c.wm[i] = wm; c.fm[i] = fm; }
    });
    for (let z = 1; z < D; z++) for (let x = 1; x < W; x++) { const i = c.i(x, z); if (room[i] < 0) { c.F[i] = base + high; c.fm[i] = LAYER.PLASTER; } }
    // every stretch of wall between two rooms: { a, b, vert, s (the wall's line), lo, hi (along it) }
    const runs = new Map();
    for (const vert of [true, false]) for (let s = 2; s < (vert ? W : D) - 1; s++) for (let t = 1; t < (vert ? D : W); t++) {
      const at = (o) => (vert ? c.i(s + o, t) : c.i(t, s + o)), a = room[at(-1)], b = room[at(1)];
      if (room[at(0)] >= 0 || a < 0 || b < 0) continue;
      const key = `${a},${b}`, e = runs.get(key);
      if (e) e.hi = t; else runs.set(key, { a, b, vert, s, lo: t, hi: t });
    }
    const group = rooms.map((_, k) => k), find = (k) => { while (group[k] !== k) k = group[k]; return k; };
    for (const e of r.shuffle([...runs.values()].filter((v) => v.hi - v.lo >= 3))) {
      const a = find(e.a), b = find(e.b), len = e.hi - e.lo + 1, tree = a !== b;
      group[a] = b;
      const cells = (t0, w, f) => { for (let t = t0; t < t0 + w; t++) f(...(e.vert ? [e.s, t] : [t, e.s])); };
      const put = (t0) => (e.vert ? [[e.s, t0], [e.s, t0 + 1], [1, 0]] : [[t0, e.s], [t0 + 1, e.s], [0, 1]]);
      let t0 = r.int(e.lo + 1, e.hi - 2);
      if (tree || r() < 0.55) {
        // (a wide gap here and there: with nothing but doors nobody could get away from anything in here)
        const wide = len > 9 && r() < 0.3 ? r.int(4, 6) : 2;
        t0 = Math.min(t0, e.hi - wide);
        cells(t0, wide, (x, z) => { const i = c.i(x, z); c.F[i] = base; c.fm[i] = pal.floor; c.wm[i] = pal.wall; });
        const [p, q, front] = put(t0);
        if (wide === 2 && r() < 0.8 && !c.anyKeep(Math.min(p[0], q[0]) - 1, Math.min(p[1], q[1]) - 1, Math.max(p[0], q[0]) + 2, Math.max(p[1], q[1]) + 2)) piece(c, 'doorframe', p, q, front, base, 2.1);
      } else if (len > 5 && r() < 0.35) {
        // a door that is shut, as tall as a door has to be: just the width of it stands up out of the wall
        const [p, q] = put(t0);
        if (c.anyKeep(Math.min(p[0], q[0]) - 1, Math.min(p[1], q[1]) - 1, Math.max(p[0], q[0]) + 2, Math.max(p[1], q[1]) + 2)) continue;
        cells(t0, 2, (x, z) => {
          c.F[c.i(x, z)] = base + 2.2;
          if (e.vert) { c.dd[c.i(x - 1, z)] |= 2; c.dd[c.i(x + 1, z)] |= 1; } else { c.dd[c.i(x, z - 1)] |= 8; c.dd[c.i(x, z + 1)] |= 4; }
        });
      }
    }
    c.lightGrid(r, 8, 8, Math.max(0.8, c.zd.lightP));
  },
};
