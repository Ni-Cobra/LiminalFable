// What gives when somebody walks into it (src/loose.js), with the real blocks and the real operator: they walk and run into some of every
// kind there is. Nothing may stop, lift or throw them, get into a wall, keep on for ever, or be left out of its batch.
//   node --import ./test/lib/three-loader.mjs test/loose.test.mjs [seed] [of each kind] [levels]
import assert from 'node:assert/strict';
import { Scene } from 'three';
import { World, B, CELL } from '../src/worldgen.js';
import { buildChunk } from '../src/chunkgen.js';
import { INSTANCE_FLOATS as N } from '../src/details.js';
import { PROP_FLOATS } from '../src/crafted.js';
import { instanceFactory } from '../src/instances.js';
import { Loose, MOST } from '../src/loose.js';
import { makeWorldMaterial } from '../src/materials.js';
import { Player } from '../src/player.js';
import { GIVES, GIVING, SWAY } from '../src/props.js';

const seed = +(process.argv[2] || 1234), EACH = +(process.argv[3] || 3), levels = (process.argv[4] || '0,1,2,5,3,6').split(',').map(Number), DT = 1 / 30;
const instances = instanceFactory(makeWorldMaterial().uniforms), tried = {}, moved = {};
let seed32 = seed;
Math.random = () => { seed32 = (seed32 * 1664525 + 1013904223) >>> 0; return seed32 / 4294967296; };
let most = 0, ms = 0, frames = 0, worst = 0;
for (const level of levels) {
  const world = new World(level, seed), cells = {
    world, rock: null, run: level, map: new Map(), ci: 0, instances,
    cell(gx, gz) { const bi = Math.floor(gx / B), bj = Math.floor(gz / B); this.ci = gx - bi * B + (gz - bj * B) * B; return this.block(bi, bj); },
    block(bi, bj) {
      const key = bi + ',' + bj; let c = this.map.get(key);
      if (!c) {
        c = buildChunk(world, bi, bj); c.bal = c.bal || null; this.map.set(key, c);
        c.batches = [c.boxes, c.rods, null, null, null, c.balls].map((array) => array && { array, count: array.length / N, ranges: 0, addUpdateRange() { this.ranges++; }, needsUpdate: false });
      }
      return c;
    },
  };
  const loose = new Loose(new Scene(), cells), found = {}, [sx, sz] = world.startBlock;
  for (let n = 0; n < 160; n++) {
    const c = cells.block(sx + (n * 7) % 13 - 6, sz + (n * 5) % 11 - 5);
    for (const t of c.loose || loose.things(c)) { const name = GIVING[GIVES[GIVING.find((k) => GIVES[k] === t.g)] ? GIVING.findIndex((k) => GIVES[k] === t.g) : 0]; (found[name] ||= []).push(t); }
  }
  for (const [name, list] of Object.entries(found)) for (const t of [...new Set(list)].filter((_, i, all) => !(i % Math.max(1, Math.floor(all.length / EACH)))).slice(0, EACH)) for (const run of [false, true]) {   // (of each kind, some from all over: not all out of the same room)
    // somewhere two or three metres off with nothing in between
    const cx = t.cells ? (t.cells[0] + t.cells[2] / 2) * CELL : t.x, cz = t.cells ? (t.cells[1] + t.cells[3] / 2) * CELL : t.z;
    let from = null; const ground = t.g.on ? t.y - t.h : t.y;   // (what stands on a desk is met at the desk)
    for (let k = 0; k < 24 && !from; k++) {
      const a = k * 2.4, s = Math.sin(a), q = Math.cos(a), clear = [...Array(9).keys()].every((d) => [-.35, 0, .35].every((o) => { const x = cx + s * (1 + d * .25) + q * o, z = cz + q * (1 + d * .25) - s * o, i = cells.cell(Math.floor(x / CELL), Math.floor(z / CELL)), f = i.F[cells.ci]; return d < 3 && t.cells && f > ground && f < ground + 2 || Math.abs(f - ground) < .02; }));
      if (clear) from = { x: cx + s * 3, y: ground, z: cz + q * 3, yaw: Math.atan2(s, q), falling: false };
    }
    if (!from) continue;
    const p = new Player(cells, 1), keys = { KeyW: true, ShiftLeft: run }, x0 = t.x, z0 = t.z, what = `level ${level}: ${name} at ${t.x.toFixed(1)}, ${t.z.toFixed(1)}${run ? ', running' : ''}`;
    p.spawn(from); loose.look = 0;
    let far = 0;
    for (let k = 0; k < 2.4 / DT; k++) {
      const y = p.y, px = p.x, pz = p.z;
      p.update(DT, keys);
      const began = performance.now(); loose.update(DT, p, null); const took = performance.now() - began; ms += took; frames++; worst = Math.max(worst, took);
      most = Math.max(most, loose.awake.length);
      far = Math.max(far, (p.x - from.x) * -Math.sin(from.yaw) + (p.z - from.z) * -Math.cos(from.yaw));
      assert.ok(!k || p.y - y < .51 && Math.hypot(p.x - px, p.z - pz) < 7 * DT, what + `: lifted or thrown ${(p.y - y).toFixed(2)}, ${Math.hypot(p.x - px, p.z - pz).toFixed(2)}`);
      for (const o of loose.awake) { assert.ok([o.x, o.y, o.z, o.a, o.turn].every(Number.isFinite), what); const c = cells.cell(Math.floor(o.x / CELL), Math.floor(o.z / CELL)); assert.ok(c.F[cells.ci] < o.y + .08 || o.g.way === SWAY, what + ': went into something'); }
    }
    (tried[name] ||= [0, 0])[0]++; 
    // (what stops them, if anything does, is the building; and whoever has got up onto a desk or a chair by themselves, getup.js, is not being held)
    const s = -Math.sin(from.yaw), q = -Math.cos(from.yaw), held = far < 3.6 && p.speed < .3 && p.y < from.y + .5 && ![-.25, 0, .25].some((o) => { const c = cells.cell(Math.floor((p.x + s * .4 + q * o) / CELL), Math.floor((p.z + q * .4 - s * o) / CELL)); return c.F[cells.ci] > p.y + .5; });
    assert.ok(!held || GIVES[name].way === SWAY || GIVES[name].on, what + ': held them'); if (far >= 3.6) tried[name][1]++;
    moved[name] = Math.max(moved[name] || 0, Math.hypot(t.x - x0, t.z - z0));
    p.spawn({ ...from, x: from.x, z: from.z });
    for (let k = 0; k < 20 / DT && loose.awake.length; k++) loose.update(DT, { ...p, body: p.body, slide: p.slide, ride: p.ride, climber: p.climber, x: 1e6, vx: 0, vz: 0 }, null);
    assert.equal(loose.awake.length, 0, what + ': never comes to rest');
    // it is back in its batch, whole, where it is now
    for (let k = t.at; k < t.at + t.n; k++) { const s = t.c.giving[k * 2]; if (s === 3) { const D = t.c.props, i = t.c.giving[k * 2 + 1] * PROP_FLOATS; assert.ok(D[i + 7] > 0 && Math.hypot(D[i] - t.x, D[i + 2] - t.z) < 2 && D[i + 1] > t.y - .3 && Math.abs(Math.hypot(D[i + 3], D[i + 4], D[i + 5], D[i + 6]) - 1) < 1e-3, what + ': it is not where it went'); continue; }
      const D = t.c.batches[s === 2 ? 5 : s].array, i = t.c.giving[k * 2 + 1] * N; assert.ok(D[i + 3] > 0 && Math.hypot(D[i] - t.x, D[i + 2] - t.z) < 4 && D[i + 1] > t.y - .3, what + ': a piece of it is missing'); }
  }
}
for (const k of ['chair', 'basket', 'rack', 'cone', 'case']) if (levels.length > 3) assert.ok(moved[k] > .1, `${k} never moved`);
assert.ok(most <= MOST);
console.log(`OK: walked and ran into ${Object.entries(tried).map(([k, [n, g]]) => `${k} ${g}/${n} (${moved[k].toFixed(1)} m)`).join(', ')}; at most ${most} awake; ${(ms / frames).toFixed(3)} ms a frame, worst ${worst.toFixed(2)}`);
