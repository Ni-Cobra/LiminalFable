// Reduced biped dynamics. The walker owns the collision hull and gravity on
// drops. Here the two legs exchange support under a moving centre of mass.
// Each foot has a world-space contact, an unloaded return and a landing.
import { CELL } from './genlib.js';
import { frand } from './rng.js';
import { Joint, bend, clamp, offset, point, unit, wrap } from './kinematics.js';

const MASS = 74, G = 9.81, ANKLE = .082, THIGH = .476, SHIN = .464;
const smooth = x => x*x*(3-2*x);
const foot = side => ({
  side, hip: point(), knee: point(), ankle: point(), plant: point(), from: point(), target: point(),
  down: false, load: 0, yaw: 0, age: 0,
});

// Probe the storey under the proposed step. Back off from walls, voids
// and furniture to the last place the sole can actually come down.
function place(p, target, x, z) {
  const ch = p.chunks;
  for (let k = 4; k >= 0; k--) {
    target.x = p.x + (x - p.x)*k/4;
    target.z = p.z + (z - p.z)*k/4;
    const c = ch.cell(Math.floor(target.x/CELL), Math.floor(target.z/CELL));
    if (!c) continue;
    const i = ch.ci, up = c.F2 && c.F2[i] <= p.y + .32;
    const f = up ? c.F2[i] : c.F[i], roof = up ? c.C2[i] : c.C[i];
    if (f > p.y+.32 || f < p.y-.45 || roof-f < 1.75) continue;
    target.y = f + ANKLE;
    target.surface = up ? c.fm2[i] : c.fm[i];
    target.depth = up ? 0 : Math.max(0, c.wat[i]-f);
    return;
  }
  target.y = p.y + ANKLE;
  target.surface = p.surface;
  target.depth = p.waterDepth;
}

export class Legs {
  constructor() {
    this.feet = [foot(-1), foot(1)];
    this.twist = new Joint();
    this.shift = new Joint();
    this.rise = new Joint();
    this.sag = new Joint();
    this.pelvis = point();
  }

  reset(p) {
    this.twist.reset(p.yaw);
    this.shift.reset(0);
    this.rise.reset(0);
    this.sag.reset(0);
    this.ax = this.az = this.brace = this.sway = this.running = 0;
    this.swing = null;
    this.next = this.count = 0;
    this.support = 1;
    this.replant(p);
  }

  replant(p) {
    for (const f of this.feet) {
      offset(f.plant, p, this.twist.x, f.side * .108, ANKLE, 0);
      Object.assign(f.ankle, f.plant);
      f.down = p.grounded && !p.swimming;
      f.load = f.down ? .5 : 0;
      f.yaw = this.twist.x;
      f.age = .2;
    }
    this.swing = null;
  }

  // Steering commands a ground reaction, limited by leg drive, friction
  // and how much weight the stance leg carries. Muscles take time to
  // develop force. A reversal first has to absorb the existing momentum.
  drive(dt, p, keys, speed) {
    const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const amount = Math.hypot(f,s);
    const c = Math.cos(p.yaw), sn = Math.sin(p.yaw), scale = speed / Math.max(1, amount);
    const dx = (s*c - f*sn)*scale - p.vx, dz = (-f*c - s*sn)*scale - p.vz;
    const error = Math.hypot(dx,dz);
    const braking = dx*p.vx + dz*p.vz < -.01;
    const wet = p.swimming, air = !p.grounded;
    // A hard cut recruits the outside leg. Running under threat
    // increases available force, without buying a higher cruising speed.
    const cutting = braking && amount > 0;
    const response = wet ? 6 : air ? 0 : cutting ? 15 : braking ? 11 : 8*p.boost;
    const maxForce = wet ? 840 : (cutting ? 1240 : braking ? 1040 : 800)*p.boost;
    const gain = Math.min(response, maxForce / (MASS * Math.max(.001,error)));
    const activation = 1 - Math.exp(-dt * (braking ? 35 : 22));
    this.ax += (dx*gain - this.ax) * activation;
    this.az += (dz*gain - this.az) * activation;
    // The push trails the centre of mass. When airborne between running
    // strides horizontal momentum carries through unchanged.
    const load = wet ? 1 : air ? 0 : this.support;
    p.vx += this.ax * load * dt;
    p.vz += this.az * load * dt;
    return amount > 0;
  }

  // Transfer the impulse of a blocked step into the trunk. Remove the
  // part of the muscle drive that would keep pushing through the wall.
  hit(nx, nz, speed) {
    const into = Math.min(0, nx*this.ax + nz*this.az);
    this.ax -= nx*into; this.az -= nz*into;
    this.brace = Math.max(this.brace, Math.min(1, speed / 4));
  }

  lift(f) {
    Object.assign(f.from, f.ankle);
    f.down = false;
    f.load = 0;
    f.age = 0;
  }

  // The foot aims ahead of the hips by half a stance, plus a correction
  // for motion during the rest of the swing and for braking.
  swingFoot(dt, p, f, u) {
    const r = this.running;
    const hold = Math.min(.195, .446 / Math.max(p.speed, .5));
    const remaining = this.period * (1-u);
    const rest = unit(p.speed/.75);
    const lead = (hold + remaining)*rest;
    const side = f.side * (.109 - .035*r);
    const yaw = this.twist.x + clamp(this.twist.v*remaining, -.44, .44);
    const x = p.x + side*Math.cos(yaw) + p.vx*lead + .5*this.ax*remaining*remaining;
    const z = p.z - side*Math.sin(yaw) + p.vz*lead + .5*this.az*remaining*remaining;
    if (u < .94) place(p, f.target, x, z);
    const k = smooth(u);
    f.ankle.x = f.from.x + (f.target.x - f.from.x)*k;
    f.ankle.z = f.from.z + (f.target.z - f.from.z)*k;
    const clearance = .047 + r*.145 + .45*Math.max(0, f.target.y - f.from.y);
    f.ankle.y = f.from.y + (f.target.y - f.from.y)*k + 4*u*(1-u)*clearance;
    f.yaw += wrap(yaw-f.yaw) * Math.min(1, dt*17);
  }

  plant(p, f) {
    Object.assign(f.plant, f.ankle);
    f.down = true; f.age = 0;
    this.next = 1-this.next;
    this.swing = null;
    this.count++;
    const work = Math.max(0, p.speed - 2.7);
    const force = (.32 + .68*unit(p.speed/2.5) + .18*work + .13*this.brace) * (.9 + .2*frand(413,this.count));
    this.rise.v -= .23 * force;
    // A shoe can already be on tile while the hips are still over carpet.
    p.events.push({ type: 'step', left: f.side < 0, run: this.running > .4, force,
      surface: f.target.surface, depth: f.target.depth });
  }

  step(dt, p) {
    this.brace *= Math.exp(-dt*12);
    this.running += (unit((p.speed-2.85)/1.9) - this.running) * (1-Math.exp(-dt*11));
    const yaw = this.twist.x;
    const turn = p.yaw-yaw;
    // Small glances can be taken up by the neck and spine alone.
    const free = .36 * (1 - unit(p.speed/2));
    this.twist.drive(dt, yaw + turn - clamp(turn,-free,free), 14, .91);
    const onFoot = p.grounded && !p.swimming;
    if (!onFoot) {
      this.swing = null;
      this.support = 0;
      for (const f of this.feet) {
        f.down = false; f.load = 0;
        const kick = Math.sin(p.swimT*6.2) * f.side;
        offset(f.ankle, p, yaw, f.side*.13, .15 + (p.swimming ? .16+.12*kick : 0), p.swimming ? -.35 : -.08);
      }
    } else {
      if (!this.swing && !this.feet.some(f => f.down)) this.replant(p);
      const f = this.feet[this.next], stance = this.feet[1-this.next];
      const reach = Math.hypot(f.plant.x-p.x, f.plant.z-p.z);
      const pivot = Math.abs(wrap(yaw-f.yaw));
      // Even after braking, bring the trailing foot in before settling.
      const offBalance = !stance.down || Math.hypot(stance.plant.x-p.x, stance.plant.z-p.z) > .235
        || Math.abs(wrap(yaw-stance.yaw)) > .55;
      if (!this.swing && (p.speed > .35 || !f.down || reach > .235 || pivot > .55 || offBalance)) {
        this.swing = f;
        const stride = (.946 + .44*this.running) * (.94 + .12*frand(412,this.count));
        this.period = clamp(stride / Math.max(p.speed,2.4), .22, .39);
        if (p.speed < 1.2 || reach < .18 || pivot > .85) this.period = .215;
        this.lift(f);
      }
      for (const leg of this.feet) {
        leg.age += dt;
        if (leg.down) Object.assign(leg.ankle, leg.plant);
      }
      if (this.swing) {
        const stretch = Math.hypot(stance.plant.x-p.x, stance.plant.z-p.z);
        if (stance.down && stretch > .49) this.lift(stance);
        if (!stance.down) {
          // Toe-off before the other heel arrives leaves a flight phase.
          const k = unit(stance.age*7);
          stance.ankle.x = stance.from.x + p.vx * stance.age*.68;
          stance.ankle.z = stance.from.z + p.vz * stance.age*.68;
          stance.ankle.y = stance.from.y + .21*k;
        }
        // Cut short a swing if we have already left the ground
        // during a change of pace or direction.
        if (!stance.down) this.period = Math.min(this.period, f.age + Math.max(.001,.105 - stance.age));
        const u = unit(f.age / this.period);
        this.swingFoot(dt, p, f, u);
        if (u === 1) this.plant(p, f);
      }
      // Smooth load transfer during double support. An unweighted foot
      // cannot propel the body, even if a key is still held.
      let total = 0;
      for (const leg of this.feet) {
        leg.load = leg.down ? .25 + .75 * unit(leg.age/.06) : 0;
        total += leg.load;
      }
      this.support = total ? (1 + .27*this.running)*Math.min(1, total*1.6) : 0;
      for (const leg of this.feet) leg.load /= total || 1;
    }

    // The loaded leg shortens as it reaches forward or back. A compliant
    // knee catches the descending pelvis. In flight there is no leg force.
    let extension = 0;
    for (const f of this.feet) if (f.down) {
      const d2 = (p.x-f.plant.x)**2 + (p.z-f.plant.z)**2;
      extension += f.load * clamp((d2-.055)*.29, -.018, .072);
    }
    this.sway = this.feet[1].load - this.feet[0].load;
    const side = this.shift.drive(dt, this.sway * (.031 - .013*this.running), 15, .81);
    if (onFoot && !this.support) {
      this.rise.v -= G*dt;
      this.rise.x += dt*this.rise.v;
    } else this.rise.drive(dt, -extension, 28, .77);
    this.rise.x = clamp(this.rise.x, -.135, .045);
    offset(this.pelvis, p, this.twist.x, side, .934 + this.rise.x, 0);
    this.pelvis.y += p.camFeet - p.y + p.bob;
    const stand = this.pelvis.y;
    // A fixed ankle limits pelvis height. Solve both constraints before
    // bending either knee. If a stair has put the old support entirely
    // out of reach, unload that foot instead of dragging it up the riser.
    for (const f of this.feet) if (f.down) {
      offset(f.hip, this.pelvis, this.twist.x, f.side*.09, -f.side*side*.17, 0);
      const span = (THIGH + SHIN - .0002)**2 - (f.hip.x-f.plant.x)**2 - (f.hip.z-f.plant.z)**2;
      const excess = f.hip.y - f.plant.y - Math.sqrt(Math.max(0,span));
      if (span < 0 || excess > .115) {
        this.lift(f);
        const other = this.feet[f.side < 0 ? 1 : 0];
        if (other.down) other.load = 1;
        else this.support = 0;
      }
      else this.pelvis.y -= Math.max(0, excess);
    }
    // The planted leg cannot stretch, so a drop is taken at once. When
    // that foot leaves the ground the knees straighten over a moment,
    // from the pelvis's current velocity, instead of in one substep.
    let drop = stand - this.pelvis.y;
    // Sink into the coming heel strike as the swing foot comes down, so
    // a long or wide step does not pull the hips down on contact. Judge
    // the reach from where the hip will be when the heel arrives.
    const f = this.swing;
    if (f) {
      const u = unit(f.age/this.period), ahead = this.period*(1-u);
      offset(f.hip, this.pelvis, this.twist.x, f.side*.09, -f.side*side*.17, 0);
      const x = f.hip.x + p.vx*ahead - f.target.x, z = f.hip.z + p.vz*ahead - f.target.z;
      const span = Math.sqrt(Math.max(0, (THIGH + SHIN - .0002)**2 - x*x - z*z));
      const reach = stand - f.side*side*.17 - f.target.y - span;
      drop = Math.max(drop, clamp(reach, 0, .115) * smooth(u));
    }
    const sag = this.sag, was = sag.x;
    sag.drive(dt, drop, 30, 1);
    if (sag.x < drop) { sag.v = (drop - was) / dt; sag.x = drop; }
    this.pelvis.y = stand - sag.x;
    for (const f of this.feet) {
      offset(f.hip, this.pelvis, this.twist.x, f.side*.09, -f.side*side*.17, 0);
      bend(f.hip, f.knee, f.ankle, THIGH, SHIN, -Math.sin(f.yaw), 0, -Math.cos(f.yaw));
    }
  }
}
