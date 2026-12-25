// What lies about in the playground and moves if you touch it: balls that got out of their pits, and balloons, up against
// the ceiling with their strings hanging or down on the floor. The generator says where each one is (arch-play.js `toy`,
// sent along with its block as `toys`); from then on it is wherever it has been kicked to, for as long as the block
// is there. Only what is close to somebody, or still moving, costs anything.
import * as THREE from 'three';
import { CELL, storeyAt, floorOf, ceilOf } from './genlib.js';
import { makeDetailMaterial } from './materials.js';
import { INSTANCE_FLOATS } from './details.js';
import { ballMesh } from './ballpit.js';
import { COLOURS } from './balls.js';
import { RB } from './heap.js';

const BALLS = 1400, BALLOONS = 320, SPILT = 160;
const FAR = [30, 74];               // balls, balloons: drawn this far off (m)
const RUBBER = [[0.55, 0.05, 0.045], [0.62, 0.36, 0.03], [0.04, 0.15, 0.5], [0.07, 0.38, 0.12], [0.62, 0.17, 0.3], [0.68, 0.66, 0.6]];
const BIG = 0.145, TALL = 0.36;     // a balloon: its radius, how high it is
const STRING = 1.35;

// a balloon from its neck (y = 0) up, one unit across and one high
function skin() {
  const line = [[0.0, 0], [0.09, 0], [0.03, 0.045], [0.06, 0.1]];
  for (let k = 1; k <= 14; k++) { const t = k / 14, a = t * Math.PI; line.push([k === 14 ? 0 : 0.5 * Math.sin(a) ** 0.86 * (0.84 + 0.16 * t * 1.2) + 0.05 * (1 - t) ** 3, 0.1 + 0.9 * (0.5 - 0.5 * Math.cos(a * (0.93 + 0.07 * t)))]); }
  return new THREE.LatheGeometry(line.map(([x, y]) => new THREE.Vector2(x, y)), 18);
}
function batch(geo, uniforms, max) {
  const g = new THREE.InstancedBufferGeometry(), data = new Float32Array(max * INSTANCE_FLOATS), buffer = new THREE.InstancedInterleavedBuffer(data, INSTANCE_FLOATS).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', geo.attributes.position); g.setAttribute('normal', geo.attributes.normal); g.setIndex(geo.index);
  let o = 0;
  for (const [k, n] of [['aOrigin', 3], ['aSize', 3], ['aRotation', 4], ['aFinish', 4], ['aLight', 4], ['aIncident', 4]]) { g.setAttribute(k, new THREE.InterleavedBufferAttribute(buffer, n, o)); o += n; }
  const mesh = new THREE.Mesh(g, makeDetailMaterial(uniforms, { curved: true }));
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
  return { mesh, data, show(n) { g.instanceCount = n; buffer.clearUpdateRanges(); buffer.addUpdateRange(0, n * INSTANCE_FLOATS); buffer.needsUpdate = n > 0; mesh.visible = n > 0; } };
}

export class Toys {
  constructor(scene, chunks, uniforms) {
    this.chunks = chunks;
    this.balls = ballMesh(uniforms, BALLS + SPILT);
    this.skins = batch(skin(), uniforms, BALLOONS);
    this.strings = batch(new THREE.CylinderGeometry(0.5, 0.5, 1, 5), uniforms, BALLOONS);
    scene.add(this.balls.mesh, this.skins.mesh, this.strings.mesh);
    this.list = []; this.air = []; this.spilt = []; this.events = [];
    this.look = 0; this.run = -1; this.t = 0;
    this.balls.show(0); this.skins.show(0); this.strings.show(0);
  }
  clear() { this.list = []; this.air = []; this.spilt = []; this.look = 0; this.balls.show(0); this.skins.show(0); this.strings.show(0); }
  // which there are round here, nearest blocks first
  gather(p) {
    const near = [];
    for (const c of this.chunks.map.values()) if (c.toys?.length) { const d = Math.hypot(Math.max(0, Math.abs((c.bi + .5)*24 - p.x) - 12), Math.max(0, Math.abs((c.bj + .5)*24 - p.z) - 12)); if (d < FAR[1]) near.push([d, c]); }
    near.sort((a, b) => a[0] - b[0]);
    this.list = []; this.air = [];
    for (const [d, c] of near) {
      if (!c.things) {
        c.things = [];
        for (let k = 0; k < c.toys.length; k += 5) {
          const kind = c.toys[k + 3];
          if (kind > 2) continue;   // (skittles.js)
          c.things.push({ x: c.toys[k], y: c.toys[k + 1] + (kind === 0 ? RB : kind === 1 ? -TALL : 0), z: c.toys[k + 2], vx: 0, vy: 0, vz: 0, kind, colour: c.toys[k + 4], dx: 0, dz: 0, awake: false,
            seed: (k * .618 + c.bi * .37 + c.bj * .73) % 1, tilt: 0, tv: 0, mix: c.zone.mix, light: null });
        }
      }
      for (const t of c.things) if (t.kind) { if (this.air.length < BALLOONS) this.air.push(t); } else if (d < FAR[0] && this.list.length < BALLS) this.list.push(t);
    }
    this.fresh = true;
  }
  light(t) {
    const c = this.chunks.cell(Math.floor(t.x/CELL), Math.floor(t.z/CELL), t.y);
    if (!c?.lit) return .2;
    const i = this.chunks.ci, k = storeyAt(c, i, t.y, .4);
    return Math.max(.012, (k ? c.decks[k - 1] : c).lit[i]/255);
  }
  // balls thrown out of a pit at (x, y, z), hit at v m/s
  spill(x, y, z, v, mix) {
    for (let n = Math.min(34, Math.round(2.2*v)); n > 0; n--) {
      const a = Math.random()*2*Math.PI, r = .2 + .5*Math.random(), out = (.7 + 1.5*Math.random())*Math.min(2.4, .3*v);
      this.spilt.push({ x: x + r*Math.sin(a), y: y + .05, z: z + r*Math.cos(a), vx: out*Math.sin(a), vy: 1.4 + Math.random()*Math.min(4.2, .5*v), vz: out*Math.cos(a), kind: 0,
        colour: Math.floor(Math.random()*8), dx: 0, dz: 0, awake: true, seed: Math.random(), mix, light: null, spilt: true });
    }
    if (this.spilt.length > SPILT) this.spilt.splice(0, this.spilt.length - SPILT);
  }
  // one ball on the floor at (x, y, z), rolling (happenings.js)
  release(x, y, z, vx, vz) {
    const c = this.chunks.cell(Math.floor(x/CELL), Math.floor(z/CELL), y);
    this.spilt.push({ x, y: y + RB, z, vx, vy: 0, vz, kind: 0, colour: Math.floor(Math.random()*8), dx: 0, dz: 0, awake: true, seed: Math.random(), mix: c?.zone.mix || 0, light: null, spilt: true });
  }
  // balloons that somebody has just brushed past, or so you would think: k says how much they still move
  sway(list, dt, way, t, k) {
    for (const b of list) {
      const a = 1.5*k*Math.sin(1.7*t + 5*b.seed)*dt;
      b.vx += a*Math.sin(way); b.vz += a*Math.cos(way); b.vy -= .5*k*dt*Math.max(0, Math.sin(1.1*t + 9*b.seed));
      b.awake = true;
    }
  }
  update(dt, p) {
    this.events.length = 0;
    if (this.run !== this.chunks.run) { this.run = this.chunks.run; this.clear(); }
    this.t += dt;
    if ((this.look -= dt) <= 0) { this.look = .5; this.gather(p); }
    const pace = Math.hypot(p.vx, p.vz);
    let moved = this.fresh;
    this.fresh = false;
    for (const L of [this.list, this.spilt]) for (const t of L) {
      const dx = t.x - p.x, dz = t.z - p.z, d2 = dx*dx + dz*dz;
      if (d2 < .09 && Math.abs(t.y - p.y - .1) < .3 && !p.slide.on && pace > .15) {   // under somebody's feet
        const d = Math.sqrt(d2) || .01, k = pace*(.7 + .8*Math.random());
        t.vx = dx/d*k*.6 + p.vx*.7; t.vz = dz/d*k*.6 + p.vz*.7; t.vy = Math.max(t.vy, .25*k*Math.random());
        t.x = p.x + dx/d*.31; t.z = p.z + dz/d*.31;
        if (!t.awake) this.events.push({ type: 'tock', v: Math.min(1, pace/4) });
        t.awake = true;
      }
      if (t.awake) { this.roll(dt, t); moved = true; }
    }
    if (this.spilt.some((t) => t.gone)) this.spilt = this.spilt.filter((t) => !t.gone);
    if (moved) {
      const D = this.balls.data;
      let o = 0;
      for (const L of [this.list, this.spilt]) for (const t of L) {
        const c = COLOURS[t.mix || 0][t.colour];
        const l = t.light === null || t.awake ? (t.light = this.light(t)) : t.light;
        D[o++] = t.x; D[o++] = t.y; D[o++] = t.z; D[o++] = t.dx; D[o++] = 0; D[o++] = t.dz;
        D[o++] = c[0]; D[o++] = c[1]; D[o++] = c[2]; D[o++] = .45; D[o++] = l; D[o++] = l; D[o++] = l; D[o++] = 0; D[o++] = t.seed;
      }
      this.balls.show(this.list.length + this.spilt.length);
    }
    this.float(dt, p, pace);
  }
  // the floor and the ceiling a thing at (x, y, z) has, and whether that floor is balls
  room(x, y, z) {
    const c = this.chunks.cell(Math.floor(x/CELL), Math.floor(z/CELL), y);
    if (!c) return null;
    const i = this.chunks.ci;
    if (c.F[i] > 5000) return null;
    const k = storeyAt(c, i, y, .06), r = this._r || (this._r = {});
    r.f = floorOf(c, i, k); r.c = ceilOf(c, i, k); r.pit = !k && !!c.bal && c.bal[i] > r.f;
    if (r.pit) r.f = c.bal[i];
    if (c.wat[i] > r.f && !k) r.f = c.wat[i];
    return r;
  }
  roll(dt, t) {
    const h = Math.min(dt, .033);
    let r = this.room(t.x + t.vx*h, t.y - RB, t.z);
    if (!r || r.f > t.y - RB + .06) t.vx *= -.5; else { t.x += t.vx*h; t.dx += t.vx*h; }
    r = this.room(t.x, t.y - RB, t.z + t.vz*h);
    if (!r || r.f > t.y - RB + .06) t.vz *= -.5; else { t.z += t.vz*h; t.dz += t.vz*h; }
    r = this.room(t.x, t.y - RB, t.z);
    if (!r) { t.awake = false; return; }
    t.vy -= 9.81*h; t.y += t.vy*h;
    if (t.y <= r.f + RB) {
      t.y = r.f + RB;
      if (r.pit) { if (t.spilt) t.gone = true; t.vx = t.vz = t.vy = 0; t.awake = false; return; }
      if (t.vy < -.7) { this.events.push({ type: 'tock', v: Math.min(1, -t.vy/6)*.7 }); t.vy *= -.52; const k = .8; t.vx *= k; t.vz *= k; }
      else { t.vy = 0; const k = Math.exp(-h*.9); t.vx *= k; t.vz *= k; if (t.vx*t.vx + t.vz*t.vz < .0025) { t.vx = t.vz = 0; t.awake = false; } }
    }
  }
  float(dt, p, pace) {
    const A = this.skins.data, S = this.strings.data, eye = p.eyeY();
    let o = 0, s = 0, n = 0, m = 0;
    for (const t of this.air) {
      const up = t.kind === 1, mid = t.y + TALL/2, dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz);
      // somebody walking through, or by, or through the string: it goes with the air they push
      if (d < .75 && mid + .2 > p.y && mid - (up ? STRING : .2) < eye + .3) {
        const direct = mid < eye + .3, k = (direct ? 5 : 1.6)*(1 - d/.75)*(.3 + pace);
        t.vx += dt*(dx/(d + .05)*k*2 + p.vx*k*.5); t.vz += dt*(dz/(d + .05)*k*2 + p.vz*k*.5); t.vy += dt*k*(direct ? (up ? -1.2 : 1.6) : -.8);
        if (direct && d < .4 && t.quiet > .8) { this.events.push({ type: 'squeak', v: Math.min(1, .3 + pace/4) }); t.quiet = 0; }
        t.awake = true;
      }
      t.quiet = (t.quiet || 0) + dt;
      if (t.awake) {
        const h = Math.min(dt, .033), drag = Math.exp(-h*2.1);
        t.vy += h*(up ? 1.1 : -1.5); t.vx *= drag; t.vz *= drag; t.vy *= Math.exp(-h*2.6);
        let r = this.room(t.x + t.vx*h + Math.sign(t.vx)*BIG, mid, t.z);
        if (!r || r.f > mid || r.c < mid) t.vx *= -.4; else t.x += t.vx*h;
        r = this.room(t.x, mid, t.z + t.vz*h + Math.sign(t.vz)*BIG);
        if (!r || r.f > mid || r.c < mid) t.vz *= -.4; else t.z += t.vz*h;
        t.y += t.vy*h;
        r = this.room(t.x, t.y + TALL/2, t.z);
        if (r) { if (t.y + TALL > r.c) { t.y = r.c - TALL; t.vy = Math.min(0, t.vy)*.3; } if (t.y < r.f) { t.y = r.f; t.vy = Math.max(0, -t.vy)*.4; } }
        t.light = null;
        if (Math.hypot(t.vx, t.vz) + Math.abs(t.vy) < .02 && d > 1) t.awake = false;
      }
      if (t.light === null) t.light = this.light({ x: t.x, y: up ? t.y - .5 : t.y + .1, z: t.z });
      // leaning into the way it goes; one on the floor lies over on its side
      const v = Math.hypot(t.vx, t.vz), want = Math.min(.5, v*.35) + (up ? .02*Math.sin(this.t*.6 + 9*t.seed) : 1.15), a = v > .03 ? Math.atan2(t.vx, t.vz) : t.a ?? t.seed*6.283;
      t.a = a; t.tilt += (want - t.tilt)*Math.min(1, dt*3 + (t.set ? 0 : 1)); t.set = true;
      const sn = Math.sin(t.tilt/2), ax = Math.cos(a)*sn, az = -Math.sin(a)*sn, qw = Math.cos(t.tilt/2), c = RUBBER[t.colour], l = t.light;
      const y = up ? t.y : t.y + .11;
      A[o] = t.x; A[o + 1] = y; A[o + 2] = t.z; A[o + 3] = 2*BIG; A[o + 4] = TALL; A[o + 5] = 2*BIG; A[o + 6] = ax; A[o + 7] = 0; A[o + 8] = az; A[o + 9] = qw;
      A[o + 10] = c[0]; A[o + 11] = c[1]; A[o + 12] = c[2]; A[o + 13] = 2; A[o + 14] = A[o + 15] = A[o + 16] = l*1.25; A[o + 17] = 0; A[o + 18] = 0; A[o + 19] = .8; A[o + 20] = 0; A[o + 21] = -1e4;
      o += INSTANCE_FLOATS; n++;
      if (up && d < 30) {   // the string, trailing
        const q = -Math.min(.6, v*.5) + .035*Math.sin(this.t*.9 + 5*t.seed), sq = Math.sin(q/2), sx = Math.cos(a)*sq, sz = -Math.sin(a)*sq, sw = Math.cos(q/2);
        S[s] = t.x - Math.sin(a)*Math.sin(q)*STRING/2; S[s + 1] = y - Math.cos(q)*STRING/2; S[s + 2] = t.z - Math.cos(a)*Math.sin(q)*STRING/2; S[s + 3] = S[s + 5] = .004; S[s + 4] = STRING;
        S[s + 6] = sx; S[s + 7] = 0; S[s + 8] = sz; S[s + 9] = sw; S[s + 10] = S[s + 11] = S[s + 12] = .62; S[s + 13] = 0; S[s + 14] = S[s + 15] = S[s + 16] = l; S[s + 17] = 0; S[s + 18] = 0; S[s + 19] = 1; S[s + 20] = 0; S[s + 21] = -1e4;
        s += INSTANCE_FLOATS; m++;
      }
    }
    this.skins.show(n); this.strings.show(m);
  }
}
