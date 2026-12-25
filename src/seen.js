// What can be seen from where the lens is: which blocks of the world (and which cubes of the gym) are not behind a wall. The rest
// is not drawn at all (chunks.js `look`). Most of a maze is behind a wall: of 25 blocks in front of the lens, four or five can be seen.
//
// A block of rooms is found out exactly, in plan. A cell with no space in it at all (`solid`, chunkgen.js: the walls round it are drawn by the
// cells beside it) stops everything; any other lets everything through, however low it is. From the eye outwards, one row of cells after another,
// go the stretches of direction (`beams`) that nothing has stopped yet, and every wall takes what it hides out of them. What is left of a
// beam reaches every cell it touches. Nothing is sampled, so nothing is ever missing for a moment.
// A mirror lies flat, so what is seen in one is in the same direction in plan, and this goes for it as well.
//
// The gym is a volume, and rays are sent through its lattice (3 m: a cube of it with no air at any corner stops them), a grid of them over the
// picture, each time a little beside where they went before; a cube any of them came through counts as seen for the next KEEP frames. Where
// rooms and gym meet, one goes on where the other stops: out of a doorway a few rays spread over what can be seen
// through it, and in at one goes a beam as wide as it is.
import { B, CELL } from './genlib.js';
import { S, N, SIDE } from './rock.js';

const W = 17, HALF = 8;               // blocks round the eye that are looked at
const T = 4, PER = B / T, TW = W * PER;   // tiles of 2 m: how much of a block was seen, for what hangs over the edge of the next
const KEEP = 24, GRID = .05;          // frames; how far apart the rays are (as slopes)
const DEEP = 3;                       // out of the gym, through a room, into the gym again ...: how often
const NOTHING = [];

export class Seen {
  constructor() {
    this.blocks = new Array(W * W); this.tiles = new Uint8Array(TW * TW);
    this.from = new Float64Array(2048); this.to = new Float64Array(2048);
    this.cone = [0, 0, 0, 0]; this.wide = true; this.tick = 0; this.air = new Array(W * W * W); this.doors = new Map(); this.went = new Map();
    this.steps = 0;   // (cells and lattice cubes looked at, for stats.js)
  }
  // Finds out what `camera` can see of what `chunks` has, up to `far` m off, and leaves `tick` in the `seen` of each (see `is`). Returns false if there
  // is no telling, as the lens is in a wall or where there is nothing yet: then all of it counts as seen
  look(chunks, camera, far) {
    const { x, y, z } = camera.position, { rock } = chunks;
    this.tick++; this.steps = 0; this.far = Math.min(far, HALF * SIDE - SIDE); this.x = x; this.y = y; this.z = z; this.ex = x / CELL; this.ez = z / CELL; this.chunks = chunks; this.rock = rock;
    this.bi = Math.floor(x / SIDE) - HALF; this.bj = Math.floor(z / SIDE) - HALF;
    this.tiles.fill(0);
    this.aim(camera);
    const L = rock ? rock.floorAt(y) : 0;
    this.rooms(L);
    const b = this.blocks[HALF + HALF * W];
    if (rock) this.lattice();
    if (rock && !(b && b.y0 !== undefined && y >= b.y0 && y < b.y1)) { if (rock.taken(Math.floor(x / S), Math.floor(y / S), Math.floor(z / S))) return false; this.gym(); }
    else {
      if (!b || !b.solid || b.solid[this.cell(Math.floor(this.ex), Math.floor(this.ez))]) return false;
      for (let axis = 0; axis < 2; axis++) for (const way of [-1, 1]) {
        const e = this.clip(axis, way, -1, 1);
        if (e) this.cast(axis, way, e[0], e[1], 0, L, 0);
      }
    }
    // what stands in one block and reaches over into others (`reach`, chunkgen.js) counts wherever it is
    for (const c of chunks.map.values()) if (c.reach && c.seen !== this.tick && this.over(c)) c.seen = this.tick;
    return true;
  }
  is(c) { return c.seen !== undefined && (this.rock ? this.tick - c.seen < KEEP : c.seen === this.tick); }
  cell(gx, gz) { return gx - Math.floor(gx / B) * B + (gz - Math.floor(gz / B) * B) * B; }
  // the blocks of floor L round the eye, side by side
  rooms(L) {
    if (this.L === L && this.at === this.tick) return;
    this.L = L; this.at = this.tick;
    this.blocks.fill(null);
    for (const c of this.chunks.map.values()) {
      const i = c.bi - this.bi, j = c.bj - this.bj;
      if ((c.L || 0) === L && i >= 0 && j >= 0 && i < W && j < W && c.solid) this.blocks[i + j * W] = c;
    }
  }
  // the directions in plan the picture has in it, from the left one to the right one; and how steep the rows of it are
  aim(camera) {
    const e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements, tx = 1.03 / p[0], ty = 1.03 / p[5];
    this.e = e; this.tx = tx; this.ty = ty;
    const fx = -e[8], fz = -e[10], l = Math.hypot(fx, fz);
    this.wide = l < .05;
    let lo = 9, hi = -9;
    for (let c = 0; c < 4 && !this.wide; c++) {
      const u = c & 1 ? tx : -tx, v = c & 2 ? ty : -ty, dx = e[0] * u + e[4] * v - e[8], dz = e[2] * u + e[6] * v - e[10];
      const ahead = (dx * fx + dz * fz) / l, side = (dz * fx - dx * fz) / l;   // (to the right of it: from x towards z)
      if (ahead < .08) this.wide = true; else { lo = Math.min(lo, side / ahead); hi = Math.max(hi, side / ahead); }
    }
    if (this.wide) return;
    const ux = fx / l, uz = fz / l;
    this.cone[0] = ux - uz * lo; this.cone[1] = uz + ux * lo; this.cone[2] = ux - uz * hi; this.cone[3] = uz + ux * hi;
  }
  // of the slopes a..b of a quarter (along x or z, one way or the other), those in the picture; null: none
  clip(axis, way, a, b) {
    if (this.wide) return [a, b];
    const c = this.cone;
    for (let k = 0; k < 2; k++) {
      // the direction is (way, t), or (t, way): how far it is to the right of the left edge, or to the left of the right one
      const gx = c[k * 2], gz = c[k * 2 + 1], q = k ? -1 : 1, m = q * (axis ? gx * way : -gz * way), n = q * (axis ? -gz : gx);   // m + n t >= 0
      if (Math.abs(n) < 1e-12) { if (m < 0) return null; } else if (n > 0) a = Math.max(a, -m / n); else b = Math.min(b, -m / n);
    }
    return a < b ? [a, b] : null;
  }
  // The beam a..b goes out through the cells of floor L, from `start` rows of them on
  cast(axis, way, a, b, start, L, deep) {
    this.rooms(L);
    const { blocks, tiles, tick, bi, bj } = this, major = axis ? this.ez : this.ex, minor = axis ? this.ex : this.ez, first = Math.floor(major), most = this.far / CELL;
    const from0 = this.from, to0 = this.to; let from = from0.subarray(0, 1024), to = to0.subarray(0, 1024), from2 = from0.subarray(1024), to2 = to0.subarray(1024);
    let n = 1; from[0] = a; to[0] = b;
    let out = null;   // the doorways into the gym
    for (let i = start; n && i < most + 1; i++) {
      const c = first + way * i, near = Math.max(0, way > 0 ? c - major : major - c - 1), off = way > 0 ? c + 1 - major : major - c;
      if (near > most) break;
      const bc = Math.floor(c / B), kc = c - bc * B, wc = bc - (axis ? bj : bi);
      if (wc < 0 || wc >= W) break;
      let m = 0;
      for (let k = 0; k < n; k++) {
        const s0 = from[k], s1 = to[k], r0 = Math.floor(minor + Math.min(s0 * near, s0 * off)), r1 = Math.floor(minor + Math.max(s1 * near, s1 * off));
        let at = s0;
        for (let r = r0; r <= r1 && at < s1; r++) {
          const br = Math.floor(r / B), kr = r - br * B, wr = br - (axis ? bi : bj);
          this.steps++;
          const q = wr < 0 || wr >= W ? null : blocks[axis ? wr + wc * W : wc + wr * W];
          let solid = !q || q.solid[axis ? kr + kc * B : kc + kr * B];
          if (q) { q.seen = tick; tiles[axis ? wr * PER + (kr >> 2) + (wc * PER + (kc >> 2)) * TW : wc * PER + (kc >> 2) + (wr * PER + (kr >> 2)) * TW] = 1; }
          if (!solid) continue;
          // what it hides: from the one of its corners to the other
          const va = r - minor, vb = va + 1, lo = va >= 0 ? va / off : near > 0 ? va / near : -1e9, hi = vb >= 0 ? (near > 0 ? vb / near : 1e9) : vb / off;
          if (!q && this.rock) (out || (out = [])).push([Math.max(at, lo), Math.min(s1, hi), near * CELL]);
          if (lo > at && m < 1000) { from2[m] = at; to2[m++] = Math.min(lo, s1); }
          if (hi > at) at = hi;
        }
        if (at < s1 && m < 1000) { from2[m] = at; to2[m++] = s1; }
      }
      // (what touches is one again)
      n = 0;
      for (let k = 0; k < m; k++) if (n && from2[k] <= to2[n - 1] + 1e-9) to2[n - 1] = Math.max(to2[n - 1], to2[k]); else { from2[n] = from2[k]; to2[n++] = to2[k]; }
      let t = from; from = from2; from2 = t; t = to; to = to2; to2 = t;
    }
    if (out && deep < DEEP) this.through(out, axis, way, deep);
  }
  // is any of the ground c's things stand on or hang over, outside c, one of the tiles that were seen?
  over(c) {
    const { tiles } = this, R = c.reach, X = c.bi - this.bi, Z = c.bj - this.bj, G = T * CELL;
    const x0 = Math.max(0, X * PER - Math.ceil(R[0] / G)), x1 = Math.min(TW, (X + 1) * PER + Math.ceil(R[1] / G)), z0 = Math.max(0, Z * PER - Math.ceil(R[2] / G)), z1 = Math.min(TW, (Z + 1) * PER + Math.ceil(R[3] / G));
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) if (tiles[x + z * TW]) return true;
    return false;
  }

  // ---- the gym
  // its cubes round the eye, side by side, and in each which cubes of the lattice stop a ray (0), let it through (1), or are rooms (2)
  lattice() {
    const { air, chunks, rock } = this;
    this.bk = Math.floor(this.y / SIDE) - HALF;
    air.fill(null);
    for (const c of chunks.cubes.values()) {
      const i = c.I - this.bi, j = c.J - this.bk, k = c.K - this.bj;
      if (!c.in || i < 0 || j < 0 || k < 0 || i >= W || j >= W || k >= W) continue;
      air[i + (j + k * W) * W] = c;
    }
    // (it takes the points of the cubes after it as well, so it is done over until those are there)
    let few = 12;
    for (const c of chunks.cubes.values()) {
      if (!c.in || c.open?.whole || (c.open && (this.tick + c.I + c.J + c.K) % 40) || --few < 0) continue;
      const M = N + 1, V = new Float32Array(M * M * M).fill(1); let whole = true;
      for (let q = 0; q < 8; q++) {
        const o = chunks.cubes.get(`${c.I + (q & 1)},${c.J + (q >> 1 & 1)},${c.K + (q >> 2)}`);
        if (!o?.in) { whole = false; continue; }
        const v = rock.block(o.I, o.J, o.K), x0 = q & 1 ? N : 0, y0 = q & 2 ? N : 0, z0 = q & 4 ? N : 0;
        for (let z = 0; z < (z0 ? 1 : N); z++) for (let y = 0; y < (y0 ? 1 : N); y++) for (let x = 0; x < (x0 ? 1 : N); x++) V[x0 + x + (y0 + y) * M + (z0 + z) * M * M] = v[x + y * N + z * N * N];
      }
      const o = c.open = new Uint8Array(N * N * N); o.whole = whole;
      for (let z = 0, i = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
        if (rock.taken(c.I * N + x, c.J * N + y, c.K * N + z)) { o[i] = 2; continue; }
        const p = x + y * M + z * M * M;
        for (let q = 0; q < 8 && !o[i]; q++) if (V[p + (q & 1) + (q >> 1 & 1) * M + (q >> 2) * M * M] > 0) o[i] = 1;
      }
    }
  }
  jitter(k) { return (this.tick * (k ? .569840291 : .754877666)) % 1; }
  // everything in the picture, from out in it
  gym() {
    const { e, tx, ty } = this, nx = Math.ceil(2 * tx / GRID), ny = Math.ceil(2 * ty / GRID), jx = this.jitter(0), jy = this.jitter(1);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const u = tx * (2 * (i + jx) / nx - 1), v = ty * (2 * (j + jy) / ny - 1);
      this.ray(e[0] * u + e[4] * v - e[8], e[1] * u + e[5] * v - e[9], e[2] * u + e[6] * v - e[10], 0);
    }
    this.enter(0);
  }
  // out of a room, through each of these stretches of slope, `d` m along the axis
  through(out, axis, way, deep) {
    out.sort((p, q) => p[0] - q[0]);
    const joined = [];
    for (const o of out) { const l = joined.at(-1); if (l && o[0] <= l[1] + 1e-6 && Math.abs(o[2] - l[2]) < 1) { l[1] = Math.max(l[1], o[1]); } else if (o[1] > o[0]) joined.push([...o]); }
    const { e, ty } = this, jx = this.jitter(0), jy = this.jitter(1);
    for (const [a, b, d] of joined) {
      const n = Math.min(60, 2 + Math.ceil((b - a) / GRID)), up = this.wide ? 4 : (Math.abs(e[9]) + ty) / Math.max(.2, Math.hypot(e[8], e[10]) - ty * Math.abs(e[9]));
      // (up and down as far as the picture goes, or the doorway: it is no higher than HIGH over the eye or under it. In what is polished they see up through it as well)
      const steep = Math.min(up, HIGH / Math.max(.5, d)), m = Math.min(50, 2 + Math.ceil(2 * steep / GRID));
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
        const t = a + (b - a) * (i + jx) / n, s = steep * (2 * (j + jy) / m - 1);
        this.ray(axis ? t : way, s, axis ? way : t, d + .02);
      }
    }
    this.enter(deep + 1);
  }
  // from `start` along the longer way of (dx, dy, dz) on, until it is stopped
  ray(dx, dy, dz, start) {
    const { air, tick, doors, bi, bj, bk } = this, l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l; start *= l;
    const px = (this.x + dx * start) / S, py = (this.y + dy * start) / S, pz = (this.z + dz * start) / S, far = (this.far - start) / S;
    let x = Math.floor(px), y = Math.floor(py), z = Math.floor(pz);
    const sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1, sz = dz < 0 ? -1 : 1, ax = Math.abs(1 / dx), ay = Math.abs(1 / dy), az = Math.abs(1 / dz);
    let tx = (dx < 0 ? px - x : x + 1 - px) * ax, ty = (dy < 0 ? py - y : y + 1 - py) * ay, tz = (dz < 0 ? pz - z : z + 1 - pz) * az, I = 0, K = 0;
    for (let n = 0; n < 64; n++) {
      this.steps++;
      const i = Math.floor(x / N), j = Math.floor(y / N), k = Math.floor(z / N), u = i - bi, v = j - bk, w = k - bj;
      if (u < 0 || v < 0 || w < 0 || u >= W || v >= W || w >= W) return;
      const c = air[u + (v + w * W) * W];
      if (c?.open) {
        const o = c.open[x - i * N + (y - j * N + (z - k * N) * N) * N];
        if (o === 2) {
          // the outside of some rooms: is there a door here?
          c.seen = tick;
          if (n) { const L = this.rock.floorAt((y + .5) * S); doors.set((I + 512) + ((K + 512) + (L + 512) * 1024) * 1024, [I, K, L]); }
          return;
        }
        c.seen = tick;
        if (!o) return;
      } else if (c) c.seen = tick;
      I = i; K = k;
      const t = Math.min(tx, ty, tz);
      if (t > far) return;
      if (t === tx) { x += sx; tx += ax; } else if (t === ty) { y += sy; ty += ay; } else { z += sz; tz += az; }
    }
  }
  // in at every doorway the rays came near
  enter(deep) {
    const { doors, x, z, rock, tick } = this;
    if (!doors.size) return;
    const list = [...doors.values()]; doors.clear();
    for (const [I, K, L] of list) for (const m of rock.mouths(I, K, L) || NOTHING) {
      const axis = m.side < 2 ? 0 : 1, way = m.side & 1 ? 1 : -1, d = (m.at - (axis ? z : x)) * way, across = axis ? x : z;
      if (d < -.6 || d > this.far) continue;
      const key = `${m.side},${m.at},${m.a},${L}`; if (this.went.get(key) === tick) continue; this.went.set(key, tick);
      const first = Math.floor(axis ? this.ez : this.ex), near = Math.max(d, .05), e = this.clip(axis, way, Math.max(-9, Math.min((m.a - across) / near, (m.a - across) / (near + 1))), Math.min(9, Math.max((m.b - across) / near, (m.b - across) / (near + 1))));
      if (e) this.cast(axis, way, e[0], e[1], Math.max(0, way > 0 ? Math.round(m.at / CELL) - first : first - Math.round(m.at / CELL) + 1), L, deep);
    }
    if (this.went.size > 400) this.went.clear();
  }
}
const HIGH = 9;
