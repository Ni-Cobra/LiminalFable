// How a tape begins. Somebody has pressed the button and then something else had their hands: the
// first one starts with the camcorder left on the floor, looking along it, until they pick it up,
// breathe and look up; one that follows a catch starts in a hurry, the case snatched off the floor
// or already in a hand by the hip and coming up as they catch their breath. It is the same reach,
// grip and lift as at the edge of a pool (handheld.js), and the same body does it. Any wish of the
// player's hurries the hands, and the feet go as soon as the case is half way up. Pure: no three.js.
import { CELL, storeyAt, floorOf, ceilOf } from './genlib.js';
import { isRock } from './solid.js';
import { frand } from './rng.js';
import { clamp, ease, offset } from './kinematics.js';
import { PROP_FLOATS, boundsOf } from './crafted.js';

const CLEAR = .17;      // metres kept free round the case wherever it lies or is lifted through
const FREE = .42;       // how much of its weight may still be on the floor when the feet go
const REACHING = .36;   // seconds from the first rustle of them bending down to the first grip
const TRAVEL = 45;      // mouse counts that mean the player wants to look (a click moves it a few)
const HURRY = [1.75, 1.2];   // how much faster it goes once they have asked for something: calm, already in a hurry

export const KINDS = ['upright', 'side', 'dropped', 'carried'];

// The distance from a point to a drawn part of a prop (a box, turned by the quaternion q)
function apart(b, x, y, z) {
  const px = x - b.x, py = y - b.y, pz = z - b.z, [i, j, k, w] = b.q;   // into its own frame
  const u = 2*(py*k - pz*j), v = 2*(pz*i - px*k), t = 2*(px*j - py*i);
  const lx = px + w*u + (v*k - t*j), ly = py + w*v + (t*i - u*k), lz = pz + w*t + (u*j - v*i);
  return Math.hypot(Math.max(0, Math.abs(lx) - b.w/2), Math.max(0, Math.abs(ly) - b.h/2), Math.max(0, Math.abs(lz) - b.d/2));
}

// is this the floor they stand on, dry, with room to lift a camcorder over it?
function open(p, x, z) {
  const gx = Math.floor(x/CELL), gz = Math.floor(z/CELL), c = p.chunks.cell(gx, gz, p.y + .9);
  if (!c) return false;
  const i = p.chunks.ci;
  if (c.F[i] > 5000 || isRock(p.chunks, gx, gz, p.y + .9)) return false;
  const k = storeyAt(c, i, p.y, .1), f = floorOf(c, i, k);
  return Math.abs(f - p.y) < .01 && ceilOf(c, i, k) - f > 1.9 && (k > 0 || c.wat[i] < f);
}
function clearRound(p, x, z, r) {
  for (let a = 0; a < 8; a++) if (!open(p, x + r*Math.cos(a*Math.PI/4), z + r*Math.sin(a*Math.PI/4))) return false;
  return open(p, x, z);
}

// Somewhere within reach to have left it, and which way it looks: along the floor to a wall a few
// metres off if there is one, so there is a skirting board to see. null: nowhere it would be clear.
function place(p, things, high, rand) {
  if (!clearRound(p, p.x, p.z, .4) || !clearRound(p, p.x, p.z, .75)) return null;
  const free = (x, y, z, r) => things.every((b) => apart(b, x, y, z) > r);
  const from = Math.floor(8*rand(20));
  for (let n = 0; n < 8; n++) {
    const bear = p.yaw + (((from + 3*n) % 8) - 3.5)*.2, dist = .36 + .13*rand(21 + n);
    const x = p.x - Math.sin(bear)*dist, z = p.z - Math.cos(bear)*dist;
    let ok = clearRound(p, x, z, CLEAR);
    for (let k = 0; k <= 8 && ok; k++) {   // the way up from there to their eyes
      const u = k/8;
      ok = free(x + (p.x - x)*u, p.y + high + 1.55*u, z + (p.z - z)*u, u < .6 ? CLEAR : .12);
    }
    if (!ok) continue;
    let yaw = null, best = -1e9;
    for (let k = 0; k < 14; k++) {
      const a = p.yaw + (k - 6.5)*.2, dx = -Math.sin(a), dz = -Math.cos(a);
      if (!free(x + .3*dx, p.y + high, z + .3*dz, .2)) continue;
      let d = .25;
      while (d < 9 && open(p, x + d*dx, z + d*dz)) d += .125;
      const score = -Math.abs(d - 2.3) - (d < 1 ? 4 : 0) - .5*Math.abs(a - p.yaw) + 1.8*rand(30 + k);
      if (score > best) { best = score; yaw = a; }
    }
    if (yaw !== null) return { x, z, yaw };
  }
  return null;
}

export class Opening {
  // kind: 'first' (the first tape), 'next' (one after a catch) or one of KINDS. things: the parts of
  // props drawn near them (instances.js `near`), most of which nothing else knows are there.
  constructor(p, kind, things = []) {
    const body = p.body, n = ++body.openings, rand = (i) => frand(431, n, i, body.salt);
    if (kind === 'first') kind = rand(0) < .55 ? 'upright' : 'side';
    if (kind === 'next') kind = rand(0) < .4 ? 'dropped' : 'carried';
    const turned = rand(1) < .5 ? -1 : 1, lying = kind === 'side' || kind === 'dropped';
    // on its base with one edge up on its strap, or over on its side
    let high = lying ? .082 : .108;
    const spot = kind === 'carried' ? null : place(p, things, high, rand);
    if (!spot) kind = 'carried';
    this.kind = kind;
    this.calm = kind === 'upright' || kind === 'side';
    this.carried = kind === 'carried';
    if (this.carried) {
      high = 0;
      this.side = turned*(.13 + .04*rand(2)); this.turn = turned*(.15 + .4*rand(3));
      this.pitch = -.85 - .4*rand(4); this.roll = -turned*(.35 + .5*rand(5));
      this.x = p.x; this.y = p.y + .66; this.z = p.z; this.yaw = p.yaw;
    } else {
      this.x = spot.x; this.y = p.y; this.z = spot.z; this.yaw = spot.yaw;
      this.roll = turned*(lying ? 1.42 + .13*rand(5) : .14 + .2*rand(5));
      this.pitch = .015 + .07*rand(4);
    }
    this.high = high;
    // seconds until the first hand takes it, and from there to their eyes
    const at = this.calm ? 1.6 + 1.1*rand(6) : this.carried ? .3 + .25*rand(6) : REACHING + .15*rand(6);
    const lift = this.calm ? 1.2 + .3*rand(7) : .66 + .16*rand(7);
    this.grip = body.planPickup(at + lift, at);
    this.look = this.calm ? .26 + .2*rand(8) : .1;   // how far under where they look it comes up, before they look up
    this.t = 0; this.rate = 1; this.asked = false; this.travel = body.travel;
    this.hold = 1; this.contact = 0; this.knock = 0; this.low = this.stir = 0; this.droop = this.look;
    if (!this.calm) body.effort = .8 + .2*rand(9);   // out of breath from whatever it was
  }
  get dry() { return true; }

  // One substep. What the player asks for hurries it; returns the keys the feet may have already.
  advance(dt, p, keys) {
    const g = this.grip, done = g.at + g.duration;
    const wish = keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD || keys.ArrowUp || keys.ArrowDown
      || keys.ArrowLeft || keys.ArrowRight || keys.Space || keys.jumpPressed;
    if (wish || p.body.travel - this.travel > TRAVEL) this.asked = true;
    // (a glimpse of the floor first, however quick they are)
    if (this.asked && this.t > .25) {
      this.t = Math.max(this.t, g.at - REACHING);
      this.rate += (HURRY[this.calm ? 0 : 1] - this.rate)*Math.min(1, dt*14);
    }
    const was = this.t, t = this.t += dt*this.rate, at = (s) => was < s && t >= s;
    if (!this.carried && at(g.at - REACHING + .01)) p.events.push({ type: 'crouch', calm: this.calm });
    if (at(g.at)) p.events.push({ type: 'pickUp', lag: g.lag/this.rate, slip: g.slip, slipAt: g.duration*(g.dip + .145)/this.rate, calm: this.calm });
    if (this.calm && at(done - .2)) p.events.push({ type: 'sigh' });
    // knees and back: down for it, and up with it
    const down = this.carried ? 0 : .85*ease((t - g.at + REACHING)/REACHING)*(1 - ease((t - g.at - .2*g.duration)/(.9*g.duration)));
    this.low += (down - this.low)*(1 - Math.exp(-dt*11));
    p.haul = this.low;
    this.droop = this.look*(1 - ease((t - done + .1)/.8));
    this.stir = ease((t - g.at)/.15)*(1 - ease((t - done)/.9));
    if (t >= done + .9) {
      p.opening = null; p.haul = 0;
      p.jump.down = !!(keys.Space || keys.jumpPressed);   // (the press that got them moving is not a jump)
      return keys;
    }
    if (!this.carried && this.hold > FREE) return {};
    return { ...keys, Space: false, jumpPressed: false, climb: false };
  }
  // By the hip it goes where they go (called by the body once it knows where it is)
  follow(p) {
    if (!this.carried) return;
    offset(this, p, p.yaw, this.side, 0, .06);
    this.y = p.camFeet + .66;
    this.yaw = p.yaw + this.turn;
  }
}

// The parts of props drawn within r metres of (x, y, z), out of a block's instances (floats a part)
// ... and of the crafted props (crafted.js), each the box round all of it
export function propsNear({ x, y, z, r }, props, crafts, out) {
  for (let i = 0; i < props.length; i += PROP_FLOATS) {
    const b = boundsOf(crafts[props[i + 8]]), s = props[i + 7], q = [props[i + 3], props[i + 4], props[i + 5], props[i + 6]], w = s * (b[3] - b[0]), h = s * (b[4] - b[1]), d = s * (b[5] - b[2]);
    if (Math.hypot(props[i] - x, props[i + 2] - z) > r + Math.hypot(w, h, d) || Math.abs(props[i + 1] - y) > 3) continue;
    const m = [s * (b[0] + b[3]) / 2, s * (b[1] + b[4]) / 2, s * (b[2] + b[5]) / 2], u = 2 * (q[1] * m[2] - q[2] * m[1]), v = 2 * (q[2] * m[0] - q[0] * m[2]), t = 2 * (q[0] * m[1] - q[1] * m[0]);
    out.push({ x: props[i] + m[0] + q[3] * u + q[1] * t - q[2] * v, y: props[i + 1] + m[1] + q[3] * v + q[2] * u - q[0] * t, z: props[i + 2] + m[2] + q[3] * t + q[0] * v - q[1] * u, w, h, d, q });
  }
}
export function partsNear({ x, y, z, r }, data, floats, out) {
  for (let i = 0; i < data.length; i += floats) {
    const w = data[i + 3], h = data[i + 4], d = data[i + 5];
    if (Math.hypot(data[i] - x, data[i + 1] - clamp(data[i + 1], y, y + 2), data[i + 2] - z) > r + Math.hypot(w, h, d)/2) continue;
    out.push({ x: data[i], y: data[i + 1], z: data[i + 2], w, h, d, q: [data[i + 6], data[i + 7], data[i + 8], data[i + 9]] });
  }
}
