// The aircraft (boarding.js): what it is made of, and in what order it goes when it comes apart. Pure: wreck.js draws it.
//
// It is the only cabin there is: drawn from the moment they are near the gate, whole, and by the very same shader after it has started to
// come apart, so that there is nothing to compare when it does. A single-aisle airliner, to measure: 3.6 m wide inside, 2.2 m high in the
// aisle of 0.5 m, three seats a side in rows 0.8 m apart, a door in the left side at the front with a galley across from it and the cockpit
// door ahead, lavatories and another galley at the back. And it is built like one: a floor on beams, frames every half a metre, a skin over
// them with stringers along it, matting, and only then white plastic, seats and lockers. In metres of its own: x across from the middle of
// the aisle (-x: the side they come in by), y up from the carpet, z from the cockpit bulkhead to the tail. It flies towards -z, so all that
// comes off goes +z.
//
// parts   boxes: where, how big, which way, what they look like, and which group they belong to. Corners can be rounded (`r`)
// groups  what comes off in one piece: about a metre of something. `on`: what hangs from it, and goes with it if it is still there
//
// `Breakup` is the order. Every group has a `strength` out of the seed, and lets go when the load on the aircraft has come up to it. One close to
// whoever is watching holds out longer, and the floor under them for good. When it goes: a joint at its trailing edge gives (`hinge`), the
// leading edge comes up into the wind, it tears off, and from then on it is thrown clear and left behind. That is a
// function of time, and the shader works it out (wreck.js), from the six rows of numbers a group has in `motion`.
import { makeRng, hash, frand, vnoise } from './rng.js';

// ---- its measures (m)
export const LENGTH = 22, FRONT = 2.5, PITCH = .8, SEAT_ROWS = 20;      // from the cockpit bulkhead to the aft one; how much of it is in front of row 1
export const AFT = FRONT + PITCH * SEAT_ROWS;                          // where the last row ends: lavatories, and a galley
export const DOOR = { z: 1, w: .86, h: 1.87, r: .2 };                   // the door in the left side: where its middle is, how wide and high, its corners
export const HINGE = [-2.07, .53];                                       // (x, z) it swings round, to lie against the outside (rad: PI open, 0 shut)
export const COCKPIT = { w: .64, h: 1.92 };
export const WINDOW = { y: 1.03, w: .25, h: .35, r: .1, at: .42 };      // one to a row: `at` metres behind where the row begins
export const ROWS = 6, ACROSS = 64;         // the rows of `motion`, and how many groups stand side by side in it (a texture)
export const HELD = 2.6;                    // the floor this near somebody stays (m)
export const OPEN = 28;                     // the light that gets in is kept for every LENGTH / OPEN of it
// where nobody can stand, on the floor of it: [x0, x1, z0, z1], on the lines of half metres. (Without the doorway, which boarding.js has)
export const SOLIDS = [
  [-2, -1.5, 1.5, LENGTH + .5], [-2.5, -1.5, -.5, .5],                            // the side of it, and the door where it stands open
  [1, 2, 0, 2],                                                                // the galley across from the door
  [-2, -.5, 2, AFT], [.5, 2, 2, AFT],                                           // the partition and the seats
  [-2, -.5, AFT, AFT + 1.5], [.5, 2, AFT, AFT + 1.5],                           // lavatories
  [-2, -1, AFT + 1.5, AFT + 2.5], [1, 2, AFT + 1.5, AFT + 2.5], [-2, 2, AFT + 2.5, LENGTH],   // the galley at the back
];

// what a part looks like: a finish of models.js (0 plain, 2 metal, 3 cloth, 4 a lamp), or one of these, or 100 + a layer of textures.js
export const SKIN = 6, GREEN = 7, MATTING = 8, PANEL = 9, SOFT = 11, HOLE = 14, LOCKER = 15, SIGN = 16, BOARD = 17, GLAZE = 18;
const WHITE = 112, CARPET = 101;
const PI = Math.PI;
// colours
const LINING = 0xd9d8d0, DADO = 0xbcbbb3, BIN = 0xd6d5cd, PSU = 0xc3c2ba, CEIL = 0xdedcd5, FAB = 0x2b4066, FAB2 = 0x354a70, SHELL = 0x9a9fa2, DARK = 0x3a3d42,
  CHROME = 0xaab0b3, METAL = 0x8f9396, RUBBER = 0x17181a, CLOTH = 0xb4b6b4, ZINC = 0x9aa36a;

// The section of it: half of the skin, from the keel up to the crown
const RING = [[0, -1.1], [1.05, -.86], [1.72, -.28], [1.99, .5], [2.05, 1.05], [1.98, 1.65], [1.64, 2.3], [.9, 2.83], [0, 3]];
const [BELLY, WALL, SHOULDER] = [[0, 2], [2, 5], [5, 7]];   // (which facets of it: and the last is the crown)
// the inner side of its walls in the cabin, from the floor up to the lockers; and in front of row 1 and behind the last, up to the ceiling
const SIDE = [[1.7, 0], [1.775, .56], [1.795, 1.44], [1.69, 1.69]], END = [[1.7, 0], [1.775, .56], [1.795, 1.44], [1.72, 1.92], [1.46, 2.21]];
export const cuts = [0, DOOR.z - .5, DOOR.z + .5, FRONT, ...Array.from({ length: SEAT_ROWS }, (_, k) => +(FRONT + PITCH * (k + 1)).toFixed(3)), AFT + 1.25, AFT + 2.5, LENGTH];
export const SLOTS = cuts.length - 1;
const slotAt = (z) => { let k = 0; while (k < SLOTS - 1 && cuts[k + 1] <= z) k++; return k; };
export const rowAt = (z) => FRONT + PITCH * Math.floor((z - FRONT) / PITCH);
const axis = (ax, a) => { const s = Math.sin(a / 2); return [ax === 0 ? s : 0, ax === 1 ? s : 0, ax === 2 ? s : 0, Math.cos(a / 2)]; };
const rx = (a) => axis(0, a), ry = (a) => axis(1, a), rz = (a) => axis(2, a);

export function build(seed) {
  const r = makeRng(hash(seed, 6, 27, 905)), parts = [], groups = [];
  const group = (kind, x, y, z, o = {}) => { const g = { id: groups.length, kind, x, y, z, side: 0, slot: slotAt(z), R: .7, mass: 1, on: [], under: null, out: [0, 0], strength: 1, gone: false, ...o }; groups.push(g); return g; };
  const hang = (g, from) => { if (from) { from.on.push(g); g.under = from; } return g; };
  // o: { q (a quaternion), r (rounding of its corners, m) }
  const box = (g, x, y, z, w, h, d, color, mat = 0, o = {}) => parts.push({ g: g.id, x, y, z, w, h, d, q: o.q || [0, 0, 0, 1], r: Math.min(.49, o.r || 0), color, mat });
  // from here to there, on a side: a slab of `t`, on the outer side of the line (`t` < 0: on the inner)
  const slab = (g, s, [ax, ay], [bx, by], z0, z1, t, color, mat = 0, o = {}) => {
    const L = Math.hypot(bx - ax, by - ay), a = Math.atan2(by - ay, bx - ax), nx = (by - ay) / L, ny = -(bx - ax) / L, x = (ax + bx) / 2 + nx * t / 2, y = (ay + by) / 2 + ny * t / 2;
    box(g, s * x, y, (z0 + z1) / 2, L + .004, Math.abs(t), z1 - z0, color, mat, { ...o, q: rz(s < 0 ? PI - a : a) });
  };
  // a slab along a facet of the ring: `t` thick, `off` in from it
  const facet = (g, k, s, z0, z1, t, off, color, mat, from = 0, to = 1) => {
    const [ax, ay] = RING[k], [bx, by] = RING[k + 1], L = Math.hypot(bx - ax, by - ay), a = Math.atan2(by - ay, bx - ax), u = (from + to) / 2, nx = -Math.sin(a), ny = Math.cos(a);
    const x = ax + (bx - ax) * u + nx * off, y = ay + (by - ay) * u + ny * off;
    box(g, s * x, y, (z0 + z1) / 2, L * (to - from) + (mat === SKIN ? .02 : 0), t, z1 - z0, color, mat, { q: rz(s < 0 ? PI - a : a) });
  };
  // how strong: from a to b, and what lies near one another gives at about the same time
  const strong = (a, b, z, s) => Math.max(a * .8, a + (b - a) * r() + .3 * (b - a) * (2 * vnoise(seed + 5 + s, z / 3.2, 4.5 * s) - 1));
  const sides = [-1, 1], bay = [];   // (bay[k]: what a stretch of it has)

  // ------------------------------------------------------------------ the shell, stretch by stretch
  for (let k = 0; k < SLOTS; k++) {
    const z0 = cuts[k], z1 = cuts[k + 1], z = (z0 + z1) / 2, d = z1 - z0, cabin = z0 >= FRONT && z1 <= AFT + .001, door = k === 1;
    const b = (bay[k] = { z, d, z0, z1, cabin, frame: [], skin: [], shoulder: [], panel: [], locker: [], floor: [], seats: [] });
    // ---- the crown: frames, skin, a duct, a bundle of cables
    b.crown = group('ribs', 0, 2.75, z, { R: 1.4, mass: .8, out: [0, 1], strength: strong(.6, .9, z, 0) });
    b.roof = hang(group('roof', 0, 2.9, z, { R: 1.5, mass: .6, out: [0, 1], strength: strong(.34, .72, z, 0) }), b.crown);
    for (const s of sides) {
      for (let q = z0 + .15; q < z1; q += .5) facet(b.crown, 7, s, q - .025, q + .025, .09, .07, ZINC, GREEN);
      facet(b.roof, 7, s, z0, z1, .02, 0, 0xd8dad8, SKIN);
      for (const u of [.3, .72]) facet(b.roof, 7, s, z0, z1, .035, .03, ZINC, GREEN, u, u + .02);
    }
    box(b.crown, .32, 2.56, z, .26, .26, d, 0xb9bdbb, 2); box(b.crown, -.36, 2.52, z, .12, .07, d, 0x2a2b2c);
    for (const [q, c] of [[-.45, 0x8a2f26], [-.5, 0xc9c6ba]]) box(b.crown, q, 2.5, z, .025, .025, d, c);
    // ---- the belly: under the floor there is a hold, and nothing in it
    b.keel = group('keel', 0, -.85, z, { R: 1.8, mass: 1, out: [0, -1], strength: strong(.4, .72, z, 1) });
    for (const s of sides) { for (let q = BELLY[0]; q < BELLY[1]; q++) facet(b.keel, q, s, z0, z1, .02, 0, 0xb4b8b6, SKIN); facet(b.keel, 1, s, z - .03, z + .03, .1, .08, ZINC, GREEN); }
    // ---- the floor: the aisle, and either side of it what the seats are bolted to
    b.aisle = group('aisle', 0, -.05, z, { R: .8, mass: 1.2, out: [0, -1], strength: strong(.66, .9, z, 2) });
    box(b.aisle, 0, -.031, z, 1.5, .07, d, 0, CARPET); box(b.aisle, 0, -.17, z, 1.5, .2, .06, ZINC, GREEN);
    sides.forEach((s, n) => {
      const f = (b.floor[n] = group('floor', s * 1.3, -.05, z, { side: s, R: 1, mass: 1.2, out: [.5 * s, -1], strength: strong(.52, .84, z, 3 + n) }));
      box(f, s * 1.27, -.031, z, 1.04, .07, d, 0, CARPET); box(f, s * 1.27, -.17, z, 1.04, .2, .06, ZINC, GREEN); for (const x of [.95, 1.5]) box(f, s * x, -.11, z, .05, .09, d, 0x8d9190, 2);
      // ---- the wall: frames, skin, matting in between, plastic
      const here = door && s < 0;
      const fr = (b.frame[n] = group('ribs', s * 1.93, 1, z, { side: s, R: 1.2, mass: .8, out: [s, .1], strength: strong(.62, .92, z, 5 + n) }));
      if (here) for (const q of [DOOR.z - .47, DOOR.z + .47]) box(fr, s * 1.91, .92, q, .15, 1.96, .05, ZINC, GREEN);
      for (let q = z0 + .15; q < z1; q += .5) for (let j = here ? SHOULDER[0] : WALL[0]; j < SHOULDER[1]; j++) facet(fr, j, s, q - .025, q + .025, .09, .05, ZINC, GREEN, here && j === 5 ? .5 : 0, 1);
      const sk = (b.skin[n] = hang(group('skin', s * 2, .75, z, { side: s, R: .95, mass: .6, out: [s, 0], strength: strong(.36, .74, z, 7 + n) }), fr));
      for (let j = WALL[0]; j < WALL[1]; j++) {
        if (here && j > WALL[0]) continue;
        const to = here ? .5 : 1;
        facet(sk, j, s, z0, z1, .02, 0, 0xd8dad8, SKIN, 0, to); facet(sk, j, s, z0, z1, .035, .035, ZINC, GREEN, .5 * to, .5 * to + .03);
      }
      if (here) box(sk, s * 2.055, .96, z, .03, 2.1, d, 0xd8dad8, HOLE);   // (the frame of the door, outside)
      const sh = (b.shoulder[n] = hang(group('skin', s * 1.85, 2.3, z, { side: s, R: .95, mass: .6, out: [.75 * s, .7], strength: strong(.34, .72, z, 9 + n) }), fr));
      for (let j = SHOULDER[0]; j < SHOULDER[1]; j++) { const from = here && j === 5 ? .52 : 0; facet(sh, j, s, z0, z1, .02, 0, 0xd8dad8, SKIN, from, 1); facet(sh, j, s, z0, z1, .035, .035, ZINC, GREEN, .7, .73); }
      // ---- the lining: the dado, the panel with the window, what is over it
      const mt = here ? null : hang(group('matting', s * 1.88, 1, z, { side: s, R: .8, mass: .25, out: [s, .2], strength: 0 }), fr);
      if (mt) box(mt, s * 1.87, .9, z, .04, 1.7, d - .02, 0xb9b08c, MATTING);
      const pn = (b.panel[n] = hang(group('panel', s * 1.8, .9, z, { side: s, R: .95, mass: .35, out: [.2 * s, .1], strength: strong(.2, .6, z, 11 + n) }), fr));
      const profile = cabin ? SIDE : END;
      if (here) {
        box(pn, -1.765, .975, z, .05, 1.95, d, LINING, HOLE); slab(pn, s, [1.73, 1.93], END[4], z0, z1, .03, LINING);
      } else {
        slab(pn, s, profile[0], profile[1], z0, z1, .03, DADO); slab(pn, s, profile[1], profile[2], z0, z1, .03, LINING, PANEL);
        for (let j = 2; j + 1 < profile.length; j++) slab(pn, s, profile[j], profile[j + 1], z0, z1, .03, LINING);
        // (where one sheet ends and the next begins, and a rail at the foot)
        slab(pn, s, profile[0], profile[1], z0, z0 + .012, -.004, 0x8a8a84);
        slab(pn, s, [1.698, .02], [1.714, .14], z0, z1, -.012, 0x55585c);
      }
      if (mt) mt.strength = pn.strength + .02 + .09 * r();
      pn.blind = cabin ? strong(.03, .34, z, 13 + n) : 9;
      if (!cabin) return;
      // ---- the lockers: hollow, a door to every row; blankets in some of them. Under them, over the seats, what each seat has to itself
      const lk = (b.locker[n] = hang(group('locker', s * 1.2, 1.92, z, { side: s, R: .75, mass: 1.1, out: [.8 * s, .6], strength: strong(.32, .72, z, 15 + n) }), fr));
      box(lk, s * 1.17, 1.685, z, 1.02, .035, d, PSU); box(lk, s * 1.22, 2.14, z, .92, .02, d, 0x8d918f, 2); box(lk, s * 1.69, 1.92, z, .02, .46, d, 0x9fa3a0);
      box(lk, s * 1.25, 1.92, z0 + .008, .88, .44, .016, 0xc3c2ba); box(lk, s * .67, 1.682, z, .02, .045, d, CHROME, 2); box(lk, s * .765, 2.13, z, .08, .025, d, BIN);
      const y = 1.665;
      for (const [x, at, on] of [[.92, .27, row(z) === 6], [1.14, .27, row(z) === 13 && s > 0], [1.36, .27, false]]) { box(lk, s * x, y, z0 + at, .085, .006, .085, CHROME, 2, { r: .042 }); box(lk, s * x, y - .004, z0 + at, .055, .006, .055, on ? 0xffe2b0 : 0x6c7580, on ? 4 : 2, { r: .03 }); }
      for (const x of [.95, 1.12, 1.29]) { box(lk, s * x, y - .006, z0 + .5, .07, .016, .07, 0xb9bcb8, 2, { r: .035 }); box(lk, s * x, y - .016, z0 + .5, .032, .008, .032, DARK, 0, { r: .016 }); }
      box(lk, s * 1.52, y, z0 + .39, .07, .008, .07, 0x9a9d98, 2, { r: .035 }); box(lk, s * 1.52, y - .005, z0 + .39, .035, .006, .035, 0x3c6d8a, 0, { r: .017 });
      box(lk, s * .78, y - .002, z0 + .39, .09, .006, .13, DARK, 0, { r: .02 }); box(lk, s * .78, y - .006, z0 + .39, .05, .004, .07, 0x8a5a20, 4, { r: .012 });   // (the belt sign: lit)
      for (let q = 0; q < 6; q++) box(lk, s * 1.52, y - .002, z0 + .16 + .018 * q, .12, .004, .007, 0x55585c);
      // the door: it leans out to the top
      const lean = Math.atan2(.14, .43), dq = rz(s * -lean);
      const dr = hang(group('door', s * .73, 1.915, z, { side: s, R: .5, mass: .35, out: [-.35 * s, .15], strength: strong(.07, .44, z, 17 + n) }), lk);
      box(dr, s * .73, 1.915, z, .022, .455, d - .018, BIN, LOCKER, { q: dq, r: .07 });
      box(dr, s * .682, 1.768, z, .014, .032, .17, CHROME, 2, { q: dq, r: .012 }); box(dr, s * .688, 1.79, z, .006, .018, .1, DARK, 0, { q: dq });
      if (r() < .5) { const c = hang(group('cloth', s * 1.2, 1.79, z, { side: s, R: .3, mass: .12, out: [-.2 * s, .1], strength: 0 }), lk); c.strength = dr.strength + .01 + .05 * r(); c.after = dr; box(c, s * 1.2, 1.77, z, .5, .13, .36, r.pick([0x6a7684, 0x6a7684, 0x9a978c]), 3, { r: .06 }); }
      if (r() < .3) { const c = hang(group('cup', s * 1, 1.75, z + .2, { side: s, R: .08, mass: .1, out: [-.3 * s, .1], strength: 0 }), lk); c.strength = dr.strength + .004 + .03 * r(); c.after = dr; box(c, s * .98, 1.75, z + .2, .07, .09, .07, 0xe2e0d8, 0, { r: .03 }); }
    });
    // ---- the ceiling, a sheet to a stretch, and the lamps along both sides of it
    b.ceiling = hang(group('ceiling', 0, 2.21, z, { R: 1.2, mass: .4, out: [0, -.3], strength: strong(.16, .56, z, 20) }), b.crown);
    const wide = cabin ? 1.28 : 2.96;
    box(b.ceiling, 0, 2.22, z, wide, .035, d, CEIL); box(b.ceiling, 0, 2.201, z0 + .006, wide - .1, .006, .012, 0x9a9a92);
    if (cabin) for (const s of sides) { box(b.ceiling, s * .73, 2.19, z, .11, .02, d, CEIL); box(b.ceiling, s * .735, 2.205, z, .03, .05, d, CEIL); }
    for (const s of sides) {
      const g = hang(group('lamp', s * (cabin ? .66 : 1.05), 2.19, z, { side: s, R: d / 2, mass: .35, out: [0, -.3], strength: strong(.24, .6, z, 21) }), b.ceiling);
      box(g, s * (cabin ? .655 : 1.05), cabin ? 2.198 : 2.197, z, cabin ? .05 : .1, .012, d - .02, 0xfff6e2, 4);
    }
    // a light of emergencies in the floor, along the edges of the aisle
    for (const s of sides) if (z0 >= FRONT) box(b.aisle, s * .262, .006, z, .01, .006, .09, 0xbcd8c0, 4);
  }
  function row(z) { return Math.floor((z - FRONT) / PITCH); }

  // ------------------------------------------------------------------ the seats, three and three; the cloths over their heads are only pressed on
  for (let k = 0; k < SEAT_ROWS; k++) sides.forEach((s, n) => {
    const z0 = FRONT + PITCH * k, zc = z0 + .36, b = bay[slotAt(z0 + .4)], q = makeRng(hash(seed, k, n, 906));
    const g = hang(group('seats', s * 1, .6, zc + .1, { side: s, row: k, R: .9, mass: 2, out: [.5 * s, .8], strength: strong(.42, .86, zc, 22 + n) }), b.floor[n]);
    b.seats.push(g);
    const lean = -.13, lq = rx(-lean);
    // (the back of a seat, turned about its foot)
    const at = (y, dz) => [y, zc + .2 + dz + (y - .5) * -lean];
    for (let j = 0; j < 3; j++) {
      const x = s * (.51 + .495 * j), fab = (k + j) % 7 === 3 ? FAB2 : FAB;
      box(g, x, .435, zc - .005, .44, .11, .46, fab, SOFT, { r: .05 });
      box(g, x, .365, zc + .02, .42, .05, .42, DARK, 0, { r: .03 });
      { const [y, z] = at(.81, .0); box(g, x, y, z, .43, .68, .075, fab, SOFT, { q: lq, r: .13 }); }
      { const [y, z] = at(.79, .052); box(g, x, y, z, .43, .64, .034, SHELL, 0, { q: lq, r: .12 }); }
      { const [y, z] = at(1.165, .005); box(g, x, y, z, .31, .2, .11, fab, SOFT, { q: lq, r: .075 }); }
      // the cloth: over the top of it
      const c = hang(group('cloth', x, 1.2, zc + .3, { side: s, R: .16, mass: .08, out: [0, .3], strength: strong(.1, .62, zc, 24 + n) }), g);
      { const [y, z] = at(1.203, -.056); box(c, x, y, z, .21, .12, .008, CLOTH, 3, { q: lq, r: .03 }); }
      { const [y, z] = at(1.268, .006); box(c, x, y, z, .21, .008, .12, CLOTH, 3, { q: lq }); }
      { const [y, z] = at(1.19, .066); box(c, x, y, z, .21, .15, .008, CLOTH, 3, { q: lq, r: .03 }); }
      // on its back: the table folded up, its catch, the pocket, what is in it
      { const [y, z] = at(.855, .077); box(g, x, y, z, .35, .23, .017, 0xc4c7c6, 0, { q: lq, r: .03 }); }
      { const [y, z] = at(.99, .079); box(g, x, y, z, .05, .028, .025, DARK, 0, { q: lq, r: .01 }); }
      { const [y, z] = at(.62, .082); box(g, x, y, z, .36, .17, .014, 0x1b2740, 3, { q: lq, r: .02 }); box(g, x, y + .085, z + .003, .36, .016, .018, DARK, 0, { q: lq }); }
      if (q() < .65) { const card = hang(group('card', x + .05 * s, .75, zc + .3, { side: s, R: .15, mass: .06, out: [0, .5], strength: strong(.05, .5, zc, 26) }), g); const [y, z] = at(.69, .075 + .012); box(card, x + q.range(-.07, .07), y, z, .14, .22, .006, 0xd5dad6, 0, { q: lq, r: .012 }); }
      // the belt, lying where it was left
      const a = q.range(-.5, .5), b2 = q.range(-.5, .5);
      box(g, x - .11, .497, zc + .03 + .04 * a, .2, .009, .045, RUBBER, 3, { q: ry(a * .5) }); box(g, x + .11, .497, zc + .03 + .04 * b2, .2, .009, .045, RUBBER, 3, { q: ry(b2 * .5) });
      box(g, x - .015 + .03 * a, .504, zc + .03, .062, .016, .052, CHROME, 2, { r: .01, q: ry(a * .4) });
    }
    for (let j = 0; j < 4; j++) {
      const x = s * Math.min(1.73, Math.max(.268, .263 + .494 * j));
      box(g, x, .655, zc + .03, .05, .045, .4, DARK, SOFT, { r: .022 }); box(g, x, .56, zc + .19, .045, .17, .07, DARK);
    }
    for (const x of [.47, 1.47]) { box(g, s * x, .19, zc + .06, .045, .37, .06, METAL, 2); box(g, s * x, .025, zc + .06, .07, .03, .36, METAL, 2); }
    box(g, s * 1.005, .32, zc + .06, 1.46, .055, .06, METAL, 2); box(g, s * 1.005, .3, zc - .14, 1.46, .035, .035, METAL, 2);
  });

  // ------------------------------------------------------------------ the front: the cockpit bulkhead, what is on it, the galley, the door
  const front = group('front', 0, 1.1, -.03, { R: 1.9, mass: 1.6, out: [0, 1], strength: .5 + .1 * r() });
  const cw = COCKPIT.w / 2;
  for (const s of sides) box(front, s * (cw + 1.82) / 2, 1.13, -.027, 1.82 - cw, 2.3, .07, 0xd2d1c9);
  box(front, 0, (COCKPIT.h + 2.28) / 2, -.027, 2 * cw, 2.28 - COCKPIT.h, .07, 0xd2d1c9);
  for (const s of sides) box(front, s * (cw + .012), COCKPIT.h / 2, .012, .032, COCKPIT.h, .012, 0x74787a, 2);
  box(front, 0, COCKPIT.h + .012, .012, 2 * cw + .056, .032, .012, 0x74787a, 2);
  // (behind the gap round the door: nothing is seen through it)
  for (const s of sides) box(front, s * (cw - .006), COCKPIT.h / 2, -.055, .04, COCKPIT.h + .03, .012, 0x24262a);
  box(front, 0, COCKPIT.h - .002, -.055, 2 * cw + .02, .04, .012, 0x24262a); box(front, 0, .002, -.055, 2 * cw, .02, .012, 0x24262a);
  // the keys beside it, with nothing on them, and a red point
  box(front, .465, 1.27, .018, .11, .17, .02, METAL, 2, { r: .015 });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) box(front, .437 + .028 * i, 1.212 + .03 * j, .032, .021, .022, .01, DARK, 0, { r: .006 });
  box(front, .5, 1.34, .03, .012, .012, .008, 0xd03020, 4, { r: .006 });
  // a seat for one of the crew, folded up, and its harness
  box(front, -1.08, 1.14, .045, .46, .62, .07, FAB, SOFT, { r: .05 }); box(front, -1.08, 1.63, .04, .3, .22, .06, FAB, SOFT, { r: .06 });
  box(front, -1.08, .66, .085, .46, .34, .13, DARK, 0, { r: .05 }); box(front, -1.08, .66, .156, .4, .28, .012, FAB, SOFT, { r: .04 });
  for (const s of sides) { box(front, -1.08 + s * .11, 1.2, .086, .045, .56, .008, RUBBER, 3); box(front, -1.08 + s * .25, .92, .035, .03, 1.2, .025, METAL, 2); }
  box(front, -1.08, .93, .092, .09, .06, .015, CHROME, 2, { r: .02 });
  // an extinguisher in its strap, a lamp in its holder
  box(front, .72, .5, .06, .11, .36, .11, 0x8c2a22, 2, { r: .05 }); box(front, .72, .71, .06, .04, .07, .05, RUBBER); box(front, .72, .5, .12, .12, .03, .008, METAL, 2);
  box(front, .72, 1.02, .035, .07, .22, .05, 0xd8a41c, 0, { r: .025 }); box(front, .72, 1.02, .065, .08, .035, .012, RUBBER);
  // (ahead of it, the side of the nose)
  for (const s of sides) { for (let j = WALL[0]; j < SHOULDER[1]; j++) facet(front, j, s, -1.3, 0, .02, 0, 0xd8dad8, SKIN); box(front, s * 1.3, -.06, -.04, 1, .09, .08, 0x8d9190, 2); }

  // the door to the cockpit: narrow, shut, a hole to look out by
  const cockpit = hang(group('cockpit', 0, .97, -.02, { R: .9, mass: .9, out: [0, .2], strength: .42 + .04 * r() }), front);
  box(cockpit, 0, COCKPIT.h / 2 + .002, -.02, COCKPIT.w - .012, COCKPIT.h - .008, .05, 0xc4c3bb);
  for (const s of sides) box(cockpit, s * .25, 1.02, .007, .008, 1.55, .004, 0x8c8b84);
  for (const y of [.245, 1.8]) box(cockpit, 0, y, .007, .508, .008, .004, 0x8c8b84);
  box(cockpit, 0, .12, .008, .56, .2, .006, METAL, 2);
  for (let j = 0; j < 6; j++) box(cockpit, 0, .36 + .032 * j, .009, .34, .011, .006, 0x34373a);
  box(cockpit, 0, 1.52, .01, .058, .058, .008, CHROME, 2, { r: .029 }); box(cockpit, 0, 1.52, .016, .026, .026, .006, 0x0b0d10, 2, { r: .013 });
  box(cockpit, .225, 1.04, .018, .045, .12, .03, CHROME, 2, { r: .012 }); box(cockpit, .19, 1.06, .04, .11, .028, .022, CHROME, 2, { r: .011 }); box(cockpit, .225, .92, .012, .032, .032, .008, DARK, 0, { r: .016 });

  // the galley across from the door: trolleys under a counter, ovens, a coffee machine, cupboards over them
  const unit = (s0, z0, z1, floor) => {
    const k = slotAt((z0 + z1) / 2), g = hang(group('cupboard', s0 * 1.4, 1.1, (z0 + z1) / 2, { side: s0, R: 1.1, mass: 1.5, out: [s0, .3], strength: strong(.42, .68, z0, 11) }), floor ?? bay[k].floor[s0 < 0 ? 0 : 1]);
    return g;
  };
  // (a run of it along z from z0 to z1, its face at x = `face`, looking towards -x)
  const galley = (g, face, z0, z1) => {
    const z = (z0 + z1) / 2, d = z1 - z0;
    box(g, face + .4, 1.12, z, .66, 2.24, d - .006, 0xb4b7b6, 2);
    const n = Math.round(d / .31), w = d / n;
    for (let i = 0; i < n; i++) {
      const c = z0 + (i + .5) * w;
      box(g, face + .058, .53, c, .03, .86, w - .022, 0x8e9497, 2, { r: .025 }); box(g, face + .038, .93, c, .02, .025, w * .6, CHROME, 2, { r: .008 });
      box(g, face + .04, .8, c + w * .28, .012, .05, .032, i % 2 ? 0x9a2e26 : 0x2e7a48, 0, { r: .012 }); box(g, face + .06, .05, c - w * .3, .05, .07, .05, RUBBER, 0, { r: .024 }); box(g, face + .06, .05, c + w * .3, .05, .07, .05, RUBBER, 0, { r: .024 });
      box(g, face + .052, 1.86, c, .022, .52, w - .018, BIN, 0, { r: .04 }); box(g, face + .036, 1.66, c, .012, .03, .08, CHROME, 2);
    }
    box(g, face + .05, 1.02, z, .12, .045, d, 0x5d6366, 2); box(g, face + .068, 2.17, z, .012, .06, d, 0x77797a);
    for (let i = 0; i < Math.floor(d / .5); i++) {
      const c = z0 + .28 + .5 * i;
      if (i % 3 === 1) { box(g, face + .065, 1.26, c, .02, .4, .42, 0x25282a, 2); box(g, face + .048, 1.19, c - .08, .05, .17, .13, 0x101418, 2, { r: .05 }); box(g, face + .045, 1.36, c, .02, .09, .34, CHROME, 2); box(g, face + .032, 1.36, c + .12, .006, .016, .016, 0xd06a20, 4, { r: .008 }); }
      else { box(g, face + .064, 1.3, c, .022, .36, .42, DARK, 0, { r: .03 }); box(g, face + .05, 1.32, c, .012, .22, .3, 0x15181c, 2, { r: .03 }); box(g, face + .042, 1.14, c, .016, .022, .24, CHROME, 2, { r: .008 }); box(g, face + .048, 1.455, c + .14, .006, .018, .018, i % 2 ? 0x2ea050 : 0xd06a20, 4, { r: .009 }); }
    }
  };
  galley(unit(1, 0, 1), 1.04, .02, 1); galley(unit(1, 1, 2), 1.04, 1, 2);
  // and at the end of it: a partition to either side of the way through, what people read in its pockets, a curtain drawn back
  const partition = (s, z, curtain, pockets) => {
    const g = hang(group('cupboard', s * 1.05, 1.1, z, { side: s, R: .9, mass: 1, out: [s, .3], strength: strong(.36, .6, z, 27) }), bay[slotAt(z)].floor[s < 0 ? 0 : 1]);
    box(g, s * 1.06, 1.12, z, 1.36, 2.24, .05, 0xc9c8c0); box(g, s * .385, 1.12, z, .025, 2.24, .075, METAL, 2);
    if (pockets) { box(g, s * 1.05, .9, z + .045, .9, .32, .04, 0x9aa0a4, 0, { r: .04 }); for (let j = 0; j < 4; j++) box(g, s * (.72 + .22 * j), 1.05 + .03 * r(), z + .05, .17, .2, .012, r.pick([0xd0d4d8, 0x8aa0b0, 0xc4bca8]), 0, { r: .01 }); }
    if (curtain) { for (let j = 0; j < 7; j++) box(g, s * (.405 + .034 * j), 1.1, z + (j % 2 ? .045 : .075), .045, 1.92, .03, j % 2 ? 0x2c3252 : 0x353c60, 3, { r: .012 }); box(g, s * .5, 1.05, z + .1, .27, .07, .012, 0x20243a); box(g, s * .9, 2.08, z + .05, 1.1, .025, .025, CHROME, 2); }
    return g;
  };
  partition(-1, 2.2, false, true); partition(1, 2.2, true, true);
  // the way through under it
  box(bay[2].ceiling, 0, 2.14, 2.2, .76, .14, .07, 0xc9c8c0);

  // the door: a plug, shut from outside in, its slide packed on the foot of it, a window with the blind down, a lever
  const door = hang(group('entry', -1.93, .93, DOOR.z, { R: 1.1, mass: 1.2, out: [-1, .1], strength: .44 + .05 * r() }), front);
  const dz = DOOR.z;
  box(door, -1.945, .935, dz, .12, DOOR.h - .014, DOOR.w - .016, 0xdcdcd4, 0, { r: DOOR.r - .008 });
  box(door, -1.868, .965, dz, .034, 1.72, DOOR.w - .12, 0xcecdc5, SOFT, { r: .15 });
  box(door, -1.82, .31, dz, .11, .48, .66, 0xbab8ae, SOFT, { r: .07 }); box(door, -1.762, .5, dz, .006, .02, .56, 0x6c6a62);
  box(door, -1.846, 1.45, dz, .016, .34, .25, CHROME, 2, { r: .11 }); box(door, -1.836, 1.45, dz, .014, .27, .18, 0xd8d6cb, 0, { r: .085 }); box(door, -1.828, 1.335, dz, .012, .016, .06, DARK);
  box(door, -1.848, 1.06, dz - .03, .014, .13, .44, 0x55585c, 0, { r: .05 }); box(door, -1.826, 1.06, dz - .06, .03, .042, .34, CHROME, 2, { r: .018, q: rx(-.14) }); box(door, -1.83, 1.075, dz + .12, .036, .07, .07, METAL, 2, { r: .035 });
  box(door, -1.83, 1.12, dz + .29, .03, .5, .032, CHROME, 2, { r: .014 }); box(door, -1.848, .72, dz - .2, .012, .05, .14, 0x9a2e26, 0, { r: .012 });
  box(door, -2.012, 1.45, dz, .012, .3, .21, 0x6f7478, 2, { r: .09 }); box(door, -2.019, 1.45, dz, .006, .24, .16, 0xc8c6bc, 0, { r: .075 });
  box(door, -2.012, .98, dz + .2, .012, .1, .2, 0x6f7478, 2, { r: .03 }); box(door, -2.021, .98, dz + .2, .014, .034, .15, RUBBER, 0, { r: .012 });
  box(door, -2.008, .9, dz, .004, 1.7, .01, 0x9a9c98, 0, {}); for (const y of [.45, 1.25]) box(door, -2.035, y, dz - .4, .07, .07, .07, METAL, 2, { r: .02 });   // (its hinges)
  // the frame it shuts into: the depth of the side of an aircraft, a rubber seal, a plate to step over
  {
    const g = bay[1].panel[0], f = bay[1].frame[0], hw = DOOR.w / 2, hh = DOOR.h, R = DOOR.r;
    // (round the edge of the hole: from the floor up one side, over, and down the other)
    const path = [[dz - hw, 0], [dz - hw, hh - R]];
    for (let j = 1; j <= 4; j++) { const a = PI - j * PI / 8; path.push([dz - hw + R + R * Math.cos(a), hh - R + R * Math.sin(a)]); }
    for (let j = 0; j <= 4; j++) { const a = PI / 2 - j * PI / 8; path.push([dz + hw - R + R * Math.cos(a), hh - R + R * Math.sin(a)]); }
    path.push([dz + hw, 0]);
    for (let j = 0; j + 1 < path.length; j++) {
      const [az, ay] = path[j], [bz, by] = path[j + 1], L = Math.hypot(bz - az, by - ay), a = Math.atan2(by - ay, bz - az), mz = (az + bz) / 2, my = (ay + by) / 2;
      // outwards of the hole, across the line
      const nz = -Math.sin(a), ny = Math.cos(a);
      box(j < path.length / 2 ? f : g, -1.905, my + ny * .016, mz + nz * .016, .31, .03, L + .012, 0x9ba0a2, 2, { q: rx(-a) });
      box(j < path.length / 2 ? f : g, -1.868, my - ny * .002, mz - nz * .002, .02, .012, L + .006, RUBBER, 0, { q: rx(-a) });
      box(g, -1.737, my + ny * .03, mz + nz * .03, .012, .055, L + .02, 0xa9ada9, 2, { q: rx(-a) });
    }
    box(bay[1].floor[0], -1.905, -.026, dz, .33, .066, DOOR.w, 0x8d9295, 2);
    for (let j = 0; j < 5; j++) box(bay[1].floor[0], -2.01 + .06 * j, .008, dz, .016, .006, DOOR.w - .06, 0xb4b9bb, 2);
    // the sign that says which way out, without saying it
    box(bay[1].panel[0], -1.6, 2.06, dz, .04, .13, .34, 0x1f7a46, SIGN, { r: .02 });
  }
  // over the aisle further down, and at the back
  for (const z of [FRONT + PITCH * 8, AFT - .05]) { const b = bay[slotAt(z - .01)]; const g = hang(group('lamp', 0, 2.12, z, { R: .2, mass: .2, out: [0, -.3], strength: strong(.2, .5, z, 28) }), b.ceiling); box(g, 0, 2.125, z - .02, .32, .12, .03, 0x1f7a46, SIGN, { r: .02 }); box(g, 0, 2.19, z - .02, .04, .03, .025, METAL, 2); }
  // a panel of light over where one comes in
  { const g = hang(group('lamp', -.3, 2.19, 1, { R: .4, mass: .4, out: [0, -.3], strength: .4 }), bay[1].ceiling); box(g, -.3, 2.2, 1, .5, .012, .5, 0xfff6e2, 4, { r: .08 }); box(g, -.3, 2.205, 1, .56, .012, .56, METAL, 2, { r: .1 }); }

  // ------------------------------------------------------------------ the back: two lavatories, a galley, two more doors, the last wall
  sides.forEach((s) => {
    const z0 = AFT + .04, z1 = AFT + 1.46, z = (z0 + z1) / 2, g = unit(s, z0, z1);
    box(g, s * 1.13, 1.12, z, 1.26, 2.24, z1 - z0, 0xc7c6be);
    // its folding door, on the aisle
    for (const [c, d] of [[z - .185, .36], [z + .185, .36]]) box(g, s * .494, .985, c, .022, 1.9, d, 0xd5d4cc, 0, { r: .05 });
    box(g, s * .476, 1.02, z + .09, .02, .16, .03, CHROME, 2, { r: .01 }); box(g, s * .48, 1.42, z + .19, .008, .04, .08, 0x2e7a48, 4, { r: .018 }); box(g, s * .48, 1.62, z - .16, .008, .16, .22, DARK, 0, { r: .03 });
    box(g, s * .48, .12, z, .008, .14, .66, METAL, 2);
    // a sign over it
    box(g, s * .474, 2.06, z, .02, .1, .2, 0x3a4658, 2, { r: .02 }); box(g, s * .462, 2.06, z - .04, .006, .045, .045, 0x8a2f26, 4, { r: .022 });
  });
  partition(-1, AFT - .02, true, false); partition(1, AFT - .02, false, false);
  // (at the back the units stand across it)
  {
    const g = unit(1, AFT + 2.5, LENGTH - .1, bay[SLOTS - 1].floor[1]), z = LENGTH - .42;
    box(g, 0, 1.12, z + .06, 2.6, 2.24, .6, 0xb4b7b6, 2);
    for (let i = 0; i < 8; i++) {
      const x = -1.19 + .34 * i;
      box(g, x, .53, z - .25, .315, .86, .03, 0x8e9497, 2, { r: .025 }); box(g, x, .93, z - .275, .2, .025, .02, CHROME, 2, { r: .008 }); box(g, x + .09, .8, z - .272, .032, .05, .012, i % 3 ? 0x9a2e26 : 0x2e7a48, 0, { r: .012 });
      box(g, x, 1.86, z - .252, .32, .52, .022, BIN, 0, { r: .04 }); box(g, x, 1.66, z - .27, .08, .03, .012, CHROME, 2);
      // over the counter: an oven, a machine for coffee with its jug, a drawer or two
      if (i % 4 === 1 || i === 6) { box(g, x, 1.3, z - .25, .3, .36, .022, DARK, 0, { r: .03 }); box(g, x, 1.32, z - .265, .22, .2, .012, 0x15181c, 2, { r: .03 }); box(g, x, 1.16, z - .272, .18, .022, .016, CHROME, 2, { r: .008 }); }
      else if (i % 4 === 3) { box(g, x, 1.36, z - .25, .3, .22, .024, 0x25282a, 2); box(g, x - .05, 1.16, z - .29, .1, .14, .1, 0x101418, 2, { r: .045 }); box(g, x - .05, 1.245, z - .29, .085, .02, .085, 0x8a2f26, 0, { r: .01 }); box(g, x + .09, 1.38, z - .266, .016, .016, .006, 0xd06a20, 4, { r: .008 }); }
      else for (const y of [1.2, 1.4]) { box(g, x, y, z - .25, .3, .18, .022, 0xa9adaf, 2, { r: .02 }); box(g, x, y + .05, z - .266, .09, .02, .012, DARK, 0, { r: .008 }); }
    }
    box(g, 0, 1.02, z - .26, 2.72, .035, .12, CHROME, 2);
  }
  sides.forEach((s, n) => {
    const b = bay[slotAt(AFT + 2)], p = b.panel[n], z = AFT + 2;
    for (const q of [z - .42, z + .42]) box(p, s * 1.74, .93, q, .05, 1.86, .035, METAL, 2);
    box(p, s * 1.7, 1.87, z, .11, .035, .875, METAL, 2); box(p, s * 1.752, 1.45, z, .016, .32, .23, CHROME, 2, { r: .1 }); box(p, s * 1.742, 1.45, z, .012, .26, .17, CLOTH, 0, { r: .08 });
    box(p, s * 1.73, 1.02, z - .1, .035, .045, .32, CHROME, 2, { r: .018 }); box(p, s * 1.73, .3, z, .09, .44, .62, 0xbab8ae, SOFT, { r: .07 });
    box(p, s * 1.63, 2.05, z, .04, .13, .34, 0x1f7a46, SIGN, { r: .02 });
    const g = hang(group('cupboard', s * 1.45, .8, AFT + 1.62, { side: s, R: .5, mass: .7, out: [s, .3], strength: strong(.3, .55, z, 29) }), b.floor[n]);
    box(g, s * 1.45, 1.1, AFT + 1.53, .46, .66, .07, FAB, SOFT, { r: .05 }); box(g, s * 1.45, .55, AFT + 1.56, .46, .36, .13, DARK, 0, { r: .05 }); for (const e of sides) box(g, s * 1.45 + e * .1, 1.14, AFT + 1.575, .045, .56, .008, RUBBER, 3);
  });
  const tail = group('tail', 0, 1.1, LENGTH, { R: 2.2, mass: 1.6, out: [0, .2], strength: .62 });
  box(tail, 0, 1.13, LENGTH + .025, 3.66, 2.34, .07, 0xcac9c1);
  for (let k = 0; k < 5; k++) box(tail, 0, 1.2, LENGTH + .1 + .001 * k, 3.2 - .62 * k, .05, .04, ZINC, GREEN);
  return { parts, groups, bay, front, tail, seed };
}

// What is put on the last metres of the bridge (never comes apart, and is gone with the airport): it is becoming the aircraft already, lining and
// windows and lamps; and it ends against the side of it, with rubber round about and a gap to step over. In the same metres
export const BRIDGE = { z0: -.5, z1: 2, h: 2.5, from: -5.2 };
export function buildBridge() {
  const parts = [];
  const box = (x, y, z, w, h, d, color, mat = 0, o = {}) => parts.push({ g: 0, x, y, z, w, h, d, q: o.q || [0, 0, 0, 1], r: o.r || 0, color, mat });
  const { z0, z1, from } = BRIDGE, mid = (z0 + z1) / 2;
  // the hood: rubber, in folds, between the roof of the bridge and the side of the aircraft, and down the sides of it
  for (let k = 0; k < 3; k++) {
    const x = -2.11 - .085 * k, t = .06 * k, c = k & 1 ? 0x4a4d52 : 0x1c1d20;
    box(x, 2.33 + .03 * k, mid, .075, .36 - t, z1 - z0, c, 3);
    for (const [z, s] of [[z0, 1], [z1, -1]]) box(x, 1.08, z + s * (.09 - .025 * k), .075, 2.2, .17 - .045 * k, c, 3);
  }
  // the gap: dark, under the lip of the floor, and a strip of metal with yellow on its edge
  box(-2.085, .005, mid, .045, .006, z1 - z0, 0x020203, 3); box(-2.17, .004, mid, .12, .008, z1 - z0 - .3, 0x8d9295, 2); box(-2.235, .006, mid, .025, .008, z1 - z0 - .3, 0xb98a1c);
  // the ceiling comes down, and gets its two lamps along
  for (const [a, b, y] of [[from, -4.1, 2.44], [-4.1, -3.1, 2.36], [-3.1, -2.36, 2.27]]) {
    const x = (a + b) / 2, d = b - a;
    box(x, y + .03, mid, d, .05, z1 - z0, CEIL); box(a, y + .045, mid, .02, .1, z1 - z0, CEIL);
    for (const s of [-1, 1]) { box(x, y - .001, mid + s * .66, d - .03, .012, .06, 0xfff6e2, 4); box(x, y + .012, mid + s * .73, d, .03, .04, CEIL); }
  }
  // the sides: a dado, windows with their blinds down, and over them what leans in
  for (const [z, s] of [[z0, 1], [z1, -1]]) {
    const end = s > 0 ? -2.42 : -2.34, a = from + (s > 0 ? .8 : 0), d = end - a, x = (a + end) / 2;
    box(x, .29, z + s * .045, d, .58, .03, DADO); box(x, 1, z + s * .025, d, .88, .03, LINING, GLAZE);
    box(x, 1.67, z + s * .075, d, .49, .025, LINING, 0, { q: rx(s * .2) }); box(x, 2.03, z + s * .175, d, .3, .025, LINING, 0, { q: rx(s * .34) });
    box(x, .08, z + s * .064, d, .12, .012, 0x55585c); box(a, 1.1, z + s * .06, .05, 2.2, .1, BIN, 0, { r: .02 }); box(end, 1.1, z + s * .07, .05, 2.2, .1, BIN, 0, { r: .02 });
    box(x, 1.44, z + s * .058, d, .03, .03, CHROME, 2);
  }
  // further back: only the ribs of it, leaning in the same way
  for (const x of [-6.6, -5.8]) { for (const [z, s] of [[z0, 1], [z1, -1]]) { box(x, .72, z + s * .02, .07, 1.44, .035, 0xc9cbc8); box(x, 1.9, z + s * .09, .07, .95, .035, 0xc9cbc8, 0, { q: rx(s * .16) }); } box(x, 2.38, mid, .07, .035, 2.2, 0xc9cbc8); }
  return parts;
}

// ------------------------------------------------------------------------------------------
// The order it goes in
// ------------------------------------------------------------------------------------------
const NEVER = 1e6;
// seconds after the door: when the load begins to tell and when nothing is left
export const LOAD = { from: 13.2, to: 26 };
const STRAIN = 1.5;   // s something great is felt before it goes
const HOLES = { skin: 1, roof: 1.4, keel: .5, cockpit: 2, entry: 3, front: 5, tail: 5 };   // how much air each lets in
export class Breakup {
  constructor(craft) {
    this.craft = craft; this.seed = craft.seed;
    const n = craft.groups.length;
    this.high = Math.ceil(n / ACROSS) * ROWS;
    this.motion = new Float32Array(ACROSS * this.high * 4);
    this.open = new Float32Array((OPEN + 1) * 4);     // how much white there is to a stretch of it: left, right, up, down (drawn: smooth)
    this.want = new Float32Array((OPEN + 1) * 4); this.ends = [0, 0]; this.wantEnds = [0, 0];
    this.raw = new Float32Array(SLOTS * 4);
    this.reset();
  }
  reset() {
    this.events = []; this.dirty = true; this.load = 0; this.first = null; this.tailAt = null; this.count = 0;
    this.open.fill(0); this.want.fill(0); this.raw.fill(0); this.ends.fill(0); this.wantEnds.fill(0);
    for (const g of this.craft.groups) { g.gone = g.held = g.said = false; g.t0 = NEVER; g.rolled = false; const m = this.at(g, 0); this.motion.set([g.x, g.y, g.z, g.R], m); this.motion.set([g.x, g.y, g.z, NEVER], this.at(g, 1)); this.motion.set([1, NEVER, g.kind === 'ribs' || g.kind === 'keel' ? .2 : g.mass < .5 ? 1 : .6, frand(this.seed, g.id, 3, 9)], this.at(g, 5)); }
    this.big = [];
    const r = makeRng(hash(this.seed, 1, 2, 907));
    // whole pieces of the hull: two to four metres of one side, or of the roof
    for (let k = 0; k < 5; k++) this.big.push({ at: .4 + .11 * k + .05 * r(), z: r(), n: r.int(3, 5), side: r.pick([-1, 1, 1, -1, 0]), done: false });
    this.tail = { at: .3 + .05 * r(), done: false };
    this.opened = this.leak = 0;   // (how much of the hull is gone, for what it sounds like: `hole`; and how much of what is in front of it)
  }
  at(g, row) { return (Math.floor(g.id / ACROSS) * ROWS + row) * ACROSS * 4 + (g.id % ACROSS) * 4; }
  // t: seconds since the door shut; p: { x, z, look } where somebody is, and the way they look along the aisle (-1 .. 1, 1 to the tail)
  update(t, dt, p) {
    this.events.length = 0;
    const u = (this.load = (t - LOAD.from) / (LOAD.to - LOAD.from)), { groups } = this.craft;
    if (u > -.07 && !this.first) this.blinds(t, p);
    if (u > 0) {
      for (const g of groups) {
        if (g.blind !== undefined && !g.rolled && !g.gone && u > g.blind) this.roll(g, t);
        if (g.gone || g.after && !g.after.gone) continue;
        const d = Math.hypot(.6 * (g.x - p.x), g.z - p.z), near = Math.exp(-((d / 3.4) ** 2)), floor = g.kind === 'aisle' || g.kind === 'floor';
        // (and of the aisle a good piece of what is in front of them, to the end)
        if (floor && d < HELD || g.kind === 'aisle' && d < HELD + 2.4 && (g.z - p.z) * p.look > 0) continue;
        if (u > Math.min(.985 + .03 * near, g.strength + this.hold(g, p))) this.release([g], t + (g.mass > .3 ? .25 + .3 * frand(this.seed, g.id, 1, 1) : .05));
      }
      this.strains(u, p);
      for (const b of this.big) if (!b.done && u > b.at) { b.done = true; this.section(b, t, p); }
      if (!this.tail.done && u > this.tail.at) { this.tail.done = true; this.stern(t, p); }
    }
    const e = 1 - Math.exp(-dt * 7);
    for (let k = 0; k < this.open.length; k++) this.open[k] += (this.want[k] - this.open[k]) * e;
    for (let k = 0; k < 2; k++) this.ends[k] += (this.wantEnds[k] - this.ends[k]) * e;
  }
  // What is great is felt before it goes (it is only heard: wreck-sound.js): `in` seconds from now
  strains(u, p) {
    const T = LOAD.to - LOAD.from, say = (o, kind, in_, x, z) => { if (o.said) return; o.said = true; this.events.push({ type: 'strain', kind, in: in_, x, y: 1, z }); };
    for (const b of this.big) if (!b.done && u > b.at - STRAIN / T) { const { z, set } = this.where(b, p); if (set.some((g) => g.strength + this.hold(g, p) > b.at)) say(b, 'hull', (b.at - u) * T + .45, 1.8 * b.side, z); }
    if (!this.tail.done && p.z + 5 <= LENGTH - 1.5 && u > this.tail.at - 1.5 * STRAIN / T) say(this.tail, 'stern', (this.tail.at - u) * T + .7, 0, LENGTH - 3);
    for (const kind of ['cockpit', 'entry', 'front']) {
      const g = (this[kind] ||= this.craft.groups.find((q) => q.kind === kind));
      if (g.gone || g.said || u < g.strength - .1) continue;
      const at = Math.min(.985, g.strength + this.hold(g, p)); if (u > at - .8 * STRAIN / T) say(g, kind, (at - u) * T + .4, g.x, g.z);
    }
  }
  // how much longer something holds for being close to them
  hold(g, p) { const d = Math.hypot(.6 * (g.x - p.x), g.z - p.z), near = Math.exp(-((d / 3.4) ** 2)); return g.kind === 'aisle' || g.kind === 'floor' ? .2 * near : g.kind === 'ribs' || g.kind === 'seats' ? .3 * near : g.mass > .3 ? .16 * near : .05 * near; }
  // the first of it: one blind goes up by itself, some rows off, the way they are looking
  blinds(t, p) {
    const to = Math.max(FRONT + 1, Math.min(AFT - 1, p.z + (p.look < 0 ? -3.6 : 3.6))), n = frand(this.seed, 8, 8, 1) < .5 ? 0 : 1;
    this.first = this.craft.bay.reduce((a, b) => (b.panel[n] && b.panel[n].blind < 9 && Math.abs(b.z - to) < Math.abs((a?.z ?? 1e9) - to) ? b : a), null).panel[n];
    this.roll(this.first, t);
  }
  roll(g, t) { g.rolled = true; this.motion[this.at(g, 5) + 1] = t; this.dirty = true; this.light(g.slot); this.events.push({ type: 'blind', x: g.x, y: WINDOW.y, z: g.z }); }
  // some metres of a side at once: what there still is of it, if that is far enough from them
  where(b, p) {
    const { bay } = this.craft, k0 = Math.round(3 + b.z * (SLOTS - 4 - b.n)), n = b.side < 0 ? 0 : 1, set = [], z = bay[Math.min(SLOTS - 1, k0 + (b.n >> 1))].z;
    if (Math.abs(z - p.z) >= 2.6) for (let k = k0; k < Math.min(SLOTS, k0 + b.n); k++) set.push(...(b.side ? [bay[k].frame[n]] : [bay[k].crown, bay[k].shoulder[0], bay[k].shoulder[1]]));
    return { z, set: set.filter((g) => !g.gone) };
  }
  section(b, t, p) { this.release(this.where(b, p).set, t + .45, 'hull'); }
  // the far end, a good deal of it, in one piece: as much as leaves some metres to whoever is watching
  stern(t, p) {
    const { groups, tail } = this.craft, from = Math.max(LENGTH - 6, p.z + 5);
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
    for (const g of all) { const q = g.mass; x += g.x * q; y += g.y * q; z += g.z * q; w += q; mass = Math.max(mass, q); zMax = Math.max(zMax, g.z + .4); zMin = Math.min(zMin, g.z - .4); }
    x /= w; y /= w; z /= w;
    const R = Math.max(lead.R, Math.hypot(lead.R, (zMax - zMin) / 2 - .4)), light = mass < .3, kind = how || lead.kind, inside = !how && ['panel', 'matting', 'door', 'cloth', 'cup', 'card', 'ceiling', 'lamp'].includes(kind), s = lead.side;
    // the joint that holds longest: at its trailing edge (a locker's door has it along the top, a cloth has none)
    const H = kind === 'door' ? [lead.x, lead.y + .22, lead.z] : kind === 'seats' ? [lead.x, .05, z + .3] : kind === 'cockpit' ? [COCKPIT.w / 2, lead.y, 0] : kind === 'entry' ? [lead.x, lead.y, lead.z + DOOR.w / 2] : [x, y, zMax];
    const lift = (.35 + .5 * f(1)) * (how ? .32 : 1), hinge = kind === 'door' ? [0, 0, -s * 1.5] : kind === 'seats' ? [-.35 - .3 * f(2), 0, 0] : kind === 'cockpit' ? [0, -1.5, 0] : kind === 'entry' ? [0, -.9, 0] : kind === 'stern' ? [0, 0, 0] : light ? [0, 0, 0]
      : kind === 'ceiling' || kind === 'lamp' ? [-lift, 0, 0] : s && !inside ? [0, -s * lift, 0] : s ? [0, s * lift * .6, 0] : [(lead.out[1] < 0 ? -1 : 1) * lift, 0, 0];
    const h = light ? .02 : kind === 'stern' ? .5 : how ? .5 : kind === 'cockpit' ? .3 : .16 + .22 * f(3);
    // thrown clear. Which way: out, where it is open; what is inside, down the cabin over the seats
    const [ox, oy] = this.wayOut(lead, inside), fast = light ? 1 : 3.4 + 3.6 * f(4);
    const vx = kind === 'stern' ? .8 * (f(5) - .5) : kind === 'cockpit' ? .5 : inside ? .7 * (f(5) - .5) : ox * fast, vy = kind === 'stern' ? -.7 : kind === 'cockpit' ? .2 : inside ? .5 * (f(6) - .3) : oy * fast + .6;
    const sx = inside ? -x * (.35 + .4 * f(7)) : 0, sy = inside ? 1.6 + .25 * f(8) - y : 0;
    const spin = (how === 'stern' ? .16 : how ? .9 : light ? 13 : 6.5 / (.6 + mass)) * (.6 + .8 * f(9)), a = f(10) * 6.28, b = f(11) * 2 - 1, c = Math.sqrt(1 - b * b);
    const ax = how || kind === 'front' ? [(f(10) < .5 ? -1 : 1) * .8, .3 * b, .5 * c] : [c * Math.cos(a), b, c * Math.sin(a)];
    const top = 34 + 34 * f(12), late = kind === 'stern' ? 2.6 : how ? 1.9 : light ? .75 : .8 + .5 * mass;
    for (const g of all) {
      m.set([x, y, z, R], this.at(g, 0)); m.set([...H, t0], this.at(g, 1)); m.set([...hinge, h], this.at(g, 2)); m.set([...ax.map((v) => v * spin), top], this.at(g, 3)); m.set([vx, vy, sx, sy], this.at(g, 4)); m[this.at(g, 5)] = late;
    }
    this.dirty = true; this.count++;
    for (const g of all) { this.opened += HOLES[g.kind] || 0; if (g.kind === 'panel' || g.kind === 'ceiling') this.leak += .06; }
    for (const k of new Set(all.map((g) => g.slot))) this.light(k);
    if (how === 'stern' || lead === this.craft.tail) this.wantEnds[1] = 1;
    if (lead === this.craft.front) this.wantEnds[0] = 1; else if (kind === 'cockpit') this.wantEnds[0] = Math.max(.5, this.wantEnds[0]);
    this.events.push({ type: 'off', kind, size: how === 'stern' ? 1 : how ? .85 : light ? .1 : Math.min(.6, .2 + .25 * mass), x, y, z, at: t0, top, late });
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
    const { bay } = this.craft, b = bay[k], is = (g) => (!g || g.gone ? 1 : 0), raw = this.raw;
    for (const n of [0, 1]) {
      const p = b.panel[n], bare = p ? (p.gone ? 1 : 0) : is(b.frame[n]), door = k === 1 && !n && this.craft.groups.some((g) => g.kind === 'entry' && g.gone);
      raw[k * 4 + n] = Math.max(p?.rolled ? .16 : 0, .85 * bare * is(b.skin[n]), .2 * is(b.shoulder[n]) * bare, door ? .7 : 0);
    }
    raw[k * 4 + 2] = Math.min(1, is(b.ceiling) * is(b.roof) + .25 * (is(b.shoulder[0]) * (b.locker[0] ? is(b.locker[0]) : 1) + is(b.shoulder[1]) * (b.locker[1] ? is(b.locker[1]) : 1)));
    raw[k * 4 + 3] = is(b.keel) * (is(b.aisle) + is(b.floor[0]) + is(b.floor[1])) / 3;
    for (let i = 0; i <= OPEN; i++) for (let c = 0; c < 4; c++) { let s = 0; for (let j = 0; j < SLOTS; j++) s += raw[j * 4 + c] * (bay[j].d / PITCH) * Math.exp(-Math.abs(i * LENGTH / OPEN - bay[j].z) / 1.3); this.want[i * 4 + c] = Math.min(1.1, s / 2.1); }
  }
  // how far it is open, 0 to 1
  get hole() { return 1 - Math.exp(-this.opened / 55); }
  // how much of it is left, 1 to 0 (for what it sounds like)
  get left() { return 1 - this.craft.groups.reduce((n, g) => n + (g.gone ? 1 : 0), 0) / this.craft.groups.length; }
}
