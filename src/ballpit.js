// The pit the body is in, or about to fall into: the balls round it that really move (heap.js), drawn one by one, and
// what it is like to be under them. Everything further away is one flat sheet (balls.js).
import * as THREE from 'three';
import { CELL, NOWATER } from './genlib.js';
import { Heap, REACH, TOP } from './heap.js';
import { COLOURS, uNear, oneBall } from './balls.js';

const FLOATS = 15, MAX = 3600, BINS = 128;
// a mesh of single balls (this one's, and the ones that got out: toys.js)
export function ballMesh(uniforms, max) {
  const g = new THREE.InstancedBufferGeometry(), data = new Float32Array(max * FLOATS), buffer = new THREE.InstancedInterleavedBuffer(data, FLOATS).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  let o = 0;
  for (const [k, n] of [['aBall', 3], ['aMoved', 3], ['aTint', 4], ['aLight', 4], ['aSeam', 1]]) { g.setAttribute(k, new THREE.InterleavedBufferAttribute(buffer, n, o)); o += n; }
  g.instanceCount = 0;
  const mesh = new THREE.Mesh(g, oneBall(uniforms));
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
  return { mesh, data, buffer, show(n) { g.instanceCount = n; buffer.clearUpdateRanges(); buffer.addUpdateRange(0, n * FLOATS); buffer.needsUpdate = n > 0; mesh.visible = n > 0; } };
}

export class BallPit {
  constructor(scene, chunks, uniforms) {
    this.chunks = chunks; this.heap = new Heap();
    this.balls = ballMesh(uniforms, MAX);
    this.light = new Float32Array(MAX * 4);
    this.order = new Uint16Array(MAX); this.bin = new Uint8Array(MAX); this.first = new Uint16Array(BINS + 1);
    // what is under the ones that are drawn: more balls, as good as black
    this.bed = new THREE.Mesh(new THREE.CircleGeometry(REACH + 0.04, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000 }));
    this.shell = new THREE.Mesh(new THREE.SphereGeometry(0.72, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms: { uTint: { value: new THREE.Vector3() } },
      vertexShader: 'varying float vY; void main(){ vY = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'uniform vec3 uTint; varying float vY; void main(){ gl_FragColor = vec4(uTint * (.25 + .75 * smoothstep(-.1, 1., vY)), 1.); }',
    }));
    this.shell.frustumCulled = this.bed.frustumCulled = false;
    this.mix = 0; this.dark = 0;   // (dark: how much of the light has gone, with the eyes this far under: main.js, for the lamp)
    this.hide();
    scene.add(this.balls.mesh, this.bed, this.shell);
  }
  hide() { this.balls.show(0); this.bed.visible = this.shell.visible = false; uNear.value.w = -1e4; this.heap.clear(); this.dark = 0; }
  // the height of the balls in a cell, or NOWATER; this.c is the block it is in
  at(gx, gz) { const c = (this.c = this.chunks.cell(gx, gz)); return c && c.bal ? c.bal[this.chunks.ci] : NOWATER; }
  // the light on the sheet at (x, z), into this.light at o: what its own corners have (chunkgen.js)
  sample(x, z, o) {
    const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL), L = this.light;
    this.at(gx, gz);
    const c = this.c, k = c?.bcell ? c.bcell[this.chunks.ci] - 1 : -1;
    if (k < 0) { L[o] = L[o + 1] = L[o + 2] = 0.1; L[o + 3] = 0; return; }
    const u = x / CELL - gx, v = z / CELL - gz, q = k * 16, a = c.blight;
    for (let j = 0; j < 4; j++) L[o + j] = (a[q + j] * (1 - v) + a[q + 4 + j] * v) * (1 - u) + (a[q + 12 + j] * (1 - v) + a[q + 8 + j] * v) * u;
  }
  // the nearest to the eye first, to 4 cm (balls.js oneBall)
  sort(H, eye) {
    const { order, bin, first } = this, P = H.p;
    first.fill(0);
    for (let k = 0; k < H.n; k++) first[1 + (bin[k] = Math.min(BINS - 1, Math.hypot(P[k * 3] - eye.x, P[k * 3 + 1] - eye.y, P[k * 3 + 2] - eye.z) * 25 | 0))]++;
    for (let b = 1; b < BINS; b++) first[b] += first[b - 1];
    for (let k = 0; k < H.n; k++) order[first[bin[k]]++] = k;
    return order;
  }
  update(dt, p, camera) {
    const eye = camera.position, H = this.heap;
    let level = NOWATER, near = null;
    if (!p.slide.on || p.slide.v) for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) {
      const y = this.at(Math.floor((p.x + a * 1.2) / CELL), Math.floor((p.z + b * 1.2) / CELL));
      if (y > -5000 && y < p.y + 4 && y > p.y - 5 && (near === null || !a)) { level = y; near = this.c; break; }
    }
    if (near === null) { if (this.balls.mesh.visible) this.hide(); return; }
    this.mix = near.zone?.mix || 0;
    const under = level - eye.y;
    if (level !== H.level || Math.hypot(p.x - H.x, p.z - H.z) > 0.12 || (under > -0.3 && Math.abs(eye.y - H.ey) > 0.08)) {
      H.gather(p.x, p.z, eye.y, level, (gx, gz) => Math.abs(this.at(gx, gz) - level) < 0.01);
      for (let k = 0; k < H.n; k++) this.sample(H.home[k * 3], H.home[k * 3 + 2], k * 4);
      uNear.value.set(p.x, p.z, REACH, level);
    }
    for (const e of p.events) if (e.type === 'ballsIn') H.splash(e.x, e.z, e.v); else if (e.type === 'ballsOut' || e.type === 'heave') H.busy = 1.6;
    H.step(dt, { x: p.x, z: p.z, feet: p.y, top: p.pit.under ? eye.y - 0.05 : Math.min(p.y + 1.35, eye.y - 0.2), vx: p.vx, vy: p.vy, vz: p.vz, ex: eye.x, ey: eye.y, ez: eye.z });
    // the light that gets down to the eyes
    this.dark = under > -0.05 ? 1 - Math.exp(-Math.max(0, under + 0.05) * 3) : 0;
    this.sample(p.x, p.z, 0);
    const glow = Math.exp(-Math.max(0, under) * 2.2), set = COLOURS[this.mix], T = this.shell.material.uniforms.uTint.value;
    T.set(0, 0, 0); for (const c of set) { T.x += c[0]; T.y += c[1]; T.z += c[2]; }
    T.multiplyScalar(0.125 * 0.16 * glow * (0.4 * this.light[0] + 0.5 * this.light[1] + 0.1 * this.light[2]));
    this.shell.visible = under > 0; this.shell.position.copy(eye);
    this.bed.visible = under < 0.25; this.bed.position.set(p.x, level - 0.34, p.z);
    if (!H.dirty) return;
    H.dirty = false;
    const D = this.balls.data, order = this.sort(H, eye);
    for (let i = 0, o = 0; i < H.n; i++, o += FLOATS) {
      const k = order[i], q = k * 3, y = H.p[q + 1], c = set[H.hash[k] >>> 29], deep = level - TOP - y, w = k * 4;
      const b = Math.max(Math.exp(-Math.max(0, deep - 0.02) * 22), under > -0.1 ? 0.42 * Math.exp(-Math.max(0, deep) * 2.2) : 0.012);
      D[o] = H.p[q]; D[o + 1] = y; D[o + 2] = H.p[q + 2];
      D[o + 3] = H.p[q] - H.home[q]; D[o + 4] = 0; D[o + 5] = H.p[q + 2] - H.home[q + 2];
      D[o + 6] = c[0]; D[o + 7] = c[1]; D[o + 8] = c[2]; D[o + 9] = H.air[k] ? 0.7 : deep > 0.04 ? 0.1 : 0.22;
      for (let j = 0; j < 4; j++) D[o + 10 + j] = this.light[w + j] * b;
      D[o + 14] = (H.hash[k] & 0x3ffff) / 0x40000;
    }
    this.balls.show(H.n);
  }
}
