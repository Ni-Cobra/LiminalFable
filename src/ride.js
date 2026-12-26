// The body on a belt (belts.js: moving walkways, baggage belts, carousels). On their feet the ground simply goes: every step of the
// simulation the operator is taken along with it, shoes and all, and turned with it in a bend, so standing still, walking with
// it and walking against it all come out by themselves. The body keeps its momentum as it gets on or off, which is the lurch.
// Where a belt goes through a wall there is a metre of room. There they go down on it, feet first, and it has them until there
// is room to stand again on the far side; they can shove themselves along with it or against it. Pure; Player asks it.
import { BODY, CELL, storeyAt, ceilOf, floorOf } from './genlib.js';
import { clamp, ease } from './kinematics.js';
import { onBelt, pointAt } from './belts.js';

const DOWN = .5;                 // seconds to get down on it
const SEAT = .4, STAND = 1.62;   // eyes over the rubber, lying; over the feet
const CRAWL = 1.1;               // how fast they shove themselves along (m/s): faster than any belt runs, so that they can always get out again
const AHEAD = 1.15;              // how far before the wall they go down (m)
const TOL = .3;
const Q = {}, S = {};

export class Ride {
  constructor() { this.things = []; this.reset(); }
  reset() {
    this.on = null;              // the belt they lie on
    this.under = null;           // the one they stand on
    this.vx = this.vz = 0;       // how fast the ground goes under them
    this.s = 0; this.v = 0; this.t = 0; this.low = this.was = 0; this.side = 0; this.dir = 1; this.from = null; this.in = false;
  }
  belts(p, x = p.x, z = p.z) { return p.chunks.cell(Math.floor(x / CELL), Math.floor(z / CELL), p.y)?.belts || null; }
  // the belt that goes over (x, z) at height y, and in Q where along it that is
  find(p, x, z, y, but = null, pad = 0) {
    const list = this.belts(p, x, z);
    if (list) for (const b of list) if (b !== but && b.id !== but?.id && onBelt(b, x, z, y, TOL, Q, pad)) return b;
    return null;
  }
  // How much room there is over the rubber `s` metres along belt b (past its end, straight on)
  room(p, b, s) {
    const q = pointAt(b, s, S), c = p.chunks.cell(Math.floor(q.x / CELL), Math.floor(q.z / CELL), q.y);
    if (!c) return 9;
    const i = p.chunks.ci, k = storeyAt(c, i, q.y, .3);
    return floorOf(c, i, k) > 5000 ? 0 : ceilOf(c, i, k) - q.y;
  }
  // ---- on their feet: called before every step the body takes
  carry(dt, p) {
    this.low = this.on ? this.low : this.low < .002 ? 0 : this.low * Math.exp(-dt * 4.5);
    const b = p.grounded ? this.find(p, p.x, p.z, p.y) : null, v = b ? b.v : 0, vx = v * Q.tx || 0, vz = v * Q.tz || 0;
    // (what the ground gains they have lost, against it; in the air they keep what it gave them)
    const dx = vx - this.vx, dz = vz - this.vz, jerk = Math.hypot(dx, dz);
    if (jerk > 1e-9) {
      const bent = b && b === this.under;
      if (!bent) { p.vx -= dx; p.vz -= dz; }
      if (!bent && jerk > .25 && p.grounded) p.events.push({ type: 'belt', v: jerk, on: !!b, walk: (b || this.under)?.walk });
    }
    this.vx = vx; this.vz = vz; this.under = b;
    if (!v) return;
    // (the edges of a baggage belt are raised: a shoe that comes near one is turned in again)
    const in_ = !b.walk && Math.abs(Q.side) > .42 ? -Math.sign(Q.side) * .16 * dt : 0;
    this.shift(p, vx * dt - Q.tz * in_, vz * dt + Q.tx * in_);
    if (Q.bend) p.slide.carry(p, Q.bend * v * dt);
  }
  // the body and everything it has on the ground, moved along
  shift(p, x, z) {
    p.x += x; p.z += z;
    for (const f of p.body.legs.feet) for (const q of [f.plant, f.ankle, f.from, f.target]) { q.x += x; q.z += z; }
  }
  // The rubber itself is what they stand on, not the cells under it (on a slope those are steps)
  ground(p, g) {
    const b = this.find(p, p.x, p.z, p.y, null, .08);
    return b && Math.abs(Q.y - g) < .4 ? Q.y : g;
  }
  // What else is on it gives way to nobody: it pushes past (cargo.js says where it all is)
  fend(p) {
    for (const t of this.things) {
      const dx = p.x - t.x, dz = p.z - t.z, d2 = dx * dx + dz * dz, R = t.r + .24;
      if (d2 >= R * R || p.y > t.y + t.h || p.y + 1.6 < t.y) continue;
      const d = Math.sqrt(d2) || 1e-3;
      p.x += dx / d * (R - d); p.z += dz / d * (R - d);
    }
  }
  // ---- a wall coming, with a hole in it for the belt: down they go. True while it has them
  prepare(dt, p) {
    const b = this.under;
    if (!b || !p.grounded || b.walk) return false;
    const L = p.body.legs, w = Math.hypot(L.wishX, L.wishZ), q = this.find(p, p.x, p.z, p.y);
    if (!q) return false;
    const s = Q.s, side = Q.side, wish = w > .1 ? (L.wishX * Q.tx + L.wishZ * Q.tz) / w : 0;
    if (w > .1 && Math.abs(wish) < .55) return false;   // (getting off)
    const net = b.v + (w > .1 ? Math.sign(wish) * 1.2 : 0), dir = Math.sign(net);
    if (!dir) return false;
    let hole = false;
    for (let d = .3; d <= AHEAD && !hole; d += .28) {
      const h = this.room(p, b, s + dir * d);
      if (h < .7) return false;   // (that is a wall)
      hole = h < BODY;
    }
    if (!hole) return false;
    Object.assign(this, { on: b, s, side: clamp(side, -.4, .4), t: 0, dir, v: b.v + dir * Math.min(1.2, Math.max(0, dir * (p.vx * Q.tx + p.vz * Q.tz))), from: { x: p.x, y: p.y, z: p.z }, in: false, was: this.low });   // (was: they may not be quite up yet from the last time)
    p.vx = p.vy = p.vz = p.sink = 0; L.ax = L.az = 0;
    p.events.push({ type: 'lieDown' });
    return true;
  }
  // ---- lying on it
  advance(dt, p, keys) {
    let b = this.on;
    this.t += dt;
    const q0 = pointAt(b, this.s, Q), f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    // (forward is the way they look, or if they look aside, the way they were going)
    const facing = -Math.sin(p.yaw) * q0.tx - Math.cos(p.yaw) * q0.tz, way = Math.abs(facing) > .25 ? Math.sign(facing) : this.dir;
    this.v += (b.v + f * way * CRAWL - this.v) * (1 - Math.exp(-dt * 6));
    // (not down yet, and the wall already there: the rubber slips under them for a moment)
    if (this.t < DOWN && this.room(p, b, this.s) >= BODY && this.room(p, b, this.s + Math.sign(this.v) * .36) < BODY) this.v = 0;
    let s = this.s + this.v * dt;
    if (!b.loop && (s < 0 || s > b.len)) {   // on to the next, where there is one
      const e = pointAt(b, s < 0 ? -.12 : b.len + .12, S), x = e.x, z = e.z, n = this.find(p, x, z, e.y, b);
      if (n) { b = this.on = n; s = Q.s; this.side = Q.side;   // (from where they are: it may lie across the way they came)
        this.v = clamp(this.v, n.v - CRAWL, n.v + CRAWL); } else { s = clamp(s, 0, b.len); this.v = 0; }
    }
    this.s = s;
    const q = pointAt(b, s, Q), bend = q.bend * this.v * dt, k = ease(this.t / DOWN);
    if (bend) p.slide.carry(p, bend);
    this.side *= Math.exp(-dt * 1.2);
    const x = q.x - q.tz * this.side, z = q.z + q.tx * this.side, F = this.from;
    F.x += q.tx * this.v * dt * (1 - k); F.z += q.tz * this.v * dt * (1 - k);
    p.x = F.x + (x - F.x) * k; p.z = F.z + (z - F.z) * k; p.y = F.y + (q.y - F.y) * k;
    p.vx = q.tx * this.v; p.vz = q.tz * this.v; p.vy = 0; p.speed = 0; p.grounded = false; p.frozen = false;
    const up = this.room(p, b, s), near = Math.min(up, this.room(p, b, s + .4), this.room(p, b, s - .4));
    p.roof = q.y + near + 2 * (1 - k); this.low = (STAND - SEAT) * k + this.was * (1 - k);
    p.camFeet = p.y - this.low; p.camRise = 0;
    if ((up < BODY) !== this.in) { this.in = !this.in; p.events.push({ type: 'flaps', v: Math.abs(this.v), in: this.in }); p.body.rotation.x.v -= .5; }
    // room to stand, and nothing coming: up again
    if (k < 1 || near < BODY) return;
    const on = Math.sign(this.v);
    for (let d = .5; on && d <= AHEAD; d += .3) if (this.room(p, b, s + on * d) < BODY && this.room(p, b, s + on * d) > .7) return;
    this.on = null; this.under = b; this.vx = b.v * q.tx; this.vz = b.v * q.tz;
    p.vx -= this.vx; p.vz -= this.vz; p.grounded = true; p.camFeet = p.y - this.low; p.roof = 1e9; p.jump.reset();
    p.body.legs.replant(p);
    p.events.push({ type: 'getUp' });
  }
  get hidden() { return !!this.on && this.in; }
}
