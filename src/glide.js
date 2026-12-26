// How a body carries a camcorder up and down: not step by step. The feet are on a step at once; the hips, the back and
// the arms take the steps up between them, so what is held goes along the slope of the flight, and into it and
// out of it round a curve.
//
// The floor is read along the way they are going, behind them as far as ahead (somebody on a stair knows where it ends), as high as the walker would stand
// at each place, and averaged under a bell. That is a function of where they are, not of time: it lags behind nothing, and the same at any frame rate.
// A bell that long is flat to anything that repeats every tread. Standing still, the legs straighten on the step they stopped on.
import { CELL, STEP_UP, BODY, floorOf, ceilOf } from './genlib.js';
import { clamp, unit } from './kinematics.js';
import { isRock } from './solid.js';
import { groundNear, RAMP } from './relief.js';

const R = .28, STEP = STEP_UP + .02;
const EVERY = .125, MOST = 13;          // a reading every so far (m), and so many of them each way
const LONG = [.55, .19];                // how far the bell reaches each way: so much, and so much more a m/s
const H = new Float64Array(2*MOST + 1);

export class Glide {
  constructor() { this.reset(); }
  reset() {
    this.dx = this.dz = this.on = this.slope = 0;
    this.phase = 0;
    this.taken = 0;   // how much of what the legs do is kept out of the picture (0..1: handheld.js)
  }
  // How high they would stand at (x, z), coming from a floor at height h; null: not at all, or they would fall
  tread(p, x, z, h) {
    const ch = p.chunks;
    // (ground that bends: the middle of them; and only edges beside that: Player.collide)
    let best = -1e9, middle = null;
    { const gx = Math.floor(x/CELL), gz = Math.floor(z/CELL), c = ch.cell(gx, gz, p.y + .9), i = ch.ci; if (c?.soft?.[i]) { const f = groundNear(c, i, gx, gz, x, z); if (f <= h + STEP && c.C[i] - Math.max(f, h) >= BODY) best = middle = f; } }
    for (let gz = Math.floor((z - R)/CELL); gz <= Math.floor((z + R)/CELL); gz++) for (let gx = Math.floor((x - R)/CELL); gx <= Math.floor((x + R)/CELL); gx++) {
      const ax = x - clamp(x, gx*CELL, gx*CELL + CELL), az = z - clamp(z, gz*CELL, gz*CELL + CELL), d = ax*ax + az*az;
      if (d >= R*R*.98) continue;
      const c = ch.cell(gx, gz, p.y + .9), i = ch.ci;
      let f = null;
      if (c?.soft?.[i]) { const g = groundNear(c, i, gx, gz, x, z); if (g <= h + STEP && c.C[i] - Math.max(g, h) >= BODY) f = g; if (f !== null && middle !== null && f <= middle + RAMP*Math.sqrt(d) + .02) continue; }
      else       if (c && c.F[i] < 5000 && !isRock(ch, gx, gz, p.y + .9)) for (let k = 0, n = 1 + (c.decks ? c.decks.length : 0); k < n; k++) {
        const g = floorOf(c, i, k);
        if (g > h + STEP) break;
        if (ceilOf(c, i, k) - Math.max(g, h) >= BODY) f = g;
      }
      if (middle !== null && f !== null && f <= middle + RAMP*Math.sqrt(d) + .02) continue;
      if (f === null) { if (d === 0) return null; } else if (f > best) best = f;
    }
    return best < h - STEP ? null : best;
  }
  // One step of the clock for the height their weight is carried at (p.camFeet, and how fast it moves, p.camRise). w: how quickly it settles (rad/s)
  advance(dt, p, w) {
    const v = Math.hypot(p.vx, p.vz), k = 1 - Math.exp(-dt*11);
    let T = p.y, rate = 0;
    if (v > .05) { this.dx += (p.vx/v - this.dx)*k; this.dz += (p.vz/v - this.dz)*k; }
    this.on += ((p.rocky ? 0 : unit(v/.8)) - this.on)*(1 - Math.exp(-dt*(v > .4 ? 9 : 2.4)));
    this.phase = (this.phase + v*dt/EVERY) % 1;
    if (this.on > .01) {
      const long = LONG[0] + LONG[1]*Math.min(v, 6), n = Math.min(MOST, Math.ceil(long/EVERY) + 1);
      for (const way of [1, -1]) for (let i = way > 0 ? 0 : 1, h = p.y; i <= n; i++) {
        const s = (way*i - this.phase)*EVERY;
        h = this.tread(p, p.x + this.dx*s, p.z + this.dz*s, h) ?? h;
        H[MOST + way*i] = h;
      }
      let sum = 0, all = 0, up = 0;
      for (let i = -n; i <= n; i++) {
        const s = (i - this.phase)*EVERY/long;
        if (s <= -1 || s >= 1) continue;
        const a = Math.PI*s, c = .5 + .5*Math.cos(a);
        all += c; sum += c*(H[MOST + i] - p.y); up += Math.sin(a)*(H[MOST + i] - p.y);
      }
      T += this.on*sum/all;
      this.slope = up*Math.PI/(2*long*all);
      rate = this.on*this.slope*v;
    } else this.slope = 0;
    const off = p.camFeet + rate*dt - T, r = p.camRise - rate, q = r + w*off, e = Math.exp(-w*dt);
    p.camFeet = clamp(T + (off + q*dt)*e, p.y - .6, p.y + .5);
    p.camRise = rate + (r - w*q*dt)*e;
    this.taken += (unit(4*Math.abs(this.slope)*this.on + 5*Math.abs(p.camFeet - p.y) - .1) - this.taken)*(1 - Math.exp(-dt*7));
  }
}
