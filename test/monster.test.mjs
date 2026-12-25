// Headless check that the thing plays fair. The real Player, Monster and generator are run
// without rendering, and whole encounters are simulated at 60 steps a second with scripted
// players:
//   ignore  stands still, never looks at it          -> must never be chased
//   freeze  looks at it and stands there             -> must be caught (it is a threat)
//   walk    looks, turns its back, then walks away   -> must be caught (you have to run)
//   flee    looks, then runs along sensible routes   -> must nearly always get away
//   dive    (level 1) waits in deep water, looks, and goes under when it comes: it must camp over
//           the diver for as long as they stay down and catch them if they surface under it
// (and on level 5, somebody who lies still under balls, comes up out of them, or goes down a slide)
// (the ones that look wander about until they see something of it, as people exploring do, and
// all of them hold Space in deep water, as anyone would who did not mean to go under)
// and for every encounter: it arrives out of sight (legs included), far off and ahead (in the
// way the player has been going and looking, never behind them), waits there without coming
// closer, is never first seen at arm's length, comes TUNE.spot seconds after it is seen (whether
// you look away or not), after its opening lunge never outruns you, catches at TUNE.catchDist,
// and when it gives up it is gone while nothing of it is on screen (unless it is camping over a
// diver: then it does not give up at all), and it never has anyone whose head is under water.
//
//   node --import ./test/lib/three-loader.mjs test/monster.test.mjs [encounters per level and policy] [levels] [policies]
import * as THREE from 'three';
import { World, LEVELS } from '../src/worldgen.js';
import { LOOK } from '../src/materials.js';
import { SENSITIVITY } from '../src/aim.js';
import { LENS } from '../src/handheld.js';
import { Player, RISE } from '../src/player.js';
import { CELL, SWIM, STOREYS } from '../src/genlib.js';
import { Monster, TUNE } from '../src/monster.js';
import { Nav, MOVES } from '../src/nav.js';
import { Cells } from './lib/cells.mjs';

const DT = 1 / 60;
const AHEAD = 8, LEAD = 1;   // (s) how far ahead a runner thinks, and how long before it could be there they want to be anywhere (or nearly what they have now, if that is less)
const N = +(process.argv[2] ?? 6);
const LVS = process.argv[3] !== undefined ? process.argv[3].split(',').map(Number) : LEVELS.map((_, k) => k);
const ONLY = process.argv[4]?.split(',');   // just these players, and none of the set pieces after them
const VERBOSE = !!process.env.VERBOSE;

function seedRandom(seed) {
  let a = seed >>> 0;
  Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// how long to every place (nav.g, in seconds) from node `from`, going 1 / `pace` m/s, no further than `max` nor on from anywhere `ok` says no to
// (up a wall it goes nearly as slowly as they do, so a metre of that costs a runner little of their lead)
function flood(nav, from, pace, max, ok) {
  const at = nav.stamp, W = 256;
  nav.hn = 0; nav.gs[from] = at; nav.g[from] = nav.f[from] = 0; nav.from[from] = -1; nav.closed[from] = 0; nav.push(from);
  while (nav.hn) {
    const a = nav.pop();
    if (nav.closed[a]) continue;
    nav.closed[a] = 1;
    if (!ok(a, nav.g[a])) { nav.gs[a] = 0; continue; }
    const p = (a / STOREYS) | 0, x = p % W, z = p >> 8;
    for (let k = 0; k < (nav.fly ? 4 : 8); k++) {
      const [dx, dz, cells] = MOVES[k];
      for (let l = 0, n = nav.places(x + dx, z + dz); l < n; l++) {
        const b = (x + dx + (z + dz) * W) * STOREYS + l, how = nav.edge(a, b, k);
        if (!how) continue;
        const g = nav.g[a] + cells * CELL * pace / (nav.swim[b] && !nav.fly ? .5 : 1) + (how === 2 ? Math.abs(nav.stand[b] - nav.stand[a]) * .35 : 0);
        if (g > max || (nav.gs[b] === at && nav.g[b] <= g)) continue;
        nav.gs[b] = at; nav.closed[b] = 0; nav.g[b] = nav.f[b] = g; nav.from[b] = a; nav.push(b);
      }
    }
  }
}

class Sim {
  constructor(level, seed) {
    this.level = level;
    this.world = new World(level, seed);
    this.cells = new Cells(this.world);
    this.player = new Player(this.cells, seed % 100);
    this.keys = {};
    this.cam = new THREE.PerspectiveCamera(LENS.fov, LENS.aspect, 0.06, 260);
    this.cam.rotation.order = 'YXZ';
    this.monster = new Monster(new THREE.Scene(), this.cells, { uFogCol: { value: new THREE.Vector3() }, uFogDen: { value: LOOK[level].fogDen } });
    this.nav = new Nav(this.cells, { climb: true });   // the scripted player's own sense of direction
    this.hunter = new Nav(this.cells, { fly: true });  // ... and of its
    this.player.spawn(this.world.findStart());
    this.t = 0; this.route = null; this.ri = 0; this.stuck = 0; this.replan = 0; this.tag = '';
    this.up = false;       // on a wall, or taking hold of it: Space is held (and only as long as it is)
    this.diving = false;   // let go of Space in deep water
    this.range = Math.min(45, 1.1 / LOOK[level].fogDen);
    for (let k = 0; k < 240; k++) this.step();   // land, on the level that starts with a fall
  }
  step() {
    const p = this.player, m = this.monster;
    p.boost += ((m.chasing ? TUNE.playerBoost : 1) - p.boost) * Math.min(1, DT * 4);
    this.keys.Space = (p.swimming && !this.diving) || this.up;   // on foot a press would jump, except at a wall to climb; on it, letting go is falling
    p.update(DT, this.keys, m.threat * m.threat * .011);
    this.cells.follow(p.y);
    p.body.view(this.cam);
    this.cam.updateMatrixWorld();
    const was = m.state, onScreen = was === 'chase' && m.visible(this.cam, this.range);
    m.update(DT, { player: p, camera: this.cam, quiet: false, noSpawn: false, fogDen: LOOK[this.level].fogDen });
    // The only event on departure is the instruction to hush an active chase.
    if (!m.chasing && m.state !== 'catch') {
      for (const e of m.events) if (e.type !== 'gone' || was !== 'chase')
        fail(`${this.tag}: unexpected ${e.type} during silent transition ${was} -> ${m.state}`);
    }
    if (was === 'chase' && m.state === 'none' && onScreen) fail(`${this.tag}: gave up and vanished in plain view`);
    if (this.level === 5 && m.active && !m.open(m.x, m.by, m.z)) fail(`${this.tag}: inside something at (${m.x.toFixed(1)}, ${m.by.toFixed(1)}, ${m.z.toFixed(1)}), ${m.state}`);   // (a slide, say)
    // as in the game (main.js): seeing it makes the operator flinch
    if (m.events.some((e) => e.type === 'seen')) p.body.flinch(1);
    this.t += DT;
    return m.events;
  }
  dist() { return Math.hypot(this.monster.x - this.player.x, this.monster.z - this.player.z); }
  // how far the player's eyes are under the water (negative: above it)
  sub() { const p = this.player; return p.swimming ? p.waterLevel - p.eyeY() : -1; }
  // The shaft pool and the wells can take more than three seconds to
  // swim up. Count the last two seconds of travel against the catch timer.
  catchWindowStart(t) { return t + Math.max(0, this.sub()/RISE - 2); }
  // a route to the nearest water deep enough to go right under in (some 30 m round at most)
  toWater() {
    const p = this.player, cs = this.cells, nav = this.nav, gx = Math.floor(p.x / CELL), gz = Math.floor(p.z / CELL);
    const cand = [];
    for (let dz = -60; dz <= 60; dz += 2) for (let dx = -60; dx <= 60; dx += 2) {
      let ok = true;
      for (let b = -2; b <= 2 && ok; b++) for (let a = -2; a <= 2; a++) { const c = cs.cell(gx + dx + a, gz + dz + b), i = cs.ci; if (!(c.wat[i] - c.F[i] > 2.4)) { ok = false; break; } }
      if (ok) cand.push([dx * dx + dz * dz, gx + dx, gz + dz]);
    }
    cand.sort((a, b) => a[0] - b[0]);
    for (const [, x, z] of cand.slice(0, 10)) {
      nav.recentre(p.x, p.z);
      const c = cs.cell(x, z), w = c.wat[cs.ci], id = nav.nodeAt((x + 0.5) * CELL, w - SWIM, (z + 0.5) * CELL, 2, 0.5);
      if (id < 0 || !nav.swim[id]) continue;
      nav.begin(p.x, p.y, p.z, nav.wx(id), nav.stand[id], nav.wz(id));
      while (nav.step(5000) === 'busy');
      if (nav.state !== 'done') continue;
      this.route = nav.path; this.ri = 0;
      return true;
    }
    return false;
  }
  inGym() { const p = this.player, n = this.nav.nodeAt(p.x, p.y, p.z); return n >= 0 && this.nav.gym((n / STOREYS) | 0, p.y); }
  stop() { this.keys = {}; this.up = false; }
  halt() { this.stop(); this.scale = this.astray = null; }
  // The runner is subject to the same turn delay as the player.
  face(x, z, pitch = 0) {
    const p = this.player, a = p.body.aim;
    const dy = a.yaw.goal - Math.atan2(p.x-x, p.z-z);
    const dx = Math.atan2(Math.sin(dy),Math.cos(dy));
    const dp = a.pitch.goal - pitch;
    if (Math.abs(dx) + Math.abs(dp) > .002) p.body.mouse(dx/SENSITIVITY, dp/SENSITIVITY);
  }
  // is there anything of it the player could see right now, if they faced it (the body, or a knee
  // or a foot)? returns that point
  line() {
    const c = this.cam.position, m = this.monster;
    if (m.clear(c.x, c.y, c.z, m.x, m.by, m.z)) return { x: m.x, y: m.by, z: m.z };
    for (const L of m.legs) for (const q of [L.knee, L.tip]) if (Math.hypot(q.x - c.x, q.z - c.z) < 38 && m.clear(c.x, c.y, c.z, q.x, q.y, q.z)) return q;
    return null;
  }
  look(q) { const p = this.player; this.face(q.x, q.z, Math.max(-1.2, Math.min(1.2, Math.atan2(q.y - p.eyeY(), Math.hypot(q.x - p.x, q.z - p.z))))); }
  // plan a route: exploring, to somewhere 25-45 m off, more or less ahead; running, see escape()
  plan(fleeing = false) {
    const p = this.player, nav = this.nav;
    nav.recentre(p.x, p.z);
    const had = this.route;
    this.route = null;
    // (standing on something narrower than a route can be: off it, any way)
    if (this.astray) return false;
    if (this.cells.rock && nav.nodeAt(p.x, p.y, p.z) < 0) { const a = Math.random() * 7; this.astray = { t: 1.2, x: Math.sin(a) * 9, z: Math.cos(a) * 9 }; return false; }
    if (fleeing) return this.escape(had);
    let best = null, bs = -1e9;
    for (let k = 0; k < 14; k++) {
      const a = Math.random() * Math.PI * 2, r = 25 + Math.random() * 20;
      const id = nav.nodeAt(p.x + Math.sin(a) * r, p.y, p.z + Math.cos(a) * r, 4, 3);
      if (id < 0) continue;
      const x = nav.wx(id), z = nav.wz(id), y = nav.stand[id];
      const fwd = ((x - p.x) * -Math.sin(p.yaw) + (z - p.z) * -Math.cos(p.yaw)) / Math.max(1, Math.hypot(x - p.x, z - p.z));
      const s = fwd + Math.random() * 1.2;
      if (s > bs) { bs = s; best = [x, y, z]; }
    }
    if (!best) return false;
    nav.begin(p.x, p.y, p.z, ...best);
    while (nav.step(5000) === 'busy');
    if (nav.state !== 'done') return false;
    this.route = nav.path; this.ri = 0;
    return true;
  }
  // Running, as anyone in their right mind does it: not back past the thing that is after them, nor to the foot of a
  // wall with it at their heels. How soon it could be at every place there is, then every place they can be at before
  // it, all the way there: of those, as far as they can see to run (AHEAD seconds), the one with the most room behind
  // them. The way they are on already will do for as long as it leads on and it cannot cut them off.
  escape(had, spare = .75) {
    const p = this.player, m = this.monster, nav = this.nav, its = this.hunter, { vx, vz } = p, v = Math.hypot(vx, vz) || 1;
    its.recentre(p.x, p.z);
    const a = nav.nodeAt(p.x, p.y, p.z), b = its.nodeAt(m.x, m.by, m.z);
    this.corner = 0;
    if (a < 0) return false;
    if (b >= 0) flood(its, b, 1 / (m.boost > 0 ? TUNE.boostSpeed : TUNE.chaseSpeed), AHEAD + 3, () => true);
    // (how long until it could be at a place to stand)
    const reach = (id) => {
      const P = (id / STOREYS | 0), y = nav.stand[id] + 1;
      for (let l = 0, n = its.places(P % 256, P >> 8); l < n; l++) { const q = P * STOREYS + l; if (y > its.stand[q] - 1 && y < its.head[q] + 1 && its.gs[q] === its.stamp) return its.g[q]; }
      return AHEAD + 3;
    };
    const enough = Math.min(LEAD, reach(a)) * spare;
    let best = a, bs = -1e9;
    flood(nav, a, 1 / (5 * TUNE.playerBoost), AHEAD + 2, (id, t) => {
      const lead = reach(id) - t;
      if (lead < enough && t) return false;
      const dx = nav.wx(id) - p.x, dz = nav.wz(id) - p.z;
      const s = t + .4 * Math.min(lead, 4) + (dx * vx + dz * vz) / v / Math.max(8, Math.hypot(dx, dz));
      if (s > bs && t < AHEAD) { bs = s; best = id; }
      return true;
    });
    if (nav.g[best] < 3 && spare > .3) return this.escape(had, spare - .25);   // (nearly cornered: closer past it, then)
    if (had && had.length - this.ri > 24) {
      let ok = true;
      for (let k = this.ri + 1; k < had.length && ok; k++) { const q = nav.nodeAt(had[k].x, had[k].y, had[k].z, 0); ok = q >= 0 && nav.gs[q] === nav.stamp; }
      if (ok) { this.route = had; return true; }
    }
    nav.goal = best; nav.finish(); nav.state = 'idle';
    this.route = nav.path; this.ri = 0;
    return this.route.length > 1;
  }
  // hold the keys that follow the route; returns false when there is none left
  follow(run) {
    const p = this.player, R = this.route, o = this.astray;
    this.stop();
    // (stuck on a wall, under something with no way round it: let go, as anyone would)
    if (this.cells.rock && p.climber.on && !this.scale) return true;
    if (o) { this.face(p.x + o.x, p.z + o.z); this.keys.KeyW = true; if ((o.t -= DT) < 0) this.astray = null; return true; }
    if (!R || this.ri >= R.length - 1) return false;
    // up a face of the gym (any number of steps, at any angle): straight at it and up, until they stand again;
    // wherever that is, the rest of the way is found from there
    const top = R[this.ri + 1], foot = R[this.ri];
    if (this.cells.rock && this.scale) {
      const s = this.scale;
      if (!p.climber.on && p.grounded && p.y > s.y + .5) { this.scale = null; return false; }
      s.t += DT; s.idle = p.climber.on && p.y > s.best + .05 ? 0 : s.idle + DT; s.best = Math.max(s.best, p.y);
      if (s.idle > 5) { this.scale = null; return false; }
      // (run past the foot of it: back there first)
      if (p.grounded && s.t < 2 && Math.hypot(s.x - p.x, s.z - p.z) > .6) { this.face(s.x, s.z); this.keys.KeyW = Math.cos(p.body.aim.yaw.goal - p.yaw) > .8; return true; }
      if (!p.climber.on) this.face(p.x + s.dx, p.z + s.dz);
      this.keys.KeyW = p.climber.on || Math.cos(p.body.aim.yaw.goal - p.yaw) > .8; this.keys.ShiftLeft = run;
      this.up = this.keys.KeyW && (p.climber.on || p.climber.push > .03 || !p.grounded);   // (up against it, or it would be a jump)
      return true;
    }
    // (a slope that turns out too steep for shoes: hands on it, too)
    if (this.at !== this.ri || this.on !== R) { this.at = this.ri; this.on = R; this.since = this.t; }
    if (this.cells.rock && !top.climb && this.t - this.since > .4 && R.slice(this.ri, this.ri + 4).some((q) => q.y > p.y + .4) && this.inGym()) { this.scale = { dx: (top.x - foot.x) * 3, dz: (top.z - foot.z) * 3, y: p.y, best: p.y, idle: 0, t: 0 }; return true; }
    if (this.cells.rock && top.climb && Math.hypot(foot.x - p.x, foot.z - p.z) < .45) {
      let e = this.ri + 1;
      while (e + 1 < R.length && R[e + 1].climb) e++;
      const dx = top.x - foot.x, dz = top.z - foot.z, rise = Math.max(...R.slice(this.ri, e + 1).map((q) => q.y)) - foot.y;
      if (rise > .5) { this.scale = { dx: dx * 3, dz: dz * 3, x: foot.x, z: foot.z, y: p.y, best: p.y, idle: 0, t: 0 }; return true; }
    }
    if (top.climb && !p.climber.on && p.grounded && Math.abs(p.y - top.y) < .3) { this.ri++; this.stuck = 0; return true; }
    if (top.climb && (p.climber.on || Math.hypot(foot.x - p.x, foot.z - p.z) < .3)) {
      const dx = top.x - foot.x, dz = top.z - foot.z;
      this.face(p.x + dx, p.z + dz);
      const off = p.body.aim.yaw.goal - p.yaw;
      this.keys.KeyW = p.climber.on || Math.cos(off) > .8; this.keys.ShiftLeft = run;
      this.up = this.keys.KeyW;
      this.stuck = p.speed < .05 ? this.stuck + DT : 0;
      if (this.stuck > 3) { this.stuck = 0; return false; }
      return true;
    }
    if (p.grounded && Math.abs(p.y - foot.y) > 1.2) return false;   // (fell off the way)
    // A runner can pass a waypoint without landing on it. Track
    // progress along the nearest visible part of the route.
    let near = Math.hypot(R[this.ri].x-p.x, R[this.ri].z-p.z);
    const last = Math.min(R.length, this.ri+10);
    for (let k = this.ri+1; k < last; k++) {
      const d = Math.hypot(R[k].x-p.x, R[k].z-p.z);
      if (d < near && this.nav.walkLine(p.x,p.y,p.z,R[k].x,R[k].z)) { near = d; this.ri = k; }
    }
    if (this.ri >= R.length-1) return false;
    let j = top.climb && !this.cells.rock ? this.ri : this.ri + 1;
    if (!top.climb) for (const k of [10, 6, 4, 3, 2]) { const q = this.ri + k; if (q < R.length && this.nav.walkLine(p.x, p.y, p.z, R[q].x, R[q].z)) { j = q; break; } }
    if (Math.hypot(R[j].x - p.x, R[j].z - p.z) < 0.35) { this.ri = j; return true; }
    const dx = R[j].x-p.x, dz = R[j].z-p.z, d = Math.hypot(dx,dz);
    // Aim into the turn to compensate for sideways drift.
    const side = (p.vx*dz-p.vz*dx)/d;
    const correction = Math.max(-.8,Math.min(.8, side*.16/d));
    this.face(R[j].x-correction*dz, R[j].z+correction*dx);
    // Step sideways or back while swinging the camera around.
    const delta = p.body.aim.yaw.goal - p.yaw;
    this.keys.KeyW = Math.cos(delta) > .38;
    this.keys.KeyS = Math.cos(delta) < -.38;
    this.keys.KeyA = Math.sin(delta) > .38;
    this.keys.KeyD = Math.sin(delta) < -.38;
    this.keys.ShiftLeft = run;
    if (run && d < 1.2 && p.speed > 2.5 && p.vx * dx + p.vz * dz < .35 * d * p.speed) this.keys = {};   // (too fast for a corner this tight)
    this.stuck = p.speed < 0.5 ? this.stuck + DT : 0;
    if (this.stuck > 0.6) { this.stuck = 0; this.ri = Math.min(R.length - 1, this.ri + 1); }
    return true;
  }
  travel(seconds, run, fleeing) {
    const m = this.monster;
    for (let t = 0; t < seconds; t += DT) {
      this.replan -= DT;
      if (!this.route || (fleeing && this.replan <= 0 && !this.scale)) {
        this.replan = 1;
        this.plan(fleeing);
      }
      if (!this.follow(run)) this.route = null;
      const ev = this.step();
      if (fleeing && (m.state !== 'chase')) return ev;
    }
    return [];
  }
}

const fails = [];
const fail = (msg) => { fails.push(msg); if (fails.length <= 30) console.log('  FAIL ' + msg); };

function encounter(level, seed, policy, k = 0) {
  seedRandom(seed * 7919 + level * 131 + policy.length);
  const sim = new Sim(level, seed), m = sim.monster, p = sim.player;
  const dive = policy === 'dive', comeUp = dive && k % 2 === 1;   // divers: half of them stay down, half come back up
  const tag = `L${level} seed ${seed} ${policy}${dive ? (comeUp ? ' (comes up)' : ' (stays down)') : ''}`;
  sim.tag = tag;
  sim.travel(8 + Math.random() * 20, false, false);        // wander off somewhere first
  sim.stop();
  for (let t = 0; t < 1.5; t += DT) sim.step();             // come to a stop before it turns up
  const res = { policy, arrived: false, seenAt: null, outcome: 'none', chase: 0, minDist: 1e9, over: 0 };
  // ---- it turns up
  m.cool = 0;
  for (let t = 0; t < 40 && m.state !== 'stalk'; t += DT) sim.step();
  if (m.state !== 'stalk') return res;                      // nowhere to appear near here: no encounter
  res.arrived = true;
  const d0 = sim.dist(), ang = Math.acos(Math.max(-1, Math.min(1, ((m.x - p.x) * -Math.sin(p.yaw) + (m.z - p.z) * -Math.cos(p.yaw)) / d0)));
  res.arriveDist = d0; res.ang = ang; res.off = m.offWay(p, m.x, m.z);
  const x0 = m.x, z0 = m.z;
  if (d0 < TUNE.lurk[0] - 2.5) fail(`${tag}: arrived only ${d0.toFixed(1)} m away`);
  if (m.visible(sim.cam, 60)) fail(`${tag}: arrived in plain view`);
  // (in the gym it may be further up or down than you, but never in the rooms of another floor)
  if (sim.cells.rock) { const r = sim.cells.rock, L = r.floorAt(m.by), b = r.box(Math.floor(m.x / 24), Math.floor(m.z / 24), L); if (b && m.by > b[0] * 3 && m.by < b[1] * 3 && L !== r.floorAt(p.y + .9)) fail(`${tag}: arrived in a room of floor ${L}`); }
  if (ang > TUNE.front + 0.25) fail(`${tag}: arrived behind the player (${(ang * 180 / Math.PI).toFixed(0)} deg off their view)`);
  if (res.off > TUNE.cone + 0.3) fail(`${tag}: arrived off the player's way (${(res.off * 180 / Math.PI).toFixed(0)} deg)`);
  // ---- before it has been looked at
  const look = policy !== 'ignore';
  let seen = false, spotAt = null;
  for (let t = 0; t < 90 && !seen; t += DT) {
    if (m.state === 'none') break;                          // it gave up waiting
    const away = policy === 'walk' && spotAt !== null;      // this one turns its back the moment it has seen it
    const q = look && m.active && !away ? sim.line() : null;
    if (away) { sim.stop(); sim.face(2 * p.x - m.x, 2 * p.z - m.z); }
    else if (q) { sim.stop(); sim.look(q); }     // turn round when there is something to see
    else if (look && !sim.follow(false)) sim.plan();        // otherwise wander on
    for (const e of sim.step()) if (e.type === 'seen') seen = true;
    if (m.state === 'spot' && spotAt === null) { spotAt = sim.t; res.headFirst = m.headFirst; }
    if (seen) {
      const wait = spotAt === null ? 0 : sim.t - spotAt, want = TUNE.spot[res.headFirst ? 1 : 0];
      if (Math.abs(wait - want) > 2.5 * DT) fail(`${tag}: came ${wait.toFixed(2)} s after it was seen (should be ${want} s)`);
      res.bodyAtChase = m.bodyVisible(sim.cam, sim.range);
    }
    if (m.state === 'stalk' && sim.dist() < TUNE.seeMin - 1.5) fail(`${tag}: lurking ${sim.dist().toFixed(1)} m away, unseen`);
    if (m.state === 'stalk' && Math.hypot(m.x - x0, m.z - z0) > 1) fail(`${tag}: left its place to come closer, unseen`);
  }
  sim.stop();
  if (!seen) { res.outcome = m.state === 'none' ? 'left' : 'waiting'; if (policy === 'ignore' && m.chasing) fail(`${tag}: chased a player who never looked`); return res; }
  if (policy === 'ignore') fail(`${tag}: was "seen" by a player who never turned round`);
  res.seenAt = sim.dist(); sim.route = null;    // abandon the exploration route
  { const bs = 48 * CELL, zd = sim.world.zoneAt(Math.floor(p.x / bs), Math.floor(p.z / bs)); res.where = `${zd.arch}${p.y > zd.base + 2 ? ' upstairs' : ''} (${p.x.toFixed(0)}, ${p.z.toFixed(0)})`; }
  if (res.seenAt < 6) fail(`${tag}: first seen at ${res.seenAt.toFixed(1)} m`);
  // ---- the chase
  let t = 0, calm = 0, px = m.x, pz = m.z, late = 0;
  // a diver runs for the nearest water deep enough to go right under, lets go of Space there and
  // swims on under the surface for a few seconds; then it waits. One that comes back up does so
  // a few seconds later, once the thing is over it
  const dv = dive ? { phase: sim.toWater() ? 'run' : 'stand', underT: 0, upAt: 4 + Math.random() * 3, upT: null, above: 0, campMin: 1e9, lost: false } : null;
  for (; t < 150 && m.state === 'chase'; t += DT) {
    if (dive) {
      if (t < 0.45 || dv.phase === 'stand') { sim.stop(); sim.face(m.x, m.z); }
      else if (dv.phase === 'run') {
        // in water deep enough to go right under: duck straight away, and swim on under the surface
        let deep = p.swimming;
        for (let b = -2; b <= 2 && deep; b++) for (let a = -2; a <= 2; a++) { const c = sim.cells.cell(Math.floor(p.x / CELL) + a, Math.floor(p.z / CELL) + b); if (!(c.wat[sim.cells.ci] - c.F[sim.cells.ci] > 2.4)) { deep = false; break; } }
        if (!sim.follow(true) || deep) { dv.phase = 'under'; sim.diving = true; }
      }
      else {
        // still until it is well under (swimming on at the surface would haul it out at the far edge)
        sim.stop(); sim.keys.KeyW = sim.sub() > 0.5 && dv.underT < 3;
        if (comeUp && dv.upT === null && dv.underT > dv.upAt && (dv.above > 1 || dv.underT > dv.upAt + 8)) {
          sim.diving = false;
          dv.upT = sim.catchWindowStart(t);
        }
      }
      sim.step();
      if (p.under) dv.underT += DT;
      if (dv.phase === 'under' && sim.sub() > TUNE.safe + 0.05) dv.safe = true;   // its head out of reach, having gone under on purpose (caught on the way under, or a plunge through a channel on the way to the water, does not count)
      if (m.camping) { const d = sim.dist(); dv.above = d < 1.2 ? dv.above + DT : 0; dv.campMin = Math.min(dv.campMin, d); }
      if (!dv.lost && m.state === 'chase' && p.under && dv.underT > 2 && !m.camping) { dv.lost = true; fail(`${tag}: not camping over a diver ${dv.underT.toFixed(1)} s under`); }
      if (m.state === 'none' && p.under) fail(`${tag}: gave up over a diver`);
      if (m.state === 'catch' && sim.sub() >= TUNE.safe) fail(`${tag}: caught a diver ${sim.sub().toFixed(2)} m under water`);
      if (!comeUp && p.held >= 40) break;
    }
    else if (policy === 'freeze' || t < 0.45) { sim.stop(); sim.face(m.x, m.z); sim.step(); }   // nobody turns round instantly
    else sim.travel(DT, policy !== 'walk', true);
    const d = sim.dist(), v = Math.hypot(m.x - px, m.z - pz) / DT;   // how fast it really moved
    px = m.x; pz = m.z;
    if (d < res.minDist) res.minDist = d;
    // in reach, at your height, in plain view and your head out of the water: it must have you (a frame or two of slack)
    const c = sim.cam.position, reach = m.state === 'chase' && sim.sub() < TUNE.safe - 0.05 && d < TUNE.catchDist - 0.15 && Math.abs(m.by - (p.y + 1.3)) < TUNE.catchHigh - 0.05 && m.clear(c.x, c.y, c.z, m.x, m.by, m.z);
    late = reach ? late + 1 : 0;
    if (late === 3) fail(`${tag}: ${d.toFixed(2)} m away and at hand, but did not catch`);
    calm = m.boost > 0 || m.closing ? 0 : calm + DT;   // the lunge, and the approach from far off, are allowed to be fast
    if (calm > 0.1 && v > res.over) res.over = v;
    if (m.boost > 0 && !m.closing && d < TUNE.boostStop - 0.3 && v > TUNE.chaseSpeed + 0.2) fail(`${tag}: still lunging ${d.toFixed(1)} m away`);
  }
  res.chase = t;
  res.outcome = m.state === 'catch' ? 'caught' : m.state === 'chase' ? 'still' : 'escaped';
  if (dive && dv.safe) {
    res.under = true; res.comeUp = comeUp; res.campMin = dv.campMin;
    if (dv.campMin > 2) fail(`${tag}: never came over the diver (closest ${dv.campMin.toFixed(1)} m)`);
    if (!comeUp && (p.held < 40 || !m.camping || res.outcome !== 'still')) fail(`${tag}: diver or pursuit lost before 40 s underwater`);
    if (comeUp && dv.upT !== null && dv.above > 1) {
      res.upUnder = true;
      if (res.outcome !== 'caught') fail(`${tag}: came up under it and was not caught (${res.outcome})`);
      else if (t - dv.upT > 3) fail(`${tag}: came up under it and was only caught ${(t - dv.upT).toFixed(1)} s later`);
    }
  }
  if (res.over > TUNE.chaseSpeed + 0.05) fail(`${tag}: ran at ${res.over.toFixed(2)} m/s after the lunge was over`);
  if (res.over >= 5.0 * TUNE.playerBoost) fail(`${tag}: it is not slower than a running player`);
  if (VERBOSE) console.log(`  ${tag}: arrived ${d0.toFixed(0)} m, ${(res.off * 180 / Math.PI).toFixed(0)} deg off the way, seen at ${res.seenAt.toFixed(1)} m in ${res.where}, ${res.outcome} after ${t.toFixed(1)} s at (${p.x.toFixed(0)}, ${p.z.toFixed(0)}${p.y > 2 ? ', upstairs' : ''}), closest ${res.minDist.toFixed(1)} m`
    + (dive ? (dv.underT > 0 ? `, ${dv.underT.toFixed(1)} s under, it came within ${dv.campMin.toFixed(1)} m of the diver` : `, never got under (${dv.phase})`) + (dv.underT > 0 && !dv.safe ? ' (caught going under)' : '') : ''));
  return res;
}

const t0 = performance.now();
const realRandom = Math.random;
for (const level of LVS) {
  for (const policy of ONLY || (level === 1 ? ['ignore', 'freeze', 'walk', 'flee', 'dive'] : ['ignore', 'freeze', 'walk', 'flee'])) {
    const R = [], n = policy === 'dive' ? 3 * N : N;   // (not every diver gets to water in time: give them more goes)
    for (let k = 0; k < n; k++) R.push(encounter(level, 1000 + k * 37, policy, k));
    const met = R.filter((r) => r.arrived), saw = met.filter((r) => r.seenAt !== null);
    const count = (o) => saw.filter((r) => r.outcome === o).length;
    const avg = (a, f) => (a.length ? (a.reduce((s, r) => s + f(r), 0) / a.length).toFixed(1) : '-');
    console.log(`L${level} ${policy.padEnd(6)}: ${met.length}/${n} arrived (${avg(met, (r) => r.arriveDist)} m, ${avg(met, (r) => (r.off * 180) / Math.PI)} deg off the way), ${saw.length} seen at ${avg(saw, (r) => r.seenAt)} m`
      + (saw.length ? ` -> caught ${count('caught')}, escaped ${count('escaped')}${count('still') ? ', unresolved ' + count('still') : ''}; chase ${avg(saw, (r) => r.chase)} s, closest ${avg(saw, (r) => r.minDist)} m` : ''));
    if (policy === 'dive') {
      const went = saw.filter((r) => r.under), stay = went.filter((r) => !r.comeUp), up = went.filter((r) => r.upUnder);
      console.log(`         ${went.length} got under: it camped over every one (within ${avg(went, (r) => r.campMin)} m); stayed down ${stay.length}; came up under it ${up.length}, caught ${up.filter((r) => r.outcome === 'caught').length}`);
    }
    if (policy !== 'walk') {   // seen by a leg only, does it show itself before it comes?
      const legs = saw.filter((r) => !r.headFirst);
      if (legs.length) console.log(`         seen by a leg first ${legs.length}x: body on screen as it came ${legs.filter((r) => r.bodyAtChase).length}x`);
    }
    if (policy === 'freeze' || policy === 'walk') for (const r of saw) if (r.outcome !== 'caught') fail(`L${level} ${policy}: got away without running (${r.outcome})`);
    if (policy === 'flee' && saw.length >= 4 && count('escaped') < saw.length * 0.7) fail(`L${level} flee: only ${count('escaped')}/${saw.length} runners got away`);
    if (policy === 'flee' && met.length < n * 0.5) fail(`L${level}: it only found a place to arrive ${met.length}/${N} times`);
  }
}
// The same three things, made sure of: a diver already in deep water when the chase starts (the
// thing put 14 m off and set going), who ducks at once. Half stay down, half come up under it.
function plunge(seed, comeUp) {
  seedRandom(seed);
  const sim = new Sim(1, seed), m = sim.monster, p = sim.player;
  const tag = `L1 seed ${seed} chased in the water (${comeUp ? 'comes up' : 'stays down'})`;
  if (!sim.toWater()) return null;
  for (let t = 0; t < 60 && sim.follow(false); t += DT) sim.step();
  sim.keys.KeyW = false; sim.keys.ShiftLeft = false;
  for (let t = 0; t < 1; t += DT) sim.step();
  if (!p.swimming) return null;
  let ok = false;
  for (let a = 0; a < 8 && !ok; a++) { p.yaw = (a / 8) * Math.PI * 2; sim.step(); ok = m.summon({ player: p, camera: sim.cam }, 14); }
  if (!ok) return null;
  m.startChase(false);
  sim.diving = true;
  const r = { comeUp, outcome: 'still', safe: false, camped: false, campMin: 1e9, upT: null };
  let underT = 0, above = 0;
  for (let t = 0; t < 40; t += DT) {
    if (comeUp && r.upT === null && underT > 5 && (above > 1 || underT > 13)) {
      sim.diving = false;
      r.upT = sim.catchWindowStart(t);
      r.upAbove = above > 1;
    }
    sim.step();
    if (p.under) underT += DT;
    const sub = sim.sub();
    if (sub > TUNE.safe + 0.05) r.safe = true;
    if (m.camping) { r.camped = true; const d = sim.dist(); above = d < 1.2 ? above + DT : 0; r.campMin = Math.min(r.campMin, d); }
    if (m.state === 'chase' && r.safe && sub > TUNE.safe && !m.camping) { fail(`${tag}: not camping over a diver ${underT.toFixed(1)} s under`); break; }
    if (m.state === 'catch') { if (sub >= TUNE.safe) fail(`${tag}: caught a diver ${sub.toFixed(2)} m under water`); r.outcome = 'caught'; r.caughtAfter = r.upT === null ? null : t - r.upT; break; }
    if (r.upAbove && !p.under) { fail(`${tag}: surfaced directly under it without being caught`); break; }
    if (m.state !== 'chase') { if (r.safe) fail(`${tag}: gave up over a diver`); r.outcome = 'gone'; break; }
  }
  if (!r.safe) return r;   // caught going under: nothing to say about camping
  if (r.campMin > 2) fail(`${tag}: never came over the diver (closest ${r.campMin.toFixed(1)} m)`);
  if (!comeUp && (p.held < 38 || !m.camping || r.outcome !== 'still')) fail(`${tag}: diver or pursuit lost during the long dive`);
  if (comeUp && r.upAbove && (r.outcome !== 'caught' || r.caughtAfter > 3)) fail(`${tag}: came up under it and was not caught (${r.outcome})`);
  if (VERBOSE) console.log(`  ${tag}: ${r.outcome}, it came within ${r.campMin.toFixed(1)} m of the diver`);
  return r;
}
if (!ONLY && LVS.includes(1)) {
  const R = [];
  for (let k = 0; k < Math.max(4, N); k++) { const r = plunge(3000 + k * 41, k % 2 === 1); if (r) R.push(r); }
  const under = R.filter((r) => r.safe), stay = under.filter((r) => !r.comeUp), up = under.filter((r) => r.comeUp && r.upAbove);
  console.log(`L1 plunge: chased in deep water ${R.length}x, got under ${under.length}x, it camped over ${under.filter((r) => r.camped).length}; stayed down ${stay.length}; came up under it ${up.length}, caught ${up.filter((r) => r.outcome === 'caught').length}`);
  if (!stay.length || !up.length) fail(`L1 plunge: not enough divers got under (${stay.length} stayed down, ${up.length} came up under it)`);
}
// Level 1's way out is a pool with the light at the bottom. Diving into it with the thing already
// after you must still get you out: it camps over you, cannot reach you, and you sink to the light.
if (!ONLY && LVS.includes(1)) {
  let tried = 0, out = 0;
  for (let k = 0; k < Math.max(2, N >> 1); k++) {
    const seed = 2000 + k * 53;
    seedRandom(seed);
    const sim = new Sim(1, seed), m = sim.monster, p = sim.player, w = sim.world;
    let e = null, bd = 1e9;
    for (let rz = -2; rz <= 2; rz++) for (let rx = -2; rx <= 2; rx++) { const x = w.exitInfo(rx, rz); if (x && Math.hypot(x.x - p.x, x.z - p.z) < bd) { bd = Math.hypot(x.x - p.x, x.z - p.z); e = x; } }
    p.spawn({ x: e.x + 0.1, z: e.z + 0.1, y: e.y - SWIM, yaw: 0, falling: false });
    for (let t = 0; t < 1; t += DT) sim.step();
    let ok = false;
    for (let a = 0; a < 8 && !ok; a++) { p.yaw = (a / 8) * Math.PI * 2; sim.step(); ok = m.summon({ player: p, camera: sim.cam }, 9); }
    if (!ok) continue;
    tried++;
    m.startChase(false);
    sim.diving = true;
    const tag = `L1 seed ${seed} exit`;
    let res = null, camped = false;
    for (let t = 0; t < 25 && !res; t += DT) {
      sim.step();
      if (m.camping) camped = true;
      if (m.state === 'catch') res = 'caught';
      else if (w.exitProgress(e, p.x, p.y, p.z).done) res = 'out';
    }
    if (res !== 'out') fail(`${tag}: dived for the light with it after them and did not get out (${res || 'still going'})`);
    else { out++; if (!camped) fail(`${tag}: did not camp over a diver in the exit pool`); }
  }
  console.log(`L1 exit  : dived into the way out with it after them ${tried}x, got out ${out}x`);
}
// Balls (level 5) hide you but do not keep it off. It is after somebody who drops into a deep pit of them: as long as they
// lie still under them it must not have them, and it must go away; if they come up while it stands over them, it does.
function bury(seed, comeUp) {
  seedRandom(seed);
  const sim = new Sim(5, seed), m = sim.monster, p = sim.player, w = sim.world, [bi, bj] = w.startBlock;
  // the nearest place with two metres and more of them for some way round
  let spot = null, near = 1e9;
  for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) {
    const d = w.getData(w.zoneAt(bi + a, bj + b));
    for (let z = 4; z < d.D - 4; z += 3) for (let x = 4; x < d.W - 4; x += 3) {
      const i = x + z * d.W, r = Math.hypot((d.gx0 + x) * CELL - p.x, (d.gz0 + z) * CELL - p.z);
      if (r < near && [0, -2, 2, -2 * d.W, 2 * d.W].every((o) => d.bal[i + o] - d.F[i + o] > 2) && d.C[i] - d.bal[i] > 3.5) { near = r; spot = { x: (d.gx0 + x + 0.5) * CELL, z: (d.gz0 + z + 0.5) * CELL, level: d.bal[i] }; }
    }
  }
  if (!spot) return null;
  p.spawn({ x: spot.x, z: spot.z, y: spot.level + 1.4, yaw: 0, falling: true });
  sim.cells.follow(p.y);
  let ok = false;
  for (let a = 0; a < 8 && !ok; a++) { p.yaw = (a / 8) * Math.PI * 2; ok = m.summon({ player: p, camera: sim.cam }, 13); }
  if (!ok) return null;
  m.startChase(false);
  const tag = `L5 seed ${seed} in the balls (${comeUp ? 'comes up' : 'lies still'})`, r = { comeUp, over: 1e9, outcome: 'still', t: 0 };
  let above = 0;
  for (; r.t < 60; r.t += DT) {
    sim.up = comeUp && above > 0.6;
    sim.step();
    const d = sim.dist();
    r.over = Math.min(r.over, d);
    if (d < 1.4 && m.state === 'chase') above += DT;
    if (r.t > 2 && !sim.up && !p.pit.under) { fail(`${tag}: did not stay under them`); break; }
    if (m.state === 'catch') { r.outcome = 'caught'; break; }
    if (m.state === 'none') { r.outcome = 'gone'; break; }
  }
  if (!comeUp && r.outcome !== 'gone') fail(`${tag}: ${r.outcome === 'caught' ? 'caught lying still' : 'it never went away'}`);
  if (comeUp && above > 0.6 && r.outcome !== 'caught') fail(`${tag}: came up under it and was not caught (${r.outcome})`);
  return r;
}
// ... and somebody going down a slide is out of its reach until it lets them go
function rideAway(seed) {
  seedRandom(seed);
  const sim = new Sim(5, seed), m = sim.monster, p = sim.player, w = sim.world, [bi, bj] = w.startBlock;
  let s = null, near = 1e9;
  for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) for (const q of w.getData(w.zoneAt(bi + a, bj + b)).slides) { const r = Math.hypot(q.pts[0] - p.x, q.pts[2] - p.z); if (r < near && !q.glow) { near = r; s = q; } }
  if (!s) return null;
  const P = s.pts, l = Math.hypot(P[3] - P[0], P[5] - P[2]), dx = (P[3] - P[0]) / l, dz = (P[5] - P[2]) / l;
  p.spawn({ x: P[0] - dx * 0.7, z: P[2] - dz * 0.7, y: P[1] - 0.1, yaw: Math.atan2(-dx, -dz), falling: false });
  if (!m.summon({ player: p, camera: sim.cam }, 6, true) && !m.summon({ player: p, camera: sim.cam }, 6)) return null;
  m.startChase(false);
  let rode = 0;
  for (let t = 0; t < 12; t += DT) {
    sim.keys.KeyW = !rode;
    const on = !!p.slide.on;
    sim.step();
    if (on) rode += DT;
    if (on && p.slide.on && m.state === 'catch') { fail(`L5 seed ${seed}: caught going down a slide`); break; }
    if (rode && !p.slide.on) break;
  }
  return { rode };
}
if (!ONLY && LVS.includes(5)) {
  const R = [], S = [];
  for (let k = 0; k < 4; k++) { const r = bury(5000 + k * 31, k % 2 === 1); if (r) R.push(r); const s = rideAway(6000 + k * 23); if (s) S.push(s); }
  const lie = R.filter((r) => !r.comeUp), up = R.filter((r) => r.comeUp), avg = (a) => (a.reduce((s, r) => s + r.t, 0) / a.length).toFixed(1);
  console.log(`L5 balls : lay still under them ${lie.length}x, it came within ${Math.min(...lie.map((r) => r.over)).toFixed(1)} m and went after ${avg(lie)} s; came up under it ${up.length}x, caught ${up.filter((r) => r.outcome === 'caught').length}; ${S.filter((s) => s.rode).length}/${S.length} got away from it down a slide`);
  if (!lie.length || !up.length) fail('L5 balls: nobody got under them');
  if (!S.some((s) => s.rode)) fail('L5 slides: nobody went down one');
}
// Belts (level 6): somebody running the wrong way along a moving walkway with it behind them loses no more ground than on a floor; and it takes
// nobody who lies in the wall a baggage belt goes through
function uphill(seed) {
  seedRandom(seed);
  const sim = new Sim(6, seed), m = sim.monster, p = sim.player, w = sim.world, [bi, bj] = w.startBlock;
  for (let n = 0; n < 169; n++) for (const b of w.getData(w.zoneAt(bi + n % 13 - 6, bj + (n / 13 | 0) - 6)).belts) {
    if (!b.walk || !b.v) continue;
    const P = b.pts, k = P.length - 12, dx = (P[0] - P[k]) / Math.hypot(P[0] - P[k], P[2] - P[k + 2]), dz = (P[2] - P[k + 2]) / Math.hypot(P[0] - P[k], P[2] - P[k + 2]);
    p.spawn({ x: P[k], y: P[k + 1], z: P[k + 2], yaw: Math.atan2(-dx, -dz), falling: false });
    if (!m.summon({ player: p, camera: sim.cam }, 11, true)) continue;
    m.startChase(false);
    let d0 = 0, t = 0;
    for (; t < 3.4; t += DT) { sim.keys.KeyW = sim.keys.ShiftLeft = true; sim.step(); if (!p.ride.under || m.state !== 'chase') break; if (t > 1.6 && !d0) d0 = sim.dist(); }
    if (!d0 || t < 2.4) continue;
    if (sim.dist() < d0 - .1) fail(`L6 seed ${seed}: it gained ${(d0 - sim.dist()).toFixed(2)} m on somebody running against a walkway`);
    return sim.dist() - d0;
  }
  return null;
}
if (!ONLY && LVS.includes(6)) {
  const R = []; for (let k = 0; k < 4; k++) { const r = uphill(7000 + k * 17); if (r !== null) R.push(r); }
  console.log(`L6 belts : ${R.length} ran against a walkway with it behind them, and gained ${R.map((r) => r.toFixed(1)).join(', ')} m`);
  if (!R.length) fail('L6 belts: nobody ran on one');
}
// Climbing with it after you (level 3): at the foot of a real wall with it some 10 m off and
// already coming. Going straight up must nearly always work (it is slower than you there too);
// hanging where you are must not.
function wallChase(seed, hang) {
  seedRandom(seed);
  const sim = new Sim(3, seed), m = sim.monster, p = sim.player, nav = sim.nav;
  nav.recentre(p.x, p.z);
  for (let k = 0; k < 40; k++) {
    if (!sim.plan()) continue;
    // (a face of the gym is climbed in many steps: from the last place to stand under it to the first over it)
    const R = sim.route, i = R.findIndex((q, n) => { let e = n; while (e < R.length && R[e].climb) e++; return q.climb && n && !R[n - 1].climb && e < R.length && R[e - 1].y - R[n - 1].y > (hang ? 3 : 2); });
    if (i < 0) continue;
    let e = i; while (R[e + 1].climb) e++;
    const foot = R[i - 1], top = { ...R[i], y: R[e].y };
    p.spawn({ ...foot, yaw: Math.atan2(foot.x - top.x, foot.z - top.z), falling: false });
    sim.ri = i - 1; sim.halt(); sim.route = R; sim.cells.follow(foot.y);
    for (let t = 0; t < .5; t += DT) sim.step();
    if (Math.abs(p.y - foot.y) > .3 || Math.hypot(p.x - foot.x, p.z - foot.z) > .4) continue;   // (nothing to stand on to speak of)
    if (!m.summon({ player: p, camera: sim.cam }, 11, true)) { m.reset(3); continue; }
    const far = Math.hypot(m.x - p.x, m.z - p.z);
    if (far < 7) { m.reset(3); continue; }
    m.startChase(false);
    const tag = `L3 seed ${seed} chased up a wall ${(top.y - foot.y).toFixed(1)} m (${hang ? 'hangs' : 'climbs'})`;
    sim.tag = tag;
    const r = { rise: top.y - foot.y, far, up: false, outcome: 'still', t: 0 };
    let near = 1e9;
    for (; r.t < 40; r.t += DT) {
      if (r.hung) { sim.halt(); sim.up = true; }   // (and there they stay, Space held, whatever comes)
      else if (r.up) { if (!sim.route || !sim.follow(true)) sim.plan(true); }
      else { if (!sim.follow(true) && !sim.scale && !sim.astray) sim.plan(true); if (hang && p.climber.on && !p.climber.mantle && p.y > foot.y + .8) { r.hung = true; sim.halt(); sim.up = true; } }
      sim.step();
      if (!p.climber.on && p.grounded && p.y > Math.min(top.y, foot.y + 6) - .6) r.up = true;
      if (!r.up) near = Math.min(near, sim.dist());
      if (m.state !== 'chase') { r.outcome = m.state === 'catch' ? 'caught' : 'escaped'; break; }
      if (hang && r.hung && !p.climber.on) { fail(`${tag}: came off the wall with Space held`); break; }
      if (r.up && r.t > 14) break;
    }
    if (hang && !r.hung) return null;   // (never got hold of it)
    if (VERBOSE) console.log(`  ${tag}: it was ${far.toFixed(1)} m off; ${r.up ? 'got up' : 'never got up'}, ${r.outcome} after ${r.t.toFixed(1)} s, within ${near.toFixed(1)} m on the wall`);
    return r;
  }
  return null;
}
if (!ONLY && LVS.includes(3)) {
  // (some worlds have no wall near the start that somebody would climb: on to the next)
  const chases = (n, hang) => { const out = []; for (let k = 0; k < 4 * n && out.length < n; k++) { const r = wallChase(4000 + k * 29, hang); if (r) out.push(r); } return out; };
  const up = chases(Math.max(5, 2 * N), false), hung = chases(Math.max(3, N), true);
  const got = up.filter((r) => r.up), away = up.filter((r) => r.up || r.outcome === 'escaped'), lost = hung.filter((r) => r.outcome !== 'caught');
  console.log(`L3 walls : chased up a wall ${up.length}x, got to the top ${got.length}x (or lost it on the way ${away.length - got.length}x), and away from there ${got.filter((r) => r.outcome !== 'caught').length}x; hung on it ${hung.length}x, caught ${hung.length - lost.length}`);
  if (up.length < 4) fail('L3 walls: found no walls to climb');
  if (away.length < up.length * .8) fail(`L3 walls: only ${away.length}/${up.length} climbers got to the top, or lost it on the way`);
  if (hung.length < 2) fail('L3 walls: nobody hung on a wall');
  if (lost.length) fail(`L3 walls: ${lost.length} hung on a wall and were not caught`);
}
Math.random = realRandom;
console.log(fails.length ? `FAILED: ${fails.length} problems` : `OK: every encounter was fair (${((performance.now() - t0) / 1000).toFixed(0)} s)`);
process.exit(fails.length ? 1 : 0);
