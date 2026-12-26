// The plan of the airport (level 6): what lies where, and how one gets from there to there. A pure function of (seed, block); no cells.
//
// The world is a board of districts, two or three blocks (48 to 72 m) a side: every eight blocks are cut in three, along x and along z. As on a
// chessboard every other one is a piece of terminal (arch-terminal.js), at 0; those between are pieces of the metro (arch-metro.js), 5.5 m down and
// deeper. So a piece of terminal never touches another one but at a corner: whoever wants to get on goes down, finds the way through there, and
// comes up somewhere else, and does so two or three times between the start and the way out (airport-way.js).
//
// Where two districts touch there is one stair (a `link`), between a corridor of the one and a corridor of the other; whose ground it takes up is
// decided here (`host`). Not everywhere: round every corner of the board where terminal lies to the north-west and to the south-east, at most one of the
// four edges is shut. Each edge is on one such ring only, so the other three of it are always the way round, and everything stays joined up.
//
// Each piece of terminal has its four stairs at alternate corners, like the sails of a mill (`hand`: which way it turns), so that no two of
// them ever want the same ground.
import { hash } from './rng.js';
import { B } from './genlib.js';

export const PER = 8;                                  // blocks to a region of three districts by three, with one way out
export const TICKET = -5.5, PLATFORM = -9.75, RAILS = -10.75;  // the floors of the metro: its corridors, its platforms, what the rails lie on (m)
export const GRAND = 14, PLAIN = 8;                    // how wide a stair is, in cells: with an escalator on either side, or only steps
export const GATE = 20, GATE_W = 5;                    // where the jet bridge begins, in cells from the north end of the block it is in; how wide it is
const COLS = [[3, 3, 2], [2, 3, 3], [3, 2, 3]], ROWS = [[3, 3, 2], [2, 3, 3]];   // (rows: the two long ones always lie side by side, so that there is terminal in both)
const md = (v, m) => ((v % m) + m) % m;
// the sides of a district, in the order of SIDES (genlib.js)
export const W = 0, E = 1, N = 2, S = 3;

const cuts = (world, k, ax) => (ax ? ROWS : COLS)[hash(world.seed, k, ax, 801) % (ax ? 2 : 3)];
// which district block b is in, along one axis: its number, its first block, how many
function along(world, b, ax) {
  const k = Math.floor(b / PER), c = cuts(world, k, ax); let at = k * PER, i = 0;
  while (b >= at + c[i]) at += c[i++];
  return { n: 3 * k + i, at, len: c[i] };
}
function numbered(world, n, ax) {
  const k = Math.floor(n / 3), c = cuts(world, k, ax), i = md(n, 3); let at = k * PER;
  for (let j = 0; j < i; j++) at += c[j];
  return { n, at, len: c[i] };
}
const keep = (world) => world.airport || (world.airport = { districts: new Map(), links: new Map() });
// District (I, J): { I, J, bx, bz, bw, bh (blocks), metro, seed }
export function district(world, I, J) {
  const { districts } = keep(world), key = I + ',' + J;
  let d = districts.get(key);
  if (!d) {
    const u = numbered(world, I, 0), v = numbered(world, J, 1);
    d = Object.freeze({ I, J, bx: u.at, bz: v.at, bw: u.len, bh: v.len, metro: !!((I + J) & 1), seed: hash(world.seed, I, J, 802) });
    if (districts.size > 4000) districts.clear();
    districts.set(key, d);
  }
  return d;
}
export const districtAt = (world, bi, bj) => district(world, along(world, bi, 0).n, along(world, bj, 1).n);
export const next = (world, d, side) => district(world, d.I + (side === E) - (side === W), d.J + (side === S) - (side === N));

// ---- the way out: a column of blocks along one side of a piece of terminal that is three by three. One to a region
function wayOutOf(world, rx, rz) {
  const long = (c) => c.flatMap((n, i) => (n === 3 ? [i] : [])), cols = long(cuts(world, rx, 0)), rows = long(cuts(world, rz, 1)), all = [];
  for (const i of cols) for (const j of rows) if (!((3 * rx + i + 3 * rz + j) & 1)) all.push([3 * rx + i, 3 * rz + j]);
  const [I, J] = all[hash(world.seed, rx, rz, 803) % all.length];
  return { d: district(world, I, J), west: (hash(world.seed, rx, rz, 804) & 1) === 1 };
}
const isOut = (world, d) => { if (d.metro) return null; const o = wayOutOf(world, Math.floor(d.bx / PER), Math.floor(d.bz / PER)); return o.d.I === d.I && o.d.J === d.J ? o : null; };
// on which side of district d there would be an aircraft: W, E, or null. (Of two that share a ring of stairs only one may shut an edge of it)
export function gateOf(world, d) {
  const o = isOut(world, d);
  return !o ? null : o.west && !isOut(world, district(world, d.I - 1, d.J - 1)) ? W : E;
}
export function airportExit(world, rx, rz) {
  const { d } = wayOutOf(world, rx, rz);
  return [gateOf(world, d) === W ? d.bx : d.bx + d.bw - 1, d.bz];
}
// ... and is one (those near the start have been cleared away; while the start is being looked for there are none yet)
export function exitSide(world, d) {
  const s = gateOf(world, d);
  return s !== null && world.startBlock && world.isExit(s === W ? d.bx : d.bx + d.bw - 1, d.bz) ? s : null;
}

// ---- the stairs
// 1: its stairs are to the west at the north end, to the north at the east end, and so on round; -1: the same in a mirror
export const handOf = (world, d) => { const g = gateOf(world, d); return g !== null ? (g === W ? 1 : -1) : d.seed & 1 ? 1 : -1; };
// is the one on that side of a piece of terminal at the far end of it (the east, or the south)?
const farEnd = (hand, side) => (hand > 0 ? side === N || side === E : side === S || side === W);
// the edge that is shut on the ring round the north-west corner of piece of terminal d: [district, side], or null
function shutOn(world, d) {
  const o = district(world, d.I - 1, d.J - 1);
  if (exitSide(world, d) === W) return [d, W];
  if (exitSide(world, o) === E) return [o, E];
  const h = hash(d.seed, 805);
  return h % 100 < 58 ? [[d, W], [d, N], [o, E], [o, S]][(h >>> 8) & 3] : null;
}
// The stair on side `side` of piece of terminal d, or null: { side, at (its middle, in cells from the north or west end of that side), w, host: 'T' it is
// in the terminal, 'M' in the metro, grand }
export function linkOf(world, d, side) {
  const { links } = keep(world), key = `${d.I},${d.J},${side},${world.startBlock ? 1 : 0}`;
  let l = links.get(key);
  if (l !== undefined) return l;
  const shut = shutOn(world, side === W || side === N ? d : district(world, d.I + 1, d.J + 1));
  if (shut && shut[0] === d && shut[1] === side) l = null;
  else {
    const h = hash(d.seed, side, 806), n = (side === W || side === E ? d.bh : d.bw) * B, far = farEnd(handOf(world, d), side), w = h >>> 2 & 3 ? GRAND : PLAIN;
    // (the end of its south side may be under the aircraft)
    const a = (h & 1 ? 18 : 30) + (side === S && exitSide(world, d) !== null ? B : 0);
    // (in the metro they may want the same corner of it as another one that comes down there)
    const m = next(world, d, side), corner = (s, end) => (s === W || s === E ? [s, end ? S : N] : [end ? E : W, s]).join();
    const mine = corner(side ^ 1, far), taken = [W, E, N, S].some((s) => { if (s === (side ^ 1)) return false; const t = next(world, m, s); return corner(s, farEnd(handOf(world, t), s ^ 1)) === mine; });
    l = Object.freeze({ side, at: far ? n - a : a, w, host: taken || h >>> 4 & 1 ? 'T' : 'M', grand: w === GRAND, h });
  }
  if (links.size > 4000) links.clear();
  links.set(key, l);
  return l;
}
// all there are round a district, as it sees them: [link, side of it they are on]
export function linksOf(world, d) {
  return [W, E, N, S].flatMap((s) => { const l = d.metro ? linkOf(world, next(world, d, s), s ^ 1) : linkOf(world, d, s); return l ? [{ ...l, side: s }] : []; });
}

// ---- LEVELS[6] hooks (see World)
export function airportPlan(world, bi, bj) {
  const d = districtAt(world, bi, bj), g = exitSide(world, d);
  if (d.metro) return { bx: d.bx, bz: d.bz, bw: d.bw, bh: d.bh, arch: 'underground' };
  if (g === null) return { bx: d.bx, bz: d.bz, bw: d.bw, bh: d.bh, arch: 'concourse' };
  const x = g === W ? d.bx : d.bx + d.bw - 1;
  return bi === x ? { bx: x, bz: d.bz, bw: 1, bh: d.bh, arch: 'aircraft' } : { bx: g === W ? d.bx + 1 : d.bx, bz: d.bz, bw: d.bw - 1, bh: d.bh, arch: 'concourse' };
}
export function airportPortal(world, bi, bj, side) {
  const d = districtAt(world, bi, bj), o = side ? districtAt(world, bi, bj - 1) : districtAt(world, bi - 1, bj);
  if (d === o) {   // (between the way out and the rest of its district)
    const g = exitSide(world, d);
    return g !== null && !side && bj === d.bz && bi === (g === W ? d.bx + 1 : d.bx + d.bw - 1) ? { kind: 'gate', pos: GATE, w: GATE_W, gh: 2.5 } : null;
  }
  const [t, s] = d.metro ? [o, side ? S : E] : [d, side ? N : W], l = linkOf(world, t, s);
  if (!l) return null;
  const at = (side ? t.bx : t.bz) * B + l.at - (l.w >> 1), b = side ? bi : bj;
  return Math.floor(at / B) === b ? { kind: 'link', pos: at - b * B, w: l.w, level: l.host === 'T' ? TICKET : 0 } : null;
}
