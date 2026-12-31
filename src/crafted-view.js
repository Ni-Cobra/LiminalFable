// The crafted props on the main thread: what the workers made of each (crafted.js `craft`), once on the GPU however many there are of it, and which of
// them are drawn, and how finely: every one in the blocks that can be seen, at the level of detail it is near enough for (kit.js LODS). All of a level lie in one
// library (crafted-library.js), so they are three draw calls however many kinds there are: what is solid, what is seen through, the shadows on the floor; and one in a mirror.
// What goes to the GPU for a picture is a list of who is in it, two bytes each, and only the part of it that has changed.
//
// `CraftShare` is what there is once for everything: the materials, their grain (painted by a worker, as it comes), the volumes of occlusion. A `CraftView` is one
// level's; the next level has its own while it is made ready (chunks.js `stage`), and hands it over with all the rest.
import * as THREE from 'three';
import { PROP_FLOATS as P, LODS, VOLUME, boundsOf, pack } from './crafted.js';
import { makeCraftedMaterial, makeShadowMaterial, craftUniforms, SLOTS, SLAB, NSLOTS, TABLE } from './crafted-material.js';
import { Library } from './crafted-library.js';
import { LAYERS, S, paintFinish } from './finishes.js';

const CALL = 1200, SMALL = .32;   // so many triangles are as much work as one more model or level of detail; in a mirror there is nothing SMALL (m, half across), and nothing further than 9 m
const SHADOWS = 19, KEEP = 1.05;   // how far off a thing has a shadow on the floor (m); how much further it must be before it changes back
const EVERYWHERE = new THREE.Sphere(new THREE.Vector3(), 1e9);   // (what is drawn is decided one by one, in `look`)
const BYTES = 500000;   // so much goes up in a frame, or little more

export class CraftShare {
  constructor(uniforms) {
    this.uniforms = { ...uniforms, ...craftUniforms() };
    this.solid = makeCraftedMaterial(this.uniforms); this.clear = makeCraftedMaterial(this.uniforms, { clear: true }); this.shadow = makeShadowMaterial(this.uniforms);
    this.table = new THREE.DataTexture(new Float32Array(NSLOTS * 2 * 4), NSLOTS, 2, THREE.RGBAFormat, THREE.FloatType); this.table.needsUpdate = true; this.uniforms.uModels.value = this.table;
    this.free = Array.from({ length: NSLOTS - 1 }, (_, i) => NSLOTS - 1 - i);   // (0 is the shadows')
    this.jobs = []; this.views = new Set(); this.occ = null; this.slabs = 0;
    this.wet = []; this.next = 0; this.left = LAYERS.length; this.worker = null; this.alone = false;
  }
  get done() { return this.left === 0; }
  // a number for one more model, or 0
  slot() { let s = this.free.pop(); if (!s) { for (const v of this.views) if (v.release()) break; s = this.free.pop(); } return s || 0; }
  give(slot) { this.free.push(slot); this.free.sort((a, b) => b - a); }   // (the lowest first: the volumes take no more room than they must)
  // a texture whose contents come later, a part at a time (`up`)
  texture(t) { t.minFilter = t.magFilter = THREE.NearestFilter; return this.empty(t); }
  empty(t) { t.source.dataReady = false; t.needsUpdate = true; this.renderer.initTexture(t); return t; }
  // Once a frame: what has come goes up, a little at a time (hurry: more of it)
  step(renderer, hurry) {
    this.renderer = renderer; const u = this.uniforms;
    if (!this.grain) {
      const g = this.grain = new THREE.DataArrayTexture(null, S, S, LAYERS.length); g.format = THREE.RGBAFormat; g.wrapS = g.wrapT = THREE.RepeatWrapping; g.minFilter = THREE.LinearMipmapLinearFilter; g.magFilter = THREE.LinearFilter; g.generateMipmaps = true; g.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
      u.uGrain.value = this.empty(g); this.deepen(1);
    }
    for (const v of this.views) v.open();
    for (let n = hurry ? 8 * BYTES : BYTES; n > 0 && this.jobs.length;) { const { view, m, d } = this.jobs.shift(); n -= view.put(m, d); }
    for (const v of this.views) if (v !== this.seen) v.library.flush();
    this.paint();
    for (let n = hurry ? 3 : 1; n > 0 && this.wet.length; n--) { const { layer, data } = this.wet.shift(); this.up(this.grain, [0, 0, layer], [S, S, 1], data); if (--this.left === 0) this.up(this.grain); }
  }
  // the volumes: a slab of SLAB of them at a time (4 MB). A deeper texture is another one, and what was in the old one is copied over
  deepen(n) {
    if (n <= this.slabs) return;
    const t = new THREE.Data3DTexture(null, SLOTS[0] * VOLUME, SLOTS[1] * VOLUME, n * VOLUME), old = this.occ; t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; this.empty(t);
    if (old) {
      const r = this.renderer, gl = r.getContext(), was = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb); r.state.bindTexture(gl.TEXTURE_3D, r.properties.get(t).__webglTexture);
      for (let z = 0; z < this.slabs * VOLUME; z++) { gl.framebufferTextureLayer(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, r.properties.get(old).__webglTexture, 0, z); gl.copyTexSubImage3D(gl.TEXTURE_3D, 0, 0, 0, z, 0, 0, SLOTS[0] * VOLUME, SLOTS[1] * VOLUME); }
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, was || null); gl.deleteFramebuffer(fb); r.state.unbindTexture(); old.dispose();
    }
    this.occ = t; this.slabs = n; this.uniforms.uOcc.value = t; this.uniforms.uSlabs.value = n;
  }
  // how large it is, and how dark in it
  tell(slot, d) {
    const D = this.table.image.data, b = d.box; for (let k = 0; k < 3; k++) { D[slot * 4 + k] = b[k]; D[(NSLOTS + slot) * 4 + k] = 1 / (b[k + 3] - b[k]); } D[slot * 4 + 3] = d.unit; this.table.needsUpdate = true;
    this.deepen(Math.floor(slot / SLAB) + 1); this.up(this.occ, [slot % SLOTS[0], Math.floor(slot / SLOTS[0]) % SLOTS[1], Math.floor(slot / SLAB)].map((v) => v * VOLUME), [VOLUME, VOLUME, VOLUME], d.ao);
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
    const r = this.renderer, gl = r.getContext(), kind = tex.isData3DTexture ? gl.TEXTURE_3D : tex.isDataArrayTexture ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D;
    r.state.bindTexture(kind, r.properties.get(tex).__webglTexture);
    if (at) {
      for (const [k, v] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_ALIGNMENT, 1]]) gl.pixelStorei(k, v);
      const { format: f } = tex, as = f === THREE.RGFormat ? gl.RG : f === THREE.RedIntegerFormat ? gl.RED_INTEGER : f === THREE.RGBAIntegerFormat ? gl.RGBA_INTEGER : gl.RGBA, of = data instanceof Uint32Array ? gl.UNSIGNED_INT : data instanceof Uint16Array ? gl.UNSIGNED_SHORT : gl.UNSIGNED_BYTE;
      if (kind === gl.TEXTURE_2D) gl.texSubImage2D(kind, 0, ...at, ...size, as, of, data); else gl.texSubImage3D(kind, 0, ...at, ...size, as, of, data);
    } else gl.generateMipmap(kind);
    r.state.unbindTexture();
  }
}

// A mesh that is many draws of one geometry in one call (WEBGL_multi_draw; three.js makes them one by one where there is none). three.js knows such a mesh as a BatchedMesh, whose own way
// of keeping what is in it is not ours: only the lists are, of where each draw begins (bytes), how many indices it has and how many times it is drawn
class Many extends THREE.Mesh {
  constructor(material, geometry) {
    super(geometry, material); this.isBatchedMesh = true; this._matricesTexture = this._indirectTexture = this._colorsTexture = this.colorTexture = null; this.frustumCulled = false; this.matrixAutoUpdate = false; this.visible = false;
    this.lists = [0, 1].map(() => ({ from: new Int32Array(TABLE), long: new Int32Array(TABLE), often: new Int32Array(TABLE), n: 0 })); this.use(0);
  }
  // 0: the picture's, 1: the mirrors'
  // (no longer than they are full: where there is no multi-draw, three.js goes to the end of them)
  use(k) { const l = this.lists[k], { n } = l; this._multiDrawStarts = l.from.subarray(0, n); this._multiDrawCounts = l.long.subarray(0, n); this._multiDrawInstances = l.often.subarray(0, n); this._multiDrawCount = n; this.visible = n > 0; }
  add(k, from, long, often) { if (!long) return; const l = this.lists[k], i = l.n++; l.from[i] = from * 4; l.long[i] = long; l.often[i] = often; }
}

export class CraftView {
  constructor(scene, share) {
    this.scene = scene; this.share = share; this.models = new Map(); this.list = []; this.library = null; this.meshes = []; this.shade = null; this.bare = false; this.only = null; this.count = 0;   // (only: this level of detail and no other: tools/audit-page.js)
    this.waiting = [];   // blocks whose things are not written down yet (there is no GPU before the first frame)
    this.often = new Int32Array(TABLE); this.next = new Int32Array(TABLE); this.what = new Uint16Array(4096); this.who = new Uint16Array(4096); this.dark = new Uint16Array(4096);
  }
  // everything there is on the GPU for it (CraftShare.step)
  open() {
    if (this.library) return;
    const { share, scene } = this, u = share.uniforms;
    this.meshes = [new Many(share.solid), new Many(share.clear)]; this.meshes[1].renderOrder = 2.1; for (const m of this.meshes) m.layers.enable(1);
    this.library = new Library(share, this.meshes); if (!u.uWhere.value) this.current();
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, -.5, -.5, 0, .5, .5, 0, .5, .5, 0, -.5], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; g.boundingSphere = EVERYWHERE;
    const s = this.shade = new THREE.Mesh(g, share.shadow); s.frustumCulled = false; s.matrixAutoUpdate = false; s.visible = false; s.renderOrder = -1;
    scene.add(...this.meshes, s);
    for (const c of this.waiting) this.write(c); this.waiting.length = 0;
  }
  current() { const u = this.share.uniforms; u.uWhere.value = this.library.tWhere; u.uThings.value = this.library.tThings; this.share.seen = this; }
  // the model of a key; made if it is not there yet (`ask(key)`)
  model(key, ask) {
    let m = this.models.get(key);
    if (!m) {
      const slot = this.share.slot(), b = boundsOf(key); if (!slot) console.warn('more kinds of props than there is room for: ' + key);
      m = { key, slot, ready: false, lost: !slot, at: null, blocks: 0, r: .5 * Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]), mid: [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2] };
      if (slot) { this.models.set(key, m); this.list.push(m); ask(key); }   // (else: asked for again with the next block)
    }
    return m;
  }
  // a block's props have come: c.props (PROP_FLOATS each), c.crafts (their keys)
  add(c, ask) {
    this.share.views.add(this);
    c.kinds = c.crafts.map((k) => this.model(k, ask)); for (const m of c.kinds) m.blocks++;
    const n = c.props.length / P; c.tiers = new Uint8Array(n).fill(9); c.stir = new Uint8Array(n); c.first = -1;
    if (this.library) this.write(c); else this.waiting.push(c);
  }
  write(c) { const L = this.library, n = c.tiers.length; c.first = L.room(n); for (let i = 0; i < n; i++) L.write(c.first + i, c.props, i * P, c.kinds[c.props[i * P + 8]].slot); }
  // ... and has gone. A model that stands nowhere any more stays until its room is wanted
  remove(c) {
    if (!c.kinds) return;
    for (const m of c.kinds) m.blocks--; if (c.first >= 0) this.library.things.give(c.first, c.tiers.length); else this.waiting = this.waiting.filter((w) => w !== c); c.kinds = null;
  }
  release() { const k = this.list.findIndex((m) => m.ready && m.blocks <= 0); if (k < 0) return false; const [m] = this.list.splice(k, 1); this.models.delete(m.key); this.library.take(m.at); this.share.give(m.slot); return true; }
  ready(c) { return !c.kinds || c.kinds.every((m) => m.ready || m.lost); }
  arrive(d) { const m = this.models.get(d.key); if (!m || m.ready || m.came) return; m.came = true; this.share.jobs.push({ view: this, m, d: d.rest ? d : pack(d) }); }
  // onto the GPU (CraftShare.step); returns how many bytes that is
  put(m, d) { m.at = this.library.put(m.slot, d, () => this.release()); m.real = d.bounds; this.share.tell(m.slot, d); m.ready = true; return d.pos.byteLength + d.rest.byteLength + d.index.byteLength + d.ao.byteLength; }
  lose(key) { const m = this.models.get(key); if (m) m.lost = true; }

  // What is drawn of it for this picture: that of `blocks`, seen by `camera`, no further than `limit` (m)
  look(camera, blocks, limit = Infinity) {
    const { library: L, often, next, list } = this; this.count = 0; if (!L) return;
    const { x, y, z } = camera.position, e = camera.matrixWorld.elements, fl = Math.hypot(e[8], e[10]), fx = -e[8] / (fl || 1), fz = -e[10] / (fl || 1), wide = Math.min(1.35, Math.atan(1 / camera.projectionMatrix.elements[0]) + .3), level = fl > .75, cos = Math.cos(wide), sin = Math.sin(wide);
    for (const m of list) for (let l = 0, k = m.slot * 4; l < 4; l++) often[k + l] = 0;
    let n = 0, dark = 0;
    if (!this.bare) for (const c of blocks) {
      if (!c.kinds) continue;
      const D = c.props, { kinds, tiers, first } = c;
      if (c.stirred) { for (let i = 0; i < c.stir.length; i++) if (c.stir[i]) { L.write(first + i, D, i * P, kinds[D[i * P + 8]].slot); L.touch(first + i); c.stir[i] = 0; } c.stirred = false; }
      if (n + tiers.length > this.what.length) { const to = 2 * (n + tiers.length); for (const k of ['what', 'who', 'dark']) { const a = new Uint16Array(to); a.set(this[k]); this[k] = a; } }
      const { what, who } = this;
      for (let i = 0, o = 0; o < D.length; i++, o += P) {
        const m = kinds[D[o + 8]]; if (!m.ready) continue;
        const dx = D[o] - x, dy = D[o + 1] + m.mid[1] - y, dz = D[o + 2] - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), r = m.r * D[o + 7], near = Math.max(0, d - r * .8);
        if (near > limit || r < d * .0028) continue;   // (three pixels)
        let l = tiers[i]; if (l > 3 || near > LODS[l].far * KEEP || (l && near < LODS[l - 1].far)) { l = 0; while (near > LODS[l].far) l++; tiers[i] = l; }
        if (this.only !== null) l = this.only;
        // (what is beside or behind the lens)
        if (level && d > r + .3) { const f = dx * fx + dz * fz, s = Math.abs(dz * fx - dx * fz); if (f * sin - s * cos < -r - .2) continue; }
        what[n] = m.slot * 4 + l; who[n++] = first + i; often[m.slot * 4 + l]++;
        if (D[o + 27] && near < SHADOWS) this.dark[dark++] = first + i;
      }
    }
    // (a few that could be simpler are drawn with those that cannot, when that is less work than drawing them by themselves)
    const W = L.where, [solid, clear] = this.meshes; for (const q of [solid, clear]) for (const s of q.lists) s.n = 0;
    let at = 0; for (let l = 0; l < 4; l++) next[l] = 0;
    W[0] = 0; W.set(this.dark.subarray(0, dark), TABLE); at = dark;   // (the shadows are the things of slot 0)
    for (const m of list) if (m.ready) {
      const R = m.at.ranges, k = m.slot * 4;
      for (let l = 2; l >= 0; l--) if (often[k + l] && often[k + l + 1] && often[k + l + 1] * (R[l][1] + R[l][3] - R[l + 1][1] - R[l + 1][3]) < 3 * CALL) { often[k + l] += often[k + l + 1]; often[k + l + 1] = -1; }
      for (let l = 0; l < 4; l++) { const q = often[k + l]; if (q < 0) next[k + l] = -1; else if (q) { W[k + l] = next[k + l] = at; at += q; } }
    }
    for (let i = 0; i < n; i++) { let k = this.what[i]; while (next[k] < 0) k--; W[TABLE + next[k]++] = this.who[i]; }
    // (what is near first: it hides what is behind it. What is seen through the other way round)
    for (let l = 0; l < 4; l++) for (const m of list) { const q = often[m.slot * 4 + l]; if (q > 0) solid.add(0, m.at.ranges[l][0], m.at.ranges[l][1], q); }
    for (let l = 3; l >= 0; l--) for (const m of list) { const q = often[m.slot * 4 + l]; if (q > 0) clear.add(0, m.at.ranges[l][2], m.at.ranges[l][3], q); }
    // In a mirror: one level simpler, and nothing that is small or from 9 m off, which a floor gives back as a smear
    for (let l = 0; l < 2; l++) for (const m of list) { const q = often[m.slot * 4 + l]; if (q > 0 && m.r > SMALL) solid.add(1, m.at.ranges[l + 1][0], m.at.ranges[l + 1][1], q); }
    solid.use(0); clear.use(0); this.shade.geometry.instanceCount = dark; this.shade.visible = dark > 0; this.count = n;
    L.flush(TABLE + at); this.current();
  }
  // for a mirror, and back (chunks.js `coarse`)
  coarse(on) { if (!this.library) return; this.meshes[0].use(on ? 1 : 0); this.meshes[1].use(on ? 1 : 0); this.share.uniforms.uFiner.value = on ? 1 : 0; }
  // figures for ?stats=1, and for whoever makes props
  report() {
    const { list, library: L, share } = this, of = (m, k = 0) => m?.lists[k].often.subarray(0, m.lists[k].n).reduce((s, q, i) => s + q * m.lists[k].long[i] / 3, 0) || 0, most = [];
    for (const m of list) if (m.ready) { let t = 0, n = 0; for (let l = 0; l < 4; l++) { const q = Math.max(0, this.often[m.slot * 4 + l]); n += q; t += q * (m.at.ranges[l][1] + m.at.ranges[l][3]) / 3; } if (t) most.push([m.key, t, n]); }
    most.sort((a, b) => b[1] - a[1]);
    return { count: this.count, triangles: of(this.meshes[0]) + of(this.meshes[1]), mirrored: of(this.meshes[0], 1), parts: (this.meshes[0]?.lists[0].n || 0) + (this.meshes[1]?.lists[0].n || 0), calls: this.meshes.filter((m) => m.lists[0].n).length + (this.shade?.visible ? 1 : 0), most,
      models: list.length, idle: list.filter((m) => m.blocks <= 0).length, slots: NSLOTS - 1 - share.free.length, of: NSLOTS - 1, used: (L?.used || 0) / 1e6, held: (L?.held || 0) / 1e6, volumes: share.slabs * SLAB * VOLUME ** 3 * 2 / 1e6 };
  }
  clear() {
    const { share } = this; share.jobs = share.jobs.filter((j) => j.view !== this); share.views.delete(this); if (share.seen === this) share.seen = null;
    for (const m of this.list) share.give(m.slot);
    if (this.library) { for (const m of [...this.meshes, this.shade]) this.scene.remove(m); this.shade.geometry.dispose(); const u = share.uniforms; if (u.uWhere.value === this.library.tWhere) u.uWhere.value = u.uThings.value = null; this.library.dispose(); }
    this.library = this.shade = null; this.meshes = []; this.waiting = []; this.models.clear(); this.list.length = 0; this.count = 0;
  }
}
