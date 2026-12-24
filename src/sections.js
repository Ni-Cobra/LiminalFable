// The baths are laid out in sections: large, irregular, flat pieces of the level, several zones across, each at
// a height of its own (`sectionBase`; the map is divided as level 0's is, stairs.js). Next door is often the same height; where it is not, whatever joins the
// two is an event (`junction`), and there are three kinds of it: stairs, ladders, and falls into water.
//
// A junction is a pure function of a block edge and of the heights of the two zones on it, so both of them work
// out the same one, and each builds its own side. Nearly all of it stands in the lower zone, in a rectangle against
// the wall that the archetype leaves alone: `span` cells of the edge's length between LO and HI, and never more
// than DEEP cells into the zone. That is what keeps the junctions of the four sides of a block out of each other's
// way, whatever they are, with the middle of the block left over.
//
// Ways in the model of docs/walkability.md: stairs and ladders lead both ways, a fall only down. So a fall
// has a ladder up out of the same water, or it is one of the few that lead nowhere but down (`oneWay`), and of those
// there is at most one on the ring of four edges round every other corner of the grid of blocks. Every edge is on just one
// such ring, so the other three are always a way round, through the rooms next door.
import { hash, makeRng } from './rng.js';
import { B, STEP, NOWATER } from './genlib.js';
import { sectionHeight } from './stairs.js';

const SIZE = 4.4;                       // blocks from the middle of one section to the next, about
// how high they stand, in risers, and how many of them
const HEIGHTS = [[0, 34], [7, 9], [-7, 9], [14, 12], [-14, 12], [20, 8], [-20, 8], [26, 4], [-26, 5]];
export const PLAIN = 1.61;              // up to this far apart (m) the doorway is an ordinary one, with a few stairs behind it
const LO = 14, HI = 34, DEEP = 13;
const PAD = 4;                          // the last cells of a junction: level floor, the archetype's to join onto
const FLIGHT = 9;                       // the most stairs in a straight line on either side of the wall
const DARK = 6, WL = 0.05;
const RINSE = 0.2;                      // how far the floor goes down under water that runs over an edge

const risers = (m) => Math.round(m / STEP);

// the height of the section that (x, z) (blocks) is in
const height = (world, x, z) => sectionHeight(world.seed, x, z, SIZE, HEIGHTS);
// (LEVELS[1].base) The rooms round the start and round a way out are on a level with it
export function sectionBase(world, bx, bz, bw, bh) {
  const special = (i, j) => world.isExit(i, j) || world.isStart(i, j);
  if (!special(bx, bz)) {
    for (let j = 0; j < bh; j++) for (const i of [bx - 1, bx + bw]) if (special(i, bz + j)) return height(world, i + .5, bz + j + .5);
    for (let i = 0; i < bw; i++) for (const j of [bz - 1, bz + bh]) if (special(bx + i, j)) return height(world, bx + i + .5, j + .5);
  }
  return height(world, bx + bw / 2, bz + bh / 2);
}

// the two zones on an edge (side 0: the W edge of the block, 1: its N edge), the owner of the wall last
const pair = (world, bi, bj, side) => [side ? world.zoneAt(bi, bj - 1) : world.zoneAt(bi - 1, bj), world.zoneAt(bi, bj)];
const special = (z) => z.isExit || z.isStart;
// Does this edge only lead down? Of the four round a corner where that may be, one or none
function oneWay(world, bi, bj, side) {
  let p = bi - 1, q = bj - 1;
  if ((p + q) & 1) { if (side) p++; else q++; }
  const ring = [[p + 1, q, 0], [p + 1, q + 1, 0], [p, q + 1, 1], [p + 1, q + 1, 1]].filter((e) => {
    const [a, b] = pair(world, ...e);
    return a !== b && !special(a) && !special(b) && Math.abs(a.base - b.base) > 2.1;
  });
  if (!ring.length) return false;
  const h = hash(world.seed, p, q, 621);
  if (h % 100 >= 48) return false;
  const e = ring[(h >>> 8) % ring.length];
  return e[0] === bi && e[1] === bj && e[2] === side;
}

// What joins the zones either side of an edge, or null if that is an ordinary doorway. In cells along the edge
// (t, from 0 to B) and out from the wall (k, from 1; the wall itself is 0):
//   up: 1 if the zone that owns the wall is the upper one; y0, b: the two floors; yo: that of the opening in the wall
//   a, w: the opening; nUp: how many stairs lead down to it on the upper side
//   s0, s1: the lower side's rectangle, walls and all; K: how deep that is before its last PAD cells of level floor
//   kind: 'stair' (straight), 'steps' (straight down into water), 'well' (stairs round a pool), 'drop' (nothing, but
//   a pool or a bare floor under it), and for a drop: ladder (the first of its two cells, or -1), wet, pour [t0, t1)
export function junction(world, bi, bj, side) {
  const [za, zb] = pair(world, bi, bj, side), rise = Math.abs(za.base - zb.base), N = risers(rise);
  if (za === zb || N < 5) return null;
  const r = makeRng(hash(world.seed, bi, bj, 641 + side)), up = zb.base > za.base ? 1 : 0, hi = up ? zb : za, lo = up ? za : zb;
  const tight = special(za) || special(zb);
  const J = { up, y0: hi.base, b: lo.base, hi, lo, nUp: 0, ladder: -1, wet: false, pour: null, one: false, H: 0 };
  const lay = (kind, w, wide, K) => {   // an opening w wide somewhere in a rectangle that is `wide` inside its walls
    J.kind = kind; J.w = w; J.K = K;
    J.s0 = r.int(LO, HI - wide - 2); J.s1 = J.s0 + wide + 2;
    J.a = r.int(J.s0 + 1, J.s1 - 1 - w);
    J.yo = J.y0 - (J.nUp ? (J.nUp + 1) * STEP : 0);
    return J;
  };
  const x = r();
  if (rise <= PLAIN) {   // a few stairs: now and then they go on down into the water
    if (tight || x > .4) return null;
    J.nUp = N - 1;
    const w = r.pick([4, 5, 6, 10, 14]);
    return lay('steps', w, w, 9);
  }
  if (!tight && oneWay(world, bi, bj, side)) {
    const w = r.pick([3, 4, 5, 8, 12]);
    J.one = J.wet = true;
    lay('drop', w, Math.min(18, w + r.int(2, 8)), rise > 2.9 ? r.int(7, 9) : 9);
    if (r() < .6) J.pour = w > 5 && r() < .5 ? [J.a + 2, J.a + w - 2] : [J.a, J.a + w];
    return J;
  }
  if (!tight && N <= 2 * FLIGHT + 2 && x < .42) {   // one flight, half on either side of the wall
    const w = r.pick([3, 4, 4, 8, 11, 14]);
    J.nUp = Math.min(FLIGHT, Math.ceil((N - 2) / 2));
    return lay('stair', w, w, N - 2 - J.nUp);
  }
  if (!tight && x < .7) {
    J.nUp = N > 20 ? Math.min(FLIGHT, N - 21) : 0;
    if (N - (J.nUp ? J.nUp + 1 : 0) <= 20) {
      J.kind = 'well'; J.w = 3; J.K = 9; J.s0 = LO; J.s1 = HI; J.flip = r() < .5;
      J.a = J.flip ? HI - 4 : LO + 1; J.yo = J.y0 - (J.nUp ? (J.nUp + 1) * STEP : 0);
      if (r() < .4) J.pour = 'wall';
      return J;
    }
    J.nUp = 0;
  }
  // a ladder; and mostly there is water under it, to jump into
  J.wet = !tight && r() < .72;
  const w = tight ? 3 : J.wet ? r.pick([5, 6, 8, 12]) : r.pick([3, 4, 6]);
  if (tight) lay('drop', w, 5, 0); else lay('drop', w, Math.min(18, w + r.int(2, 7)), J.wet ? (rise > 2.9 ? r.int(7, 9) : 9) : r.int(2, 5));
  const left = (J.a + 1) & ~1, right = (J.a + w - 2) & ~1;   // (on an even cell: holds.js)
  J.ladder = left + 1 >= J.a + w ? right : r() < .5 ? left : right;
  if (J.wet && r() < .5) {
    J.pour = J.ladder === left ? [left + 3, J.a + w] : [J.a, right - 1];
    if (J.pour[1] - J.pour[0] < 2) J.pour = null;
  } else if (J.wet && r() < .35) J.pour = 'wall';
  return J;
}

// (world.zonePortals) what is known of portal p of a zone from outside: where its opening is, how many cells of the zone
// it takes before the level floor the archetype joins onto (`dep`), how many with that (`end`), and where along the edge
// the middle of that floor is (`m`)
export function join(world, zd, p) {
  const e = p.side < 2 ? [zd.bx + (p.side ? zd.bw : 0), zd.bz + p.blk, 0] : [zd.bx + p.blk, zd.bz + (p.side === 3 ? zd.bh : 0), 1];
  const J = junction(world, ...e);
  p.dep = p.side & 1 ? 0 : p.n; p.end = p.dep + 3; p.m = p.a + (p.w >> 1);
  if (!J) return;
  const o = p.blk * B, upper = (p.side & 1 ? 0 : 1) === J.up;
  p.j = J; p.n = 0; p.climb = false;
  p.a = o + J.a; p.w = J.w; p.pos = J.a; p.kind = J.kind;
  p.lower = !upper;
  p.dep = upper ? J.nUp : J.K; p.end = p.dep + PAD;
  p.m = o + (upper || J.kind === 'stair' || J.kind === 'steps' ? J.a + (J.w >> 1) : (J.s0 + J.s1) >> 1);
}

const at = (c, p, t, k) => (p.side === 0 ? c.i(k, t) : p.side === 1 ? c.i(c.W - k, t) : p.side === 2 ? c.i(t, k) : c.i(t, c.D - k));
// Before the archetype draws anything: what is not its own (`bar`, solid to it), and the level floor (`keep`)
export function reserve(c, p) {
  const { j } = p, o = p.blk * B, s0 = o + (p.lower ? j.s0 : j.a - 1), s1 = o + (p.lower ? j.s1 : j.a + j.w + 1);
  for (let k = 1; k <= p.dep; k++) for (let t = s0; t < s1; t++) c.bar[at(c, p, t, k)] = 1;
  for (let k = p.dep + 1; k <= p.dep + PAD; k++) for (let t = s0; t < s1; t++) {
    const i = at(c, p, t, k);
    if (t === s0 || t === s1 - 1) c.bar[i] = 1; else c.keep[i] = 1;
  }
}

// One side of a junction, in the finished zone
export function carve(c, p) {
  const { j: J } = p, r = makeRng(hash(c.world.seed, Math.round(J.y0 * 10), c.zd.seed, p.a)), o = p.blk * B, a = o + J.a, z1 = a + J.w, s0 = o + J.s0, s1 = o + J.s1;
  const head = Math.max(2.6, Math.min(3.4, J.hi.H)), { pal } = c;
  const set = (t, k, f, h, wat = NOWATER, fm = pal.floor, wm = pal.wall) => {
    const i = at(c, p, t, k);
    c.F[i] = f; c.C[i] = h; c.wat[i] = wat; c.fm[i] = fm; c.wm[i] = wm; c.cm[i] = pal.ceil; c.dd[i] = 0; c.bare(i);
  };
  const lamp = (t, k, w, d, e) => {   // w along the wall, d out from it
    const q = p.side & 1 ? (p.side === 1 ? c.W : c.D) - k - d + 1 : k;
    p.side < 2 ? c.light(q, t, d, w, e) : c.light(t, q, w, d, e);
  };
  const pours = Array.isArray(J.pour) ? [o + J.pour[0], o + J.pour[1]] : [0, 0], wetLip = (t) => t >= pours[0] && t < pours[1];
  const pier = (t) => J.w >= 12 && J.kind !== 'drop' && (t - a) % 6 === 5 && t < z1 - 1;
  // the opening in the wall
  const owner = !(p.side & 1);
  if (owner) for (let t = a; t < z1; t++) if (!pier(t)) {
    const wet = wetLip(t);
    set(t, 0, wet ? J.yo - RINSE : J.yo, J.yo + head, wet ? J.yo - WL : NOWATER, J.kind === 'drop' && !wet ? DARK : pal.floor);
  }
  if (!p.lower) {
    const high = J.y0 + J.hi.H, steep = J.w <= 5;
    // (between narrow walls the ceiling comes down with the stairs, three at a time, so that there is somewhere to hang a lamp)
    const step = (k) => J.y0 - (J.nUp + 1 - k) * STEP, last = (k) => Math.min(J.nUp, k + 2 - (k - 1) % 3);
    for (let k = 1; k <= J.nUp; k++) for (let t = a; t < z1; t++) set(t, k, step(k), steep ? Math.min(high, step(last(k)) + head) : high);
    if (J.pour && J.pour !== 'wall') for (let k = 1; k <= PAD; k++) for (let t = pours[0]; t < pours[1]; t++) set(t, k, J.y0 - RINSE, high, J.y0 - WL, pal.basin);
    if (J.nUp > 3) lamp(a + (J.w >> 1) - 1, 4, 2, 2, { E: 1.4, stay: true, flick: false });
    return;
  }
  const { b, K } = J, wl = b - WL, top = J.yo + head + .4;
  if (J.kind === 'stair' || J.kind === 'steps') {
    const deep = b - r.int(14, 22) * STEP, tall = J.w > 5;
    for (let k = 1; k <= K + PAD; k++) for (let t = a; t < z1; t++) {
      const stair = (n) => (J.kind === 'stair' ? Math.max(b, J.yo - n * STEP) : J.yo - n * STEP), f = J.kind === 'stair' || k <= 6 ? stair(k) : k <= K ? deep : b;
      set(t, k, f, tall ? Math.max(top, b + c.H) : Math.max(b + c.H, stair(k - (k - 1) % 3) + head), f < wl - .04 ? wl : NOWATER, f < b - .01 ? pal.basin : pal.floor);
    }
    const m = a + (J.w >> 1) - 1;
    lamp(m, K > 4 ? 4 : 1, 2, 2, { E: 1.5, stay: true, flick: false });
    if (J.kind === 'steps') lamp(m, 7, 2, 2, { floor: true, col: 1, E: 1.2, well: 0, stay: true, flick: false });
    return;
  }
  // a hall as high as both of them together: it has one wall and one floor to itself
  const wall = r.pick([pal.wall, pal.wall, pal.wall2]), fall = J.yo - b, deep = b - Math.max(3.4, Math.min(8, 2.6 + .45 * fall) + r.range(0, 1.6)), q0 = s0 + 1, q1 = s1 - 1;
  const D = risers(b - deep) * STEP;
  // (somebody running flies further than any of these pools is long. So where it is high there is a wall over the last of
  // the water, and the floor lies in under that: they come down the wall and go in)
  const eaves = fall > 2.9 && K > 5 ? b + 2.6 : top;
  for (let k = 1; k <= K + PAD; k++) for (let t = q0; t < q1; t++) {
    const water = k <= K && (J.wet || J.kind === 'well');
    set(t, k, water ? b - D : b, k >= K ? eaves : top, water ? wl : NOWATER, water ? pal.basin : k === K + 1 && K && (J.wet || J.kind === 'well') ? DARK : pal.floor2, wall);
  }
  const mid = (q0 + q1) >> 1;
  if (J.kind === 'well') {
    // down along the wall, round the corner, down again to the floor in front; the pool fills the rest
    const u = (n) => (J.flip ? q1 - 1 - n : q0 + n), L = q1 - q0;
    for (let n = 0; n < L; n++) for (let k = 1; k <= K; k++) {
      let s = -1;
      if (k <= 3) s = n < 3 ? 0 : n < L - 3 ? n - 2 : L - 5;
      else if (n >= L - 3) s = L - 5 + k - 3;
      if (s < 0) continue;
      const f = Math.max(b, J.yo - s * STEP);
      set(u(n), k, f, top, NOWATER, pal.floor, wall);
    }
  }
  if (J.ladder >= 0) for (const t of [o + J.ladder, o + J.ladder + 1]) c.hold[at(c, p, t, 1)] |= 1 << p.side;
  // water over the edge, or out of a slot in the wall somewhere up there
  const side = (t, k) => {   // the world cell line between k - 1 and k, at t
    const q = p.side === 0 ? k : p.side === 1 ? c.W - k + 1 : p.side === 2 ? k : c.D - k + 1;
    return p.side < 2 ? [c.gx0 + q, c.gz0 + t] : [c.gx0 + t, c.gz0 + q];
  };
  const out = p.side === 0 ? [1, 0] : p.side === 1 ? [-1, 0] : p.side === 2 ? [0, 1] : [0, -1];
  const sheet = (t0, t1, y, spout) => { const [x, z] = side(t0, 1); c.falls.push({ x, z, ax: p.side < 2 ? 0 : 1, w: t1 - t0, nx: out[0], nz: out[1], y, to: wl, spout }); };
  if (pours[1] > pours[0]) sheet(pours[0], pours[1], J.yo - WL, false);
  else if (J.pour === 'wall') {
    const w = r.int(2, 3);
    if (J.kind === 'drop') {   // beside the opening, where there is wall enough
      const room = [[q0, a - 1], [z1 + 1, q1]].filter(([x, z]) => z - x >= w);
      if (room.length) { const [x, z] = r.pick(room), t = r.int(x, z - w); sheet(t, t + w, J.yo + 1.6, true); }
    }
  }
  // light: in the roof, over the edge you come to first; and under the water
  const E = 1.9 + .05 * fall;
  if (K >= 3) lamp((mid & ~1) - 1, Math.max(1, (K >> 1) - 1), 4, 2, { well: .8, E, stay: true, flick: false });
  else lamp(mid & ~1, 1, 2, 2, { E, stay: true, flick: false });
  if (J.kind === 'well') lamp(J.flip ? q0 + 4 : q1 - 6, 6, 2, 2, { floor: true, col: 1, E: 1.6, well: 0, stay: true, flick: false });
  else if (J.wet) lamp((J.ladder >= 0 ? o + J.ladder : mid & ~1), 2, 2, 2, { floor: true, col: 1, E: 1.6, well: 0, stay: true, flick: false });
  if (eaves < top) for (let t = q0 + 2; t < q1 - 2; t += 7) lamp(t, K + 2, 2, 2, { E: .75 });
  else if (r() < .5) lamp(mid - 1, K + 2, 2, 2, { E: .7 });
}
