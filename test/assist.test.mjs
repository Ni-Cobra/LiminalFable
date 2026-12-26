// What the operator does by themselves: finding the door they are headed beside (doorway.js), and
// the light on the camcorder (lamp.js); and the fast-forward mark on a touch screen (touch.js). Run with node test/assist.test.mjs. No GPU needed.
import assert from 'node:assert/strict';
import { Player } from '../src/player.js';
import { World, LEVELS, B } from '../src/worldgen.js';
import { buildChunk } from '../src/chunkgen.js';
import { Lamp, LAMP, brightness } from '../src/lamp.js';
import { Failing, FAIL } from '../src/failing.js';
import { SENSITIVITY } from '../src/aim.js';
import { NOWATER } from '../src/genlib.js';
import { Happenings, HAPPEN } from '../src/happenings.js';
import { KIND, PLACE_FLOATS } from '../src/places.js';
import './lib/three-loader.mjs';

const at = (f, c = 3) => ({ F: [f], C: [c], wat: [NOWATER], fm: [0] });
const floor = at(0), solid = at(1e4), desk = at(.75);
// Walk from z = 4 with W held at `x` metres, looking `deg` to the left of -z, for `secs`.
// The wall is one cell thick, its near face at z = 0; `cell` is asked about everything else too.
function walk(cell, { x = 0, deg = 0, run = false, fps = 60, secs = 4, help = true, keys = {} } = {}) {
  const p = new Player({ cell, ci: 0 }, 20);
  p.spawn({ x, z: 4, y: 0, yaw: deg*Math.PI/180 });
  if (!help) p.body.legs.doorway.find = () => 0;
  p.shove = p.roll = p.swerve = 0;
  let steady = 0;
  for (let i = 0; i < secs*fps; i++) {
    p.update(1/fps, { KeyW: true, ShiftLeft: run, ...keys });
    steady = p.events.some(e => e.stumble) ? .6 : steady - 1/fps;
    if (steady <= 0) p.roll = Math.max(p.roll, Math.abs(p.body.rotation.z.x));
    p.swerve = Math.max(p.swerve, Math.abs(p.x - x));
  }
  return p;
}
// a wall at z in [-.5, 0) with a door over the columns [a, b)
const door = (a, b, beyond = () => floor) => (gx, gz) => gz === -1 ? (gx >= a && gx < b ? floor : solid) : gz < -1 ? beyond(gx, gz) : floor;

for (const fps of [20, 60, 144]) for (const run of [false, true]) {
  const tag = `${run ? 'running' : 'walking'} at ${fps} fps`;
  // a 1 m door from x = 0 to 1; the body's centre has to be within .28 and .72
  for (const x of [-.5, -.4, -.2, 0, .2, .5, .8, 1, 1.2, 1.5]) {
    const p = walk(door(0, 2), { x, run, fps });
    assert.ok(p.z < -1, `through a door from ${x} m, ${tag} (stopped at ${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
    assert.ok(p.roll < .1, `the picture stays level, ${tag} (${(p.roll*57.3).toFixed(1)}°)`);
    assert.equal(p.yaw, 0, 'the gaze is left alone');
  }
  // too far to be the door they meant: into the wall, as before
  for (const x of [-1.2, 2.2]) {
    const p = walk(door(0, 2), { x, run, fps });
    assert.ok(p.z > 0 && p.swerve < .01, `no detour from ${x} m, ${tag}`);
  }
  // at an angle, whichever side the door is on, as long as it is not behind the way they lean
  for (const deg of [-35, -15, 15, 35]) {
    const lands = -4*Math.tan(deg*Math.PI/180);    // where that heading meets the wall
    for (const off of deg > 0 ? [.2, .5, 1.2] : [-.2, .5, .8]) {
      const p = walk(door(0, 2), { x: off - lands, deg, run, fps });
      assert.ok(p.z < -1, `through at ${deg}°, aimed at ${off} m, ${tag}`);
    }
  }
}
assert.ok(walk(door(0, 2), { x: -.2, help: false }).z > 0, 'on its own the body stops at the jamb');

// What is not a door is left alone.
const still = (cell, why, o) => { const p = walk(cell, { x: -.2, ...o }); assert.ok(p.z > 0 && p.swerve < .01, `${why} (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`); };
still(door(0, 1), 'a gap too narrow for the body');
still(door(0, 2, (x, z) => z < -2 ? solid : floor), 'a niche');
still((x, z) => z < -1 ? at(-3) : door(0, 2)(x, z), 'a drop on the other side');
still((x, z) => z === -1 ? (x < 0 ? desk : floor) : floor, 'the end of a desk');
still((x, z) => x === -1 && z === 0 ? floor : x === 0 && z >= 0 && z < 2 ? solid : door(1, 3)(x, z), 'something in the way of the sidestep', { x: -.3 });
// A desk standing before the wall is what they are walking up to.
still((x, z) => z === 0 && x < 0 ? desk : door(0, 2)(x, z), 'a desk by the door');
// Along a corridor, a door in its side wall does not draw them in.
{
  const p = walk((x, z) => (x < -2 || x >= 2) && !(x === 2 && z > -4 && z < 2) && x < 3 ? solid : floor, { x: .6, deg: -4, secs: 3 });
  assert.ok(p.x < .75 && p.z < -3, `along a corridor (${p.x.toFixed(2)}, ${p.z.toFixed(2)})`);
}
// Stairs begin in the doorway: still a way on. Upstairs, over the same hole: still a drop.
assert.ok(walk((x, z) => z < -1 ? at(Math.min(2, (-1 - z)*.2), 6) : door(0, 2)(x, z), { x: -.2 }).z < -1, 'a door with stairs behind it');
// Letting go or turning away ends it.
{
  const p = walk(door(0, 2), { x: -.2, secs: .9 });
  p.body.mouse(-Math.PI/SENSITIVITY, 0);
  for (let i = 0; i < 90; i++) p.update(1/60, { KeyW: true });
  assert.ok(p.z > 2 && Math.abs(p.body.legs.doorway.turn) < .01, 'turned round, they walk away');
}
console.log('OK: doors found from beside them, and nothing else');

// The lamp waits, then switches once; light that hovers between the two marks changes nothing.
for (const fps of [20, 60, 144]) {
  const lamp = new Lamp(), dt = 1/fps;
  const run = (secs, level) => { let n = 0, at = null; for (let i = 1; i <= Math.round(secs*fps); i++) if (lamp.advance(dt, level)) { n++; at ??= i*dt; } return { n, at }; };
  assert.equal(run(5, .3).n, 0);
  assert.equal(run(LAMP.wait[0] - .1, .01).n, 0, 'a step through the dark is not enough');
  run(.2, .3);
  const on = run(3, .01);
  assert.ok(on.n === 1 && Math.abs(on.at - LAMP.wait[0]) <= dt + 1e-9 && lamp.glow > .99);
  assert.equal(run(20, (LAMP.on + LAMP.off)/2).n, 0, 'no flickering in between');
  assert.equal(run(5, null).n, 0);
  assert.ok(lamp.on);
  const off = run(4, .3);
  assert.ok(off.n === 1 && Math.abs(off.at - LAMP.wait[1]) <= dt + 1e-9 && lamp.glow === 0);
}
// What it goes by comes from the bake: every level has places dark enough and places light enough,
// and on the storey you are on.
for (let level = 0; level < LEVELS.length; level++) {
  let dark = 0, light = 0, n = 0, out = 0;
  for (const seed of [11, 42, 7, 99]) {   // (a power cut can cover most of one small patch)
    const w = new World(level, seed), map = new Map(), chunks = { ci: 0, cell(gx, gz) {
      const bi = Math.floor(gx/B), bj = Math.floor(gz/B), k = bi + ',' + bj;
      if (!map.has(k)) map.set(k, Math.abs(bi) < 2 && Math.abs(bj) < 2 ? buildChunk(w, bi, bj) : null);
      this.ci = gx - bi*B + (gz - bj*B)*B;
      return map.get(k);
    } };
    for (let gz = -B + 4; gz < 2*B - 4; gz += 5) for (let gx = -B + 4; gx < 2*B - 4; gx += 5) {
      const c = chunks.cell(gx, gz), f = c.F[chunks.ci];
      if (f > 5000) continue;
      const v = brightness(chunks, (gx + .5)/2, f, (gz + .5)/2, 0);
      assert.ok(v >= 0 && v <= 1);
      n++; if (v < LAMP.on) dark++; if (v > LAMP.off) light++;
    }
    for (let z = 0; z < 50; z++) for (let x = 0; x < 50; x++) if (!w.power(x*31, z*31)) out++;
    const s = w.findStart(), start = w.getData(w.zoneAt(Math.floor(s.x*2/B), Math.floor(s.z*2/B)));
    assert.ok(start.zd.isStart && start.lights.length, `level ${level} seed ${seed}: a light on at the start`);
  }
  // (the halls of the airport are lit from end to end: it is dark under them, and on the hidden side)
  assert.ok(dark/n > (level === 6 ? .01 : .1) && dark/n < .5 && light/n > .4, `level ${level}: ${(100*dark/n).toFixed(0)}% dark, ${(100*light/n).toFixed(0)}% light`);
  assert.ok(out > 600 && out < 3500, `level ${level}: the power is out over ${out/100}% of it`);
  console.log(`  level ${level}: ${(100*dark/n).toFixed(0)}% dark, ${(100*light/n).toFixed(0)}% light, power out over ${(out/100).toFixed(0)}%`);
}
assert.equal(brightness({ cell: () => null }, 0, 0, 0, 0), null);
// With something after them it is there in the same frame as the dark is, never goes off, and waits its turn again afterwards
{
  const lamp = new Lamp(), dt = 1/30;
  lamp.advance(dt, .5, true); assert.ok(!lamp.on, 'not where it is bright');
  assert.ok(lamp.advance(dt, LAMP.hunted - .01, true) && lamp.glow === 1, 'at once');
  for (let t = 0; t < 30; t += dt) { lamp.advance(dt, Math.random() < .5 ? .9 : 0, true); assert.ok(lamp.on && lamp.glow > .99, 'and as long as that goes on'); }
  let t = 0; while (lamp.on) { lamp.advance(dt, .9); t += dt; }
  assert.ok(Math.abs(t - LAMP.wait[1]) < .1);
}
console.log('OK: the camcorder\'s lamp, and the light it goes by');

// A touch screen's fast-forward: a tap on the mark, not a look round that starts there, not
// anywhere else, and not where there is no next level.
{
  const on = {}, calls = [];
  globalThis.document = { addEventListener: (k, f) => { on[k] = f; } };
  globalThis.matchMedia = () => ({ matches: true });
  const { Touch } = await import('../src/touch.js');
  let more = true;
  const hook = (k) => () => calls.push(k);
  new Touch({ getBoundingClientRect: () => ({ left: 100, top: 0, width: 768, height: 576 }) },
    { mode: () => 'play', look: hook('look'), pause: hook('pause'), tap: hook('tap'), next: hook('next'), hasNext: () => more });
  const fire = (type, x, y) => on[type]({ type, target: {}, preventDefault() {}, changedTouches: [{ identifier: 1, clientX: x, clientY: y }] });
  const swipe = (x, y, dx = 0) => { calls.length = 0; fire('touchstart', x, y); if (dx) for (let i = 1; i <= 5; i++) fire('touchmove', x + dx*i/5, y); fire('touchend', x + dx, y); return new Set(calls); };
  assert.deepEqual([...swipe(780, 58)], ['next']);
  assert.deepEqual([...swipe(900, 58)], ['next'], 'in the black bar beside it too');
  assert.deepEqual([...swipe(780, 58, 10)], ['next'], 'a finger is never quite still');
  assert.deepEqual([...swipe(780, 58, -120)], ['look']);
  assert.ok(!swipe(780, 300).has('next') && !swipe(160, 58).has('next'));
  more = false;
  assert.ok(!swipe(780, 58).has('next'), 'nothing after the last level');
}
console.log('OK: the fast-forward mark');

// What happens now and then: never with the creature about, near a way out or in a chase; it is kept away meanwhile; the
// light is given back; and no kind comes twice. A hall 60 m long with a lamp every 4 m, a telephone behind its wall.
{
  const lights = Float32Array.from(Array.from({ length: 15 }, (_, k) => [2, 2.8, -4*k, 0]).flat());
  const places = Float32Array.from([KIND.phone, 14, .8, -6, 0]), chunk = { lights, places, zone: { arch: 'maze' } };
  const chunks = { ci: 0, get: (i, j) => (i === 0 && j === 0 ? chunk : null), cell: () => floor };
  const env = { chunks, p: { x: 2, y: 0, z: 0, speed: 1 }, eye: { x: 2, y: 1.6, z: 0 }, yaw: 0, clear: (x) => x < 10, exitDist: 100, music: 0, hum: 1, calm: true, free: true, chase: false };
  const h = new Happenings({}, () => 0), run = (secs, o, each = () => {}) => { for (let t = 0; t < secs; t += .05) { h.update(.05, { ...env, ...o }); each(); } };
  for (const o of [{ free: false }, { exitDist: 30 }, { calm: false }]) { h.reset(3, 0); run(600, o, () => assert.ok(!h.on, 'nothing happens: ' + Object.keys(o))); }
  h.reset(3, 0); h.next = 0;
  let held = 0; run(200, { calm: false }, () => { held += h.hold ? .05 : 0; });
  assert.ok(held < 2.2*HAPPEN.wait, `the creature is not kept away for ever (${held.toFixed(0)} s of 200)`);
  h.reset(3, 0); h.force('row');
  let least = 1; run(3, {}, () => { least = Math.min(least, h.power(2, 1, -30)); if (h.on) assert.ok(h.hold); });
  assert.equal(h.name, 'row');
  run(12, {}, () => { least = Math.min(least, h.power(2, 1, -30)); });
  assert.ok(least < .05, 'the hall goes dark'); assert.equal(h.power(20, 1, -30), 1, 'and only that hall');
  run(1, { chase: true }); assert.ok(!h.on && !h.hold && h.power(2, 1, -30) === 1, 'a chase ends it at once');
  const seen = [], g = new Happenings({}, () => 0); g.reset(5, 0);
  let was = null; for (let t = 0; t < 3600; t += .05) { g.update(.05, env); if (g.on && !was) seen.push(g.name); if (g.on) assert.ok(g.hold); was = g.on; }
  assert.ok(seen.length >= 3 && new Set(seen).size === seen.length, `no kind twice (${seen})`);
  // and there is something of each sort to make a sound
  const count = {}; for (const [level, blocks] of [[0, 5], [1, 5], [2, 4]]) { const w = new World(level, 7); for (let j = 0; j < blocks; j++) for (let i = 0; i < blocks; i++) { const a = buildChunk(w, i, j).places; for (let k = 0; k < a.length; k += PLACE_FLOATS) count[a[k]] = (count[a[k]] || 0) + 1; } }
  for (const k of ['phone', 'shower', 'door']) assert.ok(count[KIND[k]], 'there is a ' + k);
  for (const k of LEVELS.flatMap((l) => l.happens)) assert.equal(typeof h[k], 'function', k);
}
console.log('OK: what happens now and then');

// The lamps in a chase: a few of them fail, always the same ones, each darkening what is round it and no more, and never for good; or, where
// the building has one set of breakers, all of it goes dark, never at the beginning and never for more than a third of it.
{
  const lights = Float32Array.from(Array.from({ length: 100 }, (_, k) => [4.8 * (k % 10) - 20, 2.8, 4.8 * Math.floor(k / 10) - 20, 0]).flat());
  const chunks = { ci: 0, pbi: 0, pbj: 0, get: (i, j) => (i === 0 && j === 0 ? { lights } : null), cell: () => floor }, p = { x: 0, y: 0, z: 0, vx: 0, vz: 0 }, dt = 1/30;
  const f = new Failing(); f.reset(7, false);
  for (let t = 0; t < 5; t += dt) f.update(dt, { chunks, p, chase: false });
  assert.ok(f.power(0, 1, 0) === 1 && !f.slots.some(Boolean), 'none of them before it');
  const which = new Set(); let dark = 0, n = 0, said = 0;
  for (let t = 0; t < 60; t += dt) {
    f.update(dt, { chunks, p, chase: true }); said += f.events.length;
    for (const s of f.slots) if (s) which.add(s.x + ',' + s.z);
    for (let k = 0; k < 40; k++) { const v = f.power(48 * (k % 8) / 8 - 24, 1, 48 * Math.floor(k / 8) / 5 - 24); n++; if (v < .5) dark++; }
    f.slots.forEach((s, k) => { if (s?.is === 'out') assert.ok(f.power(s.x, s.y, s.z) < .1 && f.power(s.x + f.wide[k] + .1, 1, s.z) > .04, 'where it hangs'); });
  }
  assert.ok(which.size && which.size <= FAIL.lamps && said > 10 && dark > 0 && dark < n * .25, `${which.size} lamps, ${(100 * dark / n).toFixed(0)}% dark`);
  for (let t = 0; t < 4; t += dt) f.update(dt, { chunks, p, chase: false });
  assert.ok(f.power(0, 1, 0) === 1 && !f.slots.some(Boolean), 'and all of them are on again');
  for (let k = 0; k < 40; k++) {
    f.reset(k, true);
    let out = 0, t = 0; const least = [];
    for (; t < 60; t += dt) { f.update(dt, { chunks, p, chase: true }); if (f.all) { out += dt; assert.ok(t > FAIL.first - .1); least.push(f.power(9, 1, 9)); } assert.ok(out <= t / 3 + .1, `${out.toFixed(1)} s dark of ${t.toFixed(1)}`); }
    assert.ok(out > 5 && Math.max(...least) < .05);
    for (t = 0; t < 1; t += dt) f.update(dt, { chunks, p, chase: false });
    assert.equal(f.all, 0);
  }
}
console.log('OK: the lamps in a chase');
