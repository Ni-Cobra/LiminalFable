// Level 3 — the sports centre. It is built upwards: floor over floor of rooms (rock.js, `FLOOR`), each with a
// plan of its own, set in a climbing gym with no end to it, which is the only way from one floor to another
// and here and there comes up between the rooms. The rooms are here:
//   climbing  the gym, as the rooms see it: nothing but their doorways (the rest is rock.js)
//   stadium   a playing field under a ceiling that nothing holds up, and nearly nothing on it
//   weights   ranks of machines, all facing the same way, and a mezzanine; or one machine over and over;
//             or a machine to an alcove, dozens of them
//   lockers   changing rooms and showers; or one room with nothing but banks of lockers; or rows of stalls
//   passages  wide corridors that cross, and what is behind their walls: studios, stores, changing rooms
//   courts    squash courts, one like the other, either side of a low passage
//   service   corridors on three levels that cross over and under each other, joined by shafts
//   trampolines, rink, alley   beds from wall to wall; ice; lanes that go on for seventy metres: seldom
//   final     the biggest stadium there is, dark, and in the middle of the grass a house (arch-estate.js)
//             with every light on: the way out
//
// `service` works on a grid of 1 m (two cells), so that anything it leaves open is wide enough for a body.
import { piece } from './setpieces.js';
import { litHouse, litPlan } from './arch-estate.js';
import { noted } from './threshold.js';
import { hash, frand, vnoise, makeRng } from './rng.js';
import { B, STEP, LAYER, WALK_NY, SIDES, BED, ICE, distField, walkable } from './genlib.js';

export const SPORTS = {};

// textures.js: the level's own layers
export const RUBBER = 0, TURF = 1, BOARDS = 2, SAND = 3, PANEL = 4, BLOCK = 6, TRACK = 7, CLAP = 11, MAT = 12, PADS = 13, TILE = 14;
export const ROOF = 16, DECK = 17, VINYL = 18, CARPET = 20, PAPER = 21, CONCRETE = 22, COURT = 23;
const WHITE = LAYER.PLASTER;

const q2 = (v) => Math.round(v / STEP) * STEP;

// ------------------------------------------------------------------------------------------
// The lie of the land. In squares of 4x4 blocks: some are one stadium, some hold a stadium of 3x3 and
// what is left round it, some have a bowling alley along one row; the rest, 2x2 blocks at a time, is rooms and gym. Gym comes up
// where a slow noise is high (a chasm a hundred metres across, now and then), in nearly every square in one group of its own, and
// in one in every region of 8x8 whatever else happens, so that the way to the other floors is never far. It is a good third of all blocks. Gym blocks are zones of their own, with nothing in them but the doorways
// of their neighbours: what is there is rock (rock.js).
// ------------------------------------------------------------------------------------------
const ROOMS = [['weights', 24], ['lockers', 22], ['passages', 26], ['service', 18], ['courts', 12], ['trampolines', 10]];
export function sportsPlan(world, bi, bj) {
  const X = Math.floor(bi / 4), Z = Math.floor(bj / 4), key = X + ',' + Z, all = (world.plans = world.plans || new Map());
  let P = all.get(key);
  if (!P) all.set(key, (P = lay(world, X * 4, Z * 4)));
  return P[bi - X * 4 + (bj - Z * 4) * 4];
}
// the group of 2x2 blocks that is gym whatever else happens, one to a region (never in the square of the exit)
function chasm(world, x0, z0) {
  const n = world.rg, rx = Math.floor(x0 / n), rz = Math.floor(z0 / n), h = hash(world.seed, rx, rz, 617), e = sportsExit(world, rx, rz);
  const k = (((e[0] - rx * n) >> 2) + ((e[1] - rz * n) >> 1) + 1 + h % 3) % 4;   // (which square of the four)
  return x0 === rx * n + 4 * (k & 1) && z0 === rz * n + 4 * (k >> 1) ? [2 * ((h >>> 8) & 1), 2 * ((h >>> 9) & 1)] : null;
}
function lay(world, x0, z0) {
  const r = makeRng(hash(world.seed, x0, z0, 611)), out = new Array(16).fill(null);
  const put = (x, z, w, d, arch) => { const p = { bx: x0 + x, bz: z0 + z, bw: w, bh: d, arch }; for (let b = z; b < z + d; b++) for (let a = x; a < x + w; a++) out[a + b * 4] = p; };
  if (world.isExit(x0, z0)) { put(0, 0, 4, 4, 'final'); return out; }
  const [sx, sz] = world.startBlock, home = !world.L && sx >= x0 && sz >= z0 && sx < x0 + 4 && sz < z0 + 4, k = r();
  let deep = chasm(world, x0, z0);
  if (!home && !deep && k < 0.08) { put(0, 0, 4, 4, 'stadium'); return out; }
  if (!home && !deep && k < 0.25) put(r.int(0, 1), r.int(0, 1), 3, 3, 'stadium');
  if (home) {
    put(sx - x0, sz - z0, 1, 1, 'lockers');
    if (deep) deep = [2 - ((sx - x0) & 2), 2 - ((sz - z0) & 2)];   // (at the far corner from where they wake)
  }
  // a bowling alley needs three or four blocks in a row, clear of the group that is gym
  if (!home && !out.some((q) => q) && r() < 0.24) {
    const up = r() < 0.5, k = deep ? 2 - deep[up ? 0 : 1] + r.int(0, 1) : r.int(0, 3), n = r() < 0.55 ? 4 : 3, o = r.int(0, 4 - n);
    put(up ? k : o, up ? o : k, up ? 1 : n, up ? n : 1, 'alley');
  }
  // and in most squares one more group of it, so that few walks are all rooms
  const more = r() < 0.95 ? [2 * r.int(0, 1), 2 * r.int(0, 1)] : null;
  for (let b = 0; b < 4; b += 2) for (let a = 0; a < 4; a += 2) {
    // (gym only ever as whole groups: a shaft one block wide would be stopped up by the ground before its doors)
    const whole = [0, 1, 4, 5].every((q) => !out[a + b * 4 + q]), gym = whole && ((deep && deep[0] === a && deep[1] === b) || (more && more[0] === a && more[1] === b) || vnoise(world.seed + 613, (x0 + a) / 5.3, (z0 + b) / 5.3) > 0.53);
    const shape = r();
    if (whole && !gym && shape > 0.905) { put(a, b, 2, 2, r.weighted([['weights', 28], ['lockers', 24], ['passages', 38], ['rink', 34], ['trampolines', 16]])); continue; }
    for (let v = 0; v < 2; v++) for (let u = 0; u < 2; u++) {
      const x = a + u, z = b + v;
      if (out[x + z * 4]) continue;
      const w = !gym && u === 0 && shape < 0.3 && !out[x + 1 + z * 4] ? 2 : 1, d = !gym && v === 0 && shape > 0.62 && !out[x + (z + 1) * 4] ? 2 : 1;
      // (seldom the same again next door)
      const by = new Set([out[x - 1 + z * 4], out[x + 1 + z * 4], out[x + (z - 1) * 4], out[x + (z + 1) * 4]].map((q) => q && q.arch));
      put(x, z, w, d, gym ? 'climbing' : w * d > 1 && r() < 0.14 ? 'rink' : r.weighted(ROOMS.map(([n, p]) => [n, by.has(n) ? p * 0.2 : p])));
    }
  }
  return out;
}
// Rooms stand at heights of their own. Most are a flight of stairs from the next, and every so often the
// ground goes up a storey at once, and the way on is a wall to climb. (Never within a hand of a multiple of
// the rock's lattice: the level ground in front of their doors would come out as slivers. And with all that is
// over and under them they stay within the height of their floor: genlib.js FLOOR)
export function sportsBase(world, bx, bz, bw, bh) {
  const n = vnoise(world.seed + 11, (bx + bw / 2) / 4, (bz + bh / 2) / 4), j = frand(world.seed, bx, bz, 61);
  let y = q2(Math.round((n - 0.5) * 5) * 1.8 + (j < 0.5 ? 0 : j < 0.7 ? 0.4 : j < 0.88 ? -0.4 : 0.8));
  y = Math.max(-5.4, Math.min(5.4, y));
  const m = ((y % 3) + 3) % 3;
  if (m < 0.5) y = q2(y + 0.6); else if (m > 2.5) y = q2(y - 0.6);
  return y + world.lift;
}
// how far down and up a zone's rooms can go: the rock keeps out of there
const UNDER = { trampolines: 6.4, rink: 0.4, alley: 0.4, stadium: 5.2, final: 7.2, service: 8.4, lockers: 0.4, weights: 0.4, passages: 0.4, courts: 0.4 }, OVER = { service: 11.4 };
export function sportsBounds(world, zd) {
  let hi = zd.base + Math.max(zd.H, OVER[zd.arch] || 0);
  for (const p of world.zonePortals(zd)) if (p.climb) hi = Math.max(hi, p.nb.base + 3.6);
  return [zd.base - UNDER[zd.arch], hi];
}
// the way out is a zone of 4x4 blocks (LEVELS[3].exitSize), one to a region of 8x8
export function sportsExit(world, rx, rz) {
  const h = hash(world.seed, rx, rz, 101), n = world.rg;
  return [rx * n + 4 * (h & 1), rz * n + 4 * ((h >>> 8) & 1)];
}
// what a face of the gym is covered with: whatever you climb on is white, and what you walk on the same all
// over one shelf (`area`, 0..1: rock.js `areaAt`)
export function rockFinish(n, area) {
  return n[1] < WALK_NY ? PANEL : area < 0.5 ? MAT : area < 0.75 ? VINYL : BOARDS;
}
// a block of gym, as the rooms next to it see it through their doorways: a few metres of open air. What
// is really there is rock.js's business
SPORTS.climbing = {
  H: () => 6,
  gen(c) {
    const { W, D } = c;
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) c.setSolid(x, z);
    for (const p of c.ports) for (let t = p.a - 4; t < p.a + p.w + 4; t++) for (let k = 0; k < 8; k++) {
      const x = p.side === 0 ? k : p.side === 1 ? W - 1 - k : t, z = p.side === 2 ? k : p.side === 3 ? D - 1 - k : t, i = c.i(x, z);
      const near = k === 0 ? t >= p.a && t < p.a + p.w : true;
      if (!near) continue;
      c.single(x, z, p.nb.base, p.nb.base + (k === 0 ? p.h : 5)); c.fm[i] = MAT; c.wm[i] = PANEL; c.cm[i] = PANEL;
    }
  },
};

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
  resurfacer: [4, 7, 2.0], chairs: [5, 1, 0.8], shoes: [5, 1, 1.5],
  cart: [3, 2, 1.0], vault: [3, 2, 1.15], mats: [4, 3, 0.6], scoreboard: [6, 1, 2.0], beam: [8, 1, 0.95],
};
// Stand a piece on level ground at height y, its front towards side `s`, if two clear cells are left
// all round it (its back may be against a wall: `wall`), none of them in a doorway (which is 2.2 high).
// (x, z): its corner. Returns whether it did.
function stand(c, r, name, x, z, s, y, wall = false, scale = 0) {
  const [across, deep, h] = KIT[name], n = scale || across;
  const w = s < 2 ? deep : n, d = s < 2 ? n : deep, back = s ^ 1;
  const level = (u, v, roof) => {
    if (u < 1 || v < 1 || u >= c.W || v >= c.D) return -1;
    const i = c.i(u, v);
    if (c.keep[i]) return -1;
    for (const q of [c, ...c.decks]) if (Math.abs(q.F[i] - y) < 0.01) return q.C[i] - y >= Math.max(roof, 2.3) && !q.emi[i] && !(q.hold && q.hold[i]) ? 1 : -1;
    return 0;
  };
  for (let v = z - 2; v < z + d + 2; v++) for (let u = x - 2; u < x + w + 2; u++) {
    const inside = u >= x && v >= z && u < x + w && v < z + d;
    const behind = back === 0 ? u < x : back === 1 ? u >= x + w : back === 2 ? v < z : v >= z + d;
    if (behind && wall) {
      // (the row right behind it must be wall, from well before it to well past it)
      const off = back === 0 ? x - u : back === 1 ? u - x - w + 1 : back === 2 ? z - v : v - z - d + 1;
      if (off === 1 && u > 0 && v > 0 && !c.sol(u, v) && level(u, v, 0) !== 0) return false;   // (0: the zone's own outside wall, put up later)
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
  const n = Math.max(3, Math.ceil(Math.abs(a1 - a0) * Math.max(3, R) / 1.6));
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
  // (well clear of the next one: a pillar between two of them must leave a way past it)
  for (let z = Math.max(1, z0 - 5); z < Math.min(c.D, z0 + d + 5); z++) for (let x = Math.max(1, x0 - 5); x < Math.min(c.W, x0 + w + 5); x++) if (Math.abs(c.F[c.i(x, z)] - c.base) > 0.01) return;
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
  H: (r, lv, size) => (size > 9 ? r.pick([15, 17.4, 20]) : r.pick([12.2, 14, 16.4])),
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
    if (r() < 0.4) patches(c, r, r.int(1, 4), main);
    // (nothing holds the roof up, and there is next to nothing under it: one thing or two, and all the room in the world round them)
    scribble(c, r, r.int(2, 8) * c.zd.bw * c.zd.bh);
    const pit = kind === 'bowl' ? Math.min(...c.F) : base, here = [W >> 2, D >> 2, W - (W >> 2), D - (D >> 2)];
    const odd = r.shuffle(kind === 'flat' ? ['stand', 'stand', 'hurdles', 'goals', 'alone'] : ['hurdles', 'goals', 'alone', 'alone']).slice(0, r() < 0.6 ? 1 : 2);
    if (odd.includes('stand')) for (let k = 0, n = c.props.length; k < 30; k++) { const was = c.F.slice(); bleacher(c, r, r.int(4, Math.min(8, Math.floor((c.H - 2.4) / 0.4)))); if (c.F.some((f, i) => f !== was[i]) || c.props.length > n) break; }
    if (odd.includes('goals')) for (let k = r.pick([1, 1, 2]), n = c.props.length, t = 0; c.props.length < n + k && t < 60; t++) goal(c, r, pit, 0, 2.2, here);
    if (odd.includes('alone')) for (let t = 0; t < 60; t++) if (stand(c, r, r.pick(['bench', 'bench', 'scoreboard', 'vault', 'cart', 'treadmill']), r.int(here[0], here[2]), r.int(here[1], here[3]), r.int(0, 3), pit)) break;
    if (odd.includes('hurdles')) {   // a row of them, from one end nearly to the other, and nobody could get up any speed between them
      const s = r.int(0, 3), gap = r.int(5, 9), v = r.int(s < 2 ? here[1] : here[0], s < 2 ? here[3] : here[2]);
      for (let u = 6; u < (s < 2 ? W : D) - 6; u += gap) stand(c, r, 'hurdle', s < 2 ? u : v, s < 2 ? v : u, s, pit);
    }
    floodlights(c, r, r.pick([9, 11, 13]), c.zd.lightP);
  },
};
// a goal, facing nothing in particular: only its two posts are in the way
function goal(c, r, y, wide = 0, h = 2.2, box = [3, 3, c.W - 3, c.D - 3]) {
  const s = r.int(0, 3), n = wide || r.pick([6, 10, 10, 14]), w = s < 2 ? 3 : n, d = s < 2 ? n : 3;
  const x0 = r.int(box[0], Math.max(box[0], box[2] - w)), z0 = r.int(box[1], Math.max(box[1], box[3] - d));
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
  H: (r) => r.pick([2.8, 3.4, 3.8, 6.2, 6.6]),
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
    const low = (n) => KIT[n][2] + 0.4 < H, big = ['press', 'squat', 'cable', 'legpress', 'pulldown', 'treadmill', 'treadmill', 'bike'].filter(low), s = r.int(0, 3), along = s < 2 ? D : W, across = s < 2 ? W : D;
    const kind = r.weighted([['mixed', 40], ['one', 24], ['alcoves', H > 5.5 ? 0 : 36]]);
    if (kind === 'alcoves') alcoves(c, r, big, s < 2);
    else {
      // (`one`: somebody ordered three hundred of the same, and they all face the wall)
      const same = kind === 'one' ? r.pick(['treadmill', 'treadmill', 'bike', 'bike', 'press', 'legpress']) : null, t0 = r.int(3, 6), step = r.int(3, 5), side = r.int(2, 3);
      for (let v = r.int(4, 6); v < across - 6;) {
        const name = same || r.pick(big), [n, deep] = KIT[name], gap = same ? side : r.int(2, 3);
        for (let t = same ? t0 : r.int(3, 6); t + n < along - 3; t += n + gap) if (same || r() < 0.86) stand(c, r, name, s < 2 ? v : t, s < 2 ? t : v, s, base);
        v += deep + (same ? step : r.int(3, 5));
      }
    }
    if (kind === 'mixed') strew(c, r, ['dumbbells', 'dumbbells', 'bench', 'box', 'mats'], 6 * c.zd.bw * c.zd.bh, base);
    c.lightGrid(r, r.pick([7, 8, 9]), r.pick([7, 8, 9]), c.zd.lightP);
  },
};

// Walls with a bay either side of them every few metres, and in every bay the one machine, its back to the
// wall. (x, z swapped if `turn`)
function alcoves(c, r, names, turn) {
  const along = turn ? c.D : c.W, across = turn ? c.W : c.D, at = (u, v) => (turn ? [v, u] : [u, v]);
  const fit = names.filter((n) => KIT[n][0] < 4), same = r() < 0.4 ? r.pick(fit) : null, room = r.int(6, 8), depth = 5, bay = 8;
  for (let v = 4 + depth; v < across - depth - 3; v += 2 * depth + room) for (let u0 = r.int(4, 6), n; (n = Math.min(r.int(2, 5), Math.floor((along - 4 - u0) / bay))) > 0; u0 += n * bay + 4) {   // (then a way through)
    for (let u = 0; u <= n * bay; u++) for (let k = -depth; k <= depth; k++) if (k === 0 || u % bay === 0) c.setSolid(...at(u0 + u, v + k));
    for (let k = 0; k < n; k++) for (const sg of [-1, 1]) {
      if (r() < 0.08) continue;   // (somebody took theirs)
      const name = same || r.pick(fit), [w, deep] = KIT[name];
      stand(c, r, name, ...at(u0 + k * bay + (w > 2 ? 3 : 4), sg < 0 ? v - deep : v + 1), (turn ? 0 : 2) + (sg < 0 ? 0 : 1), c.base, true);
    }
  }
}

// ------------------------------------------------------------------------------------------
// Changing rooms: a plan cut up into rooms, each with its lockers, benches or showers
// ------------------------------------------------------------------------------------------
SPORTS.lockers = {
  H: (r) => r.pick([2.6, 2.8, 3.0]),
  gen(c, r) {
    const { W, D, base } = c, rooms = [], kind = c.zd.isStart ? 'plan' : r.weighted([['plan', 56], ['banks', 24], ['stalls', 20]]);
    c.fm.fill(r.pick([VINYL, TILE, TILE])); c.wm.fill(c.pal.wall);
    if (kind !== 'plan') { (kind === 'banks' ? banks : stalls)(c, r); return; }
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
    for (const q of rooms) fit(c, r, q, r.weighted([['lockers', 58], ['showers', 22], ['bare', 12], ['store', 8]]));
  },
};
// what is in a room [x0, z0, x1, z1) of a plan, and its lamps
function fit(c, r, [x0, z0, x1, z1], kind) {
  const w = x1 - x0, d = z1 - z0, base = c.base, ok = (x, z) => !c.keep[c.i(x, z)] && c.F[c.i(x, z)] < 5000;
  const floor = (m) => { for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) if (ok(x, z)) c.fm[c.i(x, z)] = m; };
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
  else if (kind === 'studio') {   // boards, and nothing on them but a beam or two
    floor(BOARDS);
    if (r() < 0.6) strew(c, r, ['beam', 'bench'], 2, base, x0 + 2, z0 + 2, x1 - 2, z1 - 2);
  } else if (kind === 'gym') {   // a few machines that did not fit in with the others
    floor(RUBBER);
    strew(c, r, ['bike', 'bike', 'treadmill', 'press', 'pulldown', 'dumbbells'].filter((n) => KIT[n][2] + 0.4 < c.H), Math.round(w * d / 40), base, x0 + 2, z0 + 2, x1 - 2, z1 - 2);
  } else if (kind === 'mats') { floor(MAT); strew(c, r, ['mats', 'mats', 'vault', 'box'], Math.round(w * d / 70), base, x0 + 2, z0 + 2, x1 - 2, z1 - 2); }
  const nx = Math.max(1, Math.round(w / 9)), nz = Math.max(1, Math.round(d / 9));
  for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) if (r() < c.zd.lightP + 0.1) c.panel(x0 + Math.round((a + 0.5) * w / nx), z0 + Math.round((b + 0.5) * d / nz));
}
// Nothing but lockers: bank after bank from one end of the block to the other, every aisle the same
function banks(c, r) {
  const s = r.int(0, 3), along = s < 2 ? c.D : c.W, across = s < 2 ? c.W : c.D, pitch = r.int(5, 7), gap = r.int(3, 4), t0 = r.int(3, 5);
  const k = Math.round((along - 2 * t0) / r.int(11, 16)), n = Math.floor((along - 2 * t0 + gap) / k) - gap;
  const at = (t, v) => (s < 2 ? [v, t] : [t, v]), seats = pitch > 6 && r() < 0.7;
  for (let v = 3; v < across - 3; v += pitch) for (let t = t0; t + n < along - 2; t += n + gap) {   // (they fill it)
    if (r() < 0.96) stand(c, r, 'lockers', ...at(t, v), s, c.base, false, n);
    else if (r() < 0.5) stand(c, r, 'bench', ...at(t + 2, v), s, c.base, false, 4);
    if (seats && t % 2) stand(c, r, 'bench', ...at(t + 2, v + 3), s, c.base, false, 4);
  }
  // (the lamps over the aisles)
  for (let v = 3 + (pitch >> 1) + 1; v < across - 2; v += pitch * (pitch < 6 ? 2 : 1)) for (let t = t0 + 2; t < along - 3; t += r.int(8, 10)) if (r() < c.zd.lightP) c.panel(...at(t, v), { E: 0.8 });
}
// Rows of stalls, tiled, back to back: one shower to each, if anybody has left it there
function stalls(c, r) {
  const turn = r() < 0.5, along = turn ? c.D : c.W, across = turn ? c.W : c.D, at = (u, v) => (turn ? [v, u] : [u, v]);
  const deep = r.int(3, 4), aisle = r.int(4, 6), H = r() < 0.5 ? c.H : 2, heads = r() < 0.75, wet = r.pick([TILE, TILE, VINYL]);
  c.fm.fill(wet); c.wm.fill(TILE);
  const wall = (u, v) => { const [x, z] = at(u, v), i = c.i(x, z); if (H < c.H) { c.F[i] = c.base + H; c.fm[i] = WHITE; } else c.setSolid(x, z); };
  for (let v = 4 + deep; v < across - deep - 3; v += 2 * deep + aisle + 1) for (let u0 = 4, n; (n = Math.min(r.int(4, 9), Math.floor((along - 4 - u0) / 3))) > 1; u0 += n * 3 + r.int(4, 5)) {
    for (let u = 0; u <= n * 3; u++) for (let k = -deep; k <= deep; k++) if (k === 0 || u % 3 === 0) wall(u0 + u, v + k);
    if (heads) for (let k = 0; k < n; k++) for (const sg of [-1, 1]) if (r() < 0.86) {
      const a = at(u0 + 3 * k + 1, v + sg), b = at(u0 + 3 * k + 2, v + 2 * sg);
      if (!c.anyKeep(Math.min(a[0], b[0]) - 1, Math.min(a[1], b[1]) - 1, Math.max(a[0], b[0]) + 2, Math.max(a[1], b[1]) + 2)) piece(c, 'shower', a, b, turn ? [sg, 0] : [0, sg], c.base, 2.3);
    }
  }
  const t = r.int(6, 9);
  for (let v = 2; v < across - 2; v += 2 * deep + aisle + 1) for (let u = r.int(4, 6); u < along - 3; u += t) if (r() < c.zd.lightP) c.panel(...at(u, v), { E: 0.9 });
}

// ------------------------------------------------------------------------------------------
// Passages: corridors two or three metres wide that run from one end of the block to the other and cross,
// and between them rooms, all but a few behind walls. Coloured lines on the floor lead along them, round
// corners and into walls.
// ------------------------------------------------------------------------------------------
SPORTS.passages = {
  H: (r) => r.pick([2.6, 2.6, 2.8, 3.2]),
  gen(c, r) {
    const { W, D, base } = c, wide = r.pick([4, 5, 5, 6]), floor = r.pick([VINYL, VINYL, CONCRETE, TILE, RUBBER]), same = r() < 0.3;
    c.fm.fill(floor); c.wm.fill(r.pick([c.pal.wall, WHITE, BLOCK]));
    // where the passages run: at least one each way, 12 to 24 cells apart (`same`: as far apart every time)
    const plan = (len) => {
      const out = [], step = r.int(13, 20);
      for (let p = r.int(5, 16); p + wide < len - 4; p += wide + (same ? step : r.int(12, 24))) out.push([p, p + wide]);
      return out;
    };
    const xs = plan(W), zs = plan(D), cells = (l, len) => { const e = [1]; for (const [a, b] of l) e.push(a, b); e.push(len); const out = []; for (let k = 0; k < e.length; k += 2) out.push([e[k], e[k + 1], k > 0, k + 2 < e.length]); return out; };
    const kind = same ? r.pick(['lockers', 'studio', 'bare', 'gym']) : null, rooms = [];
    for (const [z0, z1, n, s] of cells(zs, D)) for (const [x0, x1, w, e] of cells(xs, W)) {
      const small = x1 - x0 < 8 || z1 - z0 < 8, what = r();
      if (small) { if (what < 0.8 && !c.anyKeep(x0, z0, x1, z1)) c.fillSolid(x0, z0, x1, z1); continue; }   // (nothing there at all, or a bay)
      if (what < 0.14) { rooms.push([[x0, z0, x1, z1], r.pick(['bare', 'mats', 'gym'])]); continue; }   // the passage opens out into it
      // its walls, but where there is one already, and a door or two in them
      const inner = [w ? x0 + 1 : x0, n ? z0 + 1 : z0, e ? x1 - 1 : x1, s ? z1 - 1 : z1];
      for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) if (x < inner[0] || z < inner[1] || x >= inner[2] || z >= inner[3]) c.setSolid(x, z);
      const walls = r.shuffle([[w, 1, x0, z0, z1], [e, 1, x1 - 1, z0, z1], [n, 0, z0, x0, x1], [s, 0, z1 - 1, x0, x1]].filter((q) => q[0] && q[4] - q[3] > 5));
      for (const [, up, at, a, b] of walls.slice(0, r() < 0.45 ? 2 : 1)) {
        const g = r() < 0.75 || b - a < 8 ? 2 : r.int(3, 4);
        const t0 = same ? (a + b - g) >> 1 : r.int(a + 1, b - g - 1);
        for (let t = t0; t < t0 + g; t++) c.single(up ? at : t, up ? t : at, base, base + 2.2);
      }
      rooms.push([inner, kind || r.weighted([['lockers', 24], ['studio', 20], ['store', 16], ['gym', 14], ['mats', 10], ['showers', 8], ['bare', 14]])]);
    }
    for (const [q, k] of rooms) fit(c, r, q, k);   // (once all the doors are where they are)
    // along the passages: lamps in a row, a line or two on the floor, now and then lockers against the wall
    const run = (up, [a, b], len) => {
      const at = (t, v) => (up ? [v, t] : [t, v]), mid = (a + b) >> 1, gap = r.int(7, 10);
      for (let t = r.int(4, 8); t < len - 2; t += gap) if (r() < c.zd.lightP + 0.1) c.panel(...at(t, mid), { E: 0.8 });
      for (let k = 0; k < 7; k++) stand(c, r, r.pick(['lockers', 'lockers', 'lockers', 'bench', 'cart']), ...at(r.int(3, len - 6), r.pick([a, b - 1])), r.int(0, 3), base, true, 0);
      return at;
    };
    for (const q of xs) run(true, q, D);
    for (const q of zs) run(false, q, W);
    for (let k = r.int(0, 3); k > 0; k--) {   // a line that goes along one passage and then along another
      const [xa] = r.pick(xs), [za] = r.pick(zs), o = 0.7 + 0.35 * k, col = r.pick(PAINT), x = xa + o, z = za + o, [p, q] = [r.range(3, W - 3), r.range(3, D - 3)];
      stroke(c, p, z, x, z, 0.09, col, k); stroke(c, x, z, x, q, 0.09, col, k);
    }
  },
};

// ------------------------------------------------------------------------------------------
// Squash courts: white boxes two storeys high, all the same, each with one low door onto the passage
// between the rows. Some are lit and some are not.
// ------------------------------------------------------------------------------------------
SPORTS.courts = {
  H: (r) => r.pick([5.4, 5.8, 6.2]),
  gen(c, r) {
    const { W, D, base } = c, turn = W === D ? r() < 0.5 : D > W, along = turn ? D : W, across = turn ? W : D, at = (u, v) => (turn ? [v, u] : [u, v]);
    c.fm.fill(BOARDS); c.wm.fill(WHITE); c.cm.fill(r.pick([ROOF, DECK, WHITE]));
    const low = r.pick([2.6, 2.8, 3.2]), floor = r.pick([VINYL, RUBBER, CONCRETE]), RED = 0xa8322a, LONG = 19, WIDE = 15;
    // to a block: a row of three, a passage 3.5 m wide, a row of three
    for (let v = 1; v < across; v += B) {
      const p0 = v + LONG, p1 = p0 + 8;   // the passage is between these two walls
      for (let u = 1; u < along; u++) for (let q = p0; q <= p1; q++) {
        const [x, z] = at(u, q), i = c.i(x, z);
        if ((q === p0 || q === p1) && !c.keep[i]) c.setSolid(x, z); else { c.C[i] = base + low; c.fm[i] = floor; c.cm[i] = c.pal.ceil; c.wm[i] = c.pal.wall; }
      }
      for (let u = r.int(4, 8); u < along - 3; u += 9) if (r() < c.zd.lightP + 0.1) c.panel(...at(u, p0 + 5), { E: 0.8 });
      if (v > 1) {   // (the wall behind the row before, and a door through it)
        for (let u = 1; u < along; u++) c.setSolid(...at(u, v - 1));
        const u = 1 + 16 * r.int(0, along / 16 - 1) + r.int(2, 11);
        for (let t = u; t < u + 2; t++) c.single(...at(t, v - 1), base, base + 2.2);
      }
      for (const [q0, door] of [[v, p0], [p1 + 1, p1]]) {
        const lit = r() < 0.75;
        for (let u = 1; u < along; u += WIDE + 1) {
          const e = u + WIDE, q1 = q0 + LONG, back = door > q0 ? q1 : q0, sg = door > q0 ? -1 : 1, m = u + 6;
          if (e < along) for (let q = q0; q < q1; q++) c.setSolid(...at(e, q));
          for (let t = m; t < m + 2; t++) c.single(...at(t, door), base, base + 2.2);
          // (lines that are painted right, for once)
          const y = back + sg * 8, L = (a, b, d, f) => stroke(c, ...at(a, b), ...at(d, f), 0.05, RED);
          L(u, y, e, y); L((u + e) / 2, y, (u + e) / 2, back);
          for (const [a, b] of [[u, u + 3.2], [e, e - 3.2]]) { L(b, y, b, y - sg * 3.2); L(a, y - sg * 3.2, b, y - sg * 3.2); }
          const on = r() < (lit ? 0.85 : 0.2);
          for (const t of [4, 11]) for (const h of [5, 14]) c.panel(...at(u + t, q0 + h), { size: turn ? [2, 4] : [4, 2], E: 0.6, dead: on ? undefined : true });
          if (r() < 0.12) stand(c, r, r.pick(['bench', 'cart', 'mats', 'vault', 'treadmill']), ...at(m, q0 + 9), r.int(0, 3), base);
        }
      }
    }
  },
};

// ------------------------------------------------------------------------------------------
// Trampolines from wall to wall, black, level with the yellow padding between them (bounce.js has what they do). They are floor
// like any other to whoever walks, and every doorway is reached that way; what they are for is what stands about in the hall
// or is cut into its walls, higher up than anybody walks. `BOUNCE`: how high that may be, for somebody who has got the hang of it and for anybody.
// In some halls the lamps are out and there is a light under the beds, and that is all the light there is.
// ------------------------------------------------------------------------------------------
export const BOUNCE = [3.8, 2.2];
// how far in the doorways of each side reach (W E N S)
const depths = (c) => [0, 1, 2, 3].map((s) => c.ports.reduce((n, p) => (p.side === s ? Math.max(n, s & 1 ? 4 : p.n + 4) : n), 1));
// Beds of a by b cells over a rectangle, as many as go in, on whatever of it lies at height y. Returns where they are
function spread(c, x0, z0, x1, z1, y, [a, b]) {
  const out = [], nx = Math.floor((x1 - x0 - 1) / (a + 1)), nz = Math.floor((z1 - z0 - 1) / (b + 1));
  const sx = x0 + ((x1 - x0 - 1 - nx * (a + 1)) >> 1) + 1, sz = z0 + ((z1 - z0 - 1 - nz * (b + 1)) >> 1) + 1;
  for (let v = 0; v < nz; v++) for (let u = 0; u < nx; u++) {
    const x = sx + u * (a + 1), z = sz + v * (b + 1);
    let ok = true;
    for (let q = z; q < z + b && ok; q++) for (let p = x; p < x + a; p++) { const i = c.i(p, q); if (c.keep[i] || c.F[i] !== c.F[c.i(x, z)] || Math.abs(c.F[i] - y) > 0.01) { ok = false; break; } }
    if (!ok) continue;
    for (let q = z; q < z + b; q++) for (let p = x; p < x + a; p++) c.fm[c.i(p, q)] = BED;
    out.push({ x, z, w: a, d: b, u, v });
  }
  return out;
}
SPORTS.trampolines = {
  H: (r, lv, size) => (size > 1 ? r.pick([9.4, 11, 13]) : r.pick([8.4, 9.4, 11])),
  gen(c, r) {
    const { W, D, base, H } = c, lit = c.zd.under = r() < 0.45, turn = r() < 0.5, size = r.weighted([[[5, 9], 60], [[4, 8], 22], [[8, 8], 10], [[5, 14], 8]]), bed = turn ? [size[1], size[0]] : size;
    const kind = r.weighted([['niches', 42], ['well', 30], ['blocks', 28]]);
    c.fm.fill(PADS); c.wm.fill(r.pick([BLOCK, BLOCK, WHITE])); c.cm.fill(DECK);
    let lo = [1, 1], hi = [W, D];
    if (kind === 'niches') {
      // one wall, or two, twice as thick as they need be, and rooms in them, each with something in it, none with a way up
      const n = r() < 0.45 ? 2 : 1, first = r.int(0, 3), deep = 7;
      for (const s of n > 1 ? [first, first ^ 1] : [first]) niches(c, r, s, deep), (s & 1 ? hi : lo)[s >> 1] += s & 1 ? -deep : deep;
    }
    let beds = [], floors = [base];
    if (kind === 'well') {
      // it goes down in the middle, once or twice, further than anybody steps; the way back is a stair of foam
      const reach = depths(c);
      let [x0, x1, z0, z1] = [reach[0] + 2, W - reach[1] - 1, reach[2] + 2, D - reach[3] - 1], y = base;
      const cover = (q, m) => { for (let z = q.z; z < q.z + q.d; z++) for (let x = q.x; x < q.x + q.w; x++) c.fm[c.i(x, z)] = m; };
      // (none hangs over the edge of what goes down)
      const spare = (l, a0, a1, b0, b1) => l.filter((q) => { const ok = q.x + q.w < a0 || q.x > a1 || q.z + q.d < b0 || q.z > b1; if (!ok) cover(q, PADS); return ok; });
      beds = spare(spread(c, 1, 1, W, D, y, bed), x0, x1, z0, z1);
      for (let k = 0; k < 3 && x1 - x0 > 2 * bed[0] + 7 && z1 - z0 > 2 * bed[1] + 7 && y - base > -4.5; k++) {
        const drop = r.pick([1.6, 1.6, 2.0]), n = Math.round(drop / 0.4) - 1, s = r.int(0, 3);
        for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) { const i = c.i(x, z); c.F[i] = y - drop; c.fm[i] = PADS; c.wm[i] = PADS; }
        // (along side s, from one of its corners)
        const from = r() < 0.5, len = s < 2 ? z1 - z0 : x1 - x0;
        for (let t = 0; t < n * 2; t++) for (let q = 0; q < 4; q++) {
          const u = from ? t : len - 1 - t, x = s === 0 ? x0 + q : s === 1 ? x1 - 1 - q : x0 + u, z = s === 2 ? z0 + q : s === 3 ? z1 - 1 - q : z0 + u;
          c.F[c.i(x, z)] = y - 0.4 * ((t >> 1) + 1); c.fm[c.i(x, z)] = MAT;
        }
        y = q2(y - drop); floors.push(y);
        beds = beds.concat(spread(c, x0, z0, x1, z1, y, bed));
        const mx = Math.max(5, bed[0] + 2), mz = Math.max(5, bed[1] + 2);
        // (the next one is cut out of the beds of this one)
        const nx0 = x0 + mx, nx1 = x1 - mx, nz0 = z0 + mz, nz1 = z1 - mz;
        if (nx1 - nx0 > 2 * bed[0] + 7 && nz1 - nz0 > 2 * bed[1] + 7 && k < 2 && r() < 0.8) {
          beds = spare(beds, nx0, nx1, nz0, nz1);
          [x0, x1, z0, z1] = [nx0, nx1, nz0, nz1];
        } else break;
      }
    } else beds = spread(c, lo[0], lo[1], hi[0], hi[1], base, bed);
    // blocks of foam where a bed should be, up to where only a good bounce gets you, and often one beside another that is not quite so high
    const many = kind === 'blocks' ? r.range(0.2, 0.34) : kind === 'niches' ? r.range(0, 0.1) : 0;
    const tall = (q) => { const n = vnoise(c.zd.seed + 71, q.u / 1.9, q.v / 1.6); return many && n > 0.775 - many * 0.55 ? q2(Math.min(BOUNCE[0], 0.8 + 4 * Math.max(0, n - 0.55) / 0.4 + r.pick([0, 0.4, 0.8]))) : 0; };
    for (const q of beds) {
      const h = tall(q);
      if (h < 1) continue;
      // (a cell short of its frame on two sides, so that there are two between any two of them)
      for (let z = q.z; z < q.z + q.d; z++) for (let x = q.x; x < q.x + q.w; x++) { const i = c.i(x, z), up = x < q.x + q.w - 1 && z < q.z + q.d - 1 && x > lo[0] + 1 && z > lo[1] + 1; if (up) c.F[i] += h; c.fm[i] = up ? MAT : PADS; }
      const top = c.F[c.i(q.x + 2, q.z + 2)];
      for (let z = q.z - 1; z < q.z + q.d; z++) for (let x = q.x - 1; x < q.x + q.w; x++) if (x > 1 && z > 1 && c.fm[c.i(x, z)] === PADS && c.F[c.i(x, z)] < top - 0.6) c.wm[c.i(x, z)] = PADS;
    }
    if (lit) for (const q of beds) if (c.fm[c.i(q.x, q.z)] === BED && !((q.u + q.v) & 1)) c.light(q.x + (q.w >> 1) - 1, q.z + (q.d >> 1) - 1, 2, 2, { ghost: true, y: c.F[c.i(q.x, q.z)] + 0.5, E: 0.62, col: 0 });
    const p = r.pick([8, 9, 11]), x0 = r.int(4, p), z0 = r.int(4, p);
    for (let z = z0; z < D - 3; z += p) for (let x = x0; x < W - 3; x += p) if (r() < c.zd.lightP) c.panel(x, z, { size: r() < 0.5 ? [2, 4] : [4, 2], E: 0.85, dead: lit ? r() < 0.97 : undefined, flick: lit ? false : undefined });
  },
};
// Side s of a hall: a wall `deep` cells thick with little rooms in it, their floors at any height a bounce goes to
function niches(c, r, s, deep) {
  const { W, D, base, H } = c, len = s < 2 ? D : W, at = (t, q) => (s === 0 ? [1 + q, t] : s === 1 ? [W - 1 - q, t] : s === 2 ? [t, 1 + q] : [t, D - 1 - q]);
  const shut = new Uint8Array(len).fill(1);   // (not in front of a doorway)
  for (const p of c.ports) {
    if (p.side === s) for (let t = p.a - 3; t < p.a + p.w + 3; t++) shut[t] = 0;
    // (nor beside one round the corner)
    else if (p.side >> 1 !== s >> 1) { const e = p.side & 1 ? len : 0; if (s & 1 ? p.a + p.w > (s < 2 ? W : D) - deep - 4 : p.a < deep + 4) for (let t = 0; t < 16; t++) shut[e ? len - 1 - t : t] = 0; }
  }
  // (what is left of the wall in a piece too short to look like one goes)
  for (let t = 1, a = 1; t <= len; t++) if (t === len || !shut[t]) { if (t - a < 7) shut.fill(0, a, t); a = t + 1; }
  for (let t = 1; t < len; t++) if (shut[t]) for (let q = 0; q < deep; q++) { const [x, z] = at(t, q); if (!c.keep[c.i(x, z)]) c.setSolid(x, z); }
  for (let t = r.int(2, 4); t < len - 7;) {
    const w = r.pick([4, 5, 5, 6, 8]), n = deep - 1;
    let ok = t + w < len - 1;
    for (let k = -1; k <= w && ok; k++) for (let q = 0; q < deep; q++) if (!c.sol(...at(t + k, q))) { ok = false; break; }
    if (!ok) { t++; continue; }
    if (r() < 0.12) { t += w; continue; }
    const h = r.weighted([[1.4, 14], [1.8, 20], [2.2, 20], [2.8, 18], [3.4, 16], [BOUNCE[0], 12]]), y = q2(base + h), high = Math.min(r.pick([2.2, 2.4, 2.6]), H - h - 0.4), floor = r.pick([VINYL, CARPET, TILE, BOARDS]), wall = r.pick([WHITE, PAPER, TILE]);
    for (let k = 0; k < w; k++) for (let q = 1; q < deep; q++) { const [x, z] = at(t + k, q), i = c.i(x, z); c.single(x, z, y, y + high); c.fm[i] = floor; c.wm[i] = wall; c.cm[i] = WHITE; }
    const m = t + (w >> 1), on = r() < 0.72;
    c.panel(...at(m, (n >> 1) + 1), { size: [2, 2], E: 0.9, stay: on || undefined, dead: on ? undefined : true, col: r() < 0.6 ? 1 : undefined });
    // against its back wall, facing out: never much, and what it is for is somewhere else
    const what = r.weighted([[null, 16], ['bench', 34], ['lockers', 24], ['bike', 12], ['box', 14]]);
    if (what) {
      const [across, thick, tall] = KIT[what], wide = what === 'lockers' ? Math.min(w - 1, 4) : Math.min(across, w - 2), a = t + ((w - wide) >> 1), P = at(a, 1), Q = at(a + wide - 1, thick);
      if (tall < high - 0.2) {
        const X = Math.min(P[0], Q[0]), Z = Math.min(P[1], Q[1]), X1 = Math.max(P[0], Q[0]), Z1 = Math.max(P[1], Q[1]);
        piece(c, what, [X, Z], [X1, Z1], [-SIDES[s][0], -SIDES[s][1]], y, tall, floor);
        for (let z = Z; z <= Z1; z++) for (let x = X; x <= X1; x++) c.F[c.i(x, z)] = y + tall;
      }
    }
    t += w + r.int(2, 6);
  }
}

// ------------------------------------------------------------------------------------------
// Ice (legs.js: there is hardly any getting going on it, and no stopping), inside boards with rounded corners, a gate in them here
// and there: one sheet as big as the hall lets it be, or rink after little rink. The circles and lines are the right
// ones, but nobody counted them; the seats have their backs to it; and the machine that did the ice stands where it was left.
// ------------------------------------------------------------------------------------------
const FENCE = 1.1;
// Boards round [x0, x1) x [z0, z1), their corners an arc of R cells, with `gates` ways through, and ice inside
function boards(c, r, x0, z0, x1, z1, R, gates) {
  const { base } = c, raised = (x, z) => { const i = c.i(x, z); c.F[i] = base + FENCE; c.fm[i] = ICE; };
  const cx = [x0 + 0.5 + R, x1 - 0.5 - R], cz = [z0 + 0.5 + R, z1 - 0.5 - R];
  for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
    const X = x + 0.5, Z = z + 0.5, u = X < cx[0] ? cx[0] - X : X > cx[1] ? X - cx[1] : 0, v = Z < cz[0] ? cz[0] - Z : Z > cz[1] ? Z - cz[1] : 0;
    const d = u && v ? Math.hypot(u, v) : Math.max(u, v);
    if (d > R + 0.5) continue;
    c.fm[c.i(x, z)] = ICE;
    if (u && v && d > R - 0.55) raised(x, z);
  }
  for (const [a, b, s] of [[0, 0, 2], [1, 0, 1], [1, 1, 3], [0, 1, 0]]) {   // (one model, turned: its middle is at -x, +z of it)
    const X = a ? x1 - R : x0, Z = b ? z1 - R : z0;
    piece(c, 'dashbend', [X, Z], [X + R - 1, Z + R - 1], SIDES[s], base, FENCE, ICE);
    c.props[c.props.length - 1].open = true;
  }
  // the straights, in lengths of two metres, less the gates
  const sides = r.shuffle([0, 1, 2, 3]), open = new Set();
  const runs = [0, 1, 2, 3].map((s) => { const up = s < 2, a = (up ? z0 : x0) + R, b = (up ? z1 : x1) - R, out = []; for (let t = a; t < b; t += 4) out.push([t, Math.min(4, b - t)]); return out; });
  for (let g = 0, k = 0; g < gates && k < 40; k++) { const s = sides[k % 4], n = runs[s].length, j = r.int(0, Math.max(0, n - 1)); if (n && runs[s][j][1] > 2 && !open.has(s + ',' + j) && !open.has(s + ',' + (j - 1)) && !open.has(s + ',' + (j + 1))) { open.add(s + ',' + j); g++; } }
  runs.forEach((l, s) => l.forEach(([t, n], j) => {
    if (open.has(s + ',' + j)) return;
    const k = s === 0 ? x0 : s === 1 ? x1 - 1 : s === 2 ? z0 : z1 - 1, A = s < 2 ? [k, t] : [t, k], Bb = s < 2 ? [k, t + n - 1] : [t + n - 1, k];
    for (let q = t; q < t + n; q++) raised(s < 2 ? k : q, s < 2 ? q : k);
    piece(c, 'dasher', A, Bb, SIDES[s], base, FENCE, ICE);
  }));
}
const FACEOFF = 0xb03440, BLUELINE = 0x2f5fa8;
// what is painted under it: every line there should be, several times over
function icing(c, r, x0, z0, x1, z1) {
  const long = x1 - x0 >= z1 - z0, a0 = long ? x0 : z0, a1 = long ? x1 : z1, b0 = long ? z0 : x0, b1 = long ? z1 : x1, at = (u, v) => (long ? [u, v] : [v, u]);
  const step = r.pick([9, 12, 15]), mid = (b0 + b1) / 2, off = r.int(0, step - 1);
  for (let u = a0 + 6 + off % 6, k = 0; u < a1 - 6; u += step, k++) stroke(c, ...at(u, b0 + 1.2), ...at(u, b1 - 1.2), k % 3 === 1 ? 0.3 : k % 3 ? 0.3 : 0.06, k % 3 === 1 ? FACEOFF : k % 3 ? BLUELINE : FACEOFF, 0);
  const R = Math.min(9, (b1 - b0) / 5), rows = b1 - b0 > 5 * R ? [mid - R * 1.35, mid + R * 1.35] : [mid], pitch = R * r.pick([1.5, 2.3, 2.6]);
  for (const v of rows) for (let u = a0 + R + 4; u < a1 - R - 3; u += pitch) if (r() < 0.9) { const [x, z] = at(u, v); arc(c, x, z, R, 0, Math.PI * 2, 0.06, r() < 0.8 ? FACEOFF : BLUELINE, 1); arc(c, x, z, 0.5, 0, Math.PI * 2, 0.22, FACEOFF, 2); }
}
SPORTS.rink = {
  H: (r) => r.pick([5.8, 6.6, 7.8]),
  gen(c, r) {
    const { W, D, base } = c, reach = depths(c), room = [W - reach[0] - reach[1], D - reach[2] - reach[3]], kind = r() < 0.36 && room[0] > 32 && room[1] > 25 ? 'many' : 'one', run = r() < 0.28;
    c.fm.fill(run ? ICE : RUBBER); c.wm.fill(r.pick([BLOCK, BLOCK, WHITE])); c.cm.fill(DECK);
    const spots = [];
    if (kind === 'one') {
      // (seats along one side of it, if that leaves enough ice)
      const s0 = r.int(0, 3), seats = room[s0 >> 1] > 42 ? s0 : room[1 - (s0 >> 1)] > 42 ? s0 ^ 2 : -1, m = [0, 1, 2, 3].map((s) => reach[s] + r.int(3, 5) + (s === seats ? 11 : 0));
      const x0 = m[0], x1 = W - m[1], z0 = m[2], z1 = D - m[3], R = Math.min(14, Math.floor(Math.min(x1 - x0, z1 - z0) / 3));
      boards(c, r, x0, z0, x1, z1, R, r.int(3, 5)); icing(c, r, x0, z0, x1, z1); spots.push([x0, z0, x1, z1]);
      // benches going up behind the boards, for whoever wants to look at the wall
      const s = seats, rows = 4, a0 = (s < 2 ? z0 : x0) + 2, a1 = (s < 2 ? z1 : x1) - 2;
      if (s >= 0) for (let t = a0; t < a1; t++) for (let q = 0; q < rows * 2; q++) {
        if ((t - a0) % 26 > 22) continue;   // (a way through)
        const k = (s === 0 ? x0 : s === 1 ? x1 - 1 : s === 2 ? z0 : z1 - 1) + (s & 1 ? 3 + q : -3 - q), x = s < 2 ? k : t, z = s < 2 ? t : k, i = c.i(x, z);
        if (!c.inb(x, z) || c.keep[i]) continue;
        c.F[i] = base + 0.4 * (rows - (q >> 1)); c.fm[i] = (q >> 1) & 1 ? CONCRETE : BOARDS; c.wm[i] = CONCRETE;
      }
    } else {
      const w = r.int(20, 26), d = r.int(15, 19), gap = r.int(3, 4);
      for (let z = reach[2] + 2; z + d < D - reach[3] - 1; z += d + gap) for (let x = reach[0] + 2; x + w < W - reach[1] - 1; x += w + gap) { boards(c, r, x, z, x + w, z + d, 5, 2); icing(c, r, x, z, x + w, z + d); spots.push([x, z, x + w, z + d]); }
    }
    for (const [x0, z0, x1, z1] of spots) {
      if (kind === 'one' || r() < 0.12) for (let k = 0; k < 30; k++) if (stand(c, r, 'resurfacer', r.int(x0 + 4, x1 - 10), r.int(z0 + 4, z1 - 10), r.int(0, 3), base)) break;
      for (let k = kind === 'one' ? r.int(2, 5) : r.int(0, 2); k > 0; k--) goal(c, r, base, 4, 1.2, [x0 + 3, z0 + 3, x1 - 3, z1 - 3]);
    }
    for (let k = 0; k < 8 * c.zd.bw * c.zd.bh; k++) stand(c, r, r.pick(['bench', 'bench', 'lockers']), r.int(2, W - 4), r.int(2, D - 4), r.int(0, 3), base, r() < 0.5);
    // the lamps hang over the ice, in rows; in some halls there is one row left, or one lamp
    const left = r.weighted([['all', 46], ['row', 34], ['one', 20]]);
    for (const [x0, z0, x1, z1] of spots) {
      const long = x1 - x0 >= z1 - z0, nu = Math.max(2, Math.round((long ? x1 - x0 : z1 - z0) / 10)), nv = Math.max(1, Math.round((long ? z1 - z0 : x1 - x0) / 11)), keep = r.int(0, nv - 1), last = r.int(0, nu - 1);
      for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) {
        const a = (u + 0.5) / nu, b = (v + 0.5) / nv, on = left === 'all' ? undefined : v === keep && (left === 'row' || u === last);
        c.panel(Math.round(x0 + (long ? a : b) * (x1 - x0)), Math.round(z0 + (long ? b : a) * (z1 - z0)), { size: long ? [6, 2] : [2, 6], E: 0.95, col: r() < 0.9 ? 0 : 2, dead: on === undefined ? undefined : !on, stay: on === true && left === 'one' });
      }
    }
    for (let k = 0; k < 5 * c.zd.bw * c.zd.bh; k++) c.panel(r.int(3, W - 3), r.pick([3, D - 4]), { E: 0.5, dead: r() < 0.6 ? true : undefined });
  },
};

// ------------------------------------------------------------------------------------------
// A bowling alley: a room for putting on shoes, and lanes, seventy or ninety metres of them where eighteen would do. The lamps over them
// give out on the way. At the far end, each in a slot of light, the pins, standing (skittles.js: what is loose here can be knocked
// over, and a ball that is walked into goes all the way). Behind them is a passage, and that is how you go on.
// ------------------------------------------------------------------------------------------
const PIN = 3, BOWL = 4;   // kinds of `toys` (skittles.js; toys.js has the first three)
const toy = (c, x, z, y, kind, colour = 0) => c.toys.push(c.gx0 / 2 + x, y, c.gz0 / 2 + z, kind, colour);
SPORTS.alley = {
  H: (r) => r.pick([3.0, 3.2, 3.6]),
  gen(c, r) {
    const { W, D, base } = c, turn = D > W, L = turn ? D : W, X = turn ? W : D, reach = depths(c), flip = r() < 0.5;
    // u: from the shoes to the pins; v: across
    const at = (u, v) => { const a = flip ? L - u : u; return turn ? [v, a] : [a, v]; }, cell = (u, v) => { const [x, z] = at(u, v); return c.i(x, z); };
    const side = turn ? [2, 3, 0, 1] : [0, 1, 2, 3], head = reach[side[flip ? 1 : 0]], tail = reach[side[flip ? 0 : 1]], a0 = reach[side[2]] + 3, a1 = X - reach[side[3]] - 2;
    const n = Math.floor((a1 - a0 - 1) / 3), v0 = a0 + ((a1 - a0 - 1 - 3 * n) >> 1), v1 = v0 + 3 * n + 1, foul = Math.max(26, head + 17), deck = L - Math.max(13, tail + 9), carpet = r.pick([CARPET, CARPET, VINYL]), mask = r.pick([COURT, PADS, TRACK, WHITE]);
    c.fm.fill(carpet); c.wm.fill(r.pick([PAPER, WHITE, BLOCK])); c.cm.fill(r.pick([WHITE, DECK]));
    for (let v = v0; v < v1; v++) for (let u = foul - 9; u < deck + 4; u++) {
      const i = cell(u, v);
      if (u < foul) { c.fm[i] = BOARDS; continue; }
      if ((v - v0) % 3) c.fm[i] = BOARDS; else { c.F[i] = base - STEP; c.fm[i] = CONCRETE; c.wm[i] = CONCRETE; }
      if (u === deck - 1) c.wm[i] = mask;
      if (u >= deck) { c.C[i] = base + 1.1; c.cm[i] = WHITE; c.wm[i] = WHITE; if (!((v - v0) % 3)) c.setSolid(...at(u, v)); }   // (nobody gets through there)
    }
    // what is left standing at the end of each
    for (let k = 0; k < n; k++) {
      const m = v0 + 3 * k + 2, what = r();
      const set = (u, some = 1) => { for (let row = 0; row < 4; row++) for (let j = 0; j <= row; j++) if (some === 1 || r() < some) { const [x, z] = at(u + row * 0.528, m + (j - row / 2) * 0.61); toy(c, (x) / 2, (z) / 2, base, PIN); } };
      if (what < 0.8) set(deck + 0.6); else if (what < 0.92) set(deck + 0.6, 0.3); else for (let q = 0; q < 26; q++) { const [x, z] = at(deck + 0.4 + r() * 2.8, m - 0.85 + 1.7 * r()); toy(c, x / 2, z / 2, base, PIN); }
      // (and here and there one of them where it has no business)
      if (r() < 0.16) { const [x, z] = at(r.range(foul + 24, deck - 14), m + r.range(-0.4, 0.4)); toy(c, x / 2, z / 2, base, PIN); }
      if (r() < 0.05) set(r.int(foul + 30, deck - 20));
      if (r() < 0.4) { const [x, z] = at(foul + r.range(-5, 5), m + r.range(-0.35, 0.35)); toy(c, x / 2, z / 2, base, BOWL, r.int(0, 5)); }
      const [x, z] = at(deck + 1, m);
      c.light(Math.round(x) - 1, Math.round(z) - 1, 2, 2, { ghost: true, y: base + 0.92, E: 2.1, col: 1 });
      if (k % 2 === 0 && k + 1 < n) {   // the balls come back between two lanes, and over them hang the two screens the score was on
        const v = v0 + 3 * k + 3, d = SIDES[turn ? (flip ? 3 : 2) : flip ? 1 : 0], A = at(foul - 8, v), Q = at(foul - 4, v + 0);
        if (!c.anyKeep(Math.min(A[0], Q[0]) - 2, Math.min(A[1], Q[1]) - 2, Math.max(A[0], Q[0]) + 3, Math.max(A[1], Q[1]) + 3)) {
          piece(c, 'ballreturn', A, Q, d, base, 0.7, BOARDS);
          for (let u = foul - 8; u <= foul - 4; u++) c.F[cell(u, v)] = base + 0.7;
          const S0 = at(foul - 6, v - 2), S1 = at(foul - 6, v + 2);
          c.props.push({ name: 'scores', x: Math.min(S0[0], S1[0]) + c.gx0, z: Math.min(S0[1], S1[1]) + c.gz0, w: turn ? 5 : 1, d: turn ? 1 : 5, yaw: Math.atan2(d[0], d[1]), y: base + c.H, h: c.H - 2.1 });
        }
      }
    }
    for (let v = v0 - 1; v < v1; v += 3) for (let u = foul + 12; u < deck - 8; u += r.int(30, 60)) if (r() < 0.05) c.dd[cell(u, v)] = 0;
    // where they sat, and where the shoes were
    for (let v = v0 + 1; v + 5 < v1; v += 6) for (const u of [foul - 12, foul - 15]) if (r() < 0.85) { const p = at(u, v), q = at(u, v + 4); stand(c, r, 'chairs', Math.min(p[0], q[0]), Math.min(p[1], q[1]), (turn ? 2 : 0) + ((u === foul - 12) === flip ? 0 : 1), base, false, 5); }
    for (let k = 0, racks = 0; k < 30; k++) { const [x, z] = at(r.int(2, foul - 12), r.int(2, X - 5)), what = racks < 3 ? 'shoes' : r.pick(['bench', 'lockers']); if (stand(c, r, what, x, z, r.int(0, 3), base, true) && what === 'shoes') racks++; }
    for (let v = r.int(4, 7); v < X - 2; v += 7) for (let u = 4; u < foul - 3; u += 7) c.panel(...at(u, v), { E: 0.75, stay: u > 10 && r() < 0.6 || undefined, col: 1 });
    const fade = foul + (deck - foul) * r.range(0.22, 0.5);
    for (let u = foul + 4; u < deck - 5; u += 9) for (let v = v0 + 4; v < v1 - 2; v += 9) c.panel(...at(u, v), { size: turn ? [4, 2] : [2, 4], E: 0.62, col: 1, dead: r() < 0.12 + (u - foul) / (fade - foul) * 0.8, flick: u > fade * 0.8 && r() < 0.3 });
    for (const v of [v0 - 3, v1 + 2]) for (let u = foul + 8; u < deck - 6; u += 24) c.panel(...at(u, Math.max(2, Math.min(X - 3, v))), { size: [1, 1], E: 0.3, dead: r() < 0.55 });
    for (let v = 6; v < X - 4; v += 12) c.panel(...at(deck + 7, v), { E: 0.3, dead: r() < 0.7 });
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
    // (the last square on the far sides is half wall: a way along there would be too narrow for a body)
    for (let j = 0; j < n; j++) if ((j % M === M - 1 || j >= n - M) && !kept[j]) for (const o of occ) o[j] = 2;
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
    // ---- pipes under the ceiling, along whatever wall a corridor has, for as long as it goes on
    levels.forEach((f, k) => {
      const O = (x, z) => x >= 1 && z >= 1 && x < M && z < N && occ[k][x + z * M] === 1 && shaft[x + z * M] < 0 && !kept[x + z * M];
      for (const ax of [0, 1]) for (let v = 1; v < (ax ? M : N) - 1; v++) for (const sg of [-1, 1]) {
        const at = (u, w) => (ax ? [w, u] : [u, w]), run = (u) => O(...at(u, v)) && !O(...at(u, v + sg)) && occ[k][at(u, v + sg)[0] + at(u, v + sg)[1] * M] !== 1;
        for (let u = 1; u < (ax ? N : M) - 1; u++) {
          if (!run(u)) continue;
          let e = u; while (run(e)) e++;
          if (e - u >= 4 && r() < 0.6) for (let a = u; a < e; a += 4) {
            const b = Math.min(e, a + 4), q = 2 * v + (sg > 0 ? 1 : 0), [p0, p1] = [at(2 * a, q), at(2 * b - 1, q)];
            piece(c, 'pipes' + (((ax ? sg > 0 : sg < 0) ? a === u : b === e) + 2 * ((ax ? sg > 0 : sg < 0) ? b === e : a === u)), p0, p1, ax ? [-sg, 0] : [0, -sg], f, 0, null);
          }
          u = e;
        }
      }
    });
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
const DEEP = 6.4, ROWS = DEEP / 0.4;
const PLOT = 22;                                     // the house and a metre or two round it, in cells
const at0 = (4 * B - PLOT) >> 1;
const finalMap = (dir) => (u, v) => (dir === 2 ? [at0 + u, at0 + v] : dir === 3 ? [at0 + u, at0 + PLOT - 1 - v] : dir === 0 ? [at0 + v, at0 + u] : [at0 + PLOT - 1 - v, at0 + u]);
export const FINAL_HOUSE = { ground: -DEEP, plan: (dir) => litPlan(dir, finalMap(dir)) };
SPORTS.final = {
  H: () => 16,
  gen(c, r) {
    const { W, D, base } = c;
    c.ring(6);
    const dist = distField(W, D, c.keep, true), lawn = base - DEEP;
    c.wm.fill(BLOCK);
    for (let i = 0; i < W * D; i++) if (!c.keep[i]) {
      const n = Math.min(ROWS, Math.floor((dist[i] - 1) / 2) + 1);
      c.F[i] = base - 0.4 * n; c.fm[i] = n < ROWS ? CONCRETE : TURF; c.wm[i] = CONCRETE;
    }
    scribble(c, r, 45, 42, 42, W - 42, D - 42);
    const dir = c.world.exitSpot(c.zd.bx, c.zd.bz).dir, P = finalMap(dir);
    // (nothing painted where the house is)
    const [gx, gz] = [c.gx0 + at0, c.gz0 + at0];
    c.marks = c.marks.filter((m) => Math.max(m.x0, m.x1) < gx || Math.min(m.x0, m.x1) > gx + PLOT || Math.max(m.z0, m.z1) < gz || Math.min(m.z0, m.z1) > gz + PLOT);
    litHouse(c, P, lawn, { roof: ROOF, sky: c.pal.ceil, plaster: PAPER, soffit: WHITE, siding: CLAP, floor: CARPET, path: CONCRETE, lamp: 5 });
    // a few of the floodlights still work, up over the terraces
    for (let k = 0; k < 28; k++) {
      const a = k / 28 * 2 * Math.PI, R = 0.41 * W;
      c.panel(Math.round(W / 2 + R * Math.cos(a)), Math.round(D / 2 + R * Math.sin(a)), { size: [2, 2], E: 0.5, dead: r() < 0.6, flick: r() < 0.3, stay: false });
    }
  },
};

for (const n of ['weights', 'lockers', 'passages', 'courts', 'stadium', 'trampolines', 'rink', 'alley']) SPORTS[n].gen = noted(SPORTS[n].gen);
