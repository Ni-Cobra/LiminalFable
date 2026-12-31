// Where the crafted props of a level are kept on the GPU (crafted-view.js draws them): the triangles of every model one after another in one set of buffers, everything
// that stands about in one texture, and in another who is drawn this time. So all of them can be drawn with one call: which model a corner belongs to is written
// in the corner itself (`aPos.w`), which of the things in sight it is drawn for follows from that and from gl_InstanceID (`find` in crafted-material.js).
import * as THREE from 'three';
import { ROW, TABLE } from './crafted-material.js';

export const WORDS = 12;                      // how many numbers of 32 bits one thing is
const CORNERS = 65536, INDICES = 196608;      // the buffers grow by this much at a time (1.5 and 0.8 MB)
const half = THREE.DataUtils.toHalfFloat, EVERYWHERE = new THREE.Sphere(new THREE.Vector3(), 1e9);

// Room for `size` of something, given away in stretches and taken back
export class Space {
  constructor(size) { this.size = size; this.used = 0; this.gaps = size ? [[0, size]] : []; }
  take(n) { const k = this.gaps.findIndex((g) => g[1] >= n); if (k < 0) return -1; const g = this.gaps[k], at = g[0]; g[0] += n; g[1] -= n; if (!g[1]) this.gaps.splice(k, 1); this.used += n; return at; }
  give(at, n) { this.back(at, n); this.used -= n; }
  back(at, n) {
    const G = this.gaps; let k = 0; while (k < G.length && G[k][0] < at) k++;
    G.splice(k, 0, [at, n]);
    for (const i of [k, k - 1]) if (i >= 0 && G[i + 1] && G[i][0] + G[i][1] === G[i + 1][0]) { G[i][1] += G[i + 1][1]; G.splice(i + 1, 1); }
  }
  grow(by) { this.back(this.size, by); this.size += by; }
}

// Uploads of our own go past three.js: nothing it has bound may be left changed (what is bound to a VAO belongs to that)
function quietly(gl, f) { const v = gl.getParameter(gl.VERTEX_ARRAY_BINDING); gl.bindVertexArray(null); f(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, null); gl.bindVertexArray(v || null); }
function larger(gl, target, old, was, size) {
  const b = gl.createBuffer(); gl.bindBuffer(target, b); gl.bufferData(target, size, gl.STATIC_DRAW);
  if (old) { gl.bindBuffer(gl.COPY_READ_BUFFER, old); gl.copyBufferSubData(gl.COPY_READ_BUFFER, target, 0, 0, was); gl.bindBuffer(gl.COPY_READ_BUFFER, null); gl.deleteBuffer(old); }
  return b;
}

export class Library {
  constructor(share, meshes) {
    this.share = share; this.gl = share.renderer.getContext(); this.meshes = meshes; this.corners = new Space(0); this.indices = new Space(0); this.pos = this.rest = this.index = null; this.geometry = null;
    this.things = new Space(0); this.words = new Uint32Array(0); this.floats = null; this.wet = []; this.tThings = null; this.more();
    this.where = new Uint16Array(ROW * ROW); this.sent = new Uint16Array(ROW * ROW); this.last = 0; this.tWhere = share.texture(new THREE.DataTexture(null, ROW, ROW, THREE.RedIntegerFormat, THREE.UnsignedShortType));
    this.fit(1, 1);
  }
  get held() { return this.corners.size * 24 + this.indices.size * 4 + this.words.byteLength + this.where.byteLength; }
  get used() { return this.corners.used * 24 + this.indices.used * 4 + this.things.used * WORDS * 4; }

  // ---- the models
  // makes room for a model of so many corners and indices; free(): gives something up that nobody looks at, if there is anything
  fit(n, k, free) {
    const { corners: C, indices: I, gl } = this, fits = (s, n) => s.gaps.some((g) => g[1] >= n);
    while (free && !(fits(C, n) && fits(I, k))) if (!free()) break;
    const c = fits(C, n) ? 0 : Math.ceil(n / CORNERS) * CORNERS, i = fits(I, k) ? 0 : Math.ceil(k / INDICES) * INDICES; if (!c && !i) return;
    // (three.js does not notice when a buffer is another: a new geometry, and what was bound to the old one goes)
    const g = new THREE.BufferGeometry(), old = this.geometry; this.forget(old);
    quietly(gl, () => {
      if (c) { this.pos = larger(gl, gl.ARRAY_BUFFER, this.pos, C.size * 8, (C.size + c) * 8); this.rest = larger(gl, gl.ARRAY_BUFFER, this.rest, C.size * 16, (C.size + c) * 16); C.grow(c); }
      if (i) { this.index = larger(gl, gl.ELEMENT_ARRAY_BUFFER, this.index, I.size * 4, (I.size + i) * 4); I.grow(i); }
    });
    const at = new THREE.GLBufferAttribute(this.pos, gl.SHORT, 4, 2, C.size);
    g.setAttribute('position', at); g.setAttribute('aPos', at); g.setAttribute('aRest', new THREE.GLBufferAttribute(this.rest, gl.UNSIGNED_INT, 4, 4, C.size)); g.index = new THREE.GLBufferAttribute(this.index, gl.UNSIGNED_INT, 1, 4, I.size); g.boundingSphere = EVERYWHERE;
    this.geometry = g; for (const m of this.meshes) m.geometry = g;
  }
  // puts a model there (d: crafted.js `pack`); returns where: { c, n, i, k }: its corners, its indices
  put(slot, d, free) {
    const n = d.pos.length / 4, k = d.index.length, { gl } = this; this.fit(n, k, free);
    const c = this.corners.take(n), i = this.indices.take(k), at = new Uint32Array(k), { ranges: R } = d;
    for (let q = 0; q < k; q++) at[q] = c + d.index[q];
    for (let l = 0; l < 4; l++) for (let q = d.starts[l]; q < d.starts[l + 1]; q++) d.pos[q * 4 + 3] = slot * 4 + l;
    quietly(gl, () => { for (const [t, b, o, a] of [[gl.ARRAY_BUFFER, this.pos, c * 8, d.pos], [gl.ARRAY_BUFFER, this.rest, c * 16, d.rest], [gl.ELEMENT_ARRAY_BUFFER, this.index, i * 4, at]]) { gl.bindBuffer(t, b); gl.bufferSubData(t, o, a); } });
    return { c, n, i, k, ranges: R.map((r) => [r[0] + i, r[1], r[2] + i, r[3]]) };
  }
  take(p) { this.corners.give(p.c, p.n); this.indices.give(p.i, p.k); }

  // ---- the things
  more() {
    const rows = this.things.size / ROW, to = Math.max(8, Math.ceil(rows * 1.5)), old = this.words; this.things.grow((to - rows) * ROW);
    this.words = new Uint32Array(to * ROW * WORDS); this.words.set(old); this.floats = new Float32Array(this.words.buffer);
    this.tThings?.dispose(); this.tThings = this.share.texture(new THREE.DataTexture(null, ROW * 3, to, THREE.RGBAIntegerFormat, THREE.UnsignedIntType)); this.wet = this.things.used ? [[0, rows * ROW]] : [];
  }
  // where n things can be; they are to be written one by one
  room(n) { for (;;) { const at = this.things.take(n); if (at >= 0) { this.wet.push([at, n]); return at; } this.more(); } }
  // thing k: the PROP_FLOATS numbers of D at o; crafted-material.js reads it
  write(k, D, o, slot) {
    const W = this.words, F = this.floats, w = k * WORDS, s = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767) & 65535, t = (v) => Math.round(Math.max(-1, Math.min(1, v)) * 511) & 1023, c = (v) => Math.round(255 * v ** (1 / 2.2));
    F[w] = D[o]; F[w + 1] = D[o + 1]; F[w + 2] = D[o + 2]; W[w + 3] = half(D[o + 7]) | half(D[o + 15]) << 16;
    W[w + 4] = s(D[o + 3]) | s(D[o + 4]) << 16; W[w + 5] = s(D[o + 5]) | s(D[o + 6]) << 16;
    W[w + 6] = c(D[o + 9]) | c(D[o + 10]) << 8 | c(D[o + 11]) << 16 | (slot & 255) << 24; W[w + 7] = c(D[o + 12]) | c(D[o + 13]) << 8 | c(D[o + 14]) << 16 | slot >> 8 << 24;
    W[w + 8] = half(D[o + 16]) | half(D[o + 17]) << 16; W[w + 9] = half(D[o + 18]) | half(D[o + 19]) << 16;
    W[w + 10] = t(D[o + 20]) | t(D[o + 21]) << 10 | t(D[o + 22]) << 20; W[w + 11] = half(D[o + 24]) | half(D[o + 26]) << 16;
  }
  // it has changed
  touch(k) { this.wet.push([k, 1]); }
  // What has been written goes to the GPU, and of `where` the rows that are not as they were (end: how much of it is in use)
  flush(end = 0) {
    const { gl, share } = this;
    for (let [at, n] of this.wet) while (n > 0) {
      const x = at % ROW, w = x || n < ROW ? Math.min(n, ROW - x) : ROW, h = w === ROW ? Math.floor(n / ROW) : 1;
      share.up(this.tThings, [x * 3, Math.floor(at / ROW)], [w * 3, h], this.words.subarray(at * WORDS, (at + w * h) * WORDS)); at += w * h; n -= w * h;
    }
    this.wet.length = 0;
    const W = this.where, S = this.sent, rows = Math.ceil(end / ROW); let from = -1;
    for (let r = 0; r <= rows; r++) {
      let same = true; if (r < rows) for (let k = r * ROW, e = k + ROW; k < e; k++) if (W[k] !== S[k]) { same = false; break; }
      if (!same) { if (from < 0) from = r; } else if (from >= 0) { const a = W.subarray(from * ROW, r * ROW); share.up(this.tWhere, [0, from], [ROW, r - from], a); S.set(a, from * ROW); from = -1; }
    }
  }
  forget(g) { if (g) { g.attributes = {}; g.index = null; g.dispose(); } }   // (the buffers are ours)
  dispose() { const { gl } = this; this.tThings.dispose(); this.tWhere.dispose(); this.forget(this.geometry); quietly(gl, () => { for (const b of [this.pos, this.rest, this.index]) gl.deleteBuffer(b); }); }
}
