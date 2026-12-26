// Now and then something in the building does something: a row of lights goes out along a hall and comes back, a
// telephone rings two rooms off and stops when somebody gets near, a shower that was not running is. One at a time,
// minutes apart, and nothing ever comes of it.
//
// The rules (docs/levels.md): each has a real place, found by its sound (or it is seen), and is left to end by itself; it
// never says where the way out is, and none begins near one; and it is never the creature. While one is going on, or has
// just been, main.js does not let the creature turn up (`hold`), and none begins while that is there: so nothing here is
// ever a sign of it, nor the last thing before it comes. (Being due keeps nothing away: one that waited for its place would
// keep the creature waiting too, and places where it might be, that nobody has seen, are no creature.) If a chase begins all the same, it stops at once.
//
// Which, when and where comes out of the seed and of what the player does. The same kind does not come back for a long
// time (`REST`), on this tape or the next. Pure: no three.js, no audio, no DOM. What it wants heard is in `events` and
// `sound` (roomtone.js), what it does to the light in `out` (materials.js `power`, and `power` here for the lamp).
import { today } from './clock.js';
import { B, CELL } from './genlib.js';
import { makeRng, hash } from './rng.js';
import { ease } from './kinematics.js';
import { KIND, each, roomAt } from './places.js';
import { LEVELS } from './worldgen.js';

export const HAPPEN = {
  first: [60, 100],     // s of footage into a level before one is due (at least, and up to so much more)
  every: [150, 190],    // ... and after the last one
  after: 75,            // ... and after a chase
  tail: 9,              // s after one that the creature still stays away
  tries: 25,            // s that a kind has to find a place for itself, before another gets its turn
  wait: 60,             // s one may be due before it is let go of for a while
  exit: 45,             // m from a way out within which none begins
};
const REST = 20 * 60;   // s of real time before a kind may come back
const ALL = 1e5;
const smooth = (a, b, v) => ease((v - a) / (b - a));

export class Happenings {
  // memory: when each kind last happened, by `clock` (s: the calendar's, since it is kept from one visit to the next)
  constructor(memory = {}, clock = today) {
    this.memory = memory; this.clock = clock;
    this.events = [];
    this.out = { box: [0, 0, 0, 0], run: [1, 0, -ALL, ALL], air: [0, 0, 2, 0] };
    this.reset(0, 0);
  }
  reset(seed, level) {
    this.level = level; this.r = makeRng(hash(seed, level, 60119));
    this.stop();
    this.next = HAPPEN.first[0] + HAPPEN.first[1] * this.r();
    this.deck = []; this.tail = 0; this.wait = 0; this.tryT = 0; this.look = 0;
  }
  // over at once, whatever it was, and the lights back on
  stop() {
    this.on = null; this.name = ''; this.sound = null; this.hush = 0; this.pa = 0; this.hold = false; this.flutter = 0;
    this.out.air[3] = 0; this.events.length = 0;
  }
  // (for debugging: this kind, as soon as there is a place for it)
  force(kind) { this.next = 0; this.deck = [kind]; this.tryT = this.wait = -600; }

  // env: chunks, p (the player), eye { x, y, z }, yaw, clear(x, y, z) (a line of air from the eye to there), toys, water,
  // chase, free (the creature is not there), calm (they are on their feet, and the level is), exitDist, music and hum (0..1: how much
  // of the mall's music and of the hum of lights there is here)
  update(dt, env) {
    this.events.length = 0;
    if (env.chase) { if (this.on || this.hold) this.stop(); this.next = Math.max(this.next, HAPPEN.after); return; }
    if (this.on) {
      this.hold = true;
      if (!this.on(dt, env)) return;
      this.on = null; this.sound = null; this.hush = 0; this.pa = 0; this.out.air[3] = 0;
      this.next = HAPPEN.every[0] + HAPPEN.every[1] * this.r(); this.tail = HAPPEN.tail;
      return;
    }
    this.next -= dt; this.tail -= dt;
    this.hold = this.tail > 0;
    if (this.next > 0 || !env.free || env.exitDist < HAPPEN.exit) return;
    if ((this.wait += dt) > HAPPEN.wait) { this.wait = 0; this.next = 40; return; }   // (not here)
    if (!env.calm) return;
    if ((this.tryT += dt) > HAPPEN.tries) {
      this.tryT = 0; this.deck.shift();
      if (!this.deck.length) { this.next = 45; return; }   // (nothing here would do: later, somewhere else)
    }
    if ((this.look -= dt) > 0) return;
    this.look = .3;
    if (!this.deck.length) this.deck = this.r.shuffle(LEVELS[this.level].happens.filter((k) => this.clock() - (this.memory[k] ?? -1e9) > REST));
    const kind = this.deck[0];
    if (!kind) { this.next = 60; return; }
    const run = this[kind](env);
    if (!run) return;
    this.on = run; this.name = kind; this.hold = true;
    this.deck.shift(); this.tryT = 0; this.wait = 0;
    this.memory[kind] = this.clock();
  }

  // how much of the baked light is left at a point: the same as `power` in materials.js
  power(x, y, z) {
    const { box: b, run: s, air: a } = this.out;
    if (a[3] <= 0 || y < a[0] || y > a[1]) return 1;
    const d = Math.max(b[0] - x, x - b[2], b[1] - z, z - b[3]), t = x * s[0] + z * s[1];
    return 1 - a[3] * (1 - smooth(0, a[2], d)) * smooth(s[2] - 1.6, s[2] + 1.6, t) * (1 - smooth(s[3] - 1.6, s[3] + 1.6, t));
  }
  say(type, x, y, z, o) { this.events.push({ type, x, y, z, ...o }); }

  // the lamps within `far` metres that can be seen from here
  lamps(env, far, ok) {
    const { p, eye, chunks } = env, out = [], n = Math.ceil(far / (B * CELL)), bi = Math.floor(p.x / (B * CELL)), bj = Math.floor(p.z / (B * CELL));
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const L = chunks.get(bi + i, bj + j)?.lights;
      if (L) for (let k = 0; k < L.length; k += 4) {
        const x = L[k], y = L[k + 1], z = L[k + 2];
        if (y > p.y + 1.9 && y < p.y + 14 && Math.hypot(x - eye.x, z - eye.z) < far && ok(x, y, z, L[k + 3]) && env.clear(x, y - .25, z)) out.push({ x, y, z });
      }
    }
    return out;
  }
  // one of a kind of thing that is out of sight, `near` to `far` metres off
  hidden(env, kind, near, far) {
    const found = [];
    each(env.chunks, env.p, kind, far, (x, y, z, yaw, d) => { if (d > near && Math.abs(y - env.p.y) < 4 && !env.clear(x, y, z)) found.push({ x, y, z, yaw }); });
    return found.length ? this.r.pick(found) : null;
  }

  // ---- The lights of a hall, a row at a time: away from you, or towards you and over you; and, after a while, back
  row(env) {
    const { eye, yaw, p } = env, fx = -Math.sin(yaw), fz = -Math.cos(yaw), ax = Math.abs(fx) > Math.abs(fz), dir = Math.sign(ax ? fx : fz);
    const along = (l) => dir * (ax ? l.x : l.z), across = (l) => (ax ? l.z : l.x), here = along(eye), mid = across(eye);
    const L = this.lamps(env, 46, (x, y, z) => { const l = { x, z }, s = along(l) - here; return s > 2 && Math.abs(across(l) - mid) < Math.min(15, 4 + s * .8); }).sort((a, b) => along(a) - along(b));
    const rows = [];
    for (const l of L) { const s = along(l), q = rows.at(-1); if (q && s - q.s < 1.7) q.l.push(l); else rows.push({ s, l: [l] }); }
    if (rows.length < 4 || rows.at(-1).s - rows[0].s < 12) return null;
    // (most of it in the picture, or it is only a hall that has gone dark)
    if (rows.filter((q) => q.l.some((l) => { const x = l.x - eye.x, z = l.z - eye.z; return x * fx + z * fz > .88 * Math.hypot(x, z); })).length < Math.max(3, .6 * rows.length)) return null;
    const a = Math.min(...L.map(across)) - 4, b = Math.max(...L.map(across)) + 4, n = rows.length;
    // where the dark can end: before the first row (or behind you), between each two, and past the last
    const towards = this.r() < .35, edge = [towards ? here - 9 : (Math.max(here, rows[0].s - 4) + rows[0].s) / 2 - .4];
    for (let k = 1; k < n; k++) edge.push((rows[k - 1].s + rows[k].s) / 2);
    edge.push(rows[n - 1].s + 9);
    const lo = edge[0] - 6, hi = edge[n] + 6, O = this.out;
    O.box = ax ? [Math.min(dir * lo, dir * hi), a, Math.max(dir * lo, dir * hi), b] : [a, Math.min(dir * lo, dir * hi), b, Math.max(dir * lo, dir * hi)];
    O.air = [p.y - 6, Math.max(...L.map((l) => l.y)) + 3, 2.5, 0];
    const step = this.r.range(.34, .56), dark = this.r.range(4.5, 8), order = rows.map((_, k) => (towards ? n - 1 - k : k));
    // the dark, with the first `off` of them out and the first `back` lit again (they went first and come back first)
    const set = (off, back) => {
      const [z, w] = towards ? [edge[n - off], edge[n - back]] : [edge[back], edge[off]];
      O.run = ax ? [dir, 0, z, w] : [0, dir, z, w]; O.air[3] = off > back ? .97 : 0;
    };
    const sound = (type, k) => { const q = rows[order[k]].l; this.say(type, q.reduce((s, l) => s + l.x, 0) / q.length, q[0].y, q.reduce((s, l) => s + l.z, 0) / q.length); };
    let t = 0, off = 0, back = 0, rest = 0, strike = -1;
    return (dt) => {
      t += dt;
      if (off < n) {
        if (t >= step) { t = 0; sound('cut', off); off++; set(off, 0); }
      } else if (rest < dark) { rest += dt; t = 0; } else if (back < n) {
        // a tube strikes two or three times before it holds
        const q = Math.floor(t / .055), lit = [1, 0, 0, 1, 0, 1][q] ?? 1;
        if (strike < 0) { sound('strike', back); strike = 0; }
        set(off, back + lit);
        if (t > .4) { t = 0; strike = -1; back++; set(off, back); }
      } else return t > 1;
      return false;
    };
  }
  // ---- The tube you have just walked under begins to fail, and gives up. It is on again when you next come by
  tube(env) {
    const { p } = env;
    if (p.speed < .6) return null;
    const [l] = this.lamps(env, 6, (x, y, z, flick) => !flick && y < p.y + 5 && Math.hypot(x - p.x, z - p.z) < 1.2);
    if (!l) return null;
    const O = this.out, h = 1.5;
    O.box = [l.x - h, l.z - h, l.x + h, l.z + h]; O.run = [1, 0, -ALL, ALL]; O.air = [p.y - .5, l.y + 1, 3, 0];
    const failing = this.r.range(3, 5.5), s = this.sound = { kind: 'ballast', x: l.x, y: l.y, z: l.z, v: 0 };
    let t = 0, tog = .1, dim = 0, gone = 0;
    return (dt, env) => {
      t += dt;
      const { p } = env, d = Math.hypot(l.x - p.x, l.z - p.z);
      if (t < failing) {
        if ((tog -= dt) <= 0) {
          const was = dim;
          dim = dim > .4 ? .12 * this.r() : .5 + .42 * this.r();
          tog = (dim > .4 ? .03 + .1 * this.r() : .04 + .5 * this.r() ** 2) * (1 + (dim > .4 ? 1.6 * t / failing : 0));
          if (Math.abs(was - dim) > .3) this.say('tick', l.x, l.y, l.z);
        }
        O.air[3] = dim; s.v = 1 - dim * .8;
        return false;
      }
      O.air[3] = .93; s.v = 0;
      // (nobody sees it come back)
      gone = d > 7 && !env.clear(l.x, l.y - .25, l.z) ? gone + dt : 0;
      return gone > 1.2 || d > 34 || t > 70;
    };
  }
  // ---- Everything that hums stops, for three seconds or so; and starts again
  still(env) {
    if (env.p.speed < .3 || env.hum < .3) return null;
    const T = this.r.range(2.8, 4.2);
    let t = 0;
    return (dt) => { t += dt; this.hush = t < T ? 1 : 0; return t > T + 1.5; };
  }

  // ---- A telephone. Nobody gets to it: it stops when you are nearly there, or by itself
  phone(env) {
    const q = this.hidden(env, KIND.phone, 8, 26);
    if (!q) return null;
    const rings = this.r.int(6, 9), s = this.sound = { kind: 'bell', x: q.x, y: q.y, z: q.z, v: 0 };
    let t = -.4;
    return (dt, { p }) => {
      t += dt;
      const k = Math.floor(t / 5.2);
      s.v = t >= 0 && t - 5.2 * k < 1.9 ? 1 : 0;
      return k >= rings || Math.hypot(q.x - p.x, q.z - p.z, 1.6 * (q.y - p.y - 1)) < 5;
    };
  }
  // ---- A lift comes, somewhere behind a door that does not open: its bell, its doors, and after a moment its doors again
  lift(env) {
    const q = this.hidden(env, KIND.door, 6, 20);
    if (!q) return null;
    let t = 0, said = false;
    return (dt) => { if (!said) { said = true; this.say('lift', q.x, q.y, q.z); } return (t += dt) > 9; };
  }
  // ---- The public address: the chime, somebody opens the microphone, and that is all
  chime(env) {
    if (!(env.music > .4) && !LEVELS[this.level].pa) return null;
    const [l] = this.lamps(env, 18, (x, y, z) => Math.hypot(x - env.p.x, z - env.p.z) > 4);
    if (!l) return null;
    let t = 0, said = false;
    return (dt) => { this.pa = 1; if (!said) { said = true; this.say('chime', l.x, l.y, l.z); } return (t += dt) > 10.5; };
  }
  // ---- A case on wheels, pulled over the joints of a stone floor by somebody in no hurry, somewhere past a wall. It goes by, and stops
  wheels(env) {
    const { p, chunks } = env, a = this.r() * 6.283, out = (x, z) => { const q = roomAt(chunks, x, p.y + .4, z); return q && Math.abs(q.f - p.y) < 1 && !env.clear(x, p.y + .3, z) && !env.clear(x, p.y + 1.5, z); };
    // (from there to there, all of it out of sight; what there is between is none of anybody's business)
    for (let k = 0; k < 10; k++) {
      const b = a + k * .628, d = this.r.range(12, 20), x0 = p.x + Math.sin(b) * d, z0 = p.z + Math.cos(b) * d, way = b + Math.PI / 2 + this.r.range(-.4, .4), L = this.r.range(9, 14);
      const x1 = x0 + Math.sin(way) * L, z1 = z0 + Math.cos(way) * L;
      if (!out(x0, z0) || !out((x0 + x1) / 2, (z0 + z1) / 2) || !out(x1, z1)) continue;
      const s = this.sound = { kind: 'wheels', x: x0, y: p.y + .1, z: z0, v: 0, speed: 1 }, T = L / 1.05;
      let t = 0, off = 0;
      return (dt, env) => {
        t += dt;
        const u = Math.min(1, t / T);
        s.x = x0 + (x1 - x0) * u; s.z = z0 + (z1 - z0) * u;
        if (!off && (u === 1 || env.clear(s.x, p.y + .3, s.z) || env.clear(s.x, p.y + 1.5, s.z))) { off = t; this.say('stand', s.x, s.y, s.z); }
        s.v = off ? 0 : Math.min(1, t / 1.5);
        return off && t > off + 2;
      };
    }
    return null;
  }
  // ---- Underground: a train is coming. The rails begin to sing, then the air, then all of it; and it does not come out of the tunnel
  train(env) {
    const { p } = env; let q = null;
    if (p.y > -4) return null;
    each(env.chunks, p, KIND.rails, 26, (x, y, z, yaw, d) => { if (!q || d < q.d) q = { x, y, z, yaw, d }; });
    if (!q) return null;
    // (along the nearest track, from one way or the other)
    const way = this.r() < .5 ? -1 : 1, T = this.r.range(17, 23), ux = way * Math.abs(Math.cos(q.yaw)), uz = way * Math.abs(Math.sin(q.yaw)), s = this.sound = { kind: 'train', x: q.x + ux * 60, y: q.y + 1, z: q.z + uz * 60, v: 0, speed: 0 };
    let t = 0;
    return (dt, { p }) => {
      t += dt;
      const u = Math.min(1, t / T);
      const on = 60 - 46 * u + (p.x - q.x) * ux + (p.z - q.z) * uz; s.x = q.x + ux * on; s.z = q.z + uz * on; s.speed = u; s.v = t < T ? u ** 2.2 : Math.max(0, 1 - (t - T) / .5);   // (it is as if somebody had shut a door on it)
      return t > T + 4 || p.y > -2;
    };
  }
  // ---- Every board turns over at once, all of its leaves, for some seconds; and then they are as blank as before
  boards(env) {
    let q = null;
    each(env.chunks, env.p, KIND.board, 24, (x, y, z, yaw, d) => { if (d > 4 && (!q || d < q.d) && env.clear(x, y, z)) q = { x, y, z, d }; });
    if (!q) return null;
    const s = this.sound = { kind: 'leaves', x: q.x, y: q.y, z: q.z, v: 1 }, T = this.r.range(5, 8);
    let t = 0;
    return (dt) => { t += dt; this.flutter = t < T ? 1 : Math.max(0, 1 - (t - T) / 1.2); s.v = this.flutter; if (t > T + 2) this.flutter = 0; return t > T + 2; };
  }
  // ---- Water running in the showers, until somebody comes to look
  shower(env) {
    const q = this.hidden(env, KIND.shower, 6, 19);
    if (!q) return null;
    const s = this.sound = { kind: 'shower', x: q.x, y: q.y, z: q.z, v: 1 };
    let t = 0, off = 0;
    return (dt, env) => {
      if (!t) this.say('valve', q.x, q.y - 1, q.z);
      t += dt;
      const d = Math.hypot(q.x - env.p.x, q.z - env.p.z);
      if (!off && (t > 75 || d < 2.5 || (d < 12 && env.clear(q.x, q.y, q.z)))) { off = t; s.v = 0; this.say('valve', q.x, q.y - 1, q.z, { drips: 6 }); }
      return off && t > off + 6;
    };
  }
  // ---- A treadmill still going, with nobody on it. It has been going for a while; it runs down when you get to it
  treadmill(env) {
    const q = this.hidden(env, KIND.treadmill, 7, 24);
    if (!q) return null;
    const s = this.sound = { kind: 'treadmill', x: q.x, y: q.y, z: q.z, v: 0, speed: 1 };
    let t = 0, off = 0;
    return (dt, { p }) => {
      t += dt;
      if (!off) { s.v = Math.min(1, t / 5); if (t > 90 || Math.hypot(q.x - p.x, q.z - p.z) < 3) off = t; }
      else { s.speed = Math.max(0, 1 - (t - off) / 3.4); s.v = Math.min(s.v, Math.sqrt(s.speed)); }
      return off && t > off + 4;
    };
  }
  // ---- Something to ride, on a spring, rocking itself still behind a wall
  rocker(env) {
    const q = this.hidden(env, KIND.rocker, 5, 17);
    if (!q) return null;
    let t = 0, k = 0;
    const n = this.r.int(15, 22);
    return (dt, env) => {
      if (env.clear(q.x, q.y + .3, q.z)) return true;
      t += dt;
      if (t >= k * .52) { this.say('spring', q.x, q.y, q.z, { v: (1 - k / n) ** 1.3, odd: k & 1 }); k++; }
      return k >= n;
    };
  }
  // ---- In a classroom out of sight every chair is pushed back at the same moment. Nobody comes out
  lesson(env) {
    const q = this.hidden(env, KIND.clock, 7, 24);
    if (!q) return null;
    let t = 0;
    return (dt) => { if (!t) this.say('lesson', q.x, q.y - 1.8, q.z); return (t += dt) > 6; };
  }
  // ---- It drips into the pool in front of you, always in the same place, for a while
  drip(env) {
    const { p, eye, yaw, chunks } = env;
    if (p.swimming || p.waterDepth > .02) return null;
    const a = yaw + this.r.range(-.6, .6), d = this.r.range(2.8, 4.6), x = p.x - Math.sin(a) * d, z = p.z - Math.cos(a) * d;
    const q = roomAt(chunks, x, eye.y, z);
    if (!q || q.wat < q.f + .3 || q.wat > p.y + .1 || q.wat < p.y - 3 || q.c - q.wat > 9 || !env.clear(x, q.wat + .1, z)) return null;
    const n = this.r.int(9, 14), gap = this.r.range(1.05, 1.5);
    let t = 0, k = 0;
    return (dt, env) => {
      t += dt;
      if (t >= k * gap) { k++; env.water?.drop(x, z, q.wat, env.p); this.say('plip', x, q.wat, z); }
      return k >= n || Math.hypot(x - env.p.x, z - env.p.z) > 6 || env.p.swimming || env.p.waterDepth > .02;
    };
  }
  // ---- Balloons that are still moving when you come in
  balloon(env) {
    const near = [];
    for (const t of env.toys?.air || []) if (t.kind === 1 && !t.awake) { const d = Math.hypot(t.x - env.p.x, t.z - env.p.z); if (d > 5 && d < 17 && Math.abs(t.y - env.eye.y) < 3 && !env.clear(t.x, t.y, t.z)) near.push(t); }
    if (!near.length) return null;
    const a = this.r.pick(near), all = near.filter((t) => Math.hypot(t.x - a.x, t.z - a.z) < 1.8).slice(0, 6), way = this.r() * 6.283;
    let t = 0, seen = 0;
    return (dt, env) => {
      t += dt;
      if (seen || all.some((b) => env.clear(b.x, b.y, b.z))) seen += dt;
      env.toys.sway(all, dt, way, t, Math.max(0, 1 - seen / 5));
      return seen > 5 || t > 60;
    };
  }
  // ---- In a bowling alley: out of the dark, down the lane in front of you and the wrong way, a ball comes back
  bowl(env) {
    const { p, eye, yaw, skittles, chunks } = env;
    if (!skittles?.pins.length) return null;
    // (it comes from in front of where the pins are, so far off that nobody sees it begin)
    const far = skittles.pins.filter((q) => q.a === 0 && Math.abs(q.y - p.y) < .5 && Math.hypot(q.x - p.x, q.z - p.z) > 40);
    if (!far.length) return null;
    const q = this.r.pick(far), ax = Math.abs(q.x - p.x) > Math.abs(q.z - p.z), s = Math.sign(ax ? q.x - p.x : q.z - p.z), d = (u) => (ax ? [q.x - s*u, q.z] : [q.x, q.z - s*u]);
    if ((ax ? -Math.sin(yaw) : -Math.cos(yaw))*s < .6) return null;
    const [x, z] = d(9), h = roomAt(chunks, x, p.y + .4, z);
    if (!h || Math.abs(h.f - p.y) > .05 || Math.hypot(x - eye.x, z - eye.z) < 32 || h.lit > .3) return null;
    for (let u = 9; u < 28; u += 1) { const [a, b] = d(u), g = roomAt(chunks, a, p.y + .4, b); if (!g || Math.abs(g.f - h.f) > .01) return null; }
    const b = skittles.release(x, h.f, z, ax ? -s*3.6 : 0, ax ? 0 : -s*3.6);
    let t = 0;
    return (dt) => { t += dt; return !b.awake || t > 40; };
  }
  // ---- A ball comes rolling out of a doorway, and stops
  ball(env) {
    const { p, yaw, chunks, toys } = env;
    if (!toys) return null;
    const a = yaw + this.r.range(-.45, .45), d = this.r.range(3.5, 10), x = p.x - Math.sin(a) * d, z = p.z - Math.cos(a) * d, h = roomAt(chunks, x, p.y + .4, z);
    if (!h || Math.abs(h.f - p.y) > .7 || h.bal > h.f || h.wat > h.f || h.lit < .08 || !env.clear(x, h.f + .1, z)) return null;
    // from there, the way to somewhere out of sight that is all one floor
    for (let k = 0, b = this.r() * 6.283; k < 12; k++, b += .5236) {
      const u = Math.sin(b), v = Math.cos(b), flat = (s) => { const q = roomAt(chunks, x + u * s, h.f + .3, z + v * s); return q && Math.abs(q.f - h.f) < .02 && !(q.bal > q.f) && !(q.wat > q.f); };
      if (!flat(-.8) || !flat(-1.6)) continue;
      for (let s = .4; s < 4.5 && flat(s); s += .3) {
        const X = x + u * s, Z = z + v * s;
        if (s < 1 || !flat(s + .4) || env.clear(X, h.f + .15, Z) || env.clear(X, h.f + .9, Z)) continue;
        let t = 0;
        toys.release(X, h.f, Z, -u * .92 * (s + 1), -v * .92 * (s + 1));
        return (dt) => { if (!t) this.say('tock', X, h.f, Z); return (t += dt) > 6; };
      }
    }
    return null;
  }
}
