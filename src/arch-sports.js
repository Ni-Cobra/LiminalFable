// Level 3 — the sports centre. It is built upwards. Neighbouring zones stand at very different
// heights (`sportsBase`), so the way from one to the next is often up a climbing wall
// (worldgen.js `climbPortal`), and inside a zone there are floors over floors:
//   climbing  irregular blocks, pits, tunnels, caves and lofts in one tall hall (see below)
//   stadium   a playing field under a ceiling, and lines painted all over it that mean nothing
//   weights   ranks of machines, all facing the same way, and a mezzanine
//   lockers   changing rooms and showers
//   service   corridors on three levels that cross over and under each other, joined by shafts
//   final     the biggest stadium there is, dark, and in the middle of the grass a house (arch-estate.js)
//             with every light on: the way out
//
// `climbing` and `service` work on a grid of 1 m (two cells), so that anything they leave open is wide
// enough for a body and any wall they make is wide enough to climb.
import { piece } from './setpieces.js';
import { litHouse, litPlan } from './arch-estate.js';
import { hash, frand, vnoise } from './rng.js';
import { B, STEP, RG, SOLID, LAYER, STEP_UP, SIDES, distField, walkable } from './genlib.js';

export const SPORTS = {};

// textures.js: the level's own layers
export const RUBBER = 0, TURF = 1, BOARDS = 2, SAND = 3, PANEL = 4, BLOCK = 6, TRACK = 7, CLAP = 11, MAT = 12, PLY = 13, TILE = 14;
export const ROOF = 16, DECK = 17, VINYL = 18, PANEL2 = 19, CARPET = 20, PAPER = 21, CONCRETE = 22, COURT = 23;
const WHITE = LAYER.PLASTER;

const q2 = (v) => Math.round(v / STEP) * STEP;
const HEAD = 1.9;   // clear height that counts as a way through

// ------------------------------------------------------------------------------------------
// The lie of the land: storeys of 1.8 m under a slow noise, and a step or two either way. Next door
// is as likely as not to be a climb away (CLIMB_OVER, genlib.js).
// ------------------------------------------------------------------------------------------
export function sportsBase(world, bx, bz, bw, bh) {
  const n = vnoise(world.seed + 11, (bx + bw / 2) / 1.7, (bz + bh / 2) / 1.7), j = frand(world.seed, bx, bz, 61);
  return q2(Math.round((n - 0.5) * 7) * 1.8 + (j < 0.5 ? 0 : j < 0.7 ? 0.4 : j < 0.88 ? -0.4 : 0.8)) + 0;
}
// the way out is the corner block of a zone of 2x2 (LEVELS[3].exitSize)
export function sportsExit(world, rx, rz) {
  const h = hash(world.seed, rx, rz, 101);
  return [rx * RG + 2 * (h & 1), rz * RG + 2 * ((h >>> 8) & 1)];
}

// raise the floor at height y of cell (x, z), whichever space of it that is, by h
function raise(c, x, z, y, h) {
  const i = c.i(x, z);
  for (const s of [c, ...c.decks]) if (Math.abs(s.F[i] - y) < 0.01) { s.F[i] = y + h; return; }
}

// ------------------------------------------------------------------------------------------
// Equipment: name -> cells across, cells deep, height
// ------------------------------------------------------------------------------------------
const KIT = {
  bench: [3, 1, 0.45], lockers: [6, 1, 1.9], press: [4, 3, 1.1], squat: [3, 3, 2.3], treadmill: [2, 4, 1.3], bike: [1, 2, 1.15],
  cable: [3, 2, 2.2], legpress: [3, 4, 1.4], dumbbells: [5, 1, 1.0], pulldown: [3, 3, 2.1], hurdle: [2, 1, 0.8], box: [2, 2, 0.75],
  cart: [3, 2, 1.0], vault: [3, 2, 1.15], mats: [4, 3, 0.6], scoreboard: [6, 1, 2.0], beam: [8, 1, 0.95],
};
// Stand a piece on level ground at height y, its front towards side `s`, if two clear cells are left
// all round it (its back may be against a wall: `wall`). (x, z): its corner. Returns whether it did.
function stand(c, r, name, x, z, s, y, wall = false, scale = 0) {
  const [across, deep, h] = KIT[name], n = scale || across;
  const w = s < 2 ? deep : n, d = s < 2 ? n : deep, back = s ^ 1;
  const level = (u, v, roof) => {
    if (u < 1 || v < 1 || u >= c.W || v >= c.D) return -1;
    const i = c.i(u, v);
    if (c.keep[i]) return -1;
    for (const q of [c, ...c.decks]) if (Math.abs(q.F[i] - y) < 0.01) return q.C[i] - y >= roof && !q.emi[i] && !(q.hold && q.hold[i]) ? 1 : -1;
    return 0;
  };
  for (let v = z - 2; v < z + d + 2; v++) for (let u = x - 2; u < x + w + 2; u++) {
    const inside = u >= x && v >= z && u < x + w && v < z + d;
    const behind = back === 0 ? u < x : back === 1 ? u >= x + w : back === 2 ? v < z : v >= z + d;
    if (behind && wall) {
      // (the row right behind it must be wall, from well before it to well past it)
      const off = back === 0 ? x - u : back === 1 ? u - x - w + 1 : back === 2 ? z - v : v - z - d + 1;
      if (off === 1 && !c.sol(u, v) && level(u, v, 0) !== 0) return false;
      continue;
    }
    if (level(u, v, inside ? h + 0.3 : 2.1) !== 1) return false;
  }
  const i = c.i(x, z), sp = [c, ...c.decks].find((q) => Math.abs(q.F[i] - y) < 0.01);
  piece(c, name, [x, z], [x + w - 1, z + d - 1], [SIDES[s][0], SIDES[s][1]], y, h, sp.fm[i]);
  for (let v = z; v < z + d; v++) for (let u = x; u < x + w; u++) raise(c, u, v, y, h);
  return true;
}
// strew pieces about the floor at height y of a rectangle
function strew(c, r, names, count, y, x0 = 3, z0 = 3, x1 = c.W - 3, z1 = c.D - 3) {
  for (let k = 0, tries = 0; k < count && tries < count * 14; tries++)
    if (stand(c, r, r.pick(names), r.int(x0, x1), r.int(z0, z1), r.int(0, 3), y)) k++;
}

// ------------------------------------------------------------------------------------------
// Lines painted on the floor. Whoever laid out the pitch had the machine and none of the rules.
// Each is a chain of short straight strokes, in cells; the mesher leaves out any that is not on
// level ground (details.js).
// ------------------------------------------------------------------------------------------
const PAINT = [0xe8e6dc, 0xe8e6dc, 0xe8e6dc, 0xd8b838, 0xb8402f, 0x3c6fae, 0x2e2e2e];
function stroke(c, x0, z0, x1, z1, w, colour, lift = 0) {
  const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 3));
  for (let k = 0; k < n; k++) {
    const a = k / n, b = (k + 1) / n;
    c.marks.push({ x0: c.gx0 + x0 + (x1 - x0) * a, z0: c.gz0 + z0 + (z1 - z0) * a, x1: c.gx0 + x0 + (x1 - x0) * b, z1: c.gz0 + z0 + (z1 - z0) * b, w, colour, lift });
  }
}
function arc(c, x, z, R, a0, a1, w, colour, lift) {
  const n = Math.max(3, Math.ceil(Math.abs(a1 - a0) * Math.max(3, R) / 2.2));
  for (let k = 0; k < n; k++) {
    const a = a0 + (a1 - a0) * k / n, b = a0 + (a1 - a0) * (k + 1) / n;
    stroke(c, x + R * Math.cos(a), z + R * Math.sin(a), x + R * Math.cos(b), z + R * Math.sin(b), w, colour, lift);
  }
}
function scribble(c, r, count, x0 = 2, z0 = 2, x1 = c.W - 2, z1 = c.D - 2) {
  const skew = r() < 0.35 ? r.range(-0.5, 0.5) : 0;   // some pitches were not laid out square to anything
  for (let k = 0; k < count; k++) {
    const colour = r.pick(PAINT), w = r.pick([0.05, 0.075, 0.075, 0.1, 0.12]), lift = k % 5;
    const x = r.range(x0, x1), z = r.range(z0, z1), turn = skew + (r() < 0.8 ? r.int(0, 3) * Math.PI / 2 : r.range(0, Math.PI * 2));
    const at = (u, v) => [x + u * Math.cos(turn) - v * Math.sin(turn), z + u * Math.sin(turn) + v * Math.cos(turn)];
    const line = (a, b, d, e, wide = w) => stroke(c, ...at(a, b), ...at(d, e), wide, colour, lift);
    switch (r.pick(['line', 'line', 'line', 'box', 'box', 'circle', 'arc', 'lanes', 'dash', 'key', 'cross', 'ladder', 'wander'])) {
      case 'line': { const L = r.range(8, 60); line(-L / 2, 0, L / 2, 0); break; }
      case 'box': { const a = r.range(4, 26), b = r.range(3, 16); line(-a, -b, a, -b); line(a, -b, a, b); line(a, b, -a, b); if (r() < 0.8) line(-a, b, -a, -b); break; }
      case 'circle': { const R = r.range(1.2, 11); arc(c, x, z, R, 0, Math.PI * 2, w, colour, lift); if (r() < 0.5) line(-R - 2, 0, R + 2, 0); if (r() < 0.4) arc(c, x, z, 0.35, 0, Math.PI * 2, 0.14, colour, lift); break; }
      case 'arc': arc(c, x, z, r.range(3, 24), turn, turn + r.range(0.6, 3.4), w, colour, lift); break;
      case 'lanes': { const n = r.int(3, 8), L = r.range(14, 50), p = r.range(1.8, 2.6); for (let j = 0; j <= n; j++) line(-L / 2, j * p, L / 2, j * p); if (r() < 0.6) line(-L / 2 + 2, 0, -L / 2 + 2, n * p); break; }
      case 'dash': { const L = r.range(14, 44); for (let u = -L / 2; u < L / 2; u += 3) line(u, 0, u + 1.7, 0); break; }
      case 'key': { const a = r.range(3, 5), b = r.range(8, 12); line(-a, 0, -a, b); line(a, 0, a, b); line(-a, b, a, b); arc(c, ...at(0, b), a, turn, turn + Math.PI, w, colour, lift); break; }
      case 'cross': { const L = r.range(1, 5); line(-L, -L, L, L); line(-L, L, L, -L); break; }
      case 'ladder': { const n = r.int(5, 14); for (let j = 0; j < n; j++) line(0, j * 1.2, 2.4, j * 1.2); line(0, 0, 0, (n - 1) * 1.2); line(2.4, 0, 2.4, (n - 1) * 1.2); break; }
      default: {   // a line that lost its way
        let a = 0, b = 0, t = 0;
        for (let j = r.int(4, 11); j > 0; j--) { const L = r.range(2, 8), e = a + L * Math.cos(t), f = b + L * Math.sin(t); line(a, b, e, f); a = e; b = f; t += r.range(-1.1, 1.1); }
      }
    }
  }
}

// ------------------------------------------------------------------------------------------
// The climbing gym. Rectangles (some with a corner cut off) dropped on top of one another leave the
// plan in irregular pieces; each piece gets a height of its own, from pits to blocks near the
// ceiling. A random tree over them says which must be joined: where two are more than a step
// apart, the wall between them has holds on it. Then pieces are hollowed out: a tunnel under one, a
// loft over another, a low roof, each only if every join the tree needs still holds and the new
// space has a way in, which then has to hold as well. So all of it can be got to, and out of.
// ------------------------------------------------------------------------------------------
// can a body get between space [fa, ca] of a and space [fb, cb] of b, which are side by side?
// 0 no, 1 on foot, 2 climbing up from a to b, 3 climbing up from b to a
function joint(a, ka, b, kb) {
  const [fa, ca] = a.spaces[ka], [fb, cb] = b.spaces[kb];
  if (Math.min(ca, cb) - Math.max(fa, fb) < HEAD) return 0;
  if (Math.abs(fa - fb) <= STEP_UP + 1e-6) return 1;
  const up = fa < fb, U = up ? b : a, ku = up ? kb : ka, low = up ? fa : fb;
  if (ku && U.spaces[ku - 1][1] > low + 1e-3) return 0;   // the wall opens on the way up
  return up ? 2 : 3;
}
const spaceOn = (g, f) => g.spaces.findIndex((s) => Math.abs(s[0] - f) < 0.01);

SPORTS.climbing = {
  H: (r, lv, size) => (size === 4 ? r.pick([8.4, 10, 11.6]) : r.pick([6.2, 7.4, 8.6, 10])),
  gen(c, r) {
    const { W, D, base, H } = c, M = W >> 1, N = D >> 1, top = base + H;
    // ---- the pieces, on the 1 m grid. (The first row and column of a zone are half wall: they go with
    // the ones next to them, and nothing depends on getting through there.)
    const id = new Int32Array(M * N), size = r.int(5, 11), n = Math.round((M * N) / (size * size * 0.42));
    for (let k = 1; k <= n; k++) {
      const w = r.int(2, size), d = r.int(2, size), x0 = r.int(-1, M - 2), z0 = r.int(-1, N - 2), cut = r() < 0.34 ? r.int(0, 3) : -1, lip = r.int(2, Math.max(2, Math.min(w, d)));
      for (let z = Math.max(0, z0); z < Math.min(N, z0 + d); z++) for (let x = Math.max(0, x0); x < Math.min(M, x0 + w); x++) {
        const a = cut & 1 ? x0 + w - 1 - x : x - x0, b = cut & 2 ? z0 + d - 1 - z : z - z0;
        if (cut >= 0 && a + b < lip) continue;
        id[x + z * M] = k;
      }
    }
    for (let z = 0; z < N; z++) for (let x = 0; x < M; x++)
      for (let q = 0; q < 4; q++) if (c.keep[c.i(2 * x + (q & 1), 2 * z + (q >> 1))]) id[x + z * M] = -1;
    const of = new Int32Array(M * N).fill(-1), P = [];
    for (let z = 1; z < N; z++) for (let x = 1; x < M; x++) {
      if (of[x + z * M] >= 0) continue;
      const k = P.length, want = id[x + z * M], cells = [x + z * M];
      of[x + z * M] = k;
      for (let h = 0; h < cells.length; h++) {
        const u = cells[h] % M, v = (cells[h] / M) | 0;
        for (const [dx, dz] of SIDES) {
          const a = u + dx, b = v + dz, j = a + b * M;
          if (a < 1 || b < 1 || a >= M || b >= N || of[j] >= 0 || id[j] !== want) continue;
          of[j] = k; cells.push(j);
        }
      }
      P.push({ k, cells, keep: want === -1, spaces: null, need: [] });
    }
    // crumbs go to whichever neighbour they have most to do with
    for (const p of P) if (!p.keep && p.cells.length < 3) {
      const near = new Map();
      for (const j of p.cells) for (const [dx, dz] of SIDES) {
        const a = (j % M) + dx, b = ((j / M) | 0) + dz, k = a < 1 || b < 1 || a >= M || b >= N ? p.k : of[a + b * M];
        if (k !== p.k && !P[k].keep) near.set(k, (near.get(k) || 0) + 1);
      }
      let best = -1;
      for (const [k, v] of near) if (best < 0 || v > near.get(best)) best = k;
      if (best < 0) continue;
      for (const j of p.cells) { of[j] = best; P[best].cells.push(j); }
      p.cells = [];
    }
    for (let z = 0; z < N; z++) of[z * M] = of[1 + z * M];
    for (let x = 0; x < M; x++) of[x] = of[x + M];
    of[0] = of[1 + M];
    // ---- heights
    const rise = H - 3, pits = r() < 0.4 ? 0.16 : 0.04, steep = r.range(0.15, 0.45);
    for (const p of P) {
      let h = 0;
      if (!p.keep) {
        const x = r();
        if (x < pits) h = -r.range(1.2, 4);
        else if (x < 0.2) h = 0;
        else if (x < 0.32) h = 0.4;
        else if (x < 0.46) h = r.range(1, 2.2);
        else if (x < 1 - steep) h = r.range(2.2, Math.min(4.6, rise));
        else h = r.range(3, rise);
      }
      p.h = base + q2(h); p.spaces = [[p.h, top]];
    }
    // ---- who is next to whom: every metre of border, seen from the first of the two
    const edges = new Map();
    for (let z = 1; z < N; z++) for (let x = 1; x < M; x++) for (const s of [1, 3]) {
      const u = x + SIDES[s][0], v = z + SIDES[s][1];
      if (u >= M || v >= N) continue;
      const a = of[x + z * M], b = of[u + v * M];
      if (a === b) continue;
      const key = Math.min(a, b) * 4096 + Math.max(a, b);
      let e = edges.get(key);
      if (!e) edges.set(key, (e = { a: P[Math.min(a, b)], b: P[Math.max(a, b)], at: [] }));
      e.at.push(a < b ? [x, z, s] : [u, v, s ^ 1]);
    }
    const E = [...edges.values()], touch = P.map(() => []);
    for (const e of E) { touch[e.a.k].push(e); touch[e.b.k].push(e); }
    // ---- the tree (every pair can be joined while each piece is a single space up to the ceiling)
    const uf = P.map((_, k) => k), find = (a) => { while (uf[a] !== a) a = uf[a] = uf[uf[a]]; return a; };
    const link = (e, fa, fb) => { const l = { e, fa, fb }; e.a.need.push(l); e.b.need.push(l); };
    for (const e of E) e.cost = Math.abs(e.a.h - e.b.h) * 0.6 + r() * 5;
    for (const e of [...E].sort((p, q) => p.cost - q.cost)) {
      const a = find(e.a.k), b = find(e.b.k);
      if (a !== b) { uf[a] = b; link(e, e.a.h, e.b.h); }
    }
    // ---- hollow them out
    const holds = (p) => p.need.every(({ e, fa, fb }) => { const ka = spaceOn(e.a, fa), kb = spaceOn(e.b, fb); return ka >= 0 && kb >= 0 && joint(e.a, ka, e.b, kb); });
    // give p these spaces if all it is needed for still works, and the one with its floor at `f` can be got into
    const reshape = (p, spaces, f) => {
      const was = p.spaces;
      p.spaces = spaces;
      if (holds(p)) {
        if (f === undefined) return true;
        const ways = [];
        for (const e of touch[p.k]) {
          const o = e.a === p ? e.b : e.a, kp = spaceOn(p, f);
          o.spaces.forEach((s, ko) => { if (e.a === p ? joint(p, kp, o, ko) : joint(o, ko, p, kp)) ways.push([e, s[0]]); });
        }
        if (ways.length) {
          const [e, g] = r.pick(ways);
          if (e.a === p) link(e, f, g); else link(e, g, f);
          return true;
        }
      }
      p.spaces = was;
      return false;
    };
    const most = c.cfg.layers;
    for (let round = 0; round < 3; round++) for (const p of r.shuffle([...P])) {
      if (p.keep || !p.cells.length || p.spaces.length >= most) continue;
      const s = p.spaces, x = r();
      if (x < 0.62) {   // a tunnel under it, at the level of somewhere next door
        const low = s[0][0], o = r.pick(touch[p.k]), q = o.a === p ? o.b : o.a;
        const g = q2(r.pick(q.spaces)[0] + r.pick([0, 0, 0, 0.4, -0.4, 1.2]));
        if (low - 0.5 - g < 2.2) continue;
        reshape(p, [[g, Math.min(low - 0.5, g + r.pick([2.2, 2.4, 2.8, 3.6]))], ...s], g);
      } else if (x < 0.88) {   // a loft over it
        const [f, C] = s[s.length - 1];
        if (C - f < 5.4) continue;
        const e = q2(r.range(2.4, C - f - 2.9)), g = q2(f + e + 0.5);
        reshape(p, [...s.slice(0, -1), [f, f + e], [g, C]], g);
      } else {   // a low roof
        const [f, C] = s[s.length - 1];
        if (C < top || C - f < 3.2) continue;
        reshape(p, [...s.slice(0, -1), [f, q2(f + r.range(2.4, Math.min(4.4, C - f)))]]);
      }
    }
    // ---- write it down
    const { pal } = c, panels = r() < 0.5 ? [pal.climb, PLY] : [pal.climb, PLY, r.pick([PANEL, PANEL2]), WHITE], ground = r.pick([MAT, MAT, pal.floor]);
    for (let z = 0; z < N; z++) for (let x = 0; x < M; x++) {
      const p = P[of[x + z * M]];
      if (p.keep) continue;
      const wall = panels[Math.floor(vnoise(c.zd.seed + 5, x / 4.3, z / 4.3) * 0.999 * panels.length)];
      const list = p.spaces.map(([f, C], k) => {
        const inside = C < top - 0.01, high = f > base + 1.3;
        return [f, C, { f: inside && high ? PLY : high ? (p.k % 3 ? pal.floor2 : PLY) : f < base - 0.5 ? MAT : ground, w: inside && p.k % 4 === 0 ? BLOCK : wall, c: inside ? (p.k % 2 ? PLY : CONCRETE) : pal.ceil }];
      });
      for (let q = 0; q < 4; q++) c.column(2 * x + (q & 1), 2 * z + (q >> 1), list);
    }
    // ---- the holds: on every wall that has to be climbed, on some that could be, and on some that go nowhere
    const cover = (x, z, s, k) => {   // side s of the metre (x, z)
      for (let q = 0; q < 2; q++) c.setHold(2 * x + (s < 2 ? s : q), 2 * z + (s < 2 ? q : s - 2), k, s);
    };
    const wall = (e, ka, kb, how) => { for (const [x, z, s] of e.at) if (how === 2) cover(x, z, s, ka); else cover(x + SIDES[s][0], z + SIDES[s][1], s ^ 1, kb); };
    const must = new Set();
    for (const p of P) for (const { e, fa, fb } of p.need) {
      const ka = spaceOn(e.a, fa), kb = spaceOn(e.b, fb), how = joint(e.a, ka, e.b, kb);
      if (how > 1) { wall(e, ka, kb, how); must.add(e); }
    }
    const spare = r.range(0.25, 0.7);
    for (const e of E) e.a.spaces.forEach((_, ka) => e.b.spaces.forEach((__, kb) => { const how = joint(e.a, ka, e.b, kb); if (how > 1 && r() < spare) wall(e, ka, kb, how); }));
    // (the hall's own walls, in stretches)
    for (let t = 1; t < Math.max(M, N); t++) for (let s = 0; s < 4; s++) {
      if (t >= (s < 2 ? N : M) || vnoise(c.zd.seed + 40 + s, t / 5, 0) < 0.52) continue;
      if (c.ports.some((p) => p.side === s && 2 * t + 2 > p.a - 1 && 2 * t < p.a + p.w + 1)) continue;
      const x = s === 0 ? 0 : s === 1 ? M - 1 : t, z = s === 2 ? 0 : s === 3 ? N - 1 : t, p = P[of[x + z * M]];
      if (p.keep) continue;
      for (let q = 0; q < 2; q++) {
        const cx = s < 2 ? (s ? W - 1 : 1) : 2 * x + q, cz = s < 2 ? 2 * z + q : (s === 3 ? D - 1 : 1);
        c.setHold(cx, cz, p.spaces.length - 1, s);
      }
    }
    // ---- light: a grid under the roof, and something in every tunnel
    const px = r.int(4, 6), ox = r.int(1, px), oz = r.int(1, px);
    for (let z = oz; z < N - 1; z += px) for (let x = ox; x < M - 1; x += px) {
      const p = P[of[x + z * M]];
      if (r() < 0.86) c.light(2 * x, 2 * z, 2, 2, { up: p.spaces.length - 1 });
    }
    for (const p of P) p.spaces.forEach(([f, C], k) => {
      if (C > top - 0.01 && !p.keep) return;
      if (p.keep) return;
      const lit = [];
      for (const j of r.shuffle([...p.cells])) {
        const x = j % M, z = (j / M) | 0;
        if (lit.length > p.cells.length / 12 || lit.some(([a, b]) => Math.hypot(a - x, b - z) < 4)) continue;
        lit.push([x, z]);
        c.light(2 * x, 2 * z, 2, 2, { up: k, E: 0.6 });
      }
    });
    // ---- a few things left lying about on the ground
    strew(c, r, ['bench', 'box', 'mats', 'bench'], 2 * c.zd.bw * c.zd.bh, base);
  },
};

// ------------------------------------------------------------------------------------------
// A stadium: a field, whatever it is made of, and ground that may be a bowl of terraces, dunes, or
// flat with stands put down anywhere
// ------------------------------------------------------------------------------------------
const FIELD = [TURF, TURF, TURF, TURF, SAND, SAND, BOARDS, COURT, COURT, TRACK];
// patches of another surface, laid on the same level
function patches(c, r, count, keep) {
  for (let k = 0; k < count; k++) {
    const m = r.pick([...FIELD, RUBBER, MAT]), x0 = r.int(0, c.W - 8), z0 = r.int(0, c.D - 8), w = r.int(8, 34), d = r.int(6, 26), round = r() < 0.35;
    for (let z = Math.max(1, z0); z < Math.min(c.D, z0 + d); z++) for (let x = Math.max(1, x0); x < Math.min(c.W, x0 + w); x++) {
      if (round && ((x - x0 - w / 2) / w) ** 2 + ((z - z0 - d / 2) / d) ** 2 > 0.25) continue;
      const i = c.i(x, z);
      if (c.F[i] < 5000 && c.fm[i] === keep) c.fm[i] = m;
    }
  }
}
// a stand of terraced benches: `rows` of them, rising 0.4 at a time towards side s
function bleacher(c, r, rows) {
  const s = r.int(0, 3), len = 2 * r.int(4, 13), deep = rows * 2;
  const w = s < 2 ? deep : len, d = s < 2 ? len : deep, x0 = 2 * r.int(2, (c.W - w >> 1) - 2), z0 = 2 * r.int(2, (c.D - d >> 1) - 2);
  if (x0 < 4 || z0 < 4 || x0 + w > c.W - 4 || z0 + d > c.D - 4 || c.anyKeep(x0 - 3, z0 - 3, x0 + w + 3, z0 + d + 3)) return;
  for (let z = z0 - 2; z < z0 + d + 2; z++) for (let x = x0 - 2; x < x0 + w + 2; x++) if (Math.abs(c.F[c.i(x, z)] - c.base) > 0.01) return;
  for (let z = z0; z < z0 + d; z++) for (let x = x0; x < x0 + w; x++) {
    const t = s === 0 ? x0 + w - 1 - x : s === 1 ? x - x0 : s === 2 ? z0 + d - 1 - z : z - z0, i = c.i(x, z);
    c.F[i] = c.base + 0.4 * ((t >> 1) + 1); c.fm[i] = (t >> 1) % 2 ? CONCRETE : c.pal.floor2; c.wm[i] = CONCRETE;
  }
  // (from the field behind it, its back is a wall like any other)
}
function floodlights(c, r, pitch, p, o) {
  const x0 = r.int(3, 2 + pitch), z0 = r.int(3, 2 + pitch);
  for (let z = z0; z < c.D - 3; z += pitch) for (let x = x0; x < c.W - 3; x += pitch) if (r() < p) c.panel(x, z, { size: r() < 0.5 ? [2, 4] : [4, 2], ...o });
}
SPORTS.stadium = {
  H: (r, lv, size) => (size === 4 ? r.pick([8.6, 10, 12.2]) : size === 2 ? r.pick([6, 7.2, 8.6]) : r.pick([4.6, 5.6])),
  gen(c, r) {
    const { W, D, base } = c, main = r.pick(FIELD), kind = r.weighted([['flat', 38], ['bowl', 27], ['dunes', main === BOARDS || main === COURT ? 0 : 24], ['trenches', 11]]);
    c.fm.fill(main); c.wm.fill(r() < 0.5 ? BLOCK : c.pal.wall2);
    if (kind === 'bowl') {
      c.ring(r.int(3, 5));
      const dist = distField(W, D, c.keep, true), rows = r.int(3, W * D > 5000 ? 10 : 5), tread = r.pick([2, 2, 3]);
      for (let i = 0; i < W * D; i++) if (!c.keep[i]) {
        const n = Math.min(rows, Math.floor((dist[i] - 1) / tread) + 1);
        c.F[i] = base - 0.4 * n; if (n < rows) { c.fm[i] = CONCRETE; c.wm[i] = CONCRETE; }
      }
    } else if (kind === 'dunes') {
      const h = new Float32Array(W * D), s = r.range(7, 15), tall = r.range(0.8, 2.6);
      for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
        const v = 0.7 * vnoise(c.zd.seed + 3, x / s, z / s) + 0.3 * vnoise(c.zd.seed + 4, x / s * 2.3, z / s * 2.3);
        h[x + z * W] = c.keep[x + z * W] ? 0 : Math.max(0, q2((v - 0.34) * tall * 2));
      }
      walkable(h, W, D);
      for (let i = 0; i < W * D; i++) c.F[i] = base + h[i];
    } else if (kind === 'trenches') {   // long pits for jumping into, a step at a time
      for (let k = r.int(2, 5) * c.zd.bw * c.zd.bh; k > 0; k--) {
        const long = r() < 0.5, w = long ? r.int(10, 26) : r.int(5, 9), d = long ? r.int(5, 9) : r.int(10, 26), x0 = r.int(4, Math.max(4, W - w - 4)), z0 = r.int(4, Math.max(4, D - d - 4));
        if (x0 + w > W - 3 || z0 + d > D - 3 || c.anyKeep(x0 - 2, z0 - 2, x0 + w + 2, z0 + d + 2)) continue;
        for (let z = z0; z < z0 + d; z++) for (let x = x0; x < x0 + w; x++) { const i = c.i(x, z); c.F[i] = base - 0.4; c.fm[i] = SAND; }
      }
    }
    patches(c, r, r.int(0, 3) * c.zd.bw * c.zd.bh, main);
    if (kind === 'flat') for (let k = r.int(1, 3) * c.zd.bw * c.zd.bh; k > 0; k--) bleacher(c, r, r.int(3, Math.min(8, Math.floor((c.H - 2.4) / 0.4))));
    // a field this size under a roof has to have something holding the roof up
    if (r() < 0.6) {
      const p = r.pick([14, 18, 22]), s = r.pick([2, 2, 3]), x0 = r.int(6, p), z0 = r.int(6, p);
      for (let z = z0; z < D - s - 2; z += p) for (let x = x0; x < W - s - 2; x += p)
        if (!c.anyKeep(x - 2, z - 2, x + s + 2, z + s + 2)) c.fillSolid(x, z, x + s, z + s);
    }
    scribble(c, r, r.int(6, 13) * c.zd.bw * c.zd.bh);
    const pit = kind === 'bowl' ? Math.min(...c.F) : base;
    strew(c, r, ['hurdle', 'hurdle', 'hurdle', 'bench', 'bench', 'scoreboard', 'cart', 'vault', 'box'], r.int(3, 8) * c.zd.bw * c.zd.bh, pit);
    for (let k = r.int(0, 2) * c.zd.bw * c.zd.bh; k > 0; k--) goal(c, r, pit);
    floodlights(c, r, r.pick([9, 11, 13]), c.zd.lightP);
  },
};
// a goal, facing nothing in particular: only its two posts are in the way
function goal(c, r, y) {
  const s = r.int(0, 3), n = r.pick([6, 10, 10, 14]), w = s < 2 ? 3 : n, d = s < 2 ? n : 3;
  const x0 = r.int(3, Math.max(3, c.W - w - 3)), z0 = r.int(3, Math.max(3, c.D - d - 3)), h = 2.2;
  for (let z = z0 - 2; z < z0 + d + 2; z++) for (let x = x0 - 2; x < x0 + w + 2; x++) {
    if (!c.inb(x, z) || x < 1 || z < 1) return;
    const i = c.i(x, z);
    if (c.keep[i] || Math.abs(c.F[i] - y) > 0.01 || c.C[i] - y < h + 0.4 || c.decks[0].F[i] < 5000) return;
  }
  piece(c, 'goal', [x0, z0], [x0 + w - 1, z0 + d - 1], SIDES[s], y, h, c.fm[c.i(x0, z0)]);
  c.props[c.props.length - 1].open = true;   // (you can walk about in it)
  const f = s === 0 ? x0 : s === 1 ? x0 + w - 1 : -1, g = s === 2 ? z0 : z0 + d - 1;
  for (const e of [0, n - 1]) c.F[f >= 0 ? c.i(f, z0 + e) : c.i(x0 + e, g)] = y + h;
}

// ------------------------------------------------------------------------------------------
// The weight room: ranks of the same machine, all facing the same end
// ------------------------------------------------------------------------------------------
SPORTS.weights = {
  H: (r) => r.pick([3.4, 3.8, 6.2, 6.6]),
  gen(c, r) {
    const { W, D, base, H } = c;
    c.fm.fill(RUBBER); c.wm.fill(r.pick([WHITE, BLOCK, c.pal.wall]));
    // the mezzanine, where the roof is high enough: a gallery along one side, up its own wall
    if (H > 5.5) {
      const s = r.int(0, 3), deep = 2 * r.int(5, 9), f = base + 3.2;
      const over = (x, z) => (s === 0 ? x < deep : s === 1 ? x >= W - deep : s === 2 ? z < deep : z >= D - deep) && !c.keep[c.i(x, z)];
      for (let z = 1; z < D; z++) for (let x = 1; x < W; x++) if (over(x, z)) {
        const open = ((s < 2 ? z : x) >> 3) % 2 === 0;   // store rooms under it, open to the front
        c.column(x, z, open ? [[base, f - 0.5, { f: RUBBER, w: CONCRETE, c: CONCRETE }], [f, base + H, { f: BOARDS, w: c.pal.wall2, c: c.pal.ceil }]] : [[f, base + H, { f: BOARDS, w: c.pal.wall2, c: c.pal.ceil }]]);
      }
      // (its front is climbable wherever it is solid)
      for (let z = 1; z < D; z++) for (let x = 1; x < W; x++) {
        const i = c.i(x, z);
        if (Math.abs(c.F[i] - base) > 0.01 || c.C[i] < base + H - 0.01) continue;
        SIDES.forEach(([dx, dz], d) => { if (c.inb(x + dx, z + dz) && x + dx > 0 && z + dz > 0 && Math.abs(c.F[c.i(x + dx, z + dz)] - f) < 0.01) { c.setHold(x, z, 0, d); c.wm[i] = c.pal.climb; } });
      }
      for (let t = 5; t < (s < 2 ? D : W) - 3; t += 8) {
        const u = s === 0 || s === 2 ? deep >> 1 : (s === 1 ? W : D) - (deep >> 1), x = s < 2 ? u : t, z = s < 2 ? t : u, k = c.F[c.i(x, z)] < f - 1 ? 1 : 0;
        c.panel(x, z, { up: k, E: 0.8 });
        if (k) c.panel(x, z, { E: 0.5 });
      }
      strew(c, r, ['treadmill', 'bike', 'bike', 'bench', 'box'], 5 * c.zd.bw * c.zd.bh, f);
    }
    const big = ['press', 'squat', 'cable', 'legpress', 'pulldown', 'treadmill', 'treadmill', 'bike'], s = r.int(0, 3), along = s < 2 ? D : W, across = s < 2 ? W : D;
    for (let v = r.int(4, 6); v < across - 6;) {
      const name = r.pick(big), [n, deep] = KIT[name], gap = Math.max(2, r.int(2, 3));
      for (let t = r.int(3, 6); t + n < along - 3; t += n + gap) if (r() < 0.86) stand(c, r, name, s < 2 ? v : t, s < 2 ? t : v, s, base);
      v += deep + r.int(3, 5);
    }
    strew(c, r, ['dumbbells', 'dumbbells', 'bench', 'box', 'mats'], 6 * c.zd.bw * c.zd.bh, base);
    c.lightGrid(r, r.pick([7, 8, 9]), r.pick([7, 8, 9]), c.zd.lightP);
  },
};

// ------------------------------------------------------------------------------------------
// Changing rooms: a plan cut up into rooms, each with its lockers, benches or showers
// ------------------------------------------------------------------------------------------
SPORTS.lockers = {
  H: (r) => r.pick([2.6, 2.8, 3.0]),
  gen(c, r) {
    const { W, D, base } = c, rooms = [];
    c.fm.fill(r.pick([VINYL, TILE, TILE])); c.wm.fill(c.pal.wall);
    // (walls on odd cells and openings two or three wide: clear of anything that stands against them)
    const cut = (x0, z0, x1, z1, depth) => {
      const w = x1 - x0, d = z1 - z0, vert = w > d * 1.15 || (w > d * 0.85 && r() < 0.5), len = vert ? w : d;
      if (len < 15 || depth > 5 || (len < 22 && r() < 0.25)) { rooms.push([x0, z0, x1, z1]); return; }
      const n = r() < 0.5 ? 2 : r.int(3, 5), lo = vert ? z0 : x0, hi = vert ? z1 : x1;
      // (never up against an opening in either of the walls it ends at)
      const clear = (a) => [lo - 1, hi].every((e) => { for (let t = a - 2; t <= a + 2; t++) if (e > 0 && e < (vert ? D : W) && !c.sol(vert ? t : e, vert ? e : t)) return false; return true; });
      let at = -1;
      for (let k = 0; k < 8 && at < 0; k++) { const a = (vert ? x0 : z0) + r.int(7, len - 8); if (clear(a)) at = a; }
      if (at < 0) { rooms.push([x0, z0, x1, z1]); return; }
      const doors = [r.int(lo + 1, hi - n - 1)];
      if (hi - lo > 26) doors.push(r.int(lo + 1, hi - n - 1));
      for (let t = lo; t < hi; t++) {
        const open = doors.some((a) => t >= a && t < a + n), x = vert ? at : t, z = vert ? t : at;
        if (open) c.C[c.i(x, z)] = base + 2.2; else c.setSolid(x, z);
      }
      if (vert) { cut(x0, z0, at, z1, depth + 1); cut(at + 1, z0, x1, z1, depth + 1); } else { cut(x0, z0, x1, at, depth + 1); cut(x0, at + 1, x1, z1, depth + 1); }
    };
    cut(1, 1, W, D, 0);
    for (const [x0, z0, x1, z1] of rooms) {
      const w = x1 - x0, d = z1 - z0, kind = r.weighted([['lockers', 58], ['showers', 22], ['bare', 12], ['store', 8]]);
      const ok = (x, z) => !c.keep[c.i(x, z)] && c.F[c.i(x, z)] < 5000;
      if (kind === 'showers' && w > 6 && d > 6) {   // a tray, one low step down, tiled up the walls
        for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) if (ok(x, z)) {
          const i = c.i(x, z); c.wm[i] = TILE; c.fm[i] = TILE;
          if (x > x0 + 1 && z > z0 + 1 && x < x1 - 2 && z < z1 - 2) c.F[i] = base - STEP;
        }
      } else if (kind === 'lockers') {
        // banks back to back down the room, with benches in the aisles, and more against the walls
        const s = w >= d ? r.pick([0, 1]) : r.pick([2, 3]), long = s < 2 ? d : w, across = s < 2 ? w : d;
        for (let v = 3; v < across - 4; v += 7) {
          const n = 2 * Math.floor((long - 5) / 2) - 1;
          if (n < 3) break;
          const m = Math.min(n, 12), t = 2 + r.int(0, Math.max(0, long - 4 - m)), at = (o) => (s < 2 ? [x0 + v + o, z0 + t] : [x0 + t, z0 + v + o]);
          if (r() < 0.8) stand(c, r, 'lockers', ...at(0), s, base, false, m);
          if (r() < 0.6 && v + 4 < across - 2) { const [bx, bz] = at(3); stand(c, r, 'bench', bx, bz, s, base, false, Math.min(m, 5)); }
        }
        for (let k = 0; k < 6; k++) stand(c, r, 'lockers', r.int(x0, x1 - 1), r.int(z0, z1 - 1), r.int(0, 3), base, true, r.int(3, 6));
      } else if (kind === 'store') strew(c, r, ['mats', 'cart', 'vault', 'box', 'hurdle', 'beam'], 3, base, x0 + 2, z0 + 2, x1 - 2, z1 - 2);
      const nx = Math.max(1, Math.round(w / 9)), nz = Math.max(1, Math.round(d / 9));
      for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) if (r() < c.zd.lightP + 0.1) c.panel(x0 + Math.round((a + 0.5) * w / nx), z0 + Math.round((b + 0.5) * d / nz));
    }
  },
};

// ------------------------------------------------------------------------------------------
// Service corridors on three levels, carved out of solid. Each level is a network of its own; they
// meet only in shafts: a square with its floor on the lower level and its ceiling on the upper one,
// where the upper corridor ends in a drop, and the wall under that end is the way up.
// ------------------------------------------------------------------------------------------
SPORTS.service = {
  H: () => 2.8,
  gen(c, r) {
    const { W, D, base, H } = c, M = W >> 1, N = D >> 1, n = M * N;
    const pitch = r.pick([3.4, 3.6, 4.0]), first = r.pick([-2, -1, -1, 0]), levels = [0, 1, 2].map((k) => q2(base + (first + k) * pitch)), home = -first;
    // per level: 0 solid, 1 open, 2 must stay solid (under the end of a corridor above, or a shaft)
    const occ = levels.map(() => new Uint8Array(n)), shaft = new Int8Array(n).fill(-1), shafts = [];
    const kept = new Uint8Array(n);
    for (let z = 0; z < N; z++) for (let x = 0; x < M; x++) for (let q = 0; q < 4; q++) if (c.keep[c.i(2 * x + (q & 1), 2 * z + (q >> 1))]) kept[x + z * M] = 1;
    const terms = levels.map(() => []);   // the places each level has to join up
    // nothing under or over the vestibules, and each a place level `home` must reach
    const seen = new Uint8Array(n);
    for (let j = 0; j < n; j++) if (kept[j]) {
      levels.forEach((_, k) => { occ[k][j] = k === home ? 1 : 2; });
      if (seen[j] || j % M < 1 || j < M) continue;
      const q = [j]; seen[j] = 1;
      while (q.length) { const a = q.pop(); for (const [dx, dz] of SIDES) { const x = (a % M) + dx, z = ((a / M) | 0) + dz, b = x + z * M; if (x >= 1 && z >= 1 && x < M && z < N && kept[b] && !seen[b]) { seen[b] = 1; q.push(b); } } }
      terms[home].push(j);
    }
    const free = (x0, z0, x1, z1) => { for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) if (x < 1 || z < 1 || x >= M || z >= N || kept[x + z * M] || shaft[x + z * M] !== -1) return false; return true; };
    // a shaft from level a up to level b
    const dig = (a, b) => {
      for (let tries = 0; tries < 60; tries++) {
        const x = r.int(3, M - 6), z = r.int(3, N - 6), s = r.int(0, 3);
        if (!free(x - 3, z - 3, x + 5, z + 5)) continue;
        const land = [0, 1].map((t) => (s === 0 ? [x - 1, z + t] : s === 1 ? [x + 2, z + t] : s === 2 ? [x + t, z - 1] : [x + t, z + 2]));
        const ends = land.map(([u, v]) => u + v * M);
        for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
          const j = x + u + (z + v) * M;
          shaft[j] = shafts.length;
          levels.forEach((_, k) => { if (k >= a && k <= b) occ[k][j] = k === a ? 1 : 2; });
        }
        // the end of the corridor up there: solid all the way down under it
        for (const j of ends) { shaft[j] = -2; levels.forEach((_, k) => { if (k >= a && k < b) occ[k][j] = 2; }); occ[b][j] = 1; }
        // (someone coming off the wall sideways, or an edge of the shaft, should not meet the lower level's roof)
        shafts.push({ x, z, s, a, b, ends, f: levels[a], C: levels[b] + H });
        terms[a].push(x + (s === 0 ? 1 : 0) + (z + (s === 2 ? 1 : 0)) * M);
        terms[b].push(ends[0]);
        return true;
      }
      return false;
    };
    const many = Math.round(n / 190);
    for (let k = 0; k < 3; k++) if (k !== home) for (let t = Math.max(1, r.int(1, many)); t > 0; t--) dig(Math.min(k, home), Math.max(k, home));
    // (and one between the other two, if both can be got to)
    if (home !== 1 && terms[1].length && terms[2 - home].length && r() < 0.7) dig(home === 0 ? 1 : 0, home === 0 ? 2 : 1);
    // rooms to go by way of
    levels.forEach((_, k) => {
      if (!terms[k].length) return;
      for (let t = r.int(1, 2) + (many >> 1); t > 0; t--) {
        const w = r.int(3, 6), d = r.int(3, 6), x = r.int(2, M - w - 2), z = r.int(2, N - d - 2);
        let ok = true;
        for (let v = z; v < z + d && ok; v++) for (let u = x; u < x + w; u++) if (occ[k][u + v * M] === 2) { ok = false; break; }
        if (!ok) continue;
        for (let v = z; v < z + d; v++) for (let u = x; u < x + w; u++) occ[k][u + v * M] = 1;
        terms[k].push(x + (w >> 1) + (z + (d >> 1)) * M);
      }
    });
    // join them: each to the network so far, by the cheapest way over rough ground (so it wanders),
    // turning as little as it can
    const wide = r() < 0.4;
    levels.forEach((_, k) => {
      const O = occ[k], T = r.shuffle(terms[k]);
      if (!T.length) return;
      const net = new Uint8Array(n), flood = (s) => { const q = [s]; net[s] = 1; while (q.length) { const a = q.pop(); for (const [dx, dz] of SIDES) { const x = (a % M) + dx, z = ((a / M) | 0) + dz, b = x + z * M; if (x >= 1 && z >= 1 && x < M && z < N && O[b] === 1 && !net[b]) { net[b] = 1; q.push(b); } } } };
      flood(T[0]);
      const rough = (j) => 1 + 3 * vnoise(c.zd.seed + 60 + k, (j % M) / 3, ((j / M) | 0) / 3);
      for (const t of T) {
        if (net[t]) continue;
        const best = new Float64Array(n * 4).fill(1e9), from = new Int32Array(n * 4).fill(-1), heap = [];
        for (let s = 0; s < 4; s++) { best[t * 4 + s] = 0; heap.push([0, t * 4 + s]); }
        let end = -1;
        while (heap.length) {
          let m = 0;
          for (let h = 1; h < heap.length; h++) if (heap[h][0] < heap[m][0]) m = h;
          const [g, a] = heap[m]; heap[m] = heap[heap.length - 1]; heap.pop();
          if (g > best[a]) continue;
          const j = a >> 2;
          if (net[j]) { end = a; break; }
          for (let s = 0; s < 4; s++) {
            const x = (j % M) + SIDES[s][0], z = ((j / M) | 0) + SIDES[s][1], b = x + z * M;
            if (x < 1 || z < 1 || x >= M || z >= N || O[b] === 2) continue;
            const cost = g + (O[b] === 1 ? 0.6 : rough(b)) + (s === (a & 3) ? 0 : 1.6);
            if (cost < best[b * 4 + s] - 1e-6) { best[b * 4 + s] = cost; from[b * 4 + s] = a; heap.push([cost, b * 4 + s]); }
          }
        }
        for (let a = end; a >= 0; a = from[a]) {
          const j = a >> 2; O[j] = 1;
          if (wide) { const e = j + ((a & 3) < 2 ? M : 1); if (e < n && e % M > 0 && O[e] === 0) O[e] = 1; }
        }
        if (end >= 0) flood(t);
      }
    });
    // ---- whatever could not be joined up (a room boxed in between shafts) goes back to being solid
    const got = levels.map(() => new Uint8Array(n)), Q = [];
    const reach = (k, j) => { if (occ[k][j] === 1 && !got[k][j]) { got[k][j] = 1; Q.push([k, j]); } };
    reach(home, terms[home][0]);
    while (Q.length) {
      const [k, j] = Q.pop(), x = j % M, z = (j / M) | 0;
      for (const [dx, dz] of SIDES) if (x + dx >= 1 && z + dz >= 1 && x + dx < M && z + dz < N) reach(k, x + dx + (z + dz) * M);
      for (const S of shafts) if (S.ends.includes(j) && k === S.b) reach(S.a, S.x + S.z * M); else if (k === S.a && shafts[shaft[j]] === S) reach(S.b, S.ends[0]);
    }
    levels.forEach((_, k) => { for (let j = 0; j < n; j++) if (occ[k][j] === 1 && !got[k][j] && !kept[j]) occ[k][j] = 0; });
    const dug = shafts.filter((S) => got[S.a][S.x + S.z * M]);
    // ---- write it down
    const wall = r.pick([BLOCK, WHITE, CONCRETE]), floors = levels.map(() => r.pick([VINYL, VINYL, RUBBER, CONCRETE, TILE]));
    for (let z = 0; z < N; z++) for (let x = 0; x < M; x++) {
      const j = x + z * M, list = [], S = shafts[shaft[j]];
      levels.forEach((f, k) => {
        if (S && k >= S.a && k <= S.b) { if (k === S.a && dug.includes(S)) list.push([S.f, S.C, { f: MAT, w: c.pal.climb, c: c.pal.ceil }]); return; }
        if (occ[k][j] === 1) list.push([f, f + H, { f: floors[k], w: wall, c: k % 2 ? WHITE : c.pal.ceil }]);
      });
      if (!kept[j]) for (let q = 0; q < 4; q++) c.column(2 * x + (q & 1), 2 * z + (q >> 1), list);
    }
    for (const S of dug) {
      // (which space of the column its floor is: there may be a corridor below)
      const space = (x, z) => [c, ...c.decks].findIndex((d) => Math.abs(d.F[c.i(x, z)] - S.f) < 0.01);
      for (let t = 0; t < 4; t++) {
        const x = 2 * S.x + (S.s === 0 ? 0 : S.s === 1 ? 3 : t), z = 2 * S.z + (S.s === 2 ? 0 : S.s === 3 ? 3 : t);
        c.setHold(x, z, space(x, z), S.s);
      }
      c.light(2 * S.x + 1, 2 * S.z + 1, 2, 2, { up: space(2 * S.x + 1, 2 * S.z + 1), E: 0.9, stay: true });
    }
    // ---- light and lockers along the way
    levels.forEach((f, k) => {
      const lit = [];
      for (let z = 1; z < N; z++) for (let x = 1; x < M; x++) {
        const j = x + z * M;
        if (occ[k][j] !== 1 || kept[j] || shaft[j] >= 0) continue;
        if (lit.some(([a, b]) => Math.abs(a - x) + Math.abs(b - z) < 6)) continue;
        lit.push([x, z]);
        const i = c.i(2 * x, 2 * z), up = [c, ...c.decks].findIndex((d) => Math.abs(d.F[i] - f) < 0.01);
        if (up >= 0 && r() < c.zd.lightP + 0.1) c.light(2 * x, 2 * z, 2, 2, { up, E: 0.8 });
      }
      for (let t = 0; t < 26; t++) stand(c, r, r.pick(['lockers', 'lockers', 'bench', 'cart', 'dumbbells', 'mats']), r.int(2, W - 4), r.int(2, D - 4), r.int(0, 3), f, r() < 0.7, 0);
    });
  },
};

// ------------------------------------------------------------------------------------------
// The end: a bowl of terraces, the biggest field in the building with its floodlights off, and in
// the middle of the grass somebody's house. Fixed plan (exitInfo needs it without generating).
// ------------------------------------------------------------------------------------------
const DEEP = 3.2, ROWS = DEEP / 0.4;
const PLOT = 22;                                     // the house and a metre or two round it, in cells
const at0 = (2 * B - PLOT) >> 1;
const finalMap = (dir) => (u, v) => (dir === 2 ? [at0 + u, at0 + v] : dir === 3 ? [at0 + u, at0 + PLOT - 1 - v] : dir === 0 ? [at0 + v, at0 + u] : [at0 + PLOT - 1 - v, at0 + u]);
export const FINAL_HOUSE = { ground: -DEEP, plan: (dir) => litPlan(dir, finalMap(dir)) };
SPORTS.final = {
  H: () => 10,
  gen(c, r) {
    const { W, D, base } = c;
    c.ring(4);
    const dist = distField(W, D, c.keep, true), lawn = base - DEEP;
    c.wm.fill(BLOCK);
    for (let i = 0; i < W * D; i++) if (!c.keep[i]) {
      const n = Math.min(ROWS, Math.floor((dist[i] - 1) / 2) + 1);
      c.F[i] = base - 0.4 * n; c.fm[i] = n < ROWS ? CONCRETE : TURF; c.wm[i] = CONCRETE;
    }
    scribble(c, r, 34, 24, 24, W - 24, D - 24);
    const dir = c.world.exitSpot(c.zd.bx, c.zd.bz).dir, P = finalMap(dir);
    // (nothing painted where the house is)
    const [gx, gz] = [c.gx0 + at0, c.gz0 + at0];
    c.marks = c.marks.filter((m) => Math.max(m.x0, m.x1) < gx || Math.min(m.x0, m.x1) > gx + PLOT || Math.max(m.z0, m.z1) < gz || Math.min(m.z0, m.z1) > gz + PLOT);
    litHouse(c, P, lawn, { roof: ROOF, sky: c.pal.ceil, plaster: PAPER, soffit: WHITE, siding: CLAP, floor: CARPET, path: CONCRETE, lamp: 5 });
    // a few of the floodlights still work, up over the terraces
    for (let k = 0; k < 16; k++) {
      const a = k / 16 * 2 * Math.PI, R = 0.41 * W;
      c.panel(Math.round(W / 2 + R * Math.cos(a)), Math.round(D / 2 + R * Math.sin(a)), { size: [2, 2], E: 0.5, dead: r() < 0.6, flick: r() < 0.3, stay: false });
    }
  },
};
