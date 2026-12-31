// The climbing gym: a building with no end to it, up and down as much as sideways. Somebody designed it, as
// climbing halls are designed, and then nobody ever stopped. It is made of two things:
//
//   the shell   cubes of S metres, each air or solid: halls 12 to 18 m high, stacked in layers (`LOW`), as wide as they
//               come or walled off from the next (`edge`), on floors that go up and down a step of the lattice from one part to
//               another, with wells from each up into the next (`well`) and piers where their corners meet
//   the pieces  what has been built into it (gympieces.js): climbing walls of a few large facets that lean, fold and
//               jut, slabs, boulders, terraces, the platforms in front of the doorways, mats. Each is convex, with
//               planes at any angle and edges as sharp as a joiner makes them
//
// A surface is a face of the shell, or of a piece, less whatever another piece covers of it (`less`): so nothing is ever drawn
// twice in one place, faces run together in clean lines, and everything that needs them (the mesher, the body,
// the hands, the creature) works on the same ones. They come cut up by the cubes of the lattice (`faces`).
//
// The level's rooms (arch-sports.js) are set in this: the cubes round each are taken (`taken`), and
// where air comes up against one the face of the box closes it off, but for the doorway.
//
// Why there is a way from anywhere to anywhere: every hall has an opening into each of the halls beside it and a well
// into the one over it, and no piece may stand in either. Why nobody falls far: under every well hangs a terrace, and over the other
// half of it another. And a face is either level enough to walk on (WALK_NY) or it can be climbed (`held`): there is no third kind.
//
// Pure (no three.js, no DOM): it runs in the worker, on the main thread and in Node.
import { hash, frand } from './rng.js';
import { B, CELL, WALK_NY, FLOOR, FLOOR_LOW } from './genlib.js';
import { build } from './gympieces.js';

export const S = 3;               // metres to a side of a cube of the lattice
export const N = 8;               // lattice cubes to a side of a block (and of a chunk)
export const SIDE = B * CELL;     // 24 m
const storey = (j) => Math.floor((j * S - FLOOR_LOW) / FLOOR);   // the floor lattice cube j is on
const LOW = [-2, 4, 9], TALL = FLOOR / S;   // the layers of halls: on which cube the floor of each is, over and over
const EPS = 1e-3;                 // how far a piece goes on, or stops short, where it meets another (m)
export const mod = (a, n) => ((a % n) + n) % n;

// What has been worked out, by three whole numbers (of a cube, a block, a point: up to 32767 either way). No more
// than about `most` of them: past that the third that came first goes. Everything in the gym asks for what is
// round it, so a cache smaller than all that is in use at a time would do the same work many times over
export class Cache extends Map {
  constructor(most) { super(); this.most = most; }
  put(key, v) {
    if (this.size >= this.most) { let n = this.most / 3; for (const k of this.keys()) { this.delete(k); if (--n < 0) break; } }
    this.set(key, v);
    return v;
  }
}
export const keyOf = (a, b, c) => a + 32768 + ((b + 32768) + (c + 32768) * 65536) * 65536;

// smooth 3D value noise, -1..1
export function noise3(seed, x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  let u = x - X, v = y - Y, w = z - Z;
  u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w);
  let s = 0;
  for (let k = 0; k < 8; k++) s += frand(seed, X + (k & 1), Y + ((k >> 1) & 1), Z + (k >> 2)) * (k & 1 ? u : 1 - u) * (k & 2 ? v : 1 - v) * (k & 4 ? w : 1 - w);
  return s * 2 - 1;
}
const SIX = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]];
const NONE = Object.freeze([]), HERE = [[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]];

export class Rock {
  constructor(world) {
    this.world = world; this.seed = hash(world.seed, 401);
    this.blocks = new Cache(4000); this.indexes = new Cache(900);   // of cubes of 24 m
    this.halls = new Cache(8000); this.frames = new Cache(12000); this.levels = new Cache(16000); this.edges = new Cache(16000); this.built = new Cache(2500);   // of the halls: a block and a layer
    this.boxes = new Cache(20000); this.doors = new Cache(20000);   // of blocks of the floors
    this.cubes = new Cache(60000);
    this.lk = NaN; this.lb = null;
  }
  // the floor of the level height y is on (worldgen.js `floor`)
  floorAt(y) { return Math.floor((y - FLOOR_LOW) / FLOOR); }
  // is block column (bi, bj) gym, at the height of the rooms of floor L? (above and below them everything is)
  isRock(bi, bj, L = 0) { return this.world.floor(L).zoneAt(bi, bj).arch === 'climbing'; }

  // ---------------------------------------------------------------- the rooms
  // the lattice cubes from [0] up to (not including) [1] over block (bi, bj) that a room of floor L has taken;
  // null if it is all gym. (A zone has no walls of its own to the east and south: its neighbour there
  // is taken as high as it is)
  box(bi, bj, L = 0) {
    const key = keyOf(bi, bj, L);
    let b = this.boxes.get(key);
    if (b !== undefined) return b;
    if (this.isRock(bi, bj, L)) b = null;
    else {
      const w = this.world.floor(L);
      let lo = 1e9, hi = -1e9;
      for (const [x, z] of [[0, 0], [-1, 0], [0, -1]]) {
        if (this.isRock(bi + x, bj + z, L)) continue;
        const e = w.bounds(w.zoneAt(bi + x, bj + z));
        lo = Math.min(lo, e[0]); hi = Math.max(hi, e[1]);
      }
      b = [Math.floor((lo - 0.5) / S), Math.ceil((hi + 0.5) / S)];
    }
    return this.boxes.put(key, b);
  }
  taken(i, j, k) { const b = this.box(Math.floor(i / N), Math.floor(k / N), storey(j)); return !!b && j >= b[0] && j < b[1]; }
  // the doorways into the rooms of floor L round block (bi, bj) of gym: { side (0 W, 1 E, 2 N, 3 S), a, b (metres
  // along that side, from the world's origin), at (metres: where the wall is), y, h }
  mouths(bi, bj, L = 0) {
    const key = keyOf(bi, bj, L);
    let m = this.doors.get(key);
    if (!m) {
      const w = this.world.floor(L);
      m = !this.isRock(bi, bj, L) ? NONE : w.zonePortals(w.zoneAt(bi, bj)).map((p) => {
        const o = (p.side < 2 ? bj : bi) * SIDE + (p.a - p.blk * B) * CELL;
        return { side: p.side, a: o, b: o + p.w * CELL, at: (p.side < 2 ? bi + (p.side & 1) : bj + (p.side & 1)) * SIDE, y: p.nb.base, h: p.h };
      });
      this.doors.put(key, m);
    }
    return m;
  }

  // ---------------------------------------------------------------- the halls. Block (I, K), layer q: three to a floor
  // how it is here, slowly changing: more than 0, wide open; less, small and walled off
  open(I, q, K) { return noise3(this.seed + 1, I / 2.7, q / 2.3, K / 2.7); }
  // the cube its floor lies on
  level(I, q, K) {
    const key = keyOf(I, q, K);
    let f = this.levels.get(key);
    if (f !== undefined) return f;
    const n = mod(q, 3), L = (q - n) / 3, v = noise3(this.seed + 2, I / 1.9, L * 3.1, K / 1.9);
    f = LOW[n] + L * TALL + (v < -0.3 ? -1 : v > 0.34 ? 1 : 0);
    if (n < 2) for (const m of this.mouths(I, K, L)) f = n ? Math.max(f, Math.ceil((m.y + m.h + 0.8) / S) + 1) : Math.min(f, Math.floor((m.y - 0.7) / S));   // (under the doors into the rooms, and over them)
    return this.levels.put(key, f);
  }
  // Between hall (I, q, K) and the next one along (axis 0: to the east, 1: to the south): how many cubes of wall there are on
  // this side of the line and on that (lo, hi: 0 and 0, they are one hall), and the opening in it: from cube a to b of the eight along it, `up` cubes
  // over the higher of the two floors, `high` cubes high
  edge(I, q, K, axis) {
    const key = keyOf(I * 2 + axis, q, K);
    let e = this.edges.get(key);
    if (e) return e;
    const h = (n) => frand(this.seed + 11 + n, I * 2 + axis, q, K), X = I + 1 - axis, Z = K + axis, o = this.open(I, q, K) + this.open(X, q, Z);
    const room = this.roomy(I, q, K) || this.roomy(X, q, Z), t = h(0) - 0.3 * o;
    if (room || t < 0.42) e = { lo: 0, hi: 0, a: 0, b: N, up: 0, high: 99 };
    else {
      const thick = h(1) < 0.55 ? 1 : 2, lo = h(2) < 0.5 ? 0 : thick, w = t < 0.72 ? 3 + Math.floor(h(3) * 3) : 2 + Math.floor(h(3) * 2), a = 1 + Math.floor(h(4) * (N - 1 - w));
      e = { lo, hi: thick - lo, a, b: a + w, up: t > 0.95 ? 1 : 0, high: t < 0.72 ? 99 : 2 + Math.floor(h(5) * 2) };
    }
    return this.edges.put(key, e);
  }
  // does a room fill block (I, K) at the height of layer q, or most of it?
  roomy(I, q, K) {
    const f = LOW[mod(q, 3)] + Math.floor(q / 3) * TALL, b = this.box(I, K, storey(f + 2));
    return !!b && b[1] > f + 2 && b[0] < f + 3;
  }
  // Its frame: { f, t: the cubes from its floor to its ceiling, x0, x1, z0, z1: what of the block it takes up (cubes, 0 to 8), well: { x0, x1, z0, z1, j0, j1 } the way
  // up out of its ceiling, tall: is that all of it }
  frame(I, q, K) {
    const key = keyOf(I, q, K);
    let h = this.frames.get(key);
    if (h) return h;
    const f = this.level(I, q, K), x0 = this.edge(I - 1, q, K, 0).hi, x1 = N - this.edge(I, q, K, 0).lo, z0 = this.edge(I, q, K - 1, 1).hi, z1 = N - this.edge(I, q, K, 1).lo, t = this.roof(I, q, K);
    // (the wells of two layers one over the other are never in the same quarter)
    const c = (hash(this.seed + 5, I, 0, K) + q * (1 + 2 * (hash(this.seed + 5, I, 1, K) & 1))) & 3, r = (n) => frand(this.seed + 6, I * 4 + n, q, K);
    const span = (hi, a, b, s) => (hi ? [4, Math.min(s > 0.4 ? 7 : 6, b)] : [Math.max(s > 0.4 ? 1 : 2, a), 4]);
    let x = span(c & 1, x0, x1, r(0)), z = span(c >> 1, z0, z1, r(1));
    // In open parts, now and then, two halls are one: nothing is left of the ceiling between them but a gallery round the wall. (Never two such one over the other)
    const tall = mod(q + hash(this.seed + 9, I >> 1, 0, K >> 1), 3) === 0 && r(2) < 0.62 + 0.5 * this.open(I, q, K) && !this.roomy(I, q, K) && !this.roomy(I, q + 1, K) && !(mod(q, 3) === 0 && this.mouths(I, K, Math.floor(q / 3)).length);
    if (tall) { x = [Math.max(1, x0), Math.min(N - 1, x1)]; z = [Math.max(1, z0), Math.min(N - 1, z1)]; }
    h = { I, q, K, f, t, x0, x1, z0, z1, tall, well: { x0: x[0], x1: x[1], z0: z[0], z1: z[1], j0: t, j1: this.level(I, q + 1, K), c }, id: hash(this.seed + 7, I, q, K) };
    return this.frames.put(key, h);
  }
  // the cube over its ceiling: under all the floors round it of the next layer
  roof(I, q, K) {
    let t = 1e9;
    for (let z = K - 1; z <= K + 1; z++) for (let x = I - 1; x <= I + 1; x++) t = Math.min(t, this.level(x, q + 1, z));
    t = Math.min(Math.max(t - 1, this.level(I, q, K) + 2), this.level(I, q + 1, K) - 1);
    if (mod(q, 3) === 0) for (const m of this.mouths(I, K, Math.floor(q / 3))) t = Math.max(t, Math.ceil((m.y + m.h + 0.8) / S));
    return t;
  }
  // ... and the rest of it: { out: its openings beyond that [x0, x1, z0, z1, j0, j1], step: the part of its floor that is a cube higher (or null) }
  hall(I, q, K) {
    const key = keyOf(I, q, K);
    let h = this.halls.get(key);
    if (h) return h;
    h = { ...this.frame(I, q, K), out: [], step: null };
    const { f, t, x0, x1, z0, z1 } = h;
    const gap = (e, i, k, box) => { const g = Math.max(f, this.level(i, q, k)) + e.up, top = Math.min(t, this.roof(i, q, k)); if (box[1] > box[0] && box[3] > box[2] && top > g) h.out.push([...box, g, Math.min(top, g + e.high)]); };
    const W = this.edge(I - 1, q, K, 0), E = this.edge(I, q, K, 0), U = this.edge(I, q, K - 1, 1), D = this.edge(I, q, K, 1);
    gap(W, I - 1, K, [0, x0, W.a, W.b]); gap(E, I + 1, K, [x1, N, E.a, E.b]); gap(U, I, K - 1, [U.a, U.b, 0, z0]); gap(D, I, K + 1, [D.a, D.b, z1, N]);
    // part of the floor of many a hall is a cube higher: from one of its walls, or out of a corner (never over the well from below)
    const r = (n) => frand(this.seed + 10, I * 8 + n, q, K);
    if (x1 - x0 >= 6 && z1 - z0 >= 6 && t - f >= 4 && r(3) < 0.55) {
      const a = 2 + Math.floor(r(4) * 2.6), b = r(5) < 0.45 ? N : 3 + Math.floor(r(6) * 3), d = Math.floor(r(7) * 4), u = this.frame(I, q - 1, K).well, [w, l] = d & 1 ? [a, b] : [b, a];
      const s = { x0: d & 1 ? x0 : Math.max(x0, x1 - w), x1: d & 1 ? Math.min(x1, x0 + w) : x1, z0: d & 2 ? z0 : Math.max(z0, z1 - l), z1: d & 2 ? Math.min(z1, z0 + l) : z1 };
      if (!(u.x0 < s.x1 + 1 && u.x1 > s.x0 - 1 && u.z0 < s.z1 + 1 && u.z1 > s.z0 - 1)) h.step = s;
    }
    return this.halls.put(key, h);
  }
  // the layers with anything in the cubes from j0 to j1
  layers(j0, j1) { const q = Math.floor(j0 / TALL) * 3; let a = q - 2, b = q + 6; while (LOW[mod(a + 1, 3)] + Math.floor((a + 1) / 3) * TALL <= j0 - 2) a++; while (LOW[mod(b, 3)] + Math.floor(b / 3) * TALL > j1 + 1) b--; return [a, b]; }

  // ---------------------------------------------------------------- the shell: which cubes are air
  // the N^3 of cube (I, J, K) of 24 m, x fastest, then y, then z
  block(I, J, K) {
    const key = keyOf(I, J, K);
    if (key === this.lk) return this.lb;
    const v = this.blocks.get(key) || this.blocks.put(key, this._block(I, J, K));
    this.lk = key; this.lb = v;
    return v;
  }
  // the values of a cube that somebody else has worked out (the worker, for the main thread)
  know(I, J, K, V) { this.blocks.put(keyOf(I, J, K), V); this.lk = NaN; }
  _block(I, J, K) {
    const V = new Uint8Array(N * N * N), J0 = J * N;
    const fill = (x0, x1, z0, z1, j0, j1, v = 1) => { for (let k = Math.max(0, z0); k < Math.min(N, z1); k++) for (let j = Math.max(0, j0 - J0); j < Math.min(N, j1 - J0); j++) for (let i = Math.max(0, x0); i < Math.min(N, x1); i++) V[i + j * N + k * N * N] = v; };
    const [q0, q1] = this.layers(J0, J0 + N);
    for (let q = q0; q <= q1; q++) {
      const h = this.hall(I, q, K);
      fill(h.x0, h.x1, h.z0, h.z1, h.f, h.t);
      if (h.step) fill(h.step.x0, h.step.x1, h.step.z0, h.step.z1, h.f, h.f + 1, 0);
      for (const [a, b, c, d, y0, y1] of h.out) fill(a, b, c, d, y0, y1);
      fill(h.well.x0, h.well.x1, h.well.z0, h.well.z1, h.well.j0, h.well.j1);
      // (a pier at every other corner of the blocks: some or all of the four cubes round it)
      for (let c = 0; c < 4; c++) { const X = I + (c & 1), Z = K + (c >> 1), p = hash(this.seed + 8, X, 0, Z); if (!((X + Z) & 1) && ((p & 3) === (c ^ 3) || (p >> (4 + c)) & 1)) fill(c & 1 ? N - 1 : 0, c & 1 ? N : 1, c >> 1 ? N - 1 : 0, c >> 1 ? N : 1, h.f, h.t, 0); }
    }
    for (let L = storey(J0); L <= storey(J0 + N - 1); L++) {
      // in front of the doorways: twelve metres of it, six deep
      for (const m of this.mouths(I, K, L)) {
        const j0 = Math.floor(m.y / S), j1 = Math.ceil((m.y + m.h + 0.8) / S);
        fill(...(m.side === 0 ? [0, 3, 2, 6] : m.side === 1 ? [N - 3, N, 2, 6] : m.side === 2 ? [2, 6, 0, 3] : [2, 6, N - 3, N]), j0, j1);
      }
      const b = this.box(I, K, L);
      if (b) fill(0, N, 0, N, b[0], b[1], 0);
    }
    return V;
  }
  // is cube (i, j, k) of the lattice air?
  air(i, j, k) { return this.block(Math.floor(i / N), Math.floor(j / N), Math.floor(k / N))[mod(i, N) + mod(j, N) * N + mod(k, N) * N * N] === 1; }

  // ---------------------------------------------------------------- the pieces
  // everything built in hall (I, q, K) (gympieces.js), all of it over its own block
  pieces(I, q, K) {
    const key = keyOf(I, q, K);
    return this.built.get(key) || this.built.put(key, build(this, this.hall(I, q, K)));
  }
  // what of them there is in every lattice cube of cube (I, J, K) of 24 m: N^3 lists, or null
  index(I, J, K) {
    const key = keyOf(I, J, K);
    let x = this.indexes.get(key);
    if (x) return x;
    x = new Array(N * N * N).fill(null);
    // (a wall may go up through a well and on to the next ceiling)
    const [q0, q1] = this.layers(J * N, J * N + N), at = (v, o) => Math.floor((v - o * SIDE) / S);
    // (and what stands in the next block may end just where this one begins)
    for (const [dx, dz] of HERE) for (let q = q0 - 1; q <= q1; q++) for (const p of this.pieces(I + dx, q, K + dz)) {
      const b = p.box;
      if ((dx || dz) && (b[0] > I * SIDE + SIDE + EPS || b[3] < I * SIDE - EPS || b[2] > K * SIDE + SIDE + EPS || b[5] < K * SIDE - EPS)) continue;
      const y0 = Math.max(0, at(b[1] - EPS, J)), y1 = Math.min(N - 1, at(b[4] + EPS, J));
      if (y0 > y1) continue;
      const x0 = Math.max(0, at(b[0] - EPS, I)), x1 = Math.min(N - 1, at(b[3] + EPS, I)), z0 = Math.max(0, at(b[2] - EPS, K)), z1 = Math.min(N - 1, at(b[5] + EPS, K));
      for (let c = z0; c <= z1; c++) for (let v = y0; v <= y1; v++) for (let a = x0; a <= x1; a++) {
        // (is all of the cube outside one of its planes?)
        const X = (I * N + a + 0.5) * S, Y = (J * N + v + 0.5) * S, Z = (K * N + c + 0.5) * S, P = p.P;
        let out = false;
        for (let k = 0; k < P.length && !out; k += 5) out = P[k] * X + P[k + 1] * Y + P[k + 2] * Z - P[k + 3] > S / 2 * (Math.abs(P[k]) + Math.abs(P[k + 1]) + Math.abs(P[k + 2])) + 2 * EPS;
        if (!out) (x[a + v * N + c * N * N] ||= []).push(p);
      }
    }
    return this.indexes.put(key, x);
  }
  // those in lattice cube (i, j, k)
  here(i, j, k) { return this.index(Math.floor(i / N), Math.floor(j / N), Math.floor(k / N))[mod(i, N) + mod(j, N) * N + mod(k, N) * N * N] || NONE; }

  // ---------------------------------------------------------------- what everyone asks
  // > 0: air of the gym, this many metres from the nearest surface or so (3 at most); < 0: solid, or a room's walls
  value(x, y, z) {
    const i = Math.floor(x / S), j = Math.floor(y / S), k = Math.floor(z / S), u = x - i * S, v = y - j * S, w = z - k * S;
    if (this.taken(i, j, k)) return -S;
    const d = [u, S - u, v, S - v, w, S - w], solid = !this.air(i, j, k);
    let m = S;
    for (let s = 0; s < 6; s++) if (d[s] < m && this.air(i + SIX[s][0], j + SIX[s][1], k + SIX[s][2]) === solid) m = d[s];
    if (solid) return -m;
    for (const p of this.here(i, j, k)) m = Math.min(m, depth(p.P, x, y, z));
    return m;
  }
  // The faces inside lattice cube (i, j, k), from its low corner at (i, j, k) x S:
  // { n: unit normal into the open, v: [x, y, z, ...] a convex polygon, counter-clockwise seen from the open,
  //   held: whether it can be climbed, finish: texture layer, paint: what colour it is painted (PAINTS), set: how holds are set on it (holds.js), id }
  faces(i, j, k) {
    const key = keyOf(i, j, k);
    return this.cubes.get(key) || this.cubes.put(key, this._faces(i, j, k));
  }
  // all the faces in cube (I, J, K) of 24 m, lattice cube by lattice cube (x fastest, then y, then z)
  facesOf(I, J, K) {
    const out = [], V = this.block(I, J, K);
    for (let q = 0; q < V.length; q++) if (V[q]) for (const f of this.faces(I * N + q % N, J * N + ((q / N) | 0) % N, K * N + ((q / N / N) | 0))) out.push(f);
    return out;
  }
  _faces(i, j, k) {
    if (!this.air(i, j, k)) return NONE;
    const out = [], here = this.here(i, j, k), id = hash(this.seed, i, j, k), lo = [i * S, j * S, k * S], hi = [lo[0] + S, lo[1] + S, lo[2] + S];
    let count = 0;
    // (own: the piece it is a face of, or null)
    const put = (P, n, own, what, soft) => {
      let list = [P];
      for (const p of here) if (p !== own && (!own || p.group !== own.group) && list.length) list = list.flatMap((q) => less(q, n, p, own));
      for (const q of list) {
        if (thin(q, n)) continue;
        const v = [];
        for (const p of wound(q, n)) v.push(p[0], p[1], p[2]);
        out.push({ n, v, held: n[1] < WALK_NY, finish: what.finish, paint: what.paint || 0, set: what.set || null, soft, id: (id + Math.imul(++count, 0x9e3779b1)) | 0 });
      }
    };
    // ---- the shell
    for (let s = 0; s < 6; s++) {
      const [x, y, z] = SIX[s], room = this.taken(i + x, j + y, k + z);
      if (!room && this.air(i + x, j + y, k + z)) continue;
      const d = s >> 1, e = d === 0 ? 1 : 0, f = d === 2 ? 1 : 2, at = s & 1 ? hi[d] : lo[d], n = [-x + 0, -y + 0, -z + 0];
      const P = [[lo[e], lo[f]], [hi[e], lo[f]], [hi[e], hi[f]], [lo[e], hi[f]]].map(([a, b]) => { const p = [0, 0, 0]; p[d] = at; p[e] = a; p[f] = b; return p; });
      const what = this.skin(i, j, k, s);
      // (where it goes on in the next cube: there is air there too, and the same behind it)
      const soft = !what.set ? NONE : SIX.flatMap(([a, b, c], q) => (q >> 1 !== d && this.air(i + a, j + b, k + c) && !this.air(i + a + x, j + b + y, k + c + z) ? [[q >> 1, q & 1 ? hi[q >> 1] : lo[q >> 1]]] : []));
      for (const q of room && d !== 1 ? this.holed(P, d, at, i, j, k) : [P]) put(q, n, null, what, soft);
    }
    // ---- the pieces
    const on = here.length ? SIX.flatMap(([a, b, c], q) => (this.air(i + a, j + b, k + c) ? [[q >> 1, q & 1 ? hi[q >> 1] : lo[q >> 1]]] : [])) : NONE;
    for (const p of here) for (const f of p.faces) {
      let P = f.v;
      for (let d = 0; d < 3 && P; d++) {
        let a = 1e9, b = -1e9;
        for (const q of P) { if (q[d] < a) a = q[d]; if (q[d] > b) b = q[d]; }
        // (one that lies in the plane between two cubes is in the one in front of it)
        if (b - a < 1e-6 && (Math.abs(a - lo[d]) < 1e-6 || Math.abs(a - hi[d]) < 1e-6)) { if (f.n[d] > 0 ? Math.abs(a - lo[d]) > 1e-6 : Math.abs(a - hi[d]) > 1e-6) P = null; continue; }
        if (a >= hi[d] - 1e-6 || b <= lo[d] + 1e-6) { P = null; break; }
        if (a < lo[d]) P = clip(P, d, lo[d], 1);
        if (P && b > hi[d]) P = clip(P, d, hi[d], -1);
      }
      if (P) put(P, f.n, p, f, on);
    }
    return out.length ? out : NONE;
  }
  // what the shell is covered with: side s of cube (i, j, k)
  skin(i, j, k, s) {
    const key = (i & 1023) + 1024 * (k & 1023) + 1048576 * ((j + 512) & 1023) + 1073741824 * (s === 2 ? 0 : s === 3 ? 1 : 2);
    let w = (this.skins ||= new Cache(20000)).get(key);
    if (!w) {
      const I = Math.floor(i / N), K = Math.floor(k / N), [q0, q1] = this.layers(j, j);
      let q = q0;   // (whose cube it is)
      for (let p = q0; p <= q1; p++) if (this.level(I, p, K) <= j) q = p;
      w = this.skins.put(key, this.world.cfg.finish(s === 2 ? 'floor' : s === 3 ? 'ceiling' : 'wall', this.style(I, q, K)));
    }
    return w;
  }
  // numbers that are the same all over a part of the gym (0..1): what its floors are, its colours. (parts of two blocks by two, a layer at a time)
  style(I, q, K) {
    const a = I >> 1, c = K >> 1;
    return { floor: frand(this.seed + 41, a, q, c), scheme: frand(this.seed + 42, Math.floor(I / 3 + q * 0.4), q >> 1, Math.floor(K / 3)), seed: this.seed + 43, q };
  }
  // a piece of a room's outside wall, less the doorway in it
  holed(P, d, at, i, j, k) {
    const side = d === 0 ? 0 : 2;
    for (const m of this.mouths(Math.floor(i / N), Math.floor(k / N), storey(j))) {
      if ((m.side & 2) !== side || Math.abs(m.at - at) > 0.01) continue;
      const u = d === 0 ? 2 : 0, out = [];
      if (P.every((p) => p[u] <= m.a) || P.every((p) => p[u] >= m.b) || P.every((p) => p[1] <= m.y) || P.every((p) => p[1] >= m.y + m.h)) return [P];
      let rest = P;
      for (const [ax, lim, sg] of [[u, m.a, 1], [u, m.b, -1], [1, m.y, 1], [1, m.y + m.h, -1]]) {
        const o = clip(rest, ax, lim, -sg);
        if (o) out.push(o);
        rest = clip(rest, ax, lim, sg);
        if (!rest) return out;
      }
      return out;
    }
    return [P];
  }
  // heights at which the vertical line through (x, z) goes into and out of the solid between y0 and y1
  // (multiples of S): fills out with [floor, ceiling, floor, ceiling ...] of the air on it
  column(x, z, y0, y1, out) {
    const i = Math.floor(x / S), k = Math.floor(z / S);
    out.length = 0;
    for (let j = Math.round(y0 / S), je = Math.round(y1 / S); j < je; j++) {
      if (!this.air(i, j, k) || this.taken(i, j, k)) continue;
      const a = j * S, from = out.length;
      if (from && out[from - 1] === a) out[from - 1] = a + S; else out.push(a, a + S);
      for (const p of this.here(i, j, k)) {
        // (what of this cube's height is inside it, out of the last stretches)
        let lo = a, hi = a + S;
        const P = p.P;
        for (let q = 0; q < P.length && lo < hi; q += 5) {
          const r = P[q + 3] - P[q] * x - P[q + 2] * z, n = P[q + 1];
          if (Math.abs(n) < 1e-9) { if (r < 0) hi = lo; } else if (n > 0) hi = Math.min(hi, r / n); else lo = Math.max(lo, r / n);
        }
        if (hi - lo < 1e-6) continue;
        for (let q = out.length - 2; q >= 0 && out[q + 1] > lo; q -= 2) {
          const f = out[q], c = out[q + 1];
          if (f >= hi) continue;
          if (f < lo && c > hi) out.splice(q + 1, 0, lo, hi); else if (f < lo) out[q + 1] = lo; else if (c > hi) out[q] = hi; else out.splice(q, 2);
        }
      }
    }
    return out;
  }
  // is the straight way from (x, y, z) in direction (dx, dy, dz) (unit) open from t0 to t1 metres along it?
  clear(x, y, z, dx, dy, dz, t0, t1) {
    const o = [x, y, z], d = [dx, dy, dz], c = o.map((v, k) => Math.floor((v + d[k] * t0) / S)), next = [0, 0, 0];
    for (let k = 0; k < 3; k++) next[k] = Math.abs(d[k]) < 1e-9 ? 1e9 : ((c[k] + (d[k] > 0 ? 1 : 0)) * S - o[k]) / d[k];
    for (let t = t0; t < t1;) {
      if (!this.air(c[0], c[1], c[2])) return false;
      const k = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2, e = Math.min(next[k], t1);
      for (const p of this.here(c[0], c[1], c[2])) if (through(p.P, x, y, z, dx, dy, dz, t, e)) return false;
      t = e; c[k] += d[k] > 0 ? 1 : -1; next[k] += S / Math.abs(d[k]);
    }
    return true;
  }
}
// The planes of a piece are five numbers each: the normal (out of it), how far along that it lies, and whether it is a seam (1: what is
// beyond it is another part of the same thing, or solid). How far (x, y, z) is outside it (negative: in it)
export function depth(P, x, y, z) {
  let m = -1e9;
  for (let k = 0; k < P.length; k += 5) { const d = P[k] * x + P[k + 1] * y + P[k + 2] * z - P[k + 3]; if (d > m) m = d; }
  return m;
}
// does the ray go through it for more than a hand's breadth between t0 and t1?
export function through(P, x, y, z, dx, dy, dz, t0, t1) {
  for (let k = 0; k < P.length; k += 5) {
    const s = P[k] * dx + P[k + 1] * dy + P[k + 2] * dz, d = P[k + 3] - P[k] * x - P[k + 1] * y - P[k + 2] * z;
    if (Math.abs(s) < 1e-9) { if (d < 0) return false; } else if (s > 0) { if (d / s < t1) t1 = d / s; } else if (d / s > t0) t0 = d / s;
    if (t1 - t0 < 0.08) return false;
  }
  return true;
}
// Polygon Q (of a face that looks along n, of the piece `own` or the shell) less what piece p covers of it. Where it goes in at a
// face of p it goes a millimetre too far, so that no light comes through between the two, and past a seam p does. Of two that lie in one plane, one goes.
function less(Q, n, p, own) {
  const { P, box: b } = p;
  for (let d = 0; d < 3; d++) if (Q.every((q) => q[d] < b[d] - EPS) || Q.every((q) => q[d] > b[d + 3] + EPS)) return [Q];
  const out = [];
  let rest = Q;
  for (let k = 0; k < P.length; k += 5) {
    const c = P[k] * n[0] + P[k + 1] * n[1] + P[k + 2] * n[2];
    let past = P[k + 4] === 1;
    if (Math.abs(c) > 0.9999 && Math.abs(P[k] * rest[0][0] + P[k + 1] * rest[0][1] + P[k + 2] * rest[0][2] - P[k + 3]) < 2 * EPS) past = c < 0 || !own || p.id < own.id;   // (back to back, they shut each other off)
    const lim = P[k + 3] + (past ? 2 * EPS : -EPS);
    const [o, i] = split(rest, P[k], P[k + 1], P[k + 2], lim);
    if (!i) return [Q];
    if (o) out.push(o);
    rest = i;
  }
  // (it only touches: nothing worth a cut)
  return thin(rest, n) ? [Q] : out;
}
// polygon P cut in two by a plane: what is beyond it, and what is not (null: nothing to speak of)
export function split(P, a, b, c, lim) {
  let far = -1e9, near = 1e9;
  const D = P.map((p) => { const d = a * p[0] + b * p[1] + c * p[2] - lim; if (d > far) far = d; if (d < near) near = d; return d; });
  if (far < 1e-5) return [null, P];
  if (near > -1e-5) return [P, null];
  const O = [], I = [];
  for (let i = 0; i < P.length; i++) {
    const j = (i + 1) % P.length, p = P[i], q = P[j];
    if (D[i] >= 0) O.push(p);
    if (D[i] <= 0) I.push(p);
    if ((D[i] > 0 && D[j] < 0) || (D[i] < 0 && D[j] > 0)) { const t = D[i] / (D[i] - D[j]), m = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]; O.push(m); I.push(m); }
  }
  return [O.length > 2 ? O : null, I.length > 2 ? I : null];
}
// is there nothing of it but a line? (five millimetres)
function thin(P, n) {
  let s = 0;
  const [a] = P;
  for (let i = 2; i < P.length; i++) {
    const b = P[i - 1], c = P[i], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    s += (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2];
  }
  let l = 0;
  for (const p of P) l = Math.max(l, Math.hypot(p[0] - a[0], p[1] - a[1], p[2] - a[2]));
  return Math.abs(s) / 2 < 5e-3 * l || l < 0.01;
}
// a polygon turned to be counter-clockwise seen from the side n points to
export function wound(P, n) {
  let s = 0;
  const [a] = P;
  for (let i = 2; i < P.length; i++) {
    const b = P[i - 1], c = P[i], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    s += (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2];
  }
  return s < 0 ? P.slice().reverse() : P;
}
// the part of polygon P where axis `ax` is over (sg 1) or under (sg -1) `lim`; null if there is none to speak of
function clip(P, ax, lim, sg) {
  const out = [];
  let most = 0;
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], da = (a[ax] - lim) * sg, db = (b[ax] - lim) * sg;
    if (da >= 0) out.push(a);
    if (da > most) most = da;
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const t = da / (da - db), p = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * t); p[ax] = lim; out.push(p); }
  }
  return out.length >= 3 && most > 1e-4 ? out : null;
}
