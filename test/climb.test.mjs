// Climbing (climb.js, holds.js), without a screen: on made-up walls, the real operator goes up, along,
// down, rests, lets go and catches a wall out of the air; then on real ones, picked at random out of the
// sports level, everything the generator counts on being climbable (climbTop) is climbed.
//
//   node test/climb.test.mjs [climbs per seed] [seeds]
import assert from 'node:assert/strict';
import { Player } from '../src/player.js';
import { World } from '../src/worldgen.js';
import { B, CELL, STEP_UP, BODY, SIDES, newStances, stances, climbTop } from '../src/genlib.js';
import { columnHolds, tileHolds } from '../src/holds.js';
import { ARM, LEG } from '../src/climb.js';
import { SENSITIVITY } from '../src/aim.js';
import { Cells } from './lib/cells.mjs';

// a hall with a wall `T` high along x < 0, holds all over it (you stand at x > 0)
class Wall {
  constructor(T, seed = 77, held = true) { this.T = T; this.held = held; this.holdSeed = seed; this.ci = 0; this.map = new Map(); }
  cell(gx, gz) {
    const bi = Math.floor(gx / B), bj = Math.floor(gz / B), key = bi + ',' + bj, n = B * B;
    let c = this.map.get(key);
    if (!c) {
      c = { F: new Float32Array(n), C: new Float32Array(n).fill(this.T + 4), wat: new Float32Array(n).fill(-1e4), fm: new Uint8Array(n), hold: new Uint8Array(n), decks: null };
      for (let z = 0; z < B; z++) for (let x = 0; x < B; x++) { const X = bi * B + x, i = x + z * B; if (X < 0) c.F[i] = this.T; if (X === 0 && this.held) c.hold[i] = 1; }
      this.map.set(key, c);
    }
    this.ci = gx - bi * B + (gz - bj * B) * B;
    return c;
  }
}
const UP = { KeyW: true, Space: true };
function at(T, { salt = 3.3, seed = 77, held = true, x = .7, y = 0 } = {}) {
  const p = new Player(new Wall(T, seed, held), salt);
  p.spawn({ x, y, z: 3.1, yaw: Math.PI / 2, falling: y > 0 });
  return p;
}
let jolt = 0;   // the fastest the lens ever moved on a wall (m/s)
// run for so long; returns every event with its time, checking on the way what must always hold
function run(p, seconds, keys, fps = 60, each) {
  const out = [], dt = 1 / fps;
  for (let k = 0; k < Math.round(seconds * fps); k++) {
    const { x, y, z } = p.body.lens, was = p.climber.on;
    p.update(dt, keys);
    for (const e of p.events) out.push({ ...e, t: k * dt });
    const c = p.climber;
    if (c.on && was) {
      // (the feet may catch a ledge beside the wall, no higher than a step; the picture does not jump)
      const l = p.body.lens, d = Math.hypot(l.x - x, l.y - y, l.z - z);
      jolt = Math.max(jolt, d / dt);
      assert.ok(d < 5.5 * dt + .01, `the picture jumped ${d.toFixed(3)} m on the wall`);
      if (!c.mantle) for (const l of c.limbs) if (l.set && !l.moving && c.V.x > c.ground + .05) {
        // nobody's arms or legs stretch, and what they hold is really there
        const joint = c.V.x + (l.hand ? 1.42 : .93), reach = Math.hypot(l.u - c.U.x - l.side * (l.hand ? .18 : .09), l.v - joint);
        assert.ok(reach < (l.hand ? ARM : LEG) + .09, `${l.hand ? 'an arm' : 'a leg'} ${reach.toFixed(2)} m long`);
        if (l.id) assert.ok(c.columns.size === 0 || holdNear(p, c, l), 'holding on to nothing');
      }
    }
    if (each && each(k * dt) === false) break;
  }
  return out;
}
function holdNear(p, c, l) {
  const i = Math.floor(l.u / CELL), a = Math.round(c.plane / CELL);
  for (let q = -1; q <= 1; q++) for (const h of columnHolds(p.chunks.holdSeed, c.side, a, i + q, l.v - 1, l.v + 1)) if (h.id === l.id) return Math.hypot(h.u - l.u, h.v - l.v) < .3;
  return false;
}
const top = (p, T) => !p.climber.on && p.grounded && Math.abs(p.y - T) < .01 && p.x < 0;
const climb = (T, o = {}, keys = UP, fps = 60) => {
  const p = at(T, o);
  run(p, .3, {});
  let t = 0;
  const ev = run(p, 6 + T * 3, keys, fps, (s) => { t = s; return !top(p, T); });
  return { p, ev, t, ok: top(p, T) };
};

// ---- the holds: the same ones for everybody who asks, on both sides of a tile's edge
{
  const a = tileHolds(5, 0, 12, 3, 4), b = tileHolds(5, 0, 12, 3, 4);
  assert.deepEqual(a, b);
  const all = columnHolds(5, 0, 12, 3, 0, 12);
  assert.ok(all.length > 20 && new Set(all.map((h) => h.id)).size === all.length);
  assert.ok(all.every((h) => h.v > -.3 && h.v < 12.3));
  assert.ok(new Set(all.map((h) => h.kind)).size >= 4, 'all the same');
}
// ---- up, at any height, by anybody, with either key
for (const T of [.8, 1.6, 2.4, 3.4, 5, 8]) for (let k = 0; k < 6; k++) {
  const r = climb(T, { salt: 1 + 7.7 * k, seed: 50 + k });
  assert.ok(r.ok, `${T} m wall, operator ${k}: got to ${r.p.y.toFixed(2)}`);
  if (T > 2) {
    const v = T / r.t;
    assert.ok(v > .35 && v < 1.1, `${T} m at ${v.toFixed(2)} m/s`);
    const hands = r.ev.filter((e) => e.type === 'hold');
    assert.ok(hands.some((e) => e.left) && hands.some((e) => !e.left));
    for (const type of ['grab', 'scuff', 'mantle', 'knee']) assert.ok(r.ev.some((e) => e.type === type), type);
  }
}
for (const keys of [{ Space: true }, { Comma: true }, { KeyW: true, climb: true }]) assert.ok(climb(4, {}, keys).ok, JSON.stringify(keys));
{
  const slow = climb(6).t, fast = climb(6, {}, { ...UP, ShiftLeft: true }).t;
  assert.ok(fast < slow * .85, 'hurrying is quicker');
}
// ---- nothing is a cycle: no two reaches the same, no two operators, but the same one twice
{
  const a = climb(8, { salt: 4 }), b = climb(8, { salt: 4 }), c = climb(8, { salt: 5 });
  const beat = (r) => r.ev.filter((e) => e.type === 'hold').map((e) => +e.t.toFixed(3));
  assert.deepEqual(beat(a), beat(b));
  assert.notDeepEqual(beat(a), beat(c));
  const gaps = beat(a).slice(1).map((t, i) => t - beat(a)[i]), mean = gaps.reduce((s, g) => s + g, 0) / gaps.length;
  assert.ok(Math.sqrt(gaps.reduce((s, g) => s + (g - mean) ** 2, 0) / gaps.length) > .12 * mean, 'as regular as a clock');
}
// ---- the same climb at any frame rate
{
  const t = [30, 60, 144].map((fps) => { const r = climb(6, {}, UP, fps); assert.ok(r.ok); return r.t; });
  assert.ok(Math.max(...t) / Math.min(...t) < 1.15, t.join(' '));
}
// ---- along, down and rest; look away and let go; step off at the bottom; catch it out of the air
{
  const p = at(8, { salt: 2.5 }), c = p.climber;
  run(p, 3.5, UP);
  assert.ok(c.on && p.y > 1);
  const y = p.y, z = p.z;
  run(p, 8, {});
  assert.ok(c.on && Math.abs(p.y - y) < .25 && Math.abs(p.z - z) < .25, 'hanging about');
  run(p, 3, { KeyD: true });
  assert.ok(c.on && Math.abs(p.z - z) > .6, 'along');
  const side = Math.sign(p.z - z), far = p.z;
  run(p, 3, { KeyA: true });
  assert.ok(c.on && (far - p.z) * side > .6, 'and back');
  const high = p.y;
  run(p, 1.2, { KeyS: true });
  assert.ok(c.on && p.y < high - .3, 'down');
  p.body.mouse(-Math.PI / SENSITIVITY, 0);
  run(p, 1.2, {});
  assert.ok(c.on, 'looking round is not letting go');
  const ev = run(p, 2.5, { Space: true }, 60, () => c.on || !p.grounded);
  assert.ok(ev.some((e) => e.type === 'letGo') && !c.on && p.y < .01 && p.x > .3, 'let go');
}
{
  const p = at(6);
  run(p, 2.5, UP);
  run(p, 6, { KeyS: true }, 60, () => p.climber.on);
  assert.ok(!p.climber.on && p.grounded && p.y < .01, 'down to the floor and off');
  run(p, .4, {});
  assert.ok(!p.climber.on);
}
{
  const p = at(6, { x: .45, y: 3 });
  run(p, .25, {});
  assert.ok(!p.grounded);
  run(p, .1, { Space: true });
  assert.ok(p.climber.on && p.y > 1.5, 'caught it falling');
}
// ---- and only then: not without holds, not facing away, not by just walking up to it (keys), but
// on a touch screen by walking into it
{
  const bare = at(4, { held: false });
  run(bare, 2, UP);
  assert.ok(!bare.climber.on && bare.y < .6);
  const away = at(4);
  away.body.mouse(-Math.PI / SENSITIVITY, 0);
  run(away, 1, {});
  run(away, .1, { Space: true });
  assert.ok(!away.climber.on);
  const walk = at(4, { x: 2 });
  run(walk, 3, { KeyW: true });
  assert.ok(!walk.climber.on && walk.y < .01);
  run(walk, .6, { KeyW: true, climb: true });
  assert.ok(walk.climber.on, 'touch');
}
// ---- half a metre is a step, on foot, up and down, and the eyes do not snap up it
{
  const p = at(.5, { held: false, x: 1.5 });
  let last = null, most = 0;
  run(p, 2, { KeyW: true }, 60, () => { const y = p.eyeY(); if (last !== null) most = Math.max(most, Math.abs(y - last)); last = y; });
  assert.ok(Math.abs(p.y - .5) < .01 && p.x < -.5, 'a step of half a metre');
  assert.ok(most < .06, `the eyes jumped ${most.toFixed(3)} m in a frame`);
  const wall = at(.56, { held: false, x: 1.5 });
  run(wall, 2, { KeyW: true });
  assert.ok(wall.y === 0 && wall.x > 0, 'and no more than that');
}
console.log('OK: holds, reaches, limb lengths, up, along, down, rest, letting go, steps of half a metre');

// ---- real walls
const N = +(process.argv[2] ?? 250), seeds = (process.argv[3] || '1234,99,7,31337').split(',').map(Number);
let n = 0, tallest = 0, metres = 0, seconds = 0;
const bad = [], where = {};
for (const seed of seeds) {
  const w = new World(3, seed), cells = new Cells(w), S = newStances(), Q = newStances();
  for (let tries = 0, m = 0; tries < 4e5 && m < N; tries++) {
    const h = (a) => { let x = Math.imul(tries * 7 + a, 2654435761) ^ seed * 977; x = Math.imul(x ^ x >>> 15, 2246822519); return ((x ^ x >>> 13) >>> 0) / 4294967296; };
    const x = Math.floor(h(1) * 8 * B) - 4 * B, z = Math.floor(h(2) * 8 * B) - 4 * B, d = Math.floor(h(3) * 4), k = stances(S, cells, x, z);
    if (!k) continue;
    const q = Math.floor(h(4) * k), y = S.stand[q], head = S.head[q], up = climbTop(cells, x, z, S.at[q], y, d);
    if (up === null) continue;
    const [dx, dz] = SIDES[d], count = stances(Q, cells, x + 2 * dx, z + 2 * dz);
    let to = null;
    for (let j = 0; j < count; j++) if (Q.stand[j] > y + STEP_UP && Math.abs(Q.stand[j] - up) <= STEP_UP && head >= Q.stand[j] + BODY) to = Q.stand[j];
    if (to === null) continue;
    m++; n++;
    const p = new Player(cells, 1 + h(5) * 50), arch = w.zoneAt(Math.floor(x / B), Math.floor(z / B)).arch;
    p.spawn({ x: (x + 1) * CELL, z: (z + 1) * CELL, y, yaw: Math.atan2(-dx, -dz) + (h(6) - .5) * .5, falling: false });
    let ok = false, on = false;
    run(p, .2, {});
    // (over the edge onto whatever is up there: the ledge beside the one aimed at counts too)
    run(p, 5 + (to - y) * 3, UP, 60, (t) => { if (p.climber.on) { on = true; return true; } if (!on || !p.grounded || p.y < y + STEP_UP) return true; ok = true; seconds += t; return false; });
    where[arch] = (where[arch] || 0) + 1;
    if (ok) { tallest = Math.max(tallest, to - y); metres += to - y; }
    else bad.push(`seed ${seed} ${arch}: from footprint ${x},${z} at ${y.toFixed(1)} m towards ${'WENS'[d]} to ${to.toFixed(1)} m, got to ${p.y.toFixed(1)}`);
  }
}
for (const b of bad.slice(0, 10)) console.log('  FAIL ' + b);
assert.equal(bad.length, 0, `${bad.length} of ${n} real walls could not be climbed`);
console.log(`OK: ${n} real walls climbed (the lens never faster than ${jolt.toFixed(1)} m/s), up to ${tallest.toFixed(1)} m, ${(metres / seconds).toFixed(2)} m/s (${Object.entries(where).map(([k, v]) => k + ' ' + v).join(', ')})`);
