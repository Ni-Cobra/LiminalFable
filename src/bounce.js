// The body on a trampoline (arch-sports.js: a rectangle of cells with the BED finish, level with the padding round
// it). For everybody who asks where the floor is, it is where it says; how far the bed has gone down under them is
// `give`, and only the body, the lens and the picture go with it. A bed throws back what it is given, less a third or so,
// and the legs do the rest: Space held through it is a push, and pressed as they land it is a good one. That is all there
// is to getting higher: a few bounces, each a bit better than the last. Without Space the knees take it up and it dies.
// Pure; Player asks it. `slots` is what materials.js draws from: the bed they are on, and the ones still shaking.
import { CELL, BED, floorOf, finishOf, storeyAt } from './genlib.js';
import { GRAVITY } from './jump.js';
import { unit } from './kinematics.js';

// The bed: so stiff (1/s^2, and more the deeper: 1/(m s)^2), stiffer towards the frame (from there on, m). What it loses: with
// the legs held stiff, and with the knees taking it up (1/s)
const STIFF = 118, HARDER = 48, FRAME = .8, LOSS = [1.3, 5.2];
// What the legs add (m/s): for Space held; as much again for pressing it as they land, that early at most (s)
const PUSH = [1.7, 1.2], TIMING = .34;
const AID = .3;            // how well it is pressed for them on a touch screen, which has no Space (touch.js)
const MOST = 9.7;           // nobody leaves one faster than this (m/s, about 4.8 m up)
const SETTLE = 1.05;        // slower than this they do not leave it at all
export const BEDS = 4;      // how many can be seen moving at once
const AIM = 7;              // how hard they can throw themselves off the line of a fall to come down on a bed and not between two (m/s^2)
const NEAR = [.2, .4, .6, .85], NEARER = [0, .25, .5, .75, 1, 1.3, 1.6];   // where they look for one (m)
const LEAN = [2.4, 3.4];    // ... and how fast they can get themselves going up there, and how quickly (m/s, m/s^2): arms and hips, but there is time
const FAR = 14;             // the longest a bed may be (cells)

const slot = () => ({ x0: 0, z0: 0, x1: 0, z1: 0, x: 0, y: -1e4, z: 0, d: 0, t: 9, a: 0 });

export class Bounce {
  constructor() { this.slots = Array.from({ length: BEDS }, slot); this.reset(); }
  reset() {
    this.thrown = false;    // in the air off one
    this.wall = false;      // ... and up against something it will not take them over (jump.js `lean`)
    this.on = false;        // it has them: going down into it, or being thrown out
    this.over = null;       // the bed under them: { x0, z0, x1, z1, y } (m)
    this.d = this.v = 0;    // how far down it is, and going down how fast
    this.deep = 0;          // the deepest it has been this time
    this.since = 9;         // s since Space was pressed
    this.down = false; this.aid = 0;
    this.key = '';
    for (const s of this.slots) { s.d = s.a = 0; s.t = 9; s.y = -1e4; }
  }
  get give() { return this.d; }
  pace() { return this.over ? .82 : 1; }
  // which bed is there under them (c, i, k: the cell and which space of it)?
  sense(dt, p, c, i, k, up, aid) {
    this.since = up && !this.down ? 0 : this.since + dt;
    this.down = up; this.aid = aid ? AID : 0;
    if (!p.chunks.rock || finishOf(c, i, k) !== BED || p.face) { this.leave(); this.over = null; this.key = ''; return; }
    const gx = Math.floor(p.x/CELL), gz = Math.floor(p.z/CELL), key = gx + ',' + gz;
    if (key === this.key) return;
    this.key = key;
    const b = this.over;
    if (b && gx*CELL >= b.x0 && gz*CELL >= b.z0 && gx*CELL < b.x1 && gz*CELL < b.z1) return;
    const y = floorOf(c, i, k), run = (dx, dz) => {
      let n = 0;
      while (n < FAR) {
        const q = p.chunks.cell(gx + dx*(n + 1), gz + dz*(n + 1), y + .9);
        if (!q || finishOf(q, p.chunks.ci, k) !== BED || Math.abs(floorOf(q, p.chunks.ci, k) - y) > .01) break;
        n++;
      }
      return n;
    };
    this.leave();
    this.over = { x0: (gx - run(-1, 0))*CELL, x1: (gx + 1 + run(1, 0))*CELL, z0: (gz - run(0, -1))*CELL, z1: (gz + 1 + run(0, 1))*CELL, y };
  }
  // off it: it goes on by itself for a moment
  leave() {
    const s = this.slots[0];
    if (this.over && s.d > .02) this.ring(s.d);
    s.d = 0; s.y = -1e4;
  }
  ring(a) {
    let q = this.slots[1];
    for (const s of this.slots.slice(1)) if (s.t > q.t) q = s;
    Object.assign(q, this.slots[0], { a, t: 0, d: a });
  }
  // the bed as a spring: one step of it. Returns true if it has thrown them off
  spring(dt, p, up) {
    const b = this.over, edge = Math.min(p.x - b.x0, b.x1 - p.x, p.z - b.z0, b.z1 - p.z), e = unit(edge/FRAME);
    const soft = .34 + .66*e*e*(3 - 2*e), was = this.v;
    const pull = (STIFF*this.d + HARDER*this.d**3)/soft;
    this.v += dt*(GRAVITY - pull - LOSS[this.on && (up || this.v > 0) ? 0 : 1]*this.v/Math.sqrt(soft));   // (it is over sooner there, and takes as much)
    this.deep = Math.max(this.deep, this.d);
    if (this.on && this.v < 0 && up) {
      // the legs straighten as it comes up, all the way up
      const press = Math.max(this.aid, unit(1.35 - this.since/TIMING)), push = PUSH[0] + PUSH[1]*press;
      this.v -= push*Math.min(1, -this.v*dt/Math.max(.05, this.deep))*(MOST + this.v > 0 ? 1 : 0);
      if (was >= 0) p.events.push({ type: 'bedPush', v: press });
    }
    this.d += this.v*dt;
    if (this.on && Math.abs(this.v) < .3 && Math.abs(this.d - GRAVITY/STIFF) < .05) this.on = false;   // (it has come to rest with them)
    if (this.d > 0) return false;
    this.d = 0;
    if (-this.v < SETTLE) { this.v = 0; this.on = false; return false; }
    return true;
  }
  // In the air off one of them: would they come down on the padding between two? Then a little more, or a little less.
  aim(dt, p, ground) {
    this.wall = false;
    if (p.grounded) this.thrown = !!this.over;
    if (p.grounded || !this.thrown) return;
    const L = p.body.legs, w = Math.hypot(L.wishX, L.wishZ);
    // (up against a wall that goes on higher than this will take them there is nothing to lean into: back over the bed, and higher)
    const top = p.y + (p.vy > 0 ? p.vy*p.vy/(2*GRAVITY) : 0);
    const shut = (q) => { const c = p.chunks.cell(Math.floor((p.x + L.wishX/w*q)/CELL), Math.floor((p.z + L.wishZ/w*q)/CELL), top + .9), i = p.chunks.ci; return !c || c.F[i] > 5000 || floorOf(c, i, storeyAt(c, i, top, 1.6)) > top - .05; };
    const wall = this.wall = w > .1 && (shut(.45) || shut(.95) || shut(1.45));
    if (w > .1 && !this.on && !wall) {
      const on = (p.vx*L.wishX + p.vz*L.wishZ)/w;
      if (on < LEAN[0]) { const k = Math.min(LEAN[0] - on, LEAN[1]*dt)/w; p.vx += L.wishX*k; p.vz += L.wishZ*k; }
    }
    const h = p.y - ground;
    if ((p.vy > 0 && !wall) || h < .15) return;
    const t = (p.vy + Math.sqrt(p.vy*p.vy + 2*GRAVITY*h))/GRAVITY, x = p.x + p.vx*t, z = p.z + p.vz*t;
    const bed = (u, v) => { const c = p.chunks.cell(Math.floor(u/CELL), Math.floor(v/CELL), ground + .9), i = p.chunks.ci; return c && finishOf(c, i, 0) === BED && Math.abs(floorOf(c, i, 0) - ground) < .01; };
    const well = (u, v) => bed(u - .14, v - .14) && bed(u + .14, v - .14) && bed(u - .14, v + .14) && bed(u + .14, v + .14);
    if (t < .04 || well(x, z)) return;
    // (round where they would land; or, with a wall in the way, round where they are)
    const X = wall ? p.x : x, Z = wall ? p.z : z;
    let best = 1e9, bx = 0, bz = 0;
    for (let k = 0; k < 8; k++) for (const q of wall ? NEARER : NEAR) {
      const u = q*Math.cos(k*Math.PI/4), v = q*Math.sin(k*Math.PI/4), cost = wall ? q : q - .25*(u*p.vx + v*p.vz)/(.5 + Math.hypot(p.vx, p.vz));
      if (cost < best && well(X + u, Z + v)) { best = cost; bx = X + u - x; bz = Z + v - z; }
    }
    if (best > 5) return;
    const k = Math.min(1, dt*(wall ? 7 : 3)/t), most = AIM*(wall ? 1.5 : 1)*dt, a = bx/t*k, b = bz/t*k, l = Math.hypot(a, b), s = l > most ? most/l : 1;
    p.vx += a*s; p.vz += b*s;
  }
  // One step of standing on it, going into it or being thrown by it. False: there is no bed, or they are over it in the air.
  fall(dt, p, ground, up) {
    this.aim(dt, p, ground);
    const b = this.over;
    if (!b || Math.abs(ground - b.y) > .01) {
      // on the padding, or off sideways: whatever was left of it goes out under their feet
      if (this.on) { this.on = false; p.grounded = true; p.vy = 0; }
      this.d *= Math.exp(-dt*26); this.v = 0;
      if (this.d < .002) this.d = 0;
      return false;
    }
    if (!this.on) {
      if (p.y > b.y + .001 || p.vy > .01) {
        if (!p.grounded) {
          // (landing: the floor is where it is, and from there on it is the bed's)
          const to = p.y + (p.vy - .5*GRAVITY*dt)*dt;
          if (to > b.y || p.vy > 0) return false;
          this.on = true; this.deep = 0; this.d = 0; this.v = Math.max(.5, GRAVITY*dt - p.vy);
          p.y = b.y; p.vy = 0;
          if (this.v < 1.2) { this.on = false; p.grounded = true; } else p.events.push({ type: 'bedIn', v: this.v, x: p.x, z: p.z });
        } else return false;
      } else if (!p.grounded && p.vy < -1.2) {   // (they were on it already as they came down)
        this.on = true; this.deep = 0; this.d = 0; this.v = -p.vy; p.vy = 0;
        p.events.push({ type: 'bedIn', v: this.v, x: p.x, z: p.z });
      }
    }
    p.y = b.y; p.vy = 0;
    const off = this.spring(dt, p, up);
    if (this.on) {
      p.grounded = false; p.jump.airborne = true; p.jump.loading = false; p.jump.crouch = 0;
      // the feet have hold of something for a moment: that is when the way they are going can be changed
      const L = p.body.legs, k = 1 - Math.exp(-dt*7), w = Math.hypot(L.wishX, L.wishZ), h = w > 3.4 ? 3.4/w : 1;
      p.vx += (L.wishX*h - p.vx)*k; p.vz += (L.wishZ*h - p.vz)*k;
      // (a bed slopes up to its frame: nobody runs off one while they are down in it)
      const m = .22 + .06;
      if ((p.x - b.x0 < m && p.vx < 0) || (b.x1 - p.x < m && p.vx > 0)) p.vx = 0;
      if ((p.z - b.z0 < m && p.vz < 0) || (b.z1 - p.z < m && p.vz > 0)) p.vz = 0;
      if (off) {
        this.on = false;
        p.vy = Math.min(MOST, -this.v);
        p.jump.time = 0; this.ring(.3*this.deep);
        p.events.push({ type: 'bedOut', v: p.vy, x: p.x, z: p.z });
        this.v = 0;
      }
    } else { p.grounded = true; if (p.jump.airborne) { p.jump.airborne = false; p.body.legs.replant(p); } }
    return true;
  }
  // after everything has moved: the weight coming off one foot and onto the other goes into it too, and what is seen of it
  settle(dt, p, from) {
    if (this.over && p.grounded) for (let i = from; i < p.events.length; i++) if (p.events[i].type === 'step') this.v += .5*p.events[i].force;
    const s = this.slots[0], b = this.over;
    if (b && (this.d > 0 || p.grounded)) { s.x0 = b.x0; s.z0 = b.z0; s.x1 = b.x1; s.z1 = b.z1; s.y = b.y; s.x = p.x; s.z = p.z; s.d = this.d; } else { s.d = 0; s.y = -1e4; }
    for (let i = 1; i < BEDS; i++) {
      const q = this.slots[i];
      if (q.t > 1.6) { q.d = 0; q.y = -1e4; continue; }
      q.t += dt; q.d = q.a*Math.exp(-3.4*q.t)*Math.cos(19*q.t);
    }
  }
}
