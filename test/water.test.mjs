// Body, water and case on small sections of floor and in the arrival pool. Run with
// node test/water.test.mjs. No GPU or audio device needed.
import assert from 'node:assert/strict';
import { Player } from '../src/player.js';
import { LensWater, WIDTH, HEIGHT } from '../src/lens-water.js';
import { World } from '../src/worldgen.js';
import { Cells } from './lib/cells.mjs';
import { SWIM, NOWATER } from '../src/genlib.js';
import './lib/three-loader.mjs';
const { Water, Waves } = await import('../src/water.js');
const { makeWaterMaterial, makeWorldMaterial } = await import('../src/materials.js');
const { Scene, PerspectiveCamera } = await import('three');

const tile = (f, w = NOWATER, c = 4) => ({ F: [f], C: [c], wat: [w], fm: [1] });
const floor = tile(0), water = tile(-5, -.05);
function player(cell, z = 0, y = 0, falling = false) {
  const p = new Player({ cell, ci: 0 }, 4);
  p.spawn({ x: .25, z, y, yaw: 0, falling });
  return p;
}
const close = (x,y,eps = .001) => assert.ok(Math.abs(x-y) <= eps, `${x} expected near ${y}`);
const events = p => p.events.map(e => e.type);
const baths = new World(1,111);

for (const fps of [20, 60, 144]) {
  const dt = 1/fps;
  // A tap loads and releases one jump. Holding it across touchdown,
  // or pressing again while airborne, cannot start another one.
  for (const tap of [true,false]) {
    const p = player(() => floor);
    let low = 2, peak = 0, jumps = 0, lands = 0;
    for (let i = 0; i < fps*2; i++) {
      p.update(dt, { Space: !tap || i === 0 || i === Math.floor(.63*fps) });
      peak = Math.max(peak,p.y);
      if (i*dt < .32) low = Math.min(low,p.eyeY());
      if (events(p).includes('jump')) { jumps++; close((i+1)*dt,.36,dt); }
      if (events(p).includes('land')) lands++;
    }
    assert.equal(jumps,1); assert.equal(lands,1);
    assert.ok(low < 1.53, 'knees flex before takeoff');
    close(peak,.5,.005); close(p.y,0); close(p.z,0);
  }
  for (const run of [false,true]) {
    const limit = run ? 4 : 3;
    for (const gap of [1.5, 2.5, limit, limit+.5]) {
      const p = player((x,z) => z < 0 && z >= -2*gap ? water : floor, 7);
      let launch, pressed, landed = false;
      for (let i = 0; i < 6*fps; i++) {
        if (p.z < .56) pressed ??= i;
        p.update(dt, { KeyW: true, ShiftRight: run, Space: pressed === i });
        if (events(p).includes('jump')) {
          launch = p.events.find(e => e.type === 'jump').z;
          close((i-pressed+1)*dt,run ? .2 : .3,dt+.001);
        }
        if (launch === undefined || !p.grounded) continue;
        landed = true;
        assert.equal(p.swimming, gap > limit, `gap ${gap} run ${run} at ${fps} fps`);
        if (!p.swimming) {
          const land = p.events.find(e => e.type === 'land');
          close(launch - land.z, Math.min(gap+.25,limit),.09);
          assert.ok(launch-land.z <= limit+.001, [fps, gap, run, launch, p.z]);
        }
        break;
      }
      assert.ok(landed);
    }
  }

  // A hard entry must go under even with Space held, then recover.
  const p = player(() => water, 0, 3, true), log = [];
  let depth = 0;
  for (let i = 0; i < fps*4; i++) {
    p.update(dt, { Space: true });
    depth = Math.max(depth,p.waterLevel-p.eyeY());
    log.push(...events(p));
  }
  assert.deepEqual(log.filter(x => ['jump','land','splash','dive','surface'].includes(x)), ['splash','dive','surface']);
  assert.ok(depth > .26 && p.swimming && !p.under && !p.held);
  close(p.y,p.waterLevel-SWIM,.02);
  p.update(.5,{});
  assert.ok(p.under && p.held > 0);
  assert.equal(p.lensWet,0);
  assert.equal(p.glass.drops.length,0);

  // Meet the wall underwater at an angle. The wall removes the
  // approach speed, but the hands can still find the edge on ascent.
  // Keep the very same keys down through the pickup and walk away.
  const angled = player((x,z) => z < 0 ? floor : water, .4, -4);
  const actions = [];
  for (let i = 0; i < fps*5; i++) {
    angled.update(dt, { Space: true, KeyW: true, KeyD: true });
    actions.push(...events(angled));
  }
  assert.deepEqual(actions.filter(x => ['surface','climb','pickUp','jump'].includes(x)),
    ['surface','climb','pickUp']);
  assert.ok(angled.grounded && angled.z < -1 && !angled.swimming);
  angled.update(dt, {});
  angled.update(dt, { Space: true });
  assert.ok(angled.jump.loading);

  // Drop down the actual shaft without kicking. Sample the descent before
  // touching the bottom so a collision cannot masquerade as buoyancy.
  const diver = new Player(new Cells(baths),4);
  diver.spawn(baths.findStart());
  const depths = [3,8,14], speeds = [];
  for (let i = 0; i < fps*7; i++) {
    diver.update(dt,{});
    if (speeds.length < depths.length && diver.waterDepth >= depths[speeds.length]) speeds.push(-diver.vy);
    if (diver.under && diver.vy === 0) break;
  }
  close(diver.waterDepth,15.95);
  const [fast,mid,slow] = speeds;
  assert.ok(fast > 2*mid && mid > 1.5*slow && slow > 2, `descent at ${fps} fps: ${speeds}`);
  for (let i = 0; i < fps*5 && diver.under; i++) diver.update(dt,{ Space: true });
  assert.ok(diver.events.some(e => e.type === 'surface' && e.held < 10));
  assert.ok(diver.glass.drops.length > 230 && diver.glass.sheet > .9 && diver.glass.mist > .9);

  // The recorder goes on the deck before the body, even if the gaze is
  // turning. The held swim key doesn't launch another jump on the way out.
  const q = player((x,z) => z < 0 ? floor : water, 1, -.05-SWIM);
  const camera = new PerspectiveCamera(), sounds = [];
  let still = 0;
  for (let i = 0; i < 3*fps; i++) {
    q.update(dt, { Space: true, KeyW: !q.climb && q.z > 0 });
    sounds.push(...events(q));
    if (events(q).includes('climb')) {
      assert.ok(q.glass.drops.length > 120 && q.glass.sheet > .5 && q.glass.mist > .9);
    }
    if (q.climb?.t > .45 && q.climb.t < .96) {
      q.body.mouse(9,3);
      q.body.view(camera);
      close(camera.position.z,-.31);
      close(camera.position.y,.115);
      close(camera.rotation.x,.028,.004);
      close(Math.sin(camera.rotation.y),0);
      still += dt;
    }
  }
  assert.deepEqual(sounds.filter(x => ['climb','setDown','kick','pickUp','jump'].includes(x)), ['climb','setDown','kick','pickUp']);
  assert.ok(still > .42 && !q.climb && q.grounded && !q.swimming && q.eyeY() > 1.5);
  close(q.y,0); close(q.z,-.31);
}

// A heavy drop collects a neighbour and runs downhill. A small isolated
// bead stays put. Runoff leaves both a wet thread and a track in the mist.
{
  const glass = new LensWater(4);
  glass.bead(100,190,10);
  glass.bead(100,189,3);
  glass.bead(200,150,2);
  glass.mist = 1;
  for (const d of glass.drops) d.delay = 0;
  glass.step(0,-1);
  assert.equal(glass.drops.length,2);
  const [runner, pinned] = glass.drops;
  close(runner.r**3,1027);
  for (let i = 0; i < 30; i++) glass.step(.7,-.7);
  assert.ok(runner.x > 110 && runner.y < 180);
  close(pinned.x,200); close(pinned.y,150);
  const map = new Uint8Array(WIDTH*HEIGHT*2);
  glass.paint(map);
  assert.ok(map.some((v,i) => i%2 && v > 0 && !map[i-1]));
  assert.ok(map[2*(150*WIDTH+200)] > 0);
}

// Replay the same spill on a still camera at different render rates.
{
  let first;
  for (const fps of [20,60,144]) {
    const p = player(() => floor), glass = p.glass;
    glass.emerge();
    for (let i = 0; i < 2*fps; i++) glass.advance(1/fps,p,0);
    assert.ok(!glass.sheet && glass.mist > .5 && glass.trails.length);
    first ??= structuredClone(glass.drops);
    assert.deepEqual(glass.drops,first);
    const map = new Uint8Array(WIDTH*HEIGHT*2);
    const coverage = () => {
      glass.paint(map);
      return map.reduce((n,v,i) => n + (i%2 === 0 && v > 0),0);
    };
    const wetArea = coverage();
    glass.advance(4,p,0);
    assert.ok(coverage() < wetArea*.3);
    glass.advance(10,p,0);
    assert.ok(!p.lensWet && !glass.drops.length && !glass.trails.length && !glass.mist);
    glass.emerge();
    p.spawn({ x: .25, z: 0, y: 0, yaw: 0 });
    assert.ok(!p.lensWet && !glass.drops.length && !glass.sheet);
  }
}

// Repeat the same climb with one operator. Either wrist can lead the
// lift, but all the variation must fit inside the same time on the edge.
{
  const p = player((x,z) => z < 0 ? floor : water), cam = new PerspectiveCamera();
  const times = [], angles = [];
  for (let k = 0; k < 8; k++) {
    p.spawn({ x: .25, z: 1, y: -.05-SWIM, yaw: 0 });
    let start, lifted = false, bank = 0;
    for (let i = 0; i < 360; i++) {
      p.update(1/120,{ Space: true, KeyW: !p.climb });
      if (p.climb) start ??= i;
      if (start === undefined) continue;
      p.body.view(cam);
      if (!p.climb) {
        close((i-start+1)/120,1.63,.01);
        assert.ok(p.eyeY() > 1.5 && Math.abs(cam.rotation.z) < .06);
        angles.push(bank);
        break;
      }
      if (events(p).includes('pickUp')) {
        lifted = true;
        times.push(p.climb.t);
      }
      if (lifted) {
        assert.ok(cam.position.y >= .114 && Math.abs(cam.rotation.z) < .42);
        if (Math.abs(cam.rotation.z) > Math.abs(bank)) bank = cam.rotation.z;
      }
    }
  }
  assert.equal(angles.length,8);
  assert.equal(times.length,8);
  assert.ok(Math.max(...times)-Math.min(...times) > .04);
  assert.ok(Math.min(...angles) < -.12 && Math.max(...angles) > .12);
}

// From rest, letting go of Space builds speed, then the descent eases
// off. Stay at the bottom well past the old limit, then swim back.
{
  const well = tile(-30,0), p = player(() => well,0,-SWIM);
  let peak = 0, bottom = false, returned = false;
  for (let i = 0; i < 60*60; i++) {
    p.update(1/60,{ Space: bottom && i >= 40*60 });
    peak = Math.max(peak,-p.vy);
    if (p.waterDepth >= 20 && !bottom) assert.ok(-p.vy < .8*peak);
    if (p.waterDepth === 30) bottom = true;
    if (bottom && !p.under) {
      returned = p.events.some(e => e.type === 'surface' && e.held > 40);
      break;
    }
  }
  assert.ok(bottom && returned && !p.under);
}

{
  const roof = tile(0,NOWATER,1.94), wall = tile(.65), high = tile(.4);
  const p = player((x,z) => z < 0 ? wall : roof, 2);
  let peak = 0;
  for (let i = 0; i < 150; i++) {
    p.update(1/120, { Space: true, KeyW: true });
    assert.ok(p.z >= .2799 && p.eyeY() < 1.94);
    peak = Math.max(peak,p.y);
  }
  close(peak,.19);
  const q = player((x,z) => z < 0 ? high : water, 1, -.05-SWIM);
  for (let i = 0; i < 180; i++) q.update(1/60,{ Space: true, KeyW: true });
  assert.ok(q.swimming && q.z > .27 && !q.climb);
}

// A walk off the deck carries the head under before the first pull,
// even when the swimmer holds Space as soon as the feet get wet.
{
  const p = player((x,z) => z >= 0 ? floor : water, .8);
  const log = [];
  for (let i = 0; i < 180; i++) {
    p.update(1/60, { KeyW: true, Space: p.swimming });
    log.push(...events(p));
  }
  assert.deepEqual(log.filter(x => ['jump','swimIn','dive','surface'].includes(x)), ['swimIn','dive','surface']);
  assert.ok(p.lensWet > 0 && !p.under);
}

// A step starting under the toes is fine. A flooded shelf has nowhere
// dry for the case, even though it is shallow enough to stand on.
for (const wet of [false,true]) {
  const lip = wet ? tile(-.6,-.05) : floor, higher = wet ? lip : tile(.2);
  const p = player((x,z) => z >= 0 ? water : z === -1 ? lip : higher, 1, -.05-SWIM);
  const log = [];
  for (let i = 0; i < 180; i++) {
    p.update(1/60, { KeyW: p.z > 0, Space: true });
    log.push(...events(p));
  }
  assert.equal(log.includes('setDown'),!wet);
  assert.ok(p.grounded && p.z < 0 && !p.swimming && !p.climb);
  close(p.y, higher.F[0]);
}

// Wave energy travels, reflects at a dry tile, stays with the pool when
// the patch moves and decays without leaving a permanent depression.
{
  const w = new Waves({ ci: 0, cell: x => x === 0 ? floor : water });
  w.centre(0,0,-.05);
  w.disturb(-1,0,.62,.08,.8);
  const n = Math.sqrt(w.height.length);
  const read = (x,z) => w.height[Math.floor((z-w.gz*.5)*n/12)*n + Math.floor((x-w.gx*.5)*n/12)];
  let peak = 0;
  for (let k = 0; k < 60; k++) { w.step(); peak = Math.max(peak,Math.abs(read(-2,0))); }
  assert.ok(peak > .004);
  for (let i = 0; i < n*n; i++) if (i%n >= n/2) assert.equal(w.height[i],0);
  const h = read(-2,0);
  w.centre(-2,2,-.05);
  close(read(-2,0),h,1e-8);
  for (let k = 0; k < 300; k++) w.step();
  assert.ok(w.height.every(v => Math.abs(v) < .002));
  assert.ok(w.foam.every(v => v >= 0 && v < .02));
}

// A fast swimmer travels more than one wake sample per 20 fps frame.
// The same distance in the same time leaves the same bow wave.
{
  const wake = fps => {
    const p = player(() => water,0,-.05-SWIM);
    const fx = new Water(new Scene(), { ...p.chunks, worldMat: makeWorldMaterial(), waterMat: makeWaterMaterial() });
    p.swimming = true; p.waterLevel = -.05; p.vz = -4; p.speed = 4;
    for (let i = 1; i <= fps/2; i++) {
      p.z = -4*i/fps;
      fx.update(1/fps,p,.8);
    }
    return fx.waves;
  };
  const slow = wake(20), fast = wake(60);
  assert.ok(slow.height.some(h => h > .025));
  assert.ok(slow.height.every((h,i) => Math.abs(h-fast.height[i]) < .0001));
}

// One bounded spray buffer for every event. Teleports discard old
// droplets and the wave patch, even when the new pool is at the same height.
{
  const p = player(() => water,0,3,true);
  const chunks = { ...p.chunks, worldMat: makeWorldMaterial(), waterMat: makeWaterMaterial() };
  const fx = new Water(new Scene(), chunks);
  for (let i = 0; i < 50; i++) {
    p.update(.02, { Space: true });
    fx.update(.02,p,.8);
  }
  assert.ok(fx.spray.visible && fx.waves.foam.some(v => v > .5) && fx.wash > 0);
  assert.ok(fx.spray.geometry.attributes.aDrop.array.every(Number.isFinite));
  assert.equal(chunks.worldMat.uniforms.uWaves.value, chunks.waterMat.uniforms.uWaves.value);
  const air = fx.trappedAir;
  assert.ok(air > 0 && fx.drops.some(d => d.life > 0 && d.size < 0 && d.vy < 0));
  p.update(.05,{ Space: true });
  fx.update(.05,p,.8);
  assert.ok(fx.trappedAir < air);
  fx.reset();
  assert.ok(!fx.spray.visible && !fx.crown.visible && !fx.patch.w && !fx.trappedAir && !fx.wash);
  fx.waves.centre(0,0,-.05);
  assert.ok(fx.waves.height.every(v => v === 0));
}
// A pull breaks the water ahead of the swimmer, on the side of the
// leading hand. A final kick still sends a wave back after set-down.
{
  const p = player((x,z) => z < 0 ? floor : water, 6, -.05-SWIM);
  const chunks = { ...p.chunks, worldMat: makeWorldMaterial(), waterMat: makeWaterMaterial() };
  const fx = new Water(new Scene(), chunks), w = fx.waves;
  const n = Math.sqrt(w.height.length);
  const sample = (a,x,z) => a[Math.floor((z-w.gz*.5)*n/12)*n + Math.floor((x-w.gx*.5)*n/12)];
  const hands = new Set();
  let kicked = false;
  for (let i = 0; i < 300; i++) {
    p.update(1/60,{ Space: true, KeyW: true });
    fx.update(1/60,p,.8);
    for (const e of p.events) {
      if (e.type === 'stroke' && p.z > 1.5) {
        const x = p.x + (e.left ? -.29 : .29);
        assert.ok(sample(w.foam,x,p.z-.96) > .45);
        assert.ok(fx.spray.visible && fx.pull);
        hands.add(e.left);
      }
      if (e.type === 'kick') {
        assert.ok(p.climb && !fx.pull && fx.spray.visible);
        assert.ok(sample(w.foam,e.x,e.z+.4) > .65);
        kicked = true;
      }
    }
    if (kicked && !p.climb) break;
  }
  assert.ok(kicked && hands.size === 2);
}
// Touch screens jump by themselves (autoJump): onto a rise too high to step, across a gap with a
// bank in reach; never at a riser, a wall, a ledge with nothing beyond, or a gap by a way out.
{
  const { autoJump } = await import('../src/jump.js');
  const at = (f, w = NOWATER) => ({ F: [f], C: [Math.max(4, 4 + f)], wat: [w], fm: [1] });
  const course = (cell, run, noGap, fps) => {
    const p = new Player({ cell, ci: 0 }, 4);
    p.spawn({ x: .25, z: 6, y: 0, yaw: 0, falling: false });
    let jumps = 0;
    for (let i = 0; i < 5 * fps; i++) {
      const keys = { KeyW: true, ShiftLeft: run, Space: p.swimming };
      keys.jumpPressed = autoJump(p, run, noGap);
      p.update(1 / fps, keys);
      if (events(p).includes('jump')) jumps++;
    }
    return { p, jumps };
  };
  for (const fps of [20, 60, 144]) for (const run of [false, true]) {
    const tag = `${run ? 'running' : 'walking'} at ${fps} fps`;
    assert.equal(course(() => floor, run, false, fps).jumps, 0, 'flat floor, ' + tag);
    for (const h of [.2, .6]) {
      const r = course((x, z) => z < -2 ? at(h) : floor, run, false, fps);
      assert.equal(r.jumps, 0, `riser or wall ${h} m, ${tag}`);
    }
    for (const h of [.36, .42]) {
      const r = course((x, z) => z < -2 ? at(h) : floor, run, false, fps);
      assert.ok(r.jumps === 1 && Math.abs(r.p.y - h) < .01 && r.p.z < -3, `onto ${h} m, ${tag}`);
    }
    for (const g of [1.5, 2.5]) {
      const pool = (x, z) => z < -2 && z >= -2 - 2 * g ? water : floor;
      const r = course(pool, run, false, fps);
      assert.ok(r.jumps === 1 && !r.p.swimming && r.p.z < -2 - 2 * g, `across ${g} m, ${tag}`);
      assert.equal(course(pool, run, true, fps).jumps, 0, `no jump by a way out, ${tag}`);
    }
    const ledge = course((x, z) => z < -2 ? at(-1) : floor, run, false, fps);
    assert.ok(ledge.jumps === 0 && Math.abs(ledge.p.y + 1) < .01, 'off a ledge with nothing beyond, ' + tag);
  }
}
console.log('OK: jump timing and reach, touch auto-jumps, plunge, buoyancy, deep dives, climb and case, lens runoff, waves and spray');
