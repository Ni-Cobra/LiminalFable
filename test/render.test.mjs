// Exercise the worker payload without a canvas. In particular, a prop crossing a
// block boundary must leave a continuous floor but keep its full collision hull.
import { SOLID } from '../src/genlib.js';
import { under } from '../src/escalator.js';
import assert from 'node:assert/strict';
import { World, LEVELS, B, CELL } from '../src/worldgen.js';
import { RockMesher, partOf } from '../src/rockmesh.js';
import { buildChunk } from '../src/chunkgen.js';
import { INSTANCE_FLOATS, PARTS } from '../src/details.js';
import { loose, rotation, compose } from '../src/props.js';
import { makeRng } from '../src/rng.js';
import { WHOLE, boundsOf } from '../src/crafted.js';
import { ROOMS } from '../src/mall-rooms.js';
import { BELT, TREAD, STEEL } from '../src/beltmesh.js';
import { PLASTIC } from '../src/arch-play.js';
import { frameAt } from '../src/slidemesh.js';
import { coplanar } from './lib/coplanar.mjs';
import './lib/three-loader.mjs';
const { paintLayer, scales, NL, S } = await import('../src/textures.js');

// The studio bevels its own solids. Test the actual instanced die too. Every
// chamfer must face out, and each directed edge needs an opposite neighbour.
const { instanceFactory } = await import('../src/instances.js');
const { sculpt, triangles, KINDS } = await import('../src/holds.js');
const { Vector3, Sphere, Quaternion, Euler, PerspectiveCamera } = await import('three');
const mesh = instanceFactory({})(new Float32Array(INSTANCE_FLOATS), 0, new Sphere(), [1, 1, 1]);
const { attributes, index } = mesh.geometry, [[, whole], [from, far]] = mesh.geometry.userData.ranges;
const corner = i => new Vector3().fromBufferAttribute(attributes.position, i).multiplyScalar(.9)
  .addScaledVector(new Vector3().fromBufferAttribute(attributes.normal, i), .05);
const edges = new Set();
for (let i = 0; i < whole; i += 3) {
  const [a, b, c] = index.array.subarray(i, i + 3);
  const normal = corner(b).sub(corner(a)).cross(corner(c).sub(corner(a)));
  assert.ok(normal.dot(corner(a)) > 0, 'inward or empty bevel ' + [a, b, c]);
  for (const [u, v] of [[a, b], [b, c], [c, a]]) {
    assert.ok(!edges.has(u + '/' + v));
    edges.add(u + '/' + v);
  }
}
assert.equal(edges.size, 44 * 3);
for (const edge of edges) assert.ok(edges.has(edge.split('/').reverse().join('/')), 'open edge ' + edge);
// (and from further off three whole sides of the plain box, the ones facing +x, +y and +z: the shader turns them to the lens)
assert.equal(far, 18); assert.equal(from + far, index.count);
for (let i = from; i < from + far; i++) { const p = new Vector3().fromBufferAttribute(attributes.position, index.array[i]), n = new Vector3().fromBufferAttribute(attributes.normal, index.array[i]); assert.equal(p.dot(n), .5); }

// The climbing holds (holds.js): seven shapes, near and far, each one surface facing out of the
// wall with no gap in it but the rim, which is behind the wall's face.
{
  const { pos, norm } = sculpt();
  assert.equal(pos.length, KINDS);
  for (const skip of [1, 2]) for (let kind = 0; kind < KINDS; kind++) {
    const id = 'hold ' + kind + ' skip ' + skip, seen = new Set(), P = pos[kind];
    let area = 0, out = 0;
    for (const [a, b, c] of triangles(skip)) {
      const [A, B2, C] = [a, b, c].map((i) => new Vector3(...P[i]));
      const n = B2.clone().sub(A).cross(C.clone().sub(A)), mid = A.clone().add(B2).add(C).divideScalar(3);
      area += n.length(); out += n.dot(mid.sub(new Vector3(0, 0, -.2)).normalize());
      for (const [u, v] of [[a, b], [b, c], [c, a]]) { assert.ok(!seen.has(u + '/' + v), id + ' edge twice'); seen.add(u + '/' + v); }
    }
    assert.ok(out > .5 * area, id + ' is inside out');
    for (const e of seen) {
      const [u, v] = e.split('/');
      if (!seen.has(v + '/' + u)) assert.ok(P[u][2] < 0 && P[v][2] < 0, id + ' has a gap at ' + e);
    }
    for (let i = 0; i < P.length; i++) {
      assert.ok(Math.abs(P[i][0]) < .8 && Math.abs(P[i][1]) < .8 && P[i][2] > -.1 && P[i][2] < 1.4, id + ' outgrew its box');
      assert.ok(Math.abs(Math.hypot(...norm[kind][i]) - 1) < 1e-6);
    }
  }
}

// Independently project each rotated part onto the surface normal. Check
// how much is exposed and how much is behind the wall or under the floor.
const pose = new Quaternion().setFromEuler(new Euler(.39, -1.32, 0, 'YXZ'));
pose.multiply(new Quaternion().setFromEuler(new Euler(-.27, .61, 0, 'YXZ')));
assert.ok(pose.angleTo(new Quaternion(...compose(rotation(-1.32, .39), rotation(.61, -.27)))) < 1e-6);
const samples = {
  upright: ['radio', 'phone', 'flask', 'fan', 'suitcase'],
  floor: ['radio', 'phone', 'flask', 'fan', 'suitcase'],
  wall: ['files', 'suitcase', 'phone', 'radio', 'fan'],
  ceiling: ['chair', 'cartons', 'suitcase', 'fan', 'radio'],
};
const sports = ['football', 'basketball', 'tennis', 'volleyball', 'medicine', 'bowling', 'kettlebell', 'dumbbell', 'bottle', 'shoe', 'cone', 'plate'];
samples.upright.push(...sports.filter((n) => n !== 'plate')); samples.floor.push(...sports); samples.ceiling.push(...sports, 'barbell', 'bench', 'hurdle');
for (const [surface, names] of Object.entries(samples)) for (const name of names) {
  const turns = new Set();
  for (let seed = 0; seed < 64; seed++) {
    let lo = Infinity, hi = -Infinity;
    loose(name, surface, makeRng(seed), (x, y, z, w, h, d, color, mat, yaw, pitch, round, q) => {
      const wall = surface === 'wall', centre = wall ? z : y;
      if (round === WHOLE) {   // (one that is modelled: the box round it)
        const s = boundsOf(mat), Q = new Quaternion(...q); if (lo === Infinity) turns.add(q.join('/'));
        for (let k = 0; k < 8; k++) { const p = new Vector3(s[k & 1 ? 3 : 0], s[k & 2 ? 4 : 1], s[k & 4 ? 5 : 2]).applyQuaternion(Q), v = centre + (wall ? p.z : p.y); lo = Math.min(lo, v); hi = Math.max(hi, v); }
        return;
      }
      const axis = wall ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0);
      axis.applyQuaternion(new Quaternion(...q).invert());
      const a = w * axis.x, b = h * axis.y, c = d * axis.z;
      const extent = round === 2 ? w / 2 : (Math.abs(b) + (round ? Math.hypot(a, c) : Math.abs(a) + Math.abs(c))) / 2;
      if (lo === Infinity) turns.add(q.join('/'));
      lo = Math.min(lo, centre - extent);
      hi = Math.max(hi, centre + extent);
    });
    if (lo === Infinity) continue;  // pose too deep for a partition or slab
    const id = name + ' on ' + surface + ' seed ' + seed;
    if (surface === 'upright') assert.ok(Math.abs(lo) < 1e-6, id);
    else assert.ok(lo < 0 && hi > 0, id);
    if (surface === 'floor') assert.ok(hi <= .15001 && lo >= -.39001, id);
    if (surface === 'wall') assert.ok(hi <= .15001 && lo >= -.49001, id);
    if (surface === 'ceiling') assert.ok(lo >= -.59001, id);
  }
  assert.ok(turns.size >= 8, name + ' lacks varied poses on ' + surface);
}
console.log('OK: closed outward bevels and loose prop rotations, contact and clearance');

let blocks = 0, instances = 0, seams = 0, upper = 0;
const visited = new Set();
const cm = v => Math.round(v * 100);
const key = (x, y, z) => x + '/' + cm(y) + '/' + z;
const batches = ['boxes', 'rods', 'glass', 'leaves', 'holds', 'balls'];
let ballCells = 0, toys = 0, slides = 0, bolted = 0, balls = 0, cubes = 0, facets = 0;
const painted = new Set();

function check(world, bi, bj, repeat) {
  const x0 = bi * B, z0 = bj * B;
  const region = world.fillRegion(x0, z0, B, B);
  const c = buildChunk(world, bi, bj);
  const id = [world.seed, world.level, bi, bj].join('/');
  assert.deepEqual(c.wat, region.wat, id + ' collision wat');
  // (where an escalator goes on under a cell, there is one space more at the bottom of it than the cells know of: escalator.js)
  const spaces = [c, ...(c.decks || [])].map((d) => ({ F: d.F.slice(), C: d.C.slice(), fm: d.fm.slice(), hold: d.hold }));
  for (let i = 0; c.drift && i < B * B; i++) if (c.drift.some((run) => under(run, x0 + i % B, z0 + Math.floor(i / B)))) {
    for (let k = 0; k + 1 < spaces.length; k++) for (const a of ['F', 'C', 'fm']) spaces[k][a][i] = spaces[k + 1][a][i];
    const top = spaces.at(-1); top.F[i] = top.C[i] = SOLID; top.fm[i] = 0;
  }
  while (spaces.length > 1 + (region.decks?.length || 0) || (c.drift && spaces.length > 1 && spaces.at(-1).F.every((f) => f > 5000))) spaces.pop();
  assert.ok(spaces.length <= 1 + (region.decks?.length || 0));
  for (const [k, d] of spaces.entries()) for (const attr of ['F', 'C', 'fm', 'hold']) {
    const want = (k ? region.decks[k - 1] : region)[attr];
    if (d[attr]) assert.deepEqual(d[attr], want, id + ' collision ' + attr + ' of space ' + k);
    else assert.ok(!want || want.every((v) => !v), id + ' lost ' + attr);
  }
  // (a space left out is one no cell of the block has)
  if (region.decks) for (let k = spaces.length - 1; k < region.decks.length; k++) assert.ok(region.decks[k].F.every((f) => f > 5000), id + ' lost space ' + (k + 1));
  for (const [k, name] of batches.entries()) {
    const data = c[name], [near, mid, far] = c.counts[k];
    assert.equal(data.length, near * INSTANCE_FLOATS);
    assert.ok(near >= mid && mid >= far && far >= 0);
    for (let i = 0; i < data.length; i += INSTANCE_FLOATS) {
      assert.ok(Math.abs(Math.hypot(data[i + 6], data[i + 7], data[i + 8], data[i + 9]) - 1) < 1e-6, id + ' rotation');
      assert.ok(data[i + 3] > 0 && data[i + 4] > 0 && data[i + 5] > 0, id + ' invalid ' + name);
    }
    instances += near;
  }
  // holds hang where, and only where, the walls are climbable
  const holding = [c, ...(c.decks || [])].some((d) => d.hold && d.hold.some(Boolean));
  assert.equal(c.holds.length > 0, holding, id + ' holds');
  bolted += c.holds.length / INSTANCE_FLOATS; balls += c.balls.length / INSTANCE_FLOATS;
  const verts = c.pos.length / 3;
  assert.equal(verts * 4, c.light.length);
  assert.equal(c.info.length, c.light.length);
  assert.equal(c.direction.length, c.pos.length);
  assert.equal(c.wpos.length, c.wlight.length);
  assert.ok(c.index.every(i => i < verts));
  assert.ok(c.windex.every(i => i < c.wpos.length / 3));
  assert.ok(c.index.length % 3 === 0 && c.windex.length % 6 === 0);
  if (c.lights.length) assert.ok(c.direction.some((v, i) => i % 3 !== 1 && v !== 0), id + ' lost light direction');
  const floors = new Map();
  for (let i = 0; i < verts; i += 4) {
    const code = c.info[4 * i];
    assert.ok(code >= 0 && code < NL * 4 && (code % 4 < 3 || (code >> 2) === (world.cfg.plastic ?? PLASTIC) || (world.level === 6 && [BELT, TREAD, STEEL].includes(code >> 2)) || world.level === 5 || (world.level === 3 && world.getData(world.zoneAt(bi, bj)).roof)) && painted.has(code >> 2), id + ' missing layer ' + (code >> 2));
    if (code % 4 !== 0) continue;
    const j = i * 3;
    // Floor and ceiling quads have opposite winding.
    if (c.pos[j + 5] <= c.pos[j + 2]) continue;
    floors.set(key(c.pos[j] / CELL, c.pos[j + 1], c.pos[j + 2] / CELL), code / 4);
  }
  // balls: a sheet over every cell that has them and nowhere else, at their height, and the way back to its light
  if (region.bal) {
    assert.deepEqual(c.bal, region.bal, id + ' collision bal');
    let sheets = 0;
    for (let i = 0; i < B * B; i++) if (c.bcell[i]) {
      const q = c.bcell[i] - 1;
      assert.ok(c.bpos[q * 12] === (x0 + i % B) * CELL && c.bpos[q * 12 + 2] === (z0 + Math.floor(i / B)) * CELL && c.bpos[q * 12 + 1] === c.bal[i], id + ' balls out of place');
      sheets++;
    } else assert.ok(!(c.bal[i] > c.F[i] + .03), id + ' balls that are not drawn');
    assert.ok(sheets * 12 === c.bpos.length && sheets * 16 === c.blight.length && sheets * 6 === c.bindex.length);
    ballCells += sheets; toys += c.toys.length / 5; slides += c.slides.length;
  }
  assert.equal(new Set(region.props).size, region.props.length);
  for (const p of region.props) {
    if (p.floor == null) continue;
    const xa = Math.max(x0, p.x), xb = Math.min(x0 + B, p.x + p.w);
    const za = Math.max(z0, p.z), zb = Math.min(z0 + B, p.z + p.d);
    if (xa >= xb || za >= zb) continue;
    if (xb - xa < p.w || zb - za < p.d) seams++;
    visited.add(p.name);
    for (let z = za; z < zb; z++) for (let x = xa; x < xb; x++) {
      const i = x - x0 + (z - z0) * B;
      const msg = id + ' ' + p.name + ' at ' + key(x, p.y, z);
      if (c.decks && c.decks.some((d) => cm(d.F[i]) === cm(p.y + p.h))) upper++;
      else if (p.open && cm(c.F[i]) !== cm(p.y + p.h)) continue;   // (you can walk about in it)
      else assert.equal(cm(c.F[i]), cm(p.y + p.h), msg);
      assert.equal(floors.get(key(x, p.y, z)), p.floor, msg);
    }
  }

  const { transfer, ...payload } = c;
  const buffers = [payload, ...(payload.decks || [])].flatMap((d) => Object.values(d).filter(ArrayBuffer.isView));
  for (const data of buffers) assert.ok(data.every(Number.isFinite), id + ' non-finite vertex or cell');
  assert.equal(transfer.length, buffers.length);
  assert.ok(buffers.every(a => transfer.includes(a.buffer)));
  if (repeat) {
    const sent = structuredClone(payload, { transfer });
    // The transfer must leave the generator's cached source intact.
    const again = buildChunk(world, bi, bj);
    delete again.transfer;
    assert.deepEqual(again, sent, id + ' changed after transfer');
  }
  blocks++;
  return c;
}

// A cube of the gym (rockmesh.js): the surface is all there, painted and lit, faces the air, and its holds are
// bolted to it and sorted the way chunks.js draws them.
const shares = [];   // of the corners of each cube, how many are lit
function checkCube(world, mesher, I, J, K, repeat) {
  const c = mesher.build(I, J, K), id = [world.seed, 'gym', I, J, K].join('/'), verts = c.pos.length / 3, SIDE = B * CELL;
  if (!verts) return;
  for (const a of c.transfer) assert.ok(a instanceof ArrayBuffer);
  for (const data of Object.values(c).filter(ArrayBuffer.isView)) assert.ok(data.every(Number.isFinite), id + ' non-finite');
  assert.equal(c.light.length, verts * 4); assert.equal(c.info.length, verts * 4); assert.equal(c.direction.length, verts * 3);
  assert.ok(c.index.every((i) => i < verts) && c.index.length % 3 === 0);
  let lit = 0;
  for (let i = 0; i < verts; i++) {
    const code = c.info[4 * i];
    assert.ok(code % 4 === 3 && painted.has(code >> 2), id + ' missing layer ' + (code >> 2));
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(c.pos[i * 3 + k] - ([I, J, K][k] + .5) * SIDE) < SIDE / 2 + .01, id + ' outside its cube');
    if (c.light[4 * i] + c.light[4 * i + 1] + c.light[4 * i + 2] > .15) lit++;
  }
  shares.push(lit / verts);
  for (let i = 0; i < c.index.length; i += 3 * 7) {
    const [p, q, r] = [0, 1, 2].map((k) => new Vector3().fromArray(c.pos, c.index[i + k] * 3)), n = q.clone().sub(p).cross(r.clone().sub(p));
    if (n.length() < 1e-3) continue;
    n.normalize().multiplyScalar(.04); p.add(q).add(r).divideScalar(3);
    const front = world.rock.value(p.x + n.x, p.y + n.y, p.z + n.z);   // (-3: that is already in the box round a room)
    const back = world.rock.value(p.x - n.x, p.y - n.y, p.z - n.z);   // (in a crease both are in something)
    assert.ok(front === -3 || front > back || back < 0, id + ' face turned away');
  }
  const [all, mid, far, starts] = c.counts[4];
  assert.equal(all * INSTANCE_FLOATS, c.holds.length); assert.ok(all >= mid && mid >= far && starts.length === 3 * PARTS + 1);
  assert.equal(starts[0], 0); assert.equal(starts[PARTS], far); assert.equal(starts[2 * PARTS], mid); assert.equal(starts[3 * PARTS], all);
  let stray = 0;
  for (let k = 0; k < 3 * PARTS; k++) for (let i = starts[k]; i < starts[k + 1]; i++) {
    const [x, y, z] = c.holds.subarray(i * INSTANCE_FLOATS, i * INSTANCE_FLOATS + 3);
    assert.equal(partOf(I, J, K)(x, y, z), k % PARTS, id + ' hold in the wrong piece');
    // (where the gym meets the box round a room the value jumps: there has to be something solid within a foot, and air; but for a few in the
    // cracks where two faces run together: up to 1.2% of a cube, over a handful of worlds)
    const near = [[0, 0, 0], [.35, 0, 0], [-.35, 0, 0], [0, .35, 0], [0, -.35, 0], [0, 0, .35], [0, 0, -.35]].map(([a, b, d]) => world.rock.value(x + a, y + b, z + d));
    if (!(Math.min(...near) < .12 && Math.max(...near) > 0)) stray++;
  }
  assert.ok(stray <= 2 + all * .015, `${id}: ${stray}/${all} holds with no wall behind them, or no air in front`);
  for (const [k, name] of batches.entries()) for (let i = 0, d = c[name]; i < d.length; i += INSTANCE_FLOATS)
    assert.ok(Math.abs(Math.hypot(d[i + 6], d[i + 7], d[i + 8], d[i + 9]) - 1) < 1e-5 && d[i + 3] > 0 && d[i + 4] > 0 && d[i + 5] > 0, id + ' ' + name);
  bolted += all; balls += c.balls.length / INSTANCE_FLOATS; cubes++; facets += c.index.length / 3;
  if (repeat) { const again = new RockMesher(new World(3, 1234)).build(I, J, K); for (const k of ['pos', 'light', 'holds', 'spans']) assert.deepEqual(again[k], c[k], id + ' differs from itself'); }
}

// No two faces in one place (but where the plastic of a slide folds over itself on the inside of a bend)
function double(c, id) { for (const q of coplanar(c)) assert.ok(q.codes.every((k) => k >> 2 === PLASTIC), `${id}: two faces in one place, ${JSON.stringify(q)}`); }

for (const level of LEVELS.keys()) {
  // Check the real recipes and ensure that no mesh uses one of this level's unpainted array slots.
  painted.clear();
  for (let n = 0; n < NL; n++) {
    const layer = paintLayer(level, n);
    if (!layer) continue;
    assert.equal(layer.color.length, S * S * 4);
    assert.equal(layer.relief.length, layer.color.length);
    assert.equal(layer.color[3], 255);
    assert.ok(scales(level)[n] > 0);
    painted.add(n);
  }
  const world = new World(level, 1234);
  const [x, z] = world.startBlock;
  check(world, x, z, true);
  for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) check(world, x + i, z + j);
  const region = world.fillRegion((x - 1) * B, (z - 1) * B, 3 * B, 3 * B);
  assert.equal(new Set(region.props).size, region.props.length, 'duplicate zone props');
  if (level === 0) {
    check(world, 9, -2); // records
    check(world, 4, -6);
    check(world, 5, -6);
  }
  if (level === 1) check(world, 0, -12); // shower cubicles
  if (level === 2) {
    check(world, -6, -6);
    check(world, -5, -6);
    const kinds = new Set();   // a block of each of the big rooms
    for (let k = 0; k < 625; k++) { const i = k % 25 - 12, j = (k / 25 | 0) - 12, a = world.zoneAt(i, j).arch; if (ROOMS[a] && !kinds.has(a)) { kinds.add(a); check(world, i, j); } }
    assert.equal(kinds.size, 4, 'a big room is missing from the mall');
  }
  if (level === 3) {
    // a block or two of every kind there is, on three floors, and the gym from two storeys down to two up
    for (const L of [0, 1, -1]) {
      const floor = world.floor(L), kinds = {};
      for (let k = 0; k < 169; k++) { const i = x + k % 13 - 6, j = z + (k / 13 | 0) - 6, a = floor.zoneAt(i, j).arch; if ((kinds[a] = (kinds[a] || 0) + 1) < 3) check(floor, i, j); }
      assert.ok(Object.keys(kinds).length >= 5, 'floor ' + L + ' is all the same');
    }
    const mesher = new RockMesher(world);
    for (let J = -2; J <= 2; J++) for (let k = 0; k < 9; k++) checkCube(world, mesher, x + k % 3 - 1, J, z + (k / 3 | 0) - 1, !k && !J);
    // (well lit in places, dark in others, and never dark all through)
    const mean = shares.reduce((a, b) => a + b, 0) / shares.length;
    assert.ok(mean > .6 && Math.max(...shares) > .9 && Math.min(...shares) < .7, `the gym's light: ${shares.map((s) => s.toFixed(2)).join(' ')}`);
    let e = null;
    for (let k = 0; k < 25 && !e; k++) e = world.exitInfo(k % 5 - 2, Math.floor(k / 5) - 2);
    check(world, Math.floor(e.x / CELL / B), Math.floor(e.z / CELL / B)); // the house on the grass
  }
  if (level === 5) {   // a few of every kind there is
    const kinds = {};
    for (let k = 0; k < 169; k++) { const i = x + k % 13 - 6, j = z + (k / 13 | 0) - 6, a = world.zoneAt(i, j).arch; if ((kinds[a] = (kinds[a] || 0) + 1) < 3) double(check(world, i, j), a + ' ' + i + ',' + j); }
    assert.ok(Object.keys(kinds).length >= 8 && ballCells > 1500 && slides > 2 && toys > 100, 'a dull playground');
  }
  if (level === 6) {   // a block out of every district round the start, all of the one they arrive in and all three of a way out; and what runs, runs
    const kinds = {}, got = { belts: 0, flaps: 0, slides: 0 }, seen = {};
    for (let k = 0; k < 441; k++) {
      const i = x + k % 21 - 10, j = z + (k / 21 | 0) - 10, zd = world.zoneAt(i, j), a = zd.arch;
      seen[zd.key] = (seen[zd.key] || 0) + 1;
      if (a === 'arrivals' || (a === 'aircraft' && (kinds[a] || 0) < 3) ? false : a === 'aircraft' || seen[zd.key] !== 2 + zd.seed % 3) continue;
      kinds[a] = (kinds[a] || 0) + 1;
      check(world, i, j);
      const c = buildChunk(world, i, j);
      got.belts += c.belts.length; got.flaps += c.flaps.length; got.slides += c.slides.length;
      const runs = []; for (let v = 0; v < c.info.length; v += 4) if (c.info[v + 3] < -20001) runs.push(c.info[v] >> 2);
      assert.ok(runs.every((l) => l === BELT || l === TREAD), 'something runs that is not a belt');
      // (one point of a belt in it is only the end of one that stops at its edge)
      const here = Math.max(0, ...c.belts.map((b) => (b.v > 0 ? b.pts.filter((_, q) => q % 3 === 0 && Math.floor(b.pts[q] / 24) === i && Math.floor(b.pts[q + 2] / 24) === j).length : 0)));
      if (here !== 1) assert.equal(runs.length > 0, here > 0, a + ' ' + i + ',' + j + ': a belt that runs is drawn running');
    }
    assert.ok(Object.keys(kinds).length === 4 && kinds.concourse > 9 && kinds.underground > 9 && got.belts > 10 && got.flaps > 4 && got.slides === 1, 'a dull airport: ' + JSON.stringify([kinds, got]));
  }
  if (level === 4) {
    check(world, 1, -1); // upper bathroom
    check(world, 4, -1);
  }
}
assert.ok(upper && seams && visited.size >= 10 && bolted > 3000 && balls > 20);
console.log('OK: ' + blocks + ' render blocks, ' + instances + ' instances, ' + seams + ' prop fragments at seams, ' + upper + ' upper-storey prop cells, ' + cubes + ' cubes of gym, ' + facets + ' triangles, ' + bolted + ' holds, ' + balls + ' balls; the playground: ' + ballCells + ' cells of them, ' + slides + ' slides, ' + toys + ' things lying about');

// Exercise the actual mirror cameras and GPU inputs on a walk past a weir.
// Several waterlines are visible together, even with a higher one behind us.
const { Cells } = await import('./lib/cells.mjs');
const { Reflection } = await import('../src/reflection.js');
const { makeWorldMaterial, makeWaterMaterial } = await import('../src/materials.js');
const { LENS } = await import('../src/handheld.js');
const camera = new PerspectiveCamera(LENS.fov, LENS.aspect, .06, 260);
function mirrors(level) {
  const cells = new Cells(new World(level, 1234));
  cells.level = level;
  cells.worldMat = makeWorldMaterial();
  cells.waterMat = makeWaterMaterial(cells.worldMat.uniforms);
  const reflection = new Reflection(cells);
  const u = cells.worldMat.uniforms, water = cells.waterMat.uniforms;
  const renderer = {
    setRenderTarget(target) { this.target = target; },
    render(scene, m) {
      assert.equal(m.layers.mask, 2, 'only static scenery in the mirror');
      assert.ok(u.uMirrors.value.every(t => !t), 'recursive mirror');
      const h = (camera.position.y + m.position.y) / 2;
      // The shaders use screen coordinates with X reversed for every mirror.
      const p = new Vector3(camera.position.x + .7, h, camera.position.z - 2);
      const a = p.clone().project(camera), b = p.project(m);
      assert.ok(Math.abs(a.x + b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6);
      this.passes.push([cm(h), this.target.texture]);
    },
  };
  return (x, y, z, yaw, pitch) => {
    camera.position.set(x, y, z);
    camera.rotation.set(pitch, yaw, .01, 'YXZ');
    renderer.passes = [];
    reflection.render(renderer, null, camera, 720, 540);
    assert.equal(water.uMirrors.value, u.uMirrors.value);
    assert.equal(water.uPlanes.value, u.uPlanes.value);
    assert.deepEqual(u.uMirrors.value.filter(Boolean), renderer.passes.map(p => p[1]));
    const planes = u.uPlanes.value.toArray().filter(h => h > -1000).map(cm);
    assert.deepEqual(planes, renderer.passes.map(p => p[0]));
    return planes;
  };
}

const baths = mirrors(1);
for (let x = -88.5; x < -87.6; x += .05) {
  const planes = baths(x, 1.6, 53.75, -Math.PI / 2, -.46);
  assert.ok(planes.includes(-5) && planes.includes(-65), 'lost a visible pool at ' + x);
}
assert.deepEqual(baths(-86.5, -.8, 56, -Math.PI / 2, -.46), [], 'stale reflection underwater');
assert.ok(baths(-86.5, .15, 56, -Math.PI / 2, -.46).includes(-5), 'resurfacing');

const street = mirrors(4);
for (let x = 54.75; x > 52.3; x -= .1) {
  const planes = street(x, 1.98, 62.5, Math.PI / 2, -.23);
  assert.ok(planes.includes(0) && planes.includes(20), 'street or paving lost in doorway at ' + x);
}
const office = mirrors(0);
assert.deepEqual(office(180, 1.58, -37, 4.91, -.22), [], 'carpet');
assert.ok(office(99.25, .38, 51.25, -2.36, -.4).includes(-120), 'office linoleum');
assert.deepEqual(mirrors(2)(-11.75, 1.58, 155.75, Math.PI / 2, -.09), [0], 'mall concourse');
console.log('OK: reflections across weirs, resurfacing, doorways and floor finishes');

// Slides: nothing solid anywhere in the plastic of one, all the way down it, and nothing within 0.3 m of either side once it is out of the
// hole it begins at (arch-play.js). (The one that goes on down under the floor is looked at as far as the floor)
{
  let ridden = 0, zones = 0;
  for (const seed of [101, 404, 808]) {
    const world = new World(5, seed), seen = new Set();
    for (let bj = -4; bj < 4; bj++) for (let bi = -4; bi < 4; bi++) {
      const zd = world.zoneAt(bi, bj);
      if (seen.has(zd.key)) continue;
      seen.add(zd.key); zones++;
      for (const s of world.getData(zd).slides) {
        const P = s.pts, F = {}, out = s.r + (s.tube ? .02 : .05);
        ridden++;
        const open = (x, y, z) => {
          const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL), d = world.getData(world.zoneAt(Math.floor(gx / B), Math.floor(gz / B))), i = gx - d.gx0 + (gz - d.gz0) * d.W;
          return [d, ...(d.decks || [])].some((q) => q.F[i] < 5000 && y >= q.F[i] - .03 && y <= q.C[i] + .03);
        };
        for (let k = 0; k < P.length / 3 && !(s.endless && P[k * 3 + 1] < zd.base - 1); k++) {
          frameAt(P, k, F);
          const at = (a, h) => open(P[k * 3] + F.ux * h + F.sx * a, P[k * 3 + 1] + F.uy * h, P[k * 3 + 2] + F.uz * h + F.sz * a), where = `${seed}/${zd.arch} ${bi},${bj}: a slide ${k} along`;
          for (let e = 0; e < 16; e++) {
            const a = s.tube ? e / 16 * 2 * Math.PI : -1.92 + 3.84 * e / 15;
            assert.ok(at(Math.sin(a) * out, s.r - Math.cos(a) * out), where + ' is in a wall');
          }
          if (k > 4) for (const e of [-1, 1]) assert.ok(at(e * (s.r + .3), s.r), where + ' is up against a wall');
        }
      }
    }
  }
  assert.ok(ridden > 80, 'no slides to look at: ' + ridden);
  console.log(`OK: ${ridden} slides of ${zones} zones of the playground keep out of the walls`);
}
