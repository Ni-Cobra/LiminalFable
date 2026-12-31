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
//   alley     bowling lanes that go on for seventy metres, into the dark: seldom
//   final     the biggest stadium there is, dark, and in the middle of the grass a house (arch-estate.js)
//             with every light on: the way out, which is the way into the playground, and some of that has got out
//
// `service` works on a grid of 1 m (two cells), so that anything it leaves open is wide enough for a body.
import { piece } from './setpieces.js';
import { relief } from './relief.js';
import { litHouse, litPlan, HOME } from './arch-estate.js';
import { noted } from './threshold.js';
import { hash, frand, vnoise, makeRng } from './rng.js';
import { planRoof, lampsOf } from './stadium-roof.js';
import { B, CELL, STEP, LAYER, SIDES, distField, walkable } from './genlib.js';

export const SPORTS = {};

// textures.js: the level's own layers
export const RUBBER = 0, TURF = 1, BOARDS = 2, SAND = 3, PANEL = 4, BLOCK = 6, TRACK = 7, CLAP = 11, MAT = 12, PLY = 13, TILE = 14;
export const ROOF = 16, DECK = 17, VINYL = 18, PANEL2 = 19, CARPET = 20, PAPER = 21, CONCRETE = 22, COURT = 23;
const WHITE = LAYER.PLASTER;

const q2 = (v) => Math.round(v / STEP) * STEP;

// ------------------------------------------------------------------------------------------
// The lie of the land. In squares of 4x4 blocks: some are one stadium, some hold a stadium of 3x3 and
// what is left round it, some have a bowling alley along one row; the rest, 2x2 blocks at a time, is rooms and gym. Gym comes up
// where a slow noise is high (a chasm a hundred metres across, now and then), in one group of its own in about half the squares, and
// in one in every region of 8x8 whatever else happens, so that the way to the other floors is never far. It is a good quarter of all blocks.
// The square you wake in has a stadium of 3x3 with the block of the start at a corner of it. Gym blocks are zones of their own, with nothing in them but the doorways
// of their neighbours: what is there is rock (rock.js).
// ------------------------------------------------------------------------------------------
const ROOMS = [['weights', 24], ['lockers', 22], ['passages', 26], ['service', 18], ['courts', 12]];
export function sportsPlan(world, bi, bj) {
  const X = Math.floor(bi / 4), Z = Math.floor(bj / 4), key = X + ',' + Z, all = (world.plans = world.plans || new Map());
  let P = all.get(key);
  if (!P) all.set(key, (P = lay(world, X * 4, Z * 4)));
  return P[bi - X * 4 + (bj - Z * 4) * 4];
}
// the group of 2x2 blocks that is gym whatever else happens, one to a region (never in the square of the exit)
function chasm(world, x0, z0) {
  const n = world.rg, rx = Math.floor(x0 / n), rz = Math.floor(z0 / n), h = hash(world.seed, rx, rz, 617), e = sportsExit(world, rx, rz);
  const out = ((e[0] - rx * n) >> 2) + ((e[1] - rz * n) >> 1), [sx, sz] = world.startBlock;   // (which square of the four: not the exit's,
  const home = !world.L && Math.floor(sx / n) === rx && Math.floor(sz / n) === rz ? ((sx - rx * n) >> 2) + 2 * ((sz - rz * n) >> 2) : -1;   // nor, on floor 0, the start's)
  let k = (out + 1 + h % 3) % 4;
  while (k === home || k === out) k = (k + 1) % 4;
  return x0 === rx * n + 4 * (k & 1) && z0 === rz * n + 4 * (k >> 1) ? [2 * ((h >>> 8) & 1), 2 * ((h >>> 9) & 1)] : null;
}
function lay(world, x0, z0) {
  const r = makeRng(hash(world.seed, x0, z0, 611)), out = new Array(16).fill(null);
  const put = (x, z, w, d, arch) => { const p = { bx: x0 + x, bz: z0 + z, bw: w, bh: d, arch }; for (let b = z; b < z + d; b++) for (let a = x; a < x + w; a++) out[a + b * 4] = p; };
  if (world.isExit(x0, z0)) { put(0, 0, 4, 4, 'final'); return out; }
  const [sx, sz] = world.startBlock, home = !world.L && sx >= x0 && sz >= z0 && sx < x0 + 4 && sz < z0 + 4, k = r();
  const deep = chasm(world, x0, z0);
  if (!home && !deep && k < 0.08) { put(0, 0, 4, 4, 'stadium'); return out; }
  if (!home && !deep && k < 0.25) put(r.int(0, 1), r.int(0, 1), 3, 3, 'stadium');
  // (where they wake: the block of the start is at a corner of the field, so that the length of it is in front of them)
  if (home) put([0, 1, 0, 1][sx - x0], [0, 1, 0, 1][sz - z0], 3, 3, 'stadium');
  // a bowling alley needs three or four blocks in a row, clear of the group that is gym
  if (!home && !out.some((q) => q) && r() < 0.24) {
    const up = r() < 0.5, k = deep ? 2 - deep[up ? 0 : 1] + r.int(0, 1) : r.int(0, 3), n = r() < 0.55 ? 4 : 3, o = r.int(0, 4 - n);
    put(up ? k : o, up ? o : k, up ? 1 : n, up ? n : 1, 'alley');
  }
  // and in many squares one more group of it, so that few walks are all rooms
  const more = r() < 0.65 ? [2 * r.int(0, 1), 2 * r.int(0, 1)] : null;
  for (let b = 0; b < 4; b += 2) for (let a = 0; a < 4; a += 2) {
    // (gym only ever as whole groups: a shaft one block wide would be stopped up by the ground before its doors)
    const whole = [0, 1, 4, 5].every((q) => !out[a + b * 4 + q]), gym = whole && ((deep && deep[0] === a && deep[1] === b) || (more && more[0] === a && more[1] === b) || vnoise(world.seed + 613, (x0 + a) / 5.3, (z0 + b) / 5.3) > 0.6);
    const shape = r();
    if (whole && !gym && shape > 0.92) { put(a, b, 2, 2, r.weighted([['weights', 30], ['lockers', 26], ['passages', 44]])); continue; }
    for (let v = 0; v < 2; v++) for (let u = 0; u < 2; u++) {
      const x = a + u, z = b + v;
      if (out[x + z * 4]) continue;
      const w = !gym && u === 0 && shape < 0.3 && !out[x + 1 + z * 4] ? 2 : 1, d = !gym && v === 0 && shape > 0.62 && !out[x + (z + 1) * 4] ? 2 : 1;
      // (seldom the same again next door)
      const by = new Set([out[x - 1 + z * 4], out[x + 1 + z * 4], out[x + (z - 1) * 4], out[x + (z + 1) * 4]].map((q) => q && q.arch));
      put(x, z, w, d, gym ? 'climbing' : r.weighted(ROOMS.map(([n, p]) => [n, by.has(n) ? p * 0.2 : p])));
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
const UNDER = { alley: 0.4, stadium: 5.2, final: 7.2, service: 8.4, lockers: 0.4, weights: 0.4, passages: 0.4, courts: 0.4 }, OVER = { service: 11.4 };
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
// What a face of the gym is covered with: { finish: its layer, paint: which of PAINTS (gympieces.js) }. kind: what it is of; style: numbers that are the same
// all over a part of it (rock.js `style`); v: one of its own, 0..1. Every part has a colour of its panels, and one or two more for a facet here and there
const SCHEMES = [[0, 2, 1], [0, 3, 1], [6, 5, 0], [0, 4, 6], [1, 0, 3], [0, 5, 1], [0, 8, 6], [6, 2, 0], [0, 7, 3]];
export function rockFinish(kind, style, v = 0) {
  const [base, one, two] = SCHEMES[Math.floor(style.scheme * SCHEMES.length)], f = style.floor;
  switch (kind) {
    case 'floor': return { finish: f < 0.42 ? MAT : f < 0.8 ? VINYL : BOARDS };
    case 'mat': case 'top': return { finish: MAT };
    case 'deck': case 'landing': return { finish: f < 0.8 ? VINYL : BOARDS };
    case 'ceiling': return { finish: DECK, paint: 9 };
    case 'wall': return { finish: PANEL, paint: base, set: { way: 'shell' } };
    case 'facet': return v < 0.06 ? { finish: PLY } : { finish: PANEL, paint: v < 0.7 ? base : v < 0.89 ? one : two };
    case 'side': return v < 0.14 ? { finish: PLY } : { finish: PANEL, paint: v < 0.8 ? one : base };
    case 'boulder': return v < 0.08 ? { finish: PLY } : { finish: PANEL, paint: v < 0.5 ? base : one };
    case 'volume': return v < 0.22 ? { finish: PLY } : { finish: PANEL, paint: v < 0.75 ? one : 7 };
    case 'fascia': return { finish: PANEL, paint: one };
    default: return { finish: PLY };   // (under the decks: bare plywood)
  }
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
  chairs: [5, 1, 0.8], shoes: [5, 1, 1.5],
  cart: [3, 2, 1.0], vault: [3, 2, 1.15], mats: [4, 3, 0.6], scoreboard: [6, 1, 2.0], beam: [8, 1, 0.95],
  gymrack: [3, 1, 1.1], gymstack: [3, 2, 1.02], gymhorse: [3, 2, 1.15], gymbin: [2, 2, 0.95], gymscrub: [2, 3, 1.1], gymcouch: [4, 2, 0.75],
  rack: [3, 1, 1.35], vending: [2, 2, 1.9],
};
// What hangs on a wall (models-gym.js): [how high up its foot, how tall]; null: from the floor to the ceiling, or (ducts) under it
const WALLS = {
  gymboard: [2.0, 1.2], gymaid: [1.15, 0.4], gymstretcher: [0.8, 0.8], gymhose: [0.5, 1.15], gymext: [0.4, 1.3], gymstencil: [1.05, 0.5],
  gymrun: [0, 2.2], gymfuses: null, gymvalves: null, gymduct: null,
};
// Hang `count` of them, each `n` cells long, wherever there is that much wall by floor at height f, within [x0, z0, x1, z1)
function hang(c, r, name, n, count, f = c.base, box = [1, 1, c.W, c.D]) {
  const hung = c.hung || (c.hung = new Set()), spaces = [c, ...c.decks], [x0, z0, x1, z1] = box;
  // (what stands on the floor is solid as high as it is, and is no wall: nothing is hung on the back of a machine)
  const furniture = (u, v) => c.props.some((p) => p.floor != null && u >= p.x - c.gx0 && v >= p.z - c.gz0 && u < p.x - c.gx0 + p.w && v < p.z - c.gz0 + p.d);
  for (let t = 0; count > 0 && t < 120 + 60 * count; t++) {
    const s = r.int(0, 3), ax = s < 2 ? 0 : 1, az = 1 - ax, x = r.int(x0, x1 - 1), z = r.int(z0, z1 - 1), [dx, dz] = SIDES[s];
    let ok = true, low = 0, hi = 0, top = 1e9;
    for (let k = 0; k < n && ok; k++) {
      const u = x + ax * k, v = z + az * k;
      if (u < 1 || v < 1 || u >= x1 || v >= z1 || u + dx < 0 || v + dz < 0 || u + dx >= c.W || v + dz >= c.D) { ok = false; break; }
      const i = c.i(u, v), j = c.i(u + dx, v + dz), q = spaces.find((q) => Math.abs(q.F[i] - f) < 0.01);
      if (!q || c.keep[i] || hung.has(`${u},${v},${f}`) || (q.hold && q.hold[i]) || furniture(u + dx, v + dz)) { ok = false; break; }
      top = Math.min(top, q.C[i] - f);
      const [y, h] = WALLS[name] || (name === 'gymduct' ? [q.C[i] - f - 0.42, 0.4] : [0.4, q.C[i] - f - 0.4]);
      low = y; hi = y + h;
      if (hi > q.C[i] - f + 0.001 || spaces.some((p) => p.F[j] < f + hi && p.C[j] > f + low)) ok = false;
    }
    if (!ok || (!WALLS[name] && (top > 5 || top < 2.3))) continue;
    for (let k = 0; k < n; k++) hung.add(`${x + ax * k},${z + az * k},${f}`);
    const base = name === 'gymfuses' || name === 'gymvalves' || name === 'gymrun' ? f : f + low;
    piece(c, name, [x, z], [x + ax * (n - 1), z + az * (n - 1)], [-dx, -dz], base, name === 'gymrun' ? 2.2 : name === 'gymfuses' || name === 'gymvalves' ? top : hi - low, null);
    count--;
  }
}
// what is on the walls of any room of the building: now and then something for when somebody got hurt, or something was on fire
function fixtures(c, r, f = c.base, more = 1) {
  const big = c.zd.bw * c.zd.bh;
  hang(c, r, 'gymext', 1, Math.round(2 * big * more), f);
  hang(c, r, 'gymaid', 1, Math.round(r.int(0, 2) * big * more), f);
  hang(c, r, 'gymhose', 2, Math.round(r.int(0, 2) * big * more), f);
  if (r() < 0.45) hang(c, r, 'gymstretcher', 5, big, f);
}
// which of its ways a room is (by its own hash: what the rest of it is stays as it was)
const variant = (c, n) => hash(c.zd.seed, 0, 0, 3301) % n;
const dressing = (c) => makeRng(hash(c.zd.seed, 0, 0, 3311));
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
// strew pieces about the floor at height y of a rectangle. What is put away when it is not used is put against a wall, if one can be found
const STORED = new Set(['mats', 'gymstack', 'dumbbells', 'gymrack', 'gymbin']);
function strew(c, r, names, count, y, x0 = 3, z0 = 3, x1 = c.W - 3, z1 = c.D - 3) {
  for (let k = 0, tries = 0; k < count && tries < count * 14; tries++) {
    const name = r.pick(names);
    let put = false;
    for (let t = 0; STORED.has(name) && !put && t < 40; t++) put = stand(c, r, name, r.int(x0 - 2, x1 + 1), r.int(z0 - 2, z1 + 1), r.int(0, 3), y, true);
    if (put || stand(c, r, name, r.int(x0, x1), r.int(z0, z1), r.int(0, 3), y)) k++;
  }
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
// Its roof (stadium-roof.js), and the floodlights that hang from the structure of it. p: how many of them work
function roofOver(c, p, kinds, o) {
  const r = makeRng(hash(c.zd.seed, 0, 0, 3321));
  c.roof = planRoof(c, r, kinds);
  for (const [x, z, y] of lampsOf(c.roof)) c.light(x - 1, z - 1, 2, 2, { hung: y, E: 2.1, dead: r() < p ? undefined : true, ...(o ? o(r) : {}) });
}
SPORTS.stadium = {
  H: (r, lv, size) => (size > 9 ? r.pick([15, 17.4, 20]) : r.pick([12.2, 14, 16.4])),
  gen(c, r) {
    const { W, D, base } = c, main = r.pick(FIELD), home = c.zd.isStart;
    const kind = home ? 'flat' : r.weighted([['flat', 38], ['bowl', 27], ['dunes', main === BOARDS || main === COURT ? 0 : 24], ['trenches', 11]]);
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
        h[x + z * W] = c.keep[x + z * W] ? 0 : Math.max(0, (v - 0.34) * tall * 2);
      }
      walkable(h, W, D);
      for (let i = 0; i < W * D; i++) c.F[i] = base + q2(h[i]);
      relief(c, () => true, h.map((v) => base + v));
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
    // (where they wake there is one thing out on the field at most)
    const odd = home ? [r.pick(['goals', 'alone', 'none'])] : r.shuffle(kind === 'flat' ? ['stand', 'stand', 'hurdles', 'goals', 'alone'] : ['hurdles', 'goals', 'alone', 'alone']).slice(0, r() < 0.6 ? 1 : 2);
    if (odd.includes('stand')) for (let k = 0, n = c.props.length; k < 30; k++) { const was = c.F.slice(); bleacher(c, r, r.int(4, Math.min(8, Math.floor((c.H - 2.4) / 0.4)))); if (c.F.some((f, i) => f !== was[i]) || c.props.length > n) break; }
    if (odd.includes('goals')) for (let k = r.pick([1, 1, 2]), n = c.props.length, t = 0; c.props.length < n + k && t < 60; t++) goal(c, r, pit, here);
    if (odd.includes('alone')) for (let t = 0; t < 60; t++) if (stand(c, r, r.pick(['bench', 'bench', 'scoreboard', 'vault', 'cart', 'treadmill']), r.int(here[0], here[2]), r.int(here[1], here[3]), r.int(0, 3), pit)) break;
    if (odd.includes('hurdles')) {   // a row of them, from one end nearly to the other, and nobody could get up any speed between them
      const s = r.int(0, 3), gap = r.int(5, 9), v = r.int(s < 2 ? here[1] : here[0], s < 2 ? here[3] : here[2]);
      for (let u = 6; u < (s < 2 ? W : D) - 6; u += gap) stand(c, r, 'hurdle', s < 2 ? u : v, s < 2 ? v : u, s, pit);
    }
    if (main === SAND || main === TRACK || r() < 0.25) for (let k = r.int(1, 2); k > 0; k--) steps(c, r);
    roofOver(c, c.zd.lightP);
    if (home) wake(c);
  },
};
// Where somebody wakes in the stadium: a few metres in from the walls of the corner the block of the start is at, looking across to the far one
function wake(c) {
  const { W, D, zd, base } = c, [sx, sz] = c.world.startBlock;
  const x = sx - zd.bx < zd.bw / 2 ? (sx - zd.bx) * B + 9 : (sx - zd.bx + 1) * B - 10, z = sz - zd.bz < zd.bh / 2 ? (sz - zd.bz) * B + 9 : (sz - zd.bz + 1) * B - 10;
  c.spawn = { x: (c.gx0 + x + .5) * CELL, z: (c.gz0 + z + .5) * CELL, y: base, yaw: Math.atan2(-(W / 2 - x), -(D / 2 - z)) };
}
// The way somebody went, over the field: from near a wall out to the middle, and there it stops. Or it turns, further out, and comes back
function steps(c, r) {
  let x = r.int(6, c.W - 7), z = r() < 0.5 ? 6 : c.D - 7;
  if (r() < 0.5) [x, z] = [Math.min(c.W - 7, z), Math.min(c.D - 7, x)];
  const X = c.W * r.range(0.35, 0.65), Z = c.D * r.range(0.35, 0.65), back = r() < 0.35;
  let a = Math.atan2(Z - z, X - x), n = Math.min(110, Math.round(Math.hypot(X - x, Z - z) / 1.3)), foot = 1;
  const go = (k, to) => {
    for (; k > 0; k--, foot = -foot) {
      x += 1.3 * Math.cos(a); z += 1.3 * Math.sin(a); a += r.range(-0.07, 0.07) + (to ? 0 : 0.045 * Math.sin(Math.atan2(Z - z, X - x) - a) * 4);
      const u = x - foot * 0.2 * Math.sin(a), v = z + foot * 0.2 * Math.cos(a), t = a + foot * 0.12, i = c.i(Math.floor(u), Math.floor(v));
      if (!c.inb(Math.floor(u), Math.floor(v)) || ![SAND, TRACK, TURF].includes(c.fm[i])) continue;
      const p = (q) => [c.gx0 + u + q * Math.cos(t), c.gz0 + v + q * Math.sin(t)], [ax, az] = p(-0.24), [bx, bz] = p(0.26), [ox, oz] = p(-0.27), [hx, hz] = p(-0.1);
      c.marks.push({ x0: (ax + bx) / 2, z0: (az + bz) / 2, x1: bx, z1: bz, w: 0.1, colour: 0x17120a, lift: 1, soft: true }, { x0: ox, z0: oz, x1: hx, z1: hz, w: 0.078, colour: 0x17120a, lift: 1, soft: true });
    }
  };
  go(n, false);
  if (back) { a += Math.PI; x += Math.sin(a) * 1.6; z -= Math.cos(a) * 1.6; go(Math.round(n * r.range(0.4, 0.8)), true); }
}
// a goal, facing nothing in particular: only its two posts are in the way
function goal(c, r, y, box) {
  const s = r.int(0, 3), n = r.pick([6, 10, 10, 14]), w = s < 2 ? 3 : n, d = s < 2 ? n : 3, h = 2.2;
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
    const kind = r.weighted([['mixed', 40], ['one', 22], ['alcoves', H > 5.5 ? 0 : 32], ['away', 16]]);
    if (kind === 'alcoves') alcoves(c, r, big, s < 2);
    else if (kind === 'away') putAway(c, r, big, s);
    else {
      // (`one`: somebody ordered three hundred of the same, and they all face the wall)
      const same = kind === 'one' ? r.pick(['treadmill', 'treadmill', 'bike', 'bike', 'press', 'legpress']) : null, t0 = r.int(3, 6), step = r.int(3, 5), side = r.int(2, 3);
      for (let v = r.int(4, 6); v < across - 6;) {
        const name = same || r.pick(big), [n, deep] = KIT[name], gap = same ? side : r.int(2, 3);
        for (let t = same ? t0 : r.int(3, 6); t + n < along - 3; t += n + gap) if (same || r() < 0.86) stand(c, r, name, s < 2 ? v : t, s < 2 ? t : v, s, base);
        v += deep + (same ? step : r.int(3, 5));
      }
    }
    if (kind === 'mixed') strew(c, r, ['dumbbells', 'dumbbells', 'bench', 'box', 'mats', 'gymrack', 'gymhorse', 'gymbin', 'gymstack'], 7 * c.zd.bw * c.zd.bh, base);
    else if (kind === 'one') strew(c, r, ['gymbin', 'gymrack', 'gymscrub'], r.int(0, 2), base);
    const d = dressing(c), many = c.zd.bw * c.zd.bh;
    hang(c, d, 'gymboard', 5, d.int(1, 2) * many);
    hang(c, d, 'gymstencil', d.int(5, 10), d.int(0, 3) * many);
    hang(c, d, 'gymduct', 12, H < 4 ? d.int(0, 3) * many : 0);
    fixtures(c, d);
    c.lightGrid(r, r.pick([7, 8, 9]), r.pick([7, 8, 9]), c.zd.lightP);
  },
};

// Everything has been pushed up to one end, as tight as it goes, and over the rest of the floor are the shapes of where it stood
function putAway(c, r, names, s) {
  const along = s < 2 ? c.D : c.W, across = s < 2 ? c.W : c.D, at = (v, t) => (s < 2 ? [v, t] : [t, v]), far = s & 1, to = (v, d = 0) => (far ? across - v - d : v);
  for (let v = 3; v < across * 0.3; v += 4) for (let t = r.int(3, 5); t < along - 6;) {
    const name = r.pick([...names, 'gymstack', 'gymhorse', 'mats', 'vault']), [n, deep] = KIT[name];
    stand(c, r, name, ...at(to(v + r.int(0, 1), deep), t), r.int(s < 2 ? 0 : 2, s < 2 ? 1 : 3), c.base);
    t += n + r.int(0, 2);
  }
  for (let v = Math.round(across * 0.42); v < across - 7; v += 8) for (let t = 4; t < along - 6; t += 5) if (r() < 0.8) {
    const [x0, z0] = at(to(v, 4), t), [x1, z1] = at(to(v, 4) + 4, t + 2), col = 0x3c3a36;
    stroke(c, x0, z0, x1, z0, 0.05, col); stroke(c, x1, z0, x1, z1, 0.05, col); stroke(c, x1, z1, x0, z1, 0.05, col); stroke(c, x0, z1, x0, z0, 0.05, col);
  }
  strew(c, r, ['gymscrub', 'gymbin', 'bench'], r.int(1, 3), c.base);
}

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
    const { W, D, base } = c, rooms = [], kind = r.weighted([['plan', 56], ['banks', 24], ['stalls', 20]]);
    c.fm.fill(r.pick([VINYL, TILE, TILE])); c.wm.fill(c.pal.wall);
    if (kind !== 'plan') {
      (kind === 'banks' ? banks : stalls)(c, r);
      const d = dressing(c), many = c.zd.bw * c.zd.bh;
      strew(c, d, ['gymbin'], d.int(1, 4) * many, base);
      hang(c, d, 'gymstencil', d.int(4, 9), d.int(1, 4) * many);
      fixtures(c, d, base, 0.6);
      return;
    }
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
    for (const q of rooms) fit(c, r, q, r.weighted([['lockers', 54], ['showers', 20], ['bare', 8], ['store', 8], ['laundry', 9], ['aid', 6]]));
    fixtures(c, dressing(c));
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
    // the showers themselves, down two of its walls, one gone here and there
    for (const s of w > d ? [2, 3] : [0, 1]) for (let t = 1; t + 3 < (s < 2 ? d : w); t += 3) {
      const [nx, nz] = SIDES[s ^ 1], at = (k, o) => (s < 2 ? [s ? x1 - 1 - o : x0 + o, z0 + t + k] : [x0 + t + k, s === 3 ? z1 - 1 - o : z0 + o]);
      if ([-1, 0, 1, 2].every((k) => c.sol(...at(k, -1)) && ok(...at(k, 0))) && c.C[c.i(...at(0, 0))] - base > 2.35 && r() < 0.88) piece(c, 'shower', at(0, 0), at(1, 1), [nx, nz], base, 2.3);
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
  } else if (kind === 'store') strew(c, r, ['mats', 'cart', 'vault', 'box', 'hurdle', 'beam', 'gymstack', 'gymrack', 'gymhorse'], 4, base, x0 + 2, z0 + 2, x1 - 2, z1 - 2);
  else if (kind === 'laundry') {   // where the towels went: bins of them in no order, and the rail the shirts were on
    strew(c, r, ['gymbin', 'gymbin', 'gymbin', 'rack', 'bench'], Math.max(3, Math.round(w * d / 24)), base, x0 + 1, z0 + 1, x1 - 1, z1 - 1);
  } else if (kind === 'aid') {     // a couch, and what else there was for somebody who had fallen
    floor(VINYL);
    strew(c, r, ['gymcouch'], w * d > 120 ? 2 : 1, base, x0 + 1, z0 + 1, x1 - 1, z1 - 1);
    strew(c, r, ['bench', 'gymbin'], 2, base, x0 + 1, z0 + 1, x1 - 1, z1 - 1);
    hang(c, r, 'gymaid', 1, 2, base, [x0, z0, x1, z1]);
    hang(c, r, 'gymstretcher', 5, 1, base, [x0, z0, x1, z1]);
  }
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
    // (what stands about in the passages themselves: what there is no room for behind the doors, or somewhere to sit and drink, or nothing but paint)
    const lies = variant(c, 3), about = [['gymstack', 'gymrack', 'gymbin', 'gymscrub', 'cart', 'lockers'], ['bench', 'bench', 'vending', 'gymbin', 'lockers'], ['bench', 'lockers', 'lockers', 'cart']][lies];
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
      rooms.push([inner, kind || r.weighted([['lockers', 24], ['studio', 20], ['store', 16], ['gym', 14], ['mats', 10], ['showers', 8], ['bare', 12], ['laundry', 7], ['aid', 5]])]);
    }
    for (const [q, k] of rooms) fit(c, r, q, k);   // (once all the doors are where they are)
    // along the passages: lamps in a row, a line or two on the floor, now and then lockers against the wall
    const run = (up, [a, b], len) => {
      const at = (t, v) => (up ? [v, t] : [t, v]), mid = (a + b) >> 1, gap = r.int(7, 10);
      for (let t = r.int(4, 8); t < len - 2; t += gap) if (r() < c.zd.lightP + 0.1) c.panel(...at(t, mid), { E: 0.8 });
      for (let k = 0; k < 9; k++) stand(c, r, r.pick(about), ...at(r.int(3, len - 6), r.pick([a, b - 1])), r.int(0, 3), base, true, 0);
      return at;
    };
    for (const q of xs) run(true, q, D);
    for (const q of zs) run(false, q, W);
    for (let k = r.int(0, 3); k > 0; k--) {   // a line that goes along one passage and then along another
      const [xa] = r.pick(xs), [za] = r.pick(zs), o = 0.7 + 0.35 * k, col = r.pick(PAINT), x = xa + o, z = za + o, [p, q] = [r.range(3, W - 3), r.range(3, D - 3)];
      stroke(c, p, z, x, z, 0.09, col, k); stroke(c, x, z, x, q, 0.09, col, k);
    }
    const d = dressing(c), many = c.zd.bw * c.zd.bh;
    hang(c, d, 'gymstencil', d.int(5, 9), (lies === 2 ? 14 : 2) * many);
    hang(c, d, 'gymduct', 12, d.int(0, 4) * many);
    if (lies === 0) { hang(c, d, 'gymrun', 8, d.int(2, 6) * many); hang(c, d, 'gymfuses', 2, d.int(1, 3) * many); }
    hang(c, d, 'gymboard', 5, d.int(0, 1) * many);
    fixtures(c, d, base, 1.3);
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
    const low = r.pick([2.6, 2.8, 3.2]), floor = r.pick([VINYL, RUBBER, CONCRETE]), RED = 0xa8322a, LONG = 19, WIDE = 15, fronts = [];
    const lies = variant(c, 3), stores = [];   // (0: courts that have become store rooms; 1: somebody has painted on the walls of the passages)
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
          // (the wall they play at: two red lines, a strip of tin along its foot, and where all the balls went)
          fronts.push([u, e, sg > 0 ? q1 - 1 : q0, sg]);
          const on = r() < (lit ? 0.85 : 0.2);
          for (const t of [4, 11]) for (const h of [5, 14]) c.panel(...at(u + t, q0 + h), { size: turn ? [2, 4] : [4, 2], E: 0.6, dead: on ? undefined : true });
          if (r() < 0.12) stand(c, r, r.pick(['bench', 'cart', 'mats', 'vault', 'treadmill', 'gymrack', 'gymhorse', 'gymbin']), ...at(m, q0 + 9), r.int(0, 3), base);
          if (lies === 0) stores.push([...at(u + 1, q0 + 2), ...at(u + WIDE - 1, q0 + LONG - 2)]);
        }
      }
    }
    // (once every wall is there: one with a doorway in it is left as it is)
    for (const [u, e, q, sg] of fronts) {
      const a = at(u, q), b = at(e - 1, q);
      let plain = e <= along && !c.anyKeep(Math.min(a[0], b[0]) - 1, Math.min(a[1], b[1]) - 1, Math.max(a[0], b[0]) + 2, Math.max(a[1], b[1]) + 2);
      for (let t = u; t < e && plain; t++) { const [x, z] = at(t, q + sg); if (x > 0 && z > 0 && x < W && z < D && !c.sol(x, z)) plain = false; }
      if (plain) piece(c, 'courtwall', a, b, turn ? [-sg, 0] : [0, -sg], base, c.H);
    }
    const d = dressing(c), many = c.zd.bw * c.zd.bh;
    for (const [ax, az, bx, bz] of stores) if (d() < 0.4) {   // (one thing over and over, in no order)
      const what = d.pick(['gymstack', 'mats', 'gymrack', 'gymbin', 'vault']);
      strew(c, d, [what, what, what, 'gymhorse'], d.int(3, 7), base, Math.min(ax, bx), Math.min(az, bz), Math.max(ax, bx), Math.max(az, bz));
    }
    hang(c, d, 'gymstencil', d.int(5, 9), (lies === 1 ? 14 : 3) * many);
    hang(c, d, 'gymboard', 5, d.int(0, 2) * many);
    fixtures(c, d, base, 1.2);
  },
};

// how far in the doorways of each side reach (W E N S)
const depths = (c) => [0, 1, 2, 3].map((s) => c.ports.reduce((n, p) => (p.side === s ? Math.max(n, s & 1 ? 4 : p.n + 4) : n), 1));

// ------------------------------------------------------------------------------------------
// A bowling alley: a room for putting on shoes, and lanes, seventy or ninety metres of them where eighteen would do. The lamps over them
// give out on the way. At the far end the pins, as they were left, a few of them still in a slot of light, most in the dark. Behind them is a
// passage, and that is how you go on. Nobody has played here for years and nobody is asked to: no balls lie ready at the lanes, and the screens are off.
// (what is loose falls over or rolls when something hits it: skittles.js)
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
    const n = Math.floor((a1 - a0 - 1) / 3), v0 = a0 + ((a1 - a0 - 1 - 3 * n) >> 1), v1 = v0 + 3 * n + 1, foul = Math.max(26, head + 17), deck = L - Math.max(13, tail + 9), carpet = r.pick([CARPET, CARPET, VINYL]), mask = r.pick([COURT, TRACK, WHITE]);
    c.fm.fill(carpet); c.wm.fill(r.pick([PAPER, WHITE, BLOCK])); c.cm.fill(r.pick([WHITE, DECK]));
    for (let v = v0; v < v1; v++) for (let u = foul - 9; u < deck + 4; u++) {
      const i = cell(u, v);
      if (u < foul) { c.fm[i] = BOARDS; continue; }
      if ((v - v0) % 3) c.fm[i] = BOARDS; else { c.F[i] = base - STEP; c.fm[i] = CONCRETE; c.wm[i] = CONCRETE; }
      if (u === deck - 1) c.wm[i] = mask;
      if (u >= deck) { c.C[i] = base + 1.1; c.cm[i] = WHITE; c.wm[i] = WHITE; if (!((v - v0) % 3)) c.setSolid(...at(u, v)); }   // (nobody gets through there)
    }
    // over the end of each lane, the boards that hide the machinery
    const du = [0, 1].map((q) => at(1, 0)[q] - at(0, 0)[q]), paints = 'gymmask' + hash(c.zd.seed, 0, 0, 3321) % 4;
    for (let k = 0; k < n; k++) {
      const a = at(deck - 1, v0 + 3 * k + 1), b = at(deck - 1, v0 + 3 * k + 3);
      piece(c, paints, a, b, [-du[0], -du[1]], base + 1.14, c.H - 1.2, null);
    }
    // what is left standing at the end of each
    const lit = r.int(0, n - 1);   // (one of them always)
    for (let k = 0; k < n; k++) {
      const m = v0 + 3 * k + 2, what = r();
      const set = (u, some = 1) => { for (let row = 0; row < 4; row++) for (let j = 0; j <= row; j++) if (some === 1 || r() < some) { const [x, z] = at(u + row * 0.528, m + (j - row / 2) * 0.61); toy(c, (x) / 2, (z) / 2, base, PIN); } };
      if (what < 0.45) set(deck + 0.6); else if (what < 0.75) set(deck + 0.6, 0.3); else if (what < 0.9) for (let q = 0; q < 26; q++) { const [x, z] = at(deck + 0.4 + r() * 2.8, m - 0.85 + 1.7 * r()); toy(c, x / 2, z / 2, base, PIN); }
      // (and here and there one of them where it has no business)
      if (r() < 0.16) { const [x, z] = at(r.range(foul + 24, deck - 14), m + r.range(-0.4, 0.4)); toy(c, x / 2, z / 2, base, PIN); }
      if (r() < 0.05) set(r.int(foul + 30, deck - 20));
      // (a ball in the gutter, where it stopped)
      if (r() < 0.16) { const [x, z] = at(r.range(foul + 4, deck - 6), m - 1.5); toy(c, x / 2, z / 2, base - STEP, BOWL, r.int(0, 5)); }
      const [x, z] = at(deck + 1, m);
      if (k === lit || r() < 0.3) c.light(Math.round(x) - 1, Math.round(z) - 1, 2, 2, { ghost: true, y: base + 0.92, E: 2.1, col: 1 });
      if (k % 2 === 0 && k + 1 < n) {   // the balls come back between two lanes, and over them hang the two sets the score was on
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
    // ---- what is on their walls, and left along them: a run of corridors belongs to the pipes and the wires, or to whoever painted signs for the
    // way round it, or is where things are put that have nowhere else to go
    const lies = variant(c, 3), d = dressing(c), all = c.zd.bw * c.zd.bh;
    levels.forEach((f) => {
      hang(c, d, 'gymfuses', 2, (lies === 0 ? 4 : 1) * all, f);
      hang(c, d, 'gymrun', d.int(6, 10), (lies === 0 ? 7 : 2) * all, f);
      if (lies === 0) { hang(c, d, 'gymvalves', 2, 3 * all, f); hang(c, d, 'gymrun', 4, 5 * all, f); }
      else if (lies === 1) { hang(c, d, 'gymstencil', 7, 8 * all, f); hang(c, d, 'gymstencil', 3, 6 * all, f); }
      else for (let t = 0, n = 0; t < 120 && n < 4 * all; t++) if (stand(c, d, d.pick(['gymstack', 'gymbin', 'gymrack', 'mats', 'gymhorse', 'gymscrub']), d.int(2, W - 4), d.int(2, D - 4), d.int(0, 3), f, true)) n++;
      fixtures(c, d, f, 0.5);
    });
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
    // What is behind it has begun to come out: balls out of a pit there must be somewhere, all over the floor of the lit room, a good
    // few down the hallway, one or two on the grass; and a balloon in the hallway, one more in the light. (toys.js: they move if you do)
    const at = (u, v) => (dir === 2 ? [at0 + u, at0 + v] : dir === 3 ? [at0 + u, at0 + PLOT - v] : dir === 0 ? [at0 + v, at0 + u] : [at0 + PLOT - v, at0 + u]);
    const put = (kind, u, v) => { const [x, z] = at(u, v), i = c.i(Math.floor(x), Math.floor(z)); if (c.F[i] < 5000 && c.F[i] < lawn + 0.5) c.toys.push((c.gx0 + x) * CELL, kind === 1 ? c.C[i] : c.F[i], (c.gz0 + z) * CELL, kind, r.int(0, 5)); };
    const { hall, du, hu0, hw, hv0, hd } = HOME;
    for (let k = 0; k < 190; k++) { const v = hall + 0.3 + (hd + hv0 - hall - 1.6) * r() ** 0.8, near = 1 - Math.min(1, (v - hall) / 3); put(0, near > r() ? r.range(du + 0.2, du + 1.8) : r.range(hu0 + 1.2, hu0 + hw - 1.2), v); }
    for (let k = 0; k < 34; k++) put(0, r.range(du - 0.8, du + 2.8), hall - (hall - hv0) * r() ** 1.7);
    for (let k = 0; k < 6; k++) put(0, r.range(du - 1.5, du + 3.5), hv0 - 3.2 * r() ** 1.4);
    put(1, du + 2.5, hv0 + 3.4); put(1, du - 2.2, hall + 4); put(1, du + 4.6, hall + 2.6); put(2, du + 3.4, hall + 1.7);
    // a few of the floodlights still work
    roofOver(c, 1, [['vault', 40], ['truss', 30], ['tent', 15], ['frame', 15]], (r) => ({ E: 0.55, dead: r() < 0.72, flick: r() < 0.3 }));
  },
};

for (const n of ['weights', 'lockers', 'passages', 'courts', 'stadium', 'alley']) SPORTS[n].gen = noted(SPORTS[n].gen);
