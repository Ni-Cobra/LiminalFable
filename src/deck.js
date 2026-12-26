// The deck the tape is played on, as it is heard: its buttons, in the room with whoever watches. It is no part of the recording, and it has to be heard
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
  press() {
    this.wake();
    const { ctx } = this;
    if (!ctx) return;
    const src = ctx.createBufferSource(), data = button(ctx.sampleRate);
    src.buffer = ctx.createBuffer(1, data.length, ctx.sampleRate); src.buffer.getChannelData(0).set(data);
    src.connect(ctx.destination); src.onended = () => src.disconnect();
    src.start();
  }
  // Nothing of it runs while nobody presses anything (every frame)
  rest() { if (this.ctx?.state === 'running' && wall() - this.pressed > 2) { this.pressed = Infinity; this.sleep(); } }
}
