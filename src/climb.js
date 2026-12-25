// Climbing anything that has holds on it, at any angle: walls, slabs, overhangs, the underside of a roof.
// The body hangs off the exact surface (solid.js: the same faces the mesher drew) from two hands and
// two feet, each on a hold that is really there (holds.js). It never moves along a wall it has worked out
// beforehand: it keeps its distance to whatever is nearest, so where two walls meet it turns from one
// onto the other, over an edge it goes round it, and nothing of it can get into the wall: the chest,
// the head and the hips are pushed out of every face, and the lens never leaves the open air.
//
// One limb moves at a time (two in a hurry): whichever has been left furthest behind looks for the next
// hold the way they are going. How far each reach goes, how long it takes and how the body surges and
// leans come out of where the holds happen to be and out of an operator who is not very good at this
// (hashed, like every other variation in how they move, so a run can be repeated). They never fall by
// bad luck: a foot may cut loose, a hand may have to feel again, and where there is no hold a shoe or a
// palm is pressed on the wall. Letting go is up to you.
//
// They hold on for exactly as long as Space is held. Held in front of holds it takes hold of them, also out
// of the air; let go of, they let go, at once, and fall with whatever way they had on. On the wall forward is
// up, back is down, left and right along, and with none of them they hang there. As long as the same keys
// are held they carry on the way they were going, round every corner: up a wall, out along the roof over it
// and up over its lip. On a roof a new press goes the way they look. At the top they get up by themselves:
// until a knee is on it letting go still drops them, after that they are up. Nothing else ends it but a floor
// under their feet. A touch screen has no Space: there `keys.climb` is a finger on the arrows (touch.js),
// which holds on just the same, and takes a wall it walks them into.
//
// A ladder (the baths: `rail`) is the same thing with rungs for holds, and nowhere to go but up and down. It is also
// taken out of the water, by swimming into it with Space down as it is anyway to stay afloat, and let go of
// into it, once the body is as deep as it floats; and from the floor at its top a press of Space on the way
// to the edge turns them round and puts them on it (`lower`), instead of a jump.
import { CELL, WALK_NY, STEP_UP, BODY, SWIM } from './genlib.js';
import { VOLUME, JUG } from './holds.js';
import { Near, closest, rayFaces, holdsOf, isRock } from './solid.js';
import { frand, vnoise } from './rng.js';
import { clamp, unit } from './kinematics.js';
import { GRAVITY } from './jump.js';

export const PACE = .85, HURRY = 2.06;  // up a wall (m/s), and how much faster with Shift
export const ARM = .66, LEG = .98;      // what a limb can span, shoulder or hip to hold
export const CHEST = 1.1;               // the middle of the chest over the feet, standing
const REACH = .95;                      // how near the holds have to be to take them (m from the chest)
const CATCH = 10, ARREST = 35;          // the fastest fall two hands can still catch (m/s, 5 m of it), and how hard they stop it (m/s2)
const AGAIN = .18;                      // hands that have just let go need this long to be back on it (s)
const OVER = .52;                       // how far through getting over an edge the weight is on it, and there is no falling back
const RESUME = 1.5;                     // after a pause they hang on this long by themselves, for the key to be found again (s)
const OUT = .42;                        // how far off the surface the chest hangs
const TRUNK = .26, HEAD = .2, HIPS = .19;   // the parts of the body nothing gets into: radii
const EYE = .52;                        // the eyes over the chest, along the body
// where a limb is at home, from the chest: along the wall (times its side), up the body; how far
// beyond that it reaches; how long that takes
const HAND = { u: .2, v: .58, lead: .3, time: .15, per: .2 }, FOOT = { u: .14, v: -.84, lead: .27, time: .13, per: .18 };
const smooth = (x) => { const t = unit(x); return t * t * (3 - 2 * t); };

const vec = (x = 0, y = 0, z = 0) => ({ x, y, z });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const set = (o, x, y, z) => { o.x = x; o.y = y; o.z = z; return o; };
const add = (o, a, k) => { o.x += a.x * k; o.y += a.y * k; o.z += a.z * k; return o; };
const norm = (o) => { const l = Math.hypot(o.x, o.y, o.z) || 1; o.x /= l; o.y /= l; o.z /= l; return o; };
const flat = (o, n) => add(o, n, -dot(o, n));   // the part of o that lies in the surface

const limb = (hand, side) => ({
  hand, side, at: vec(), from: vec(), to: vec(), n: vec(), set: false, moving: false, t: 0, time: 1, lift: 0,
  grip: 0, id: 0, tgrip: 0, tid: 0, kind: 0, age: 9, again: 0, away: 0, wait: 0, ru: 0, rv: 0,
});

export class Climber {
  constructor() {
    this.salt = 0;   // set by the operator (handheld.js)
    this.limbs = [limb(true, -1), limb(true, 1), limb(false, -1), limb(false, 1)];
    this.near = new Near();
    this.C = vec(); this.V = vec();                       // the chest, and how it moves
    this.N = vec(0, 0, 1); this.b = vec(0, 1, 0); this.t = vec(1, 0, 0);   // off the surface, up the body, to its right
    this.go = vec();                                      // the way they are going, along the surface
    this.eye = vec(); this.off = vec();                   // the eyes, and how far that is from where a standing body has them
    this.reset();
  }
  reset() {
    this.on = false; this.mantle = this.lower = this.rail = null; this.down = this.spent = false; this.hung = true; this.cool = this.push = this.grace = this.catch = this.stretch = 0;
    this.tilt = this.nod = this.pump = 0; this.n = 0; this.yaw = 0; this.still = 0; this.time = 0; this.tried = 0;
    this.surge = 0; this.stuck = this.jam = 0; this.drift = 0; this.keys = -1; this.ground = -1e9;
    set(this.off, 0, 0, 0); this.near.forget();
  }
  rand(i) { return frand(441, this.n, this.salt, i); }

  // ---------------------------------------------------------------- taking hold
  prepare(dt, p, keys, wx, wz) {
    this.cool = Math.max(0, this.cool - dt);
    const space = !!keys.Space, fresh = space && !this.down, wish = Math.hypot(wx, wz);
    this.down = space;
    // (one that got them to a floor, or kept them afloat, has done its work: on foot only a new one takes hold)
    this.spent = space && (this.spent || p.swimming);
    // (how long they have been walking into something and getting nowhere)
    // (who runs up to a wall at a slant slides along it, and with a finger has no key to say what they meant: up to 40 degrees off, it counts)
    let into = p.speed < 1;
    if (!into && keys.climb && p.grounded && wish > .3 && p.speed < .94 * wish && !p.climb) { const f = this.find(p, .5); into = !!f && wx * f.n[0] + wz * f.n[2] < -.76 * wish * Math.hypot(f.n[0], f.n[2]); }
    this.push = p.grounded && into && wish > .3 ? this.push + dt : 0;
    if (!(space || keys.climb) || this.cool > 0 || p.climb || p.plunging || p.jump.loading) return false;
    if (p.swimming) {   // a ladder, if they swim into it
      const f = !p.under && wish > .3 && this.find(p, REACH);
      if (!f || !f.ladder || wx * f.n[0] + wz * f.n[2] > -.4 * wish) return false;
      this.take(p, f);
      return true;
    }
    if (p.grounded && this.above(p, keys, fresh, wx, wz, wish)) return true;
    // (still down from a jump, it takes a wall they walk or fall into; a finger has to walk them into it)
    if (p.grounded && !fresh && !(space && !this.spent && this.push > .02) && !(keys.climb && this.push > .25)) return false;
    const fast = !p.grounded && p.vy < -CATCH;
    if (fast && !fresh) return false;
    const f = this.find(p, p.grounded && space ? REACH : .78);
    if (!f || (!space && wx * f.n[0] + wz * f.n[2] > -.3 * wish * Math.hypot(f.n[0], f.n[2]) - 1e-6)) return false;
    if (fast) {   // too fast to catch anything: the hands slap at it and are torn off
      p.vy *= .93; this.cool = AGAIN;
      p.events.push({ type: 'slip', x: p.x, z: p.z, left: this.rand(30) < .5, v: 1.2 });
      this.n++;
      return false;
    }
    this.take(p, f);
    return true;
  }
  // The tape has been paused: nobody can have kept the key down through that (main.js)
  wait() { if (this.on) this.grace = RESUME; }
  // The holds they would take: on the nearest face with any that they are looking towards
  find(p, within) {
    const x = p.x, y = p.y + CHEST, z = p.z, faces = this.near.gather(p.chunks, x, y, z), q = [0, 0, 0];
    const cp = Math.cos(p.pitch), lx = -Math.sin(p.yaw), lz = -Math.cos(p.yaw), sp = Math.sin(p.pitch);
    let best = 1e9, face = null;
    for (const f of faces) {
      if (!f.held) continue;
      const n = f.n, h = Math.hypot(n[0], n[2]);
      if (n[0] * x + n[1] * y + n[2] * z < f.plane) continue;
      // a wall: towards it; something overhead: only by looking up at it
      const facing = h > .35 ? -(n[0] * lx + n[2] * lz) / h : -(n[0] * lx * cp + n[1] * sp + n[2] * lz * cp);
      if (facing < .35) continue;
      // (a slab that leans away is nearest at the knees: they can lean down to it from a floor, not out of the air)
      const chest = Math.sqrt(closest(f, x, y, z, q)), d = Math.min(chest, n[1] > .15 && p.grounded ? .12 + Math.sqrt(closest(f, x, y - .6, z)) : 9);
      if (d > within || chest > 1.05 || (p.grounded && f.box[4] < p.y + STEP_UP + .03)) continue;
      if (d - .15 * facing < best) { best = d - .15 * facing; face = f; }
    }
    return face;
  }
  take(p, f) {
    const { C, V, N, b, t } = this, wet = p.swimming, air = !p.grounded;
    this.rail = f.ladder || null; this.lower = null;
    if (wet) {   // out of it, and it runs off them
      p.swimming = p.under = p.wasUnder = p.wasInWater = false; p.held = 0;
      p.events.push({ type: 'haul', x: p.x, z: p.z, level: p.waterLevel });
    }
    set(C, p.x, p.y + CHEST, p.z);
    set(V, p.vx * .6, air ? p.vy : 0, p.vz * .6);
    set(N, ...f.n);
    if (N.y < -.8) set(b, -Math.sin(p.yaw), 0, -Math.cos(p.yaw)); else set(b, 0, 1, 0);
    norm(flat(b, N));
    add(V, N, Math.max(0, -dot(V, N)));                                // (whatever took them into the wall, the wall has taken)
    this.on = true; this.mantle = null; this.still = this.time = this.tried = this.stuck = this.jam = this.drift = this.surge = this.grace = this.stretch = 0; this.stagger = 0; this.keys = -1; this.n++;
    this.ground = air || wet ? -1e9 : p.y;
    this.hung = !air;                                                  // (out of the air they go on falling until a hand is on it)
    this.catch = air ? Math.min(1.9, .8 + .12 * Math.max(0, -p.vy)) : .6;
    this.frame();
    for (const l of this.limbs) {
      l.moving = false; l.again = l.away = l.wait = 0; l.age = 9; l.grip = 1; l.id = 0;
      l.set = !l.hand && !air && !wet;                                         // the feet start on the floor
      set(l.at, C.x, l.hand ? C.y - .1 : p.y, C.z); add(l.at, t, l.side * (l.hand ? .2 : .11));
      l.ru = l.side * (l.hand ? HAND.u : FOOT.u); l.rv = l.hand ? HAND.v : l.set ? -CHEST : FOOT.v;
    }
    // both hands go for it at once, and never land together
    const off = clamp(dot(C, N) - f.plane, OUT, .8) - .05;
    for (const l of [this.limbs[0], this.limbs[1]]) {
      add(add(add(set(goal, C.x, C.y, C.z), N, -off), t, l.side * HAND.u), b, HAND.v * (air ? .8 : .95));
      this.reach(p, l, add(goal, V, .1), null, air ? 2.4 : 1.9, this.near.faces);
    }
    this.pose(p);
  }
  // The top of a ladder, a step away, and they mean to go down it: on their way to the edge, or looking over it
  above(p, keys, fresh, wx, wz, wish) {
    if (!(fresh || (keys.climb && wish > .3)) || p.speed > 3.4) return false;
    for (const f of this.near.gather(p.chunks, p.x, p.y + CHEST, p.z)) {
      if (!f.ladder || Math.abs(f.box[4] - p.y) > .25) continue;
      const n = f.n, x = p.x - f.ladder.x, z = p.z - f.ladder.z, out = x * n[0] + z * n[2], side = Math.abs(x * n[2] - z * n[0]);
      if (out > .4 || out < -.85 || side > .5) continue;
      const way = wish > .3 ? (wx * n[0] + wz * n[2]) / wish : -Math.sin(p.yaw) * n[0] - Math.cos(p.yaw) * n[2];
      if (way < (wish > .3 ? .5 : .3)) continue;
      this.on = true; this.mantle = null; this.rail = f.ladder; this.time = this.still = this.grace = this.surge = this.stuck = this.jam = this.drift = this.stretch = 0; this.keys = -1; this.ground = -1e9; this.hung = true; this.catch = 0; this.n++;
      set(this.N, ...n); set(this.b, 0, 1, 0); set(this.go, 0, -1, 0); set(this.V, 0, 0, 0);
      this.frame();
      this.lower = { t: 0, time: 1.05 + .2 * this.rand(25), x: p.x, y: p.y + CHEST, z: p.z, tx: f.ladder.x + n[0] * OUT, ty: f.box[4] + .16, tz: f.ladder.z + n[2] * OUT, beat: 0 };
      for (const l of this.limbs) { l.set = l.moving = false; l.away = l.wait = l.again = 0; l.age = 9; l.id = 0; l.grip = 1; l.ru = l.side * (l.hand ? HAND.u : FOOT.u); l.rv = l.hand ? HAND.v : FOOT.v; }
      p.vx = p.vy = p.vz = 0;
      this.goDown(0, p);
      return true;
    }
    return false;
  }
  // Backwards over the edge: out past it with both hands on the rails, and down until a foot has a rung
  goDown(dt, p) {
    const m = this.lower, q = unit((m.t += dt) / m.time), out = smooth(q / .62), down = smooth((q - .3) / .7), { C, eye, off } = this, y = C.y;
    if (m.beat < 1 && q > .12) { m.beat = 1; p.events.push({ type: 'hold', x: C.x, z: C.z, left: true, v: 1.1, grip: 1, steel: true }); }
    if (m.beat < 2 && q > .3) { m.beat = 2; p.events.push({ type: 'hold', x: C.x, z: C.z, left: false, v: 1, grip: 1, steel: true }); }
    if (m.beat < 3 && q > .72) { m.beat = 3; p.events.push({ type: 'scuff', x: C.x, z: C.z, left: this.rand(26) < .5, v: 1.2, grip: 1, steel: true }); }
    set(C, m.x + (m.tx - m.x) * out, m.y + (m.ty - m.y) * down, m.z + (m.tz - m.z) * out);
    this.V.y = dt ? (C.y - y) / dt : 0;
    for (const l of this.limbs) add(add(set(l.at, C.x, C.y, C.z), this.b, l.rv), this.t, l.ru);
    this.pose(p);
    p.vy = p.speed = 0;
    // (their eyes, from where they stood to where they hang)
    const k = smooth(q);
    set(off, off.x * k, off.y * k - .1 * Math.sin(Math.PI * q), off.z * k); set(eye, p.x + off.x, p.y + 1.62 + off.y, p.z + off.z);
    if (q < 1) return;
    this.lower = null;
    for (const l of this.limbs) this.reach(p, l, add(add(add(set(goal, C.x, C.y, C.z), this.N, -OUT + .05), this.t, l.ru), this.b, l.rv), null, 2.2, this.near.gather(p.chunks, C.x, C.y, C.z));
  }
  // Down into water that carries them: they are swimming again
  afloat(p) {
    this.on = false; this.cool = .5; this.push = 0;
    p.vx = this.N.x * .5; p.vz = this.N.z * .5; p.vy = 0;
    p.swimming = p.grounded = p.wasInWater = true; p.plunging = false; p.dryT = 0;
    p.events.push({ type: 'swimIn', v: 1, x: p.x, z: p.z, level: p.waterLevel });
    this.settle(p);
  }
  // Both hands off it. They keep what way they had on: a body swinging along or up goes on doing so.
  leave(p) {
    const { V, C } = this, floor = this.ground > -1e8 && C.y - CHEST - this.ground < .12;
    this.lower = null;
    if (this.mantle) { this.mantle = null; set(V, this.N.x * .5, clamp(V.y, -1, 1), this.N.z * .5); }   // (slid back off the edge)
    this.on = false; this.cool = floor ? 0 : AGAIN; this.push = 0;
    p.vx = V.x; p.vy = floor ? 0 : V.y; p.vz = V.z; p.haul = 0;
    p.grounded = floor;
    this.settle(p);
    if (!this.catch) p.events.push({ type: 'letGo', x: p.x, z: p.z, v: floor ? .35 : 1, steel: !!this.rail });   // (never a hand on it: nothing to hear)
  }
  // off the wall and on their feet at height y
  stand(p, y) {
    this.on = false; this.mantle = null; this.spent = true; this.push = 0;
    p.y = y; p.vx = p.vz = p.vy = 0; p.grounded = true;
    this.settle(p);
    p.body.legs.replant(p);
  }
  // the picture goes on from where the eyes were (handheld.js lets go of `off` over the next moments)
  settle(p) { p.camFeet = p.y; p.camRise = 0; set(this.off, this.eye.x - p.x, this.eye.y - p.y - 1.62, this.eye.z - p.z); }

  frame() {
    const { N, b, t } = this;
    set(t, b.y * N.z - b.z * N.y, b.z * N.x - b.x * N.z, b.x * N.y - b.y * N.x);
    const h = Math.hypot(N.x, N.z);
    this.yaw = h > .5 ? Math.atan2(N.x, N.z) : Math.atan2(-b.x, -b.z);   // the way the body faces
  }

  // ---------------------------------------------------------------- the surface
  // Push a ball out of every face. Returns whether it touched any.
  clear(o, r, faces) {
    let hit = false;
    for (let it = 0; it < 4; it++) {
      let deep = 1e-5, dx = 0, dy = 0, dz = 0;
      for (const f of faces) {
        const n = f.n, h = n[0] * o.x + n[1] * o.y + n[2] * o.z - f.plane;
        if (h > r || h < -r) continue;
        const q = Q, d = Math.sqrt(closest(f, o.x, o.y, o.z, q)), on = d - Math.abs(h) < 1e-6;
        if (h < 0 && !on) continue;
        const depth = h < 0 ? r + d : r - d;
        if (depth <= deep) continue;
        deep = depth;
        if (on || d < 1e-6) { dx = n[0]; dy = n[1]; dz = n[2]; } else { dx = (o.x - q[0]) / d; dy = (o.y - q[1]) / d; dz = (o.z - q[2]) / d; }
      }
      if (deep <= 1e-5) break;
      hit = true;
      o.x += dx * deep; o.y += dy * deep; o.z += dz * deep;
    }
    return hit;
  }
  // is a ball at o clear of everything?
  free(o, r, faces) {
    for (const f of faces) {
      const h = f.n[0] * o.x + f.n[1] * o.y + f.n[2] * o.z - f.plane;
      if (h > r || h < -r) continue;
      if (closest(f, o.x, o.y, o.z, Q) < r * r && (h > 0 || inFront(f, o))) return false;
    }
    return true;
  }
  // the highest ground under (x, z) between heights hi and lo that can be stood on, or null
  floor(x, z, hi, lo, faces) {
    const h = rayFaces(faces, x, hi, z, 0, -1, 0, hi - lo);
    return h && h.f.n[1] >= WALK_NY ? hi - h.t : null;
  }
  // is there room to stand at (x, y, z)?
  room(x, y, z, faces) {
    for (const h of [.62, .95, 1.25, BODY - .24]) if (!this.free(set(W, x, y + h, z), .22, faces)) return false;
    return true;
  }

  // ---------------------------------------------------------------- reaching
  // Send limb l to the best hold near point G of the surface; (go) the way they are going, or null
  reach(p, l, G, go, pace, faces) {
    const r = l.hand ? HAND : FOOT, n = ++this.n, { C, V, N, b, t } = this;
    // where the limb hangs from
    const J = set(joint, C.x, C.y, C.z);
    add(add(J, t, l.side * (l.hand ? .18 : .09)), b, l.hand ? .3 : -.17);
    const far = l.hand ? ARM : LEG, wide = l.hand ? .5 : .3;
    add(J, V, .1 / pace);   // (by the time it gets there the body has moved on)
    G.x += (this.rand(1) - .5) * .1; G.y += (this.rand(2) - .5) * .1; G.z += (this.rand(3) - .5) * .1;
    // (a hand would rather go a long way for a real hold than press on bare wall; a shoe does not mind)
    let best = l.hand ? .74 : .5, hold = null, press = null, close = 1e9;
    for (const f of faces) {
      const m = f.n, side = m[0] * N.x + m[1] * N.y + m[2] * N.z;
      if (side < -.3 || m[0] * J.x + m[1] * J.y + m[2] * J.z < f.plane) continue;
      const d = closest(f, G.x, G.y, G.z, Q);
      if (d > .62) continue;
      const reachable = (Q[0] - J.x) ** 2 + (Q[1] - J.y) ** 2 + (Q[2] - J.z) ** 2;
      // the edge of the top is as good a hold as any
      const e = d + (reachable > far * far ? .5 : 0);
      if (e < close) { close = e; press = { x: Q[0], y: Q[1], z: Q[2], n: m, grip: f.held ? .3 : m[1] > WALK_NY ? 1 : .35, id: 0, kind: 0, d: .02 }; }
      if (!f.held) continue;
      for (const h of holdsOf(f, p.chunks.holdSeed)) {
        const x = h.x - G.x, y = h.y - G.y, z = h.z - G.z, dd = x * x + y * y + z * z;
        if (dd > wide) continue;
        const jx = h.x - J.x, jy = h.y - J.y, jz = h.z - J.z;
        if (jx * jx + jy * jy + jz * jz > far * far) continue;
        let bad = Math.sqrt(dd) + (1 - h.grip) * (l.hand ? .13 : .05) + .07 * frand(442, n, h.id);
        for (const o of this.limbs) if (o !== l) {
          if ((o.moving ? o.tid : o.id) === h.id) bad += h.kind === VOLUME || (h.kind === JUG && o.hand === l.hand) ? .14 : .5;
          // (hands and feet do not cross, or not by much)
          const w = o.moving ? o.to : o.at;
          if (o.hand === l.hand && ((h.x - w.x) * t.x + (h.y - w.y) * t.y + (h.z - w.z) * t.z) * l.side < -.06) bad += .3;
        }
        if (go && l.set && (h.x - l.at.x) * go.x + (h.y - l.at.y) * go.y + (h.z - l.at.z) * go.z < .06) bad += .3;   // that would be no further
        if (bad < best) { best = bad; hold = h; }
      }
    }
    // (a hand on something good stays on it, however far behind it is left, for as long as the arm lasts and
    // there is only bare wall ahead: where the holds are few they are far between, and so are the reaches)
    if (!hold && l.hand && l.set && l.id && go && (l.at.x - J.x) ** 2 + (l.at.y - J.y) ** 2 + (l.at.z - J.z) ** 2 < (ARM * .9) ** 2) { l.wait = .07; return; }
    const to = hold || press;
    // (nothing in reach at all: the limb swings free and tries again)
    if (!to) { l.set = false; l.moving = false; l.away = l.hand ? .12 : .2; return; }
    set(l.from, l.at.x, l.at.y, l.at.z); set(l.to, to.x, to.y, to.z); set(l.n, ...to.n);
    add(l.to, l.n, (to.d || 0) * .6);
    l.tgrip = to.grip; l.tid = to.id; l.kind = to.kind;
    l.ru = l.side * r.u + (this.rand(4) - .5) * .06; l.rv = r.v + (this.rand(5) - .5) * .06;
    const span = Math.hypot(l.to.x - l.from.x, l.to.y - l.from.y, l.to.z - l.from.z);
    l.time = (r.time + r.per * span) * (.82 + .42 * this.rand(6)) * (to.grip < .5 ? 1.12 : 1) * (1 + .3 * unit((span - .6) / .5)) / pace;
    l.lift = .04 + .1 * span + .04 * this.rand(7);
    l.t = 0; l.moving = true; l.set = false; l.away = 0;
    // (at the end of its reach the arm draws them in against the wall)
    if (l.hand) this.stretch = unit((Math.hypot(l.to.x - J.x, l.to.y - J.y, l.to.z - J.z) - .48) / .18);
    this.stagger = l.time * (.32 + .3 * this.rand(8));
  }
  land(p, l) {
    l.moving = false; l.set = true; l.age = 0; l.grip = l.tgrip; l.id = l.tid;
    set(l.at, l.to.x, l.to.y, l.to.z);
    const x = l.at.x + l.n.x * .1, z = l.at.z + l.n.z * .1, force = .6 + .7 * this.rand(9);
    if (l.hand && this.catch) { p.events.push({ type: 'grab', x, z, left: l.side < 0, v: this.catch, steel: !!this.rail }); this.catch = 0; }
    else p.events.push({ type: l.hand ? 'hold' : 'scuff', x, z, y: l.at.y, left: l.side < 0, v: force, grip: l.grip, steel: !!this.rail });
    this.surge = Math.min(1.5, this.surge + (l.hand ? .55 : .7) * force);
    // the odd hand goes on badly and has to be moved a little; the odd foot comes straight off again
    if (l.hand && l.again === 0 && this.rand(10) < .12 + .1 * (1 - l.grip)) l.again = .09 + .14 * this.rand(11);
    if (!l.hand && this.rand(10) < .03 + .05 * (1 - l.grip) && this.time > 1.2) l.again = .1 + .25 * this.rand(11);
    if (l.again < 0) l.again = 0;
  }

  // ---------------------------------------------------------------- which way
  // What the keys ask for, as a way along the surface (into this.go). Returns whether they ask for any.
  // Held keys carry on: `go` is turned with the surface under it (advance), not worked out again.
  steer(dt, p, f, s) {
    const { N, b, t, go } = this, code = (f + 1) * 3 + s + 1;
    if (!f && (!s || this.rail)) { this.keys = -1; return false; }
    if (this.rail) { set(go, b.x * f, b.y * f, b.z * f); return true; }   // (whichever way they look)
    const roof = N.y < -.78, hx = -Math.sin(p.yaw), hz = -Math.cos(p.yaw);
    if (code !== this.keys || Math.abs(Math.atan2(Math.sin(p.yaw - this.seen), Math.cos(p.yaw - this.seen))) > .6) {
      this.keys = code; this.seen = p.yaw;
      if (roof) {
        // under a roof: the way they look, and to either side of it
        set(go, hx * f - hz * s, 0, hz * f + hx * s);
      } else {
        const h = Math.hypot(N.x, N.z) || 1, ahead = hx * t.x + hz * t.z, look = -(hx * N.x + hz * N.z) / h;
        const square = smooth((Math.abs(look) - .2) / .3), right = -hz * t.x + hx * t.z;
        const wv = f * square, wu = s * (square * Math.sign(right || 1) + (1 - square) * right) + f * ahead * (1 - square);
        set(go, b.x * wv + t.x * wu, b.y * wv + t.y * wu, b.z * wv + t.z * wu);
      }
      flat(go, N);
      if (Math.hypot(go.x, go.y, go.z) < .05) { set(go, b.x, b.y, b.z); }
      norm(go);
    }
    // on anything but a roof, up stays up and along stays level, however the facets turn them
    const steep = 1 - N.y * N.y;
    if (steep > .3) {
      set(W, 0, 1, 0); norm(flat(W, N));
      const v = dot(go, W);
      if (!s && Math.abs(v) > .35) { add(go, W, Math.sign(v) * dt * 5 * steep); norm(flat(go, N)); }
      else if (s && !f && Math.abs(v) < .6) { add(go, W, -v * dt * 4 * steep); norm(flat(go, N)); }
    }
    return true;
  }

  // ---------------------------------------------------------------- one step on the wall
  advance(dt, p, keys) {
    const { C, V, N, b, t, go, limbs } = this;
    this.time += dt; this.stagger -= dt; p.dryT += dt;
    // They hold on while the key is down, and not a moment longer (but for one paused away under them).
    const wants = !!(keys.Space || keys.climb);
    this.down = !!keys.Space;
    this.grace = wants ? 0 : Math.max(0, this.grace - dt);
    const on = wants || this.grace > 0;
    if (this.mantle) {
      if (!on && this.mantle.t < OVER * this.mantle.time) this.leave(p); else this.getOver(dt, p);
      return;
    }
    if (this.lower) { this.goDown(dt, p); return; }   // (a second of it, and no letting go before there is something to let go of)
    if (!on) { this.leave(p); return; }
    const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const going = this.steer(dt, p, f, s) && this.hung;
    const pace = (keys.ShiftLeft || keys.ShiftRight ? HURRY : 1) * (1 + 1.2 * (p.boost - 1));
    const faces = this.near.gather(p.chunks, C.x, C.y, C.z);

    // ---- the top: is there somewhere to stand up there?
    if (going && dot(go, b) > .3 && (this.tried -= dt) <= 0) {
      this.tried = .06;
      if (this.top(p, faces, pace)) return;
    }

    // ---- limbs on their way
    let aloft = 0, handUp = 0, footUp = 0, held = 0;
    for (const l of limbs) {
      l.age += dt; l.wait -= dt;
      if (l.moving) {
        l.t += dt;
        const q = unit(l.t / l.time), k = smooth(q), arc = 4 * q * (1 - q) * l.lift;
        l.at.x = l.from.x + (l.to.x - l.from.x) * k + l.n.x * arc; l.at.y = l.from.y + (l.to.y - l.from.y) * k + l.n.y * arc; l.at.z = l.from.z + (l.to.z - l.from.z) * k + l.n.z * arc;
        if (q === 1) this.land(p, l);
        else { aloft++; if (l.hand) handUp = l.side; else footUp = l.side; }
      } else if (l.away > 0) {   // off the wall: a hand hangs down and is shaken out, a foot looks for something
        l.away -= dt; aloft++; if (l.hand) handUp = l.side;
        const k = Math.min(1, 9 * dt), y = l.hand ? -.24 + .02 * Math.sin(this.time * 31) : FOOT.v;
        l.at.x += (C.x + t.x * l.side * .27 + b.x * y - l.at.x) * k; l.at.y += (C.y + t.y * l.side * .27 + b.y * y - l.at.y) * k; l.at.z += (C.z + t.z * l.side * .27 + b.z * y - l.at.z) * k;
        if (going && l.away > .2 && l.hand) l.away = 0;
      } else if (l.set && l.again > 0 && (l.again -= dt) <= 0) {
        if (l.hand) {   // feel for the good part of it
          set(l.from, l.at.x, l.at.y, l.at.z); set(l.to, l.at.x, l.at.y, l.at.z); add(add(l.to, t, (this.rand(15) - .5) * .05), b, .012);
          l.lift = .03; l.tgrip = l.grip; l.tid = l.id; l.time = .11 + .06 * this.rand(16); l.t = 0; l.moving = true; l.set = false; l.again = -1;
        } else {
          l.set = false; l.again = 0; add(V, b, -.35 - .3 * this.rand(17)); this.n++;
          p.events.push({ type: 'slip', x: l.at.x, z: l.at.z, left: l.side < 0, v: .7 + .6 * this.rand(18), steel: !!this.rail });
        }
      }
      if (l.set) held++;
    }
    if (!this.hung) {   // caught out of the air: nothing holds them up before the first hand is on it
      if (limbs[0].set || limbs[1].set) this.hung = true;
      else if (this.time > .5) { this.leave(p); return; }   // (there was nothing there to hold)
      else V.y -= GRAVITY * dt;
    }
    // ---- who goes next: the one furthest behind. Never both hands, nor both feet, nor an arm and a leg
    // on the same side while they still have a choice.
    if (aloft < 2 && (this.stagger <= 0 || !aloft)) {
      let next = null, most = 0;
      for (const l of limbs) {
        if (l.moving || l.away > 0 || l.wait > 0 || (l.hand ? handUp : footUp)) continue;
        const r = l.hand ? HAND : FOOT, dx = l.at.x - C.x, dy = l.at.y - C.y, dz = l.at.z - C.z;
        const du = l.ru - (dx * t.x + dy * t.y + dz * t.z), dv = l.rv - (dx * b.x + dy * b.y + dz * b.z);
        let lag;
        if (!l.set) lag = 1 + (l.hand ? .5 : 0);                          // (on nothing: at once)
        else if (going) {
          const gu = dot(go, t), gv = dot(go, b);
          lag = du * gu + dv * gv + r.lead * .55 + Math.max(0, Math.abs(du * gv - dv * gu) - .2);
        } else lag = Math.hypot(du, dv) - .34;
        if ((l.hand ? footUp : handUp) === l.side) lag -= .3;
        if (lag > most) { most = lag; next = l; }
      }
      if (next) {
        const r = next.hand ? HAND : FOOT, lead = going ? r.lead * (.8 + .4 * this.rand(12)) : 0;
        const G = set(goal, C.x, C.y, C.z);
        add(add(add(G, N, -OUT + .05), t, next.side * r.u), b, r.v);
        add(G, V, .16 / pace);
        if (going) add(G, go, lead);
        next.again = 0;
        this.reach(p, next, G, going ? go : null, pace, faces);
      }
    }
    // hanging about on a wall is tiring: every few seconds one hand comes off and is shaken
    this.still = going ? 0 : this.still + dt;
    if (this.still > 3.2 && !aloft && limbs.every((l) => l.set)) {
      const l = limbs[this.rand(19) < .5 ? 0 : 1];
      this.still = -2.5 * this.rand(20); this.n++;
      l.away = .8 + .9 * this.rand(21); l.set = false;
    }

    // ---- the chest: carried the way they are going, in surges, as each limb takes the load
    this.surge *= Math.exp(-dt * 5.5 * pace);
    const roof = unit((-N.y - .3) / .6);
    let speed = going ? PACE * pace * (.57 + .7 * this.surge) * (1 - .3 * roof) * (held < 2 ? .6 : 1) : 0;
    let wx = go.x * speed, wy = go.y * speed, wz = go.z * speed;
    // (something over their head: edge along to the side it is open on)
    if (this.drift) { wx += t.x * this.drift; wy += t.y * this.drift; wz += t.z * this.drift; }
    if (!going) { wx = wy = wz = 0; }
    if (this.hung) {   // (a fall is stopped as hard as two arms can, and takes them down the wall meanwhile)
      wx -= V.x; wy -= V.y; wz -= V.z;
      const k = Math.min(1 - Math.exp(-dt * 11), ARREST * dt / Math.max(Math.hypot(wx, wy, wz), 1e-6));
      V.x += wx * k; V.y += wy * k; V.z += wz * k;
    }
    const ox = C.x, oy = C.y, oz = C.z;
    add(C, V, dt);
    if (this.rail) {
      add(C, t, ((this.rail.x - C.x) * t.x + (this.rail.z - C.z) * t.z) * (1 - Math.exp(-dt * 6)));   // (square on to it)
      if (going && go.y < 0 && C.y - CHEST < p.waterLevel - SWIM + .04 && this.deep(p)) { this.pose(p); this.afloat(p); return; }
    }

    // ---- what is it hanging off? Everything about as near as the nearest counts, so the way out of the
    // surface swings round from one face to the next.
    let least = 1e9, nearest = 1e9;
    const seen = SEEN; seen.length = 0;
    for (const face of faces) {
      if (!face.held && face.n[1] < WALK_NY) continue;
      if (face.n[0] * C.x + face.n[1] * C.y + face.n[2] * C.z < face.plane) continue;
      if (face.n[1] >= WALK_NY && this.ground > -1e8) continue;   // (the floor they are leaving)
      const d = Math.sqrt(closest(face, C.x, C.y, C.z, Q));
      if (d > 1.15) continue;
      least = Math.min(least, d);
      let e = d, x = C.x - Q[0], y = C.y - Q[1], z = C.z - Q[2];
      // (what the head, or going down the hips, is coming up against counts as well: they fold out of its way)
      if (going) {
        const k = go.x * b.x + go.y * b.y + go.z * b.z < -.5 ? -.45 : .45, hx = C.x + b.x * k, hy = C.y + b.y * k, hz = C.z + b.z * k;
        const h = Math.sqrt(closest(face, hx, hy, hz, Q)) + .1, ux = hx - Q[0], uy = hy - Q[1], uz = hz - Q[2];
        if (h < e && ux * go.x + uy * go.y + uz * go.z < -.3 * h) { e = h; x = ux; y = uy; z = uz; }
      }
      // (between two walls that face each other they stay on the one they are on; but where a wall runs up
      // into a roof that leans back over it, and they are getting nowhere, the roof is the way on)
      if ((x * N.x + y * N.y + z * N.z) < (going && this.stuck > .3 ? -.88 : -.25) * Math.hypot(x, y, z)) continue;
      nearest = Math.min(nearest, e); seen.push([e, x, y, z]);
    }
    const lost = least > 1.1;
    if (lost) { set(C, ox, oy, oz); set(V, 0, 0, 0); }   // (as far as the arms go: there is no more of it this way)
    set(W, 0, 0, 0);
    for (const [d, x, y, z] of seen) { const w = Math.max(0, 1 - (d - nearest) / .22) ** 2 / Math.max(Math.hypot(x, y, z), .02); W.x += x * w; W.y += y * w; W.z += z * w; }
    if (Math.hypot(W.x, W.y, W.z) > 1e-3) {
      norm(W);
      const c = clamp(dot(N, W), -1, 1), turn = Math.acos(c), step = Math.min(1, dt * Math.min(8, Math.max(5 * pace, 9 * turn)) / Math.max(turn, .02));
      const ax = N.x, ay = N.y, az = N.z;
      N.x += (W.x - N.x) * step; N.y += (W.y - N.y) * step; N.z += (W.z - N.z) * step;
      if (Math.hypot(N.x, N.y, N.z) < .1) set(N, ...faceAcross(W, b));
      norm(N);
      // the way they are going, and the body, turn with it
      carry(go, ax, ay, az, N); carry(b, ax, ay, az, N); carry(V, ax, ay, az, N, true);
    }
    // ... and the body rights itself: head up on a wall, head first along a roof
    const steep = 1 - N.y * N.y;
    if (N.y > -.78) { set(W, 0, 1, 0); flat(W, N); add(b, W, dt * 5 * steep); } else if (going) add(b, go, dt * 2.5);
    norm(flat(b, N));
    this.frame();

    // ---- and it stays that far off it, nearer when an arm pulls it in; no part of it goes into anything
    const out = OUT + (going ? 0 : .05) - (handUp ? (going ? .04 : 0) + .08 * this.stretch : 0) + .02 * (vnoise(443, this.time * .7, this.salt) - .5);
    const pull = (lost ? 0 : clamp(out - least, -.5, .5)) * (1 - Math.exp(-dt * 9));
    add(C, N, pull);
    this.clear(C, TRUNK, faces);
    set(W, C.x, C.y, C.z); add(add(W, b, .4), N, .03);
    let hx = W.x, hy = W.y, hz = W.z;
    if (this.clear(W, HEAD, faces)) { C.x += W.x - hx; C.y += W.y - hy; C.z += W.z - hz; this.clear(C, TRUNK, faces); }
    set(W, C.x, C.y, C.z); add(add(W, b, -.42), N, .02);
    hx = W.x; hy = W.y; hz = W.z;
    if (this.clear(W, HIPS, faces)) { C.x += (W.x - hx) * .6; C.y += (W.y - hy) * .6; C.z += (W.z - hz) * .6; this.clear(C, TRUNK, faces); }
    // (should all that ever leave the middle of the body on the wrong side of a face, take the step back)
    if (blocked(faces, ox, oy, oz, C) || inRock(p.chunks, C)) { set(C, ox, oy, oz); set(V, 0, 0, 0); this.jam += dt; } else this.jam = lost ? this.jam + dt : 0;

    // ---- the floor: down onto it and off; or over the edge and up onto it
    const under = this.floor(C.x, C.z, C.y + .1, C.y - CHEST - .3, faces);
    if (under !== null) {
      const feet = C.y - CHEST;
      // (where no key moves them, squeezed in or with nothing left in reach, in a doorway say, but with a floor under their feet: they stand on it)
      if (this.jam > .5 && feet < under + .06) { this.pose(p); this.stand(p, under); this.cool = .6; return; }
      if (this.time > .15 && feet < under + .06 && going && go.y < -.25 && this.room(C.x, under, C.z, faces)) { this.pose(p); p.x = C.x; p.z = C.z; this.stand(p, under); return; }
      if (N.y > .62 && feet < under + .2 && under > this.ground + .2 && this.room(C.x, under, C.z, faces)) { this.pose(p); p.x = C.x; p.z = C.z; this.stand(p, under); return; }
      if (feet < under && V.y < -2) {   // (a fall caught too near the floor: the feet are on it first)
        C.y = under + CHEST; this.pose(p); this.leave(p); this.spent = true;
        return;
      }
      if (feet < under) { C.y += Math.min(under - feet, 1.6 * dt * pace); V.y = Math.max(0, V.y); this.ground = under; this.hung = true; }
    }
    if (this.ground > -1e8 && C.y - CHEST > this.ground + .45) this.ground = -1e9;

    // ---- getting nowhere? Then there is something in the way overhead: along, to where there is not
    const made = ((C.x - ox) * go.x + (C.y - oy) * go.y + (C.z - oz) * go.z) / dt;
    this.stuck = going && made < .2 * speed ? this.stuck + dt : Math.max(0, this.stuck - 3 * dt);
    if (!going) this.drift = 0;
    else if (this.stuck > .35 && !this.drift && Math.abs(dot(go, b)) > .7) this.drift = this.open(faces) * .5 * pace;
    else if (this.drift && this.stuck <= 0) this.drift = 0;

    // arms and legs are only so long: whatever cannot keep up comes off
    for (const l of limbs) if (l.set) {
      const x = l.at.x - C.x - t.x * l.side * (l.hand ? .18 : .09) - b.x * (l.hand ? .3 : -.17), y = l.at.y - C.y - t.y * l.side * (l.hand ? .18 : .09) - b.y * (l.hand ? .3 : -.17), z = l.at.z - C.z - t.z * l.side * (l.hand ? .18 : .09) - b.z * (l.hand ? .3 : -.17);
      if (x * x + y * y + z * z > ((l.hand ? ARM : LEG) + .06) ** 2) { l.set = false; l.id = 0; }
    }

    p.speed = Math.hypot(C.x - ox, C.y - oy, C.z - oz) / dt;
    // what the trunk does with all that: tips towards the lower hand, and nods as a reach pulls it in
    const [l, r] = limbs, slope = clamp(((r.at.x - l.at.x) * b.x + (r.at.y - l.at.y) * b.y + (r.at.z - l.at.z) * b.z) * .5, -.3, .3);
    this.tilt += ((slope * .24 - dot(V, t) * .05 + (handUp ? handUp * .035 : 0)) - this.tilt) * (1 - Math.exp(-dt * 7));
    this.nod += ((going ? -.02 * V.y : 0) + (handUp ? .025 : 0) - this.nod) * (1 - Math.exp(-dt * 6));
    // forearms fill up on a long wall, faster on bad holds and hanging off a roof, and empty at rest
    const load = (going ? .045 * pace : -.09) + .05 * roof + .05 * (2 - (l.set ? l.grip : 1) - (r.set ? r.grip : 1));
    this.pump = clamp(this.pump + load * dt, 0, 1);
    this.lean = (this.lean || 0) + ((handUp ? -handUp * .05 : 0) + (footUp ? -footUp * .025 : 0) - (this.lean || 0)) * (1 - Math.exp(-dt * 6));
    this.pose(p);
  }
  // is the water they hang over too deep to stand in?
  deep(p) {
    const c = p.chunks.cell(Math.floor(p.x / CELL), Math.floor(p.z / CELL), p.y + .9), i = p.chunks.ci;
    return !!c && c.wat[i] - c.F[i] > SWIM;
  }
  // which side (-1, 1; 0 neither) is there more room over their head on?
  open(faces) {
    const { C, b, t } = this, up = (k) => {
      const h = rayFaces(faces, C.x + t.x * k, C.y + t.y * k, C.z + t.z * k, b.x, b.y, b.z, 1.6);
      return h ? h.t : 1.6;
    };
    const l = Math.max(up(-.45), up(-.9)), r = Math.max(up(.45), up(.9)), m = up(0);
    return Math.max(l, r) < m + .25 ? 0 : l > r ? -1 : 1;
  }

  // where all that puts the walker, and the eyes
  pose(p) {
    const { C, N, b, t, eye } = this;
    p.x = C.x; p.y = C.y - CHEST; p.z = C.z;
    p.vx = this.V.x; p.vy = this.V.y; p.vz = this.V.z; p.grounded = true; p.roof = 1e9;
    // out from the wall as far as hanging back on straight arms takes the head: nearer, there is nothing in
    // the picture but plywood
    set(eye, C.x, C.y, C.z); add(add(add(eye, b, EYE), N, .2), t, this.lean || 0);
    set(this.off, eye.x - p.x, eye.y - p.y - 1.62, eye.z - p.z);
  }
  // where a hand or a foot is (for the arms and legs of handheld.js and legs.js)
  place(out, hand, side) { const l = this.limbs[(hand ? 0 : 2) + (side < 0 ? 0 : 1)]; out.x = l.at.x; out.y = l.at.y; out.z = l.at.z; }

  // ---------------------------------------------------------------- the top
  // Somewhere to stand just over the edge above, with a clear way up and in? Then get over it.
  top(p, faces, pace) {
    const { C, N, b } = this;
    if (N.y < -.75) return false;
    const h = Math.hypot(N.x, N.z);
    if (h < .2) return false;
    const ix = -N.x / h, iz = -N.z / h;
    for (const o of [.62, .8, 1, 1.2]) {
      const x = C.x + ix * o, z = C.z + iz * o, y = this.floor(x, z, C.y + .72, C.y - .75, faces);
      if (y === null || y < C.y - CHEST + .3) continue;
      if (!this.room(x, y, z, faces)) continue;
      // up first, then in (an arm's length off the wall is as near as the way up goes)
      let ok = true;
      const T = y + CHEST;
      for (let k = 1; k <= 5 && ok; k++) ok = this.free(set(W, C.x, C.y + (T - C.y) * k / 5, C.z), TRUNK - .05, faces) && this.free(set(W, C.x, C.y + .4 + (T - C.y) * k / 5, C.z), HEAD - .03, faces);
      for (let k = 1; k <= 4 && ok; k++) ok = this.free(set(W, C.x + (x - C.x) * k / 4, T, C.z + (z - C.z) * k / 4), TRUNK - .05, faces) && this.free(set(W, C.x + (x - C.x) * k / 4, T + .4, C.z + (z - C.z) * k / 4), HEAD - .03, faces);
      if (!ok) continue;
      // both hands on the edge
      const rise = T - C.y, edge = Math.max(y, C.y + .1);
      this.n++;
      this.mantle = {
        x, y, z, t: 0, time: (1.1 + .34 * this.rand(22)) * (.62 + .38 * unit(rise / 1.2)) / Math.min(1.6, pace), stall: .5 + .16 * this.rand(23), side: this.rand(24) < .5 ? -1 : 1, beat: 0,
        fx: C.x, fy: C.y, fz: C.z, ex: this.eye.x, ey: this.eye.y, ez: this.eye.z, edge,
      };
      const [l, r] = this.limbs;
      for (const a of [l, r]) { set(a.at, C.x + ix * .42, y, C.z + iz * .42); add(a.at, this.t, a.side * .22); a.set = true; a.moving = false; a.away = 0; }
      p.events.push({ type: 'mantle', x: p.x, z: p.z, v: 1, steel: !!this.rail });
      this.getOver(0, p);
      return true;
    }
    return false;
  }
  // Over the edge: a push off both palms that nearly runs out half way, a knee, and up.
  getOver(dt, p) {
    const m = this.mantle, q = unit((m.t += dt) / m.time), { C, eye } = this;
    const lift = m.stall * smooth(q / .36) + (1 - m.stall) * smooth((q - .27) / .37), over = smooth((q - .52) / .48);
    if (m.beat < 1 && q > .3) { m.beat = 1; p.events.push({ type: 'scuff', x: C.x, z: C.z, y: m.y, left: m.side < 0, v: 1.3, grip: .5 }); }
    if (m.beat < 2 && q > .68) { m.beat = 2; p.events.push({ type: 'knee', x: m.x, z: m.z, v: .8 }); }
    const x = C.x, y = C.y, z = C.z;
    set(C, m.fx + (m.x - m.fx) * over, m.fy + (m.y + CHEST - m.fy) * lift, m.fz + (m.z - m.fz) * over);
    p.x = C.x; p.y = C.y - CHEST; p.z = C.z;
    p.vx = p.vz = 0; p.vy = this.V.y = dt ? (C.y - y) / dt : 0; p.speed = 0; p.grounded = true; p.roof = 1e9;
    // the head goes from where it hung to over the feet, dipping forward on the way
    const in_ = smooth(q), dip = -.16 * Math.sin(Math.PI * unit((q - .2) / .7));
    set(this.off, (m.ex - m.fx) * (1 - in_), (m.ey - m.fy + CHEST - 1.62) * (1 - in_) + dip, (m.ez - m.fz) * (1 - in_));
    set(eye, p.x + this.off.x, p.y + 1.62 + this.off.y, p.z + this.off.z);
    p.haul = .5 * smooth(q / .3) * (1 - smooth((q - .62) / .38));
    this.tilt += (.1 * m.side * Math.sin(Math.PI * unit((q - .2) / .7)) - this.tilt) * (1 - Math.exp(-dt * 9));
    this.nod += (-.1 * Math.sin(Math.PI * unit(q * 1.4)) - this.nod) * (1 - Math.exp(-dt * 8));
    const [a, d, c, e] = this.limbs, kick = m.side < 0 ? c : e;
    for (const l of [a, d]) l.set = q < .7;
    for (const l of [c, e]) {
      l.set = l !== kick && q < .25;
      const k = smooth((q - (l === kick ? .22 : .5)) / .3);
      set(l.at, C.x + this.t.x * l.side * .12, Math.max(p.y + .06, l.at.y) * (1 - k) + (m.y + .05) * k, C.z + this.t.z * l.side * .12);
    }
    if (q < 1) return;
    p.haul = 0;
    this.stand(p, m.y);
  }
}
const Q = [0, 0, 0], W = vec(), joint = vec(), goal = vec(), SEEN = [];
// Turn v as the surface turned from normal a to N: a way along it stays one
function carry(v, ax, ay, az, N, loose) {
  const c = ax * N.x + ay * N.y + az * N.z, kx = ay * N.z - az * N.y, ky = az * N.x - ax * N.z, kz = ax * N.y - ay * N.x;
  if (c > .999999 || c < -.99) return;
  const d = (kx * v.x + ky * v.y + kz * v.z) / (1 + c), x = v.x, y = v.y, z = v.z;
  v.x = c * x + ky * z - kz * y + kx * d; v.y = c * y + kz * x - kx * z + ky * d; v.z = c * z + kx * y - ky * x + kz * d;
  if (!loose) norm(flat(v, N));
}
const faceAcross = (w, b) => [w.x * .5 + b.x * .5, w.y * .5 + b.y * .5, w.z * .5 + b.z * .5];
function inFront(f, o) {   // (h <= 0: only counts if o is right behind the face itself)
  const h = f.n[0] * o.x + f.n[1] * o.y + f.n[2] * o.z - f.plane;
  return Math.abs(closest(f, o.x, o.y, o.z, Q) - h * h) < 1e-6;
}
// is C in the middle of the rock?
const inRock = (chunks, C) => isRock(chunks, Math.floor(C.x / CELL), Math.floor(C.z / CELL), C.y) && chunks.rock.value(C.x, C.y, C.z) < 0;
// does the way from (x, y, z) to C go through a face from its front?
export function blocked(faces, x, y, z, C) {
  const dx = C.x - x, dy = C.y - y, dz = C.z - z, d = Math.hypot(dx, dy, dz);
  return d > 1e-6 && !!rayFaces(faces, x, y, z, dx / d, dy / d, dz / d, d);
}
