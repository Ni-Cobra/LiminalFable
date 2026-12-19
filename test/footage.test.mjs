import assert from 'node:assert/strict';
import './lib/three-loader.mjs';
import { SENSITIVITY } from '../src/aim.js';
import { Player } from '../src/player.js';
import { footfall, SHOE_RATE } from '../src/footsteps.js';
import { makeRng } from '../src/rng.js';
const { PerspectiveCamera } = await import('three');
const { Post } = await import('../src/post.js');

const close = (x, y, eps = 1e-6) => assert.ok(Math.abs(x-y) < eps, `${x} should be near ${y}`);
const flat = { F: [0], C: [3], wat: [-1e4], fm: [0] };
function walker(cell = () => flat) {
  const p = new Player({ cell, ci: 0 }, 20);
  p.spawn({ x: 0, z: 0, y: 0, yaw: 0 });
  for (let i = 0; i < 60; i++) p.update(1/60, {});
  return p;
}
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const camera = new PerspectiveCamera(72, 16/9, .06, 260);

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
let lastSide, walk = 0, run = 0, roll = 0, flight = 0;
for (let frame = 0; frame < 600; frame++) {
  player.update(1/60, { KeyW: frame < 480, ShiftLeft: frame >= 240 });
  rig.view(camera);
  assert.ok(Math.hypot(camera.position.x-player.x, camera.position.z-player.z) < .15);
  assert.equal(camera.position.y, player.eyeY());
  assert.ok(Math.abs(camera.rotation.x) < .07 && Math.abs(camera.rotation.z) < .085);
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
body.release(.05, pivot, false);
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
post.setSize(1920,1080);
assert.equal(post.signal.height, 576);
assert.equal(post.signal.width, 1024);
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
console.log('OK: tape size, render targets, shutter history and cuts');

// Check the generated waveform before panning, microphone EQ and room reverb.
const random = makeRng(434);
const textures = {};
for (const kind of ['carpet', 'lino', 'hard', 'wood', 'metal', 'grass', 'asphalt', 'water']) {
  let high = 0;
  for (let i = 0; i < 24; i++) {
    const samples = new Float32Array(SHOE_RATE * .4);
    footfall(samples, kind, i > 11, i % 2, i > 11 ? 1.6 : 1, random);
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
