// Level 4 — the estate (kept, but not one of the levels the game plays any more: ORDER in
// worldgen.js). A housing estate at night under a ceiling painted as sky. There are no
// walls between zones: a road runs along every zone edge and each zone is a street block. The
// estate is a grid of courtyards, 4x4 blocks each, and on every line between two courtyards stands
// a range of two-storey flats thirty metres deep (see `rangePlan`). There is no way straight
// through one: each face of it is a warren of flats, corridors, kitchens, bathrooms and stores, and
// somewhere deep inside, a door through the wall down the middle to the other face's warren; or
// only a stair, and the way over is upstairs, and out over a balcony on the other side. The blocks
// either side of a line belong to it (the range, the pavement and an empty car park in front of
// it, the ring road); the 2x2 blocks in the middle of a courtyard are streets of houses. Houses
// are real buildings standing in the hall (rooms under a roof, with the hall's air above it):
// most are dark, many are sealed, and one, somewhere, has every light on. You wake in another
// one, in the dark.
import { piece } from './setpieces.js';
import { relief } from './relief.js';
import { hash, makeRng, vnoise } from './rng.js';
import { B, CELL, RG, STEP, SOLID, LAYER, distField, walkable } from './genlib.js';

export const ESTATE = {};

const SKY_H = 9.6;
const ASPHALT = 0, PAVE = 1, CLAP = 2, BRICK = 3, SOFFIT = 4, ROOF = 6, GRASS = 7, PEBBLE = 9, HEDGE = 12, CARPET = 13;
const LINE_V = 14, LINE_H = 16, GARAGE = 17, CLAP2 = 18, WOOD = 19, RENDER = LAYER.PLASTER;
const WALLPAPER = 20, TILE = 21, LINO = 22, CONCRETE = 23;   // (textures.js: the estate's own interior layers)
const ROAD = 5, WALK = 2;            // half road and pavement, in cells
const IN = ROAD + WALK;              // where the plots start, from a street between two zones

// ------------------------------------------------------------------------------------------
// The plan of the estate. Range lines run along the block edges at 1 (mod 4), both ways; the
// blocks at 0 and 1 (mod 4) flank a line and are the range's (`rangeBlock`: the level places them
// itself, `forced`, so no zone crosses a line); the blocks at 2 and 3 are a courtyard's houses.
// ------------------------------------------------------------------------------------------
const md4 = (v) => ((v % 4) + 4) % 4;
const onLine = (b) => md4(b) === 1;                  // is the block edge at b a range line?
const court = (b) => Math.floor((b - 1) / 4);        // the courtyard (or the stretch of range) block b is in
export const rangeBlock = (bi, bj) => md4(bi) < 2 || md4(bj) < 2;

export const RH = 30;                        // half the depth of a range: it is 30 m deep
const FRONT = 2;                             // the pavement in front of a facade (the cornice overhangs its first cell)
const BAND = B - ROAD;                       // on a range side, the block is the range's up to its street
const L4 = 4 * B;                            // a range runs the length of a courtyard side, crossing to crossing
// heights above base: ground floor (the pavement's), its ceiling, the upper floor and its
// ceiling, the cornice; windows are 1.2 m tall (lower than anything with legs can fly through)
const FL = STEP, C1 = 3.0, UF = 3.4, UC = 6.4, CORN = 7.6, CORN2 = 8.0, SILL = 0.9, HEAD = 2.1, DOOR = 2.1;
const HALFH = 8 * STEP;                      // a dog-leg stair: eight risers up to its half landing, eight more
const MINR = 3;                              // the narrowest room
const FACE = 3;                              // a row of shallow rooms along the facade (and the loggias) is this deep

// which sides of a zone (W, E, N, S) stand on a range line
export const groupSides = (zd) => [onLine(zd.bx), onLine(zd.bx + zd.bw), onLine(zd.bz), onLine(zd.bz + zd.bh)];
// keep widths per side (World._generate, `band` in LEVELS[4]): the range's blocks are all keep
export const estateBand = (world, zd) => groupSides(zd).map((g) => (g ? BAND : ROAD));
// LEVELS[4] hooks: the range's blocks are the level's own; the way out and the start are in courtyards
export const estateForced = (world, bi, bj) => (rangeBlock(bi, bj) ? 'range' : null);
export const estateStartable = (world, bi, bj) => !rangeBlock(bi, bj);
export function estateExit(world, rx, rz) {
  const xs = [], zs = [];
  for (let k = 0; k < RG; k++) { if (md4(rx * RG + k) >= 2) xs.push(rx * RG + k); if (md4(rz * RG + k) >= 2) zs.push(rz * RG + k); }
  const h = hash(world.seed, rx, rz, 101);
  return [xs[h % xs.length], zs[(h >>> 8) % zs.length]];
}
// the rectangle of a zone (or block) the plots stand in, in its local cells
function frameOf(g, W, D) {
  const k = (s) => (g[s] ? BAND + WALK : IN);
  return { x0: k(0), z0: k(2), x1: W - k(1), z1: D - k(3) };
}
const frame = (c) => frameOf(groupSides(c.zd), c.W, c.D);

// plans are pure functions of the world, kept a while (and made again if they were let go)
const PLANS = new WeakMap();
function cached(world, key, make) {
  let m = PLANS.get(world);
  if (!m) PLANS.set(world, (m = new Map()));
  let v = m.get(key);
  if (v) { m.delete(key); m.set(key, v); return v; }
  v = make();
  m.set(key, v);
  if (m.size > 96) m.delete(m.keys().next().value);
  return v;
}

// ------------------------------------------------------------------------------------------
// Furniture: blocks standing against the walls of a room, and a table in a big one. Each stands
// a cell clear of any doorway in its wall, in a corner only if the wall round the corner has no
// doorway beside it, two cells clear of any other piece, and leaves three cells in front of it,
// so a way round the room, and into it from every doorway, stays open.
// g: wall(x, y, h) (solid on this floor, or a window sill above a piece h high), put(x, y, h, top) (raise a cell into the piece),
// piece(name, a, b, front, h) (model footprint), no(x, y) (keep clear)
// ------------------------------------------------------------------------------------------
// along (or [min, max]), depth, height, top
const ITEM = {
  bed: [3, 4, 0.55, SOFFIT], wardrobe: [3, 1, 2.0, WOOD], sofa: [[4, 5], 2, 0.45, CARPET],
  counter: [[4, 7], 1, 0.9, SOFFIT], bath: [[3, 4], 2, 0.55, TILE], machine: [1, 1, 0.85, SOFFIT],
  shelf: [[3, 5], 1, 1.8, WOOD], table: [3, 2, 0.75, WOOD], chest: [2, 1, 0.8, WOOD],
  basin: [2, 1, .84, TILE],
};
function furnish(r, R, list, g, pre = []) {
  const W = R.x1 - R.x0, D = R.y1 - R.y0, used = new Set(pre);   // (pre: cells already standing, kept two clear of)
  const free = (x, y, pad) => {
    for (let b = -pad; b <= pad; b++) for (let a = -pad; a <= pad; a++) if (used.has((x + a) * 4096 + y + b)) return false;
    return !g.no(x, y);
  };
  for (const name of list) {
    const [A, d, h, top] = ITEM[name];
    if (name === 'table') {   // in the middle of the floor, three cells clear of the walls
      if (W < 10 || D < 9) continue;
      const tw = W >= D ? 3 : 2, td = W >= D ? 2 : 3;
      for (let tries = 0; tries < 8; tries++) {
        const x0 = R.x0 + 3 + r.int(0, W - 6 - tw), y0 = R.y0 + 3 + r.int(0, D - 6 - td);
        let ok = true;
        for (let b = 0; b < td && ok; b++) for (let a = 0; a < tw; a++) if (!free(x0 + a, y0 + b, 2)) { ok = false; break; }
        if (!ok) continue;
        g.piece(name, [x0, y0], [x0 + tw - 1, y0 + td - 1], tw > td ? [0, 1] : [1, 0], h);
        for (let b = 0; b < td; b++) for (let a = 0; a < tw; a++) { g.put(x0 + a, y0 + b, h, top); used.add((x0 + a) * 4096 + y0 + b); }
        break;
      }
      continue;
    }
    for (let tries = 0; tries < 12; tries++) {
      const s = r.int(0, 3), alongX = s >= 2, len = alongX ? W : D, deep = alongX ? D : W;
      const a = Array.isArray(A) ? r.int(A[0], A[1]) : A;
      if (a + 2 > len || d + 3 > deep) continue;
      const p = r.int(1, len - 1 - a);
      const at = (t, q) => (s === 0 ? [R.x0 + q, R.y0 + t] : s === 1 ? [R.x1 - 1 - q, R.y0 + t] : s === 2 ? [R.x0 + t, R.y0 + q] : [R.x0 + t, R.y1 - 1 - q]);
      const wallAt = (t) => (s === 0 ? [R.x0 - 1, R.y0 + t] : s === 1 ? [R.x1, R.y0 + t] : s === 2 ? [R.x0 + t, R.y0 - 1] : [R.x0 + t, R.y1]);
      let ok = true;
      for (let t = p - 1; t < p + a + 1 && ok; t++) { const [x, y] = wallAt(t); if (!g.wall(x, y, t >= p && t < p + a ? h : 9)) ok = false; }
      // near a corner: no doorway in the wall round it, alongside the piece or just past it
      for (const t of [p < 2 ? -1 : null, p + a > len - 2 ? len : null]) if (t !== null) for (let q = 0; q < d + 2 && ok; q++) { const [x, y] = at(t, q); if (!g.wall(x, y, h)) ok = false; }
      for (let t = p; t < p + a && ok; t++) for (let q = 0; q < d; q++) { const [x, y] = at(t, q); if (!free(x, y, 2)) { ok = false; break; } }
      if (!ok) continue;
      g.piece(name, at(p, 0), at(p + a - 1, d - 1), [[1, 0], [-1, 0], [0, 1], [0, -1]][s], h);
      for (let t = p; t < p + a; t++) for (let q = 0; q < d; q++) { const [x, y] = at(t, q); g.put(x, y, h, top); used.add(x * 4096 + y); }
      break;
    }
  }
}
// what is in a room of each kind
const FURNISH = {
  bed: ['bed', 'wardrobe', 'chest'], living: ['sofa', 'shelf', 'table'], kitchen: ['counter', 'counter', 'table'],
  bath: ['bath', 'basin'], laundry: ['machine', 'machine', 'machine', 'machine'], store: ['shelf', 'shelf'], hall: [], empty: [], lobby: [],
  common: ['table', 'table', 'table', 'sofa', 'shelf', 'counter'],
};

// ------------------------------------------------------------------------------------------
// The ranges. A range stands on a line, RH cells deep either side of it, and runs from crossing to
// crossing (where two lines cross it is solid all through). `o` counts along it from the crossing
// it starts at (0..4B: the range proper is RH..4B-RH), `e` in from the line on either face (side 0
// is the -x / -z face, side 1 the +x / +z face). Each face, for each block's length of it, is a
// unit: a warren of rooms on two storeys (the same walls on both, different doors), cut from solid
// by a BSP with a corridor now and then, a spanning tree of doorways and a few more. Between the
// two faces is a wall (e 0 both sides) with a door through it on one storey or the other, and
// that is how a block's length of range is crossed (`ports`, one per block):
//   ground  a door through the middle wall downstairs: through one warren and the other, both ways
//   upper   a stair up on both faces and the door through upstairs: both ways, by the stairs
//   climb   a stair up on one face only, the door through upstairs, and on the other face a loggia
//           with its parapet gone at one end: up, over, and down into the other courtyard; there
//           is no way back that way
// Every range has a `ground` crossing, so every courtyard is a two-way walk from the next. Each
// unit has a door or two on its facade, windows in its face's rhythm, painted doors, a shallow
// row of rooms along the facade now and then (where the loggias are), a dog-leg stair (if it has
// one) in a concrete stairwell with lift doors beside it, furniture in its flats, and lights,
// most of them out. Everything is a pure function of the line (rangePlan, cached), so the zones
// on both faces draw their own halves without generating each other.
// ------------------------------------------------------------------------------------------
// one face of a range for one block's length: cells x along (o = o0 + x), y = e (0 at the line,
// RH - 1 the facade); per storey an open interval (lo/hi, above base; lo = SOLID: closed) and finishes
function newUnit(o0, o1) {
  const W = o1 - o0, n = W * RH;
  const two = (T, v) => [new T(n).fill(v), new T(n).fill(v)];
  return {
    o0, o1, W, rects: [], stair: null, lab: new Int16Array(n).fill(-1),
    lo: two(Float32Array, SOLID), hi: two(Float32Array, SOLID), fm: two(Uint8Array, 0), wm: two(Uint8Array, 0), cm: two(Uint8Array, 0),
    dd: new Uint8Array(n),       // painted doors, local bits: 1 -x, 2 +x, 4 -y, 8 +y (ground floor only)
    flag: new Uint8Array(n),     // 1: a facade cell (its reveals are the facade's), 2: a loggia (upstairs it is outside)
    fake: new Uint8Array(W),     // a front door painted on the facade here
    props: [], lights: [], entries: [], entryRooms: [], cross: [],
  };
}
const kOf = (U, x, y) => x + y * U.W;
function setCell(U, s, x, y, lo, hi, m) {
  const k = kOf(U, x, y);
  U.lo[s][k] = lo; U.hi[s][k] = hi; U.fm[s][k] = m.f; U.wm[s][k] = m.w; U.cm[s][k] = m.c;
}
const openAt = (U, s, x, y) => x >= 0 && y >= 0 && x < U.W && y < RH && U.lo[s][kOf(U, x, y)] < SOLID;
const roomAt = (U, x, y) => (x >= 0 && y >= 0 && x < U.W && y < RH ? U.lab[kOf(U, x, y)] : -1);

// cut a rectangle (its cells, walls round it) into rooms
function bsp(r, x0, y0, x1, y1, depth, out) {
  const w = x1 - x0, h = y1 - y0, a = w * h, canX = w >= 2 * MINR + 1, canY = h >= 2 * MINR + 1;
  // a large room now and then, left whole (a common room, a hall nobody uses any more)
  const big = depth >= 1 && a >= 110 && a <= 440 && Math.min(w, h) >= 8 && r() < 0.45;
  if ((!canX && !canY) || a < 30 || big || (depth >= 2 && a < r.int(50, 130))) { out.push({ x0, y0, x1, y1, cor: false }); return; }
  const ax = canX && (!canY || (w > h ? r() < 0.75 : r() < 0.3));
  const len = ax ? w : h, lo = ax ? x0 : y0;
  const sub = (a, b) => (ax ? bsp(r, a, y0, b, y1, depth + 1, out) : bsp(r, x0, a, x1, b, depth + 1, out));
  if (depth <= 1 && len >= 2 * MINR + 7 && r() < 0.3) {   // a corridor right across it
    const cw = r.int(2, 3), s = r.int(lo + MINR, lo + len - MINR - cw - 2);
    out.push(ax ? { x0: s + 1, y0, x1: s + 1 + cw, y1, cor: true } : { x0, y0: s + 1, x1, y1: s + 1 + cw, cor: true });
    sub(lo, s); sub(s + cw + 2, lo + len);
  } else {
    const s = r.int(lo + MINR, lo + len - MINR - 1);
    sub(lo, s); sub(s + 1, lo + len);
  }
}

// the walls of a unit: rooms, and the stairwell if it has one (seven cells wide, twelve long,
// against an end wall: against the middle wall, its foot facing the facade, or against the
// facade, its foot facing in), and the shallow row along the facade if it has one
function layout(r, U, o) {
  const { W } = U, rects = [], fy = RH - 1;
  let y1 = fy;
  if (o.face) {   // the row along the facade, cut along x only
    y1 = fy - FACE - 1;
    let x = 1;
    while (x < W - 1) {
      const left = W - 1 - x;
      const w = left <= 12 ? left : Math.min(left - 4, r.int(4, 10));
      rects.push({ x0: x, y0: y1 + 1, x1: x + w, y1: fy, cor: false, face: true });
      x += w + 1;
    }
  }
  let rest = { x0: 1, x1: W - 1 };
  if (o.stair) {
    const core = o.face || o.core, sx = o.atEnd ? W - 8 : 1, sy = core ? 1 : fy - 12;
    U.stair = { x: sx, y: sy, core, flip: r() < 0.5 };
    // what is left of its column in front of it, and the rest of the unit beyond a wall
    if (core) bsp(r, sx, sy + 13, sx + 7, y1, 1, rects); else bsp(r, sx, 1, sx + 7, sy - 1, 1, rects);
    rest = o.atEnd ? { x0: 1, x1: sx - 1 } : { x0: sx + 8, x1: W - 1 };
  }
  bsp(r, rest.x0, 1, rest.x1, y1, 0, rects);
  U.rects = rects;
  rects.forEach((R, k) => { for (let y = R.y0; y < R.y1; y++) for (let x = R.x0; x < R.x1; x++) U.lab[kOf(U, x, y)] = k; });
}

// rooms that share a wall over at least two cells
function adjacency(rects) {
  const E = [];
  for (let p = 0; p < rects.length; p++) for (let q = 0; q < rects.length; q++) {
    if (p === q) continue;
    const A = rects[p], Q = rects[q];
    if (A.x1 + 1 === Q.x0) { const lo = Math.max(A.y0, Q.y0), hi = Math.min(A.y1, Q.y1); if (hi - lo >= 2) E.push({ a: p, b: q, v: true, at: A.x1, lo, hi }); }
    if (A.y1 + 1 === Q.y0) { const lo = Math.max(A.x0, Q.x0), hi = Math.min(A.x1, Q.x1); if (hi - lo >= 2) E.push({ a: p, b: q, v: false, at: A.y1, lo, hi }); }
  }
  return E;
}

// what a room is, on each floor, and its finishes
function finishRoom(r, R, s) {
  const w = R.x1 - R.x0, h = R.y1 - R.y0;
  let kind;
  if (R.cor || Math.min(w, h) <= 3) kind = 'hall';
  else if (w * h >= 110) kind = 'common';
  else if (w * h <= 24) kind = r.pick(['bath', 'bath', 'store']);
  else {
    // A tub plus its clearances needs at least 5 by 5 cells. Leave the
    // smallest bathrooms as washrooms and let a few larger rooms take a tub.
    const bath = Math.min(w, h) >= 5 && w * h <= 70 ? 8 : 0;
    kind = r.weighted([['bed', 30], ['living', 26], ['kitchen', 20], ['laundry', 5], ['empty', 19 - bath], ['bath', bath]]);
  }
  const m = { f: CARPET, w: WALLPAPER, c: SOFFIT };
  if (kind === 'hall') { m.f = r.pick([LINO, CARPET, PAVE]); m.w = r.pick([RENDER, SOFFIT, WALLPAPER]); }
  else if (kind === 'bath') { m.f = TILE; m.w = TILE; }
  else if (kind === 'store') { m.f = CONCRETE; m.w = CONCRETE; m.c = CONCRETE; }
  else if (kind === 'kitchen') { m.f = LINO; m.w = r.pick([TILE, RENDER, WALLPAPER]); }
  else if (kind === 'laundry') { m.f = LINO; m.w = RENDER; }
  else if (kind === 'living') { m.f = r.pick([CARPET, WOOD]); m.w = r.pick([WALLPAPER, WALLPAPER, RENDER]); }
  else if (kind === 'empty') { m.f = r.pick([CARPET, WOOD, CONCRETE]); m.w = r.pick([WALLPAPER, RENDER, SOFFIT]); }
  else if (kind === 'common') { m.f = r.pick([LINO, WOOD, CARPET, CONCRETE]); m.w = r.pick([RENDER, SOFFIT, WALLPAPER]); }
  (R.kind || (R.kind = []))[s] = kind;
  (R.m || (R.m = []))[s] = m;
}

const STAIRM = { f: CONCRETE, w: CONCRETE, c: SOFFIT };
// the stairwell: the foot (u 0-2) and flight one going away from the front, the half landing at
// the far end, flight two coming back (u 4-6) to the top landing beside the foot, a spine wall
// between (u 3); its front wall has a doorway into the floor below by the foot and one into the
// floor above by the top
function stairwell(U) {
  const st = U.stair, X = (u) => (st.flip ? st.x + 6 - u : st.x + u), Y = (v) => (st.core ? st.y + 11 - v : st.y + v);
  for (let v = 0; v < 12; v++) for (let u = 0; u < 7; u++) {
    let f;
    if (u < 3) f = v < 2 ? FL : v < 10 ? FL + STEP * (v - 1) : FL + HALFH;
    else if (u === 3) f = v < 10 ? null : FL + HALFH;
    else f = v < 2 ? UF : v < 10 ? FL + HALFH + STEP * (10 - v) : FL + HALFH;
    if (f !== null) { setCell(U, 0, X(u), Y(v), f, UC, STAIRM); U.lab[kOf(U, X(u), Y(v))] = -2; }
  }
  const fy = Y(-1);
  st.foot = roomAt(U, X(1), Y(-2)); st.top = roomAt(U, X(5), Y(-2));   // the rooms its foot and its top open into
  for (let u = 0; u < 3; u++) setCell(U, 0, X(u), fy, FL, FL + DOOR, STAIRM);
  for (let u = 4; u < 7; u++) setCell(U, 1, X(u), fy, UF, UF + DOOR, STAIRM);
  U.lights.push({ x: Math.min(X(0), X(1)), y: Math.min(Y(10), Y(11)), wa: 2, wd: 2, s: 0, o: { E: 0.6, col: 3, stay: true, flick: false }, stair: true });
  // lift doors on the wall beside the foot, facing the floor below (a door leaf starts on an even cell)
  let u0 = (U.o0 + Math.min(X(4), X(5))) & 1 ? 5 : 4;
  const fx = Math.min(X(u0), X(u0 + 1)), ry = Y(-2), bit = st.core ? 4 : 8;
  if (roomAt(U, fx, ry) >= 0 && roomAt(U, fx + 1, ry) >= 0) { U.dd[kOf(U, fx, ry)] |= bit; U.dd[kOf(U, fx + 1, ry)] |= bit; }
  // against the facade: a window halfway up, at the half landing
  if (!st.core) for (let u = 1; u < 6; u++) { const k = kOf(U, X(u), RH - 1); U.lo[0][k] = FL + HALFH + SILL; U.hi[0][k] = FL + HALFH + HEAD; U.fm[0][k] = SOFFIT; U.flag[k] |= 1; }
}

// w cells of the wall of edge e open on storey s from d: a doorway, or (full) an opening up to the ceiling
function doorway(U, s, e, d, full, w = 2) {
  const m = U.rects[e.a].m[s], base = s ? UF : FL, top = full ? (s ? UC : C1) : base + DOOR;
  for (let t = 0; t < w; t++) { const [x, y] = e.v ? [e.at, d + t] : [d + t, e.at]; setCell(U, s, x, y, base, top, m); }
}
// doorways over the rooms of a floor: a spanning tree, so all of it is connected, and then a good
// many more, so few rooms are a dead end; a wide opening now and then. Returns which rooms they join.
function linkRooms(r, U, s, edges, extra) {
  const n = U.rects.length, uf = Int32Array.from({ length: n }, (_, k) => k), links = [];
  const find = (a) => { while (uf[a] !== a) a = uf[a] = uf[uf[a]]; return a; };
  for (const e of r.shuffle(edges.slice())) {
    const fa = find(e.a), fb = find(e.b), tree = fa !== fb;
    if (!tree && r() > extra) continue;
    if (tree) uf[fa] = fb;
    const span = e.hi - e.lo, full = r() < 0.3, w = full && span >= 6 ? r.int(3, 4) : 2;
    const d = span >= w + 2 ? r.int(e.lo + 1, e.hi - w - 1) : r.int(e.lo, e.hi - w);
    doorway(U, s, e, d, full, w);
    links.push([e.a, e.b]);
  }
  return links;
}

// a door through the wall between two units (the middle wall, y 0, between faces; or the end
// walls between neighbours on one face): somewhere both sides have two cells of one room
function throughAt(r, n, ok) {
  const cand = [];
  for (let k = 0; k + 1 < n; k++) if (ok(k) && ok(k + 1)) cand.push(k);
  return cand.length ? r.pick(cand) : -1;
}

// per face of the range: what a unit's facade cells are like
function facade(r, U, S, o) {
  const fy = RH - 1, fronts = [];
  U.rects.forEach((R, q) => { if (R.y1 === fy) fronts.push(q); });
  for (let x = 0; x < U.W; x++) U.flag[kOf(U, x, fy)] |= 1;
  // the loggias first (upstairs, rooms of the shallow row), then the doors downstairs
  if (o.loggias) {
    const cand = r.shuffle(fronts.filter((q) => U.rects[q].face && U.rects[q].x1 - U.rects[q].x0 >= 4));
    for (let k = 0; k < Math.min(o.loggias, cand.length); k++) U.rects[cand[k]].loggia = true;
  }
  const order = r.shuffle(fronts.slice());
  const nIn = 2 + (r() < 0.4 ? 1 : 0);
  for (const q of order) {
    const R = U.rects[q], w = R.x1 - R.x0;
    if (U.entries.length < nIn) {
      const d = w >= 4 ? r.int(R.x0 + 1, R.x1 - 3) : R.x0;
      for (const x of [d, d + 1]) setCell(U, 0, x, fy, FL, FL + DOOR, R.m[0]);
      U.entries.push(d); U.entryRooms.push(q); R.door = d;
      continue;
    }
    if (w >= 4 && r() < 0.45) {   // a front door that is only painted on
      let d = R.x0 + 1 + r.int(0, w - 4);
      if ((U.o0 + d) & 1) d++;
      if (d + 2 <= R.x1 - 1) { U.fake[d] = U.fake[d + 1] = 1; R.door = d; }
    }
  }
  // windows in one rhythm down the whole face; the loggias' parapets, gone at one end
  for (const q of fronts) {
    const R = U.rects[q];
    if (R.loggia) {
      const left = r() < 0.5;
      for (let x = R.x0; x < R.x1; x++) {
        const gap = left ? x < R.x0 + 2 : x >= R.x1 - 2;
        setCell(U, 1, x, fy, gap ? UF : UF + 1.0, UC, { f: PAVE, w: 0, c: SOFFIT });
        for (let y = R.y0; y <= fy; y++) U.flag[kOf(U, x, y)] |= 2;
      }
      for (let y = R.y0; y < R.y1; y++) for (let x = R.x0; x < R.x1; x++) U.fm[1][kOf(U, x, y)] = PAVE;
    }
    for (let x = R.x0 + 1; x < R.x1 - 1; x++) {
      if ((((U.o0 + x - S.ph) % S.P) + S.P) % S.P >= S.ww) continue;
      const k = kOf(U, x, fy), near = R.door !== undefined && x >= R.door - 1 && x <= R.door + 2;
      if (!near && U.lo[0][k] >= SOLID) { U.lo[0][k] = FL + SILL; U.hi[0][k] = FL + HEAD; U.fm[0][k] = SOFFIT; }
      if (!R.loggia && U.lo[1][k] >= SOLID) { U.lo[1][k] = UF + SILL; U.hi[1][k] = UF + HEAD; U.fm[1][k] = SOFFIT; }
    }
  }
}

// the inside of a unit, once its walls and the doors through them are settled: columns in the
// biggest rooms, doorways between rooms on each floor, the facade, lights (the way through lit),
// furniture, painted doors
function fitOut(r, U, S, o) {
  const edges = adjacency(U.rects);
  // the biggest rooms stand on columns, two cells square, six apart, on both floors
  U.rects.forEach((R) => {
    if (Math.min(R.x1 - R.x0, R.y1 - R.y0) < 13 || r() < 0.3) return;
    R.cols = [];
    for (let y = R.y0 + 3; y + 2 <= R.y1 - 3; y += 6) for (let x = R.x0 + 3; x + 2 <= R.x1 - 3; x += 6) {
      for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) {
        const k = kOf(U, x + a, y + b);
        U.lo[0][k] = U.lo[1][k] = SOLID; U.lab[k] = -3; R.cols.push((x + a) * 4096 + y + b);
      }
      for (let b = -1; b <= 2; b++) for (let a = -1; a <= 2; a++) { const k = kOf(U, x + a, y + b); U.wm[0][k] = U.wm[1][k] = CONCRETE; }   // (the cells round it paint it)
    }
  });
  const links = [0, 1].map((s) => linkRooms(r, U, s, edges, s ? 0.45 : 0.55));
  facade(r, U, S, o);
  // the way through is lit: on each floor, the rooms on the shortest ways between the places that
  // matter (the doors in, the foot or top of the stair, the doors through the middle, the
  // loggias) mostly have their lights on; elsewhere they are mostly out
  const route = [0, 1].map((s) => {
    const keys = U.cross.filter((c) => c.s === s).map((c) => roomAt(U, c.x, 1));
    if (U.stair) keys.push(s ? U.stair.top : U.stair.foot);
    if (!s) keys.push(...U.entryRooms); else U.rects.forEach((R, q) => { if (R.loggia) keys.push(q); });
    const lit = new Set(), ks = keys.filter((k) => k >= 0);
    if (ks.length < 2) return lit;
    const adj = U.rects.map(() => []);
    for (const [a, b] of links[s]) { adj[a].push(b); adj[b].push(a); }
    const from = new Int32Array(U.rects.length).fill(-1), q = [ks[0]];
    from[ks[0]] = ks[0];
    for (let h = 0; h < q.length; h++) for (const n of adj[q[h]]) if (from[n] < 0) { from[n] = q[h]; q.push(n); }
    for (const k of ks) for (let t = k; t >= 0 && !lit.has(t); t = from[t] === t ? -1 : from[t]) lit.add(t);
    return lit;
  });
  for (const s of [0, 1]) {
    const base = s ? UF : FL;
    const g = {
      wall: (x, y, h) => !openAt(U, s, x, y) || (h < 0.8 && U.lo[s][kOf(U, x, y)] > base + h + 0.1),
      no: (x, y) => U.dd[kOf(U, x, y)] !== 0,
      put: (x, y, h, top) => { const k = kOf(U, x, y); U.lo[s][k] = base + h; U.fm[s][k] = top; },
      piece: (name, a, b, front, h) => U.props.push({ name, a, b, front, h, base, floor: U.fm[s][kOf(U, ...a)] }),
    };
    U.rects.forEach((R, q) => {
      const kind = R.kind[s];
      if (R.loggia && s) return;
      // its lights first (a piece of furniture stands clear of them): along a corridor, between
      // the columns of a big room, or one in the middle
      const w = R.x1 - R.x0, h = R.y1 - R.y0, on = r() < (route[s].has(q) ? 0.85 : kind === 'hall' ? 0.3 : 0.15);
      const lamp = () => ({ E: 0.5, col: r() < 0.6 ? 0 : 3, dead: !on, stay: on && route[s].has(q), flick: on && r() < 0.15 });
      const lit = [];
      if (kind === 'hall' && Math.max(w, h) >= 8) {
        const alongX = w >= h, n = alongX ? w : h, x0 = R.x0 + ((w - 2) >> 1), y0 = R.y0 + ((h - 2) >> 1);
        for (let t = 2 + r.int(0, 2); t + 2 <= n - 1; t += 7) lit.push(alongX ? [R.x0 + t, y0] : [x0, R.y0 + t]);
      } else if (kind === 'common' && w >= 12 && h >= 12) {
        for (let y = R.y0 + 6; y + 2 <= R.y1 - 2; y += 6) for (let x = R.x0 + 6; x + 2 <= R.x1 - 2; x += 6) lit.push([x, y]);
      } else if (w >= 2 && h >= 2) lit.push([R.x0 + ((w - 2) >> 1), R.y0 + ((h - 2) >> 1)]);
      for (const [x, y] of lit) U.lights.push({ x, y, wa: 2, wd: 2, s, o: lamp() });
      const clear = new Set(lit.flatMap(([x, y]) => [x, x + 1].flatMap((a) => [y, y + 1].map((b) => a * 4096 + b))));
      furnish(r, R, FURNISH[kind], { ...g, no: (x, y) => g.no(x, y) || clear.has(x * 4096 + y) }, R.cols);
    });
  }
  // doors that do not open, painted on the walls downstairs (most of all, down the corridors)
  for (const R of U.rects) {
    if (R.kind[0] !== 'hall' && r() > 0.2) continue;
    for (let tries = R.kind[0] === 'hall' ? 3 : 1; tries > 0; tries--) {
      const side = r.int(0, 3), alongX = side >= 2, n = alongX ? R.x1 - R.x0 : R.y1 - R.y0;
      if (n < 4) continue;
      let t = r.int(1, n - 3);
      const at0 = alongX ? R.x0 : R.y0;
      if ((alongX ? U.o0 + at0 + t : at0 + t) & 1) t++;   // a leaf starts on an even cell
      if (t + 2 > n - 1) continue;
      const cells = [0, 1].map((q) => (side === 0 ? [R.x0, R.y0 + t + q] : side === 1 ? [R.x1 - 1, R.y0 + t + q] : side === 2 ? [R.x0 + t + q, R.y0] : [R.x0 + t + q, R.y1 - 1]));
      const wallOf = ([x, y]) => (side === 0 ? [x - 1, y] : side === 1 ? [x + 1, y] : side === 2 ? [x, y - 1] : [x, y + 1]);
      if (!cells.every((c) => { const k = kOf(U, c[0], c[1]); return Math.abs(U.lo[0][k] - FL) < 1e-3 && U.dd[k] === 0 && !openAt(U, 0, ...wallOf(c)) && (U.flag[kOf(U, ...wallOf(c))] & 1) === 0; })) continue;
      for (const [x, y] of cells) U.dd[kOf(U, x, y)] |= [1, 2, 4, 8][side];
    }
  }
  // over each way in, a light under the cornice
  for (const d of U.entries) U.lights.push({ x: d, y: RH, wa: 2, wd: 1, s: 0, o: { E: 0.6, col: 0, dead: r() < 0.4, flick: r() < 0.15 } });
}

// kind 0: the line x = (4I + 1) B, running along z from z = (4J + 1) B; kind 1: the line
// z = (4J + 1) B, running along x from x = (4I + 1) B
export function rangePlan(world, kind, I, J) {
  return cached(world, 'r' + kind + ':' + I + ',' + J, () => {
    const r = makeRng(hash(world.seed, I, J, 431 + kind));
    // how each block's length is crossed (one at least on foot downstairs, both ways; most of them)
    const segs = [0, 1, 2, 3].map(() => { const x = r(); return { t: x < 0.55 ? 'ground' : x < 0.8 ? 'upper' : 'climb', from: r.int(0, 1) }; });
    if (!segs.some((g) => g.t === 'ground')) segs[r.int(0, 3)].t = 'ground';
    // each face keeps one window rhythm along its whole length
    const S = [0, 1].map(() => { const P = r.pick([4, 5, 5, 6, 6, 7]); return { P, ww: Math.min(P - 2, r.pick([2, 2, 3])), ph: r.int(0, P - 1) }; });
    const units = [[], []], ports = [];
    for (let b = 0; b < 4; b++) {
      const o0 = Math.max(RH, b * B), o1 = Math.min(L4 - RH, b * B + B), g = segs[b];
      const atEnd = r() < 0.5, core = r() < 0.5;
      const opts = [0, 1].map((s) => {
        const stair = g.t === 'upper' || (g.t === 'climb' ? s === g.from : r() < 0.45);
        const loggias = g.t === 'climb' && s !== g.from ? r.int(1, 2) : stair && r() < 0.8 ? r.int(1, 2) : 0;   // (a second way down)
        return { stair, atEnd, core, loggias, face: loggias > 0 || r() < 0.3 };
      });
      // lay out both faces, then find where the door through the middle can go (both sides must
      // have two cells of one room against it); if nowhere, lay them out again
      const sDoor = g.t === 'ground' ? 0 : 1;
      let U0, U1, x = -1;
      for (let tries = 0; tries < 12 && x < 0; tries++) {
        U0 = newUnit(o0, o1); U1 = newUnit(o0, o1);
        layout(r, U0, opts[0]); layout(r, U1, opts[1]);
        x = throughAt(r, U0.W, (k) => roomAt(U0, k, 1) >= 0 && roomAt(U1, k, 1) >= 0);
      }
      // where it can be crossed both ways, often a second door through, well along from the first
      const xs = [x];
      if (g.t !== 'climb' && r() < 0.7) { const x2 = throughAt(r, U0.W, (k) => Math.abs(k - x) >= 8 && roomAt(U0, k, 1) >= 0 && roomAt(U1, k, 1) >= 0); if (x2 >= 0) xs.push(x2); }
      for (const [s, U] of [[0, U0], [1, U1]]) {
        U.opts = opts[s];
        for (const R of U.rects) for (const t of [0, 1]) finishRoom(r, R, t);
        for (const R of U.rects) for (const t of [0, 1]) for (let y = R.y0; y < R.y1; y++) for (let xx = R.x0; xx < R.x1; xx++) setCell(U, t, xx, y, t ? UF : FL, t ? UC : C1, R.m[t]);
        if (U.stair) stairwell(U);
        for (const d of xs) {
          for (const q of [d, d + 1]) setCell(U, sDoor, q, 0, sDoor ? UF : FL, (sDoor ? UF : FL) + DOOR, U.rects[roomAt(U, q, 1)].m[sDoor]);
          U.cross.push({ x: d, s: sDoor });
        }
        units[s].push(U);
      }
      ports.push({ kind: g.t, pos: o0 + x - b * B, w: 2, up: g.t !== 'ground', from: g.t === 'climb' ? g.from : -1, y: g.t === 'ground' ? 0 : UF });
    }
    // mostly a door between neighbours on one face too (upstairs, never into or out of a climb:
    // the way over it stays one way)
    for (const s of [0, 1]) for (let b = 0; b < 3; b++) {
      const A = units[s][b], N = units[s][b + 1];
      for (const t of [0, 1]) {
        if (t && (segs[b].t === 'climb' || segs[b + 1].t === 'climb')) continue;
        if (r() > (t ? 0.55 : 0.8)) continue;
        const y = throughAt(r, RH, (k) => roomAt(A, A.W - 2, k) >= 0 && roomAt(N, 1, k) >= 0);
        if (y < 0) continue;
        for (const q of [y, y + 1]) {
          setCell(A, t, A.W - 1, q, t ? UF : FL, (t ? UF : FL) + DOOR, A.rects[roomAt(A, A.W - 2, q)].m[t]);
          setCell(N, t, 0, q, t ? UF : FL, (t ? UF : FL) + DOOR, N.rects[roomAt(N, 1, q)].m[t]);
        }
      }
    }
    for (const s of [0, 1]) for (const U of units[s]) fitOut(r, U, S[s], U.opts);
    return {
      kind, I, J, A0: (4 * (kind ? I : J) + 1) * B, ports, units, segs,
    };
  });
}

// what the people of a courtyard face: one finish for every facade round it, one trim
function courtStyle(world, I, J) {
  return cached(world, 'g' + I + ',' + J, () => {
    const r = makeRng(hash(world.seed, I, J, 451));
    return { finish: r.weighted([[BRICK, 40], [PEBBLE, 35], [RENDER, 25]]), trim: r.pick([SOFFIT, SOFFIT, ROOF]) };
  });
}

// LEVELS[4] `portal`: an edge on a line is crossed through its range (the plan's door through the
// middle of that block's length, downstairs or up: `up`, `from` the face whose stair leads to it,
// -1 both), any other block edge is open street (somewhere along it that is street: not the range
// or the pavement in front of one)
export function estatePortal(world, bi, bj, side, r) {
  const b = side === 0 ? bi : bj, a = side === 0 ? bj : bi;   // the edge is at b, and runs through block a
  if (onLine(b)) {
    const pl = side === 0 ? rangePlan(world, 0, (bi - 1) / 4, court(bj)) : rangePlan(world, 1, court(bi), (bj - 1) / 4);
    return { ...pl.ports[md4(a - 1)] };
  }
  const lo = onLine(a) ? RH + FRONT + 1 : 8, hi = onLine(a + 1) ? B - RH - FRONT - 1 : B - 8;
  const w = Math.min(r.int(4, 8), hi - lo - 2);
  return { kind: 'open', pos: r.int(lo, hi - w), w };
}

// Draw this zone's halves of the ranges on its sides, the pavements in front of the facades and the
// car parks in front of those (all of it is keep, so it is drawn after the keep reset)
function ranges(c, r, g) {
  const { W, D, base, zd, world } = c, top = base + c.H;
  const { F, C, F2, C2, fm, wm, cm, fm2, wm2, cm2, dd } = c;
  const Ix = court(zd.bx), Jz = court(zd.bz), style = courtStyle(world, Ix, Jz), fin = style.finish;
  const fl = base + FL;
  // per side of the zone: the plan of the range on it, which face of it is ours, and the dd bits
  // for a wall towards increasing / decreasing depth, and increasing / decreasing o
  const sides = [
    g[0] && { pl: rangePlan(world, 0, (zd.bx - 1) / 4, Jz), sd: 1, inc: 2, dec: 1, opos: 8, oneg: 4 },
    g[1] && { pl: rangePlan(world, 0, (zd.bx + zd.bw - 1) / 4, Jz), sd: 0, inc: 1, dec: 2, opos: 8, oneg: 4 },
    g[2] && { pl: rangePlan(world, 1, Ix, (zd.bz - 1) / 4), sd: 1, inc: 8, dec: 4, opos: 2, oneg: 1 },
    g[3] && { pl: rangePlan(world, 1, Ix, (zd.bz + zd.bh - 1) / 4), sd: 0, inc: 4, dec: 8, opos: 2, oneg: 1 },
  ];
  const offZ = (z) => c.gz0 + z - (4 * Jz + 1) * B, offX = (x) => c.gx0 + x - (4 * Ix + 1) * B;
  const unitOf = (sp, o) => { const U = sp.pl.units[sp.sd][Math.min(3, Math.max(0, Math.floor(o / B)))]; return U && o >= U.o0 && o < U.o1 ? U : null; };
  let i = 0;
  const put = (f, cc, f2 = SOLID, c2 = SOLID) => { F[i] = f; C[i] = cc; F2[i] = f2; C2[i] = c2; };
  const mat = (a, b, d, a2 = a, b2 = b, d2 = d) => { fm[i] = a; wm[i] = b; cm[i] = d; fm2[i] = a2; wm2[i] = b2; cm2[i] = d2; };
  // one cell of a range, `e` cells in from the line on our face, `o` along it
  const cell = (sp, o, e) => {
    dd[i] = 0;
    const U = unitOf(sp, o);
    if (!U) { put(SOLID, SOLID); return; }
    const k = (o - U.o0) + e * U.W, lo0 = U.lo[0][k], lo1 = U.lo[1][k], f = U.flag[k];
    const ms = [0, 1].map((s) => [U.fm[s][k], f & 1 || (s && f & 2) ? fin : U.wm[s][k], f & 1 && !(s && f & 2) ? fin : U.cm[s][k]]);
    if (lo0 < SOLID && lo1 < SOLID) { put(base + lo0, base + U.hi[0][k], base + lo1, base + U.hi[1][k]); mat(...ms[0], ...ms[1]); }
    else if (lo0 < SOLID) { put(base + lo0, base + U.hi[0][k]); mat(...ms[0]); }
    else if (lo1 < SOLID) { put(base + lo1, base + U.hi[1][k]); mat(...ms[1]); }
    else put(SOLID, SOLID);
    const b = U.dd[k];
    if (b) dd[i] = (b & 1 ? sp.oneg : 0) | (b & 2 ? sp.opos : 0) | (b & 4 ? sp.dec : 0) | (b & 8 ? sp.inc : 0);
  };
  // a cell in front of a facade (`e` = RH or RH + 1 from the line: the pavement; the cornice
  // overhangs the first)
  const front = (sp, o, e) => {
    dd[i] = 0;
    if (e >= RH + FRONT) return;
    if (e === RH) { put(fl, base + CORN, base + CORN2, top); mat(PAVE, fin, SOFFIT, ROOF, LAYER.SKY, LAYER.SKY); }
    else { put(fl, top); mat(PAVE, style.trim, LAYER.SKY); }
    const U = unitOf(sp, o);
    if (e === RH && U && U.fake[o - U.o0]) dd[i] |= sp.dec;
  };
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const dW = g[0] ? x : 99, dE = g[1] ? W - 1 - x : 99, dN = g[2] ? z : 99, dS = g[3] ? D - 1 - z : 99;
    const ex = Math.min(dW, dE), ez = Math.min(dN, dS);
    i = x + z * W;
    if (ex >= RH + FRONT && ez >= RH + FRONT) { if (ex < 99 || ez < 99) wm[i] = PAVE; continue; }   // (the car park and the road: kerbs and posts are concrete)
    const sx = sides[dW <= dE ? 0 : 1], sz = sides[dN <= dS ? 2 : 3];
    if (ex < RH && ez < RH) { dd[i] = 0; put(SOLID, SOLID); continue; }   // where two ranges cross: solid all through
    if (ex < RH) { cell(sx, offZ(z), ex); continue; }
    if (ez < RH) { cell(sz, offX(x), ez); continue; }
    if (ex < RH + FRONT && (ex <= ez || ez >= RH + FRONT)) front(sx, offZ(z), ex);
    else front(sz, offX(x), ez);
  }
  // the car park in front of a range: empty bays (lines every 2.5 m), bollards along the kerb and
  // lit ones (a glass top, sodium) along the road; none of it across a way in or a street that
  // meets the range
  sides.forEach((sp, s) => {
    if (!sp) return;
    const alongZ = s < 2, len = alongZ ? D : W;
    const at = (a, e) => { const x = s === 0 ? e : s === 1 ? W - 1 - e : a, z = s === 2 ? e : s === 3 ? D - 1 - e : a; return [x, z]; };
    const other = (x, z) => (alongZ ? (g[2] ? z : g[3] ? D - 1 - z : 99) : (g[0] ? x : g[1] ? W - 1 - x : 99));   // (not in another range's car park)
    const entryNear = (o, d) => { const U = unitOf(sp, o); return !!U && U.entries.some((q) => Math.abs(U.o0 + q - o) <= d); };
    for (let a = ROAD + 2; a < len - ROAD - 2; a++) {
      const o = alongZ ? offZ(a) : offX(a);
      if (o % 5 === 0 && !entryNear(o, 3)) for (let e = RH + FRONT + 1; e < BAND - 1; e++) {
        const [x, z] = at(a, e);
        if (other(x, z) >= BAND) fm[x + z * W] = alongZ ? LINE_H : LINE_V;
      }
      if (o % 8 === 4 && !entryNear(o, 3)) {   // a bollard
        const [x, z] = at(a, RH + FRONT);
        if (other(x, z) >= BAND) { c.single(x, z, base + 0.9, top); fm[x + z * W] = SOFFIT; }
      }
      if (o % 12 === 6 && a > ROAD + 4 && a < len - ROAD - 5) {   // a lit bollard, now and then out
        const [x, z] = at(a, BAND - 3);
        if (other(x, z) >= BAND) {
          c.single(x, z, base + 1.0, top); fm[x + z * W] = SOFFIT;
          c.light(x, z, 1, 1, { floor: true, col: 2, E: 1.6, well: 0, dead: r() < 0.22, flick: r() < 0.1, emi: 4 });
        }
      }
    }
  });
  // fixtures: lights in the plan on our faces
  sides.forEach((sp, s) => {
    if (!sp) return;
    const along = (s < 2 ? c.gz0 : c.gx0) - sp.pl.A0, len = s < 2 ? D : W;
    for (const U of sp.pl.units[sp.sd]) {
      const toZone = ([u, v]) => {
        const a = u + U.o0 - along;
        return [s === 0 ? v : s === 1 ? W - 1 - v : a, s === 2 ? v : s === 3 ? D - 1 - v : a];
      };
      for (const p of U.props) {
        const a = toZone(p.a), b = toZone(p.b);
        if (!c.inb(...a) || !c.inb(...b)) continue;
        const [u, v] = p.front, e = s & 1 ? -v : v;
        piece(c, p.name, a, b, s < 2 ? [e, u] : [u, e], base + p.base, p.h, p.floor);
      }
    }
    for (const U of sp.pl.units[sp.sd]) for (const l of U.lights) {
      const a = U.o0 + l.x - along, e0 = l.y;
      if (a < 1 || a + l.wa > len) continue;
      const x0 = s === 0 ? e0 : s === 1 ? W - e0 - l.wd : a, z0 = s === 2 ? e0 : s === 3 ? D - e0 - l.wd : a;
      const w = s < 2 ? l.wd : l.wa, d = s < 2 ? l.wa : l.wd;
      c.light(x0, z0, w, d, { well: 0, up: l.s === 1, ...l.o });
    }
  });
}

// Road markings and street lights on every zone, and the ranges on its sides; runs after the
// roads are final.
export function streets(c, r) {
  const { W, D } = c;
  const g = groupSides(c.zd);
  const dash = (v) => (((v % 12) + 12) % 12) < 6;
  const NEAR = RH + FRONT + 1;   // how far the street stops short of a line
  // the dashed centre line of a street between two zones, from junction to junction (or from the
  // pavement in front of a range)
  const z0 = g[2] ? NEAR : 8, z1 = D - (g[3] ? NEAR : 8), x0 = g[0] ? NEAR : 8, x1 = W - (g[1] ? NEAR : 8);
  for (let z = z0; z < z1; z++) if (dash(c.gz0 + z)) {
    if (!g[0]) c.fm[c.i(0, z)] = LINE_V;
    if (!g[1]) c.fm[c.i(W - 1, z)] = LINE_V;
  }
  for (let x = x0; x < x1; x++) if (dash(c.gx0 + x)) {
    if (!g[2]) c.fm[c.i(x, 0)] = LINE_H;
    if (!g[3]) c.fm[c.i(x, D - 1)] = LINE_H;
  }
  ranges(c, r, g);
  // the street lights are panels in the sky: one over each street between zones on the two
  // edges this zone owns (the car parks have lamp posts)
  const lamp = () => ({ col: 2, E: 1.5, well: 0, dead: r() < 0.22, flick: r() < 0.12, size: [2, 2] });
  const at = (lo, hi) => r.int(Math.min(lo, hi), Math.max(lo, hi));
  for (let j = 0; j < c.zd.bh; j++) {
    const a0 = j * B + (g[2] && j === 0 ? NEAR + 3 : 14), a1 = j * B + B - (g[3] && j === c.zd.bh - 1 ? NEAR + 3 : 14);
    if (!g[0]) c.panel(3, at(a0, a1), lamp());
  }
  for (let k = 0; k < c.zd.bw; k++) {
    const a0 = k * B + (g[0] && k === 0 ? NEAR + 3 : 14), a1 = k * B + B - (g[1] && k === c.zd.bw - 1 ? NEAR + 3 : 14);
    if (!g[2]) c.panel(at(a0, a1), 3, lamp());
  }
}

// a block the range has: nothing of its own (streets() draws all of it)
ESTATE.range = { H: () => SKY_H, gen() {} };

// kerb, pavement and lawn over everything that is not road
function yard(c) {
  const { W, D, base } = c, f = frame(c);
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const i = x + z * W;
    if (c.keep[i]) continue;
    c.F[i] = base + STEP;
    c.fm[i] = x < f.x0 || z < f.z0 || x >= f.x1 || z >= f.z1 ? PAVE : GRASS;
  }
}

const STREET = { roof: ROOF, sky: LAYER.SKY, plaster: LAYER.PLASTER, soffit: SOFFIT, siding: CLAP, floor: CARPET, path: PAVE };
// A building shell in a (u, v) frame mapped to cells by P: outer walls, rooms under a roof slab,
// eaves one cell out, in materials m. Returns helpers to cut openings and add inner walls.
function shell(c, P, o, m = STREET) {
  const { hu0, hv0, hw, hd, fl, roof, siding, floor, ceil = 2.5 } = o;
  const top = c.base + c.H, eave = fl + ceil + 0.3;
  const rh = (u, v) => {
    const dv = Math.min(v - hv0 + 1, hv0 + hd - v), du = Math.min(u - hu0 + 1, hu0 + hw - u);
    const d = roof === 'gu' ? dv : roof === 'gv' ? du : roof === 'hip' ? Math.min(du, dv) : 0;
    return Math.min(top - 0.4, eave + Math.max(0, d) * 0.3);
  };
  const wallCell = (u, v) => { const [x, z] = P(u, v), i = c.i(x, z); c.single(x, z, rh(u, v), top); c.fm[i] = m.roof; c.wm[i] = siding; c.cm[i] = m.sky; };
  const room = (u, v, f0, c0) => {
    const [x, z] = P(u, v), i = c.i(x, z);
    c.F[i] = f0; c.C[i] = c0; c.F2[i] = rh(u, v); c.C2[i] = top;
    c.fm[i] = f0 > fl + 0.01 ? m.plaster : floor; c.wm[i] = m.plaster; c.cm[i] = m.soffit;
    c.fm2[i] = m.roof; c.wm2[i] = siding; c.cm2[i] = m.sky; c.dd[i] = 0;
  };
  for (let v = hv0 - 1; v <= hv0 + hd; v++) for (let u = hu0 - 1; u <= hu0 + hw; u++) {
    const out = u < hu0 || u >= hu0 + hw || v < hv0 || v >= hv0 + hd;
    if (out) {
      const [x, z] = P(u, v), i = c.i(x, z), R = rh(u, v);
      if (c.F[i] > R - 2.3) continue;                       // something taller already stands here
      c.deck(x, z, R, top, R - 0.2);
      c.fm2[i] = m.roof; c.cm[i] = m.soffit; c.wm[i] = siding; c.wm2[i] = siding; c.cm2[i] = m.sky;
    } else if (u === hu0 || u === hu0 + hw - 1 || v === hv0 || v === hv0 + hd - 1) wallCell(u, v);
    else room(u, v, fl, fl + ceil);
  }
  // a 2x2 ceiling light given the (u, v) of one corner
  const lamp = (u, v, opt) => { const [a, b] = P(u, v), [d, e] = P(u + 1, v + 1); c.light(Math.min(a, d), Math.min(b, e), 2, 2, { well: 0, ...opt }); };
  // a two-cell light along u (fits under an eave)
  const strip = (u, v, opt) => { const [a, b] = P(u, v), [d, e] = P(u + 1, v); c.light(Math.min(a, d), Math.min(b, e), Math.abs(a - d) + 1, Math.abs(b - e) + 1, { well: 0, ...opt }); };
  return { rh, wallCell, room, lamp, strip, eave };
}

// a solid lock-up with a flat roof and a door that is only painted on
function lockup(c, P, u0, v0, w, d, h, siding, back = false) {
  const top = c.base + c.H, dv = back ? v0 + d : v0 - 1;   // the row of ground in front of the door
  for (let v = v0 - 1; v <= v0 + d; v++) for (let u = u0 - 1; u <= u0 + w; u++) {
    const [x, z] = P(u, v), i = c.i(x, z);
    if (u < u0 || u >= u0 + w || v < v0 || v >= v0 + d) { if (c.F[i] < h - 1) c.wm[i] = v === dv && u > u0 && u < u0 + w - 1 ? GARAGE : siding; continue; }
    c.single(x, z, h, top); c.fm[i] = ROOF; c.wm[i] = siding; c.cm[i] = LAYER.SKY;
  }
}

// One plot: hedges, and (unless the plot is too small) a house. `rd` draws the design, `r` the
// state — in a uniform street every house shares rd's seed, so they are all the same house.
// opt.wake: the house you wake up in (its front door open, nobody home, one lamp left on in the
// room furthest from the door, where you are): returns where that is.
function house(c, r, rd, lot, face, hedged, opt = {}) {
  const { base } = c, top = base + c.H, lawn = base + STEP;
  const LW = face < 2 ? lot.z1 - lot.z0 : lot.x1 - lot.x0, LD = face < 2 ? lot.x1 - lot.x0 : lot.z1 - lot.z0;
  const P = (u, v) => (face === 2 ? [lot.x0 + u, lot.z0 + v] : face === 3 ? [lot.x0 + u, lot.z1 - 1 - v] : face === 0 ? [lot.x0 + v, lot.z0 + u] : [lot.x1 - 1 - v, lot.z0 + u]);
  const I = (u, v) => { const [x, z] = P(u, v); return c.i(x, z); };
  const off = face < 2 ? c.gz0 + lot.z0 : c.gx0 + lot.x0;   // global coordinate of u = 0 along the wall
  const hh = rd.pick([1.2, 1.2, 1.8]);
  const hedge = (u, v) => { const [x, z] = P(u, v), i = c.i(x, z); c.single(x, z, lawn + hh, top); c.fm[i] = HEDGE; c.wm[i] = HEDGE; };

  const sb = rd.int(3, 6);
  const hw = Math.min(LW - 6, rd.int(11, 19)), hd = Math.min(LD - sb - 4, rd.int(9, 15));
  for (let u = 0; u < LW; u++) hedge(u, LD - 1);
  if (hedged) for (let v = sb + 2; v < LD - 1; v++) hedge(0, v);
  if (hw < 9 || hd < 8) return;   // an empty plot
  let hu0 = 3 + rd.int(0, LW - 6 - hw);
  const hv0 = sb;
  const fl = lawn + rd.pick([0, STEP]);
  const roof = rd.pick(['gu', 'gu', 'gv', 'hip', 'flat']);
  const siding = rd.pick([CLAP, CLAP, CLAP2, BRICK]), floor = rd.pick([CARPET, CARPET, WOOD]);
  // a lock-up garage on one side, if the plot is wide enough
  let gar = 0;
  if (rd() < 0.4 && LW - hw >= 14) {
    gar = rd() < 0.5 ? -1 : 1;
    if (gar < 0) hu0 = Math.max(hu0, 9); else hu0 = Math.min(hu0, LW - hw - 9);
  }
  const S = shell(c, P, { hu0, hv0, hw, hd, fl, roof, siding, floor });
  const bit = face === 2 ? 8 : face === 3 ? 4 : face === 0 ? 2 : 1;   // fake-door flag: the wall lies towards +v

  // inner walls: one across the width, then one across the depth of the bigger side
  const rooms = [];
  const split = hw >= 13 ? hu0 + rd.int(5, hw - 6) : -1;
  let cross = -1, crossSide = 0;
  if (split > 0) {
    for (let v = hv0 + 1; v < hv0 + hd - 1; v++) S.wallCell(split, v);
    crossSide = split - hu0 > hu0 + hw - 1 - split ? -1 : 1;
    const a0 = crossSide < 0 ? hu0 + 1 : split + 1, a1 = crossSide < 0 ? split : hu0 + hw - 1;
    if (hd >= 12) {
      cross = hv0 + rd.int(4, hd - 5);
      for (let u = a0; u < a1; u++) S.wallCell(u, cross);
      const dq = a0 + rd.int(1, Math.max(1, a1 - a0 - 3));
      S.room(dq, cross, fl, fl + 2.1); S.room(dq + 1, cross, fl, fl + 2.1);
      rooms.push([a0, hv0 + 1, a1, cross], [a0, cross + 1, a1, hv0 + hd - 1]);
    } else rooms.push([a0, hv0 + 1, a1, hv0 + hd - 1]);
    rooms.push(crossSide < 0 ? [split + 1, hv0 + 1, hu0 + hw - 1, hv0 + hd - 1] : [hu0 + 1, hv0 + 1, split, hv0 + hd - 1]);
    // the door between the two sides, clear of the cross wall
    let dv = hv0 + rd.int(2, hd - 4);
    if (cross > 0 && (dv === cross || dv + 1 === cross)) dv = cross + 1 < hv0 + hd - 3 ? cross + 1 : cross - 2;
    S.room(split, dv, fl, fl + 2.1); S.room(split, dv + 1, fl, fl + 2.1);
  } else rooms.push([hu0 + 1, hv0 + 1, hu0 + hw - 1, hv0 + hd - 1]);

  // front door (a door leaf is 1 m of wall starting on an even cell)
  const cand = [];
  for (let u = hu0 + 2; u <= hu0 + hw - 4; u++) if (!((off + u) & 1) && u !== split && u + 1 !== split) cand.push(u);
  const du = rd.pick(cand);
  const enter = opt.wake || r() < 0.55, lived = !opt.wake && r() < 0.17;
  for (let k = 0; k < 2; k++) {
    if (enter) S.room(du + k, hv0, fl, fl + 2.1); else c.dd[I(du + k, hv0 - 1)] |= bit;
    const i = I(du + k, hv0 - 1);
    c.F[i] = fl; c.fm[i] = PAVE;                              // the doorstep
    for (let v = 0; v < hv0 - 1; v++) c.fm[I(du + k, v)] = PAVE;   // and the path to it
  }
  S.strip(du, hv0 - 1, { E: 0.45, dead: !(lived || r() < 0.12), col: 0 });   // a porch light (only fits under a level eave)
  // back door
  let bu = -1;
  if (enter && r() < 0.6) {
    const list = [];
    for (let u = hu0 + 2; u <= hu0 + hw - 4; u++) if (u !== split && u + 1 !== split) list.push(u);
    bu = r.pick(list);
    for (let k = 0; k < 2; k++) { S.room(bu + k, hv0 + hd - 1, fl, fl + 2.1); const i = I(bu + k, hv0 + hd); c.F[i] = fl; c.fm[i] = PAVE; }
  }
  // windows
  const win = (u, v) => S.room(u, v, fl + 0.9, fl + 2.1);
  const row = (from, to, fixed, alongU, skip) => {
    for (let a = from; a + 2 <= to;) {
      const wl = rd.int(2, 3);
      let ok = rd() < 0.7 && a + wl <= to;
      for (let k = -1; k <= wl && ok; k++) if (skip(a + k)) ok = false;
      if (!ok) { a++; continue; }
      for (let k = 0; k < wl; k++) alongU ? win(a + k, fixed) : win(fixed, a + k);
      a += wl + 2;
    }
  };
  row(hu0 + 2, hu0 + hw - 2, hv0, true, (u) => u === split || u === du || u === du + 1);
  row(hu0 + 2, hu0 + hw - 2, hv0 + hd - 1, true, (u) => u === split || u === bu || u === bu + 1);
  if (gar >= 0) row(hv0 + 2, hv0 + hd - 2, hu0, false, (v) => crossSide < 0 && v === cross);
  if (gar <= 0) row(hv0 + 2, hv0 + hd - 2, hu0 + hw - 1, false, (v) => crossSide > 0 && v === cross);
  // furniture: the biggest room is where they sat, the next the kitchen, the rest bedrooms (clear
  // of the lamp in the middle of each)
  const byArea = rooms.map((q, k) => k).sort((a, b) => (rooms[b][2] - rooms[b][0]) * (rooms[b][3] - rooms[b][1]) - (rooms[a][2] - rooms[a][0]) * (rooms[a][3] - rooms[a][1]));
  byArea.forEach((k, n) => {
    const [a0, b0, a1, b1] = rooms[k], cu = (a0 + a1 - 1) >> 1, cv = (b0 + b1 - 1) >> 1;
    furnish(r, { x0: a0, y0: b0, x1: a1, y1: b1 }, FURNISH[n === 0 ? 'living' : n === 1 && rooms.length > 2 ? 'kitchen' : 'bed'], {
      wall: (u, v, h) => c.F[I(u, v)] > fl + (h < 0.8 ? h + 0.1 : 2.2),
      no: (u, v) => u >= cu && u <= cu + 1 && v >= cv && v <= cv + 1,
      put: (u, v, h, top) => { const i = I(u, v); c.F[i] = fl + h; c.fm[i] = top; },
      piece: (name, a, b, [u, v], h) => {
        const e = face & 1 ? -v : v;
        piece(c, name, P(...a), P(...b), face < 2 ? [e, u] : [u, e], fl, h, floor);
      },
    });
  });
  // waking here: the place in the house furthest from the front door (on foot, through its
  // doorways), with room around it, looking the way out
  let spawn = null, wakeRoom = -1;
  if (opt.wake) {
    const at = (u, v) => (u - hu0) + (v - hv0) * hw;
    const open = (u, v, h) => { if (u < hu0 || v < hv0 || u >= hu0 + hw || v >= hv0 + hd) return false; const i = I(u, v); return Math.abs(c.F[i] - fl) < 0.01 && c.C[i] - c.F[i] >= h; };
    const dist = new Int16Array(hw * hd).fill(-1), from = new Int32Array(hw * hd).fill(-1), q = [];
    for (const u of [du, du + 1]) { dist[at(u, hv0)] = 0; q.push([u, hv0]); }
    for (let h = 0; h < q.length; h++) {
      const [u, v] = q[h];
      for (const [a, b] of [[u + 1, v], [u - 1, v], [u, v + 1], [u, v - 1]]) {
        if (!open(a, b, 2.0) || dist[at(a, b)] >= 0) continue;
        dist[at(a, b)] = dist[at(u, v)] + 1; from[at(a, b)] = at(u, v); q.push([a, b]);
      }
    }
    let best = -1;
    for (const [u, v] of q) {
      let room = true;
      for (let b = -1; b <= 1 && room; b++) for (let a = -1; a <= 1; a++) if (!open(u + a, v + b, 2.4)) { room = false; break; }
      if (room && (best < 0 || dist[at(u, v)] > dist[best])) best = at(u, v);
    }
    if (best >= 0) {
      let t = best;
      for (let k = 0; k < 6 && from[t] >= 0; k++) t = from[t];
      const [x, z] = P(hu0 + (best % hw), hv0 + ((best / hw) | 0)), [tx, tz] = P(hu0 + (t % hw), hv0 + ((t / hw) | 0));
      spawn = { x, z, tx, tz };
      const bu = hu0 + (best % hw), bv = hv0 + ((best / hw) | 0);
      wakeRoom = rooms.findIndex(([a0, b0, a1, b1]) => bu >= a0 && bu < a1 && bv >= b0 && bv < b1);
    }
  }
  // lights: almost nobody is home
  const tv = lived && r() < 0.4 ? r.int(0, rooms.length - 1) : -1;
  rooms.forEach(([a0, b0, a1, b1], k) => {
    const on = lived && r() < 0.7;
    S.lamp((a0 + a1 - 1) >> 1, (b0 + b1 - 1) >> 1, k === wakeRoom ? { E: 0.35, stay: true, flick: false, col: 0 } : k === tv ? { E: 0.5, stay: true, flick: true, col: 1 } : { E: 0.7, dead: !on, flick: false, col: 0 });
  });
  if (gar) {
    const g0 = gar < 0 ? hu0 - 7 : hu0 + hw, gd = Math.min(11, hd);
    lockup(c, P, g0, hv0, 7, gd, fl + 2.6, siding);
    for (let v = 0; v < hv0; v++) for (let u = g0 + 1; u < g0 + 6; u++) c.fm[I(u, v)] = PAVE;   // the drive
  }
  return { fl, spawn };
}

// cut a strip of plots along a street and build on each
function terrace(c, r, x0, z0, x1, z1, face, seedT) {
  const alongX = face >= 2, L = alongX ? x1 - x0 : z1 - z0;
  const n = Math.max(1, Math.round(L / r.int(15, 22)));
  for (let k = 0; k < n; k++) {
    const a = Math.floor((k * L) / n), b = Math.floor(((k + 1) * L) / n);
    const lot = alongX ? { x0: x0 + a, z0, x1: x0 + b, z1 } : { x0, z0: z0 + a, x1, z1: z0 + b };
    house(c, r, seedT ? makeRng(seedT) : r, lot, face, k > 0);
  }
}

// Street blocks of houses.
ESTATE.lots = {
  H: () => SKY_H,
  gen(c, r) {
    const { W, D } = c;
    yard(c);
    const { x0, z0, x1, z1 } = frame(c);
    const seedT = r() < 0.5 ? r.int(1, 1e9) : 0;   // half the blocks are one house, repeated
    if (W === B && D === B) {
      const face = r.int(0, 3);
      if (r() < 0.5) house(c, r, r, { x0, z0, x1, z1 }, face, false);
      else terrace(c, r, x0, z0, x1, z1, face, seedT);
    } else if (W > D) {   // back to back only where both rows have room for a house
      if (r() < 0.45 || z1 - z0 < 34) terrace(c, r, x0, z0, x1, z1, r() < 0.5 ? 2 : 3, seedT);
      else { const m = (z0 + z1) >> 1; terrace(c, r, x0, z0, x1, m, 2, seedT); terrace(c, r, x0, m, x1, z1, 3, seedT); }
    } else if (D > W) {
      if (r() < 0.45 || x1 - x0 < 34) terrace(c, r, x0, z0, x1, z1, r() < 0.5 ? 0 : 1, seedT);
      else { const m = (x0 + x1) >> 1; terrace(c, r, x0, z0, m, z1, 0, seedT); terrace(c, r, m, z0, x1, z1, 1, seedT); }
    } else {
      const dp = Math.min(26, ((z1 - z0) / 3) | 0), m = (x0 + x1) >> 1;
      terrace(c, r, x0, z0, x1, z0 + dp, 2, seedT);
      terrace(c, r, x0, z1 - dp, x1, z1, 3, seedT);
      terrace(c, r, x0, z0 + dp, m, z1 - dp, 0, seedT);
      terrace(c, r, m, z0 + dp, x1, z1 - dp, 1, seedT);
    }
  },
};

// Where you wake: a street block of houses like any other, and you are inside one of them, in the
// dark, its front door open (World.findStart reads `spawn`).
ESTATE.wake = {
  H: () => SKY_H,
  gen(c, r) {
    yard(c);
    const f = frame(c), face = r.int(0, 3), res = house(c, r, r, f, face, false, { wake: true });
    const s = res && res.spawn;
    if (s) c.spawn = { x: (c.gx0 + s.x + 0.5) * CELL, z: (c.gz0 + s.z + 0.5) * CELL, y: res.fl, yaw: Math.atan2(-(s.tx - s.x), -(s.tz - s.z)) };
  },
};

// A dead-end street into the middle of a big block, with a turning circle.
ESTATE.close = {
  H: () => SKY_H,
  gen(c, r) {
    const { W, D, base } = c;
    yard(c);
    if (W < 2 * B || D < 2 * B) return ESTATE.lots.gen(c, r);
    const f = frame(c);
    const seedT = r() < 0.6 ? r.int(1, 1e9) : 0;
    const cx = W >> 1, R = 9, cz = f.z0 + 26;
    for (let z = f.z0 - WALK; z < cz + R + WALK + 1; z++) for (let x = cx - R - WALK - 1; x <= cx + R + WALK; x++) {
      const dc = Math.hypot(x + 0.5 - cx, z + 0.5 - cz), inStub = z < cz && Math.abs(x + 0.5 - cx) < 5, i = c.i(x, z);
      if (inStub || dc < R) { c.F[i] = base; c.fm[i] = ASPHALT; }
      else if ((z < cz && Math.abs(x + 0.5 - cx) < 5 + WALK) || dc < R + WALK) c.fm[i] = PAVE;
    }
    const xa = cx - 5 - WALK, xb = cx + 5 + WALK, zs = cz + R + WALK + 1;
    terrace(c, r, f.x0, f.z0, xa, cz - R, 1, seedT);       // west of the stub, facing it
    terrace(c, r, xb, f.z0, f.x1, cz - R, 0, seedT);       // east of it
    terrace(c, r, f.x0, zs, f.x1, f.z1, 3, seedT);         // the far side keeps to its own street
    c.panel(cx, cz, { col: 2, E: 1.4, well: 0, stay: true, flick: r() < 0.3, size: [2, 2] });
  },
};

// A green: turf mounds, and a shelter with a light that may or may not work.
ESTATE.park = {
  H: () => SKY_H,
  gen(c, r) {
    const { W, D, base } = c, n = W * D, lawn = base + STEP, top = base + c.H, f = frame(c);
    yard(c);
    const cx = ((f.x0 + f.x1) >> 1) + r.int(-3, 3), cz = ((f.z0 + f.z1) >> 1) + r.int(-3, 3);
    const dk = distField(W, D, c.keep, false);
    const amp = r.int(3, 8) * STEP, fq = 1 / r.range(8, 14), sd = r.int(0, 1e6);
    const h = new Float32Array(n);
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
      const i = x + z * W, gx = c.gx0 + x, gz = c.gz0 + z;
      const v = (vnoise(sd, gx * fq, gz * fq) * 0.7 + vnoise(sd + 1, gx * fq * 2.3, gz * fq * 2.3) * 0.3 - 0.35) * 2.6 * amp;
      const flat = Math.max(Math.abs(x - cx), Math.abs(z - cz)) - 7;   // level ground around the shelter
      const lim = STEP * Math.max(0, Math.min(dk[i] - WALK - 1, flat));
      h[i] = Math.max(-lim, Math.min(lim, v));
    }
    walkable(h, W, D);
    for (let i = 0; i < n; i++) if (!c.keep[i] && c.fm[i] === GRASS) c.F[i] = lawn + Math.round(h[i] / STEP) * STEP;
    relief(c, (i) => c.fm[i] === GRASS, h.map((v) => lawn + v));
    for (let z = cz - 3; z < cz + 3; z++) for (let x = cx - 4; x < cx + 4; x++) {
      const i = c.i(x, z), post = (x === cx - 4 || x === cx + 3) && (z === cz - 3 || z === cz + 2);
      if (post) { c.single(x, z, lawn + 2.8, top); c.fm[i] = ROOF; continue; }
      c.deck(x, z, lawn + 2.8, top, lawn + 2.6);
      c.fm[i] = PAVE; c.wm[i] = CLAP; c.cm[i] = SOFFIT; c.fm2[i] = ROOF;
    }
    for (let z = cz - 4; z < cz + 4; z++) for (let x = cx - 5; x < cx + 5; x++) c.wm[c.i(x, z)] = CLAP;   // whoever sees a post sees it white
    c.light(cx - 1, cz - 1, 2, 2, { well: 0, col: 3, E: 0.8, dead: r() < 0.3, flick: r() < 0.35 });
  },
};

// A car park with nothing parked in it, and a row of lock-ups along one side.
ESTATE.carpark = {
  H: () => SKY_H,
  gen(c, r) {
    const { base } = c, f = frame(c);
    yard(c);
    const side = r.int(0, 3);   // where the lock-ups stand
    const P = (u, v) => (side === 2 ? [f.x0 + u, f.z0 + v] : side === 3 ? [f.x0 + u, f.z1 - 1 - v] : side === 0 ? [f.x0 + v, f.z0 + u] : [f.x1 - 1 - v, f.z0 + u]);
    const LW = side < 2 ? f.z1 - f.z0 : f.x1 - f.x0, LD = side < 2 ? f.x1 - f.x0 : f.z1 - f.z0;
    for (let v = 0; v < LD; v++) for (let u = 0; u < LW; u++) { const [x, z] = P(u, v), i = c.i(x, z); c.F[i] = base; c.fm[i] = ASPHALT; }
    // the way in: a dropped kerb on the side opposite the lock-ups
    for (let u = (LW >> 1) - 5; u < (LW >> 1) + 5; u++) for (let v = LD; v < LD + WALK; v++) { const [x, z] = P(u, v), i = c.i(x, z); c.F[i] = base; c.fm[i] = ASPHALT; }
    const siding = r.pick([BRICK, CLAP]);
    const n = Math.floor((LW - 2) / 6);
    for (let k = 0; k < n; k++) lockup(c, P, 1 + k * 6, 1, 6, 10, base + 2.6 + STEP, siding, true);
    // bays: lines every 3 m, two cells of paint either side of each
    const [x0, z0] = P(0, 14), [x1, z1] = P(LW - 1, LD - 3);
    const xa = Math.min(x0, x1), xb = Math.max(x0, x1), za = Math.min(z0, z1), zb = Math.max(z0, z1);
    const alongZ = side >= 2;   // bay lines run away from the lock-ups
    for (let z = za; z <= zb; z++) for (let x = xa; x <= xb; x++) {
      const g = alongZ ? c.gx0 + x : c.gz0 + z, q = alongZ ? z - za : x - xa, m = ((g % 6) + 6) % 6;
      if ((m === 0 || m === 5) && q % 22 < 10) c.fm[c.i(x, z)] = alongZ ? LINE_V : LINE_H;
    }
    const [lx, lz] = P(LW >> 1, (LD >> 1) + 4);
    c.panel(lx, lz, { col: 2, E: 1.5, well: 0, dead: r() < 0.25, flick: r() < 0.3, size: [2, 2] });
  },
};

// A hall — school gym, church hall, community centre: one large room with a stage at the end.
ESTATE.hall = {
  H: () => SKY_H,
  gen(c, r) {
    const { W, D, base } = c, lawn = base + STEP;
    yard(c);
    const face = W > D ? r.pick([2, 3]) : D > W ? r.pick([0, 1]) : r.int(0, 3);
    const { x0, z0, x1, z1 } = frame(c);
    const P = (u, v) => (face === 2 ? [x0 + u, z0 + v] : face === 3 ? [x0 + u, z1 - 1 - v] : face === 0 ? [x0 + v, z0 + u] : [x1 - 1 - v, z0 + u]);
    const LW = face < 2 ? z1 - z0 : x1 - x0, LD = face < 2 ? x1 - x0 : z1 - z0;
    const hw = Math.min(LW - 8, r.int(20, 28)), hd = Math.min(LD - 9, r.int(22, 30));
    const hu0 = (LW - hw) >> 1, hv0 = 5, fl = lawn + STEP;
    const siding = r.pick([BRICK, BRICK, CLAP]);
    const S = shell(c, P, { hu0, hv0, hw, hd, fl, roof: 'gv', siding, floor: WOOD, ceil: 4.4 });
    for (let u = 0; u < LW; u++) for (let v = 0; v < hv0 - 1; v++) { const [x, z] = P(u, v); c.fm[c.i(x, z)] = PAVE; }   // a forecourt
    // double doors, standing open
    const du = hu0 + (hw >> 1) - 2;
    for (let k = 0; k < 4; k++) { S.room(du + k, hv0, fl, fl + 2.3); const [x, z] = P(du + k, hv0 - 1), i = c.i(x, z); c.F[i] = fl; c.fm[i] = PAVE; }
    // high windows down both sides
    for (let v = hv0 + 3; v + 3 < hv0 + hd - 2; v += 6) for (let k = 0; k < 3; k++) { S.room(hu0, v + k, fl + 2.2, fl + 3.6); S.room(hu0 + hw - 1, v + k, fl + 2.2, fl + 3.6); }
    // the stage: four risers across the full width, at the far end (a shallow one in a small hall)
    const sv = hv0 + hd - 1 - Math.min(r.int(5, 8), hd >> 2);
    for (let v = sv - 3; v < hv0 + hd - 1; v++) for (let u = hu0 + 1; u < hu0 + hw - 1; u++) {
      const [x, z] = P(u, v), i = c.i(x, z);
      c.F[i] = fl + Math.min(4, v - sv + 4) * STEP; c.fm[i] = CARPET;
    }
    // lights: most of the grid is out
    for (let v = hv0 + 3; v < hv0 + hd - 3; v += 6) for (let u = hu0 + 4; u < hu0 + hw - 4; u += 6)
      S.lamp(u, v, { E: 1.0, col: 3, dead: r() < 0.72, flick: r() < 0.3 });
    for (let u = 0; u < LW; u++) { const [x, z] = P(u, LD - 1), i = c.i(x, z); c.single(x, z, lawn + 1.2, base + c.H); c.fm[i] = HEDGE; }
  },
};

// The way out: the one house where somebody left everything on. Fixed plan, so the main thread
// knows where the light is without generating anything.
export const HOME = { hu0: 3, hv0: 3, hw: 16, hd: 17, du: 10, hall: 9, len: 5 };
// the house's frame for a house facing side `dir` of block (bi, bj): its plot is the block's
const homeMap = (dir, bi, bj) => {
  const f = frameOf(groupSides({ bx: bi, bz: bj, bw: 1, bh: 1 }), B, B);
  return (u, v) => (dir === 2 ? [f.x0 + u, f.z0 + v] : dir === 3 ? [f.x0 + u, f.z1 - 1 - v] : dir === 0 ? [f.x0 + v, f.z0 + u] : [f.x1 - 1 - v, f.z0 + u]);
};
// The house with every light on, its front door open, on ground at height `lawn`: a hallway straight
// ahead, and across the back the lit room (the way out). The way out of level 3 is the same one (arch-sports.js).
export function litHouse(c, P, lawn, m = STREET) {
  const h = HOME, I = (u, v) => { const [x, z] = P(u, v); return c.i(x, z); };
  const fl = lawn + STEP;
  const S = shell(c, P, { hu0: h.hu0, hv0: h.hv0, hw: h.hw, hd: h.hd, fl, roof: 'gu', siding: m.siding, floor: m.floor }, m);
  const u1 = h.hu0 + h.hw - 1, v1 = h.hv0 + h.hd - 1;
  // a hallway straight ahead of the door, a closed room either side of it, the lit room across the back
  for (let v = h.hv0 + 1; v < h.hall; v++) { S.wallCell(h.du - 2, v); S.wallCell(h.du + 3, v); }
  for (let u = h.hu0 + 1; u < u1; u++) if (u < h.du || u > h.du + 1) S.wallCell(u, h.hall);
  for (let k = 0; k < 2; k++) {
    S.room(h.du + k, h.hv0, fl, fl + 2.1);
    S.room(h.du + k, h.hall, fl, fl + 2.1);
    const i = I(h.du + k, h.hv0 - 1);
    c.F[i] = fl; c.fm[i] = m.path;
    for (let v = 0; v < h.hv0 - 1; v++) c.fm[I(h.du + k, v)] = m.path;
  }
  // the lit room: everything in it is the colour of the light
  for (let v = h.hall + 1; v < v1; v++) for (let u = h.hu0 + 1; u < u1; u++) { const i = I(u, v); c.fm[i] = LAYER.SPECIAL; c.wm[i] = LAYER.SPECIAL; c.cm[i] = LAYER.SPECIAL; }
  const win = (u, v) => S.room(u, v, fl + 0.9, fl + 2.1);
  for (const u of [h.hu0 + 2, h.hu0 + 3, h.hu0 + 4, u1 - 4, u1 - 3, u1 - 2]) win(u, h.hv0);           // front rooms
  for (let u = h.hu0 + 3; u < u1 - 3; u += 5) { win(u, v1); win(u + 1, v1); win(u + 2, v1); }          // the back
  for (const v of [h.hall + 3, h.hall + 4, h.hall + 5]) { win(h.hu0, v); win(u1, v); }
  for (const v of [h.hv0 + 3, h.hv0 + 4]) { win(h.hu0, v); win(u1, v); }
  const warm = { E: 0.9, stay: true, flick: false, col: m.lamp ?? 0 };
  S.lamp(h.hu0 + 3, h.hv0 + 3, warm); S.lamp(u1 - 4, h.hv0 + 3, warm);
  S.lamp(h.du, h.hv0 + 3, { ...warm, E: 0.6 });
  S.strip(h.du, h.hv0 - 1, { ...warm, E: 0.6 });
  for (let u = h.hu0 + 3; u < u1 - 2; u += 5) for (const v of [h.hall + 2, h.hall + 6]) S.lamp(u, v, { E: 1.3, stay: true, flick: false, col: 3, emi: 7 });
}
// where its bright room is, in the cells `map` maps the house's (u, v) to
export function litPlan(dir, map) {
  const h = HOME;
  const [ax0, az0] = map(h.hu0 + 1, h.hall), [ax1, az1] = map(h.hu0 + h.hw - 1, h.hv0 + h.hd - 1);
  const [cx, cz] = map(h.hu0 + h.hw / 2, h.hall + 5);
  const [lx, lz] = map(0, h.hall + 1);
  return {
    cx, cz, x0: Math.min(ax0, ax1), z0: Math.min(az0, az1), x1: Math.max(ax0, ax1), z1: Math.max(az0, az1),
    ax: dir >= 2 ? 1 : 0, sg: dir === 2 || dir === 0 ? 1 : -1, line: dir >= 2 ? lz : lx, len: h.len,
  };
}
ESTATE.home = {
  H: () => SKY_H,
  plan: (dir, bi, bj) => litPlan(dir, homeMap(dir, bi, bj)),
  gen(c, r) {
    const { base } = c, lawn = base + STEP, f = frame(c);
    yard(c);
    const face = c.world.exitSpot(c.zd.bx, c.zd.bz).dir;
    const P = homeMap(face, c.zd.bx, c.zd.bz);
    const LW = face < 2 ? f.z1 - f.z0 : f.x1 - f.x0, LD = face < 2 ? f.x1 - f.x0 : f.z1 - f.z0;
    litHouse(c, P, lawn);
    for (let u = 0; u < LW; u++) { const [x, z] = P(u, LD - 1), i = c.i(x, z); c.single(x, z, lawn + 1.2, base + c.H); c.fm[i] = HEDGE; }
  },
};
