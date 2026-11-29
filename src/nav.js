// Routes over the cell field, for whatever follows the player around. Pure JS: it only needs
// something with the `cell(gx, gz)` / `ci` lookup of Chunks.
//
// Walking (the default) is the model test/gen.test.mjs checks the generator against: a body is a
// 2x2-cell footprint standing on one storey; it may step to the next footprint if the floors are
// within a riser of each other and there is headroom, and may drop off an edge it could not
// climb. In water too deep to stand in it swims (genlib.js: it rests SWIM under the surface, goes
// at SWIM_SPEED, so routes count those steps as longer) and may climb out onto any floor at most
// CLIMB above the surface. So anything the player can walk or swim to, this can route to — and
// nothing else.
//
// Flying (`{ fly: true }`) is for a body that is carried through the air: a node is a 2x2
// footprint with an open band at least GAP tall (on either storey), and it may move to the next
// footprint if the two bands overlap by GAP. Pits, railings, stairs and the voids between storeys
// are all just air; walls, windows and floor slabs are not, and the band starts at the surface of
// any water (it flies over water, never through it).
import { CELL, SWIM, CLIMB, SWIM_SPEED, support } from './genlib.js';

const WS = 256, WN = WS * WS;          // the search window, in cells (128 m square)
const BODY = 1.75, UP = 0.3 + 1e-4;
export const GAP = 1.3;                // the band a flying body needs
export const RH = 0.3, RV = 0.4;       // ... and the box it is judged by: half-width, half-height
const MOVES = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [2, 0, 2], [-2, 0, 2], [0, 2, 2], [0, -2, 2]];

export class Nav {
  constructor(cells, opts = {}) {
    this.cells = cells;
    this.fly = !!opts.fly;
    this.lo = 0; this.hi = 0; this.wet = false;   // the band bandAt() found (wet: it starts at a water surface)
    this.ox = 0; this.oz = 0;
    this.stamp = 1;
    // per node (footprint position x storey): validity cache and search state
    this.vs = new Uint32Array(WN * 2); this.ok = new Uint8Array(WN * 2);
    this.stand = new Float32Array(WN * 2); this.head = new Float32Array(WN * 2); this.dbl = new Uint8Array(WN * 2); this.swim = new Uint8Array(WN * 2);
    this.gs = new Uint32Array(WN * 2); this.g = new Float32Array(WN * 2); this.f = new Float32Array(WN * 2);
    this.from = new Int32Array(WN * 2); this.closed = new Uint8Array(WN * 2);
    this.heap = new Int32Array(WN * 2); this.hn = 0;
    this.state = 'idle'; this.goal = -1; this.gx = 0; this.gz = 0; this.spent = 0;
    this.path = null; this.room = 2.6;
  }
  // forget what was known about the cells (they stream in and out) and centre the window
  recentre(x, z) {
    this.ox = Math.round(x / CELL / 32) * 32 - WS / 2; this.oz = Math.round(z / CELL / 32) * 32 - WS / 2;
    this.stamp++;
    this.state = 'idle';
  }
  // re-centre on (x, z) if it is getting near the edge of the window (never mid-search)
  keep(x, z) {
    if (this.state === 'busy') return;
    if (Math.abs(x / CELL - this.ox - WS / 2) > 48 || Math.abs(z / CELL - this.oz - WS / 2) > 48) this.recentre(x, z);
  }
  // is footprint (x, z) (window cells) standable on storey l? fills stand / head
  valid(x, z, l) {
    if (x < 0 || z < 0 || x >= WS - 1 || z >= WS - 1) return false;
    const id = (x + z * WS) * 2 + l;
    if (this.vs[id] === this.stamp) return this.ok[id] === 1;
    this.vs[id] = this.stamp; this.ok[id] = 0;
    const cs = this.cells;
    if (this.fly) {
      // the band of air common to the four cells, on storey l
      let lo = -1e9, hi = 1e9, any2 = 0;
      for (let k = 0; k < 4; k++) {
        const c = cs.cell(this.ox + x + (k & 1), this.oz + z + (k >> 1));
        if (!c) return false;
        const i = cs.ci;
        let f = c.F[i], h = c.C[i];
        if (f > 5000) return false;
        if (c.wat[i] > f) f = c.wat[i];
        if (c.F2 && c.F2[i] < 5000) { any2 |= 1 << k; if (l) { f = c.F2[i]; h = c.C2[i]; } }
        if (f > lo) lo = f;
        if (h < hi) hi = h;
      }
      if ((l && !any2) || hi - lo < GAP) return false;
      this.ok[id] = 1; this.stand[id] = lo; this.head[id] = hi; this.dbl[id] = any2;
      return true;
    }
    let fmax = -1e9, floor = -1e9, cmin = 1e9, any2 = 0, pit = 0;
    const fl = [0, 0, 0, 0];
    for (let k = 0; k < 4; k++) {
      const c = cs.cell(this.ox + x + (k & 1), this.oz + z + (k >> 1));
      if (!c) return false;
      const i = cs.ci;
      let f = c.F[i], h = c.C[i], w = c.wat[i];
      if (f > 5000) return false;
      if (c.F2 && c.F2[i] < 5000) { any2 |= 1 << k; if (l) { f = c.F2[i]; h = c.C2[i]; w = -1e4; } }
      if (c.zone && f < c.zone.base - 40) pit = 1;
      if (f > floor) floor = f;
      f = support(f, w);   // the floor, or the water if it is too deep to stand in
      fl[k] = f;
      if (f > fmax) fmax = f;
      if (h < cmin) cmin = h;
    }
    if ((l && !any2) || pit) return false;
    if (Math.abs(fl[0] - fl[1]) > UP || Math.abs(fl[2] - fl[3]) > UP || Math.abs(fl[0] - fl[2]) > UP || Math.abs(fl[1] - fl[3]) > UP) return false;
    if (cmin - fmax < BODY) return false;
    this.ok[id] = 1; this.stand[id] = fmax; this.head[id] = cmin; this.dbl[id] = any2; this.swim[id] = fmax > floor + 1e-3 ? 1 : 0;
    return true;
  }
  // may a body on node a move to node b = a + (dx, dz)? (b must be valid)
  edge(a, b, dx, dz, dist) {
    if (this.fly) return Math.min(this.head[a], this.head[b]) - Math.max(this.stand[a], this.stand[b]) >= GAP;
    if (((a ^ b) & 1) && this.shared(a, dx, dz)) return false;       // never change storey inside a cell
    if (this.swim[a] && this.stand[b] <= this.stand[a] + SWIM + CLIMB) return true;   // climbing out of the water
    if (dist === 1) return this.head[b] >= this.stand[a] + BODY - 1e-3 && this.stand[b] <= this.stand[a] + 0.45;
    return this.stand[b] < this.stand[a] - 0.01 && this.head[b] >= this.stand[a] + BODY;   // a drop
  }
  // do the footprints of a and a + (dx, dz) share a cell that has two storeys?
  shared(a, dx, dz) {
    const m = this.dbl[a];
    if (!m) return false;
    for (let k = 0; k < 4; k++) {
      if (!(m & (1 << k))) continue;
      const u = (k & 1) - dx, v = (k >> 1) - dz;
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1) return true;
    }
    return false;
  }
  // the standable node nearest a world position (and height); -1 if there is none within reach
  nodeAt(wx, wy, wz, reach = 3, maxDy = 1.3) {
    const fx = wx / CELL - this.ox - 1, fz = wz / CELL - this.oz - 1;
    const x0 = Math.round(fx), z0 = Math.round(fz);
    let best = -1, bd = 1e9;
    for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) for (let l = 0; l < 2; l++) {
      const x = x0 + dx, z = z0 + dz;
      if (!this.valid(x, z, l)) continue;
      const id = (x + z * WS) * 2 + l;
      // walking: how far the floor is from wy; flying: how far wy is from the band
      const dy = !this.fly ? Math.abs(this.stand[id] - wy) : wy < this.stand[id] ? this.stand[id] - wy : wy > this.head[id] ? wy - this.head[id] : 0;
      if (dy > maxDy) continue;
      const d = Math.hypot(x - fx, z - fz) + dy * 2;
      if (d < bd) { bd = d; best = id; }
    }
    return best;
  }
  wx(id) { return (this.ox + ((id >> 1) % WS) + 1) * CELL; }
  wz(id) { return (this.oz + (((id >> 1) / WS) | 0) + 1) * CELL; }

  // ---- A* (weighted, time-sliced): begin(), then step(budget) until it stops returning 'busy'
  begin(sx, sy, sz, tx, ty, tz) {
    const mx = (sx + tx) / 2, mz = (sz + tz) / 2;
    if (Math.abs(mx / CELL - this.ox - WS / 2) > 40 || Math.abs(mz / CELL - this.oz - WS / 2) > 40) this.recentre(mx, mz);
    else this.stamp++;
    const s = this.nodeAt(sx, sy, sz), t = this.nodeAt(tx, ty, tz);
    this.path = null;
    if (s < 0 || t < 0) { this.state = 'fail'; return this.state; }
    this.goal = t; this.gx = (t >> 1) % WS; this.gz = ((t >> 1) / WS) | 0;
    this.hn = 0; this.spent = 0;
    this.gs[s] = this.stamp; this.g[s] = 0; this.from[s] = -1; this.closed[s] = 0;
    this.f[s] = this.h(s);
    this.push(s);
    this.state = 'busy';
    return this.state;
  }
  h(id) { const p = id >> 1; return (Math.abs((p % WS) - this.gx) + Math.abs(((p / WS) | 0) - this.gz)) * 1.25; }
  push(id) {
    const hp = this.heap, f = this.f;
    let i = this.hn++;
    while (i > 0) { const p = (i - 1) >> 1; if (f[hp[p]] <= f[id]) break; hp[i] = hp[p]; i = p; }
    hp[i] = id;
  }
  pop() {
    const hp = this.heap, f = this.f, top = hp[0], last = hp[--this.hn];
    let i = 0;
    for (;;) {
      let c = i * 2 + 1;
      if (c >= this.hn) break;
      if (c + 1 < this.hn && f[hp[c + 1]] < f[hp[c]]) c++;
      if (f[hp[c]] >= f[last]) break;
      hp[i] = hp[c]; i = c;
    }
    hp[i] = last;
    return top;
  }
  step(budget) {
    if (this.state !== 'busy') return this.state;
    const st = this.stamp;
    while (budget-- > 0) {
      if (!this.hn || this.spent++ > 90000) { this.state = 'fail'; return this.state; }
      const a = this.pop();
      if (this.closed[a]) continue;
      this.closed[a] = 1;
      if (a === this.goal) { this.finish(); return this.state; }
      const p = a >> 1, ax = p % WS, az = (p / WS) | 0;
      for (let m = 0, nm = this.fly ? 4 : 8; m < nm; m++) {
        const dx = MOVES[m][0], dz = MOVES[m][1], dist = MOVES[m][2];
        const bx = ax + dx, bz = az + dz;
        for (let l = 0; l < 2; l++) {
          if (!this.valid(bx, bz, l)) continue;
          const b = (bx + bz * WS) * 2 + l;
          if (this.gs[b] === st && this.closed[b]) continue;
          if (!this.edge(a, b, dx, dz, dist)) continue;
          const g = this.g[a] + (!this.fly && this.swim[b] ? dist / SWIM_SPEED : dist);   // swimming is slower
          if (this.gs[b] === st && this.g[b] <= g) continue;
          this.gs[b] = st; this.closed[b] = 0; this.g[b] = g; this.from[b] = a; this.f[b] = g + this.h(b);
          this.push(b);
        }
      }
    }
    return this.state;
  }
  finish() {
    const out = [];
    for (let id = this.goal; id >= 0; id = this.from[id]) out.push({ x: this.wx(id), z: this.wz(id), y: this.stand[id], h: this.head[id], swim: !this.fly && this.swim[id] === 1 });
    out.reverse();
    this.path = out;
    this.state = 'done';
  }
  // could a body walk the straight line from (x0, z0) at floor height y to (x1, z1) without a drop?
  walkLine(x0, y, z0, x1, z1) {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.ceil(d / 0.2));
    let px = -1e9, pz = 0, py = y;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const x = Math.round((x0 + (x1 - x0) * t) / CELL - this.ox - 1), z = Math.round((z0 + (z1 - z0) * t) / CELL - this.oz - 1);
      if (x === px && z === pz) continue;
      let s = this.at(x, z, py);
      if (s === null) return false;
      if (px > -1e8 && x !== px && z !== pz && this.at(px, z, py) === null && this.at(x, pz, py) === null) return false;   // no squeezing through a corner
      px = x; pz = z; py = s;
    }
    return true;
  }
  // floor of the footprint at (x, z) on whichever storey continues from height y, or null;
  // leaves the headroom there in this.room
  at(x, z, y) {
    let s = null;
    for (let l = 0; l < 2; l++) {
      if (!this.valid(x, z, l)) continue;
      const id = (x + z * WS) * 2 + l, v = this.stand[id];
      if (Math.abs(v - y) <= 0.33 && (s === null || Math.abs(v - y) < Math.abs(s - y))) { s = v; this.room = this.head[id] - v; }
    }
    return s;
  }
  // the same for a world position
  under(wx, wz, y) { return this.at(Math.round(wx / CELL - this.ox - 1), Math.round(wz / CELL - this.oz - 1), y); }

  // ---- flying bodies: these look at the cells themselves (a box RH either side of the body),
  // not at footprints, so a body between two route nodes is judged by what it really overlaps
  // the band of air around a world position at height y (each cell's space that y is in, or
  // nearest): fills lo / hi (and wet: lo is the surface of water); false if there is nothing there
  bandAt(x, y, z, rh = RH) {
    const cs = this.cells;
    let lo = -1e9, hi = 1e9, wet = false;
    for (let gz = Math.floor((z - rh) / CELL), gz1 = Math.floor((z + rh) / CELL); gz <= gz1; gz++) {
      for (let gx = Math.floor((x - rh) / CELL), gx1 = Math.floor((x + rh) / CELL); gx <= gx1; gx++) {
        const c = cs.cell(gx, gz);
        if (!c) return false;
        const i = cs.ci;
        let f = c.F[i], h = c.C[i], w = false;
        if (c.wat[i] > f) { f = c.wat[i]; w = true; }   // it flies over water, never in it
        if (c.F2 && c.F2[i] < 5000 && (f > 5000 || y > h)) {
          const f2 = c.F2[i], h2 = c.C2[i];
          if (f > 5000 || y >= f2 || y - h > f2 - y) { f = f2; h = h2; w = false; }   // the upper space is the one y is in, or nearer
        }
        if (f > 5000) return false;
        if (f > lo) { lo = f; wet = w; } else if (f === lo && w) wet = true;
        if (h < hi) hi = h;
      }
    }
    this.lo = lo; this.hi = hi; this.wet = wet;
    return true;
  }
  // is there air between heights ylo and yhi over everything a body sweeps moving (straight)
  // from (x0, z0) to (x1, z1)?
  fits(x0, z0, x1, z1, ylo, yhi, rh = RH) {
    const cs = this.cells;
    const gx0 = Math.floor((Math.min(x0, x1) - rh) / CELL), gx1 = Math.floor((Math.max(x0, x1) + rh) / CELL);
    const gz0 = Math.floor((Math.min(z0, z1) - rh) / CELL), gz1 = Math.floor((Math.max(z0, z1) + rh) / CELL);
    for (let gz = gz0; gz <= gz1; gz++) for (let gx = gx0; gx <= gx1; gx++) {
      const c = cs.cell(gx, gz);
      if (!c) return false;
      const i = cs.ci;
      if (ylo >= c.F[i] && ylo >= c.wat[i] && yhi <= c.C[i]) continue;
      if (c.F2 && ylo >= c.F2[i] && yhi <= c.C2[i]) continue;
      return false;
    }
    return true;
  }
  // could a body of half-height rv fly the straight line from one point to another?
  flyLine(x0, y0, z0, x1, y1, z1, rv = RV) {
    const d = Math.hypot(x1 - x0, y1 - y0, z1 - z0), n = Math.max(1, Math.ceil(d / 0.2));
    let px = x0, py = y0, pz = z0;
    for (let k = 1; k <= n; k++) {
      const t = k / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t, z = z0 + (z1 - z0) * t;
      if (!this.fits(px, pz, x, z, Math.min(py, y) - rv, Math.max(py, y) + rv)) return false;
      px = x; py = y; pz = z;
    }
    return true;
  }
}
