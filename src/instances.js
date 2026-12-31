import * as THREE from 'three';
import { makeDetailMaterial } from './materials.js';
import { INSTANCE_FLOATS, ACROSS, PARTS } from './details.js';
import { partsNear } from './opening.js';
import { CraftShare } from './crafted-view.js';
import { sculpt, triangles, POINTS, KINDS } from './holds.js';

// A shared unit die with three vertices at each corner. In the shader each face
// retreats in its own plane, leaving a chamfer of constant *physical* width.
// Further off, where the chamfer is less than a pixel, it is a plain box, and only the three sides of it that face the lens (`far` in
// makeDetailMaterial turns them round to it): 6 triangles and 12 corners in place of 44 and 24. `ranges`: the one, the other.
function die() {
  const pos = [], norm = [], idx = [];
  const tri = (a, b, c) => {
    const p = i => new THREE.Vector3().fromArray(pos, i * 3).multiplyScalar(.9)
      .addScaledVector(new THREE.Vector3().fromArray(norm, i * 3), .05);
    if (p(b).sub(p(a)).cross(p(c).sub(p(a))).dot(p(a)) < 0) idx.push(a, c, b);
    else idx.push(a, b, c);
  };
  const quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  for (let i = 0; i < 8; i++) {
    const n = [i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1];
    for (let j = 0; j < 3; j++) {
      pos.push(...n.map(v => v / 2));
      norm.push(...n.map((v, k) => k === j ? v : 0));
    }
  }
  // Edge quads reach forward to the next corner. All vertices must exist
  // before tri() can decide which winding faces out.
  for (let i = 0; i < 8; i++) {
    tri(i * 3, i * 3 + 1, i * 3 + 2);
    for (let j = 0; j < 3; j++) if (!(i & 1 << j)) {
      const a = i * 3, b = (i | 1 << j) * 3, s = (j + 1) % 3, t = (j + 2) % 3;
      quad(a + s, a + t, b + t, b + s);
    }
  }
  for (let j = 0; j < 3; j++) for (const i of [0, 1 << j]) {
    const p = i * 3 + j, s = 3 << ((j + 1) % 3), t = 3 << ((j + 2) % 3);
    quad(p, p + s, p + s + t, p + t);
  }
  const near = idx.length;
  for (let j = 0; j < 3; j++) {
    const o = pos.length / 3, s = (j + 1) % 3, t = (j + 2) % 3;
    for (const [a, b] of [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]) {
      const p = [.5, .5, .5]; p[s] = a; p[t] = b;
      pos.push(...p); norm.push(...[0, 1, 2].map((k) => (k === j ? 1 : 0)));
    }
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setIndex(idx);
  geo.userData.ranges = [[0, near], [near, 18]];
  return geo;
}

function blade() {
  const g = new THREE.PlaneGeometry(1, 1, 2, 8);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + .5, x = p.getX(i);
    const spread = Math.sin(Math.PI * t) ** .68;
    p.setXYZ(i, x * spread, t - .5 - .24 * t ** 3, 5 * t * t + x * x * 3 * spread);
  }
  g.computeVertexNormals();
  return g;
}

// Climbing holds come in KINDS shapes that share one mesh: the vertex shader looks up where each of its
// points goes for the kind an instance is. The index holds the surface four times: all of it, a
// quarter of it for holds further away, next to nothing for those that are a few pixels across, and a pyramid for one or two.
function holdDie() {
  const { pos, norm } = sculpt(), data = new Float32Array(POINTS * KINDS * 2 * 4);
  [pos, norm].forEach((set, half) => set.forEach((P, kind) => P.forEach((p, k) => data.set(p, (k + POINTS * (kind * 2 + half)) * 4))));
  const shapes = new THREE.DataTexture(data, POINTS, KINDS * 2, THREE.RGBAFormat, THREE.FloatType);
  shapes.needsUpdate = true;
  const g = new THREE.BufferGeometry(), fine = triangles(1).flat(), coarse = triangles(2).flat(), least = triangles(4).flat(), dot = triangles(4, true).flat();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos[0].flat(), 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm[0].flat(), 3));
  g.setIndex([...fine, ...coarse, ...least, ...dot]);
  let at = 0;
  g.userData.ranges = [fine, coarse, least, dot].map((t) => [(at += t.length) - t.length, t.length]);
  return { g, shapes };
}

// A unit cylinder drawn three ways, for `ranges`: round, twelve-sided, and seven-sided for what is a few pixels wide.
function drum() {
  const pos = [], norm = [], idx = [], g = new THREE.BufferGeometry();
  g.userData.ranges = [28, 12, 7].map((n) => {
    const from = pos.length / 3, start = idx.length, round = (k) => [Math.sin(k / n * 2 * Math.PI), Math.cos(k / n * 2 * Math.PI)];
    for (let k = 0; k <= n; k++) for (const y of [.5, -.5]) { const [x, z] = round(k); pos.push(x / 2, y, z / 2); norm.push(x, 0, z); }
    for (let k = 0; k < n; k++) { const a = from + 2 * k; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    for (const y of [1, -1]) {   // (its ends: fans with no point in the middle)
      const o = pos.length / 3;
      for (let k = 0; k < n; k++) { const [x, z] = round(k); pos.push(x / 2, y / 2, z / 2); norm.push(0, y, 0); }
      for (let k = 2; k < n; k++) idx.push(o, o + (y > 0 ? k - 1 : k), o + (y > 0 ? k : k - 1));
    }
    return [start, idx.length - start];
  });
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  g.setIndex(idx);
  return g;
}

// A batch of things that move: as many as `show` says, out of `data`, sent whenever it is called
export function moving(geo, material, max) {
  const g = new THREE.InstancedBufferGeometry(), data = new Float32Array(max * INSTANCE_FLOATS), buffer = new THREE.InstancedInterleavedBuffer(data, INSTANCE_FLOATS).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', geo.attributes.position); g.setAttribute('normal', geo.attributes.normal); g.setIndex(geo.index);
  if (geo.userData.ranges) g.setDrawRange(...geo.userData.ranges[0]);
  let at = 0;
  for (const [k, n] of [['aOrigin', 3], ['aSize', 3], ['aRotation', 4], ['aFinish', 4], ['aLight', 4], ['aIncident', 4]]) { g.setAttribute(k, new THREE.InterleavedBufferAttribute(buffer, n, at)); at += n; }
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; g.instanceCount = 0; mesh.visible = false;
  return { mesh, data, max, n: 0, show(n = this.n) { g.instanceCount = this.n = n; mesh.visible = n > 0; if (!n) return; buffer.clearUpdateRanges(); buffer.addUpdateRange(0, n * INSTANCE_FLOATS); buffer.needsUpdate = true; } };
}

export function instanceFactory(uniforms) {
  const shape = die(), hold = holdDie();
  const dies = [shape, drum(), shape, blade(), hold.g, new THREE.SphereGeometry(.5, 20, 14)];
  // (a box from some metres off, see `die`)
  const plain = makeDetailMaterial(uniforms, { far: true }), pane = makeDetailMaterial(uniforms, { far: true, glass: true });   // (pane: the same for glass, and what is painted on floors)
  const materials = dies.map((_, i) => makeDetailMaterial(uniforms, { curved: i === 1 || i === 3 || i === 5, glass: i === 2, leaf: i === 3, holds: i === 4 && hold.shapes, ball: i === 5 }));
  // The holds of the gym, thousands in every cube: which of them are drawn full round is decided hold by hold, by
  // how far each is. The cube's own mesh draws the simpler ones and leaves out those nearer than CLOSE; `close` meshes
  // (one for each stretch of the pieces of the cube that are near, made when first needed) draw those and no others.
  const beyond = makeDetailMaterial(uniforms, { holds: hold.shapes, split: 1 }), within = makeDetailMaterial(uniforms, { holds: hold.shapes, split: -1 });
  // near: { x, y, z, r, parts }: somebody wants to know what is drawn round a place (opening.js), and the arrays are
  // gone once they are on the GPU: parts fills up as blocks arrive
  const make = (data, kind, bounds, counts, near) => {
    if (near && kind !== 4 && Math.hypot(near.x - bounds.center.x, near.z - bounds.center.z) < bounds.radius + 3) partsNear(near, data, INSTANCE_FLOATS, near.parts);
    const base = dies[kind], g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', base.attributes.position);
    g.setAttribute('normal', base.attributes.normal);
    g.setIndex(base.index);
    const a = new THREE.InstancedInterleavedBuffer(data, INSTANCE_FLOATS);
    a.onUpload(function () { this.array = null; });
    const put = (g, offset) => {
      for (const [key, size] of [['aOrigin', 3], ['aSize', 3], ['aRotation', 4], ['aFinish', 4], ['aLight', 4], ['aIncident', 4]]) {
        g.setAttribute(key, new THREE.InterleavedBufferAttribute(a, size, offset));
        offset += size;
      }
    };
    put(g, 0);
    g.instanceCount = counts[0];
    g.userData.counts = counts;
    g.userData.ranges = base.userData.ranges; g.userData.round = kind === 1;
    // (until chunks.js has looked how near it is)
    if (kind === 2) g.setDrawRange(...base.userData.ranges[0]); else if (base.userData.ranges) { g.instanceCount = counts[2]; g.setDrawRange(...base.userData.ranges.at(-1)); }
    g.boundingSphere = bounds.clone();
    g.boundingSphere.radius += 3;
    const starts = counts[3], mesh = new THREE.Mesh(g, starts ? beyond : kind ? materials[kind] : plain);
    mesh.userData.kind = kind;
    mesh.matrixAutoUpdate = false;
    mesh.layers.enable(1);
    if (starts) mesh.userData.close = (e) => {   // the meshes of piece e
      const out = [];
      for (let k = e; k < 3 * PARTS; k += PARTS) if (starts[k + 1] > starts[k]) {
        const q = new THREE.InstancedBufferGeometry();
        q.setAttribute('position', base.attributes.position); q.setAttribute('normal', base.attributes.normal); q.setIndex(base.index);
        put(q, starts[k] * INSTANCE_FLOATS);
        q.instanceCount = starts[k + 1] - starts[k]; q.setDrawRange(...base.userData.ranges[0]);
        const c = bounds.center, h = 2 * bounds.radius / Math.sqrt(3) / ACROSS, at = (n) => (n % ACROSS + .5 - ACROSS / 2) * h;
        q.boundingSphere = new THREE.Sphere(new THREE.Vector3(c.x + at(e), c.y + at(Math.floor(e / ACROSS)), c.z + at(Math.floor(e / ACROSS ** 2))), h * .87 + .6);
        const m = new THREE.Mesh(q, within);
        m.matrixAutoUpdate = false; m.layers.enable(1);
        out.push(m);
      }
      return out;
    };
    return mesh;
  };
  make.crafted = new CraftShare(uniforms);   // (what is modelled and not put together out of these: crafted-view.js)
  make.materials = [...materials, beyond, within, plain, pane, make.crafted.solid, make.crafted.clear, make.crafted.shadow]; make.dies = dies; make.plain = plain; make.pane = pane;
  return make;
}
