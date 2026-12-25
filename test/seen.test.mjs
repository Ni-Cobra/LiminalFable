// What is drawn: nothing that can be seen may be left out (seen.js), and in the mazes little of what cannot be may be drawn (the budget of a phone); and how
// the pace settles on a device that cannot do all of it (pace.js). Run with node test/seen.test.mjs [views]. No GPU needed.
import './lib/three-loader.mjs';
import assert from 'node:assert/strict';
const { PerspectiveCamera } = await import('three');
const { World, B, CELL } = await import('../src/worldgen.js');
const { Seen } = await import('../src/seen.js');
const { S, SIDE } = await import('../src/rock.js');
const { Pace } = await import('../src/pace.js');
const { LENS } = await import('../src/handheld.js');
const { makeRng } = await import('../src/rng.js');

const VIEWS = +process.argv[2] || 40, camera = new PerspectiveCamera(LENS.fov, LENS.aspect, .06, 260), r = makeRng(77);
camera.rotation.order = 'YXZ';
const aim = (x, y, z) => { camera.position.set(x, y, z); camera.rotation.set((r() - .5) * 1.6, r() * 6.283, (r() - .5) * .1); camera.updateMatrixWorld(); };
const beam = () => { const v = camera.position.clone().set(r() * 2 - 1, r() * 2 - 1, .5).unproject(camera).sub(camera.position); return v.divideScalar(v.length()); };

// ---- rooms: along any line in the picture that no solid cell stops, every block is there
for (const [level, most] of [[0, 6], [1, 5], [2, 7], [5, 7]]) {
  const world = new World(level, 1234), map = new Map(), start = world.findStart(), seen = new Seen();
  const block = (bi, bj) => { const k = bi + ',' + bj; let c = map.get(k); if (!c) map.set(k, c = { bi, bj, solid: world.fillRegion(bi * B, bj * B, B, B).F.map((f) => (f > 5000 ? 1 : 0)) }); return c; };
  const pi = Math.floor(start.x / SIDE), pj = Math.floor(start.z / SIDE);
  for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) block(pi + i, pj + j);
  let drawn = 0, n = 0;
  while (n < VIEWS) {
    const x = (pi + .5 + (r() - .5) * 3) * SIDE, z = (pj + .5 + (r() - .5) * 3) * SIDE, at = (x, z) => { const bi = Math.floor(x / SIDE), bj = Math.floor(z / SIDE); return [map.get(bi + ',' + bj), Math.floor(x / CELL) - bi * B + (Math.floor(z / CELL) - bj * B) * B]; };
    const [c0, i0] = at(x, z);
    if (c0.solid[i0]) continue;
    n++; aim(x, 1.6, z);
    assert.equal(seen.look({ map, cubes: new Map(), rock: null }, camera, 90), true);
    for (const c of map.values()) if (seen.is(c)) drawn++;
    for (let k = 0; k < 400; k++) {
      // (from cell to cell)
      const d = beam(), l = Math.hypot(d.x, d.z), dx = d.x / l, dz = d.z / l, sx = Math.sign(dx), sz = Math.sign(dz);
      let gx = Math.floor(x / CELL), gz = Math.floor(z / CELL), tx = ((sx > 0 ? gx + 1 : gx) * CELL - x) / dx, tz = ((sz > 0 ? gz + 1 : gz) * CELL - z) / dz;
      for (let t = 0; t < 88;) {
        const [c, i] = at((gx + .5) * CELL, (gz + .5) * CELL);
        if (!c || c.solid[i]) break;
        assert.ok(seen.is(c), `level ${level}: block ${c.bi},${c.bj} is missing from (${x.toFixed(2)}, ${z.toFixed(2)}) looking ${camera.rotation.y.toFixed(2)}`);
        t = Math.min(tx, tz);
        if (t === tx) { gx += sx; tx += CELL / Math.abs(dx); } else { gz += sz; tz += CELL / Math.abs(dz); }
      }
    }
  }
  assert.ok(drawn / n < most, `level ${level}: ${(drawn / n).toFixed(1)} blocks drawn on average`);
}

// ---- the gym: the same through its air, in a moment (KEEP)
{
  const world = new World(3, 1234), { rock } = world, seen = new Seen(), cubes = new Map(), FAR = 34;
  const [I0, J0, K0] = [2, 1, 3], n = 3;
  for (let k = -n; k <= n; k++) for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const c = { I: I0 + i, J: J0 + j, K: K0 + k, in: true }; cubes.set(`${c.I},${c.J},${c.K}`, c); }
  for (let v = 0; v < Math.min(VIEWS, 12);) {
    const x = (I0 + r()) * SIDE, y = (J0 + r()) * SIDE, z = (K0 + r()) * SIDE;
    if (rock.value(x, y, z) < .5) continue;
    v++; aim(x, y, z);
    for (let k = 0; k < 40; k++) seen.look({ map: new Map(), cubes, rock }, camera, FAR);
    for (let k = 0; k < 300; k++) {
      const d = beam();
      for (let t = 0; t < FAR - 1; t += .3) {
        const X = x + d.x * t, Y = y + d.y * t, Z = z + d.z * t;
        if (rock.value(X, Y, Z) < 0) break;
        const c = cubes.get(`${Math.floor(X / SIDE)},${Math.floor(Y / SIDE)},${Math.floor(Z / SIDE)}`);
        assert.ok(!c || seen.is(c), `the gym: cube ${c?.I},${c?.J},${c?.K} is missing from (${x.toFixed(1)}, ${y.toFixed(1)}, ${z.toFixed(1)})`);
      }
    }
  }
}
console.log('OK: nothing that can be seen is left out, and little else is drawn');

// ---- the pace. A made-up device: hz of its screen, what a picture costs its GPU (ms: whatever its size, and at full size) and its processor
function run({ hz, fixed, pixels, script = 3, phone = true, secs = 150, store = null }) {
  const p = new Pace({ phone, store }), tick = 1000 / hz, shown = [];
  let t = 0, till = 0, changes = 0;
  p.high = phone ? 576 : 1080;
  while (t < secs * 1000) {
    t = Math.max(t + tick, Math.ceil(till / tick - 1e-6) * tick);
    if (!p.due(t + r() * .4)) continue;
    till = Math.max(t, till) + Math.max(script, script + fixed + pixels * p.scale ** 2 * (.9 + .2 * r()) - tick * .9);
    shown.push(t); p.spent(script);
    if (p.step(false)) changes++;
  }
  const last = shown.filter((v) => v > (secs - 15) * 1000), gaps = last.slice(1).map((v, k) => v - last[k]);
  return { p, changes, fps: last.length / 15, even: gaps.filter((g) => Math.abs(g - p.every) < 3).length / gaps.length };
}
const kept = {}, store = { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } };
let q = run({ hz: 120, fixed: 3, pixels: 5 }); assert.ok(Math.abs(q.fps - 60) < 1 && q.p.scale === 1 && !q.changes && q.even > .95, 'a good phone: 60, evenly');
q = run({ hz: 120, fixed: 5, pixels: 16, store }); assert.ok(q.fps > 57 && q.p.scale < 1 && q.changes < 8, 'too many pixels: fewer of them, and it does not go up and down');
q = run({ hz: 120, fixed: 5, pixels: 16, store, secs: 20 }); assert.ok(q.changes === 0, 'it begins where it was the last time');
q = run({ hz: 120, fixed: 18, pixels: 16 }); assert.ok(q.p.slow && Math.abs(q.fps - 40) < 2 && q.even > .9, 'far too much: 40, evenly');
q = run({ hz: 144, fixed: 3, pixels: 7, phone: false }); assert.ok(q.p.scale === 1 && !q.changes, 'a computer that shows more than 40 is left alone');
console.log('OK: the pace settles, and is remembered');
