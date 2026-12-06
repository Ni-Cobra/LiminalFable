// Level 3 — the estate. A housing estate at night under a ceiling painted as sky. There are no
// walls between zones: a road runs along every zone edge and each zone is a street block. The
// estate is a grid of courtyards, 4x4 blocks each, and on every line between two courtyards stands
// a range of two-storey flats thirty metres deep (see `rangePlan`), so the only ways from one
// courtyard to the next are through those: long pends, street arches, and lobbies with a stair up
// to a floor of flats that goes nowhere else. The blocks either side of a line belong to it (the
// range, the pavement and an empty car park in front of it, the ring road); the 2x2 blocks in the
// middle of a courtyard are streets of houses. Houses are real buildings standing in the hall
// (rooms under a roof, with the hall's air above it): most are dark, many are sealed, and one,
// somewhere, has every light on. You wake in another one, in the dark.
import { hash, makeRng, vnoise } from './rng.js';
import { B, CELL, RG, STEP, SOLID, LAYER, distField, walkable } from './genlib.js';

export const ESTATE = {};

const SKY_H = 9.6;
const ASPHALT = 0, PAVE = 1, CLAP = 2, BRICK = 3, SOFFIT = 4, ROOF = 6, GRASS = 7, PEBBLE = 9, HEDGE = 12, CARPET = 13;
const LINE_V = 14, LINE_H = 16, GARAGE = 17, CLAP2 = 18, WOOD = 19, RENDER = LAYER.PLASTER;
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
const PART = 15;                             // the wall across a flat: rooms at the back, the front room before it
const LOBBY = 8, WALKW = 4, FOOT = 19;       // a lobby along the range, its walkway, where its stair starts
const LOG = 4;                               // a loggia: three cells deep behind the facade line, its back wall a fourth

// which sides of a zone (W, E, N, S) stand on a range line
export const groupSides = (zd) => [onLine(zd.bx), onLine(zd.bx + zd.bw), onLine(zd.bz), onLine(zd.bz + zd.bh)];
// keep widths per side (World._generate, `band` in LEVELS[3]): the range's blocks are all keep
export const estateBand = (world, zd) => groupSides(zd).map((g) => (g ? BAND : ROAD));
// LEVELS[3] hooks: the range's blocks are the level's own; the way out and the start are in courtyards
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

const PLANS = new WeakMap();
function memo(world) {
  let m = PLANS.get(world);
  if (!m) PLANS.set(world, (m = new Map()));
  return m;
}

// split [s0, s1) of a range side into flats of 9-13 cells with a party wall between each
function flats(r, bays, s0, s1) {
  const n = s1 - s0;
  if (n <= 0) return;
  if (n < 5) { bays.push({ a0: s0, a1: s1, t: 'solid' }); return; }
  const k = Math.max(1, Math.round((n + 1) / (r.int(9, 13) + 1)));
  let a = s0;
  for (let q = 0; q < k; q++) {
    const e = q === k - 1 ? s1 : s0 + Math.round(((q + 1) * (n + 1)) / k) - 1;
    bays.push({ a0: a, a1: e, t: 'flat' });
    a = e + 1;
  }
}
// a door leaf (two cells) somewhere in [a0 + 1, a1 - 1), starting on an even cell; -1 if none fits
function leaf(r, a0, a1) {
  if (a1 - a0 < 4) return -1;
  let d = a0 + 1 + r.int(0, a1 - a0 - 4);
  d -= d & 1;
  if (d < a0 + 1) d += 2;
  return d + 2 > a1 - 1 ? -1 : d;
}

// ------------------------------------------------------------------------------------------
// The ranges. A range stands on a line, RH cells deep either side of it, and runs from crossing to
// crossing (where two lines cross it is solid all through). `o` counts along it from the crossing
// it starts at (0..4B: the range proper is RH..4B-RH), `e` in from the line on either face (side 0
// is the -x / -z face, side 1 the +x / +z face). Across it: an upper corridor down the middle
// (e 0-1 both sides), its wall (e 2), flats either side two storeys high and thirteen metres deep
// (a wall across them at PART), the facade (e RH-1). Along it, one way through per block at street
// level: a street arch where a street of the courtyards runs on through it, a pend (a tunnel the
// depth of the range), or a lobby (a hall through it with a stair up). Pends, arches and the
// crossings cut the range from the ground to the roof into sections; the corridor upstairs only
// runs the length of a section that has a lobby, so upstairs goes nowhere but back down (or out
// over a loggia's broken parapet, down into the courtyard). Everything is a pure function of the
// line (rangePlan), so the zones on both faces draw their own halves without generating each other.
// ------------------------------------------------------------------------------------------
// kind 0: the line x = (4I + 1) B, running along z from z = (4J + 1) B; kind 1: the line
// z = (4J + 1) B, running along x from x = (4I + 1) B
export function rangePlan(world, kind, I, J) {
  const m = memo(world), key = kind + ':' + I + ',' + J;
  let pl = m.get(key);
  if (pl) return pl;
  const r = makeRng(hash(world.seed, I, J, 431 + kind));
  const lo = RH, hi = L4 - RH;
  // the ways through, one per block: an arch where a street of the courtyards meets the line
  // (it serves the blocks either side of that street), else a pend or a lobby (one lobby at least)
  const ports = new Array(4).fill(null), cuts = [];
  const x = r(), arch = x < 0.3 ? 2 : x < 0.42 ? 1 : x < 0.54 ? 3 : 0;
  if (arch) {
    const w = r.int(4, 5);
    cuts.push({ a0: arch * B - w, a1: arch * B + w, t: 'arch' });
    ports[arch - 1] = { kind: 'arch', pos: B - w, w };
    ports[arch] = { kind: 'arch', pos: 0, w };
  }
  const free = [0, 1, 2, 3].filter((b) => !ports[b]), lob = free.map(() => r() < 0.55);
  if (!lob.some(Boolean)) lob[r.int(0, free.length - 1)] = true;
  free.forEach((b, k) => {
    const s0 = Math.max(lo, b * B), s1 = Math.min(hi, b * B + B);
    if (lob[k]) {
      const a0 = r.int(s0 + 2, s1 - 2 - LOBBY), flip = r() < 0.5, w0 = flip ? a0 + LOBBY - WALKW : a0;
      cuts.push({ a0, a1: a0 + LOBBY, t: 'lobby', flip, ss: r.int(0, 1), w0 });
      ports[b] = { kind: 'lobby', pos: w0 - b * B, w: WALKW };
    } else {
      const w = r.int(4, 5), a0 = r.int(s0 + 2, s1 - 2 - w);
      cuts.push({ a0, a1: a0 + w, t: 'pend' });
      ports[b] = { kind: 'pend', pos: a0 - b * B, w };
    }
  });
  cuts.sort((a, b) => a.a0 - b.a0);
  // sections: between the cuts that go right through (and the crossings); the corridor runs the
  // length of each one with a lobby in it
  const spine = new Uint8Array(L4), hard = [{ a1: lo }, ...cuts.filter((q) => q.t !== 'lobby'), { a0: hi }];
  for (let k = 1; k < hard.length; k++) {
    const s0 = hard[k - 1].a1 + 1, s1 = hard[k].a0 - 1;
    if (cuts.some((q) => q.t === 'lobby' && q.a0 >= s0 && q.a1 <= s1)) spine.fill(1, s0, s1);
  }
  const walkway = (o) => cuts.some((q) => q.t === 'lobby' && o >= q.w0 && o < q.w0 + WALKW);   // the corridor is a deck over it
  const side = [0, 1].map((sd) => {
    const bays = [];
    let a = lo + 1;
    for (const f of cuts) { flats(r, bays, a, f.a0 - 1); bays.push({ ...f }); a = f.a1 + 1; }
    flats(r, bays, a, hi - 1);
    const at = new Int16Array(L4).fill(-1);
    bays.forEach((b, k) => { if (b.t !== 'solid') for (let q = b.a0; q < b.a1; q++) at[q] = k; });
    // the windows keep one rhythm down the whole face
    const P = r.pick([4, 5, 5, 6, 6, 7]), ww = Math.min(P - 2, r.pick([2, 2, 3])), ph = r.int(0, P - 1);
    const lights = [];
    for (const b of bays) {
      const n = b.a1 - b.a0, mid = b.a0 + (n >> 1) - 1;
      if (b.t === 'flat') {
        // upstairs: a door off the corridor (open, or a leaf painted on), if there is a corridor
        b.upDoor = spine[b.a0] ? leaf(r, b.a0, b.a1) : -1;
        b.upOpen = r() < 0.45;
        b.fm = r.pick([CARPET, CARPET, WOOD, PAVE]); b.wm = r.pick([SOFFIT, SOFFIT, RENDER]);
        // downstairs: a front door (painted, or now and then real) and windows
        b.door = n >= 5 ? leaf(r, b.a0, b.a1) : -1;
        b.enter = b.door >= 0 && r() < 0.22;
        b.fmG = r.pick([CARPET, WOOD, PAVE]);
        b.pd = Math.max(b.a0 + 1, Math.min(b.a1 - 3, b.a0 + 1 + r.int(0, n - 4)));   // the doorway through PART
        // a loggia on the front of an open flat upstairs, now and then, its parapet gone at one end:
        // the one way down from up there that is not the stair
        b.log = b.upOpen && b.upDoor >= 0 && n >= 7 && r() < 0.4;
        if (b.log) { b.ld = leaf(r, b.a0 + 1, b.a1 - 1); b.gap = r() < 0.5 ? b.a0 + 1 : b.a1 - 3; if (b.ld < 0) b.log = false; }
        if (n >= 6 && r() < 0.07) lights.push({ a: mid, e: 20, up: false, o: { E: 0.45, col: 0, dead: false, flick: false } });
        // almost nobody is home upstairs either
        const x = r();
        if (n >= 4 && x < 0.1) lights.push({ a: mid, e: 20, up: true, o: x < 0.025 ? { E: 0.4, col: 1, dead: false, flick: true } : { E: 0.5, col: 0, dead: false, flick: false } });
        else if (n >= 4 && x < 0.4) lights.push({ a: mid, e: 20, up: true, o: { dead: true } });
      } else if (b.t === 'pend') {
        for (const e of [9, 23]) lights.push({ a: mid, e, up: false, o: { E: 0.6, col: 2, dead: r() < 0.55, flick: r() < 0.2 } });
      } else if (b.t === 'arch') {
        for (const a of [b.a0 + 1, b.a1 - 3]) lights.push({ a, e: 14, up: false, o: { E: 0.7, col: 2, dead: r() < 0.5, flick: r() < 0.2 } });
      } else if (b.t === 'lobby') {
        lights.push({ a: b.w0 + 1, e: 24, up: false, o: { E: 0.7, col: 3, dead: r() < 0.3, flick: r() < 0.15 } });
        lights.push({ a: b.w0 + 1, e: 10, up: false, o: { E: 0.6, col: 3, dead: r() < 0.5, flick: r() < 0.15 } });
        if (b.ss === sd) lights.push({ a: b.flip ? b.a0 + 1 : b.a0 + 5, e: 3, up: false, o: { E: 0.6, col: 3, dead: r() < 0.3, flick: r() < 0.1 } });
      }
    }
    return { at, bays, P, ww, ph, lights };
  });
  // the corridor lights hang on side 0's half (side 1's would touch its zone's edge line)
  const lp = r.pick([12, 14, 16]), lph = r.int(0, lp - 1), dead = r.range(0.3, 0.6);
  for (let q = lo + lph; q + 1 < hi; q += lp) {
    if (!spine[q] || !spine[q + 1] || walkway(q) !== walkway(q + 1)) continue;
    side[0].lights.push({ a: q, e: 0, up: walkway(q), o: { E: 0.5, col: 3, dead: r() < dead, flick: r() < 0.12 } });
  }
  // the ends of each corridor: a fire door that does not open, on one side or the other
  const ends = [];
  for (let q = lo; q < hi; q++) if (spine[q] && (!spine[q - 1] || !spine[q + 1])) ends.push({ o: q, sd: r.int(0, 1), up: !spine[q + 1] });
  pl = {
    kind, I, J, A0: (4 * (kind ? I : J) + 1) * B, ports, side, spine, ends,
    cf: r.pick([CARPET, PAVE, PAVE]), cw: r.pick([SOFFIT, SOFFIT, RENDER]), pw: r.pick([BRICK, BRICK, SOFFIT, PEBBLE]),
    lf: r.pick([PAVE, CARPET]), lw: r.pick([RENDER, SOFFIT]),
  };
  m.set(key, pl);
  return pl;
}

// what the people of a courtyard face: one finish for every facade round it, one trim
function courtStyle(world, I, J) {
  const m = memo(world), key = 'g' + I + ',' + J;
  let st = m.get(key);
  if (st) return st;
  const r = makeRng(hash(world.seed, I, J, 451));
  st = { finish: r.weighted([[BRICK, 40], [PEBBLE, 35], [RENDER, 25]]), trim: r.pick([SOFFIT, SOFFIT, ROOF]) };
  m.set(key, st);
  return st;
}

// LEVELS[3] `portal`: an edge on a line is crossed through its range (the plan's way through for
// that block), any other block edge is open street (somewhere along it that is street: not the
// range or the pavement in front of one)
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
  const fl = base + FL, c1 = base + C1, uf = base + UF, uc = base + UC;
  // per side of the zone: the plan of the range on it, which face of it is ours, and the dd bits
  // for a wall towards increasing / decreasing depth, and increasing / decreasing o
  const sides = [
    g[0] && { pl: rangePlan(world, 0, (zd.bx - 1) / 4, Jz), sd: 1, inc: 2, dec: 1, opos: 8, oneg: 4 },
    g[1] && { pl: rangePlan(world, 0, (zd.bx + zd.bw - 1) / 4, Jz), sd: 0, inc: 1, dec: 2, opos: 8, oneg: 4 },
    g[2] && { pl: rangePlan(world, 1, Ix, (zd.bz - 1) / 4), sd: 1, inc: 8, dec: 4, opos: 2, oneg: 1 },
    g[3] && { pl: rangePlan(world, 1, Ix, (zd.bz + zd.bh - 1) / 4), sd: 0, inc: 4, dec: 8, opos: 2, oneg: 1 },
  ];
  const offZ = (z) => c.gz0 + z - (4 * Jz + 1) * B, offX = (x) => c.gx0 + x - (4 * Ix + 1) * B;
  let i = 0;
  const put = (f, cc, f2 = SOLID, c2 = SOLID) => { F[i] = f; C[i] = cc; F2[i] = f2; C2[i] = c2; };
  const mat = (a, b, d, a2 = a, b2 = b, d2 = d) => { fm[i] = a; wm[i] = b; cm[i] = d; fm2[i] = a2; wm2[i] = b2; cm2[i] = d2; };
  const solid = () => put(SOLID, SOLID);
  const corridor = (pl) => { put(uf, uc); mat(pl.cf, pl.cw, SOFFIT); };
  const winAt = (S, b, o) => o > b.a0 && o < b.a1 - 1 && ((((o - S.ph) % S.P) + S.P) % S.P) < S.ww;
  // one cell of a range, `e` cells in from the line on our face, `o` along it
  const cell = (sp, o, e) => {
    const pl = sp.pl, S = pl.side[sp.sd], k = S.at[o], b = k >= 0 ? S.bays[k] : null, sp1 = pl.spine[o];
    dd[i] = 0;
    if (!b) {   // a party wall (the corridor goes on through it)
      if (e <= 1 && sp1) {
        corridor(pl);
        for (const q of pl.ends) if (q.o === o && q.sd === sp.sd) dd[i] |= q.up ? sp.opos : sp.oneg;
      } else solid();
      return;
    }
    const t = b.t;
    if (t === 'flat') {
      const upDoor = b.upDoor >= 0 && o >= b.upDoor && o < b.upDoor + 2;
      if (e <= 1) {
        if (!sp1) { solid(); return; }
        corridor(pl);
        if (e === 1 && upDoor && !b.upOpen) dd[i] |= sp.inc;
        for (const q of pl.ends) if (q.o === o && q.sd === sp.sd) dd[i] |= q.up ? sp.opos : sp.oneg;
        return;
      }
      if (e === 2) { if (upDoor && b.upOpen) { put(uf, uf + DOOR); mat(b.fm, pl.cw, SOFFIT); } else solid(); return; }
      if (e === PART) {   // the wall between the rooms at the back and the front room, a doorway through it on both floors
        if (o >= b.pd && o < b.pd + 2) { put(fl, fl + DOOR, uf, uf + DOOR); mat(b.fmG, SOFFIT, SOFFIT, b.fm, b.wm, SOFFIT); } else solid();
        return;
      }
      const lg = b.log && o > b.a0 && o < b.a1 - 1, pier = b.log && !lg;
      if (e < RH - LOG || (e < RH - 1 && !b.log)) { put(fl, c1, uf, uc); mat(b.fmG, SOFFIT, SOFFIT, b.fm, b.wm, SOFFIT); return; }
      if (e < RH - 1) {   // the loggia: its back wall (a door in it), then its floor; its ends are solid upstairs
        if (pier || (e === RH - LOG && !(o >= b.ld && o < b.ld + 2))) put(fl, c1);
        else if (e === RH - LOG) put(fl, c1, uf, uf + DOOR);
        else put(fl, c1, uf, uc);
        mat(b.fmG, SOFFIT, SOFFIT, PAVE, fin, SOFFIT);
        return;
      }
      // the facade: a door or a window below; above it a window, or the loggia's parapet (where it
      // has not gone)
      const door = b.door >= 0 && o >= b.door && o < b.door + 2;
      const gw = door ? (b.enter ? 2 : 0) : winAt(S, b, o) && !(b.door >= 0 && o >= b.door - 1 && o <= b.door + 2) ? 1 : 0;
      const g0 = gw === 2 ? fl : fl + SILL, g1 = fl + (gw === 2 ? DOOR : HEAD);
      let u0 = SOLID, u1 = SOLID;
      if (lg) { u0 = o >= b.gap && o < b.gap + 2 ? uf : uf + 1.0; u1 = uc; }
      else if (!pier && winAt(S, b, o)) { u0 = uf + SILL; u1 = uf + HEAD; }
      if (gw) put(g0, g1, u0, u1); else if (u0 < SOLID) put(u0, u1); else solid();
      mat(SOFFIT, fin, fin, lg ? PAVE : SOFFIT, fin, lg ? SOFFIT : fin);   // a pale sill; the reveals are the facade's own
      return;
    }
    if (t === 'pend' || t === 'arch') {   // a tunnel through, from face to face
      const arch = t === 'arch';
      put(arch ? base : fl, c1); mat(arch ? ASPHALT : PAVE, pl.pw, SOFFIT);
      return;
    }
    if (t === 'lobby') {
      // a hall through the range (the walkway), and on one face, beside it behind a wall, a stair
      // going up towards the middle to the corridor (which crosses over the walkway as a deck)
      const q = b.flip ? b.a1 - 1 - o : o - b.a0, walk = q < WALKW, stairs = b.ss === sp.sd;
      mat(pl.lf, pl.lw, SOFFIT, pl.cf, pl.cw, SOFFIT);
      if (e <= 1) { if (walk) put(fl, c1, uf, uc); else corridor(pl); return; }
      if (walk) {
        put(fl, e === RH - 1 ? fl + DOOR : c1);
        // lift doors on the blank side of the walkway, that no lift will ever come to
        if (!stairs && q === WALKW - 1 && (e === 8 || e === 9 || e === 12 || e === 13)) dd[i] |= b.flip ? sp.oneg : sp.opos;
        return;
      }
      if (!stairs || e >= FOOT + 4 || (q === WALKW && e < FOOT)) { solid(); return; }
      mat(pl.lf, pl.lw, SOFFIT);
      if (e === 2) put(uf, uc);                                    // the landing at the top
      else if (e < FOOT) put(fl + STEP * (FOOT - e), uc);          // the flight
      else put(fl, c1);                                            // the foot of it, open to the walkway
      return;
    }
    solid();
  };
  // a cell in front of a facade (`e` = RH or RH + 1 from the line: the pavement; the cornice
  // overhangs the first), or the car park's first row (RH + FRONT, nothing to draw)
  const front = (sp, o, e) => {
    if (e >= RH + FRONT) return;
    const S = sp.pl.side[sp.sd], k = S.at[o], b = k >= 0 ? S.bays[k] : null;
    const arch = !!b && b.t === 'arch';
    dd[i] = 0;
    if (e === RH) { put(arch ? base : fl, base + CORN, base + CORN2, top); mat(arch ? ASPHALT : PAVE, fin, SOFFIT, ROOF, LAYER.SKY, LAYER.SKY); }
    else { put(arch ? base : fl, top); mat(arch ? ASPHALT : PAVE, style.trim, LAYER.SKY); }
    if (e === RH && b && b.t === 'flat' && b.door >= 0 && !b.enter && o >= b.door && o < b.door + 2) dd[i] |= sp.dec;
  };
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const dW = g[0] ? x : 99, dE = g[1] ? W - 1 - x : 99, dN = g[2] ? z : 99, dS = g[3] ? D - 1 - z : 99;
    const ex = Math.min(dW, dE), ez = Math.min(dN, dS);
    if (ex >= RH + FRONT && ez >= RH + FRONT) continue;
    i = x + z * W;
    const sx = sides[dW <= dE ? 0 : 1], sz = sides[dN <= dS ? 2 : 3];
    if (ex < RH && ez < RH) { dd[i] = 0; solid(); continue; }   // where two ranges cross: solid all through
    if (ex < RH) { cell(sx, offZ(z), ex); continue; }
    if (ez < RH) { cell(sz, offX(x), ez); continue; }
    if (ex < RH + FRONT && (ex <= ez || ez >= RH + FRONT)) front(sx, offZ(z), ex);
    else front(sz, offX(x), ez);
  }
  // the car park in front of a range: empty bays, lines every 2.5 m, but not across the mouth of a
  // way through or a street that meets the range
  sides.forEach((sp, s) => {
    if (!sp) return;
    const S = sp.pl.side[sp.sd], alongZ = s < 2, len = alongZ ? D : W;
    for (let a = ROAD + 2; a < len - ROAD - 2; a++) {
      const o = alongZ ? offZ(a) : offX(a);
      if (o % 5 !== 0) continue;
      let clear = true;
      for (let d = -3; d <= 3 && clear; d++) { const k = S.at[o + d]; if (k >= 0 && S.bays[k].t !== 'flat') clear = false; }
      if (!clear) continue;
      for (let e = RH + FRONT + 1; e < BAND - 1; e++) {
        const x = s === 0 ? e : s === 1 ? W - 1 - e : a, z = s === 2 ? e : s === 3 ? D - 1 - e : a;
        const ox = g[0] ? x : g[1] ? W - 1 - x : 99, oz = g[2] ? z : g[3] ? D - 1 - z : 99;   // (not in another range's car park)
        if ((alongZ ? oz : ox) < BAND) continue;
        fm[x + z * W] = alongZ ? LINE_H : LINE_V;
      }
    }
  });
  // fixtures: lights in the plan on our faces
  const place = (sp, side, l) => {
    const A0 = sp.pl.A0, along = (side < 2 ? c.gz0 : c.gx0) - A0, len = side < 2 ? D : W;
    const a = l.a - along;
    if (a < 1 || a + 2 > len) return;
    const e0 = l.e, x0 = side === 0 ? e0 : side === 1 ? W - 2 - e0 : a, z0 = side === 2 ? e0 : side === 3 ? D - 2 - e0 : a;
    c.light(x0, z0, 2, 2, { well: 0, up: l.up, ...l.o });
  };
  sides.forEach((sp, s) => { if (sp) for (const l of sp.pl.side[sp.sd].lights) place(sp, s, l); });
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
  // the street lights are panels in the sky: one per block over each car park, and one over each
  // street between zones on the two edges this zone owns
  const lamp = () => ({ col: 2, E: 1.5, well: 0, dead: r() < 0.22, flick: r() < 0.12, size: [2, 2] });
  const mid = RH + FRONT + 5;
  const at = (lo, hi) => r.int(Math.min(lo, hi), Math.max(lo, hi));
  for (let j = 0; j < c.zd.bh; j++) {
    const a0 = j * B + (g[2] && j === 0 ? NEAR + 3 : 14), a1 = j * B + B - (g[3] && j === c.zd.bh - 1 ? NEAR + 3 : 14);
    if (!g[0]) c.panel(3, at(a0, a1), lamp());
    else c.panel(mid, at(a0, a1), lamp());
    if (g[1]) c.panel(W - 1 - mid, at(a0, a1), lamp());
  }
  for (let k = 0; k < c.zd.bw; k++) {
    const a0 = k * B + (g[0] && k === 0 ? NEAR + 3 : 14), a1 = k * B + B - (g[1] && k === c.zd.bw - 1 ? NEAR + 3 : 14);
    if (!g[2]) c.panel(at(a0, a1), 3, lamp());
    else c.panel(at(a0, a1), mid, lamp());
    if (g[3]) c.panel(at(a0, a1), D - 1 - mid, lamp());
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

// A building shell in a (u, v) frame mapped to cells by P: outer walls, rooms under a roof slab,
// eaves one cell out. Returns helpers to cut openings and add inner walls.
function shell(c, P, o) {
  const { hu0, hv0, hw, hd, fl, roof, siding, floor, ceil = 2.5 } = o;
  const top = c.base + c.H, eave = fl + ceil + 0.3;
  const rh = (u, v) => {
    const dv = Math.min(v - hv0 + 1, hv0 + hd - v), du = Math.min(u - hu0 + 1, hu0 + hw - u);
    const d = roof === 'gu' ? dv : roof === 'gv' ? du : roof === 'hip' ? Math.min(du, dv) : 0;
    return Math.min(top - 0.4, eave + Math.max(0, d) * 0.3);
  };
  const wallCell = (u, v) => { const [x, z] = P(u, v), i = c.i(x, z); c.single(x, z, rh(u, v), top); c.fm[i] = ROOF; c.wm[i] = siding; c.cm[i] = LAYER.SKY; };
  const room = (u, v, f0, c0) => {
    const [x, z] = P(u, v), i = c.i(x, z);
    c.F[i] = f0; c.C[i] = c0; c.F2[i] = rh(u, v); c.C2[i] = top;
    c.fm[i] = f0 > fl + 0.01 ? LAYER.PLASTER : floor; c.wm[i] = LAYER.PLASTER; c.cm[i] = SOFFIT;
    c.fm2[i] = ROOF; c.wm2[i] = siding; c.cm2[i] = LAYER.SKY; c.dd[i] = 0;
  };
  for (let v = hv0 - 1; v <= hv0 + hd; v++) for (let u = hu0 - 1; u <= hu0 + hw; u++) {
    const out = u < hu0 || u >= hu0 + hw || v < hv0 || v >= hv0 + hd;
    if (out) {
      const [x, z] = P(u, v), i = c.i(x, z), R = rh(u, v);
      if (c.F[i] > R - 2.3) continue;                       // something taller already stands here
      c.deck(x, z, R, top, R - 0.2);
      c.fm2[i] = ROOF; c.cm[i] = SOFFIT; c.wm[i] = siding; c.wm2[i] = siding; c.cm2[i] = LAYER.SKY;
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
    S.lamp((a0 + a1 - 1) >> 1, (b0 + b1 - 1) >> 1, k === wakeRoom ? { E: 0.35, dead: false, flick: false, col: 0 } : k === tv ? { E: 0.5, dead: false, flick: true, col: 1 } : { E: 0.7, dead: !on, flick: false, col: 0 });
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
    c.panel(cx, cz, { col: 2, E: 1.4, well: 0, dead: false, flick: r() < 0.3, size: [2, 2] });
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
const HOME = { hu0: 3, hv0: 3, hw: 16, hd: 17, du: 10, hall: 9, len: 5 };
// the house's frame for a house facing side `dir` of block (bi, bj): its plot is the block's
const homeMap = (dir, bi, bj) => {
  const f = frameOf(groupSides({ bx: bi, bz: bj, bw: 1, bh: 1 }), B, B);
  return (u, v) => (dir === 2 ? [f.x0 + u, f.z0 + v] : dir === 3 ? [f.x0 + u, f.z1 - 1 - v] : dir === 0 ? [f.x0 + v, f.z0 + u] : [f.x1 - 1 - v, f.z0 + u]);
};
ESTATE.home = {
  H: () => SKY_H,
  // geometry of the bright room in block-local cells
  plan(dir, bi, bj) {
    const h = HOME, map = homeMap(dir, bi, bj);
    const [ax0, az0] = map(h.hu0 + 1, h.hall), [ax1, az1] = map(h.hu0 + h.hw - 1, h.hv0 + h.hd - 1);
    const [cx, cz] = map(h.hu0 + h.hw / 2, h.hall + 5);
    const [lx, lz] = map(0, h.hall + 1);
    return {
      cx, cz, x0: Math.min(ax0, ax1), z0: Math.min(az0, az1), x1: Math.max(ax0, ax1), z1: Math.max(az0, az1),
      ax: dir >= 2 ? 1 : 0, sg: dir === 2 || dir === 0 ? 1 : -1, line: dir >= 2 ? lz : lx, len: h.len,
    };
  },
  gen(c, r) {
    const { base } = c, lawn = base + STEP, h = HOME, f = frame(c);
    yard(c);
    const face = c.world.exitSpot(c.zd.bx, c.zd.bz).dir;
    const P = homeMap(face, c.zd.bx, c.zd.bz);
    const I = (u, v) => { const [x, z] = P(u, v); return c.i(x, z); };
    const LW = face < 2 ? f.z1 - f.z0 : f.x1 - f.x0, LD = face < 2 ? f.x1 - f.x0 : f.z1 - f.z0;
    const fl = lawn + STEP;
    const S = shell(c, P, { hu0: h.hu0, hv0: h.hv0, hw: h.hw, hd: h.hd, fl, roof: 'gu', siding: CLAP, floor: CARPET });
    const u1 = h.hu0 + h.hw - 1, v1 = h.hv0 + h.hd - 1;
    // a hallway straight ahead of the door, a closed room either side of it, the lit room across the back
    for (let v = h.hv0 + 1; v < h.hall; v++) { S.wallCell(h.du - 2, v); S.wallCell(h.du + 3, v); }
    for (let u = h.hu0 + 1; u < u1; u++) if (u < h.du || u > h.du + 1) S.wallCell(u, h.hall);
    for (let k = 0; k < 2; k++) {
      S.room(h.du + k, h.hv0, fl, fl + 2.1);
      S.room(h.du + k, h.hall, fl, fl + 2.1);
      const i = I(h.du + k, h.hv0 - 1);
      c.F[i] = fl; c.fm[i] = PAVE;
      for (let v = 0; v < h.hv0 - 1; v++) c.fm[I(h.du + k, v)] = PAVE;
    }
    // the lit room: everything in it is the colour of the light
    for (let v = h.hall + 1; v < v1; v++) for (let u = h.hu0 + 1; u < u1; u++) { const i = I(u, v); c.fm[i] = LAYER.SPECIAL; c.wm[i] = LAYER.SPECIAL; c.cm[i] = LAYER.SPECIAL; }
    const win = (u, v) => S.room(u, v, fl + 0.9, fl + 2.1);
    for (const u of [h.hu0 + 2, h.hu0 + 3, h.hu0 + 4, u1 - 4, u1 - 3, u1 - 2]) win(u, h.hv0);           // front rooms
    for (let u = h.hu0 + 3; u < u1 - 3; u += 5) { win(u, v1); win(u + 1, v1); win(u + 2, v1); }          // the back
    for (const v of [h.hall + 3, h.hall + 4, h.hall + 5]) { win(h.hu0, v); win(u1, v); }
    for (const v of [h.hv0 + 3, h.hv0 + 4]) { win(h.hu0, v); win(u1, v); }
    const warm = { E: 0.9, dead: false, flick: false, col: 0 };
    S.lamp(h.hu0 + 3, h.hv0 + 3, warm); S.lamp(u1 - 4, h.hv0 + 3, warm);
    S.lamp(h.du, h.hv0 + 3, { ...warm, E: 0.6 });
    S.strip(h.du, h.hv0 - 1, { ...warm, E: 0.6 });
    for (let u = h.hu0 + 3; u < u1 - 2; u += 5) for (const v of [h.hall + 2, h.hall + 6]) S.lamp(u, v, { E: 1.3, dead: false, flick: false, col: 3, emi: 7 });
    for (let u = 0; u < LW; u++) { const [x, z] = P(u, LD - 1), i = c.i(x, z); c.single(x, z, lawn + 1.2, base + c.H); c.fm[i] = HEDGE; }
  },
};
