// The props that are modelled and not put together out of boxes (docs/models.md). Pure: which there are, how one is asked for, and how it is made into triangles.
//
// A recipe:
//   name: {
//     size: [w, h, d],            how much room it takes (m), from the floor up round the origin; or a function of (w, d, h, shape), or six numbers [x0, y0, z0, x1, y1, z1]
//     shapes: 3,                  how many different ones there are (`shape` in make: 0, 1, 2). Every one costs memory: 2 to 4
//     sized: true,                it is made to the measure it is asked for (w, d, h in make). Without it they are all as large as they are
//     dress(r) { return [a, b] }, the one or two colours one of them has: what is made `of(..., { tint: 1 })` takes the first, tint 2 the second. These cost nothing: be generous
//     split(r, { w, d, h }, shape) { return [[x, z, yaw, shape, w, d, h, name], ...] },   what is really a row of them: where each one stands (and which it is, how large, and, if it is
//                                  another prop, which). Never make one long one
//     with(r, { w, d, h }, shape) { return [[name, x, y, z, yaw, shape], ...] },   what comes with it, each a crafted prop of its own (what stands on a desk)
//     balls(r, { w, d, h }, shape) { return [[x, y, z, across, colour, finish], ...] },   balls that lie in or on it: drawn by the pixel as balls are (materials.js), not modelled
//     make(k, { shape, w, d, h, r }) { ... },   what it is made of, with the kit (kit.js). r: always the same for the same shape
//   }
import { Kit, LODS } from './kit.js';
import { makeRng } from './rng.js';
import { occlude, N } from './occlusion.js';
import { OFFICE } from './craft-office.js';
import { POOL } from './craft-pool.js';
import { SHOPS } from './craft-shops.js';
import { SPORT } from './craft-sport.js';
import { DESKTOP } from './craft-desktop.js';
import { LIVED } from './craft-lived.js';
import { ROOMS } from './craft-rooms.js';
import { WORKS } from './craft-works.js';
import { TABLES } from './craft-tables.js';
import { SHELVES } from './craft-shelves.js';
import { CLOTHES } from './craft-clothes.js';
import { HOME } from './craft-home.js';
import { GOODS } from './craft-goods.js';
import { WEIGHTS } from './craft-weights.js';
import { HALL } from './craft-hall.js';
import { CHANGING } from './craft-changing.js';

export const CRAFTED = { ...OFFICE, ...DESKTOP, ...LIVED, ...ROOMS, ...WORKS, ...POOL, ...SHOPS, ...SPORT, ...TABLES, ...SHELVES, ...CLOTHES, ...HOME, ...GOODS, ...WEIGHTS, ...HALL, ...CHANGING };
// `round` of a part that is a whole prop: emit(x, y, z, scale, second colour, seed, first colour, key, yaw, pitch, WHOLE, local)
export const WHOLE = 3;
export const PROP_FLOATS = 28;   // of one in a block: where [0..2], how it is turned [3..6], scale [7], which [8], colours [9..11] [12..14], seed [15], light [16..19], where that is from [20..22], floor [23], how the light changes along x, y, z [24..26], is it on the floor [27]

export const isCrafted = (name) => Object.hasOwn(CRAFTED, name);
const cm = (v) => Math.round(v * 100) / 100;
// Puts one there. The same arguments as `model` (models.js), and `emit` turns and moves it as it does a box
export function put(name, w, d, h, r, emit, shape = null) {
  const c = CRAFTED[name], any = (c) => (c.shapes > 1 ? r.int(0, c.shapes - 1) : 0), dressed = (c, n) => (c.dress ? c.dress(r, n) : []);
  const one = (name, n, [a = 0xffffff, b = 0xffffff], x, y, z, yaw, w, d, h) => emit(x, y, z, 1, b, r(), a, CRAFTED[name].sized ? `${name}|${n}|${cm(w)}|${cm(d)}|${cm(h)}` : `${name}|${n}`, yaw, 0, WHOLE);
  const n = shape ?? any(c), colours = dressed(c, n);
  if (c.split) for (const [x, z, yaw, k = n, W = w, D = d, H = h, other] of c.split(r, { w, d, h }, n)) one(other || name, k, other ? dressed(CRAFTED[other], k) : colours, x, 0, z, yaw, W, D, H);
  else one(name, n, colours, 0, 0, 0, 0, w, d, h);
  for (const [x, y, z, D, colour, mat] of c.balls?.(r, { w, d, h }, n) || []) emit(x, y, z, D, D, D, colour, mat, r.range(-Math.PI, Math.PI), r.range(-Math.PI, Math.PI), 2);
  for (const [other, x, y, z, yaw = 0, which] of c.with?.(r, { w, d, h }, n) || []) { const k = which ?? any(CRAFTED[other]); one(other, k, dressed(CRAFTED[other], k), x, y, z, yaw, w, d, h); }
}
const known = new Map();
// how far it reaches: [x0, y0, z0, x1, y1, z1]
export function boundsOf(key) {
  let b = known.get(key);
  if (!b) { const [name, shape, w, d, h] = key.split('|'), { size } = CRAFTED[name], s = typeof size === 'function' ? size(+w, +d, +h, +shape) : size; b = s.length === 6 ? s : [-s[0] / 2, 0, -s[2] / 2, s[0] / 2, s[1], s[2] / 2]; known.set(key, b); }
  return b;
}

// Everything the GPU needs of one of them. The levels of detail lie one after the other: ranges: [first index, how many, first of what is seen through, how many] of each
export function craft(key) {
  const [name, shape, w, d, h] = key.split('|'), recipe = CRAFTED[name], kits = [], memo = {}; let seed = 7; for (const c of key) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
  for (let lod = 0; lod < LODS.length; lod++) { const r = makeRng(seed), k = new Kit(lod, r); k.memo = memo; recipe.make(k, { shape: +shape, w: +w, d: +d, h: +h, r }); kits.push(k); }
  const corners = kits.map((k) => k.pos.length / 3), n = corners.reduce((a, b) => a + b, 0), count = kits.reduce((a, k) => a + k.tri.length + k.clear.length, 0);
  let far = .01; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const k of kits) for (let i = 0; i < k.pos.length; i++) { const v = k.pos[i]; far = Math.max(far, Math.abs(v)); if (v < lo[i % 3]) lo[i % 3] = v; if (v > hi[i % 3]) hi[i % 3] = v; }
  const unit = far / 32767, pos = new Int16Array(n * 4), nor = new Int8Array(n * 4), uv = new Int16Array(n * 2), paint = new Uint8Array(n * 4), kind = new Uint8Array(n * 4), index = n < 65536 ? new Uint16Array(count) : new Uint32Array(count), ranges = [];
  let c = 0, o = 0;
  for (const [l, k] of kits.entries()) {
    for (let i = 0; i < corners[l]; i++) {
      for (let q = 0; q < 3; q++) { pos[(c + i) * 4 + q] = Math.round(k.pos[i * 3 + q] / unit); nor[(c + i) * 4 + q] = Math.round(127 * k.nor[i * 3 + q]); }
      for (let q = 0; q < 2; q++) uv[(c + i) * 2 + q] = Math.max(-32768, Math.min(32767, Math.round(k.uv[i * 2 + q] * 2048)));
    }
    paint.set(k.paint, c * 4); kind.set(k.kind, c * 4);
    const r = [o, k.tri.length, o + k.tri.length, k.clear.length];
    for (const t of k.tri) index[o++] = c + t; for (const t of k.clear) index[o++] = c + t;
    ranges.push(r); c += corners[l];
  }
  const from = kits[1].tri.length ? kits[1] : kits[0], ao = occlude(from.pos, from.tri, [...lo, ...hi]);
  return { key, corners, pos, nor, uv, paint, kind, index, ranges, unit, bounds: [...lo, ...hi], box: ao.box, ao: ao.data };
}
// The same as it lies on the GPU (crafted-library.js), 24 bytes a corner: `pos`, whose fourth number is for whoever puts it there, and `rest`, four numbers of 32 bits: the normal and the finish; the
// texture; the paint; tint, gloss and grime. starts: the first corner of every level of detail, and the end
export function pack(m) {
  const n = m.pos.length / 4, rest = new Uint8Array(n * 16), nor = new Uint8Array(m.nor.buffer), uv = new Uint8Array(m.uv.buffer), { paint, kind } = m, starts = [];
  for (let i = 0, o = 0; i < n; i++, o += 16) { const a = i * 4; rest[o] = nor[a]; rest[o + 1] = nor[a + 1]; rest[o + 2] = nor[a + 2]; rest[o + 3] = kind[a]; for (let k = 0; k < 4; k++) { rest[o + 4 + k] = uv[a + k]; rest[o + 8 + k] = paint[a + k]; } rest[o + 12] = kind[a + 1]; rest[o + 13] = kind[a + 2]; rest[o + 14] = kind[a + 3]; }
  let at = 0; for (const c of m.corners) { starts.push(at); at += c; } starts.push(at);
  return { key: m.key, pos: m.pos, rest: new Uint32Array(rest.buffer), index: m.index, ranges: m.ranges, starts, unit: m.unit, bounds: m.bounds, box: m.box, ao: m.ao };
}
export const buffersOf = (m) => [m.pos, m.rest, m.index, m.ao].map((a) => a.buffer);
export { N as VOLUME, LODS };
