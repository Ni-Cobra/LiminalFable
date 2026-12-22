// Climbing a wall that has holds on it. The operator hangs from two hands and two feet, each of them
// on a hold that is really there (holds.js: the same ones the mesher drew), and goes up by moving
// one after the other: whichever limb has been left furthest behind looks for the next hold the way
// they mean to go, reaches for it while the opposite one gets ready, and the hips swing under
// whatever is holding them. Nothing here is a cycle played back: how far each reach goes, how long it
// takes and how the body leans all come out of where the holds happen to be, and out of an operator
// who is not very good at this (hashed, like every other variation in how they move, so a run can be
// repeated). They never fall by bad luck: a foot may cut loose, a hand may have to feel again, and
// where there is no hold to be had a shoe or a palm is pressed on the wall. Letting go is up to you.
//
// Space (or the comma) in front of a wall takes hold of it, also out of the air; then forward or
// Space is up, back is down, left and right along. At the top they get over the edge by themselves.
// With your back to the wall, forward or Space lets go of it.
import { CELL, SIDES, STEP_UP, BODY, wallTop, holdOf, storeyAt, floorOf, ceilOf } from './genlib.js';
import { columnHolds, wallSpan, VOLUME, JUG } from './holds.js';
import { frand, vnoise } from './rng.js';
import { Joint, clamp, unit } from './kinematics.js';

const R = .28;                          // the body's radius (player.js)
const REACH = .85;                      // how near the wall has to be to take hold of it (m)
const OUT = .375;                       // how far off the wall the body hangs
export const ARM = .627, LEG = .94;     // as in handheld.js and legs.js
const SHOULDER = 1.42, HIP = .93;
// where a limb is at home, from the body's feet: along the wall (times its side), up; how far beyond
// that it reaches; how long it takes
const HAND = { u: .2, v: 1.69, lead: .29, time: .19, per: .22 }, FOOT = { u: .14, v: .2, lead: .27, time: .16, per: .2 };
const smooth = (x) => { const t = unit(x); return t * t * (3 - 2 * t); };

const limb = (hand, side) => ({
  hand, side, u: 0, v: 0, w: 0, set: false, lip: false, grip: 0, id: 0, ru: 0, rv: 0, age: 9,
  moving: false, t: 0, time: 1, fu: 0, fv: 0, fw: 0, tu: 0, tv: 0, tw: 0, lift: 0, tlip: false, tgrip: 0, tid: 0, again: 0, away: 0,
});

export class Climber {
  constructor() {
    this.salt = 0;   // set by the operator (handheld.js)
    this.limbs = [limb(true, -1), limb(true, 1), limb(false, -1), limb(false, 1)];
    this.U = new Joint(); this.V = new Joint(); this.O = new Joint();
    this.reset();
  }
  reset() {
    this.on = false; this.mantle = null; this.down = false; this.cool = this.push = 0;
    this.tilt = this.nod = this.pump = 0; this.n = 0; this.yaw = 0; this.still = 0; this.t = 0;
    this.landing = null; this.edge = -1e9; this.aside = 0; this.lookT = 0; this.columns = new Map();
  }
  rand(i) { return frand(441, this.n, this.salt, i); }

  // ---------------------------------------------------------------- the wall
  // Is there a wall to climb within reach, that the operator is facing? { side, plane }
  wall(p, within = REACH) {
    const vx = -Math.sin(p.yaw), vz = -Math.cos(p.yaw);
    let best = null, most = .4;
    for (let d = 0; d < 4; d++) {
      const [dx, dz] = SIDES[d], face = vx * dx + vz * dz;
      if (face <= most) continue;
      const gx = Math.floor(p.x / CELL), gz = Math.floor(p.z / CELL);
      for (let k = 0; k < 3; k++) {   // out from under the body towards it, as long as the way is clear
        const x = gx + dx * k, z = gz + dz * k, c = p.chunks.cell(x, z);
        if (!c) break;
        const i = p.chunks.ci, s = storeyAt(c, i, p.y, STEP_UP), f = floorOf(c, i, s);
        if (f > 5000 || f > p.y + STEP_UP || ceilOf(c, i, s) < p.y + 1.2) break;
        const plane = (d < 2 ? x + (d === 1 ? 1 : 0) : z + (d === 3 ? 1 : 0)) * CELL, off = Math.abs((d < 2 ? p.x : p.z) - plane);
        if (off > within) break;
        if (!((holdOf(c, i, s) >> d) & 1)) continue;
        best = { side: d, plane }; most = face;
        break;
      }
    }
    return best;
  }
  // the wall's column of cells at `u` metres along it, at the height the body is at: how far up it
  // has holds and where it ends (holds.js), or null
  column(p, u) {
    const i = Math.floor(u / CELL), y = this.V.x, key = i * 64 + Math.round(y / 2);
    let e = this.columns.get(key);
    if (e !== undefined) return e;
    const d = this.side, [dx, dz] = SIDES[d], a = Math.round(this.plane / CELL);
    const x = d === 0 ? a : d === 1 ? a - 1 : i, z = d === 2 ? a : d === 3 ? a - 1 : i;
    e = null;
    const c = p.chunks.cell(x, z), ci = p.chunks.ci;
    if (c && c.F[ci] < 5000) {
      const k = storeyAt(c, ci, y, STEP_UP);
      if ((holdOf(c, ci, k) >> d) & 1) {
        const o = p.chunks.cell(x + dx, z + dz), oi = p.chunks.ci;
        if (o) {
          const s = wallSpan(c, ci, k, o, oi);
          e = { top: wallTop(o, oi, s.floor), floor: s.floor, holds: columnHolds(p.chunks.holdSeed || 0, d, a, i, s.lo, s.hi) };
        }
      }
    } else if (!c) return null;
    if (this.columns.size > 40) this.columns.clear();
    this.columns.set(key, e);
    return e;
  }
  // a place on the wall to the world, `w` out from it
  x(u, w) { return this.side < 2 ? this.plane + this.nx * w : u; }
  z(u, w) { return this.side < 2 ? u : this.plane + this.nz * w; }

  // where a hand or a foot is, in the world (for the arms and legs: handheld.js, legs.js)
  place(out, hand, side) {
    const l = this.limbs[(hand ? 0 : 2) + (side < 0 ? 0 : 1)], w = l.w + (hand ? .02 : .1);
    out.x = this.x(l.u, w); out.y = l.v + (hand ? 0 : .07); out.z = this.z(l.u, w);
  }

  // Could they stand on top of the wall if they got over it here? (all of the landing: like
  // Player.grab)
  over(p, u) {
    let T = -1e9;
    for (const o of [-.2, .2]) { const c = this.column(p, u + o); if (c && c.top !== null) T = Math.max(T, c.top); }
    if (T < -1e8) return null;
    const x = this.x(u, -.33), z = this.z(u, -.33);
    let stand = T, roof = 1e9;
    for (let gz = Math.floor((z - R) / CELL); gz <= (z + R) / CELL; gz++) for (let gx = Math.floor((x - R) / CELL); gx <= (x + R) / CELL; gx++) {
      const dx = x - clamp(x, gx * CELL, (gx + 1) * CELL), dz = z - clamp(z, gz * CELL, (gz + 1) * CELL);
      if (dx * dx + dz * dz >= R * R) continue;
      if (p.blocked(gx, gz, T)) return null;
      stand = Math.max(stand, p.fl); roof = Math.min(roof, p.cl);
    }
    if (roof - stand < BODY) return null;
    if (this.head(p, u) < stand + BODY) return null;                   // (and nothing hangs over the way up to it)
    return { u, x, z, T, stand, roof };
  }
  // how high the way up is clear for a body hanging `u` metres along the wall
  head(p, u) {
    const x = this.x(u, OUT), z = this.z(u, OUT);
    let roof = 1e9;
    for (let gz = Math.floor((z - R) / CELL); gz <= (z + R) / CELL; gz++) for (let gx = Math.floor((x - R) / CELL); gx <= (x + R) / CELL; gx++) {
      const dx = x - clamp(x, gx * CELL, (gx + 1) * CELL), dz = z - clamp(z, gz * CELL, (gz + 1) * CELL);
      if (dx * dx + dz * dz < R * R) roof = p.blocked(gx, gz, this.V.x) ? -1e9 : Math.min(roof, p.cl);
      if (roof < 0) break;
    }
    return roof;
  }

  // ---------------------------------------------------------------- taking hold, and letting go
  // Returns whether the operator is on the wall (and then `advance` moves them, nothing else does).
  prepare(dt, p, keys, wx, wz) {
    this.cool = Math.max(0, this.cool - dt);
    const press = !!(keys.Space || keys.Comma || keys.jumpPressed), fresh = press && !this.down;
    this.down = press || !!keys.climb;
    // (how long they have been walking into something and getting nowhere)
    this.push = p.grounded && p.speed < 1 && wx * wx + wz * wz > .1 ? this.push + dt : 0;
    if (!this.down || this.cool > 0 || p.swimming || p.climb || p.plunging || p.jump.loading) return false;
    // (held down, it takes a wall they walk or fall into; on a touch screen, walking into one is enough)
    if (!fresh && p.grounded && this.push < (press ? .02 : .25)) return false;
    if (!p.grounded && p.vy < -7.5) return false;                      // too fast to catch anything
    const w = this.wall(p, p.grounded && press ? REACH : .6);
    if (!w) return false;
    this.take(p, w);
    return true;
  }
  take(p, { side, plane }) {
    const [dx, dz] = SIDES[side];
    this.on = true; this.side = side; this.plane = plane; this.nx = -dx; this.nz = -dz;
    this.yaw = Math.atan2(-dx, -dz);
    this.columns.clear(); this.mantle = this.landing = null; this.still = this.t = this.aside = this.lookT = 0;
    this.U.reset(side < 2 ? p.z : p.x); this.V.reset(p.y); this.O.reset(Math.abs((side < 2 ? p.x : p.z) - plane));
    this.U.v = side < 2 ? p.vz : p.vx; this.O.v = side < 2 ? p.vx * this.nx : p.vz * this.nz;
    this.V.v = p.grounded ? 0 : clamp(p.vy, -4, 2);
    this.ground = p.grounded ? p.y : -1e9;
    this.stagger = 0; this.n++;
    for (const l of this.limbs) {
      l.moving = false; l.lip = false; l.again = l.away = 0; l.age = 9;
      l.set = !l.hand && p.grounded;                                   // the feet start on the floor
      l.u = this.U.x + l.side * .12; l.v = l.hand ? this.V.x + 1.05 : this.V.x; l.w = l.hand ? this.O.x - .2 : this.O.x;
      l.ru = l.side * (l.hand ? HAND.u : FOOT.u); l.rv = l.hand ? HAND.v : l.set ? 0 : FOOT.v; l.grip = 1; l.id = 0;
    }
    p.events.push({ type: 'grab', x: p.x, z: p.z, v: p.grounded ? .6 : Math.min(1.6, .8 - .2 * p.vy) });
  }
  leave(p, push) {
    this.on = false; this.cool = .35; this.mantle = null;
    p.vx = this.nx * push; p.vz = this.nz * push; p.vy = push ? .9 : Math.min(0, this.V.v);
    p.grounded = false; p.jump.down = true;
    p.events.push({ type: 'letGo', x: p.x, z: p.z });
  }
  stand(p) {   // off the wall and on their feet
    this.on = false; this.cool = .2; this.mantle = null;
    p.vx = p.vz = p.vy = 0; p.grounded = true;
    p.body.legs.replant(p);
  }

  // ---------------------------------------------------------------- reaching
  // does the wall end here well below the edge they are on their way to?
  low(p, u) {
    const c = this.column(p, u);
    return !!c && c.top !== null && c.top < this.edge - .25;
  }
  // Send limb l to the best hold near (u, v). (wu, wv): the way they are going.
  reach(p, l, u, v, wu, wv, pace) {
    const r = l.hand ? HAND : FOOT, B = l.hand ? SHOULDER : HIP, n = ++this.n;
    const bu = this.U.x + this.U.v * .2, by = this.V.x + clamp(this.V.v, -.8, 1) * .2;
    u += (this.rand(1) - .5) * .13; v += (this.rand(2) - .5) * .11;
    // (an edge lower than the one they are getting over would only hold them down: the hand goes across)
    if (l.hand && this.low(p, u)) for (let k = 1; k < 9; k++) { const at = u + ((this.landing ? this.landing.u : this.U.x) - u) * k / 8; if (!this.low(p, at)) { u = at; break; } }
    const e = this.column(p, u), top = e ? e.top : null;
    let best = .36, to = null;
    if (l.hand && top !== null && v > top - .13) to = { u, v: top, w: -.05, lip: true, grip: 1, id: 0 };
    else for (let q = -1; q <= 1; q++) {
      const c = this.column(p, u + q * CELL);
      if (!c) continue;
      for (const h of c.holds) {
        const at = h.v + h.h * (l.hand ? .16 : .34), du = h.u - u, dv = at - v;
        if (Math.abs(du) > .4 || Math.abs(dv) > .4) continue;
        const su = h.u - bu - l.side * (l.hand ? .18 : .09), sv = at - by - B;
        if (su * su + sv * sv > (l.hand ? .56 : .86) ** 2 || (!l.hand && sv > -.34)) continue;
        let bad = Math.hypot(du * 1.1, dv) + (1 - h.grip) * (l.hand ? .15 : .06) + .07 * frand(442, n, h.id);
        for (const o of this.limbs) if (o !== l) {
          if ((o.moving ? o.tid : o.id) === h.id) bad += h.kind === VOLUME || (h.kind === JUG && o.hand === l.hand) ? .14 : .5;
          // (hands and feet do not cross, or not by much)
          if (o.hand === l.hand && (h.u - (o.moving ? o.tu : o.u)) * l.side < -.06) bad += .3;
        }
        if ((wu || wv) && l.set && (h.u - l.u) * wu + (at - l.v) * wv < .06) bad += .35;   // that would be no further
        if (bad < best) { best = bad; to = { u: h.u, v: at, w: h.d * .7, lip: false, grip: h.grip, id: h.id }; }
      }
    }
    // nothing there: press on the wall itself (if there is a wall there)
    if (!to) to = { u: e ? u : clamp(u, this.U.x - .12, this.U.x + .12), v: Math.max(v, this.ground), w: .015, lip: false, grip: .25, id: 0 };
    l.fu = l.u; l.fv = l.v; l.fw = l.w;
    l.tu = to.u; l.tv = to.v; l.tw = to.w; l.tlip = to.lip; l.tgrip = to.grip; l.tid = to.id;
    l.ru = l.side * r.u + (this.rand(3) - .5) * .06; l.rv = r.v + (this.rand(4) - .5) * .06;
    if (to.lip) l.rv = 1.02;
    const far = Math.hypot(l.tu - l.fu, l.tv - l.fv);
    l.time = (r.time + r.per * far) * (.82 + .42 * this.rand(5)) * (to.grip < .5 ? 1.15 : 1) / pace;
    l.lift = .05 + .1 * far + .05 * this.rand(6);
    l.t = 0; l.moving = true; l.set = false; l.away = 0;
    this.stagger = l.time * (.3 + .3 * this.rand(7));
  }
  land(p, l) {
    l.moving = false; l.set = true; l.age = 0; l.lip = l.tlip; l.grip = l.tgrip; l.id = l.tid;
    l.u = l.tu; l.v = l.tv; l.w = l.tw;
    const x = this.x(l.u, .1), z = this.z(l.u, .1), force = .6 + .7 * this.rand(8);
    p.events.push(l.hand ? { type: 'hold', x, z, y: l.v, left: l.side < 0, v: force, grip: l.grip } : { type: 'scuff', x, z, y: l.v, left: l.side < 0, v: force, grip: l.grip });
    // the odd hand goes on badly and has to be moved a little; the odd foot comes straight off again
    if (l.hand && !l.lip && l.again === 0 && this.rand(9) < .13 + .1 * (1 - l.grip)) l.again = .09 + .14 * this.rand(10);
    if (!l.hand && this.rand(9) < .035 + .06 * (1 - l.grip) && this.t > 1.2) l.again = .1 + .25 * this.rand(10);
  }

  // ---------------------------------------------------------------- one step on the wall
  advance(dt, p, keys) {
    const { U, V, O, limbs } = this;
    this.t += dt; this.stagger -= dt;
    const press = !!(keys.Space || keys.Comma || keys.jumpPressed || keys.climb), fresh = press && !this.down;
    this.down = press;
    if (this.mantle) { this.getOver(dt, p); return; }
    // ---- what they want: up and along, as the wall lies to someone looking the way they do
    const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const sn = Math.sin(p.yaw), cs = Math.cos(p.yaw), look = sn * this.nx + cs * this.nz;   // 1: at the wall, -1: away from it
    const ahead = this.side < 2 ? -cs : -sn, right = this.side < 2 ? -sn : cs, square = smooth((Math.abs(look) - .2) / .3);
    if (look < -.45 && (fresh || f > 0) && this.t > .3) { this.leave(p, fresh ? 2.1 : .9); return; }
    let wv = clamp(f * square + (press ? 1 : 0), -1, 1), wu = s * (square * Math.sign(right) + (1 - square) * right) + f * ahead * (1 - square);
    const pace = (keys.ShiftLeft || keys.ShiftRight ? 1.4 : 1) * (1 + 1.2 * (p.boost - 1));
    // (no further along than there is wall to hold on to)
    if (Math.abs(wu) > .05 && !this.column(p, U.x + Math.sign(wu) * .34)) wu = 0;
    const amount = Math.hypot(wu, wv);
    if (amount > 1) { wu /= amount; wv /= amount; }
    const going = amount > .1;

    // ---- the top: is there somewhere to stand up there, here or a little to one side?
    let shift = 0;
    if (wv <= .1) this.aside = 0;
    if (wv > .1 && (this.lookT -= dt) <= 0) {
      this.lookT = .1;
      // (the edge right over them, then the nearest; one they have picked they keep, if it is any good)
      const c = this.column(p, U.x), was = this.landing, roof = this.head(p, U.x);
      let best = 1e9;
      this.landing = null; this.aside = 0;
      // (something hangs over them that does not hang over the wall just beside: out from under it first)
      if (V.x > roof - BODY - .9) for (const o of [.1, -.1, .2, -.2, .32, -.32, .45, -.45, .6, -.6]) {
        if (this.column(p, U.x + o + Math.sign(o) * .2) && this.head(p, U.x + o) > roof + .3) { this.aside = o; break; }
      }
      if (c && (c.top === null || V.x > c.top - 1.9)) for (const o of [was ? was.u - U.x : 0, 0, -.1, .1, -.2, .2, -.32, .32, -.45, .45]) {
        if (Math.abs(o) > .5 || (o && !this.column(p, U.x + o + Math.sign(o) * .2))) continue;
        const at = this.over(p, U.x + o), far = at && Math.abs(o) + (c.top !== null && Math.abs(at.T - c.top) > .05 ? 1 + .2 * at.T : 0) - (was && at.u === was.u ? .08 : 0);
        if (at && far < best) { best = far; this.landing = at; }
      }
    }
    const L = this.landing, over = this.column(p, U.x);
    this.edge = L ? L.T : over && over.top !== null ? over.top : -1e9;
    if (!L && this.aside) shift = clamp(this.aside, -.2, .2);
    if (L && wv > .1) {
      shift = clamp(L.u - U.x, -.2, .2);
      const [a, b] = limbs, ready = a.set && b.set && (a.lip || b.lip) && Math.min(a.v, b.v) > L.T - .3;   // (one of them may be on something higher beside it)
      if (ready && (V.x > L.T - 1.14 || (V.x < this.ground + .03 && L.T - V.x < 1.7)) && Math.abs(L.u - U.x) < .09) {
        this.mantle = { ...L, t: 0, time: (1.12 + .34 * this.rand(12)) / Math.min(1.4, pace), y: V.x, out: O.x, fu: U.x, stall: .5 + .16 * this.rand(13), side: this.rand(14) < .5 ? -1 : 1, beat: 0 };
        this.n++;
        p.events.push({ type: 'mantle', x: p.x, z: p.z, v: 1 });
        this.getOver(dt, p);
        return;
      }
    }

    // ---- limbs on their way
    let aloft = 0, handUp = 0, footUp = 0;
    for (const l of limbs) {
      l.age += dt;
      if (l.moving) {
        l.t += dt;
        const q = unit(l.t / l.time), k = smooth(q), arc = 4 * q * (1 - q);
        l.u = l.fu + (l.tu - l.fu) * k; l.v = l.fv + (l.tv - l.fv) * k + (l.hand ? .03 * arc : 0);
        l.w = l.fw + (l.tw - l.fw) * k + l.lift * arc;
        if (q === 1) this.land(p, l);
        else { aloft++; if (l.hand) handUp = l.side; else footUp = l.side; }
      } else if (l.away > 0) {   // resting: a hand hangs down and is shaken out
        l.away -= dt; aloft++; handUp = l.side;
        const k = Math.min(1, 9 * dt);
        l.u += (U.x + l.side * .27 + .02 * Math.sin(this.t * 31) - l.u) * k; l.v += (V.x + .86 - l.v) * k; l.w += (O.x - .02 - l.w) * k;
        if (l.away <= 0 || going) { l.away = 0; this.reach(p, l, U.x + l.side * HAND.u, V.x + HAND.v, 0, 0, pace); }
      } else if (l.set && l.again > 0 && (l.again -= dt) <= 0) {
        l.again = 0;
        if (l.hand) {   // feel for the good part of it
          l.fu = l.u; l.fv = l.v; l.fw = l.w; l.tu = l.u + (this.rand(15) - .5) * .05; l.tv = l.v + .012; l.tw = l.w; l.lift = .03;
          l.tlip = l.lip; l.tgrip = l.grip; l.tid = l.id; l.time = .11 + .06 * this.rand(16); l.t = 0; l.moving = true; l.set = false; l.again = -1;
        } else {
          l.set = false; V.v -= .35 + .3 * this.rand(17); this.n++;
          p.events.push({ type: 'slip', x: this.x(l.u, .1), z: this.z(l.u, .1), left: l.side < 0, v: .7 + .6 * this.rand(18) });
        }
      }
    }
    // ---- who goes next: the one furthest behind. Never both hands, nor both feet, nor an arm and a leg
    // on the same side while they still have a choice.
    if (aloft < 2 && (this.stagger <= 0 || !aloft)) {
      let next = null, most = 0;
      for (const l of limbs) {
        if (l.moving || l.away > 0 || (l.hand ? handUp : footUp)) continue;
        const du = U.x + shift + l.ru - l.u, dv = V.x + l.rv - l.v;
        let lag;
        if (!l.set) lag = 1 + (l.hand ? .5 : 0);                          // (on nothing: at once)
        else if (l.lip && wv > 0 && l.v < this.edge - .25) lag = V.x > l.v - 1.14 ? 1 : 0;
        else if (l.lip && wv >= 0 && Math.abs(du) < .16) lag = 0;       // (at the edge, and about to use it)
        else if (going) lag = du * wu + dv * wv + (l.hand ? HAND.lead : FOOT.lead) * .55 + Math.max(0, Math.abs(du * wv - dv * wu) - .2);
        else lag = Math.hypot(du, dv) - .34;
        if (Math.abs(shift) > .04) lag = Math.max(lag, Math.abs(du) - .06);   // (shuffling along to where they can get over)
        if ((l.hand ? footUp : handUp) === l.side) lag -= .3;
        if (lag > most) { most = lag; next = l; }
      }
      if (next) {
        const r = next.hand ? HAND : FOOT, lead = going ? r.lead * (.8 + .4 * this.rand(11)) : 0;
        const v = V.x + r.v + V.v * .22 + wv * lead;
        next.again = 0;
        this.reach(p, next, U.x + shift + next.side * r.u + U.v * .22 + wu * lead, next.hand ? v : Math.max(v, V.x + .02), wu, wv, pace);
      }
    }
    // standing about on a wall is tiring: every few seconds one hand comes off and is shaken
    this.still = going ? 0 : this.still + dt;
    if (this.still > 3.2 && !aloft && limbs.every((l) => l.set)) {
      const l = limbs[this.rand(19) < .5 ? 0 : 1];
      this.still = -2.5 * this.rand(20); this.n++;
      if (!l.lip) { l.away = .8 + .9 * this.rand(21); l.set = false; }
    }

    // ---- the body hangs where the limbs that hold it put it, and leans into the next move
    let su = 0, sv = 0, sum = 0, held = 0;
    for (const l of limbs) if (l.set) {
      const k = (l.hand ? .8 : 1.15) * (.35 + .65 * unit(l.age / .14));
      su += k * (l.u - l.ru); sv += k * (l.v - l.rv); sum += k; held++;
    }
    const w = 6.6 * Math.sqrt(pace);
    if (sum) {
      const lean = .055 * (handUp ? -handUp : 0) + .03 * (footUp ? -footUp : 0);
      U.drive(dt, su / sum + wu * .1 + shift * 1.8 + lean, w, .82);
      V.drive(dt, sv / sum + wv * .15 - .022 * (4 - held) + .006 * Math.sin(p.body.breath), w, .84);
    } else { V.v -= 9.81 * dt; V.x += V.v * dt; U.x += U.v * dt; }
    O.drive(dt, OUT + (going ? 0 : .045) - .055 * (handUp && going ? 1 : 0) + .02 * (vnoise(443, this.t * .7, this.salt) - .5), 9, .8);

    // arms and legs are only so long: what holds on pulls the body back, or comes off
    for (const l of limbs) if (l.set && !(V.x <= this.ground + .001 && l.hand)) {
      const jv = V.x + (l.hand ? SHOULDER : HIP), ju = U.x + l.side * (l.hand ? .18 : .09), jo = O.x - (l.hand ? .15 : .04) - l.w;
      const max = Math.sqrt(Math.max(.04, (l.hand ? ARM : LEG) ** 2 - jo * jo)), du = l.u - ju, dv = l.v - jv, d = Math.hypot(du, dv);
      if (d <= max) continue;
      if (!l.hand && held > 2) { l.set = false; held--; continue; }
      const k = (d - max) / d, away = (U.v * du + V.v * dv) / d;
      U.x += du * k; V.x += dv * k;
      if (away < 0) { U.v -= away * du / d; V.v -= away * dv / d; }
    }

    // ---- into the world: the floor below, the roof above, whatever stands beside the wall
    O.x = Math.max(R + .006, O.x);
    if (V.x > p.roof - BODY - .01) { V.x = Math.max(p.y, p.roof - BODY - .01); V.v = Math.min(0, V.v); }
    p.vx = this.side < 2 ? O.v * this.nx : U.v; p.vz = this.side < 2 ? U.v : O.v * this.nz; p.vy = V.v;
    const ox = p.x, oy = p.y, oz = p.z;
    p.x = this.x(U.x, O.x); p.z = this.z(U.x, O.x); p.y = V.x;
    const ground = p.collide();
    const u = this.side < 2 ? p.z : p.x, o = Math.abs((this.side < 2 ? p.x : p.z) - this.plane);
    if (Math.abs(u - U.x) > 1e-6) { U.x = u; U.v = this.side < 2 ? p.vz : p.vx; }
    if (o > O.x + 1e-6) O.x = o;
    if (V.x <= ground) { V.x = ground; V.v = Math.max(0, V.v); this.ground = ground; if (wv < -.1 && this.t > .15) { p.y = ground; this.stand(p); return; } }
    else if (this.ground > -1e8 && V.x > this.ground + .6) this.ground = -1e9;
    p.y = V.x; p.grounded = true;
    p.speed = Math.hypot(p.x - ox, p.y - oy, p.z - oz) / dt;

    // what the trunk does with all that: tips towards the lower hand, and nods as a reach pulls it in
    const [a, b] = limbs, slope = clamp((b.v - a.v) * .5, -.3, .3);
    this.tilt += ((slope * .24 - U.v * .05 + (handUp ? handUp * .035 : 0)) - this.tilt) * (1 - Math.exp(-dt * 7));
    this.nod += ((going ? -.02 * V.v : 0) + (handUp ? .025 : 0) - this.nod) * (1 - Math.exp(-dt * 6));
    // forearms fill up on a long wall, faster on bad holds, and empty at rest
    const load = (going ? .055 * pace : -.09) + .05 * (2 - (a.set ? a.grip : 1) - (b.set ? b.grip : 1));
    this.pump = clamp(this.pump + load * dt, 0, 1);
  }

  // Over the edge: a push off both palms that nearly runs out half way, a knee, and up.
  getOver(dt, p) {
    const m = this.mantle, q = unit((m.t += dt) / m.time);
    const lift = m.stall * smooth(q / .34) + (1 - m.stall) * smooth((q - .27) / .37), over = smooth((q - .6) / .4);
    if (m.beat < 1 && q > .3) { m.beat = 1; p.events.push({ type: 'scuff', x: p.x, z: p.z, y: m.T, left: m.side < 0, v: 1.3, grip: .5 }); }
    if (m.beat < 2 && q > .68) { m.beat = 2; p.events.push({ type: 'knee', x: m.x, z: m.z, v: .8 }); }
    const y = p.y, u = m.fu + (m.u - m.fu) * smooth(q / .5), o = m.out + (-.33 - m.out) * over + (R + .02 - m.out) * smooth(q / .3) * (1 - over);
    p.y = m.y + (m.stand - m.y) * lift; p.x = this.x(u, o); p.z = this.z(u, o);
    p.vx = p.vz = 0; p.vy = (p.y - y) / dt; p.speed = 0; p.grounded = true;
    if (over > .5) p.roof = m.roof;
    p.haul = .8 * smooth(q / .3) * (1 - smooth((q - .62) / .38));
    this.tilt += (.1 * m.side * Math.sin(Math.PI * unit((q - .2) / .7)) - this.tilt) * (1 - Math.exp(-dt * 9));
    this.nod += (-.1 * Math.sin(Math.PI * unit(q * 1.4)) - this.nod) * (1 - Math.exp(-dt * 8));
    const [a, b, c, d] = this.limbs, kick = m.side < 0 ? c : d;
    for (const l of [a, b]) { if (l.lip) { l.v = m.T; l.w = -.08; } l.set = q < (l.lip ? .7 : .4); }
    for (const l of [c, d]) {
      l.set = l !== kick && q < .25;
      const up = smooth((q - (l === kick ? .22 : .5)) / .3);
      l.u = u + l.side * .12; l.v = Math.max(l.v, p.y + .1) * (1 - up) + (m.T + .02) * up; l.w = .1 * (1 - up) - .2 * up;
    }
    if (q < 1) return;
    p.y = m.stand; p.haul = 0;
    this.V.x = m.stand;
    this.stand(p);
  }
}
