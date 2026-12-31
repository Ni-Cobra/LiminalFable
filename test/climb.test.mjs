// Climbing (climb.js, holds.js, solid.js), without a screen: on made-up walls, the real operator goes
// up, along, down, rests, lets go and catches a wall out of the air, holding on for exactly as long as Space
// is held (even half way over an edge); up slabs, overhangs, out along a roof
// and over its lip, round corners; walks slopes and steps, and jumps. Then in the sports level: the walls
// in its rooms that the generator counts on (climbTop) are climbed, and in the climbing gym someone
// presses keys at random for hours, and nothing of them may ever be inside the rock.
//
//   node test/climb.test.mjs [climbs per seed] [seeds] [minutes at random per seed]
import assert from 'node:assert/strict';
import { Player } from '../src/player.js';
import { World } from '../src/worldgen.js';
import { B, CELL, STEP_UP, BODY, SIDES, newStances, stances, climbTop } from '../src/genlib.js';
import { columnHolds, tileHolds, faceHolds } from '../src/holds.js';
import { closest, holdsOf, Near } from '../src/solid.js';
import { junction } from '../src/sections.js';
import { ARM, LEG, CHEST } from '../src/climb.js';
import { makeRng } from '../src/rng.js';
import { SHAPES, Shapes, corner, pillar, slope, cleft } from './lib/shapes.mjs';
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
    if (c.on && was && c.time > .35) {
      const l = p.body.lens, d = Math.hypot(l.x - x, l.y - y, l.z - z);
      jolt = Math.max(jolt, d / dt);
      assert.ok(d < 9 * dt + .01, `the picture jumped ${d.toFixed(3)} m on the wall`);
      if (!c.mantle) for (const l of c.limbs) if (l.set) {
        // nobody's arms or legs stretch, and what they hold is really there
        const a = l.side * (l.hand ? .18 : .09), b = l.hand ? .3 : -.17, at = (k) => l.at[k] - c.C[k] - c.t[k] * a - c.b[k] * b;
        const reach = Math.hypot(at('x'), at('y'), at('z'));
        assert.ok(reach < (l.hand ? ARM : LEG) + .12, `${l.hand ? 'an arm' : 'a leg'} ${reach.toFixed(2)} m long`);
        if (l.id) assert.ok(c.near.faces.some((f) => f.held && holdsOf(f, p.chunks.holdSeed).some((h) => h.id === l.id && Math.hypot(h.x - l.at.x, h.y - l.at.y, h.z - l.at.z) < .3)), 'holding on to nothing');
      }
    }
    if (each && each(k * dt) === false) break;
  }
  return out;
}
const top = (p, T) => !p.climber.on && p.grounded && Math.abs(p.y - T) < .01 && p.x < 0;
const climb = (T, o = {}, keys = UP, fps = 60) => {
  const p = at(T, o);
  run(p, .3, {});
  let t = 0;
  const ev = run(p, 6 + T * 3, keys, fps, (s) => { t = s; return !top(p, T); });
  return { p, ev, t, ok: top(p, T) };
};

const onto = (chunks, o = {}) => { const p = new Player(chunks, o.salt ?? 3.3); p.spawn({ x: o.x ?? .7, y: o.y ?? 0, z: o.z ?? 0, yaw: o.yaw ?? Math.PI / 2, falling: !!o.falling }); return p; };
const clear = (p, what) => {
  const l = p.body.lens, v = p.chunks.rock.value(l.x, l.y, l.z), b = p.chunks.rock.value(p.x, p.y + CHEST, p.z);
  assert.ok(v > .02, `${what}: the lens ${v.toFixed(3)} m from the rock`);
  assert.ok(b > .12, `${what}: the body ${b.toFixed(3)} m from the rock`);
};

// ---- the holds: the same ones for everybody who asks, on both sides of a tile's edge
{
  const a = tileHolds(5, 0, 12, 3, 4), b = tileHolds(5, 0, 12, 3, 4);
  assert.deepEqual(a, b);
  const all = columnHolds(5, 0, 12, 3, 0, 12);
  assert.ok(all.length > 8 && new Set(all.map((h) => h.id)).size === all.length);
  // (sparse and uneven, but never a square metre of a wall without any)
  for (let i = 0; i < 60; i += 2) for (let j = 0; j < 60; j += 2) assert.ok([0, 1, 2, 3].some((k) => tileHolds(5, 0, 12, i + (k & 1), j + (k >> 1)).length), 'a bare square metre');
  assert.ok(all.every((h) => h.v > -.3 && h.v < 12.3));
  assert.ok(new Set(all.map((h) => h.kind)).size >= 4, 'all the same');
  // on a face at any angle: on it, inside it, turned the way it is
  const n = [.48, -.6, .64], f = { n, id: 9, v: [], set: {} }, u = [.8, 0, -.6], w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
  for (const [a, b] of [[0, 0], [4, 0], [4, 4], [0, 4]]) f.v.push(...u.map((q, k) => 3 + q * a + w[k] * b));
  const h = faceHolds(5, f);
  assert.ok(h.length > 8 && new Set(h.map((q) => q.id)).size === h.length);
  assert.deepEqual(h, faceHolds(5, f));
  assert.equal(faceHolds(5, { ...f, set: null }).length, 0);
  for (const q of h) {
    assert.ok(Math.abs((q.x - 3) * n[0] + (q.y - 3) * n[1] + (q.z - 3) * n[2]) < 1e-9, 'on the face');
    const a = (q.x - 3) * u[0] + (q.y - 3) * u[1] + (q.z - 3) * u[2], b = (q.x - 3) * w[0] + (q.y - 3) * w[1] + (q.z - 3) * w[2];
    assert.ok(a > .05 && a < 3.95 && b > .05 && b < 3.95, 'inside it');
    assert.ok(Math.abs(q.tu[0] * n[0] + q.tu[1] * n[1] + q.tu[2] * n[2]) < 1e-9 && q.tv[1] > 0, 'the right way up');
  }
}
// ---- up, at any height, by anybody
for (const T of [.8, 1.6, 2.4, 3.4, 5, 8]) for (let k = 0; k < 6; k++) {
  const r = climb(T, { salt: 1 + 7.7 * k, seed: 50 + k });
  assert.ok(r.ok, `${T} m wall, operator ${k}: got to ${r.p.y.toFixed(2)}`);
  if (T > 2) {
    const v = T / r.t;
    assert.ok(v > .5 && v < 1.2, `${T} m at ${v.toFixed(2)} m/s`);
    const hands = r.ev.filter((e) => e.type === 'hold' || e.type === 'grab');
    assert.ok(hands.some((e) => e.left) && hands.some((e) => !e.left));
    for (const type of ['grab', 'scuff', 'mantle', 'knee']) assert.ok(r.ev.some((e) => e.type === type), type);
  }
}
assert.ok(climb(4, {}, { KeyW: true, climb: true }).ok, 'a finger on the arrows');
{
  const slow = climb(6).t, fast = climb(6, {}, { ...UP, ShiftLeft: true }).t;
  assert.ok(fast < slow * .6, `hurrying is about twice as fast: ${slow.toFixed(1)} s, ${fast.toFixed(1)} s`);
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
  run(p, 8, { Space: true });
  assert.ok(c.on && Math.abs(p.y - y) < .25 && Math.abs(p.z - z) < .25, 'hanging about');
  run(p, 3, { KeyD: true, Space: true });
  assert.ok(c.on && Math.abs(p.z - z) > .6, 'along');
  const side = Math.sign(p.z - z), far = p.z;
  run(p, 3, { KeyA: true, Space: true });
  assert.ok(c.on && (far - p.z) * side > .6, 'and back');
  const high = p.y;
  run(p, 1.2, { KeyS: true, Space: true });
  assert.ok(c.on && p.y < high - .3, 'down');
  p.body.mouse(-Math.PI / SENSITIVITY, 0);
  run(p, 1.2, { Space: true });
  assert.ok(c.on, 'looking round is not letting go');
  p.body.mouse(Math.PI / SENSITIVITY, 0);
  run(p, 1.2, { Space: true });
  // letting go: at once, and with the way they had on
  run(p, .5, { ...UP, KeyD: true, ShiftLeft: true });
  const { x: vx, y: vy, z: vz } = c.V;
  let ev = run(p, 1 / 60, { KeyW: true, KeyD: true });
  assert.ok(ev.some((e) => e.type === 'letGo') && !c.on && !p.grounded, 'let go');
  assert.ok(Math.hypot(p.vx - vx, p.vy - vy, p.vz - vz) < .2 && Math.hypot(vy, vz) > .5, 'with the momentum they had');
  // caught again on the way down, and let go of for good: they land, as hard as they fell
  run(p, .3, {});
  assert.ok(!c.on);
  ev = run(p, .3, { Space: true });
  assert.ok(c.on && ev.some((e) => e.type === 'grab') && p.y > .5, 'caught again');
  run(p, 1, UP);
  const from = p.y;
  ev = run(p, 2, {}, 60, () => !p.grounded || c.on || p.y > .01);
  const land = ev.find((e) => e.type === 'land');
  assert.ok(!c.on && p.y < .01 && p.x > .2 && Math.abs(land.v - Math.sqrt(2 * 9.81 * from)) < 2, 'dropped to the floor');
}
{
  const p = at(6);
  run(p, 2.5, UP);
  run(p, 6, { KeyS: true, Space: true }, 60, () => p.climber.on);
  assert.ok(!p.climber.on && p.grounded && p.y < .01, 'down to the floor and off');
  // Space still down from the climb: no jump, and not straight back on, even walking into it
  for (const keys of [{ Space: true }, UP]) assert.ok(!run(p, 1.5, keys).some((e) => e.type === 'jump' || e.type === 'grab') && p.grounded && p.y < .01, 'the same press');
  run(p, .1, {});
  run(p, .1, UP);
  assert.ok(p.climber.on, 'a new one');
}
{
  const p = at(6, { x: .45, y: 3 });
  run(p, .25, {});
  assert.ok(!p.grounded);
  run(p, .1, { Space: true });
  assert.ok(p.climber.on && p.y > 1.5, 'caught it falling');
  // (a jump's Space, never let go of, takes the wall it carries them to)
  const q = at(6, { x: 2.6 });
  run(q, .6, { KeyW: true, ShiftLeft: true }, 60, () => q.x > 1.9);
  const ev = run(q, 1.2, { ...UP, ShiftLeft: true }, 60, () => !q.climber.on);
  assert.ok(ev.some((e) => e.type === 'jump') && q.climber.on && q.y > .1, 'jumped onto it');
  // too fast is too fast, and too low is a landing
  const r = at(20, { x: .45, y: 14 });
  run(r, 1.2, {});
  assert.ok(run(r, .4, { Space: true }).some((e) => e.type === 'slip') && !r.climber.on, 'nobody catches that');
  // paused away with the key down, they hang on long enough to find it again
  run(p, .1, { Space: true });
  p.climber.wait();
  run(p, 1, {});
  assert.ok(p.climber.on, 'hung on after a pause');
  run(p, .1, { Space: true });
  run(p, 1 / 60, {});
  assert.ok(!p.climber.on);
}
// ---- Space goes up half way over the edge: back down the wall until the weight is on it, then up regardless.
// Never in the edge, never left in the air, at a wall of cells and at every shape
{
  let up = 0, down = 0;
  for (const name of [null, ...Object.keys(SHAPES)]) for (let k = 0; k < 14; k++) {
    const [T, ...solids] = name ? SHAPES[name] : [4], p = name ? onto(new Shapes(...solids), { salt: k }) : at(T, { salt: k });
    run(p, .3, {});
    run(p, 20, UP, 60, () => !p.climber.mantle);
    const m = p.climber.mantle;
    assert.ok(m, `${name}: never got to the edge`);
    run(p, 2, UP, 120, () => m.t < m.time * k / 14);
    const ev = run(p, 3.5, {}, 60, () => { if (name) clear(p, name + ', half way'); return true; });
    assert.ok(p.grounded && !p.climber.on, `${name}: left in the air`);
    if (Math.abs(p.y - T) < .02) up++; else { down++; assert.ok(p.y < T - 1 && ev.some((e) => e.type === 'letGo'), `${name}: at ${p.y}`); }
  }
  assert.ok(up > 30 && down > 30, `half way over: ${up} up, ${down} back`);
}
// ---- and only then: not without holds, not facing away, not by just walking up to it (keys), but
// on a touch screen by walking into it, for as long as the finger is down
{
  const bare = at(4, { held: false });
  run(bare, 2, UP);
  assert.ok(!bare.climber.on && bare.y < .9);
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
  run(walk, 1.5, { climb: true });
  assert.ok(walk.climber.on, 'a finger in the middle of the arrows');
  run(walk, 1 / 60, {});
  assert.ok(!walk.climber.on, 'lifted');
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
// ---- with their hands they get 1.5 m up, and no more (test/getup.test.mjs has the rest of it)
for (const fps of [30, 60, 144]) for (const [T, ok] of [[.6, true], [1.5, true], [1.65, false]]) {
  const p = at(T, { held: false, x: 1.2 });
  let k = 0;
  run(p, 2.5, { KeyW: true }, fps, () => { k++; return p.x > .75; });
  run(p, .1, { KeyW: true, Space: true }, fps);
  run(p, 2.6, { KeyW: true }, fps);
  assert.equal(Math.abs(p.y - T) < .01, ok, `Space at ${T} m (${fps} fps): at ${p.y.toFixed(2)}`);
}
// ---- at any angle: up, out, over, and never into it
for (const [name, [T, ...solids]] of Object.entries(SHAPES)) for (const fps of [30, 60, 144]) for (const sprint of [false, true]) {
  const p = onto(new Shapes(...solids), { salt: 2 + fps * .1 });
  run(p, .3, {});
  let done = false, upside = 0;
  run(p, sprint ? 11 : 20, { ...UP, ShiftLeft: sprint }, fps, () => { clear(p, name); upside = Math.max(upside, -p.climber.N.y); return !(done = !p.climber.on && p.grounded && Math.abs(p.y - T) < .02); });
  assert.ok(done, `${name} at ${fps} fps: got to ${p.x.toFixed(2)}, ${p.y.toFixed(2)}`);
  if (name === 'roof') assert.ok(upside > .95, 'hung from the roof');
}
// round an inside corner and an outside one, keeping on along
{
  const p = onto(corner());
  run(p, 3, UP);
  assert.ok(p.climber.on);
  const y = p.y;
  run(p, 7, { KeyD: true, Space: true }, 60, () => { clear(p, 'corner'); return p.x < 2; });
  assert.ok(p.climber.on && p.x > 1.5 && p.climber.N.z > .9 && Math.abs(p.y - y) < .8, `round the corner: ${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.z.toFixed(2)}`);
  const q = onto(pillar());
  run(q, 3, UP);
  const sides = new Set();
  run(q, 16, { KeyA: true, Space: true }, 60, () => { clear(q, 'pillar'); const n = q.climber.N; if (Math.max(Math.abs(n.x), Math.abs(n.z)) > .97) sides.add(Math.abs(n.x) > .9 ? 'x' + Math.sign(n.x) : 'z' + Math.sign(n.z)); return q.climber.on; });
  assert.equal(sides.size, 4, 'all the way round a pillar: ' + [...sides].join(' '));
}
// slopes are walked up to 44 degrees, down as well, without a hop; a cleft has a bottom
for (const deg of [15, 30, 43, 60]) {
  const p = onto(slope(deg), { x: 1 });
  let air = 0, last = null, most = 0;
  run(p, 6, { KeyW: true }, 60, () => { clear(p, `slope ${deg}`); if (!p.grounded) air++; const y = p.eyeY(); if (last !== null) most = Math.max(most, Math.abs(y - last)); last = y; return p.y < 2.99; });
  if (deg > 45) { assert.ok(p.y < .5 && !p.climber.on, 'too steep to walk'); continue; }
  assert.ok(p.y > 2.9 && !air && most < .085, `${deg} degrees: ${p.y.toFixed(2)}, ${air}, ${most.toFixed(3)}`);
  p.body.mouse(-Math.PI / SENSITIVITY, 0);
  run(p, .6, {});
  run(p, 7, { KeyW: true }, 60, () => { clear(p, `down ${deg}`); if (!p.grounded) air++; return p.x < 1; });
  assert.ok(p.y < .05 && air < 3, `down ${deg} degrees: ${p.y.toFixed(2)}, ${air}`);
}
{
  const p = onto(cleft(), { x: 0, y: 8, falling: true });
  run(p, 4, {}, 60, () => { clear(p, 'cleft'); return true; });
  assert.ok(p.grounded, 'stuck in the air');
  run(p, 30, UP, 60, () => { clear(p, 'cleft'); return p.y < 5.9 || p.climber.on; });
  assert.ok(p.y > 5.9, 'out of a cleft');
}
console.log('OK: slabs, overhangs, roofs, corners, slopes, clefts, jumps of 0.8 m');


// ---- real walls
const N = +(process.argv[2] ?? 250), seeds = (process.argv[3] || '1234,99,7,31337').split(',').map(Number);
let n = 0, tallest = 0, metres = 0, seconds = 0;
const bad = [], where = {};
for (const seed of seeds) {
  const w = new World(3, seed), cells = Object.assign(new Cells(w), { rock: w.rock }), S = newStances(), Q = newStances();
  for (let tries = 0, m = 0; tries < 4e5 && m < N; tries++) {
    const h = (a) => { let x = Math.imul(tries * 7 + a, 2654435761) ^ seed * 977; x = Math.imul(x ^ x >>> 15, 2246822519); return ((x ^ x >>> 13) >>> 0) / 4294967296; };
    const x = Math.floor(h(1) * 8 * B) - 4 * B, z = Math.floor(h(2) * 8 * B) - 4 * B, d = Math.floor(h(3) * 4), k = stances(S, cells, x, z);
    if (!k || w.rock.isRock(Math.floor(x / B), Math.floor(z / B))) continue;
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
assert.equal(bad.length, 0, `${bad.length} of ${n} walls in the rooms could not be climbed`);
console.log(`OK: ${n} walls in the rooms climbed (the lens never faster than ${jolt.toFixed(1)} m/s), up to ${tallest.toFixed(1)} m, ${(metres / seconds).toFixed(2)} m/s (${Object.entries(where).map(([k, v]) => k + ' ' + v).join(', ')})`);

// ---- somebody let loose in the gym: any keys, any way, for as long as you like. The lens and the body are
// never inside the rock, nor the picture anywhere it was not a moment before.
{
  const MIN = +(process.argv[4] ?? 10), T = { climbing: 0, walking: 0, 'in the air': 0 };
  let tops = 0, stalled = 0, near = 9, far = 0, dropped = 0;
  const round = new Near();
  const wrong = [];
  for (const seed of seeds) {
    const w = new World(3, seed), rock = w.rock, cells = Object.assign(new Cells(w), { rock: w.rock }), mouths = [];
    for (let bj = -6; bj < 6; bj++) for (let bi = -6; bi < 6; bi++) if (rock.isRock(bi, bj)) mouths.push(...rock.mouths(bi, bj));
    for (let n = 0; n < MIN; n++) {
      const r = makeRng(seed * 7 + n), m = mouths[(n * 37) % mouths.length], mid = (m.a + m.b) / 2, d = m.at + (m.side % 2 ? -2 : 2);
      const p = new Player(cells, 1 + n * 3.7);
      p.spawn({ x: m.side < 2 ? d : mid, y: m.y, z: m.side < 2 ? mid : d, yaw: [-Math.PI / 2, Math.PI / 2, Math.PI, 0][m.side], falling: false });
      let keys = {}, next = 0, high = null;
      const at = (o, y) => (rock.isRock(Math.floor(o.x / (B * CELL)), Math.floor(o.z / (B * CELL))) ? rock.value(o.x, y, o.z) : 9);
      for (let k = 0; k < 3600; k++) {
        if (k >= next) {
          next = k + r.int(20, 200);
          const c = r();
          keys = { KeyW: c < .75, ShiftLeft: r() < .4, KeyA: r() < .14, KeyD: r() < .14, KeyS: c > .93 };
          p.body.mouse((r() - .5) * 2.4 / SENSITIVITY, (r() - .5) * .8 / SENSITIVITY);
        }
        // (Space comes and goes, mostly held on a wall)
        if (k % 30 === 0) keys = { ...keys, Space: r() < (p.climber.on ? .94 : .5) };
        const l = p.body.lens, x = l.x, y = l.y, z = l.z, on = p.climber.on;
        p.update(1 / 60, keys);
        const v = at(l, l.y), b = at(p, p.y + CHEST), jump = Math.hypot(l.x - x, l.y - y, l.z - z) * 60;
        if (v < .3) for (const f of round.gather(cells, l.x, l.y, l.z)) near = Math.min(near, Math.sqrt(closest(f, l.x, l.y, l.z)));
        if (!(v > 0) || !(b > 0)) wrong.push(`seed ${seed} run ${n} at ${(k / 60).toFixed(1)} s: lens ${v.toFixed(2)}, body ${b.toFixed(2)}`);
        if (on && p.climber.on && p.climber.time > .35 && jump > 9.5) wrong.push(`seed ${seed} run ${n} at ${(k / 60).toFixed(1)} s: the picture went ${jump.toFixed(1)} m/s`);
        T[p.climber.on ? 'climbing' : p.grounded ? 'walking' : 'in the air']++;
        if (p.climber.on && p.speed < .05 && !p.climber.mantle && keys.KeyW && !keys.KeyS) stalled++;
        // nothing but letting go of Space lets go of the wall (or a floor under them)
        if (p.events.some((e) => e.type === 'letGo')) { if (keys.Space && !p.events.some((e) => e.type === 'land') && !p.climber.spent) wrong.push(`seed ${seed} run ${n} at ${(k / 60).toFixed(1)} s: let go with Space down`); dropped++; }
        if (p.climber.on && !keys.Space && !p.climber.mantle) wrong.push(`seed ${seed} run ${n} at ${(k / 60).toFixed(1)} s: on the wall without Space`);
        if (p.events.some((e) => e.type === 'mantle')) tops++;
        if (p.grounded) { if (high !== null) far = Math.max(far, high - p.y); high = null; } else high = Math.max(high ?? p.y, p.y);
      }
    }
  }
  for (const b of wrong.slice(0, 8)) console.log('  FAIL ' + b);
  assert.equal(wrong.length, 0, `${wrong.length} frames that should not have been`);
  const all = Object.values(T).reduce((a, b) => a + b, 0);
  // (a player who cannot see the rock stands at the door all day, and nothing is ever wrong)
  if (MIN) assert.ok(near > .09, `the lens ${near.toFixed(3)} m from a face: the picture would look through it`);
  if (MIN) assert.ok(T.climbing > .05 * all, `only ${(100 * T.climbing / all).toFixed(0)}% of the time on the walls: not in the gym at all`);
  assert.ok(stalled <= .02 * T.climbing, 'getting nowhere on the wall');
  console.log(`OK: ${seeds.length * MIN} minutes of any keys in the gym: ${Object.entries(T).map(([k, v]) => `${(100 * v / all).toFixed(0)}% ${k}`).join(', ')}, ${tops} times over an edge, let go ${dropped} times, the longest fall ${far.toFixed(0)} m, the lens never nearer than ${near.toFixed(2)} m`);
}
// ---- the ladders between the sections of the baths (sections.js): real ones, out of the water with Space down as it is to
// stay afloat, or off a floor; up, onto the floor there with Space still down, back over the edge and down again; and
// over the edge beside them, walking and running, into water that stops them before the bottom.
{
  let up = 0, wet = 0, most = 0, falls = 0, deepest = 0;
  const wrong = [], t0 = Date.now();
  for (const seed of [5]) {
    const w = new World(1, seed), cells = new Cells(w);
    for (let j = -4; j < 4; j++) for (let i = -4; i < 4; i++) for (const s of [0, 1]) {
      const J = junction(w, i, j, s);
      if (!J || J.kind !== 'drop') continue;
      const o = J.up ? -1 : 1, nx = s ? 0 : o, nz = s ? o : 0, h = J.y0 - J.b, name = `seed ${seed} edge ${i},${j},${s} (${h.toFixed(1)} m)`;
      // (d metres out from the wall, over there from cell t of the edge)
      const at = (t, d) => { const u = (J.up ? 0 : 1) * CELL + o * d; return s ? { x: (i * B + t) * CELL, z: j * B * CELL + u } : { x: i * B * CELL + u, z: (j * B + t) * CELL }; };
      const put = (t, d, y, yaw) => { const p = new Player(cells, up + falls); p.spawn({ ...at(t, d), y, yaw, falling: false }); return p; };
      const wall = Math.atan2(nx, nz), away = Math.atan2(-nx, -nz);
      if (J.ladder >= 0) {
        let p = put(J.ladder + 1, J.wet ? 2.2 : 1.1, J.wet ? J.b - 1.35 : J.b, wall);
        const reach = 5 + 2.4 * h, there = () => !p.climber.on && !p.swimming && p.grounded && p.y > J.y0 - .3;
        for (let t = 0; t < reach && !there(); t += 1 / 60) run(p, 1 / 60, { KeyW: true, Space: J.wet || p.climber.on || p.climber.push > .03 });
        if (!there()) { wrong.push(`${name}: not up the ladder`); continue; }
        if (run(p, .7, { Space: true }).some((e) => e.type === 'jump' || e.type === 'grab')) wrong.push(`${name}: jumped or took hold again with the same press`);
        // down: a press on the way to the edge, or a finger on the arrows
        const touch = up % 3 === 2;
        p = put(J.ladder + 1, -.9, J.y0, away);
        run(p, .15, { KeyW: true });
        let on = false;
        for (let t = 0; t < reach; t += 1 / 60) {
          const c = p.climber.on, hold = touch ? { climb: true, Space: p.swimming } : { Space: true };
          run(p, 1 / 60, c ? { KeyS: true, ...hold } : { KeyW: !on, ...hold });
          on ||= p.climber.on;
          if (on && !p.climber.on) break;
        }
        if (!on || p.climber.on || !p.grounded || p.swimming !== J.wet) wrong.push(`${name}: not down it again${touch ? ' (touch)' : ''}`);
        up++; if (J.wet) wet++; most = Math.max(most, h);
      }
      if (J.wet) for (const fast of [false, true]) {
        const t = J.ladder < 0 ? J.a + J.w / 2 : J.ladder + 1 > J.a + J.w / 2 ? J.a + 1.5 : J.a + J.w - 1.5, p = put(t, -2, J.y0, away);
        let low = 1e9, hit = false;
        for (let q = 0; q < 3; q += 1 / 60) {
          const ev = run(p, 1 / 60, { KeyW: !p.swimming, ShiftLeft: fast, Space: p.swimming });
          if (ev.some((e) => e.type === 'land')) hit = true;
          if (!p.swimming) continue;
          low = Math.min(low, p.y);
          const c = cells.cell(Math.floor(p.x / CELL), Math.floor(p.z / CELL), p.y);
          if (p.y < c.F[cells.ci] + .05) hit = true;
        }
        falls++; deepest = Math.max(deepest, J.b - low);
        if (hit || low > J.b) wrong.push(`${name}: ${fast ? 'running' : 'walking'} over the edge ended on tile`);
      }
    }
  }
  if (wrong.length) console.log(wrong.slice(0, 12).join('\n'));
  assert.equal(wrong.length, 0);
  assert.ok(up > 8 && wet > 4 && falls > 16);
  console.log(`OK: ${up} ladders of the baths up and down (${wet} out of the water, up to ${most.toFixed(1)} m), ${falls} falls into water, ${deepest.toFixed(1)} m under at most (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
}
