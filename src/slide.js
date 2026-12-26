// The body on a slide (arch-play.js `slides`: a line of points along the bottom of the trough). Walk into the mouth of
// one and you sit down in it; after that it takes you. Your speed is what the slope gives and the plastic and the
// air leave of it, bends throw you up the wall, and as the slide turns it turns you with it, whichever way you
// are looking. At the end it lets go of you in the air. There is no way back up. Pure; Player asks it.
import { STEP_UP } from './genlib.js';
import { GRAVITY } from './jump.js';
import { clamp, ease, wrap } from './kinematics.js';
import { frameAt } from './slidemesh.js';
import { SEG } from './arch-play.js';
import { ROUND } from './arrival.js';

const RUB = .115, AIR = .055, BRAKE = .3;   // friction of a trouser seat, of the air (per metre, at speed squared), of two hands and two shoes
const SIT = .7;                             // seconds to sit down in it
const SEAT = .47, STAND = 1.62;             // eyes over the trough; over the feet
const A = {}, C = {};

export class Slide {
  constructor() { this.reset(); }
  reset() {
    this.on = null; this.s = 0; this.v = 0; this.t = 0; this.low = 0; this.swing = 0; this.sway = 0; this.push = 0; this.braking = false;
    this.list = []; this.bi = NaN; this.bj = NaN; this.look = 0; this.seam = 0;
  }
  get tube() { return !!this.on && this.on.tube; }
  // the slides about here (they are kept with the block they begin in, which need not be the one they pass through)
  near(p) {
    const bi = Math.floor(p.x/24), bj = Math.floor(p.z/24);
    if (bi === this.bi && bj === this.bj && this.look > 0) return this.list;
    this.bi = bi; this.bj = bj; this.look = 90; this.list = [];
    if (p.chunks.rock) return this.list;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const c = p.chunks.cell((bi + a)*48 + 24, (bj + b)*48 + 24, p.y);
      if (c?.slides) this.list.push(...c.slides);
    }
    return this.list;
  }
  // Pushed against the hole it begins in: in they go. True while the slide has them.
  prepare(dt, p) {
    this.look--;
    this.low *= Math.exp(-dt*4.2);
    if (this.low < .002) this.low = 0;
    const L = p.body.legs, w = Math.hypot(L.wishX, L.wishZ);
    if (w < .1 || !p.grounded) { this.push = 0; return false; }
    for (const s of this.near(p)) {
      const P = s.pts, dx = P[3] - P[0], dz = P[5] - P[2], l = Math.hypot(dx, dz), rx = p.x - P[0], rz = p.z - P[2];
      const along = (rx*dx + rz*dz)/l, side = (rx*dz - rz*dx)/l;
      if (along > .3 || along < -.52 || Math.abs(side) > .46 || Math.abs(P[1] - .1 - p.y) > .4) continue;
      if ((L.wishX*dx + L.wishZ*dz)/(l*w) < .6) continue;
      if ((this.push += dt) < .12) return false;
      Object.assign(this, { on: s, s: .35, v: 1.1, t: 0, swing: 0, sway: 0, push: 0, seam: 0, from: { x: p.x, y: p.y, z: p.z } });
      p.vx = p.vy = p.vz = p.sink = 0; L.ax = L.az = 0;
      p.events.push({ type: 'slideIn', tube: s.tube });
      return true;
    }
    this.push = 0;
    return false;
  }
  // where the line is at s metres along, and its frame
  point(s) {
    const P = this.on.pts, n = P.length/3, f = clamp(s/SEG, 0, n - 1.001), k = Math.floor(f), u = f - k;
    frameAt(P, k, A); frameAt(P, k + 1, C);
    for (const q of ['tx', 'ty', 'tz', 'sx', 'sz', 'ux', 'uy', 'uz']) A[q] += (C[q] - A[q])*u;
    A.x = P[k*3] + (P[k*3 + 3] - P[k*3])*u; A.y = P[k*3 + 1] + (P[k*3 + 4] - P[k*3 + 1])*u; A.z = P[k*3 + 2] + (P[k*3 + 5] - P[k*3 + 2])*u;
    return A;
  }
  advance(dt, p, keys) {
    const S = this.on, len = (S.pts.length/3 - 1)*SEG;
    this.t += dt;
    const sit = ease(this.t/SIT), h0 = this.point(this.s), a0 = Math.atan2(-h0.tx, -h0.tz), slope = -h0.ty;
    this.braking = !!(keys.KeyS || keys.ArrowDown) && this.v > .8;
    const flat = Math.sqrt(Math.max(0, 1 - slope*slope));
    this.v += dt*(GRAVITY*slope - GRAVITY*flat*(RUB + (this.braking ? BRAKE : 0)) - AIR*this.v*this.v);
    this.v = Math.max(this.v, .8)*(sit < 1 ? .4 + .6*sit : 1);
    const go = this.v*dt*sit;
    this.s += go;
    const q = this.point(this.s), turn = wrap(Math.atan2(-q.tx, -q.tz) - a0);
    // thrown up the outside of a bend, and swinging back past the bottom after it
    const bend = go > 1e-6 ? clamp(turn/go, -1.2, 1.2) : 0, r = Math.max(.3, S.r - .1);
    this.sway += dt*((this.v*this.v*bend*Math.cos(this.swing) - GRAVITY*Math.sin(this.swing))/r*.6 - 3*this.sway);
    this.swing = clamp(this.swing + dt*this.sway, S.tube ? -1.5 : -.9, S.tube ? 1.5 : .9);
    this.carry(p, turn);
    const side = Math.sin(this.swing)*r, up = (1 - Math.cos(this.swing))*r, f = this.from;
    const x = q.x + q.sx*side, y = q.y + up, z = q.z + q.sz*side;
    p.x = f.x + (x - f.x)*sit; p.y = f.y + (y - f.y)*sit; p.z = f.z + (z - f.z)*sit;
    p.vx = q.tx*this.v; p.vy = q.ty*this.v; p.vz = q.tz*this.v;
    p.speed = 0; p.grounded = false; p.frozen = false;
    p.roof = S.tube ? q.y + 2*S.r - .01 + 3*(1 - sit) : 1e9;
    this.low = (STAND - SEAT)*sit;
    p.camFeet = p.y - this.low; p.camRise = 0;
    // the case leans with them
    p.body.rotation.z.v -= dt*300*this.swing*sit;
    if (Math.floor(this.s/(5*SEG)) !== this.seam && sit === 1) { this.seam = Math.floor(this.s/(5*SEG)); p.events.push({ type: 'seam', v: this.v }); p.body.mount.y.v -= .012*this.v; }
    // (one that has no end: up again, a whole number of rounds)
    if (S.endless && this.s > S.coil[1]*SEG) this.hop(p, S, this.s - ROUND*SEG);
    else if (this.s >= len) {
      this.on = null; this.push = 0;
      p.events.push({ type: 'slideOut', v: this.v });
      p.jump.reset();
      p.body.legs.replant(p);
    }
  }
  // far enough down one that has no end for there to be nothing to see but the tube, and it the same as ever (arrival.js)
  deep(p) { const S = this.on; return this.t > SIT && this.s > S.coil[0]*SEG && p.y < S.own[1] - 1; }
  // the slide somebody arrives by, if there is one about `at`
  arriving(chunks, at) {
    const bi = Math.floor(at.x/24), bj = Math.floor(at.z/24);
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) for (const s of (!chunks.rock && chunks.get(bi + a, bj + b)?.slides) || []) if (s.arrives) return s;
    return null;
  }
  // ... and on it, all at once: sitting, some two seconds before its end
  board(p, S) {
    const s = Math.max(0, (S.pts.length/3 - 1)*SEG - 13); this.on = S; this.s = s;
    const q = this.point(s); p.x = q.x; p.y = q.y; p.z = q.z; p.grounded = false;
    this.carry(p, wrap(Math.atan2(-q.tx, -q.tz) - p.yaw));
    Object.assign(this, { v: 6.6, t: 9, swing: 0, sway: 0, seam: Math.floor(s/(5*SEG)), from: { x: q.x, y: q.y, z: q.z } });
    p.update(1/60, {});
  }
  // From where they are on this slide to the point s metres along slide `to`, which is just like it there (arrival.js): the body and all it is
  // doing are turned and moved as the one place lies to the other, so that nothing in the picture changes
  hop(p, to, s) {
    const a = this.point(this.s), ax = a.x, ay = a.y, az = a.z, yaw = Math.atan2(-a.tx, -a.tz);
    this.on = to; this.s = s; this.seam = Math.floor(s/(5*SEG));
    const b = this.point(s), d = wrap(Math.atan2(-b.tx, -b.tz) - yaw), c = Math.cos(d), q = Math.sin(d), H = p.body;
    const turn = (o, x, z, X = 0, Z = 0, u = 0, v = 0) => { const k = o[x] - X, m = o[z] - Z; o[x] = u + k*c + m*q; o[z] = v + m*c - k*q; };
    turn(p, 'x', 'z', ax, az, b.x, b.z); p.y += b.y - ay; p.camFeet += b.y - ay; p.roof = 1e9;
    turn(H.lens, 'x', 'z', ax, az, b.x, b.z); H.lens.y += b.y - ay;
    turn(p, 'vx', 'vz'); turn(H, 'lastX', 'lastZ'); turn(H, 'forceX', 'forceZ');
    this.carry(p, d);
    this.bi = NaN; this.list = [];
  }
  // the whole of the operator turned by d: what they look at turns with them
  carry(p, d) {
    if (!d) return;
    const b = p.body, y = b.aim.yaw;
    p.yaw += d; y.x += d; y.goal += d;
    for (const j of [b.spine.y, b.neck.y, b.rotation.y, b.legs.twist]) j.x += d;
    for (const f of b.legs.feet) f.yaw += d;
  }
  // The outside of a slide is something to walk into: pushes the body out from under or beside one.
  fend(p, feet = p.y) {
    const list = this.near(p);
    if (!list.length) return;
    for (const s of list) {
      const P = s.pts, R = s.r + .3, n = P.length/3;
      for (let k = 2; k < n; k++) {
        const dx = p.x - P[k*3], dz = p.z - P[k*3 + 2], d2 = dx*dx + dz*dz;
        if (d2 >= R*R) { k += Math.min(20, Math.floor((Math.sqrt(d2) - R)/SEG)); continue; }
        const y = P[k*3 + 1];
        if (y > feet + 1.7 || y + (s.tube ? 2 : 1.1)*s.r < feet + STEP_UP) continue;
        const d = Math.sqrt(d2) || 1e-3;
        p.x += dx/d*(R - d); p.z += dz/d*(R - d);
      }
    }
  }
  // how far out of the way of one they would have to go with their feet at this height (m)
  over(p, feet) {
    const at = { x: p.x, y: p.y, z: p.z, chunks: p.chunks };
    this.fend(at, feet);
    return Math.hypot(at.x - p.x, at.z - p.z);
  }
}
