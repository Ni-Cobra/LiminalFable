// The balls round the body, as balls (pure; ballpit.js draws them, balls.js draws the rest). Every ball in every
// pit has a place of its own, given by three whole numbers: `site`. The shader paints them there wherever nobody is, and
// this takes over the ones within REACH of the body, at the very same places, so nothing changes when it does. They
// are pushed aside, thrown up, roll over one another, and go home again behind you.
import { NOWATER } from './genlib.js';

export const PX = 0.092, PZ = 0.082, PY = 0.075;   // from one ball to the next, along x, z and down (m)
export const RB = 0.05;                            // a ball
export const TOP = 0.055;                          // the middle of the topmost ones is this far under the height of the pit
export const REACH = 1.5;                          // (m)
const DEPTHS = [REACH, REACH, 1.0, 0.8];           // how far out each layer is taken over
const NEAR = 0.52;                                 // and with the eyes under them, everything this near to those
const MAX = 3600, GRID = 48, CELLH = 0.1, HIGH = 24;
const CLOSE = 0.084;                               // two balls touch (a little less than their size: they are packed closer than spheres can be)

// The whole of what a site is: where its ball lies (from the height of the pit down), and a hash with its colour in the
// top bits. The same in GLSL in balls.js
export function siteHash(i, j, l) {
  let h = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1) ^ Math.imul(l, 0x9e3779b1);
  h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}
export function site(i, j, l, out) {
  const h = siteHash(i, j, l);
  out.x = (i + 0.5 + 0.5 * (j & 1) + 0.33 * (l & 1)) * PX + ((h & 255) / 255 - 0.5) * 0.034;
  out.z = (j + 0.5 + 0.4 * (l & 1)) * PZ + (((h >>> 8) & 255) / 255 - 0.5) * 0.034;
  out.y = -TOP - l * PY + (((h >>> 16) & 255) / 255 - 0.5) * 0.036;
  out.h = h;
  return out;
}
const S = {};

export class Heap {
  constructor() {
    this.n = 0;
    this.p = new Float32Array(MAX * 3); this.v = new Float32Array(MAX * 3); this.home = new Float32Array(MAX * 3);
    this.hash = new Uint32Array(MAX); this.key = new Int32Array(MAX); this.air = new Uint8Array(MAX); this.awake = new Uint8Array(MAX);
    this.head = new Int32Array(GRID * GRID * HIGH); this.next = new Int32Array(MAX); this.cell = new Int32Array(MAX);
    this.mask = new Uint8Array(16 * 16); this.mx = 0; this.mz = 0;
    this.old = new Map();
    this.level = NOWATER; this.x = this.z = this.ey = 1e9; this.busy = 0; this.clock = 0; this.dirty = true;
  }
  clear() { this.n = 0; this.level = NOWATER; this.x = 1e9; this.dirty = true; }
  // Which balls are taken over with the body at (x, z) and the eyes at height ey. balls(gx, gz): is there any of this
  // pit in that cell?
  gather(x, z, ey, level, balls) {
    if (level !== this.level) { this.n = 0; this.level = level; }
    this.x = x; this.z = z; this.ey = ey;
    this.mx = Math.floor(x / 0.5) - 8; this.mz = Math.floor(z / 0.5) - 8;
    for (let b = 0; b < 16; b++) for (let a = 0; a < 16; a++) this.mask[a + b * 16] = balls(this.mx + a, this.mz + b) ? 1 : 0;
    const old = this.old, P = this.p.slice(0, this.n * 3), V = this.v.slice(0, this.n * 3), A = this.air.slice(0, this.n);
    old.clear();
    for (let k = 0; k < this.n; k++) old.set(this.key[k], k);
    let n = 0;
    const under = level - ey, deepest = under > -0.2 ? Math.ceil((under + NEAR) / PY) + 1 : 0;
    for (let l = 0; l < Math.max(DEPTHS.length, deepest) && n < MAX; l++) {
      const y = level - TOP - l * PY, dy = y - ey;
      const R = Math.max(DEPTHS[l] || 0, under > -0.2 && Math.abs(dy) < NEAR ? Math.sqrt(NEAR * NEAR - dy * dy) : 0);
      if (!R) continue;
      for (let j = Math.floor((z - R) / PZ) - 1; j <= (z + R) / PZ + 1; j++) for (let i = Math.floor((x - R) / PX) - 1; i <= (x + R) / PX + 1; i++) {
        site(i, j, l, S);
        if ((S.x - x) ** 2 + (S.z - z) ** 2 >= R * R || !this.open(S.x, S.z)) continue;
        if (n >= MAX) break;
        const key = (i & 2047) | ((j & 2047) << 11) | ((l & 1023) << 22), was = old.get(key), q = n * 3;
        this.key[n] = key; this.hash[n] = S.h;
        this.home[q] = S.x; this.home[q + 1] = level + S.y; this.home[q + 2] = S.z;
        if (was !== undefined) {
          const w = was * 3;
          this.p[q] = P[w]; this.p[q + 1] = P[w + 1]; this.p[q + 2] = P[w + 2]; this.v[q] = V[w]; this.v[q + 1] = V[w + 1]; this.v[q + 2] = V[w + 2]; this.air[n] = A[was];
        } else { this.p[q] = S.x; this.p[q + 1] = level + S.y; this.p[q + 2] = S.z; this.v[q] = this.v[q + 1] = this.v[q + 2] = 0; this.air[n] = 0; }
        n++;
      }
    }
    this.n = n; this.dirty = true;
  }
  open(x, z) { const a = Math.floor(x / 0.5) - this.mx, b = Math.floor(z / 0.5) - this.mz; return a >= 0 && b >= 0 && a < 16 && b < 16 && this.mask[a + b * 16] === 1; }
  // something hits them at (x, z), going down at v m/s: they are thrown up and out
  splash(x, z, v) {
    const R = Math.min(REACH - 0.2, 0.35 + 0.075 * v);
    for (let k = 0; k < this.n; k++) {
      const q = k * 3, dx = this.p[q] - x, dz = this.p[q + 2] - z, d = Math.hypot(dx, dz);
      if (d > R || this.home[q + 1] < this.level - 0.3) continue;
      const f = (1 - d / R) * (0.35 + 0.9 * Math.random()), out = (0.5 + 1.1 * Math.random()) * Math.min(2.6, 0.24 * v);
      if (Math.random() < 0.25) continue;
      this.v[q] += dx / (d + 0.05) * out; this.v[q + 2] += dz / (d + 0.05) * out; this.v[q + 1] = 0.5 + f * Math.min(5.2, 0.55 * v);
      this.air[k] = 1; this.awake[k] = 1;
    }
    this.busy = 3;
  }
  // body: { x, z, feet, top (of the shoulders, or the head), vx, vz, ex, ey, ez (the lens) }
  step(dt, b) {
    this.clock = Math.min(this.clock + dt, 0.05);
    const h = 1 / 60;
    let moved = Math.hypot(b.vx, b.vz) + Math.abs(b.vy) > 0.06;
    if (moved) this.busy = 1.6;
    if (this.busy <= 0) { this.clock = 0; return false; }
    this.busy -= dt;
    while (this.clock >= h) { this.clock -= h; this.tick(h, b); }
    this.dirty = true;
    return true;
  }
  tick(dt, b) {
    const { p, v, home, air, awake, head, next, cell, n } = this, x0 = this.x - GRID * CELLH / 2, z0 = this.z - GRID * CELLH / 2, y0 = Math.min(b.feet, this.level - 1.2) - 0.1;
    const BODYR = 0.17 + RB, LENS = 0.11 + RB;
    head.fill(-1);
    for (let k = 0; k < n; k++) {
      const q = k * 3, hx = home[q], hy = home[q + 1], hz = home[q + 2];
      const dx = p[q] - b.x, dz = p[q + 2] - b.z, d = Math.hypot(dx, dz), off = Math.abs(p[q] - hx) + Math.abs(p[q + 1] - hy) + Math.abs(p[q + 2] - hz);
      awake[k] = air[k] || off > 0.004 || d < 0.75 ? 1 : 0;
      if (awake[k]) {
        const ox = p[q], oz = p[q + 2];
        if (air[k]) {
          v[q + 1] -= 9.81 * dt;
          const s = Math.exp(-dt * 0.5); v[q] *= s; v[q + 2] *= s;
        } else {
          // home: weakly beside the body, so they stay where they were shoved; firmly further out, where the painted ones begin
          const e = Math.max(0, Math.min(1, (Math.hypot(hx - this.x, hz - this.z) - REACH * 0.55) / (REACH * 0.32))), K = 20 + 190 * e, D = 1.7 * Math.sqrt(K);
          v[q] += dt * (K * (hx - p[q]) - D * v[q]); v[q + 1] += dt * (K * 1.6 * (hy - p[q + 1]) - D * 1.2 * v[q + 1]); v[q + 2] += dt * (K * (hz - p[q + 2]) - D * v[q + 2]);
        }
        p[q] += v[q] * dt; p[q + 1] += v[q + 1] * dt; p[q + 2] += v[q + 2] * dt;
        if (air[k] && v[q + 1] < 0 && p[q + 1] <= hy + 0.03) { air[k] = 0; p[q + 1] = hy + 0.03; v[q + 1] *= -0.15; v[q] *= 0.5; v[q + 2] *= 0.5; }
        // the body: a pillar as wide as somebody is, wading: they are heaped up in front and close behind
        const ax = p[q] - b.x, az = p[q + 2] - b.z, r = Math.hypot(ax, az);
        if (r < BODYR && p[q + 1] > b.feet - 0.05 && p[q + 1] < b.top) {
          const ux = r > 1e-4 ? ax / r : 1, uz = r > 1e-4 ? az / r : 0, push = BODYR - r;
          p[q] += ux * push; p[q + 2] += uz * push; p[q + 1] += push * 0.4;
          const into = Math.max(0, (b.vx - v[q]) * ux + (b.vz - v[q + 2]) * uz);
          v[q] += ux * into * 0.8; v[q + 2] += uz * into * 0.8; v[q + 1] += into * 0.35;
        }
        const lx = p[q] - b.ex, ly = p[q + 1] - b.ey, lz = p[q + 2] - b.ez, l = Math.hypot(lx, ly, lz);
        if (l < LENS && l > 1e-4) { const s = (LENS - l) / l; p[q] += lx * s; p[q + 1] += ly * s; p[q + 2] += lz * s; }
        if (!this.open(p[q], p[q + 2]) && !(p[q + 1] > this.level + 0.25)) { p[q] = ox; p[q + 2] = oz; v[q] *= -0.3; v[q + 2] *= -0.3; }
      }
      const cx = Math.floor((p[q] - x0) / CELLH), cz = Math.floor((p[q + 2] - z0) / CELLH), cy = Math.floor((p[q + 1] - y0) / CELLH);
      if (cx < 0 || cz < 0 || cy < 0 || cx >= GRID || cz >= GRID || cy >= HIGH) { cell[k] = -1; continue; }
      const c = cell[k] = cx + (cz + cy * GRID) * GRID;
      next[k] = head[c]; head[c] = k;
    }
    // and each other
    for (let k = 0; k < n; k++) {
      if (!awake[k] || cell[k] < 0) continue;
      const q = k * 3, c = cell[k], cx = c % GRID, cz = ((c / GRID) | 0) % GRID, cy = (c / GRID / GRID) | 0;
      for (let y = Math.max(0, cy - 1); y <= Math.min(HIGH - 1, cy + 1); y++) for (let z = Math.max(0, cz - 1); z <= Math.min(GRID - 1, cz + 1); z++) for (let x = Math.max(0, cx - 1); x <= Math.min(GRID - 1, cx + 1); x++) {
        for (let m = head[x + (z + y * GRID) * GRID]; m >= 0; m = next[m]) {
          if (m === k || (m < k && awake[m])) continue;
          const w = m * 3, dx = p[w] - p[q], dy = p[w + 1] - p[q + 1], dz = p[w + 2] - p[q + 2], d2 = dx * dx + dy * dy + dz * dz;
          if (d2 >= CLOSE * CLOSE || d2 < 1e-9) continue;
          // (two that lie that close at home may)
          const hx = home[w] - home[q], hy = home[w + 1] - home[q + 1], hz = home[w + 2] - home[q + 2], rest = Math.min(CLOSE, Math.sqrt(hx * hx + hy * hy + hz * hz)), d = Math.sqrt(d2);
          if (d >= rest) continue;
          const s = (rest - d) / d * 0.42;
          p[q] -= dx * s; p[q + 1] -= dy * s; p[q + 2] -= dz * s; p[w] += dx * s; p[w + 1] += dy * s; p[w + 2] += dz * s;
          const rel = ((v[w] - v[q]) * dx + (v[w + 1] - v[q + 1]) * dy + (v[w + 2] - v[q + 2]) * dz) / d2;
          if (rel < 0) { const g = rel * 0.4; v[q] += dx * g; v[q + 1] += dy * g; v[q + 2] += dz * g; v[w] -= dx * g; v[w + 1] -= dy * g; v[w + 2] -= dz * g; }
        }
      }
    }
  }
}
