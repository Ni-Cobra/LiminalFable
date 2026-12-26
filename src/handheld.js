// The operator. Mouse travel sets a gaze target, movement keys ask the legs
// for thrust. The camera has its own mass and angular inertia at two grips.
// All of this runs alongside collision, before sight tests or rendering.
import { Aim } from './aim.js';
import { Legs } from './legs.js';
import { Joint, bend, clamp, offset, point, unit, wrap } from './kinematics.js';
import { frand, vnoise } from './rng.js';
import { clearLens } from './solid.js';

// The lens: a consumer camcorder at the wide end of its zoom, with the cheap
// wide converter screwed on the front. Vertical field of view in degrees, and
// the picture's shape (the tape is 4:3: main.js plays it between black bars).
export const LENS = { fov: 52, aspect: 4/3 };

const arm = side => ({
  side, shoulder: point(), elbow: point(), hand: point(), lift: new Joint(), reach: new Joint(), strain: 0,
});
const axes = () => ({ x: new Joint(), y: new Joint(), z: new Joint() });

export class Handheld {
  constructor(time = Math.random()*100) {
    this.time = time;
    this.legs = new Legs();
    // every operator walks differently: the per-step variation is hashed with this
    this.salt = this.legs.salt = Math.floor(time * 7919) | 0;
    this.pickups = 0;
    this.openings = 0;   // tapes begun (opening.js)
    this.travel = 0;     // mouse counts so far
    this.aim = new Aim();
    this.arms = [arm(-1), arm(1)];
    this.chest = point();
    this.head = point();
    this.lens = point();
    this.spine = axes();
    this.neck = axes();
    this.mount = axes();
    this.rotation = axes();
    this.weight = new Joint();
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
    this.weight.reset(0);
    this.tuck = 0;
    this.rest = null;
    this.hold = this.shifts = this.flinches = this.stride = this.weightGoal = 0; this.shiftT = 2;
    this.lastX = this.lastZ = this.forceX = this.forceZ = 0;
    this.lens.x = p.x; this.lens.y = p.y + 1.62; this.lens.z = p.z;
  }
  mouse(dx, dy) { this.travel += Math.abs(dx) + Math.abs(dy); this.aim.mouse(dx, dy); }
  // Choose the grip once per recovery. Either hand can get there first.
  // A poor grip takes longer to find and sometimes slips under load.
  // `start`: when the first hand takes it, where something else decides that (opening.js).
  planPickup(finish, start) {
    const n = ++this.pickups, rand = i => frand(428, n, this.salt, i);
    const lag = .07+.09*rand(0), slip = Math.max(0, 2*rand(1)-1);
    const at = start ?? .97+.085*rand(2)+.025*slip;
    return {
      at, duration: finish-at,
      lead: rand(4) < .66 ? 1 : -1, lag, slip,
      tilt: .13+.14*rand(5), sweep: .06+.15*rand(6), dip: .28+.2*rand(7),
      wrist: new Joint(), bank: 0, pan: 0, pitch: 0, side: 0, forward: 0,
    };
  }
  liftCase(dt, c) {
    const g = c.grip, t = c.t-g.at;
    if (t <= 0) return;
    const u = unit(t/g.duration);
    const smooth = x => unit(x)**2*(3-2*unit(x));
    const hook = smooth(t/.11), support = smooth((t-g.lag)/.085);
    const raise = smooth((t-.72*g.lag)/(g.duration-.72*g.lag));
    // The first grip tips the recorder up off one corner. When the palm
    // slides under the lens the wrists counter the roll and overcorrect.
    const slip = g.slip*Math.sin(Math.PI*unit((u-g.dip)/.29))**2;
    const load = g.wrist.drive(dt, hook-support+.7*slip, 28, .46);
    const arc = 4*raise*(1-raise), settle = 1-smooth((u-.72)/.28);
    const torque = g.lead*load*settle;
    c.hold = 1 - (.12*hook + .88*raise - .095*slip);
    g.bank = g.tilt*torque - g.lead*.085*arc;
    g.pan = g.sweep*(.53*torque - g.lead*arc);
    g.pitch = -.12*torque - g.dip*.52*arc - .13*slip;
    g.side = .03*torque + g.lead*.055*arc;
    g.forward = .026*hook*settle - .066*arc;
  }
  // Something seen that should not be there: the body jerks back and the
  // hands come up before the operator thinks to hold still.
  flinch(k = 1) {
    this.spine.x.v += .9*k;
    this.rotation.x.v += 1.4*k;
    this.rotation.z.v += (frand(415, this.flinches++, this.salt) - .5)*3*k;
    this.mount.y.v += .35*k;
  }

  // Eyes lead, shoulders turn, the legs catch up. Acceleration is measured
  // from resolved travel, so a shove into a door reaches the hands too.
  update(dt, p, firstEvent, shake) {
    const legs = this.legs;
    legs.step(dt, p);
    const t = this.time += dt;
    const noise = (i, hz) => vnoise(731, t*hz, i)*2 - 1;
    const activity = unit(p.speed/2.5);
    const wall = p.climber;
    // On a wall both hands are busy: the camcorder hangs on its strap, wedged against the shoulder. It
    // still looks where the operator does, but every move of the body goes straight into it.
    this.tuck += ((wall.on ? 1 : 0) - this.tuck)*(1-Math.exp(-dt*(wall.on ? 7 : 4.5)));
    const tuck = this.tuck;
    this.gait += ((p.swimming || !p.grounded || wall.on ? 0 : activity) - this.gait)*(1-Math.exp(-dt*12));
    const work = legs.running + p.boost - 1 + (wall.on ? .3*unit(p.speed/.5) + .35*wall.pump : 0);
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
      if (e.type === 'splash') {
        this.rotation.x.v -= 2.4*unit(e.v/12);
        this.mount.y.v -= .55*unit(e.v/12);
      }
      if (e.type === 'stroke') {
        impulse = e.v*.68;
        this.rotation.z.v += (e.left ? 1 : -1)*1.1*impulse;
      }
      if (e.type === 'climb') impulse = 1.6;
      if (e.type === 'grab') impulse = 1.1*e.v;
      if (e.type === 'hold') { impulse = .42*e.v; this.rotation.z.v += (e.left ? 1 : -1)*.34*e.v; }
      if (e.type === 'scuff' || e.type === 'toe') impulse = .3*e.v;
      if (e.type === 'edge') impulse = .5*e.v;
      if (e.type === 'knee') impulse = 1.1*e.v;
      if (e.type === 'mantle') impulse = .8;
      if (e.type === 'slip') {
        impulse = 1.5*e.v;
        this.rotation.z.v += (e.left ? -1 : 1)*1.5*e.v;
        this.rotation.x.v -= 1.1*e.v;
      }
      if (e.type === 'jump') {
        const k = e.hop ? .4 : 1;
        this.mount.y.v -= .44*k;
        this.rotation.x.v += .74*k;
      }
      if (e.type === 'land') {
        legs.rise.v -= .36*e.v;
        // a real drop: the trunk folds over the knees, the case is thrown down and round, and the breath
        // that was knocked out has to be got back
        const s = p.sink, way = frand(422, legs.count, this.salt) - .5;
        this.rotation.x.v -= 15*s;
        this.rotation.z.v += (way < 0 ? -6 : 6)*s;
        this.spine.x.v -= 2.5*s;
        this.spine.z.v += 1.6*way*s;
        this.effort += .7*s;
      }
      if (e.type === 'ballsIn') {   // no floor under it: a slump, not a blow, and the case goes over sideways
        const s = unit(e.v/12), way = frand(424, legs.count, this.salt) - .5;
        impulse = .4 + 1.1*s;
        this.rotation.x.v -= 2.6*s;
        this.rotation.z.v += 7*way*s;
        this.mount.y.v -= .5*s;
      }
      if (e.type === 'bottom') impulse = Math.min(1.2, .2*e.v);
      if (e.type === 'heave') { impulse = .35; this.rotation.z.v += (e.left ? 1 : -1)*.7; }
      if (e.type === 'belt') {   // the ground goes from under them, or stops: they catch themselves, and the case does not
        const s = Math.min(1.2, e.v), way = frand(425, legs.count, this.salt) - .5;
        impulse = .75*s;
        this.rotation.z.v += 4.5*way*s; this.spine.z.v += 1.3*way*s; this.rotation.x.v -= .9*s;
      }
      if (e.type === 'lieDown') { this.rotation.x.v += .8; this.mount.y.v -= .35; }
      if (e.type === 'slideOut') this.rotation.x.v -= .12*e.v;
      if (e.type === 'letGo') {
        // the arms lose their load at once: the case comes off the shoulder and floats up as they drop
        this.mount.y.v += 1.4*e.v;
        this.rotation.x.v += 2.6*e.v;
        this.rotation.z.v += (frand(423, legs.count, this.salt) - .5)*5*e.v;
      }
      if (!impulse) continue;
      this.impact = Math.max(this.impact, impulse);
      // No two steps land the same: the trunk takes each one a little
      // differently, and the case swings off its line with it.
      const n = legs.count, odd = frand(416, n, this.salt) - .5, twist = frand(417, n, this.salt) - .5;
      // (on a stair the knees give with it, and little of it gets as far as the hands)
      const soft = e.type === 'step' && !e.stumble ? 1 - .7*p.glide.taken : 1;
      this.spine.x.v -= impulse*soft*(.36 + .14*odd);
      this.spine.z.v += ((e.left ? 1 : -1)*(.24 - .08*odd) + .14*twist)*impulse*soft;
      this.mount.y.v -= impulse*soft*.16;
      this.rotation.y.v += twist*impulse*(.22 + .5*legs.running);
      if (e.stumble) {
        // A foot caught on something: the whole body lurches, the hands
        // throw the case down and sideways before catching it.
        const way = twist < 0 ? -1 : 1;
        this.spine.x.v -= 1.6;
        this.spine.z.v += 1.2*way;
        this.mount.y.v -= .9;
        this.rotation.x.v -= 2.2;
        this.rotation.z.v += 3.4*way;
        this.rotation.y.v += 1.8*way;
      }
    }
    // Standing still the operator settles to hold the shot, and every few
    // seconds shifts their weight to the other foot. Moving or turning, the
    // shot is forgotten: the frame wanders off what they look at and is
    // pulled back now and then, more the harder the body works.
    const looking = Math.abs(this.aim.yaw.v) + Math.abs(this.aim.pitch.v);
    const settle = this.gait < .05 && looking < .2 && p.grounded && !p.swimming && !(wall.on && p.speed > .15);
    this.hold += ((settle ? 1 : 0) - this.hold) * dt * (settle ? .45 : 2.5);
    if (settle && (this.shiftT -= dt) <= 0) {
      this.shiftT = 3 + 7*frand(418, ++this.shifts, this.salt);
      this.weightGoal = (frand(419, this.shifts, this.salt) < .5 ? -1 : 1) * (.4 + .6*frand(420, this.shifts, this.salt));
    }
    if (!settle) this.weightGoal = 0;
    legs.lean = this.weight.drive(dt, this.weightGoal, 2.6, .95);
    const loose = .0021 + .0055*this.gait + .011*legs.running + .006*this.effort + .03*shake - .0012*this.hold;
    const driftYaw = loose*(noise(11,.16) + .55*noise(12,.47));
    const driftPitch = .75*loose*(noise(13,.19) + .55*noise(14,.53));
    // Running, the arms pump with the legs and drag the case across the
    // line of travel, once a stride; harder with something behind you.
    const u = legs.swing ? unit(legs.swing.age/legs.period) : 0;
    this.stride = legs.count + u;
    const pump = legs.running * (1 + 2.5*unit((p.boost - 1)/.2)) * this.gait;
    const swingYaw = .009*pump*Math.sin(Math.PI*this.stride);
    const swingRoll = .012*pump*Math.sin(Math.PI*this.stride + .7);

    const pelvis = legs.pelvis;
    const spine = this.spine, neck = this.neck;
    const yaw = spine.y.drive(dt, p.yaw + .11*(legs.twist.x-p.yaw) + .038*legs.sway, 20, .87);
    const lean = spine.x.drive(dt, -.008*forward - .105*legs.running - .58*p.haul - .8*p.jump.crouch + .009*breath, 14, .82);
    const bank = spine.z.drive(dt, -.0045*side + .025*legs.sway + .014*this.weight.x + .005*noise(3,.8) + .7*tuck*wall.tilt, 13, .76);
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
    // Holding the case up at the ceiling or down at the floor strains the wrists.
    const tremor = .00055 + .001*this.effort + .0024*tuck*wall.pump*wall.pump + .0011*p.pitch*p.pitch + shake*.22;
    for (const a of this.arms) {
      offset(a.shoulder, this.chest, yaw, .188*a.side, .188*a.side*Math.sin(bank), -.085);
      const load = a.side * (.0037*angularLoad - .00022*side) + tremor*noise(7+a.side, 12);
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
    // (on a stair the arms take up what the hips do: glide.js)
    const level = p.swimming ? p.bob : (rise + .46*(this.head.y-p.camFeet-1.624))*(1 - .85*p.glide.taken);
    const height = mount.y.drive(dt, level, 24, .79);
    const swim = p.swimming ? .024*activity*Math.sin(p.stride*Math.PI) : 0;
    const previous = Math.abs(r.y.v);
    // Feed the leading hand some of the gaze velocity. Once the gaze
    // stops the wrists still have momentum and settle under their own load.
    const desired = gaze + .006*neck.y.v + .075*(yaw-gaze) + .55*pull + .0036*noise(2,.73) + driftYaw + swingYaw;
    const v = r.y.drive(dt, desired + .004*noise(4,2) + tremor*noise(5,16), 39, .79);
    const pitch = r.x.drive(dt, p.pitch - (p.opening ? p.opening.droop : 0) + p.getup.nod + .16*lean + .19*rise + .002*(1 + 2*this.effort)*breath + .004*noise(6,.9) + driftPitch
      + tremor*noise(9,18) - .009*Math.abs(angularLoad) + tuck*(wall.nod + .012*noise(15,.61)), 38, .77, 5*mount.y.v);
    const cant = r.z.drive(dt, twist*(1-.6*tuck) + .17*bank + swim + swingRoll + (.009 + .4*loose + .02*tuck)*noise(10,.49) + tuck*wall.tilt + p.getup.tilt, 23, .71);
    // Keep room for the near plane even while leaning against a jamb.
    const radius = .112*(.65 + .35*Math.cos(pitch)) + clamp(along,-.034,.024);
    offset(this.lens, p, v, clamp(.018+sideways,-.048,.048), 0, radius);
    this.lens.y = Math.min(p.roof-.082, p.camFeet + 1.62 + clamp(height + .095*Math.sin(pitch),-.225,.076));
    if (tuck > .001) {
      // where their eyes are, hanging there (climb.js), and swinging a little on its strap
      const l = this.lens, k = tuck, o = wall.off;
      l.x += k*(o.x - .6*(l.x-p.x) + .6*sideways*cy);
      l.z += k*(o.z - .6*(l.z-p.z) - .6*sideways*sy);
      l.y += k*(o.y - .4*(l.y-p.camFeet-1.62) - .035);
    }
    // whatever the body does, the lens stays out of the rock
    if (wall.on) clearLens(this.lens, wall.near.faces, wall.C.x, wall.C.y, wall.C.z);
    else if (p.rocky || tuck > .02) clearLens(this.lens, p.near.gather(p.chunks, p.x, p.y + 1, p.z), p.x, p.y + 1.1, p.z);

    // Reach over the coping, then settle the case on its base. Resolve
    // yaw once per reach so a turn through pi can't flip the case.
    // (At the beginning of a tape it is lying there already, or hangs in a hand: opening.js.)
    const c = p.climb || p.getup.case || p.opening;
    this.rest = c?.dry ? c : null;
    if (this.rest) {
      const t = c.contact;
      c.knock = t < 0 ? 0 : Math.exp(-32*t)*Math.sin(85*t);
      c.follow?.(p);
      this.liftCase(dt,c);
      const l = this.lens, k = c.hold;
      l.x += (c.x - l.x)*k;
      l.z += (c.z - l.z)*k;
      l.y += (c.y + c.high + .011*c.knock - l.y)*k;
      l.y += 4*k*(1-k)*Math.max(0,c.y+.1-l.y);
      offset(l,l,c.yaw,c.grip.side,0,c.grip.forward);
      if (c.target === undefined || k === 1 || c.carried) c.target = v + wrap(c.yaw-v);
    }
    const pose = this.rest && this.caseAngles();
    const caseYaw = pose ? pose.y : v, tiltX = pose ? pose.x : pitch, rollZ = pose ? pose.z : cant;
    // Rotate each grip point with the case, then close the arm chains.
    // Extension away from a relaxed elbow loads the grip on the next step.
    for (const a of this.arms) {
      const under = a.side < 0;
      const dx = a.side*.086, dy = under ? -.12 : -.098, dz = under ? -.012 : -.056;
      const up = dx*Math.sin(rollZ) + dy*Math.cos(rollZ);
      offset(a.hand, this.lens, caseYaw, dx*Math.cos(rollZ)-dy*Math.sin(rollZ),
        up*Math.cos(tiltX)+dz*Math.sin(tiltX), dz*Math.cos(tiltX)-up*Math.sin(tiltX));
      const q = a.shoulder, w = a.hand;
      if (wall.on) wall.place(w, true, a.side);
      if (this.rest) {
        // Release the grips and brace both palms on the coping.
        const take = c.grip.at + (a.side === c.grip.lead ? 0 : c.grip.lag);
        const palm = unit(c.contact*9)*unit((take-c.t)*8);
        const side = a.side*.23;
        w.x += (c.x + side*Math.cos(c.yaw) + .19*Math.sin(c.yaw) - w.x)*palm;
        w.z += (c.z - side*Math.sin(c.yaw) + .19*Math.cos(c.yaw) - w.z)*palm;
        w.y += (c.y+.027 - w.y)*palm;
      }
      a.strain = unit((Math.hypot(w.x-q.x,w.y-q.y,w.z-q.z) - .29)/.31);
      bend(q, a.elbow, w, .324, .303, a.side*.27*cy - .32*sy, -1, -a.side*.27*sy - .32*cy);
    }
    const speed = Math.hypot(r.y.v, r.x.v);
    this.turn = unit(speed/7);
    this.brake = Math.max(this.brake*Math.exp(-dt*12), unit((previous-Math.abs(r.y.v))/(dt*125))*unit(previous/5));
    this.rub = unit(Math.abs(mount.y.v)*2 + Math.abs(r.z.v)*.3 + .3*Math.abs(angularLoad) + legs.brace);
  }

  // The walker stops at a catch. Carry the last wrist velocities into
  // the wrench towards the creature.
  release(dt, p) {
    if (this.rest) {
      const { x, y, z } = this.caseAngles();
      this.rotation.x.reset(x); this.rotation.y.reset(y); this.rotation.z.reset(z);
      this.rest = null;
    }
    const r = this.rotation, n = Math.ceil(dt*120);
    for (let i = 0; i < n; i++) {
      const h = dt/n, t = this.time += h;
      const yaw = r.y.x + wrap(p.yaw - r.y.x);
      const jerk = vnoise(731, t*24, 19) - .5;
      r.y.drive(h, yaw + .067*jerk, 42, .76);
      r.x.drive(h, p.pitch + .09*jerk, 35, .69);
      r.z.drive(h, .13 + .09*jerk, 15, .55);
    }
  }

  caseAngles() {
    const r = this.rotation, c = this.rest, k = c.hold;
    return {
      x: r.x.x + (c.pitch + .06*c.knock - r.x.x)*k + c.grip.pitch,
      y: r.y.x + (c.target - r.y.x)*k + c.grip.pan,
      z: r.z.x + (c.roll + .04*c.knock - r.z.x)*k + c.grip.bank,
    };
  }
  view(camera) {
    const l = this.lens, r = this.rotation;
    camera.position.set(l.x, l.y, l.z);
    if (this.rest) {
      const a = this.caseAngles();
      camera.rotation.set(a.x, a.y, a.z, 'YXZ');
    } else camera.rotation.set(r.x.x, r.y.x, r.z.x, 'YXZ');
  }
}
