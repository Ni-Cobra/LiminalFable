// The sound as the tape keeps it. Everything you hear was picked up by the one little microphone
// in the camcorder's case, levelled by its automatic level control, written to the mono linear
// audio track of a worn long-play tape and played back on a deck. audio.js builds the world and
// the mic; this is the mic's pattern and the rest of the way:
//
//   mic ─► ALC (the auto level) ─► preamp ─► ... ─► compressor ─► Tape ─► speakers
//
// The ALC is the camcorder's: it listens to the mic and rides the gain, so a quiet room slowly
// comes up (with the camcorder's own motor and hiss in it), and anything loud slams everything
// down and lets it creep back. The Tape is the cassette and the deck: soft, uneven saturation, a
// transport that wavers in speed (wow and flutter), a narrow band with a head bump, hiss, now and
// then a dropout, a warble when the picture's tracking slips, and in a chase the sound cutting out
// again and again. None of it touches the simulation; Math.random is fine here.
import { clamp } from './kinematics.js';

// ---- what the audio thread is spared (a phone has little of it to give: docs/camcorder.md, The cost of the sound)
// A filter works out its shape once in 128 samples and not at every one of them, however it is moved.
export function filter(ctx, type, f, q = 1, db = 0) {
  const b = ctx.createBiquadFilter();
  for (const p of [b.frequency, b.Q, b.gain, b.detune]) { try { p.automationRate = 'k-rate'; } catch (e) { /* as it was, then */ } }
  b.type = type; b.frequency.value = Math.min(f, b.frequency.maxValue); b.Q.value = q; b.gain.value = db;
  return b;
}
// Towards v, if it is not on its way there already. (Whoever else schedules on that parameter calls `loosen`)
export function glide(p, v, now, tc) {
  if (!Number.isFinite(v)) return;
  if (p.goal !== undefined && Math.abs(v - p.goal) <= 1e-5 + .004 * Math.abs(p.goal)) return;
  p.goal = v; p.setTargetAtTime(Math.min(v, p.maxValue), now, tc);   // (Chrome complains of a filter over the top of what there is)
}
export function loosen(p, now) { p.goal = undefined; p.cancelScheduledValues(now); }
// A gain with something behind it that is mostly silent: when it has been shut for a moment it is taken off, and nothing behind it costs
// anything. (So nothing that ends by itself may be started behind one that is not `open`: it would never end)
export class Valve {
  constructor(node, ...to) { this.node = node; this.to = to; this.open = false; this.until = 0; this.hold = .1; }   // (hold: how long it stays on, s)
  set(v, now, tc) {
    if (v > 1e-5) {
      if (!this.open) { this.open = true; for (const t of this.to) this.node.connect(t); }
      this.until = now + 7 * tc + this.hold;
    } else if (!this.open) return;
    else if (now > this.until) { this.open = false; for (const t of this.to) this.node.disconnect(t); this.node.gain.cancelScheduledValues(0); this.node.gain.goal = undefined; this.node.gain.value = 0; return; }
    glide(this.node.gain, v, now, tc);
  }
}

// The mic points where the lens does. There is no left and right on a mono tape: a sound in front
// of the camera comes through full and bright, one to the side duller and quieter, one behind
// dull and far down. You find a sound the way the operator would, by sweeping the camera until it
// is loudest and clearest. Every source that used to be panned goes through a Mic instead.
export const MIC = {
  back: 0.3,          // straight behind: −10.5 dB...
  shelf: -15,         // ... and 15 dB of the top gone (the shelf at `f`)
  f: 1600,
  focus: 1.6,         // sharper than a cardioid: −5 dB and −9 dB of top at 90° off, so the peak can be found
  trim: Math.SQRT1_2, // what an equal-power panner left a centred sound at, so the balance holds
};
// front: cosine of the angle between the lens and the source (1 dead ahead, −1 behind);
// off: how much direction matters (0 for a sound all round you, or right at your ear).
export function pickup(front, off = 1) {
  const p = 1 - off * (1 - Math.pow((1 + Math.max(-1, Math.min(1, front))) / 2, MIC.focus));
  return { gain: MIC.back + (1 - MIC.back) * p, shelf: MIC.shelf * (1 - p) };
}
export class Mic {
  constructor(ctx) {
    this.input = ctx.createGain(); this.input.gain.value = MIC.trim;
    this.output = filter(ctx, 'highshelf', MIC.f);
    this.input.connect(this.output);
  }
  // tc 0: at once (a one-shot); cancel: drop what was scheduled first
  aim(front, off, now = 0, tc = 0, cancel = false) {
    const { gain, shelf } = pickup(front, off), g = this.input.gain, s = this.output.gain;
    if (cancel) { loosen(g, now); loosen(s, now); }
    if (tc > 0) { glide(g, gain * MIC.trim, now, tc); glide(s, shelf, now, tc); }
    else { g.value = gain * MIC.trim; s.value = shelf; }
  }
}

// The camcorder's automatic level control, feed-forward from the RMS level at the mic.
// Measured at the mic (headless, RMS over 43 ms): rooms sit near −22 dB on levels 0 and 1 and
// −29 dB on 2 and 3, a footstep peaks 3 to 5 dB over the room, the creature's scream near −4 dB.
// So a lit office stays about where it was, a quiet mall comes up 2 to 3 dB, each step dips the
// gain a dB or two (walking holds it there), and a scream takes everything down 5 dB.
export const ALC = {
  ref: 0.09,      // RMS at the mic it leaves at unity
  ratio: 0.5,     // how much of a change in level it takes out (0 none, 1 all)
  min: 0.55,      // −5 dB at most down (a scream still tears the preamp)...
  max: 1.8,       // ... and +5 dB up, in a dead quiet room
  attack: 0.045,  // s: it clamps on anything loud at once,
  hold: 0.7,      // s: stays down a moment after it,
  release: 2.4,   // s: then creeps back up (the pumping you hear after a bang)
};

// One step of it, pure so the tests can drive it. st: { g, hold }, env: RMS at the mic.
export function alcStep(st, env, dt) {
  if (!(env >= 0)) return st.g;   // (nothing that can be heard)
  const raw = Math.pow(ALC.ref / Math.max(env, 1e-5), ALC.ratio), want = clamp(raw, ALC.min, ALC.max);
  if (raw <= st.g) st.hold = ALC.hold;   // held from the last time it was too loud, as a peak hold is
  if (want < st.g) {
    st.g = want + (st.g - want) * Math.exp(-dt / ALC.attack);
  } else if ((st.hold -= dt) <= 0) {
    st.hold = 0;
    st.g = want + (st.g - want) * Math.exp(-dt / ALC.release);
  }
  return st.g;
}

// The tape and the deck. Times in seconds of delay (a speed error is how fast it changes).
export const DECK = {
  drive: 1.7, bias: 0.09,           // tape saturation: how hard, and how uneven (even harmonics)
  delay: 0.009,                     // the transport's base delay, round which it wavers
  wow: 0.0016, wowSine: 0.0008,     // slow speed drift (random, and a 0.55 Hz eccentric reel): about 0.4%
  flutter: 0.00013, flutterSine: 0.00002,   // fast (random, and the capstan at 7.9 Hz): about 0.15%
  scrape: 0.000005,                 // scrape flutter (~80 Hz): a grain on anything held
  low: 55, bump: 100, bumpDb: 3,    // replay: the low end goes, with a head bump above it
  honk: 1500, honkDb: 3.5,          // a cheap deck's boxy middle
  top: 5000, top2: 6200,            // and the top end goes, steeply (linear track at long play)
  hiss: 0.0068,                     // tape hiss
  hum: 0.0011,                      // the deck's 50 Hz hum and its buzz
  drops: [4, 24],                   // s between dropouts (a speck of missing oxide under the head)
  cuts: [0.5, 3.2],                 // s between the sound cutting out in a chase (at its height)...
  cut: [0.05, 0.7],                 // ... for this long (mostly short), and with the picture's snow
};

// A chase: the camcorder is knocked about and its sound cuts out, every couple of seconds for up
// to `DECK.cut[1]` and whenever the picture is lost to snow (lost > 0.5), never longer than that
// at a stretch, and it comes back at once when the chase is over (fear 0). One step of it, pure so
// the tests can drive it: st { next, cutT, offT, rest }; returns whether the sound is cut now.
export function cutStep(st, dt, fear, lost = 0, random = Math.random) {
  const [shortest, longest] = DECK.cut;
  st.next -= dt * fear;
  if (fear > 0.05 && st.next <= 0) {
    if (st.cutT <= 0) st.cutT = shortest + (longest - shortest) * random() ** 1.6;
    st.next = DECK.cuts[0] + random() * (DECK.cuts[1] - DECK.cuts[0]);
  }
  st.cutT -= dt; st.rest -= dt;
  let off = fear > 0.05 && st.rest <= 0 && (st.cutT > 0 || lost > 0.5);
  st.offT = off ? st.offT + dt : 0;
  if (st.offT > longest) { off = false; st.offT = st.cutT = 0; st.rest = 0.2; }
  return off;
}

export class Tape {
  // noise: white, a few seconds of it (audio.js)
  constructor(ctx, noise) {
    this.ctx = ctx;
    const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const eq = (...a) => filter(ctx, ...a);
    // one channel from here on: the tape is mono (the speakers get the same on both sides)
    this.input = gain(1);
    this.input.channelCount = 1; this.input.channelCountMode = 'explicit'; this.input.channelInterpretation = 'speakers';
    // the oxide saturates softly, and not quite symmetrically; unity gain for small signals
    const sat = ctx.createWaveShaper(), { drive: k, bias: b } = DECK;
    const slope = k / Math.cosh(k * b) ** 2, off = Math.tanh(k * b);
    sat.curve = Float32Array.from({ length: 2049 }, (_, i) => (Math.tanh(k * ((i - 1024) / 1024 + b)) - off) / slope);
    sat.oversample = '2x';
    // the transport: one delay line whose length wanders, so the pitch does
    this.transport = ctx.createDelay(0.05); this.transport.delayTime.value = DECK.delay;
    this.wow = this.wander(47, 0.9, DECK.wow);
    this.flutter = this.wander(13, 0.07, DECK.flutter);
    this.sine(0.55, DECK.wowSine);
    this.sine(7.9, DECK.flutterSine);
    this.wander(3, 0.006, DECK.scrape);
    // the replay head and its electronics: hiss joins here, after the transport
    this.mix = gain(1);
    const hp = eq('highpass', DECK.low, -3), bump = eq('peaking', DECK.bump, 1.1, DECK.bumpDb);
    const honk = eq('peaking', DECK.honk, 0.9, DECK.honkDb);
    const lp1 = eq('lowpass', DECK.top, -3), lp2 = eq('lowpass', DECK.top2, -3);
    this.loss = eq('lowpass', 18000, -3);   // closes during a dropout or a tracking slip
    this.drop = gain(1);                        // and so does the level
    // what the camcorder recorded; in a chase it cuts out (the tape runs on: hiss and hum)
    this.gate = gain(1);
    this.input.connect(sat).connect(this.transport).connect(this.gate).connect(this.mix);
    this.mix.connect(hp).connect(bump).connect(honk).connect(lp1).connect(lp2).connect(this.loss).connect(this.drop);
    // the tape's and the deck's own noise, which the pause button mutes too
    this.floor = gain(1); this.floor.connect(this.mix);
    // the deck's hum, never quite on 50 Hz, with a little buzz on top
    for (const [f, v] of [[50, 1], [100, 0.35], [150, 0.5], [250, 0.15]]) {
      const o = ctx.createOscillator(); o.frequency.value = f * 1.002;
      const g = gain(DECK.hum * v); o.connect(g); g.connect(this.floor); o.start();
    }
    // hiss: broadband, the replay EQ gives it its shape; it flickers a little with head contact
    const src = ctx.createBufferSource(); src.buffer = noise; src.loop = true; src.start();
    const hf = eq('highpass', 1300, -3);
    this.hiss = gain(DECK.hiss);
    src.connect(hf).connect(this.hiss).connect(this.floor);
    this.wander(29, 0.4, DECK.hiss * 0.18, this.hiss.gain);
    this.output = this.drop;
    this.nextDrop = 5 + Math.random() * 20;
    this.slip = 0; this.slipping = false;
    this.cuts = { next: DECK.cuts[1] * Math.random(), cutT: 0, offT: 0, rest: 0 }; this.off = false;
  }
  // a smooth random wobble (Catmull-Rom through a point every `step` s), looping after `seconds`,
  // peak `amp`, added to a parameter (the transport's delay unless told otherwise)
  wander(seconds, step, amp, param = this.transport.delayTime) {
    const ctx = this.ctx, rate = 8000, n = Math.floor(seconds * rate), k = Math.round(seconds / step);
    const buf = ctx.createBuffer(1, n, rate), d = buf.getChannelData(0);
    const p = Array.from({ length: k }, () => Math.random() * 2 - 1);
    let peak = 1e-6;
    for (let i = 0, was = -1, c1 = 0, c2 = 0, c3 = 0, c0 = 0; i < n; i++) {
      const t = i / n * k, j = Math.floor(t), f = t - j;
      if (j !== was) {
        was = j;
        const p0 = p[(j - 1 + k) % k], p1 = p[j % k], p2 = p[(j + 1) % k], p3 = p[(j + 2) % k];
        c0 = p1; c1 = 0.5 * (p2 - p0); c2 = 0.5 * (2 * p0 - 5 * p1 + 4 * p2 - p3); c3 = 0.5 * (3 * p1 - p0 - 3 * p2 + p3);
      }
      const v = (d[i] = c0 + f * (c1 + f * (c2 + f * c3)));
      if (v > peak) peak = v; else if (-v > peak) peak = -v;
    }
    for (let i = 0; i < n; i++) d[i] /= peak;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    const g = ctx.createGain(); g.gain.value = amp;
    src.connect(g); g.connect(param); src.start(0, Math.random() * seconds);
    return g;
  }
  sine(f, amp) {
    const o = this.ctx.createOscillator(); o.frequency.value = f * (0.97 + Math.random() * 0.06);
    const g = this.ctx.createGain(); g.gain.value = amp;
    o.connect(g); g.connect(this.transport.delayTime); o.start();
  }
  // Per frame. slip: how hard the picture's tracking is slipping (0..1, post.slip). Stretched tape
  // under the head: the pitch sags and comes back, the top goes, the level dips and flickers.
  // fear: how hard a chase is (0..1, 0 with none, caught or paused); lost: how much of the picture
  // is snow (post.lost). In a chase the sound cuts out again and again (`cutStep`): the gate
  // closes on what the camcorder recorded, and the tape runs on under it, hiss and hum.
  update(dt, slip = 0, fear = 0, lost = 0) {
    const ctx = this.ctx, now = ctx.currentTime;
    const off = cutStep(this.cuts, dt, fear, lost);
    if (off !== this.off) {
      this.off = off;
      this.gate.gain.cancelScheduledValues(now);
      this.gate.gain.setTargetAtTime(off ? 0 : 1, now, off ? 0.0015 : 0.004);
    }
    this.slip += (slip - this.slip) * Math.min(1, dt * 6);
    const s = this.slip;
    glide(this.transport.delayTime, DECK.delay + 0.0018 * s, now, 0.18);
    glide(this.flutter.gain, DECK.flutter * (1 + 4 * s), now, 0.1);
    const top = Math.min(18000, this.loss.frequency.maxValue);   // (at the rate the game sounds at there is nothing over 12 kHz, and Chrome complains of a filter up there)
    this.nextDrop -= dt;
    if (s > 0.02) {
      this.slipping = true;
      this.loss.frequency.setTargetAtTime(Math.min(top, 18000 * Math.pow(0.15, s)), now, 0.06);
      this.drop.gain.setTargetAtTime(1 - 0.4 * s * Math.random(), now, 0.03);
    } else if (this.slipping) {   // it has passed
      this.slipping = false;
      this.loss.frequency.setTargetAtTime(top, now, 0.06);
      this.drop.gain.setTargetAtTime(1, now, 0.05);
    } else if (this.nextDrop <= 0) {
      // a speck of missing oxide: a short hole in the sound, dull and quiet
      const len = 0.025 + Math.random() * 0.12, depth = 0.2 + Math.random() * 0.45;
      this.drop.gain.setTargetAtTime(depth, now, 0.006);
      this.drop.gain.setTargetAtTime(1, now + len, 0.02);
      this.loss.frequency.setTargetAtTime(1800 + Math.random() * 2500, now, 0.008);
      this.loss.frequency.setTargetAtTime(top, now + len, 0.03);
      this.nextDrop = DECK.drops[0] + Math.random() * (DECK.drops[1] - DECK.drops[0]);
    }
  }
  // the deck paused: its audio is muted, hiss and hum and all
  pause(on) { this.floor.gain.setTargetAtTime(on ? 0.12 : 1, this.ctx.currentTime, 0.3); }
  // the end of the footage: the hiss goes with everything else
  fade(at, tc) { this.floor.gain.setTargetAtTime(0, at, tc); }
}
