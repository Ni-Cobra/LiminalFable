// The thing that follows you. A dark body that floats along the route the player could walk, and
// twelve long legs that are not animated by anyone: each foot stays planted where it is until the
// body has left it behind, then looks for the next thing in reach — floor, wall or ceiling — and
// goes there. Two-bone IK does the rest, bending each knee whichever way there is room for it.
//
// It is meant to be fair (see TUNE): it never appears in view, it is never first seen from close
// by, it announces itself when it arrives behind you, it does nothing until you have looked at
// it, and after the first lunge it is always a little slower than you are.
import * as THREE from 'three';
import { CELL } from './worldgen.js';
import { Nav } from './nav.js';

export const TUNE = {
  first: [30, 10],        // seconds into a level before it can turn up: base, random extra
  again: [75, 60],        // after a chase
  retry: [1, 5],        // after it came and left unseen
  spawnNear: 15, spawnFar: 40,   // how far away it arrives (m)
  seeMin: 8.5,            // it is never first seen from closer than this
  hold: [12.5, 10.5],     // how close it creeps while nobody has looked at it: in the open, and with a wall between
  creep: 2.3,             // ... and how fast (slower than a walk)
  patience: [10, 20],     // how long it waits to be noticed before it goes away again
  notice: 0.22,           // seconds in view before it counts as seen
  rear: 0.2,              // it screams first, then it comes
  boostSpeed: 9.0, boostTime: 1.8, boostStop: 7,   // the lunge: only while you watch, never closer than this
  chaseSpeed: 5.7,        // the player runs at 6.0 while chased (player.boost)
  tireAfter: 16, tireRate: 0.05, tireMax: 0.9,   // it flags: slower by so much a second, after so long
  catchDist: 1.0,
  loseDist: 38, loseSight: [10, 20], loseTime: [26, 15],  // it gives up: [after seconds (unsighted / in all), if further than]
  playerBoost: 1.2,
};

const NLEG = 12;
const UP = new THREE.Vector3(0, 1, 0);
const POLES = [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2, Math.PI];
const PROBES = [[0, 1.2, 0], [1.8, 1.4, 0], [-1.8, 1.4, 0], [0, 1.4, 1.8], [0, 1.4, -1.8], [0, 2.4, 0]];
const rnd = (a, b) => a + Math.random() * (b - a);
const wrap = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;

function darkMaterial(fog, writhe) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uWrithe: { value: writhe }, uFogCol: fog.uFogCol, uFogDen: fog.uFogDen, uSheen: { value: 0.5 } },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uWrithe;
      varying vec3 vW; varying vec3 vV;
      void main(){
        vec3 p = position;
        if (uWrithe > 0.0) {
          vec3 n = normalize(position);
          float t = uTime;
          float a = sin(dot(n, vec3(3.1, 1.7, -2.3)) * 2.0 + t * 2.3) * sin(dot(n, vec3(-1.3, 4.1, 2.9)) * 1.6 - t * 1.7);
          float b = sin(dot(n, vec3(7.0, -5.0, 3.0)) + t * 4.9) * sin(dot(n, vec3(2.0, 6.0, -7.0)) - t * 3.7);
          float c = pow(abs(sin(dot(n, vec3(11.0, 13.0, -9.0)) + t * 6.3)), 6.0);
          p += n * uWrithe * (a * 0.5 + b * 0.22 + c * 0.4);
        }
        vec4 w = modelMatrix * vec4(p, 1.0);
        vW = w.xyz; vV = cameraPosition - w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      uniform vec3 uFogCol; uniform float uFogDen; uniform float uSheen;
      varying vec3 vW; varying vec3 vV;
      void main(){
        // darker than anything else in the picture: it takes almost no light and only half the fog
        vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
        float dist = length(vV);
        vec3 V = vV / max(dist, 1e-4);
        float rim = pow(1.0 - abs(dot(N, V)), 3.0);
        vec3 col = vec3(0.0012) + uFogCol * uSheen * rim * 0.07;
        float f = 1.0 - exp(-pow(dist * uFogDen, 2.0));
        col = mix(col, uFogCol * 0.035, f * 0.55);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

export class Monster {
  // fog: the world material's uniforms (shared, so it sits in the same air)
  constructor(scene, chunks, fog) {
    this.chunks = chunks;
    this.nav = new Nav(chunks);
    this.enabled = true;
    this.events = [];
    this.state = 'none'; this.cool = 60; this.tryT = 0;
    this.x = 0; this.z = 0; this.fy = 0; this.by = 0; this.yaw = 0; this.vx = 0; this.vz = 0; this.speed = 0;
    this.hover = 1.2; this.room = 2.6;
    this.panic = 0; this.threat = 0; this.dist = 1e9; this.los = false; this.vis = false; this.eye = 0;
    this.time = Math.random() * 100;
    this.path = null; this.pi = 0; this.direct = false;
    this.hit = { x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, d: 0 };

    const g = (this.group = new THREE.Group());
    g.visible = false;
    scene.add(g);
    this.matBody = darkMaterial(fog, 0.13);
    this.matLeg = darkMaterial(fog, 0);
    this.body = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4, 6), this.matBody);
    this.body.scale.set(1, 0.82, 1.3);
    this.body.frustumCulled = false;
    this.core = new THREE.Group();
    this.core.add(this.body);
    // a second, smaller mass slung under the front of the first
    this.maw = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 4), this.matBody);
    this.maw.position.set(0, -0.2, -0.36); this.maw.scale.set(1, 1.2, 1); this.maw.frustumCulled = false;
    this.core.add(this.maw);
    this.hump = new THREE.Mesh(new THREE.IcosahedronGeometry(0.27, 4), this.matBody);
    this.hump.position.set(0.09, 0.2, 0.33); this.hump.scale.set(1.1, 0.8, 1.2); this.hump.rotation.set(0.7, 1.9, 0.3); this.hump.frustumCulled = false;
    this.core.add(this.hump);
    // eyes: closed until it knows you have seen it
    this.eyes = [];
    const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.47, 0.37) });
    const eyeGeo = new THREE.SphereGeometry(1, 8, 6);
    for (const [ex, ey, r] of [[-0.13, 0.1, 0.024], [0.1, 0.13, 0.03], [0.2, 0.02, 0.018], [-0.22, -0.02, 0.02], [0.02, 0.0, 0.016], [-0.06, 0.22, 0.014], [0.15, 0.21, 0.012]]) {
      const m = new THREE.Mesh(eyeGeo, eyeMat);
      const ez = -Math.sqrt(Math.max(0, 1 - (ex / 0.42) ** 2 - (ey / 0.35) ** 2)) * 0.56;
      m.position.set(ex, ey, ez); m.userData.r = r; m.scale.setScalar(0.0001); m.frustumCulled = false;
      this.core.add(m); this.eyes.push(m);
    }
    g.add(this.core);
    // the stain it carries around underneath
    this.shadow = new THREE.Mesh(new THREE.CircleGeometry(1.9, 28), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: /* glsl */ `varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `varying vec2 vP; void main(){ float d = length(vP) / 1.9; gl_FragColor = vec4(0.0, 0.0, 0.0, 0.8 * pow(max(0.0, 1.0 - d), 1.6)); }`,
    }));
    this.shadow.rotation.x = -Math.PI / 2; this.shadow.frustumCulled = false; this.shadow.renderOrder = 1;
    g.add(this.shadow);

    // legs: three bones each (the third is a kink in the shin, bent the wrong way), no two alike
    const cyl = (r0, r1) => { const g = new THREE.CylinderGeometry(r1, r0, 1, 6, 1, true); g.translate(0, 0.5, 0); return g; };
    const femur = cyl(0.056, 0.036), tibia = cyl(0.036, 0.024), tarsus = cyl(0.024, 0.003), strand = cyl(0.016, 0.002);
    const knob = new THREE.IcosahedronGeometry(0.05, 1);
    this.legs = [];
    for (let i = 0; i < NLEG; i++) {
      const role = [0, 1, 0, 2][i % 4];                      // reaches down, out or up by preference
      const len = Math.min(4, (role === 0 ? (i % 8 === 0 ? 4.0 : 3.5) : role === 1 ? 3.3 : 2.9) - Math.random() * 0.45);
      const L = {
        az: ((i + 0.5) / NLEG) * Math.PI * 2 + rnd(-0.3, 0.3),
        el: role === 0 ? rnd(-0.85, -0.55) : role === 1 ? rnd(-0.12, 0.2) : rnd(0.6, 0.95),
        len, l1: len * rnd(0.42, 0.5), l2: 0,
        foot: new THREE.Vector3(), n: new THREE.Vector3(0, 1, 0), a: new THREE.Vector3(), b: new THREE.Vector3(), nb: new THREE.Vector3(0, 1, 0),
        off: new THREE.Vector3(), tip: new THREE.Vector3(), knee: new THREE.Vector3(), hock: new THREE.Vector3(), hip: new THREE.Vector3(),
        t: 1, dur: 0.15, lift: 0.3, slack: 0.5, theta: 0, bias: rnd(-1.0, 1.0), kink: rnd(0.04, 0.1) * len, split: rnd(0.45, 0.65),
        ph: Math.random() * 10, tw: rnd(5, 11), th: rnd(0.85, 1.3),
        m1: new THREE.Mesh(femur, this.matLeg), m2: new THREE.Mesh(tibia, this.matLeg), m3: new THREE.Mesh(tarsus, this.matLeg),
        mk: new THREE.Mesh(knob, this.matLeg), mh: new THREE.Mesh(knob, this.matLeg),
      };
      L.l2 = len - L.l1; L.theta = L.bias;
      for (const m of [L.m1, L.m2, L.m3, L.mk, L.mh]) { m.frustumCulled = false; g.add(m); }
      L.mk.scale.setScalar(L.th * 0.9); L.mh.scale.setScalar(L.th * 0.55);
      this.legs.push(L);
    }
    // strands that hang from it and are dragged along behind
    this.strands = [];
    for (let i = 0; i < 9; i++) {
      const a = Math.random() * Math.PI * 2, r = rnd(0.05, 0.3);
      const S = { lx: Math.sin(a) * r, lz: Math.cos(a) * r * 1.25, ly: -rnd(0.12, 0.26), seg: rnd(0.28, 0.6), p: [], q: [], m: [] };
      for (let k = 0; k < 3; k++) { S.p.push(new THREE.Vector3()); S.q.push(new THREE.Vector3()); }
      for (let k = 0; k < 2; k++) { const m = new THREE.Mesh(k ? strand : tarsus, this.matLeg); m.frustumCulled = false; g.add(m); S.m.push(m); }
      this.strands.push(S);
    }
    this._v = new THREE.Vector3(); this._u = new THREE.Vector3(); this._w = new THREE.Vector3(); this._d = new THREE.Vector3(); this._k = new THREE.Vector3();
  }

  get active() { return this.state !== 'none' && this.state !== 'pending'; }
  get chasing() { return this.state === 'chase'; }

  // a new level: it is not here yet
  reset(level = 0) {
    this.remove();
    this.cool = TUNE.first[0] + Math.random() * TUNE.first[1] + (level === 0 ? 25 : 0);
    this.panic = 0; this.threat = 0;
  }
  remove() {
    this.state = 'none'; this.group.visible = false; this.path = null; this.direct = false;
    this.nav.state = 'idle'; this.dist = 1e9; this.los = false; this.vis = false; this.speed = 0; this.vx = this.vz = 0;
  }

  // ------------------------------------------------------------------ the cell field
  open(x, y, z) {
    const c = this.chunks.cell(Math.floor(x / CELL), Math.floor(z / CELL));
    if (!c) return false;
    const i = this.chunks.ci;
    if (y >= c.F[i] && y <= c.C[i]) return true;
    return !!c.F2 && y >= c.F2[i] && y <= c.C2[i];
  }
  // march from o along unit d until something solid; fills this.hit with the last open point and
  // the face it stopped against
  ray(ox, oy, oz, dx, dy, dz, max) {
    const st = 0.12, h = this.hit;
    for (let t = st; t < max + st; t += st) {
      const tt = Math.min(t, max);
      if (this.open(ox + dx * tt, oy + dy * tt, oz + dz * tt)) continue;
      let a = Math.max(0, tt - st), b = tt;
      for (let k = 0; k < 5; k++) { const m = (a + b) / 2; if (this.open(ox + dx * m, oy + dy * m, oz + dz * m)) a = m; else b = m; }
      h.x = ox + dx * a; h.y = oy + dy * a; h.z = oz + dz * a; h.d = a;
      const ax = Math.floor(h.x / CELL), az = Math.floor(h.z / CELL), bx = Math.floor((ox + dx * b) / CELL), bz = Math.floor((oz + dz * b) / CELL);
      h.nx = 0; h.ny = 0; h.nz = 0;
      if (ax === bx && az === bz) h.ny = dy > 0 ? -1 : 1;
      else if (ax !== bx && (az === bz || Math.abs(dx) > Math.abs(dz))) h.nx = ax > bx ? 1 : -1;
      else h.nz = az > bz ? 1 : -1;
      return true;
    }
    return false;
  }
  clear(ax, ay, az, bx, by, bz) {
    const d = Math.hypot(bx - ax, by - ay, bz - az), n = Math.max(1, Math.ceil(d / 0.3));
    for (let k = 1; k < n; k++) { const t = k / n; if (!this.open(ax + (bx - ax) * t, ay + (by - ay) * t, az + (bz - az) * t)) return false; }
    return true;
  }
  // is a point on the player's screen with nothing in front of it?
  sees(cam, x, y, z, range) {
    const v = this._v.set(x, y, z).applyMatrix4(cam.matrixWorldInverse);
    if (v.z > -0.2 || -v.z > range) return false;
    v.applyMatrix4(cam.projectionMatrix);
    if (Math.abs(v.x) > 0.96 || Math.abs(v.y) > 0.96) return false;
    return this.clear(cam.position.x, cam.position.y, cam.position.z, x, y, z);
  }

  // ------------------------------------------------------------------ arriving
  trySpawn(env) {
    const p = env.player, nav = this.nav;
    nav.recentre(p.x, p.z);
    const fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), e = env.camera.position;
    for (let k = 0; k < 10; k++) {
      // half the time, look behind the player first
      const ang = k < 5 && Math.random() < 0.6 ? p.yaw + Math.PI + rnd(-1.1, 1.1) : rnd(0, Math.PI * 2);
      const r = rnd(TUNE.spawnNear, TUNE.spawnFar);
      const id = nav.nodeAt(p.x - Math.sin(ang) * r, p.y, p.z - Math.cos(ang) * r, 4, 4);
      if (id < 0) continue;
      const x = nav.wx(id), z = nav.wz(id), y = nav.stand[id];
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      if (d < TUNE.spawnNear - 1) continue;
      const cos = (dx * fx + dz * fz) / d;
      let seen = false;
      if (cos > -0.2) for (const o of PROBES) if (this.clear(e.x, e.y, e.z, x + o[0], y + o[1], z + o[2])) { seen = true; break; }
      if (seen) continue;
      this.cand = { x, y, z, behind: cos < 0.1 };
      if (nav.begin(x, y, z, p.x, p.y, p.z) !== 'busy') continue;
      this.state = 'pending';
      return;
    }
  }
  place(c, env) {
    this.x = c.x; this.z = c.z; this.fy = c.y; this.room = 2.6; this.hover = 1.1; this.by = c.y + 1.1;
    this.yaw = Math.atan2(-(env.player.x - c.x), -(env.player.z - c.z));
    this.vx = this.vz = 0; this.speed = 0;
    this.path = null; this.pi = 0; this.direct = false;
    this.seenT = 0; this.age = 0; this.planT = 0; this.cueT = rnd(4, 8); this.losT = 0; this.tickT = 0;
    this.eye = 0;
    this.group.visible = true;
    this.settle();
    for (const L of this.legs) { this.findFoot(L, this.x, this.by, this.z); L.foot.copy(L.b); L.n.copy(L.nb); L.t = 1; }
    for (const S of this.strands) for (let k = 0; k < 3; k++) { S.p[k].set(this.x + S.lx, this.by + S.ly - k * S.seg, this.z + S.lz); S.q[k].copy(S.p[k]); }
  }
  // debug / test hook: put it `dist` metres in front of (or behind) the player, if there is a place for it
  summon(env, dist = 14, behind = false) {
    const p = env.player, nav = this.nav;
    nav.recentre(p.x, p.z);
    const s = behind ? -1 : 1;
    const id = nav.nodeAt(p.x - Math.sin(p.yaw) * dist * s, p.y, p.z - Math.cos(p.yaw) * dist * s, 6, 4);
    if (id < 0) return false;
    this.place({ x: nav.wx(id), y: nav.stand[id], z: nav.wz(id) }, env);
    this.state = 'stalk'; this.wait = 1e9; this.patience = 1e9;
    return true;
  }

  // ------------------------------------------------------------------ per frame
  update(dt, env) {
    this.events.length = 0;
    this.time += dt;
    const p = env.player;
    const chase = this.state === 'chase' || this.state === 'catch';
    this.panic += ((chase ? 1 : 0) - this.panic) * Math.min(1, dt * (chase ? 5 : 0.4));
    if (this.panic < 0.004) this.panic = 0;
    if (this.state === 'none') {
      this.threat += (0 - this.threat) * Math.min(1, dt * 0.5);
      if (!this.enabled || env.quiet) return;
      this.cool -= dt;
      this.tryT -= dt;
      if (this.cool <= 0 && this.tryT <= 0 && p.grounded && !env.noSpawn) { this.tryT = 0.7; this.trySpawn(env); }   // not beside the way out
      return;
    }
    if (this.state === 'pending') {
      const s = this.nav.step(2500);
      if (s === 'busy') return;
      const c = this.cand, e = env.camera.position;
      let ok = s === 'done' && this.nav.path.length < 170 && !env.quiet;
      // the player may have turned round in the meantime
      const dx = c.x - p.x, dz = c.z - p.z, d = Math.hypot(dx, dz), cos = (dx * -Math.sin(p.yaw) + dz * -Math.cos(p.yaw)) / d;
      if (ok && cos > -0.2) for (const o of PROBES) if (this.clear(e.x, e.y, e.z, c.x + o[0], c.y + o[1], c.z + o[2])) { ok = false; break; }
      if (!ok || d < TUNE.spawnNear - 2) { this.state = 'none'; return; }
      this.place(c, env);
      this.state = 'stalk';
      this.wait = c.behind ? 2.5 : 6;
      this.patience = TUNE.patience[0] + Math.random() * TUNE.patience[1];
      // it never arrives behind you without a sound
      if (cos < 0.1) this.events.push({ type: 'cue', kind: 'arrive', x: this.x, z: this.z });
    }

    const dx = p.x - this.x, dz = p.z - this.z, dist = Math.hypot(dx, dz);
    this.dist = dist;
    const cam = env.camera, range = Math.min(45, 1.1 / env.fogDen);
    this.losT -= dt;
    if (this.losT <= 0) {
      this.losT = 0.07;
      this.vis = this.sees(cam, this.x, this.by, this.z, range) || this.sees(cam, this.x, this.by + 0.9, this.z, range);
      this.los = this.clear(cam.position.x, cam.position.y, cam.position.z, this.x, this.by, this.z);
    }
    let sp = 0;

    if (this.state === 'stalk') {
      this.age += dt;
      this.seenT = this.vis ? this.seenT + dt : Math.max(0, this.seenT - dt * 0.5);
      if (this.seenT > TUNE.notice || (this.vis && dist < TUNE.seeMin)) {
        if (dist >= 6) this.startChase(true); else return this.vanish(TUNE.retry);
      } else if (dist < TUNE.seeMin - 0.5 || dist > 55 || this.age > this.patience || env.quiet) {
        return this.vanish(TUNE.retry);   // it must not be found at arm's length: it was never here
      } else {
        if (this.age > this.wait && dist > TUNE.hold[this.los ? 0 : 1]) { this.route(dt, p.x, p.y, p.z, 1.3); sp = TUNE.creep; }
        this.cueT -= dt;
        if (this.cueT <= 0) { this.cueT = rnd(5, 11); this.events.push({ type: 'cue', kind: Math.random() < 0.6 ? 'rattle' : 'croak', x: this.x, z: this.z }); }
      }
    }
    if (this.state === 'chase') {
      this.chaseT += dt;
      if (p.grounded) { this.tx = p.x; this.ty = p.y; this.tz = p.z; }
      this.lostT = this.los ? 0 : this.lostT + dt;
      // close enough to come straight at you?
      this.direct = dist < 16 && Math.abs(p.y - this.fy) < 0.6 && this.nav.walkLine(this.x, this.fy, this.z, p.x, p.z);
      if (!this.direct) this.route(dt, this.tx, this.ty, this.tz, 0.3);
      this.stuckT = this.direct || this.path ? 0 : this.stuckT + dt;
      sp = TUNE.chaseSpeed;
      if (this.chaseT > TUNE.tireAfter) sp -= Math.min(TUNE.tireMax, (this.chaseT - TUNE.tireAfter) * TUNE.tireRate);
      if (this.boost > 0) {
        if (this.vis && dist > TUNE.boostStop) { sp = TUNE.boostSpeed; this.boost -= dt; }
        else if (this.chaseT > TUNE.rear + 0.3) this.boost = 0;   // you looked away: that was the lunge
      }
      if (this.chaseT < TUNE.rear) sp = 0;
      const c = this.chunks.cell(Math.floor(this.x / CELL), Math.floor(this.z / CELL));
      if (c) sp *= 1 - 0.5 * Math.min(1, Math.max(0, c.wat[this.chunks.ci] - this.fy) / 1.1);   // water slows it as it slows you
      if (dist < TUNE.catchDist && Math.abs(p.y - this.fy) < 1.6) {
        this.state = 'catch'; this.events.push({ type: 'catch' });
      } else if (dist > TUNE.loseDist || (this.lostT > TUNE.loseSight[0] && dist > TUNE.loseSight[1]) || (this.chaseT > TUNE.loseTime[0] && dist > TUNE.loseTime[1]) || this.stuckT > 4 || env.quiet) {
        this.state = 'leave'; this.leaveT = 0; this.path = null; this.direct = false; this.fled = false;
        this.events.push({ type: 'giveup', x: this.x, z: this.z });
      }
    }
    if (this.state === 'leave') {
      this.leaveT += dt;
      if (!this.fled && this.nav.state !== 'busy') {
        // somewhere away from the player to go and not be
        this.fled = true;
        const a = Math.atan2(-dx, -dz) + rnd(-0.9, 0.9), r = rnd(16, 26);
        const id = this.nav.nodeAt(this.x + Math.sin(a) * r, this.fy, this.z + Math.cos(a) * r, 5, 4);
        if (id >= 0) { this.fleeTo = [this.nav.wx(id), this.nav.stand[id], this.nav.wz(id)]; this.planT = 0; } else this.fleeTo = null;
      }
      if (this.fleeTo && this.leaveT > 1.2) { this.route(dt, this.fleeTo[0], this.fleeTo[1], this.fleeTo[2], 1e9); sp = 4.2; }
      if (dist < 4.5 && this.leaveT > 1.5 && !env.quiet) this.startChase(false);
      else if ((!this.vis && this.leaveT > 2.5) || dist > 50 || this.leaveT > 25 || env.quiet) { this.remove(); this.cool = TUNE.again[0] + Math.random() * TUNE.again[1]; return; }
    }
    this.threat += ((this.state === 'chase' ? Math.max(0, Math.min(1, 1 - (dist - 2) / 26)) : 0) - this.threat) * Math.min(1, dt * 3);

    this.advance(dt, sp, p);
    this.animate(dt, sp);
  }

  startChase(fresh) {
    this.state = 'chase'; this.chaseT = fresh ? 0 : TUNE.rear; this.boost = fresh ? TUNE.boostTime : 0;
    this.lostT = 0; this.stuckT = 0; this.planT = 0; this.path = null; this.direct = false;
    this.tx = this.x; this.ty = this.fy; this.tz = this.z;
    this.events.push({ type: 'seen', x: this.x, z: this.z });
  }
  vanish(cool) {
    this.events.push({ type: 'vanish', x: this.x, z: this.z });
    this.remove();
    this.cool = cool[0] + Math.random() * cool[1];
  }

  // keep a route to (tx, ty, tz) fresh; the search is spread over frames
  route(dt, tx, ty, tz, every) {
    const nav = this.nav;
    this.planT -= dt;
    if (nav.state === 'busy') {
      if (nav.step(1800) === 'done') {
        const P = nav.path;
        // we have moved on since the search began: join the route at its nearest early node
        let bi = 0, bd = 1e9;
        for (let k = 0; k < Math.min(P.length, 10); k++) { const d = Math.hypot(P[k].x - this.x, P[k].z - this.z); if (d < bd) { bd = d; bi = k; } }
        this.path = P; this.pi = bi;
      }
      if (nav.state !== 'busy') nav.state = 'idle';
    } else if (this.planT <= 0) {
      this.planT = every;
      if (nav.begin(this.x, this.fy, this.z, tx, ty, tz) !== 'busy') nav.state = 'idle';
    }
  }

  advance(dt, sp, p) {
    let tx = this.x, tz = this.z, go = false;
    const nav = this.nav;
    if (sp > 0 && this.direct) { tx = p.x; tz = p.z; go = true; }
    else if (sp > 0 && this.path) {
      const P = this.path, last = P.length - 1;
      if (this.pi >= last) this.path = null;
      else {
        // aim at the furthest node ahead that can be walked to in a straight line
        let j = this.pi + 1;
        for (const k of [14, 9, 6, 4, 3, 2]) {
          const q = this.pi + k;
          if (q <= last && nav.walkLine(this.x, this.fy, this.z, P[q].x, P[q].z)) { j = q; break; }
        }
        tx = P[j].x; tz = P[j].z; go = true;
        if (Math.hypot(tx - this.x, tz - this.z) < 0.3) { this.pi = j; if (Math.abs(P[j].y - this.fy) > 0.34) this.fy = P[j].y; }
      }
    }
    let wx = 0, wz = 0;
    if (go) {
      const dx = tx - this.x, dz = tz - this.z, d = Math.hypot(dx, dz);
      if (d > 1e-3) {
        const st = Math.min(d, sp * dt);
        this.x += (dx / d) * st; this.z += (dz / d) * st;
        wx = (dx / d) * sp; wz = (dz / d) * sp;
      }
    }
    const k = Math.min(1, dt * 9);
    this.vx += (wx - this.vx) * k; this.vz += (wz - this.vz) * k;
    this.speed = Math.hypot(this.vx, this.vz);
    // face where it is going; if it is going nowhere, face you
    const want = this.speed > 0.4 ? Math.atan2(-this.vx, -this.vz) : Math.atan2(-(p.x - this.x), -(p.z - this.z));
    this.yaw += wrap(want - this.yaw) * Math.min(1, dt * (this.speed > 0.4 ? 7 : 3));
    this.settle();
  }
  // the floor under it and how much room there is above
  settle() {
    const s = this.nav.under(this.x, this.z, this.fy);
    if (s !== null) { this.fy = s; this.room = this.nav.room; }
  }

  // ------------------------------------------------------------------ body and legs
  animate(dt, sp) {
    const t = this.time, chase = this.state === 'chase' || this.state === 'catch';
    let ground = this.fy;
    const c = this.chunks.cell(Math.floor(this.x / CELL), Math.floor(this.z / CELL));
    if (c && c.wat[this.chunks.ci] > ground) ground = c.wat[this.chunks.ci];
    const hv = Math.max(0.7, Math.min(chase ? 1.45 : 1.25, this.room * 0.5));
    this.hover += (hv - this.hover) * Math.min(1, dt * 4);
    const bob = Math.sin(t * 2.3) * 0.05 + Math.sin(t * 5.1) * 0.02 + Math.abs(Math.sin(t * 8.5)) * 0.07 * Math.min(1, this.speed / 5);
    this.by += (ground + this.hover + bob - this.by) * Math.min(1, dt * 7);
    if (this.by > this.fy + this.room - 0.5) this.by = this.fy + this.room - 0.5;
    this.matBody.uniforms.uTime.value = t * (chase ? 1.9 : 1);
    this.matBody.uniforms.uWrithe.value += ((chase ? 0.18 : 0.12) - this.matBody.uniforms.uWrithe.value) * Math.min(1, dt * 3);
    this.core.position.set(this.x, this.by, this.z);
    this.core.rotation.set(Math.sin(t * 1.7) * 0.12 - Math.min(0.35, this.speed * 0.05), this.yaw, Math.sin(t * 2.9) * 0.1, 'YXZ');
    this.eye += ((chase ? 1 : 0) - this.eye) * Math.min(1, dt * (chase ? 14 : 2));
    for (const e of this.eyes) e.scale.setScalar(Math.max(0.0001, e.userData.r * this.eye * (1 + 0.15 * Math.sin(t * 9 + e.position.x * 40))));
    this.shadow.position.set(this.x, ground + 0.03, this.z);
    this.shadow.material.visible = this.by - ground < 2.2;

    // where the body will be in a moment: feet are thrown ahead of it
    const lead = Math.min(1.6, this.speed * 0.3), sl = this.speed > 0.05 ? lead / this.speed : 0;
    let fx = this.x + this.vx * sl, fz = this.z + this.vz * sl;
    if (!this.open(fx, this.by, fz)) { fx = this.x + this.vx * sl * 0.4; fz = this.z + this.vz * sl * 0.4; if (!this.open(fx, this.by, fz)) { fx = this.x; fz = this.z; } }
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const maxStep = this.speed > 3 ? 5 : 3;
    let stepping = 0;
    for (const L of this.legs) if (L.t < 1) stepping++;
    this.tickT -= dt;
    for (let i = 0; i < NLEG; i++) {
      const L = this.legs[i];
      // the hip, on the body's skin
      const hx = Math.sin(L.az) * 0.27, hz = -Math.cos(L.az) * 0.32, hy = Math.sin(L.el) * 0.16;
      L.hip.set(this.x + hx * cy + hz * sy, this.by + hy, this.z - hx * sy + hz * cy);
      if (L.t < 1) {
        L.t = Math.min(1, L.t + dt / L.dur);
        const e = L.t * L.t * (3 - 2 * L.t), up = Math.sin(Math.PI * L.t) * L.lift;
        L.foot.lerpVectors(L.a, L.b, e);
        L.foot.x += (L.n.x + L.nb.x) * 0.5 * up; L.foot.y += (L.n.y + L.nb.y) * 0.5 * up; L.foot.z += (L.n.z + L.nb.z) * 0.5 * up;
        if (L.t >= 1) {
          L.n.copy(L.nb); stepping--;
          if (this.tickT <= 0) { this.tickT = 0.05; this.events.push({ type: 'tick', x: L.foot.x, z: L.foot.z, v: Math.min(1, 0.35 + this.speed / 6) }); }
        }
      } else {
        // has the body left this foot behind?
        const ox = L.off.x * cy + L.off.z * sy, oz = -L.off.x * sy + L.off.z * cy;
        const drift = Math.hypot(L.foot.x - (fx + ox), L.foot.y - (this.by + L.off.y), L.foot.z - (fz + oz));
        const stretch = L.foot.distanceTo(L.hip) / L.len;
        const forced = stretch > 0.94;
        const twitch = this.speed < 0.3 && Math.random() < dt * 0.13;
        if (forced || twitch || ((drift > L.slack * L.len || stretch > 0.86) && stepping < maxStep && this.legs[(i + 1) % NLEG].t >= 1 && this.legs[(i + NLEG - 1) % NLEG].t >= 1)) {
          if (this.findFoot(L, fx, this.by, fz)) {
            L.a.copy(L.foot); L.t = 0; stepping++;
            L.dur = Math.max(0.085, 0.22 - this.speed * 0.022) * rnd(0.85, 1.2);
            L.lift = rnd(0.18, 0.4) + this.speed * 0.03;
            L.slack = rnd(0.28, 0.5);
          }
        }
      }
      this.solve(L, dt);
    }
    this.hang(dt, ground);
  }
  // the strands: two links each, verlet, dragged by the body and stopped by the floor
  hang(dt, ground) {
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), h = Math.min(dt, 0.034);
    for (const S of this.strands) {
      S.p[0].set(this.x + S.lx * cy + S.lz * sy, this.by + S.ly, this.z - S.lx * sy + S.lz * cy);
      for (let k = 1; k < 3; k++) {
        const p = S.p[k], q = S.q[k], vx = (p.x - q.x) * 0.9, vy = (p.y - q.y) * 0.9, vz = (p.z - q.z) * 0.9;
        q.copy(p);
        p.x += vx + Math.sin(this.time * 3.1 + S.lx * 40 + k) * 0.6 * h * h; p.y += vy - 7 * h * h; p.z += vz + Math.cos(this.time * 2.3 + S.lz * 40 + k) * 0.6 * h * h;
      }
      for (let it = 0; it < 2; it++) for (let k = 1; k < 3; k++) {
        const a = S.p[k - 1], b = S.p[k], d = this._k.subVectors(b, a), len = d.length() || 1e-4;
        b.copy(a).addScaledVector(d, S.seg / len);
        if (b.y < ground + 0.03) b.y = ground + 0.03;
      }
      this.bone(S.m[0], S.p[0], S.p[1], 0.7); this.bone(S.m[1], S.p[1], S.p[2], 1);
    }
  }

  // look for the next thing this leg can stand on, from where the body is about to be
  findFoot(L, ox, oy, oz) {
    const h = this.hit, cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    let best = -1e9, found = false;
    for (let k = 0; k < 7; k++) {
      const az = L.az + (k ? rnd(-0.5, 0.5) : 0);
      let el = L.el + (k ? rnd(-0.3, 0.3) : 0) - (k >= 3 ? 0.42 * (k - 2) : 0);   // nothing up there in reach: come down
      if (el < -1.35) el = -1.35;
      const ce = Math.cos(el), lx = Math.sin(az) * ce, lz = -Math.cos(az) * ce;
      const dx = lx * cy + lz * sy, dz = -lx * sy + lz * cy, dy = Math.sin(el);
      if (!this.ray(ox, oy, oz, dx, dy, dz, L.len * 0.9)) continue;
      const d = Math.hypot(h.x - ox, h.y - oy, h.z - oz);
      if (d < 0.4) continue;
      const score = -Math.abs(d / L.len - 0.62) - k * 0.08 + Math.random() * 0.1;
      if (score > best) {
        best = score; found = true;
        L.b.set(h.x + h.nx * 0.02, h.y + h.ny * 0.02, h.z + h.nz * 0.02); L.nb.set(h.nx, h.ny, h.nz);
      }
      if (found && k >= 2) break;
    }
    if (!found) return false;
    // remember where the foot is relative to the body, in the body's frame
    const wx = L.b.x - ox, wz = L.b.z - oz;
    L.off.set(wx * cy - wz * sy, L.b.y - oy, wx * sy + wz * cy);
    return true;
  }

  // two-bone IK from hip to foot; the knee goes wherever there is air for it
  solve(L, dt) {
    const hip = L.hip, d3 = this._d.subVectors(L.foot, hip);
    let d = d3.length();
    const reach = L.l1 + L.l2 - 0.02;
    if (d > reach) d = reach;                               // it cannot hold on: the foot drags
    if (d < Math.abs(L.l1 - L.l2) + 0.05) d = Math.abs(L.l1 - L.l2) + 0.05;
    d3.normalize();
    L.tip.copy(hip).addScaledVector(d3, d);
    const a = (L.l1 * L.l1 - L.l2 * L.l2 + d * d) / (2 * d), hgt = Math.sqrt(Math.max(0, L.l1 * L.l1 - a * a));
    // preferred bend: out from the body and away from whatever the foot is on
    const u = this._u.set(hip.x - this.x, 0, hip.z - this.z).normalize().multiplyScalar(0.5);
    u.x += L.n.x * 0.8; u.y += L.n.y * 0.8 + 0.35; u.z += L.n.z * 0.8;
    u.addScaledVector(d3, -u.dot(d3));
    if (u.lengthSq() < 1e-4) u.set(d3.z, 0, -d3.x);
    u.normalize();
    const w = this._w.crossVectors(d3, u), k = this._k;
    let best = 0, bs = 1e9;
    for (const p0 of POLES) {
      const th = p0 + L.bias;
      const cs = Math.cos(th) * hgt, sn = Math.sin(th) * hgt;
      k.copy(hip).addScaledVector(d3, a).addScaledVector(u, cs).addScaledVector(w, sn);
      let pen = this.open(k.x, k.y, k.z) ? 0 : 3;
      if (!this.open((k.x + hip.x) / 2, (k.y + hip.y) / 2, (k.z + hip.z) / 2)) pen += 1;
      if (!this.open((k.x + L.tip.x) / 2, (k.y + L.tip.y) / 2, (k.z + L.tip.z) / 2)) pen += 1;
      const s = pen * 10 + Math.abs(wrap(th - L.bias)) * 0.5 + Math.abs(wrap(th - L.theta)) * 0.5;
      if (s < bs) { bs = s; best = th; }
    }
    const turn = wrap(best - L.theta), lim = dt * 9;
    L.theta += Math.max(-lim, Math.min(lim, turn));
    const th = L.theta + Math.sin(this.time * L.tw + L.ph) * 0.05;
    const kx = Math.cos(th), kz = Math.sin(th);
    L.knee.copy(hip).addScaledVector(d3, a).addScaledVector(u, kx * hgt).addScaledVector(w, kz * hgt);
    // the shin is broken once more, back the other way; less so as the leg straightens
    const kk = -L.kink * Math.min(1, hgt / (0.3 * L.len) + 0.25);
    L.hock.lerpVectors(L.knee, L.tip, L.split).addScaledVector(u, kx * kk).addScaledVector(w, kz * kk);
    this.bone(L.m1, hip, L.knee, L.th);
    this.bone(L.m2, L.knee, L.hock, L.th);
    this.bone(L.m3, L.hock, L.tip, L.th);
    L.mk.position.copy(L.knee); L.mh.position.copy(L.hock);
  }
  bone(m, a, b, th) {
    const d = this._k.subVectors(b, a), len = d.length();
    m.position.copy(a);
    m.quaternion.setFromUnitVectors(UP, d.multiplyScalar(1 / Math.max(len, 1e-4)));
    m.scale.set(th, len, th);
  }

  // the last tenth of a second: it is on you
  lunge(dt, cam) {
    this.time += dt;
    const f = this._v.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const k = Math.min(1, dt * 30);
    this.x += (cam.position.x + f.x * 0.62 - this.x) * k; this.z += (cam.position.z + f.z * 0.62 - this.z) * k;
    this.by += (cam.position.y + f.y * 0.62 - 0.05 - this.by) * k;
    this.yaw = Math.atan2(-(cam.position.x - this.x), -(cam.position.z - this.z));
    this.eye = 1;
    this.core.position.set(this.x, this.by, this.z);
    this.core.rotation.set(0.2, this.yaw, Math.sin(this.time * 40) * 0.2, 'YXZ');
    this.matBody.uniforms.uTime.value = this.time * 3; this.matBody.uniforms.uWrithe.value = 0.24;
    for (const e of this.eyes) e.scale.setScalar(e.userData.r * 1.5);
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    for (const L of this.legs) {
      const hx = Math.sin(L.az) * 0.27, hz = -Math.cos(L.az) * 0.32;
      L.hip.set(this.x + hx * cy + hz * sy, this.by + Math.sin(L.el) * 0.16, this.z - hx * sy + hz * cy);
      this.solve(L, dt);
    }
  }
}
