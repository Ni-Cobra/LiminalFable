// The crafted props on the main thread: what the workers made of each (crafted.js `craft`), once on the GPU however many there are of it, and which of
// them are drawn, and how finely. Every one in the blocks that can be seen is put into the batch of its kind and of the level of detail it is near enough
// for (kit.js LODS): a draw call for each such batch and not for every block. A batch goes to the GPU only when something in it has changed.
//
// `CraftShare` is what there is once for everything: the materials, their grain (painted by a worker, as it comes), the volumes of occlusion. A `CraftView` is one
// level's; the next level has its own while it is made ready (chunks.js `stage`), and hands it over with all the rest.
import * as THREE from 'three';
import { PROP_FLOATS as P, LODS, VOLUME, boundsOf } from './crafted.js';
import { makeCraftedMaterial, makeShadowMaterial, craftUniforms, SLOTS, NSLOTS } from './crafted-material.js';
import { LAYERS, S, paintFinish } from './finishes.js';

const CALL = 12000, SMALL = .32, LARGE = .62;   // so many triangles are as much work as one more draw call; in a mirror there is nothing SMALL, and what is not LARGE only if it is near (m, half across)
const SHADOWS = 19, KEEP = 1.05;   // how far off a thing has a shadow on the floor (m); how much further it must be before it changes back
const ATTRIBUTES = [['iAt', 0], ['iTurn', 4], ['iA', 8], ['iB', 12], ['iLight', 16], ['iFrom', 20], ['iMore', 24]];
const EVERYWHERE = new THREE.Sphere(new THREE.Vector3(), 1e9);   // (what is drawn is decided one by one, in `look`)
function release() { this.array = null; }

export class CraftShare {
  constructor(uniforms) {
    this.uniforms = { ...uniforms, ...craftUniforms() };
    this.solid = makeCraftedMaterial(this.uniforms); this.clear = makeCraftedMaterial(this.uniforms, { clear: true }); this.shadow = makeShadowMaterial(this.uniforms);
    this.table = new THREE.DataTexture(new Float32Array(NSLOTS * 2 * 4), NSLOTS, 2, THREE.RGBAFormat, THREE.FloatType); this.table.needsUpdate = true; this.uniforms.uModels.value = this.table;
    this.free = Array.from({ length: NSLOTS - 1 }, (_, i) => NSLOTS - 1 - i);   // (slot 0: for what found no room: it is in the dark nowhere)
    this.jobs = [{ slot: 0, data: new Uint8Array(VOLUME ** 3 * 2).fill(255) }];
    this.wet = []; this.next = 0; this.left = LAYERS.length; this.worker = null; this.alone = false;
  }
  get done() { return this.left === 0; }
  take(m) { const slot = this.free.pop() ?? 0, D = this.table.image.data, b = m.box; if (!slot) console.warn('more kinds of props than there is room for: ' + m.key); for (let k = 0; k < 3; k++) { D[slot * 4 + k] = b[k]; D[(NSLOTS + slot) * 4 + k] = 1 / (b[k + 3] - b[k]); } D[slot * 4 + 3] = m.unit; this.table.needsUpdate = true; if (slot) this.jobs.push({ slot, data: m.ao }); return slot; }
  give(slot) { if (slot) { this.free.push(slot); this.jobs = this.jobs.filter((j) => j.slot !== slot); } }
  // Once a frame: what has come goes up, a little at a time (hurry: more of it)
  step(renderer, hurry) {
    this.renderer = renderer; const u = this.uniforms;
    if (!u.uOcc.value) {
      const occ = this.occ = new THREE.Data3DTexture(null, SLOTS[0] * VOLUME, SLOTS[1] * VOLUME, SLOTS[2] * VOLUME); occ.format = THREE.RGFormat; occ.minFilter = occ.magFilter = THREE.LinearFilter;
      const g = this.grain = new THREE.DataArrayTexture(null, S, S, LAYERS.length); g.format = THREE.RGBAFormat; g.wrapS = g.wrapT = THREE.RepeatWrapping; g.minFilter = THREE.LinearMipmapLinearFilter; g.magFilter = THREE.LinearFilter; g.generateMipmaps = true; g.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      for (const t of [occ, g]) { t.type = THREE.UnsignedByteType; t.source.dataReady = false; t.needsUpdate = true; renderer.initTexture(t); }
      u.uOcc.value = occ; u.uGrain.value = g;
    }
    for (let n = hurry ? 12 : 3; n > 0 && this.jobs.length; n--) { const { slot, data } = this.jobs.shift(); this.up(this.occ, [slot % SLOTS[0], Math.floor(slot / SLOTS[0]) % SLOTS[1], Math.floor(slot / SLOTS[0] / SLOTS[1])].map((v) => v * VOLUME), [VOLUME, VOLUME, VOLUME], data); }
    this.paint();
    for (let n = hurry ? 3 : 1; n > 0 && this.wet.length; n--) { const { layer, data } = this.wet.shift(); this.up(this.grain, [0, 0, layer], [S, S, 1], data); if (--this.left === 0) this.up(this.grain); }
  }
  paint() {
    if (this.next >= LAYERS.length) return;
    if (!this.worker && !this.alone) try {
      const w = this.worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
      w.onmessage = (e) => { this.wet.push(e.data); if (--this.asked === 0) { w.terminate(); } }; w.onerror = () => { w.terminate(); this.alone = true; this.next = 0; this.wet = []; this.left = LAYERS.length; };
      this.asked = LAYERS.length; for (; this.next < LAYERS.length; this.next++) w.postMessage({ type: 'finish', layer: this.next });
    } catch (e) { this.alone = true; }
    if (this.alone && !this.wet.length) this.wet.push({ layer: this.next, data: paintFinish(this.next++) });
  }
  // a part of a texture; or, without one, its smaller sizes
  up(tex, at, size, data) {
    const r = this.renderer, gl = r.getContext(), kind = tex.isData3DTexture ? gl.TEXTURE_3D : gl.TEXTURE_2D_ARRAY;
    r.state.bindTexture(kind, r.properties.get(tex).__webglTexture);
    if (at) { for (const [k, v] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_ALIGNMENT, 1]]) gl.pixelStorei(k, v); gl.texSubImage3D(kind, 0, ...at, ...size, tex.isData3DTexture ? gl.RG : gl.RGBA, gl.UNSIGNED_BYTE, data); }
    else gl.generateMipmap(kind);
    r.state.unbindTexture();
  }
}

// So many of one thing, at one level of detail: a mesh (and another for what is seen through), and the instances in it
class Batch {
  constructor(view, base, range, material, shape = null) {
    this.range = range; this.n = this.was = 0; this.ids = []; this.old = []; this.stale = true; this.room = 0; this.meshes = [];
    for (const [k, m] of [[0, material[0]], [2, material[1]]]) if (range[k + 1]) {
      const g = new THREE.InstancedBufferGeometry(); for (const [name, a] of Object.entries(base.attributes)) g.setAttribute(name, a); g.setIndex(base.index); g.setDrawRange(range[k], range[k + 1]); g.instanceCount = 0; g.boundingSphere = EVERYWHERE;
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.layers.enable(1); if (k) mesh.renderOrder = 2.1; if (shape === 'shadow') { mesh.layers.disable(1); mesh.renderOrder = -1; }
      this.meshes.push(mesh); mesh.userData.part = k; view.scene.add(mesh);
    }
    this.grow(4);
  }
  grow(n) {
    while (this.room < n) this.room = this.room ? this.room * 2 : 4;
    this.data = new Float32Array(this.room * P); this.buffer = new THREE.InstancedInterleavedBuffer(this.data, P).setUsage(THREE.DynamicDrawUsage); this.stale = true;
    for (const m of this.meshes) for (const [name, at] of ATTRIBUTES) m.geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, 4, at));
  }
  begin() { this.n = 0; this.moved = false; }
  add(id, moved) { this.ids[this.n++] = id; if (moved) this.moved = true; }
  // fill(id, data, offset)
  end(fill) {
    const { n, ids, old } = this; let same = !this.stale && !this.moved && n === this.was;
    for (let i = 0; i < n && same; i++) if (ids[i] !== old[i]) same = false;
    if (!same && n) {
      if (n > this.room) this.grow(n);
      for (let i = 0; i < n; i++) { fill(ids[i], this.data, i * P); old[i] = ids[i]; }
      this.buffer.clearUpdateRanges(); this.buffer.addUpdateRange(0, n * P); this.buffer.needsUpdate = true; this.stale = false;
    }
    this.was = n;
    for (const m of this.meshes) { m.visible = n > 0; m.geometry.instanceCount = n; }
  }
  dispose(scene) { for (const m of this.meshes) { scene.remove(m); m.geometry.dispose(); } }
}

export class CraftView {
  constructor(scene, share) { this.scene = scene; this.share = share; this.models = new Map(); this.list = []; this.shadows = null; this.blocks = []; this.warm = []; this.cold = null; this.bare = false; this.only = null; }   // (only: this level of detail and no other: tools/audit-page.js)
  // the model of a key; made if it is not there yet (`ask(key)`)
  model(key, ask) {
    let m = this.models.get(key);
    if (!m) {
      const b = boundsOf(key); m = { key, ready: false, lost: false, slot: 0, batches: [null, null, null, null], r: .5 * Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]), mid: [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2] };
      this.models.set(key, m); this.list.push(m); ask(key);
    }
    return m;
  }
  // a block's props have come: c.props (PROP_FLOATS each), c.crafts (their keys)
  add(c, ask) { c.kinds = c.crafts.map((k) => this.model(k, ask)); const n = c.props.length / P; c.tiers = new Uint8Array(n).fill(9); c.stir = new Uint8Array(n); }
  ready(c) { return !c.kinds || c.kinds.every((m) => m.ready || m.lost); }
  arrive(d) {
    const m = this.models.get(d.key); if (!m || m.ready) return;
    const g = new THREE.BufferGeometry(), put = (name, a, n, norm) => g.setAttribute(name, new THREE.BufferAttribute(a, n, norm).onUpload(release));
    put('position', d.pos, 4, false); put('normal', d.nor, 4, true); put('aUv', d.uv, 2, false); put('aPaint', d.paint, 4, true); put('aKind', d.kind, 4, false);
    g.setIndex(new THREE.BufferAttribute(d.index, 1).onUpload(release));
    m.base = g; m.ranges = d.ranges; m.real = d.bounds; m.slot = this.share.take(d); m.ready = true;
    this.warm.push(this.batch(m, 3));   // (on the GPU before it is wanted: ahead.js, and `look`)
  }
  lose(key) { const m = this.models.get(key); if (m) m.lost = true; }
  batch(m, l) { return m.batches[l] ||= new Batch(this, m.base, m.ranges[l][1] + m.ranges[l][3] ? m.ranges[l] : [0, 3, 0, 0], [this.share.solid, this.share.clear]); }

  // What is drawn of it for this picture: that of `blocks`, seen by `camera`, no further than `limit` (m)
  look(camera, blocks, limit = Infinity) {
    const { x, y, z } = camera.position, e = camera.matrixWorld.elements, fl = Math.hypot(e[8], e[10]), fx = -e[8] / (fl || 1), fz = -e[10] / (fl || 1), wide = Math.min(1.35, Math.atan(1 / camera.projectionMatrix.elements[0]) + .3), level = fl > .75, cos = Math.cos(wide), sin = Math.sin(wide);
    if (this.cold) { for (const m of this.cold.meshes) { m.geometry.setDrawRange(this.cold.range[m.userData.part], this.cold.range[m.userData.part + 1]); m.visible = false; } this.cold.stale = true; this.cold = null; }
    for (const m of this.list) for (const b of m.batches) b?.begin();
    const shade = this.shadows ||= this.floor(); shade.begin(); this.blocks.length = 0; this.count = 0;
    if (!this.bare) for (const c of blocks) {
      if (!c.props?.length) continue;
      const at = this.blocks.push(c) - 1, D = c.props;
      for (let i = 0, o = 0; o < D.length; i++, o += P) {
        const m = c.kinds[D[o + 8]]; if (!m.ready) continue;
        const dx = D[o] - x, dy = D[o + 1] + m.mid[1] - y, dz = D[o + 2] - z, d = Math.hypot(dx, dy, dz), r = m.r * D[o + 7], near = Math.max(0, d - r * .8);
        if (near > limit || r < d * .0028) continue;   // (three pixels)
        let l = c.tiers[i]; if (l > 3 || near > LODS[l].far * KEEP || (l && near < LODS[l - 1].far)) { l = 0; while (near > LODS[l].far) l++; c.tiers[i] = l; }
        if (this.only !== null) l = this.only;
        // (what is beside or behind the lens; of what is far there is so little that it can stay)
        if (l < 2 && level && d > r + .3) { const f = dx * fx + dz * fz, s = Math.abs(dz * fx - dx * fz); if (f * sin - s * cos < -r - .2) continue; }
        const id = at * 65536 + i, k = m.ranges[l]; this.count++;
        if (k[1] + k[3]) this.batch(m, l).add(id, c.stir[i]);
        if (D[o + 27] && near < SHADOWS) shade.add(id, c.stir[i]);
      }
    }
    // (an id says which block it is by its place among those seen: the same number may be another next time, so it is told apart by the block's own)
    const fill = (id, to, q) => { const c = this.blocks[Math.floor(id / 65536)], o = (id % 65536) * P, m = c.kinds[c.props[o + 8]]; for (let k = 0; k < 3; k++) to[q + k] = c.props[o + k]; to[q + 3] = c.props[o + 7]; for (let k = 0; k < 4; k++) to[q + 4 + k] = c.props[o + 3 + k]; to[q + 8] = c.props[o + 9]; to[q + 9] = c.props[o + 10]; to[q + 10] = c.props[o + 11]; to[q + 11] = m.slot; for (let k = 12; k < P; k++) to[q + k] = c.props[o + k]; };
    const seen = this.blocks.map((c) => (c.uid ||= ++uids)).join(); if (seen !== this.seen) { this.seen = seen; for (const m of this.list) for (const b of m.batches) if (b) b.stale = true; shade.stale = true; }
    // (a few that could be simpler are drawn with those that cannot, when that is less work than drawing them by themselves)
    for (const m of this.list) for (let l = 2; l >= 0; l--) { const a = m.batches[l], b = m.batches[l + 1]; if (a?.n && b?.n && b.n * (m.ranges[l][1] + m.ranges[l][3] - m.ranges[l + 1][1] - m.ranges[l + 1][3]) < CALL) { for (let i = 0; i < b.n; i++) a.add(b.ids[i], b.moved); b.n = 0; } }
    for (const m of this.list) for (const b of m.batches) b?.end(fill);
    shade.end(fill);
    for (const c of this.blocks) if (c.stirred) { c.stir.fill(0); c.stirred = false; }
    // something nobody has seen yet, a triangle of it: behind something, or it would not be hidden
    const w = this.warm.shift(); if (w && !w.n) { this.cold = w; for (const m of w.meshes) { m.geometry.setDrawRange(0, 3); m.geometry.instanceCount = 1; m.visible = true; } }
  }
  floor() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, -.5, -.5, 0, .5, .5, 0, .5, .5, 0, -.5], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    return new Batch(this, g, [0, 6, 0, 0], [this.share.shadow, null], 'shadow');
  }
  // in a mirror: one level simpler, and nothing that is small or from 9 m off, which a floor gives back as a smear (chunks.js `coarse`)
  coarse(on) {
    for (const m of this.list) for (const [l, b] of m.batches.entries()) if (b?.n) for (const q of b.meshes) {
      const r = on ? m.ranges[Math.min(3, l + 1)] : b.range, k = q.userData.part;
      q.geometry.setDrawRange(r[k], r[k + 1]); q.visible = !on || (m.r > SMALL && l < 2 && r[k + 1] > 0 && !k);
    }
  }
  clear() {
    for (const m of this.list) { for (const b of m.batches) b?.dispose(this.scene); m.base?.dispose(); if (m.ready) this.share.give(m.slot); }
    this.shadows?.dispose(this.scene); this.shadows = null; this.models.clear(); this.list.length = 0; this.warm.length = 0; this.cold = null; this.seen = '';
  }
}
let uids = 0;
