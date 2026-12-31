// What gives when somebody walks into it: a swivel chair rolls off and turns, a bin goes over and rolls, a shoe is kicked aside, a rail of
// coats is pushed on. Which things do, and how each goes, is GIVES in props.js; the worker marks them as it fits a block out
// (details.js), and until they are touched they are nothing but instances in the batches of their block, and cells as solid as any furniture.
//
// Touched, a thing is taken out of its batch (its instances are written over with nothing), its cells are floor again, and it is
// one of the few that are awake: moved here, drawn here. In a second or two it lies still, and goes back into its batch where
// it is now. So there is no work for what does not move, no draw call more once it rests, and it stays where it went for as long as its
// block is there. Nothing here can stop, lift or throw anybody: a body goes through what will not give way, a little slower for it.
import * as THREE from 'three';
import { INSTANCE_FLOATS as N } from './details.js';
import { PROP_FLOATS as P } from './crafted.js';
import { CELL, storeyAt } from './genlib.js';
import { moving } from './instances.js';
import { roomAt } from './places.js';
import { GIVES, GIVING, HEAD, ROLL, TIP, SKID, SHOVE, BALL, SWAY } from './props.js';

export const MOST = 12;                        // awake at once; a thing touched beyond that stays as it was
const PARTS = [1100, 700, 260];                // ... and of how many boxes, rods and balls in all
const NEAR = 7, LOOK = .4, TIRED = 6;          // looked for this far off (m), this often (s); after this long awake a thing is slowed until it rests (s)
const FEET = .2, BODY = .3, G = 9.81;          // how wide somebody is at the shoes, and above them (m)
const TOP = 3;                                 // the fastest anything goes, whoever hit it (m/s)
const BLANK = new Float32Array(N);

// Write instance i of a batch: `from`, 22 numbers beginning at o. (Its array went when it was uploaded: an empty one stands in
// until the few that have changed are on the GPU, instances.js lets go of it again)
function write(buffer, i, from, o) {
  if (!buffer.array) buffer.array = new Float32Array(buffer.count * N);
  for (let k = 0; k < N; k++) buffer.array[i * N + k] = from[o + k];
  buffer.addUpdateRange(i * N, N); buffer.needsUpdate = true;
}

export class Loose {
  constructor(scene, chunks) {
    this.chunks = chunks;
    const { dies, materials } = chunks.instances;
    this.sets = [0, 1, 5].map((k, i) => moving(dies[k], materials[k], PARTS[i]));
    for (const s of this.sets) scene.add(s.mesh);
    this.near = []; this.awake = []; this.events = [];
    this.look = this.now = 0; this.run = -1; this.shown = false; this.quiet = 0;
    this.r = {}; this.f = { x: 0, z: 0, s: 0, c: 1, w: 0, d: 0 }; this.g = { gap: 0, x: 0, z: 0 }; this.q = new Float64Array(7);
  }
  clear() { this.near.length = this.awake.length = 0; this.look = 0; }

  // ---- which there are
  things(c) {
    const out = c.loose = [];
    for (let k = 0, at = 0; k < c.gives.length; k += HEAD) {
      const [kind, x, y, z, yaw, w, d, cx, cz, cw, cd, h, floor, n] = c.gives.subarray(k, k + HEAD), g = GIVES[GIVING[kind]];
      out.push({ c, g, at, n, x0: x, y0: y, z0: z, yaw, w, d, cells: cw ? [cx, cz, cw, cd] : null, h, floor, far: Math.hypot(w, d) + BODY + .9,
        x, y, z, vx: 0, vy: 0, vz: 0, turn: 0, spin: 0, a: 0, av: 0, way: 0, dx: 0, dz: 0, roll: null, down: false, air: false, awake: false, age: 0, lit: null, said: 0, touch: 0, shade: 1, set: false, knock: 0 });
      at += n;
    }
    return out;
  }
  gather(p, m) {
    const { near } = this; near.length = 0;
    this.awake = this.awake.filter((t) => !t.c.gone);
    for (const who of m ? [p, m] : [p]) for (const c of this.chunks.map.values()) {
      if (!c.gives?.length || Math.max(Math.abs((c.bi + .5) * 24 - who.x), Math.abs((c.bj + .5) * 24 - who.z)) > 12 + NEAR) continue;
      for (const t of c.loose || this.things(c)) if (Math.abs(t.x - who.x) < NEAR && Math.abs(t.z - who.z) < NEAR && Math.abs(t.y - who.y) < 3 && !near.includes(t)) near.push(t);
    }
  }
  room(x, y, z) { return roomAt(this.chunks, x, y, z, this.r, .1); }
  say(t, v, type = t.g.sound) {
    if (this.quiet > 0 || t.said > 0 || v < .08) return;
    this.quiet = .04; t.said = .09;
    this.events.push({ type, x: t.x, y: t.y + .2, z: t.z, v: Math.min(1, v) });
  }

  // ---- the shape somebody meets: a box on the floor, or what has fallen over, along the way it lies
  // (solid: while it still has cells, those are what they meet)
  // (`on`: it stands on a piece of furniture, and what somebody meets is that)
  frame(t, solid = false) {
    const { f } = this;
    if (solid && t.cells) { const [x, z, w, d] = t.cells; f.s = 0; f.c = 1; f.x = (x + w / 2) * CELL; f.z = (z + d / 2) * CELL; f.w = w * CELL / 2; f.d = d * CELL / 2; }
    else if (t.g.way === TIP && t.a > .7) {
      const l = t.g.high / 2; f.s = Math.sin(t.way); f.c = Math.cos(t.way); f.x = t.x + f.s * (t.g.foot + l); f.z = t.z + f.c * (t.g.foot + l); f.w = Math.max(t.g.foot, t.g.side ? t.d : t.g.flat ? t.w : 0); f.d = l;
    } else { const a = t.yaw + t.turn; f.s = Math.sin(a); f.c = Math.cos(a); f.x = t.x; f.z = t.z; f.w = t.w; f.d = t.d; }
    return f;
  }
  // how far (x, z) is from that, and which way it lies from there (into g)
  gap(t, x, z) {
    const f = this.frame(t, true), { g } = this, dx = x - f.x, dz = z - f.z, u = dx * f.c - dz * f.s, v = dx * f.s + dz * f.c;
    let a = u - Math.max(-f.w, Math.min(f.w, u)), b = v - Math.max(-f.d, Math.min(f.d, v)), d = Math.hypot(a, b);
    if (d < 1e-4) {   // (inside: out by the nearest side)
      const e = f.w - Math.abs(u), h = f.d - Math.abs(v); d = -Math.min(e, h);
      if (e < h) { a = Math.sign(u) || 1; b = 0; } else { a = 0; b = Math.sign(v) || 1; }
    } else { a /= d; b /= d; }
    g.gap = d; g.x = -(a * f.c + b * f.s); g.z = -(b * f.c - a * f.s);
    return g;
  }
  // Somebody at (x, y, z) going (vx, vz) meets t. Returns how hard (m/s), or 0
  meet(t, dt, x, y, z, vx, vz, k = 1) {
    if (Math.abs(t.x - x) > t.far + 1 || Math.abs(t.z - z) > t.far + 1 || y > t.y + (t.down ? .25 : t.g.high) || y + 1.7 < t.y) return 0;
    const { g } = this, low = t.g.high < .35 || t.down, into = (this.gap(t, x, z), vx * g.x + vz * g.z);
    // (what is solid is met just before the cells it stands on would stop them, or there would be nothing left to push with)
    if (into < .25 || g.gap > (t.cells ? BODY + .03 + 2 * into * dt : low ? FEET : BODY)) return 0;
    if (t.g.on && t.cells) { if (into < .6 || this.now < t.knock) return 0; t.knock = this.now + 1; }   // (nobody gets anything off a desk by leaning on it)
    if (!t.awake && !this.wake(t)) return 0;
    this.push(t, g.x, g.z, vx, vz, into * k);
    return into;
  }
  push(t, nx, nz, vx, vz, into) {
    const { g } = t, pace = Math.hypot(vx, vz) || 1, first = t.age === 0;
    if (g.on && t.cells) into *= .34;   // (a knock against the desk, not against the thing)
    // the way it goes: half the way they are going, half straight off them
    let x = nx + vx / pace, z = nz + vz / pace; const l = Math.hypot(x, z) || 1; x /= l; z /= l;
    if (g.way === SWAY) { const again = t.touch > 0; t.touch = .3; if (!again) { t.av += (Math.sin(t.way) * nx + Math.cos(t.way) * nz >= 0 ? 1 : -1) * (g.hang ? -.6 : 1) * Math.min(3, into) * g.far * 5; this.say(t, into / 4); } return; }
    const v = Math.min(TOP, into * (g.way === SHOVE ? .95 : g.way === ROLL ? 1.12 - .4 * g.heft : g.way === BALL ? 1.15 : .8) * (g.way === BALL || g.way === SKID ? .85 + .3 * Math.random() : 1)), now = t.vx * x + t.vz * z;
    if (v > now) { t.vx += x * (v - now); t.vz += z * (v - now); }
    if (g.way === TIP && !t.down) {
      if (t.av <= 0) {
        t.way = Math.atan2(x, z);
        if (g.flat) { const a = t.yaw + t.turn + (g.side ? Math.PI / 2 : 0); t.way = a + (Math.sin(a) * x + Math.cos(a) * z < 0 ? Math.PI : 0); }
        t.dx = Math.sin(t.way); t.dz = Math.cos(t.way); t.x += t.dx * g.foot; t.z += t.dz * g.foot;   // (from here on where it is means the edge it goes over)
        t.av = Math.min(7, 1.2 + 1.1 * into / Math.max(.3, g.high)); this.say(t, .2 + into / 6);
      }
      return;
    }
    const off = nx * vz - nz * vx;   // (met off its middle, it turns)
    if (g.way !== TIP && (first || g.way === SKID)) t.spin = Math.max(-7, Math.min(7, t.spin - off * (g.way === ROLL ? 1.1 : g.way === SKID ? 3 * Math.random() : .4) + (g.way === ROLL ? (1 - g.heft * 2) * (Math.random() - .5) * into * 1.6 : 0)));
    if (g.way === SKID && first) { t.vy = g.sound === 'paper' ? .5 + .2 * into : Math.max(0, .35 * (into - 1.5)); t.air = t.vy > 0; }
    if (first || into > 2 && t.said <= 0) this.say(t, .15 + into / 5);
  }

  // ---- out of its batch, and back
  wake(t) {
    const { awake } = this;
    if (awake.length >= MOST) return false;
    const { c } = t, used = [0, 0, 0, 0];
    for (const o of [...awake, t]) for (let k = o.at; k < o.at + o.n; k++) used[o.c.giving[k * 2]]++;
    if (used.some((n, k) => n > PARTS[k])) return false;
    // (a crafted one stays where it is, and is only told where that is now: crafted-view.js)
    for (let k = t.at; k < t.at + t.n; k++) { const s = c.giving[k * 2]; if (s === 3) { t.was ||= new Map(); const i = c.giving[k * 2 + 1] * P; if (!t.was.has(k)) t.was.set(k, c.props.slice(i, i + P)); } else write(c.batches[s === 2 ? 5 : s], c.giving[k * 2 + 1], BLANK, 0); }
    if (t.g.way === SWAY) { if (!t.set) { t.set = true; t.way = t.yaw + (t.g.sound === 'spring' ? Math.PI / 2 : 0); } } else if (t.cells && !t.g.on) this.free(t);
    if (t.g.way === BALL && !t.roll) { t.roll = [0, 0, 0, 1]; }
    t.awake = true; t.age = 0; awake.push(t);
    return true;
  }
  // the cells it stood on are floor
  free(t) {
    const [x, z, w, d] = t.cells;
    for (let v = z; v < z + d; v++) for (let u = x; u < x + w; u++) {
      const c = this.chunks.cell(u, v, t.y0 + .3); if (!c) continue;
      const i = this.chunks.ci, k = storeyAt(c, i, t.y0 + t.h, .02), S = k ? c.decks[k - 1] : c;
      if (Math.abs(S.F[i] - t.y0 - t.h) < .02) { S.F[i] = t.y0; S.fm[i] = t.floor; }
    }
    t.cells = null;
  }
  rest(t) {
    const { c } = t; t.awake = false; t.vx = t.vy = t.vz = t.spin = t.av = 0;
    if (t.g.way === SWAY) t.a = 0;
    this.pose(t);
    for (let k = t.at; k < t.at + t.n; k++) { const s = c.giving[k * 2]; if (s === 3) { this.whole(t, k); continue; } this.part(t, k, BUF, 0); write(c.batches[s === 2 ? 5 : s], c.giving[k * 2 + 1], BUF, 0); }
  }
  // How it stands now: q, the turn it has made since the bake, and where the point of the floor it stood on is
  pose(t) {
    const { q } = this;
    if (t.roll) { q[0] = t.roll[0]; q[1] = t.roll[1]; q[2] = t.roll[2]; q[3] = t.roll[3]; }
    else {   // turned about itself, then over
      const s = Math.sin(t.a / 2), c = Math.cos(t.a / 2), v = Math.sin(t.turn / 2), w = Math.cos(t.turn / 2), x = Math.cos(t.way) * s, z = -Math.sin(t.way) * s;
      q[0] = x * w - z * v; q[1] = c * v; q[2] = z * w + x * v; q[3] = c * w;
    }
    q[4] = t.x; q[5] = t.y; q[6] = t.z;
    if (t.g.hang) { const s = Math.sin(t.a) * t.g.hang; q[4] -= s * Math.sin(t.way); q[5] += t.g.hang * (1 - Math.cos(t.a)); q[6] -= s * Math.cos(t.way); }   // (it turns about what it hangs from)
    if (t.roll) q[5] += t.g.high / 2;
    else if (t.g.way === TIP && t.dx + t.dz) { const e = t.g.foot; q[4] -= t.dx * e * Math.cos(t.a); q[6] -= t.dz * e * Math.cos(t.a); q[5] += e * Math.sin(t.a); }
    const r = this.room(t.x, t.y, t.z), l = Math.max(.012, r ? r.lit : .1);
    t.lit ??= l; t.shade = Math.max(.1, Math.min(6, l / t.lit));
  }
  // part k as it is now, into D at o
  part(t, k, D, o) {
    const S = t.c.given, i = k * N, { q } = this, a = q[0], b = q[1], c = q[2], e = q[3];
    const x = S[i] - t.x0, y = S[i + 1] - t.y0 - (t.roll ? t.g.high / 2 : 0), z = S[i + 2] - t.z0, u = 2 * (b * z - c * y), v = 2 * (c * x - a * z), w = 2 * (a * y - b * x);
    D[o] = q[4] + x + e * u + b * w - c * v; D[o + 1] = q[5] + y + e * v + c * u - a * w; D[o + 2] = q[6] + z + e * w + a * v - b * u;
    for (let n = 3; n < N; n++) D[o + n] = S[i + n];
    const f = S[i + 6], g = S[i + 7], h = S[i + 8], j = S[i + 9];
    D[o + 6] = e * f + a * j + b * h - c * g; D[o + 7] = e * g - a * h + b * j + c * f; D[o + 8] = e * h + a * g - b * f + c * j; D[o + 9] = e * j - a * f - b * g - c * h;
    for (let n = 14; n < 18; n++) D[o + n] *= t.shade;
    D[o + 21] += t.y - t.y0;
  }
  // the same for a crafted one
  whole(t, k) {
    const { c } = t, S = t.was.get(k), i = c.giving[k * 2 + 1], o = i * P, D = c.props, { q } = this, a = q[0], b = q[1], g = q[2], e = q[3];
    const x = S[0] - t.x0, y = S[1] - t.y0 - (t.roll ? t.g.high / 2 : 0), z = S[2] - t.z0, u = 2 * (b * z - g * y), v = 2 * (g * x - a * z), w = 2 * (a * y - b * x);
    D[o] = q[4] + x + e * u + b * w - g * v; D[o + 1] = q[5] + y + e * v + g * u - a * w; D[o + 2] = q[6] + z + e * w + a * v - b * u;
    const f = S[3], h = S[4], m = S[5], j = S[6];
    D[o + 3] = e * f + a * j + b * m - g * h; D[o + 4] = e * h - a * m + b * j + g * f; D[o + 5] = e * m + a * h - b * f + g * j; D[o + 6] = e * j - a * f - b * h - g * m;
    for (let n = 16; n < 20; n++) D[o + n] = S[n] * t.shade;
    D[o + 27] = S[27] && Math.abs(t.a) < .02 && !t.air ? 1 : 0;
    if (c.stir) { c.stir[i] = 1; c.stirred = true; }
  }
  draw() {
    const { sets, awake } = this;
    if (!awake.length && !this.shown) return;
    for (const s of sets) s.n = 0;
    for (const t of awake) { this.pose(t); for (let k = t.at; k < t.at + t.n; k++) { const s = sets[t.c.giving[k * 2]]; if (s) this.part(t, k, s.data, s.n++ * N); else this.whole(t, k); } }
    for (const s of sets) s.show();
    this.shown = awake.length > 0;
  }

  // ---- moving
  // may it be there? big things keep to the level they are on, small ones may drop off it
  // (what floats takes water for a floor)
  floor(t, r) { return t.g.floats && r.wat > r.f ? r.wat - .012 : r.f; }
  fits(t, x, z) {
    const f = this.frame(t), dx = f.x - t.x, dz = f.z - t.z, small = t.g.way === SKID || t.g.way === BALL;
    for (let k = 0; k < 5; k++) {
      const u = k === 4 ? 0 : (k & 1 ? 1 : -1) * f.w * .92, v = k === 4 ? 0 : (k & 2 ? 1 : -1) * f.d * .92, r = this.room(x + dx + u * f.c + v * f.s, t.y, z + dz - u * f.s + v * f.c);
      if (!r || this.floor(t, r) > t.y + .06 || r.bal > r.f || (r.wat > r.f && !t.g.floats) || (!small && r.f < t.y - .06)) return false;
    }
    // (what has gone over is drawn from the edge it went over, a little way off the shape it lies in)
    if (t.g.way === TIP && t.a > .7) { const r = this.room(x, t.y, z); if (!r || this.floor(t, r) > t.y + .06) return false; }
    return true;
  }
  slide(t, h) {
    const bounce = (v) => { if (Math.abs(v) > .5) { this.say(t, .1 + Math.abs(v) / 4); this.pass(t, v); } return -.3 * v; };
    if (t.vx) { if (this.fits(t, t.x + t.vx * h, t.z)) t.x += t.vx * h; else t.vx = bounce(t.vx); }
    if (t.vz) { if (this.fits(t, t.x, t.z + t.vz * h)) t.z += t.vz * h; else t.vz = bounce(t.vz); }
  }
  // what it has run into may be another of them
  pass(t, v) {
    for (const o of this.near) if (o !== t && !o.awake && Math.abs(o.y - t.y) < .2 && Math.hypot(o.x - t.x, o.z - t.z) < Math.hypot(o.w, o.d) + Math.hypot(t.w, t.d) + .25) {
      const l = Math.hypot(o.x - t.x, o.z - t.z) || 1, nx = (o.x - t.x) / l, nz = (o.z - t.z) / l, into = t.vx * nx + t.vz * nz;
      if (into > .4 && this.wake(o)) this.push(o, nx, nz, t.vx, t.vz, into * .6);
      return;
    }
  }
  step(t, dt) {
    const { g } = t, h = Math.min(dt, .04);
    t.age += dt; t.said -= dt; t.touch -= dt;
    if (g.way === SWAY) {
      t.av -= (g.stiff * t.a + g.drag * t.av) * h; t.a += t.av * h;
      if (Math.abs(t.a) > g.far) { t.a = Math.sign(t.a) * g.far; t.av *= -.4; }
      return Math.abs(t.a) + Math.abs(t.av) * .1 > .004 && t.age < (g.hang ? 3 : 2) * TIRED;
    }
    const v = Math.hypot(t.vx, t.vz), late = t.age > TIRED ? 3 : 0;
    this.slide(t, h);
    let slow = 0;   // (m/s2, of what rubs)
    if (g.way === ROLL) { slow = .35 + .5 * v + late; if (v > .5 && t.said <= 0) { this.say(t, .1 * v, g.sound === 'hangers' ? 'castor' : g.sound); t.said = .22; } }
    else if (g.way === SHOVE) slow = 6;
    else if (g.way === SKID) slow = t.air ? 0 : t.wet ? .3 + .5 * v : g.sound === 'paper' ? 2.5 : 3.4;
    else if (g.way === TIP) slow = t.down ? 0 : 2;
    if (slow) { const k = v > slow * h ? 1 - slow * h / v : 0; t.vx *= k; t.vz *= k; }
    if (t.spin) {
      const was = t.turn; t.turn += t.spin * h;
      if ((g.way === ROLL || g.way === SHOVE) && !this.fits(t, t.x, t.z)) { t.turn = was; t.spin *= -.2; }
      t.spin *= Math.exp(-h * (g.way === ROLL ? 1.3 + late : t.air ? .5 : 5)); if (Math.abs(t.spin) < .05) t.spin = 0;
    }
    if (g.way === TIP) this.fall(t, h, late);
    if (g.way === SKID || g.way === BALL) this.drop(t, h, late);
    return Math.hypot(t.vx, t.vz) + Math.abs(t.spin) > .04 || t.air || t.av !== 0 || t.age < .1;
  }
  fall(t, h, late) {
    const { g } = t, H = g.high;
    if (!t.down) {
      if (!t.av && !t.a) return;
      t.av += 1.2 * G / H * Math.sin(t.a - Math.atan2(g.foot, H * .45)) * h; t.a += t.av * h;
      if (t.a <= 0) { t.a = t.av = 0; t.x -= t.dx * g.foot; t.z -= t.dz * g.foot; t.dx = t.dz = 0; this.say(t, .15); return; }   // (not quite over: it rocks back)
      if (t.a > .5) { const r = this.room(t.x + t.dx * H, t.y, t.z + t.dz * H); if (!r || r.f > t.y + .06 + Math.cos(t.a) * H) { t.av = 0; t.down = true; this.say(t, .4); return; } }   // (against a wall it stays leaning)
      if (t.a >= g.lie) { t.a = g.lie; this.say(t, .25 + Math.abs(t.av) / 9); if (t.av > 2.6) t.av *= -.22; else { t.av = 0; t.down = true; } }
      return;
    }
    // Lying there: it rolls over its side, round the thin end if it has one, and hardly slides along itself
    const nx = Math.cos(t.way), nz = -Math.sin(t.way); let over = t.vx * nx + t.vz * nz, along = t.vx * t.dx + t.vz * t.dz;
    along *= Math.exp(-7 * h); over *= g.round ? Math.exp(-(1.1 + late) * h) : Math.exp(-7 * h); if (Math.abs(over) < .06) over = 0; if (Math.abs(along) < .05) along = 0;
    if (g.round) {
      t.turn -= over * h / g.foot;
      const bend = (g.lie - Math.PI / 2) / H * over * h * 2.4;
      if (bend && t.a >= g.lie - .01) { const was = t.way; t.way += bend; if (this.fits(t, t.x, t.z)) { t.dx = Math.sin(t.way); t.dz = Math.cos(t.way); } else t.way = was; }
      if (Math.abs(over) > .5 && t.said <= 0) { this.say(t, .09 * Math.abs(over)); t.said = .2; }
    }
    const mx = Math.cos(t.way), mz = -Math.sin(t.way);
    t.vx = over * mx + along * t.dx; t.vz = over * mz + along * t.dz;
  }
  drop(t, h, late) {
    const { g } = t, r = this.room(t.x, t.y, t.z), paper = g.sound === 'paper';
    if (!r) { t.vx = t.vz = 0; t.air = false; return; }
    const f = this.floor(t, r); t.wet = f !== r.f;
    if (t.cells && t.y < t.y0 - .1) t.cells = null;   // (it has gone over the edge of what it stood on)
    if (t.y > f + .004 || t.vy > 0) {
      t.air = true; t.vy -= (paper ? 2.2 : G) * h; if (paper) { t.vy = Math.max(-.35, t.vy); t.a = .16 * Math.sin(t.age * 9) * Math.min(1, (t.y - f) * 9); } t.y += t.vy * h;
    }
    if (t.y <= f + .004) {
      if (t.vy < -.9) { this.say(t, -t.vy / 6); t.vy *= g.way === BALL ? (g.heft ? -.12 : -.55) : -.1; t.y = f; }
      else { t.y = f; t.vy = 0; t.air = false; if (paper) t.a = 0; }
    }
    if (g.way !== BALL) return;
    const v = Math.hypot(t.vx, t.vz), k = t.air ? 1 : Math.exp(-h * (g.heft ? 1.3 : .75) - h * late); t.vx *= k; t.vz *= k;
    if (v < .07 && !t.air) { t.vx = t.vz = 0; return; }
    const a = v * h / g.high, s = Math.sin(a), x = t.vz / (v || 1) * s, z = -t.vx / (v || 1) * s, w = Math.cos(a), q = t.roll, A = q[0], B = q[1], C = q[2], D = q[3];
    q[0] = w * A + x * D - z * B; q[1] = w * B + z * A - x * C; q[2] = w * C + z * D + x * B; q[3] = w * D - x * A - z * C;
    const l = Math.hypot(q[0], q[1], q[2], q[3]); for (let n = 0; n < 4; n++) q[n] /= l;
  }

  // m: the creature, if it is about: what it runs into goes the same way
  update(dt, p, m) {
    this.events.length = 0; this.quiet -= dt;
    if (this.run !== this.chunks.run) { this.run = this.chunks.run; this.clear(); }
    if (dt <= 0) return;
    this.now += dt;
    const hunts = m?.active && Math.hypot(m.vx, m.vz) > .6 && Math.hypot(m.x - p.x, m.z - p.z) < 40 ? m : null;
    if ((this.look -= dt) <= 0) { this.look = LOOK; this.gather(p, hunts && { x: m.x, y: m.fy, z: m.z }); }
    const L = p.body.legs;
    if (!p.slide.on && !p.ride.on && !p.climber.on) {
      // (pressed against a thing they have no speed, but they still want to go)
      const still = Math.hypot(p.vx, p.vz) < .4, vx = still ? L.wishX * .6 : p.vx, vz = still ? L.wishZ * .6 : p.vz;
      if (vx || vz) for (const t of this.near) {
        if (p.swimming && !t.g.floats) continue;
        const fresh = !t.awake || t.age === 0, into = this.meet(t, dt, p.x, p.y, p.z, vx, vz);
        if (!into) continue;
        const { g } = this, k = t.g.heft;
        if (t.g.way !== SWAY && g.gap < BODY && t.awake) {   // it is moved out of their way, if there is anywhere for it to go; and it weighs something
          const by = Math.min(.05, BODY - g.gap) * .5, x = t.x + g.x * by, z = t.z + g.z * by;
          if (t.g.way === ROLL || t.g.way === SHOVE) { if (this.fits(t, x, z)) { t.x = x; t.z = z; } else p.bump.keep *= Math.exp(-9 * k * dt); }
        }
        if (fresh && k) { p.bump.x -= g.x * into * k; p.bump.z -= g.z * into * k; }
      }
    }
    if (hunts) for (const t of this.near) this.meet(t, dt, m.x, m.fy, m.z, m.vx, m.vz, 1.1);
    for (let i = 0; i < this.awake.length; i++) {
      const t = this.awake[i];
      if (this.step(t, dt)) continue;
      this.rest(t); this.awake.splice(i--, 1);
    }
    this.draw();
  }
}
const BUF = new Float32Array(N);
