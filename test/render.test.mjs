// Exercise the worker payload without a canvas. In particular, a prop crossing a
// block boundary must leave a continuous floor but keep its full collision hull.
import assert from 'node:assert/strict';
import { World, B, CELL } from '../src/worldgen.js';
import { buildChunk } from '../src/chunkgen.js';
import { INSTANCE_FLOATS } from '../src/details.js';
import { loose, rotation, compose } from '../src/props.js';
import { makeRng } from '../src/rng.js';
import './lib/three-loader.mjs';
const { buildTextureArray, UV_SCALE, NL } = await import('../src/textures.js');

// The studio bevels its own solids. Test the actual instanced die too. Every
// chamfer must face out, and each directed edge needs an opposite neighbour.
const { instanceFactory } = await import('../src/instances.js');
const { Vector3, Sphere, Quaternion, Euler, PerspectiveCamera } = await import('three');
const mesh = instanceFactory({})(new Float32Array(INSTANCE_FLOATS), 0, new Sphere(), [1, 1, 1]);
const { attributes, index } = mesh.geometry;
const corner = i => new Vector3().fromBufferAttribute(attributes.position, i).multiplyScalar(.9)
  .addScaledVector(new Vector3().fromBufferAttribute(attributes.normal, i), .05);
const edges = new Set();
for (let i = 0; i < index.count; i += 3) {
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
for (const [surface, names] of Object.entries(samples)) for (const name of names) {
  const turns = new Set();
  for (let seed = 0; seed < 64; seed++) {
    let lo = Infinity, hi = -Infinity;
    loose(name, surface, makeRng(seed), (x, y, z, w, h, d, color, mat, yaw, pitch, round, q) => {
      const wall = surface === 'wall', centre = wall ? z : y;
      const axis = wall ? new Vector3(0, 0, 1) : new Vector3(0, 1, 0);
      axis.applyQuaternion(new Quaternion(...q).invert());
      const a = w * axis.x, b = h * axis.y, c = d * axis.z;
      const extent = (Math.abs(b) + (round ? Math.hypot(a, c) : Math.abs(a) + Math.abs(c))) / 2;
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
const batches = ['boxes', 'rods', 'glass', 'leaves'];
const painted = new Set();

function check(world, bi, bj, repeat) {
  const x0 = bi * B, z0 = bj * B;
  const region = world.fillRegion(x0, z0, B, B);
  const c = buildChunk(world, bi, bj);
  const id = [world.seed, world.level, bi, bj].join('/');
  for (const attr of ['F', 'C', 'wat', 'fm', 'F2', 'C2', 'fm2']) {
    if (c[attr]) assert.deepEqual(c[attr], region[attr], id + ' collision ' + attr);
  }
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
  const verts = c.pos.length / 3;
  assert.equal(verts * 4, c.light.length);
  assert.equal(c.info.length, c.light.length);
  assert.equal(c.direction.length, c.pos.length);
  assert.equal(c.wpos.length, c.wlight.length);
  assert.ok(c.index.every(i => i < verts));
  assert.ok(c.windex.every(i => i < c.wpos.length / 3));
  assert.ok(c.index.length % 6 === 0 && c.windex.length % 6 === 0);
  if (c.lights.length) assert.ok(c.direction.some((v, i) => i % 3 !== 1 && v !== 0), id + ' lost light direction');
  const floors = new Map();
  for (let i = 0; i < verts; i += 4) {
    const code = c.info[4 * i];
    assert.ok(code >= 0 && code < NL * 4 && code % 4 < 3 && painted.has(code >> 2), id + ' missing layer ' + (code >> 2));
    if (code % 4 !== 0) continue;
    const j = i * 3;
    // Floor and ceiling quads have opposite winding.
    if (c.pos[j + 5] <= c.pos[j + 2]) continue;
    floors.set(key(c.pos[j] / CELL, c.pos[j + 1], c.pos[j + 2] / CELL), code / 4);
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
      if (c.F2 && cm(c.F2[i]) === cm(p.y + p.h)) upper++;
      else assert.equal(cm(c.F[i]), cm(p.y + p.h), msg);
      assert.equal(floors.get(key(x, p.y, z)), p.floor, msg);
    }
  }

  const { transfer, ...payload } = c;
  const buffers = Object.values(payload).filter(ArrayBuffer.isView);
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
}

for (const level of [0, 1, 2, 3]) {
  // DataArrayTexture needs no WebGL context. Check the real recipes and
  // ensure that no mesh uses one of this level's unpainted array slots.
  const maps = buildTextureArray(level, { capabilities: { getMaxAnisotropy: () => 1 } });
  const { width, height, depth, data } = maps.color.image;
  assert.equal(depth, NL);
  assert.equal(maps.surface.image.data.length, data.length);
  painted.clear();
  for (let n = 0; n < NL; n++) if (data[4 * n * width * height + 3] === 255) {
    assert.ok(UV_SCALE[level][n] > 0);
    painted.add(n);
  }
  maps.dispose();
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
  }
  if (level === 3) {
    check(world, 1, -1); // upper bathroom
    check(world, 4, -1);
  }
}
assert.ok(upper && seams && visited.size >= 10);
console.log('OK: ' + blocks + ' render blocks, ' + instances + ' instances, ' + seams + ' prop fragments at seams, ' + upper + ' upper-storey prop cells');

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
  cells.waterMat = makeWaterMaterial();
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
for (let x = -86.4; x < -85.5; x += .05) {
  const planes = baths(x, 1.78, -136, -Math.PI / 2, -.46);
  assert.ok(planes.includes(-45) && planes.includes(-105), 'lost a visible pool at ' + x);
}
assert.deepEqual(baths(-83, -.6, -136, -Math.PI / 2, -.46), [], 'stale reflection underwater');
assert.ok(baths(-83, -.20, -136, -Math.PI / 2, -.46).includes(-45), 'resurfacing');

const street = mirrors(3);
for (let x = 54.75; x > 52.3; x -= .1) {
  const planes = street(x, 1.98, 62.5, Math.PI / 2, -.23);
  assert.ok(planes.includes(0) && planes.includes(20), 'street or paving lost in doorway at ' + x);
}
const office = mirrors(0);
assert.deepEqual(office(204.5, 2.58, -17.5, 4.91, -.22), [], 'carpet');
assert.ok(office(1, 1.18, 1, -2.36, -.4).includes(-40), 'office linoleum');
assert.deepEqual(mirrors(2)(-11.75, 1.58, 155.75, Math.PI / 2, -.09), [0], 'mall concourse');
console.log('OK: reflections across weirs, resurfacing, doorways and floor finishes');
