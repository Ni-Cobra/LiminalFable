// What is loose in the bowling alleys of the sports centre (arch-sports.js `alley`): the pins, and the balls lying about. The
// generator says where each stands or lies (`toys`, kinds PIN and BOWL); from then on it is wherever it has been knocked to, for as
// long as the block is there. A ball weighs seven kilos: whoever walks into one shoves it aside, and it stops after a few metres (nobody bowls here;
// only the one that comes back by itself, happenings.js `bowl`, goes all the way).
// The pins are lit, and seen from the shoes; so they are drawn from as far as anything is. Only what moves costs anything.
import * as THREE from 'three';
import { CELL, storeyAt, floorOf, ceilOf } from './genlib.js';
import { makeDetailMaterial } from './materials.js';
import { INSTANCE_FLOATS } from './details.js';

export const PIN = 3, BOWL = 4;
const PINS = 400, BALLS = 40, FAR = [112, 30];     // the most of each that are drawn, and how far off: in an alley, and from anywhere else (m)
const TALL = .381, WIDE = .061, R = .108;    // a pin, how thick it is; a ball (m)
const DRAG = [.045, .6];                     // what is taken of a ball's speed (1/s): of one that rolls by itself, and of one that was walked into
const NEAR = .09 * 2 + R;                    // a ball this near the middle of a pin has it, or nearly (m)
const COLOURS = [[.03, .035, .05], [.13, .02, .025], [.025, .07, .045], [.02, .022, .028], [.2, .1, .02], [.03, .05, .14]];

const PROFILE = [[0, 0], [.026, 0], [.031, .012], [.05, .07], [.0605, .114], [.057, .16], [.04, .21], [.0235, .254], [.0228, .262], [.027, .3], [.0325, .335], [.029, .362], [.017, .377], [0, .381]];
function turned(line, n) {
  const curve = new THREE.CatmullRomCurve3(line.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal'), pts = curve.getPoints(n + 3);
  return new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(Math.max(0, p.x), p.y - TALL/2)), n);
}
function batch(geo, uniforms, max, o) {
  const g = new THREE.InstancedBufferGeometry(), data = new Float32Array(max*INSTANCE_FLOATS), buffer = new THREE.InstancedInterleavedBuffer(data, INSTANCE_FLOATS).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', geo.attributes.position); g.setAttribute('normal', geo.attributes.normal); g.setIndex(geo.index);
  let at = 0;
  for (const [k, n] of [['aOrigin', 3], ['aSize', 3], ['aRotation', 4], ['aFinish', 4], ['aLight', 4], ['aIncident', 4]]) { g.setAttribute(k, new THREE.InterleavedBufferAttribute(buffer, n, at)); at += n; }
  const mesh = new THREE.Mesh(g, makeDetailMaterial(uniforms, { curved: true, ...o }));
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; 
  g.instanceCount = 0; mesh.visible = false;
  return { mesh, data, show(n) { g.instanceCount = n; buffer.clearUpdateRanges(); buffer.addUpdateRange(0, n*INSTANCE_FLOATS); buffer.needsUpdate = n > 0; mesh.visible = n > 0; } };
}

export class Skittles {
  constructor(scene, chunks, uniforms) {
    this.chunks = chunks;
    this.wood = batch(turned(PROFILE, 11), uniforms, PINS);
    this.neck = batch(turned([[.0265, .225], [.0275, .236], [.0262, .247], [.0247, .258], [.0258, .272], [.0268, .283]].map(([x, y]) => [x + .0012, y]), 9), uniforms, PINS);
    this.balls = batch(new THREE.SphereGeometry(.5, 24, 16), uniforms, BALLS, { ball: true });
    this.materials = [this.wood, this.balls].map((b) => b.mesh.material);
    scene.add(this.wood.mesh, this.neck.mesh, this.balls.mesh);
    this.pins = []; this.bowls = []; this.extra = []; this.events = [];
    this.clack = 0;   // (s until another pin may be heard: ten at once are one crash)
    this.look = 0; this.run = -1; this.fresh = false; this.room = { f: 0, c: 0, lit: 1 };
  }
  clear() { this.pins = []; this.bowls = []; this.extra = []; this.look = 0; this.fresh = true; }
  gather(p) {
    const pins = [], bowls = this.extra.slice(), near = [], home = this.chunks.get(Math.floor(p.x/24), Math.floor(p.z/24)), far = FAR[home?.zone.arch === 'alley' ? 0 : 1];
    for (const c of this.chunks.map.values()) if (c.toys?.length) {
      const d = Math.hypot(Math.max(0, Math.abs((c.bi + .5)*24 - p.x) - 12), Math.max(0, Math.abs((c.bj + .5)*24 - p.z) - 12));
      if (d < far) near.push([d, c]);
    }
    near.sort((a, b) => a[0] - b[0]);
    for (const [, c] of near) {
      if (!c.skittles) {
        c.skittles = [];
        for (let k = 0; k < c.toys.length; k += 5) {
          const kind = c.toys[k + 3];
          if (kind >= PIN) c.skittles.push({ kind, x: c.toys[k], y: c.toys[k + 1], z: c.toys[k + 2], colour: c.toys[k + 4], vx: 0, vy: 0, vz: 0, a: 0, w: 0, way: 0, turn: 0, awake: false, q: [0, 0, 0, 1], l: null });
        }
      }
      for (const t of c.skittles) if (t.kind === PIN) { if (pins.length < PINS) pins.push(t); } else if (bowls.length < BALLS) bowls.push(t);
    }
    if (pins.length !== this.pins.length || bowls.length !== this.bowls.length || pins[0] !== this.pins[0]) this.fresh = true;
    this.pins = pins; this.bowls = bowls;
    // (close to, in the polish of the boards as well)
    const close = pins.some((t) => Math.abs(t.x - p.x) + Math.abs(t.z - p.z) < 16);
    for (const b of [this.wood, this.neck]) if (close) b.mesh.layers.enable(1); else b.mesh.layers.disable(1);
  }
  // the floor, the ceiling and the light at a point
  at(x, y, z) {
    const c = this.chunks.cell(Math.floor(x/CELL), Math.floor(z/CELL), y + .3);
    if (!c) return null;
    const i = this.chunks.ci;
    if (c.F[i] > 5000) return null;
    const k = storeyAt(c, i, y, .1), r = this.room;
    r.f = floorOf(c, i, k); r.c = ceilOf(c, i, k); r.lit = Math.max(.01, ((k ? c.decks[k - 1] : c).lit?.[i] ?? 60)/255);
    return r;
  }
  // a ball rolling by itself (happenings.js)
  release(x, y, z, vx, vz) { const t = { kind: BOWL, x, y, z, colour: 3, vx, vy: 0, vz, awake: true, q: [0, 0, 0, 1], l: null }; this.extra.push(t); this.bowls.push(t); this.fresh = true; return t; }
  say(ev) { if (this.clack > 0) return; this.clack = .055; this.events.push(ev); }
  // something has hit it, going (vx, vz)
  hit(t, dx, dz, v) {
    if (t.a > 1 || v < .25) return false;
    t.way = Math.atan2(dx, dz); t.w = Math.max(t.w, 1.6 + 2.1*Math.min(v, 6)*(.7 + .5*Math.random())); t.vx = dx*v*.55; t.vz = dz*v*.55; if (v > 3) t.vy = .35*v*Math.random();
    t.awake = true;
    this.say({ type: 'pin', x: t.x, y: t.y + .2, z: t.z, v: Math.min(1, .3 + v/6) });
    return true;
  }
  update(dt, p) {
    this.events.length = 0; this.clack = Math.max(0, this.clack - dt);
    if (this.run !== this.chunks.run) { this.run = this.chunks.run; this.clear(); }
    if ((this.look -= dt) <= 0) { this.look = .6; this.gather(p); }
    if (!this.pins.length && !this.bowls.length) { if (this.fresh) this.draw(); return; }
    let moved = this.fresh;
    const pace = Math.hypot(p.vx, p.vz), foot = p.y;
    for (const t of this.bowls) {
      const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz);
      if (d < .36 && pace > .4 && Math.abs(t.y - foot) < .4 && dx*p.vx + dz*p.vz > 0) {
        // walked into, it goes the way they were going, and a little off to its own side
        const v = pace*(.4 + .15*Math.random()), k = .16, l = Math.hypot(p.vx/pace + k*dx/d, p.vz/pace + k*dz/d) || 1;
        t.vx = v*(p.vx/pace + k*dx/d)/l; t.vz = v*(p.vz/pace + k*dz/d)/l;
        if (!t.awake) this.events.push({ type: 'knock', x: t.x, y: t.y, z: t.z, v: Math.min(1, v/6) });
        t.awake = true; t.drag = DRAG[1];
      }
      if (t.awake) { this.roll(dt, t); moved = true; }
    }
    for (const t of this.pins) {
      if (!t.awake && Math.abs(t.x - p.x) < .4 && Math.abs(t.z - p.z) < .4 && Math.abs(t.y - foot) < .4 && pace > .3) {
        const dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz) || .01;
        if (d < .36 && t.a < 1) this.hit(t, dx/d*.5 + p.vx/pace*.5, dz/d*.5 + p.vz/pace*.5, .6*pace);
        else if (d < .3) { t.vx = p.vx*.7 + dx/d*.4; t.vz = p.vz*.7 + dz/d*.4; t.turn = 4*Math.random() - 2; t.awake = true; this.say({ type: 'pin', x: t.x, y: t.y, z: t.z, v: .35 }); }
      }
      if (t.awake) { this.topple(dt, t); moved = true; }
    }
    if (moved) this.draw();
  }
  roll(dt, t) {
    const n = Math.max(1, Math.ceil(dt*120)), h = dt/n;
    for (let k = 0; k < n; k++) {
      const v = Math.hypot(t.vx, t.vz), stop = (a, b) => { const r = this.at(a, t.y, b); return !r || r.f > t.y + .06; };
      if (stop(t.x + t.vx*h + Math.sign(t.vx)*R, t.z)) { if (Math.abs(t.vx) > .5) this.events.push({ type: 'knock', x: t.x, y: t.y, z: t.z, v: Math.min(1, Math.abs(t.vx)/5) }); t.vx *= -.35; } else t.x += t.vx*h;
      if (stop(t.x, t.z + t.vz*h + Math.sign(t.vz)*R)) { if (Math.abs(t.vz) > .5) this.events.push({ type: 'knock', x: t.x, y: t.y, z: t.z, v: Math.min(1, Math.abs(t.vz)/5) }); t.vz *= -.35; } else t.z += t.vz*h;
      const r = this.at(t.x, t.y, t.z);
      if (!r) { t.awake = false; return; }
      t.vy -= 9.81*h; t.y += t.vy*h;
      if (t.y <= r.f) { if (t.vy < -1) this.events.push({ type: 'knock', x: t.x, y: t.y, z: t.z, v: .5 }); t.y = r.f; t.vy = 0; }
      const e = Math.exp(-h*(t.drag ?? DRAG[0]))*(v < .4 ? 1 - h : 1); t.vx *= e; t.vz *= e;
      if (v > 1e-4) {   // which way round it is by now
        const a = v*h/R/2, s = Math.sin(a), qx = t.vz/v*s, qz = -t.vx/v*s, qw = Math.cos(a), [x, y, z, w] = t.q;
        t.q = [qw*x + qx*w - qz*y, qw*y + qz*x - qx*z, qw*z + qz*w + qx*y, qw*w - qx*x - qz*z];
        const l = Math.hypot(...t.q); for (let i = 0; i < 4; i++) t.q[i] /= l;
      }
      for (const q of this.pins) if (Math.abs(q.x - t.x) < NEAR && Math.abs(q.z - t.z) < NEAR && Math.abs(q.y - t.y) < .3 && q.a < .6 && !(q.w > 2)) {
        const dx = q.x - t.x, dz = q.z - t.z, d = Math.hypot(dx, dz) || .01;
        if (d < R + WIDE && this.hit(q, .7*dx/d + .3*t.vx/(v || 1), .7*dz/d + .3*t.vz/(v || 1), v*1.05)) { t.vx = t.vx*.95 - dx/d*.05*v; t.vz = t.vz*.95 - dz/d*.05*v; }
      }
      if (v < .06 && t.y === r.f) { t.vx = t.vz = 0; t.awake = false; return; }
    }
    // (heard for as long as it goes)
    const v = Math.hypot(t.vx, t.vz);
    if (v > .3 && (t.hum = (t.hum ?? 0) - dt) <= 0) { t.hum = .17; this.events.push({ type: 'roll', x: t.x, y: t.y, z: t.z, v: Math.min(1, v/5) }); }
  }
  topple(dt, t) {
    const h = Math.min(dt, .033);
    if (t.a < 1.45 && (t.w > 0 || t.a > .1)) {
      t.w += h*(24*Math.sin(t.a) - (t.a < .1 ? 2.5 : 0)); t.a += t.w*h;
      if (t.a < 0 || (t.w <= 0 && t.a < .1)) { t.a = Math.max(0, t.a - h*.3); if (t.w <= 0) { t.a = t.w = 0; } }
      const s = Math.sin(t.way), c = Math.cos(t.way), out = TALL*Math.sin(t.a);
      if (t.a > .25) for (const q of this.pins) if (q !== t && q.a < .3 && !(q.w > 0) && Math.abs(q.x - t.x) < .55 && Math.abs(q.z - t.z) < .55 && Math.abs(q.y - t.y) < .2) {
        const dx = q.x - t.x, dz = q.z - t.z, along = dx*s + dz*c, off = Math.abs(dx*c - dz*s);
        if (along > 0 && along < out + WIDE && off < 2*WIDE) this.hit(q, .8*s + .4*(Math.random() - .5), .8*c + .4*(Math.random() - .5), .9 + .25*t.w);
      }
      if (t.a >= 1.45) { t.a = Math.PI/2 - .02; t.w = 0; t.turn = 6*Math.random() - 3; this.say({ type: 'pin', x: t.x, y: t.y, z: t.z, v: .4 }); }
    }
    const go = (a, b) => { const r = this.at(a, t.y, b); return r && r.f < t.y + .1; };
    if (go(t.x + t.vx*h, t.z)) t.x += t.vx*h; else t.vx *= -.4;
    if (go(t.x, t.z + t.vz*h)) t.z += t.vz*h; else t.vz *= -.4;
    const r = this.at(t.x, t.y, t.z);
    if (r) { t.vy -= 9.81*h; t.y += t.vy*h; if (t.y < r.f) { t.y = r.f; t.vy = t.vy < -1 ? -.3*t.vy : 0; } }
    const k = Math.exp(-h*(t.a > 1 ? 2.2 : 4)); t.vx *= k; t.vz *= k; t.turn = (t.turn || 0)*Math.exp(-h*2.4); if (t.a > 1) t.way += t.turn*h;
    if (Math.hypot(t.vx, t.vz) < .04 && t.w === 0 && Math.abs(t.turn) < .1 && r && t.y === r.f && (t.a === 0 || t.a > 1)) { t.awake = false; t.vx = t.vz = t.vy = 0; }
  }
  draw() {
    this.fresh = false;
    const A = this.wood.data, N = this.neck.data, D = this.balls.data;
    let o = 0, d = 0;
    const light = (t) => { if (t.l === null || t.awake) t.l = this.at(t.x, t.y, t.z)?.lit ?? .1; return t.l; };
    const put = (T, at, x, y, z, s, q, c, mat, l) => {
      T[at] = x; T[at + 1] = y; T[at + 2] = z; T[at + 3] = T[at + 4] = T[at + 5] = s; T[at + 6] = q[0]; T[at + 7] = q[1]; T[at + 8] = q[2]; T[at + 9] = q[3];
      T[at + 10] = c[0]; T[at + 11] = c[1]; T[at + 12] = c[2]; T[at + 13] = mat; T[at + 14] = T[at + 15] = T[at + 16] = l; T[at + 17] = 0; T[at + 18] = 0; T[at + 19] = .8; T[at + 20] = .25; T[at + 21] = -1e4;
    };
    for (const t of this.pins) {
      const s = Math.sin(t.a/2), q = [Math.cos(t.way)*s, 0, -Math.sin(t.way)*s, Math.cos(t.a/2)], l = 1.25*light(t);
      // (it goes over the edge of its foot, and lies on its belly)
      const up = Math.cos(t.a)*TALL/2 + Math.sin(t.a)*.045, out = Math.sin(t.a)*TALL/2, x = t.x + Math.sin(t.way)*out, z = t.z + Math.cos(t.way)*out;
      put(A, o, x, t.y + up, z, 1, q, [.78, .76, .69], 0, l); put(N, o, x, t.y + up, z, 1, q, [.55, .03, .025], 0, l); o += INSTANCE_FLOATS;
    }
    for (const t of this.bowls) { put(D, d, t.x, t.y + R, t.z, 2*R, t.q, COLOURS[t.colour] || COLOURS[0], 25, light(t)); d += INSTANCE_FLOATS; }
    this.wood.show(o/INSTANCE_FLOATS); this.neck.show(o/INSTANCE_FLOATS); this.balls.show(d/INSTANCE_FLOATS);
  }
}
