// The air going by somebody who falls. It begins out of nothing, and what there is of it grows with the speed, until it is all there is; and the water
// they fall into shuts it off. Three loops, made once and different in either ear, on tapes that run faster the faster they fall:
//
//   roar    the air itself, dark at first and opening up; it comes in gusts, and beats against each ear by itself
//   cloth   sleeves and the tails of a jacket, flapping, never quite evenly
//   walls   only in a shaft: its seams going by, close, one on this side and one on that, each with its pitch dropping as it passes, and a thin whistle in between
//
// They are made a slice a frame, while nobody needs them yet (all at once would be felt), and none of it is on the graph while nobody falls. `rushing` is pure.
import { Valve, filter, glide } from './recording.js';

const RATE = 12000;   // (there is nothing over 4 kHz in it)
const TAU = 2 * Math.PI, SLICE = 2047, SECONDS = { roar: 4.3, cloth: 3.1, walls: 3.7 };
export const FALL = {
  from: 5,          // m/s below which there is nothing to be heard (a jump off a table)...
  shaft: 1,         // ... and in a shaft
  full: 24,         // m/s at which there is all of it
  curve: 1.7,       // how late it comes up
  roar: .3, cloth: .1, walls: .1,   // how much of each there is then (RMS, before the camcorder)
  on: .09, off: .012,   // s: how fast it follows, and how fast it is shut off
};

// a smooth wandering between 0 and 1 that comes round again: `n` points of it over `len` samples
function* wander(len, n, rnd) {
  const p = Array.from({ length: n }, rnd), out = new Float32Array(len);
  for (let i = 0; i < len; i++) { const t = i / len * n, j = Math.floor(t), f = t - j; out[i] = p[j] + (p[(j + 1) % n] - p[j]) * f * f * (3 - 2 * f); if (!(i & SLICE)) yield; }
  return out;
}
// noise between two pitches that comes round again
function* band(len, rate, lo, hi, rnd) {
  const w = new Float32Array(len); for (let i = 0; i < len; i++) { w[i] = rnd() * 2 - 1; if (!(i & SLICE)) yield; }
  const out = new Float32Array(len), a = 1 - Math.exp(-TAU * hi / rate), b = 1 - Math.exp(-TAU * lo / rate);
  let x = 0, y = 0, z = 0;
  for (let i = -4000; i < len; i++) { const v = w[(i + len) % len]; x += a * (v - x); y += a * (x - y); z += b * (y - z); if (i >= 0) out[i] = y - z; if (!(i & SLICE)) yield; }
  return out;
}
// { roar, cloth, walls }, each two channels, RMS 1: returned at the end, after a great many small steps
export function* rushing(rate = RATE, rnd = Math.random) {
  const loud = function* (pair) { let s = 0; for (const d of pair) for (const v of d) s += v * v; const k = 1 / Math.sqrt(s / (2 * pair[0].length)); for (const d of pair) for (let i = 0; i < d.length; i++) { d[i] = 4 * Math.tanh(k * d[i] / 4); if (!(i & SLICE)) yield; } };   // (and none of it all at once)
  const size = (k) => Math.floor(SECONDS[k] * rate), pair = (n) => [new Float32Array(n), new Float32Array(n)];

  let n = size('roar');
  const gust = yield* wander(n, 6, rnd), roar = pair(n);
  for (const out of roar) {
    const air = yield* band(n, rate, 90, 900, rnd), top = yield* band(n, rate, 900, 4200, rnd), low = yield* band(n, rate, 45, 190, rnd), own = yield* wander(n, 11, rnd), beat = yield* wander(n, 58, rnd), fine = yield* wander(n, 170, rnd);
    // (against the ear: blows of low air, some thirteen a second, most of them nothing much)
    for (let i = 0; i < n; i++) { const g = .4 + .75 * gust[i] * (.4 + .6 * own[i]), b = beat[i] ** 3; out[i] = g * (air[i] * (.6 + .8 * fine[i] * beat[i]) + .3 * top[i] * (.3 + gust[i])) + 7 * low[i] * b * (.35 + .65 * own[i]); if (!(i & SLICE)) yield; }
  }
  yield* loud(roar);

  // something at `at` (s) with a side to it (-1 .. 1) in a loop: f(t, u) for `secs`
  const put = (to, at, secs, side, f) => {
    const len = to[0].length, i0 = Math.floor(at * rate), m = Math.floor(secs * rate), l = Math.cos((side + 1) * Math.PI / 4), r = Math.sin((side + 1) * Math.PI / 4);
    for (let i = 0; i < m; i++) { const v = f(i / rate, i / m), j = (i0 + i) % len; to[0][j] += l * v; to[1][j] += r * v; }
  };
  n = size('cloth');
  const cloth = pair(n), slap = yield* band(n, rate, 350, 1900, rnd), body = yield* band(n, rate, 60, 260, rnd), hard = yield* wander(n, 9, rnd);
  for (let t = 0, k = 0; t < SECONDS.cloth - .05; k++, t += .055 + .05 * rnd() + (rnd() < .12 ? .09 : 0)) {
    const v = (.25 + .75 * rnd()) * (.3 + hard[Math.floor(t * rate)]), o = Math.floor(rnd() * n), d = .016 + .022 * rnd();
    put(cloth, t, .16, (k & 1 ? 1 : -1) * (.25 + .5 * rnd()), (s) => { const e = Math.min(1, s / .004) * Math.exp(-s / d), j = (o + Math.floor(s * rate)) % n; return v * (slap[j] * e + 2.2 * body[j] * Math.min(1, s / .008) * Math.exp(-s / .045) * Math.min(1, (.16 - s) / .02)); });
    yield;
  }
  yield* loud(cloth);

  n = size('walls');
  const walls = pair(n);
  for (let k = 0, m = Math.round(SECONDS.walls / .13); k < m; k++) {
    const f0 = 1500 + 1100 * rnd(), v = .45 + .55 * rnd(), wide = .02 + .018 * rnd(); let a = 0, b = 0;
    put(walls, (k + .25 * rnd()) * SECONDS.walls / m, .2, (k & 1 ? 1 : -1) * (.7 + .3 * rnd()), (s, u) => {
      const f = f0 * (1.35 - .75 / (1 + Math.exp(-(s - .1) / .018))), w = 2 * Math.sin(Math.PI * f / rate);
      a += w * b; b += w * ((rnd() * 2 - 1) - a - .45 * b);
      return v * b * Math.exp(-(((s - .1) / wide) ** 2)) * Math.sin(Math.PI * u);
    });
    yield;
  }
  for (const c of [0, 1]) {   // (over the seams, like over the neck of a bottle)
    const pitch = yield* wander(n, 13, rnd), on = yield* wander(n, 17, rnd); let a = 0, b = 0;
    for (let i = -3000; i < n; i++) { const j = (i + n) % n, w = 2 * Math.sin(Math.PI * (640 + 170 * c + 260 * pitch[j]) / rate); a += w * b; b += w * ((rnd() * 2 - 1) - a - .05 * b); if (i >= 0) walls[c][i] += .11 * b * on[j] ** 2 * Math.min(1, i / 300, (n - i) / 300); if (!(i & SLICE)) yield; }
  }
  yield* loud(walls);
  return { roar, cloth, walls };
}

let made = null;   // (once: it is the same air on every tape)
export class Rush {
  constructor(a) {
    this.a = a;
    const { ctx } = a;
    this.out = ctx.createGain(); this.out.gain.value = 0; this.on = new Valve(this.out, a.master);
    this.open = filter(ctx, 'lowpass', 300, .3);
    this.tapes = null; if (made) this.load(made); else this.making = rushing();
  }
  load(all) {
    const { ctx } = this.a, tapes = (this.tapes = {});
    for (const [k, [l, r]] of Object.entries(all)) {
      const src = ctx.createBufferSource(), buf = ctx.createBuffer(2, l.length, RATE), g = ctx.createGain();
      buf.getChannelData(0).set(l); buf.getChannelData(1).set(r); src.buffer = buf; src.loop = true; g.gain.value = 0;
      if (k === 'roar') src.connect(this.open).connect(g); else src.connect(g);
      g.connect(this.out); src.start(0, Math.random() * SECONDS[k]);
      tapes[k] = { src, g };
    }
  }
  // Every frame. v: how fast they fall (m/s, 0: they do not); shaft: 0..1, how much of one there is round them
  update(v, shaft, now) {
    if (this.making) { const s = this.making.next(); if (s.done) { this.making = null; this.load(made = s.value); } return; }
    const from = FALL.from + (FALL.shaft - FALL.from) * shaft, k = Math.max(0, Math.min(1.15, (v - from) / (FALL.full - from))), loud = k ** FALL.curve;
    this.on.set(k > 0 ? 1 : 0, now, k > 0 ? .02 : FALL.off * 2);
    if (k <= 0) { if (this.on.open) for (const t of Object.values(this.tapes)) glide(t.g.gain, 0, now, FALL.off * 2); return; }
    const { roar, cloth, walls } = this.tapes, to = (p, x) => glide(p, x, now, FALL.on);
    to(roar.g.gain, FALL.roar * loud); to(cloth.g.gain, FALL.cloth * loud * k); to(walls.g.gain, FALL.walls * loud * shaft);
    to(this.open.frequency, 260 + 2300 * k * k); to(roar.src.playbackRate, .75 + .35 * k); to(cloth.src.playbackRate, .6 + .75 * k); to(walls.src.playbackRate, Math.max(.15, v / 20));
  }
  // at once
  stop() { if (!this.tapes) return; const now = this.a.ctx.currentTime; this.on.set(0, now, FALL.off / 2); for (const t of Object.values(this.tapes)) glide(t.g.gain, 0, now, FALL.off / 2); }
}
