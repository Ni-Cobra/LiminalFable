// The ways out, one kind to a level (`exit` in worldgen.js). The archetype that builds the place is with the others of its
// level; here is where it lies and how a body goes through it. Pure.
//   spot(h)                   where in its block it is, in cells, out of a hash (default: a side `dir` to face)
//   place(world, bi, bj, base)  the same in world metres, as much of it as `through` needs: x, z, and y, where it is heard
//   through(e, x, y, z)       how far through it a body is: the screen fades with it, to white or black, then the level ends
//   boards                    going through it is not a matter of where they are (`through` never says so) but of what happens there: boarding.js
//   shaft                     there are walls close by all the way down it (audio.js: they go by)
//   deep                      going down it brings you no further from the sound of it
//   tune                      there is a tune in it, which is heard once more on the other side, behind them (ambience.js)
//   light                     its bottom is pure light (materials.js uGlow): `floor` is how high that is, `half` half its width
import { B, CELL, STEP } from './genlib.js';
import { unit } from './kinematics.js';
import { EXIT_DEPTH, EXIT_HALF } from './arch-baths.js';
import { escalatorHead } from './arch-mall.js';
import { along, END, SINK } from './escalator.js';
import { FINAL_HOUSE } from './arch-sports.js';
import { CHUTE } from './arch-play.js';
import { ESTATE } from './arch-estate.js';
import { craftAt } from './arch-aircraft.js';

export const NONE = { fade: 0, white: false, done: false };
const metres = (b, v) => (b * B + v) * CELL;
// is (x, z) in the block it is in?
const inBlock = (e, x, z) => { const half = (B * CELL) / 2; return Math.abs(x - (e.bi + 0.5) * B * CELL) < half && Math.abs(z - (e.bj + 0.5) * B * CELL) < half; };
const DARK = [.9, 2];   // m down the pit: where the light begins to go, and where there is none
const side = (h) => ({ dir: (h >>> 4) % 4 });

// a hole in the carpet
// Black once their eyes are under the edge of it, and nothing after that: not the lit rim going up, not the far wall. (Feet 1.4 m down are eyes level with it)
export const PIT = {
  deep: true, shaft: true,
  spot: (h) => ({ px: 22 + (h % 13), pz: 22 + ((h >>> 8) % 13) }),
  place(world, bi, bj, base) { const { px, pz } = world.exitSpot(bi, bj); return { x: metres(bi, px + 2), z: metres(bj, pz + 2), y: base }; },
  through(e, x, y, z) {
    const depth = e.base - y;
    if (depth <= DARK[0] || Math.hypot(e.x - x, e.z - z) >= 6) return NONE;
    return { fade: unit((depth - DARK[0]) / (DARK[1] - DARK[0])), white: false, done: depth > 30 };
  },
};
// a pool with light at the bottom (y: its surface). The picture goes white from 6 m under, and is gone just over the bottom
export const POOL = {
  deep: true, light: true,
  spot: (h) => ({ px: 26 + (h % 11), pz: 26 + ((h >>> 8) % 11) }),   // its centre
  place(world, bi, bj, base) {
    const { px, pz } = world.exitSpot(bi, bj);
    return { x: metres(bi, px), z: metres(bj, pz), y: base - 0.05, floor: base - EXIT_DEPTH * STEP, half: EXIT_HALF * CELL };
  },
  through(e, x, y, z) {
    if (!inBlock(e, x, z) || Math.abs(x - e.x) > e.half || Math.abs(z - e.z) > e.half) return NONE;
    const s = e.y - 6, p = unit((s - y) / (s - (e.floor + 0.3)));
    return { fade: Math.pow(p, 1.4), white: p > 0, done: p >= 1 };
  },
};
// an escalator still running, down into black (escalator.js). The picture is black from 18 m down as it is (haze.js `pit`);
// the last of it goes so that what is up behind them goes too
export const ESCALATOR = {
  spot: side,
  place(world, bi, bj, base) { return { ...escalatorHead(world, bi, bj), y: base }; },
  through(e, x, y, z) {
    const { s, a } = along(e.run, x, z), depth = e.base - y;
    if (depth <= SINK - 5 || Math.abs(a) > 1.2 || s < 0 || s > (END + 1) * CELL) return NONE;
    const p = unit((depth - (SINK - 5)) / 5);
    return { fade: Math.pow(p, 1.3), white: false, done: p >= 1 };
  },
};
// a slide that goes down through the floor, and the hole beside it
export const SLIDE = {
  deep: true,
  spot: (h) => ({ px: 26 + (h % 5), pz: 26 + ((h >>> 8) % 5), ...side(h) }),   // the middle of the hole
  place(world, bi, bj, base) { const { px, pz } = world.exitSpot(bi, bj); return { x: metres(bi, px), z: metres(bj, pz), y: base, half: CHUTE.half * CELL }; },
  through(e, x, y, z) {
    const depth = e.base - y, [from, to] = CHUTE.fade;
    if (!inBlock(e, x, z) || depth <= from || Math.max(Math.abs(x - e.x), Math.abs(z - e.z)) > e.half + 0.5) return NONE;
    const p = unit((depth - from) / (to - from));
    return { fade: Math.pow(p, 1.3), white: false, done: p >= 1 };
  },
};
// a jet bridge that turns into the inside of an aircraft. Going down it is not what ends the level: they are aboard, the door is shut behind
// them, and it leaves (`boards`: boarding.js has what happens, and says when it is over). It is heard from its gate
export const AIRCRAFT = {
  boards: true,
  spot: side,
  place(world, bi, bj, base) { return { y: base + 1.4, ...craftAt(world, bi, bj) }; },
  through: () => NONE,
};
// the lit room of a house (`plan`), which stands `ground` over the zone's base
const house = (plan, ground) => ({
  tune: true,
  spot: side,
  place(world, bi, bj, base) {
    const p = plan(world.exitSpot(bi, bj).dir, bi, bj);
    return {
      x: metres(bi, p.cx), z: metres(bj, p.cz), y: base + ground + 1, x0: metres(bi, p.x0), z0: metres(bj, p.z0), x1: metres(bi, p.x1), z1: metres(bj, p.z1),
      ax: p.ax, sg: p.sg, line: p.ax ? metres(bj, p.line) : metres(bi, p.line), len: p.len * CELL,
    };
  },
  through(e, x, y, z) {
    if (x < e.x0 || x > e.x1 || z < e.z0 || z > e.z1) return NONE;
    const p = unit((e.sg * ((e.ax ? z : x) - e.line)) / e.len);
    return { fade: Math.pow(p, 1.5), white: p > 0, done: p >= 1 };
  },
});
export const LIT_HOUSE = house(FINAL_HOUSE.plan, FINAL_HOUSE.ground), ESTATE_HOUSE = house(ESTATE.home.plan, 0);
