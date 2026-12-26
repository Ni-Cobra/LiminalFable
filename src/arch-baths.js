// Level 1 — the baths. Archetypes that only exist on the tile level. Most of it is carved out of
// solid: tiled corridors that bend round and dip under water, lap pools in long narrow halls, ring
// corridors round a plunge pool (or a sump), rows of changing cubicles, channels stepping down weir
// by weir, halls round a diving well that goes down further than the light does. Rarer, the big
// rooms: round pools under domes, canals, curved halls, a flooded cistern. And the level's own
// arrival (a deep pool under the shaft you fell down) and exit (a pool of white light).
//
// Most of the water is too deep to stand in (genlib.js SWIM): you swim it (holding Space keeps you
// at the surface; let go and you sink), and climb out wherever the edge is low enough. So deep
// water may have sheer sides, while water you can stand in is reached by risers (or lies next to
// deep water), and nothing you can drop into is a trap. How deep it goes under that does not
// matter to the walkability model (you can always swim straight back up: nothing overhangs, and
// no ceiling comes lower than a swimmer's head).
import { vnoise } from './rng.js';
import { piece } from './setpieces.js';
import { B, STEP, NOWATER, LAYER, SWIM, CLIMB, support, distField, fillTraps, addWater } from './genlib.js';

export const BATHS = {};

const WL = 0.05;                        // the water stands this far below the floor around it
// deep water, in risers: a third of it 2.2 to 3 m, the rest 3 to 6 m; well over your head either way
const deepN = (r) => (r() < 0.35 ? r.int(11, 15) : r.int(15, 30));
const SHELF = 6;                        // a shelving floor goes down this many risers, then drops away
const DARK = 6;                         // dark blue tile: lane lines on a pool floor
const WHITE = 2;                        // big white tile

// where a portal's vestibule ends inside the zone (local cells), and the block it belongs to
function mouth(c, p) {
  const { m, end } = p;
  if (p.side === 0) return { x: end, z: m, bi: 0, bj: Math.floor(p.a / B) };
  if (p.side === 1) return { x: c.W - end, z: m, bi: c.zd.bw - 1, bj: Math.floor(p.a / B) };
  if (p.side === 2) return { x: m, z: end, bi: Math.floor(p.a / B), bj: 0 };
  return { x: m, z: c.D - end, bi: Math.floor(p.a / B), bj: c.zd.bh - 1 };
}
// the 2x2 footprint (its top-left cell) standing in a portal's vestibule
function seedOf(c, p) {
  const m = p.m - 1;
  if (p.side === 0) return p.end - 1 + m * c.W;
  if (p.side === 1) return c.W - p.end + m * c.W;
  if (p.side === 2) return m + (p.end - 1) * c.W;
  return m + (c.D - p.end) * c.W;
}
// one meeting point per block, in an order where consecutive ones are neighbours
function hubs(c, r, spread) {
  const out = [];
  for (let bj = 0; bj < c.zd.bh; bj++) for (let k = 0; k < c.zd.bw; k++) {
    const bi = bj & 1 ? c.zd.bw - 1 - k : k;
    out.push({ x: bi * B + 24 + r.int(-spread, spread), z: bj * B + 24 + r.int(-spread, spread), bi, bj });
  }
  return out;
}
const pool = (c, i, L) => { c.F[i] = c.base - L * STEP; c.wat[i] = c.base - WL; c.fm[i] = c.pal.basin; };

// ------------------------------------------------------------------------------------------
// Carving out of solid: a plan of the zone (0 solid, anything else open: each archetype says
// what its values mean), stamped two cells clear of the zone's edges
// ------------------------------------------------------------------------------------------
class Plan {
  constructor(c) { this.c = c; this.W = c.W; this.D = c.D; this.m = new Uint8Array(c.W * c.D); }
  set(x, z, v) { if (x >= 2 && z >= 2 && x < this.W - 2 && z < this.D - 2 && !this.c.bar[x + z * this.W]) this.m[x + z * this.W] = v; }
  get(x, z) { return x >= 0 && z >= 0 && x < this.W && z < this.D ? this.m[x + z * this.W] : 0; }
  rect(x0, z0, x1, z1, v = 1) { for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) this.set(x, z, v); }
  // every cell whose centre is within rad of (cx, cz) (continuous cell units)
  disc(cx, cz, rad, v = 1) {
    const q = Math.ceil(rad) + 1, x0 = Math.floor(cx), z0 = Math.floor(cz);
    for (let z = z0 - q; z <= z0 + q; z++) for (let x = x0 - q; x <= x0 + q; x++)
      if ((x + 0.5 - cx) ** 2 + (z + 0.5 - cz) ** 2 <= rad * rad + 1e-6) this.set(x, z, v);
  }
  // a band rad either side of a polyline, only between lengths `from` and `to` along it; returns its length
  stroke(pts, rad, v = 1, from = -1, to = 1e9) {
    let s = 0;
    for (let k = 1; k < pts.length; k++) {
      const [x0, z0] = pts[k - 1], [x1, z1] = pts[k], len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(len * 3));
      for (let j = 0; j <= n; j++) {
        const t = j / n, at = s + len * t;
        if (at >= from && at <= to) this.disc(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, rad, v);
      }
      s += len;
    }
    return s;
  }
}
// the point `at` along a polyline
function along(pts, at) {
  for (let k = 1; k < pts.length; k++) {
    const [x0, z0] = pts[k - 1], [x1, z1] = pts[k], len = Math.hypot(x1 - x0, z1 - z0);
    if (at <= len || k === pts.length - 1) { const t = len ? Math.min(1, at / len) : 0; return [x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]; }
    at -= len;
  }
  return pts[0];
}
// the length along a polyline of its point nearest (x, z), and how far off that is
function project(pts, x, z) {
  let best = 1e9, bs = 0, s = 0;
  for (let k = 1; k < pts.length; k++) {
    const [x0, z0] = pts[k - 1], [x1, z1] = pts[k], dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz, len = Math.sqrt(l2);
    const t = l2 ? Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / l2)) : 0;
    const d = Math.hypot(x0 + dx * t - x, z0 + dz * t - z);
    if (d < best - 1e-9) { best = d; bs = s + len * t; }
    s += len;
  }
  return [bs, best];
}
// an orthogonal way from a to b with one bend, the corner rounded off (radius rb), as a polyline
function bend(ax, az, bx, bz, rb, xFirst) {
  const kx = xFirst ? bx : ax, kz = xFirst ? az : bz;
  const d1 = Math.hypot(kx - ax, kz - az), d2 = Math.hypot(bx - kx, bz - kz), R = Math.min(rb, d1, d2);
  if (R < 0.5) return [[ax, az], [kx, kz], [bx, bz]];
  const ux = (kx - ax) / d1, uz = (kz - az) / d1, vx = (bx - kx) / d2, vz = (bz - kz) / d2;
  const px = kx - ux * R, pz = kz - uz * R, ox = px + vx * R, oz = pz + vz * R;
  const pts = [[ax, az], [px, pz]];
  for (let k = 1; k <= 8; k++) { const t = (k / 8) * (Math.PI / 2); pts.push([ox - vx * R * Math.cos(t) + ux * R * Math.sin(t), oz - vz * R * Math.cos(t) + uz * R * Math.sin(t)]); }
  pts.push([bx, bz]);
  return pts;
}
// keep only what a 2x2 footprint can reach from the first portal (on the plan: every archetype
// here keeps its own heights walkable or swimmable); which portals it reached
function prune(c, P) {
  const { W, D } = c, n = W * D, m = P.m, keep = c.keep;
  const open = (i) => m[i] || keep[i];
  const fits = (i) => open(i) && open(i + 1) && open(i + W) && open(i + W + 1);
  const ok = new Uint8Array(n), seen = new Uint8Array(n), seeds = c.ports.map((p) => seedOf(c, p));
  const q = [seeds[0]];
  seen[seeds[0]] = 1;
  while (q.length) {
    const i = q.pop();
    if (!fits(i)) continue;
    ok[i] = ok[i + 1] = ok[i + W] = ok[i + W + 1] = 1;
    for (const j of [i - 1, i + 1, i - W, i + W]) if (j > W && j < n - W - 1 && !seen[j]) { seen[j] = 1; q.push(j); }
  }
  for (let i = 0; i < n; i++) if (m[i] && !ok[i]) m[i] = 0;
  return { ok, got: seeds.map((s) => !!ok[s]) };
}
// each portal's own way in: a straight passage from its mouth until it meets the plan
function approach(c, P, wd = 3) {
  for (const p of c.ports) {
    const m = mouth(c, p), dx = p.side === 0 ? 1 : p.side === 1 ? -1 : 0, dz = p.side === 2 ? 1 : p.side === 3 ? -1 : 0;
    const lo = -(Math.min(wd, p.w) >> 1), hi = lo + Math.min(wd, p.w);
    for (let k = 0, x = m.x, z = m.z; k < 70; k++, x += dx, z += dz) {
      const cells = [];
      for (let t = lo; t < hi; t++) cells.push(dx ? [x, z + t] : [x + t, z]);
      if (cells.some(([a, b]) => P.get(a, b))) break;
      for (const [a, b] of cells) if (!c.keep[a + b * c.W] || P.get(a, b)) P.set(a, b, 1);
    }
  }
}
// the part of the zone, in (u, v) = (along, across) cells, that keeps `gap` cells clear of every
// vestibule (each side gives up as much as its deepest vestibule takes)
function interior(c, alongX, gap) {
  const Lu = alongX ? c.W : c.D, Lv = alongX ? c.D : c.W;
  let ua = 2 + gap, ub = Lu - 2 - gap, va = 2 + gap, vb = Lv - 2 - gap;
  for (const p of c.ports) {
    const dep = (p.side === 0 || p.side === 2 ? p.end + 1 : p.end) + gap, low = p.side % 2 === 0;
    if (alongX ? p.side < 2 : p.side >= 2) { if (low) ua = Math.max(ua, dep); else ub = Math.min(ub, Lu - dep); }
    else if (low) va = Math.max(va, dep); else vb = Math.min(vb, Lv - dep);
  }
  return { Lu, Lv, ua, ub, va, vb };
}
// the shortest way from m to cell `to`, keeping a cell clear of what is not ours (c.bar), or null
function detour(c, m, to) {
  const { W, D } = c, from = new Int32Array(W * D).fill(-1), start = m.x + m.z * W, q = [start];
  const shut = (x, z) => x < 3 || z < 3 || x > W - 4 || z > D - 4 || (!c.keep[x + z * W] && c.barred(x - 1, z - 1, x + 2, z + 2));
  from[start] = start;
  for (let h = 0; h < q.length; h++) {
    const i = q[h], x = i % W, z = (i / W) | 0;
    if (x === to[0] && z === to[1]) { const out = []; for (let j = i; j !== start; j = from[j]) out.push([j % W, (j / W) | 0]); out.push([m.x, m.z]); return out; }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const j = i + dx + dz * W; if (from[j] < 0 && !(shut(x + dx, z + dz) && !(x + dx === to[0] && z + dz === to[1]))) { from[j] = i; q.push(j); } }
  }
  return null;
}
// (wet: which values are deep water. A passage that has to be cut late runs over it on a causeway, and water too
// narrow to climb out of is filled in)
// prune, and tie any portal that was left out to the rest with a passage of its own
function ensure(c, P, wd = 3, wet = null) {
  for (let tries = 0; tries < 3; tries++) {
    const { ok, got } = prune(c, P);
    if (got.every(Boolean)) break;
    c.ports.forEach((p, k) => {
      if (got[k]) return;
      const m = mouth(c, p);
      let best = null, bd = 1e9;
      for (let z = 2; z < c.D - 2; z++) for (let x = 2; x < c.W - 2; x++) {
        const i = x + z * c.W;
        if (!ok[i] || !(P.m[i] || (wet && c.keep[i]))) continue;
        const d = Math.abs(x - m.x) + Math.abs(z - m.z) + (wet && wet(P.m[i]) ? 200 : 0);
        if (d < bd) { bd = d; best = [x, z]; }
      }
      if (!best) return;
      const T = new Plan(c), way = tries ? detour(c, m, best) : null;
      if (way) for (const [x, z] of way) T.disc(x + 0.5, z + 0.5, wd / 2 + 0.01, 1);
      else T.stroke(bend(m.x + 0.5, m.z + 0.5, best[0] + 0.5, best[1] + 0.5, 3, p.side < 2), wd / 2 + 0.01, 1);
      for (let i = 0; i < T.m.length; i++) if (T.m[i] && (!P.m[i] || (wet && wet(P.m[i])))) P.m[i] = 1;
    });
  }
  prune(c, P);
  if (!wet) return;
  const { W } = c, m = P.m, w = (i) => wet(m[i]), wide = (i) => w(i) && w(i + 1) && w(i + W) && w(i + W + 1);
  const thin = [];
  for (let i = W + 1; i < m.length - W - 1; i++) if (w(i) && !wide(i) && !wide(i - 1) && !wide(i - W) && !wide(i - W - 1)) thin.push(i);
  for (const i of thin) m[i] = 1;
}
// turn the plan into cells: solid where it is 0 (vestibules aside), the rest by `cell(i, v, x, z)`
function build(c, P, cell) {
  for (let z = 1; z < c.D; z++) for (let x = 1; x < c.W; x++) {
    const i = x + z * c.W;
    if (c.keep[i]) continue;
    const v = P.m[i];
    if (!v) c.setSolid(x, z); else cell(i, v, x, z);
  }
  if (seal(c)) return;
  // Some doorway cannot be got to (one zone in ten thousand: junctions on three sides, and a hall cut in two by them).
  // Then there is none of all that here, only passages from each to the first
  P.m.fill(0); SEALED.plain++;
  const to = mouth(c, c.ports[0]);
  for (const p of c.ports) for (const [x, z] of detour(c, mouth(c, p), [to.x, to.z]) || []) P.rect(x - 1, z - 1, x + 2, z + 2, 1);
  for (let z = 1; z < c.D; z++) for (let x = 1; x < c.W; x++) {
    const i = x + z * c.W;
    if (c.keep[i]) continue;
    if (!P.m[i]) c.setSolid(x, z); else { c.F[i] = c.base; c.C[i] = c.base + c.H; c.wat[i] = NOWATER; c.fm[i] = c.pal.floor; }
  }
}
// What test/gen.test.mjs checks, on this zone alone: anything a 2x2 footprint could get into
// (generous moves, diagonals too) must be able to walk or swim back to a vestibule (strict moves).
// Cells only such pockets stand on are filled back in, a few rounds over. Round plans and corners
// leave a few; anything bigger is a mistake (SEALED counts them, for tests).
// It returns whether every doorway can be reached from the first, and the first from it.
export const SEALED = { zones: 0, cells: 0, plain: 0 };
function seal(c) {
  const { W, D, F, C, wat, keep, base } = c, n = W * D, EYE = 1.75, UP = 0.3 + 1e-4;
  for (let i = 0; i < n; i++) if (keep[i]) { F[i] = base; C[i] = base + c.H; wat[i] = NOWATER; }
  const MV = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [2, 0, 2], [-2, 0, 2], [0, 2, 2], [0, -2, 2]];
  const GMV = MV.concat([[1, 1, 2], [1, -1, 2], [-1, 1, 2], [-1, -1, 2]]);
  for (let round = 0; round < 4; round++) {
    const valid = new Uint8Array(n), stand = new Float32Array(n), head = new Float32Array(n), swim = new Uint8Array(n), f = [0, 0, 0, 0];
    for (let z = 1; z < D - 1; z++) for (let x = 1; x < W - 1; x++) {
      const i = x + z * W;
      let fmax = -1e9, floor = -1e9, cmin = 1e9, k = 0;
      for (const j of [i, i + 1, i + W, i + W + 1]) {
        if (F[j] > 5000) { fmax = 1e9; break; }
        const v = (f[k++] = support(F[j], wat[j]));
        if (v > fmax) fmax = v;
        if (F[j] > floor) floor = F[j];
        if (C[j] < cmin) cmin = C[j];
      }
      if (fmax > 5000 || fmax < base - 40) continue;
      if (Math.abs(f[0] - f[1]) > UP || Math.abs(f[2] - f[3]) > UP || Math.abs(f[0] - f[2]) > UP || Math.abs(f[1] - f[3]) > UP || cmin - fmax < EYE) continue;
      valid[i] = 1; stand[i] = fmax; head[i] = cmin; swim[i] = fmax > floor + 1e-3 ? 1 : 0;
    }
    const edge = (a, b, dist, gen) => {
      const out = swim[a] && stand[b] <= stand[a] + SWIM + CLIMB;
      if (dist === 1) return gen || out || head[b] >= stand[a] + EYE - 1e-3;
      if (gen) return out || stand[b] <= stand[a] + UP;
      return out || (stand[b] < stand[a] && head[b] >= stand[a] + EYE);
    };
    const bfs = (mv, gen, rev, from = null) => {
      const seen = new Uint8Array(n), q = [];
      if (from !== null) { seen[from] = 1; q.push(from); }
      else for (let i = 0; i < n; i++) if (valid[i] && keep[i] && keep[i + 1] && keep[i + W] && keep[i + W + 1]) { seen[i] = 1; q.push(i); }
      while (q.length) {
        const a = q.pop(), ax = a % W, az = (a / W) | 0;
        for (const [dx, dz, dist] of mv) {
          const bx = ax + dx, bz = az + dz;
          if (bx < 1 || bz < 1 || bx >= W - 1 || bz >= D - 1) continue;
          const b = bx + bz * W;
          if (seen[b] || !valid[b]) continue;
          if (rev ? edge(b, a, dist, gen) : edge(a, b, dist, gen)) { seen[b] = 1; q.push(b); }
        }
      }
      return seen;
    };
    const G = bfs(GMV, true, false), Bk = bfs(MV, false, true), good = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (Bk[i]) good[i] = good[i + 1] = good[i + W] = good[i + W + 1] = 1;
    let filled = 0;
    for (let i = 0; i < n; i++) {
      if (!G[i] || Bk[i]) continue;
      for (const j of [i, i + 1, i + W, i + W + 1]) if (!good[j] && !keep[j] && F[j] < 5000) { c.setSolid(j % W, (j / W) | 0); filled++; }
    }
    if (!filled) {
      const doors = c.ports.map((p) => seedOf(c, p)), there = bfs(MV, false, false, doors[0]), back = bfs(MV, false, true, doors[0]);
      return doors.every((i) => valid[i] && there[i] && back[i]);
    }
    if (!round) SEALED.zones++;
    SEALED.cells += filled;
  }
  return true;
}
// a ceiling lamp near (x, z) where it fits (2x2 if it can, else a single tile)
function lamp(c, x, z, o = {}) {
  x = Math.floor(x); z = Math.floor(z);
  const C = c.C, i0 = c.i(x, z);
  if (!c.inb(x, z) || C[i0] > 5000) return;
  for (const [ox, oz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
    let ok = true;
    for (let b = 0; b < 2 && ok; b++) for (let a = 0; a < 2; a++) {
      const xx = x + ox + a, zz = z + oz + b;
      if (!c.inb(xx, zz) || c.F[c.i(xx, zz)] > 5000 || Math.abs(C[c.i(xx, zz)] - C[i0]) > 1e-3) { ok = false; break; }
    }
    if (ok) { c.light(x + ox, z + oz, 2, 2, { size: [2, 2], ...o }); return; }
  }
  c.light(x, z, 1, 1, o);
}

// ------------------------------------------------------------------------------------------
// Corridors: a tree of tiled passages (and a loop or two) between the doorways and a few round
// rooms, every bend rounded off. Some runs are flooded wall to wall, sheer or down a flight of
// steps, and have to be swum; some rooms hold a plunge pool.
// ------------------------------------------------------------------------------------------
BATHS.corridors = {
  H: (r) => r.pick([2.6, 2.8, 2.8, 3.0, 3.4]),
  gen(c, r) {
    const { W, D, base } = c, P = new Plan(c), n = W * D;
    const cw = r.pick([3, 3, 3, 4, 4, 5]), rad = cw / 2;
    const snap = (v) => (cw & 1 ? Math.floor(v) + 0.5 : Math.round(v));
    const nodes = c.ports.map((p) => { const m = mouth(c, p); return { x: snap(m.x + 0.5), z: snap(m.z + 0.5), room: 0, side: p.side }; });
    for (let bj = 0; bj < c.zd.bh; bj++) for (let bi = 0; bi < c.zd.bw; bi++)
      for (let k = r.int(1, 3); k > 0; k--) {
        const room = r() < 0.65 ? r.int(4, 8) : 0, R = room + 2;
        // (clear of the junctions between sections)
        for (let tries = 0; tries < 12; tries++) {
          const x = snap(bi * B + r.int(10, 38)), z = snap(bj * B + r.int(10, 38));
          if (c.barred(Math.floor(x) - R, Math.floor(z) - R, Math.ceil(x) + R, Math.ceil(z) + R)) continue;
          nodes.push({ x, z, room });
          break;
        }
      }
    // a spanning tree, nearest first (more or less), and a loop or two
    const E = [], inT = new Set([0]);
    while (inT.size < nodes.length) {
      let best = null, bd = 1e9;
      for (const a of inT) for (let b = 0; b < nodes.length; b++) {
        if (inT.has(b)) continue;
        const d = (Math.abs(nodes[a].x - nodes[b].x) + Math.abs(nodes[a].z - nodes[b].z)) * (0.75 + 0.5 * r());
        if (d < bd) { bd = d; best = [a, b]; }
      }
      E.push(best); inT.add(best[1]);
    }
    for (let k = r.int(0, 2) * c.zd.bw * c.zd.bh; k > 0; k--) { const a = r.int(0, nodes.length - 1), b = r.int(0, nodes.length - 1); if (a !== b) E.push([a, b]); }
    // 1 dry, 2 flooded (sheer), 3 flooded (steps going down into it), 4 a room, 5 its plunge pool, 6 a footbath
    const floodP = r.range(0.3, 0.6), style = r() < 0.5 ? 2 : 3, runs = [];   // flooded runs here are all sheer, or all have steps
    // each run: the cells within rad of its centre line, and how far along it each is
    const cover = new Uint8Array(n), near = new Uint8Array(n);
    for (const [a, b] of E) {
      const A = nodes[a], Bn = nodes[b];
      // (a run leaves a doorway, and comes into one, square to its wall)
      const xFirst = A.side !== undefined ? A.side < 2 : Bn.side !== undefined ? Bn.side >= 2 : r() < 0.5;
      const pts = bend(A.x, A.z, Bn.x, Bn.z, r.pick([0, 2, 3, 4, 6, 9]), xFirst), L = pts.length;
      const R = { pts, a: A, b: Bn, cells: [], l0: Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]), l1: Math.hypot(pts[L - 1][0] - pts[L - 2][0], pts[L - 1][1] - pts[L - 2][1]) };
      R.len = pts.reduce((t, p, k) => (k ? t + Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]) : 0), 0);
      const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
      for (let z = Math.max(2, Math.floor(Math.min(...zs) - rad) - 1); z <= Math.min(D - 3, Math.max(...zs) + rad + 1); z++)
        for (let x = Math.max(2, Math.floor(Math.min(...xs) - rad) - 1); x <= Math.min(W - 3, Math.max(...xs) + rad + 1); x++) {
          const [s, d] = project(pts, x + 0.5, z + 0.5);
          if (d <= rad + 1e-6) { R.cells.push(x + z * W, s); cover[x + z * W]++; P.set(x, z, 1); }
        }
      runs.push(R);
    }
    const dk = distField(W, D, c.keep, true);
    for (let i = 0; i < n; i++) if (dk[i] <= 3) near[i] = 1;
    for (const N of nodes) if (N.room) for (let z = Math.floor(N.z - N.room) - 2; z <= N.z + N.room + 2; z++) for (let x = Math.floor(N.x - N.room) - 2; x <= N.x + N.room + 2; x++)
      if (c.inb(x, z) && Math.hypot(x + 0.5 - N.x, z + 0.5 - N.z) < N.room + 1.5) near[x + z * W] = 1;
    // a flooded stretch is cut square across the run, where it is straight and nothing else meets
    // it for a few cells either side of the cut: a straight edge, with floor enough beyond it to
    // climb out onto
    const straight = (R, s) => s <= R.l0 - rad - 1.5 || s >= R.len - R.l1 + rad + 1.5;
    const clean = (R, a, b) => {
      for (let k = 0; k < R.cells.length; k += 2) { const i = R.cells[k], s = R.cells[k + 1]; if (s >= a && s <= b && (cover[i] > 1 || near[i] || c.keep[i])) return false; }
      return true;
    };
    const mark = (R, v, s0, s1) => {
      for (let k = 0; k < R.cells.length; k += 2) { const i = R.cells[k], s = R.cells[k + 1]; if (s >= s0 - 3 && s <= s1 + 3 && dk[i] <= 3) return; }   // (no water by a vestibule)
      for (let k = 0; k < R.cells.length; k += 2) { const i = R.cells[k], s = R.cells[k + 1]; if (s >= s0 && s <= s1 && P.m[i] === 1) P.m[i] = v; }
    };
    for (const R of runs) {
      let s0 = Math.max(R.a.room, 2) + rad + 3, s1 = R.len - Math.max(R.b.room, 2) - rad - 3;
      while (s1 - s0 >= 5 && !(straight(R, s0) && clean(R, s0 - 3, s0 + 0.5))) s0 += 1;
      while (s1 - s0 >= 5 && !(straight(R, s1) && clean(R, s1 - 0.5, s1 + 3))) s1 -= 1;
      if (s1 - s0 >= 5 && r() < floodP) mark(R, style, s0, s1);
      else if (s1 - s0 >= 8 && r() < 0.25) { const m = r.range(s0, s1 - 4); mark(R, 6, m, m + r.int(2, 4)); }
    }
    // a sliver of dry floor between two flooded stretches is no place to climb out onto: flood it
    for (let k = 0; k < 2; k++) for (let z = 3; z < D - 3; z++) for (let x = 3; x < W - 3; x++) {
      const wet = (a, b) => P.get(a, b) === style;
      if (P.get(x, z) === 1 && ((wet(x - 1, z) && wet(x + 1, z)) || (wet(x, z - 1) && wet(x, z + 1)))) P.set(x, z, style);
    }
    // the rooms, with a dome and, some of them, a plunge pool
    const dome = new Float32Array(n);
    for (const N of nodes) {
      if (!N.room) continue;
      P.disc(N.x, N.z, N.room, 4);
      const plunge = N.room >= 6 && r() < 0.55;
      if (plunge) P.disc(N.x, N.z, N.room - 3.5, 5);   // a walk round it at least three cells wide
      N.plunge = plunge;
      for (let z = Math.floor(N.z - N.room) - 1; z <= N.z + N.room + 1; z++) for (let x = Math.floor(N.x - N.room) - 1; x <= N.x + N.room + 1; x++) {
        if (!c.inb(x, z)) continue;
        const d = Math.hypot(x + 0.5 - N.x, z + 0.5 - N.z);
        if (d < N.room) dome[x + z * W] = Math.max(dome[x + z * W], Math.min(3, Math.floor((N.room - d) / 1.6) + 1) * 0.35);
      }
    }
    approach(c, P, Math.min(cw, 4));
    ensure(c, P, 3, (v) => v === 2 || v === 3 || v === 5);
    const dN = deepN(r), dry = new Uint8Array(n);
    for (let i = 0; i < n; i++) dry[i] = c.keep[i] || P.m[i] === 1 || P.m[i] === 4 || P.m[i] === 6 ? 1 : 0;
    const dd = distField(W, D, dry, false);
    build(c, P, (i, v) => {
      c.F[i] = base; c.C[i] = base + c.H + dome[i]; c.fm[i] = v === 4 ? c.pal.floor2 : c.pal.floor;
      if (v === 2 || v === 5) pool(c, i, dN);
      else if (v === 3) pool(c, i, dd[i] <= SHELF ? Math.max(1, dd[i]) : dN);   // a flight of steps down into it
      else if (v === 6) pool(c, i, 1);
    });
    // lamps along the passages (under the water where it is flooded), and over the rooms
    for (const R of runs) {
      for (let s = r.range(3, 7); s < R.len - 2; s += r.range(9, 15)) {
        const [x, z] = along(R.pts, s), i = c.i(Math.floor(x), Math.floor(z));
        if (!c.inb(Math.floor(x), Math.floor(z)) || c.F[i] > 5000) continue;
        if (c.wat[i] > c.F[i] + 1.5) { if (r() < 0.35) lamp(c, x, z, { floor: true, col: 1, E: 1.1, well: 0, stay: true }); }
        else if (r() < c.zd.lightP) lamp(c, x, z, { well: r() < 0.4 ? 0.6 : 0 });
      }
    }
    for (const N of nodes) {
      if (!N.room) continue;
      if (N.plunge && r() < 0.5) c.light(Math.floor(N.x) - 1, Math.floor(N.z) - 1, 2, 2, { floor: true, col: 1, E: 1.4, well: 0, stay: true });
      else c.light(Math.floor(N.x) - 1, Math.floor(N.z) - 1, 2, 2, { well: r.pick([0.8, 1.2, 1.6]), E: 1.2, dead: r() < 0.15 });
    }
  },
};

// ------------------------------------------------------------------------------------------
// Lap pools: long narrow halls side by side, each a deep pool between two decks, walled off
// from the next with arches through. Some pools run wall to wall: the decks on either side of
// them are only joined by swimming. Lane lines on the floor, light wells over the water.
// ------------------------------------------------------------------------------------------
BATHS.lanes = {
  H: (r) => r.pick([3.6, 4.0, 4.4, 5.0]),
  gen(c, r) {
    const { W, base } = c, P = new Plan(c), zd = c.zd;
    const alongX = zd.bw !== zd.bh ? zd.bw > zd.bh : r() < 0.5;
    const { ua, ub, va, vb } = interior(c, alongX, 3);   // (the ways in run round it, in the gap)
    const put = (u0, v0, u1, v1, val) => (alongX ? P.rect(u0, v0, u1, v1, val) : P.rect(v0, u0, v1, u1, val));
    const idx = (u, v) => (alongX ? u + v * W : v + u * W);
    const halls = [];
    let v = va;
    while (v < vb) {
      const da = r.int(3, 4), pw = r.int(6, 12), db = r() < 0.75 ? r.int(3, 4) : 0;
      if (v + da + pw + db > vb) {
        if (vb - v >= 3) halls.push({ v0: v, da: vb - v, pw: 0, db: 0 });   // what is left: a plain passage
        break;
      }
      const full = r() < 0.6, e0 = full ? 0 : r.int(3, 6), e1 = full ? 0 : r.int(3, 6);
      halls.push({ v0: v, da, pw, db, u0: ua + e0, u1: ub - e1, dN: deepN(r), shallow: !full && r() < 0.45 });
      v += da + pw + db + 2;
    }
    const last = halls[halls.length - 1];
    if (last.pw && !last.db) { last.pw -= 3; last.db = 3; }   // the far side ends on a deck too
    halls.forEach((h, k) => {
      put(ua, h.v0, ub, h.v0 + h.da + h.pw + h.db, 1);
      if (h.pw && h.u1 - h.u0 >= 6) put(h.u0, h.v0 + h.da, h.u1, h.v0 + h.da + h.pw, 10 + k);
      // arches through the wall to the next hall
      const w0 = h.v0 + h.da + h.pw + h.db;
      if (k < halls.length - 1) for (let u = ua + r.int(1, 7); u < ub - 4; u += r.int(9, 18)) put(u, w0, u + r.int(3, 4), w0 + 2, 1);
    });
    // the ways in: from a doorway at an end of the halls, along the gap and onto the nearest deck;
    // from one along their side, round to the first (or last) deck. Each comes in square, 3 wide
    const dry = [];
    for (const h of halls) { dry.push([h.v0, h.v0 + h.da]); if (h.db) dry.push([h.v0 + h.da + h.pw, h.v0 + h.da + h.pw + h.db]); }
    const leg = (u0, v0, u1, v1) => {
      for (let u = Math.min(u0, u1) - (v0 === v1 ? 0 : 1); u <= Math.max(u0, u1) + (v0 === v1 ? 0 : 1); u++)
        for (let w = Math.min(v0, v1) - (v0 === v1 ? 1 : 0); w <= Math.max(v0, v1) + (v0 === v1 ? 1 : 0); w++) {
          const x = alongX ? u : w, z = alongX ? w : u;
          if (!P.get(x, z)) P.set(x, z, 1);
        }
    };
    const near = (mv) => dry.reduce((b, d) => (Math.abs(Math.max(d[0] + 1, Math.min(d[1] - 2, mv)) - mv) < Math.abs(Math.max(b[0] + 1, Math.min(b[1] - 2, mv)) - mv) ? d : b));
    for (const p of c.ports) {
      const m = mouth(c, p), mu = alongX ? m.x : m.z, mv = alongX ? m.z : m.x, low = p.side % 2 === 0;
      if (alongX ? p.side < 2 : p.side >= 2) {
        const d = near(mv), bv = Math.max(d[0] + 1, Math.min(d[1] - 2, mv)), gu = low ? ua - 2 : ub + 1;
        leg(mu, mv, gu, mv); leg(gu, mv, gu, bv); leg(gu, bv, low ? ua + 1 : ub - 2, bv);
      } else {
        const d = low ? dry[0] : dry[dry.length - 1], bu = Math.max(ua + 1, Math.min(ub - 2, mu)), gv = low ? va - 2 : vb + 1;
        leg(mu, mv, mu, gv); leg(mu, gv, bu, gv); leg(bu, gv, bu, low ? d[0] + 1 : d[1] - 2);
      }
    }
    ensure(c, P, 3, (v) => v >= 10);
    // (now and then they have been drained: shelves of tile down to a flat bottom, and nothing in them)
    const drained = r() < 0.22;
    build(c, P, (i, val) => {
      c.F[i] = base; c.C[i] = base + c.H; c.fm[i] = c.pal.floor2;
      if (val >= 10) pool(c, i, halls[val - 10].dN);
    });
    if (drained) {
      const dry = new Uint8Array(W * c.D);
      for (let i = 0; i < dry.length; i++) dry[i] = c.wat[i] > c.F[i] ? 0 : 1;
      const out = distField(W, c.D, dry, false);
      for (let i = 0; i < dry.length; i++) if (!dry[i]) { c.F[i] = base - Math.min(8, out[i]) * STEP; c.wat[i] = NOWATER; }
    }
    // the floor of each pool: lane lines, a shallow end; light wells along the water
    halls.forEach((h, k) => {
      if (!h.pw) return;
      const vm = h.v0 + h.da + (h.pw >> 1), lanes = Math.max(1, Math.round(h.pw / 5));
      for (let u = h.u0; u < h.u1; u++) for (let t = 0; t < h.pw; t++) {
        const i = idx(u, h.v0 + h.da + t);
        if (P.m[i] !== 10 + k || c.keep[i]) continue;
        if (h.shallow && !drained) { const L = Math.min(h.dN, 3 + (h.u1 - 1 - u)); if (L <= SHELF) c.F[i] = base - L * STEP; else if (L < h.dN) c.F[i] = base - h.dN * STEP; }
        const lane = Math.floor(((t + 0.5) * lanes) / h.pw), mid = Math.floor(((lane + 0.5) * h.pw) / lanes);
        if (t === mid && u >= h.u0 + 3 && u < h.u1 - 3) c.fm[i] = DARK;
        if ((u === h.u0 + 3 || u === h.u1 - 4) && Math.abs(t - mid) <= 1) c.fm[i] = DARK;
      }
      for (let u = h.u0 + r.int(3, 6); u < h.u1 - 4; u += r.int(7, 10)) {
        if (r() < c.zd.lightP) alongX ? c.light(u, vm - 1, 4, 2, { well: r.pick([1.2, 1.6]), E: 1.2 }) : c.light(vm - 1, u, 2, 4, { well: r.pick([1.2, 1.6]), E: 1.2 });
        else if (r() < 0.3 && !drained) alongX ? c.light(u, vm - 1, 2, 2, { floor: true, col: 1, E: 1.1, well: 0, stay: true }) : c.light(vm - 1, u, 2, 2, { floor: true, col: 1, E: 1.1, well: 0, stay: true });
      }
      // a lamp now and then over each deck
      for (const dv of [h.v0 + (h.da >> 1), h.db ? h.v0 + h.da + h.pw + (h.db >> 1) : -1]) {
        if (dv < 0) continue;
        for (let u = ua + r.int(2, 8); u < ub - 2; u += r.int(10, 16)) if (r() < c.zd.lightP * 0.6) alongX ? lamp(c, u, dv) : lamp(c, dv, u);
      }
    });
  },
};

// ------------------------------------------------------------------------------------------
// Rings: round corridors one inside the other, each wall pierced once or twice somewhere else,
// round a core that is a plunge pool, a domed room or nothing at all. One ring may be a moat
// that can only be swum. Straight passages come in from the doorways and from the next block.
// ------------------------------------------------------------------------------------------
BATHS.rings = {
  H: (r) => r.pick([2.8, 3.0, 3.2, 3.4]),
  gen(c, r) {
    const { W, D, base } = c, P = new Plan(c), n = W * D;
    const cw = r.pick([3, 3, 4]), wt = 2;
    let core = r.int(4, 7), nr = r.int(2, 3);
    while (nr > 1 && core + nr * (cw + wt) + wt > 20) nr--;
    while (core + nr * (cw + wt) + wt > 20) core--;
    const kind = r.pick(['pool', 'pool', 'dome', 'solid', 'sump']), moat = nr > 1 && r() < 0.7 && !c.ports.some((p) => p.j) ? r.int(0, nr - 2) : -1;   // never the outer ring: the ways in meet it at any angle (nor where a junction may have cut that away)
    const dS = r.int(60, 110);   // a sump: the plunge pool in the core goes on down, 12 to 22 m
    const ringIn = (k) => core + wt + k * (cw + wt), outer = ringIn(nr - 1) + cw / 2;
    const dN = deepN(r), dome = new Float32Array(n);
    const sys = hubs(c, r, 2);
    // (now and then they are not rings at all, but squares one inside the other)
    const square = r() < 0.3;
    const span = (x, z) => (square ? Math.max(Math.abs(x), Math.abs(z)) : Math.hypot(x, z));
    const round = (h, rm, a) => { const k = square ? 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))) : 1; return [h.cx + Math.cos(a) * rm * k, h.cz + Math.sin(a) * rm * k]; };
    for (const h of sys) {
      const cx = h.x + 0.5, cz = h.z + 0.5;
      // openings: angle and half-width (radians) for each wall, the core's wall (k = 0) to the last ring's inner one
      // (always due north, south, east or west of the centre, where a round edge runs straight for
      // a few cells: there has to be somewhere to climb out of a moat or a pool)
      const holes = [];
      for (let k = 0; k < nr; k++) {
        const rm = ringIn(k) - wt / 2, cnt = k === 0 && kind === 'solid' ? 0 : r.int(1, 2), dirs = r.shuffle([0, 1, 2, 3]);
        for (let j = 0; j < cnt; j++) holes.push({ k, a: (dirs[j] * Math.PI) / 2, hw: 2.2 / rm });
      }
      const R0 = ringIn(nr - 1) + cw + wt;
      for (let z = Math.floor(cz - R0) - 1; z <= cz + R0 + 1; z++) for (let x = Math.floor(cx - R0) - 1; x <= cx + R0 + 1; x++) {
        const d = span(x + 0.5 - cx, z + 0.5 - cz), a = Math.atan2(z + 0.5 - cz, x + 0.5 - cx);
        if (d >= R0 - wt) continue;   // the outer wall, and solid beyond it
        let v = 0;
        if (d < core) v = kind === 'solid' ? 0 : kind === 'pool' ? 5 : kind === 'sump' ? 6 : 4;
        else for (let k = 0; k < nr; k++) {
          const a0 = ringIn(k);
          if (d >= a0 && d < a0 + cw) { v = k === moat ? 2 : 1; break; }
          if (d >= a0 - wt && d < a0) {   // the wall inside ring k: open where it is pierced
            for (const o of holes) if (o.k === k && Math.abs(Math.atan2(Math.sin(a - o.a), Math.cos(a - o.a))) < o.hw) v = k === moat ? 2 : 1;
            break;
          }
        }
        if (v) P.set(x, z, v);
        if (d < core && kind !== 'solid' && c.inb(x, z)) dome[x + z * W] = Math.min(4, Math.floor((core - d) / 1.3) + 1) * 0.35;
      }
      h.cx = cx; h.cz = cz; h.R = R0;
    }
    // from each doorway, and from block to block, straight in as far as the outer ring
    const outside = (x, z) => sys.every((h) => span(x - h.cx, z - h.cz) > outer);
    const lane = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0), steps = Math.ceil(len * 3);
      for (let j = 0; j <= steps; j++) {
        const t = j / steps, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
        if (outside(x, z)) P.disc(x, z, 1.5, 1); else if (j > 0) return;
      }
    };
    for (const p of c.ports) {
      const m = mouth(c, p), h = sys.find((q) => q.bi === m.bi && q.bj === m.bj) || sys[0];
      lane(m.x + 0.5, m.z + 0.5, h.cx, h.cz);
    }
    for (let k = 1; k < sys.length; k++) {
      const a = sys[k - 1], b = sys[k], mx = (a.cx + b.cx) / 2, mz = (a.cz + b.cz) / 2;
      lane(mx, mz, a.cx, a.cz); lane(mx, mz, b.cx, b.cz);
    }
    ensure(c, P, 3, (v) => v !== 1 && v !== 4 && v > 0);
    build(c, P, (i, v) => {
      c.F[i] = base; c.C[i] = base + c.H + dome[i]; c.fm[i] = v === 4 ? c.pal.floor2 : c.pal.floor;
      if (v === 2 || v === 5) pool(c, i, dN);
      else if (v === 6) pool(c, i, dS);
    });
    // lamps round each ring, a well over the core
    for (const h of sys) {
      for (let k = 0; k < nr; k++) {
        const rm = ringIn(k) + cw / 2, cnt = Math.max(3, Math.round((2 * Math.PI * rm) / r.pick([9, 12, 15]))), a0 = r() * 6.283;
        for (let j = 0; j < cnt; j++) {
          const [x, z] = round(h, rm, a0 + (j / cnt) * 6.283);
          if (k === moat) { if (r() < 0.3) lamp(c, x, z, { floor: true, col: 1, E: 1.0, well: 0, stay: true }); }
          else if (r() < c.zd.lightP) lamp(c, x, z);
        }
      }
      if (kind === 'pool') c.light(Math.floor(h.cx) - 1, Math.floor(h.cz) - 1, 2, 2, r() < 0.5 ? { floor: true, col: 1, E: 1.5, well: 0, stay: true } : { well: 1.6, E: 1.3, stay: true });
      else if (kind === 'sump') c.light(Math.floor(h.cx) - 1, Math.floor(h.cz) - 1, 2, 2, r() < 0.4 ? { floor: true, col: r.pick([1, 2]), E: 0.8, well: 0, stay: true } : { well: 1.2, E: 1.0 });
      else if (kind === 'dome') c.light(Math.floor(h.cx) - 1, Math.floor(h.cz) - 1, 2, 2, { well: 1.2, E: 1.2 });
    }
  },
};

// ------------------------------------------------------------------------------------------
// Cubicles: changing rooms. Aisles between rows of little tiled cubicles standing back to back,
// none with a door; cross aisles every few; a footbath across an aisle; showers with a sunken,
// wet floor; some cubicles lower than the rest.
// ------------------------------------------------------------------------------------------
BATHS.cubicles = {
  H: (r) => r.pick([2.6, 2.8, 3.0]),
  gen(c, r) {
    const { W, D, base } = c, P = new Plan(c), alongX = r() < 0.5;
    const Lu = alongX ? W : D, Lv = alongX ? D : W;
    const put = (u0, v0, u1, v1, val) => (alongX ? P.rect(u0, v0, u1, v1, val) : P.rect(v0, u0, v1, u1, val));
    const idx = (u, v) => (alongX ? u + v * W : v + u * W);
    const aw = r.pick([3, 3, 4]), cd = r.pick([3, 4]), cwid = r.pick([3, 3, 4]), every = r.int(3, 6);
    const ue0 = 2 + aw, ue1 = Lu - 2 - aw;   // the end aisles
    // 1 aisle, 2 cubicle, 3 shower, 4 low cubicle, 5 footbath
    const aisles = [], fittings = [];
    // (changing rooms with lockers where the cubicles would be; or nothing but showers)
    const kind = r.weighted([['', 60], ['lockers', 25], ['showers', 15]]), stands = [];
    let v = 2;
    for (;;) {
      put(2, v, Lu - 2, v + aw, 1);
      aisles.push(v);
      if (v + aw + 2 * cd + 1 + aw > Lv - 2) break;
      // two rows back to back between this aisle and the next; cubicles face the aisle they open onto
      for (const [r0, r1] of [[v + aw, v + aw + cd], [v + aw + cd + 1, v + aw + 2 * cd + 1]]) {
        let k = 0;
        for (let u = ue0 + 1; u + cwid <= ue1 - 1; u += cwid + 1, k++) {
          if (k % (every + 1) === every) { put(u, v + aw, u + 3, v + aw + 2 * cd + 1, 1); u -= cwid - 2; continue; }   // a cross aisle
          const t = r();
          const type = kind === 'showers' ? (t < .85 ? 3 : 2) : t < .12 ? 3 : t < .25 ? 4 : 2;
          const dir = r0 === v + aw ? -1 : 1;
          if (kind === 'lockers') {   // a bank of them, its back to the wall between the two rows
            const front = dir < 0 ? r0 : r1 - 1;
            put(u, front, u + cwid, front + 1, 6);
            stands.push({ u, v: front, dir });
            continue;
          }
          put(u, r0, u + cwid, r1, type);
          if (type === 3 || t > .48) fittings.push({ u, v: dir < 0 ? r1 - 1 : r0, dir, type });
        }
      }
      v += aw + 2 * cd + 1;
    }
    put(2, 2, ue0, aisles[aisles.length - 1] + aw, 1); put(ue1, 2, Lu - 2, aisles[aisles.length - 1] + aw, 1);
    // a footbath across an aisle here and there: a step down, two, and up again
    for (const av of aisles) if (r() < 0.45) { const u = r.int(ue0 + 2, Math.max(ue0 + 2, ue1 - 8)); put(u, av, u + 5, av + aw, 5); }
    approach(c, P);
    ensure(c, P);
    const H0 = c.H;
    build(c, P, (i, val, x, z) => {
      c.F[i] = base; c.C[i] = base + H0; c.fm[i] = c.pal.floor;
      if (val === 2 || val === 3 || val === 4) { c.C[i] = base + (val === 4 ? 2.2 : H0 - 0.4); c.fm[i] = c.pal.floor2; c.wm[i] = c.pal.wall2; }
      if (val === 3) { c.F[i] = base - STEP; c.wat[i] = base - WL; c.fm[i] = c.pal.basin; }
      if (val === 5) {
        const u = alongX ? x : z;
        let u0 = u;
        while (P.m[alongX ? c.i(u0 - 1, z) : c.i(x, u0 - 1)] === 5) u0--;
        pool(c, i, 1);
      }
    });
    // Fit the cubicles that survived the cross aisles, approach cuts and seal.
    // Attach to the back wall only if its full width will remain solid.
    for (const { u, v, dir, type } of fittings) {
      const xy = (a, b) => alongX ? [a, b] : [b, a];
      let ok = true;
      for (let a = u; a < u + cwid; a++) {
        const i = idx(a, v), j = idx(a, v - dir);
        if (P.m[i] !== type || c.F[i] > 5000 || c.F[j] < 5000 || c.keep[i] || c.keep[j]) ok = false;
      }
      if (!ok) continue;
      const i = idx(u, v);
      piece(c, type === 3 ? 'shower' : 'hooks', xy(u, v), xy(u + cwid - 1, v), xy(0, dir),
        c.F[i], c.C[i] - c.F[i], null);
    }
    for (const { u, v, dir } of stands) {
      const xy = (a, b) => (alongX ? [a, b] : [b, a]);
      // (only in a nook that is shut at its back and both ends: a way in that was cut to reach it must not end against a locker)
      let ok = c.F[idx(u - 1, v)] > 5000 && c.F[idx(u + cwid, v)] > 5000;
      for (let a = u; a < u + cwid; a++) { const i = idx(a, v); if (P.m[i] !== 6 || c.F[i] > 5000 || c.keep[i] || c.F[idx(a, v - dir)] < 5000) ok = false; }
      if (!ok || r() < .06) continue;
      piece(c, 'lockers', xy(u, v), xy(u + cwid - 1, v), xy(0, dir), base, 1.9, c.pal.floor);
      for (let a = u; a < u + cwid; a++) c.F[idx(a, v)] = base + 1.9;
    }
    // lamps down the aisles, and in a few cubicles
    for (const av of aisles) for (let u = r.int(4, 9); u < Lu - 4; u += r.int(6, 10)) if (r() < c.zd.lightP) alongX ? lamp(c, u, av + aw / 2) : lamp(c, av + aw / 2, u);
    for (let k = 0; k < 6 * c.zd.bw * c.zd.bh; k++) {
      const u = r.int(ue0 + 1, ue1 - 2), vv = r.int(2, Lv - 3), i = idx(u, vv);
      if (P.m[i] >= 2 && P.m[i] <= 4) alongX ? lamp(c, u, vv, { dead: r() < 0.3, E: 0.8 }) : lamp(c, vv, u, { dead: r() < 0.3, E: 0.8 });
    }
  },
};

// ------------------------------------------------------------------------------------------
// Cascade: long halls in which a channel steps down weir by weir beside a walk that goes down
// with it in flights of stairs, to the deepest pool in the middle and back up; a corridor runs
// round them all at the zone's own level. Each pool's water stands just under its walk: most are
// over your head, the others step down into it.
// ------------------------------------------------------------------------------------------
BATHS.cascade = {
  H: (r) => r.pick([3.6, 4.0, 4.4]),
  gen(c, r) {
    const { base } = c, P = new Plan(c), zd = c.zd;
    const alongX = zd.bw !== zd.bh ? zd.bw > zd.bh : r() < 0.5;
    const put = (u0, v0, u1, v1, val = 1) => (alongX ? P.rect(u0, v0, u1, v1, val) : P.rect(v0, u0, v1, u1, val));
    // the halls keep clear of the vestibules, with room for a corridor round them
    const { Lu, Lv, ua, ub, va, vb } = interior(c, alongX, 5);
    const drop = r.int(3, 4), m = Math.min(3, Math.floor(((ub - ua) / (2 * drop + 3) - 1) / 2));
    // corridors round it all, a wall's width off, each running the zone's whole width (so the way
    // in from any doorway meets one square on)
    put(ua - 4, 2, ua - 1, Lv - 2); put(ub + 1, 2, ub + 4, Lv - 2);
    put(2, va - 4, Lu - 2, va - 1); put(2, vb + 1, Lu - 2, vb + 4);
    if (m < 1 || vb - va < 9) {
      // no room for it: a plain hall round a deep pool
      put(ua - 1, va - 1, ub + 1, vb + 1);
      if (ub - ua > 6 && vb - va > 6) put(ua + 2, va + 2, ub - 2, vb - 2, 2);
      approach(c, P); ensure(c, P, 3, (v) => v === 2 || v >= 10);
      const dN = deepN(r);
      build(c, P, (i, val) => { c.F[i] = base; c.C[i] = base + c.H; c.fm[i] = c.pal.floor; if (val === 2) pool(c, i, dN); });
      c.lightGrid(r, 10, 10, c.zd.lightP * 0.7);
      return;
    }
    const ns = 2 * m + 1, bnd = [];
    for (let s = 0; s <= ns; s++) bnd.push(ua + Math.round((s * (ub - ua)) / ns));
    const lev = (s) => -Math.min(s, 2 * m - s) * drop;   // each pool's level, in risers
    const segOf = (u) => { let s = 0; while (s < ns - 1 && u >= bnd[s + 1]) s++; return s; };
    // the walk: at its pool's level, with a flight down at the start of a lower pool and up at its end
    const walk = (u) => {
      if (u < ua || u >= ub) return 0;
      const s = segOf(u), L = lev(s);
      let f = L;
      if (s > 0 && lev(s - 1) > L && u - bnd[s] < drop) f = Math.max(f, lev(s - 1) - 1 - (u - bnd[s]));
      if (s < ns - 1 && lev(s + 1) > L && bnd[s + 1] - 1 - u < drop) f = Math.max(f, lev(s + 1) - 1 - (bnd[s + 1] - 1 - u));
      return f;
    };
    // halls across: walk, channel, maybe a second walk; a wall between halls, with arches through
    const nh = Math.max(1, Math.floor((vb - va + 2) / 13)), hw = Math.floor((vb - va - 2 * (nh - 1)) / nh), halls = [];
    for (let k = 0; k < nh; k++) {
      const v0 = va + k * (hw + 2), v1 = k === nh - 1 ? vb : v0 + hw, ww = r.int(3, 4);
      let w2 = v1 - v0 - ww >= 12 ? 3 : 0, ch = v1 - v0 - ww - w2;
      if (ch > 10) { w2 += ch - 10; ch = 10; }
      const deep = [];
      for (let s = 0; s < ns; s++) deep.push(s === m || r() < 0.6);
      halls.push({ v0, ww, ch, deep, dN: deepN(r) });
      put(ua - 1, v0, ub + 1, v1);
      put(ua, v0 + ww, ub, v0 + ww + ch, 10 + k);
      if (k < nh - 1) for (let u = ua + r.int(1, 6); u < ub - 4; u += r.int(8, 16)) put(u, v1, u + 3, v1 + 2);
    }
    approach(c, P); ensure(c, P, 3, (v) => v === 2 || v >= 10);
    build(c, P, (i, val, x, z) => {
      const u = alongX ? x : z, v = alongX ? z : x;
      c.F[i] = base; c.C[i] = base + c.H; c.fm[i] = c.pal.floor;
      if (val < 10) {   // the walks (the corridor round them, and the ways in, stay at the zone's level)
        const f = v >= va && v < vb ? walk(u) : 0;
        c.F[i] = base + f * STEP; if (f < 0) c.fm[i] = c.pal.floor2;
        return;
      }
      const h = halls[val - 10], s = segOf(u), L = lev(s);
      if (s > 0 && u === bnd[s]) {   // the weir: the upper pool runs over it
        const top = base + Math.max(L, lev(s - 1)) * STEP;
        c.F[i] = top - STEP; c.wat[i] = top - WL; c.fm[i] = c.pal.floor2;
        return;
      }
      const dv = v - h.v0 - h.ww, edge = Math.min(dv, h.ch - 1 - dv);
      c.F[i] = base + (L - (h.deep[s] ? h.dN : Math.min(3, 1 + edge))) * STEP;
      c.wat[i] = base + L * STEP - WL; c.fm[i] = c.pal.basin;
    });
    for (const h of halls) for (let s = 1; s < ns; s++) {
      const down = lev(s) < lev(s - 1), u = bnd[s] + (down ? 1 : 0), v = h.v0 + h.ww, n = down ? 1 : -1;
      const y = base - WL, a = Math.max(lev(s), lev(s - 1)) * STEP, b = Math.min(lev(s), lev(s - 1)) * STEP;
      c.falls.push({ x: c.gx0 + (alongX ? u : v), z: c.gz0 + (alongX ? v : u), ax: alongX ? 0 : 1, w: h.ch, nx: alongX ? n : 0, nz: alongX ? 0 : n, y: y + a, to: y + b, spout: false });
    }
    // light wells over the pools, lamps under the deep ones, a lamp on a walk now and then
    for (const h of halls) for (let s = 0; s < ns; s++) {
      const u = (bnd[s] + bnd[s + 1]) >> 1, vm = h.v0 + h.ww + (h.ch >> 1);
      const at = (o) => (alongX ? c.light(u - 1, vm - 1, 2, 2, o) : c.light(vm - 1, u - 1, 2, 2, o));
      if (r() < c.zd.lightP) at({ well: r.pick([1.2, 1.6]), E: 1.3 });
      else if (h.deep[s] && r() < 0.6) at({ floor: true, col: 1, E: 1.2, well: 0, stay: true });
      if (r() < c.zd.lightP * 0.6) alongX ? lamp(c, u + 2, h.v0 + h.ww / 2) : lamp(c, h.v0 + h.ww / 2, u + 2);
    }
    for (let u = ua - 2; u < ub + 2; u += r.int(8, 14)) if (r() < c.zd.lightP * 0.7) alongX ? lamp(c, u, va - 2.5) : lamp(c, va - 2.5, u);
  },
};

// ------------------------------------------------------------------------------------------
// Wells: a square hall round a diving well that goes down further than the light does. A deck
// runs all round it, three or four cells wide (so the water only ever meets the deck's straight
// edge, and no deep cell faces a wall). Under the surface the sides step in a ledge or two, a lamp
// on each, dimmer every time; then the middle goes straight on down into the dark, 12 to 30 m.
// There is nothing down there, and it is a long way back up. Passages come in from the doorways;
// the hall stands taller than they do.
// ------------------------------------------------------------------------------------------
BATHS.well = {
  H: (r) => r.pick([2.8, 3.0, 3.2, 3.4]),
  gen(c, r) {
    const { W, D, base } = c, P = new Plan(c), zd = c.zd;
    const cw = r.pick([3, 3, 4]), tall = r.pick([1.6, 2.4, 3.6, 4.8]);   // passage width; how much higher the halls are
    const sys = hubs(c, r, 3);
    // the passages first (1): from every doorway, and from hall to hall; the halls go over them
    for (const p of c.ports) {
      const m = mouth(c, p), h = sys.find((q) => q.bi === m.bi && q.bj === m.bj) || sys[0];
      P.stroke(bend(m.x + 0.5, m.z + 0.5, h.x + 0.5, h.z + 0.5, r.pick([0, 3, 6]), p.side < 2), cw / 2 + 0.01);
    }
    for (let k = 1; k < sys.length; k++) P.stroke(bend(sys[k - 1].x + 0.5, sys[k - 1].z + 0.5, sys[k].x + 0.5, sys[k].z + 0.5, 4, r() < 0.5), cw / 2 + 0.01);
    // a hall per block (2), its well (3), clear of that block's vestibules
    for (const h of sys) {
      let x0 = h.bi * B + 4, x1 = h.bi * B + B - 4, z0 = h.bj * B + 4, z1 = h.bj * B + B - 4;
      for (const p of c.ports) {
        if (p.side === 0 && h.bi === 0 && p.blk === h.bj) x0 = Math.max(x0, p.end + 4);
        else if (p.side === 1 && h.bi === zd.bw - 1 && p.blk === h.bj) x1 = Math.min(x1, W - p.end - 3);
        else if (p.side === 2 && h.bj === 0 && p.blk === h.bi) z0 = Math.max(z0, p.end + 4);
        else if (p.side === 3 && h.bj === zd.bh - 1 && p.blk === h.bi) z1 = Math.min(z1, D - p.end - 3);
      }
      const S = Math.min(r.int(9, 12), (x1 - x0) >> 1, (z1 - z0) >> 1), dk = r.int(3, 4), w = S - dk;
      h.cx = Math.max(x0 + S, Math.min(x1 - S, h.x)); h.cz = Math.max(z0 + S, Math.min(z1 - S, h.z));
      h.S = S; h.w = w;
      // ledges under the water, each tw cells wide, and the shaft in the middle (at least 4 across)
      h.nT = w >= 8 ? r.int(1, 2) : w >= 6 ? r.int(0, 1) : 0;
      h.tw = h.nT ? Math.min(3, Math.floor((w - 2) / h.nT)) : 0;
      h.L = [r.int(18, 25)];                                    // the first ledge 3.6 to 5 m down
      h.L.push(h.L[0] + r.int(20, 32));                          // the second another 4 to 6.4 m
      h.bottom = Math.max(r.int(60, 150), (h.nT ? h.L[h.nT - 1] : 0) + 15);   // the bottom: 12 to 30 m
      P.rect(h.cx - S, h.cz - S, h.cx + S, h.cz + S, 2);
      P.rect(h.cx - w, h.cz - w, h.cx + w, h.cz + w, 3);
    }
    approach(c, P, cw);
    ensure(c, P, 3, (v) => v === 3);
    // how deep the well is at (x, z): which ledge, or the shaft
    const depth = (h, x, z) => {
      const e = Math.min(x - (h.cx - h.w), h.cx + h.w - 1 - x, z - (h.cz - h.w), h.cz + h.w - 1 - z);
      const k = h.tw ? Math.floor(e / h.tw) : 99;
      return k < h.nT ? h.L[k] : h.bottom;
    };
    const hallOf = (x, z) => sys.find((h) => Math.abs(x + 0.5 - h.cx) <= h.S && Math.abs(z + 0.5 - h.cz) <= h.S);
    build(c, P, (i, v, x, z) => {
      c.F[i] = base; c.C[i] = base + c.H; c.fm[i] = c.pal.floor;
      if (v === 1) return;
      c.C[i] += tall; c.fm[i] = c.pal.floor2;
      if (v === 3) { const h = hallOf(x, z); pool(c, i, h ? depth(h, x, z) : deepN(r)); }
    });
    // light: lamps on the deck, now and then one over the water, a lamp on every ledge (dimmer each
    // time down) and sometimes one at the very bottom; a few in the passages
    for (const h of sys) {
      const m = h.w + (h.S - h.w) / 2;   // the middle of the deck
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (r() < zd.lightP * 0.75) lamp(c, h.cx + sx * m, h.cz + sz * m);
      if (r() < 0.45) c.light(h.cx - 2, h.cz - 2, 4, 4, { well: r.pick([1.2, 1.6]), E: 1.1, dead: r() < 0.35 });
      for (let k = 0; k < h.nT; k++) {
        const side = r.int(0, 3), o = h.w - k * h.tw, a = r.int(-2, 1);   // the outer edge of ledge k, and where along it
        const [x, z] = side === 0 ? [h.cx + a, h.cz - o] : side === 1 ? [h.cx + a, h.cz + o - 2] : side === 2 ? [h.cx - o, h.cz + a] : [h.cx + o - 2, h.cz + a];
        if (h.tw >= 2) c.light(x, z, 2, 2, { floor: true, col: 1, E: 0.9 - 0.3 * k, well: 0, dead: r() < 0.25, flick: r() < 0.15 });
      }
      if (r() < 0.4) c.light(h.cx - 1, h.cz - 1, 2, 2, { floor: true, col: r.pick([1, 1, 2]), E: 0.7, well: 0, stay: true, flick: false });
    }
    for (let k = 0; k < 4 * zd.bw * zd.bh; k++) {
      const x = r.int(4, W - 5), z = r.int(4, D - 5), i = c.i(x, z);
      if (P.m[i] === 1 && !hallOf(x, z) && r() < zd.lightP * 0.6) lamp(c, x, z);
    }
  },
};

// ------------------------------------------------------------------------------------------
// The big rooms (rarer now)
// ------------------------------------------------------------------------------------------
// Circular pools under stepped domes, each with a light well in its crown. Some go down one step
// to a ring, deeper towards the middle; some are plunge pools, sheer-sided and over your head.
BATHS.baths = {
  H: (r) => r.pick([4.4, 5.0, 5.6, 6.4]),
  gen(c, r) {
    const { W, D, base } = c;
    const occ = c.keep.map((k, i) => k | c.bar[i]);
    const wl = base - WL;
    const want = r.int(1, 3) * c.zd.bw * c.zd.bh;
    const maxUp = Math.floor((c.H - 2.6) / STEP + 1e-6);
    let placed = 0;
    for (let tries = 0; tries < 90 && placed < want; tries++) {
      const R = r.int(6, 13);
      if (W < 2 * R + 12 || D < 2 * R + 12) continue;
      const cx = r.int(R + 5, W - R - 5), cz = r.int(R + 5, D - R - 5);
      let free = true;
      for (let z = cz - R - 5; z < cz + R + 5 && free; z++) for (let x = cx - R - 5; x < cx + R + 5; x++) if (occ[x + z * W]) { free = false; break; }
      if (!free) continue;
      for (let z = cz - R - 4; z < cz + R + 4; z++) for (let x = cx - R - 4; x < cx + R + 4; x++) occ[x + z * W] = 1;
      placed++;
      const dais = r() < 0.12, plunge = !dais && r() < 0.45;
      const mag = dais ? Math.min(r.int(3, 8), R - 2, maxUp) : plunge ? deepN(r) : Math.min(r.int(7, 14), R - 2);
      const cap = Math.min(3, Math.floor((R - 1.2) / 2));   // dome steps; flat over the middle
      for (let z = cz - R - 1; z <= cz + R; z++) for (let x = cx - R - 1; x <= cx + R; x++) {
        const dist = Math.hypot(x + 0.5 - cx, z + 0.5 - cz), i = c.i(x, z);
        if (dist < R) {
          const L = plunge ? mag : Math.min(mag, Math.ceil(R - dist));   // one riser per ring: walkable by construction
          c.F[i] = base + (dais ? L : -L) * STEP;
          c.fm[i] = dais ? c.pal.floor2 : c.pal.basin;
          if (!dais && c.F[i] < wl - 0.04) c.wat[i] = wl;
        }
        if (!dais && dist < R + 1) c.C[i] = base + c.H + Math.min(cap, Math.floor((R + 1 - dist) / 2)) * 0.4;
        if (dais && R >= 7 && dist < 1.6) c.setSolid(x, z);   // a round pier in the middle
      }
      if (!dais) {
        if (r() < 0.62) c.light(cx - 2, cz - 2, 4, 4, { well: 1.2, E: 1.25, stay: true });
        else c.light(cx - 1, cz - 1, 2, 2, { floor: true, col: 1, E: 1.5, well: 0, stay: true });
      }
      // a ring of columns around it (spaced so that there is always room to walk between two)
      const rad = R + 2.5, np = Math.min(r.pick([0, 0, 6, 8, 10, 12]), Math.floor((2 * Math.PI * rad) / 6.5));
      const a0 = r() * 6.283;
      for (let k = 0; k < np; k++) {
        const x = Math.round(cx + Math.cos(a0 + (k / np) * 6.283) * rad - 1), z = Math.round(cz + Math.sin(a0 + (k / np) * 6.283) * rad - 1);
        c.fillSolid(x, z, x + 2, z + 2);
      }
    }
    seal(c);   // (the corner between two junctions, sections.js)
    const P = r.pick([8, 10, 12]);
    c.lightGrid(r, P, P, c.zd.lightP * 0.7);
  },
};

// A lattice of deep channels with sheer sides; here and there a causeway crosses one. The rest
// you swim.
BATHS.canals = {
  H: (r) => r.pick([3.6, 4.0, 4.4]),
  gen(c, r) {
    const { W, D } = c;
    const cw = r.pick([3, 4, 4, 5, 6]), P = cw + r.int(5, 11);   // channel width, lattice period
    const mode = r.pick(['x', 'z', 'both', 'both']);
    const span = mode === 'both' ? P - cw : P;                  // length of a channel between two crossings
    const bw = Math.min(3, span - 2), dN = deepN(r), cross = r.range(0.25, 0.65);
    const ox = r.int(0, P - 1), oz = r.int(0, P - 1);
    const dk = distField(W, D, c.keep, true);
    const md = (v) => ((v % P) + P) % P;
    const b0 = (span - bw) >> 1;
    const off = mode === 'both' ? cw : 0;
    const causeway = (a, b, k) => ((c.zd.seed ^ Math.imul(a + 7, 73856093) ^ Math.imul(b + 11, 19349663) ^ k) >>> 0) % 1000 < cross * 1000;
    for (let z = 2; z < D - 1; z++) for (let x = 2; x < W - 1; x++) {
      const i = c.i(x, z);
      if ((dk[i] >= 0 && dk[i] < 3) || c.bar[i]) continue;
      const lx = md(x - ox), lz = md(z - oz);
      const inX = mode !== 'z' && lx < cw, inZ = mode !== 'x' && lz < cw;
      if (!inX && !inZ) continue;
      c.C[i] += 0.6;                                             // the ceiling mirrors the water
      if (inX !== inZ) {
        const t = inX ? lz - off : lx - off, sx = Math.floor((x - ox) / P), sz = Math.floor((z - oz - off) / P);
        if (t >= b0 && t < b0 + bw && causeway(inX ? sx : Math.floor((x - ox - off) / P), inX ? sz : Math.floor((z - oz) / P), inX ? 1 : 2)) { c.fm[i] = c.pal.floor2; continue; }
      }
      pool(c, i, dN);
    }
    fillTraps(c, c.pal.floor);
    seal(c);   // (the corner between two junctions, sections.js)
    // long light wells over the water, lamps under it in the crossings
    const h = cw >> 1;
    for (let z = 3; z < D - 3; z++) for (let x = 3; x < W - 3; x++) {
      const lx = md(x - ox), lz = md(z - oz);
      const inX = mode !== 'z' && lx < cw, inZ = mode !== 'x' && lz < cw;
      if (inX && inZ) { if (lx === h && lz === h && r() < 0.4) c.light(x - 1, z - 1, 2, 2, { floor: true, col: 1, E: 1.3, well: 0, stay: true }); }
      else if (inX && lx === h && md(lz - off) % 8 === 4 && r() < c.zd.lightP) c.panel(x, z, { size: [2, 4] });
      else if (inZ && lz === h && md(lx - off) % 8 === 4 && r() < c.zd.lightP) c.panel(x, z, { size: [4, 2] });
      else if (!inX && !inZ && mode === 'both' && span >= 9 && lx === cw + (span >> 1) && lz === cw + (span >> 1)) {
        if (r() < 0.5 && !c.anyKeep(x - 2, z - 2, x + 3, z + 3)) c.fillSolid(x - 1, z - 1, x + 1, z + 1);   // a pier on the island
      }
    }
    c.lightGrid(r, P, P, c.zd.lightP * 0.4, { size: [2, 2] });
  },
};

// Winding tiled passages: noise carves them, narrow paths tie every doorway to the middle, and
// whatever a body could not reach is filled back in. Where a passage widens, the floor goes down
// into the water a step at a time (the one kind of place on this level where it is all wading).
BATHS.meander = {
  H: (r) => r.pick([3.0, 3.2, 3.6]),
  gen(c, r) {
    const { W, D, base } = c, n = W * D, P = new Plan(c);
    const sd = r.int(0, 1e6), fq = 1 / r.range(6, 9), th = r.range(0.36, 0.46);
    for (let z = 2; z < D - 2; z++) for (let x = 2; x < W - 2; x++) {
      const gx = c.gx0 + x, gz = c.gz0 + z;
      const v = vnoise(sd, gx * fq, gz * fq) * 0.65 + vnoise(sd + 1, gx * fq * 2.2, gz * fq * 2.2) * 0.35;
      if (v < th) P.set(x, z, 1);
    }
    const path = (x0, z0, x1, z1, rad) => {
      const len = Math.hypot(x1 - x0, z1 - z0) || 1, bend = r.range(-0.35, 0.35) * len;
      const px = -(z1 - z0) / len, pz = (x1 - x0) / len, steps = Math.ceil(len * 2);
      for (let s = 0; s <= steps; s++) {
        const t = s / steps, o = Math.sin(t * Math.PI) * bend;
        P.disc(x0 + (x1 - x0) * t + px * o + 0.5, z0 + (z1 - z0) * t + pz * o + 0.5, rad);
      }
    };
    const hs = hubs(c, r, 7);
    for (const h of hs) P.disc(h.x + 0.5, h.z + 0.5, r.range(2.5, 5));
    for (let k = 1; k < hs.length; k++) path(hs[k - 1].x, hs[k - 1].z, hs[k].x, hs[k].z, r.pick([1.6, 1.6, 2.2]));
    for (const p of c.ports) {
      const m = mouth(c, p), h = hs.find((q) => q.bi === m.bi && q.bj === m.bj) || hs[0];
      P.disc(m.x + 0.5, m.z + 0.5, Math.min(5, p.w / 2 + 1));   // an apse behind every doorway
      path(m.x, m.z, h.x, h.z, r.pick([1.6, 1.6, 2.2]));
    }
    // keep what a body can reach from the doorways, and tie in any doorway a pinch has cut off
    ensure(c, P);
    build(c, P, (i) => { c.F[i] = base; c.C[i] = base + c.H; });
    const solid = new Uint8Array(n);
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { const i = x + z * W; if (!c.keep[i] && (x < 1 || z < 1 || c.F[i] > 5000)) solid[i] = 1; }
    const dw = distField(W, D, solid, true), dk = distField(W, D, c.keep, false);
    const maxD = r.pick([0, 1, 2, 2, 3]);
    for (let i = 0; i < n; i++) {
      if (solid[i] || c.keep[i]) continue;
      const L = Math.max(0, Math.min(maxD, dw[i] - 2, dk[i] < 0 ? 99 : dk[i]));   // wading only: one riser a cell
      if (L > 0) pool(c, i, L);
      c.C[i] = base + c.H + Math.min(3, Math.max(0, dw[i] - 2)) * 0.3;
    }
    // light: wells in the crowns of the domes, small lamps in the passages, lamps under water
    const all = (x, z, f) => f(x + z * W) && f(x + 1 + z * W) && f(x + (z + 1) * W) && f(x + 1 + (z + 1) * W);
    for (let z = 3; z < D - 3; z += 4) for (let x = 3; x < W - 3; x += 4) {
      if (c.anyKeep(x, z, x + 2, z + 2) || !all(x, z, (i) => !solid[i])) continue;
      if (all(x, z, (i) => dw[i] >= 5)) {
        if (maxD >= 2 && r() < 0.22) c.light(x, z, 2, 2, { floor: true, col: 1, E: 1.4, well: 0, stay: true });
        else if (r() < c.zd.lightP) c.light(x, z, 2, 2, { well: 0.8 });
      } else if (all(x, z, (i) => dw[i] <= 2) && r() < c.zd.lightP * 0.7) c.light(x, z, 2, 2, { well: 0 });
    }
  },
};

// A dark hall of deep water and columns. Raised causeways tie the doorways together; their
// banks go down into the water a step or two, then drop away.
BATHS.cistern = {
  H: (r) => r.pick([5.6, 6.4, 7.2]),
  gen(c, r) {
    const { W, D, base } = c;
    const dN = deepN(r), wl = base - WL;
    const walk = new Uint8Array(c.keep);
    const rect = (x0, z0, x1, z1) => {
      for (let z = Math.max(1, z0); z < Math.min(D, z1); z++) for (let x = Math.max(1, x0); x < Math.min(W, x1); x++) walk[x + z * W] = 1;
    };
    const way = (x0, z0, x1, z1) => {   // an L of walkway, three cells wide
      const xa = Math.min(x0, x1), xb = Math.max(x0, x1), za = Math.min(z0, z1), zb = Math.max(z0, z1);
      if (r() < 0.5) { rect(xa - 1, z0 - 1, xb + 2, z0 + 2); rect(x1 - 1, za - 1, x1 + 2, zb + 2); }
      else { rect(x0 - 1, za - 1, x0 + 2, zb + 2); rect(xa - 1, z1 - 1, xb + 2, z1 + 2); }
    };
    const hs = hubs(c, r, 8);
    for (const h of hs) { const s = r.int(3, 5); rect(h.x - s, h.z - s, h.x + s, h.z + s); }
    for (let k = 1; k < hs.length; k++) way(hs[k - 1].x, hs[k - 1].z, hs[k].x, hs[k].z);
    for (const p of c.ports) {
      const m = mouth(c, p), h = hs.find((q) => q.bi === m.bi && q.bj === m.bj) || hs[0];
      way(m.x, m.z, h.x, h.z);
    }
    const dk = distField(W, D, walk, false);
    for (let z = 1; z < D; z++) for (let x = 1; x < W; x++) {
      const i = x + z * W;
      if (walk[i]) { c.fm[i] = c.pal.floor2; continue; }
      if (c.bar[i]) continue;
      const L = dk[i] <= 2 ? dk[i] : dN;
      c.F[i] = base - L * STEP; c.fm[i] = c.pal.basin;
      if (c.F[i] < wl - 0.04) c.wat[i] = wl;
    }
    // columns stand in the water, clear of the banks
    const P = r.pick([8, 10, 12]), fat = r() < 0.5, s = fat ? 4 : 2;
    const ox = r.int(3, 2 + P), oz = r.int(3, 2 + P);
    for (let z = oz; z < D - s - 2; z += P) for (let x = ox; x < W - s - 2; x += P) {
      let clear = true;
      for (let b = -1; b <= s && clear; b++) for (let a = -1; a <= s; a++) if (dk[x + a + (z + b) * W] < 5) { clear = false; break; }
      if (!clear) continue;
      for (let b = 0; b < s; b++) for (let a = 0; a < s; a++) if (!fat || !((a === 0 || a === 3) && (b === 0 || b === 3))) c.setSolid(x + a, z + b);
    }
    seal(c);
    for (const h of hs) if (r() < 0.75) c.light(h.x - 2, h.z - 2, 4, 4, { well: 1.6, E: 1.5, stay: true, flick: false });
    const big = c.zd.bw * c.zd.bh;
    for (let k = r.int(2, 4) * big; k > 0; k--) {
      const x = r.int(5, W - 7), z = r.int(5, D - 7);
      if (dk[x + z * W] > 3 && dk[x + 1 + (z + 1) * W] > 3) c.light(x, z, 2, 2, { floor: true, col: 1, E: 1.3, well: 0, stay: true });
    }
    for (let k = 0; k < 5 * big; k++) c.panel(r.int(6, W - 6), r.int(6, D - 6), { dead: r() < 0.75, flick: r() < 0.2, E: 1.2, well: 0, size: [2, 2] });
  },
};

// ------------------------------------------------------------------------------------------
// Arrival and exit
// ------------------------------------------------------------------------------------------
// Level 1 arrival: you fall down the dark shaft into a deep pool, and swim to its steps.
BATHS.startpool = {
  H: () => 4.6,
  gen(c) {
    const { base } = c;
    const x0 = 19, z0 = 20, w = 24, d = 20, dN = 80;   // 16 m below the deck, under the shaft
    for (let z = z0; z < z0 + d; z++) for (let x = x0; x < x0 + w; x++) pool(c, c.i(x, z), dN);
    // two flights of steps into it, each going down until the water is over your head
    for (let k = 1; k <= SHELF; k++) for (let t = 0; t < 6; t++) c.F[c.i(x0 + k - 1, z0 + 7 + t)] = base - k * STEP;
    for (let k = 1; k <= SHELF; k++) for (let t = 0; t < 5; t++) c.F[c.i(x0 + 12 + t, z0 + d - k)] = base - k * STEP;
    addWater(c, base - WL);
    const sx = x0 + (w >> 1) - 2, sz = z0 + (d >> 1) - 2;
    for (let z = sz; z < sz + 4; z++) for (let x = sx; x < sx + 4; x++) { const i = c.i(x, z); c.C[i] = base + 60; c.wm[i] = LAYER.DARK; c.cm[i] = LAYER.DARK; }
    for (const [x, z] of [[8, 8], [40, 8], [8, 40], [40, 40], [24, 8], [8, 26], [42, 28], [26, 44]])
      c.light(x - 2, z - 2, 4, 4, { stay: true, well: 1.2, E: 1.25 });
    for (const [x, z] of [[14, 14], [36, 14], [14, 40], [36, 42]]) if (!c.anyKeep(x - 1, z - 1, x + 3, z + 3)) c.fillSolid(x, z, x + 2, z + 2);
  },
};

// Level 1 exit: a hall gone dark round a deep square pool, and at the bottom of the pool, white.
// The whole floor of it is light, the light wells up through the water, lights the surface and the
// ceiling over it, and is the one bright thing in the place (the chord comes up out of it too).
// Looking down it is a tiled shaft that goes on into nothing but white (the shaders make the bottom
// of it pure light: materials.js `uGlow`), and going down, the water itself turns white around you.
// Sink towards the light and the picture fades to white (World.exitProgress).
export const EXIT_DEPTH = 100, EXIT_HALF = 5;   // risers (20 m); half the pool's width, in cells
BATHS.descent = {
  H: () => 5.0,
  gen(c, r) {
    const { W, D, base } = c;
    const { px, pz } = c.world.exitSpot(c.zd.bx, c.zd.bz);
    // the pool: sheer, straight-sided (you climb out across any of its edges), white tile
    for (let z = pz - EXIT_HALF; z < pz + EXIT_HALF; z++) for (let x = px - EXIT_HALF; x < px + EXIT_HALF; x++) {
      const i = c.i(x, z);
      pool(c, i, EXIT_DEPTH); c.fm[i] = WHITE; c.wm[i] = WHITE;
    }
    // the light at the bottom: all of it, one sheet; and the light it sends up, a little under the surface
    c.light(px - EXIT_HALF, pz - EXIT_HALF, 2 * EXIT_HALF, 2 * EXIT_HALF, { floor: true, col: 3, E: 3, well: 0, stay: true, flick: false, emi: 6 });
    for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]])
      c.light(px + dx, pz + dz, 1, 1, { ghost: true, y: base - 2.5, col: 3, E: 0.4 });
    // a lip of dark tile round it, and a hall where nothing much works any more
    for (let z = pz - EXIT_HALF - 1; z < pz + EXIT_HALF + 1; z++) for (let x = px - EXIT_HALF - 1; x < px + EXIT_HALF + 1; x++) {
      const i = c.i(x, z);
      if (c.wat[i] < c.F[i]) c.fm[i] = DARK;
    }
    for (let k = 0; k < 6; k++) c.panel(r.int(6, W - 6), r.int(6, D - 6), { dead: r() < 0.8, flick: r() < 0.5, E: 0.5, well: 0, size: [2, 2] });
    for (const [x, z] of [[10, 10], [38, 10], [10, 38], [38, 38]]) if (r() < 0.6 && !c.anyKeep(x - 2, z - 2, x + 4, z + 4)) c.fillSolid(x, z, x + 2, z + 2);
  },
};
