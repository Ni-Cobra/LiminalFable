// What an aircraft sounds like as it comes apart (boarding.js). Every sound of it is made beforehand, a slice a frame while somebody is still on
// their way to the gate, and is then one buffer to play: rivets, plastic giving, sheet metal tearing, the thump of a whole side going,
// something large passing, and a loop of everything in a cabin that is not quite fixed. `makings` is pure.
import { Valve, filter, glide } from './recording.js';

export const RATE = 22050;
const TAU = 2 * Math.PI, SLICE = 1500;

// each: [name, how many of it there are, seconds, (x, rnd) => generator that fills x]
const KINDS = [
  // a blind let go: its slats over the catch, and the stop at the top
  ['blind', 2, .42, function* (x, rnd) {
    for (let k = 0; k < 9; k++) hit(x, .012 * k + .02 * (k / 9) ** 2, .02, .16, [1900 + 300 * rnd(), 3100], rnd);
    hit(x, .15, .09, .8, [310, 840, 1500], rnd); yield;
  }],
  // a rivet: a crack, and what it was in rings
  ['rivet', 3, .5, function* (x, rnd) { const f = 620 + 500 * rnd(); hit(x, 0, .012, .9, [2600, 4100], rnd); hit(x, .001, .2, .34, [f, f * 1.83, f * 2.71, f * 3.9], rnd); yield; hit(x, .05 + .05 * rnd(), .05, .2, [f * 1.2, f * 2.2], rnd); }],
  // plastic: bends, whitens, snaps, and scrapes along something on its way
  ['plastic', 3, .9, function* (x, rnd) {
    for (let k = 0, t = 0; t < .2; k++, t += .05 * rnd() + .008) hit(x, t, .012, .12 + .1 * rnd(), [900 + 900 * rnd(), 2300], rnd);
    hit(x, .22, .05, .9, [420 + 120 * rnd(), 1150, 2050], rnd); yield;
    yield* rub(x, .26, .5, .22, 1300, 700, 30, rnd);
  }],
  // sheet metal: it sticks and slips along the line of rivets, faster and faster, howls, and is away
  ['tear', 3, 1.9, function* (x, rnd) {
    const f = 260 + 130 * rnd(); let gap = .075, n = 0;
    for (let t = 0; t < 1.05; t += gap * (.6 + .8 * rnd()), gap = Math.max(.011, gap * .93)) { const v = .2 + .5 * t; hit(x, t, .03, v, [f * (1 + .5 * t), f * 2.4 * (1 + .3 * t), 2300], rnd); if (!(++n & 1)) yield; }
    let p = 0, q = 0;
    for (let i = 0, n = 1.15 * RATE; i < n; i++) { const u = i / n, e = Math.sin(Math.PI * u) ** 1.4, hz = f * (1.5 + 1.6 * u + .06 * Math.sin(40 * u) + .1 * (rnd() - .5)); p += hz / RATE; q += hz * 1.503 / RATE; x[i] += .13 * e * (Math.tanh(3 * Math.sin(TAU * p)) + .6 * Math.sin(TAU * q)) * (.7 + .5 * rnd()); if (!(i % SLICE)) yield; }
    hit(x, 1.08, .14, 1, [96, 220, 510], rnd); yield;
    yield* rub(x, 1.1, .7, .4, 900, 240, 9, rnd);
  }],
  // some metres of the hull: a thump you have in your chest, and then what was outside is inside
  ['side', 2, 3, function* (x, rnd) {
    let p = 0, lo = 0;
    for (let i = 0, n = x.length; i < n; i++) { const t = i / RATE; p += (26 + 58 * Math.exp(-t * 7)) / RATE; const w = rnd() * 2 - 1; lo += .035 * (w - lo); x[i] += 1.1 * Math.min(1, t / .004) * Math.exp(-t * 3.3) * Math.sin(TAU * p) + 3.2 * lo * Math.min(1, t / .05) * Math.exp(-t * 1.5); if (!(i % SLICE)) yield; }
    for (let k = 0; k < 26; k++) { hit(x, .02 + 1.1 * rnd() ** 1.8, .06, .3 * rnd(), [300 + 900 * rnd(), 1400 + 1500 * rnd()], rnd); if (k & 1) yield; }
    yield* rub(x, .1, 1.6, .5, 1500, 180, 5, rnd);
  }],
  // something large going by, end over end
  ['pass', 2, 1.1, function* (x, rnd) {
    let a = 0, b = 0; const beat = 11 + 6 * rnd();
    for (let i = 0, n = x.length; i < n; i++) { const u = i / n, e = Math.exp(-(((u - .42) / .15) ** 2)), f = 900 - 620 * u, k = 1 - Math.exp(-TAU * f / RATE), w = rnd() * 2 - 1; a += k * (w - a); b += k * (a - b); x[i] += 2.4 * e * b * (.65 + .45 * Math.sin(TAU * beat * u)); if (!(i % SLICE)) yield; }
  }],
  // the loop: lids, latches, trays, hinges, a trolley against its strap
  ['rattle', 1, 3.2, function* (x, rnd) {
    const things = Array.from({ length: 9 }, () => ({ f: [340 + 1500 * rnd(), 900 + 2400 * rnd()], hz: 7 + 15 * rnd(), v: .06 + .13 * rnd(), d: .012 + .03 * rnd() }));
    let n = 0; for (const o of things) for (let t = rnd() * .1; t < 3.2; t += (.7 + .6 * rnd()) / o.hz) { if (rnd() < .82) hit(x, t, o.d, o.v * (.4 + .8 * rnd()), o.f, rnd, true); if (!(++n % 4)) yield; }
  }],
];
// Something struck: a click of noise, and the pitches it rings at, for about d seconds
function hit(x, at, d, v, pitches, rnd, round = false) {
  const i0 = Math.floor(at * RATE), n = Math.floor(Math.min(6 * d, 1.2) * RATE), N = x.length, ph = pitches.map(() => 6.28 * rnd()), w = pitches.map((f) => TAU * f * (.97 + .06 * rnd()) / RATE);
  for (let i = 0; i < n; i++) {
    const j = i0 + i; if (j >= N && !round) return;
    let y = Math.exp(-i / (.0016 * RATE)) * (rnd() * 2 - 1);
    const e = Math.exp(-i / (d * RATE)); for (let k = 0; k < w.length; k++) y += e * Math.sin(w[k] * i + ph[k]) / (1.4 + k);
    x[j % N] += v * .6 * y * Math.min(1, i / 12);
  }
}
// ... or dragged over something: noise through one moving band, broken up
function* rub(x, at, d, v, f0, f1, grain, rnd) {
  const i0 = Math.floor(at * RATE), n = Math.min(x.length - i0, Math.floor(d * RATE)); let a = 0, b = 0, g = 1;
  for (let i = 0; i < n; i++) {
    const u = i / n, w = 2 * Math.sin(Math.PI * (f0 + (f1 - f0) * u) / RATE); if (rnd() < grain / 600) g = .3 + rnd();
    a += w * b; b += w * ((rnd() * 2 - 1) - a - .8 * b); x[i0 + i] += v * g * b * Math.min(1, i / 200) * (1 - u) ** 1.5; if (!(i % SLICE)) yield;
  }
}
// all of it: yields between slices, and { name, data } for each that is done
export function* makings(rnd = Math.random) {
  for (const [name, n, secs, fill] of KINDS) for (let k = 0; k < n; k++) {
    const data = new Float32Array(Math.floor(secs * RATE)); yield* fill(data, rnd);
    let m = 0; for (const v of data) m = Math.max(m, Math.abs(v));
    const end = name === 'rattle' ? 0 : 400; for (let i = 0; i < data.length; i++) data[i] *= .9 / m * (i > data.length - end ? (data.length - i) / end : 1);
    yield { name, data };
  }
}

export class WreckSound {
  // out: where what is always there goes
  constructor(a, out, keep) {
    this.a = a; this.set = {}; this.making = null; this.out = out; this.busy = 0;
    const { ctx } = a;
    // the air, over it and then in it: everything, and with nothing left to blow through only the top of it
    this.wind = ctx.createGain(); this.wind.gain.value = 0; this.on = new Valve(this.wind, out);
    this.low = keep(a.loop(a.brown, 'lowpass', 300, .5, 1, this.wind)); this.mid = keep(a.loop(a.white, 'bandpass', 700, .6, .3, this.wind)); this.top = keep(a.loop(a.white, 'highpass', 4200, .4, 0, this.wind));
    keep(a.osc('sine', .37, 160, this.mid.filter.frequency)); keep(a.osc('sine', 1.9, .07, this.mid.gain.gain));
    this.shake = ctx.createGain(); this.shake.gain.value = 0; this.shaking = new Valve(this.shake, out); this.keep = keep;
  }
  // near: they are on their way there; s: `sound` of boarding.js
  update(near, s) {
    const { a } = this, { ctx } = a, now = ctx.currentTime;
    if (near && !this.ready) {
      this.making ||= makings();
      const { value, done } = this.making.next();
      if (done) this.ready = true;
      else if (value) {
        const b = ctx.createBuffer(1, value.data.length, RATE); b.copyToChannel(value.data, 0); (this.set[value.name] ||= []).push(b);
        if (value.name === 'rattle') { const src = ctx.createBufferSource(); src.buffer = b; src.loop = true; src.connect(this.shake); src.start(); this.keep({ src }); this.loose = src; }
      }
    }
    const { air = 0, rattle = 0, thin = 0, gone = 0, on = false } = s || {}, quiet = (1 - gone) ** 2;
    this.on.set(on ? (.1 * (rattle > 0) + 1.05 * air) * (1 - .8 * thin) * quiet : 0, now, .12);
    if (on) { glide(this.low.gain.gain, 1.1 * (1 - thin), now, .3); glide(this.low.filter.frequency, 190 + 380 * air, now, .3); glide(this.mid.gain.gain, .12 + .4 * air * (1 - thin), now, .2); glide(this.mid.filter.frequency, 420 + 900 * air + 1700 * thin, now, .3); glide(this.top.gain.gain, .05 * air + .16 * thin, now, .3); }
    this.shaking.set(on ? .55 * rattle * quiet : 0, now, .15);
    if (on && this.loose) glide(this.loose.playbackRate, .75 + .4 * rattle + .2 * air, now, .3);
  }
  play(name, v, o = {}) {
    const { a } = this, list = this.set[name];
    if (!list || !a.awake || this.busy > (v < .3 ? 10 : 17)) return;
    const { ctx } = a, src = ctx.createBufferSource(), g = ctx.createGain(), to = a.out({ front: o.front, off: o.off, send: o.send ?? .12, dry: 1 });
    src.buffer = list[Math.floor(Math.random() * list.length)]; src.playbackRate.value = (o.rate || 1) * (.86 + .3 * Math.random()); g.gain.value = v;
    src.connect(g); g.connect(to); this.busy++; a.once(src, g, to, ...to.rest); const over = src.onended; src.onended = () => { this.busy--; over(); };
    src.start(ctx.currentTime + (o.delay || 0));
  }
  // r: how far off it is and how far off the lens (main.js `rel`)
  event(ev, r) {
    const near = 1 / (1 + r.d / 7), o = { front: r.front, off: Math.min(1, r.d / 5), delay: ev.delay || 0 }, by = (d) => ({ ...o, delay: o.delay + d });
    if (ev.type === 'blind') { this.play('blind', .5 * near + .06, o); return; }
    const k = ev.kind;
    if (k === 'hull' || k === 'stern' || k === 'front') { this.play('tear', .5, { ...o, delay: Math.max(0, o.delay - .5), rate: .8 }); this.play('side', 1.15 * (.5 + near), { ...by(.05), off: .3, rate: k === 'stern' ? .8 : 1 }); this.play('pass', .8 * near, by(.5)); }
    else if (k === 'cloth' || k === 'card' || k === 'cup') { if (Math.random() < .3) this.play(k === 'cup' ? 'rivet' : 'pass', .1 * near, { ...o, rate: 1.7 }); }
    else if (k === 'panel' || k === 'ceiling' || k === 'door' || k === 'lamp' || k === 'matting') { if (k !== 'matting') this.play('plastic', .5 * near + .04, o); if (r.d < 9) this.play('pass', .3 * near, { ...by(.25), rate: 1.4 }); }
    else { if (Math.random() < .6) this.play('rivet', .35 * near + .05, { ...o, delay: Math.max(0, o.delay - .2) }); this.play(k === 'seats' || k === 'locker' ? 'plastic' : 'tear', .42 * near + .05, { ...o, rate: k === 'seats' ? .6 : 1 }); if (ev.size > .4 && r.d < 12) this.play('pass', .55 * near, by(.3)); }
  }
}
