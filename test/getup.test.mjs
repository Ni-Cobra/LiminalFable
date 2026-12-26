// Getting up onto things (src/getup.js), stairs (src/glide.js) and the hop: made-up ledges and flights first, then the real operator pressing Space at whatever
// there is in real rooms of every level. Run with node test/getup.test.mjs [presses per level].
import assert from 'node:assert/strict';
import { World, ORDER, B, CELL } from '../src/worldgen.js';
import { BODY, LEDGE_UP, STEP_UP, NOWATER, floorOf, ceilOf } from '../src/genlib.js';
import { Player } from '../src/player.js';
import { Cells } from './lib/cells.mjs';
import { frand } from '../src/rng.js';

const at = (F, C = 6) => ({ F: [F], C: [C], wat: [NOWATER], fm: [0] });
const player = (cell, z, x = .25) => { const p = new Player({ cell, ci: 0 }, 20); p.spawn({ x, z, y: 0, yaw: 0 }); return p; };
// is the lens in the open air?
const seen = (p, cells) => { const l = p.body.lens, c = cells.cell(Math.floor(l.x/CELL), Math.floor(l.z/CELL), l.y), i = cells.ci; for (let k = 0; c && k <= (c.decks?.length || 0); k++) if (l.y > floorOf(c, i, k) + .04 && l.y < ceilOf(c, i, k) - .03) return true; return !c; };

for (const fps of [20, 60, 144]) for (const boost of [1, 1.2]) {
  for (const h of [.4, .6, .75, .95, 1.1, 1.3, LEDGE_UP]) for (const thin of [false, true]) for (const how of ['stand', 'run', 'finger']) {
    const p = player((x, z) => at(thin ? (z === -1 ? h : 0) : z < 0 ? h : 0), how === 'run' ? 4 : .75), tag = `${h} m, ${thin ? 'thin' : 'wide'}, ${how}, ${fps} fps, fear ${boost}`;
    p.boost = boost;
    let took = 0, up = false, cased = false, jumps = 0, top = 0, last = p.eyeY(), fast = 0;
    for (let i = 0; i < 6*fps && !(up && !p.getup.on); i++) {
      // (the key stays down from the press on: it is one press)
      p.update(1/fps, how === 'finger' ? { KeyW: true, ShiftLeft: true, climb: true } : how === 'run' ? { KeyW: true, ShiftLeft: true, Space: p.z < 1.3 } : { Space: i > .3*fps });
      if (p.getup.on) { up = true; took += 1/fps; cased ||= !!p.getup.case; top = Math.max(top, p.y); }
      jumps += p.events.filter((e) => e.type === 'jump').length;
      assert.ok(seen(p, p.chunks), 'the lens is in it: ' + tag);
      fast = Math.max(fast, Math.abs(p.eyeY() - last)*fps); last = p.eyeY();
    }
    if (h <= STEP_UP && how === 'finger') { assert.ok(!up, 'a step is walked up'); continue; }
    assert.ok(up && !p.getup.on && p.grounded && !jumps, 'up: ' + tag);
    assert.ok(Math.abs(p.y - (thin && h > STEP_UP ? 0 : h)) < .01 && p.z < 0 && top > h - .06, `there: ${tag} (${p.y}, ${p.z})`);
    assert.equal(cased, h > 1.1, 'both hands only for the high ones: ' + tag);
    const most = (h <= .75 ? .8 : h <= 1.1 ? 1.35 : 2.2) + (thin ? .9 : 0);
    assert.ok(took < most*(boost > 1 ? .8 : 1), `${took.toFixed(2)} s: ${tag}`);
    assert.ok(fast < 7, `the picture went ${fast.toFixed(1)} m/s: ${tag}`);
    // and on, with the key held: no jump, and they walk at once
    const z = p.z;
    for (let i = 0; i < .5*fps; i++) { p.update(1/fps, { KeyW: true, Space: how !== 'finger' }); assert.ok(!p.jump.loading && !p.jump.airborne, 'one press, one thing: ' + tag); }
    assert.ok(p.z < z - .6, 'the legs are theirs again: ' + tag);
  }
  // nothing that is too high, too low a room, or a gap first; there Space is the hop it always was
  for (const [cell, z] of [[(x, q) => at(q < 0 ? LEDGE_UP + .1 : 0), .5], [(x, q) => at(q < 0 ? 1 : 0, 2.6), .5], [(x, q) => at(q < 0 ? 1 : 0, q < 0 ? 6 : 2.2), .5], [(x, q) => at(q < 0 ? 1 : q < 1 ? -3 : 0), .8]]) {
    const p = player(cell, z);
    let peak = 0, air = 0, load = 0, got = false;
    for (let i = 0; i < fps; i++) { p.update(1/fps, { Space: i > .2*fps }); got ||= p.getup.on; peak = Math.max(peak, p.y); if (p.jump.airborne) air += 1/fps; if (p.jump.loading) load += 1/fps; }
    assert.ok(!got && p.y === 0 && Math.abs(peak - .25) < .03 && air < .52 && load < .19, `a hop (${peak}, ${air}, ${load})`);
  }
}
// Up and down a flight the lens goes along the slope of it: as smooth as on the flat, never faster than the slope takes it but by a little, level where the floor is
for (const fps of [20, 60, 144]) for (const run of [false, true]) for (const down of [false, true]) {
  const N = 14, cell = (x, z) => at(.2*Math.max(0, Math.min(N, down ? N + z + 8 : -z - 8))), p = new Player({ cell, ci: 0 }, 20), y = [], v = run ? 5 : 2.7;
  p.spawn({ x: .25, z: 1, y: down ? .2*N : 0, yaw: 0 });
  for (let t = 0; t < (run ? 3.2 : 5.4); t += 1/fps) { p.update(1/fps, { KeyW: true, ShiftLeft: run }); y.push(p.eyeY()); if (p.events.some((e) => e.stumble)) break; }
  const s = y.slice(1).map((a, i) => (a - y[i])*fps), a = s.slice(1).map((b, i) => (b - s[i])*fps), rms = Math.sqrt(a.reduce((q, b) => q + b*b, 0)/a.length), top = Math.max(...s.map(Math.abs));
  assert.ok(top < .4*v*1.25 && rms < (run ? 7.5 : 4), `${run ? 'run' : 'walk'} ${down ? 'down' : 'up'} at ${fps} fps: ${top.toFixed(2)} m/s, ${rms.toFixed(1)} m/s2`);
}

// Real rooms: from anywhere there is to stand near the start, at whatever is there
const want = +(process.argv[2] ?? 60), did = {};
let ups = 0;
for (const level of ORDER) for (const seed of [1234]) {
  const world = new World(level, seed), cells = new Cells(world), s = world.findStart(), rand = (() => { let q = 12345 + level; return () => (q = (q*16807) % 2147483647)/2147483647; })();
  cells.follow(s.y);
  let n = 0;
  for (let t = 0; t < 40000 && n < want; t++) {
    const x = s.x + (rand() - .5)*220, z = s.z + (rand() - .5)*220, gx = Math.floor(x/CELL), gz = Math.floor(z/CELL), c = cells.cell(gx, gz, s.y), i = cells.ci;
    if (!c || c.F[i] > 5000 || c.C[i] - c.F[i] < 2 || c.wat[i] - c.F[i] > 1 || (c.bal && c.bal[i] > c.F[i]) || Math.abs(c.F[i] - s.y) > 12) continue;
    // (something beside them worth a try, or it is not looked at)
    const y = c.F[i], side = Math.floor(rand()*4), [dx, dz] = [[-1, 0], [1, 0], [0, -1], [0, 1]][side];
    let f = null;
    for (let k = 1; k < 3 && f === null; k++) { const e = cells.cell(gx + dx*k, gz + dz*k, y + .9), j = cells.ci; if (e && e.F[j] < 5000 && e.F[j] > y + STEP_UP && e.F[j] < y + LEDGE_UP) f = e.F[j]; }
    if (f === null) continue;
    const p = new Player(cells, 20 + t);
    p.spawn({ x: (gx + .5)*CELL, z: (gz + .5)*CELL, y, yaw: Math.atan2(-dx, -dz) + (rand() - .5)*.8 });
    p.boost = rand() < .3 ? 1.2 : 1;
    let up = 0, was = false;
    for (let i = 0; i < 5*60; i++) {
      p.update(1/60, { KeyW: i % 90 < 45, Space: i % 90 > 20 });
      if (p.getup.on && !was) { up++; did[p.getup.kind] = (did[p.getup.kind] || 0) + 1; }
      was = p.getup.on;
      assert.ok(p.getup.t < 5 || !p.getup.on, 'it ends');
      assert.ok(Number.isFinite(p.x + p.y + p.z + p.eyeY()));
      if (up && !p.climber.on && !p.under) assert.ok(seen(p, cells), `level ${level}: the lens is in something at ${p.body.lens.x.toFixed(2)}, ${p.body.lens.y.toFixed(2)}, ${p.body.lens.z.toFixed(2)} (${p.getup.on ? p.getup.kind : 'after'})`);
    }
    n++; ups += up;
  }
}
assert.ok(ups > want && did.step && did.knee && did.haul, JSON.stringify(did));
console.log(`OK: ledges from a stand, at a run and with a finger, the hop, flights of stairs, and ${ups} times up onto things in real rooms ${JSON.stringify(did)}`);

// ---- No step of the clock takes them further than they walk, whatever they walk into: a sill with glass over it, a step with a lintel beside or over it
// (up there they would have their head in it, and be thrown out sideways), an edge, a door frame.
// What it moved them more than that (m), over `secs`; up: how high it got them
const PACES = { walking: [2.7, { KeyW: true }], running: [5, { KeyW: true, ShiftLeft: true }], 'by touch': [5, { KeyW: true, ShiftLeft: true, climb: true }] };
function strayed(p, fps, [pace, keys], secs) {
  let most = 0, belt = 0;   // (what a belt has given them they keep when they step off it)
  const advance = p.advance, held = () => p.getup.on || p.climb || p.climber.on || p.ride.on || p.slide.on;
  p.advance = (dt, ...rest) => {
    const { x, y, z } = p, was = held();
    advance.call(p, dt, ...rest);
    belt = Math.max(belt, Math.hypot(p.ride.vx, p.ride.vz));
    if (was || held()) return;
    most = Math.max(most, Math.hypot(p.x - x, p.z - z) - (pace*1.02 + belt)*dt, p.y - y - STEP_UP - .02);
  };
  for (let i = 0; i < secs*fps; i++) p.update(1/fps, keys);
  return most;
}
const SLACK = .003;
for (const fps of [20, 30, 60, 144]) for (const [how, pace] of Object.entries(PACES)) {
  // a step half a metre up under too low a ceiling, or with a door as low beside it, is a wall (with a finger they get up onto it, bent over: getup.js); a cell further on it is a step
  for (const [what, cell, on] of [
    ['too low over it', (x, z) => z < 0 ? at(.5, 2.2) : at(0), false], ['a lintel over the edge', (x, z) => z === 0 ? at(0, 2.2) : at(z < 0 ? .5 : 0), false], ['a lintel a cell before it', (x, z) => z === 1 ? at(0, 2.2) : at(z < 0 ? .5 : 0), true],
    ['glass behind it', (x, z) => z < -1 ? at(1e4) : at(z < 0 ? .5 : 0), null], ['room enough', (x, z) => z < 0 ? at(.5, 2.3) : at(0), true]]) for (const a of [0, .6, -1.1]) {
    const p = player(cell, 1.7), tag = `${what}, ${how}, ${fps} fps, ${a}`;
    p.yaw = a;
    const most = strayed(p, fps, pace, 2.5);
    assert.ok(most < SLACK, `thrown ${most.toFixed(3)} m: ${tag}`);
    if (on !== null && (on || how !== 'by touch')) assert.equal(p.y === .5 && p.z < -.3, on, `${p.y}, ${p.z}: ${tag}`);
  }
}
let ran = 0;
for (const level of [0, 2, 6]) {
  // every kind of place with a floor a little higher beside it, by the floors and the low ceilings round it
  const world = new World(level, 1234), cells = new Cells(world), [sx, sz] = world.startBlock, kinds = new Map();
  const look = (gx, gz) => { const c = cells.cell(gx, gz), i = cells.ci; return [c.F[i], c.C[i], c.wat[i] > c.F[i] || !!c.soft?.[i]]; };
  for (let gz = (sz - 2)*B; gz < (sz + 3)*B; gz++) for (let gx = (sx - 2)*B; gx < (sx + 3)*B; gx++) {
    const [f, c, no] = look(gx, gz);
    if (f > 5000 || no || c - f < BODY || ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([x, z]) => { const h = look(gx + x, gz + z)[0] - f; return h > .02 && h < STEP_UP + .02; })) continue;
    let key = '';
    for (let q = 0; q < 9; q++) { const [g, h] = look(gx + q % 3 - 1, gz + Math.floor(q/3) - 1); key += `${g > 5000 ? 'wall' : Math.max(-6, Math.min(6, Math.round((g - f)*10)))}${h - f < BODY + STEP_UP ? 'low' : ''} `; }
    kinds.has(key) ? kinds.get(key).push([gx, gz, f]) : kinds.set(key, [[gx, gz, f]]);
  }
  const all = [...kinds.values()];
  for (let n = 0, m = 0; m < 220; n++) {
    const r = (k) => frand(77, level, n, k), [gx, gz, f] = all[n % all.length][Math.floor(r(0)*all[n % all.length].length)], a = r(1)*2*Math.PI, d = .3 + 2*r(2);
    const x = (gx + r(3))*CELL + Math.sin(a)*d, z = (gz + r(4))*CELL + Math.cos(a)*d, y = look(Math.floor(x/CELL), Math.floor(z/CELL))[0];
    if (Math.abs(y - f) > .6) continue;
    const p = new Player(cells, 1), fps = [20, 30, 60, 144][m % 4], how = Object.keys(PACES)[m % 3];
    p.spawn({ x, y, z, yaw: a });
    p.slide.fend(p);
    if (p.x !== x || p.z !== z || !p.getup.under(p, x, z, y, .02, BODY)) continue;   // (not a place to stand)
    m++; ran++;
    const most = strayed(p, fps, PACES[how], 1);
    assert.ok(most < SLACK, `level ${level}: thrown ${most.toFixed(3)} m, ${how} at ${fps} fps from ${x.toFixed(2)}, ${z.toFixed(2)} heading ${a.toFixed(2)}`);
  }
}
console.log(`OK: no step further than they walk, at made-up sills and in ${ran} places in real rooms`);
