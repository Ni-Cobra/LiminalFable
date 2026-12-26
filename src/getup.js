// Getting up onto things, as a tired adult does: Space in front of anything between a high step and the height of the chest
// (genlib.js LEDGE_UP), with room on top of it, and the body climbs onto it instead of jumping. (With no Space, on a touch
// screen, it is enough to go on walking into it for a moment.) By how high it is over the feet:
//   a step   up to STRIDE: one big step up with a hand on the thigh, no more than half a second
//   a knee   up to KNEE: a hand on the edge, a knee onto it, and up, the camcorder in the other hand, dipping and tipping over with them
//   a haul   up to LEDGE_UP: the camcorder is set down on it, both hands push, and it is picked up again, as at the edge of a pool (Player.climbOut)
// Something too thin to stand on, a wall one cell thick, they get over, and down on the other side of it if that is not too deep; if it is, they stand on top.
// It never begins unless there is a place for it to end, looked at beforehand all the way (`look`), so nobody is ever left half way or in a wall;
// begun, it is finished whatever the keys do. In fear it takes two thirds of the time and is rougher.
import { CELL, STEP_UP, LEDGE_UP, STOOP, BODY, SWIM, floorOf, ceilOf, finishOf, storeyAt } from './genlib.js';
import { isRock } from './solid.js';
import { sideOf } from './escalator.js';
import { frand } from './rng.js';
import { clamp, ease, unit } from './kinematics.js';

const R = .28, STEP = STEP_UP + .02;
const STRIDE = .75, KNEE = 1.1;
const LEAST = .29;                 // what is no higher than this is no work: there Space is a jump
const REACH = .5, AHEAD = .3;     // how far off it may be (m from the body), and how much sooner they make for it when moving (s)
const IN = R + .03;                // how far over the edge they end up
const DOWN = 1.75;                 // the deepest the far side of a thin wall may be under its top, to climb down it
const PUSH = .3;                   // on a touch screen: so long walking into it (s)

export class GetUp {
  constructor() { this.reset(); }
  reset() {
    this.on = false; this.case = null; this.want = 0; this.n = 0;
    this.nod = this.tilt = this.dip = 0;    // what it does to the picture (handheld.js)
  }

  // The floor somebody at height y (feet) could have under them in a cell, with all the room they need over it: at most `up` higher.
  // null: there is something in the way.
  floor(p, gx, gz, y, up = .02, tall = BODY) {
    const c = p.chunks.cell(gx, gz, y + .9), i = p.chunks.ci;
    if (!c || c.F[i] > 5000 || isRock(p.chunks, gx, gz, y + .9) || c.drift?.some((r) => sideOf(r, gx, gz))) return null;
    for (let k = (c.decks ? c.decks.length : 0); k >= 0; k--) {
      const f = floorOf(c, i, k);
      if (f > y + up) continue;
      return ceilOf(c, i, k) - Math.max(f, y) >= tall ? f : null;
    }
    return null;
  }
  // ... and under all of a body at (x, z): the highest and the lowest of it, or null
  under(p, x, z, y, up, tall, r = R) {
    let hi = -1e9, lo = 1e9;
    for (let gz = Math.floor((z - r)/CELL); gz <= Math.floor((z + r)/CELL); gz++) for (let gx = Math.floor((x - r)/CELL); gx <= Math.floor((x + r)/CELL); gx++) {
      const dx = x - clamp(x, gx*CELL, gx*CELL + CELL), dz = z - clamp(z, gz*CELL, gz*CELL + CELL);
      if (dx*dx + dz*dz >= r*r*.98) continue;
      const f = this.floor(p, gx, gz, y, up, tall);
      if (f === null) return null;
      hi = Math.max(hi, f); lo = Math.min(lo, f);
    }
    return { hi, lo };
  }

  // Is there something to get up on, going (dx, dz)? within: how far off, from the body. Returns the whole of the way, or null
  look(p, dx, dz, within, facing) {
    const y = p.y;
    for (let d = .1, was = -1, wz = -1; d <= R + within + .25; d += .05) {
      const x = p.x + dx*d, z = p.z + dz*d, gx = Math.floor(x/CELL), gz = Math.floor(z/CELL);
      if (gx === was && gz === wz) continue;
      was = gx; wz = gz;
      const c = p.chunks.cell(gx, gz, y + .9), i = p.chunks.ci;
      if (!c || c.F[i] > 5000 || isRock(p.chunks, gx, gz, y + .9)) return null;
      if (c.soft?.[i]) { if (Math.abs(c.F[i] - y) > 1) return null; continue; }   // (a slope is only walked up)
      // the lowest floor over their feet that there is room to be on; none if they can walk in under it
      let f = null;
      for (let k = 0, n = 1 + (c.decks ? c.decks.length : 0); k < n && f === null; k++) {
        const g = floorOf(c, i, k), room = ceilOf(c, i, k);
        if (g <= y + LEAST) { if (room - Math.max(g, y) < BODY) continue; if (g < y - STEP) return null; f = NaN; }   // (a drop comes first: that is for a jump)
        else if (g > y + LEDGE_UP + .02) return null;
        else if (room - g >= BODY) f = g;
      }
      if (f === null) return null;
      if (f !== f) continue;
      return this.plan(p, gx, gz, f, dx, dz, within, facing, finishOf(c, i, storeyAt(c, i, f, .01)));
    }
    return null;
  }
  plan(p, gx, gz, f, dx, dz, within, facing, finish) {
    // which face of it: the one they are square in front of; at a corner, the one they are going at
    const ox = p.x - clamp(p.x, gx*CELL, gx*CELL + CELL), oz = p.z - clamp(p.z, gz*CELL, gz*CELL + CELL);
    if (!ox && !oz) return null;
    for (const alongX of ox && oz ? (Math.abs(dx) > Math.abs(dz) ? [true, false] : [false, true]) : [!!ox]) {
      const ix = alongX ? -Math.sign(ox) : 0, iz = alongX ? 0 : -Math.sign(oz);
      if (dx*ix + dz*iz < facing) continue;
      const gap = Math.abs(alongX ? ox : oz) - R;
      if (gap > within) return null;
      const face = alongX ? (gx + (ix < 0 ? 1 : 0))*CELL : (gz + (iz < 0 ? 1 : 0))*CELL, side = alongX ? p.z : p.x;
      const at = (q, s) => alongX ? [face + ix*q, s] : [s, face + iz*q];
      const lo = (alongX ? gz : gx)*CELL, near = clamp(side, lo - .1, lo + CELL + .1);
      for (const s of [near, near - .12, near + .12, near - .26, near + .26]) {
        const [x, z] = at(IN, s), top = this.under(p, x, z, f, STEP);
        if (!top || top.hi < f - .02) continue;
        // up to it, and room over their head on the way up
        const [ax, az] = at(-R - .02, s), start = this.under(p, ax, az, p.y, STEP), head = this.under(p, ax, az, top.hi, .02, STOOP), here = this.under(p, p.x, p.z, top.hi, .02, STOOP);
        if (!start || start.hi < p.y - STEP || !head || !here) continue;
        const way = { x, z, ax, az, y: top.hi, f, ix, iz, gap, finish, over: null };
        if (top.lo >= top.hi - STEP) return way;
        // (too thin to stand on: over it. Is there a floor on the other side, and a clear way down to it?)
        const [fx, fz] = at(CELL + IN, s), far = this.under(p, fx, fz, f, .02, STOOP);
        const m = at(CELL/2, s);
        if (far && far.hi < f - LEAST && far.hi >= f - DOWN && this.under(p, fx, fz, far.hi, STEP)?.hi <= far.hi + .02) {
          const c = p.chunks.cell(Math.floor(fx/CELL), Math.floor(fz/CELL), far.hi + .9), i = p.chunks.ci;
          return { ...way, x: m[0], z: m[1], over: { x: fx, z: fz, y: far.hi, finish: c ? finishOf(c, i, storeyAt(c, i, far.hi, .01)) : finish } };
        }
        const perch = this.under(p, m[0], m[1], top.hi, STEP);
        if (perch && perch.hi <= top.hi + .02) return { ...way, x: m[0], z: m[1] };
      }
    }
    return null;
  }

  // the lowest ceiling over them (the camera stays under it: handheld.js)
  roof(p) {
    let y = 1e9;
    for (let gz = Math.floor((p.z - .2)/CELL); gz <= Math.floor((p.z + .2)/CELL); gz++) for (let gx = Math.floor((p.x - .2)/CELL); gx <= Math.floor((p.x + .2)/CELL); gx++) {
      const c = p.chunks.cell(gx, gz, p.y + .9), i = p.chunks.ci;
      if (!c || c.F[i] > 5000) continue;
      let top = ceilOf(c, i, storeyAt(c, i, p.y, STOOP));
      if (top > p.y + .5) y = Math.min(y, top);
    }
    return y;
  }

  // Do they mean to, and can they? pressed: Space, this moment. Returns true when it has them, 'soon' while they are still on the last steps up to it
  prepare(dt, p, keys, pressed, wx, wz) {
    this.want = pressed ? .5 : Math.max(0, this.want - dt);
    const push = keys.climb && p.climber.push > PUSH;
    if ((!this.want && !push) || !p.grounded || p.swimming || p.rocky || p.waterDepth > SWIM || p.pit.depth > .1 || p.jump.loading || p.jump.airborne || p.ride.under || p.deck) return false;
    const w = Math.hypot(wx, wz), lx = -Math.sin(p.yaw), lz = -Math.cos(p.yaw), moving = w > .3;
    const dx = moving ? wx/w : lx, dz = moving ? wz/w : lz;
    if (dx*lx + dz*lz < .1) return false;   // (nobody gets up on anything backwards)
    const v = Math.max(0, p.vx*dx + p.vz*dz), way = this.look(p, dx, dz, REACH + AHEAD*v, push && !this.want ? .76 : .6);
    if (!way) return false;
    if (way.gap > (moving && v > .5 ? .1 : REACH)) return moving ? 'soon' : false;
    this.begin(p, way);
    return true;
  }
  begin(p, way) {
    const n = ++this.n, rand = (i) => frand(451, n, p.body.salt, i), h = way.y - p.y, fear = unit((p.boost - 1)/.2);
    const pace = (1 - .36*fear)*(.92 + .2*rand(0)), kind = h <= STRIDE ? 'step' : h <= KNEE ? 'knee' : 'haul';
    this.on = true; this.want = 0; this.kind = kind; this.t = 0; this.beat = 0; this.way = way; this.fear = fear; this.h = h;
    this.side = rand(1) < .7 ? 1 : -1; this.stall = .42 + .16*rand(2);
    this.x = p.x; this.y = p.y; this.z = p.z; this.vx = p.vx; this.vz = p.vz; this.off = p.camFeet - p.y; this.wet = p.waterDepth;
    this.level = p.waterLevel;
    // up: how long until they are on it; all: until they are on their feet; back: over it and down again
    this.set = kind === 'haul' ? .36*pace : 0;
    this.up = pace*(kind === 'step' ? .3 + .24*h/STRIDE : kind === 'knee' ? .62 + .5*(h - STRIDE) : .72 + .3*(h - KNEE)) + this.set;
    this.all = this.up + pace*(kind === 'step' ? .1 : kind === 'knee' ? .3 : .62);
    this.back = way.over ? pace*(.4 + .28*(way.y - way.over.y)) : 0;
    this.all += this.back;
    if (kind === 'haul') {
      const at = this.up + this.back*.75 - .06*pace;
      this.case = { dry: true, x: way.x, z: way.z, y: way.f, t: 0, contact: -this.set, hold: 0, high: .115, pitch: .03 - .05*rand(3), roll: -.034 + .06*(rand(4) - .5),
        yaw: Math.atan2(-way.ix, -way.iz), grip: p.body.planPickup(this.all, at) };
      if (way.over) { this.case.x -= way.ix*.06; this.case.z -= way.iz*.06; }
      this.case.y = this.under(p, this.case.x, this.case.z, way.y, .02, .3, .16)?.hi ?? way.y;   // (on the highest of what it lies on)
    }
    p.body.legs.hit(-way.ix, -way.iz, Math.hypot(p.vx, p.vz)*(kind === 'step' ? .3 : 1));
    p.body.legs.ax = p.body.legs.az = 0;
    p.vx = p.vz = p.vy = 0;
    p.events.push({ type: 'reach', x: p.x, z: p.z, v: .7 + .5*fear, h, kind });
    if (this.wet > .25) p.events.push({ type: 'haul', x: p.x, z: p.z, level: p.waterLevel, v: Math.min(1, this.wet), way: 'stairs' });
  }
  // What is heard and felt of it, each at its moment (s)
  beats(p) {
    const { way, kind, set, up, back, side, h } = this, on = { x: way.x, z: way.z, surface: way.finish, depth: 0 }, hard = 1 + .35*this.fear;
    const foot = (left, force, f = on) => ({ type: 'step', run: false, stumble: false, left, force, ...f });
    const list = kind === 'step' ? [[.3*up, foot(side < 0, .55 + .5*h)], [.42*up, { type: 'effort', v: .25 + .4*h }]]
      : kind === 'knee' ? [[.1*up, { type: 'edge', v: .8*hard, left: side > 0, ...on }], [.26*up, { type: 'effort', v: .6 }], [.4*up, { type: 'toe', v: .8*hard, left: side < 0, ...on }], [.62*up, { type: 'knee', v: .6*hard, ...on, quiet: true }], [.7*up, { type: 'drag', v: .8, ...on }], [up, foot(side < 0, .8)]]
      : [[set, { type: 'setDown', bare: true }], [set + .05, { type: 'edge', v: hard, left: true, ...on }], [set + .11, { type: 'edge', v: hard, left: false, ...on }], [set + .3*(up - set), { type: 'effort', v: 1 }],
        [set + .36*(up - set), { type: 'toe', v: 1.1*hard, left: side < 0, ...on }], [set + .5*(up - set), { type: 'drag', v: 1.1, ...on }], [set + .58*(up - set), { type: 'toe', v: .8*hard, left: side > 0, ...on }], [set + .78*(up - set), { type: 'knee', v: .85*hard, ...on, quiet: true }], [up + .16, foot(side < 0, .75)]];
    if (this.case) { const g = this.case.grip; list.push([g.at, { type: 'pickUp', lag: g.lag, slip: g.slip, slipAt: g.duration*(g.dip + .145) }]); }
    if (back) {
      const o = { x: way.over.x, z: way.over.z, surface: way.over.finish, depth: 0 };
      if (kind !== 'step') list.splice(list.findIndex(([, e]) => e.type === 'step'), 1);
      list.push([up + .8*back, foot(side < 0, .8 + .3*(way.y - way.over.y), o)], [up + back + .12, foot(side > 0, .6, o)]);
    } else list.push([this.all - .02, foot(side > 0, .55)]);
    return list.sort((a, b) => a[0] - b[0]);
  }
  advance(dt, p, keys, wx, wz) {
    const { way, kind, set, up, back } = this, t = this.t += dt, o = way.over;
    if (!this.beat) { this.list = this.beats(p); this.beat = 1; }
    while (this.list.length && t >= this.list[0][0]) p.events.push(this.list.shift()[1]);
    const u = unit((t - set)/(up - set));
    // they are up against it first, then up, and in over it as the weight comes past the edge; a push off the arms runs out half way
    const near = ease(unit(t/(kind === 'step' ? .5*up : Math.max(.16, set + .15*(up - set)))));
    const lift = kind === 'step' ? ease((u - .1)/.9) : this.stall*ease(u/.46) + (1 - this.stall)*ease((u - .38)/.62);
    const over = kind === 'step' ? ease((u - .2)/.8) : ease((u - .5)/.5), down = back ? ease((t - up)/back) : 0, across = back ? ease((t - up + .1*back)/(.7*back)) : 0;
    const ax = this.x + (way.ax - this.x)*near, az = this.z + (way.az - this.z)*near, wasX = p.x, wasZ = p.z, wasY = p.camFeet;
    p.x = ax + (way.x - ax)*over; p.z = az + (way.z - az)*over; p.y = this.y + (way.y - this.y)*lift;
    if (o) { p.x += (o.x - p.x)*across; p.z += (o.z - p.z)*across; p.y += (o.y - p.y)*down; }
    // the picture: over the knee they lean on, down with the head as it goes in over the edge, and level again
    const rise = ease(unit(t/(.45*up))), done = 1 - ease((t - .8*up - back)/(this.all - .8*up - back)), bent = rise*done;
    const deep = kind === 'step' ? .05 + .12*this.h : kind === 'knee' ? .3 : .36, rough = 1 + .5*this.fear;
    this.dip = deep*bent;
    this.nod = -(kind === 'step' ? .035 : .15)*bent*rough;
    this.tilt = this.side*(kind === 'step' ? .016 : .13)*rough*bent*(1 - .5*lift);
    p.haul = (kind === 'step' ? .12 : .55)*bent;
    p.speed = Math.hypot(p.x - wasX, p.z - wasZ)/Math.max(dt, 1e-5); p.grounded = true; p.vy = 0;
    p.roof = Math.max(p.y + .9, this.roof(p));
    p.camFeet = p.y - this.dip + this.off*(1 - ease(t/(.6*up)));
    p.camRise = (p.camFeet - wasY)/Math.max(dt, 1e-5);
    p.waterDepth = Math.max(0, this.level - p.y);
    if (this.case) { const c = this.case; c.t = t; c.contact = t - set; if (t < c.grip.at) c.hold = ease(t/set); }
    if (t < this.all) return;
    // on their feet, and off again if that is what the keys say
    this.on = false; this.case = null; this.nod = this.tilt = this.dip = 0; p.haul = 0;
    p.y = o ? o.y : way.y; p.x = o ? o.x : way.x; p.z = o ? o.z : way.z;
    const w = Math.hypot(wx, wz), k = w > .3 ? Math.max(0, (wx*way.ix + wz*way.iz)/w)*(kind === 'step' ? 1.7 : .7) : 0;
    p.vx = way.ix*k; p.vz = way.iz*k;
    p.airY = p.y; p.glide.on = 0; p.climber.push = 0;
    p.body.legs.replant(p);
  }
}
