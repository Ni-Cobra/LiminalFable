// Level 6 — an airport at night, every light on, nobody there; and the underground beneath it.
//   Above, on islands: halls that are one hall, seventy metres deep and up to two hundred long, under a roof so high that it is not
//   built at all (SKY: the shader draws a roof a long way over the ceiling there is, materials.js), with glass all round and the
//   night and the aircraft behind it (NIGHT: drawn by the shader too). Everything in them is low and stands about in all that room:
//   lounge     rows of seats, all facing one way
//   checkin    desks round a belt, rope mazes, nobody
//   kiosks     shops the size of a room, with roofs of their own
//   movers     moving walkways, side by side
//   boards     a board as wide as a street that turns over to nothing
//   security   lanes, with trays still coming out
//   reclaim    a carousel, and one suitcase on it
//   floor      nothing at all but the floor
//   loft       a gallery along the glass, two or three blocks of it, up a stair: seats, and the whole hall from above
//   stairhead  the stairs and dead escalators down
//   Between them, three rows of blocks deep: a glazed `bridge`; or the hidden side (arch-airside.js): `sorting` (arrivals: where you come down a
//   chute), with `staff` corridors on the one side of it and a `stowage` on the other; `jetway`s, which only lead to more of themselves;
//   `night`, which is no place, only solid; or the way out, `aircraft`: a jet bridge, and what it turns into.
//   Below, along the south of every row of islands and without end: the line. `station` (two platforms, two tracks, trains that
//   stand there with their doors open), and `tunnel`, where now and then two trains stand side by side and the way on is through one of them.
//
// The plan is made of bands four blocks deep: three rows of island and one of line. In every eight columns of a band one is a gap that
// cuts its islands apart. What there is in a gap says how one gets over it: by the bridge, both ways; on the baggage belt, which goes from the
// desks on the one side through the wall, over the hidden side and through the other wall to a carousel, and only that way (behind it there is
// a door, back to where it came from), or by the staff's corridors behind it, if they have a door on either side; or not at all. All islands are joined by the line as well: down at one
// station, along the platform or the rails, up at another. So nothing ever depends on a belt, and most ways are underground. All of it is
// a pure function of (seed, block). Every hall is open to the next over their whole edge, so what stands in one is all there is to a block.
//
// To add to it: a kind of hall is an entry in KINDS and an archetype that begins with `hall`; a kind of gap is a case in `gapKind`,
// and what is in its other two rows in `annex`.
import { piece } from './setpieces.js';
import { hash, makeRng } from './rng.js';
import { B, CELL, LAYER } from './genlib.js';
import { lineOf, under, HIGH, BED, MOUTH } from './belts.js';
import { TREAD, STEEL } from './beltmesh.js';
import { AIRSIDE } from './arch-airside.js';

export const TERMINAL = {};

// textures.js: the level's own layers
export const STONE = 0, CARPET = 1, PANEL = 2, BALLAST = 3, SLATS = 4, WHITE = 12, TILED = 13, RIBBED = 14, STUDS = 16, COACH = 17, NIGHT = 18, TRAIN = 19, CONCRETE = 20, WEAVE = 21, BLINDS = 22, TUBE = 23;
export { TREAD, STEEL };
const PLASTER = LAYER.PLASTER, DARK = LAYER.DARK, SKY = LAYER.SKY;
// light colours (LEVELS[6].lightCols)
export const COLD = 0, WARM = 1, SODIUM = 2, SCREEN = 3, DAY = 4;
const md = (v, m) => ((v % m) + m) % m;
const BAND = 4, LINE = 3;                // blocks to a band; its last row
export const bandOf = (bj) => Math.floor(bj / BAND), rowOf = (bj) => md(bj, BAND);

const HIGHEST = 16;                      // where the walls of a hall end (m); the roof is somewhere over that
const DEEP = -8, RAILS = -9;             // the platforms, and what the rails lie on
const TRACK = [15, 23], WIDE_TRACK = 6;  // the two tracks: first cell across, how many
const WELL = { x: 17, w: 14 };           // a stair down: an escalator, the stairs, an escalator
const WIDE = .75;                        // half of a belt (m)
export const MAIN = 23.5;                     // where the baggage belt goes through the walls of a gap (cells across)
// the aircraft (cells of its zone, which is three blocks long): the jet bridge comes in at `gate`, turns at x and goes south; the door, and the cabin behind it
export const CRAFT = { gate: 20, w: 5, x: 22, door: 72, cabin: 79, end: 139, seats: 20, wide: 9 };

// ------------------------------------------------------------------------------------------
// The plan
// ------------------------------------------------------------------------------------------
const gapIn = (world, k, p) => 8 * k + 2 + hash(world.seed, k, p, 812) % 4;
const isGap = (world, bi, p) => gapIn(world, Math.floor(bi / 8), p) === bi;
const isStart = (world, bi, p) => !!world.startBlock && world.startBlock[0] === bi && world.startBlock[1] === p * BAND + 1;
// what there is in the gap at column bi of band p
function gapKind(world, bi, p) {
  if (world.isExit(bi, p * BAND)) return 'aircraft';
  if (isStart(world, bi, p)) return 'sorting';
  const h = hash(world.seed, bi, p, 813) % 100;
  return h < 32 ? 'bridge' : h < 78 ? 'sorting' : 'night';
}
export const gapWay = (world, bi, p) => (hash(world.seed, bi, p, 815) & 1 ? 1 : -1);   // which way its belt runs
// ... and in the two rows either side of that: rows 0 and 2 of the gap
export function annex(world, bi, p, row) {
  const kind = gapKind(world, bi, p), h = hash(world.seed, bi, 2 * p + (row >> 1), 816) % 100;
  if (kind === 'aircraft') return kind;
  if (kind !== 'sorting') return h < 55 ? 'jetway' : 'night';
  return (row === 0) === !!(hash(world.seed, bi, p, 817) & 1) ? (h < 86 ? 'staff' : 'jetway') : h < 74 ? 'stowage' : h < 90 ? 'jetway' : 'night';
}
const HIDDEN = ['staff', 'stowage'];
// is there a door between such a row of the gap and the island to its west, or to its east? (one of them at least)
const opens = (world, bi, bj, west) => { const h = hash(world.seed, bi, bj, 821) % 3; return h === 2 || h === (west ? 0 : 1); };
export const STAFFDOOR = 36;             // where that of the staff is, in cells from the far side of the row
// ... and where the doors are that lead from the hidden side into the rows beside it (d: the way its belt goes)
export const annexDoor = (d, north) => (d > 0 === north ? 36 : 10);
// Galleries: a run of two or three blocks along the glass to the north (row 0) or south (row 2) of an island, clear of whatever goes down. { k: which
// block of it this is, n, stairs: which has them }, or null
function loftAt(world, bi, bj) {
  const p = bandOf(bj), row = rowOf(bj);
  if (row !== 0 && row !== 2) return null;
  for (let K = Math.floor(bi / 8) - 1; K <= Math.floor(bi / 8); K++) {
    const g = gapIn(world, K, p), e = gapIn(world, K + 1, p), h = hash(world.seed, K, 2 * p + (row >> 1), 820);
    if (bi <= g || bi >= e || h % 100 >= 50) continue;
    const n = 2 + (h >>> 7 & 1), can = [];
    for (let a = g + 2; a + n < e; a++) { let ok = true; for (let i = a; i < a + n; i++) if (down(world, i, bj)) ok = false; if (ok) can.push(a); }
    if (!can.length) return null;
    const a = can[(h >>> 9) % can.length];
    return bi >= a && bi < a + n ? { k: bi - a, n, stairs: (h >>> 16) % n } : null;
  }
  return null;
}
// the stations of band p: two blocks, a little way in from every gap; which of the two has the stairs up to the island north of it, and to the south
function stationOf(world, k, p) {
  const a = gapIn(world, k, p) + 2, h = hash(world.seed, k, p, 814);
  return { a, north: a + (h & 1), south: isGap(world, a + (h >> 1 & 1), p + 1) ? a + 1 - (h >> 1 & 1) : a + (h >> 1 & 1) };
}
function stationAt(world, bi, p) {
  for (let k = Math.floor(bi / 8) - 1; k <= Math.floor(bi / 8); k++) { const s = stationOf(world, k, p); if (bi === s.a || bi === s.a + 1) return s; }
  return null;
}
// the way down out of island block (bi, bj): 1 to the south, -1 to the north, 0 none
function down(world, bi, bj) {
  const p = bandOf(bj), row = rowOf(bj);
  if (row === 2) { const s = stationAt(world, bi, p); return s && s.north === bi ? 1 : 0; }
  if (row === 0) { const s = stationAt(world, bi, p - 1); return s && s.south === bi ? -1 : 0; }
  return 0;
}
const gateSide = (world, bi, bj) => hash(world.seed, bi, bj, 818) & 1;   // the aircraft is boarded from the island to its west (0), or its east

// LEVELS[6] hooks (see World)
const KINDS = [['lounge', 20], ['checkin', 13], ['kiosks', 20], ['movers', 15], ['boards', 11], ['security', 7], ['reclaim', 6], ['floor', 10]];
export function terminalPlan(world, bi, bj) {
  const p = bandOf(bj), row = rowOf(bj), one = (arch) => ({ bx: bi, bz: bj, bw: 1, bh: 1, arch });
  if (row === LINE) { const s = stationAt(world, bi, p); return s ? { bx: s.a, bz: bj, bw: 2, bh: 1, arch: 'station' } : one('tunnel'); }
  if (isGap(world, bi, p)) {
    const kind = gapKind(world, bi, p);
    if (kind === 'aircraft') return { bx: bi, bz: p * BAND, bw: 1, bh: 3, arch: kind };
    return one(row === 1 ? kind : annex(world, bi, p, row));
  }
  if (down(world, bi, bj)) return one('stairhead');
  const m = feeds(world, bi, bj);
  if (m) return one(m.out ? 'reclaim' : 'checkin');
  if (loftAt(world, bi, bj)) return one('loft');
  // (never the same beside itself: there is a second choice)
  const pick = (i, j, n) => makeRng(hash(world.seed, i, j, 819 + n)).weighted(KINDS), a = pick(bi, bj, 0);
  return one(a === pick(bi - 1, bj, 0) || a === pick(bi, bj - 1, 0) ? pick(bi, bj, 1) : a);
}
// Is block (bi, bj) at the end of a baggage belt that goes over the gap beside it? { side: 0 the gap is to the west, 1 east; out: does it come out here }
function feeds(world, bi, bj) {
  const p = bandOf(bj);
  if (rowOf(bj) !== 1) return null;
  for (const side of [0, 1]) { const g = side ? bi + 1 : bi - 1; if (isGap(world, g, p) && gapKind(world, g, p) === 'sorting') return { side, out: gapWay(world, g, p) === (side ? -1 : 1) }; }
  return null;
}
export function terminalExit(world, rx, rz) {
  const p = 2 * rz + (hash(world.seed, rx, rz, 101) & 1);
  return [gapIn(world, rx, p), p * BAND];
}
export const terminalStart = (world, bi, bj) => rowOf(bj) === 1 && isGap(world, bi, bandOf(bj));

// what every edge between two blocks is (null: a wall)
export function terminalPortal(world, bi, bj, side) {
  const p = bandOf(bj), row = rowOf(bj);
  if (side === 0) {
    if (row === LINE) return { kind: 'tube', pos: TRACK[0], w: 14, level: RAILS };
    const g = isGap(world, bi, p) ? bi : isGap(world, bi - 1, p) ? bi - 1 : null;
    if (g === null) return { kind: 'hall', pos: 1, w: B - 1 };
    const kind = gapKind(world, g, p), west = g === bi;   // (west: this is the edge to the west of the gap)
    if (kind === 'aircraft') return row === 0 && gateSide(world, g, p * BAND) === (west ? 0 : 1) ? { kind: 'gate', pos: CRAFT.gate, w: CRAFT.w, gh: 2.5 } : null;
    if (row !== 1) {
      const beside = annex(world, g, p, row);
      if (HIDDEN[0] !== beside && beside !== 'jetway' || !opens(world, g, bj, west)) return null;
      return beside === 'jetway' ? { kind: 'jet', pos: CRAFT.gate, w: CRAFT.w, gh: 2.5 } : { kind: 'door', pos: row ? B - STAFFDOOR - 1 : STAFFDOOR, w: 2, gh: 2.2 };
    }
    if (kind === 'sorting') return (gapWay(world, g, p) > 0) === west ? { kind: 'door', pos: 40, w: 2, gh: 2.2 } : null;
    return kind === 'bridge' ? { kind: 'bridge', pos: 16, w: 16, gh: 4.4 } : null;
  }
  if (row === LINE) return down(world, bi, bj - 1) === 1 ? { kind: 'stair', pos: WELL.x, w: WELL.w, level: DEEP } : null;
  if (row === 0) return down(world, bi, bj) === -1 ? { kind: 'stair', pos: WELL.x, w: WELL.w, level: DEEP } : null;
  if (!isGap(world, bi, p)) return { kind: 'hall', pos: 1, w: B - 1 };
  return gapKind(world, bi, p) === 'sorting' && HIDDEN.includes(annex(world, bi, p, row === 1 ? 0 : 2)) ? { kind: 'door', pos: annexDoor(gapWay(world, bi, p), row === 1), w: 2, gh: 2.2 } : null;
}

// ------------------------------------------------------------------------------------------
// Laying belts
// ------------------------------------------------------------------------------------------
// a belt through `way` (local cells and metres of height: [x, y, z] ...), v m/s. what: every so many metres there may be something on it (cargo.js)
export function belt(c, way, v, o = {}) {
  const { every = 0, ...rest } = o, line = lineOf(way.map(([x, y, z]) => [(c.gx0 + x) * CELL, c.base + y, (c.gz0 + z) * CELL]), o.r || 1.25, !!o.loop);
  const b = { id: `${c.zd.key}/${c.belts.length}`, ...line, v, half: WIDE, floor: c.base, walk: false, loop: false, kind: 'bag', every, g0: 0, ...rest };
  c.belts.push(b);
  return b;
}
// Once everything else stands: the cells under every belt (raised, or a deck where it hangs in the air), and the holes in the walls it goes through
function lay(c, b) {
  const plinth = [], hangs = [];
  under(b, (gx, gz, y) => {
    const x = gx - c.gx0, z = gz - c.gz0;
    if (!c.inb(x, z)) return;
    const i = c.i(x, z);
    if (b.walk) { c.fm[i] = TREAD; return; }
    y = Math.round(y * 200) / 200;
    if (c.F[i] > 5000) { c.single(x, z, y, y + MOUTH); c.fm[i] = STEEL; c.wm[i] = STEEL; c.cm[i] = DARK; return; }
    // (through a box that stands on the floor: what is over it stays)
    if (c.F[i] > y + MOUTH + .2 && c.F2[i] > 5000) {
      c.F2[i] = c.F[i]; c.C2[i] = c.C[i]; c.fm2[i] = c.fm[i]; c.wm2[i] = c.wm[i]; c.cm2[i] = c.cm[i];
      c.F[i] = y; c.C[i] = y + MOUTH; c.fm[i] = STEEL; c.wm[i] = STEEL; c.cm[i] = DARK; return;
    }
    if (c.F[i] > y || (c.F2[i] < 5000 && c.F2[i] < y + .5)) return;
    if (y - BED - c.F[i] >= (c.F[i] > c.base + .1 ? 2.1 : 2.3) && c.F2[i] > 5000) { c.deck(x, z, y, c.C[i], y - BED); c.fm2[i] = STEEL; c.wm2[i] = c.wm[i]; c.cm2[i] = c.cm[i]; c.cm[i] = STEEL; hangs.push(x, z); return; }
    plinth.push(gx, gz, y, c.F[i], c.fm[i]);
    c.F[i] = y; c.fm[i] = STEEL;
  });
  b.plinth = plinth;
  // (what hangs is steel from the side as well, and the side of it is drawn by the cells beside it)
  for (let k = 0; k < hangs.length; k += 2) for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = hangs[k] + u, z = hangs[k + 1] + v; if (c.inb(x, z) && x && z && c.F[c.i(x, z)] < 5000 && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, e]) => c.inb(x + a, z + e) && c.F[c.i(x + a, z + e)] > 5000)) c.wm[c.i(x, z)] = STEEL; }
  if (b.walk) return;
  // strips of rubber wherever it goes in or out
  const P = b.pts, n = P.length / 3, low = (k) => {
    const x = Math.floor(P[k * 3] / CELL) - c.gx0, z = Math.floor(P[k * 3 + 2] / CELL) - c.gz0;
    if (!c.inb(x, z)) return null;
    const i = c.i(x, z), y = P[k * 3 + 1] + .1, C = c.F2[i] < 5000 && c.F2[i] <= y ? c.C2[i] : c.C[i];
    return C - y < 1.3;
  };
  for (let k = 0, was = null; k < n; k++) {
    const now = low(k);
    if (now !== null && (was === null ? now && (k === 0 || low(k - 1) === null) : now !== was) || (k === n - 1 && now)) {
      const a = Math.max(0, k - 1), e = Math.min(n - 1, k + 1), dx = P[e * 3] - P[a * 3], dz = P[e * 3 + 2] - P[a * 3 + 2], l = Math.hypot(dx, dz), tx = dx / l, tz = dz / l;
      // (exactly where the wall begins: they all go through square on, on the lines of the cells)
      const on = (v, t) => (Math.abs(t) > .5 ? Math.round(v / CELL) * CELL : v), x = on(P[k * 3], tx), z = on(P[k * 3 + 2], tz), s = now ? 1 : -1;
      c.flaps.push({ x: x - s * tx * .03, y: P[k * 3 + 1], z: z - s * tz * .03, tx, tz, half: b.half, h: MOUTH });
      const fx = Math.floor((x + s * tx * .2) / CELL) - c.gx0, fz = Math.floor((z + s * tz * .2) / CELL) - c.gz0;
      for (let u = -1; u <= 1; u++) { const X = fx + (Math.abs(tz) > .5 ? u : 0), Z = fz + (Math.abs(tx) > .5 ? u : 0); if (c.inb(X, Z)) c.shut[c.i(X, Z)] = 1; }
    }
    was = now;
  }
}

// Every opening is as high, as low and as finished as the place behind it; then the belts
export function terminalPost(c) {
  const at = (i, j) => { c.bare(i); if (c.F2[j] < 5000) { c.F2[i] = c.F2[j]; c.C2[i] = c.C2[j]; c.fm2[i] = c.fm2[j]; c.wm2[i] = c.wm2[j]; c.cm2[i] = c.cm2[j]; } c.F[i] = c.F[j]; c.C[i] = c.C[j]; c.fm[i] = c.fm[j]; c.wm[i] = c.wm[j]; c.cm[i] = c.cm[j]; };
  let open = 0;
  for (const p of c.ports) if (p.side === 0 || p.side === 2) {
    if (p.kind === 'hall') open++;
    for (let t = 0; t < p.w; t++) {
      const x = p.side === 0 ? 0 : p.a + t, z = p.side === 0 ? p.a + t : 0, i = c.i(x, z), j = p.side === 0 ? c.i(1, z) : c.i(x, 1);
      if (c.F[j] > 5000) { c.setSolid(x, z); continue; }
      at(i, j);
      if (p.gh) c.C[i] = Math.min(c.C[i], c.F[i] + p.gh);
    }
  }
  if (open === 2) at(0, c.i(1, 1));   // (no post left standing where four halls meet)
  for (const b of c.belts) lay(c, b);
}

// ------------------------------------------------------------------------------------------
// Pieces of rooms
// ------------------------------------------------------------------------------------------
export function room(c, x0, z0, x1, z1, C, f, w, m, F = c.base) {
  for (let z = Math.max(1, z0); z < Math.min(c.D, z1); z++) for (let x = Math.max(1, x0); x < Math.min(c.W, x1); x++) { const i = c.i(x, z); c.F[i] = F; c.C[i] = C; c.fm[i] = f; c.wm[i] = w; c.cm[i] = m; }
}
// something that stands on the floor: a raised rectangle, drawn as what it is. false if it is in the way of anything
export function stand(c, name, x, z, w, d, front, h, gap = 0) {
  if (x - gap < 1 || z - gap < 1 || x + w + gap > c.W || z + d + gap > c.D || c.anyKeep(x - gap, z - gap, x + w + gap, z + d + gap)) return false;
  const fl = c.fm[c.i(x, z)], f = c.F[c.i(x, z)];
  if (fl === STEEL) return false;   // (on top of something else)
  for (let v = z - gap; v < z + d + gap; v++) for (let u = x - gap; u < x + w + gap; u++) if (c.F[c.i(u, v)] !== f) return false;
  piece(c, name, [x, z], [x + w - 1, z + d - 1], front, f, h, fl);
  for (let v = z; v < z + d; v++) for (let u = x; u < x + w; u++) { const i = c.i(u, v); c.F[i] = f + h; c.fm[i] = STEEL; }
  return true;
}
// a line painted on the floor, from and to (cells)
export const paint = (c, x0, z0, x1, z1, w, colour, lift = 0) => c.marks.push({ x0: c.gx0 + x0, z0: c.gz0 + z0, x1: c.gx0 + x1, z1: c.gz0 + z1, w, colour, lift });
export const YELLOW = 0xb98a1c, PALE = 0x9a9d98;
// long lamps in rows; `out(x, z)`: this one is dead whatever happens
export function lamps(c, r, x0, z0, x1, z1, px, pz, lw, ld, o = {}) {
  const { dead = .1, flick = .04, out = null, ...rest } = o;
  for (let z = z0; z + ld <= z1; z += pz) for (let x = x0; x + lw <= x1; x += px) c.light(x, z, lw, ld, { well: 0, col: COLD, ...rest, dead: (out && out(x, z)) || r() < dead, flick: r() < flick });
}
// Moving walkways along `n` lanes from a to b (cells), side by side: their glass, their combs, and how each runs. ax 0: along x
function walkways(c, r, ax, at, a, b, speeds) {
  const XZ = (u, v) => (ax ? [v, u] : [u, v]), n = speeds.length;
  for (let k = 0; k <= n; k++) for (let u = a, v = at + 4 * k; u < b; u += 8) {
    const e = Math.min(b, u + 8), fl = c.fm[c.i(...XZ(u, v))];
    piece(c, 'handrail', XZ(u, v), XZ(e - 1, v), ax ? [1, 0] : [0, 1], c.base, 1, fl);
    if (u === a) piece(c, 'railend', XZ(u - 1, v), XZ(u - 1, v), ax ? [-1, 0] : [0, 1], c.base, 1, null);
    if (e === b) piece(c, 'railend', XZ(e, v), XZ(e, v), ax ? [1, 0] : [0, -1], c.base, 1, null);
    for (let q = u; q < e; q++) { const i = c.i(...XZ(q, v)); c.F[i] = c.base + 1; c.fm[i] = STEEL; }
  }
  speeds.forEach((v, k) => {
    const m = at + 4 * k + 2.5, back = v < 0, [x0, z0] = XZ(back ? b : a, m), [x1, z1] = XZ(back ? a : b, m);
    belt(c, [[x0, .012, z0], [x1, .012, z1]], Math.abs(v), { walk: true, half: .75 });
    for (const u of [a - .3, b + .3]) { const [p, q] = XZ(u, m - 1.4), [s, t] = XZ(u, m + 1.4); paint(c, p, q, s, t, .16, YELLOW); }
  });
}
// rows of seats, all facing the same way
function seats(c, r, x0, x1, zs, front) {
  for (const z of zs) for (let x = x0; x + 6 <= x1;) { const w = r.pick([6, 6, 8]); if (x + w <= x1 && r() < .9) stand(c, 'gateseats', x, z, w, 1, front, .45, 1); x += w + r.int(2, 4); }
}

// where the trays come from and where they go: a steel box over the end of the belt
function box(c, x, z) {
  piece(c, 'traybox', [x, z], [x + 2, z + 1], [0, 1], c.base, 1.05, c.fm[c.i(x, z)]);
  for (let v = z; v < z + 2; v++) for (let u = x; u < x + 3; u++) { const i = c.i(u, v); c.F[i] = c.base + 1.05; c.fm[i] = STEEL; }
}
// ------------------------------------------------------------------------------------------
// The halls
// ------------------------------------------------------------------------------------------
// One block of hall: floor, glass where the island ends, and the light of the whole place, which comes from everywhere
function hall(c, r, floor = STONE) {
  const { world, zd, base } = c, p = bandOf(zd.bz), row = rowOf(zd.bz), bi = zd.bx, belt = feeds(world, bi, zd.bz);
  c.keep.fill(0);
  c.H = HIGHEST;
  room(c, 1, 1, B, B, base + HIGHEST, floor, PANEL, SKY);
  // (a wall with the hidden side behind it is a wall)
  const ends = [isGap(world, bi - 1, p), isGap(world, bi + 1, p)], wall = ends.map((e, s) => e && (row === 1 ? belt?.side === s : HIDDEN.includes(annex(world, bi + (s ? 1 : -1), p, row))));
  const glass = [ends[0] && !wall[0], ends[1] && !wall[1], row === 0, row === 2];
  for (let t = 1; t < B; t++) for (const [s, x, z] of [[0, 1, t], [1, B - 1, t], [2, t, 1], [3, t, B - 1]]) if (glass[s]) c.wm[c.i(x, z)] = NIGHT;
  for (const q of c.ports) if (q.kind === 'gate' || q.kind === 'bridge' || q.kind === 'door' || q.kind === 'jet') c.markKeep(q.side ? B - 9 : 1, q.a - 2, q.side ? B : 9, q.a + q.w + 2);
  const gate = c.ports.find((q) => q.kind === 'gate');
  // (it is dimmer about the one gate that is open, and its light comes a long way out)
  const E = (gate ? 4.5 : 17) / zd.E0;
  for (let z = 8; z < B; z += 16) for (let x = 8; x < B; x += 16) c.light(x - 1, z - 1, 2, 2, { ghost: true, high: true, y: base + 9, E, col: DAY });
  if (gate) {
    const x = gate.side ? B - 1 : 1, f = [gate.side ? -1 : 1, 0], m = gate.a + (gate.w >> 1);
    piece(c, 'gatesign', [x, gate.a - 1], [x, gate.a + gate.w], f, base, 3.05, null);
    for (const [d, k] of [[3, .6], [8, .45], [14, .25]]) c.light(gate.side ? B - 1 - d : d, m, 1, 1, { ghost: true, y: base + 1.6, E: k, col: COLD });
    podium(c, gate, f);
  }
  // a gate like any other, with its door open and nobody at it. (Its sign is out: there is nothing to be heard in it either)
  const jet = c.ports.find((q) => q.kind === 'jet');
  if (jet) { const x = jet.side ? B - 1 : 1, f = [jet.side ? -1 : 1, 0]; piece(c, 'deadsign', [x, jet.a - 1], [x, jet.a + jet.w], f, base, 3.05, null); podium(c, jet, f); }
  for (const s of [0, 1]) if (wall[s]) dress(c, r, s, !!belt);
  return { glass, gate: gate || jet, belt };
}
// the desk beside a gate. (`hall` is the first thing in a zone: whatever comes after it keeps off)
function podium(c, q, f) { const x = q.side ? B - 7 : 5; if (stand(c, 'podium', x, q.a - 6, 2, 3, f, 1.1, 1)) c.desk = [x, q.a - 6]; }
// Sixteen metres of wall with the hidden side behind it. Ribs all the way up it, a steel band as high as a door, and between them whatever a wall like
// that has: advertisements for nothing, lit; a bank of screens with one still on; a clock. And doors, that are no more than their outline
function dress(c, r, side, belt) {
  const { base } = c, x = side ? B - 1 : 1, f = [side ? -1 : 1, 0], put = (name, a, n, y, h) => piece(c, name, [x, a], [x, a + n - 1], f, base + y, h, null);
  const mouth = c.ports.filter((q) => q.side === side && q.kind === 'door').map((q) => q.a), free = (a, n) => mouth.every((m) => m + 3 < a || m - 2 > a + n - 1) && !(belt && a < 28 && a + n > 19);
  for (let z = 4; z < B; z += 8) put('rib16', z, 1, 0, 16);
  for (let z = 1; z < B; z += 8) put('wallband', z, Math.min(8, B - z), 2.62, .34);
  if (belt) put('beltmouth', 20, 7, 0, 1.7);
  for (let z = 5; z + 7 < B; z += 8) { const n = r.int(3, 4), a = z + r.int(0, 7 - n); if (r() < .4 && free(a, n)) put('flushdoor', a, n, 0, 2.2); }
  const q = r();
  if (q < .42) { const dead = r(); for (const z of [5, 13, 21, 29, 37]) put(r() < .12 + .4 * dead ? 'adout' : 'advert', z, 7, 3.5, 4.6); }
  else if (q < .72) put('videowall', 13, 23, 3.6, 5.2);
  else { put('greatclock', 20, 9, 4.6, 4.4); for (const z of [5, 37]) put(r() < .5 ? 'adout' : 'advert', z, 7, 3.5, 4.6); }
  for (const z of [5, 13, 21, 29, 37]) if (r() < .5) put('louvre', z, 7, 10.6, 1.5);
}
// a box that stands on the floor: solid up to h, its sides in finish `side`
export function solid(c, x0, z0, x1, z1, h, side, top = PLASTER) {
  for (let z = z0 - 1; z <= z1; z++) for (let x = x0 - 1; x <= x1; x++) if (c.inb(x, z) && x && z) {
    const i = c.i(x, z);
    if (x >= x0 && x < x1 && z >= z0 && z < z1) { c.F[i] = c.base + h; c.fm[i] = top; } else if (Math.abs(c.F[i] - c.base) < .01 && c.C[i] > c.base + h && c.wm[i] !== NIGHT) c.wm[i] = side;
  }
}
// ... and one with a room in it, open (and lit) to one side: front 2 north, 3 south
function shop(c, r, x0, z0, x1, z1, front) {
  const h = 3.7, lit = r() < .75, fl = r.pick([STONE, CARPET, WEAVE]), { base } = c;
  solid(c, x0, z0, x1, z1, h, r.pick([PANEL, WHITE, STEEL]));
  for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
    const f = z === (front === 2 ? z0 : z1 - 1);
    if (x === x0 || x === x1 - 1 || z === (front === 2 ? z1 - 1 : z0)) continue;
    c.column(x, z, [[base, base + (f ? 2.7 : 2.9), { f: fl, w: PANEL, c: PLASTER }], [base + h, base + HIGHEST, { f: PLASTER, w: PANEL, c: SKY }]]);
  }
  const face = [0, front === 2 ? -1 : 1], out = front === 2 ? z0 - 1 : z1, mid = (z0 + z1) >> 1;
  for (let x = x0 + 2; x + 3 < x1; x += 4) stand(c, r() < .5 ? 'shelf' : 'vending', x, front === 2 ? z1 - 3 : z0 + 1, 2, 2, face, 1.9);
  stand(c, 'counter', x0 + 4, mid + (front === 2 ? -1 : 0), x1 - x0 - 8, 1, face, 1.05);
  for (let x = x0 + 2; x + 2 < x1; x += 5) c.light(x, front === 2 ? mid + 1 : mid - 3, 2, 2, { well: 0, col: r() < .4 ? WARM : COLD, E: .6, dead: !lit });
  // a fascia over its front, lit, with no name on it
  piece(c, 'fascia', [x0, out], [x1 - 1, out], face, base, h, null);
}
TERMINAL.lounge = {
  H: () => HIGHEST,
  gen(c, r) {
    const { glass } = hall(c, r), x0 = r.int(4, 7), x1 = r.int(40, 44), fl = r() < .6 ? CARPET : WEAVE;
    for (let z = 6; z < 42; z++) for (let x = x0 - 2; x < x1 + 2; x++) c.fm[c.i(x, z)] = fl;
    // (to the glass, if there is any)
    const f = glass[2] ? [0, -1] : glass[3] ? [0, 1] : glass[0] ? [-1, 0] : glass[1] ? [1, 0] : r.pick([[0, 1], [0, -1]]);
    if (f[1]) seats(c, r, x0, x1, r.pick([[8, 12, 16, 20, 28, 32, 36, 40], [8, 11, 18, 21, 28, 31, 38], [9, 14, 19, 29, 34, 39]]), f);
    else for (const x of [8, 12, 16, 20, 28, 32, 36, 40]) for (let z = 7; z + 6 < 42; z += r.int(8, 10)) stand(c, 'gateseats', x, z, 1, 6, f, .45, 1);
    if (r() < .6) for (const x of [x0 - 1, x1 - 3]) stand(c, 'planter', x, 23, 4, 4, [0, 1], .7);
  },
};
TERMINAL.floor = {
  H: () => HIGHEST,
  gen(c, r) {
    hall(c, r);
    const q = r();   // (one thing, or not even that)
    if (q < .3) stand(c, 'gateseats', r.int(12, 28), r.int(12, 34), 8, 1, [0, r() < .5 ? 1 : -1], .45);
    else if (q < .5) stand(c, 'trolleys', r.int(10, 32), r.int(10, 34), 5, 2, [1, 0], .95);
    else if (q < .75) for (let k = 0; k < 4; k++) stand(c, 'planter', 8 + (k & 1) * 26, 8 + (k >> 1) * 26, 4, 4, [0, 1], .7);
  },
};
TERMINAL.checkin = {
  H: () => HIGHEST,
  gen(c, r) {
    const { belt: on } = hall(c, r);
    // two rows of desks back to back, a belt down between them, and at the end of it a machine it goes through; or the wall, and what is behind that
    const f = on ? (on.side ? 1 : -1) : r() < .5 ? 1 : -1, z0 = 20, X = (x) => (f > 0 ? x : B - x);
    if (!on) solid(c, f > 0 ? 37 : 6, z0 - 1, f > 0 ? 42 : 11, z0 + 8, 2.6, STEEL, STEEL);
    belt(c, [[X(6), HIGH, MAIN], [X(on ? B : 45), HIGH, MAIN]], .7, { every: 6.5, g0: f * (c.gx0 + X(6)) * CELL });
    for (let k = 0; k < 5; k++) for (const s of [0, 1]) {
      const x = f > 0 ? 7 + k * 6 : B - 11 - k * 6, z = s ? z0 + 6 : z0 - 1;
      if (!stand(c, 'checkdesk', x, z, 4, 2, [0, s ? 1 : -1], 1.1)) continue;
      const q = s ? z : z + 1;
      piece(c, 'deskboard', [x, q], [x + 3, q], [0, s ? 1 : -1], c.base, 2.9, null);
    }
    // a maze of ropes on either side: back and forth, with nobody in it
    for (const s of [0, 1]) if (r() < .85) for (let j = 0, n = r.int(2, 4); j < n; j++) {
      const z = s ? 32 + j * 4 : 14 - j * 4, a = 6 + (j & 1 ? 4 : 0);
      for (let x = a; x + 6 <= 38 + (j & 1 ? 4 : 0); x += 6) if (z > 1 && z < B - 2) stand(c, 'ropes', x, z, 6, 1, [0, 1], .95);
    }
  },
};
TERMINAL.kiosks = {
  H: () => HIGHEST,
  gen(c, r) {
    hall(c, r);
    const w = r.int(12, 18), d = r.int(9, 12), two = r() < .6;
    for (const [x, z] of two ? [[5, 7], [B - 5 - w, 29]] : [[(B - w) >> 1, 18]]) if (!c.anyKeep(x - 2, z - 2, x + w + 2, z + d + 2) && !(c.desk && c.desk[0] + 3 > x && c.desk[0] < x + w + 1 && c.desk[1] + 4 > z && c.desk[1] < z + d + 1)) shop(c, r, x, z, x + w, z + d, r.int(2, 3));
    for (let k = 0; k < 6; k++) { const b = r() < .5; stand(c, b ? 'bench' : 'vending', r.int(3, 42), r.int(3, 42), b ? 4 : 2, b ? 1 : 2, [0, r() < .5 ? 1 : -1], b ? .45 : 1.9, 2); }
  },
};
TERMINAL.movers = {
  H: () => HIGHEST,
  gen(c, r) {
    hall(c, r);
    const n = r.pick([2, 2, 3]), run = () => (r() < .78 ? r.pick([.7, .8, .9]) : 0) * (r() < .5 ? 1 : -1), g = c.ports.find((q) => q.kind === 'gate' || q.kind === 'bridge' || q.kind === 'jet');
    walkways(c, r, 0, 23 - 2 * n, g && !g.side ? 11 : 4, g && g.side ? 37 : 44, Array.from({ length: n }, run));
    for (const z of [7, 40]) if (r() < .7) for (let x = 6; x < 40; x += 10) stand(c, 'planter', x, z - 2, 4, 4, [0, 1], .7);
  },
};
TERMINAL.boards = {
  H: () => HIGHEST,
  gen(c, r) {
    hall(c, r);
    // it stands on two legs in the middle of the hall, and there are rows of seats to watch it from
    const s = r() < .5 ? 1 : -1, z = 23;
    piece(c, 'bigboard', [11, z], [36, z], [0, s], c.base, 6.4, null);
    for (const x of [11, 36]) { const i = c.i(x, z); c.F[i] = c.base + 1.2; c.fm[i] = STEEL; }
    seats(c, r, 10, 38, s > 0 ? [30, 34, 38, 42] : [16, 12, 8, 4], [0, -s]);
    if (r() < .7) stand(c, 'podium', 22, z - s * 9, 3, 2, [0, -s], 1.1);
  },
};
TERMINAL.security = {
  H: () => HIGHEST,
  gen(c, r) {
    const { base } = c, wall = 23;
    hall(c, r);
    // a wall across that is only as high as a room, open at both ends; at every lane a belt through a hole in it, and an arch to walk through
    for (let x = 6; x < 42; x++) if (!c.anyKeep(x, wall, x + 1, wall + 3)) solid(c, x, wall, x + 1, wall + 3, 2.8, PANEL);
    for (let x = 8; x + 8 <= 42; x += 10) {
      if (c.anyKeep(x - 1, wall - 9, x + 9, wall + 11)) continue;
      const v = r() < .8 ? .35 : 0;
      belt(c, [[x + 1.5, HIGH, wall + 9], [x + 1.5, HIGH, wall - 6]], v, { every: 2.2, kind: 'tray', r: 1 });
      piece(c, 'scanner', [x, wall - 2], [x + 2, wall + 4], [0, 1], base, 1.75, null);
      for (const z of [wall - 2, wall - 1, wall + 3, wall + 4]) for (let u = x; u < x + 3; u++) c.column(u, z, [[base, base + HIGH + MOUTH, { f: STONE, w: STEEL, c: DARK }], [base + 1.75, base + HIGHEST, { f: STEEL, w: PANEL, c: SKY }]]);
      for (let z = wall; z < wall + 3; z++) for (let u = x + 4; u < x + 7; u++) c.column(u, z, [[base, base + 2.3, { f: STONE, w: STEEL, c: PLASTER }], [base + 2.8, base + HIGHEST, { f: PLASTER, w: PANEL, c: SKY }]]);
      piece(c, 'detector', [x + 4, wall + 1], [x + 6, wall + 1], [0, 1], base, 2.3, null);
      box(c, x, wall + 9); box(c, x, wall - 8);
    }
    for (let x = 7; x + 6 < 42; x += 8) for (const z of [39, 43]) stand(c, 'ropes', x, z, 6, 1, [0, 1], .95);
    for (let x = 7; x + 6 < 42; x += 9) if (r() < .7) stand(c, 'bench', x, 9, 4, 1, [0, 1], .45, 1);
  },
};
TERMINAL.reclaim = {
  H: () => HIGHEST,
  gen(c, r) {
    const { base } = c, { belt: on } = hall(c, r, r() < .6 ? STONE : CARPET);
    // round, through a box with the noise of it inside, and out again
    const cx = 24, w = r.pick([6, 7, 8]), z0 = 9.5, z1 = r.int(34, 38) + .5, v = on || r() < .75 ? r.pick([.5, .6]) : 0;
    solid(c, cx - w - 4, 5, cx + w + 4, 14, 2.6, r.pick([STEEL, PANEL]), STEEL);
    const way = [[cx - w, HIGH, z0], [cx + w, HIGH, z0], [cx + w, HIGH, z1], [cx - w, HIGH, z1]];
    belt(c, r() < .5 ? way : way.reverse(), v, { loop: true, r: 1.75, kind: 'case', every: on || r() < .8 ? 1e3 : 0, g0: r.range(0, 30) });
    // ... and what feeds it, out of the wall
    if (on) belt(c, [[on.side ? B : 0, HIGH, MAIN], [on.side ? cx + w + 1.5 : cx - w - 1.5, HIGH, MAIN]], .7, { every: 0 });
    for (let z = 16; z < z1 - 2; z++) for (let x = cx - w + 2; x < cx + w - 1; x++) { const i = c.i(x, z); c.F[i] = base + .3; c.fm[i] = STEEL; }
    for (const x of [3, 41]) if (r() < .6) stand(c, 'trolleys', x, 42, 5, 2, [1, 0], .95, 1);
    for (let x = 10; x < 36; x += 10) if (r() < .5) stand(c, 'bench', x, 44, 4, 1, [0, -1], .45, 1);
  },
};

// Stairs with an escalator either side of them, long stopped: n steps from row `top` on, down from y. Z(k): which row of cells is the kth; s: 1 if
// that is southwards. Drawn as escalators: the cells of their sides are bare steps, with decks and handrails over them
const RISE = .25;
function flight(c, X, Z, top, n, y, s, foot = STONE) {
  const { w } = WELL, front = [s, 0], under = c.fm[c.i(X, Z(top))];
  for (let k = 1; k < n; k++) for (let j = 0; j < w; j++) {
    const i = c.i(X + j, Z(top + k)), step = y - k * RISE, mid = j > 3 && j < w - 4, side = j === 0 || j === 3 || j === w - 4 || j === w - 1;
    c.F[i] = step; c.fm[i] = mid ? STONE : TREAD;
    if (side) { piece(c, k === n - 1 && (n - 1) % 5 ? 'newel' : 'cell', [X + j, Z(top + k)], [X + j, Z(top + k)], k === n - 1 ? front : [0, 1], step, 1, TREAD); c.F[i] += 1; }
  }
  for (const j of [0, 3, w - 4, w - 1]) {
    piece(c, 'newel', [X + j, Z(top)], [X + j, Z(top)], [-front[0], 0], y, 1, under); c.F[c.i(X + j, Z(top))] = y + 1;
    if ((n - 1) % 5 === 0) { const z = Z(top + n), i = c.i(X + j, z); piece(c, 'newel', [X + j, z], [X + j, z], front, y - n * RISE, 1, foot); c.F[i] = y - n * RISE + 1; }
  }
  for (const j of [0, w - 4]) for (let k = 1; k + 4 <= n; k += 5) piece(c, 'escalator', [X + j, Z(top + k)], [X + j + 3, Z(top + k + 4)], front, y - (k + 2) * RISE - .75, .75, null);
}
// The way down; and at the foot of it a passage under the glass, with a row of barriers across that let anybody through
TERMINAL.stairhead = {
  H: () => HIGHEST,
  gen(c, r) {
    const { base } = c, s = down(c.world, c.zd.bx, c.zd.bz), Z = (k) => (s > 0 ? k : B - k), top = 7, n = 32, { x: X, w } = WELL;
    hall(c, r);
    c.keep.fill(0);
    for (let k = top + 1; k < B; k++) for (let j = -1; j <= w; j++) {
      const x = X + j, z = Z(k), i = c.i(x, z), edge = j < 0 || j === w, over = c.wm[i];
      if (k >= top + n) {   // the passage, and the floor of the hall over it
        const wall = k === top + n;
        if (edge) { if (wall) { c.F[i] = base + 1; c.fm[i] = STEEL; } continue; }
        c.column(x, z, [[base + DEEP, base + DEEP + 3.2, { f: STONE, w: TILED, c: PLASTER }], [base + (wall ? 1 : 0), base + HIGHEST, { f: wall ? STEEL : STONE, w: over, c: SKY }]]);
      } else if (edge) { c.F[i] = base + 1; c.fm[i] = STEEL; } else c.wm[i] = k - top < 5 ? PANEL : TILED;
    }
    flight(c, X, Z, top, n, base, s);
    for (let j = 0; j < w; j++) if (j === 0 || j === 3 || j === 10 || j === 13) stand(c, 'barrier', X + j, Math.min(Z(43), Z(45)), 1, 3, [0, 1], 1);
    stand(c, 'ticketbooth', X + 6, Math.min(Z(43), Z(45)), 2, 3, [0, s], 2.3);
    // light all the way down it, less and less
    for (const [k, y, E] of [[8, 1, .5], [16, -1, .45], [24, -3, .35]]) c.light(X + 6, Z(top + k), 2, 2, { ghost: true, y: base + y, E, col: COLD });
    c.light(X + 5, Z(41), 4, 1, { well: 0, col: COLD, E: .55, stay: true });
    piece(c, 'overhead', [X + 1, Z(top - 1)], [X + w - 2, Z(top - 1)], [0, 1], base, 4.2, null);
    if (r() < .6) for (const x of [4, 36]) seats(c, r, x, x + 8, [12, 17, 22, 27, 32, 37], [0, s]);
  },
};
// A gallery along the glass, open to the blocks of it on either side, and in one of them the stairs. Under it the ceiling is no higher than in an office
const LOFT = 4, BACK = 15;
TERMINAL.loft = {
  H: () => HIGHEST,
  gen(c, r) {
    const { base, zd, world } = c, me = loftAt(world, zd.bx, zd.bz), s = rowOf(zd.bz) === 0 ? 1 : -1, Z = (k) => (s > 0 ? k : B - k), run = makeRng(hash(world.seed, zd.bx - me.k, zd.bz, 822));
    hall(c, r);
    const fl = run() < .6 ? CARPET : WEAVE, x0 = me.k ? 1 : 4, x1 = me.k === me.n - 1 ? B - 3 : B, y = base + LOFT, { x: X, w } = WELL, stairs = me.k === me.stairs, top = c.C[c.i(24, 24)];
    for (let k = 1; k <= BACK; k++) for (let x = x0; x < x1; x++) {
      const i = c.i(x, Z(k)); c.deck(x, Z(k), y, top); c.fm2[i] = k > 11 ? STONE : fl; c.wm2[i] = c.wm[i]; c.cm2[i] = SKY; c.cm[i] = SLATS;
    }
    // what holds it up, and what is along its edge
    const rail = (x, z) => { const i = c.i(x, z); c.F2[i] = y + 1; c.fm2[i] = STEEL; }, zb = Z(BACK);
    for (let x = x0; x < x1; x += 8) {
      const e = Math.min(x1, x + 8), open = stairs && e > X && x < X + w;
      for (const [a, b] of open ? [[x, Math.min(e, X)], [Math.max(x, X + w), e]] : [[x, e]]) if (b > a) {
        piece(c, 'handrail', [a, zb], [b - 1, zb], [0, 1], y, 1, STONE); for (let q = a; q < b; q++) rail(q, zb);
      }
    }
    for (const [x, end] of [[x0, !me.k], [x1 - 1, me.k === me.n - 1]]) if (end) for (let k = 1; k < BACK; k += 7) { piece(c, 'handrail', [x, Math.min(Z(k), Z(k + 6))], [x, Math.max(Z(k), Z(k + 6))], [1, 0], y, 1, fl); for (let q = k; q < k + 7; q++) rail(x, Z(q)); }
    const post = (x, k) => { for (const u of [0, 1]) { const i = c.i(x + u, Z(k)); c.F[i] = c.F2[i]; c.C[i] = c.C2[i]; c.fm[i] = c.fm2[i]; c.wm[i] = c.wm2[i]; c.cm[i] = SKY; c.F2[i] = c.C2[i] = 1e4; } };
    for (const x of [7, 39]) for (const k of [5, 13]) { post(x, k); post(x, k + 1); }
    if (stairs) { flight(c, X, Z, BACK, LOFT / RISE, y, s); }
    // under it: a wall of machines, seats with their backs to them, or nobody's counter; and lamps between the slats
    for (let x = 3; x + 6 < B; x += 9) c.light(x, Z(8), 6, 1, { well: 0, col: COLD, E: .8, dead: r() < .15, flick: r() < .05 });
    for (const x of [10, 30]) { const q = r(); if (q < .35) seats(c, r, x, x + 8, [Z(4), Z(9)], [0, -s]); else if (q < .6) for (let k = 0; k < 4; k++) stand(c, 'vending', x + 2 * k, Math.min(Z(9), Z(10)), 2, 2, [0, s], 1.9); else if (q < .8) stand(c, 'counter', x, Z(8), 8, 1, [0, s], 1.05); }
    // on it: rows of seats to the glass, and one that somebody has turned round
    up(c, y, () => {
      seats(c, r, x0 + 2, x1 - 2, [Z(3), Z(7)], [0, -s]);
      if (r() < .5) stand(c, 'gateseats', r.int(10, 14), Z(10), 4, 1, [0, s], .45, 1);
      if (r() < .6) stand(c, 'planter', r.int(34, 38), Math.min(Z(10), Z(13)), 4, 4, [0, 1], .7);
    });
  },
};
// what `stand` puts down while f runs goes on the deck at y instead
function up(c, y, f) {
  const { F, fm } = c;
  c.F = c.F2; c.fm = c.fm2;
  f();
  c.F = F; c.fm = fm;
}

// ------------------------------------------------------------------------------------------
// The gaps
// ------------------------------------------------------------------------------------------
TERMINAL.bridge = {
  H: () => 4.4,
  gen(c, r) {
    c.keep.fill(0); c.fillSolid(0, 0, B, B);
    room(c, 1, 16, B, 32, c.base + 4.4, STONE, NIGHT, SLATS);
    if (r() < .85) { const s = r() < .5 ? 1 : -1; walkways(c, r, 0, 20, 4, 44, [s * .8, -s * (r() < .8 ? .8 : 0)]); }
    lamps(c, r, 3, 18, B, 19, 12, 11, 8, 1, { dead: .06, E: .8 }); lamps(c, r, 3, 29, B, 30, 12, 11, 8, 1, { dead: .06, E: .8 });
  },
};
TERMINAL.night = { H: () => 3, gen(c) { c.keep.fill(0); c.fillSolid(0, 0, c.W, c.D); } };
// ------------------------------------------------------------------------------------------
// The line
// ------------------------------------------------------------------------------------------
const VAULT = 4.3;   // from the rails to the roof
// two rails and what they lie on, along track z0 from x0 to x1
function rails(c, x0, x1, z0) { for (let x = x0; x + 6 <= x1; x += 6) piece(c, 'rails', [x, z0], [x + 5, z0 + WIDE_TRACK - 1], [0, 1], c.base + RAILS, .16, null); }
// A train that is going nowhere: carriages of 34 cells from x0 to x1 on track z0. doors: its sides (-1 north, 1 south) that stand open; none: shut.
// through: the doors at its ends are open, with steps let down to the rails
function train(c, r, x0, x1, z0, doors, lit, through = false) {
  const y = c.base + DEEP, z1 = z0 + WIDE_TRACK, top = c.base + RAILS + VAULT, roof = y + 2.75;
  for (let x = x0 - 1; x <= x1; x++) for (let z = z0 - 1; z <= z1; z++) if (x < x0 || x === x1 || z < z0 || z === z1) { const i = c.i(x, z); if (c.F[i] < 5000) c.wm[i] = TRAIN; }
  for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
    const m = md(x - x0, 34), side = z === z0 ? -1 : z === z1 - 1 ? 1 : 0, door = side && doors.includes(side) && (m - 5) % 11 < 3 && m > 4 && m < 32, i = c.i(x, z);
    const end = x === x0 || x === x1 - 1, way = z === z0 + 2 || z === z0 + 3, shell = (end && !(through && way)) || !doors.length || (side && !door) || ((m === 0 || m === 33) && (z < z0 + 2 || z > z0 + 3));
    if (shell) { c.single(x, z, roof, top); c.fm[i] = STEEL; c.cm[i] = CONCRETE; c.wm[i] = CONCRETE; continue; }
    c.column(x, z, [[y, y + (door || end ? 2.05 : 2.25), { f: STUDS, w: door || end ? STEEL : COACH, c: PLASTER }], [roof, top, { f: STEEL, w: CONCRETE, c: CONCRETE }]]);
  }
  if (!doors.length) return;
  if (through) for (let k = 1; k < 5; k++) for (const x of [x0 - k, x1 - 1 + k]) for (const z of [z0 + 2, z0 + 3]) { const i = c.i(x, z); c.F[i] = y - .2 * k; c.fm[i] = STUDS; }
  for (let x = x0 + 9; x + 4 < x1 - 1; x += 11) for (const s of [0, 1]) if (md(x - x0, 34) < 30) stand(c, 'coachseat', x, s ? z1 - 2 : z0 + 1, 4, 1, [0, s ? -1 : 1], .45);
  for (let x = x0 + 3; x < x1 - 3; x += 6) c.light(x, z0 + 2, 2, 2, { well: 0, col: COLD, E: .6, dead: !lit || r() < .12, flick: lit && r() < .12, stay: lit });
}
TERMINAL.station = {
  H: () => 4,
  gen(c, r) {
    const { W, base } = c, y = base + DEEP, z = base + RAILS, top = z + VAULT, a = 9, b = W - 9, south = TRACK[1] + WIDE_TRACK;
    c.keep.fill(0); c.fillSolid(0, 0, W, B);
    room(c, 1, TRACK[0], W, south, top, BALLAST, CONCRETE, CONCRETE, z);
    for (const [z0, z1] of [[1, TRACK[0]], [south, B]]) room(c, a, z0, b, z1, top, STONE, TILED, PLASTER, y);
    // steps up from the rails at both ends of each platform
    for (const zs of [TRACK[0] - 4, south]) for (let k = 0; k < 6; k++) for (const x of [a - 1 - k, b + k]) room(c, x, zs, x + 1, zs + 4, top, CONCRETE, TILED, PLASTER, y - Math.min(4, k) * .2);
    for (const q of c.ports) if (q.kind === 'stair') { const s = q.side === 2; for (let x = q.a; x < q.a + q.w; x++) c.C[c.i(x, s ? 1 : B - 1)] = y + 3.2; c.markKeep(q.a - 1, s ? 1 : 36, q.a + q.w + 1, s ? 11 : B); }
    for (const t of TRACK) rails(c, 1, W, t);
    const taken = [[0, 0], [0, 0]];
    for (const [k, t] of TRACK.entries()) if (r() < .68) {
      const x0 = r.int(12, 14), q = r(), own = k ? 1 : -1;
      taken[k] = [x0, x0 + 68 - (r() < .35 ? 34 : 0)];
      train(c, r, ...taken[k], t, q < .5 ? [own] : q < .75 ? [-1, 1] : [], r() < .6);
    }
    // steps let into the edge of the platform, for whoever has got down where there are none
    for (const [k, z0, d] of [[0, TRACK[0] - 1, -1], [1, south, 1]]) for (const x of [26, 46, 66]) if (x + 4 < taken[k][0] || x - 1 > taken[k][1] || !taken[k][1]) for (let j = 0; j < 4; j++) for (let u = 0; u < 3; u++) { const i = c.i(x + u, z0 + d * j); c.F[i] = z + .2 * (j + 1); c.fm[i] = STUDS; }
    // a yellow line, columns, benches, boxes of light
    for (const [z0, d] of [[TRACK[0], -1], [south, 1]]) for (let x = a; x + 8 < b; x += 8) paint(c, x, z0 + d * .9, x + 8, z0 + d * .9, .3, YELLOW);
    for (let x = a + 5; x < b - 4; x += 12) for (const zc of [6, 37]) if (!c.anyKeep(x - 1, zc - 1, x + 3, zc + 3)) for (let k = 0; k < 4; k++) c.setSolid(x + (k & 1), zc + (k >> 1));
    for (let x = a + 9; x < b - 6; x += r.int(9, 15)) for (const [zc, f] of [[1, 1], [B - 1, -1]]) {
      if (c.anyKeep(x - 1, zc - 2, x + 5, zc + 3)) continue;
      if (r() < .55) stand(c, 'bench', x, zc, 4, 1, [0, f], .45); else { piece(c, 'poster', [x, zc], [x + 3, zc], [0, f], y, 2.4, null); if (r() < .6) c.light(x + 1, zc + f, 2, 1, { ghost: true, y: y + 1.4, E: .15, col: COLD }); }
    }
    for (const x of [30, 62]) for (const zc of [[3, 11], [32, 44]]) piece(c, 'overhead', [x, zc[0]], [x, zc[1]], [1, 0], y, 3.25, null);
    const fail = r.pick([.1, .3, .5]);
    for (const zl of [10, 33]) lamps(c, r, a + 1, zl, b, zl + 1, 10, 9, 6, 1, { dead: fail, flick: .08, E: .8 });
    lamps(c, r, a + 4, 42, b, 43, 12, 9, 4, 1, { dead: .4, flick: .08, E: .6 });
    for (const x of [3, W - 5]) c.light(x, TRACK[0] + WIDE_TRACK, 1, 1, { well: 0, col: WARM, E: .4, stay: true });
    c.keep.fill(0);
  },
};
TERMINAL.tunnel = {
  H: () => 4,
  gen(c, r) {
    const { base } = c, z = base + RAILS, top = z + VAULT, z0 = TRACK[0], z1 = TRACK[1] + WIDE_TRACK;
    c.keep.fill(0); c.fillSolid(0, 0, B, B);
    room(c, 1, z0, B, z1, top, BALLAST, TUBE, CONCRETE, z);
    for (const t of TRACK) rails(c, 1, B, t);
    const q = r(), both = q < .14, own = r.int(0, 1);
    if (both) {   // two of them side by side, wall to wall. The way on is through the one
      for (const k of [0, 1]) train(c, r, 7, 41, TRACK[k], k === own ? [9] : [], r() < .7, k === own);
      c.fillSolid(7, z0 + WIDE_TRACK, 41, z0 + WIDE_TRACK + 2);
    } else if (q < .4) train(c, r, 7, 41, TRACK[own], [], false);
    else for (let x = 5; x < B - 3; x += 9) for (let n = 0; n < 4; n++) c.setSolid(x + (n & 1), z0 + WIDE_TRACK + (n >> 1));
    // niches in the walls to stand in when one comes
    for (let x = 6; x < 42; x += 12) for (const [a, b] of [[z0 - 2, z0], [z1, z1 + 2]]) if (r() < .5 && !both) room(c, x, a, x + 3, b, z + 2.4, CONCRETE, CONCRETE, CONCRETE, z);
    for (let x = both ? 3 : 8 + r.int(0, 6); x < B - 1; x += both ? 41 : 16) c.light(x, z0 + WIDE_TRACK, 1, 1, { well: 0, col: r() < .7 ? WARM : COLD, E: .85, dead: r() < .3, flick: r() < .2 });
    if (r() < .5) { const x = r.int(8, 40), q = r() < .5 ? z0 : z1 - 1; piece(c, 'signal', [x, q], [x, q], [1, 0], z, 2.4, null); c.light(x + 1, q, 1, 1, { ghost: true, y: z + 2.1, E: .07, col: SODIUM }); }
    c.keep.fill(0);
  },
};

// ------------------------------------------------------------------------------------------
// The way out: a jet bridge; and somewhere along it, it is not one any more. (What happens then: boarding.js)
// ------------------------------------------------------------------------------------------
TERMINAL.aircraft = {
  H: () => 2.5,
  gen(c, r) {
    const { base, D } = c, K = CRAFT, east = c.ports[0].side === 1, at = (x, w) => (east ? B - x - w : x);   // (at: the first of w cells, x from the side it is boarded from)
    const put = (x, z0, w, z1, h, f, wl, m) => room(c, at(x, w), z0, at(x, w) + w, z1, base + h, f, wl, m);
    c.keep.fill(0); c.fillSolid(0, 0, B, D);
    const g = K.gate, x0 = K.x, m = K.seats + 3;   // (m: the aisle)
    put(0, g, x0 + 5, g + K.w, 2.5, STUDS, RIBBED, PLASTER);
    put(x0, g, 5, 66, 2.5, STUDS, RIBBED, PLASTER);
    // one section slides in the next: a steel ring, and a hand lower
    for (const z of [32, 44, 56]) put(x0, z, 5, z + 1, 2.38, STUDS, STEEL, STEEL);
    for (let z = 45; z < 66; z++) for (let x = 0; x < 5; x++) if (z !== 56) { const i = c.i(at(x0 + x, 1), z); c.wm[i] = z < 56 ? PANEL : WHITE; if (z > 57) { c.fm[i] = CARPET; c.cm[i] = WHITE; } }
    // narrower, a threshold, and a galley
    put(m - 1, 66, 5, K.door, 2.3, CARPET, WHITE, WHITE);
    put(m, K.door, 3, K.door + 1, 2.05, STEEL, STEEL, WHITE);
    put(K.seats + 1, K.door + 1, 7, K.cabin, 2.2, CARPET, WHITE, WHITE);
    // the cabin: three seats, the aisle, three seats, and every blind down
    put(K.seats, K.cabin, K.wide, K.end, 2.25, CARPET, BLINDS, WHITE);
    for (let z = K.cabin; z < K.end; z++) for (let x = 0; x < K.wide - 4; x++) c.wm[c.i(at(K.seats + 2 + x, 1), z)] = WHITE;
    for (const a of [0, K.wide - 2]) {
      for (let z = K.cabin; z < K.end; z++) for (let q = 0; q < 2; q++) c.C[c.i(at(K.seats + a, 2) + q, z)] = base + 1.8;
      for (let z = K.cabin; z + 6 <= K.end; z += 6) { const x = at(K.seats + a, 2); piece(c, 'bins', [x, z], [x + 1, z + 5], [x < at(m, 3) ? 1 : -1, 0], base, 1.8, null); }
    }
    for (let z = K.cabin + 2; z + 2 < K.end; z += 2) for (const a of [0, 6]) stand(c, 'cabinseats', at(K.seats + a, 3), z, 3, 1, [0, -1], .45);
    // light: tubes in the bridge, more and more of them; in the cabin, along the aisle
    const tube = (x, z, w, d, col, E, flick = false) => c.light(at(x, w), z, w, d, { well: 0, col, E, stay: true, flick });
    for (let x = 3; x + 2 < x0; x += 5) tube(x, g + 2, 2, 1, COLD, 1.1);
    for (let z = g + 3; z < 64; z += 6) if (![32, 44, 56].includes(z)) tube(x0 + 2, z, 1, 2, z > 44 ? DAY : COLD, 1, z === 35);
    tube(m + 1, 68, 1, 2, DAY, .8); tube(m + 1, K.door + 3, 1, 2, DAY, .7);
    for (let z = K.cabin + 1; z + 4 < K.end; z += 6) tube(m + 1, z, 1, 4, DAY, .6);
  },
};
Object.assign(TERMINAL, AIRSIDE);
// (where it all lies, for exits.js: metres, and the three cells of its door)
export function craftAt(world, bi, bj) {
  const east = gateSide(world, bi, bj), x = (v) => (bi * B + (east ? B - v : v)) * CELL, z = (v) => (bj * B + v) * CELL, m = CRAFT.seats + 3;
  return { x: x(2), z: z(CRAFT.gate + 2.5), aisle: x(m + 1.5), door: z(CRAFT.door + .5), cells: [0, 1, 2].map((k) => [Math.floor(x(m + k + .5) / CELL), bj * B + CRAFT.door]), aboard: z(CRAFT.cabin + 5), end: z(CRAFT.end) };
}
