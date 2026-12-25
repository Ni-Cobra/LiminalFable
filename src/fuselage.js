// The aircraft that comes apart (boarding.js): what it is made of, and in what order it goes. Pure: wreck.js draws it.
//
// It takes the place of the cabin of arch-terminal.js (`aircraft`) while the lights are out for a moment, and to the eye it is the same
// cabin. But it is one: a floor on beams, frames every half a metre, a skin over them with stringers along it, matting,
// and only then white plastic, seats and lockers. In metres of its own: x across from the middle of the aisle, y up from
// the carpet, z from the door they came in by to the tail. It flies towards -z, so all that comes off goes +z.
//
// parts   boxes: where, how big, which way, what they look like, and which group they belong to
// groups  what comes off in one piece: about a metre of something. `on`: what hangs from it, and goes with it if it is still there
//
// `Breakup` is the order. Every group has a `strength` out of the seed, and lets go when the load on the aircraft has come up to it. One close to
// whoever is watching holds out longer, and the floor under them for good. When it goes: a joint at its trailing edge gives (`hinge`), the
// leading edge comes up into the wind, it tears off, and from then on it is thrown clear and left behind. That is a
// function of time, and the shader works it out (wreck.js), from the six rows of numbers a group has in `motion`.
import { rotation } from './props.js';
import { makeRng, hash, frand, vnoise } from './rng.js';
import { MODELS } from './models-terminal.js';

export const LENGTH = 33, GALLEY = 3;       // from the door to the tail; how much of it is galley
export const ROWS = 6, ACROSS = 64;         // the rows of `motion`, and how many groups stand side by side in it (a texture)
export const HELD = 2.6;                    // the floor this near somebody stays (m)
// what a part looks like: a finish of models.js (0 plain, 2 metal, 3 cloth, 4 a lamp), or one of these, or 100 + a layer of textures.js
export const SKIN = 6, GREEN = 7, MATTING = 8, WINDOW = 9, COMB = 10;
const WHITE = 112, CARPET = 101;
const PI = Math.PI;

// The section of it: half of the skin, from the keel up to the crown
const RING = [[0, -1.42], [1.15, -1.22], [2.12, -.62], [2.56, .2], [2.64, .95], [2.56, 1.68], [2.22, 2.36], [1.5, 2.84], [0, 3.08]];
const [BELLY, WALL, SHOULDER] = [[0, 3], [3, 5], [5, 7]];   // (which facets of it: and the last is the crown)
export const cuts = [0, 1, 2, GALLEY, ...Array.from({ length: LENGTH - GALLEY }, (_, k) => GALLEY + .5 + k), LENGTH];   // (as the windows are: one to a metre of the world)
export const SLOTS = cuts.length - 1;
const slotAt = (z) => { let k = 0; while (k < SLOTS - 1 && cuts[k + 1] <= z) k++; return k; };

export function build(seed) {
  const r = makeRng(hash(seed, 6, 27, 905)), parts = [], groups = [];
  const group = (kind, x, y, z, o = {}) => { const g = { id: groups.length, kind, x, y, z, side: 0, slot: slotAt(z), R: .7, mass: 1, on: [], under: null, out: [0, 0], strength: 1, gone: false, ...o }; groups.push(g); return g; };
  const hang = (g, from) => { if (from) { from.on.push(g); g.under = from; } return g; };
  const box = (g, x, y, z, w, h, d, color, mat = 0, q = null) => parts.push({ g: g.id, x, y, z, w, h, d, q: q || [0, 0, 0, 1], color, mat });
  // a slab along a facet of the ring: `t` thick, `off` in from it
  const facet = (g, k, s, z0, z1, t, off, color, mat, from = 0, to = 1) => {
    const [ax, ay] = RING[k], [bx, by] = RING[k + 1], L = Math.hypot(bx - ax, by - ay), a = Math.atan2(by - ay, bx - ax), u = (from + to) / 2, nx = -Math.sin(a), ny = Math.cos(a);
    const x = ax + (bx - ax) * u + nx * off, y = ay + (by - ay) * u + ny * off, b = s < 0 ? PI - a : a;
    box(g, s * x, y, (z0 + z1) / 2, L * (to - from) + (mat === SKIN ? .02 : 0), t, z1 - z0, color, mat, [0, 0, Math.sin(b / 2), Math.cos(b / 2)]);
  };
  // how strong: from a to b, and what lies near one another gives at about the same time
  const strong = (a, b, z, s) => Math.max(a * .8, a + (b - a) * r() + .3 * (b - a) * (2 * vnoise(seed + 5 + s, z / 3.2, 4.5 * s) - 1));
  const sides = [-1, 1], bay = [];   // (bay[k]: what a stretch of it has)

  for (let k = 0; k < SLOTS; k++) {
    const z0 = cuts[k], z1 = cuts[k + 1], z = (z0 + z1) / 2, d = z1 - z0, cabin = z0 >= GALLEY, b = (bay[k] = { z, d, frame: [], skin: [], shoulder: [], panel: [], locker: [], floor: [], seats: [] });
    // ---- the crown: frames, skin, a duct, a bundle of cables
    b.crown = group('ribs', 0, 2.8, z, { R: 1.4, mass: .8, out: [0, 1], strength: strong(.6, .9, z, 0) });
    b.roof = hang(group('roof', 0, 2.95, z, { R: 1.5, mass: .6, out: [0, 1], strength: strong(.34, .72, z, 0) }), b.crown);
    for (const s of sides) {
      for (let q = z0 + .25; q < z1; q += .5) facet(b.crown, 7, s, q - .03, q + .03, .1, .08, 0x9aa36a, GREEN);
      facet(b.roof, 7, s, z0, z1, .02, 0, 0xd8dad8, SKIN);
      for (const u of [.3, .72]) facet(b.roof, 7, s, z0, z1, .035, .04, 0x9aa36a, GREEN, u, u + .02);
    }
    box(b.crown, .32, 2.62, z, .3, .3, d, 0xb9bdbb, 2, null); box(b.crown, -.36, 2.6, z, .12, .07, d, 0x2a2b2c);
    for (const [q, c] of [[-.45, 0x8a2f26], [-.5, 0xc9c6ba]]) box(b.crown, q, 2.58, z, .025, .025, d, c);
    // ---- the belly: under the floor there is a hold, and nothing in it
    b.keel = group('keel', 0, -1.1, z, { R: 1.8, mass: 1, out: [0, -1], strength: strong(.4, .72, z, 1) });
    for (const s of sides) { for (let q = BELLY[0]; q < BELLY[1]; q++) facet(b.keel, q, s, z0, z1, .02, 0, 0xb4b8b6, SKIN); facet(b.keel, 1, s, z - .03, z + .03, .1, .08, 0x9aa36a, GREEN); }
    // ---- the floor: the aisle, and either side of it what the seats are bolted to
    b.aisle = group('aisle', 0, -.05, z, { R: .8, mass: 1.2, out: [0, -1], strength: strong(.66, .9, z, 2) });
    box(b.aisle, 0, -.035, z, 1.5, .07, d, 0, CARPET); box(b.aisle, 0, -.17, z, 1.5, .2, .06, 0x9aa36a, GREEN);
    sides.forEach((s, n) => {
      const f = (b.floor[n] = group('floor', s * 1.5, -.05, z, { side: s, R: 1, mass: 1.2, out: [.5 * s, -1], strength: strong(.52, .84, z, 3 + n) }));
      box(f, s * 1.6, -.035, z, 1.7, .07, d, 0, CARPET); box(f, s * 1.6, -.17, z, 1.7, .2, .06, 0x9aa36a, GREEN); for (const x of [1.05, 1.95]) box(f, s * x, -.12, z, .05, .1, d, 0x8d9190, 2);
      // ---- the wall: frames, skin, matting in between, plastic
      const fr = (b.frame[n] = group('ribs', s * 2.45, 1, z, { side: s, R: 1.2, mass: .8, out: [s, .1], strength: strong(.62, .92, z, 5 + n) }));
      for (let q = z0 + .25; q < z1; q += .5) for (let j = WALL[0]; j < SHOULDER[1]; j++) facet(fr, j, s, q - .03, q + .03, .12, .09, 0x9aa36a, GREEN);
      const sk = (b.skin[n] = hang(group('skin', s * 2.6, .95, z, { side: s, R: .95, mass: .6, out: [s, 0], strength: strong(.36, .74, z, 7 + n) }), fr));
      for (let j = WALL[0]; j < WALL[1]; j++) { facet(sk, j, s, z0, z1, .02, 0, 0xd8dad8, SKIN); facet(sk, j, s, z0, z1, .035, .035, 0x9aa36a, GREEN, .5, .53); }
      const sh = (b.shoulder[n] = hang(group('skin', s * 2.2, 2.3, z, { side: s, R: .95, mass: .6, out: [.75 * s, .7], strength: strong(.34, .72, z, 9 + n) }), fr));
      for (let j = SHOULDER[0]; j < SHOULDER[1]; j++) { facet(sh, j, s, z0, z1, .02, 0, 0xd8dad8, SKIN); facet(sh, j, s, z0, z1, .035, .035, 0x9aa36a, GREEN, .5, .53); }
      if (!cabin) {   // a cupboard of the galley, as deep as the seats are not
        const c = hang(group('cupboard', s * 2, 1.1, z, { side: s, R: 1.2, mass: 1.6, out: [s, .3], strength: strong(.42, .68, z, 11 + n) }), f);
        box(c, s * 2, 1.1, z, .5, 2.2, d - .004, 0, WHITE); box(c, s * 1.745, 1.52, z, .012, .5, d - .14, 0xb9bcba, 2); box(c, s * 1.745, .55, z, .012, .8, d - .14, 0xa9adab, 2); for (const y of [.9, 1.32]) box(c, s * 1.735, y, z, .02, .03, .16, 0x5b5f60, 2);
        return;
      }
      const mt = hang(group('matting', s * 2.38, 1, z, { side: s, R: .8, mass: .25, out: [s, .2], strength: 0 }), fr);
      box(mt, s * 2.36, 1.05, z, .05, 2, d - .02, 0xb9b08c, MATTING);
      const pn = (b.panel[n] = hang(group('panel', s * 2.27, .9, z, { side: s, R: .95, mass: .35, out: [.2 * s, .1], strength: strong(.2, .6, z, 11 + n) }), fr));
      box(pn, s * 2.28, .925, z, .06, 1.95, d, 0, WINDOW); mt.strength = pn.strength + .02 + .09 * r();
      pn.blind = d > .9 ? strong(.03, .34, z, 13 + n) : 9;
      // ---- the lockers: hollow, a door to every metre; blankets in some of them
      const lk = (b.locker[n] = hang(group('locker', s * 1.75, 2, z, { side: s, R: .75, mass: 1.1, out: [.8 * s, .6], strength: strong(.32, .72, z, 15 + n) }), fr));
      box(lk, s * 1.77, 1.815, z, .96, .03, d, 0, WHITE); box(lk, s * 1.8, 2.26, z, .9, .02, d, 0x8d918f, 2); box(lk, s * 2.23, 2.03, z, .02, .42, d, 0x9fa3a0);
      box(lk, s * 1.77, 2.03, z0 + .01, .92, .42, .02, 0xb5b6b0); box(lk, s * 1.81, 1.79, z, .1, .012, Math.min(.3, d - .1), 0xf0e8d0, 4);
      const dr = hang(group('door', s * 1.26, 2.03, z, { side: s, R: .5, mass: .35, out: [-.35 * s, .15], strength: strong(.07, .44, z, 17 + n) }), lk);
      box(dr, s * 1.26, 2.03, z, .025, .45, d - .006, 0, WHITE); box(dr, s * 1.245, 1.87, z, .012, .03, .13, 0x8f9294, 2);
      if (r() < .5) { const c = hang(group('cloth', s * 1.7, 1.93, z, { side: s, R: .3, mass: .12, out: [-.2 * s, .1], strength: 0 }), lk); c.strength = dr.strength + .01 + .05 * r(); c.after = dr; box(c, s * 1.7, 1.9, z, .5, .13, .36, r.pick([0x6a7684, 0x6a7684, 0x9a978c]), 3); }
      if (r() < .3) { const c = hang(group('cup', s * 1.5, 1.9, z + .3, { side: s, R: .08, mass: .1, out: [-.3 * s, .1], strength: 0 }), lk); c.strength = dr.strength + .004 + .03 * r(); c.after = dr; box(c, s * 1.45, 1.87, z + .3, .07, .09, .07, 0xe2e0d8); }
    });
    // ---- the ceiling, a sheet to a metre
    const wide = cabin ? 2.5 : 3.5, y = cabin ? 2.25 : 2.2;
    b.ceiling = hang(group('ceiling', 0, y, z, { R: 1.2, mass: .4, out: [0, -.3], strength: strong(.16, .56, z, 20) }), b.crown);
    box(b.ceiling, 0, y + .02, z, wide, .04, d, 0, WHITE);
  }
  // ---- the lamps, two metres each (where arch-terminal.js has them)
  for (const [z, d] of [[1.5, 1], ...Array.from({ length: 10 }, (_, j) => [4.5 + 3 * j, 2])]) {
    const b = bay[slotAt(z)], g = hang(group('lamp', 0, z < 3 ? 2.19 : 2.24, z, { R: d / 2, mass: .5, out: [0, -.3], strength: strong(.24, .6, z, 21) }), b.crown);
    box(g, 0, g.y, z, .5, .03, d, 0xffffff, 115);
  }
  // ---- the seats, three and three; the cloths over their heads are only pressed on
  for (let row = 0; row < 28; row++) sides.forEach((s, n) => {
    const z = 4.25 + row, b = bay[slotAt(z)], q = makeRng(hash(seed, row, n, 906));
    const g = hang(group('seats', s * 1.5, .6, z, { side: s, row, R: .95, mass: 2, out: [.5 * s, .8], strength: strong(.42, .86, z, 22 + n) }), b.floor[n]);
    b.seats.push(g);
    MODELS.cabinseats(1.5, .5, .45, q, (x, y, v, w, h, d, color, mat = 0, yaw = 0, pitch = 0) => {
      let to = g;
      if (color === 0xc9c6ba) to = hang(group('cloth', s * 1.5 - x, y, z - v, { side: s, R: .16, mass: .08, out: [0, .3], strength: strong(.1, .62, z, 24 + n) }), g);
      const q4 = rotation(yaw + PI, pitch);
      if (to === g) { box(g, s * 1.5 - x, y, z - v, w, h, d, color, mat, q4); return; }
      // (only the two sides of it and the fold: it is a cloth)
      const c = Math.cos(pitch), n1 = Math.sin(pitch);
      for (const e of [-1, 1]) box(to, s * 1.5 - x, y + e * n1 * (d / 2 - .004), z - v + e * c * (d / 2 - .004), w, h - (e < 0 ? 0 : .05), .008, color, mat, q4);
      box(to, s * 1.5 - x, y + c * (h / 2 - .004), z - v - n1 * (h / 2 - .004), w, .008, d, color, mat, q4);
    });
    // (what is in the pocket behind the one in the middle)
    if (q() < .6) { const c = hang(group('card', s * 1.5 + .1, .75, z + .25, { side: s, R: .15, mass: .06, out: [0, .5], strength: strong(.05, .5, z, 26) }), g); box(c, s * 1.5 + .1, .62, z + .235, .15, .26, .006, 0xcfd4d2, 0, rotation(0, .16)); }
  });
  // ---- the end with the door in it, the step from the galley to the cabin, and the far end
  const front = group('front', 0, 1.1, 0, { R: 1.9, mass: 1.6, out: [0, 1], strength: .5 + .1 * r() });
  for (const s of sides) box(front, s * 1.65, 1.1, -.02, 1.8, 2.3, .06, 0, WHITE); box(front, 0, 2.2, -.02, 1.6, .3, .06, 0, WHITE);
  box(front, 0, -.03, -.15, 1.6, .06, .34, 0x9aa0a2, 2);
  const door = hang(group('entry', 0, 1.03, -.22, { R: 1.1, mass: 1.2, out: [0, .6], strength: .44 + .05 * r() }), front);
  box(door, 0, 1.03, -.25, 1.5, 2.06, .09, 0xdfddd3); box(door, 0, 1.45, -.2, .26, .34, .03, 0x8d8c86); box(door, 0, 1.45, -.18, .2, .28, .03, 0xc4c2b8); box(door, .2, .98, -.19, .44, .07, .05, 0x55565a, 2); box(door, 0, .41, -.2, 1.5, .02, .03, 0x77776f);
  for (const s of sides) box(front, s * .765, 1.03, -.13, .03, 2.06, .26, 0x9aa0a2, 2);
  const tail = group('tail', 0, 1.1, LENGTH, { R: 2.2, mass: 1.6, out: [0, .2], strength: .62 });
  box(tail, 0, 1.12, LENGTH + .04, 4.6, 2.35, .08, 0, WHITE);
  for (let k = 0; k < 5; k++) box(tail, 0, 1.2, LENGTH + .1 + .001 * k, 3.6 - .7 * k, .05, .04, 0x9aa36a, GREEN);
  return { parts, groups, bay, front, tail, seed };
}

// ------------------------------------------------------------------------------------------
// The order it goes in
// ------------------------------------------------------------------------------------------
const NEVER = 1e6;
// seconds after the door: when the load begins to tell and when nothing is left; within that, when the far end goes in one piece
export const LOAD = { from: 8.4, to: 18.5 };
export class Breakup {
  constructor(craft) {
    this.craft = craft; this.seed = craft.seed;
    const n = craft.groups.length;
    this.high = Math.ceil(n / ACROSS) * ROWS;
    this.motion = new Float32Array(ACROSS * this.high * 4);
    this.open = new Float32Array((SLOTS + 1) * 4);     // how much white there is to a stretch of it: left, right, up, down (drawn: smooth)
    this.want = new Float32Array((SLOTS + 1) * 4); this.ends = [0, 0]; this.wantEnds = [0, 0];
    this.reset();
  }
  reset() {
    this.events = []; this.dirty = true; this.load = 0; this.first = null; this.tailAt = null; this.count = 0;
    this.open.fill(0); this.want.fill(0); this.ends.fill(0); this.wantEnds.fill(0);
    for (const g of this.craft.groups) { g.gone = g.held = false; g.t0 = NEVER; g.rolled = false; const m = this.at(g, 0); this.motion.set([g.x, g.y, g.z, g.R], m); this.motion.set([g.x, g.y, g.z, NEVER], this.at(g, 1)); this.motion.set([1, NEVER, g.kind === 'ribs' || g.kind === 'keel' ? .2 : g.mass < .5 ? 1 : .6, frand(this.seed, g.id, 3, 9)], this.at(g, 5)); }
    this.big = [];
    const r = makeRng(hash(this.seed, 1, 2, 907));
    // whole pieces of the hull: two to four metres of one side, or of the roof
    for (let k = 0; k < 5; k++) this.big.push({ at: .4 + .11 * k + .05 * r(), z: r(), n: r.int(2, 4), side: r.pick([-1, 1, 1, -1, 0]), done: false });
    this.tail = { at: .3 + .05 * r(), done: false };
  }
  at(g, row) { return (Math.floor(g.id / ACROSS) * ROWS + row) * ACROSS * 4 + (g.id % ACROSS) * 4; }
  // t: seconds since the door shut; p: { x, z, look } where somebody is, and the way they look along the aisle (-1 .. 1, 1 to the tail)
  update(t, dt, p) {
    this.events.length = 0;
    const u = (this.load = (t - LOAD.from) / (LOAD.to - LOAD.from)), { groups, bay } = this.craft;
    if (u > -.08 && !this.first) this.blinds(t, p);
    if (u > 0) {
      for (const g of groups) {
        if (g.blind !== undefined && !g.rolled && !g.gone && u > g.blind) this.roll(g, t);
        if (g.gone || g.after && !g.after.gone) continue;
        const d = Math.hypot(.6 * (g.x - p.x), g.z - p.z), near = Math.exp(-((d / 3.4) ** 2)), floor = g.kind === 'aisle' || g.kind === 'floor';
        if (floor && d < HELD) continue;
        const hold = floor ? .2 * near : g.kind === 'ribs' || g.kind === 'seats' ? .3 * near : g.mass > .3 ? .16 * near : .05 * near;
        if (u > Math.min(.985 + .03 * near, g.strength + hold)) this.release([g], t + (g.mass > .3 ? .25 + .3 * frand(this.seed, g.id, 1, 1) : .05));
      }
      for (const b of this.big) if (!b.done && u > b.at) { b.done = true; this.section(b, t, p); }
      if (!this.tail.done && u > this.tail.at) { this.tail.done = true; this.stern(t, p); }
    }
    const e = 1 - Math.exp(-dt * 7);
    for (let k = 0; k < this.open.length; k++) this.open[k] += (this.want[k] - this.open[k]) * e;
    for (let k = 0; k < 2; k++) this.ends[k] += (this.wantEnds[k] - this.ends[k]) * e;
  }
  // the first of it: one blind goes up by itself, some rows off, the way they are looking
  blinds(t, p) {
    const to = Math.max(4.5, Math.min(LENGTH - 2, p.z + (p.look < 0 ? -3.6 : 3.6))), n = frand(this.seed, 8, 8, 1) < .5 ? 0 : 1;
    this.first = this.craft.bay.reduce((a, b) => (b.panel[n] && b.panel[n].blind < 9 && Math.abs(b.z - to) < Math.abs((a?.z ?? 1e9) - to) ? b : a), null).panel[n];
    this.roll(this.first, t);
  }
  roll(g, t) { g.rolled = true; this.motion[this.at(g, 5) + 1] = t; this.dirty = true; this.light(g.slot); this.events.push({ type: 'blind', x: g.x, y: 1.1, z: g.z }); }
  // some metres of a side at once
  section(b, t, p) {
    const { bay } = this.craft, k0 = Math.round(4 + b.z * (SLOTS - 5 - b.n)), set = [], n = b.side < 0 ? 0 : 1;
    if (Math.abs(bay[Math.min(SLOTS - 1, k0 + (b.n >> 1))].z - p.z) < 2.6) return;
    for (let k = k0; k < Math.min(SLOTS, k0 + b.n); k++) set.push(...(b.side ? [bay[k].frame[n]] : [bay[k].crown, bay[k].shoulder[0], bay[k].shoulder[1]]));
    this.release(set.filter((g) => !g.gone), t + .45, 'hull');
  }
  // the far end, a good deal of it, in one piece: as much as leaves some metres to whoever is watching
  stern(t, p) {
    const { groups, tail } = this.craft, from = Math.max(LENGTH - 7, p.z + 5.5);
    if (from > LENGTH - 1.5) { tail.strength = .8; return; }
    this.release(groups.filter((g) => !g.gone && !g.under && g.z > from), t + .7, 'stern');
  }
  // These come off now, as one, with all that hangs from them
  release(list, t0, how = null) {
    const all = [], add = (g) => { if (g.gone) return; g.gone = true; g.t0 = t0; all.push(g); g.on.forEach(add); };
    list.forEach(add);
    if (!all.length) return;
    const lead = list[0], f = (k) => frand(this.seed, lead.id, k, 77), m = this.motion;
    let x = 0, y = 0, z = 0, w = 0, zMax = -1e9, zMin = 1e9, mass = 0;
    for (const g of all) { const q = g.mass; x += g.x * q; y += g.y * q; z += g.z * q; w += q; mass = Math.max(mass, q); zMax = Math.max(zMax, g.z + .5); zMin = Math.min(zMin, g.z - .5); }
    x /= w; y /= w; z /= w;
    const R = Math.max(lead.R, Math.hypot(lead.R, (zMax - zMin) / 2 - .4)), light = mass < .3, kind = how || lead.kind, inside = !how && ['panel', 'matting', 'door', 'cloth', 'cup', 'card', 'ceiling', 'lamp'].includes(kind), s = lead.side;
    // the joint that holds longest: at its trailing edge (a locker's door has it along the top, a cloth has none)
    const H = kind === 'door' ? [lead.x, lead.y + .23, lead.z] : kind === 'seats' ? [lead.x, .05, z + .2] : [x, y, zMax];
    const lift = (.35 + .5 * f(1)) * (how ? .32 : 1), hinge = kind === 'door' ? [0, 0, -s * 1.5] : kind === 'seats' ? [-.35 - .3 * f(2), 0, 0] : kind === 'stern' ? [0, 0, 0] : light ? [0, 0, 0]
      : kind === 'ceiling' || kind === 'lamp' ? [-lift, 0, 0] : s && !inside ? [0, -s * lift, 0] : s ? [0, s * lift * .6, 0] : [(lead.out[1] < 0 ? -1 : 1) * lift, 0, 0];
    const h = light ? .02 : kind === 'stern' ? .5 : how ? .5 : .16 + .22 * f(3);
    // thrown clear. Which way: out, where it is open; what is inside, down the cabin over the seats
    const [ox, oy] = this.wayOut(lead, inside), fast = light ? 1 : 3.4 + 3.6 * f(4), vx = kind === 'stern' ? .8 * (f(5) - .5) : inside ? .7 * (f(5) - .5) : ox * fast, vy = kind === 'stern' ? -.7 : inside ? .5 * (f(6) - .3) : oy * fast + .6;
    const sx = inside ? -x * (.35 + .4 * f(7)) : 0, sy = inside ? 1.75 + .25 * f(8) - y : 0;
    const spin = (how === 'stern' ? .16 : how ? .9 : light ? 13 : 6.5 / (.6 + mass)) * (.6 + .8 * f(9)), a = f(10) * 6.28, b = f(11) * 2 - 1, c = Math.sqrt(1 - b * b);
    const axis = how || kind === 'front' ? [(f(10) < .5 ? -1 : 1) * .8, .3 * b, .5 * c] : [c * Math.cos(a), b, c * Math.sin(a)];
    const top = 34 + 34 * f(12), late = kind === 'stern' ? 2.6 : how ? 1.9 : light ? .75 : .8 + .5 * mass;
    for (const g of all) {
      m.set([x, y, z, R], this.at(g, 0)); m.set([...H, t0], this.at(g, 1)); m.set([...hinge, h], this.at(g, 2)); m.set([...axis.map((v) => v * spin), top], this.at(g, 3)); m.set([vx, vy, sx, sy], this.at(g, 4)); m[this.at(g, 5)] = late;
    }
    this.dirty = true; this.count++;
    for (const k of new Set(all.map((g) => g.slot))) this.light(k);
    if (how === 'stern') this.wantEnds[1] = 1; if (lead === this.craft.front) this.wantEnds[0] = 1; else if (kind === 'entry') this.wantEnds[0] = Math.max(.4, this.wantEnds[0]); if (lead === this.craft.tail) this.wantEnds[1] = 1;
    this.events.push({ type: 'off', kind, size: how === 'stern' ? 1 : how ? .85 : light ? .1 : Math.min(.6, .2 + .25 * mass), x, y, z, at: t0 });
  }
  // where there is an opening for something to go out by: its own side, the roof, or the floor
  wayOut(g, inside) {
    if (inside || g.kind !== 'seats' && g.kind !== 'locker' && g.kind !== 'cupboard') { const l = Math.hypot(...g.out) || 1; return g.out.map((v) => v / l); }
    const b = this.craft.bay[g.slot], n = g.side < 0 ? 0 : 1;
    if (b.skin[n].gone && b.frame[n].gone) return [.95 * g.side, .3];
    if (b.roof.gone || b.shoulder[n].gone) return [.45 * g.side, .9];
    return [.35 * g.side, .95];
  }
  // how much light gets in to a stretch of it, by what is gone there
  light(k) {
    const b = this.craft.bay[k], w = this.want, is = (g) => (!g || g.gone ? 1 : 0);
    this.raw ||= new Float32Array((SLOTS + 1) * 4);
    if (this.count === 0 && !this.first) this.raw.fill(0);
    for (const n of [0, 1]) {
      const p = b.panel[n], bare = p ? (p.gone ? 1 : 0) : is(b.frame[n]);
      this.raw[k * 4 + n] = Math.max(p?.rolled ? .16 : 0, .85 * bare * is(b.skin[n]), .2 * is(b.shoulder[n]) * bare);
    }
    this.raw[k * 4 + 2] = Math.min(1, is(b.ceiling) * is(b.roof) + .25 * (is(b.shoulder[0]) * is(b.locker[0]) + is(b.shoulder[1]) * is(b.locker[1])));
    this.raw[k * 4 + 3] = is(b.keel) * (is(b.aisle) + is(b.floor[0]) + is(b.floor[1])) / 3;
    for (let i = 0; i <= SLOTS; i++) for (let c = 0; c < 4; c++) { let s = 0; for (let j = 0; j < SLOTS; j++) s += this.raw[j * 4 + c] * Math.exp(-Math.abs(cuts[i] - this.craft.bay[j].z) / 1.3); w[i * 4 + c] = Math.min(1.1, s / 2.1); }
  }
  // how much of it is left, 1 to 0 (for what it sounds like)
  get left() { return 1 - this.craft.groups.reduce((n, g) => n + (g.gone ? 1 : 0), 0) / this.craft.groups.length; }
}
