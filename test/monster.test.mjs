// Headless check that the thing plays fair. The real Player, Monster and generator are run
// without rendering, and whole encounters are simulated at 60 steps a second with scripted
// players:
//   ignore  stands still, never looks at it          -> must never be chased
//   freeze  looks at it and stands there             -> must be caught (it is a threat)
//   walk    looks, then walks away                   -> must be caught (you have to run)
//   flee    looks, then runs along sensible routes   -> must nearly always get away
// (the three that look wander about until they see something of it, as people exploring do)
// and for every encounter: it arrives out of sight (legs included) and far off, makes a noise if
// it arrives behind you, is never first seen at arm's length, after its opening lunge never
// outruns you, and when it gives up it is gone while nothing of it is on screen.
//
//   node --import ./test/lib/three-loader.mjs test/monster.test.mjs [encounters per level and policy] [levels]
import * as THREE from 'three';
import { World, LEVELS } from '../src/worldgen.js';
import { LOOK } from '../src/materials.js';
import { Player } from '../src/player.js';
import { Monster, TUNE } from '../src/monster.js';
import { Nav } from '../src/nav.js';
import { Cells } from './lib/cells.mjs';

const DT = 1 / 60;
const N = +(process.argv[2] ?? 6);
const LVS = process.argv[3] !== undefined ? process.argv[3].split(',').map(Number) : LEVELS.map((_, k) => k);
const VERBOSE = !!process.env.VERBOSE;

function seedRandom(seed) {
  let a = seed >>> 0;
  Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

class Sim {
  constructor(level, seed) {
    this.level = level;
    this.world = new World(level, seed);
    this.cells = new Cells(this.world);
    this.player = new Player(this.cells);
    this.keys = {};
    this.cam = new THREE.PerspectiveCamera(72, 16 / 9, 0.06, 260);
    this.cam.rotation.order = 'YXZ';
    this.monster = new Monster(new THREE.Scene(), this.cells, { uFogCol: { value: new THREE.Vector3() }, uFogDen: { value: LOOK[level].fogDen } });
    this.nav = new Nav(this.cells);           // the scripted player's own sense of direction
    this.player.spawn(this.world.findStart());
    this.t = 0; this.route = null; this.ri = 0; this.stuck = 0; this.replan = 0; this.tag = '';
    this.range = Math.min(45, 1.1 / LOOK[level].fogDen);
    for (let k = 0; k < 240; k++) this.step();   // land, on the level that starts with a fall
  }
  step() {
    const p = this.player, m = this.monster;
    p.boost += ((m.chasing ? TUNE.playerBoost : 1) - p.boost) * Math.min(1, DT * 4);
    p.update(DT, this.keys);
    this.cam.position.set(p.x, p.eyeY(), p.z); this.cam.rotation.set(p.pitch, p.yaw, 0); this.cam.updateMatrixWorld();
    const was = m.state, onScreen = was === 'chase' && m.visible(this.cam, this.range);
    m.update(DT, { player: p, camera: this.cam, quiet: false, noSpawn: false, fogDen: LOOK[this.level].fogDen });
    if (was === 'chase' && m.state === 'none' && onScreen) fail(`${this.tag}: gave up and vanished in plain view`);
    this.t += DT;
    return m.events;
  }
  dist() { return Math.hypot(this.monster.x - this.player.x, this.monster.z - this.player.z); }
  face(x, z) { this.player.yaw = Math.atan2(-(x - this.player.x), -(z - this.player.z)); this.player.pitch = 0; }
  // is there anything of it the player could see right now, if they faced it (the body, or a knee
  // or a foot)? returns that point
  line() {
    const c = this.cam.position, m = this.monster;
    if (m.clear(c.x, c.y, c.z, m.x, m.by, m.z)) return { x: m.x, y: m.by, z: m.z };
    for (const L of m.legs) for (const q of [L.knee, L.tip]) if (Math.hypot(q.x - c.x, q.z - c.z) < 38 && m.clear(c.x, c.y, c.z, q.x, q.y, q.z)) return q;
    return null;
  }
  look(q) { const p = this.player; this.face(q.x, q.z); this.player.pitch = Math.max(-1.2, Math.min(1.2, Math.atan2(q.y - p.eyeY(), Math.hypot(q.x - p.x, q.z - p.z)))); }
  // plan a route to somewhere 25-45 m off, preferring places far from `ax, az` (what is being fled)
  plan(ax, az) {
    const p = this.player, nav = this.nav;
    nav.recentre(p.x, p.z);
    let best = null, bs = -1e9;
    for (let k = 0; k < 14; k++) {
      const a = Math.random() * Math.PI * 2, r = 25 + Math.random() * 20;
      const id = nav.nodeAt(p.x + Math.sin(a) * r, p.y, p.z + Math.cos(a) * r, 4, 3);
      if (id < 0) continue;
      const x = nav.wx(id), z = nav.wz(id), y = nav.stand[id];
      const s = ax === undefined ? Math.random() : Math.hypot(x - ax, z - az) - 0.5 * Math.hypot(x - p.x, z - p.z) + Math.random() * 4;
      if (s > bs) { bs = s; best = [x, y, z]; }
    }
    this.route = null;
    if (!best) return false;
    nav.begin(p.x, p.y, p.z, ...best);
    while (nav.step(5000) === 'busy');
    if (nav.state !== 'done') return false;
    this.route = nav.path; this.ri = 0;
    return true;
  }
  // hold the keys that follow the route; returns false when there is none left
  follow(run) {
    const p = this.player, R = this.route;
    this.keys.KeyW = false; this.keys.ShiftLeft = false;
    if (!R || this.ri >= R.length - 1) return false;
    let j = this.ri + 1;
    for (const k of [10, 6, 4, 3, 2]) { const q = this.ri + k; if (q < R.length && this.nav.walkLine(p.x, p.y, p.z, R[q].x, R[q].z)) { j = q; break; } }
    if (Math.hypot(R[j].x - p.x, R[j].z - p.z) < 0.35) { this.ri = j; return true; }
    this.face(R[j].x, R[j].z);
    this.keys.KeyW = true; this.keys.ShiftLeft = run;
    this.stuck = p.speed < 0.5 ? this.stuck + DT : 0;
    if (this.stuck > 0.6) { this.stuck = 0; this.ri = Math.min(R.length - 1, this.ri + 1); }
    return true;
  }
  travel(seconds, run, fleeing) {
    const m = this.monster;
    for (let t = 0; t < seconds; t += DT) {
      this.replan -= DT;
      if (!this.follow(run) || (fleeing && this.replan <= 0)) { this.replan = 3; this.plan(fleeing ? m.x : undefined, fleeing ? m.z : undefined); }
      const ev = this.step();
      if (fleeing && (m.state !== 'chase')) return ev;
    }
    return [];
  }
}

const fails = [];
const fail = (msg) => { fails.push(msg); if (fails.length <= 30) console.log('  FAIL ' + msg); };

function encounter(level, seed, policy) {
  seedRandom(seed * 7919 + level * 131 + policy.length);
  const sim = new Sim(level, seed), m = sim.monster, p = sim.player;
  const tag = `L${level} seed ${seed} ${policy}`;
  sim.tag = tag;
  sim.travel(8 + Math.random() * 20, false, false);        // wander off somewhere first
  sim.keys.KeyW = false; sim.keys.ShiftLeft = false;
  for (let t = 0; t < 1.5; t += DT) sim.step();             // come to a stop before it turns up
  const res = { policy, arrived: false, seenAt: null, outcome: 'none', chase: 0, minDist: 1e9, over: 0 };
  // ---- it turns up
  m.cool = 0;
  let cue = false;
  for (let t = 0; t < 40 && m.state !== 'stalk'; t += DT) for (const e of sim.step()) if (e.type === 'cue' && e.kind === 'arrive') cue = true;
  if (m.state !== 'stalk') return res;                      // nowhere to appear near here: no encounter
  res.arrived = true;
  const d0 = sim.dist(), ang = Math.acos(Math.max(-1, Math.min(1, ((m.x - p.x) * -Math.sin(p.yaw) + (m.z - p.z) * -Math.cos(p.yaw)) / d0)));
  res.arriveDist = d0; res.behind = ang > Math.PI / 2;
  if (d0 < TUNE.spawnNear - 2.5) fail(`${tag}: arrived only ${d0.toFixed(1)} m away`);
  if (m.visible(sim.cam, 60)) fail(`${tag}: arrived in plain view`);
  if (ang > Math.PI * 0.56 && !cue) fail(`${tag}: arrived behind the player without a sound`);
  // ---- before it has been looked at
  const look = policy !== 'ignore';
  let seen = false;
  for (let t = 0; t < 90 && !seen; t += DT) {
    if (m.state === 'none') break;                          // it gave up waiting
    const q = look && m.active ? sim.line() : null;
    if (q) { sim.keys.KeyW = false; sim.look(q); }          // turn round when there is something to see
    else if (look && !sim.follow(false)) sim.plan();        // otherwise wander on
    for (const e of sim.step()) if (e.type === 'seen') seen = true;
    if (m.state === 'stalk' && sim.dist() < TUNE.seeMin - 1.5) fail(`${tag}: lurking ${sim.dist().toFixed(1)} m away, unseen`);
  }
  sim.keys.KeyW = false; sim.keys.ShiftLeft = false;
  if (!seen) { res.outcome = m.state === 'none' ? 'left' : 'waiting'; if (policy === 'ignore' && m.chasing) fail(`${tag}: chased a player who never looked`); return res; }
  if (policy === 'ignore') fail(`${tag}: was "seen" by a player who never turned round`);
  res.seenAt = sim.dist();
  if (res.seenAt < 6) fail(`${tag}: first seen at ${res.seenAt.toFixed(1)} m`);
  // ---- the chase
  let t = 0, calm = 0, px = m.x, pz = m.z;
  for (; t < 150 && m.state === 'chase'; t += DT) {
    if (policy === 'freeze' || t < 0.45) { sim.keys.KeyW = false; sim.face(m.x, m.z); sim.step(); }   // nobody turns round instantly
    else sim.travel(DT, policy !== 'walk', true);
    const d = sim.dist(), v = Math.hypot(m.x - px, m.z - pz) / DT;   // how fast it really moved
    px = m.x; pz = m.z;
    if (d < res.minDist) res.minDist = d;
    calm = m.boost > 0 || m.closing ? 0 : calm + DT;   // the lunge, and the approach from far off, are allowed to be fast
    if (calm > 0.1 && v > res.over) res.over = v;
    if (m.boost > 0 && !m.closing && d < TUNE.boostStop - 0.3 && v > TUNE.chaseSpeed + 0.2) fail(`${tag}: still lunging ${d.toFixed(1)} m away`);
  }
  res.chase = t;
  res.outcome = m.state === 'catch' ? 'caught' : m.state === 'chase' ? 'still' : 'escaped';
  if (res.over > TUNE.chaseSpeed + 0.05) fail(`${tag}: ran at ${res.over.toFixed(2)} m/s after the lunge was over`);
  if (res.over >= 5.0 * TUNE.playerBoost) fail(`${tag}: it is not slower than a running player`);
  if (VERBOSE) console.log(`  ${tag}: arrived ${d0.toFixed(0)} m ${res.behind ? 'behind' : 'ahead'}, seen at ${res.seenAt.toFixed(1)} m, ${res.outcome} after ${t.toFixed(1)} s, closest ${res.minDist.toFixed(1)} m`);
  return res;
}

const t0 = performance.now();
const realRandom = Math.random;
for (const level of LVS) {
  for (const policy of ['ignore', 'freeze', 'walk', 'flee']) {
    const R = [];
    for (let k = 0; k < N; k++) R.push(encounter(level, 1000 + k * 37, policy));
    const met = R.filter((r) => r.arrived), saw = met.filter((r) => r.seenAt !== null);
    const count = (o) => saw.filter((r) => r.outcome === o).length;
    const avg = (a, f) => (a.length ? (a.reduce((s, r) => s + f(r), 0) / a.length).toFixed(1) : '-');
    console.log(`L${level} ${policy.padEnd(6)}: ${met.length}/${N} arrived (${met.filter((r) => r.behind).length} behind, ${avg(met, (r) => r.arriveDist)} m), ${saw.length} seen at ${avg(saw, (r) => r.seenAt)} m`
      + (saw.length ? ` -> caught ${count('caught')}, escaped ${count('escaped')}${count('still') ? ', unresolved ' + count('still') : ''}; chase ${avg(saw, (r) => r.chase)} s, closest ${avg(saw, (r) => r.minDist)} m` : ''));
    if (policy === 'freeze' || policy === 'walk') for (const r of saw) if (r.outcome !== 'caught') fail(`L${level} ${policy}: got away without running (${r.outcome})`);
    if (policy === 'flee' && saw.length >= 4 && count('escaped') < saw.length * 0.7) fail(`L${level} flee: only ${count('escaped')}/${saw.length} runners got away`);
    if (policy === 'flee' && met.length < N * 0.5) fail(`L${level}: it only found a place to arrive ${met.length}/${N} times`);
  }
}
Math.random = realRandom;
console.log(fails.length ? `FAILED: ${fails.length} problems` : `OK: every encounter was fair (${((performance.now() - t0) / 1000).toFixed(0)} s)`);
process.exit(fails.length ? 1 : 0);
