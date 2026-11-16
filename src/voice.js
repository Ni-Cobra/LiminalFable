// What the thing sounds like. Nothing here is a recording or a fixed pattern: two "throats"
// (oscillators and noise through an amplitude-modulated, three-formant, overdriven filter bank)
// are fed an endless string of gestures — shriek, roar, chatter, wail, garble, inhale, screech —
// and every pitch, sweep, rate and length of every gesture is drawn at random when it is
// scheduled, so no two seconds of a chase sound alike.
// Before it has been seen it only clicks, rattles and croaks, from wherever it is.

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

export class MonsterVoice {
  constructor(audio) { this.au = audio; this.ctx = null; this.keep = 0; }
  ensure() {
    if (this.ctx) return true;
    const ctx = this.au.ctx;
    if (!ctx) return false;
    this.ctx = ctx;
    this.bus = ctx.createGain(); this.bus.gain.value = 0;
    this.lp = ctx.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 16000;
    this.pan = ctx.createStereoPanner ? ctx.createStereoPanner() : ctx.createGain();
    this.wet = ctx.createGain(); this.wet.gain.value = 0.5;
    this.bus.connect(this.lp); this.lp.connect(this.pan); this.pan.connect(this.au.dry); this.pan.connect(this.wet); this.wet.connect(this.au.send);
    const curve = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) { const x = (i / 511.5 - 1) * 3.2; curve[i] = Math.tanh(x) * 0.9 + Math.sin(x * 2.7) * 0.06; }
    this.curve = curve;
    this.throats = [this.throat(HIGH), this.throat(LOW)];
    return true;
  }
  throat(table) {
    const ctx = this.ctx, T = { table, next: 0, after: null };
    const osc = (type) => { const o = ctx.createOscillator(); o.type = type; o.start(); return o; };
    const gain = (v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    T.o1 = osc('sawtooth'); T.o2 = osc('square'); T.g2 = gain(0.5); T.og = gain(1);
    T.fm = osc('sine'); T.fmG = gain(0);
    T.fm.connect(T.fmG); T.fmG.connect(T.o1.frequency); T.fmG.connect(T.o2.frequency);
    T.nz = ctx.createBufferSource(); T.nz.buffer = this.au.white; T.nz.loop = true; T.nz.playbackRate.value = R(0.8, 1.2); T.nz.start(0, Math.random() * 2);
    T.nzF = ctx.createBiquadFilter(); T.nzF.type = 'bandpass'; T.nzF.Q.value = 1.2;
    T.nzG = gain(0);
    T.ring = gain(1); T.rm = osc('sine'); T.rmG = gain(0);
    T.rm.connect(T.rmG); T.rmG.connect(T.ring.gain);
    T.o1.connect(T.og); T.o2.connect(T.g2); T.g2.connect(T.og); T.og.connect(T.ring);
    T.nz.connect(T.nzF); T.nzF.connect(T.nzG); T.nzG.connect(T.ring);
    T.sh = ctx.createWaveShaper(); T.sh.curve = this.curve; T.sh.oversample = '2x';
    T.F = [0, 1, 2].map((k) => {
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 5;
      const g = gain([1, 0.75, 0.5][k]);
      T.ring.connect(f); f.connect(g); g.connect(T.sh);
      return f;
    });
    const thin = gain(0.12); T.ring.connect(thin); thin.connect(T.sh);
    T.env = gain(0);
    T.sh.connect(T.env); T.env.connect(this.bus);
    T.ratio = 1.5;
    return T;
  }

  // schedule one gesture on throat T starting at t0; returns how long it lasts
  gesture(T, kind, t0, loud, len) {
    const set = (p, v) => { p.cancelScheduledValues(t0); p.setValueAtTime(v, t0); };
    const lin = (p, v, t) => p.linearRampToValueAtTime(v, t0 + t);
    const exp = (p, v, t) => p.exponentialRampToValueAtTime(Math.max(0.01, v), t0 + t);
    const at = (p, v, t) => p.setValueAtTime(v, t0 + t);
    const f1 = T.o1.frequency, f2 = T.o2.frequency, env = T.env.gain;
    const pitch = (fn, v, t) => { fn(f1, v, t); fn(f2, v * T.ratio, t); };
    const formants = (a, b, c, q) => { [a, b, c].forEach((v, k) => { set(T.F[k].frequency, v); set(T.F[k].Q, q); }); };
    const voice = (og, g2, nzF, nzG) => { set(T.og.gain, og); set(T.g2.gain, g2); set(T.nzF.frequency, nzF); set(T.nzG.gain, nzG); };
    const rough = (fmHz, fmDepth, rmHz, rmDepth) => { set(T.fm.frequency, fmHz); set(T.fmG.gain, fmDepth); set(T.rm.frequency, rmHz); set(T.rmG.gain, rmDepth); set(T.ring.gain, 1 - rmDepth * 0.4); };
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
      const a = R(380, 800), b = R(1000, 2300);
      pitch(set, a); pitch(exp, b, D * R(0.2, 0.6)); pitch(exp, b * R(0.7, 1.15), D * 0.9); pitch(exp, b * R(0.3, 0.6), D);
      rough(R(18, 70), R(20, 80), R(40, 140), R(0, 0.7));
      lin(T.fmG.gain, R(120, 340), D * 0.8);
      const q = R(3, 8), fa = R(900, 1500);
      formants(fa, R(2200, 3200), R(3600, 5200), q);
      exp(T.F[0].frequency, fa * R(1.1, 1.6), D * 0.7);
      voice(1, R(0.2, 0.8), R(2500, 6000), R(0.1, 0.5));
      hold(D, R(0.015, 0.05), R(0.04, 0.12));
    } else if (kind === 'roar') {
      D = len || R(0.5, 1.5);
      T.ratio = pick([0.5, 1.01, 1.498, 2.02]);
      const a = R(48, 110);
      pitch(set, a); pitch(exp, a * R(1.2, 1.9), D * 0.25); pitch(exp, a * R(0.6, 0.9), D);
      rough(R(25, 90), a * R(0.6, 2.5), R(18, 48), R(0.5, 0.95));
      const fa = R(300, 700), fb = R(900, 1600);
      formants(fa, fb, R(2200, 3000), R(1.5, 4));
      exp(T.F[0].frequency, fa * R(1.3, 1.9), D * 0.4); exp(T.F[0].frequency, fa * R(0.7, 1), D);
      exp(T.F[1].frequency, fb * R(1.1, 1.5), D * 0.5); exp(T.F[1].frequency, fb * R(0.8, 1), D);
      voice(1, R(0.3, 0.9), R(500, 1800), R(0.4, 1.0));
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
      const a = R(260, 620), b = a * R(0.35, 0.6), n = 3 + Math.floor(Math.random() * 4);
      pitch(set, a);
      for (let k = 1; k <= n; k++) pitch(lin, (a + ((b - a) * k) / n) * R(0.86, 1.18), (D * k) / n);
      rough(R(4.5, 9), R(8, 30), R(60, 200), R(0, 0.4));
      lin(T.fmG.gain, R(30, 90), D);
      const fa = R(500, 900);
      formants(fa, R(1400, 2200), R(2800, 3600), R(4, 10));
      exp(T.F[0].frequency, R(1200, 2000), D * R(0.3, 0.6)); exp(T.F[0].frequency, fa * R(0.7, 1.2), D);
      voice(1, R(0.3, 0.7), R(1500, 3000), R(0.05, 0.2));
      hold(D, R(0.05, 0.2), R(0.1, 0.3));
    } else if (kind === 'garble') {
      D = len || R(0.3, 0.9);
      T.ratio = pick([1.5, 2.37, 0.5, 3.01]);
      const slot = R(0.025, 0.07), n = Math.max(3, Math.floor(D / slot));
      rough(R(20, 200), R(0, 200), R(30, 300), R(0.3, 0.9));
      formants(R(400, 2400), R(1500, 3000), R(3000, 5000), R(3, 9));
      voice(1, R(0.2, 0.9), R(800, 5000), R(0.1, 0.6));
      set(env, 0.0001); pitch(set, R(90, 1100));
      for (let k = 0; k < n; k++) {
        const t = k * slot;
        pitch(at, R(90, 1100), t); at(T.F[0].frequency, R(400, 2400), t);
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
      exp(T.F[0].frequency, fa * 3, D); exp(T.F[1].frequency, fa * 5, D);
      voice(0.06, 0.3, 500, 1.2);
      exp(T.nzF.frequency, R(2600, 3600), D);
      set(env, 0.0001); exp(env, loud * 0.7, D * 0.94); lin(env, 0.0001, D);
    } else {   // screech: two tones that do not belong together, torn up
      D = len || R(0.15, 0.6);
      T.ratio = pick([1.4142, 2.76, 1.19, 0.63]);
      const a = R(900, 2200);
      pitch(set, a);
      const n = 2 + Math.floor(Math.random() * 5);
      for (let k = 1; k <= n; k++) pitch(lin, a * R(0.85, 1.2), (D * k) / n);
      rough(R(90, 400), R(200, 900), R(150, 600), R(0.6, 0.95));
      formants(R(1800, 2600), R(3200, 4400), R(5200, 7000), R(3, 7));
      voice(1, R(0.5, 1), R(4000, 8000), R(0.2, 0.7));
      hold(D, R(0.005, 0.03), R(0.02, 0.08));
    }
    return D;
  }

  // called every frame. s: { on, dist, pan, front, los }
  update(dt, s) {
    if (!this.ensure()) return;
    const ctx = this.ctx, now = ctx.currentTime;
    const sounding = s.on || now < this.keep;
    // loud up close, never far enough away to stop hearing it while it hunts
    const g = sounding ? Math.max(0.22, Math.min(1, 1.3 / (1 + s.dist / 8))) * 0.85 : 0;
    this.bus.gain.setTargetAtTime(g, now, sounding ? 0.06 : 0.25);
    this.lp.frequency.setTargetAtTime(Math.max(900, (s.los ? 15000 : 2600) - s.dist * (s.los ? 180 : 30)) * (s.front < -0.3 ? 0.7 : 1), now, 0.1);
    if (this.pan.pan) this.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, s.pan * Math.min(1, s.dist / 3))), now, 0.08);
    this.wet.gain.setTargetAtTime(Math.min(1.2, 0.35 + s.dist * 0.03), now, 0.2);
    if (!s.on) return;
    for (const T of this.throats) {
      let guard = 0;
      while (T.next < now + 0.12 && guard++ < 4) {
        const t0 = Math.max(T.next, now + 0.02);
        const kind = T.after || weighted(T.table);
        T.after = kind === 'inhale' ? pick(['shriek', 'roar', 'screech']) : null;
        let D = 0.3;
        try { D = this.gesture(T, kind, t0, R(0.55, 1)); } catch (e) { /* an automation clash: skip this one */ }
        T.next = t0 + D + (kind === 'inhale' ? 0 : Math.random() < 0.3 ? R(0.15, T.table === LOW ? 0.9 : 0.4) : R(0, 0.08));
      }
    }
  }
  // one scream, now, whatever it was doing (seen for the first time; "not now"; the last one)
  scream(strength = 1, len = 1) {
    if (!this.ensure()) return;
    const now = this.ctx.currentTime, t0 = now + 0.01;
    this.keep = now + len + 0.3;
    this.bus.gain.cancelScheduledValues(now); this.bus.gain.setTargetAtTime(Math.min(1.2, 0.8 * strength), now, 0.008);
    try {
      const A = this.throats[0], B = this.throats[1];
      A.next = t0 + this.gesture(A, 'shriek', t0, strength, len); A.after = pick(['screech', 'garble']);
      B.next = t0 + this.gesture(B, 'roar', t0, strength, len * R(0.9, 1.2)); B.after = null;
    } catch (e) { /* ignore */ }
    this.au.burst({ type: 'bandpass', f: R(1200, 2200), f2: R(3000, 5000), q: 0.6, a: 0.01, d: len * 0.8, peak: 0.3 * strength, send: 0.8 });
    this.au.tone({ f: 54, f2: 30, a: 0.006, d: 0.7, peak: 0.6 * strength, send: 0.5 });
  }
  hush() { if (this.ctx) { this.keep = 0; this.bus.gain.cancelScheduledValues(this.ctx.currentTime); this.bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.02); } }

  // ---- before it has been seen: small sounds from where it is. near: 0..1, pan: -1..1, front: -1..1
  cue(kind, pan, front, near) {
    const au = this.au;
    if (!au.ctx) return;
    const v = Math.max(0.3, near), back = front < -0.2, lp = back ? 0.6 : 1;
    const o = { pan, dry: 0.5 + 0.5 * near, send: 1.1 };
    if (kind === 'arrive' || kind === 'rattle') {
      // a rattle in the throat: clicks that speed up or slow down
      const n = 7 + Math.floor(Math.random() * 9), up = Math.random() < 0.5;
      let t = 0;
      for (let k = 0; k < n; k++) {
        const q = up ? k / n : 1 - k / n;
        au.burst({ ...o, type: 'bandpass', f: R(900, 2000) * lp, q: 7, a: 0.001, d: 0.02, peak: 0.22 * v, delay: t });
        au.tone({ ...o, f: R(130, 170), f2: 90, a: 0.001, d: 0.025, peak: 0.12 * v, delay: t });
        t += 0.095 - 0.06 * q + Math.random() * 0.01;
      }
      if (kind === 'arrive') {   // and its weight coming down on the floor
        au.tone({ ...o, f: 64, f2: 36, a: 0.006, d: 0.5, peak: 0.34 * v, delay: t + 0.15 });
        au.burst({ ...o, brown: true, f: 260, a: 0.006, d: 0.25, peak: 0.3 * v, delay: t + 0.15 });
        for (let k = 0; k < 5; k++) au.burst({ ...o, type: 'highpass', f: 2400 * lp, a: 0.001, d: 0.022, peak: 0.1 * v, delay: t + 0.3 + k * R(0.06, 0.13) });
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
  // one foot coming down
  tick(pan, near, v) {
    const au = this.au;
    if (!au.ctx || near <= 0.02) return;
    au.burst({ type: 'bandpass', f: R(1800, 3600), q: 3, a: 0.001, d: 0.018, peak: 0.1 * near * v, pan, send: 0.5 });
    au.tone({ f: R(70, 120), f2: 50, a: 0.002, d: 0.05, peak: 0.13 * near * v, pan, send: 0.4 });
  }
}
