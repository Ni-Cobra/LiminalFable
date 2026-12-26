// Level 5 — the playground: a soft-play centre with no end to it, the lights on and nobody there.
//   frame   the thing itself: padded cells of 2 m, up to four floors of them, round a pit of balls; stairs of
//           foam up, and down the stairs again, or a hole, a ledge or a slide
//   sea     a hall whose whole floor is balls, ankle deep here and over your head there, and islands in it
//   shafts  holes ten to twenty metres deep with balls at the bottom and a stair round the wall
//   party   rooms with tables laid for nobody, off corridors with coat pegs at the height of your knee
//   burrow  passages cut out of solid foam, low, one colour at a time, some of them full of balls
//   splash  paddling pools
//   blocks  building blocks, the size of rooms
//   cloaks  the cloakroom (where you start: at the door of a playhouse, which from the other side was a house)
//   (garden, school: the gardens and the school, in arch-garden.js and arch-school.js)
//   chute   the way out: a dark hall, and in it a slide lit from inside that goes down through the floor
//
// What is different about this place is the way down. A cell may hold balls (`bal`), which stop a fall; a floor may
// just end over them; and there are slides (`slides`: a line through the air, slide.js takes a body along it). None
// of those lead back up, so none of them counts as a way through: everything can be walked as well.
import { piece } from './setpieces.js';
import { hash, frand, vnoise, makeRng } from './rng.js';
import { B, CELL, STEP, LAYER, distField } from './genlib.js';
import { noted } from './threshold.js';
import { plant, GRASS } from './growth.js';
import { COIL } from './arrival.js';

export const PLAY = {};

// textures.js: the level's own layers
export const MATS = 0, ROADS = 1, LINO = 2, RED = 3, YELLOW = 4, BLUE = 6, GREEN = 7, MURAL = 11, TILES = 12, PAINT = 13, PLASTIC = 14;
export const DECK = 16, ORANGE = 17, WET = 18, AQUA = 19, PLY = 20, PARTY = 21, FELT = 22, FLOOR = 9;   // (FLOOR: what is under the balls)
export const PADS = [RED, YELLOW, BLUE, GREEN, ORANGE];
// the plastic of the slides (linear light, as it tints what comes through it)
const PLASTICS = [[0.56, 0.03, 0.018], [0.6, 0.29, 0.012], [0.02, 0.1, 0.5], [0.022, 0.3, 0.06], [0.6, 0.13, 0.012], [0.24, 0.05, 0.38]];

const R = 2.6;            // from one floor of a frame to the next
const P = 5;              // cells from one partition to the next (one of them is the partition)
const RAIL = 0.95;        // a padded edge: higher than a jump
const SLAB = 0.4;
// the way out: half the hole (cells), and the metres under the floor between which the picture goes
export const CHUTE = { half: 6, fade: [5, 23] };

// (the arrays are single precision: 0.4 is not quite 0.4 in them)
const onFloor = (c, i) => Math.abs(c.F[i] - c.base) < 1e-3;
export const q2 = (v) => Math.round(v / STEP) * STEP;

// ------------------------------------------------------------------------------------------
// Slides. A line of points (metres, world) SEG apart along the bottom of the trough, falling as it goes. `ok(x, z)`:
// may it be there? `turns`: the radius of its bends, or one radius and a sign for a spiral. Returns whether it found a way.
// ------------------------------------------------------------------------------------------
export const SEG = 0.3;
// how far out the plastic is from the middle: a tube, and an open trough. Both go through a hole two cells (1 m) wide and DOORWAY high, which
// is what is made for them in the panel or wall they begin at; and they keep 0.3 m from anything they run along
export const TUBE = .47, TROUGH = .44, DOORWAY = 1.15;
export function slide(c, r, x, y, z, dx, dz, end, ok, o = {}) {
  const tube = o.tube !== false, rad = o.r || (tube ? TUBE : TROUGH), near = (2 * rad + 0.3) ** 2;
  for (let go = 0; go < (o.tries || 50); go++) {
    const pts = [x, y, z], steep = o.steep || r.range(0.42, 0.56);
    let px = x, py = y, pz = z, a = Math.atan2(dx, dz), left = o.lead || r.range(0.9, 1.8), bend = 0, s = 0, good = true;
    while (py > end + 0.02) {
      // it begins level, steepens, and runs out nearly level at the bottom
      const fall = Math.min(steep, 0.1 + s * 0.35, 0.09 + (py - end) * 0.8), flat = Math.sqrt(1 - fall * fall);
      if ((left -= SEG * flat) < 0) {
        if (o.spiral) { bend = 1 / o.spiral; left = 1e9; }
        else { bend = r() < 0.25 ? 0 : (r() < 0.5 ? -1 : 1) / r.pick([1.6, 1.9, 2.4, 3.2]); left = r.range(1.2, 5); }
      }
      a += bend * SEG * flat;
      px += Math.sin(a) * SEG * flat; pz += Math.cos(a) * SEG * flat; py -= fall * SEG; s += SEG;
      if (!ok(px, pz, py) || s > 140 || (o.clear && s > 1.1 && !clear(c, px, py, pz, a, rad))) { good = false; break; }
      const n = pts.length / 3;
      for (let k = 0; k < n - 8 && good; k++) if ((pts[k * 3] - px) ** 2 + (pts[k * 3 + 1] - py) ** 2 + (pts[k * 3 + 2] - pz) ** 2 < near) good = false;
      for (const q of c.slides) for (let k = 0; k < q.pts.length && good; k += 6) if ((q.pts[k] - px) ** 2 + (q.pts[k + 1] - py) ** 2 + (q.pts[k + 2] - pz) ** 2 < near + 0.3) good = false;
      if (!good) break;
      pts.push(px, py, pz);
    }
    // (it throws you a good two metres on from its end: that has to be over the balls as well)
    if (!good || pts.length < 18 || !(o.spiral ? [] : [0.9, 1.7, 2.5]).every((q) => ok(px + Math.sin(a) * q, pz + Math.cos(a) * q))) continue;
    c.slides.push({ pts: Float32Array.from(pts), r: rad, tube, colour: o.colour || r.pick(PLASTICS), glow: o.glow || 0 });
    return true;
  }
  return false;
}
// Is there nothing solid in the plastic at (x, y, z), heading a, nor within 0.3 m of either side of it? (The cells of the zone as they are:
// whatever is to be built must be there already)
function clear(c, x, y, z, a, r) {
  const sx = Math.cos(a), sz = -Math.sin(a), open = (u, h) => {
    const gx = Math.floor((x + sx * u) / CELL) - c.gx0, gz = Math.floor((z + sz * u) / CELL) - c.gz0;
    if (!c.inb(gx, gz)) return false;
    const i = c.i(gx, gz), inside = (q) => q.F[i] < 5000 && y + h >= q.F[i] - 0.02 && y + h <= q.C[i] + 0.02;
    return inside(c) || c.decks.some(inside);
  };
  // (round the plastic itself, and 0.3 m out from it on both sides)
  for (let k = 0; k < 12; k++) { const t = (k / 12) * 2 * Math.PI; if (!open((r + 0.03) * Math.sin(t), r - (r + 0.02) * Math.cos(t))) return false; }
  return open(r + 0.32, r) && open(-r - 0.32, r);
}
// what holds a slide up, every few metres, wherever it hangs clear of the ground
export function poles(c, s) {
  for (let k = 8; k < s.pts.length / 3 - 4; k += 9) {
    const x = s.pts[k * 3] / CELL, z = s.pts[k * 3 + 2] / CELL, lx = Math.floor(x) - c.gx0, lz = Math.floor(z) - c.gz0;
    if (!c.inb(lx, lz)) continue;
    const f = c.F[c.i(lx, lz)], h = s.pts[k * 3 + 1] - f - 0.04;
    if (h > 0.8 && h < 20) c.props.push({ name: 'pole', x: x - 0.5, z: z - 0.5, w: 1, d: 1, yaw: 0, y: f, h });
  }
}
// a loose ball, or a balloon (kinds: toys.js). Local cells, height in metres
export function toy(c, kind, x, y, z, colour) { c.toys.push((c.gx0 + x) * CELL, y, (c.gz0 + z) * CELL, kind, colour); }
export const BALL = 0, AFLOAT = 1, SUNK = 2;
// balls that got out: most of them just beside where they came from
export function strays(c, r, many = 1) {
  if (!c.bal) return;
  const src = new Uint8Array(c.W * c.D);
  let any = false;
  for (let i = 0; i < src.length; i++) if (c.bal[i] > -5000 && c.F[i] < 5000) { src[i] = 1; any = true; }
  const d = any ? distField(c.W, c.D, src, true) : null;
  for (let z = 2; z < c.D - 1; z++) for (let x = 2; x < c.W - 1; x++) {
    const i = c.i(x, z);
    if (c.F[i] > 5000 || (d && !d[i])) continue;
    const p = (d && d[i] > 0 ? 0.22 * Math.exp(-(d[i] - 1) / 2.2) : 0) + 0.0022;
    if (r() < p * many) toy(c, BALL, x + r.range(0.15, 0.85), c.F[i], z + r.range(0.15, 0.85), r.int(0, 5));
  }
}
// balloons: against the ceiling with their strings hanging, or lying about
export function balloons(c, r, x, z, n, spread, floor = 0.3) {
  for (let k = 0; k < n; k++) {
    const u = x + r.range(-spread, spread), v = z + r.range(-spread, spread), gx = Math.floor(u), gz = Math.floor(v);
    if (!c.inb(gx, gz) || c.sol(gx, gz)) continue;
    const i = c.i(gx, gz), low = r() < floor;
    if (c.bal && c.bal[i] > -5000 && low) continue;
    toy(c, low ? SUNK : AFLOAT, u, low ? c.F[i] : c.C[i], v, r.int(0, 5));
  }
}
export const colours = (r) => r.shuffle(PADS.slice());
// how dark a hall may be, and how its lamps hang
export function lamps(c, r, step, o = {}) { c.lightGrid(r, step, step, Math.min(1, c.zd.lightP + 0.12), { size: [2, 2], well: 0, ...o }); }

// ------------------------------------------------------------------------------------------
// The frame. Modules of P cells; `K[L][m]` says what module m is on floor L, `ev` / `eh` what stands on the line
// between two of them. The ways between rooms are a random spanning tree, more than that, and every one of them
// can be gone both ways; then come the ones that only go down.
// ------------------------------------------------------------------------------------------
const NONE = 0, ROOM = 1, FOOT = 2, UNDER = 3, WELL = 4, HOLE = 5, FULL = 6;
const FREE = 0, OPEN = 1, LOW = 2, WALL = 3, EDGE = 4, PORT = 5, STAIR = 6;
PLAY.frame = {
  H: (r, lv, big) => (big >= 4 ? r.pick([10.6, 11.4, 12.2]) : big === 2 ? r.pick([8.2, 8.2, 9.2, 10.6]) : r.pick([5.4, 8, 8])),
  gen(c, r) {
    const { W, D, base, H } = c, big = c.zd.bw * c.zd.bh, floors = Math.min(4, Math.floor((H - 2.6) / R + 1e-6) + 1);
    const nx = Math.floor((W - 11) / P), nz = Math.floor((D - 11) / P), ox = 5 + ((W - 10 - nx * P) >> 1), oz = 5 + ((D - 10 - nz * P) >> 1), n = nx * nz;
    const at = (i, j) => (i < 0 || j < 0 || i >= nx || j >= nz ? -1 : i + j * nx);
    const box = (i, j) => [ox + i * P, oz + j * P, ox + i * P + P + 1, oz + j * P + P + 1];
    const kept = (i, j) => c.anyKeep(...box(i, j));
    // ---- the pits, and how many floors stand round them
    const pit = new Uint8Array(n), pits = [];
    for (let t = 0, want = big >= 4 ? r.int(1, 3) : big === 2 ? r.int(1, 2) : 1; t < 30 && pits.length < want; t++) {
      const w = Math.min(nx - 1, big >= 4 ? r.int(4, 6) : r.int(3, 4)), d = Math.min(nz - 1, big >= 4 ? r.int(4, 6) : r.int(3, 5));
      const i0 = r.int(0, nx - w), j0 = r.int(0, nz - d);
      if (pits.some((q) => i0 < q.i1 + 2 && i0 + w > q.i0 - 2 && j0 < q.j1 + 2 && j0 + d > q.j0 - 2)) continue;
      const q = { i0, j0, i1: i0 + w, j1: j0 + d, deep: r() < 0.6 ? q2(r.range(1.6, 3)) : q2(r.range(0.6, 1)), level: base - 0.15 };
      let ok = true;
      for (let j = j0; j < q.j1; j++) for (let i = i0; i < q.i1; i++) if (kept(i, j)) ok = false;
      if (!ok) continue;
      for (let j = j0; j < q.j1; j++) for (let i = i0; i < q.i1; i++) pit[at(i, j)] = pits.length + 1;
      pits.push(q);
    }
    // (now and then a tree stands in one of them, out of the balls and up past every floor there is)
    let tree = null;
    if (H > 7.5 && r() < 0.3) for (const q of pits) if (!tree && q.i1 - q.i0 > 3 && q.j1 - q.j0 > 3) tree = [ox + ((q.i0 + q.i1) >> 1) * P + 1 - r.int(0, 3), oz + ((q.j0 + q.j1) >> 1) * P + 1 - r.int(0, 3)];
    const K = Array.from({ length: floors }, () => new Uint8Array(n)), reach = big >= 4 ? r.pick([3, 4, 6]) : 4, sd = r.int(0, 1e6);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const m = at(i, j);
      if (pit[m] || kept(i, j)) continue;
      let d = pits.length ? 99 : 1;
      for (const q of pits) d = Math.min(d, Math.max(q.i0 - i, i - q.i1 + 1, q.j0 - j, j - q.j1 + 1));
      const v = vnoise(sd, i / 2.3, j / 2.3);
      if (d > reach || v < 0.16 + 0.05 * d) continue;
      const h = Math.max(1, Math.min(floors, Math.round(floors + 0.7 - (d - 1) * 0.55 - v * 1.1)));
      for (let L = 0; L < h; L++) K[L][m] = ROOM;
    }
    // (a bit of the hall shut in on all sides is a room too)
    const hall = new Uint8Array(n), H0 = [];
    for (let m = 0; m < n; m++) { const i = m % nx, j = (m / nx) | 0; if (!K[0][m] && !pit[m] && (!i || !j || i === nx - 1 || j === nz - 1)) { hall[m] = 1; H0.push(m); } }
    while (H0.length) { const m = H0.pop(), i = m % nx, j = (m / nx) | 0; for (const q of [at(i - 1, j), at(i + 1, j), at(i, j - 1), at(i, j + 1)]) if (q >= 0 && !hall[q] && !K[0][q] && !pit[q]) { hall[q] = 1; H0.push(q); } }
    for (let m = 0; m < n; m++) if (!hall[m] && !K[0][m] && !pit[m]) K[0][m] = ROOM;
    // ---- stairs: from the module they begin in, over the line, into the next, which has nothing under it
    const stairs = [], go = (m, d) => { const i = m % nx, j = (m / nx) | 0; return at(i + [1, -1, 0, 0][d], j + [0, 0, 1, -1][d]); };
    for (let L = 0; L < floors - 1; L++) {
      let up = 0;
      for (let m = 0; m < n; m++) if (K[L + 1][m]) up++;
      const all = [];
      for (let m = 0; m < n; m++) for (let d = 0; d < 4; d++) all.push([m, d]);
      r.shuffle(all);
      let want = Math.max(1, Math.round(up / 11));
      for (const [m, d] of all) {
        if (!want) break;
        const q = go(m, d), back = go(m, d ^ 1);
        if (q < 0 || K[L][m] !== ROOM || K[L][q] !== ROOM || K[L + 1][m] !== ROOM || K[L + 1][q] !== ROOM) continue;
        if (back < 0 || K[L][back] !== ROOM) continue;   // (somewhere to come to it from)
        if (stairs.some((s) => s.L === L - 1 && (s.q === m || s.q === q))) continue;   // (another one comes up here)
        K[L][m] = FOOT; K[L][q] = UNDER; K[L + 1][m] = WELL;
        stairs.push({ L, m, q, d }); want--;
      }
    }
    for (let L = 1; L < floors; L++) for (let m = 0; m < n; m++) if (K[L][m] === ROOM && K[L - 1][m] === ROOM && !stairs.some((s) => s.L === L - 1 && s.q === m) && r() < 0.06) K[L][m] = HOLE;
    // ---- what can be got to at all; what cannot is left solid
    const node = (L, m) => m >= 0 && (K[L][m] === ROOM || K[L][m] === FOOT), id = (L, m) => m + L * n;
    const climbs = new Map();
    for (const s of stairs) { climbs.set(id(s.L, s.m), id(s.L + 1, s.q)); climbs.set(id(s.L + 1, s.q), id(s.L, s.m)); }
    // (two modules with steps in them side by side: their floors need not meet anywhere)
    const steps = new Set(climbs.keys()), meets = (L, m, q) => !(steps.has(id(L, m)) && steps.has(id(L, q)));
    const outside = (m, d) => { const q = go(m, d); return q < 0 || (!K[0][q] && !pit[q]); };
    const seen = new Uint8Array(n * floors), Q = [];
    for (let m = 0; m < n; m++) if (node(0, m) && [0, 1, 2, 3].some((d) => outside(m, d))) { seen[m] = 1; Q.push(m); }
    while (Q.length) {
      const a = Q.pop(), L = (a / n) | 0, m = a % n, up = climbs.get(a);
      if (up !== undefined && !seen[up]) { seen[up] = 1; Q.push(up); }
      for (let d = 0; d < 4; d++) { const q = go(m, d); if (node(L, q) && !seen[id(L, q)] && meets(L, m, q) && !stairs.some((s) => s.L === L && ((s.m === m && s.d === d) || (s.m === q && s.d === (d ^ 1))))) { seen[id(L, q)] = 1; Q.push(id(L, q)); } }
    }
    for (let L = 0; L < floors; L++) for (let m = 0; m < n; m++) if (node(L, m) && !seen[id(L, m)]) K[L][m] = FULL;
    // ---- the lines between them
    const line = (m, d) => { const i = m % nx, j = (m / nx) | 0; return d < 2 ? { v: 1, k: i + (d === 0 ? 1 : 0) + j * (nx + 1) } : { v: 0, k: i + (j + (d === 2 ? 1 : 0)) * nx }; };
    const ev = Array.from({ length: floors }, () => new Uint8Array((nx + 1) * nz)), eh = Array.from({ length: floors }, () => new Uint8Array(nx * (nz + 1)));
    const setE = (L, m, d, t) => { const e = line(m, d); (e.v ? ev : eh)[L][e.k] = t; };
    const getE = (L, m, d) => { const e = line(m, d); return (e.v ? ev : eh)[L][e.k]; };
    const uf = new Int32Array(n * floors + 1).map((_, k) => k), find = (a) => { while (uf[a] !== a) a = uf[a] = uf[uf[a]]; return a; };
    const join = (a, b) => { const x = find(a), y = find(b); if (x === y) return false; uf[x] = y; return true; };
    const HALL = n * floors, list = [];
    for (const s of stairs) if (K[s.L][s.m] === FOOT) join(id(s.L, s.m), id(s.L + 1, s.q));
    for (let L = 0; L < floors; L++) for (let m = 0; m < n; m++) for (let d = 0; d < 4; d++) if (K[L][m]) {
      const q = go(m, d), other = q < 0 ? NONE : K[L][q];
      if (other && d & 1) continue;   // (each line once)
      list.push([L, m, d, q, other]);
    }
    r.shuffle(list);
    const top = (m) => { let L = 0; while (L < floors && K[L][m]) L++; return L; };
    for (const [L, m, d, q, other] of list) {
      const a = node(L, m), last = L === Math.max(top(m), q < 0 ? 0 : top(q)) - 1;   // (nothing over it)
      let t = WALL;
      if (other) {
        const b = node(L, q);
        if (a && b && !meets(L, m, q)) t = r() < 0.6 ? EDGE : WALL;
        else if (a && b) t = join(id(L, m), id(L, q)) || r() < 0.42 ? (!last && r() < 0.45 ? LOW : OPEN) : r() < 0.4 ? EDGE : WALL;
        else if ((K[L][m] === HOLE && b) || (other === HOLE && a)) t = OPEN;
        else if ((K[L][m] === WELL || K[L][m] === HOLE) && (other === WELL || other === HOLE)) t = EDGE;
        else if (K[L][m] === WELL || other === WELL) t = r() < 0.8 ? EDGE : WALL;
      } else if (a && !L) {
        const wet = q >= 0 && pit[q];
        if (wet) t = r() < 0.5 ? OPEN : r() < 0.6 ? EDGE : WALL;
        else t = join(m, HALL) || r() < 0.3 ? (!last && r() < 0.5 ? LOW : OPEN) : r() < 0.35 ? EDGE : WALL;
      } else if (a) t = q >= 0 && pit[q] && r() < 0.14 ? OPEN : r() < 0.66 ? EDGE : WALL;   // (OPEN: the floor just ends, over the balls)
      else if (L && K[L][m] !== FULL) t = EDGE;
      setE(L, m, d, t);
    }
    for (const s of stairs) if (K[s.L][s.m] === FOOT) {
      // (from half way up a stair a padded edge beside it is only a step: there it is a wall)
      for (let d = 0; d < 4; d++) if (getE(s.L, s.m, d) === EDGE) setE(s.L, s.m, d, WALL);
      setE(s.L, s.m, s.d, STAIR); setE(s.L + 1, s.m, s.d, FREE);
    }
    // ---- slides, out over the balls
    const rim = TUBE + 0.31, chutes = [];
    for (const [L, m, d, q] of list) {
      if (!L || q < 0 || !pit[q] || K[L][m] !== ROOM) continue;
      if (r() > 0.62 || getE(L, m, d) === OPEN || stairs.some((s) => s.L === L - 1 && s.q === m)) continue;
      if (chutes.length >= 2 + big * 2 || chutes.some((s) => s.m === m && s.d === d)) continue;   // (one hole over another would stop it up)
      const b = pits[pit[q] - 1], i = m % nx, j = (m / nx) | 0, dx = [1, -1, 0, 0][d], dz = [0, 0, 1, -1][d];
      const mx = (c.gx0 + ox + i * P + (d === 0 ? P + 1 : d === 1 ? 0 : 3)) * CELL, mz = (c.gz0 + oz + j * P + (d === 2 ? P + 1 : d === 3 ? 0 : 3)) * CELL;
      const x0 = (c.gx0 + ox + b.i0 * P + 1) * CELL + rim, x1 = (c.gx0 + ox + b.i1 * P) * CELL - rim, z0 = (c.gz0 + oz + b.j0 * P + 1) * CELL + rim, z1 = (c.gz0 + oz + b.j1 * P) * CELL - rim;
      const tube = r() < 0.62;
      // (the first metre is still in the doorway of it)
      const ok = (x, z) => ((x - mx) * dx + (z - mz) * dz < rim + 0.1 && Math.abs((x - mx) * dz + (z - mz) * dx) < 0.05) || (x > x0 && x < x1 && z > z0 && z < z1 && (!tree || Math.hypot(x / CELL - c.gx0 - tree[0], z / CELL - c.gz0 - tree[1]) > 2.8));
      chutes.push({ L, m, d, go: () => slide(c, r, mx - dx * 0.5, base + L * R + 0.1, mz - dz * 0.5, dx, dz, b.level + 0.42, ok, { tube, lead: 1.5, steep: tube ? undefined : r.range(0.4, 0.5), clear: true }) });
      setE(L, m, d, PORT);
      // (and nothing open right under it, or there would be more spaces in the line than a cell can have)
      for (let k = 0; k < L; k++) if (getE(k, m, d) !== WALL && getE(k, m, d) !== PORT && floors > 3) setE(k, m, d, k ? WALL : EDGE);
    }
    // ---- a way out of every pit
    for (let k = 0; k < pits.length; k++) {
      const b = pits[k], side = [];
      let out = 0;
      for (let j = b.j0; j < b.j1; j++) for (let i = b.i0; i < b.i1; i++) for (let d = 0; d < 4; d++) {
        const q = go(at(i, j), d);
        if (q >= 0 && pit[q]) continue;
        if (q < 0 || !K[0][q]) out++;
        else if (node(0, q)) { if (getE(0, q, d ^ 1) === OPEN) out++; else side.push([q, d ^ 1]); }
      }
      r.shuffle(side);
      for (let e = 0; out < 2 && e < side.length; e++) { setE(0, side[e][0], side[e][1], OPEN); out++; }
    }
    // ---- cells
    // (and some are all of one colour, every pad and post)
    const one = r() < 0.16 ? r.pick(PADS) : 0, hue = one ? PADS.map(() => one) : colours(r), post = hue[0], paint = (L, m) => hue[1 + (hash(c.zd.seed, m % nx >> 1, (m / nx) >> 1, L) % 3)];
    const under = new Map(stairs.map((s) => [id(s.L + 1, s.q), s])), foot = new Map(stairs.map((s) => [id(s.L, s.m), s]));
    const RUN = 6, riser = R / RUN;
    // the height of a stair over its foot, u cells along it (0..3 in the first module, 4 on the line, 5.. in the next)
    const tread = (u) => Math.max(0, Math.min(RUN, u - 1)) * riser;
    const along = (s, lx, lz) => { const v = s.d < 2 ? lx - 1 : lz - 1; return s.d & 1 ? 3 - v : v; };
    // what floor L is like in the cell: null for solid, or { f: floor (null: none), hi }, and what it is painted with
    const inner = (L, m, lx, lz) => {
      const k = m < 0 ? NONE : K[L][m];
      if (k === NONE || k === WELL || k === HOLE) return { f: null, w: m < 0 || !k ? post : paint(L, m) };
      if (k === UNDER || k === FULL) return null;
      let f = L * R;
      const s = k === FOOT ? foot.get(id(L, m)) : under.get(id(L, m));
      if (s && K[s.L][s.m] === FOOT) f = s.L * R + tread(k === FOOT ? along(s, lx, lz) : 5 + along(s, lx, lz));
      return { f, w: paint(L, m) };
    };
    const edge = (L, a, b, t, u) => {
      if (t === FREE) return (a >= 0 && K[L][a]) || (b >= 0 && K[L][b]) ? { f: null, w: post, well: 1 } : { f: null, w: post };
      if (t === WALL) return null;
      const f = L * R;
      if (t === EDGE) return { f: f + RAIL, w: post };
      if (t === LOW) return { f, hi: f + 1.95, w: post };
      if (t === PORT) return u > 0 && u < 3 ? { f, hi: f + DOORWAY, w: post } : null;
      if (t === STAIR) return { f: f + tread(4), w: post };
      return { f, w: post };
    };
    const pick = [YELLOW, BLUE][r.int(0, 1)], ground = c.pal.floor;
    const build = (x, z) => {
      const i = Math.floor((x - ox) / P), j = Math.floor((z - oz) / P), lx = (x - ox) % P, lz = (z - oz) % P, q = c.i(x, z);
      const A = lx ? at(i, j) : at(i - 1, j), C2 = lx ? at(i, j - 1) : at(i, j), here = at(i, j);
      let S;
      if (lx && lz) {
        if (pit[here]) { const b = pits[pit[here] - 1]; c.F[q] = base - b.deep; c.fm[q] = FLOOR; c.wm[q] = pick; c.bal[q] = b.level; return; }
        S = (L) => inner(L, here, lx, lz);
      } else if (lx || lz) {
        const a = lz ? A : C2, b = here;   // the modules either side of the line (a: west or north of it)
        if (a >= 0 && b >= 0 && pit[a] && pit[a] === pit[b]) { const p = pits[pit[a] - 1]; c.F[q] = base - p.deep; c.fm[q] = FLOOR; c.wm[q] = pick; c.bal[q] = p.level; return; }
        const E = lz ? ev : eh, k = lz ? i + j * (nx + 1) : i + j * nx;
        if ((lz && j >= nz) || (lx && i >= nx)) return;
        S = (L) => edge(L, a, b, E[L][k], (lz || lx) - 1);
      } else {
        const four = [at(i - 1, j - 1), here, at(i - 1, j), at(i, j - 1)];
        if (four.every((m) => m >= 0 && pit[m] && pit[m] === pit[four[0]])) { const p = pits[pit[here] - 1]; c.F[q] = base - p.deep; c.fm[q] = FLOOR; c.wm[q] = pick; c.bal[q] = p.level; return; }
        S = (L) => (four.some((m) => m >= 0 && K[L][m]) ? null : { f: null, w: post });
      }
      const spec = [];
      let any = false;
      for (let L = 0; L < floors; L++) { const s = S(L); spec.push(s); if (!s || s.f !== null || s.well) any = true; }
      if (!any) return;   // (the hall's own floor)
      const out = [];
      for (let L = 0; L < floors; L++) {
        const s = spec[L];
        if (!s) continue;
        const next = spec[L + 1], lid = L < floors - 1 && (!next || next.f !== null);
        const lo = s.f === null ? L * R : s.f;
        let hi = L === floors - 1 ? H : lid ? (L + 1) * R - SLAB : (L + 1) * R;
        if (s.hi !== undefined) hi = Math.min(hi, s.hi);
        if (hi - lo < 0.25) continue;
        const l = out[out.length - 1], f = L === 0 && s.f === 0 ? ground : s.f === null ? post : lo > L * R + 0.01 && lo < L * R + RAIL + 0.01 && !(lx && lz) ? post : one || paintFloor(c, L, here);
        if (l && l[1] >= lo - 1e-6) l[1] = hi;
        else out.push([lo, hi, { f, w: s.w, c: PLY }]);
      }
      while (out.length > 4) out.shift();
      c.column(x, z, out.map(([lo, hi, m]) => [base + lo, base + hi, hi > H - 0.01 ? { ...m, c: c.pal.ceil } : m]));
    };
    for (let z = oz; z <= oz + nz * P; z++) for (let x = ox; x <= ox + nx * P; x++) build(x, z);
    // the outside of it, as the hall sees it, a colour to a module
    for (let z = oz - 1; z <= oz + nz * P + 1; z++) for (let x = ox - 1; x <= ox + nx * P + 1; x++) {
      if (!c.inb(x, z)) continue;
      const q = c.i(x, z);
      if (!onFloor(c, q) || c.decks[0].F[q] < 5000 || c.C[q] < base + H - 0.01) continue;
      const m = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => c.sol(x + a, z + b) || (c.inb(x + a, z + b) && (c.decks[0].F[c.i(x + a, z + b)] < 5000 || c.F[c.i(x + a, z + b)] > base + 0.5)));
      if (m) c.wm[q] = hue[1 + (hash(c.zd.seed, Math.floor((x - ox) / P), Math.floor((z - oz) / P), 5) % 3)];
    }
    // ---- netting over the padded edges, a lamp here and there, and things that hang about
    for (let L = 0; L < floors; L++) for (const [T, v] of [[ev[L], 1], [eh[L], 0]]) for (let k = 0; k < T.length; k++) if (T[k] === EDGE) {
      const i = k % (v ? nx + 1 : nx), j = (k / (v ? nx + 1 : nx)) | 0, x = ox + i * P + (v ? 0 : 1), z = oz + j * P + (v ? 1 : 0);
      if (!c.keep[c.i(x, z)]) c.props.push({ name: 'net', x: c.gx0 + x, z: c.gz0 + z, w: v ? 1 : 4, d: v ? 4 : 1, yaw: v ? Math.PI / 2 : 0, y: base + L * R + RAIL, h: 0 });
    }
    const spaceOf = (x, z, y) => { const q = c.i(x, z); let k = 0; for (let e = 0; e < c.decks.length; e++) if (c.decks[e].F[q] < y + 0.1) k = e + 1; return k; };
    for (let L = 0; L < floors; L++) for (let m = 0; m < n; m++) if (K[L][m] === ROOM && !under.has(id(L, m))) {
      const x = ox + (m % nx) * P + 2, z = oz + ((m / nx) | 0) * P + 2, f = frand(c.zd.seed, m, L, 71);
      if (L < floors - 1 && K[L + 1][m] && f < 0.3) c.light(x, z, 2, 2, { up: spaceOf(x, z, base + L * R), E: 0.8, col: f < 0.17 ? undefined : 2 + (hash(c.zd.seed, m, L, 72) % 4) });
    }
    if (tree) plant(c, r, ...tree, { form: 'broad', near: 1, R: r.range(2.2, 2.9), h: Math.min(H - 1.2, r.range(4.6, 6.4)), thick: true });
    // ---- the slides, out of their holes, when everything they might run into is there. One that finds no way down leaves no hole: the line is a wall there after all
    for (const s of chutes) if (!s.go()) {
      setE(s.L, s.m, s.d, WALL);
      const i = s.m % nx, j = (s.m / nx) | 0;
      for (let t = 1; t < P; t++) build(ox + (s.d === 0 ? i * P + P : s.d === 1 ? i * P : i * P + t), oz + (s.d === 2 ? j * P + P : s.d === 3 ? j * P : j * P + t));
    }
    for (const s of c.slides) poles(c, s);
    lamps(c, r, r.pick([9, 10, 11]), { E: 1.05 });
    strays(c, r);
    if (r() < 0.5) balloons(c, r, W / 2, D / 2, 5 * big, W / 3, 0.1);
  },
};
const paintFloor = (c, L, m) => PADS[hash(c.zd.seed, L, m >> 1, 77) % 5];

// ------------------------------------------------------------------------------------------
// The sea: balls from wall to wall.
// ------------------------------------------------------------------------------------------
PLAY.sea = {
  H: (r, lv, big) => (big >= 4 ? r.pick([5.4, 6.4, 8]) : r.pick([4, 5, 6])),
  gen(c, r) {
    const { W, D, base } = c, level = base - 0.2, big = c.zd.bw * c.zd.bh;
    c.ring(r.int(3, 5));
    const dist = distField(W, D, c.keep, true), sd = r.int(0, 1e6), wide = r.range(9, 17), wild = r.range(1, 4), hue = colours(r);
    // how deep it is where cannot be seen: shelves of it, and holes a good deal deeper
    const deep = r() < 0.75, orchard = r() < 0.22;
    for (let z = 1; z < D; z++) for (let x = 1; x < W; x++) {
      const i = c.i(x, z), shore = dist[i] - wild * vnoise(sd + 3, x / 5, z / 5);
      if (shore < 1) continue;
      const v = vnoise(sd, x / wide, z / wide) * 0.7 + vnoise(sd + 1, x / 5, z / 5) * 0.3;
      let d = 0.4 + 0.9 * v;
      if (v > 0.56 && deep) d += 1 + (v - 0.56) * 9;
      c.F[i] = level - Math.max(0.2, q2(d)); c.bal[i] = level; c.fm[i] = FLOOR; c.wm[i] = hue[0];
    }
    // islands, and what stands on them
    const groves = [];
    const free = (x, z, a) => x - a > 4 && z - a > 4 && x + a < W - 4 && z + a < D - 4 && !c.anyKeep(x - a, z - a, x + a + 1, z + a + 1);
    for (let k = 0, n = r.int(2, 4) * big; k < n; k++) {
      const a = r.int(2, 6), x = r.int(8, W - 9), z = r.int(8, D - 9), round = r() < 0.6, h = r.pick([0, 0, 0.4, 0.4]);
      if (!free(x, z, a)) continue;
      for (let v = -a; v <= a; v++) for (let u = -a; u <= a; u++) {
        const e = round ? Math.hypot(u, v) : Math.max(Math.abs(u), Math.abs(v));
        if (e > a) continue;
        const i = c.i(x + u, z + v);
        c.F[i] = base + (e <= a - 2 ? h : 0); c.bal[i] = -1e4; c.fm[i] = hue[1 + k % 3];
      }
      if (a >= 3 && !h && r() < 0.5) { for (let v = -a; v <= a; v++) for (let u = -a; u <= a; u++) { const i = c.i(x + u, z + v); if (c.bal[i] < -5000) c.fm[i] = GRASS; } groves.push([x, z]); }
      else if (a >= 4 && r() < 0.6) c.fillSolid(x - 1, z - 1, x + 1, z + 1);
      else if (r() < 0.6) balloons(c, r, x, z, r.int(2, 5), 3, 0.2);
    }
    // (no coves a body could be wedged in: whatever is balls is so for three cells each way)
    const wet = new Uint8Array(W * D), kept = new Uint8Array(W * D);
    for (let i = 0; i < wet.length; i++) wet[i] = c.bal[i] > -5000 ? 1 : 0;
    for (let z = 1; z < D - 1; z++) for (let x = 1; x < W - 1; x++) {
      let all = 1;
      for (let v = -1; v < 2 && all; v++) for (let u = -1; u < 2; u++) if (!wet[c.i(x + u, z + v)]) { all = 0; break; }
      if (all) for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) kept[c.i(x + u, z + v)] = 1;
    }
    for (let i = 0; i < wet.length; i++) if (wet[i] && !kept[i]) { c.F[i] = base; c.bal[i] = -1e4; c.fm[i] = c.pal.floor; }
    // columns, padded, in a grid that takes no notice of any of it
    // (all of one in the balls, or on an island: not on the edge of it)
    const alone = (x0, z0, x1, z1) => { const f = c.bal[c.i(x0, z0)] > -5000; for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) if ((c.bal[c.i(x, z)] > -5000) !== f || c.sol(x, z)) return false; return true; };
    const step = r.pick([10, 12, 15]), s = 2, o = r.int(4, 9);
    if (orchard) lamps(c, r, 10);   // (before the trees, which push them aside)
    if (orchard || r() < 0.75) for (let z = o; z < D - 5; z += step) for (let x = o; x < W - 5; x += step) if (!c.anyKeep(x - 1, z - 1, x + s + 1, z + s + 1) && alone(x - 2, z - 2, x + s + 2, z + s + 2)) {
      // (or an orchard, in rows, up to its knees in them)
      if (orchard) { if ((x + z) % 5) plant(c, r, x, z, { form: 'broad', near: 0, R: r.range(1.4, 1.9) }); continue; }
      for (let v = -1; v <= s; v++) for (let u = -1; u <= s; u++) { const i = c.i(x + u, z + v); c.wm[i] = hue[(x + z) % 4]; }
      c.fillSolid(x, z, x + s, z + s);
    }
    if (!orchard) lamps(c, r, r.pick([8, 10, 12]));
    for (const [x, z] of groves) plant(c, r, x, z, { form: 'broad', near: 1 });
    strays(c, r, 1.4);
    if (r() < 0.6) balloons(c, r, W / 2, D / 2, r.int(8, 22) * big, W / 2.2, 0.05);
  },
};

// ------------------------------------------------------------------------------------------
// Shafts: a square hole with a stair of foam blocks once round its wall, balls at the bottom, a board out over the
// middle, and usually a slide that winds down through it.
// ------------------------------------------------------------------------------------------
PLAY.shafts = {
  H: (r) => r.pick([4, 4.6, 5.4]),
  gen(c, r) {
    const { base, H } = c, hue = colours(r), done = [];
    for (let bj = 0; bj < c.zd.bh; bj++) for (let bi = 0; bi < c.zd.bw; bi++) {
      const a = r.pick([5, 6, 6, 7]), w = 3, o = a + w;   // half the hole, the width of the stair
      const cx = bi * B + r.int(o + 11, B - o - 7), cz = bj * B + r.int(o + 11, B - o - 7);
      if (c.anyKeep(cx - o - 2, cz - o - 2, cx + o + 2, cz + o + 2)) continue;
      // round it, from one corner back to it: down a riser of .4 a cell, with a landing at each corner
      const rise = r.pick([0.4, 0.4, 0.5]), bottom = -(rise * (4 * 2 * a - 5)), turn = r.int(0, 3), flip = r() < 0.5;
      const put = (u, v) => { if (flip) [u, v] = [v, u]; for (let k = 0; k < turn; k++) [u, v] = [-v - 1, u]; return [cx + u, cz + v]; };
      const hueDeep = hue[done.length % 4], ring = new Map();
      let y = 0, n = 0;
      for (let side = 0; side < 4; side++) {
        for (let k = 0; k < 2 * a + w; k++) {
          if (k < 2 * a && !(side === 0 && k < 1) && n < 4 * 2 * a - 5) { y -= rise; n++; }
          for (let t = 0; t < w; t++) {
            // side 0 runs along +u over the top of the hole (v = -a-1-t), and so on round
            const s = -a + k, q = -a - 1 - t, [u, v] = side === 0 ? [s, q] : side === 1 ? [-q - 1, s] : side === 2 ? [-s - 1, -q - 1] : [q, -s - 1];
            const [x, z] = put(u, v), i = c.i(x, z);
            c.F[i] = base + y; c.fm[i] = side === 3 && k >= 2 * a ? hueDeep : hue[(done.length + side) % 4]; c.wm[i] = hueDeep; c.cm[i] = c.pal.ceil;
            ring.set(i, y);
          }
        }
      }
      const deep = r.range(4.4, 6), level = base + bottom - 0.15;
      for (let v = -a; v < a; v++) for (let u = -a; u < a; u++) { const [x, z] = put(u, v), i = c.i(x, z); c.F[i] = level - deep; c.bal[i] = level; c.fm[i] = FLOOR; c.wm[i] = hueDeep; }
      // a padded edge along the top, but for where the stair begins
      for (let u = -o - 1; u <= o; u++) for (let v = -o - 1; v <= o; v++) {
        if (u > -o - 1 && u < o && v > -o - 1 && v < o) continue;
        const [x, z] = put(u, v), i = c.i(x, z);
        if (v < -a && u < -a) { c.fm[i] = hue[3]; continue; }   // the corner it starts at
        c.F[i] = base + RAIL; c.fm[i] = hue[3];
      }
      for (let u = -o - 2; u <= o + 1; u++) for (let v = -o - 2; v <= o + 1; v++) if (u === -o - 2 || u === o + 1 || v === -o - 2 || v === o + 1) { const [x, z] = put(u, v); if (c.inb(x, z) && onFloor(c, c.i(x, z))) c.wm[c.i(x, z)] = hue[1]; }
      // (the corner before the first step belongs to the last landing: it is the way on from the deck)
      for (let t = 0; t < w; t++) for (let k = 0; k < w; k++) { const [x, z] = put(-a - 1 - k, -a - 1 - t), i = c.i(x, z); ring.delete(i); c.F[i] = base; c.fm[i] = hue[3]; }
      // out over the middle: from the edge half way round, where the stair is well under it
      const board = (side, wide, len, off = 0) => {
        const cells = [];
        let ok = true;
        for (let k = 0; k <= w + len; k++) for (let t = 0; t < wide; t++) {
          const s = off - (wide >> 1) + t, q = -o - 1 + k, [u, v] = side === 1 ? [-q - 1, s] : side === 2 ? [-s - 1, -q - 1] : [q, -s - 1];
          const [x, z] = put(u, v), i = c.i(x, z);
          if (k && k <= w && !(ring.get(i) < -2.6)) ok = false;
          cells.push([x, z, k, t, i]);
        }
        if (!ok) return null;
        for (const [x, z, k, , i] of cells) { if (!k) { c.F[i] = base; c.wm[i] = hue[1]; continue; } c.column(x, z, [[c.F[i], base - 0.3, { f: c.fm[i], w: hueDeep, c: PLY }], [base, base + H, { f: hue[3], w: hue[1], c: c.pal.ceil }]]); }
        return cells;
      };
      board(2, 2, 2);
      // the slide's own landing: a panel across the end of it with a hole in it
      if (a >= 6 && r() < 0.85) {
        // (it goes in beside the middle, so as to wind round it)
        const lim = a * CELL - 0.8, off = (r() < 0.5 ? 1 : -1) * Math.floor((lim - 0.33) / CELL), side = r() < 0.5 ? 1 : 3, cells = board(side, 4, 0, off);
        if (cells) {
          for (const [x, z, k, t] of cells) if (k === w) {
            const i = c.i(x, z), low = c.F[i];
            if (t === 0 || t === 3) c.column(x, z, [[low, base - 0.3, { f: c.fm[i], w: hueDeep, c: PLY }], [base + 2, base + H, { f: hue[3], w: hue[1], c: c.pal.ceil }]]);
            else c.column(x, z, [[low, base - 0.3, { f: c.fm[i], w: hueDeep, c: PLY }], [base, base + DOORWAY, { f: hue[3], w: hue[3], c: hue[3] }], [base + 2, base + H, { f: hue[3], w: hue[1], c: c.pal.ceil }]]);
          }
          // where the middle of the hole's side is, and the way in from it
          const e = cells.filter((q) => q[2] === w && (q[3] === 1 || q[3] === 2)), s0 = cells.find((q) => q[2] === w - 1 && q[3] === 1), e0 = cells.find((q) => q[2] === w && q[3] === 1);
          const dx = e0[0] - s0[0], dz = e0[1] - s0[1], ex = ((e[0][0] + e[1][0]) / 2 + 0.5 + dx * 0.5 + c.gx0) * CELL, ez = ((e[0][1] + e[1][1]) / 2 + 0.5 + dz * 0.5 + c.gz0) * CELL;
          const mx = (c.gx0 + cx) * CELL, mz = (c.gz0 + cz) * CELL, turnR = Math.abs(off) * CELL, sx = mx - ex + dx * a * CELL * -1, sz = mz - ez + dz * a * CELL * -1;
          const ok = (x, z) => ((x - ex) * dx + (z - ez) * dz < 0.9 && Math.abs((x - ex) * dz + (z - ez) * dx) < 0.06) || (Math.abs(x - mx) < lim && Math.abs(z - mz) < lim);
          slide(c, r, ex - dx * 0.5, base + 0.1, ez - dz * 0.5, dx, dz, level + 0.45, ok, { spiral: (dz * sx - dx * sz > 0 ? 1 : -1) * turnR, lead: a * CELL + 0.5, steep: r.range(0.44, 0.52), tries: 6, clear: true });
        }
      }
      // it is lit from the bottom
      const col = r.pick([1, 3, 3, 4, 5]);
      for (const [u, v] of [[-a + 2, -a + 2], [a - 3, a - 3]]) { const [x, z] = put(u, v); c.light(x, z, 1, 1, { ghost: true, y: level + 1.5, E: 1.15, col }); }
      if (r() < 0.7) { const [x, z] = put(0, 0); c.light(x, z, 1, 1, { ghost: true, y: base + bottom * 0.5, E: 0.75, col }); }
      done.push([cx, cz]);
    }
    const p = r.pick([8, 10]);
    if (!done.length) lamps(c, r, p); else c.lightGrid(r, p, p, c.zd.lightP * 0.8, { size: [2, 2], well: 0 });
    // benches to put your shoes under
    strays(c, r, 0.3);
    benches(c, r, 4 * c.zd.bw * c.zd.bh);
  },
};

// ------------------------------------------------------------------------------------------
// Furniture: name -> cells across, cells deep, height
// ------------------------------------------------------------------------------------------
export const KIT = {
  pegs: [6, 1, 0.3], cubbies: [4, 1, 0.9], laid: [7, 2, 0.55], laid2: [11, 2, 0.55], rocker: [2, 1, 0.75], shapes: [3, 2, 0.6], trough: [4, 1, 0.55], toadstool: [2, 2, 0.5], tower: [2, 2, 1.3], cartons: [2, 1, 0.84],
  playstack: [1, 1, 1.05], playtheatre: [5, 2, 1.9], playsand: [3, 2, 0.55], playshoes: [4, 1, 0.8], playboat: [4, 2, 0.6], playsink: [4, 1, 0.6], playchange: [3, 2, 0.85], playdress: [2, 2, 0.7], playeasel: [2, 1, 1.1], playrolls: [3, 2, 0.6],
  rack: [3, 1, 1.35], parkbench: [4, 1, 0.45], seesaw: [5, 1, 0.5], lowlockers: [6, 1, 0.95], toyshelf: [4, 1, 1.05], wallbars: [4, 1, 0.6], mess: [7, 3, 0.62], teacher: [4, 2, 0.74], pupil: [2, 1, 0.6], smallchair: [1, 1, 0.64], cake: [2, 2, 0.6],
};
// Stand a piece at (x, z), its front towards side s (0 W, 1 E, 2 N, 3 S), if there are two clear cells round it; with its back
// to a wall if `wall`, which must go on past both its ends
// (the zone's own outside walls are only put up once it is done, and those to the east and south are the neighbour's)
export const walled = (c, x, z) => x <= 0 || z <= 0 || x >= c.W || z >= c.D || c.sol(x, z);
export function stand(c, name, x, z, s, wall = false) {
  const [across, deep, h] = KIT[name], w = s < 2 ? deep : across, d = s < 2 ? across : deep, back = s ^ 1, y = c.F[c.i(x, z)];
  for (let v = z - 2; v < z + d + 2; v++) for (let u = x - 2; u < x + w + 2; u++) {
    const off = back === 0 ? x - u : back === 1 ? u - x - w + 1 : back === 2 ? z - v : v - z - d + 1;
    if (wall && off > 0) { if (off === 1 && !walled(c, u, v)) return false; continue; }
    if (!c.inb(u, v)) return false;
    const i = c.i(u, v), inside = u >= x && v >= z && u < x + w && v < z + d;
    if (c.keep[i] || Math.abs(c.F[i] - y) > 0.01 || c.C[i] - y < 2.1 || c.dd[i] || (c.decks && c.decks[0].F[i] < 5000 && inside) || (c.bal && c.bal[i] > y)) return false;
  }
  const f = c.fm[c.i(x, z)];
  piece(c, name.replace(/\d$/, ''), [x, z], [x + w - 1, z + d - 1], [[-1, 0], [1, 0], [0, -1], [0, 1]][s], y, h, f);
  for (let v = z; v < z + d; v++) for (let u = x; u < x + w; u++) c.F[c.i(u, v)] += h;
  return true;
}
// up against whatever walls there are
export function lineWalls(c, r, names, n, tries = 900 * c.zd.bw * c.zd.bh) {
  for (let t = 0; t < tries && n > 0; t++) {
    const name = r.pick(names), s = r.int(0, 3), x = r.int(1, c.W - 1), z = r.int(1, c.D - 1);
    if (c.sol(x, z)) continue;
    const deep = KIT[name][1], bx = s === 0 ? x + deep : s === 1 ? x - 1 : x, bz = s === 2 ? z + deep : s === 3 ? z - 1 : z;
    if (!walled(c, bx, bz)) continue;
    if (stand(c, name, x, z, s, true)) n--;
  }
}
const benches = (c, r, n) => lineWalls(c, r, ['pegs', 'cubbies', 'pegs'], n);

// ------------------------------------------------------------------------------------------
// Rooms by a BSP: corridors, and off them parties, cloakrooms, washrooms, a room of balloons
// ------------------------------------------------------------------------------------------
function rooms(c, r, min, floor) {
  const out = [], doors = [], x1 = c.W, z1 = c.D;
  const wall = (v, s, a0, a1, more) => {
    for (let a = a0; a < a1; a++) v ? c.setSolid(s, a) : c.setSolid(a, s);
    for (let k = 1 + (more ? Math.floor((a1 - a0) / 15) : 0); k > 0; k--) { const w = r() < 0.7 ? 2 : 4, a = r.int(a0 + 1, Math.max(a0 + 1, a1 - w - 1)); doors.push([v, s, a, Math.min(w, a1 - a)]); }
  };
  const cut = (xa, za, xb, zb, deep) => {
    const w = xb - xa, d = zb - za;
    if ((w < 2 * min + 1 && d < 2 * min + 1) || (deep > 1 && w * d < 380 && r() < 0.45)) { out.push({ x0: xa, z0: za, x1: xb, z1: zb }); return; }
    const v = w >= 2 * min + 1 && (d < 2 * min + 1 || (w > d ? r() < 0.85 : r() < 0.15)), a0 = v ? xa : za, a1 = v ? xb : zb, p0 = v ? za : xa, p1 = v ? zb : xb;
    const sub = (lo, hi) => (v ? cut(lo, za, hi, zb, deep + 1) : cut(xa, lo, xb, hi, deep + 1));
    if (a1 - a0 >= 2 * min + 7 && deep < 2 && r() < 0.75) {
      const cw = r.int(4, 5), s = r.int(a0 + min, a1 - min - cw - 2);
      wall(v, s, p0, p1, true); wall(v, s + cw + 1, p0, p1, true);
      out.push(v ? { x0: s + 1, z0: za, x1: s + cw + 1, z1: zb, hall: 1 } : { x0: xa, z0: s + 1, x1: xb, z1: s + cw + 1, hall: 2 });
      sub(a0, s); sub(s + cw + 2, a1);
    } else { const s = r.int(a0 + min, a1 - min - 1); wall(v, s, p0, p1, false); sub(a0, s); sub(s + 1, a1); }
  };
  cut(1, 1, x1, z1, 0);
  const open = () => { for (const [v, s, a, w] of doors) for (let t = 0; t < w; t++) for (let k = -2; k <= 2; k++) {
    const x = v ? s + k : a + t, z = v ? a + t : s + k;
    if (x < 1 || z < 1 || x >= c.W || z >= c.D) continue;
    const i = c.i(x, z);
    if (k === 0 || c.F[i] > 5000) { c.single(x, z, c.base, c.base + (k === 0 ? 2.2 : c.H)); c.fm[i] = floor; }
  } };
  open();
  return { out, doors, open };
}
PLAY.party = {
  H: (r) => r.pick([2.8, 3, 3.2]),
  gen(c, r) {
    const { base } = c, { out, doors } = rooms(c, r, 9, LINO);
    const near = new Uint8Array(c.W * c.D);   // (a door, and what has to stay clear in front of it)
    for (const [v, s, a, w] of doors) for (let t = -1; t <= w; t++) for (let k = -4; k <= 4; k++) { const x = v ? s + k : a + t, z = v ? a + t : s + k; if (c.inb(x, z)) near[c.i(x, z)] = 1; }
    for (const m of out) {
      const w = m.x1 - m.x0, d = m.z1 - m.z0, cx = (m.x0 + m.x1) >> 1, cz = (m.z0 + m.z1) >> 1;
      const kind = m.hall ? 'hall' : w * d < 90 ? r.pick(['wash', 'store', 'cloak', 'change']) : r.weighted([['party', 38], ['waiting', 8], ['cakes', 7], ['play', 14], ['balloons', 10], ['cloak', 8], ['balls', 12], ['puppets', 9], ['paint', 10], ['nap', 7], ['away', 7]]);
      const fm = { hall: LINO, wash: WET, store: LINO, cloak: LINO, party: LINO, waiting: FELT, cakes: LINO, play: ROADS, balloons: MATS, balls: MATS, change: WET, puppets: FELT, paint: LINO, nap: FELT, away: LINO }[kind];
      const wm = { hall: PAINT, wash: WET, store: LAYER.PLASTER, cloak: PAINT, party: PARTY, waiting: PARTY, cakes: PARTY, play: MURAL, balloons: PARTY, balls: r.pick(PADS), change: WET, puppets: r.pick(PADS), paint: PAINT, nap: PAINT, away: LAYER.PLASTER }[kind];
      for (let z = m.z0; z < m.z1; z++) for (let x = m.x0; x < m.x1; x++) { const i = c.i(x, z); if (c.F[i] > 5000) continue; c.fm[i] = fm; c.wm[i] = wm; c.cm[i] = TILES; }
      const lit = kind !== 'waiting' && r() < c.zd.lightP + 0.1;
      if (m.hall) { for (let t = 4; t < (m.hall === 1 ? d : w) - 2; t += 8) if (r() < c.zd.lightP + 0.2) m.hall === 1 ? c.panel(cx, m.z0 + t, { size: [2, 2] }) : c.panel(m.x0 + t, cz, { size: [2, 2] }); }
      else for (let z = m.z0 + 4; z < m.z1 - 2; z += 8) for (let x = m.x0 + 4; x < m.x1 - 2; x += 8) if (lit) c.panel(x, z, { size: [2, 2] });
      if (kind === 'party') {
        // tables as long as the room, laid
        const long = w > d, len = long ? w : d, name = len >= 17 ? 'laid2' : 'laid', n = KIT[name][0], across = long ? d : w;
        for (let v = 3; v + 4 < across; v += 6) for (let u = 3; u + n + 2 < len; u += n + 3) {
          const x = long ? m.x0 + u : m.x0 + v, z = long ? m.z0 + v : m.z0 + u;
          if (!stand(c, name, x, z, long ? 3 : 1)) continue;
          if (r() < 0.6) balloons(c, r, x + (long ? n / 2 : 1), z + (long ? 1 : n / 2), r.int(1, 3), 2.4, 0.25);
        }
      } else if (kind === 'waiting') {   // everything is ready, and the lights have been put out but for the one over the cake
        const long = w > d, n = KIT.laid[0];
        if (stand(c, 'laid', long ? cx - (n >> 1) : cx - 1, long ? cz - 1 : cz - (n >> 1), long ? 3 : 1)) c.panel(cx, cz, { size: [2, 2], stay: true, flick: false, E: 1.05, col: 1 });
        balloons(c, r, cx, cz, r.int(5, 9), Math.min(w, d) / 2 - 1, 0);
      } else if (kind === 'cakes') {     // a cake to a table, and tables from wall to wall
        for (let z = m.z0 + 2; z + 3 < m.z1; z += 4) for (let x = m.x0 + 2; x + 3 < m.x1; x += 4) stand(c, 'cake', x, z, 3);
      } else if (kind === 'balloons') balloons(c, r, cx, cz, Math.round(w * d / 5), Math.min(w, d) / 2 - 0.8, 0.35);
      else if (kind === 'balls') {   // the whole of the floor, a step down
        const deep = q2(r.range(0.6, 1.2));
        for (let z = m.z0 + 1; z < m.z1 - 1; z++) for (let x = m.x0 + 1; x < m.x1 - 1; x++) { const i = c.i(x, z); if (!onFloor(c, i) || near[i] || c.keep[i]) continue; c.F[i] = base - deep; c.bal[i] = base - 0.12; c.fm[i] = FLOOR; }
      } else if (kind === 'play') {
        for (let k = 0; k < 7; k++) stand(c, r.pick(['shapes', 'tower', 'rocker', 'toadstool', 'rocker', 'playboat', 'playsand', 'playdress']), r.int(m.x0 + 2, m.x1 - 5), r.int(m.z0 + 2, m.z1 - 5), r.int(0, 3));
      } else if (kind === 'puppets') {   // a theatre at one end, its curtain shut, and every chair turned to it
        const long = w > d, len = long ? w : d, across = long ? d : w, back = r() < 0.5, at = (u, v) => [m.x0 + (long ? (back ? len - 1 - u : u) : v), m.z0 + (long ? v : (back ? len - 1 - u : u))];
        const toward = long ? (back ? 1 : 0) : back ? 3 : 2, mid = across >> 1;
        const [tx, tz] = at(2, mid - 2), [ux, uz] = at(3, mid + 2);
        stand(c, 'playtheatre', Math.min(tx, ux), Math.min(tz, uz), toward ^ 1);
        for (let u = 8; u < len - 3; u += 3) for (let v = 2; v < across - 2; v += 2) if (r() < 0.9) stand(c, 'smallchair', ...at(u, v), toward);
      } else if (kind === 'paint') {
        for (let z = m.z0 + 3; z + 3 < m.z1; z += 5) for (let x = m.x0 + 3; x + 3 < m.x1; x += 5) if (r() < 0.8) stand(c, r.pick(['playeasel', 'playeasel', 'playeasel', 'playsand']), x, z, r.int(0, 1) + 2);
        lineWalls(c, r, ['playsink'], 4);
      } else if (kind === 'nap') {   // the mats out, one beside the next, with room between for somebody to walk round and look
        const col = r.pick([BLUE, RED, GREEN]);
        for (let z = m.z0 + 2; z + 4 < m.z1; z += 6) for (let x = m.x0 + 2; x + 2 < m.x1; x += 4) if (r() < 0.93) for (let v = z; v < z + 4; v++) for (let u = x; u < x + 2; u++) { const i = c.i(u, v); if (onFloor(c, i)) c.fm[i] = col; }
        lineWalls(c, r, ['playrolls', 'playrolls', 'playshoes'], 4);
      } else if (kind === 'away') {   // tables gone, chairs put one on another
        for (let k = 0; k < Math.round(w * d / 26); k++) stand(c, r.pick(['playstack', 'playstack', 'playstack', 'playrolls', 'cartons', 'playdress']), r.int(m.x0 + 2, m.x1 - 4), r.int(m.z0 + 2, m.z1 - 4), r.int(0, 3));
      } else if (kind === 'change') {
        stand(c, 'playchange', cx - 1, cz - 1, r.int(0, 3)); stand(c, 'playsink', cx - 2, m.z0 + 2, 3);
      }
    }
    lineWalls(c, r, ['pegs', 'pegs', 'cubbies', 'trough', 'cartons', 'shapes', 'playshoes', 'playstack', 'playsink', 'playchange', 'playdress'], 13 * c.zd.bw * c.zd.bh);
    strays(c, r);
  },
};
// The cloakroom: aisles of pegs, nobody's coats, and the way through
PLAY.cloaks = {
  H: () => 3.2,
  gen(c, r) {
    const { out } = rooms(c, r, 13, LINO), pick = (m) => hash(c.zd.seed, m.x0, m.z0, 3401) % 4;   // (0, 1: pegs, as ever; 2: where the shoes went; 3: the dressing-up)
    for (const m of out) {
      const k = m.hall ? 0 : pick(m);
      for (let z = m.z0; z < m.z1; z++) for (let x = m.x0; x < m.x1; x++) { const i = c.i(x, z); if (c.F[i] < 5000) { c.wm[i] = m.hall ? PAINT : [MURAL, MURAL, PAINT, PARTY][k]; c.cm[i] = TILES; c.fm[i] = m.hall ? LINO : [MATS, MATS, LINO, FELT][k]; } }
      for (let z = m.z0 + 4; z < m.z1 - 1; z += 8) for (let x = m.x0 + 4; x < m.x1 - 1; x += 8) c.panel(x, z, { size: [2, 2] });
    }
    playhouse(c, r);
    for (const m of out) {
      if (m.hall) continue;
      const k = pick(m), names = [['cubbies', 'cubbies', 'pegs', 'pegs', 'pegs'], ['cubbies', 'pegs', 'pegs', 'playrolls'], ['playshoes', 'playshoes', 'playshoes', 'cubbies'], ['playdress', 'playdress', 'rack', 'smallchair', 'playtheatre']][k];
      for (let z = m.z0 + 4; z + 3 < m.z1; z += 5) for (let x = m.x0 + 3; x + 8 < m.x1; x += 9) stand(c, r.pick(names), x, z, 3);
    }
    lineWalls(c, r, ['pegs', 'pegs', 'pegs', 'cubbies', 'playshoes', 'playstack'], 16);
    strays(c, r, 2);
    for (let k = 0; k < 3; k++) balloons(c, r, r.int(8, 40), r.int(8, 40), 2, 2, 0.4);
  },
};
// Where you come out: the house in the stadium (`final` in arch-sports.js) again, every light on, its door as high as it was and all the rest of it
// shrunk to fit under the ceiling of a cloakroom. One small room, nothing in it, and no way on through it. It stands clear of everything,
// its door to the longest view there is (`spawn`: a step out of that door, facing away from it).
const HUT = { w: 8, d: 6, before: 5 };
function playhouse(c, r) {
  let best = null;
  const free = (x0, z0, x1, z1) => { if (x0 < 1 || z0 < 1 || x1 > c.W || z1 > c.D || c.anyKeep(x0, z0, x1, z1)) return false; for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) if (!onFloor(c, c.i(x, z))) return false; return true; };
  // (u across the front of it, v from its door inwards)
  const map = (dir, x, z) => (u, v) => (dir === 2 ? [x + u, z + v] : dir === 3 ? [x + u, z - v] : dir === 0 ? [x + v, z + u] : [x - v, z + u]);
  for (let t = 0; t < 1600; t++) {
    const dir = r.int(0, 3), P = map(dir, r.int(2, c.W - 2), r.int(2, c.D - 2)), a = P(-1, -HUT.before), b = P(HUT.w, HUT.d);
    if (!free(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]) + 1, Math.max(a[1], b[1]) + 1)) continue;
    let far = 0;
    for (; far < 40; far++) { const [x, z] = P(HUT.w / 2, -1 - far); if (!c.inb(x, z) || !onFloor(c, c.i(x, z))) break; }
    if (!best || far > best.far) best = { far, P };
  }
  if (!best) return;   // (then you just start somewhere in it)
  const { P } = best, { base } = c, top = base + c.H, door = HUT.w / 2 - 1, rh = (v) => Math.min(top - 0.2, base + 2.4 + 0.2 * Math.min(v, HUT.d - 1 - v));
  for (let v = -1; v <= HUT.d; v++) for (let u = -1; u <= HUT.w; u++) {
    const [x, z] = P(u, v), i = c.i(x, z), R = rh(v), out = u < 0 || v < 0 || u === HUT.w || v === HUT.d, edge = !out && (u === 0 || v === 0 || u === HUT.w - 1 || v === HUT.d - 1);
    const way = v === 0 && u >= door && u < door + 2, pane = edge && !way && ((v === 0 || v === HUT.d - 1) ? u === 1 || u === HUT.w - 2 : v === 2 || v === 3);
    if (out) { c.deck(x, z, base + 2.4, top, base + 2.25); c.cm[i] = LAYER.PLASTER; c.wm[i] = PLY; }
    else if (edge && !way && !pane) { c.single(x, z, R, top); c.fm[i] = RED; c.wm[i] = PLY; continue; }
    else { c.F[i] = pane ? base + 0.9 : base; c.C[i] = base + (way || pane ? 2.05 : 2.2); c.F2[i] = R; c.C2[i] = top; c.dd[i] = 0; c.fm[i] = pane ? PLY : FELT; c.wm[i] = PARTY; c.cm[i] = LAYER.PLASTER; }
    c.fm2[i] = RED; c.wm2[i] = PLY; c.cm2[i] = TILES;
  }
  for (const u of [1, HUT.w - 3]) { const [ax, az] = P(u, 2), [bx, bz] = P(u + 1, 3); c.light(Math.min(ax, bx), Math.min(az, bz), 2, 2, { well: 0, stay: true, flick: false, dead: false, col: 1, E: 1.1 }); }
  const f0 = P(1, -HUT.before), f1 = P(HUT.w - 2, -1);
  c.markKeep(Math.min(f0[0], f1[0]), Math.min(f0[1], f1[1]), Math.max(f0[0], f1[0]) + 1, Math.max(f0[1], f1[1]) + 1);   // (nobody's pegs in front of it)
  const [sx, sz] = P(door, -2), [tx, tz] = P(door + 1, -2), [ox, oz] = P(door, -3);
  c.spawn = { x: (c.gx0 + (sx + tx + 1) / 2) * CELL, z: (c.gz0 + (sz + tz + 1) / 2) * CELL, y: base, yaw: Math.atan2(-(ox - sx), -(oz - sz)) };
}

// ------------------------------------------------------------------------------------------
// The burrow: cut out of solid foam. Nodes on a grid, passages between them, all of it low; where a passage dips it is
// full of balls.
// ------------------------------------------------------------------------------------------
PLAY.burrow = {
  H: (r) => r.pick([2.8, 3.2]),
  gen(c, r) {
    const { W, D, base } = c, S = 9, nx = Math.floor((W - 6) / S), nz = Math.floor((D - 6) / S), hue = colours(r);
    const lies = hash(c.zd.seed, 0, 0, 3411) % 4, one = hue[0];   // (1: all of it one colour; 2: things were carried in and left; 3: two colours, a band of each)
    c.fillSolid(1, 1, W, D);
    const X = (i) => 5 + i * S + ((W - 6 - nx * S) >> 1), Z = (j) => 5 + j * S + ((D - 6 - nz * S) >> 1), tint = (x, z) => (lies === 1 ? one : lies === 3 ? hue[Math.floor((x + z) / 5) & 1] : hue[hash(c.zd.seed, Math.floor(x / 11), Math.floor(z / 11), 3) % 5]);
    const carve = (x0, z0, x1, z1, h, sink = 0) => {
      for (let z = Math.max(1, z0); z < Math.min(D, z1); z++) for (let x = Math.max(1, x0); x < Math.min(W, x1); x++) {
        const i = c.i(x, z), was = c.F[i] < 5000;
        if (was && sink) continue;   // (a dip does not undo what is there)
        if (was && !sink && c.F[i] < base) { c.bal[i] = -1e4; }
        c.C[i] = Math.max(was ? c.C[i] : -1e9, base + h); c.F[i] = base - sink;
        if (sink) c.bal[i] = base - 0.1;
        c.fm[i] = c.wm[i] = c.cm[i] = tint(x, z);
        if (sink) c.fm[i] = FLOOR;
      }
    };
    const n = nx * nz, uf = new Int32Array(n).map((_, k) => k), find = (a) => { while (uf[a] !== a) a = uf[a] = uf[uf[a]]; return a; }, links = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (i + 1 < nx) links.push([i, j, 1, 0]); if (j + 1 < nz) links.push([i, j, 0, 1]); }
    r.shuffle(links);
    // chambers first, some of them tall
    const size = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = r() < 0.5 ? 2 : r.int(3, 6), h = a > 3 ? r.pick([2.4, c.H, c.H]) : r.pick([2, 2.2]);
      size.push(a); carve(X(i) - (a >> 1), Z(j) - (a >> 1), X(i) + ((a + 1) >> 1), Z(j) + ((a + 1) >> 1), h);
      if (a > 3 && r() < c.zd.lightP) c.light(X(i) - 1, Z(j) - 1, 2, 2, { E: 0.9, col: r() < 0.55 ? undefined : r.int(2, 5) });
    }
    for (const [i, j, dx, dz] of links) {
      const A = find(i + j * nx), C2 = find(i + dx + (j + dz) * nx);
      if (A === C2 && r() > 0.3) continue;
      uf[A] = C2;
      const w = r() < 0.7 ? 2 : 3, x = X(i) - 1, z = Z(j) - 1, h = r.pick([1.8, 1.8, 2, 2.2]);
      if (r() < 0.34) {   // full of balls, with a sill at each end
        const s = q2(r.range(0.6, 1.4)), e = 3;
        if (dx) { carve(x + e, z, x + S - e + 1, z + w, h, s); carve(x, z, x + e, z + w, h); carve(x + S - e + 1, z, x + S + 2, z + w, h); }
        else { carve(x, z + e, x + w, z + S - e + 1, h, s); carve(x, z, x + w, z + e, h); carve(x, z + S - e + 1, x + w, z + S + 2, h); }
      } else if (dx) carve(x, z, x + S + 2, z + w, h); else carve(x, z, x + w, z + S + 2, h);
    }
    // the doorways: straight in as far as the first node's line, then along it
    for (const p of c.ports) {
      const m = p.a + (p.w >> 1) - 1, V = p.side < 2 ? W : D, e = p.side & 1;
      const i = p.side < 2 ? (e ? nx - 1 : 0) : Math.max(0, Math.min(nx - 1, Math.round((m - X(0)) / S))), j = p.side < 2 ? Math.max(0, Math.min(nz - 1, Math.round((m - Z(0)) / S))) : e ? nz - 1 : 0;
      const nxt = p.side < 2 ? X(i) : Z(j), to = p.side < 2 ? Z(j) : X(i), from = e ? V : 1;
      const lo = Math.min(from, nxt - 1), hi = Math.max(from, nxt + 1), a = Math.min(m, to - 1), b = Math.max(m + 2, to + 1);
      if (p.side < 2) { carve(lo, m, hi, m + 2, 2.2); carve(nxt - 1, a, nxt + 1, b, 2.2); } else { carve(m, lo, m + 2, hi, 2.2); carve(a, nxt - 1, b, nxt + 1, 2.2); }
    }
    // (what one passage has left of another's dip, if it is no more than a ditch, is floor)
    for (let z = 1; z < D; z++) for (let x = 1; x < W; x++) if (c.bal[c.i(x, z)] > -5000 && c.anyKeep(x - 2, z - 2, x + 3, z + 3)) { const i = c.i(x, z); c.F[i] = base; c.bal[i] = -1e4; c.fm[i] = c.wm[i]; }
    const dip = (x, z) => c.inb(x, z) && c.F[c.i(x, z)] < base - 0.1, thin = [];
    for (let z = 1; z < D; z++) for (let x = 1; x < W; x++) if (dip(x, z) && ![[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([a, b]) => dip(x + a, z + b) && dip(x + a + 1, z + b) && dip(x + a, z + b + 1) && dip(x + a + 1, z + b + 1))) thin.push(c.i(x, z));
    for (const i of thin) { c.F[i] = base; c.bal[i] = -1e4; c.fm[i] = c.wm[i]; }
    // (in some of the chambers, something somebody pushed in there: it was not small enough to take out again)
    const d = makeRng(hash(c.zd.seed, 0, 0, 3412));
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (size[i + j * nx] > 4 && d() < (lies === 2 ? 0.85 : 0.22)) {
      const what = d.pick(['shapes', 'playboat', 'playdress', 'rocker', 'playstack', 'playrolls', 'toadstool']);
      stand(c, what, X(i) - 1, Z(j) - 1, d.int(0, 3));
    }
    strays(c, r, 0.8);
  },
};

// ------------------------------------------------------------------------------------------
// Paddling pools: round, painted, a hand deep, one after another
// ------------------------------------------------------------------------------------------
PLAY.splash = {
  H: (r) => r.pick([3.2, 4, 5]),
  gen(c, r) {
    const { W, D, base } = c, S = r.pick([13, 15, 17]), hue = colours(r), lies = hash(c.zd.seed, 0, 0, 3421) % 4;   // (1: troughs, long and straight; 2: drained, and the boats left in them)
    c.fm.fill(WET);
    if (lies === 1) {   // long straight ones side by side, the walks between them
      const turn = hash(c.zd.seed, 0, 0, 3422) & 1, along = turn ? D : W, across = turn ? W : D, wide = r.int(5, 8);
      for (let v = 6; v + wide < across - 5; v += wide + r.int(5, 7)) for (let u0 = r.int(5, 9); u0 + 8 < along - 5;) {
        const len = Math.min(r.int(16, 34), along - 5 - u0), at = (u, q) => (turn ? [q, u] : [u, q]), dry = r() < 0.15;
        const [ax, az] = at(u0, v), [bx, bz] = at(u0 + len, v + wide);
        if (!c.anyKeep(ax - 2, az - 2, bx + 2, bz + 2)) for (let z = az; z < bz; z++) for (let x = ax; x < bx; x++) {
          const i = c.i(x, z); if (!onFloor(c, i)) continue;
          c.F[i] = base - 0.3; c.fm[i] = c.wm[i] = AQUA; if (!dry) c.wat[i] = base - 0.08;
        }
        u0 += len + r.int(5, 8);
      }
    } else if (r() < 0.25) {   // one of them, for all of the children there are
      const src = c.keep.slice(); for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) if (x < 2 || z < 2 || x >= W - 1 || z >= D - 1) src[c.i(x, z)] = 1;
      const far = distField(W, D, src, true), i = far.reduce((b, f, k) => (f > far[b] ? k : b), 0), a = Math.min(20, far[i] / 1.08 - 3.5), cx = i % W, cz = (i / W) | 0, n = Math.ceil(a) + 2;
      for (let v = -n; v < n; v++) for (let u = -n; u < n; u++) if (Math.hypot(u + 0.5, v + 0.5) < a) { const q = c.i(cx + u, cz + v); c.F[q] = base - 0.4; c.fm[q] = c.wm[q] = AQUA; c.wat[q] = base - 0.1; }
      c.props.push({ name: 'inflated', x: c.gx0 + cx - n, z: c.gz0 + cz - n, w: 2 * n, d: 2 * n, yaw: 0, y: base, h: a * CELL });
    } else for (let z = 7; z + 5 < D; z += S) for (let x = 7; x + 5 < W; x += S) {
      const a = r.range(3.2, S / 2 - 1.6), cx = x + r.int(0, 3), cz = z + r.int(0, 3), n = Math.ceil(a) + 2, dry = r() < 0.2;
      if (cx - n < 3 || cz - n < 3 || cx + n > W - 3 || cz + n > D - 3 || c.anyKeep(cx - n, cz - n, cx + n, cz + n)) continue;
      const deep = r() < 0.75 ? 0.3 : 0.45, ring = r.int(0, 3), empty = dry || lies === 2;
      for (let v = -n; v < n; v++) for (let u = -n; u < n; u++) {
        const e = Math.hypot(u + 0.5, v + 0.5), i = c.i(cx + u, cz + v);
        if (e < a) { c.F[i] = base - deep; c.fm[i] = AQUA; c.wm[i] = AQUA; if (!empty) c.wat[i] = base - 0.08; }
      }
      if (lies === 2 && a > 4) stand(c, hash(c.zd.seed, cx, cz, 3423) % 3 ? 'playboat' : 'playdress', cx - 2, cz - 1, ring);
      // the ring blown up round it: only to look at, you step over it
      c.props.push({ name: 'inflated', x: c.gx0 + cx - n, z: c.gz0 + cz - n, w: 2 * n, d: 2 * n, yaw: ring * Math.PI / 2, y: base, h: a * CELL });
      if (r() < 0.35) toy(c, SUNK, cx, base - deep, cz, r.int(0, 5));
    }
    for (let k = 0; k < 24; k++) stand(c, r.pick(['toadstool', 'rocker', 'shapes', 'playsand', 'playboat']), r.int(4, W - 6), r.int(4, D - 6), r.int(0, 3));
    lamps(c, r, r.pick([8, 10]));
    lineWalls(c, r, ['pegs', 'cubbies', 'pegs', 'playshoes', 'playshoes', 'playchange'], 7 * c.zd.bw * c.zd.bh);
    strays(c, r, 1.5);
  },
};

// ------------------------------------------------------------------------------------------
// Building blocks the size of rooms: cubes, slabs on slabs, bridges you walk under. Something was being built.
// ------------------------------------------------------------------------------------------
PLAY.blocks = {
  H: (r, lv, big) => (big > 1 ? r.pick([7, 8, 9]) : r.pick([5.4, 6.4])),
  gen(c, r) {
    const { W, D, base, H } = c, used = new Uint8Array(W * D), hue = colours(r), big = c.zd.bw * c.zd.bh;
    const free = (x0, z0, x1, z1, g) => { if (x0 - g < 3 || z0 - g < 3 || x1 + g > W - 2 || z1 + g > D - 2 || c.anyKeep(x0 - g, z0 - g, x1 + g, z1 + g)) return false; for (let z = z0 - g; z < z1 + g; z++) for (let x = x0 - g; x < x1 + g; x++) if (used[x + z * W]) return false; return true; };
    const mark = (x0, z0, x1, z1) => { for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) used[x + z * W] = 1; };
    const block = (x0, z0, x1, z1, y0, y1, hu) => {   // solid from y0 to y1 over its cells
      for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
        const i = c.i(x, z);
        if (y0 <= 0) { c.single(x, z, base + y1, base + H); c.fm[i] = c.wm[i] = hu; c.cm[i] = c.pal.ceil; }
        else c.column(x, z, [[base, base + y0, { f: c.pal.floor, w: hu, c: hu }], [base + y1, base + H, { f: hu, w: hu, c: c.pal.ceil }]]);
      }
      for (let z = z0 - 1; z <= z1; z++) for (let x = x0 - 1; x <= x1; x++) if (c.inb(x, z) && onFloor(c, c.i(x, z)) && c.decks[0].F[c.i(x, z)] > 5000) c.wm[c.i(x, z)] = hu;
    };
    const way = r(), lies = hash(c.zd.seed, 0, 0, 3431) % 4;   // (1: walls, to chest and higher, going nowhere; 2: gates, one behind another)
    if (lies === 1) {
      for (let k = 0; k < 16 * big; k++) {
        const flat = r() < 0.5, len = r.int(8, 22), x = r.int(4, W - 6), z = r.int(4, D - 6), a = flat ? len : 3, b = flat ? 3 : len;
        if (!free(x, z, x + a, z + b, 3)) continue;
        mark(x, z, x + a, z + b); block(x, z, x + a, z + b, 0, r.pick([1.2, 1.6, 2, 2.4]), r.pick(hue));
      }
    } else if (lies === 2) {
      const flat = r() < 0.5, x = r.int(6, W >> 1), z = r.int(6, D >> 1), hu = r.pick(hue);
      for (let k = 0; k < 7 * big; k++) {
        const u = flat ? x + k * 6 : x, v = flat ? z : z + k * 6, a = flat ? 3 : 14, b = flat ? 14 : 3;
        if (u + a > W - 4 || v + b > D - 4) break;
        if (!free(u, v, u + a, v + b, 1)) continue;
        mark(u, v, u + a, v + b);
        for (const o of [0, 11]) block(flat ? u : u + o, flat ? v + o : v, flat ? u + 3 : u + o + 3, flat ? v + o + 3 : v + 3, 0, 3, hu);
        block(u, v, u + a, v + b, 2.2, 3, hue[(k & 1) + 1]);
      }
    } else if (way < 0.2) {          // put away: every one the same size, the same way round and as far from the next; and one that is not
      const s = r.pick([4, 5, 6]), step = s + r.pick([3, 4]), all = [];
      for (let z = 4; z + s < D - 3; z += step) for (let x = 4; x + s < W - 3; x += step) if (free(x, z, x + s, z + s, 1)) all.push([x, z]);
      const odd = r.int(0, Math.max(0, all.length - 1));
      all.forEach(([x, z], k) => { mark(x, z, x + s, z + s); if (k !== odd) block(x, z, x + s, z + s, 0, q2(s * CELL), hue[0]); else if (r() < 0.6) block(x, z, x + s, z + s, 0, 0.6, hue[1]); });
    } else if (way < 0.38) {   // a hill of them, a course at a time, as high as the ceiling lets anybody stand
      const src = c.keep.slice(); for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) if (x < 3 || z < 3 || x >= W - 3 || z >= D - 3) src[c.i(x, z)] = 1;
      const far = distField(W, D, src, true), top = Math.floor((H - 2.4) / 0.4);
      for (let z = 1; z < D; z++) for (let x = 1; x < W; x++) { const i = c.i(x, z), k = Math.min(top, Math.floor((far[i] - 1) / 2)); if (k > 0) { c.F[i] = base + 0.4 * k; c.fm[i] = hue[k % 4]; used[i] = 1; } }
    }
    for (let k = 0, n = 26 * big; k < n; k++) {
      const s = r.pick([4, 5, 6, 8]), x = r.int(4, W - 12), z = r.int(4, D - 12), t = r(), hu = r.pick(hue), h = q2(s * CELL);
      if (t < 0.4) {   // a cube, and sometimes another on it, not quite square
        if (!free(x, z, x + s, z + s, 2)) continue;
        mark(x, z, x + s, z + s);
        block(x, z, x + s, z + s, 0, h, hu);
        if (r() < 0.5 && 2 * h < H - 0.5) for (let v = 1; v < s; v++) for (let u = 1; u < s; u++) { const i = c.i(x + u, z + v); c.F[i] = base + h * 2 - 0.4; c.fm[i] = hu; }
      } else if (t < 0.72) {   // two uprights and a slab across them
        const len = s + r.int(5, 9), up = q2(r.range(2.2, Math.min(3.4, H - 2.6))), v = r() < 0.5, a = v ? len : 4, b = v ? 4 : len;
        if (!free(x, z, x + a, z + b, 2)) continue;
        mark(x, z, x + a, z + b);
        block(x, z, x + a, z + b, up, up + 0.8, r.pick(hue));
        for (const o of [0, len - 3]) block(v ? x + o : x, v ? z : z + o, v ? x + o + 3 : x + a, v ? z + b : z + o + 3, 0, up + 0.8, hu);
      } else {   // a flight of slabs, going up to nothing
        const n2 = r.int(5, 9), v = r() < 0.5, a = v ? n2 * 2 : 5, b = v ? 5 : n2 * 2;
        if (!free(x, z, x + a, z + b, 2)) continue;
        mark(x, z, x + a, z + b);
        for (let e = 0; e < n2; e++) if ((e + 1) * 0.4 < H - 2) block(v ? x + e * 2 : x, v ? z : z + e * 2, v ? x + e * 2 + 2 : x + a, v ? z + b : z + e * 2 + 2, 0, (e + 1) * 0.4, hue[e % 4]);
      }
    }
    for (let k = 0; k < 10 * big; k++) stand(c, r.pick(['shapes', 'tower', 'toadstool', 'playrolls', 'playstack']), r.int(4, W - 6), r.int(4, D - 6), r.int(0, 3));
    lamps(c, r, r.pick([9, 11, 13]));
    strays(c, r, 3);
    if (r() < 0.4) balloons(c, r, W / 2, D / 2, 6 * big, W / 2.4, 0.2);
  },
};

// ------------------------------------------------------------------------------------------
// The way out. Every lamp is dead. In the middle of the hall stairs of foam go up to a hole in a panel, and out of it
// comes a slide that is lit from inside: it winds down, through the floor, and on down for as far as you can see.
// ------------------------------------------------------------------------------------------
PLAY.chute = {
  H: () => 9,
  gen(c, r) {
    const { W, D, base, H } = c, { px, pz, dir } = c.world.exitSpot(c.zd.bx, c.zd.bz), a = CHUTE.half;
    c.fm.fill(MATS); c.wm.fill(BLUE);
    // (u, v): u from the stairs over the hole, v across, from its middle
    const at = (u, v) => { for (let k = 0; k < dir; k++) [u, v] = [-v - 1, u]; return [px + u, pz + v]; };
    for (let v = -a; v < a; v++) for (let u = -a; u < a; u++) { const [x, z] = at(u, v), i = c.i(x, z); c.F[i] = base - 90; c.fm[i] = c.wm[i] = LAYER.DARK; }
    for (let v = -a - 2; v < a + 2; v++) for (let u = -a - 2; u < a + 2; u++) if (u < -a || v < -a || u >= a || v >= a) { const [x, z] = at(u, v); c.fm[c.i(x, z)] = FELT; }
    const top = 12, h = top * 0.4;
    for (let v = -a - 5; v < 8; v++) for (let u = -a - 5; u < -a; u++) {
      const [x, z] = at(u, v), i = c.i(x, z), k = Math.min(top, v + a + 6);
      c.F[i] = base + k * 0.4; c.fm[i] = v >= 1 ? RED : [RED, YELLOW][k & 1];
      if (v >= 1 && u === -a - 1) {   // the panel, and the hole in it
        const hole = v === 3 || v === 4;
        c.column(x, z, hole ? [[base + h, base + h + DOORWAY, { f: RED, w: RED, c: RED }], [base + h + 2, base + H, { f: YELLOW, w: BLUE, c: c.pal.ceil }]] : [[base + h + 2, base + H, { f: YELLOW, w: BLUE, c: c.pal.ceil }]]);
      } else if (v === 7 || (v >= 1 && u === -a - 5)) c.F[i] = base + h + RAIL;
    }
    for (let v = -a - 6; v < 9; v++) for (const u of [-a - 6, -a]) { const [x, z] = at(u, v); if (onFloor(c, c.i(x, z))) c.wm[c.i(x, z)] = YELLOW; }
    // straight in, then round and round. (Cells to metres: the middle of the hole, and 2 m out from it)
    const [x0, z0] = at(-a, 4), [x1, z1] = at(-a + 1, 4), dx = x1 - x0, dz = z1 - z0, across = at(-a, 5), sx = across[0] - x0, sz = across[1] - z0;
    const mx = (c.gx0 + px) * CELL, mz = (c.gz0 + pz) * CELL, ex = mx - dx * a * CELL + sx * 2, ez = mz - dz * a * CELL + sz * 2;
    slide(c, r, ex - dx * 0.5, base + h + 0.1, ez - dz * 0.5, dx, dz, base - 42, () => true, { spiral: (dx * sz - dz * sx > 0 ? 1 : -1) * COIL.radius, lead: a * CELL + 0.8, steep: COIL.steep, tries: 1, r: COIL.r, colour: COIL.colour, glow: COIL.glow });
    // (it has no end: arrival.js. Far enough down there is no other light on it than its own)
    const way = c.slides.at(-1); Object.assign(way, { coil: [20, way.pts.length / 3 - 10], endless: true, own: [base - 2, base - 7] });
    for (const y of [0.6, 2.2, 4]) c.light(px - 1, pz - 1, 2, 2, { ghost: true, y: base + y, E: 1, col: 6 });
    for (let z = 6; z < D - 3; z += 9) for (let x = 6; x < W - 3; x += 9) c.panel(x, z, { dead: true, well: 0, size: [2, 2] });
    strays(c, r, 3);
  },
};

for (const a of Object.values(PLAY)) a.gen = noted(a.gen);
