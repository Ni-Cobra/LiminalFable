// The body in balls (arch-play.js: `bal`, how high they lie in a cell). They hold nobody up the way water
// does: they give until enough of them are packed under you, SINK deep (genlib.js), and there you stand,
// wading, slowly. A fall goes further than that, as far as its speed carries it, and where it stops they lock
// round you: you do not float back up. You work your way up (Space, or trying to walk), a heave at a time.
// Out is over an edge, any edge no more than CLIMB above them, on your stomach. Pure; Player asks it.
import { CELL, SINK, CLIMB, STEP_UP, BODY, ballPace, floorOf, ceilOf, NOWATER } from './genlib.js';
import { GRAVITY } from './jump.js';
import { unit } from './kinematics.js';

const DRAG = .4;            // of balls thrown aside, per metre, at speed squared
const OUT = 1.35;           // seconds over an edge
const ease = (x) => { const t = unit(x); return t*t*(3-2*t); };

export class Pit {
  constructor() { this.reset(); }
  reset() {
    this.level = NOWATER; this.depth = 0;
    this.in = false;        // touching any
    this.deep = false;      // standing on nothing but balls
    this.under = false;     // eyes below the top of them
    this.still = 0;         // how long they have lain under them without a sound (s)
    this.phase = 0; this.out = null; this.dry = 9;
  }
  // which balls there are here (c, i, k: the cell they are over and which space of it)
  sense(p, c, i, k) {
    this.level = !k && c.bal ? c.bal[i] : NOWATER;
    this.depth = Math.max(0, this.level - p.y);
  }
  pace() { return this.depth > .02 ? ballPace(this.depth) * (this.under ? .55 : 1) : 1; }
  // One step of falling, sinking, lying still or working up. False: there are none to speak of, or their feet
  // are on the floor, and the walker does as it always does.
  fall(dt, p, ground, up, moving) {
    const depth = this.level - p.y, impact = -p.vy;
    if (depth <= 0) { this.deep = false; if (this.in) { this.in = false; } return false; }
    if (!this.in) {
      this.in = true;
      if (impact > 1.4) p.events.push({ type: 'ballsIn', v: impact + .25*p.speed, x: p.x, z: p.z, level: this.level });
    }
    const rest = this.level - SINK;
    if (p.grounded && !this.deep && p.y - ground <= STEP_UP + .02 && ground >= rest - .02) return false;   // (wading, on the floor)
    this.deep = true;
    if (p.vy < -.05 || p.y > rest + .02) {
      // They pack under the feet the deeper these go, and the ones thrown aside take the speed with them.
      const v = Math.min(p.vy, -.05), packed = (depth/SINK)**1.2;
      p.vy = v - dt*GRAVITY*(1 - packed) + dt*DRAG*Math.min(1, depth)*v*v;
      if (depth > SINK && p.vy > -.05) p.vy = 0;      // and lock
      const k = Math.exp(-dt*3.2*Math.min(1, depth));
      if (impact > 1.2) { p.vx *= k; p.vz *= k; }
    } else if (p.y < rest - .02 && (up || moving)) {
      // knees up, push down, wait for them to close under the feet
      const was = this.phase, hard = up ? 1 : .72;
      this.phase += dt*(1.15 + .5*(p.boost - 1)/.2)*hard;
      if (Math.floor(this.phase) !== Math.floor(was)) p.events.push({ type: 'heave', v: hard, left: (this.phase & 1) === 0 });
      const s = Math.sin(2*Math.PI*this.phase);
      p.vy = s > 0 ? 1.75*s*hard*p.boost : 0;
    } else p.vy = 0;
    p.y += p.vy*dt;
    if (p.vy > 0 && p.y > rest) { p.y = rest; p.vy = 0; }
    if (p.y > p.roof - BODY) { p.y = p.roof - BODY; p.vy = Math.min(0, p.vy); }
    if (p.y <= ground) {
      // (the balls have had most of it: a thud, and none of what a hard floor does to the knees: Player.land)
      if (p.vy < -2) p.events.push({ type: 'bottom', v: -p.vy });
      p.y = ground; p.vy = 0;
      if (ground >= rest - .02) this.deep = false;
    }
    p.grounded = p.vy > -2.5;
    return true;
  }
  // Up against an edge they could lie over: is there one, with room to stand beyond it? Then they go.
  leave(p) {
    const L = p.body.legs, w = Math.hypot(L.wishX, L.wishZ);
    if (!this.in || this.under || w < .1 || p.jump.airborne) return false;
    const dx = L.wishX/w, dz = L.wishZ/w, top = this.level + CLIMB + .02;
    const at = (d, q) => {
      const c = p.chunks.cell(Math.floor((p.x + dx*d - dz*q)/CELL), Math.floor((p.z + dz*d + dx*q)/CELL), p.y + .9);
      if (!c) return null;
      const i = p.chunks.ci;
      for (let k = 0, n = 1 + (c.decks ? c.decks.length : 0); k < n; k++) {
        const f = floorOf(c, i, k);
        if (f > top) return null;
        if (ceilOf(c, i, k) - Math.max(f, p.y) >= BODY) return f;
      }
      return null;
    };
    const f = at(.42, 0);
    if (f === null || f - p.y <= STEP_UP + .02) return false;
    // the whole landing, not just the middle of it
    let stand = f;
    for (const d of [.6, .95]) for (const q of [-.27, 0, .27]) { const g = at(d, q); if (g === null) return false; stand = Math.max(stand, g); }
    if (stand - f > STEP_UP) return false;
    this.out = { t: 0, x: p.x, y: p.y, z: p.z, tx: p.x + dx*.78, tz: p.z + dz*.78, f: stand, k: .75 + .25*unit((stand - p.y)/1.2) };
    p.vx = p.vy = p.vz = 0; L.ax = L.az = 0; L.hit(-dx, -dz, 1);
    p.events.push({ type: 'ballsOut', x: p.x, z: p.z });
    return true;
  }
  climbOut(dt, p) {
    const o = this.out, t = (o.t += dt)/(OUT*o.k), lift = ease(t/.62), over = ease((t - .42)/.5);
    p.y = o.y + (o.f - o.y)*lift;
    p.x = o.x + (o.tx - o.x)*over; p.z = o.z + (o.tz - o.z)*over;
    p.haul = lift*(1 - ease((t - .7)/.3));
    p.speed = 0; p.grounded = true; p.camFeet = p.y; p.camRise = 0;
    this.depth = Math.max(0, this.level - p.y); this.under = false;
    if (t >= 1) {
      this.out = null; this.in = this.deep = false; this.level = NOWATER; this.depth = 0; p.haul = 0;
      p.body.legs.replant(p);
      p.events.push({ type: 'knee', v: .5 });
    }
  }
  // after everything has moved: are their eyes under, and do they keep still there?
  settle(dt, p) {
    const was = this.under;
    this.under = this.level > p.eyeY() + .02;
    this.still = this.under && p.speed < .12 && Math.abs(p.vy) < .05 ? this.still + dt : 0;
    if (was && !this.under) p.events.push({ type: 'ballsUp' });
  }
}
