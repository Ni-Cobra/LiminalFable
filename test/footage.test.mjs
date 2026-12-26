import assert from 'node:assert/strict';
import './lib/three-loader.mjs';
import { SENSITIVITY } from '../src/aim.js';
import { LENS } from '../src/handheld.js';
import { Player } from '../src/player.js';
import { footfall, stepSeconds, SHOE_RATE } from '../src/footsteps.js';
import { makeRng } from '../src/rng.js';
const { PerspectiveCamera } = await import('three');
const { Post } = await import('../src/post.js');
const { WIDE } = await import('../src/monster.js');
const { night, clock } = await import('../src/osd.js');
const { ALC, DECK, MIC, alcStep, cutStep, pickup } = await import('../src/recording.js');

const close = (x, y, eps = 1e-6) => assert.ok(Math.abs(x-y) < eps, `${x} should be near ${y}`);
const flat = { F: [0], C: [3], wat: [-1e4], fm: [0] };
function walker(cell = () => flat) {
  const p = new Player({ cell, ci: 0 }, 20);
  p.spawn({ x: 0, z: 0, y: 0, yaw: 0 });
  for (let i = 0; i < 60; i++) p.update(1/60, {});
  return p;
}
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const camera = new PerspectiveCamera(LENS.fov, LENS.aspect, .06, 260);

for (const fps of [20, 30, 60, 144]) {
  const dt = 1/fps, p = walker(), body = p.body;
  body.mouse(-Math.PI/SENSITIVITY, 0);
  close(p.yaw, 0);
  let arrival, peak = 0, overshoot = 0;
  for (let i = 1; i <= fps; i++) {
    const before = body.rotation.y.x;
    p.update(dt, {});
    body.view(camera);
    const yaw = camera.rotation.y;
    if (i === 1) assert.ok(Math.abs(yaw) < .05);
    if (!arrival && yaw >= Math.PI*.99) arrival = i*dt;
    assert.ok(Math.abs(yaw-before) < 17*dt);
    if (i*dt > .5) close(yaw, Math.PI, .02);
    peak = Math.max(peak, body.rotation.y.v);
    overshoot = Math.max(overshoot, yaw-Math.PI);
  }
  assert.ok(arrival > .35 && arrival < .43);
  assert.ok(peak > 14 && peak < 17);
  assert.ok(overshoot > 0 && overshoot < .04);
  close(p.yaw, Math.PI);
  // A small correction and a continuing pan use the same controller.
  body.mouse(8, 0);
  for (let i = 0; i < .1*fps; i++) p.update(dt, {});
  close(p.yaw, Math.PI-8*SENSITIVITY);
  for (let i = 0; i < fps; i++) {
    body.mouse(-3*dt/SENSITIVITY, 0);
    p.update(dt, {});
  }
  close(body.turn, 3/7, .025);
  const velocity = body.rotation.y.v;
  body.mouse(1250, 3000);
  p.update(dt, {});
  assert.ok(body.rotation.y.v > velocity*.5);   // wrists still going the old way
  for (let i = 0; i < fps; i++) p.update(dt, {});
  close(p.pitch, -1.5);
  close(p.yaw, Math.PI+3-1258*SENSITIVITY);
  body.mouse(0, -20);
  p.update(dt, {});
  assert.ok(p.pitch > -1.5);
  body.aim.reset(p);
  const stop = p.pitch;
  p.update(dt, {});
  close(p.pitch, stop);
}

const player = walker(), rig = player.body;
let lastSide, walk = 0, run = 0, roll = 0, flight = 0, tripped = 0;
for (let frame = 0; frame < 600; frame++) {
  player.update(1/60, { KeyW: frame < 480, ShiftLeft: frame >= 240 });
  rig.view(camera);
  assert.ok(Math.hypot(camera.position.x-player.x, camera.position.z-player.z) < .15);
  assert.equal(camera.position.y, player.eyeY());
  // (level enough, except just after a running foot catches)
  tripped = player.events.some(e => e.stumble) ? 36 : tripped - 1;
  if (tripped <= 0) assert.ok(Math.abs(camera.rotation.x) < .07 && Math.abs(camera.rotation.z) < .085);
  roll = Math.max(roll, Math.abs(camera.rotation.z));
  const contact = player.events.find(e => e.type === 'step');
  assert.equal(rig.impact, contact?.force ?? 0);
  if (contact) {
    assert.notEqual(contact.left, lastSide);
    lastSide = contact.left;
    // Compare cadence over equal intervals at a steady pace, excluding the recovery steps.
    if (frame >= 60 && frame < 240 && !contact.run) walk++;
    if (frame >= 300 && frame < 480 && contact.run) run++;
  }
  for (const f of rig.legs.feet) {
    if (f.down) close(distance(f.ankle, f.plant), 0);
    close(distance(f.hip, f.knee), .476);
    close(distance(f.knee, f.ankle), .464);
  }
  for (const a of rig.arms) {
    close(distance(a.shoulder, a.elbow), .324);
    close(distance(a.elbow, a.hand), .303);
  }
  if (frame > 300 && frame < 480 && !rig.legs.support) flight++;
}
assert.ok(roll > .01 && walk > 6 && run > walk && flight > 0);
assert.ok(rig.legs.feet.every(f => f.down && f.load > 0));
close(rig.gait, 0);

for (const sprint of [false,true]) {
  const p = walker(), keys = { KeyW: true, ShiftLeft: sprint };
  p.update(.05, keys);
  assert.ok(p.speed > .1 && p.speed < .55);
  for (let i = 0; i < 120; i++) p.update(1/60, keys);
  close(p.speed, sprint ? 5 : 2.7, .01);
  const start = p.z;
  p.update(.05, {});
  assert.ok(p.speed > (sprint ? 4 : 2));
  for (let i = 0; i < 120; i++) p.update(1/60, {});
  assert.ok(start-p.z > (sprint ? .7 : .22) && start-p.z < (sprint ? 1.5 : .48));
  close(p.speed, 0);
}

// A wall takes the normal impulse. Holding forward into it must not
// accumulate velocity or keep making footfalls in place.
const wall = { ...flat, F: [1e4] };
const blocked = walker((x,z) => z < -4 ? wall : flat);
for (let i = 0; i < 240; i++) {
  blocked.update(1/60, { KeyW: true, ShiftLeft: true });
  assert.ok(blocked.z >= -1.721);
  if (i > 120) assert.equal(blocked.events.length, 0);
}
close(blocked.vz, 0);
blocked.update(1/60, { KeyS: true });
assert.ok(blocked.vz > 0 && blocked.vz < .5);

// Each shoe samples its own storey and material. The leading foot
// crosses the seam while the hips are still over the old floor.
const seam = walker((x,z) => z < -1 ? { ...flat, fm: [14] } : flat);
let first;
for (let i = 0; i < 60 && !first; i++) {
  seam.update(1/60, { KeyW: true });
  first = seam.events.find(e => e.type === 'step');
}
assert.equal(seam.surface, 0);
assert.equal(first.surface, 14);
const stairs = walker((x,z) => ({ ...flat, C: [5], F: [Math.min(1.6,Math.max(0,(-z-3)*.2))] }));
for (let i = 0; i < 160; i++) {
  const y = stairs.eyeY();
  stairs.update(1/60, { KeyW: true });
  assert.ok(Math.abs(stairs.eyeY()-y) < .07);
}
close(stairs.y, 1.6);

// The hips never jump. A planted leg pulls them down at once, but they sink
// ahead of each heel strike and straighten on a spring when a foot lifts:
// walking through quarter turns, sprinting through half turns, up stairs.
const steps = (x,z) => ({ ...flat, C: [5], F: [Math.min(1.6,Math.max(0,(-z-3)*.2))] });
for (const [cell, keys, turn] of [[undefined, { KeyW: true }, Math.PI/2],
  [undefined, { KeyW: true, ShiftLeft: true }, Math.PI], [steps, { KeyW: true }, 0]]) {
  const p = walker(cell), legs = p.body.legs;
  let last = legs.pelvis.y - p.camFeet;
  for (let i = 0; i < 720; i++) {
    if (turn && i % 180 === 90) p.body.mouse((i % 360 === 90 ? 1 : -1) * turn/SENSITIVITY, 0);
    p.update(1/120, keys);
    const y = legs.pelvis.y - p.camFeet;
    assert.ok(Math.abs(y-last) < .03, `pelvis moved ${(y-last).toFixed(3)} m in one substep`);
    last = y;
  }
}

// Keys name a way to go, not a velocity. Adding or letting go of a second
// key while moving bends the path round a curve: the body never takes the
// sideways shove of a stop-and-start, and the picture does not lurch with
// it. A sharp turn still recruits a planted foot, and in fear every change
// of way is a cut, as before.
const across = (p) => { const c = Math.cos(p.yaw), s = Math.sin(p.yaw); return Math.abs(c*p.body.forceX - s*p.body.forceZ); };
for (const [keys, extra, shove, lurch] of [[{ KeyW: true }, 'KeyD', 7.5, .06], [{ KeyW: true, ShiftLeft: true }, 'KeyA', 9, .075]]) {
  const p = walker();
  for (let i = 0; i < 120; i++) p.update(1/60, keys);
  let side = 0, roll = 0, caught = 0;
  for (let i = 0; i < 360; i++) {
    p.update(1/60, { ...keys, [extra]: i % 60 >= 24 });
    p.body.view(camera);
    // (a running foot that catches throws the picture on purpose: not counted)
    caught = p.events.some(e => e.stumble) ? .6 : caught - 1/60;
    side = Math.max(side, across(p));
    if (caught <= 0) roll = Math.max(roll, Math.abs(camera.rotation.z));
  }
  assert.ok(side < shove, `sideways shove ${side.toFixed(1)} m/s²`);
  assert.ok(roll < lurch, `roll ${(roll*57.3).toFixed(1)}°`);
}
for (const boost of [1, 1.2]) {
  // a quarter turn of the view at a run: the path follows, a foot planted for it
  const p = walker();
  p.boost = boost;
  for (let i = 0; i < 120; i++) p.update(1/60, { KeyW: true, ShiftLeft: true });
  p.body.mouse(-Math.PI/2/SENSITIVITY, 0);
  let t = 0;
  while (Math.abs(Math.atan2(-p.vx, -p.vz) - Math.PI/2) > .16 && t < 2) { p.update(1/60, { KeyW: true, ShiftLeft: true }); t += 1/60; }
  assert.ok(t < (boost > 1 ? .62 : .8), `quarter turn took ${t.toFixed(2)} s`);
}

// Standing still the operator sways, breathes and shifts their weight, but
// the lens stays within WIDE of where it was: the creature judges what it
// keeps out of sight from anywhere that close (monster.js).
{
  const p = walker(), l = p.body.lens;
  for (let i = 0; i < 120; i++) p.update(1/60, {});
  const x = l.x, y = l.y, z = l.z;
  let stray = 0;
  for (let i = 0; i < 60*40; i++) { p.update(1/60, {}); stray = Math.max(stray, Math.hypot(l.x-x, l.y-y, l.z-z)); }
  assert.ok(stray < WIDE*.5, `lens strayed ${(stray*100).toFixed(1)} cm standing still`);
  assert.ok(p.body.shifts >= 3);
}

// A 180° pivot at rest needs steps. The camera and shoulders turn
// ahead of the feet, and both feet have to settle before the next move.
const pivot = walker(), body = pivot.body;
body.mouse(-Math.PI/SENSITIVITY, 0);
for (let i = 0; i < 120; i++) {
  pivot.update(1/60, {});
  if (i === 12) {
    assert.ok(body.neck.y.x > body.spine.y.x && body.spine.y.x > body.legs.twist.x);
    assert.ok(body.arms[0].reach.x < 0 && body.arms[1].reach.x > 0);
  }
}
assert.ok(body.legs.count >= 2 && body.legs.feet.every(f => f.down));
close(pivot.speed, 0);
// The wrench at a catch takes the short way across the angle seam.
pivot.yaw = -Math.PI + .1;
body.release(.05, pivot);
close(body.rotation.y.x, Math.PI+.1, .1);
console.log('OK: gaze, grip settling, planted feet, limb lengths, acceleration, braking and collisions');

// Exercise the render chain without a GPU. No pass may sample its own
// target. A cut must discard motion and meter history together.
let target;
const renderer = {
  setRenderTarget(rt) { target = rt; },
  render(scene) {
    if (!target || !scene) return;
    for (const { value } of Object.values(scene.children[0].material.uniforms)) assert.notEqual(value, target.texture);
  },
};
const post = new Post(renderer);
post.setSize(1440,1080);
assert.equal(post.signal.height, 576);
assert.equal(post.signal.width, 768);
for (let i = 0; i < 4; i++) {
  camera.updateMatrixWorld();
  post.render(null, camera, i/60);
  assert.equal(target, null);
  const u = post.final.uniforms;
  assert.equal(u.uShutter.value === 0, i === 0 || i === 3);
  assert.equal(u.uMemory.value === 0, i === 0 || i === 3);
  assert.equal(post.record.uniforms.tSignal.value, post.lastSignal.texture);
  if (i === 1) {
    // With no movement, current clip coordinates reproject to themselves.
    u.uPrevious.value.elements.forEach((v, k) => close(v, k % 5 === 0 ? 1 : 0));
    camera.rotation.y += .02;
  }
  if (i === 2) post.cut();
}
// A chase: the camcorder keeps losing lock, a fault every second or so, and the tape is worse all
// through; once it is over, nothing new breaks and the tape wears back to normal.
{
  const u = post.record.uniforms, b = u.uBreak.value, dt = 1/60;
  let broken = 0, frames = 0;
  post.fear = 1;
  for (let t = 0; t < 90; t += dt, frames++) {
    post.faults(dt);
    if (b.x || b.y || b.z || u.uTrack.value.y > .5) broken++;
    assert.ok(post.slip <= 1, 'the sound\'s warble stays in range');
  }
  assert.ok(broken / frames > .2 && broken / frames < .85, `broken ${(100*broken/frames).toFixed(0)}% of a chase`);
  assert.ok(u.uWear.value > .9);
  post.fear = 0;
  for (let t = 0; t < 4; t += dt) post.faults(dt);   // (what had started runs out)
  for (let t = 0; t < 30; t += dt) { post.faults(dt); assert.ok(!b.x && !b.y && !b.z, 'nothing breaks without a chase'); }
  assert.ok(u.uWear.value < .01);
}
console.log('OK: tape size, render targets, shutter history and cuts, and a chase\'s faults');

// The camcorder's clock: a night in the late nineties, running with the footage.
for (let seed = 0; seed < 200; seed++) {
  const start = new Date(night(seed)), h = start.getUTCHours(), y = start.getUTCFullYear();
  assert.ok((h >= 20 || h < 4) && y >= 1994 && y <= 1999);
}
const eve = Date.UTC(1997, 11, 31, 23, 59, 58);
assert.deepEqual(clock(eve, 0), { time: '11:59:58 PM', date: 'DEC. 31 1997' });
assert.deepEqual(clock(eve, 2.5), { time: '12:00:00 AM', date: 'JAN. 1 1998' });
assert.deepEqual(clock(eve, 3600*13 + 2), { time: '1:00:00 PM', date: 'JAN. 1 1998' });
console.log('OK: key combinations, cornering, standing still, the camcorder clock');

// Check the generated waveform before panning, microphone EQ and room reverb.
const random = makeRng(434);
const textures = {};
for (const kind of ['carpet', 'soaked', 'lino', 'hard', 'wet', 'wood', 'metal', 'concrete', 'mat', 'sand', 'grass', 'asphalt', 'water']) {
  let high = 0;
  for (let i = 0; i < 24; i++) {
    const samples = new Float32Array(SHOE_RATE * stepSeconds(kind));
    footfall(samples, kind, i > 11, i % 2, i > 11 ? 1.6 : 1, random, { puddle: i % 3 / 2, room: 2 + i % 9 });
    let energy = 0, tail = 0;
    for (let j = 1; j < samples.length; j++) {
      const v = samples[j];
      if (!Number.isFinite(v) || Math.abs(v) > .85) assert.fail(kind + ' invalid sample');
      high += (v - samples[j-1]) ** 2;
      energy += v*v;
      if (j > .04 * SHOE_RATE) tail += v*v;
    }
    assert.ok(energy > .1 && tail > .01 && Math.abs(samples.at(-1)) < .001);
  }
  textures[kind] = high;
}
assert.ok(textures.hard > textures.carpet * 2 && textures.metal > textures.wood * 2);
console.log('OK: shoe impacts, decay and surface differences');

// The camcorder's auto level: a room left about where it was, a scream clamped at once and held,
// silence crept up slowly, never outside its range, and the same at any frame rate.
{
  const run = (fps, plan) => {
    const st = { g: 1, hold: 0 }, dt = 1/fps, out = [];
    let t = 0;
    for (const [secs, env] of plan) for (const end = t + secs; t < end - 1e-9; t += dt) out.push([t, alcStep(st, env, dt)]);
    return { st, out };
  };
  const ends = [20, 60, 144].map((fps) => {
    const room = run(fps, [[6, .085]]).st.g;
    assert.ok(room > .9 && room < 1.15, `a lit room is left near unity (${room})`);
    const bang = run(fps, [[6, .085], [.15, .6]]).st.g;
    assert.ok(bang < .7, `a scream clamps within 0.15 s (${bang})`);
    const held = run(fps, [[6, .085], [.5, .6], [.5, .085]]).st.g;
    assert.ok(held < .75, `and the gain holds a moment after it (${held})`);
    const { st, out } = run(fps, [[2, .6], [1, .002], [12, .002]]);
    assert.ok(out.every(([, g]) => g >= ALC.min - 1e-9 && g <= ALC.max + 1e-9));
    const early = out.find(([t]) => t >= 3)[1];
    assert.ok(early < .9, `silence creeps up after the hold, it does not jump (${early})`);
    close(st.g, ALC.max, .02);
    return held;
  });
  close(ends[0], ends[2], .03);
  // the transport's delay never reaches zero, even with a slip and the flutter at its worst
  assert.ok(DECK.delay - DECK.wow - DECK.wowSine - 5*DECK.flutter - DECK.flutterSine > .004);
  // and its speed error stays a worn tape's, not a broken one's (well under 1%)
  assert.ok(2*Math.PI*(.55*1.03*DECK.wowSine + 7.9*1.03*DECK.flutterSine) < .006);
}
// A chase: the sound cuts out often, never for longer than DECK.cut[1] at a stretch (the picture's
// snow cuts it too), and it is back at once when the chase is over; without one it never cuts.
{
  const random = makeRng(77);
  for (const fps of [20, 60, 144]) {
    const st = { next: 1, cutT: 0, offT: 0, rest: 0 }, dt = 1/fps;
    let off = 0, run = 0, longest = 0, starts = 0, was = false;
    for (let t = 0; t < 120; t += dt) {
      const now = cutStep(st, dt, 1, t % 7 < .3 ? 1 : 0, random);   // (and the picture lost every 7 s)
      if (now) { off += dt; run += dt; if (!was) starts++; } else run = 0;
      longest = Math.max(longest, run);
      was = now;
    }
    assert.ok(longest <= DECK.cut[1] + 1e-9, `a cut lasts at most ${DECK.cut[1]} s (${longest.toFixed(3)} at ${fps} fps)`);
    assert.ok(120 / starts < 3, `cuts come often (one every ${(120/starts).toFixed(2)} s)`);
    assert.ok(off / 120 > .06 && off / 120 < .35, `but the sound is mostly there (${(100*off/120).toFixed(0)}% cut)`);
    st.cutT = .5; st.offT = .1;
    assert.equal(cutStep(st, dt, 0, 1, random), false, 'the chase over, the sound is back at once');
    for (let t = 0; t < 60; t += dt) assert.equal(cutStep(st, dt, 0, 1, random), false, 'no cuts without a chase');
  }
}
// The mic points where the lens does: full and clear dead ahead, falling away steadily (so a
// sweep finds the peak), duller and far down behind; nothing when direction does not matter.
{
  close(pickup(1).gain, 1); close(pickup(1).shelf, 0);
  close(pickup(-1).gain, MIC.back); close(pickup(-1).shelf, MIC.shelf);
  let last = pickup(1);
  for (let a = 5; a <= 180; a += 5) {
    const p = pickup(Math.cos(a * Math.PI / 180));
    assert.ok(p.gain < last.gain && p.shelf < last.shelf, `the pickup falls away steadily (${a}°)`);
    last = p;
  }
  const side = pickup(0), ahead30 = pickup(Math.cos(Math.PI / 6));
  assert.ok(20 * Math.log10(side.gain) < -4, 'a sound to the side is clearly down');
  assert.ok(20 * Math.log10(ahead30.gain) > -1.5, 'a sound near the middle of the frame is nearly full');
  for (const f of [-1, 0, 1]) { close(pickup(f, 0).gain, 1); close(pickup(f, 0).shelf, 0); }
}
console.log('OK: the camcorder\'s auto level, its mic, the tape transport and a chase\'s cuts');

// One clock (clock.js): paused, the footage and everything it waits for stands still, and goes on from there. And nobody else asks the browser for the time, or to be
// woken by it: what is recorded goes by `dt` and `footage.later`, what is heard by its context's own clock. Whoever uses the room's is named here, with a reason.
{
  const { Footage } = await import('../src/clock.js'), { readdirSync, readFileSync } = await import('node:fs');
  const f = new Footage(), got = [];
  f.later(.1, () => got.push('late')); f.later(0, () => f.later(0, () => got.push('next')));
  close(f.advance(.02), .02); assert.deepEqual(got, []); f.advance(.02); assert.deepEqual(got, ['next'], 'one frame after another');
  f.running = false; for (let k = 0; k < 100; k++) assert.equal(f.advance(1), 0); close(f.time, .04); assert.equal(got.length, 1);
  f.running = true; close(f.advance(9), .05, 1e-9); f.advance(.02); assert.deepEqual(got, ['next', 'late']);
  const ROOM = {
    'main.js': 'the deck and its words, the card at the end of a tape, how long a frame took',
    'deck.js': 'its button', 'touch.js': 'a finger or a mouse', 'stats.js': 'figures, not the game',
    'audio.js': 'whether the machine still plays anything', 'chunks.js': 'work that is fetched, when there are no workers', 'happenings.js': 'what happened on other tapes, days ago',
  };
  const src = new URL('../src/', import.meta.url);
  for (const file of readdirSync(src)) if (file.endsWith('.js') && file !== 'clock.js') {
    const text = readFileSync(new URL(file, src), 'utf8');
    for (const word of ['performance.now', 'Date.now', 'new Date()', 'setTimeout', 'setInterval']) assert.ok(!text.includes(word), `${file} asks the browser for the time (${word}): see clock.js`);
    if (file !== 'main.js') assert.ok(!text.includes('requestAnimationFrame'), `${file} makes frames of its own`);
    if (/from '\.\/clock\.js'/.test(text)) assert.ok(ROOM[file], `${file} goes by the clock of the room. Is it on the tape? Then it is footage (clock.js)`);
  }
  console.log('OK: one clock, that stands still when the tape does');
}

// How a tape begins (opening.js), from the real starts of every level played: whichever way it
// goes, idle or with the keys down and the mouse going, the lens is never in a wall, the floor or
// anything drawn there, the picture never jumps, nobody waits long for their feet, and it ends
// with the camcorder in their hands exactly as on any other tape.
{
  const { World, ORDER, B, CELL } = await import('../src/worldgen.js');
  const { Cells } = await import('./lib/cells.mjs');
  const { buildChunk } = await import('../src/chunkgen.js');
  const { INSTANCE_FLOATS } = await import('../src/details.js');
  const { KINDS, partsNear } = await import('../src/opening.js');
  const seen = {};
  for (const level of ORDER) for (const seed of [3, 1234]) {
    const world = new World(level, seed), s = world.findStart(), cells = new Cells(world), near = { ...s, r: 1.2 }, parts = [];
    cells.follow(s.y);
    const block = buildChunk(world, Math.floor(s.x/(B*CELL)), Math.floor(s.z/(B*CELL)));
    for (const k of ['boxes', 'rods', 'glass', 'leaves', 'balls']) partsNear(near, block[k], INSTANCE_FLOATS, parts);
    for (const kind of KINDS) for (const [n, fps] of [20, 60, 144, 60].entries()) {
      const p = new Player(cells, 7*n + seed), body = p.body, keys = n === 1 ? {} : { KeyW: n < 3, KeyD: n > 1, ShiftLeft: true, Space: n === 0 };
      p.spawn(s);
      p.begin(kind, parts);
      if (s.falling) { assert.equal(p.opening, null); continue; }
      seen[p.opening.kind] = 1 + (seen[p.opening.kind] || 0);
      const lying = !p.opening.carried;
      assert.ok(lying ? p.eyeY() < s.y + .13 : p.eyeY() < s.y + .8);
      let t = 0, off = 0, last = { ...body.lens };
      while (p.opening) {
        if (n) body.mouse(n === 1 ? 0 : 300/fps, n === 3 ? 200/fps : 0);
        p.update(1/fps, keys);
        t += 1/fps;
        if (!off && p.speed > .5) off = t;
        const l = body.lens, d = distance(l, last);
        assert.ok(d < 7/fps + .02, `${kind}: the lens went ${d.toFixed(2)} m in a frame`);
        last = { ...l };
        for (let a = 0; a < 8; a++) {
          const c = cells.cell(Math.floor((l.x + .06*Math.cos(a*Math.PI/4))/CELL), Math.floor((l.z + .06*Math.sin(a*Math.PI/4))/CELL), p.y + .9), i = cells.ci;
          assert.ok(c.F[i] < l.y - .05 && c.C[i] > l.y + .05, `${kind}, level ${level}, seed ${seed}: the lens is in something`);
        }
        if (t < .8) for (const b of parts) assert.ok(distance(l, b) > .1 || Math.min(b.w, b.h, b.d) < .02, 'nothing drawn round the lens');
        assert.ok(t < 5, `${kind} takes too long`);
      }
      if (n !== 1) assert.ok(off > 0 && off < (lying ? 1.15 : .4), `${kind}: ${off.toFixed(2)} s before the feet went`);
      assert.ok(!p.jump.loading && p.haul === 0 && body.arms.every(a => a.strain < .6));
      for (let i = 0; i < 2*fps; i++) p.update(1/fps, {});
      assert.ok(Math.abs(body.rotation.x.x - p.pitch) < .07 && Math.abs(body.rotation.z.x) < .085 && !body.rest);
    }
  }
  console.log('OK: how a tape begins, from ' + Object.values(seen).reduce((a, b) => a + b) + ' starts');
  assert.ok(seen.upright && seen.side && seen.dropped && seen.carried);
}
