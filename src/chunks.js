// Streams blocks of the world in and out around the player. Generation happens in a module
// worker; if that is unavailable the same code runs on the main thread.
import * as THREE from 'three';
import { instanceFactory } from './instances.js';
import { B, CELL } from './worldgen.js';

// once a buffer is on the GPU, the main-thread copy is never read again (collision and the
// creature use the cell arrays, not the meshes): let it go, so each block is held once, not twice
function release() { this.array = null; }
const attr = (a, n) => new THREE.BufferAttribute(a, n).onUpload(release);

const RADIUS = 5;   // blocks streamed in around yours: the world reaches at least 120 m along an axis

export class Chunks {
  constructor(scene, worldMat, waterMat) {
    this.scene = scene; this.worldMat = worldMat; this.waterMat = waterMat;
    this.map = new Map();
    this.instances = instanceFactory(worldMat.uniforms);
    this.level = -1; this.seed = 0;
    this.inflight = 0; this.horizon = 0;
    this.ci = 0; this._lc = null; this._lbi = NaN; this._lbj = NaN;
    this.onStart = null;
    this.local = null;
    try {
      this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e) => this.onMsg(e.data);
      this.worker.onerror = () => this.goLocal();
    } catch (e) { this.goLocal(); }
  }
  async goLocal() {
    if (this.local) return;
    this.worker = null;
    const [{ World }, { buildChunk }] = await Promise.all([import('./worldgen.js'), import('./chunkgen.js')]);
    this.local = { World, buildChunk, world: null };
    // replay what the worker never answered
    if (this.level >= 0) {
      for (const [k, c] of this.map) if (!c.F) this.map.delete(k);
      this.inflight = 0;
      this.send({ type: 'init', level: this.level, seed: this.seed });
    }
  }
  send(m) {
    if (this.worker) { this.worker.postMessage(m); return; }
    if (!this.local) return;
    setTimeout(() => {
      const L = this.local;
      if (m.type === 'init') { L.world = new L.World(m.level, m.seed); this.onMsg({ type: 'ready', level: m.level, start: L.world.findStart() }); }
      else if (L.world && L.world.level === m.level) { const c = L.buildChunk(L.world, m.bi, m.bj); delete c.transfer; this.onMsg({ type: 'chunk', level: m.level, ...c }); }
    }, 0);
  }
  setLevel(level, seed) {
    this.clear();
    this.level = level; this.seed = seed;
    return new Promise((res) => { this.onStart = res; this.send({ type: 'init', level, seed }); });
  }
  clear() {
    for (const c of this.map.values()) this.drop(c);
    this.map.clear(); this.inflight = 0; this.horizon = 0; this._lc = null; this._lbi = NaN;
  }
  drop(c) {
    if (c.details) for (const mesh of c.details) { this.scene.remove(mesh); mesh.geometry.dispose(); }
    if (c.mesh) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); }
    if (c.water) { this.scene.remove(c.water); c.water.geometry.dispose(); }
  }
  onMsg(m) {
    if (m.level !== this.level) return;
    if (m.type === 'ready') { if (this.onStart) { this.onStart(m.start); this.onStart = null; } return; }
    const key = m.bi + ',' + m.bj;
    const c = this.map.get(key);
    this.inflight = Math.max(0, this.inflight - 1);
    if (!c || c.F) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', attr(m.pos, 3));
    g.setAttribute('aLight', attr(m.light, 4));
    g.setAttribute('aIncident', new THREE.BufferAttribute(m.direction, 3, true).onUpload(release));
    g.setAttribute('aInfo', attr(m.info, 4));
    g.setIndex(attr(m.index, 1));
    const half = (B * CELL) / 2, cx = m.bi * B * CELL + half, cz = m.bj * B * CELL + half;
    const cy = (m.yMin + m.yMax) / 2, hy = (m.yMax - m.yMin) / 2 + 0.5;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), Math.hypot(half, half, hy));
    c.mesh = new THREE.Mesh(g, this.worldMat);
    c.mesh.matrixAutoUpdate = false;
    c.mesh.layers.enable(1); // static scenery visible to the reflection camera
    this.scene.add(c.mesh);
    c.details = [];
    for (const [kind, data] of [m.boxes, m.rods, m.glass, m.leaves, m.holds, m.balls].entries()) if (data.length) {
      const mesh = this.instances(data, kind, g.boundingSphere, m.counts[kind]);
      this.scene.add(mesh);
      c.details.push(mesh);
    }
    if (m.windex.length) {
      const w = new THREE.BufferGeometry();
      w.setAttribute('position', attr(m.wpos, 3));
      w.setAttribute('aLight', attr(m.wlight, 3));
      w.setIndex(attr(m.windex, 1));
      w.boundingSphere = g.boundingSphere;
      c.water = new THREE.Mesh(w, this.waterMat);
      c.water.matrixAutoUpdate = false; c.water.renderOrder = 2;
      this.scene.add(c.water);
    }
    this._lc = null; this._lbi = NaN;
    c.F = m.F; c.C = m.C; c.wat = m.wat; c.fm = m.fm; c.lights = m.lights; c.zone = m.zone;
    c.lit = m.lit; c.hold = m.hold;   // baked brightness per cell, and the walls with holds on them
    c.decks = m.decks;   // the storeys above, where there are any: { F, C, fm, lit, hold } each (genlib.js)
  }
  // request what is missing (nearest first), drop what is far
  update(x, z, viewLimit = Infinity) {
    const side = B * CELL;
    const pbi = Math.floor(x / side), pbj = Math.floor(z / side);
    this.pbi = pbi; this.pbj = pbj;
    if (this.level < 0 || this.onStart) return;
    for (const [k, c] of this.map) {
      if (c.details) {
        const dx = Math.abs((c.bi + .5) * side - x), dz = Math.abs((c.bj + .5) * side - z);
        // Both the eye and its reflections see only the clear colour beyond
        // the far fade. Keep a margin for the lens moving around the operator.
        const near = Math.hypot(Math.max(0, dx - side / 2), Math.max(0, dz - side / 2));
        c.mesh.visible = near <= viewLimit + 2;
        if (c.water) c.water.visible = c.mesh.visible;
        const far = Math.hypot(dx, dz);
        const tier = far < 40 ? 0 : far < 66 ? 1 : 2;
        for (const mesh of c.details) {
          const g = mesh.geometry;
          g.instanceCount = g.userData.counts[tier];
          // (the holds of a wall are full round only close to: src/instances.js)
          if (g.userData.ranges) g.setDrawRange(...g.userData.ranges[far < 25 ? 0 : 1]);
          mesh.visible = c.mesh.visible && far < 124 && g.instanceCount > 0;
        }
      }
      if (Math.max(Math.abs(c.bi - pbi), Math.abs(c.bj - pbj)) > RADIUS + 1) { this.drop(c); this.map.delete(k); if (!c.F) this.inflight = Math.max(0, this.inflight - 1); }
    }
    const want = [];
    // On a fresh tape the longest halls can be seen before the outer blocks
    // have arrived. Measure to the nearest missing edge (including in-flight
    // blocks), using the player's actual position within the current block.
    let reach = (RADIUS * side) ** 2;
    for (let dj = -RADIUS; dj <= RADIUS; dj++) for (let di = -RADIUS; di <= RADIUS; di++) {
      const key = pbi + di + ',' + (pbj + dj);
      const current = this.map.get(key);
      if (current?.F) continue;
      const dx = Math.max(0, Math.abs((pbi + di + .5) * side - x) - side / 2);
      const dz = Math.max(0, Math.abs((pbj + dj + .5) * side - z) - side / 2);
      reach = Math.min(reach, dx * dx + dz * dz);
      if (!current && this.inflight < 3) want.push([di * di + dj * dj, pbi + di, pbj + dj, key]);
    }
    this.horizon = Math.sqrt(reach);
    if (this.inflight >= 3) return;
    want.sort((a, b) => a[0] - b[0]);
    for (const [, bi, bj, key] of want) {
      if (this.inflight >= 3) break;
      this.map.set(key, { bi, bj, F: null });
      this.inflight++;
      this.send({ type: 'chunk', level: this.level, bi, bj });
    }
    this._lc = null; this._lbi = NaN;
  }
  get(bi, bj) { const c = this.map.get(bi + ',' + bj); return c && c.F ? c : null; }
  // cell lookup in global cell coords; sets this.ci to the index inside the returned chunk
  cell(gx, gz) {
    const bi = Math.floor(gx / B), bj = Math.floor(gz / B);
    let c;
    if (this._lc && this._lbi === bi && this._lbj === bj) c = this._lc;
    else { c = this.get(bi, bj); this._lc = c; this._lbi = bi; this._lbj = bj; }
    if (!c) return null;
    this.ci = gx - bi * B + (gz - bj * B) * B;
    return c;
  }
  readyAround(x, z, rad) {
    const pbi = Math.floor(x / (B * CELL)), pbj = Math.floor(z / (B * CELL));
    for (let dj = -rad; dj <= rad; dj++) for (let di = -rad; di <= rad; di++) if (!this.get(pbi + di, pbj + dj)) return false;
    return true;
  }
}
