// The climbing gym: rock with no end to it, up and down as much as sideways. It is not made of
// cells but of a value at every point of a lattice S metres apart (positive in the air, negative
// in the rock, about as many metres as it is from the surface). Every cube of the lattice is cut
// into six tetrahedra, all the same way, and the value is linear inside each: so the surface is
// made of flat faces, at any angle, that meet exactly, and everything that needs it (the mesher,
// the body, the hands, the creature) works on the same faces.
//
// What the values are, from the bottom of the pile to the top:
//   halls     every 24 m cube has one: the inside of a handful of random planes, so big flat walls
//             that lean any way at all; most run into their neighbours, and what is left over
//             between them is the rock. Whether they are wide, tall, low or broken up changes slowly
//             from place to place, over height as much as across (`character`)
//   blocks    fins, pillars, wedges and ledges growing out of the walls of a hall
//   broken    halls whose walls are many small panels at odds with one another instead of a few big ones
//   beams     rock that is always there, along the edges of every other cube, so that it all hangs
//             together, tied to the rooms
//   tubes     air that is always there, from the middle of every cube to the middle of the next, so
//             that there is a way from anywhere to anywhere
//   shelves   leaning slabs across the air wherever there would be a long way to fall (`shelf`)
//   landings  level ground, and room over it, in front of every doorway into the rooms
//   vents     a narrow way up past a floor of rooms, where all of that would have stopped up the gym between them
//
// The level's rooms (arch-sports.js) are set in this: the cubes round each are taken (`taken`), and
// where air comes up against one the face of the box closes it off, but for the doorway.
//
// The rule that makes it all passable: a face is either level enough to walk on (WALK_NY) or has
// holds on it. Since the air is one piece and so is the rock, the surface between them is one piece
// too, and someone who can walk and climb can get to all of it, and out of all of it.
//
// Pure (no three.js, no DOM): it runs in the worker, on the main thread and in Node.
import { hash, frand, makeRng } from './rng.js';
import { B, CELL, WALK_NY, FLOOR, FLOOR_LOW } from './genlib.js';

export const S = 3;               // metres between the points of the lattice
export const N = 8;               // lattice cubes to a side of a block (and of a chunk)
export const SIDE = B * CELL;     // 24 m
const storey = (j) => Math.floor((j * S - FLOOR_LOW) / FLOOR);   // the floor lattice cube j is on
const TUBE = 4.7, BEAM = 3.3, VENT = 3.3;     // radius
const PLATE = 24, PITCH = 17, SHELF = 1.65, OVER = 3, DROP = 16;   // the shelves: see `shelf` (DROP: how much air there has to be for one)
const NEAR = 0.08;                // no value is closer to nothing than this (or a face could be a sliver)
const mod = (a, n) => ((a % n) + n) % n;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// What has been worked out, by three whole numbers (of a cube, a block, a point: up to 32767 either way). No more
// than about `most` of them: past that the third that came first goes. Everything in the gym asks for what is two or three
// cubes round it, so a cache smaller than all that is in use at a time would do the same work many times over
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
function noise3(seed, x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  let u = x - X, v = y - Y, w = z - Z;
  u *= u * (3 - 2 * u); v *= v * (3 - 2 * v); w *= w * (3 - 2 * w);
  let s = 0;
  for (let k = 0; k < 8; k++) s += frand(seed, X + (k & 1), Y + ((k >> 1) & 1), Z + (k >> 2)) * (k & 1 ? u : 1 - u) * (k & 2 ? v : 1 - v) * (k & 4 ? w : 1 - w);
  return s * 2 - 1;
}
// distance from (x, y, z) to the segment s = [ax, ay, az, bx, by, bz]
function toSegment(s, x, y, z) {
  const dx = s[3] - s[0], dy = s[4] - s[1], dz = s[5] - s[2], l = dx * dx + dy * dy + dz * dz;
  const t = l ? clamp(((x - s[0]) * dx + (y - s[1]) * dy + (z - s[2]) * dz) / l, 0, 1) : 0;
  const u = x - s[0] - dx * t, v = y - s[1] - dy * t, w = z - s[2] - dz * t;
  return Math.sqrt(u * u + v * v + w * w);
}
// the inside of a set of planes [nx, ny, nz, d, ...]: how far in (x, y, z) is (negative: out)
function inside(P, x, y, z, least) {
  let m = 1e9;
  for (let k = 0; k < P.length; k += 4) {
    const d = P[k + 3] - P[k] * x - P[k + 1] * y - P[k + 2] * z;
    if (d < m) { m = d; if (m < least) return m; }
  }
  return m;
}
// at every point of a cube of N^3 with its low corner at (X0, Y0, Z0): the air inside the planes P goes into
// its values V or, if `rock`, the rock inside them does
function put(V, X0, Y0, Z0, P, rock) {
  const n = P.length, h = (N - 1) * S / 2, mx = X0 + h, my = Y0 + h, mz = Z0 + h;
  // most of these are nowhere near most cubes: is there a plane that all of it is behind? And the one that
  // it is furthest behind settles most of the points that are left, so that is the one to try first
  let least = 1e9, w = 0, low = 1e9;
  for (let q = 0; q < V.length; q++) { const v = rock ? -V[q] : V[q]; if (v < least) least = v; }
  for (let k = 0; k < n; k += 4) {
    const d = P[k + 3] - P[k] * mx - P[k + 1] * my - P[k + 2] * mz;
    if (d + h * (Math.abs(P[k]) + Math.abs(P[k + 1]) + Math.abs(P[k + 2])) < least - 1e-3) return;
    if (d < low) { low = d; w = k; }
  }
  for (let c = 0, q = 0; c < N; c++) for (let b = 0; b < N; b++) for (let a = 0; a < N; a++, q++) {
    const x = X0 + a * S, y = Y0 + b * S, z = Z0 + c * S, v = rock ? -V[q] : V[q];
    let m = P[w + 3] - P[w] * x - P[w + 1] * y - P[w + 2] * z;
    for (let k = 0; k < n && m > v; k += 4) {
      const d = P[k + 3] - P[k] * x - P[k + 1] * y - P[k + 2] * z;
      if (d < m) m = d;
    }
    if (m > v) V[q] = rock ? -m : m;
  }
}
// n directions spread evenly over the sphere, turned at random and shaken a little
function directions(r, n, shake) {
  const out = [], a0 = r() * 7, g = Math.PI * (3 - Math.sqrt(5));
  const yaw = r() * 2 * Math.PI, tip = Math.acos(2 * r() - 1), cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tip), st = Math.sin(tip);
  for (let k = 0; k < n; k++) {
    let y = 1 - 2 * (k + 0.5) / n;
    const q = Math.sqrt(1 - y * y), a = a0 + g * k;
    let x = q * Math.cos(a) + shake * (r() - 0.5), z = q * Math.sin(a) + shake * (r() - 0.5);
    y += shake * (r() - 0.5);
    [y, z] = [y * ct - z * st, y * st + z * ct];
    [x, z] = [x * cy - z * sy, x * sy + z * cy];
    const l = Math.hypot(x, y, z);
    out.push([x / l, y / l, z / l]);
  }
  return out;
}

// the six tetrahedra of a cube: from its low corner to its high one, an axis at a time
const PATHS = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
const TETS = PATHS.map((p) => [0, 1 << p[0], (1 << p[0]) | (1 << p[1]), 7]);   // corners as bits x 1, y 2, z 4
const SIX = [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]];
const NONE = Object.freeze([]);

export class Rock {
  constructor(world) {
    this.world = world; this.seed = hash(world.seed, 401);
    this.blocks = new Cache(2500); this.raw = new Cache(4000); this.talls = new Cache(4000); this.shut = new Cache(2500); this.vented = new Cache(2000); this.parts = new Cache(12000);   // of cubes of 24 m
    this.boxes = new Cache(20000); this.doors = new Cache(20000);   // of blocks of the floors
    this.plates = new Cache(20000); this.cubes = new Cache(60000);
    this.lk = NaN; this.lb = null;
  }
  // the floor of the level height y is on (worldgen.js `floor`)
  floorAt(y) { return Math.floor((y - FLOOR_LOW) / FLOOR); }
  // is block column (bi, bj) gym, at the height of the rooms of floor L? (above and below them everything is)
  isRock(bi, bj, L = 0) { return this.world.floor(L).zoneAt(bi, bj).arch === 'climbing'; }

  // ---------------------------------------------------------------- the rooms
  // the lattice cubes from [0] up to (not including) [1] over block (bi, bj) that a room of floor L has taken;
  // null if it is all rock. (A zone has no walls of its own to the east and south: its neighbour there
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

  // ---------------------------------------------------------------- what cube (I, J, K) of 24 m puts in
  // how it is here: 0 wide halls, 1 tall ones, 2 low galleries, 3 broken up into small panels (slowly changing)
  character(I, J, K) {
    const a = noise3(this.seed + 1, I / 2.6, J / 2.2, K / 2.6), b = noise3(this.seed + 2, I / 2.6 + 9, J / 2.2, K / 2.6);
    return a > 0.22 ? 1 : a < -0.3 ? 3 : b > 0.25 ? 2 : 0;
  }
  // (it stays CLEAR of the hubs of the beams: 24 m apart, half a cube off, so jitter 3 and 1.2 leave them 7.8 m)
  hub(I, J, K) {
    const h = (n) => (frand(this.seed + 3, I * 4 + n, J, K) - 0.5) * 6;
    return [(I + 0.5) * SIDE + h(0), (J + 0.5) * SIDE + h(1), (K + 0.5) * SIDE + h(2)];
  }
  // is there air at the hub (no room there)?
  free(I, J, K) {
    const y = this.hub(I, J, K)[1];
    for (let L = this.floorAt(y - 6); L <= this.floorAt(y + 6); L++) { const b = this.box(I, K, L); if (b && y + 6 >= b[0] * S && y - 6 <= b[1] * S) return false; }
    return true;
  }
  part(I, J, K) {
    const key = keyOf(I, J, K);
    return this.parts.get(key) || this.parts.put(key, { hall: this._hall(I, J, K), solids: null });
  }
  _hall(I, J, K) {
    const r = makeRng(hash(this.seed + 5, I, J, K)), how = this.character(I, J, K);
    const R = how === 1 ? r.range(12, 17) : how === 2 ? r.range(11, 16) : how === 3 ? r.range(8.5, 11.5) : r.range(13, 20);
    const sx = how === 2 ? r.range(1.1, 1.6) : how === 1 ? r.range(0.75, 1) : r.range(0.85, 1.25), sy = how === 1 ? r.range(1.4, 1.9) : how === 2 ? r.range(0.5, 0.7) : r.range(0.75, 1.1), sz = how === 2 ? r.range(1.1, 1.6) : how === 1 ? r.range(0.75, 1) : r.range(0.85, 1.25);
    const c = [(I + 0.5) * SIDE + r.range(-6, 6), (J + 0.5) * SIDE + r.range(-6, 6), (K + 0.5) * SIDE + r.range(-6, 6)];
    const P = [], faces = [], dirs = directions(r, r.int(8, 13), 0.5);
    // most have level ground somewhere at the bottom
    if (r() < 0.75) { let low = 0; dirs.forEach((d, k) => { if (d[1] < dirs[low][1]) low = k; }); dirs[low] = [0, -1, 0]; }
    for (const [x, y, z] of dirs) {
      const flat = y === -1, a = x / sx, b = y / sy, e = z / sz, l = Math.hypot(a, b, e);
      let d = R * r.range(0.72, 1.2) / l;
      if (flat) d = R * sy * r.range(0.45, 0.8);
      const n = [a / l, b / l, e / l];
      faces.push([n, d]);
      P.push(n[0], n[1], n[2], d + n[0] * c[0] + n[1] * c[1] + n[2] * c[2]);
    }
    return { P: Float64Array.from(P), c, faces, reach: Math.min(R * 1.75, 34), R, how };
  }
  // the halls alone, at one point
  halls(x, y, z) {
    const I = Math.floor(x / SIDE), J = Math.floor(y / SIDE), K = Math.floor(z / SIDE);
    let v = -12;
    for (let c = K - 1; c <= K + 1; c++) for (let b = J - 1; b <= J + 1; b++) for (let a = I - 1; a <= I + 1; a++) v = Math.max(v, inside(this.part(a, b, c).hall.P, x, y, z, v));
    return v;
  }
  // rock standing in the hall of a cube, all of it growing out of one of its walls
  solids(I, J, K) {
    const p = this.part(I, J, K);
    if (p.solids) return p.solids;
    const out = (p.solids = []), r = makeRng(hash(this.seed + 6, I, J, K)), { c, faces, R, how } = p.hall;
    for (let t = how === 3 ? r.int(0, 2) : r.int(2, 5); t > 0; t--) {
      const [n, d] = r.pick(faces), kind = r.weighted([['wedge', 40], ['fin', 28], ['ledge', 24], ['pillar', how === 3 ? 4 : 14]]);
      // somewhere on that wall
      let u = [r() - 0.5, r() - 0.5, r() - 0.5];
      const un = u[0] * n[0] + u[1] * n[1] + u[2] * n[2];
      u = u.map((v, k) => (v - un * n[k]) * R * 1.1);
      const q = c.map((v, k) => v + n[k] * d + u[k]);
      if (this.halls(q[0] + n[0] * 2.5, q[1] + n[1] * 2.5, q[2] + n[2] * 2.5) > -0.8) continue;   // (there is no wall there any more)
      const P = [], add = (a, e) => { const l = Math.hypot(a[0], a[1], a[2]); a = a.map((v) => v / l); P.push(a[0], a[1], a[2], e + a[0] * q[0] + a[1] * q[1] + a[2] * q[2]); };
      let far;
      if (kind === 'pillar') {   // right across the hall, leaning
        const ax = n.map((v) => -v + r.range(-0.35, 0.35)), l = Math.hypot(...ax), A = ax.map((v) => v / l), w = r.range(2.3, 4.2), m = r.int(4, 6);
        const e1 = Math.abs(A[1]) < 0.8 ? [A[2], 0, -A[0]] : [1, 0, 0], f = Math.hypot(...e1), E = e1.map((v) => v / f), F = [A[1] * E[2] - A[2] * E[1], A[2] * E[0] - A[0] * E[2], A[0] * E[1] - A[1] * E[0]], a0 = r() * 7;
        for (let k = 0; k < m; k++) { const a = a0 + (k + r.range(-0.2, 0.2)) * 2 * Math.PI / m; add(E.map((v, i) => v * Math.cos(a) + F[i] * Math.sin(a) + A[i] * r.range(-0.12, 0.12)), w); }
        far = 2.6 * R; add(A, far); add(A.map((v) => -v), 6);
      } else {
        const size = kind === 'fin' ? r.range(6, 11) : r.range(3.8, 8);
        for (const e of directions(r, r.int(6, 9), 0.6)) add(e, size * r.range(0.6, 1.05));
        if (kind === 'fin') { const w = r.range(1.7, 2.6), e = [r() - 0.5, r.range(-0.3, 0.3), r() - 0.5]; add(e, w); add(e.map((v) => -v), w); }
        if (kind === 'ledge') { add([0, 1, 0], r.range(0.2, 2.5)); add([r.range(-0.3, 0.3), -1, r.range(-0.3, 0.3)], r.range(1.8, 4)); } else if (r() < 0.3) add([0, 1, 0], size * r.range(0.3, 0.7));
        far = size * 1.7;
      }
      out.push({ P: Float64Array.from(P), q, far });
    }
    return out;
  }
  // ---- what is always there
  // does a room of floor L stand on any of the four blocks round the corner (I, K)?
  touched(I, K, L) { return !this.isRock(I - 1, K - 1, L) || !this.isRock(I, K - 1, L) || !this.isRock(I - 1, K, L) || !this.isRock(I, K, L); }
  // the beams' corner (I, J, K): the low corner of that cube
  knot(I, J, K) {
    const L = J * SIDE / FLOOR, s = L === Math.floor(L) && this.touched(I, K, L) ? 0 : 2.4, h = (n) => (frand(this.seed + 4, I * 4 + n, J, K) - 0.5) * s;
    return [I * SIDE + h(0), J * SIDE + h(1), K * SIDE + h(2)];
  }
  // is there a beam from corner (I, J, K) on along axis `d` to the next?
  beam(I, J, K, d) {
    const i = I & 1, j = J & 1, k = K & 1, L = Math.ceil(J * SIDE / FLOOR), mid = L * FLOOR === J * SIDE;   // (floor L's rooms are tied on at its middle, to everything over and under it)
    if (d === 1) return (!i && !k) || this.touched(I, K, L);
    if (d === 0) return (!j && !k) || (mid && (this.touched(I, K, L) || this.touched(I + 1, K, L)));
    return (!i && !j) || (mid && (this.touched(I, K, L) || this.touched(I, K + 1, L)));
  }

  // ---------------------------------------------------------------- the values
  // the N^3 points of cube (I, J, K) of 24 m, x fastest, then y, then z
  block(I, J, K) {
    const key = keyOf(I, J, K);
    if (key === this.lk) return this.lb;
    const v = this.blocks.get(key) || this.blocks.put(key, this._vented(I, J, K));
    this.lk = key; this.lb = v;
    return v;
  }
  // the way up from the hub of cube (I, J - 1, K) to the hub over it: an S, so that nothing falls far down it
  // (it goes through the middle of the plane between them: the beams run along the edges)
  climb(I, J, K) {
    const h = hash(this.seed + 9, I, J, K), w = h & 1 ? 6.8 : -6.8, x = (I + 0.5) * SIDE, y = J * SIDE, z = (K + 0.5) * SIDE;
    const e = h & 2 ? [[x + w, y - 6.5, z], [x - w, y + 6.5, z]] : [[x, y - 6.5, z + w], [x, y + 6.5, z - w]];
    const P = [this.hub(I, J - 1, K), ...e, this.hub(I, J, K)];
    return [0, 1, 2].map((k) => [...P[k], ...P[k + 1]]);
  }
  // Nobody falls further than PITCH or so. The plan is in six-sided plates about PLATE across, and over
  // each of them, wherever there would be a long way down, a shelf stands in the air every PITCH metres,
  // tilted this way or that; those of the plates next to it are a third of that higher or lower, so there is
  // always a way past. They reach OVER metres over the edges of their plates: every vertical line meets
  // one. How far (x, y, z) is from the nearest (negative: in it; { near, best }: `around` (x, z)):
  shelf(x, y, z, { near, best }) {
    let v = 1e9;
    for (const p of near) {
      const [q, r, cx, cz, d] = p, out = p === best ? -9 : (d - best[4]) / (2 * Math.hypot(cx - best[2], cz - best[3])) - OVER;
      if (out > 4 || out > v) continue;
      const y0 = this.first(q, r), n = Math.round((y - y0) / PITCH);
      const h = (k) => frand(this.seed + 32 + k, q, r, n), a = h(1) * 2 * Math.PI, t = (h(0) < 0.3 ? 0.05 : 0.25) * (0.4 + 0.6 * h(2));
      v = Math.min(v, Math.max(out, Math.abs(y0 + n * PITCH + t * ((x - cx) * Math.cos(a) + (z - cz) * Math.sin(a)) - y) - SHELF));
    }
    return v;
  }
  // the doorways whose level ground reaches into cube (I, J, K)
  landings(I, J, K) {
    const out = [];
    for (let L = this.floorAt(J * SIDE - 14); L <= this.floorAt(J * SIDE + SIDE + 9); L++) for (let c = K - 1; c <= K + 1; c++) for (let a = I - 1; a <= I + 1; a++) out.push(...this.mouths(a, c, L));
    return out;
  }
  // level ground in front of the doors `land`: 12 m wide, 3 to 6 m deep, with 9 m of air over it and then a canopy
  // (or whoever lets go high over it has all that to fall). The ground and the canopy both go on for another
  // step of the lattice where there is nothing: or there would be a way down past their edges
  level(V, I, J, K, land) {
    for (const air of [false, true]) for (const m of land) {
      if (m.y - 5 > (J + 1) * SIDE || m.y + 13 < J * SIDE) continue;
      // (only the two cubes either side of the wall it is in come near it)
      const across = m.side < 2 ? I : K, beside = m.side < 2 ? K : I, wall = Math.round(m.at / SIDE);
      if (Math.floor((m.a + 0.01) / SIDE) !== beside || (across !== wall && across !== wall - 1)) continue;
      for (let c = 0, q = 0; c < N; c++) for (let b = 0; b < N; b++) for (let a = 0; a < N; a++, q++) {
        const x = I * SIDE + a * S, z = K * SIDE + c * S, y0 = J * SIDE + b * S - m.y;
        if (y0 < -4.6 || y0 >= 12) continue;
        const [e, t] = m.side < 2 ? [x, z] : [z, x], out = Math.round((m.side & 1 ? m.at - e : e - m.at) / S), mid = Math.abs(t - (Math.floor(t / SIDE) * SIDE + 12));
        if (Math.floor((m.a + 0.01) / SIDE) !== Math.floor(t / SIDE) || out < 0) continue;
        if (air) { if (y0 < 9 && ((out < 2 && mid < 6.1) || (out === 2 && mid < 3.1))) V[q] = Math.min(y0, 3); }
        else if (out < 4 && mid < 9.1 && (y0 >= 9 || (y0 < 0 && y0 >= -S))) V[q] = Math.min(V[q], y0 < 0 ? y0 : -1.2);
      }
    }
  }
  // the values before the shelves
  block0(I, J, K) {
    const key = keyOf(I, J, K);
    return this.raw.get(key) || this.raw.put(key, this._block(I, J, K));
  }
  // where in cube (I, J, K) the air goes on for DROP metres or more, up and down (a bit for every height)
  tall(I, J, K) {
    const key = keyOf(I, J, K);
    let t = this.talls.get(key);
    if (t) return t;
    t = new Uint8Array(N * N);
    const mid = this.block0(I, J, K), over = this.block0(I, J + 1, K), under = this.block0(I, J - 1, K), run = new Float32Array(3 * N);
    const boxes = [];
    for (let L = storey((J - 1) * N); L <= storey((J + 2) * N); L++) { const b = this.box(I, K, L); if (b) boxes.push(b); }
    for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) { const q = i + j * N + k * N * N; run[j] = under[q]; run[j + N] = mid[q]; run[j + 2 * N] = over[q]; }
      for (const b of boxes) for (let j = Math.max(0, b[0] + 1 - (J - 1) * N); j < Math.min(3 * N, b[1] - (J - 1) * N); j++) run[j] = -1;
      for (let j = N; j < 2 * N; j++) {
        if (run[j] <= 0) continue;
        let a = j, b = j;
        while (a > 0 && j - a < 7 && run[a - 1] > 0) a--;
        while (b < 3 * N - 1 && b - j < 7 && run[b + 1] > 0) b++;
        if ((b - a + 1) * S >= DROP) t[i + k * N] |= 1 << (j - N);
      }
    }
    return this.talls.put(key, t);
  }
  _shelved(I, J, K) {
    const V = this.block0(I, J, K).slice(), T = [];
    for (let c = -1; c <= 1; c++) for (let a = -1; a <= 1; a++) T.push(this.tall(I + a, J, K + c));
    const tall = (i, k) => T[(i < 0 ? 0 : i < N ? 1 : 2) + 3 * (k < 0 ? 0 : k < N ? 1 : 2)][((i + N) % N) + ((k + N) % N) * N];
    for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) {
      // (or beside it: or there would be a way down between the two)
      let m = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) m |= tall(i + a, k + b);
      const x = I * SIDE + i * S, z = K * SIDE + k * S, plates = m ? this.around(x, z) : null;
      if (m) for (let j = 0; j < N; j++) {
        const q = i + j * N + k * N * N;
        if (!(m >> j & 1) || V[q] <= 0) continue;
        const d = this.shelf(x, J * SIDE + j * S, z, plates);
        if (d < V[q]) V[q] = d;
      }
    }
    this.level(V, I, J, K, this.landings(I, J, K));
    for (let q = 0; q < V.length; q++) if (Math.abs(V[q]) < NEAR) V[q] = V[q] < 0 ? -NEAR : NEAR;
    return V;
  }
  // the values with everything in them but the vents
  shelved(I, J, K) {
    const key = keyOf(I, J, K);
    return this.shut.get(key) || this.shut.put(key, this._shelved(I, J, K));
  }
  _vented(I, J, K) {
    let V = this.shelved(I, J, K), own = false;
    for (let L = Math.floor(J / 2); L <= Math.floor((J + 1) / 2); L++) {   // (a floor's vents are in cubes 2L - 1 to 2L + 1)
      const segs = this.isRock(I, K, L) ? this.vents(I >> 1, K >> 1, L).get(I + ',' + K) : null;
      if (segs) { if (!own) { V = V.slice(); own = true; } this.bore(V, I, J, K, L, segs); }
    }
    return V;
  }
  // Gym comes up between the rooms in groups of 2x2 blocks, some with rooms all round them, and there the ground before
  // the doors and a shelf or two can stop up the whole of it. So for each group and floor somebody goes through the air of it, from
  // under the rooms to over them and to every doorway. Most have nothing wrong with them; the rest get a
  // vent, cut last of all: a narrow bent way up through one of the blocks, whichever leaves the least to fall down,
  // and one to every doorway that is still cut off. Block -> its pieces.
  vents(gi, gk, L) {
    const key = keyOf(gi, L, gk);
    let out = this.vented.get(key);
    if (out) return out;
    out = new Map();
    const blocks = [0, 1, 2, 3].map((q) => [2 * gi + (q & 1), 2 * gk + (q >> 1)]).filter(([i, k]) => this.isRock(i, k, L)), M = 2 * N, H = 3 * N, UP = 2 * N + 2, J = 2 * L - 1;
    const doors = blocks.flatMap(([i, k]) => this.mouths(i, k, L).map((m) => ({ i, k, m })));
    const cubes = (i, k) => [0, 1, 2].map((j) => this.shelved(i, J + j, k)), rest = new Map(blocks.map(([i, k]) => [i + ',' + k, cubes(i, k)]));
    // from the middle of the cubes under the rooms: { top: is there a way over them, lost: the doorways it does not come to }
    const go = (cut) => {
      const A = new Uint8Array(M * M * H), Q = [];
      for (const [i, k] of blocks) (cut.get(i + ',' + k) || rest.get(i + ',' + k)).forEach((V, j) => { for (let q = 0; q < V.length; q++) if (V[q] > 0) A[(i & 1) * N + q % N + ((k & 1) * N + ((q / N / N) | 0)) * M + (j * N + ((q / N) | 0) % N) * M * M] = 1; });
      let top = false;
      const see = (x, y, z) => { if (x < 0 || y < 2 || z < 0 || x >= M || y > UP || z >= M) return; const q = x + z * M + y * M * M; if (A[q] === 1) { A[q] = 2; Q.push(q); if (y === UP) top = true; } };
      for (let z = 0; z < M; z++) for (let x = 0; x < M; x++) see(x, 2, z);
      while (Q.length) { const q = Q.pop(), x = q % M, z = ((q / M) | 0) % M, y = (q / M / M) | 0; for (const [a, b, c] of SIX) see(x + a, y + b, z + c); }
      const lost = doors.filter(({ m }) => {
        const t = Math.round((m.a + m.b) / 2 / S), u = Math.round(m.at / S) + (m.side & 1 ? -1 : 1), y = Math.ceil(m.y / S) - J * N, [x, z] = m.side < 2 ? [u, t] : [t, u];
        return A[mod(x, M) + mod(z, M) * M + y * M * M] !== 2;
      });
      return { top, lost };
    };
    const add = (o, i, k, segs) => { const q = i + ',' + k; o.set(q, [...(o.get(q) || []), ...segs]); return o; };
    const cut = (o) => new Map([...o].map(([q, segs]) => { const [i, k] = q.split(',').map(Number); return [q, rest.get(q).map((V, j) => this.bore(V.slice(), i, J + j, k, L, segs))]; }));
    const toDoors = (o, lost) => { for (const { i, k, m } of lost) { const t = (m.a + m.b) / 2, u = m.at + (m.side & 1 ? -5 : 5), y = m.y + 2.8; add(o, i, k, [[m.side < 2 ? u : t, y, m.side < 2 ? t : u, ...this.hub(i, Math.floor(y / SIDE), k)]]); } return o; };
    const now = go(new Map());
    if (!now.top) {
      let least = 1e9;
      // (past the plane between the first two cubes, the next, or both)
      for (const [i, k] of blocks) for (let h = 0; h < 24; h++) {
        const x = (i + 0.5) * SIDE, z = (k + 0.5) * SIDE, w = (h & 1 ? 1 : -1) * (h < 12 ? 4 : 7), segs = [];
        for (const p of [0, 1]) if ((h >> 2) % 3 !== p) {
          const y = (J + 1 + p) * SIDE, P = [this.hub(i, J + p, k), ...(h & 2 ? [[x + w, y - 6.5, z], [x - w, y + 6.5, z]] : [[x, y - 6.5, z + w], [x, y + 6.5, z - w]]), this.hub(i, J + p + 1, k)];
          for (let q = 0; q < 3; q++) segs.push([...P[q], ...P[q + 1]]);
        }
        const o = add(new Map(), i, k, segs), got = go(cut(o));
        toDoors(o, got.lost);
        const pile = [this.shelved(i, J - 1, k), ...cut(o).get(i + ',' + k), this.shelved(i, J + 3, k)];
        let far = got.top ? 0 : 100;   // the longest way down in it, in steps of the lattice
        for (let q = 0; q < N * N; q++) for (let j = 0, n = 0; j < 5 * N; j++) { n = pile[j >> 3][q % N + (j & 7) * N + ((q / N) | 0) * N * N] > 0 ? n + 1 : 0; far = Math.max(far, n); }
        if (far < least) { least = far; out = o; }
      }
    } else if (now.lost.length) toDoors(out, now.lost);
    return this.vented.put(key, out);
  }
  // cut `segs` through the values V of a cube, all but the ground before the doors and the canopies over it
  bore(V, I, J, K, L, segs) {
    const doors = this.mouths(I, K, L);
    for (let q = 0; q < V.length; q++) {
      const x = I * SIDE + q % N * S, y = J * SIDE + ((q / N) | 0) % N * S, z = K * SIDE + ((q / N / N) | 0) * S;
      let v = V[q];
      for (const s of segs) v = Math.max(v, VENT - toSegment(s, x, y, z));
      if (v <= V[q] || v <= 0) continue;
      if (doors.some((m) => { const [e, t] = m.side < 2 ? [x, z] : [z, x], up = y - m.y; return Math.abs(e - m.at) < 2.5 * S && Math.abs(t - (Math.floor(t / SIDE) * SIDE + 12)) < 9.1 && ((up < 0 && up >= -S) || (up >= 9 && up < 12)); })) continue;
      V[q] = Math.max(v, NEAR);
    }
    return V;
  }
  // the values of a cube that somebody else has worked out (the worker, for the main thread)
  know(I, J, K, V) { this.blocks.put(keyOf(I, J, K), V); this.lk = NaN; }
  _block(I, J, K) {
    const V = new Float32Array(N * N * N).fill(-12), X0 = I * SIDE, Y0 = J * SIDE, Z0 = K * SIDE, mx = X0 + 10.5, my = Y0 + 10.5, mz = Z0 + 10.5, HALF = 18.2;
    const rocks = [];
    let rough = 0;
    for (let c = K - 1; c <= K + 1; c++) for (let b = J - 1; b <= J + 1; b++) for (let a = I - 1; a <= I + 1; a++) {
      const h = this.part(a, b, c).hall;
      if (h.how === 3) rough++;
      if (Math.hypot(h.c[0] - mx, h.c[1] - my, h.c[2] - mz) < h.reach + HALF + 4) put(V, X0, Y0, Z0, h.P, false);
    }
    for (let c = K - 2; c <= K + 2; c++) for (let b = J - 2; b <= J + 2; b++) for (let a = I - 2; a <= I + 2; a++) for (const s of this.solids(a, b, c)) if (Math.hypot(s.q[0] - mx, s.q[1] - my, s.q[2] - mz) < s.far + HALF) rocks.push(s);
    for (const s of rocks) put(V, X0, Y0, Z0, s.P, true);
    if (rough) for (let q = 0; q < V.length; q++) {
      const x = X0 + q % N * S, y = Y0 + ((q / N) | 0) % N * S, z = Z0 + ((q / N / N) | 0) * S;
      const m = clamp(-0.15 - noise3(this.seed + 1, (x / SIDE - 0.5) / 2.6, (y / SIDE - 0.5) / 2.2, (z / SIDE - 0.5) / 2.6), 0, 0.3) / 0.3;
      if (m > 0) V[q] += m * 2.4 * noise3(this.seed + 7, x / 8.5, y / 8.5, z / 8.5);
    }
    // the beams, the tubes
    const segs = [], tubes = [], AX = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    for (let c = K - 1; c <= K + 1; c++) for (let b = J - 1; b <= J + 1; b++) for (let a = I - 1; a <= I + 1; a++) AX.forEach(([x, y, z], d) => {
      if (this.beam(a, b, c, d)) segs.push([...this.knot(a, b, c), ...this.knot(a + x, b + y, c + z)]);
      if (!this.free(a, b, c) || !this.free(a + x, b + y, c + z)) return;
      if (d === 1) tubes.push(...this.climb(a, b + 1, c)); else tubes.push([...this.hub(a, b, c), ...this.hub(a + x, b + y, c + z)]);
    });
    const land = [];
    for (let L = this.floorAt(J * SIDE - 32); L <= this.floorAt(J * SIDE + 56); L++) for (let c = K - 1; c <= K + 1; c++) for (let a = I - 1; a <= I + 1; a++) for (const m of this.mouths(a, c, L)) {
      land.push(m);
      // (from the landing to the middle of the cube it is in)
      const t = (m.a + m.b) / 2, u = m.at + (m.side & 1 ? -5 : 5), y = m.y + 2.8;
      tubes.push([m.side < 2 ? u : t, y, m.side < 2 ? t : u, ...this.hub(a, Math.floor(y / SIDE), c)]);
    }
    const close = (s) => toSegment(s, mx, my, mz) < HALF + 6;
    // (only the points no further than `pad` from the box round it)
    const along = (s, pad, f) => {
      const lo = (k, o) => Math.max(0, Math.ceil((Math.min(s[k], s[k + 3]) - pad - o) / S)), hi = (k, o) => Math.min(N - 1, Math.floor((Math.max(s[k], s[k + 3]) + pad - o) / S));
      const a0 = lo(0, X0), a1 = hi(0, X0), b0 = lo(1, Y0), b1 = hi(1, Y0), c0 = lo(2, Z0), c1 = hi(2, Z0);
      for (let c = c0; c <= c1; c++) for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) f(a + b * N + c * N * N, X0 + a * S, Y0 + b * S, Z0 + c * S);
    };
    for (const s of segs) if (close(s)) along(s, 8, (q, x, y, z) => { const w = toSegment(s, x, y, z); if (w < 8 && w - BEAM - 1.6 < V[q]) V[q] = Math.min(V[q], w - BEAM - 1.6 * Math.max(0, noise3(this.seed + 8, x / 13, y / 13, z / 13))); });
    for (const s of tubes) if (close(s)) along(s, TUBE + 12, (q, x, y, z) => { const w = TUBE - toSegment(s, x, y, z); if (w > V[q]) V[q] = w; });
    this.level(V, I, J, K, land);
    for (let q = 0; q < V.length; q++) if (Math.abs(V[q]) < NEAR) V[q] = V[q] < 0 ? -NEAR : NEAR;
    return V;
  }
  // the value at point (i, j, k) of the lattice, whatever is built there
  at(i, j, k) { return this.block(Math.floor(i / N), Math.floor(j / N), Math.floor(k / N))[mod(i, N) + mod(j, N) * N + mod(k, N) * N * N]; }

  // ---------------------------------------------------------------- what everyone asks
  // > 0: air of the gym, this many metres from the rock or so; < 0: rock, or a room's walls
  value(x, y, z) {
    const X = x / S, Y = y / S, Z = z / S, i = Math.floor(X), j = Math.floor(Y), k = Math.floor(Z);
    if (this.taken(i, j, k)) return -S;
    const f = [X - i, Y - j, Z - k];
    let a = 0, b = 1, c = 2;
    if (f[a] < f[b]) { const t = a; a = b; b = t; }
    if (f[b] < f[c]) { const t = b; b = c; c = t; }
    if (f[a] < f[b]) { const t = a; a = b; b = t; }
    const p = [i, j, k], v0 = this.at(i, j, k);
    p[a]++; const v1 = this.at(p[0], p[1], p[2]);
    p[b]++; const v2 = this.at(p[0], p[1], p[2]);
    const v3 = this.at(i + 1, j + 1, k + 1);
    return v0 + (v1 - v0) * f[a] + (v2 - v1) * f[b] + (v3 - v2) * f[c];
  }
  // The faces inside lattice cube (i, j, k), from its low corner at (i, j, k) x S:
  // { n: unit normal into the air, v: [x, y, z, ...] a convex polygon, counter-clockwise seen from the air,
  //   held: whether it has holds on it, finish: texture layer, id }
  faces(i, j, k) {
    const key = keyOf(i, j, k);
    let f = this.cubes.get(key);
    if (f) return f;
    const v = [0, 0, 0, 0, 0, 0, 0, 0];
    for (let c = 0; c < 8; c++) v[c] = this.at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2));
    return this.cubes.put(key, this._faces(i, j, k, v));
  }
  // all the faces in cube (I, J, K) of 24 m, lattice cube by lattice cube (x fastest, then y, then z)
  facesOf(I, J, K) {
    const M = N + 1, V = new Float32Array(M * M * M), out = [], v = [0, 0, 0, 0, 0, 0, 0, 0];
    for (let c = 0; c < 8; c++) {   // (its own points, and the first of the cubes after it)
      const b = this.block(I + (c & 1), J + ((c >> 1) & 1), K + (c >> 2));
      const x0 = c & 1 ? N : 0, y0 = c & 2 ? N : 0, z0 = c & 4 ? N : 0, nx = c & 1 ? 1 : N, ny = c & 2 ? 1 : N, nz = c & 4 ? 1 : N;
      for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) V[x0 + x + (y0 + y) * M + (z0 + z) * M * M] = b[x + y * N + z * N * N];
    }
    let rooms = false;   // (is there any near enough for its outside walls to be here?)
    for (let L = storey(J * N - 1); L <= storey(J * N + N) && !rooms; L++) for (let c = K - 1; c <= K + 1; c++) for (let a = I - 1; a <= I + 1; a++) {
      const b = this.box(a, c, L);
      if (b && b[0] <= J * N + N && b[1] >= J * N) rooms = true;
    }
    for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const o = i + j * M + k * M * M;
      let air = 0;
      for (let c = 0; c < 8; c++) if ((v[c] = V[o + (c & 1) + ((c >> 1) & 1) * M + (c >> 2) * M * M]) > 0) air++;
      if (!air || (air === 8 && !rooms)) continue;
      for (const f of this._faces(I * N + i, J * N + j, K * N + k, v, rooms)) out.push(f);
    }
    return out;
  }
  // (v: the values at its corners. rooms: could any of the cubes round it be taken?)
  _faces(i, j, k, v, rooms = true) {
    let air = 0;
    for (let c = 0; c < 8; c++) if (v[c] > 0) air++;
    if (!air || (rooms && this.taken(i, j, k))) return NONE;
    const out = [], id = hash(this.seed, i, j, k), pt = (c) => [(i + (c & 1)) * S, (j + ((c >> 1) & 1)) * S, (k + (c >> 2)) * S];
    // where the edge between two corners goes through the surface (always worked out from the lower of them, so
    // that every face that shares the edge gets the very same point)
    const cut = (a, b) => { if (a > b) { const t = a; a = b; b = t; } const p = pt(a), q = pt(b), t = v[a] / (v[a] - v[b]); return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]; };
    const put = (n, pts, t) => {
      const held = n[1] < WALK_NY, a = [];
      for (const p of pts) a.push(p[0], p[1], p[2]);
      out.push({ n, v: a, held, finish: this.finish(n, i, j, k), id: (id + Math.imul(t, 0x9e3779b1)) | 0 });
    };
    if (air < 8) for (let t = 0; t < 6; t++) {
      const T = TETS[t], full = (v[T[0]] > 0) + (v[T[1]] > 0) + (v[T[2]] > 0) + (v[7] > 0);
      if (!full || full === 4) continue;
      const hi = T.filter((c) => v[c] > 0), lo = T.filter((c) => v[c] <= 0);
      const g = [0, 0, 0];
      for (let s = 0; s < 3; s++) g[PATHS[t][s]] = v[T[s + 1]] - v[T[s]];
      const l = Math.hypot(g[0], g[1], g[2]), n = g.map((x) => x / l + 0);
      const P = hi.length === 1 ? lo.map((c) => cut(hi[0], c)) : lo.length === 1 ? hi.map((c) => cut(c, lo[0])) : [cut(hi[0], lo[0]), cut(hi[0], lo[1]), cut(hi[1], lo[1]), cut(hi[1], lo[0])];
      put(n, wound(P, n), t);
    }
    // the outside of the rooms
    if (rooms) for (let s = 0; s < 6; s++) {
      const [x, y, z] = SIX[s];
      if (!this.taken(i + x, j + y, k + z)) continue;
      const d = s >> 1, up = s & 1, e = d === 0 ? 1 : 0, f = d === 2 ? 1 : 2, base = up << d, n = [-x + 0, -y + 0, -z + 0];
      for (const mid of [1 << e, 1 << f]) {
        const T = [base, base | mid, base | (1 << e) | (1 << f)], P = [];
        for (let a = 0; a < 3; a++) { const c = T[a], b = T[(a + 1) % 3]; if (v[c] > 0) P.push(pt(c)); if ((v[c] > 0) !== (v[b] > 0)) P.push(cut(c, b)); }
        if (P.length < 3) continue;
        const pieces = d === 1 ? [P] : this.holed(P, d, (i + (d === 0 ? up : 0)) * S, (k + (d === 2 ? up : 0)) * S, i, j, k);
        pieces.forEach((q, a) => put(n, wound(q, n), 8 + s * 16 + (mid === 1 << e ? 0 : 8) + a));
      }
    }
    return out.length ? out : NONE;
  }
  // a piece of a room's outside wall, less the doorway in it
  holed(P, d, x, z, i, j, k) {
    const at = d === 0 ? x : z, side = d === 0 ? 0 : 2;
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
  // what a face is covered with
  finish(n, i, j, k) {
    return this.world.cfg.finish(n, n[1] < WALK_NY ? 0 : this.areaAt((i + 0.5) * S, (j + 0.5) * S, (k + 0.5) * S));
  }
  // a number that is the same all over one shelf, and over whatever ground there is at its height in its plate:
  // so what you walk on changes where the level changes, and hardly anywhere else
  areaAt(x, y, z) {
    const key = keyOf(Math.round(x / S * 2), Math.round(z / S * 2), 0);
    let p = this.plates.get(key);
    if (!p) {
      const { best } = this.around(x, z);
      p = this.plates.put(key, [best[0], best[1], this.first(best[0], best[1])]);
    }
    return frand(this.seed + 41, p[0], p[1], Math.round((y - p[2]) / PITCH));
  }
  // the plates round (x, z): [q, r, x, z of its middle, distance squared] each; `best`: the one it is in
  around(x, z) {
    const r0 = Math.round(z / (PLATE * 0.866)), near = [];
    let best = null;
    for (let b = r0 - 1; b <= r0 + 1; b++) for (let c = Math.round(x / PLATE - b / 2), a = c - 1; a <= c + 1; a++) {
      const px = (a + b / 2 + (frand(this.seed + 31, a, b, 0) - 0.5) * 0.3) * PLATE, pz = (b + (frand(this.seed + 31, a, b, 1) - 0.5) * 0.3) * PLATE * 0.866, p = [a, b, px, pz, (x - px) ** 2 + (z - pz) ** 2];
      near.push(p);
      if (!best || p[4] < best[4]) best = p;
    }
    return { near, best };
  }
  // the height of the lowest shelf of plate (q, r) over 0
  first(q, r) { return (mod(q - r, 3) / 3 + 0.05 * (frand(this.seed + 31, q, r, 2) - 0.5)) * PITCH; }
  // heights at which the vertical line through (x, z) goes into and out of the rock between y0 and y1
  // (multiples of S): fills out with [floor, ceiling, floor, ceiling ...] of the air on it
  column(x, z, y0, y1, out) {
    const X = x / S, Z = z / S, i = Math.floor(X), k = Math.floor(Z), u = X - i, w = Z - k, lo = Math.min(u, w), hi = Math.max(u, w), a = u >= w ? 1 : 0, b = 1 - a;
    out.length = 0;
    let open = false;
    const go = (v0, v1, y, len) => {
      if ((v0 > 0) === (v1 > 0)) { if (v0 > 0 && !open) { open = true; out.push(y); } return; }
      const c = y + len * v0 / (v0 - v1);
      if (v1 > 0) { if (!open) { open = true; out.push(c); } } else { if (!open) out.push(y); open = false; out.push(c); }
    };
    for (let j = Math.round(y0 / S), je = Math.round(y1 / S); j < je; j++) {
      if (this.taken(i, j, k)) { if (open) { open = false; out.push(j * S); } continue; }
      // along the line the order of the axes changes where y passes each of the other two
      const v000 = this.at(i, j, k), v010 = this.at(i, j + 1, k), v101 = this.at(i + 1, j, k + 1), v111 = this.at(i + 1, j + 1, k + 1), m0 = this.at(i + a, j, k + b), m1 = this.at(i + a, j + 1, k + b);
      const p0 = v000 + (m0 - v000) * hi + (v101 - m0) * lo;                       // y = 0
      const p1 = v000 + (m0 - v000) * hi + (v111 - m0) * lo;                       // y = lo
      const p2 = v000 + (m1 - v000) * hi + (v111 - m1) * lo;                       // y = hi
      const p3 = v010 + (m1 - v010) * hi + (v111 - m1) * lo;                       // y = 1
      go(p0, p1, j * S, lo * S); go(p1, p2, (j + lo) * S, (hi - lo) * S); go(p2, p3, (j + hi) * S, (1 - hi) * S);
    }
    if (open) out.push(y1);
    return out;
  }
}
// a polygon turned to be counter-clockwise seen from the side n points to
function wound(P, n) {
  const [a, b, c] = P, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  return (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] < 0 ? P.reverse() : P;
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
