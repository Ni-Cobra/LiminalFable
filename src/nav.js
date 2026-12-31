// Routes over the cell field, for whatever follows the player around. Pure JS: it only needs
// something with the `cell(gx, gz)` / `ci` lookup of Chunks.
//
// Walking (the default) is the model test/gen.test.mjs checks the generator against: a body is a
// 2x2-cell footprint standing on one storey (`stances`, genlib.js); it may step to the next footprint
// if the floors are within a step (STEP_UP) of each other and there is headroom, may drop off any
// edge, and may climb a wall with holds on it (`climbTop`) onto a footprint up there. In water too deep to stand in it swims (genlib.js: it rests SWIM under the surface, goes
// at SWIM_SPEED, so routes count those steps as longer) and may climb out onto any floor at most
// CLIMB above the surface. So anything the player can walk or swim to, this can route to — and
// nothing else, but for what is got up onto with the hands (getup.js): no way needs that, so it is only looked for with `{ ledges: true }`,
// and is worth a long way round.
//
// A slide hangs in the way of a body on foot, which the cells know nothing of: with `{ slides: true }` it goes round them.
//
// Flying (`{ fly: true }`) is for a body that is carried through the air: a node is a 2x2
// footprint with an open band at least GAP tall (on any storey), and it may move to the next
// footprint if the two bands overlap by GAP. Pits, railings, stairs and the voids between storeys
// are all just air; walls, windows and floor slabs are not, and the band starts at the surface of
// any water (it flies over water, never through it). A slide in the way cuts a band in two, over it and under it (pipes.js).
//
// In the gym of a level of rock (rock.js) every face too steep to walk on has holds on it, so with `{ climb: true }`
// a walker may go up and down all of them there, but for those that lean out over it, and up to a deck only where something under its edge leads there (`hangs`).
// There, whoever flies reckons with the heights as well: hall lies over hall, and the way through the one below may look as short.
import { CELL, SWIM, CLIMB, SWIM_SPEED, SINK, ballPace, STOREYS, BODY, STEP_UP, LEDGE_UP, STOOP, newStances, stances, sameSpaces, climbTop, openTo, floorOf, ceilOf } from './genlib.js';
import { pipesAt, swept } from './pipes.js';

const WIDE = 256;                      // the search window, in cells (128 m square)
const UP = STEP_UP + 1e-3;
const CLIMBING = 3.4;                  // climbing half a metre of wall takes as long as walking this many cells
const GETTING_UP = 16;                 // onto something as high as the chest: this many cells of going round it are no worse
const IN_BALLS = ballPace(SINK);
export const GAP = 1.3;                // the band a flying body needs
export const RH = 0.3, RV = 0.4;       // ... and the box it is judged by: half-width, half-height
// dx, dz, cells, side (0 W, 1 E, 2 N, 3 S)
export const MOVES = [[1, 0, 1, 1], [-1, 0, 1, 0], [0, 1, 1, 3], [0, -1, 1, 2], [2, 0, 2, 1], [-2, 0, 2, 0], [0, 2, 2, 3], [0, -2, 2, 2]];

export class Nav {
  constructor(cells, opts = {}) {
    this.src = cells; this.J = 0;
    const WS = this.wide = opts.wide || WIDE, WN = WS * WS, NODES = WN * STOREYS;
    this.fly = !!opts.fly; this.climbs = !!opts.climb; this.ledges = !!opts.ledges; this.slides = !!opts.slides; this.limit = opts.limit || 90000;   // (places looked at before it gives up)
    this.spot = [0, 0, 0, null];
    this.known = this.tiers = false;
    this.lo = 0; this.hi = 0; this.wet = false;   // the band bandAt() found (wet: it starts at a water surface)
    this.ox = 0; this.oz = 0;
    this.stamp = 1;
    // per footprint position: how many places there are to stand (or bands to fly in), once known
    this.vs = new Uint32Array(WN); this.count = new Uint8Array(WN); this.S = newStances();
    // per node (position x STOREYS + which of them) and its search state
    this.stand = new Float32Array(NODES); this.head = new Float32Array(NODES); this.spaces = new Uint16Array(NODES); this.swim = new Uint8Array(NODES); this.out = new Float32Array(NODES); this.steep = new Uint8Array(NODES);
    this.gs = new Uint32Array(NODES); this.g = new Float32Array(NODES); this.f = new Float32Array(NODES);
    this.from = new Int32Array(NODES); this.closed = new Uint8Array(NODES); this.up = this.fly ? new Float32Array(NODES) : null;   // (up: at what height it would come through there)
    this.deep = false;   // is there gym, halls over halls?
    this.heap = new Int32Array(NODES); this.hn = 0;
    this.state = 'idle'; this.goal = -1; this.gx = 0; this.gz = 0; this.spent = 0;
    this.path = null; this.room = 2.6;
  }
  // the cells it goes by: on a level with floors (chunks.js `air`) all the open air there is, rooms and gym
  get cells() { return this.src.air || this.src; }
  // (they only show so much of the heights at a time: when that has moved, nothing is known any more)
  sync() {
    const J = this.cells.J;
    if (J === undefined || J === this.J) return;
    this.J = J; this.stamp++;
    if (this.state === 'busy') this.state = 'fail';
  }
  // forget what was known about the cells (they stream in and out) and centre the window
  recentre(x, z) {
    this.sync(); this.known = false;
    this.ox = Math.round(x / CELL / 32) * 32 - this.wide / 2; this.oz = Math.round(z / CELL / 32) * 32 - this.wide / 2;
    this.stamp++;
    this.state = 'idle';
  }
  // re-centre on (x, z) if it is getting near the edge of the window (never mid-search)
  keep(x, z) {
    if (this.state === 'busy') return;
    if (Math.abs(x / CELL - this.ox - this.wide / 2) > 48 || Math.abs(z / CELL - this.oz - this.wide / 2) > 48) this.recentre(x, z);
  }
  // how many places are there to stand on footprint (x, z) (window cells)? fills their nodes
  places(x, z) {
    if (x < 0 || z < 0 || x >= this.wide - 1 || z >= this.wide - 1) return 0;
    const p = x + z * this.wide;
    if (this.vs[p] === this.stamp) return this.count[p];
    this.vs[p] = this.stamp; this.count[p] = 0;
    const S = this.S, cs = this.cells;
    // (the frames of the playground: a short way over and under everything is a long one, so there going up and down counts)
    if (this.fly && !this.known) { const c = cs.cell(this.ox + x, this.oz + z); if (c) { this.known = true; this.tiers = !!c.bal; } }
    let n = stances(S, cs, this.ox + x, this.oz + z, this.fly ? GAP : 0, this.climbs && !!this.src.rock);
    if (n && !this.fly) {   // the pit is not a place
      const c = cs.cell(this.ox + x, this.oz + z);
      if (c.zone && S.stand[0] < c.zone.base - 40) n = 0;
    }
    let id = p * STOREYS;
    const pipes = this.fly && n ? this.pipes(x, z) : null;
    if (pipes) return (this.count[p] = this.around(id, n, pipes, (this.ox + x + 1) * CELL, (this.oz + z + 1) * CELL));
    const tubes = this.slides && n ? this.pipes(x, z) : null;
    for (let k = 0; k < n; k++) {
      if (tubes && this.barred(tubes, S.stand[k], (this.ox + x + 1) * CELL, (this.oz + z + 1) * CELL)) continue;
      if (S.steep[k] && !this.gym(p, S.stand[k])) continue;   // (in the rooms a slope is a flight of blocks, with nothing to hold)
      this.stand[id] = S.stand[k]; this.head[id] = S.head[k]; this.spaces[id] = S.at[k]; this.swim[id] = S.swim[k]; this.out[id] = S.out[k]; this.steep[id++] = S.steep[k];
    }
    return (this.count[p] = id - p * STOREYS);
  }
  // the slides about footprint (x, z), or null
  pipes(x, z) {
    const c = this.cells.cell(this.ox + x + 1, this.oz + z + 1);
    return c && pipesAt(this.cells, c, this.ox + x + 1, this.oz + z + 1);
  }
  // does a slide hang in the way of somebody who stands there? (as Slide.fend has it)
  barred(pipes, y, wx, wz) { return pipes.some((q) => q.y - q.r < y + 1.7 && q.y + (q.tube ? 1 : .1) * q.r > y + STEP_UP && (q.x - wx) ** 2 + (q.z - wz) ** 2 < (q.r + .3) ** 2); }
  // the n bands in S, less the slides that go through them, as nodes from `id` on
  around(id, n, pipes, wx, wz) {
    const S = this.S, near = pipes.filter((q) => (q.x - wx) ** 2 + (q.z - wz) ** 2 < (q.r + RH) ** 2).sort((a, b) => a.y - a.r - b.y + b.r);
    let m = 0;
    for (let k = 0; k < n; k++) {
      let lo = S.stand[k];
      const add = (hi) => { if (hi - lo >= GAP && m < STOREYS) { this.stand[id + m] = lo; this.head[id + m] = hi; this.spaces[id + m] = S.at[k]; this.swim[id + m] = S.swim[k]; this.out[id + m] = S.out[k]; this.steep[id + m++] = S.steep[k]; } };
      for (const q of near) if (q.y + q.r > lo && q.y - q.r < S.head[k]) { add(q.y - q.r); lo = Math.max(lo, q.y + q.r); }
      add(S.head[k]);
    }
    return m;
  }
  // is there gym, not a room, at height y over footprint p?
  gym(p, y) {
    const r = this.src.rock;
    if (!r) return false;
    const bi = Math.floor((this.ox + p % this.wide + 1) / 48), bj = Math.floor((this.oz + ((p / this.wide) | 0) + 1) / 48), L = r.floorAt(y), k = this.spot;
    if (k[0] !== bi || k[1] !== bj || k[2] !== L || k[3] === null) this.spot = [bi, bj, L, r.box(bi, bj, L) || 0];
    const b = this.spot[3];
    return !b || y < b[0] * 3 || y >= b[1] * 3;
  }
  // is all that is under footprint b, between height from and its floor at `to`, open over the height of a chest? (a deck: nothing leads up to it from there)
  hangs(b, from, to) {
    const p = (b / STOREYS) | 0, cs = this.cells;
    for (let k = 0; k < 4; k++) {
      const c = cs.cell(this.ox + p % this.wide + (k & 1), this.oz + ((p / this.wide) | 0) + (k >> 1)), i = cs.ci;
      let open = false;
      for (let q = 0, n = 1 + (c?.decks ? c.decks.length : 0); q < n && !open; q++) { const f = floorOf(c, i, q), h = ceilOf(c, i, q); if (f > to - .3) break; open = h > from + 1.7 && h < to + .1 && h - f > .8; }
      if (!open) return false;
    }
    return true;
  }
  // may a body on node a move to node b = a + move m? (b must exist) Returns how it gets there:
  // 0 it can't, 1 walking (or dropping), 2 climbing, 3 up onto a ledge
  edge(a, b, m) {
    const [dx, dz, dist, side] = MOVES[m];
    if (this.fly) return Math.min(this.head[a], this.head[b]) - Math.max(this.stand[a], this.stand[b]) >= GAP ? 1 : 0;
    const from = this.stand[a], to = this.stand[b];
    if (this.climbs && dist === 1 && (Math.abs(to - from) > UP || this.steep[b]) && this.gym((a / STOREYS) | 0, from) && this.gym((b / STOREYS) | 0, to))
      return Math.min(this.head[a], this.head[b]) - Math.max(from, to) >= BODY && (to < from || !this.hangs(b, from, to)) ? 2 : 0;
    if (dist === 2 && to > (this.swim[a] ? this.out[a] : from + UP)) {   // (a ladder may stand in the water)
      if (this.head[a] < to + (this.ledges ? STOOP : BODY)) return 0;
      const p = (a / STOREYS) | 0, top = climbTop(this.cells, this.ox + (p % this.wide), this.oz + ((p / this.wide) | 0), this.spaces[a], from, side);
      if (top !== null && Math.abs(top - to) <= UP) return 2;
      return this.ledges && !this.swim[a] && to <= from + LEDGE_UP + .02 && this.head[a] >= to + STOOP && !this.steep[b] ? 3 : 0;
    }
    if (!sameSpaces(this.spaces[a], this.spaces[b], dx, dz)) return 0;       // never change storey inside a cell
    if (this.swim[a] && to <= this.out[a]) return 1;                         // climbing out of the water, or the balls
    if (dist === 1) return this.head[b] >= from + BODY - 1e-3 && to <= from + UP ? 1 : 0;
    return to < from - 0.01 && this.head[b] >= from + BODY ? 1 : 0;          // a drop
  }
  // the standable node nearest a world position (and height); -1 if there is none within reach
  nodeAt(wx, wy, wz, reach = 3, maxDy = 1.3) {
    this.sync();
    const fx = wx / CELL - this.ox - 1, fz = wz / CELL - this.oz - 1;
    const x0 = Math.round(fx), z0 = Math.round(fz);
    let best = -1, bd = 1e9;
    for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) for (let l = 0, n = this.places(x0 + dx, z0 + dz); l < n; l++) {
      const x = x0 + dx, z = z0 + dz, id = (x + z * this.wide) * STOREYS + l;
      // walking: how far the floor is from wy; flying: how far wy is from the band
      const dy = !this.fly ? Math.abs(this.stand[id] - wy) : wy < this.stand[id] ? this.stand[id] - wy : wy > this.head[id] ? wy - this.head[id] : 0;
      if (dy > maxDy) continue;
      const d = Math.hypot(x - fx, z - fz) + dy * 2;
      if (d < bd) { bd = d; best = id; }
    }
    return best;
  }
  wx(id) { return (this.ox + (((id / STOREYS) | 0) % this.wide) + 1) * CELL; }
  wz(id) { return (this.oz + ((id / STOREYS / this.wide) | 0) + 1) * CELL; }

  // ---- A* (weighted, time-sliced): begin(), then step(budget) until it stops returning 'busy'
  begin(sx, sy, sz, tx, ty, tz) {
    const mx = (sx + tx) / 2, mz = (sz + tz) / 2;
    if (Math.abs(mx / CELL - this.ox - this.wide / 2) > 40 || Math.abs(mz / CELL - this.oz - this.wide / 2) > 40) this.recentre(mx, mz);
    else this.stamp++;
    const s = this.nodeAt(sx, sy, sz), t = this.nodeAt(tx, ty, tz);
    this.path = null;
    if (s < 0 || t < 0) { this.state = 'fail'; return this.state; }
    this.goal = t; this.gx = ((t / STOREYS) | 0) % this.wide; this.gz = (t / STOREYS / this.wide) | 0;
    this.hn = 0; this.spent = 0;
    this.gs[s] = this.stamp; this.g[s] = 0; this.from[s] = -1; this.closed[s] = 0;
    this.f[s] = this.h(s);
    this.deep = this.fly && !!this.src.rock;
    if (this.deep) this.up[s] = this.within(s, sy);
    this.push(s);
    this.state = 'busy';
    return this.state;
  }
  // where in its band something flying keeps, about (monster.js `hover`)
  height(id) { return this.stand[id] + Math.min(2.9, (this.head[id] - this.stand[id]) / 2); }
  h(id) { const p = (id / STOREYS) | 0; return (Math.abs((p % this.wide) - this.gx) + Math.abs(((p / this.wide) | 0) - this.gz)) * 1.25; }
  // the height nearest to y at which something flying fits into band id
  within(id, y) { return Math.max(this.stand[id] + GAP / 2, Math.min(this.head[id] - GAP / 2, y)); }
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
    this.sync();
    if (this.state !== 'busy') return this.state;
    const st = this.stamp;
    while (budget-- > 0) {
      if (!this.hn || this.spent++ > this.limit) { this.state = 'fail'; return this.state; }
      const a = this.pop();
      if (this.closed[a]) continue;
      this.closed[a] = 1;
      if (a === this.goal) { this.finish(); return this.state; }
      const p = (a / STOREYS) | 0, ax = p % this.wide, az = (p / this.wide) | 0;
      for (let m = 0, nm = this.fly ? 4 : 8; m < nm; m++) {
        const dist = MOVES[m][2], bx = ax + MOVES[m][0], bz = az + MOVES[m][1];
        for (let l = 0, n = this.places(bx, bz); l < n; l++) {
          const b = (bx + bz * this.wide) * STOREYS + l;
          if (this.gs[b] === st && this.closed[b]) continue;
          const how = this.edge(a, b, m);
          if (!how) continue;
          // swimming is slower, and climbing a good deal slower
          const g = this.g[a] + (how === 3 ? GETTING_UP : how === 2 ? (this.steep[b] ? CLIMBING : dist) + Math.abs(this.stand[b] - this.stand[a]) / CELL * CLIMBING : !this.fly && this.swim[b] ? dist / (this.swim[b] === 2 ? IN_BALLS : SWIM_SPEED) : dist) + (this.tiers ? Math.abs(this.height(b) - this.height(a)) / CELL : 0) + (this.deep ? Math.abs(this.within(b, this.up[a]) - this.up[a]) / CELL : 0);   // (in the gym up and down take as long as along, or it would go by way of the hall below)
          if (this.gs[b] === st && this.g[b] <= g) continue;
          if (this.deep) this.up[b] = this.within(b, this.up[a]);
          this.gs[b] = st; this.closed[b] = 0; this.g[b] = g; this.from[b] = a; this.f[b] = g + this.h(b);
          this.push(b);
        }
      }
    }
    return this.state;
  }
  finish() {
    const out = [];
    for (let id = this.goal; id >= 0; id = this.from[id]) out.push({ x: this.wx(id), z: this.wz(id), y: this.stand[id], h: this.head[id], swim: !this.fly && this.swim[id] > 0, steep: !this.fly && this.steep[id] === 1, climb: false });
    out.reverse();
    // (climb: this point is reached up a wall)
    if (!this.fly) for (let k = 1; k < out.length; k++) out[k].climb = out[k].steep || out[k].y > out[k - 1].y + (out[k - 1].swim ? SWIM + CLIMB + 1e-3 : UP);
    this.path = out;
    this.state = 'done';
  }
  // could a body walk the straight line from (x0, z0) at floor height y to (x1, z1) without a drop?
  walkLine(x0, y, z0, x1, z1) {
    this.sync();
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
    for (let l = 0, n = this.places(x, z); l < n; l++) {
      const id = (x + z * this.wide) * STOREYS + l, v = this.stand[id];
      if (Math.abs(v - y) <= UP && (s === null || Math.abs(v - y) < Math.abs(s - y))) { s = v; this.room = this.head[id] - v; }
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
        if (c.bal && c.bal[i] > f) f = c.bal[i];        // (nor in balls)
        if (f > 5000) return false;
        // the space y is in, or the nearest one
        if (c.decks) for (let k = 1; k <= c.decks.length && y > h; k++) {
          const f2 = floorOf(c, i, k);
          if (f2 > 5000 || (y < f2 && y - h <= f2 - y)) break;
          f = f2; h = ceilOf(c, i, k); w = false;
        }
        if (f > lo) { lo = f; wet = w; } else if (f === lo && w) wet = true;
        if (h < hi) hi = h;
      }
    }
    // (over or under a slide, whichever side of it y is)
    const c = cs.cell(Math.floor(x / CELL), Math.floor(z / CELL)), L = c && pipesAt(cs, c, Math.floor(x / CELL), Math.floor(z / CELL));
    if (L) for (const q of L) {
      if ((q.x - x) ** 2 + (q.z - z) ** 2 >= (q.r + rh) ** 2) continue;
      if (y > q.y) { if (q.y + q.r > lo && hi - q.y - q.r > 0.95) { lo = q.y + q.r; wet = false; } }
      else if (q.y - q.r < hi && q.y - q.r - lo > 0.95) hi = q.y - q.r;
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
      if (!openTo(c, i, ylo, yhi) || (ylo < c.wat[i] && ylo >= c.F[i]) || (c.bal && ylo < c.bal[i] && ylo >= c.F[i])) return false;
      const L = pipesAt(cs, c, gx, gz);
      if (L && swept(L, x0, z0, x1, z1, ylo, yhi, rh)) return false;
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
