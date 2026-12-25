// What the belts of the terminal carry (belts.js): a case every so often, trays, the one that goes round and round; and the strips of
// rubber they push through where a belt goes into a wall. Where everything is comes out of the time and the belt alone, so a
// thing that goes through a wall is there on the other side: `every` metres along a belt there is a place for one, and a hash says
// which places are taken. (g0: how far along the first point is, so that one belt goes on where the last one ends.) The
// strips hang, and swing. Only what is close to somebody is drawn, in two batches.
import * as THREE from 'three';
import { CELL, storeyAt } from './genlib.js';
import { makeDetailMaterial } from './materials.js';
import { INSTANCE_FLOATS } from './details.js';
import { MODELS } from './models-terminal.js';
import { compose, rotation } from './props.js';
import { makeRng, hash } from './rng.js';
import { pointAt } from './belts.js';

const FAR = 46, STRIPS_FAR = 30, MOST = 2600, STRIPS = 420;   // (m, m, parts, strips)
const KINDS = 14, SIZE = { case: [.46, .27, .7], big: [.52, .31, .78], tray: [.62, .44, .11] };
const TAKEN = { bag: .42, case: 1, tray: .7 };                 // how many of the places
const EASY = 3.2;                                              // how fast a strip falls back (rad/s)
const linear = (c) => [16, 8, 0].map((k) => ((c >> k & 255) / 255) ** 2.2);

function batch(uniforms, max) {
  const geo = new THREE.BoxGeometry(1, 1, 1), g = new THREE.InstancedBufferGeometry(), data = new Float32Array(max * INSTANCE_FLOATS);
  const buffer = new THREE.InstancedInterleavedBuffer(data, INSTANCE_FLOATS).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', geo.attributes.position); g.setAttribute('normal', geo.attributes.normal); g.setIndex(geo.index);
  let o = 0;
  for (const [k, n] of [['aOrigin', 3], ['aSize', 3], ['aRotation', 4], ['aFinish', 4], ['aLight', 4], ['aIncident', 4]]) { g.setAttribute(k, new THREE.InterleavedBufferAttribute(buffer, n, o)); o += n; }
  const mesh = new THREE.Mesh(g, makeDetailMaterial(uniforms, { curved: true }));
  mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.layers.enable(1); mesh.visible = false;
  return { mesh, data, n: 0, max, show() { g.instanceCount = this.n; buffer.clearUpdateRanges(); buffer.addUpdateRange(0, this.n * INSTANCE_FLOATS); buffer.needsUpdate = this.n > 0; mesh.visible = this.n > 0; } };
}
// the parts of one thing, once and for all
function parts(name, size, seed) {
  const out = [], r = makeRng(seed);
  const box = (x, y, z, w, h, d, colour, mat = 0, yaw = 0, pitch = 0) => out.push({ x, y, z, w, h, d, c: linear(colour), mat, q: rotation(yaw, pitch) });
  MODELS[name](...size, r, box, box);
  return out;
}

export class Cargo {
  constructor(scene, chunks, uniforms) {
    this.chunks = chunks; this.on = false; this.t = 0;
    this.bags = batch(uniforms, MOST); this.strips = batch(uniforms, STRIPS);
    scene.add(this.bags.mesh, this.strips.mesh);
    this.models = null; this.things = []; this.events = []; this.swing = new Map();
    this.o = {};
  }
  hide() { if (this.on) { this.bags.n = this.strips.n = 0; this.bags.show(); this.strips.show(); this.things.length = 0; this.swing.clear(); this.on = false; } }
  light(x, y, z) {
    const c = this.chunks.cell(Math.floor(x / CELL), Math.floor(z / CELL), y);
    if (!c?.lit) return .1;
    const i = this.chunks.ci, k = storeyAt(c, i, y, .3);
    return Math.max(.006, (k ? c.decks[k - 1] : c).lit[i] / 255);
  }
  // t: the time the shaders have (the rubber runs by it, and so do these)
  update(dt, t, p) {
    this.events.length = 0;
    if (!this.chunks.world?.cfg.belts) { this.hide(); return; }
    this.on = true;
    if (!this.models) this.models = { case: Array.from({ length: KINDS }, (_, k) => { const size = k % 3 ? SIZE.case : SIZE.big; return { size, parts: parts('case', size, 77 + k) }; }), tray: Array.from({ length: KINDS }, (_, k) => ({ size: SIZE.tray, parts: parts('tray', SIZE.tray, 177 + k) })) };
    const { things } = this, seen = new Set();
    things.length = 0; this.bags.n = 0;
    const near = (x, z) => Math.hypot(x - p.x, z - p.z);
    for (const c of this.chunks.map.values()) if (c.belts) for (const b of c.belts) {
      if (!b.every || seen.has(b.id)) continue;
      seen.add(b.id);
      this.run(b, t, p, near);
    }
    this.bags.show();
    p.ride.things = things;
    this.hang(dt, p, near);
  }
  run(b, t, p, near) {
    const { o } = this, moved = b.v * t;
    if (b.loop) {   // the one that goes round
      const s = (((b.g0 + moved) % b.len) + b.len) % b.len;
      this.put(b, s, hash(Math.round(b.g0 * 100), 5), near, p, t);
      return;
    }
    // places, by how far along they are from the beginning of the line of belts
    const from = b.g0 - moved, k0 = Math.ceil((from + .02) / b.every), k1 = Math.floor((from + b.len) / b.every);
    for (let k = k0; k <= k1; k++) {
      const h = hash(k, Math.round(b.v * 100), 31 + (b.kind === 'tray' ? Math.round(b.pts[0]) : 0));
      if ((h % 1000) / 1000 > TAKEN[b.kind]) continue;
      const s = k * b.every - from + (b.kind === 'tray' ? 0 : ((h >>> 10) % 100 / 100 - .5) * .3 * b.every);
      if (s < 0 || s > b.len) continue;
      pointAt(b, s, o);
      if (near(o.x, o.z) < FAR) this.put(b, s, h, near, p, t);
    }
  }
  put(b, s, h, near, p, t) {
    const { bags, o } = this;
    pointAt(b, s, o);
    const d = near(o.x, o.z);
    if (d > FAR) return;
    const tray = b.kind === 'tray', m = this.models[tray ? 'tray' : 'case'][h % KINDS], [w, th, hh] = m.size, flat = !tray && (h >>> 5) % 5 < 3;
    // (lying down or standing up, and never quite straight; a tray goes under at the end of its belt)
    const yaw = Math.atan2(-o.tz, o.tx) + ((h >>> 8) % 100 / 100 - .5) * (tray ? .12 : .9), turn = flat ? compose(rotation(yaw), rotation(0, Math.PI / 2)) : rotation(yaw), up = flat ? th / 2 + .01 : 0;
    const side = tray ? 0 : ((h >>> 16) % 100 / 100 - .5) * .22, x = o.x - o.tz * side, z = o.z + o.tx * side, y = o.y + .008, l = this.light(x, o.y + .3, z);
    if (d < 12) this.things.push({ x, y, z, r: tray ? .2 : .27, h: tray ? .12 : flat ? .3 : .7, tx: o.tx, tz: o.tz });
    if (bags.n + m.parts.length > bags.max) return;
    const [a, bb, c, e] = turn;
    for (const q of m.parts) {
      if (d > 24 && q.w * q.h + q.h * q.d + q.w * q.d < .03) continue;
      const u = 2 * (bb * (q.z) - c * (q.y - (flat ? hh / 2 : 0))), v = 2 * (c * q.x - a * q.z), W = 2 * (a * (q.y - (flat ? hh / 2 : 0)) - bb * q.x), Y = q.y - (flat ? hh / 2 : 0);
      this.part(bags, x + q.x + e * u + bb * W - c * v, y + up + Y + e * v + c * u - a * W, z + q.z + e * W + a * v - bb * u, q.w, q.h, q.d, compose(turn, q.q), q.c, q.mat, l, o.y);
    }
  }
  part(B, x, y, z, w, h, d, q, c, mat, l, floor) {
    const D = B.data, i = B.n++ * INSTANCE_FLOATS;
    D[i] = x; D[i + 1] = y; D[i + 2] = z; D[i + 3] = w; D[i + 4] = h; D[i + 5] = d; D[i + 6] = q[0]; D[i + 7] = q[1]; D[i + 8] = q[2]; D[i + 9] = q[3];
    D[i + 10] = c[0]; D[i + 11] = c[1]; D[i + 12] = c[2]; D[i + 13] = mat; D[i + 14] = l * .96; D[i + 15] = l; D[i + 16] = l * 1.04; D[i + 17] = 0; D[i + 18] = 0; D[i + 19] = .7; D[i + 20] = 0; D[i + 21] = floor - .3;
  }
  // The strips over a hole in a wall: pushed up by whatever goes under them, and falling back, a little late
  hang(dt, p, near) {
    const { strips, things, swing } = this;
    strips.n = 0;
    const body = p.ride.on ? { x: p.x, y: p.y, z: p.z, r: .42, h: .9, tx: p.vx, tz: p.vz } : null;
    for (const c of this.chunks.map.values()) if (c.flaps) for (const f of c.flaps) {
      const d = near(f.x, f.z);
      if (d > STRIPS_FAR) { swing.delete(f); continue; }
      const N = 7, W = 2 * f.half / N;
      let a = swing.get(f);
      if (!a) swing.set(f, (a = new Float32Array(N * 2)));
      const l = this.light(f.x - .3 * f.tx, f.y + .3, f.z - .3 * f.tz) * .5 + this.light(f.x + .3 * f.tx, f.y + .3, f.z + .3 * f.tz) * .5, yaw = Math.atan2(f.tx, f.tz);
      for (let k = 0; k < N; k++) {
        const u = (k - (N - 1) / 2) * W, x = f.x - f.tz * u, z = f.z + f.tx * u;
        let to = 0, pushed = false;
        for (const q of body ? [...things, body] : things) {
          if (Math.abs(q.y - f.y) > 1) continue;
          const on = (q.x - x) * f.tx + (q.z - z) * f.tz, off = -(q.x - x) * f.tz + (q.z - z) * f.tx;
          if (Math.abs(on) > q.r + .05 || Math.abs(off) > q.r + .04) continue;
          const way = Math.sign(q.tx * f.tx + q.tz * f.tz) || 1, high = Math.min(.96, q.h / f.h);
          to = way * Math.acos(Math.max(.05, 1 - high)) * Math.min(1, (q.r + .05 - Math.abs(on)) * 9); pushed = true;
        }
        const ang = a[k * 2], v = a[k * 2 + 1], acc = pushed ? (to - ang) * 260 - v * 24 : -Math.sin(ang) * EASY * EASY * 2.2 - v * 2.6;
        a[k * 2 + 1] = v + acc * dt; a[k * 2] = Math.max(-1.55, Math.min(1.55, ang + a[k * 2 + 1] * dt));
        if (strips.n >= strips.max) continue;
        const A = a[k * 2] + .015 * Math.sin(k * 2.3 + f.x), h = f.h - .02, sn = Math.sin(A), cs = Math.cos(A);
        this.part(strips, x + f.tx * sn * h / 2, f.y + f.h - cs * h / 2, z + f.tz * sn * h / 2, W * .985, h, .012, rotation(yaw, -A), k & 1 ? [.012, .0125, .0135] : [.016, .0165, .0175], 2, l, f.y - .3);
      }
    }
    strips.show();
  }
}
