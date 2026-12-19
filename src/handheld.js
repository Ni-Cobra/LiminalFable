// The operator. Mouse travel sets a gaze target, movement keys ask the legs
// for thrust. The camera has its own mass and angular inertia at two grips.
// All of this runs alongside collision, before sight tests or rendering.
import { Aim } from './aim.js';
import { Legs } from './legs.js';
import { Joint, bend, clamp, offset, point, unit, wrap } from './kinematics.js';
import { vnoise } from './rng.js';

const arm = side => ({
  side, shoulder: point(), elbow: point(), hand: point(), lift: new Joint(), reach: new Joint(), strain: 0,
});
const axes = () => ({ x: new Joint(), y: new Joint(), z: new Joint() });

export class Handheld {
  constructor(time = Math.random()*100) {
    this.time = time;
    this.legs = new Legs();
    this.aim = new Aim();
    this.arms = [arm(-1), arm(1)];
    this.chest = point();
    this.head = point();
    this.lens = point();
    this.spine = axes();
    this.neck = axes();
    this.mount = axes();
    this.rotation = axes();
  }
  reset(p) {
    this.aim.reset(p);
    this.legs.reset(p);
    for (const joints of [this.spine, this.neck, this.mount, this.rotation]) {
      joints.x.reset(0); joints.y.reset(0); joints.z.reset(0);
    }
    for (const joints of [this.spine, this.neck, this.rotation]) {
      joints.y.reset(p.yaw);
      if (joints !== this.spine) joints.x.reset(p.pitch);
    }
    for (const a of this.arms) { a.lift.reset(0); a.reach.reset(0); a.strain = 0; }
    this.effort = this.breath = this.gait = this.turn = this.brake = this.impact = this.rub = 0;
    this.lastX = this.lastZ = this.forceX = this.forceZ = 0;
    this.lens.x = p.x; this.lens.y = p.y + 1.62; this.lens.z = p.z;
  }
  mouse(dx, dy) { this.aim.mouse(dx, dy); }

  // Eyes lead, shoulders turn, the legs catch up. Acceleration is measured
  // from resolved travel, so a shove into a door reaches the hands too.
  update(dt, p, firstEvent, shake) {
    const legs = this.legs;
    legs.step(dt, p);
    const t = this.time += dt;
    const noise = (i, hz) => vnoise(731, t*hz, i)*2 - 1;
    const activity = unit(p.speed/2.5);
    this.gait += ((p.swimming || !p.grounded ? 0 : activity) - this.gait)*(1-Math.exp(-dt*12));
    const work = legs.running + p.boost - 1;
    this.effort += (work - this.effort) * dt * (work > this.effort ? 1 : .35);
    this.breath += dt * (1.7 + 2.6*this.effort + .3*noise(1,.52));
    const breath = p.under ? 0 : Math.sin(this.breath) * (1+.8*this.effort);
    const k = 1 - Math.exp(-dt*18);
    this.forceX += k*(clamp((p.vx-this.lastX)/dt,-32,32) - this.forceX);
    this.forceZ += k*(clamp((p.vz-this.lastZ)/dt,-32,32) - this.forceZ);
    this.lastX = p.vx; this.lastZ = p.vz;
    const sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
    const forward = -sy*this.forceX - cy*this.forceZ, side = cy*this.forceX - sy*this.forceZ;

    for (let i = firstEvent; i < p.events.length; i++) {
      const e = p.events[i];
      let impulse = 0;
      if (e.type === 'step') impulse = e.force;
      if (e.type === 'land' || e.type === 'splash') impulse = Math.min(3, e.v*.26);
      if (e.type === 'stroke') impulse = e.v*.52;
      if (e.type === 'climb') impulse = 1.6;
      if (!impulse) continue;
      this.impact = Math.max(this.impact, impulse);
      this.spine.x.v -= impulse*.36;
      this.spine.z.v += (e.left ? 1 : -1)*impulse*.24;
      this.mount.y.v -= impulse*.16;
    }

    const pelvis = legs.pelvis;
    const spine = this.spine, neck = this.neck;
    const yaw = spine.y.drive(dt, p.yaw + .11*(legs.twist.x-p.yaw) + .038*legs.sway, 20, .87);
    const lean = spine.x.drive(dt, -.008*forward - .105*legs.running - .14*p.haul + .009*breath, 14, .82);
    const bank = spine.z.drive(dt, -.009*side + .025*legs.sway + .005*noise(3,.8), 13, .76);
    offset(this.chest, pelvis, yaw, -.47*Math.sin(bank), .48*Math.cos(lean) + .004*breath, -.067-.48*Math.sin(lean));
    // Neck counter-rotation limits the movement transmitted to the viewfinder.
    const gaze = neck.y.drive(dt, p.yaw, 52, .9);
    const tilt = neck.x.drive(dt, .57*p.pitch - .68*lean, 24, .89);
    const roll = neck.z.drive(dt, -.62*bank, 19, .87);
    offset(this.head, this.chest, gaze, -.19*Math.sin(bank+roll), .2*Math.cos(lean+tilt), .019-.125*Math.sin(lean+tilt));

    // The operator keeps the finder near the face with one hand on the
    // rear grip and the other under the lens. Model arm compression on
    // either side independently. Their differential motion torques the case.
    const r = this.rotation, mount = this.mount;
    const angularLoad = clamp(r.y.v/12,-1,1);
    const tremor = .00055 + .001*this.effort + shake*.22;
    for (const a of this.arms) {
      offset(a.shoulder, this.chest, yaw, .188*a.side, .188*a.side*Math.sin(bank), -.085);
      const load = a.side * (.0037*angularLoad - .0006*side) + tremor*noise(7+a.side, 12);
      const target = .27*(a.shoulder.y-p.camFeet-1.424) + .006*breath + load;
      a.lift.drive(dt, target, a.side < 0 ? 23 : 29, .72, -a.strain*6);
      // The leading grip has to pull, the other pushes. Their travel
      // along the case depends on shoulder lag and the load on each elbow.
      const torque = a.side * (.006*angularLoad + .006*Math.sin(gaze-yaw));
      a.reach.drive(dt, torque, a.side < 0 ? 18 : 23, .62, -.16*forward - a.strain*9);
    }
    const [left,right] = this.arms;
    const rise = (left.lift.x+right.lift.x)*.5;
    const twist = (right.lift.x-left.lift.x)/.19;
    const pull = (right.reach.x-left.reach.x)/.172;
    const x = this.head.x-p.x, z = this.head.z-p.z;
    // Translational inertia in the operator's frame. The finder stays
    // near the face while the front element arcs around it during a pan.
    const sideways = mount.x.drive(dt, .51*(x*cy-z*sy), 19, .77, -.43*side);
    const along = mount.z.drive(dt, .42*(-x*sy-z*cy+.048) + .5*(right.reach.x+left.reach.x), 20, .78, -.57*forward);
    const level = p.swimming ? p.bob : rise + .46*(this.head.y-p.camFeet-1.624);
    const height = mount.y.drive(dt, level, 24, .79);
    const swim = p.swimming ? .024*activity*Math.sin(p.stride*Math.PI) : 0;
    const previous = Math.abs(r.y.v);
    // Feed the leading hand some of the gaze velocity. Once the gaze
    // stops the wrists still have momentum and settle under their own load.
    const desired = gaze + .006*neck.y.v + .075*(yaw-gaze) + .55*pull + .0036*noise(2,.73);
    const v = r.y.drive(dt, desired + .004*noise(4,2) + tremor*noise(5,16), 39, .79);
    const pitch = r.x.drive(dt, p.pitch + .16*lean + .19*rise + .002*breath + .004*noise(6,.9)
      + tremor*noise(9,18) - .009*Math.abs(angularLoad), 38, .77, 5*mount.y.v);
    const cant = r.z.drive(dt, twist + .17*bank + swim + .009*noise(10,.49), 23, .71);
    // Keep room for the near plane even while leaning against a jamb.
    const radius = .112*(.65 + .35*Math.cos(pitch)) + clamp(along,-.034,.024);
    offset(this.lens, p, v, clamp(.018+sideways,-.048,.048), 0, radius);
    this.lens.y = Math.min(p.roof-.082, p.camFeet + 1.62 + clamp(height + .095*Math.sin(pitch),-.225,.076));

    // Rotate each grip point with the case, then close the arm chains.
    // Extension away from a relaxed elbow loads the grip on the next step.
    for (const a of this.arms) {
      const under = a.side < 0;
      const dx = a.side*.086, dy = under ? -.12 : -.098, dz = under ? -.012 : -.056;
      const up = dx*Math.sin(cant) + dy*Math.cos(cant);
      offset(a.hand, this.lens, v, dx*Math.cos(cant)-dy*Math.sin(cant),
        up*Math.cos(pitch)+dz*Math.sin(pitch), dz*Math.cos(pitch)-up*Math.sin(pitch));
      const q = a.shoulder, w = a.hand;
      a.strain = unit((Math.hypot(w.x-q.x,w.y-q.y,w.z-q.z) - .29)/.31);
      bend(q, a.elbow, w, .324, .303, a.side*.27*cy - .32*sy, -1, -a.side*.27*sy - .32*cy);
    }
    const speed = Math.hypot(r.y.v, r.x.v);
    this.turn = unit(speed/7);
    this.brake = Math.max(this.brake*Math.exp(-dt*12), unit((previous-Math.abs(r.y.v))/(dt*125))*unit(previous/5));
    this.rub = unit(Math.abs(mount.y.v)*2 + Math.abs(r.z.v)*.3 + .3*Math.abs(angularLoad) + legs.brace);
  }

  // The walker stops at a catch. Carry the last wrist velocities into
  // the wrench towards the creature, or let the grip fall slack underwater.
  release(dt, p, drowned) {
    const r = this.rotation, n = Math.ceil(dt*120);
    for (let i = 0; i < n; i++) {
      const h = dt/n, t = this.time += h;
      const yaw = r.y.x + wrap(p.yaw - r.y.x);
      const jerk = vnoise(731, t*24, 19) - .5;
      r.y.drive(h, yaw + .067*jerk, drowned ? 9 : 42, .76);
      r.x.drive(h, p.pitch + (drowned ? -.31 : .09*jerk), drowned ? 9 : 35, .69);
      r.z.drive(h, (drowned ? -.28 : .13) + .09*jerk, 15, .55);
    }
  }

  view(camera) {
    const l = this.lens, r = this.rotation;
    camera.position.set(l.x, l.y, l.z);
    camera.rotation.set(r.x.x, r.y.x, r.z.x, 'YXZ');
  }
}
