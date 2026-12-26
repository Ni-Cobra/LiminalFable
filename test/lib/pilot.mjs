// Somebody who knows the way out and has only a keyboard and a mouse, or a phone, to get there with (test/play.mjs). The way comes from nav.js over
// the generator's own cells, all of it at once; everything they do goes through the page's events (browser.mjs).
import { World, CELL, LEVELS } from '../../src/worldgen.js';
import { SWIM, STEP_UP } from '../../src/genlib.js';
import { SENSITIVITY } from '../../src/aim.js';
import { PAD } from '../../src/osd.js';
import { Nav } from '../../src/nav.js';
import { Cells } from './cells.mjs';
import { headOf } from '../../src/escalator.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const DRAG = 2.6;   // (touch.js TURN)
const ALL = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ShiftLeft', 'Space'];

export class Pilot {
  constructor(browser, game) {
    this.b = browser; this.g = game; this.touch = browser.touch; this.nav = null; this.reset();
  }
  reset() { this.level = -1; this.route = null; this.ri = 0; this.last = null; this.scale = null; this.idle = 0; this.best = -1; this.stuck = []; this.off = null; this.sent = 0; this.fails = 0; this.arrived = false; this.end = 0; this.then = this.exit = this.e = null; this.air = 0; }
  get p() { return this.g.player; }
  // ---- hands: what they wish for, in the terms of what they hold
  wish(keys) {
    const { b } = this;
    if (!this.touch) { for (const k of ALL) b.key(k, !!keys[k]); return; }
    const c = b.byId.c.getBoundingClientRect(), x = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0), y = (keys.KeyS ? 1 : 0) - (keys.KeyW ? 1 : 0), on = x || y || keys.hang;
    const l = Math.hypot(x, y) || 1, at = [c.left + (PAD.x + PAD.r * x / l) / 768 * c.width, c.top + (PAD.y + PAD.r * y / l) / 576 * c.height], way = on ? x + ',' + y : '';
    if (way === this.way && (!on || this.g.touch.touches.has(1))) return;
    if (on) b.finger(this.way && this.g.touch.touches.has(1) ? 'touchmove' : 'touchstart', 1, ...at); else b.finger('touchend', 1, 0, 0);
    this.way = way;
  }
  face(yaw, pitch = 0) {
    const a = this.p.body.aim, dx = wrap(a.yaw.goal - yaw) / SENSITIVITY, dy = (a.pitch.goal - pitch) / SENSITIVITY;
    if (Math.abs(dx) + Math.abs(dy) < 2) return;
    if (!this.touch) { this.b.mouse(dx, dy); return; }
    const c = this.b.byId.c.getBoundingClientRect(), k = c.width * SENSITIVITY / DRAG, x = c.left + c.width * .7, y = c.top + c.height * .5;
    this.b.finger('touchstart', 2, x, y); this.b.finger('touchmove', 2, x + dx * k, y + dy * k); this.b.finger('touchend', 2, x + dx * k, y + dy * k);
  }
  to(x, z, pitch) { this.face(Math.atan2(this.p.x - x, this.p.z - z), pitch); }
  // the keys that go the way (dx, dz), however the camera is turned
  toward(dx, dz, run = true) {
    const d = wrap(Math.atan2(-dx, -dz) - this.p.yaw), c = Math.cos(d), s = Math.sin(d);
    return { KeyW: c > .38, KeyS: c < -.38, KeyA: s > .38, KeyD: s < -.38, ShiftLeft: run };
  }
  // ---- the way
  // a place to go to, and what to do once there
  aim() {
    const { nav, world } = this, e = this.e, base = e.base, at = (x, y, z, r = 3, dy = 1.3) => nav.nodeAt(x, y, z, r, dy);
    const kind = this.level;
    if (kind === 0) { for (let r = 1.5; r < 9; r += .5) for (let k = 0; k < 12; k++) { const id = at(e.x + r * Math.sin(k * Math.PI / 6 + r), base, e.z + r * Math.cos(k * Math.PI / 6 + r), 0, .6); if (id >= 0) return [id, { x: e.x, z: e.z }]; } }
    if (kind === 1) return [at(e.x, e.y - SWIM, e.z), { sink: true, x: e.x, z: e.z }];
    // (the escalator: to somewhere in its open well, which is as far as there are cells; then on down the middle of it)
    if (kind === 2) { const h = headOf(e.run); return [at(h.x + h.dx * 11, base - 5.5, h.z + h.dz * 11, 1, 1), { x: h.x + h.dx * 46, z: h.z + h.dz * 46, line: { x: h.x, z: h.z, dx: h.dx, dz: h.dz } }]; }
    if (kind === 3 || kind === 4) { const f = e.line + e.sg * e.len * 1.25, x = (e.x0 + e.x1) / 2, z = (e.z0 + e.z1) / 2; return [e.ax ? at(x, e.y - 1, f, 6) : at(f, e.y - 1, z, 6), e.ax ? { x, z: f + e.sg * 3 } : { x: f + e.sg * 3, z }]; }
    if (kind === 5) {
      const L = world.getData(world.zoneAt(e.bi, e.bj)).slides.filter((s) => s.pts.at(-2) < base - 15), P = L[0]?.pts;
      if (P) { const dx = P[3] - P[0], dz = P[5] - P[2], l = Math.hypot(dx, dz), id = at(P[0] - dx / l * .6, P[1] - .1, P[2] - dz / l * .6, 2, .6); if (id >= 0) return [id, { x: P[0] + dx / l * 2, z: P[2] + dz / l * 2, line: { x: P[0], z: P[2], dx: dx / l, dz: dz / l } }]; }
    }
    if (kind === 6) return [at(e.aisle, base, e.aboard + 1, 2, 3), { wait: true }];
    return [-1, null];
  }
  // (`bound`: no way out for them, but on and on that way, rad)
  ahead() {
    const { nav, p } = this;
    nav.recentre(p.x, p.z);
    for (let k = 0; k < 40; k++) {
      const a = this.bound + (k % 2 ? 1 : -1) * k * .08, r = 70 - k * .8, id = nav.nodeAt(p.x + r * Math.sin(a), p.y, p.z + r * Math.cos(a), 6, 9);
      if (id >= 0) return [id, {}];
    }
    this.bound += 1; return [-1, null];
  }
  plan() {
    const { g, p } = this, level = g.state.level, world = g.logic;
    if (this.level !== level || this.seed !== world.seed || this.L !== g.chunks.floor) {
      const old = this.nav, wide = level === 6 ? 1400 : 640;   // (the way down to the line under the airport can be two hundred metres off)
      this.reset(); this.level = level; this.seed = world.seed; this.L = g.chunks.floor; this.world = new World(level, g.chunks.seed); this.cells = new Cells(this.world);
      this.nav = new Nav(this.cells, { climb: true, limit: 4e6, wide });
      if (old) for (const k of ['vs', 'count', 'stand', 'head', 'spaces', 'swim', 'out', 'steep', 'gs', 'g', 'f', 'from', 'closed', 'heap']) if (old[k].length === this.nav[k].length) { this.nav[k] = old[k]; }
      this.nav.stamp = (old?.stamp || 0) + 1;
      if (this.cells.rock) this.cells.follow(p.y);
      this.world = g.chunks.floor ? this.world.floor(g.chunks.floor) : this.world;
      this.exit = g.nearestExit().e;
    }
    this.e = this.exit || (this.exit = g.nearestExit().e);
    this.scale = this.route = null; this.ri = 0;
    if (!this.e) return 'no way out there';
    if (this.cells.rock) this.cells.follow(p.y);
    const { nav } = this;
    nav.recentre((p.x + this.e.x) / 2, (p.z + this.e.z) / 2);
    const [id, then] = this.bound ? this.ahead() : this.aim();
    if (id < 0) return 'nowhere to stand at the way out';
    this.then = then;
    const from = nav.nodeAt(p.x, p.y, p.z, 4, 1.6);
    if (from < 0) return 'nowhere to begin';
    nav.begin(p.x, p.y, p.z, nav.wx(id), nav.stand[id], nav.wz(id));
    while (nav.step(50000) === 'busy');
    if (nav.state === 'fail' && !this.bound) { nav.ledges = true; nav.begin(p.x, p.y, p.z, nav.wx(id), nav.stand[id], nav.wz(id)); while (nav.step(50000) === 'busy'); nav.ledges = false; }   // (up on something, then)
    if (nav.state !== 'done' && this.bound) this.bound += .3;
    if (nav.state !== 'done') return `no way from here (${nav.spent} looked at)`;
    this.route = nav.path; this.best = -1; this.idle = 0;
    return null;
  }
  // One frame of it. Returns what is wrong, if anything, or null
  step(dt) {
    const { p, g } = this;
    this.sent += dt;
    if (g.boarding.on) { this.wish({}); return null; }
    if (p.opening) { this.wish({}); if (this.sent % 1 < dt) this.face(p.yaw + .05); return null; }
    if (p.slide.on || p.ride.on) { this.wish({ KeyW: true }); this.was = true; return null; }
    if (this.was) { this.was = false; this.route = null; }
    if (this.off) {   // (stuck: something else for a moment)
      const o = this.off;
      if (p.climber.on && (o.hang = (o.hang ?? .4) - dt) > 0) { this.wish({}); return null; }   // (first of all, off the wall)
      this.wish({ ...this.toward(o.x, o.z), Space: o.climb || p.swimming || (o.up && this.sent % .6 < .3) });
      if ((o.t -= dt) < 0) { this.off = null; this.route = null; }
      return null;
    }
    if (!this.route || this.level !== g.state.level || this.seed !== g.logic.seed) {
      if (!p.grounded && !p.swimming && !p.climber.on && (this.air = (this.air || 0) + dt) < 6) { this.wish({}); return null; }
      if (!this.bound && this.level === g.state.level && this.then && !this.route && this.near()) return this.finish(dt);
      const no = this.plan();
      this.air = 0;
      if (no) {
        if (++this.fails > 24) return `${no}, at ${this.where()}`;
        this.lose(1 + this.fails % 4); this.off.climb = !!this.cells.rock && this.fails % 3 > 0; return null;
      }
    }
    if (this.g.touch.on !== this.touch) return `the page thinks this is ${this.touch ? 'not ' : ''}a touch screen`;
    const R = this.route;
    if (this.cells.rock) this.cells.follow(p.y);
    // how far along it they are
    if (!this.scale && !p.climber.on) {
      let d0 = 1e9, k0 = this.ri;
      for (let k = this.ri; k < Math.min(R.length, this.ri + 14); k++) {
        const d = Math.hypot(R[k].x - p.x, R[k].z - p.z) + .8 * Math.abs(R[k].y - p.y);
        if (d < d0 - .02 && (k <= this.ri + 1 || !R.slice(this.ri + 1, k + 1).some((q) => q.climb) || Math.abs(R[k].y - p.y) < .3) && (k <= this.ri + 1 || !p.grounded || p.swimming || this.nav.walkLine(p.x, p.y, p.z, R[k].x, R[k].z))) { d0 = d; k0 = k; }
      }
      this.ri = k0;
      if ((p.grounded || p.swimming) && d0 > 4) { this.route = null; return null; }
    }
    if (this.ri > this.best) { this.best = this.ri; this.idle = 0; this.high = p.y; }
    else if (p.climber.on && p.y > (this.high ?? -1e9) + .1) { this.idle = 0; this.high = p.y; }
    else this.idle += dt;
    if (this.bound && this.ri >= R.length - 6) { this.route = null; this.fails = 0; return null; }
    if (this.ri >= R.length - 2) { if (!this.near()) this.arrived = true; return this.finish(dt); }
    if (this.idle > (R[this.ri].swim || p.climber.on ? 10 : 4)) { this.report('no further'); this.lose(1 + .5 * (this.stuck.length % 3)); return null; }
    const foot = R[this.ri], top = R[this.ri + 1];
    if (p.climber.on || this.scale) return this.climbing(dt, foot, top);
    if (top.climb && Math.hypot(foot.x - p.x, foot.z - p.z) < .45) {
      let e = this.ri + 1;
      while (e + 1 < R.length && R[e + 1].climb) e++;
      this.scale = { dx: (top.x - foot.x) * 3, dz: (top.z - foot.z) * 3, x: foot.x, z: foot.z, y: p.y, best: p.y, t: 0, idle: 0 };
      return null;
    }
    let j = this.ri + 1;
    if (!top.climb) for (const k of [10, 6, 4, 3, 2]) { const q = this.ri + k; if (q < R.length && !R.slice(this.ri, q + 1).some((r) => r.climb || Math.abs(r.y - foot.y) > 1) && this.nav.walkLine(p.x, p.y, p.z, R[q].x, R[q].z)) { j = q; break; } }
    if (top.climb) j = this.ri;
    const q = R[j], dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 1e-3, side = Math.max(-.8, Math.min(.8, (p.vx * dz - p.vz * dx) / d * .16 / d));
    this.to(q.x - side * dz, q.z + side * dx);
    const tight = d < 1.2 && p.speed > 2.5 && p.vx * dx + p.vz * dz < .35 * d * p.speed;
    const slow = p.grounded && R.slice(this.ri, this.ri + 6).some((r) => r.climb);   // (up to a wall, not past it)
    this.wish({ ...(tight ? {} : this.toward(dx, dz, !slow)), Space: p.swimming || p.pit.under });
    return null;
  }
  climbing(dt, foot, top) {
    const { p } = this, s = this.scale;
    if (!s) { this.scale = { dx: -Math.sin(p.yaw) * 2, dz: -Math.cos(p.yaw) * 2, y: p.y, best: p.y, t: 0, idle: 0 }; return null; }
    s.t += dt; s.idle = p.climber.on && p.y > s.best + .05 ? 0 : s.idle + dt; s.best = Math.max(s.best, p.y);
    if (!p.climber.on && p.grounded && p.y > s.y + .45 && !p.swimming) { this.scale = this.route = null; return null; }
    // (always the same way would always end there: up something else, for longer every time)
    if (s.idle > 9) { this.report('a climb that ends nowhere'); const n = this.stuck.length; this.lose(1.5 + Math.min(12, 2 * n)); this.off.climb = n % 2 > 0; return null; }
    // (run past the foot of it: back there first)
    if (s.x !== undefined && p.grounded && !p.climber.on && !p.swimming && s.t < 3) {
      const l = Math.hypot(s.dx, s.dz) || 1, along = ((p.x - s.x) * s.dz - (p.z - s.z) * s.dx) / l;
      if (Math.abs(along) > .3) { this.to(p.x + s.dx, p.z + s.dz); this.wish(this.toward(s.x - p.x, s.z - p.z, false)); return null; }
    }
    if (!p.climber.on) this.to(p.x + s.dx, p.z + s.dz);
    const facing = p.climber.on || Math.cos(p.body.aim.yaw.goal - p.yaw) > .8;
    // (under something it does not go up: along it, one way and then the other)
    const side = p.climber.on && s.idle > 1.5 ? (Math.floor(s.idle / 3) + this.stuck.length) % 2 ? 'KeyA' : 'KeyD' : null;
    this.wish({ KeyW: facing, ...(side && { [side]: true }), ShiftLeft: true, Space: facing && (p.climber.on || p.swimming || p.climber.push > .03 || !p.grounded) });
    return null;
  }
  near() { const { p, e, then } = this; return !!e && !!then && (this.arrived || (then.x !== undefined && Math.hypot(p.x - then.x, p.z - then.z) < 2.5)); }
  finish(dt) {
    const { p, then } = this;
    this.end = (this.end || 0) + dt;
    if (this.end > 25) { this.end = 0; this.report('at the way out, and it does not end'); this.arrived = false; this.lose(2); return null; }
    if (then.sink) {
      const d = Math.hypot(then.x - p.x, then.z - p.z);
      if (d > 1.2 && !p.under) { this.to(then.x, then.z); this.wish({ ...this.toward(then.x - p.x, then.z - p.z), Space: true }); } else this.wish({});
      return null;
    }
    if (then.x !== undefined) {
      let { x, z } = then;
      const l = then.line;
      if (l) { const a = (p.x - l.x) * l.dx + (p.z - l.z) * l.dz; if (Math.abs((p.x - l.x) * l.dz - (p.z - l.z) * l.dx) > .3) { x = l.x + l.dx * Math.min(-.55, a); z = l.z + l.dz * Math.min(-.55, a); } }
      const near = !l && Math.hypot(x - p.x, z - p.z) < 3;
      this.to(x, z); this.wish(near && this.touch && p.speed > 2.2 ? {} : this.toward(x - p.x, z - p.z, !l && !near));   // (or they run round and round the edge of the pit)
    } else { const q = this.route?.at(-1); if (q) { this.to(q.x, q.z); this.wish(Math.hypot(q.x - p.x, q.z - p.z) > .3 ? this.toward(q.x - p.x, q.z - p.z) : this.toward(-Math.sin(p.yaw), -Math.cos(p.yaw))); } }
    return null;
  }
  lose(t) { const a = Math.random() * 7; this.off = { t, x: Math.sin(a), z: Math.cos(a), up: Math.random() < .4 }; this.idle = 0; this.scale = null; }
  where() { const { p } = this; return `(${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}) in ${this.g.chunks.get(this.g.chunks.pbi, this.g.chunks.pbj)?.zone?.arch}`; }
  report(what) {
    const { p, route: R, ri } = this, q = R?.[ri + 1];
    this.stuck.push(`${what} at ${this.where()}${q ? `, on the way to (${q.x}, ${q.y.toFixed(2)}, ${q.z})${q.climb ? ' up a wall' : q.swim ? ' in water' : ''}` : ''}${p.climber.on ? ', climbing' : p.swimming ? ', swimming' : p.pit.depth > .1 ? ', in balls' : p.grounded ? '' : ', in the air'}`);
  }
}
