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
    let start = null, along = null;
    for (let n = 0; n < 900 && !start; n++) for (const b of world.getData(world.zoneAt(world.startBlock[0] + n % 30 - 15, world.startBlock[1] + (n / 30 | 0) - 15)).belts) {
      const P = b.pts, e = P.length - 3;
      if (!b.v || b.walk || b.loop || b.len < 12 || Math.hypot(P[e] - P[0], P[e + 2] - P[2]) < b.len - .01) continue;
      // (nor a hole in a wall ahead, nor the end of the slide)
      const free = new Player(cells, 1).ride, tubes = world.getData(world.zoneAt(...world.startBlock)).slides.map((t) => t.pts), q = {};
      const clear = (at) => [-5, -4, -3, -2, -1, 0, 1, 2, 3, 4, 5].every((d) => { pointAt(b, at + d, q); return at + d > 0 && at + d < b.len && free.room({ chunks: cells }, b, at + d) > BODY && tubes.every((t) => { for (let k = 0; k < t.length; k += 3) if (Math.hypot(t[k] - q.x, t[k + 2] - q.z) < 1.5 && t[k + 1] < 3) return false; return true; }); });
      const at = [.5, .4, .6, .3, .7].map((u) => u * b.len).find(clear); if (at === undefined) continue;
      pointAt(b, at, q); along = [q.tx, q.tz]; start = { x: q.x, y: q.y, z: q.z, yaw: Math.atan2(-q.tx, -q.tz), falling: false }; break;
    }
    assert.ok(start, `seed ${seed}: no belt that is long and straight`);
    const pace = (yaw) => { const p = new Player(cells, 1); p.spawn({ ...start, yaw }); for (let k = 0; k < 40; k++) p.update(DT, { KeyW: true }); const x = p.x, z = p.z; for (let k = 0; k < 20; k++) p.update(DT, { KeyW: true }); return p.ride.under ? 3 * ((p.x - x) * along[0] + (p.z - z) * along[1]) : null; };
    const w = pace(start.yaw), a = pace(start.yaw + Math.PI), v = new Player(cells, 1); v.spawn(start); v.update(DT, {});
    const b = Math.hypot(v.ride.vx, v.ride.vz);
    assert.ok(b > .5 && Math.abs(Math.abs(w) - 2.7 - b) < .35 && Math.abs(Math.abs(a) - 2.7 + b) < .35 && w * a < 0, `seed ${seed}: with it ${w}, against it ${a}, by itself ${b}`);
    const p = new Player(cells, 1); p.spawn({ ...start, yaw: start.yaw + Math.PI / 2 });
    let event = null;
    for (let k = 0; k < 240 && !event; k++) { p.update(DT, { KeyS: true }); event = p.events.find((e) => e.type === 'belt' && !e.on); }
    assert.ok(event && p.vx * along[0] + p.vz * along[1] > .4 * b, `seed ${seed}: they got off as if it had stood still`);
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

// ---- the slide from the playground into the airport is one slide (src/arrival.js): what is about somebody in the one is just as it is in the other, they themselves with
// it, and at the end of it they stand on the belt
{
  const { alike, ROUND } = await import('../src/arrival.js'), { SEG } = await import('../src/arch-play.js'), { frameAt } = await import('../src/slidemesh.js');
  let far = 0;
  for (const seed of SEEDS) {
    const play = new World(5, seed), port = new World(6, seed), from = new Cells(play), to = new Cells(port), start = port.findStart(), p = new Player(from, 1);
    let e = null; for (let r = 0; !e; r++) e = play.exitInfo(r, 0);
    const S = play.getData(play.zoneAt(e.bi, e.bj)).slides.find((s) => s.endless), T = port.getData(port.zoneAt(...port.startBlock)).slides.find((s) => s.arrives);
    assert.ok(S && T, `seed ${seed}: there is no slide`);
    const P = S.pts, d = Math.hypot(P[3] - P[0], P[5] - P[2]); p.spawn({ x: P[0] - .3 * (P[3] - P[0]) / d, y: P[1] - .1, z: P[2] - .3 * (P[5] - P[2]) / d, yaw: Math.atan2(P[0] - P[3], P[2] - P[5]), falling: false });
    let t = 0; for (; t < 40 && !(p.slide.on && t > 26); t += DT) p.update(DT, { KeyW: true });   // (longer than the tube is: they have been moved up it again)
    assert.ok(p.slide.on === S && p.slide.deep(p), `seed ${seed}: they are not in it any more`);
    // (everything as it lies to them: along the way they go, to the right of it, up)
    const seen = (slide, s) => { const k = Math.floor(s / SEG), Q = slide.pts, f = frameAt(Q, k, {}), out = [k % 5, k % 12]; for (let j = k - 14; j <= k + 14; j++) { const x = Q[j * 3] - Q[k * 3], y = Q[j * 3 + 1] - Q[k * 3 + 1], z = Q[j * 3 + 2] - Q[k * 3 + 2]; out.push(x * f.tx + y * f.ty + z * f.tz, x * f.sx + z * f.sz, x * f.ux + y * f.uy + z * f.uz); } return [out, f]; };
    const body = (f) => { const l = p.body.lens, x = l.x - p.x, z = l.z - p.z, h = Math.hypot(f.tx, f.tz); return [(x * f.tx + z * f.tz) / h, x * f.sx + z * f.sz, l.y - p.y, Math.cos(p.yaw - Math.atan2(-f.tx, -f.tz)), Math.sin(p.yaw - Math.atan2(-f.tx, -f.tz)), (p.vx * f.tx + p.vz * f.tz) / h, p.vy]; };
    const [a, f] = seen(S, p.slide.s), A = body(f);
    p.chunks = to; p.slide.hop(p, T, alike(T, p.slide.s));
    const [b, g] = seen(T, p.slide.s), B2 = body(g);
    for (const [x, y] of [[a, b], [A, B2]]) x.forEach((v, i) => { far = Math.max(far, Math.abs(v - y[i])); });
    for (let k = 0, was = p.y; k < 20 / DT && p.slide.on; k++) { p.update(DT, {}); assert.ok(was - p.y < 8 * DT && p.y <= was + 1e-6, `seed ${seed}: jerked in it`); was = p.y; }
    assert.ok(!p.slide.on, `seed ${seed}: it does not end`);
    for (let k = 0; k < 2 / DT; k++) p.update(DT, {});
    assert.ok(p.grounded && p.ride.under && Math.hypot(p.x - start.x, p.z - start.z) < 5, `seed ${seed}: they are not on the belt at its end but at (${p.x.toFixed(1)}, ${p.y.toFixed(2)}, ${p.z.toFixed(1)})`);
  }
  assert.ok(far < .004, `the one slide is not the other: ${far}`);
  assert.equal(ROUND % 60, 0);
  console.log(`OK: from the one slide into the other, nothing moves by more than ${(far * 1000).toFixed(1)} mm`);
}

// ---- the way out of the same level: from its gate somebody walks down the bridge and on into the cabin, through a doorway that is exactly the cells the
// door shuts (boarding.js), past the galley and down the aisle between the seats that are only there for the aircraft (`SOLIDS` in fuselage.js), and with the
// door shut there is no way back
{
  const { Nav } = await import('../src/nav.js');
  const { SOLIDS } = await import('../src/fuselage.js');
  let n = 0;
  for (const seed of SEEDS) {
    const world = new World(6, seed), cells = new Cells(world), nav = new Nav(cells);
    for (let rz = -1; rz <= 1; rz++) for (let rx = -1; rx <= 1; rx++) {
      const e = world.exitInfo(rx, rz);
      if (!e) continue;
      for (const [x0, x1, z0, z1] of SOLIDS) for (let x = x0 + .25; x < x1; x += .5) for (let z = z0 + .25; z < z1; z += .5) { const c = cells.cell(Math.floor((e.aisle + x) / .5), Math.floor((e.front + z) / .5)); c.F[cells.ci] = 1e4; }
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
  const many = LOAD.to - LOAD.from;
  const orders = [];
  for (const seed of [1, 2, 3]) for (const [z0, vz] of [[1, 0], [6, .5], [12, 1.4], [20, -1.6]]) {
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
    assert.ok(half > LOAD.from + .25 * many && half < LOAD.from + .75 * many && b.motion.every(Number.isFinite), `half of it was gone after ${half} s`);
    if (!vz) orders.push(craft.groups.map((g) => g.t0.toFixed(1)).join());
  }
  assert.equal(new Set(orders).size, 3);
  // from the door to the white it is the better part of half a minute, and nothing comes off before it has left the ground
  await import('./lib/three-loader.mjs');
  const { FLIGHT } = await import('../src/boarding.js');
  const white = FLIGHT.white[1] + .6;
  assert.ok(white >= 28 && white <= 30 && LOAD.from > FLIGHT.air && LOAD.to < FLIGHT.white[0] + .1, `white after ${white} s`);
  const { makings } = await import('../src/wreck-making.js');
  let made = 0; for (const v of makings()) if (v) { made++; assert.ok(v.data.every((d) => d.every((x) => Math.abs(x) <= 1) && (v.loop || Math.abs(d.at(-1)) < .01)), v.name); }
  console.log(`OK: the aircraft comes apart, and ${made} sounds of it`);
}
// ---- the announcer: something is said, at a sensible length and level, a very little of it at a time
{
  const { announce, PA_RATE } = await import('../src/pa.js');
  for (let k = 0; k < 3; k++) {
    seed32 = 77 + k;
    const g = announce(); let r, slices = 0;
    do { r = g.next(); slices++; } while (!r.done);
    assert.ok(r.value[0].length === r.value[1].length && r.value[0].some((v, i) => Math.abs(v - r.value[1][i]) > .02), 'it is not all round');
    const x = r.value[0], s = x.length / PA_RATE, peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), end = x.subarray(-400).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
    assert.ok(x.every(Number.isFinite) && s > 8 && s < 24 && peak > .3 && peak < 1.4 && end < .02 && slices > s * 8, `${s.toFixed(1)} s, peak ${peak.toFixed(2)}, ${end.toFixed(3)} at its end, ${slices} slices`);
  }
  console.log('OK: the announcer');
}
