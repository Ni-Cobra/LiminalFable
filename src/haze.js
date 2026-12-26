// The haze: one thing, the same for all that is drawn. How much of it there is goes by the distance alone, and how bright it is by
// the light there is in the air on the way there, never by the light of what stands in it. So at one place and one distance a wall, a prop,
// the water and a lamp go to the same colour, whatever they are made of and however they are lit, and nothing stands out of it.
//
// `AirLight` is that light of the air: for every 4 m of it one number out of the bake (`lit`, the brightness per cell the blocks bring),
// in a small 3D texture that is repeated over and over and always holds what is loaded round the player. It costs a few
// thousand additions and one small upload when a block arrives, nothing in between, and two lookups a pixel.
import * as THREE from 'three';
import { B, CELL, storeyAt, floorOf, ceilOf } from './genlib.js';

// (one set of them, for every material there is: main.js sets them by the nearest way out)
export const PIT = { uPit: { value: new THREE.Vector4() }, uPitAt: { value: new THREE.Vector2() } };

const T = 4, PER = B * CELL / T;                       // how wide one number is (m), and how many a block is wide
const SIDE = 12 * PER, TALL = 16, TALL_ROCK = 60;      // (more than is ever loaded at once, so that nothing meets itself coming round)
const N = B / PER;                                     // cells to one of them

export const FARFOG = /* glsl */ `
uniform vec3 uFarCol; uniform vec2 uFar;
float farFog(float dist){ return smoothstep(uFar.x, uFar.y, dist); }
`;
// `haze(p, dist, left)`: its colour in front of what is at p (rgb), and how much of it there is (a). left: what is left of the light at p
// where a circuit has gone or the creature stands (materials.js `power` and `dark`). `inHaze` is all of it at once.
export const HAZE = /* glsl */ `
${FARFOG}
// Down the escalator that goes on (escalator.js) it all goes black with depth, whatever it is: nothing at the top, dim at 5 m, very dark at
// 12, gone at 18. uPit: the head of it (x, z) and the way down; uPitAt: the floor it leaves, and how long it is (0: none near)
uniform vec4 uPit; uniform vec2 uPitAt;
float pit(vec3 p){
  if (uPitAt.y <= 0. || p.y > uPitAt.x - .03) return 1.;
  vec2 q = p.xz - uPit.xy;
  float s = dot(q, uPit.zw);
  if (s < 0. || s > uPitAt.y || abs(q.x * uPit.w - q.y * uPit.z) > 1.55 || (s > 14.5 && p.y > uPitAt.x - .5 * s + 3.7)) return 1.;
  // (by how deep it is there, or how deep the steps are under it, so that walls and ceiling go as the steps do)
  float below = uPitAt.x - p.y, d = max(below, (.5 * s - 1.6) * smoothstep(0., 2., below));
  return pow(1. - smoothstep(0., 18., d), 1.8);
}
uniform vec3 uFogCol, uAirPer; uniform float uFogDen, uMilk;
uniform highp sampler3D uAir;
vec4 haze(vec3 p, float dist, float left){
  float f = 1. - exp(-dist * dist * uFogDen * uFogDen);
  if (f < .002) return vec4(0.);
  // (most of what is in the way is nearer to it than to the eye. In solid there is no light and no weight either: what counts is the air beside it)
  vec2 a = .6 * textureLod(uAir, p * uAirPer, 0.).rg + .4 * textureLod(uAir, mix(p, cameraPosition, .45) * uAirPer, 0.).rg;
  float l = (a.r + .008) / (a.g + .016); l *= l * left;
  return vec4(mix(uFogCol * (.036 + .67 * l), vec3(1.5), uMilk), f);
}
vec3 inHaze(vec3 col, vec3 p, float dist, float left){
  vec4 h = haze(p, dist, left);
  return mix(mix(col, h.rgb, h.a), uFarCol, farFog(dist)) * pit(p);
}
`;

// what one block adds: how much air there is in each part (w), and that times the root of its brightness (r), both in 1/255 of a full one
function measure(c, rock) {
  const low = [], cells = [];   // (floor, ceiling, how bright), and which part of the block it is in
  const add = (x, z, f, h, lit) => { if (h - f > .05) { low.push(f, Math.min(h, f + 48), Math.sqrt(lit / 255)); cells.push(Math.floor(x / N) + Math.floor(z / N) * PER); } };
  if (rock) for (let i = 0, q = 0; c.spanCount && i < B * B; i++) for (let k = 0; k < c.spanCount[i]; k++, q++) add(i % B, Math.floor(i / B), c.spans[q * 2], c.spans[q * 2 + 1], c.glow[q]);
  else for (const S of [c, ...(c.decks || [])]) for (let i = 0; i < B * B; i++) if (S.F[i] < 5000) add(i % B, Math.floor(i / B), S.F[i], S.C[i], S.lit[i]);
  if (!cells.length) return null;
  let y0 = 1e9, y1 = -1e9;
  for (let k = 0; k < low.length; k += 3) { y0 = Math.min(y0, Math.floor(low[k] / T)); y1 = Math.max(y1, Math.floor((low[k + 1] - 1e-4) / T)); }
  const ny = y1 - y0 + 1, w = new Float32Array(PER * PER * ny), r = new Float32Array(PER * PER * ny), unit = 255 / (N * N * T);
  for (let n = 0; n < cells.length; n++) {
    const f = low[n * 3], h = low[n * 3 + 1], b = low[n * 3 + 2];
    for (let y = Math.floor(f / T); y * T < h - 1e-4; y++) {
      const v = (Math.min(h, y * T + T) - Math.max(f, y * T)) * unit, i = cells[n] + (y - y0) * PER * PER;
      w[i] += v; r[i] += v * b;
    }
  }
  return { y0, ny, w: Uint8Array.from(w, (v) => Math.min(255, Math.round(v))), r: Uint8Array.from(r, (v) => Math.min(255, Math.round(v))) };
}

const mod = (a, n) => ((a % n) + n) % n;

export class AirLight {
  // u: the uniforms of the world, whose `uAir` and `uAirPer` it is
  constructor(u) { this.u = u; this.tall = 0; this.dirty = []; this.from = new THREE.Vector3(); this.box = new THREE.Box3(); }
  // another level: whatever `blocks` there are of it, and nothing else
  begin(rock, blocks = []) {
    const tall = rock ? TALL_ROCK : TALL;
    if (tall !== this.tall) {
      this.tall = tall; this.tex?.dispose();
      this.sum = new Int16Array(SIDE * SIDE * tall * 2);   // (two blocks can share a part of the air: a room, and the gym over it)
      const t = this.tex = new THREE.Data3DTexture(new Uint8Array(SIDE * SIDE * tall * 2), SIDE, tall, SIDE);
      t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.unpackAlignment = 1;
      t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
      this.u.uAir.value = t; this.u.uAirPer.value.set(1 / (SIDE * T), 1 / (tall * T), 1 / (SIDE * T));
    } else { this.sum.fill(0); this.tex.image.data.fill(0); }
    this.dirty.length = 0; this.all = true;
    for (const c of blocks) this.add(c);
  }
  add(c) { if (!this.tex) return; const rock = c.I !== undefined; if (c.haze = measure(c, rock)) this.put(c, 1); }
  remove(c) { if (this.tex && c.haze) { this.put(c, -1); c.haze = null; } }
  put(c, s) {
    const { y0, ny, w, r } = c.haze, { tall, sum } = this, D = this.tex.image.data, x0 = mod((c.I ?? c.bi) * PER, SIDE), z0 = mod((c.K ?? c.bj) * PER, SIDE);
    for (let k = 0, i = 0; k < ny; k++) {
      const y = mod(y0 + k, tall);
      for (let z = 0; z < PER; z++) for (let x = 0; x < PER; x++, i++) {
        const o = 2 * (x0 + x + (y + (z0 + z) * tall) * SIDE);
        D[o] = Math.min(255, sum[o] += s * r[i]); D[o + 1] = Math.min(255, sum[o + 1] += s * w[i]);
      }
    }
    if (!this.all) this.dirty.push(x0, z0, mod(y0, tall), Math.min(tall, ny));
  }
  // How bright the air is out where nothing more can be seen, for whoever is at (x, y, z): looked for all round, a direction a frame, in
  // whatever is open that far. What everything fades to at last goes by it (main.js), so that the end of a hall too big to see across is
  // the same grey as the haze before it, in a bright one and in a dark one
  far(dt, chunks, x, y, z) {
    const F = this.sees || (this.sees = { k: 0, l: null, run: -1 }), a = 2.399963 * F.k++, s = Math.sin(a) * 2, c = Math.cos(a) * 2;
    if (F.run !== chunks.run) { F.run = chunks.run; F.l = null; }
    let sum = 0, n = 0;
    for (let k = 1; k < 38; k++) {
      const q = chunks.cell(Math.floor((x + s * k) / CELL), Math.floor((z + c * k) / CELL), y); if (!q?.lit) break;
      const i = chunks.ci, d = storeyAt(q, i, y);
      if (floorOf(q, i, d) > y || ceilOf(q, i, d) < y) break;
      if (k > 20) { sum += ((d ? q.decks[d - 1] : q).lit[i] / 255) ** .25; n++; }   // (a few bright pools do not make a dark hall a bright one)
    }
    if (n > 5) { const l = sum / n; F.l = F.l === null ? l : F.l + (l - F.l) * Math.min(1, dt * .9); }
    return F.l === null ? null : F.l ** 4;
  }
  // onto the GPU, once a frame: the blocks that have come or gone, or everything if there are many
  flush(renderer) {
    const { dirty: d, tex, tall, from, box } = this;
    if (this.all || d.length > 48) { if (tex) tex.needsUpdate = true; this.all = false; d.length = 0; return; }
    for (let k = 0; k < d.length; k += 4) for (let y = d[k + 2], left = d[k + 3]; left > 0;) {
      const n = Math.min(left, tall - y);
      box.min.set(d[k], y, d[k + 1]); box.max.set(d[k] + PER, y + n, d[k + 1] + PER);
      renderer.copyTextureToTexture(tex, tex, box, from.copy(box.min));
      left -= n; y = 0;
    }
    d.length = 0;
  }
}
