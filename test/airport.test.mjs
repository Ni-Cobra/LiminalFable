// The airport (level 6). The body on its belts (ride.js), in the real level: left alone it is carried, through walls and round bends; it can walk
// with one and against one; it keeps its momentum getting on and off; nothing it may do puts it, or the lens, inside anything; and
// wherever a belt takes it, it can get off. (That no way through depends on going against one, and that nothing stops one up, is in gen.test.mjs.)
//   node test/airport.test.mjs [seeds] [minutes of random keys on each]
import assert from 'node:assert/strict';
import { World, CELL } from '../src/worldgen.js';
import { BODY } from '../src/genlib.js';
import { Player } from '../src/player.js';
import { lineOf, onBelt, pointAt } from '../src/belts.js';
import { Cells } from './lib/cells.mjs';

const SEEDS = (process.argv[2] || '1234,7,99').split(',').map(Number), MINUTES = +(process.argv[3] || 1.5), DT = 1 / 60;
let seed32 = 1;
Math.random = () => { seed32 = (Math.imul(seed32, 1664525) + 1013904223) >>> 0; return seed32 / 4294967296; };

// ---- the line of one: evenly divided, round corners, the way it turns, and round again
{
  const b = { ...lineOf([[0, .4, 0], [10, .4, 0], [10, 2.4, 10]], 1.5), half: .75 }, o = {};
  for (let k = 3; k < b.pts.length; k += 3) assert.ok(Math.abs(Math.hypot(b.pts[k] - b.pts[k - 3], b.pts[k + 2] - b.pts[k - 1]) - b.d) < .01);
  assert.ok(Math.abs(b.len - (17 + Math.PI * .75)) < .05);
  assert.ok(onBelt(b, 5, .7, .4, .3, o) && Math.abs(o.s - 5) < .01 && Math.abs(o.side - .7) < 1e-6 && o.tx > .999);
  assert.equal(onBelt(b, 5, .8, .4, .3, o), null); assert.equal(onBelt(b, 5, 0, 1.4, .3, o), null); assert.equal(onBelt(b, -.1, 0, .4, .3, o), null);
  // (from +x to +z is to the right: yaw goes down, by a quarter turn in all)
  let turn = 0; for (let s = b.d / 2; s < b.len; s += b.d) turn += pointAt(b, s, o).bend * b.d;
  assert.ok(Math.abs(turn + Math.PI / 2) < .02, `it turns by ${turn}`);
  const c = { ...lineOf([[0, 0, 0], [6, 0, 0], [6, 0, 6], [0, 0, 6]], 1.5, true), half: .75, loop: true };
  const p = pointAt(c, c.len + 1, {}), q = pointAt(c, 1, {}); assert.ok(Math.hypot(p.x - q.x, p.z - q.z) < 1e-6);
}

const stats = { holes: 0, far: 0, loops: 0, on: 0, down: 0 };
const inside = (cells, p, tag) => {
  const c = cells.cell(Math.floor(p.x / CELL), Math.floor(p.z / CELL)), i = cells.ci, spaces = [c, ...(c.decks || [])];
  assert.ok(spaces.some((s) => s.F[i] <= p.y + .55 && s.C[i] >= p.y + (p.ride.on ? .9 : BODY) - .02), `${tag}: inside something at (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})${p.ride.on ? ', lying' : ''}`);
  const l = p.body.lens, d = cells.cell(Math.floor(l.x / CELL), Math.floor(l.z / CELL)), j = cells.ci;
  assert.ok([d, ...(d.decks || [])].some((s) => s.F[j] <= l.y && s.C[j] >= l.y), `${tag}: the lens is inside something at (${l.x.toFixed(2)}, ${l.y.toFixed(2)}, ${l.z.toFixed(2)}), floor ${d.F[j].toFixed(2)}, the body at (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`);
};

for (const seed of SEEDS) {
  const world = new World(6, seed), cells = new Cells(world), start = world.findStart();
  // ---- left alone, from the start
  {
    const p = new Player(cells, 1); p.spawn(start);
    let px = p.x, pz = p.z, turn = 0, still = 0, holes = 0, moved = 0, stuck = 0;
    for (let t = 0; t < 150; t += DT) {
      const yaw = p.yaw;
      p.update(DT, {});
      inside(cells, p, `seed ${seed}, left alone`);
      const d = Math.hypot(p.x - px, p.z - pz); px = p.x; pz = p.z; moved += d;
      assert.ok(d < 2.6 * DT + .01 || p.ride.on, `seed ${seed}: jerked ${d.toFixed(3)} m`);
      assert.ok(Math.abs(p.yaw - yaw) < .05); turn += Math.abs(p.yaw - yaw);
      if (p.events.some((e) => e.type === 'lieDown')) holes++;
      if (p.ride.on) stats.down += DT;
      if (p.ride.under?.loop) stats.loops++;
      still += p.events.filter((e) => e.type === 'step').length;
      stuck = d < .1 * DT && p.ride.under?.v ? stuck + DT : 0;
      assert.ok(stuck < 8, `seed ${seed}: held up against something on a belt at (${p.x.toFixed(1)}, ${p.y.toFixed(2)}, ${p.z.toFixed(1)})`);
    }
    assert.ok(holes >= 1 && moved > 50, `seed ${seed}: carried ${moved.toFixed(0)} m through ${holes} walls`);
    stats.holes += holes; stats.far += moved;
  }
  // ---- with it and against it, and the push on getting off
  {
    // (somewhere long and straight)
    let start = null;
    for (let n = 0; n < 900 && !start; n++) for (const b of world.getData(world.zoneAt(world.startBlock[0] + n % 30 - 15, world.startBlock[1] + (n / 30 | 0) - 15)).belts) {
      const P = b.pts, e = P.length - 3;
      if (!b.v || b.walk || b.loop || b.len < 12 || Math.hypot(P[e] - P[0], P[e + 2] - P[2]) < b.len - .01) continue;
      const q = pointAt(b, b.len / 2, {}); start = { x: q.x, y: q.y, z: q.z, yaw: Math.atan2(-q.tx, -q.tz), falling: false }; break;
    }
    assert.ok(start, `seed ${seed}: no belt that is long and straight`);
    const pace = (yaw) => { const p = new Player(cells, 1); p.spawn({ ...start, yaw }); for (let k = 0; k < 40; k++) p.update(DT, { KeyW: true }); const x = p.x; for (let k = 0; k < 20; k++) p.update(DT, { KeyW: true }); return p.ride.under ? 3 * (p.x - x) : null; };
    const w = pace(start.yaw), a = pace(start.yaw + Math.PI), v = new Player(cells, 1); v.spawn(start); v.update(DT, {});
    const b = Math.abs(v.ride.vx);
    assert.ok(b > .5 && Math.abs(Math.abs(w) - 2.7 - b) < .35 && Math.abs(Math.abs(a) - 2.7 + b) < .35 && w * a < 0, `seed ${seed}: with it ${w}, against it ${a}, by itself ${b}`);
    const p = new Player(cells, 1); p.spawn({ ...start, yaw: 0 });
    let event = null;
    for (let k = 0; k < 240 && !event; k++) { p.update(DT, { KeyS: true }); event = p.events.find((e) => e.type === 'belt' && !e.on); }
    assert.ok(event && Math.sign(p.vx) === Math.sign(v.ride.vx) && Math.abs(p.vx) > .4 * b, `seed ${seed}: they got off as if it had stood still`);
  }
  // ---- anything at all, on foot and off it, near the belts
  {
    const p = new Player(cells, 1), keys = {}, places = [];
    seed32 = seed;
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) for (const b of world.getData(world.zoneAt(world.startBlock[0] + i, world.startBlock[1] + j)).belts) places.push(b);
    for (let t = 0, next = 0, move = 0; t < MINUTES * 60; t += DT) {
      if (t >= next) { next = t + 14; const b = places[Math.floor(Math.random() * places.length)], q = pointAt(b, Math.random() * b.len, {}), room = p.ride.room({ chunks: cells }, b, q.s); if (room < BODY) { next = t; continue; } p.spawn({ x: q.x, y: q.y, z: q.z, yaw: Math.random() * 7, falling: false }); }
      if ((move -= DT) <= 0) { move = .2 + Math.random() * 2.4; for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'Space']) keys[k] = Math.random() < (k === 'KeyW' ? .6 : .22); p.body.mouse((Math.random() - .5) * 900, (Math.random() - .5) * 200); }
      p.update(DT, keys);
      inside(cells, p, `seed ${seed}, random keys at ${t.toFixed(1)} s`);
      stats.on += p.ride.under || p.ride.on ? DT : 0;
    }
  }
}
console.log(`OK: left alone, carried ${stats.far.toFixed(0)} m through ${stats.holes} walls (${stats.down.toFixed(0)} s of it lying down) and ${(stats.loops * DT).toFixed(0)} s round a carousel; ${stats.on.toFixed(0)} s on belts at random`);
assert.ok(stats.loops && stats.on > 15);

// ---- the way out of the same level: from its gate somebody walks down the bridge and on into the cabin, through a doorway that is exactly the cells the
// door shuts (boarding.js), and with it shut there is no way back
{
  const { Nav } = await import('../src/nav.js');
  let n = 0;
  for (const seed of SEEDS) {
    const world = new World(6, seed), cells = new Cells(world), nav = new Nav(cells);
    for (let rz = -1; rz <= 1; rz++) for (let rx = -1; rx <= 1; rx++) {
      const e = world.exitInfo(rx, rz);
      if (!e) continue;
      const way = () => { nav.recentre(e.x, (e.z + e.aboard) / 2); nav.begin(e.x, 0, e.z, e.aisle, 0, e.aboard + 2); while (nav.step(5000) === 'busy'); return nav.state === 'done'; };
      assert.ok(way(), `seed ${seed}: no way from the gate of ${e.bi},${e.bj} to the cabin`);
      assert.ok(nav.path.every((q) => q.z < e.aboard + 3) && nav.path.length > 50);
      for (const [gx, gz] of e.cells) { const c = cells.cell(gx, gz); assert.ok(c.F[cells.ci] === 0, `seed ${seed}: the door is not in its doorway`); c.F[cells.ci] = 1e4; }
      assert.ok(!way(), `seed ${seed}: there is a way round the door`);
      n++;
    }
  }
  assert.ok(n > 3);
  console.log(`OK: ${n} aircraft can be boarded, and not left`);
}
// ---- and then it comes apart (fuselage.js): not before its time, all of it by the end, differently each time, and never the floor under whoever is there
{
  const { build, Breakup, HELD, LENGTH, LOAD } = await import('../src/fuselage.js');
  const orders = [];
  for (const seed of [1, 2, 3]) for (const [z0, vz] of [[1, 0], [6, .5], [16, 1.4], [30, -1.6]]) {
    const craft = build(seed), b = new Breakup(craft), p = { x: 0, z: z0, look: 1 };
    let half = 0;
    for (let t = 0; t < LOAD.to + 1; t += DT) {
      p.z = Math.max(.5, Math.min(LENGTH - .5, p.z + vz * DT));
      const holds = craft.groups.filter((g) => g.kind === 'aisle' && Math.abs(g.z - p.z) < HELD - .1).map((g) => g.gone);
      b.update(t, DT, p);
      assert.ok(t > LOAD.from || !craft.groups.some((g) => g.gone), 'something came off too soon');
      assert.ok(craft.groups.filter((g) => g.kind === 'aisle' && Math.abs(g.z - p.z) < HELD - .1).every((g, k) => !g.gone || holds[k] !== false), 'the floor went from under them');
      if (!half && b.left < .5) half = t;
      // (they cannot get to where there is none)
      for (const g of craft.groups) if (g.kind === 'aisle' && g.gone && Math.abs(g.z - p.z) < 1) p.z += Math.sign(p.z - g.z) * 1.6 * DT * Math.abs(vz);
    }
    const left = craft.groups.filter((g) => !g.gone);
    assert.ok(left.every((g) => g.kind === 'aisle' || g.kind === 'floor') && left.some((g) => g.kind === 'aisle' && Math.abs(g.z - p.z) < .7), 'what is left is the floor they stand on: ' + left.map((g) => g.kind));
    assert.ok(half > 11 && half < 16 && b.motion.every(Number.isFinite), `half of it was gone after ${half} s`);
    if (!vz) orders.push(craft.groups.map((g) => g.t0.toFixed(1)).join());
  }
  assert.equal(new Set(orders).size, 3);
  const { makings } = await import('../src/wreck-sound.js');
  let made = 0; for (const v of makings()) if (v) { made++; assert.ok(v.data.every((x) => Math.abs(x) <= 1), v.name); }
  console.log(`OK: the aircraft comes apart, and ${made} sounds of it`);
}
// ---- the announcer: something is said, at a sensible length and level, a very little of it at a time
{
  const { announce, PA_RATE } = await import('../src/pa.js');
  for (let k = 0; k < 3; k++) {
    seed32 = 77 + k;
    const g = announce(); let r, slices = 0;
    do { r = g.next(); slices++; } while (!r.done);
    const x = r.value, s = x.length / PA_RATE, peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), end = x.subarray(-400).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    assert.ok(x.every(Number.isFinite) && s > 5 && s < 20 && peak > .3 && peak < 1.4 && end < .02 && slices > s * 8, `${s.toFixed(1)} s, peak ${peak.toFixed(2)}, ${end.toFixed(3)} at its end, ${slices} slices`);
  }
  console.log('OK: the announcer');
}
