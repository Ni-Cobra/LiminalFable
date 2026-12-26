// What the lights do while something is after you. Not all of them: here and there a lamp has always been about to fail (which ones
// comes out of the seed and of where they hang), and now the nearest few do: they flutter, give up for a while, strike again and hold,
// each taking with it only what it lit. All the others stay on. Where the whole place hangs on one set of breakers (`breakers` in LEVELS)
// no lamp flickers at all: everything goes at once, for some seconds, and comes back in one go.
//
// Pure: no three.js, no audio, no DOM. What it does to the light is in `lamps`, `wide` and `all` (materials.js `failing`; `power` here is
// the same sum, for the camcorder's lamp and the hum), what is to be heard of it in `events`.
import { hash } from './rng.js';
import { ease } from './kinematics.js';
import { roomAt } from './places.js';

export const FAIL = {
  lamps: 4,             // so many of them fail at once, at most (as many soft balls in every shader)
  weak: .3,             // ... out of so many that ever would
  far: [24, 31],        // those within so far (m) of you; and let go of again past that
  wide: [1.7, 3.6, 10], // what goes dark with one: so far round it for every metre it hangs over the floor, at least and at most so far (m)
  flutter: [.3, 1],     // it flutters for so long (s) ...
  out: [.9, 3],         // ... is out for so long ...
  hold: [1.6, 5],       // ... and holds for so long, over and over
  dark: [2, 4],         // the whole building: out for so long (s) ...
  first: 5,             // ... never sooner than this into a chase, and never for more than a third of it
};
const STRIKE = [0, 1, 1, 0, 1, 1, 0, 1, 0];   // a tube finding out whether it still can (1: dark), in steps of 45 ms
const rnd = ([a, b]) => a + Math.random() * (b - a);

export class Failing {
  constructor() {
    this.lamps = Array.from({ length: FAIL.lamps }, () => [0, 0, 0, 0]);   // where, and how much of the light there is gone (0..1)
    this.wide = Array(FAIL.lamps).fill(0);                                  // how far round it (m; 0: none)
    this.events = [];
    this.reset(0, false);
  }
  reset(seed, whole) {
    this.seed = seed; this.whole = !!whole; this.events.length = 0;
    this.slots = Array(FAIL.lamps).fill(null); this.wide.fill(0);
    this.all = 0;       // how much of the light of the whole building is gone
    this.on = false; this.t = 0; this.next = 0; this.look = 0;
  }
  say(type, l) { this.events.push(l ? { type, x: l.x, y: l.y, z: l.z } : { type }); }

  // env: chunks, p (the player), chase (it is after them)
  update(dt, { chunks, p, chase }) {
    this.events.length = 0;
    if (this.whole) this.breakers(dt, chase); else this.each(dt, chunks, p, chase);
    this.on = chase;
  }
  // (each time it is light for at least twice as long first as it is dark after: so never more than a third of it, whenever it ends)
  breakers(dt, chase) {
    if (chase && !this.on && !this.all) { this.t = rnd(FAIL.dark); this.next = Math.max(FAIL.first, 2 * this.t) + 3 * Math.random(); }
    if (this.all) {
      if (!chase) this.t = Math.min(this.t, .6);
      if ((this.t -= dt) <= 0) { this.all = 0; this.say('back'); this.t = rnd(FAIL.dark); this.next = 2 * this.t + 1 + 5 * Math.random(); }
    } else if (chase && (this.next -= dt) <= 0) { this.all = 1; this.say('blackout'); }
  }
  each(dt, chunks, p, chase) {
    if (chase && (this.look -= dt) <= 0) { this.look = .35; this.find(chunks, p); }
    for (let k = 0; k < FAIL.lamps; k++) {
      const s = this.slots[k];
      if (!s) continue;
      s.t -= dt;
      const was = s.dim;
      if (s.is === 'flutter') {
        if ((s.tog -= dt) <= 0) { s.dim = s.dim > .3 ? .15 * Math.random() : .4 + .5 * Math.random(); s.tog = .03 + (s.dim > .3 ? .08 : .2) * Math.random(); }
        if (s.t <= 0) { s.is = 'out'; s.t = rnd(FAIL.out); s.dim = .95; }
      } else if (s.is === 'out') {
        if (s.t <= 0 || !chase) { s.is = 'strike'; s.t = STRIKE.length * .045; this.say('strike', s); }
      } else if (s.is === 'strike') {
        s.dim = STRIKE[STRIKE.length - Math.ceil(s.t / .045)] ? .9 : 0;
        if (s.t <= 0) { s.is = 'hold'; s.t = rnd(FAIL.hold); s.dim = 0; }
      } else if (!chase || Math.hypot(s.x - p.x, s.z - p.z) > FAIL.far[1]) { this.slots[k] = null; this.wide[k] = this.lamps[k][3] = 0; continue; }   // (only ever let go of while it is on)
      else if (s.t <= 0) { s.is = 'flutter'; s.t = rnd(FAIL.flutter); s.tog = 0; }
      if (s.is !== 'strike' && Math.abs(was - s.dim) > .35) this.say('tick', s);
      this.lamps[k][3] = s.dim;
    }
  }
  // one more of those that would fail, if there is one: the nearest, and rather where they are going than behind them
  find(chunks, p) {
    const k = this.slots.indexOf(null);
    if (k < 0) return;
    const v = Math.max(1, Math.hypot(p.vx, p.vz)), fx = p.vx / v, fz = p.vz / v;
    let best = null, least = 1e9;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const L = chunks.get(chunks.pbi + i, chunks.pbj + j)?.lights;
      if (L) for (let n = 0; n < L.length; n += 4) {
        const x = L[n], y = L[n + 1], z = L[n + 2], dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
        // (those that flicker by themselves have a light of their own in the bake: they go on as they always do)
        if (L[n + 3] || y < p.y + 1.5 || y > p.y + 16 || d > FAIL.far[0]) continue;
        const s = d - .7 * (dx * fx + dz * fz);
        if (s >= least || hash(this.seed, x * 4, y * 4, z * 4) % 1000 > 1000 * FAIL.weak) continue;
        if (this.slots.some((o) => o && Math.hypot(o.x - x, o.z - z) < 4.5)) continue;
        least = s; best = { x, y, z };
      }
    }
    if (!best) return;
    const q = roomAt(chunks, best.x, best.y - .3, best.z), h = best.y - (q ? q.f : p.y), [per, a, b] = FAIL.wide;
    this.slots[k] = { ...best, is: 'flutter', t: rnd(FAIL.flutter), tog: 0, dim: 0 };
    this.lamps[k] = [best.x, best.y, best.z, 0]; this.wide[k] = Math.max(a, Math.min(b, per * h));
  }

  // how much of the baked light is left at a point: the same sum as `failing` in materials.js
  power(x, y, z) {
    let left = 1 - this.all;
    for (let k = 0; k < FAIL.lamps; k++) {
      const w = this.wide[k], l = this.lamps[k];
      if (w > 0 && l[3] > 0) left *= 1 - l[3] * (1 - ease((Math.hypot(x - l[0], (y - l[1]) * (y > l[1] ? 3 : .55), z - l[2]) / w - .3) / .7));
    }
    return left;
  }
}
