// What the thing sounds like. Nothing here is a recording or a fixed pattern: three "throats"
// (detuned oscillators that never hold their pitch, and breath that pulses with them, through an
// amplitude-modulated, three-formant, overdriven filter bank) are fed an endless string of
// gestures — shriek, roar, chatter, wail, garble, inhale, screech — and every pitch, sweep, rate
// and length of every gesture is drawn at random when it is scheduled, so no two seconds of a
// chase sound alike. One throat is far below the others.
// Then the whole voice is made worse: overdriven again, darkened, doubled an octave and a fifth
// down by delay-line pitch shifters (so it seems to come from something much bigger), smeared
// through a dark comb, and sent into a long, black reverb of its own as well as the room's.
// Before it has been seen it only clicks, rattles and croaks, from wherever it is. When it has
// you, the last scream is a different one, and dry: it is not across a room any more.
// Waiting over the water for someone who went under (camping), it does not scream at all: it is
// close, quiet and wrong, one sound at a time with long silences between — moans, a murmur like
// something trying to talk, soft coos, a thin whine, a hum with its mouth shut, a long inhale,
// wet clicks, a tap on the surface — all of it drawn at random as it goes, never a pattern.

const R = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function weighted(pairs) {
  let tot = 0;
  for (const p of pairs) tot += p[1];
  let x = Math.random() * tot;
  for (const p of pairs) { x -= p[1]; if (x <= 0) return p[0]; }
  return pairs[0][0];
}
const HIGH = [['shriek', 30], ['wail', 18], ['screech', 16], ['garble', 14], ['chatter', 10], ['inhale', 6], ['roar', 6]];
const LOW = [['roar', 40], ['chatter', 18], ['garble', 14], ['inhale', 10], ['wail', 8], ['shriek', 6], ['screech', 4]];
const DEEP = [['roar', 46], ['wail', 16], ['garble', 12], ['inhale', 10], ['chatter', 8], ['shriek', 8]];
const CAMP = [['murmur', 24], ['moan', 20], ['coo', 12], ['whine', 10], ['inhale', 10], ['hum', 10]];

export class MonsterVoice {
  constructor(audio) { this.au = audio; this.ctx = null; this.keep = 0; this.close = 0; this.camping = false; this.campNext = 0; this.wetNext = 0; this.campLast = null; }
  ensure() {
    if (this.ctx) return true;
    const ctx = this.au.ctx;
    if (!ctx) return false;
    this.ctx = ctx;
    const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const filter = (type, f, q, db = 0) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = db; return b; };
    const shaperCurve = (drive, asym) => {
      const c = new Float32Array(1024);
      for (let i = 0; i < 1024; i++) { const x = (i / 511.5 - 1) * drive; c[i] = Math.tanh(x + asym * x * x) * 0.9 + Math.sin(x * 2.7) * 0.06; }
      return c;
    };
    this.curve = shaperCurve(3.2, 0);

    // the throats feed pre; everything after it is the treatment
    this.pre = gain(0.8);
    const sh = ctx.createWaveShaper(); sh.curve = shaperCurve(1.8, 0.35); sh.oversample = '2x';   // uneven: a torn, throaty edge
    const low = filter('lowpass', 5200, 0.5), chest = filter('peaking', 210, 0.9, 5), dull = filter('highshelf', 2800, 0.7, -7);
    this.pre.connect(sh); sh.connect(low); low.connect(chest); chest.connect(dull);
    this.mix = gain(1);
    const direct = gain(0.8); dull.connect(direct); direct.connect(this.mix);
    // the same voice an octave and a fifth down: something much bigger is screaming with it
    const o8 = gain(0.62), o5 = gain(0.34);
    this.shift(dull, 0.5, 0.083).connect(o8); o8.connect(this.mix);
    this.shift(dull, 0.667, 0.061).connect(o5); o5.connect(this.mix);
    // a dark, wandering comb (a throat that is too long)
    const comb = ctx.createDelay(0.05); comb.delayTime.value = 0.011;
    const wob = ctx.createOscillator(); wob.frequency.value = 0.17; const wobG = gain(0.005); wob.connect(wobG); wobG.connect(comb.delayTime); wob.start();
    const combLp = filter('lowpass', 2400, 0.6), fb = gain(0.6), combOut = gain(0.3);
    dull.connect(comb); comb.connect(combLp); combLp.connect(fb); fb.connect(comb); combLp.connect(combOut); combOut.connect(this.mix);

    // loudness (bus), distance (lp), direction (pan); then dry, the room, and its own reverb
    this.bus = gain(0);
    this.lp = filter('lowpass', 16000, 0.7);
    this.pan = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    this.wet = gain(0.6);
    this.mix.connect(this.bus); this.bus.connect(this.lp); this.lp.connect(this.pan);
    this.pan.connect(this.au.dry); this.pan.connect(this.wet); this.wet.connect(this.au.send);
    this.verb = gain(0.6);
    const pre = ctx.createDelay(0.2); pre.delayTime.value = 0.045;
    const conv = ctx.createConvolver(); conv.buffer = this.au.makeIR(4.8, 1.5, 0.22);
    const verbOut = gain(0.9);
    this.lp.connect(this.verb); this.verb.connect(pre); pre.connect(conv); conv.connect(verbOut); verbOut.connect(this.au.dry);

    this.throats = [this.throat(HIGH, 1, 1), this.throat(LOW, 1, 1), this.throat(DEEP, 0.42, 0.6)];
    return true;
  }
  // a delay-line pitch shifter: two taps whose delay grows steadily (so they play back slower:
  // lower) and jumps back once a grain, each faded out over its jump, half a grain apart
  shift(input, ratio, grain) {
    const ctx = this.ctx, sr = ctx.sampleRate, n = Math.max(64, Math.floor(grain * sr));
    const ramp = ctx.createBuffer(1, n, sr), win = ctx.createBuffer(1, n, sr);
    const rd = ramp.getChannelData(0), wd = win.getChannelData(0), span = (1 - ratio) * grain;
    for (let i = 0; i < n; i++) { const t = i / n; rd[i] = t * span; wd[i] = Math.sin(Math.PI * t) ** 2; }
    const out = ctx.createGain(), t0 = ctx.currentTime + 0.05;
    for (let k = 0; k < 2; k++) {
      const d = ctx.createDelay(0.5); d.delayTime.value = 0.004;
      const g = ctx.createGain(); g.gain.value = 0;
      const a = ctx.createBufferSource(); a.buffer = ramp; a.loop = true; a.connect(d.delayTime);
      const b = ctx.createBufferSource(); b.buffer = win; b.loop = true; b.connect(g.gain);
      input.connect(d); d.connect(g); g.connect(out);
      a.start(t0, (k * grain) / 2); b.start(t0, (k * grain) / 2);
    }
    return out;
  }
  // pm: pitch multiplier, fm: formant multiplier (the deep throat is both lower and bigger)
  throat(table, pm, fm) {
    const ctx = this.ctx, T = { table, next: 0, after: null, pm, fmul: fm };
    const osc = (type) => { const o = ctx.createOscillator(); o.type = type; o.start(); return o; };
    const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    T.o1 = osc('sawtooth'); T.o2 = osc('square'); T.o3 = osc('sawtooth'); T.g2 = gain(0.5); T.og = gain(1);
    T.o1.detune.value = R(3, 9); T.o3.detune.value = -R(9, 18);           // never one clean pitch
    T.fm = osc('sine'); T.fmG = gain(0);
    T.fm.connect(T.fmG); T.fmG.connect(T.o1.frequency); T.fmG.connect(T.o2.frequency); T.fmG.connect(T.o3.frequency);
    // and never a steady one: slow random drift on all three
    const jit = ctx.createBufferSource(); jit.buffer = this.au.brown; jit.loop = true; jit.playbackRate.value = R(0.7, 1.4); jit.start(0, Math.random() * 4);
    const jf = ctx.createBiquadFilter(); jf.type = 'lowpass'; jf.frequency.value = 12; const jg = gain(R(450, 650));
    jit.connect(jf); jf.connect(jg); jg.connect(T.o1.detune); jg.connect(T.o2.detune); jg.connect(T.o3.detune);
    T.nz = ctx.createBufferSource(); T.nz.buffer = this.au.white; T.nz.loop = true; T.nz.playbackRate.value = R(0.8, 1.2); T.nz.start(0, Math.random() * 2);
    T.nzF = ctx.createBiquadFilter(); T.nzF.type = 'bandpass'; T.nzF.Q.value = 1.2;
    T.nzG = gain(0);
    // the breath pulses with the voice (rough, like a throat, not a filter)
    const am = gain(0.55), amD = gain(0.45);
    T.o1.connect(amD); amD.connect(am.gain);
    T.ring = gain(1); T.rm = osc('sine'); T.rmG = gain(0);
    T.rm.connect(T.rmG); T.rmG.connect(T.ring.gain);
    const o3g = gain(0.7);
    T.o1.connect(T.og); T.o3.connect(o3g); o3g.connect(T.og); T.o2.connect(T.g2); T.g2.connect(T.og); T.og.connect(T.ring);
    T.nz.connect(T.nzF); T.nzF.connect(T.nzG); T.nzG.connect(am); am.connect(T.ring);
    T.sh = ctx.createWaveShaper(); T.sh.curve = this.curve; T.sh.oversample = '2x';
    T.F = [0, 1, 2].map((k) => {
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 5;
      const g = gain([1, 0.75, 0.5][k]);
      T.ring.connect(f); f.connect(g); g.connect(T.sh);
      return f;
    });
    const thin = gain(0.05); T.ring.connect(thin); thin.connect(T.sh);
    T.env = gain(0);
    T.sh.connect(T.env); T.env.connect(this.pre);
    T.ratio = 1.5;
    return T;
  }

  // schedule one gesture on throat T starting at t0; returns how long it lasts
  gesture(T, kind, t0, loud, len) {
    const set = (p, v) => { p.cancelScheduledValues(t0); p.setValueAtTime(v, t0); };
    const lin = (p, v, t) => p.linearRampToValueAtTime(v, t0 + t);
    const exp = (p, v, t) => p.exponentialRampToValueAtTime(Math.max(0.01, v), t0 + t);
    const at = (p, v, t) => p.setValueAtTime(v, t0 + t);
    const f1 = T.o1.frequency, f2 = T.o2.frequency, f3 = T.o3.frequency, env = T.env.gain, PM = T.pm, FM = T.fmul;
    const pitch = (fn, v, t) => { fn(f1, v * PM, t); fn(f2, v * PM * T.ratio, t); fn(f3, v * PM, t); };
    const formants = (a, b, c, q) => { [a, b, c].forEach((v, k) => { set(T.F[k].frequency, v * FM); set(T.F[k].Q, q); }); };
    const fexp = (k, v, t) => exp(T.F[k].frequency, v * FM, t);
    const voice = (og, g2, nzF, nzG) => { set(T.og.gain, og); set(T.g2.gain, g2); set(T.nzF.frequency, nzF * FM); set(T.nzG.gain, nzG); };
    const rough = (fmHz, fmDepth, rmHz, rmDepth) => { set(T.fm.frequency, fmHz); set(T.fmG.gain, fmDepth * PM); set(T.rm.frequency, rmHz); set(T.rmG.gain, rmDepth); set(T.ring.gain, 1 - rmDepth * 0.4); };
    // a held, trembling envelope with a hard edge at each end
    const hold = (D, att, rel) => {
      set(env, 0.0001); lin(env, loud, att);
      const n = 2 + Math.floor(Math.random() * 4);
      for (let k = 1; k <= n; k++) lin(env, loud * R(0.55, 1), att + ((D - att - rel) * k) / n);
      lin(env, 0.0001, D);
    };
    let D;
    if (kind === 'shriek') {
      D = len || R(0.25, 0.95);
      T.ratio = pick([1.005, 1.5, 2.01, 0.5, 1.33]);
      const a = R(320, 700), b = R(850, 2000);
      pitch(set, a); pitch(exp, b, D * R(0.2, 0.6)); pitch(exp, b * R(0.7, 1.15), D * 0.9); pitch(exp, b * R(0.3, 0.6), D);
      rough(R(18, 70), R(20, 80), R(40, 140), R(0.1, 0.7));
      lin(T.fmG.gain, R(120, 340) * PM, D * 0.8);
      const q = R(3, 8), fa = R(800, 1400);
      formants(fa, R(2000, 3000), R(3400, 4800), q);
      fexp(0, fa * R(1.1, 1.6), D * 0.7);
      voice(1, R(0.2, 0.8), R(2200, 5000), R(0.25, 0.6));
      hold(D, R(0.015, 0.05), R(0.04, 0.12));
    } else if (kind === 'roar') {
      D = len || R(0.5, 1.5);
      T.ratio = pick([0.5, 1.01, 1.498, 2.02]);
      const a = R(48, 110);
      pitch(set, a); pitch(exp, a * R(1.2, 1.9), D * 0.25); pitch(exp, a * R(0.6, 0.9), D);
      rough(R(25, 90), a * R(0.6, 2.5), R(18, 48), R(0.5, 0.95));
      const fa = R(300, 700), fb = R(900, 1600);
      formants(fa, fb, R(2200, 3000), R(1.5, 4));
      fexp(0, fa * R(1.3, 1.9), D * 0.4); fexp(0, fa * R(0.7, 1), D);
      fexp(1, fb * R(1.1, 1.5), D * 0.5); fexp(1, fb * R(0.8, 1), D);
      voice(1, R(0.3, 0.9), R(500, 1800), R(0.5, 1.0));
      hold(D, R(0.04, 0.12), R(0.06, 0.2));
    } else if (kind === 'chatter') {
      D = len || R(0.3, 1.0);
      T.ratio = pick([1.5, 2.0, 0.75]);
      const f = R(140, 420), rate = R(11, 30), n = Math.max(2, Math.floor(D * rate)), per = D / n;
      rough(R(30, 120), R(0, 60), R(60, 180), R(0, 0.4));
      formants(R(600, 1200), R(1500, 2500), R(3000, 4200), R(4, 8));
      voice(1, R(0.2, 0.6), R(2400, 4000), R(0.3, 0.8));
      set(env, 0.0001); pitch(set, f);
      const drift = R(0.9, 1.12);
      for (let k = 0; k < n; k++) {
        const t = k * per;
        pitch(at, f * Math.pow(drift, k) * R(0.75, 1.4), t);
        at(env, loud * R(0.5, 1), t + 0.001); at(env, 0.0001, t + per * R(0.3, 0.6));
      }
    } else if (kind === 'wail') {
      D = len || R(0.8, 1.9);
      T.ratio = pick([1.003, 1.5, 0.502, 1.26]);
      const a = R(240, 560), b = a * R(0.35, 0.6), n = 3 + Math.floor(Math.random() * 4);
      pitch(set, a);
      for (let k = 1; k <= n; k++) pitch(lin, (a + ((b - a) * k) / n) * R(0.86, 1.18), (D * k) / n);
      rough(R(4.5, 9), R(8, 30), R(60, 200), R(0, 0.4));
      lin(T.fmG.gain, R(30, 90) * PM, D);
      const fa = R(500, 900);
      formants(fa, R(1400, 2200), R(2800, 3600), R(4, 10));
      fexp(0, R(1200, 2000), D * R(0.3, 0.6)); fexp(0, fa * R(0.7, 1.2), D);
      voice(1, R(0.3, 0.7), R(1500, 3000), R(0.15, 0.35));
      hold(D, R(0.05, 0.2), R(0.1, 0.3));
    } else if (kind === 'garble') {
      D = len || R(0.3, 0.9);
      T.ratio = pick([1.5, 2.37, 0.5, 3.01]);
      const slot = R(0.025, 0.07), n = Math.max(3, Math.floor(D / slot));
      rough(R(20, 200), R(0, 200), R(30, 300), R(0.3, 0.9));
      formants(R(400, 2400), R(1500, 3000), R(3000, 5000), R(3, 9));
      voice(1, R(0.2, 0.9), R(800, 5000), R(0.2, 0.6));
      set(env, 0.0001); pitch(set, R(90, 1100));
      for (let k = 0; k < n; k++) {
        const t = k * slot;
        pitch(at, R(90, 1100), t); at(T.F[0].frequency, R(400, 2400) * FM, t);
        at(env, Math.random() < 0.2 ? loud * 0.05 : loud * R(0.5, 1), t + 0.001);
      }
      at(env, 0.0001, n * slot);
      D = n * slot;
    } else if (kind === 'inhale') {
      D = len || R(0.25, 0.6);
      pitch(set, R(60, 90));
      rough(R(20, 40), 0, R(25, 60), R(0.2, 0.6));
      const fa = R(600, 1000);
      formants(fa, fa * 2.2, fa * 3.6, 1.2);
      fexp(0, fa * 3, D); fexp(1, fa * 5, D);
      voice(0.06, 0.3, 500, 1.2);
      exp(T.nzF.frequency, R(2600, 3600) * FM, D);
      set(env, 0.0001); exp(env, loud * 0.7, D * 0.94); lin(env, 0.0001, D);
    } else if (kind === 'choke') {   // a shriek that starts at the top and is strangled on the way down into a gargle
      D = len || R(0.4, 0.7);
      T.ratio = pick([1.06, 1.414, 0.53]);
      const a = R(1300, 2100);
      pitch(set, a); pitch(exp, a * R(1.05, 1.25), D * 0.12); pitch(exp, a * R(0.35, 0.5), D * 0.55); pitch(exp, R(110, 190), D);
      rough(R(40, 90), R(150, 420), R(22, 38), 0.2);
      lin(T.rmG.gain, 0.95, D * 0.6);                 // the gargle comes up as the pitch goes
      formants(R(1100, 1600), R(2600, 3400), R(4200, 5600), R(2, 4));
      fexp(0, R(450, 650), D); fexp(1, R(1100, 1500), D);
      voice(1, R(0.5, 0.9), R(3000, 5000), R(0.5, 0.8));
      exp(T.nzF.frequency, R(900, 1400) * FM, D);
      set(env, 0.0001); lin(env, loud, 0.006);
      const n = Math.max(4, Math.floor(D * R(14, 22)));   // and it shakes, faster than any of its other noises
      for (let k = 1; k < n; k++) lin(env, loud * (k % 2 ? R(0.35, 0.6) : R(0.85, 1)), (D * 0.9 * k) / n);
      lin(env, 0.0001, D);
    } else if (kind === 'moan') {   // slow, breathy and low; it sags, and comes back, and sags
      D = len || R(1.4, 3.4);
      T.ratio = pick([1.003, 0.5, 1.498]);
      const a = R(70, 150), n = 2 + Math.floor(Math.random() * 3);
      pitch(set, a);
      for (let k = 1; k <= n; k++) pitch(exp, a * R(0.72, 1.12), (D * k) / n);
      rough(R(3, 6), R(2, 8), R(20, 40), R(0, 0.25));
      const fa = R(380, 650);
      formants(fa, R(800, 1150), R(2200, 2800), R(3, 6));
      fexp(0, fa * R(0.6, 0.85), D);
      voice(0.55, R(0.1, 0.4), R(700, 1400), R(0.5, 0.9));   // more breath than voice
      set(env, 0.0001); exp(env, loud * 0.8, D * R(0.25, 0.45)); lin(env, loud * R(0.4, 0.7), D * 0.8); lin(env, 0.0001, D);
    } else if (kind === 'murmur') {   // as if it were trying to say something: syllables, nearly
      const n = 3 + Math.floor(Math.random() * 7), f0 = R(95, 190), fall = R(0.72, 1.12);
      T.ratio = pick([1.003, 1.5, 0.5]);
      rough(R(4, 8), R(2, 10), R(20, 60), R(0, 0.3));
      formants(500, 1500, R(2500, 3000), R(5, 9));
      voice(0.9, R(0.2, 0.5), R(1800, 3200), R(0.15, 0.35));
      set(env, 0.0001); pitch(set, f0);
      let t = 0;
      for (let k = 0; k < n; k++) {
        const syl = R(0.09, 0.26), gap = Math.random() < 0.25 ? R(0.12, 0.35) : R(0.01, 0.06);
        at(T.F[0].frequency, R(280, 800) * FM, t); at(T.F[1].frequency, R(850, 2300) * FM, t);   // a vowel a mouth could make
        pitch(at, f0 * Math.pow(fall, k / n) * R(0.9, 1.12), t);
        at(env, 0.0001, t); lin(env, loud * R(0.45, 1), t + syl * 0.3); lin(env, loud * R(0.2, 0.5), t + syl * 0.8); lin(env, 0.0001, t + syl);
        t += syl + gap;
      }
      D = t;
    } else if (kind === 'coo') {   // soft and round, up and down, once or twice or three times, never the same
      const a = R(260, 520), n = Math.random() < 0.6 ? 2 : Math.random() < 0.5 ? 1 : 3;
      T.ratio = pick([1.003, 2.0]);
      rough(R(5, 7), R(3, 12), 30, 0);
      formants(R(300, 420), R(700, 900), R(2400, 2800), R(7, 12));   // an "oo"
      voice(0.6, 0.05, 1200, R(0.03, 0.1));
      set(env, 0.0001); pitch(set, a);
      let t = 0;
      for (let k = 0; k < n; k++) {
        const d = R(0.25, 0.55);
        pitch(at, a * R(0.92, 1.06), t); pitch(exp, a * R(1.08, 1.35), t + d * 0.4); pitch(exp, a * R(0.75, 0.95), t + d);
        at(env, 0.0001, t); lin(env, loud * 0.7, t + d * 0.3); lin(env, 0.0001, t + d);
        t += d + R(0.08, 0.3);
      }
      D = t;
    } else if (kind === 'whine') {   // thin, high, through the nose, wavering
      D = len || R(0.9, 2.4);
      T.ratio = pick([1.003, 1.5]);
      const a = R(520, 1000), n = 3 + Math.floor(Math.random() * 4);
      pitch(set, a);
      for (let k = 1; k <= n; k++) pitch(lin, a * R(0.88, 1.12), (D * k) / n);
      rough(R(5, 9), R(10, 40), R(80, 200), R(0, 0.2));
      formants(R(900, 1300), R(2300, 2900), R(3400, 4200), R(8, 14));
      voice(0.7, R(0.05, 0.3), 3000, R(0.05, 0.15));
      set(env, 0.0001); lin(env, loud * 0.5, D * R(0.15, 0.4)); lin(env, loud * R(0.25, 0.5), D * 0.85); lin(env, 0.0001, D);
    } else if (kind === 'hum') {   // with its mouth shut: low, nearly steady, beating against itself
      D = len || R(1.5, 3.5);
      T.ratio = pick([1.006, 0.5]);
      const a = R(55, 95);
      pitch(set, a); pitch(lin, a * R(0.94, 1.06), D);
      rough(R(0.5, 2), R(1, 4), R(6, 14), R(0.1, 0.4));
      formants(R(220, 320), R(600, 800), R(1800, 2400), R(4, 8));
      voice(1, 0.4, 500, 0.05);
      set(env, 0.0001); lin(env, loud * 0.7, D * 0.3); lin(env, loud * 0.6, D * 0.75); lin(env, 0.0001, D);
    } else {   // screech: two tones that do not belong together, torn up
      D = len || R(0.15, 0.6);
      T.ratio = pick([1.4142, 2.76, 1.19, 0.63]);
      const a = R(800, 1900);
      pitch(set, a);
      const n = 2 + Math.floor(Math.random() * 5);
      for (let k = 1; k <= n; k++) pitch(lin, a * R(0.85, 1.2), (D * k) / n);
      rough(R(90, 400), R(200, 900), R(150, 600), R(0.6, 0.95));
      formants(R(1800, 2600), R(3200, 4400), R(5200, 7000), R(3, 7));
      voice(1, R(0.5, 1), R(4000, 8000), R(0.3, 0.7));
      hold(D, R(0.005, 0.03), R(0.02, 0.08));
    }
    return D;
  }

  // called every frame. s: { on, camp, dist, pan, front, los }
  update(dt, s) {
    if (!this.ensure()) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const sounding = s.on || s.camp || now < this.keep;
    if (now < this.close) return;   // the last scream is in your face: it holds its own levels
    if (s.camp && !this.camping) {   // you went under: whatever it was screaming stops
      for (const T of this.throats) { T.env.gain.cancelScheduledValues(now); T.env.gain.setTargetAtTime(0.0001, now, 0.06); T.next = now + 0.25; T.after = null; }
      this.campNext = now + R(0.8, 2.2); this.wetNext = now + R(0.4, 2);
    }
    this.camping = !!s.camp;
    // loud up close, never far enough away to stop hearing it while it hunts; quieter while it waits
    const g = sounding ? (s.camp ? 0.6 : Math.max(0.22, Math.min(1, 1.3 / (1 + s.dist / 8))) * 0.85) : 0;
    this.bus.gain.setTargetAtTime(g, now, sounding ? 0.06 : 0.25);
    this.lp.frequency.setTargetAtTime(Math.max(900, (s.los ? 12000 : 2400) - s.dist * (s.los ? 160 : 30)) * (s.front < -0.3 ? 0.7 : 1), now, 0.1);
    if (this.pan.pan) this.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, s.pan * Math.min(1, s.dist / 3))), now, 0.08);
    // further off, more of it is the halls ringing with it
    this.wet.gain.setTargetAtTime(Math.min(1.4, 0.5 + s.dist * 0.035), now, 0.2);
    this.verb.gain.setTargetAtTime(Math.min(1.3, 0.55 + s.dist * 0.03), now, 0.2);
    if (s.camp) { this.wait(now, s.pan); return; }
    if (!s.on) return;
    for (const T of this.throats) {
      let guard = 0;
      while (T.next < now + 0.12 && guard++ < 4) {
        const t0 = Math.max(T.next, now + 0.02);
        const kind = T.after || weighted(T.table);
        T.after = kind === 'inhale' ? pick(['shriek', 'roar', 'screech']) : null;
        let D = 0.3;
        try { D = this.gesture(T, kind, t0, R(0.55, 1) * (T.table === DEEP ? 0.85 : 1)); } catch (e) { /* an automation clash: skip this one */ }
        T.next = t0 + D + (kind === 'inhale' ? 0 : Math.random() < 0.3 ? R(0.15, T.table === HIGH ? 0.4 : 0.9) : R(0, 0.08));
      }
    }
  }
  // waiting over the water: one sound at a time from one throat, long silences between, and now
  // and then (on a clock of their own) a few wet clicks or a tap on the surface
  wait(now, pan) {
    if (now >= this.campNext) {
      let kind = weighted(CAMP);
      if (kind === this.campLast && Math.random() < 0.7) kind = weighted(CAMP);
      this.campLast = kind;
      const [A, B, C] = this.throats;
      const T = kind === 'hum' || kind === 'moan' ? pick([B, C]) : kind === 'whine' || kind === 'coo' ? A : pick([A, B]);
      const t0 = now + 0.05;
      let D = 1;
      try { D = this.gesture(T, kind, t0, R(0.28, 0.6) * (T === C ? 1.2 : 1), kind === 'inhale' ? R(1.2, 2.6) : 0); } catch (e) { /* an automation clash: skip it */ }
      T.next = t0 + D; T.after = null;
      this.campNext = t0 + D + (Math.random() < 0.25 ? R(0.15, 0.7) : R(1.4, 5));
    }
    if (now >= this.wetNext) this.wetNext = now + this.wetCue(Math.random() < 0.7 ? 'clicks' : 'tap', pan) + R(1.5, 7);
  }
  // small wet sounds, close: clicks in a throat (or something like one), or something touching the
  // water just over you; returns how long it lasts
  wetCue(kind, pan) {
    const au = this.au, o = { pan: Math.max(-1, Math.min(1, pan + R(-0.3, 0.3))), dry: 0.9, send: 0.5 };
    let t = 0;
    if (kind === 'clicks') {
      for (let k = 2 + Math.floor(Math.random() * 7); k > 0; k--) {
        au.burst({ ...o, type: 'bandpass', f: R(500, 1400), q: R(4, 10), a: 0.001, d: R(0.01, 0.03), peak: R(0.05, 0.14), delay: t });
        au.tone({ ...o, f: R(180, 320), f2: R(90, 140), a: 0.001, d: 0.03, peak: R(0.03, 0.07), delay: t });
        t += Math.random() < 0.2 ? R(0.25, 0.6) : R(0.05, 0.16);
      }
    } else {
      for (let k = 1 + Math.floor(Math.random() * 4); k > 0; k--) {
        const f = R(500, 1100);
        au.tone({ ...o, f, f2: f * R(0.35, 0.55), ft: 0.04, a: 0.002, d: 0.07, peak: R(0.04, 0.09), delay: t });
        au.burst({ ...o, type: 'highpass', f: 2500, a: 0.002, d: 0.05, peak: 0.02, delay: t });
        t += R(0.12, 0.7);
      }
    }
    return t;
  }
  // one scream, now, whatever it was doing (seen for the first time; "not now")
  scream(strength = 1, len = 1) {
    if (!this.ensure()) return;
    const now = this.ctx.currentTime, t0 = now + 0.01;
    this.keep = now + len + 0.3;
    this.bus.gain.cancelScheduledValues(now); this.bus.gain.setTargetAtTime(Math.min(1.2, 0.8 * strength), now, 0.008);
    try {
      const [A, B, C] = this.throats;
      A.next = t0 + this.gesture(A, 'shriek', t0, strength, len); A.after = pick(['screech', 'garble']);
      B.next = t0 + this.gesture(B, 'roar', t0, strength, len * R(0.9, 1.2)); B.after = null;
      C.next = t0 + this.gesture(C, 'roar', t0, strength * 0.9, len * R(1.1, 1.4)); C.after = null;
    } catch (e) { /* ignore */ }
    this.au.burst({ type: 'bandpass', f: R(1000, 1800), f2: R(2400, 4000), q: 0.6, a: 0.01, d: len * 0.8, peak: 0.26 * strength, send: 1.0 });
    this.au.burst({ brown: true, f: 380, f2: 140, a: 0.01, d: len * 1.1, peak: 0.4 * strength, send: 1.2 });   // the air it pushes out
    this.au.tone({ f: 54, f2: 28, a: 0.006, d: 0.9, peak: 0.6 * strength, send: 0.7 });
  }
  // the last one, when it has you: not across a room but at your ear, so almost none of either
  // reverb, nothing taken off the top, dead centre; a wet click of something opening, a short
  // torn shriek that chokes into a gargle, a cough of air in your face
  kill(len = 0.35) {
    if (!this.ensure()) return;
    const ctx = this.ctx, now = ctx.currentTime, t0 = now + 0.005;
    this.keep = now + len + 0.3; this.close = now + len + 1;
    const to = (p, v, tc) => { p.cancelScheduledValues(now); p.setTargetAtTime(v, now, tc); };
    to(this.wet.gain, 0.04, 0.008); to(this.verb.gain, 0.03, 0.008); to(this.lp.frequency, 15000, 0.01);
    if (this.pan.pan) to(this.pan.pan, 0, 0.01);
    to(this.bus.gain, 1.25, 0.005);
    try {
      const [A, B, C] = this.throats;
      A.next = t0 + this.gesture(A, 'choke', t0, 1.3, len); A.after = null;
      B.next = t0 + this.gesture(B, 'garble', t0 + len * 0.15, 0.9, len * 0.85); B.after = null;
      C.next = t0 + this.gesture(C, 'roar', t0, 1.1, len * R(1, 1.25)); C.after = null;
    } catch (e) { /* ignore */ }
    const o = { dry: 1, send: 0.04 };
    this.au.burst({ ...o, type: 'highpass', f: 1800, a: 0.001, d: 0.03, peak: 0.5 });                 // the click
    this.au.tone({ ...o, f: 210, f2: 70, a: 0.001, d: 0.06, peak: 0.35 });
    this.au.burst({ ...o, type: 'bandpass', f: R(1400, 2200), f2: R(500, 800), q: 0.9, a: 0.02, d: len, peak: 0.42 });   // breath, close
    this.au.burst({ ...o, brown: true, f: 900, f2: 160, a: 0.004, d: len * 0.7, peak: 0.55 });
  }
  hush() { if (this.ctx) { this.keep = 0; this.close = 0; this.bus.gain.cancelScheduledValues(this.ctx.currentTime); this.bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02); } }

  // ---- before it has been seen: small sounds from where it is. near: 0..1, pan: -1..1, front: -1..1
  cue(kind, pan, front, near) {
    const au = this.au;
    if (!au.ctx) return;
    const v = Math.max(0.3, near), back = front < -0.2, lp = back ? 0.6 : 1;
    const o = { pan, dry: 0.5 + 0.5 * near, send: 1.1 };
    if (kind === 'rattle') {
      // a rattle in the throat: clicks that speed up or slow down
      const n = 7 + Math.floor(Math.random() * 9), up = Math.random() < 0.5;
      let t = 0;
      for (let k = 0; k < n; k++) {
        const q = up ? k / n : 1 - k / n;
        au.burst({ ...o, type: 'bandpass', f: R(900, 2000) * lp, q: 7, a: 0.001, d: 0.02, peak: 0.22 * v, delay: t });
        au.tone({ ...o, f: R(130, 170), f2: 90, a: 0.001, d: 0.025, peak: 0.12 * v, delay: t });
        t += 0.095 - 0.06 * q + Math.random() * 0.01;
      }
    } else if (kind === 'croak') {
      const f = R(46, 70);
      au.tone({ ...o, type: 'sawtooth', f, f2: f * R(0.7, 1.3), a: R(0.2, 0.5), d: R(0.8, 1.6), peak: 0.07 * v, lp: 340 });
      au.burst({ ...o, type: 'bandpass', f: R(300, 520), f2: R(600, 900), q: 3, a: 0.4, d: 1.0, peak: 0.05 * v });
    } else if (kind === 'skitter') {   // legs, leaving
      const n = 10 + Math.floor(Math.random() * 8);
      let t = 0;
      for (let k = 0; k < n; k++) {
        au.burst({ ...o, type: 'highpass', f: 2200 * lp, a: 0.001, d: 0.02, peak: 0.12 * v * (1 - k / n), delay: t });
        au.tone({ ...o, f: R(80, 110), f2: 55, a: 0.002, d: 0.04, peak: 0.08 * v * (1 - k / n), delay: t });
        t += R(0.03, 0.09);
      }
    }
  }
  // one foot coming down; heavy: how long the leg is (0..1); the long ones land like a weight.
  // wet: it came down on water (it stands on it): a soft plop instead
  tick(pan, near, v, heavy = 0.5, wet = false) {
    const au = this.au;
    if (!au.ctx || near <= 0.02) return;
    if (wet) {
      const f = R(380, 900);
      au.tone({ f, f2: f * 0.45, ft: 0.05, a: 0.002, d: 0.08, peak: 0.08 * near * v, pan, send: 0.6 });
      au.burst({ type: 'bandpass', f: R(900, 1800), q: 1.5, a: 0.003, d: 0.12, peak: 0.04 * near * v, pan, send: 0.6 });
      return;
    }
    au.burst({ type: 'bandpass', f: R(1600, 3200), q: 3, a: 0.001, d: 0.018, peak: 0.1 * near * v, pan, send: 0.5 });
    au.tone({ f: R(70, 120) * (1.25 - heavy * 0.5), f2: 45, a: 0.002, d: 0.05 + heavy * 0.06, peak: (0.1 + 0.08 * heavy) * near * v, pan, send: 0.5 });
    if (heavy > 0.75) au.burst({ brown: true, f: 220, a: 0.003, d: 0.09, peak: 0.12 * near * v, pan, send: 0.6 });
  }
}
