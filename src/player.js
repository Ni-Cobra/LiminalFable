// First-person walker over the cell field: a circle that slides along blocked cells, walks up
// anything no higher than STEP_UP (half a metre), and falls off everything else. In the climbing gym there are
// no cells but rock at any angle, and it walks on the exact faces of that instead (solid.js). A cell may have
// several storeys; the body is in whichever of its spaces has room for it at its current height.
// In water too deep to stand in (genlib.js SWIM) nothing holds you up by itself: you go under and
// sink, carrying the momentum of the fall with you. Holding Space swims you up and keeps you
// at the surface, feet SWIM under it and head clear, at SWIM_SPEED; from there you haul yourself
// out wherever you swim into an edge no more than CLIMB above the surface. Under water you still
// get about a little slower. Time submerged only affects the gasp on surfacing.
import { CELL, SWIM, CLIMB, STEP_UP, BODY as HEIGHT, wade, storeyAt, floorOf, ceilOf, finishOf } from './genlib.js';
import { Handheld } from './handheld.js';
import { LensWater } from './lens-water.js';
import { Jump, GRAVITY } from './jump.js';
import { Climber } from './climb.js';
import { Near, walkRock, isRock } from './solid.js';
import { Pit } from './pit.js';
import { Slide } from './slide.js';
import { Ride } from './ride.js';
import { carried } from './escalator.js';
import { Opening } from './opening.js';
import { Glide } from './glide.js';
import { GetUp } from './getup.js';
import { groundNear, RAMP } from './relief.js';
import { clamp, unit } from './kinematics.js';

function ease(x) {
  const t = unit(x);
  return t*t*(3-2*t);
}

const R = 0.28;
const STEP = STEP_UP + .02;   // (a floor half a metre up is a step, whatever the last bit of its height says)
const TIGHT = 2*R - CELL + .002;   // how much wider than a cell they are
const EASE = .002;                // how fast that much is taken back, where the lintel turns out to go on (m a solve)
const WALK = 2.7, RUN = 5.0;
const SET_DOWN = .34, ON_FOOT = 1.63;
// Buoyancy supports a fraction of the body's weight. Leave enough downward
// force to sink to the floor of the white pool.
const BUOYANCY = .72;
export const RISE = 3.6, UNDER = 0.85;
// Landing: the slowest that does more than bend the knees (m/s, a drop of 1 m) and how much faster one that
// puts them on all fours (15 m); how low that takes the eyes (m), and how much of it is shaken off a second.
const HARD = [4.4, 13], FOLD = .5, RECOVER = .75;

export class Player {
  constructor(chunks, phase = 0) {
    this.body = new Handheld(phase);
    this.glass = new LensWater(this.body.salt);
    this.jump = new Jump();
    this.climber = new Climber();   // on a wall with holds on it
    this.climber.salt = this.body.salt;
    this.pit = new Pit();           // in balls (pit.js)
    this.slide = new Slide();       // on a slide (slide.js)
    this.ride = new Ride();         // on a belt (ride.js)
    this.deck = null;               // the floor they stand on moves, as an aircraft's does (boarding.js): { push (m/s2, along z), tilt (rad), jolt }
    this.bump = { x: 0, z: 0, keep: 1 };   // what walking into something has done to their speed: added, and how much of it is left (loose.js)
    this.glide = new Glide();       // carrying what they hold smoothly over steps (glide.js)
    this.getup = new GetUp();       // onto something as high as the chest (getup.js)
    this.near = new Near();         // the faces round them, where there is rock (solid.js)
    this.rocky = false; this.wedge = null;
    this.most = 1e9; this.give = 0;   // floors from this height up are walls for now, and how far they may be over the edge of one (collide)
    this.chunks = chunks;
    this.x = 0; this.y = 0; this.z = 0;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.yaw = 0; this.pitch = 0;
    this.grounded = false;
    this.camFeet = 0; this.camRise = 0; this.bob = 0; this.stride = 0;
    this.waterLevel = -1e4; this.waterDepth = 0; this.under = false;
    this.swimming = false;   // in water too deep to stand in (at the surface or under it)
    this.swimT = 0; this.dryT = 9; this.breathT = 2; this.treadT = 1; this.haul = 0; this.wasUnder = false;
    this.held = 0;           // seconds your eyes have been under water (0 at the surface)
    this.bubT = 1; this.roof = 1e9; this.cl = 1e9; this.gasp = 0;
    this.speed = 0; this.airY = 0; this.sodden = this.shed = this.soggy = this.squelch = 0; this.surface = 0; this.frozen = false; this.fl = 0; this.storey = 0; this.roomH = 2.6;
    this.boost = 1;   // fear: main.js raises it while something is after you
    this.events = [];
    this.climb = this.ledge = this.opening = null; this.plunging = false;
    this.sink = 0;           // how much of a hard landing is still in the legs (0..1)
  }
  spawn(s) {
    this.x = s.x; this.y = s.y; this.z = s.z; this.yaw = s.yaw; this.pitch = s.falling ? -0.25 : 0;
    this.vx = this.vy = this.vz = 0;
    this.grounded = !s.falling; this.camFeet = s.y; this.camRise = this.stride = this.bob = this.speed = this.sink = 0;
    this.events.length = 0;
    this.jump.reset(); this.climber.reset(); this.near.forget(); this.give = 0; this.rocky = false; this.wedge = null;
    this.climb = this.opening = null; this.plunging = false; this.glass.reset(); this.pit.reset(); this.slide.reset(); this.ride.reset(); this.getup.reset(); this.deck = null;
    this.waterLevel = -1e4; this.waterDepth = this.gasp = 0; this.dryT = 9; this.sodden = this.shed = this.soggy = this.squelch = 0;
    this.wasInWater = false; this.swimming = false; this.haul = 0; this.wasUnder = false; this.under = false; this.held = 0;
    this.roof = 1e9; this.swimT = 0;
    this.body.reset(this); this.glide.reset(); this.airY = this.y;
  }
  // The tape begins with the camcorder out of their hands (opening.js). Not in the middle of a fall,
  // nor in water: those begin as they are. The pose is there at once, for the picture before PLAY.
  begin(kind, things) {
    if (!this.grounded || this.swimming) return;
    this.opening = new Opening(this, kind, things);
    this.body.update(1/240, this, this.events.length, 0);
  }
  // can the body stand in / pass through this cell? sets this.fl to the floor it would be over
  // (and this.cl to the ceiling over it)
  blocked(gx, gz, feet) {
    const c = this.chunks.cell(gx, gz, feet + .9);
    if (!c) return true;
    if (isRock(this.chunks, gx, gz, feet + .9)) { this.fl = -1e9; this.cl = 1e9; return false; }   // (its faces are what stops a body there)
    const i = this.chunks.ci, rise = this.jump.airborne || this.plunging ? .02 : this.grounded ? STEP : .26;
    if (c.F[i] > 5000) return true;
    // (ground that bends has no edge to stop at: relief.js)
    this.bends = !!c.soft && c.soft[i] === 1;
    if (this.bends) { const f = groundNear(c, i, gx, gz, this.x, this.z), h = c.C[i]; this.fl = f; this.cl = h; return f > feet + STEP || f >= this.most || h - Math.max(f, feet) < HEIGHT; }
    for (let k = 0, n = 1 + (c.decks ? c.decks.length : 0); k < n; k++) {
      const f = floorOf(c, i, k), h = ceilOf(c, i, k);
      if (f > feet + rise || f >= this.most) return true;
      if (h - Math.max(f, feet) >= HEIGHT) { this.fl = f; this.cl = h; return false; }
    }
    return true;
  }
  // could a swimmer haul itself out onto this cell (a floor no more than CLIMB above the water,
  // with room to stand)? returns that floor or null
  ledgeAt(gx, gz) {
    const c = this.chunks.cell(gx, gz, this.y);
    if (!c) return null;
    const i = this.chunks.ci, top = this.waterLevel + CLIMB + 0.02;
    for (let k = 0, n = 1 + (c.decks ? c.decks.length : 0); k < n; k++) {
      const f = floorOf(c, i, k);
      if (f <= top && ceilOf(c, i, k) - f >= HEIGHT) return f;
    }
    return null;
  }
  // Push the circle out of what stops it; returns the highest floor it rests on. A floor up to a step higher is
  // only a step if there is room for them on it, over the whole circle: with a lower ceiling or a lintel over any part of them it is a wall, or
  // they would be up there with their head in it, and thrown out sideways. fromX, fromZ: where they stood before
  collide(fromX = this.x, fromZ = this.z) {
    const feet = this.y;
    this.most = 1e9; this.give = Math.max(0, this.give - EASE);
    this.keepOut(feet);
    let ground = this.rest(feet);
    for (let k = 0; k < 4 && ground > feet && !this.rocky; k++) {
      const deep = this.tight(ground);
      if (deep < .001) break;
      // (between a lintel and a step one cell on: a little way in over the step, and they are clear of the lintel)
      this.most = ground - 1e-4; if (deep <= TIGHT) this.give = TIGHT;
      const mx = Math.floor(this.x / CELL), mz = Math.floor(this.z / CELL);
      if (this.blocked(mx, mz, feet)) { this.x = fromX; this.z = fromZ; this.vx = this.vz = 0; }   // (ground that rises under them, under a roof that does not)
      this.keepOut(feet);
      ground = this.rest(feet);
    }
    this.most = 1e9;
    return ground;
  }
  // how far the circle is into what there would be no room beside or under, with their feet at this height (0: it is clear)
  tight(feet) {
    let deep = 0;
    for (let gz = Math.floor((this.z - R) / CELL); gz <= Math.floor((this.z + R) / CELL); gz++) for (let gx = Math.floor((this.x - R) / CELL); gx <= Math.floor((this.x + R) / CELL); gx++) {
      const dx = this.x - clamp(this.x, gx * CELL, gx * CELL + CELL), dz = this.z - clamp(this.z, gz * CELL, gz * CELL + CELL), d2 = dx * dx + dz * dz;
      if (d2 < R * R * .98 && this.blocked(gx, gz, feet)) deep = Math.max(deep, R - Math.sqrt(d2));
    }
    return Math.max(deep, this.slide.over(this, feet));   // (a chute over a plinth is as good as a lintel)
  }
  // push the circle out of blocked cells. A swimmer pushed back by an edge it is swimming into, low
  // enough to climb, remembers it in this.ledge
  keepOut(feet) {
    const legs = this.body.legs;
    for (let it = 0; it < 3; it++) {
      let hit = false;
      const gx0 = Math.floor((this.x - R) / CELL), gx1 = Math.floor((this.x + R) / CELL);
      const gz0 = Math.floor((this.z - R) / CELL), gz1 = Math.floor((this.z + R) / CELL);
      for (let gz = gz0; gz <= gz1; gz++) for (let gx = gx0; gx <= gx1; gx++) {
        if (!this.blocked(gx, gz, feet)) continue;
        const ax = gx * CELL, az = gz * CELL;
        const cx = Math.max(ax, Math.min(this.x, ax + CELL)), cz = Math.max(az, Math.min(this.z, az + CELL));
        const dx = this.x - cx, dz = this.z - cz, d2 = dx * dx + dz * dz;
        // (a floor that is no step for now, under a ceiling that would be: this.give)
        const r = this.give && this.steps(gx, gz, feet) ? R - this.give : R;
        if (d2 >= r * r) continue;
        hit = true;
        if (this.swimming && d2 > 1e-10) {
          const d = Math.sqrt(d2), into = -(dx * legs.reachX + dz * legs.reachZ) / d;
          if (into > 0.45 && (!this.ledge || into > this.ledge.into)) {
            const f = this.ledgeAt(gx, gz);
            if (f !== null) this.ledge = { f, x: cx, z: cz, dx: -dx/d, dz: -dz/d, into };
          }
        }
        if (d2 > 1e-10) {
          const d = Math.sqrt(d2), nx = dx/d, nz = dz/d;
          this.x += nx*(r-d); this.z += nz*(r-d);
          const into = -(this.vx*nx + this.vz*nz);
          if (into > 0) {
            this.vx += into*nx; this.vz += into*nz;
            this.body.legs.hit(nx, nz, into);
          }
        }
        else {
          const l = this.x - ax, e = ax + CELL - this.x, u = this.z - az, b = az + CELL - this.z, m = Math.min(l, e, u, b);
          if (m === l) this.x = ax - R; else if (m === e) this.x = ax + CELL + R; else if (m === u) this.z = az - R; else this.z = az + CELL + R;
        }
      }
      if (!hit) break;
    }
  }
  // is it only this.most that makes a wall of this cell?
  steps(gx, gz, feet) {
    const most = this.most;
    this.most = 1e9;
    const wall = this.blocked(gx, gz, feet);
    this.most = most;
    return !wall;
  }
  // the highest floor the circle rests on (the lowest ceiling over it is left in this.roof)
  rest(feet) {
    const legs = this.body.legs;
    let ground = -1e9, roof = 1e9, near = 0, bends = false;
    this.face = null;
    if (this.chunks.rock) {
      const faces = this.near.gather(this.chunks, this.x, this.y + 1, this.z);
      if (this.rocky = this.near.rocky) {
        const r = walkRock(this, faces, HEIGHT, STEP, (nx, nz, into) => legs.hit(nx, nz, into));
        ground = r.ground; roof = r.roof; this.face = r.face;
      }
    }
    const gx0 = Math.floor((this.x - R) / CELL), gx1 = Math.floor((this.x + R) / CELL);
    const gz0 = Math.floor((this.z - R) / CELL), gz1 = Math.floor((this.z + R) / CELL);
    // what they stand on: the ground under the middle of them, and any edge that is under a part of them. (A slope is no edge)
    const mx = Math.floor(this.x / CELL), mz = Math.floor(this.z / CELL);
    if (!this.blocked(mx, mz, feet) && this.fl > ground) { ground = this.fl; bends = this.bends; this.face = null; }
    const middle = ground;
    for (let gz = gz0; gz <= gz1; gz++) for (let gx = gx0; gx <= gx1; gx++) {
      const ax = gx * CELL, az = gz * CELL;
      const cx = Math.max(ax, Math.min(this.x, ax + CELL)), cz = Math.max(az, Math.min(this.z, az + CELL));
      const dx = this.x - cx, dz = this.z - cz;
      near = dx * dx + dz * dz;
      if (near >= R * R * 0.98) continue;
      if (this.blocked(gx, gz, feet)) continue;
      if (this.fl > ground && !((bends || this.bends) && this.fl <= middle + RAMP * Math.sqrt(near) + .02)) { ground = this.fl; this.face = null; }
      if (this.cl < roof) roof = this.cl;
    }
    this.roof = roof;
    return ground;
  }
  // Check the whole landing before committing the hands. In particular a
  // single low corner beside a wall isn't necessarily somewhere to stand.
  grab(L) {
    const x = L.x + L.dx*.31, z = L.z + L.dz*.31;
    let stand = L.f, roof = 1e9;
    for (let gz = Math.floor((z-R)/CELL); gz <= (z+R)/CELL; gz++)
      for (let gx = Math.floor((x-R)/CELL); gx <= (x+R)/CELL; gx++) {
        const dx = x - clamp(x, gx*CELL, (gx+1)*CELL), dz = z - clamp(z, gz*CELL, (gz+1)*CELL);
        if (dx*dx + dz*dz >= R*R) continue;
        if (this.blocked(gx, gz, L.f)) return false;
        stand = Math.max(stand,this.fl);
        roof = Math.min(roof,this.cl);
      }
    // A riser may start under the toes. Leave the case on the first
    // tile, but check headroom from the highest part of the footprint.
    if (stand > this.waterLevel+CLIMB+.02 || roof-stand < HEIGHT) return false;
    const dry = L.f >= this.waterLevel - .01;
    this.climb = { x, z, y: L.f, fromX: this.x, fromY: this.y, fromZ: this.z,
      t: 0, dry, roof, stand, yaw: Math.atan2(-L.dx, -L.dz), hold: 0, high: .115, pitch: .028, roll: -.034,
      grip: dry ? this.body.planPickup(ON_FOOT) : null };
    this.body.legs.hit(-L.dx, -L.dz, Math.hypot(this.vx, this.vz));
    this.body.legs.ax = this.body.legs.az = 0;
    this.vx = this.vy = this.vz = 0;   // the hands take the load
    this.events.push({ type: 'climb', dry, x: this.x, z: this.z, level: this.waterLevel });
    return true;
  }
  climbOut(dt, firstEvent, shake) {
    const c = this.climb, before = c.t, t = c.t += dt;
    // On a submerged shelf there is nowhere to leave the case. Keep
    // it up and tuck the legs under in one short pull.
    const u = c.dry ? t : t*2.6 + SET_DOWN, g = c.grip;
    if (g) {
      c.hold = ease(t/SET_DOWN);
      c.contact = t-SET_DOWN;
      if (before < SET_DOWN && t >= SET_DOWN) this.events.push({ type: 'setDown' });
      if (before < g.at && t >= g.at) this.events.push({
        type: 'pickUp', lag: g.lag, slip: g.slip, slipAt: g.duration*(g.dip+.145),
      });
    }
    // The last kick parts the water behind the body as a knee clears
    // the edge. The recorder may already be on the dry side.
    const kick = c.dry ? .74 : .4/2.6;
    if (before < kick && t >= kick) {
      this.events.push({ type: 'kick', level: this.waterLevel,
        x: c.fromX+.34*Math.sin(c.yaw), z: c.fromZ+.34*Math.cos(c.yaw) });
    }
    const lift = ease((u-SET_DOWN)/.53), over = ease((u-SET_DOWN-.53)/.35);
    this.haul = lift * (1 - ease((u-1.08)/.55));
    this.y = c.fromY + (c.stand-c.fromY)*lift;
    this.x = c.fromX + (c.x-c.fromX)*over;
    this.z = c.fromZ + (c.z-c.fromZ)*over;
    this.speed = 0;
    if (over === 1) this.roof = c.roof;
    this.swimming = lift < 1;
    this.grounded = true;
    this.bob *= Math.exp(-dt*9);
    this.camFeet = this.y;
    this.body.update(dt, this, firstEvent, shake);
    this.glass.advance(dt,this,firstEvent);
    if (u >= ON_FOOT) {
      this.climb = null;
      this.body.legs.replant(this);
    }
  }
  // The knees take a fall, and give with it: the eyes go on down for a moment and come up again, the lower
  // and the slower the further it was; the legs carry little until they have.
  land(v) {
    this.events.push({ type: 'land', v, x: this.x, z: this.z });
    const s = unit((v - HARD[0])/HARD[1]);
    if (s <= 0) return;
    this.sink = Math.max(this.sink, s);
    this.camRise = -FOLD*Math.pow(s, .7)*Math.E*this.spring;
    this.vx *= 1 - .7*s; this.vz *= 1 - .7*s;
  }
  // (how quickly the weight follows the feet, rad/s)
  get spring() { return 14 - 8*this.sink; }
  update(dt, keys, shake = 0) {
    this.events.length = 0;
    this.body.impact = 0;
    // Keep contacts, guidance and the articulated pose on the same clock.
    // Events span the whole frame, even when several foot/terrain solves run.
    if (dt <= 0) return;
    const n = Math.ceil(dt * 120);
    for (let i = 0; i < n; i++) this.advance(dt/n, keys, shake);
    this.soak();
  }
  // The water they carry out in their clothes: how much of them was in it, and the steps their shoes are full of it for
  soak() {
    const d = this.swimming ? 1 : unit((this.waterDepth - .1)/1.1), hauled = this.events.some((e) => e.type === 'climb' || e.type === 'haul');
    if (d > this.sodden) { this.sodden = d; this.shed = d; }
    else if (!this.swimming && !this.climb && !this.climber.on && !this.getup.on && !hauled) {
      if (d > 0 && d < this.shed - .22) { this.events.push({ type: 'drain', v: 2*(this.shed - d) }); this.shed = d; }
      else if (!d && this.sodden && this.waterDepth < .04) {
        if (this.shed && this.sodden > .12) this.events.push({ type: 'haul', way: 'stairs', v: .25 + .5*this.sodden, x: this.x, z: this.z, level: this.waterLevel > -1e3 ? this.waterLevel : this.y });
        this.soggy = Math.round((6 + 9*this.body.legs.rand(431))*(.4 + .6*this.sodden)); this.squelch = this.soggy; this.sodden = this.shed = 0;
      }
    }
    if (hauled) this.shed = 0;   // (that much of it is off them)
    for (const e of this.events) if (e.type === 'step' && !(e.depth > .03) && this.squelch > 0) e.soggy = .35 + .65*this.squelch--/this.soggy;
  }
  advance(dt, keys, shake) {
    const b = this.bump;
    if (b.x || b.z || b.keep < 1) {   // (what they walked into weighs something: loose.js)
      const v = Math.hypot(b.x, b.z);
      this.vx = (this.vx + b.x) * b.keep; this.vz = (this.vz + b.z) * b.keep; if (v) this.body.legs.hit(b.x / v, b.z / v, v);
      b.x = b.z = 0; b.keep = 1;
    }
    const firstEvent = this.events.length;
    this.body.aim.advance(dt, this);
    if (this.slide.on) {   // it has them until it lets go
      this.slide.advance(dt, this, keys);
      this.body.update(dt, this, firstEvent, shake);
      this.glass.advance(dt, this, firstEvent);
      return;
    }
    if (this.ride.on) {    // lying on a belt, through a wall
      if (this.opening) this.opening.advance(dt, this, keys);   // (their hands go on with what they were at)
      this.ride.advance(dt, this, keys);
      this.body.update(dt, this, firstEvent, shake);
      if (!this.ride.on) this.camFeet = this.y;   // (up again: from here on what is left of "low" is taken off as for anybody on their feet)
      this.glass.advance(dt, this, firstEvent);
      return;
    }
    const here = this.chunks.cell(Math.floor(this.x / CELL), Math.floor(this.z / CELL), this.y + .9);
    this.frozen = !here;
    if (!here) return;
    const hi = this.chunks.ci, belts = !!here.shut;
    if (belts) this.ride.carry(dt, this);
    if (here.drift) for (const run of here.drift) { const by = carried(run, this, dt); if (by) this.ride.shift(this, ...by); }
    const k = this.storey = storeyAt(here, hi, this.y, STEP);
    this.surface = this.face ? this.face.finish : finishOf(here, hi, k);
    this.waterLevel = k ? -1e4 : here.wat[hi];
    this.roomH = ceilOf(here, hi, k) - floorOf(here, hi, k);
    this.waterDepth = Math.max(0, this.waterLevel - this.y);
    this.pit.sense(this, here, hi, k);

    if (this.opening) keys = this.opening.advance(dt, this, keys);
    const run = !!(keys.ShiftLeft || keys.ShiftRight), up = !!keys.Space;
    if (this.climb) {
      this.jump.down = up;
      this.climbOut(dt, firstEvent, shake);
      return;
    }
    if (this.pit.out) {   // over the edge of a pit of balls
      this.jump.down = up;
      this.pit.climbOut(dt, this);
      this.body.update(dt, this, firstEvent, shake);
      this.glass.advance(dt, this, firstEvent);
      return;
    }
    if (this.climber.on) {
      this.jump.down = up || !!keys.jumpPressed;   // (still down when they stand on something: not a jump)
      this.climber.advance(dt, this, keys);
      this.bob *= Math.exp(-dt*8);
      if (this.climber.on) { this.camFeet = this.airY = this.y; this.camRise = 0; }
      this.body.update(dt, this, firstEvent, shake);
      this.glass.advance(dt, this, firstEvent);
      return;
    }
    if (this.getup.on) {
      this.jump.down = this.climber.down = this.climber.spent = up || !!keys.jumpPressed;   // (that press is spent)
      this.body.legs.drive(0, this, keys, WALK);   // (only to know which way they mean to go)
      this.getup.advance(dt, this, keys, this.body.legs.wishX, this.body.legs.wishZ);
      this.bob *= Math.exp(-dt*8);
      this.body.update(dt, this, firstEvent, shake);
      this.glass.advance(dt, this, firstEvent);
      return;
    }
    // An arm pulls hard as it enters and recovers during the glide.
    // The body's inertia filters the pulse before the next stroke.
    const stroke = this.swimming ? 1 + .14*Math.sin(this.stride*2*Math.PI) : 1;
    const sp = (run ? RUN : WALK) * this.boost * wade(this.waterDepth) * this.pit.pace() * (this.under ? UNDER : 1) * stroke * (1 - .75*unit(1.4*this.sink));
    const moving = this.body.legs.drive(dt, this, keys, sp);
    if (this.deck) { this.vz += this.deck.push * dt; this.body.rotation.x.v += this.deck.tilt * 1444 * dt; this.body.mount.y.v -= this.deck.jolt; this.deck.jolt = 0; }
    if (this.climber.prepare(dt, this, keys, this.body.legs.wishX, this.body.legs.wishZ)) {
      this.jump.down = true;
      this.body.update(dt, this, firstEvent, shake);
      this.glass.advance(dt, this, firstEvent);
      return;
    }

    if (this.slide.prepare(dt, this) || (belts && this.ride.prepare(dt, this)) || (moving && this.pit.leave(this))) {
      this.body.update(dt, this, firstEvent, shake);
      return;
    }
    const pressed = (up || !!keys.jumpPressed) && this.pit.depth < .6;
    const ledge = this.getup.prepare(dt, this, keys, pressed && !this.jump.down, this.body.legs.wishX, this.body.legs.wishZ);
    if (ledge) this.jump.down = true;
    if (ledge === true) {
      this.body.update(dt, this, firstEvent, shake);
      this.glass.advance(dt, this, firstEvent);
      return;
    }
    this.jump.prepare(dt, this, pressed, run && moving, moving);
    this.jump.lean(dt, this, this.body.legs.wishX, this.body.legs.wishZ);
    const travel = this.jump.travel(dt);
    const px = this.x, pz = this.z, fromY = this.y;
    const dist = Math.hypot(this.vx, this.vz) * dt;
    const n = Math.max(1, Math.ceil(dist / 0.12));
    let ground = -1e9, safeX = px, safeZ = pz;
    this.ledge = null;
    for (let k = 0; k < n; k++) {
      this.x += (this.vx * travel) / n; this.z += (this.vz * travel) / n;
      this.slide.fend(this);
      if (belts) this.ride.fend(this);
      ground = this.collide(safeX, safeZ);
      if (belts) ground = this.ride.ground(this, ground);
      // (whatever happens, never into the rock itself)
      if (this.chunks.rock && isRock(this.chunks, Math.floor(this.x / CELL), Math.floor(this.z / CELL), this.y + 1.1) && this.chunks.rock.value(this.x, this.y + 1.1, this.z) < 0) {
        this.x = safeX; this.z = safeZ; this.vx = this.vz = 0;
      } else { safeX = this.x; safeZ = this.z; }
      if (this.grounded && ground > this.y && ground <= this.y + STEP) this.y = ground;   // climb mid-step
      // swimming into an edge low enough to climb, near the surface: haul yourself out onto it
      if (this.ledge && moving && !this.under && !this.plunging && this.waterDepth >= SWIM - .1
          && this.grab(this.ledge)) {
        this.climbOut(dt, firstEvent, shake);
        return;
      }
      this.ledge = null;
    }
    const moved = Math.hypot(this.x - px, this.z - pz);
    this.speed = moved / Math.max(dt, 1e-5);

    const float = this.waterLevel - SWIM;
    const deep = float > ground + 1e-3;
    const impact = Math.max(0, -this.vy);
    if (deep && this.y <= this.waterLevel + .001) {
      if (!this.swimming) {
        // A fall carries the shoulders through the surface even if the
        // swimmer is already trying to kick up. Wading off a shelf or
        // starting at swimming depth does not force the head under.
        this.plunging = this.waterDepth < .35 && (!this.wasInWater || impact > 1);
        this.breathT = 1.2 + Math.random();
      }
      this.swimming = true; this.grounded = true;
      if (this.plunging || !up) {
        // Displacement builds until the shoulders go under. Drag opposes
        // motion in either direction and grows as the limbs spread out
        // over the first metres of a dive. Keep the fall's momentum.
        const immersed = unit(this.waterDepth/1.65);
        const drag = .15 + .32*ease((this.waterDepth-SWIM)/12);
        this.vy -= dt*(GRAVITY*(1-BUOYANCY*immersed) + drag*immersed*this.vy*Math.abs(this.vy));
        if (this.y <= Math.max(ground, this.waterLevel-1.84) + .001) this.plunging = false;
      } else {
        // A kick takes time to arrest a fast plunge, even with Space held.
        const want = clamp((float - this.y) * 3.5, -2, RISE);
        this.vy += (want - this.vy) * dt * 5;
      }
      this.y = clamp(this.y + this.vy*dt, ground, Math.max(ground, this.roof - HEIGHT));
      if (this.y <= ground || this.y >= this.roof - HEIGHT) this.vy = 0;
    } else {
      this.swimming = this.plunging = false;
      // (fallen into a cleft too narrow to reach the bottom of: they stand in it)
      if (this.wedge) {
        if (Math.hypot(this.x - this.wedge.x, this.z - this.wedge.z) > .2 || ground >= this.wedge.y || this.jump.airborne) this.wedge = null;
        else ground = this.wedge.y;
      }
      if (this.pit.fall(dt, this, ground, up, moving)) {
        // (balls hold them, or let them down)
      } else if (this.grounded && this.y - ground <= STEP) {
        this.y = ground; this.vy = 0;
      } else {
        this.grounded = false;
        this.y += (this.vy - .5*GRAVITY*dt)*dt;
        this.vy = Math.max(-36, this.vy - GRAVITY*dt);
        if (this.waterDepth > .3) this.vy *= Math.exp(-5*dt);
        if (this.y > this.roof - HEIGHT) {
          this.y = this.roof - HEIGHT; this.vy = Math.min(0, this.vy);
        }
        if (this.y <= ground) {
          if (this.vy < -3 || this.jump.airborne) this.land(-this.vy);
          this.y = ground; this.vy = 0; this.grounded = true;
        } else if (this.rocky) {
          if (isRock(this.chunks, Math.floor(this.x / CELL), Math.floor(this.z / CELL), this.y + 1.1) && this.chunks.rock.value(this.x, this.y + 1.1, this.z) < 0) this.y = fromY;
          this.jam = Math.abs(this.y - fromY) < .1*dt && this.vy < -.02 ? (this.jam || 0) + dt : 0;
          if (this.jam > .12) {
            this.wedge = { x: this.x, y: this.y, z: this.z };
            this.jam = this.vy = this.vx = this.vz = 0; this.grounded = true;
          }
        }
      }
    }
    if (this.grounded) this.jump.airborne = false;
    this.jump.push(this, moving);
    if (this.rocky && this.y > this.roof - 1.2) this.roof = 1e9;   // (never fold them up under a slope)
    this.gasp = Math.max(0, this.gasp - dt);
    this.sink = Math.max(0, this.sink - RECOVER*dt);
    this.waterDepth = Math.max(0, this.waterLevel - this.y);
    // One entry event at the waterline, including a fast fall that crossed
    // it on the last air step. Never replay it at the bottom of the pool.
    const inWater = this.swimming || this.waterDepth > .04;
    if (inWater && !this.wasInWater) {
      const v = Math.max(impact, -this.vy) + this.speed*.3;
      if (v > 2.5 || this.dryT > .8) {
        this.events.push({ type: v > 2.5 ? 'splash' : 'swimIn', v, x: this.x, z: this.z, level: this.waterLevel });
      }
    }
    this.wasInWater = inWater;
    this.dryT = inWater ? 0 : this.dryT + dt;

    // In deep water a stroke replaces a step.
    if (this.swimming) {
      this.swimT += dt;
      if (this.speed > 0.3) {
        const before = Math.floor(this.stride);
        this.stride += moved / (run ? 1.7 : 1.3);
        if (Math.floor(this.stride) !== before) this.events.push({ type: 'stroke', v: Math.min(1.4, this.speed / 2.2) * (this.under ? 0.6 : 1), left: Math.floor(this.stride) & 1 });
        this.treadT = 0.8;
      } else if ((this.treadT -= dt) <= 0) {
        this.treadT = 1.1 + Math.random() * 1.3;           // treading water (or kicking, under it)
        this.events.push({ type: 'tread' });
      }
      // breathing at the surface: faster when you hurry, or when something is after you, or when
      // you have just come up
      const hard = this.boost > 1.05 || (run && this.speed > 2.5) || this.gasp > 0;
      if ((this.breathT -= dt) <= 0 && !this.under) {
        this.breathT = hard ? 1.3 + Math.random() * 0.5 : 2.6 + Math.random() * 2.2;
        this.events.push({ type: 'breath', hard });
      }
      // the swell lifts and drops you a little; each stroke pushes your head up
      const pull = Math.abs(Math.sin(this.stride * Math.PI));
      const want = this.under ? 0 : Math.sin(this.swimT * 1.9) * 0.03 + Math.sin(this.swimT * 0.7 + 1) * 0.02 + (this.speed > 0.3 ? pull * 0.05 - 0.025 : 0);
      this.bob += (want - this.bob) * Math.min(1, dt * 6);
    } else this.bob *= Math.exp(-dt*8);

    if (this.grounded && !this.swimming) {
      this.glide.advance(dt, this, this.spring);
    } else {   // (what the legs still had to give, given)
      const off = (this.camFeet - this.airY)*Math.exp(-dt*9);
      this.camFeet = this.y + (this.swimming ? 0 : off); this.camRise = 0; this.glide.on = 0;
    }
    this.airY = this.y;
    // (sitting down as they came off a slide: up again in a moment)
    const low = this.slide.low + this.ride.low;
    this.camFeet -= low;
    this.body.update(dt, this, firstEvent, shake);
    this.camFeet += low;
    this.pit.settle(dt, this);

    // The length of a dive sets the strength of the gasp on surfacing.
    this.under = this.waterLevel > this.eyeY();
    if (this.under) {
      if (!this.wasUnder) { this.events.push({ type: 'dive', v: Math.max(0, -this.vy) }); this.bubT = 0.5 + Math.random(); }
      this.held += dt;
      if ((this.bubT -= dt * (1 + Math.max(0, -this.vy) * 0.8 + this.speed * 0.25)) <= 0) {
        this.bubT = 0.9 + Math.random() * 2.2;
        this.events.push({ type: 'bubbles', n: 1 + Math.floor(Math.random() * 3), deep: this.waterLevel - this.eyeY() });
      }
    } else if (this.wasUnder) {
      this.events.push({ type: 'surface', held: this.held });
      this.breathT = this.held > 6 ? 0.5 : 1.8 + Math.random();   // after a long one you gasp, and go on gasping
      this.gasp = Math.min(6, this.held * 0.35);
      this.held = 0;
    }
    this.wasUnder = this.under;
    this.glass.advance(dt,this,firstEvent);
  }
  get lensWet() { return this.glass.remaining; }
  eyeY() { return this.body.lens.y; }
}
