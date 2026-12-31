// Streams blocks of the world in and out around the player. Generation happens in a module
// worker; if that is unavailable the same code runs on the main thread.
//
// On a level whose rooms are set in rock (rock.js) there are floors of them over one another, and between
// them the gym, in cubes of 24 m that come and go in all three directions. `rock` is the rock itself
// (null elsewhere), `air` the open space of all of it as cells (air.js; elsewhere the very same as `cell`).
//
// The next level is made by a second one of these, off stage (`stage`, ahead.js), while this one goes on; `adopt`
// takes over all that it has.
import { soon } from './clock.js';
import * as THREE from 'three';
import { instanceFactory } from './instances.js';
import { CLOSE, FAR } from './materials.js';
import { ballMaterials } from './balls.js';
import { fallGeometry, fallMaterial } from './falls.js';
import { B, CELL, World } from './worldgen.js';
import { FLOOR, FLOOR_LOW } from './genlib.js';
import { S, SIDE } from './rock.js';
import { ACROSS, PARTS } from './details.js';
import { Air } from './air.js';
import { workers } from './cores.js';
import { Seen } from './seen.js';
import { CraftView } from './crafted-view.js';
import { propsNear } from './opening.js';

// once a buffer is on the GPU, the main-thread copy is never read again (collision and the
// creature use the cell arrays, not the meshes): let it go, so each block is held once, not twice
function release() { this.array = null; }
const attr = (a, n) => new THREE.BufferAttribute(a, n).onUpload(release);

const RADIUS = 5;   // blocks streamed in around yours: the world reaches at least 120 m along an axis
const DEEP = 94;    // ... but on a level of rock this far (m), up and down as well
const OTHERS = 72;  // ... and the rooms of the floors you are not on this far: they show through their doorways
const SOON = 12;    // ... but once you are this near to being on one of them (m), as far as of your own
const SIGHT = 84;   // how far there is anything to be seen there (elsewhere FAR). What is asked for is asked for well before it comes into sight:
                    // where the two are the same, as they once were, the far end of a stadium came and went with every few steps
const KEEP = 14;    // what is this much further away than that is let go of
const PLAIN = 7;    // from how far off a box has no chamfer (m)
const WORKERS = workers(2, 2);
const AHEAD = 2;    // things asked of each worker at a time
let runs = 0;       // how many loadings of a level there have been

export class Chunks {
  constructor(scene, worldMat, waterMat, kin = null) {
    this.scene = scene; this.worldMat = worldMat; this.waterMat = waterMat;
    this.map = new Map();
    this.instances = kin ? kin.instances : instanceFactory(worldMat.uniforms);
    this.ballMat = kin ? kin.ballMat : ballMaterials(worldMat.uniforms);
    this.fallMat = kin ? kin.fallMat : fallMaterial(waterMat.uniforms);
    this.crafts = new CraftView(scene, this.instances.crafted); this.shown = [];   // the crafted props of this level (crafted-view.js), and the blocks that are drawn
    this.radius = RADIUS; this.deep = DEEP; this.others = OTHERS; this.crew = 0;   // (how far things are asked for, and of how many workers: 0, as many as the level is worth)
    this.haze = null;       // the light of the air round the player (haze.js: only of the level they are on)
    this.bare = false; this.warm = []; this.seen = new Seen(); this.drawn = 0;   // (what is not behind a wall, and how many blocks and cubes that is)
    this.near = null;       // where somebody wants to know what is drawn (instances.js)
    this.level = -1; this.seed = 0; this.run = 0;   // (run: which loading of a level this is. An answer to what an earlier one asked is no use)
    this.world = null; this.start = null;
    this.inflight = 0; this.horizon = 0;
    this.ci = 0; this._lc = null; this._lbi = NaN; this._lbj = NaN;
    this.local = null;
    this.rock = null; this.air = this; this.cubes = new Map(); this.floor = 0; this.x = this.y = this.z = 0; this.scan = true; this.want = []; this.gaps = [];
    this.worker = null; this.pool = []; this.busy = [];   // (one, and more of them for levels of rock; and how much each has to do)
  }
  hire() {
    try {
      return this.own(new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }));
    } catch (e) { return null; }
  }
  own(w) {
    w.onmessage = (e) => this.onMsg(e.data);
    w.onerror = () => this.goLocal();
    return w;
  }
  retire() { this.worker?.terminate(); this.worker = null; for (const w of this.pool) w.terminate(); this.pool = []; }
  async goLocal() {
    if (this.local) return;
    this.local = {}; this.worker = null;
    for (const w of this.pool) w?.terminate();
    this.pool = [];
    const [{ buildChunk }, { RockMesher }, { craft }] = await Promise.all([import('./chunkgen.js'), import('./rockmesh.js'), import('./crafted.js')]);
    this.local = { buildChunk, RockMesher, craft, world: null };
    // replay what the worker never answered
    if (this.level >= 0) {
      for (const [k, c] of this.map) if (!c.F) this.map.delete(k);
      for (const [k, c] of this.cubes) if (!c.in) this.cubes.delete(k);
      this.inflight = 0; this.busy = [0]; this.scan = true;
      this.send({ type: 'init', level: this.level, seed: this.seed });
      if (!this.start) this.send({ type: 'start' });
      for (const m of this.crafts.list) if (!m.ready) this.craft(m.key);
    }
  }
  send(m) {
    m.run = this.run;
    if (this.worker) { (m.from ? this.pool[m.from - 1] : this.worker).postMessage(m); return; }
    if (!this.local?.buildChunk) return;
    soon(() => {
      const L = this.local;
      if (m.run !== this.run) return;
      if (m.type === 'init') { L.world = new World(m.level, m.seed); L.mesher = L.world.rock && new L.RockMesher(L.world); }
      else if (m.type === 'start') this.onMsg({ type: 'start', run: m.run, start: L.world.findStart() });
      else if (m.type === 'craft') { try { this.onMsg({ type: 'craft', run: m.run, from: 0, ...L.craft(m.key) }); } catch (e) { this.onMsg({ ...m, type: 'lost', what: m.type, error: e.stack }); } }
      else if (L.world) {
        let c;
        try { c = m.type === 'rock' ? L.mesher.build(m.I, m.J, m.K) : L.buildChunk(L.world.floor(m.L), m.bi, m.bj); } catch (e) { this.onMsg({ ...m, type: 'lost', what: m.type, error: e.stack }); return; }
        delete c.transfer;
        this.onMsg({ type: m.type, run: m.run, from: 0, L: m.L, ...c });
      }
    });
  }
  // have a crafted prop made (crafted.js), by whoever has least to do
  craft(key) { const from = this.idlest; this.busy[from]++; this.send({ type: 'craft', key, from }); }
  // Returns where the level starts, and asks for the first things round it
  setLevel(level, seed) {
    this.begin(level, seed);
    const start = (this.start = this.world.findStart());
    this.update(start.x, start.z, start.y);
    return start;
  }
  begin(level, seed) {
    this.clear();
    if (!this.worker && !this.local) { this.worker = this.hire(); if (!this.worker) this.goLocal(); }
    this.level = level; this.seed = seed; this.run = ++runs; this.start = null;
    const world = (this.world = new World(level, seed));
    this.rock = world.rock;
    this.air = this.airOf();
    this.busy = new Array(this.pool.length + 1).fill(0);
    this.busy.forEach((_, from) => this.send({ type: 'init', level, seed, from }));
    this.staff();
  }
  airOf() { return this.rock ? new Air(this.rock, (bi, bj, L) => this.get(bi, bj, L), (I, J, K) => Chunks.there(this.cubes.get(I + ',' + J + ',' + K))) : this; }
  // A level of rock is a great deal of work and has several workers. Elsewhere one is enough, once you are there
  get hands() { return this.crew || (this.rock ? WORKERS : 1); }
  staff() {
    if (!this.worker) return;
    while (this.pool.length < this.hands - 1) {
      const w = this.hire();
      if (!w) return;
      this.pool.push(w); this.busy.push(0);
      this.send({ type: 'init', level: this.level, seed: this.seed, from: this.pool.length });
    }
    while (this.pool.length >= this.hands && !this.busy.at(-1)) { this.pool.pop().terminate(); this.busy.pop(); }
  }
  get idlest() { let k = 0; for (let i = 1; i < this.busy.length; i++) if (this.busy[i] < this.busy[k]) k = i; return k; }
  // Another of these, off stage: less far round, with one worker of its own until it is told otherwise, and where the level
  // starts is found out by that worker (it takes 50 ms) and turns up in `start`.
  stage(level, seed) {
    const s = new Chunks(new THREE.Scene(), this.worldMat, this.waterMat, this);
    s.radius = 2; s.deep = 40; s.others = 30; s.crew = 1;
    s.begin(level, seed);
    s.send({ type: 'start' });
    return s;
  }
  // everything that `s` has is ours now: the level, what there is of it, its workers and what they are at
  adopt(s) {
    this.clear(); this.retire();
    for (const k of ['level', 'seed', 'run', 'world', 'start', 'rock', 'map', 'cubes', 'inflight', 'worker', 'pool', 'busy', 'local', 'want', 'gaps', 'floor', 'x', 'y', 'z']) this[k] = s[k];   // (floor: they may have left the last level by another than this one begins on)
    this.crafts = s.crafts; this.crafts.scene = this.scene; s.crafts = new CraftView(s.scene, this.instances.crafted);
    for (const m of [...s.scene.children]) { m.visible = true; this.scene.add(m); }
    s.worker = null; s.pool = []; s.map = new Map(); s.cubes = new Map(); s.run = -1;
    if (this.local) {   // (no workers: what it had asked of itself is asked again)
      for (const [k, c] of this.map) if (!c.F) this.map.delete(k);
      for (const [k, c] of this.cubes) if (!c.in) this.cubes.delete(k);
      this.inflight = 0; this.busy = [0]; this.scan = true;
    }
    for (const w of [this.worker, ...this.pool]) if (w) this.own(w);
    this.air = this.airOf();
    this.haze?.begin(this.rock, [...this.map.values(), ...this.cubes.values()].filter((c) => c.F || c.in));
    this.at = null;
    this.staff();
  }
  // gone, workers and all
  dismiss() { this.clear(); this.retire(); this.run = -1; this.level = -1; }
  clear() {
    for (const c of this.map.values()) this.drop(c);
    for (const c of this.cubes.values()) this.drop(c);
    this.crafts.clear();
    this.map.clear(); this.cubes.clear(); this.rock = null; this.air = this; this.scan = true; this.want = []; this.gaps = []; this.inflight = 0; this.horizon = 0; this._lc = null; this._lbi = NaN;
  }
  drop(c) {
    this.haze?.remove(c); this.crafts.remove(c); c.gone = true;
    if (c.details) for (const mesh of c.details) { this.scene.remove(mesh); mesh.geometry.dispose(); }
    if (c.pieces) for (const e of c.pieces) if (e) for (const m of e) { this.scene.remove(m); m.geometry.dispose(); }
    if (c.mesh) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); }
    if (c.water) { this.scene.remove(c.water); c.water.geometry.dispose(); }
    if (c.pit) { this.scene.remove(c.pit); c.pit.geometry.dispose(); }
    if (c.sheets) { this.scene.remove(c.sheets); c.sheets.geometry.dispose(); }
  }
  onMsg(m) {
    if (m.run !== this.run) return;
    if (m.type === 'start') { this.start = m.start; return; }
    if (m.type === 'craft' || m.what === 'craft') {
      this.busy[m.from || 0]--; if (this.rock) this.ask();
      if (m.type === 'craft') this.crafts.arrive(m); else { console.error(`the prop ${m.key} cannot be made: ${m.error}`); this.crafts.lose(m.key); }
      return;
    }
    const rock = m.type === 'rock', c = rock ? this.cubes.get(m.I + ',' + m.J + ',' + m.K) : this.map.get(m.bi + ',' + m.bj + ',' + (m.L || 0));
    this.inflight = Math.max(0, this.inflight - 1);
    this.busy[m.from || 0]--;
    if (this.rock) this.ask();
    if (m.type === 'lost') { console.error(`block ${m.bi ?? m.I},${m.bj ?? m.K} of level ${this.level}, seed ${this.seed}, cannot be made: ${m.error}`); return; }
    if (!c || c.F || c.in) return;
    if (rock) {
      this.rock.know(m.I, m.J, m.K, m.values);
      Object.assign(c, { in: true, spanCount: m.spanCount, spans: m.spans, glow: m.glow, lights: m.lights || [] });
      this.haze?.add(c);
      this.air.forget(m.I, m.K); this._lc = null; this._lbi = NaN;
      if (m.empty || !m.pos.length) return;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', attr(m.pos, 3));
    g.setAttribute('aLight', attr(m.light, 4));
    g.setAttribute('aIncident', new THREE.BufferAttribute(m.direction, 3, true).onUpload(release));
    g.setAttribute('aInfo', attr(m.info, 4));
    g.setIndex(attr(m.index, 1));
    const half = (B * CELL) / 2;
    if (rock) g.boundingSphere = new THREE.Sphere(new THREE.Vector3((m.I + .5) * SIDE, (m.J + .5) * SIDE, (m.K + .5) * SIDE), Math.sqrt(3) * half);
    else {
      const cx = m.bi * B * CELL + half, cz = m.bj * B * CELL + half;
      const cy = (m.yMin + m.yMax) / 2, hy = (m.yMax - m.yMin) / 2 + 0.5;
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), Math.hypot(half, half, hy));
    }
    c.mesh = new THREE.Mesh(g, this.worldMat);
    c.mesh.matrixAutoUpdate = false; c.near = m.near; c.far = m.far;   // (which stretch of it is drawn, from close by and from further off: chunkgen.js)
    c.mesh.layers.enable(1); // static scenery visible to the reflection camera
    this.scene.add(c.mesh);
    c.details = []; c.batches = [];
    for (const [kind, data] of [m.boxes, m.rods, m.glass, m.leaves, m.holds, m.balls].entries()) if (data.length) {
      const mesh = this.instances(data, kind, g.boundingSphere, m.counts[kind], this.near);
      this.scene.add(mesh);
      c.details.push(mesh); c.batches[kind] = mesh.geometry.getAttribute('aOrigin').data;
    }
    if (m.props.length) { c.props = m.props; c.crafts = m.crafts; this.crafts.add(c, (key) => this.craft(key)); if (this.near) propsNear(this.near, m.props, m.crafts, this.near.parts); }
    if (rock) return;
    if (m.windex.length) {
      const w = new THREE.BufferGeometry();
      w.setAttribute('position', attr(m.wpos, 3));
      w.setAttribute('aLight', attr(m.wlight, 3));
      w.setIndex(attr(m.windex, 1));
      w.boundingSphere = g.boundingSphere;
      c.water = new THREE.Mesh(w, this.waterMat);
      c.water.matrixAutoUpdate = false; c.water.renderOrder = 2;
      this.scene.add(c.water);
    }
    if (m.falls.length) {
      const f = fallGeometry(m.falls);
      f.boundingSphere = g.boundingSphere;
      c.sheets = new THREE.Mesh(f, this.fallMat);
      c.sheets.matrixAutoUpdate = false; c.sheets.renderOrder = 2.2; c.sheets.layers.enable(1);
      this.scene.add(c.sheets);
    }
    c.solid = m.solid; c.reach = m.reach;   // cells that hide what is behind them, and how far its things reach over its edges (seen.js)
    c.veil = m.veil; c.veiled = null;   // where a body is stopped and the eye is not (`through`, genlib.js)
    c.falls = m.falls;   // water going over an edge (falls.js)
    c.places = m.places;   // what in it could make a sound (places.js)
    if (m.bindex.length) {
      const b = new THREE.BufferGeometry();
      b.setAttribute('position', attr(m.bpos, 3));
      b.setAttribute('aLight', new THREE.BufferAttribute(m.blight, 4));   // (kept: the balls that move are lit by it too, ballpit.js)
      b.setIndex(attr(m.bindex, 1));
      b.boundingSphere = g.boundingSphere;
      c.pit = new THREE.Mesh(b, this.ballMat(m.zone.mix));
      c.pit.matrixAutoUpdate = false; c.pit.layers.enable(1);
      this.scene.add(c.pit);
      c.blight = m.blight; c.bcell = m.bcell;
    }
    c.belts = m.belts; c.flaps = m.flaps; c.shut = m.shut;   // belts that come over this block (all of each), rubber strips, and the cells behind those
    c.gives = m.gives; c.giving = m.giving; c.given = m.given;   // what gives when somebody walks into it (loose.js)
    c.drift = m.drift; c.bal = m.bal; c.slides = m.slides; c.toys = m.toys;   // balls (how high in each cell), slides that begin here, loose things
    this._lc = null; this._lbi = NaN;
    c.soft = m.soft; c.G = m.G;   // ground that bends (relief.js)
    c.F = m.F; c.C = m.C; c.wat = m.wat; c.fm = m.fm; c.lights = m.lights; c.zone = m.zone;
    c.lit = m.lit; c.hold = m.hold;   // baked brightness per cell, and the walls with holds on them
    c.decks = m.decks;   // the storeys above, where there are any: { F, C, fm, lit, hold } each (genlib.js)
    if (this.rock) this.air.forget(m.bi, m.bj);
    this.haze?.add(c);
  }
  // request what is missing (nearest first), drop what is far
  update(x, z, y = 0) {
    const side = B * CELL;
    const pbi = Math.floor(x / side), pbj = Math.floor(z / side);
    this.pbi = pbi; this.pbj = pbj;
    if (this.level < 0) return;
    if (this.pool.length + 1 !== this.hands) this.staff();
    if (this.rock) { this.stream(x, y, z); return; }
    for (const [k, c] of this.map) {
      if (Math.max(Math.abs(c.bi - pbi), Math.abs(c.bj - pbj)) > this.radius + 1) { this.drop(c); this.map.delete(k); if (!c.F) this.inflight = Math.max(0, this.inflight - 1); }
    }
    const want = [], most = this.pool.length ? AHEAD * (this.pool.length + 1) : 3;
    // On a fresh tape the longest halls can be seen before the outer blocks
    // have arrived. Measure to the nearest missing edge (including in-flight
    // blocks), using the player's actual position within the current block.
    let reach = (this.radius * side) ** 2;
    for (let dj = -this.radius; dj <= this.radius; dj++) for (let di = -this.radius; di <= this.radius; di++) {
      const key = pbi + di + ',' + (pbj + dj) + ',0';
      const current = this.map.get(key);
      if (current?.F) continue;
      const dx = Math.max(0, Math.abs((pbi + di + .5) * side - x) - side / 2);
      const dz = Math.max(0, Math.abs((pbj + dj + .5) * side - z) - side / 2);
      reach = Math.min(reach, dx * dx + dz * dz);
      if (!current && this.inflight < most) want.push([di * di + dj * dj, pbi + di, pbj + dj, key]);
    }
    this.horizon = Math.sqrt(reach);
    if (this.inflight >= most) return;
    want.sort((a, b) => a[0] - b[0]);
    for (const [, bi, bj, key] of want) {
      if (this.inflight >= most) break;
      this.map.set(key, { bi, bj, L: 0, F: null });
      this.inflight++;
      const from = this.idlest;
      this.busy[from]++;
      this.send({ type: 'chunk', bi, bj, L: 0, from });
    }
    this._lc = null; this._lbi = NaN;
  }
  // What of all this is drawn, now that the lens is where it will be for this picture: what is near enough (`limit` m), and not behind a wall (seen.js;
  // hidden: false draws that too), and how finely. Once a frame, last of all.
  look(camera, limit = Infinity, hidden = true) {
    if (this.level < 0) return;
    for (const m of this.warm) { m.geometry.setDrawRange(...m.userData.warm); m.frustumCulled = true; m.visible = false; m.userData.warm = null; }
    this.warm.length = 0;
    const { x, y, z } = camera.position, all = !(hidden && this.seen.look(this, camera, Math.min(limit, this.sight + 2)));
    this.drawn = 0; this.eye = camera.position; this.shown.length = 0;
    const show = (c, X, Y, Z, y0, y1) => {
      if (!c.details) return;
      const near = Chunks.off(x, y, z, X, Z, y0, y1), on = near <= limit + 2 && (all || this.seen.is(c));
      if (on) { this.drawn++; if (c.props) this.shown.push(c); }
      this.show(c, near, Math.hypot((X + .5) * SIDE - x, this.rock ? Y - y : 0, (Z + .5) * SIDE - z), on);
    };
    if (this.rock) {
      for (const c of this.map.values()) show(c, c.bi, (c.y0 + c.y1) / 2, c.bj, c.y0, c.y1);
      for (const c of this.cubes.values()) show(c, c.I, (c.J + .5) * SIDE, c.K, c.J * SIDE, c.J * SIDE + SIDE);
    } else for (const c of this.map.values()) show(c, c.bi, 0, c.bj, -1e9, 1e9);
    this.crafts.bare = this.bare; this.crafts.look(camera, this.shown, limit);
    this.ready();
  }
  // What nobody has seen yet is not on the GPU either, and a whole block would have to go there in the one frame in which somebody comes round the corner. So a
  // little of it goes every frame: it is drawn, one triangle, where it is: behind something, or it would not be hidden
  ready() {
    let room = 700000;   // (bytes)
    const send = (m) => {
      if (!m || m.userData.sent || room <= 0) return;
      m.userData.sent = true;
      if (m.visible) return;
      const g = m.geometry; let size = g.index?.array?.byteLength || 0;
      for (const a of new Set(Object.values(g.attributes).map((a) => a.data || a))) size += a.array?.byteLength || 0;
      room -= size;
      m.userData.warm = [g.drawRange.start, g.drawRange.count]; g.setDrawRange(0, 3); if (g.isInstancedBufferGeometry) g.instanceCount = 1;
      m.visible = true; m.frustumCulled = false; this.warm.push(m);
    };
    for (const map of [this.map, this.cubes]) for (const c of map.values()) if (c.details && !c.sent) {
      for (const m of [c.mesh, c.water, c.pit, c.sheets, ...c.details]) send(m);
      if (room <= 0) return;
      c.sent = true;
    }
  }
  // what of a block is drawn, `near` metres from it (`far`: from its middle), if it is (`on`). A pixel of the tape is 1.7 mm wide for every metre
  // something is away: nothing here goes to a simpler shape before what it loses is about one of those.
  show(c, near, far, on) {
    c.mesh.visible = on;
    if (c.near) c.mesh.geometry.setDrawRange(...(near > 13 ? c.far : c.near));
    if (c.water) c.water.visible = on;
    if (c.pit) c.pit.visible = on;
    if (c.sheets) c.sheets.visible = on;
    if (!on) { for (const mesh of c.details) mesh.visible = false; if (c.pieces) for (const e of c.pieces) if (e) for (const m of e) m.visible = false; return; }
    for (const mesh of c.details) {
      const g = mesh.geometry, { counts, ranges, round } = g.userData, { kind } = mesh.userData;
      let tier = far < 40 ? 0 : far < 66 ? 1 : 2;
      if (kind === 0 || kind === 2) {   // (boxes: chamfered at arm's length, plain from there on. Panes, and what is painted on floors, have no edge to see)
        const plain = kind === 2 || near > PLAIN;
        mesh.material = plain ? kind ? this.instances.pane : this.instances.plain : this.instances.materials[kind];
        g.setDrawRange(...ranges[plain ? 1 : 0]);
      } else if (round) g.setDrawRange(...ranges[near < 2.5 ? 0 : near < 14 ? 1 : 2]);
      else if (mesh.userData.close) {   // (there are thousands of holds, full round only close to: src/instances.js)
        tier = far < 34 ? 0 : far < 52 ? 1 : 2;
        g.setDrawRange(...ranges[near < 5 ? 1 : near < 22 ? 2 : 3]);
        this.close(c, mesh, near < CLOSE + .2);
      } else if (kind === 4) { tier = far < 28 ? 0 : far < 52 ? 1 : 2; g.setDrawRange(...ranges[far < 17 ? 0 : far < 28 ? 1 : 2]); }
      g.instanceCount = counts[tier]; g.userData.tier = tier;
      mesh.visible = far < 124 && g.instanceCount > 0 && !this.bare;
    }
  }
  // For what is mirrored in a floor or in water, which is small, soft and half hidden by what it lies on: the simplest shape of everything, and
  // nothing that would be a few pixels. on: false puts it all back
  coarse(on) {
    this.crafts.coarse(on);
    for (const c of this.map.values()) if (c.near && c.mesh?.visible) { const g = c.mesh.geometry; if (on) { c.was = g.drawRange.start; g.setDrawRange(...c.far); } else if (c.was !== undefined) g.setDrawRange(...(c.was === c.far[0] ? c.far : c.near)); }
    for (const map of [this.map, this.cubes]) for (const c of map.values()) if (c.mesh?.visible) for (const mesh of c.details) {
      if (!mesh.visible || mesh.userData.warm) continue;
      const g = mesh.geometry, u = mesh.userData, r = g.userData.ranges, { counts, tier } = g.userData;
      if (on) {
        u.fine = [mesh.material, g.drawRange.start, g.drawRange.count];
        if (u.kind === 0) mesh.material = this.instances.plain;
        if (r && u.kind !== 2) g.setDrawRange(...(u.kind === 0 ? r[1] : g.drawRange.start > r[2][0] ? r[3] : r[2]));
        g.instanceCount = counts[Math.min(2, tier + 1)];
      } else { mesh.material = u.fine[0]; g.setDrawRange(u.fine[1], u.fine[2]); g.instanceCount = counts[tier]; }
    }
  }
  // the full round holds of a cube of the gym, in those pieces of it that are near (instances.js)
  close(c, mesh, near) {
    const E = c.pieces;
    if (!near) { if (E) for (const e of E) if (e) for (const m of e) m.visible = false; return; }
    const o = c.pieces || (c.pieces = new Array(PARTS).fill(null)), h = SIDE / ACROSS;
    for (let e = 0; e < PARTS; e++) {
      const x = c.I * SIDE + (e % ACROSS) * h, y = c.J * SIDE + (Math.floor(e / ACROSS) % ACROSS) * h, z = c.K * SIDE + Math.floor(e / ACROSS ** 2) * h;
      const d = Math.hypot(Math.max(0, x - this.eye.x, this.eye.x - x - h), Math.max(0, y - this.eye.y, this.eye.y - y - h), Math.max(0, z - this.eye.z, this.eye.z - z - h));
      const on = d < CLOSE + .2;   // (how far a hold sticks out)
      if (on && !o[e]) { o[e] = mesh.userData.close(e); for (const m of o[e]) this.scene.add(m); }
      if (o[e]) for (const m of o[e]) m.visible = on;
    }
  }
  // ---- the same for a level of rock: cubes of gym all round, and the rooms of every floor that is near
  static there(c) { return c && c.in ? c : null; }
  // how far (x, y, z) is from block column (bi, bj) between heights y0 and y1
  static off(x, y, z, bi, bj, y0, y1) {
    return Math.hypot(Math.max(0, bi * SIDE - x, x - (bi + 1) * SIDE), Math.max(0, y0 - y, y - y1), Math.max(0, bj * SIDE - z, z - (bj + 1) * SIDE));
  }
  stream(x, y, z) {
    this.x = x; this.y = y; this.z = z;
    this.floor = this.rock.floorAt(y + .9);
    this.air.at(y + .9);
    // (what there should be changes slowly: look again only after a while)
    this.edge();
    const s = this.at || (this.at = [1e9, 0, 0]);
    if (!this.scan && Math.max(Math.abs(s[0] - x), Math.abs(s[1] - y), Math.abs(s[2] - z)) < 1) return;
    this.scan = false; this.at = [x, y, z];
    const reach = (L) => (y > L * FLOOR + FLOOR_LOW - SOON && y < (L + 1) * FLOOR + FLOOR_LOW + SOON ? this.deep : this.others), limit = (c) => reach(c.L);
    for (const [k, c] of this.map) if (Chunks.off(x, y, z, c.bi, c.bj, c.y0, c.y1) > limit(c) + KEEP) { this.map.delete(k); this.drop(c); this.air.forget(c.bi, c.bj); }
    for (const [k, c] of this.cubes) if (Chunks.off(x, y, z, c.I, c.K, c.J * SIDE, c.J * SIDE + SIDE) > this.deep + KEEP) { this.cubes.delete(k); this.drop(c); this.air.forget(c.I, c.K); }
    const gaps = [], n = Math.ceil(this.deep / SIDE), I = Math.floor(x / SIDE), J = Math.floor(y / SIDE), K = Math.floor(z / SIDE), room = this.rock.box(I, K, this.floor), inside = room && y > room[0] * S - 1 && y < room[1] * S;
    for (let k = K - n; k <= K + n; k++) for (let i = I - n; i <= I + n; i++) {
      for (let j = J - n; j <= J + n; j++) {
        const d = Chunks.off(x, y, z, i, k, j * SIDE, j * SIDE + SIDE);
        if (d > this.deep) continue;
        const key = i + ',' + j + ',' + k, c = this.cubes.get(key);
        // (in a room, what is well over or under it can wait: it is seen through a doorway or not at all)
        if (!c?.in) gaps.push([inside && (j * SIDE > y + 20 || (j + 1) * SIDE < y - 8) ? d + 14 : d, key, { type: 'rock', I: i, J: j, K: k }]);
      }
      for (let L = Math.floor((y - this.deep - FLOOR_LOW) / FLOOR); L <= Math.floor((y + this.deep - FLOOR_LOW) / FLOOR); L++) {
        const b = this.rock.box(i, k, L), d = b ? Chunks.off(x, y, z, i, k, b[0] * S, b[1] * S) : 1e9;
        if (d > reach(L)) continue;
        const key = i + ',' + k + ',' + L, c = this.map.get(key);
        if (!c?.F) gaps.push([d, key, { type: 'chunk', bi: i, bj: k, L, y0: b[0] * S, y1: b[1] * S }]);
      }
    }
    // everything that is not there yet, the nearest last; and of that, what nobody has been asked for
    this.gaps = gaps.sort((a, b) => b[0] - a[0]);
    this.want = gaps.filter(([, key, m]) => !this.asked(key, m));
    this.edge(); this.ask();
    this._lc = null; this._lbi = NaN;
  }
  asked(key, m) { return (m.type === 'rock' ? this.cubes : this.map).get(key); }
  // how far everything is there: up to the nearest thing that still is not
  edge() {
    const { gaps } = this;
    for (let g; (g = gaps[gaps.length - 1]); gaps.pop()) { const c = this.asked(g[1], g[2]); if (!c?.in && !c?.F) break; }
    this.horizon = gaps.length ? gaps[gaps.length - 1][0] : this.deep;
  }
  // how far they may see (m)
  get sight() { return this.rock ? SIGHT : FAR[1]; }
  // give every worker something to do, nearest first
  ask() {
    while (this.want.length) {
      const from = this.idlest;
      if (this.busy[from] >= AHEAD) return;
      const [, key, m] = this.want.pop(), rock = m.type === 'rock';
      if (this.asked(key, m)) continue;
      this.busy[from]++; this.inflight++;
      if (rock) this.cubes.set(key, { I: m.I, J: m.J, K: m.K, in: false }); else this.map.set(key, { bi: m.bi, bj: m.bj, L: m.L, y0: m.y0, y1: m.y1, F: null });
      this.send({ ...m, from });
    }
  }
  // (on a level of rock: of the floor you are on, and where that is all gym its lights and nothing else)
  get(bi, bj, L = this.floor) {
    const c = this.map.get(bi + ',' + bj + ',' + L);
    if (c) return c.F ? c : null;
    return this.rock && !this.rock.box(bi, bj, L) ? Chunks.there(this.cubes.get(bi + ',' + Math.floor(this.y / SIDE) + ',' + bj)) : null;
  }
  // cell lookup in global cell coords; sets this.ci to the index inside the returned chunk. On a level with
  // floors the cell is that of the floor height y is on (yours, if not given or none that there could be); where there is no room there,
  // the air of the gym (air.js)
  cell(gx, gz, y) {
    const bi = Math.floor(gx / B), bj = Math.floor(gz / B);
    let c;
    if (this.rock) {
      const h = Math.abs(y) < 4900 ? y : this.y, L = this.rock.floorAt(h), J = Math.floor(h / SIDE);
      if (this._lc && this._lbi === bi && this._lbj === bj && this._lL === L && this._lJ === J) c = this._lc;
      else { c = this.rock.box(bi, bj, L) ? this.get(bi, bj, L) : this.air.column(bi, bj, J); this._lc = c; this._lbi = bi; this._lbj = bj; this._lL = L; this._lJ = J; }
    } else if (this._lc && this._lbi === bi && this._lbj === bj) c = this._lc;
    else { c = this.get(bi, bj); this._lc = c; this._lbi = bi; this._lbj = bj; }
    if (!c) return null;
    this.ci = gx - bi * B + (gz - bj * B) * B;
    return c;
  }
  readyAround(x, z, rad) {
    if (this.rock) return this.horizon > rad * SIDE;
    const pbi = Math.floor(x / (B * CELL)), pbj = Math.floor(z / (B * CELL));
    for (let dj = -rad; dj <= rad; dj++) for (let di = -rad; di <= rad; di++) { const c = this.get(pbi + di, pbj + dj); if (!c || !this.crafts.ready(c)) return false; }
    return true;
  }
}
