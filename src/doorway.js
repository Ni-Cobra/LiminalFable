// Finding the door. The body has mass and answers late, so lining it up with a 1 m doorway by keys
// alone is hard. Nobody walks into the wall beside a door: when the way the operator means to go
// ends against a wall and there is an opening right next to it, their feet take them to it.
// Only the wish bends (legs.js `drive`): the same legs push the same body, and the gaze stays put.
// It never happens towards a drop, away from the side they are already heading for, at furniture
// (you may be walking up to it), along a wall, in the air or in deep water.
import { CELL, STEP_UP, openTo } from './genlib.js';
import { clamp, wrap } from './kinematics.js';

const R = .28, EYE = 1.6;
export const REACH = .9;     // how far to the side (m) the body's centre may have to move
const FACING = .64;          // cosine off head on (50°): met more slantwise, a wall is slid along, not walked into
const ROOM = .07;            // left between the shoulder and the jamb
const DEPTH = 3;             // cells that must be clear from the face of the wall on: a niche is not a door
const SPAN = 4;              // columns looked at on either side of the body's

export class Doorway {
  constructor() { this.cols = new Uint8Array(2*SPAN + 1); this.reset(); }
  reset() { this.turn = 0; this.side = 0; this.door = null; }
  // (wx, wz): the wish. Returns how far to turn it (radians, about y, x towards z)
  advance(dt, p, wx, wz) {
    const w = Math.hypot(wx, wz), want = w > .01 ? this.find(p, wx/w, wz/w) : 0;
    if (w <= .01) this.door = null;
    this.side = Math.sign(want);
    this.turn += (want - this.turn) * (1 - Math.exp(-dt*12));
    return this.turn;
  }
  find(p, dx, dz) {
    if (!p.grounded || p.swimming || p.climb || p.getup.on || p.jump.loading || p.jump.airborne) { this.door = null; return 0; }
    const through = this.commit(p, dx, dz);
    if (through !== null) return through;
    const wall = this.wall(p, dx, dz);
    if (!wall) return 0;
    // From here on: a is the axis through the wall, b the one along it.
    const { alongX, row } = wall;
    const da = alongX ? dx : dz, db = alongX ? dz : dx;
    const pa = alongX ? p.x : p.z, pb = alongX ? p.z : p.x;
    const way = Math.sign(da), from = Math.floor(pa/CELL), mid = Math.floor(pb/CELL);
    for (let k = -SPAN; k <= SPAN; k++) this.cols[k + SPAN] = this.column(p, alongX, mid + k, from, row, way);
    let best = 0, cost = REACH, lo = 0, hi = 0;
    for (let k = -SPAN; k <= SPAN; k++) {
      if (this.cols[k + SPAN] < 2) continue;
      const first = k;
      while (k < SPAN && this.cols[k + 1 + SPAN] === 2) k++;
      if (k === first) continue;   // one cell: too narrow for the body
      const least = (mid + first)*CELL + R + ROOM, most = (mid + k + 1)*CELL - R - ROOM;
      const to = clamp(pb, least, most), s = to - pb;
      if (Math.abs(s) < .01 || (s*db < 0 && Math.abs(db) > .35)) continue;
      // nothing in the way of the sidestep
      const a = Math.floor((Math.min(pb, to) - R + .01)/CELL) - mid, b = Math.floor((Math.max(pb, to) + R - .01)/CELL) - mid;
      let free = true;
      for (let q = a; q <= b && free; q++) free = Math.abs(q) <= SPAN && this.cols[q + SPAN] > 0;
      if (!free) continue;
      // (between two doors as near as each other, keep to the one already chosen)
      const c = Math.abs(s) - (this.side && Math.sign(this.angle(alongX, way, s, 1, dx, dz)) === this.side ? .15 : 0);
      if (c < cost) { cost = c; best = s; lo = least; hi = most; }
    }
    if (!best) return 0;
    // Be in line with it a little before the wall; against the wall, sidle along it.
    const face = (way > 0 ? row : row + 1)*CELL;
    const ahead = Math.abs(face - pa) - R - .15*Math.hypot(p.vx, p.vz);
    this.door = { alongX, way, face, lo, hi };
    return this.angle(alongX, way, best, Math.max(.25, ahead), dx, dz);
  }
  // The last step to a door they have made for, and through it: straight on, shedding the speed of
  // the sidestep, which would carry the body past. Null when there is none (or they turn away).
  commit(p, dx, dz) {
    const D = this.door;
    if (!D) return null;
    const left = ((D.alongX ? p.x : p.z) - D.face)*-D.way;   // to the face of the wall
    const pb = D.alongX ? p.z : p.x, vb = D.alongX ? p.vz : p.vx;
    if (left < -CELL || (D.alongX ? dx : dz)*D.way < .5 || pb < D.lo - REACH || pb > D.hi + REACH) return this.door = null;
    if (left > R + .25 + .1*Math.hypot(p.vx, p.vz)) return null;   // still on the way: look again
    const q = pb + .2*vb;
    return this.angle(D.alongX, D.way, clamp(q, D.lo, D.hi) - q, Math.max(.25, left - R), dx, dz);
  }
  angle(alongX, way, s, ahead, dx, dz) {
    const a = way*ahead;
    return wrap((alongX ? Math.atan2(s, a) : Math.atan2(a, s)) - Math.atan2(dz, dx));
  }
  // The first thing the body would walk into, if it is a wall met more or less head on: the axis
  // through it and its row of cells
  wall(p, dx, dz) {
    const far = .55 + .35*Math.hypot(p.vx, p.vz), r = R + .02;
    let y = p.y;
    for (let t = .05; t <= far; t += .1) {
      const x = p.x + dx*t, z = p.z + dz*t;
      for (let gz = Math.floor((z - r)/CELL); gz <= (z + r)/CELL; gz++) for (let gx = Math.floor((x - r)/CELL); gx <= (x + r)/CELL; gx++) {
        const nx = clamp(x, gx*CELL, (gx + 1)*CELL) - x, nz = clamp(z, gz*CELL, (gz + 1)*CELL) - z, d = Math.hypot(nx, nz);
        if (d >= r || nx*dx + nz*dz < FACING*d || !p.blocked(gx, gz, y)) continue;
        if (!this.solid(p, gx, gz, y)) return null;
        const alongX = Math.abs(nz) < 1e-6 && d ? true : Math.abs(nx) < 1e-6 && d ? false : Math.abs(dx) > Math.abs(dz);
        return { alongX, row: alongX ? gx : gz };
      }
      if (!p.blocked(Math.floor(x/CELL), Math.floor(z/CELL), y) && p.fl > -1e8) y = p.fl;   // up or down a stair on the way
    }
    return null;
  }
  // nothing to see over or through at eye level (a desk or a counter is not a wall)
  solid(p, gx, gz, y) {
    const c = p.chunks.cell(gx, gz, y + .9);
    if (!c) return false;
    const i = p.chunks.ci, e = y + EYE;
    return !openTo(c, i, e, e);
  }
  // one column of cells, from the body's row on: 0 blocked before the wall, 1 clear up to it,
  // 2 clear on through (stairs count as clear, a drop does not)
  column(p, alongX, b, from, row, way) {
    let y = p.y;
    for (let a = from; a !== row + way*DEPTH; a += way) {
      if (p.blocked(alongX ? a : b, alongX ? b : a, y) || p.fl < y - STEP_UP) return (row - a)*way > 0 ? 0 : 1;
      y = p.fl;
    }
    return 2;
  }
}
