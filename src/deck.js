// The deck the tape is played on, as it is heard: its buttons, and where a tape ends its motor winding it back and the knock it stops with, in the
// room with whoever watches. It is no part of the recording, and it has to be heard
// while that stands still, so it has a sound of its own (another AudioContext: one that is paused lets nothing out).
import { wall } from './clock.js';

// noise or a tone, through a band, with an envelope that rises and falls by as many decibels a second
function part(out, rate, { at = 0, f, f2 = f, q = 0, a, d, peak, triangle = false }, rnd) {
  const n = Math.min(out.length - Math.floor(at * rate), Math.floor((a + d) * rate)), o = Math.floor(at * rate);
  const w = 2 * Math.PI * f / rate, al = q ? Math.sin(w) / (2 * q) : 0, k = Math.cos(w);
  let phase = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate, e = 1e-4 * (peak / 1e-4) ** (t < a ? t / a : Math.max(0, 1 - (t - a) / d));
    let y;
    if (q) { const x = rnd() * 2 - 1; y = (al * (x - x2) + 2 * k * y1 - (1 - al) * y2) / (1 + al); x2 = x1; x1 = x; y2 = y1; y1 = y; } else {
      phase += f * (f2 / f) ** (t / (a + d)) / rate; y = Math.sin(2 * Math.PI * phase); if (triangle) y = Math.asin(y) / (Math.PI / 2);
    }
    out[o + i] += e * y;
  }
}
// a button: the plastic key, then the mechanism behind it
export function button(rate, rnd = Math.random) {
  const out = new Float32Array(Math.ceil(.16 * rate));
  part(out, rate, { f: 3200 + 600 * rnd(), q: 1.6, a: .001, d: .012, peak: .3 }, rnd);
  part(out, rate, { f: 1900, f2: 1500, triangle: true, a: .001, d: .01, peak: .048 }, rnd);
  part(out, rate, { at: .045, f: 900, q: 1.2, a: .002, d: .05, peak: .17 }, rnd);
  part(out, rate, { at: .045, f: 130, f2: 70, a: .003, d: .09, peak: .18 }, rnd);
  return out;
}

// winding back: the motor coming up to speed and the reels with it, the tape rushing over the guides, faster to the end, and it slows as it gets there
export function whir(rate, seconds, rnd = Math.random) {
  const out = new Float32Array(Math.ceil(seconds * rate));
  let lo = 0, band = 0, p = 0, q = 0, flutter = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate, u = t / seconds, speed = Math.min(1, t / .7) * (.55 + .45 * u) * Math.min(1, (seconds - t) / .45), env = Math.min(1, t / .06) * Math.min(1, (seconds - t) / .1);
    const f = 2 * Math.sin(Math.PI * (500 + 2100 * speed) / rate), x = rnd() * 2 - 1;
    lo += f * band; band += f * (x - lo - .7 * band);
    p += (38 + 290 * speed) / rate; q += (6 + 17 * speed) / rate;
    flutter += .004 * (rnd() * 2 - 1 - flutter);
    out[i] = env * speed * (.055 * band * (1 + 3 * flutter) + .02 * Math.sin(2 * Math.PI * p) + .008 * Math.sin(2 * Math.PI * p * 2.97) + .012 * x * (q % 1 < .04 ? 1 : 0));
  }
  return out;
}
// ... and at the end of it: the reels stop against their brakes, and something falls into place
export function clunk(rate, rnd = Math.random) {
  const out = new Float32Array(Math.ceil(.5 * rate));
  part(out, rate, { f: 96, f2: 52, a: .002, d: .2, peak: .42 }, rnd);
  part(out, rate, { f: 640, q: 1.1, a: .001, d: .06, peak: .34 }, rnd);
  part(out, rate, { at: .11, f: 2400, q: 2, a: .001, d: .018, peak: .2 }, rnd);
  part(out, rate, { at: .13, f: 170, f2: 90, a: .002, d: .1, peak: .2 }, rnd);
  return out;
}

export class Deck {
  constructor() { this.ctx = null; this.pressed = -1e9; }
  // (with the rest of the sound: before anybody has touched anything)
  build(make) { this.make = make; this.ctx ||= make(); this.sleep(); }
  wake() {
    if (this.ctx?.state === 'closed') this.ctx = this.make();
    const { ctx } = this;
    this.pressed = wall();
    if (ctx && ctx.state !== 'running' && !globalThis.document?.hidden) ctx.resume().catch(() => {});
  }
  sleep() { this.ctx?.suspend?.().catch(() => {}); }
  // PLAY, PAUSE, or one it refuses
  press() { this.play(button); }
  // winding back, for `seconds`; and stopping
  rewind(seconds) { this.play((rate) => whir(rate, seconds), seconds); }
  clunk() { this.play(clunk); }
  play(make, seconds = 0) {
    this.wake();
    this.pressed = wall() + seconds;   // (and it goes on running as long as this lasts)
    const { ctx } = this;
    if (!ctx) return;
    const src = ctx.createBufferSource(), data = make(ctx.sampleRate);
    src.buffer = ctx.createBuffer(1, data.length, ctx.sampleRate); src.buffer.getChannelData(0).set(data);
    src.connect(ctx.destination); src.onended = () => src.disconnect();
    src.start();
  }
  // Nothing of it runs while nobody presses anything (every frame)
  rest() { if (this.ctx?.state === 'running' && wall() - this.pressed > 2) { this.pressed = Infinity; this.sleep(); } }
}
