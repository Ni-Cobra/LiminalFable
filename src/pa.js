// The announcer of the airport: a woman's voice a long way off, over speakers in a roof one does not see, with every rise and fall of somebody who has said this
// ten thousand times, and not a word in it. She is only heard where the great roof is; and seldom. `announce` makes one whole announcement, chime, hall and all, as samples: a
// buzz of the right pitch through four moving resonances for the vowels, noise for the consonants, the loudspeaker,
// the other loudspeakers further off, late, and then the hall, which goes on with it for seconds. It is a generator: it stops every little while (`SLICE` samples of the voice), so that it can be made a little a
// frame, well before it is wanted, and is then one buffer (left and right) and one source to play. Pure.
import { filter, glide } from './recording.js';

export const PA_RATE = 16000;
const SLICE = 700;
const TAIL = 4.6;   // how long the hall goes on with it (s)

// what a vowel is: where its first three resonances are (Hz), for a woman
const VOWELS = [[330, 2550, 3250], [430, 2250, 3000], [620, 2050, 2900], [860, 1500, 2700], [760, 1180, 2700], [520, 950, 2750], [370, 900, 2700], [540, 1650, 2700]];
// how a syllable begins: [kind, silence before it (s), noise (s), its colour (Hz), how loud]
const ONSETS = [['', 0, 0, 0, 0], ['stop', .045, .022, 2600, .5], ['stop', .05, .03, 1500, .55], ['hiss', 0, .085, 5200, .3], ['hiss', 0, .07, 3300, .3], ['hum', 0, .06, 270, .5], ['glide', 0, .04, 0, 0], ['glide', 0, .05, 0, 0]];

// the melody of it: phrases of syllables. Each but the last goes up at its end, as there is more to come; the last one comes down.
// last: a last call. Two short phrases and the first again, higher, quicker, and none of them comes down
export function script(rnd, last = false) {
  if (last) { const a = script(rnd), n = a.findIndex((s) => s.rest) + 1, b = a.slice(0, n), c = a.slice(n, n + 5).map((s) => ({ ...s, rest: 0 })); c.at(-1).rest = .34; return [...b, ...c, ...b].map((s, i, all) => ({ ...s, dur: s.dur * .88, f: s.f * 1.11, to: i === all.length - 1 ? s.f * 1.3 : s.to * 1.12, rest: i === all.length - 1 ? 0 : s.rest })); }
  const pick = (a) => a[Math.floor(rnd() * a.length)], out = [], n = 3 + Math.floor(rnd() * 3);
  for (let k = 0; k < n; k++) {
    const last = k === n - 1, count = k === 0 ? 5 + Math.floor(rnd() * 4) : 4 + Math.floor(rnd() * 10), top = 238 - 9 * k, low = last ? 176 : 196;
    let beat = 1 + Math.floor(rnd() * 2);
    for (let i = 0; i < count; i++) {
      const u = i / Math.max(1, count - 1), stress = --beat <= 0; if (stress) beat = 2 + Math.floor(rnd() * 2);
      const end = i === count - 1, near = i >= count - 2;
      let f = top + (low - top) * u + (stress ? 24 + 10 * rnd() : -4 * rnd());
      const to = end ? (last ? 158 : f + 42) : f - 7;
      if (last && end) f = 186;
      out.push({ v: pick(VOWELS), on: pick(ONSETS), dur: (stress ? .165 : .108) * (.88 + .25 * rnd()) * (end ? 1.75 : near ? 1.15 : 1), f, to, loud: stress ? 1 : .68 + .14 * rnd(), coda: rnd() < .28, rest: end ? (last ? 0 : .26 + .22 * rnd()) : 0 });
    }
  }
  return out;
}

export function* announce(rnd = Math.random, last = false) {
  const R = PA_RATE, plan = script(rnd, last), lead = last ? 1.35 : 2.35;
  let len = lead + .3;
  for (const s of plan) len += s.on[1] + s.on[2] + s.dur + (s.coda ? .06 : 0) + s.rest;
  const N = Math.ceil((len + TAIL) * R), dry = new Float32Array(N), out = [new Float32Array(N), new Float32Array(N)];   // (left and right)
  // ---- the chime: four notes, soft
  for (const [k, hz] of (last ? [783.99, 659.25] : [523.25, 659.25, 783.99, 659.25]).entries()) for (let i = 0, a = Math.floor((.05 + k * .36) * R); i < 1.5 * R && a + i < N; i++) {
    const t = i / R, e = Math.min(1, t / .008) * Math.exp(-t * 3.1); dry[a + i] += .16 * e * (Math.sin(6.2832 * hz * t) + .22 * Math.exp(-t * 5) * Math.sin(6.2832 * hz * 2.003 * t));
    if (i % 4000 === 3999) yield;
  }
  yield;
  // ---- the voice
  const reso = [0, 0, 0, 0].map(() => ({ y1: 0, y2: 0 })), F = [500, 1500, 2700, 3700], W = [80, 110, 170, 260], G = [1, .62, .36, .16];
  let phase = 0, at = Math.floor(lead * R), glot = 0, pitch = 210, n0 = 0, n1 = 0, jitter = 0, due = 0;
  // a stretch of it: voiced (0..1) from a to b, noise from a to b coloured round hz, towards the vowel v
  const run = function* (secs, v, f0, f1, loud, voiced, noise, hz, quick, fall) {
    const n = Math.floor(secs * R), c = [0, 0, 0, 0], r = [0, 0, 0, 0], q = Math.exp(-6.2832 * 700 / R), w = hz ? 2 * Math.cos(6.2832 * Math.min(hz, 7000) / R) * .86 : 0;
    for (let i = 0; i < n && at < N; i++, at++) {
      const u = i / n;
      if (!(i & 63)) {
        jitter += (rnd() - .5) * .8 - jitter * .1;
        for (let k = 0; k < 3; k++) F[k] += (v[k] - F[k]) * quick;
        for (let k = 0; k < 4; k++) { r[k] = Math.exp(-3.1416 * W[k] / R); c[k] = 2 * r[k] * Math.cos(6.2832 * F[k] / R); }
      }
      pitch += (f0 + (f1 - f0) * u * u + jitter - pitch) * .004;
      phase += pitch / R; if (phase >= 1) phase -= 1;
      // (the folds: open, and shut faster than they opened)
      const g = phase < .56 ? .5 - .5 * Math.cos(3.1416 * phase / .56) : phase < .7 ? Math.cos(1.5708 * (phase - .56) / .14) : 0, d = g - glot; glot = g;
      const env = Math.min(1, i / (.012 * R)) * Math.min(1, (n - i) / (fall * R)), white = rnd() * 2 - 1, src = voiced * loud * env * (d * 7 + white * .02);
      let y = 0;
      for (let k = 0; k < 4; k++) { const o = reso[k], z = src * (1 - r[k]) * 6 + c[k] * o.y1 - r[k] * r[k] * o.y2; o.y2 = o.y1; o.y1 = z; y += (k & 1 ? -1 : 1) * G[k] * z; }
      const z = noise * env * white + w * n0 - .74 * n1; n1 = n0; n0 = z;
      dry[at] += y * .5 + z * .1;
      if (++due >= SLICE) { due = 0; yield; }
    }
  };
  for (const s of plan) {
    const [kind, gap, secs, hz, loud] = s.on;
    at += Math.floor(gap * R);
    if (kind === 'hum') yield* run(secs, [270, 1100, 2300], s.f - 8, s.f, .5, 1, 0, 0, .3, .01);
    else if (secs && loud) yield* run(secs, s.v, s.f, s.f, 0, 0, loud, hz, .3, kind === 'stop' ? .02 : .03);
    else if (secs) yield* run(secs, kind === 'glide' && s.v[1] > 1500 ? [300, 2300, 3000] : [330, 800, 2500], s.f - 10, s.f, .6, 1, 0, 0, .3, .004);
    yield* run(s.dur, s.v, s.f, s.to, s.loud, 1, 0, 0, .075, s.coda ? .012 : .035);
    if (s.coda) yield* run(.06, [280, 1500, 2500], s.to, s.to - 4, .42, 1, 0, 0, .25, .03);
    at += Math.floor(s.rest * R);
  }
  // ---- out of a small horn in the ceiling, and out of all the others, later and duller
  let lo = 0, hi = 0, was = 0;
  for (let i = 0; i < N; i++) { lo += .74 * (dry[i] - lo); hi = .87 * (hi + lo - was); was = lo; dry[i] = Math.tanh(hi * 2.6) * .55; if (!(i % 9000)) yield; }
  // (the nearest of them is a good way off, overhead: hardly any of it comes straight here. The others are to one side or the other, `side`)
  for (const [ms, g, dull, side] of [[0, .3, .42, 0], [83, .3, .36, -.8], [171, .27, .3, .9], [294, .23, .25, -.5], [451, .18, .2, .7], [688, .12, .16, -1]]) {
    const o = Math.floor(ms * R / 1000), l = g * Math.sqrt((1 - side) / 2) * 1.41, r = g * Math.sqrt((1 + side) / 2) * 1.41; let y = 0;
    for (let i = o; i < N; i++) { y += dull * (dry[i - o] - y); out[0][i] += l * y; out[1][i] += r * y; if (!(i % 9000)) yield; }
    yield;
  }
  yield* hall(out, R);
  return out;
}
// What a hall a hundred metres long makes of it: eight echoes that feed one another, each time a little duller, for some seconds; and what either ear gets of
// them has nothing to do with the other, so it is all round
function* hall([a, b], R) {
  const L = [1531, 1753, 2039, 2311, 2633, 2939, 3251, 3557], n = L.length, lines = L.map((l) => new Float32Array(l)), at = new Int32Array(n), low = new Float32Array(n), keep = L.map((l) => 10 ** (-3 * l / R / 7.5)), N = a.length, end = .5 * R;
  for (let i = 0; i < N; i++) {
    let sum = 0, l = 0, r = 0;
    for (let k = 0; k < n; k++) { low[k] += .74 * (lines[k][at[k]] - low[k]); sum += low[k]; l += k & 1 ? -low[k] : low[k]; r += k & 2 ? -low[k] : low[k]; }
    const dry = (a[i] + b[i]) / 2, mean = sum * 2 / n, out = Math.min(1, (N - i) / end);
    for (let k = 0; k < n; k++) { lines[k][at[k]] = dry * .4 + keep[k] * (low[k] - mean); if (++at[k] === L[k]) at[k] = 0; }
    a[i] = (a[i] * .45 + l * .62) * out; b[i] = (b[i] * .45 + r * .62) * out;
    if (!(i % 6000)) yield;
  }
}

// Has one ready, always, and plays it when it is time. Close to the gate that is open there is only one thing left to say: the last call, the same one every
// time, and the closer, the sooner again. a: the GameAudio
const CALL = { from: 62, near: 16 };   // (m from the gate)
const LOUD = .42, WET = 1.1, DULL = 2600;   // how much of it there is, how much goes to the room as well, and nothing of it above that (Hz)
export class Announcer {
  constructor(a) { this.a = a; this.making = null; this.ready = null; this.call = null; this.wait = 20 + 20 * Math.random(); this.on = null; this.calling = false; this.stay = 0; this.near = 0; }
  // quiet: nothing begins, and what is on is faded out (a chase, the end of the level); open: they are where the great roof is, and nowhere else does
  // one begin (what is on when they leave is left behind, dull and small); below: 0 in the halls .. 1 underground; gate: m to the open one
  update(dt, { quiet, open, below, gate = 1e3 }) {
    const { a } = this, { ctx } = a, now = ctx.currentTime, last = gate < CALL.from && open, close = Math.max(0, Math.min(1, (CALL.from - gate) / (CALL.from - CALL.near)));
    this.stay = open ? this.stay + dt : 0; this.near += ((open ? 1 : 0) - this.near) * Math.min(1, 1.2 * dt);
    if (last && !this.calling) this.wait = Math.min(this.wait, 8);
    this.calling = last;
    if (this.on) {
      const { gain, dull, send } = this.on, v = quiet ? 0 : (.3 + .7 * this.near) * (1 - .72 * below);
      glide(gain.gain, LOUD * v, now, quiet ? .25 : .5); glide(send.gain, WET * v, now, .3); glide(dull.frequency, DULL * .22 ** (1 - this.near) * .3 ** below, now, .4);
    }
    if (!this.ready || (!this.call && gate < 2 * CALL.from)) {
      if (!this.making) { this.what = this.ready ? 'call' : 'ready'; this.making = announce(Math.random, this.what === 'call'); }
      const s = this.making.next();   // (a fraction of a millisecond, once a frame)
      if (s.done) { const b = ctx.createBuffer(2, s.value[0].length, PA_RATE); s.value.forEach((x, k) => b.copyToChannel(x, k)); this[this.what] = b; this.making = null; }
    }
    if (quiet) { this.wait = Math.max(this.wait, 12); return; }
    if ((this.wait -= dt) > 0 || this.stay < 4 || !(last ? this.call : this.ready) || this.on || !a.awake) return;
    const src = ctx.createBufferSource(), dull = filter(ctx, 'lowpass', DULL), gain = ctx.createGain(), send = ctx.createGain(), A = a.amb;
    const say = last ? this.call : this.ready;
    src.buffer = say; gain.gain.value = LOUD; send.gain.value = WET;
    src.connect(dull); dull.connect(gain); gain.connect(A.out); dull.connect(send); send.connect(a.send);
    src.onended = () => { src.disconnect(); dull.disconnect(); gain.disconnect(); send.disconnect(); this.on = null; const i = A.srcs.indexOf(src); if (i >= 0) A.srcs.splice(i, 1); };
    src.start(now + .03); A.srcs.push(src);
    this.wait = say.duration + (last ? 26 - 19 * close : 36 + 56 * Math.random());
    this.on = { gain, dull, send }; if (!last) this.ready = null;
  }
}
