// What each level sounds like when nobody does anything: what is always there, what happens far off now and then, how the
// rooms ring, and the pull of the way out (a drone from the pit, a chord out of the pool, a motor from the escalator, a
// musical box, the tune from the house). One entry a level, by its number; audio.js (`a` here) plays it. Rooms
// that are somewhere, and not all round, are in roomtone.js.
import { Place, Valve, filter, glide } from './recording.js';
import { Announcer } from './pa.js';
import { WreckSound } from './wreck-sound.js';

// The mall's PA, somewhere far above: a slow, soft progression on an electric piano over a pad
// (F major, with the minor iv where it should resolve), now and then a few notes of a tune. MIDI
// notes: [bass, chord]. It is never quite in tune with itself.
const CHORDS = [
  [41, [53, 57, 60, 64]], [38, [53, 57, 60, 64]], [46, [53, 57, 58, 62]], [36, [53, 55, 58, 62]],
  [41, [53, 57, 60, 64]], [45, [52, 55, 60, 64]], [46, [53, 57, 58, 62]], [46, [53, 55, 58, 61]],
];
const MELODY = [65, 67, 69, 72, 74, 77];
const BEAT = 0.95;   // seconds; a chord lasts eight
const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);

// something that comes round again: `next` does it and says in how many seconds
function every(a, what, dt, next) { if ((a.timers[what] -= dt) <= 0) a.timers[what] = next(); }

// the house (the sports centre's way out): a warm, steady chord (homeTune plays over it)
function home(a, A, keep) {
  const ctx = a.ctx, hp = filter(ctx, 'lowpass', 1400); hp.connect(A.cue);
  [130.81, 196, 261.63, 329.63].forEach((f, i) => {
    const g = ctx.createGain(); g.gain.value = 0.07 / (1 + i * 0.35); g.connect(hp);
    keep(a.osc('sine', f, 1, g)); keep(a.osc('sine', f * 1.002 + 0.2, 0.7, g));
    keep(a.osc('sine', 0.05 + i * 0.031, 0.03 / (1 + i * 0.35), g.gain));
  });
}
// (nobody that far off could hear it: then it is not played. The same goes for the musical box)
const homeTune = (a, dt, s, A, now, loud) => loud > 0 && every(a, 'home', dt, () => tune(a, A.cue) + 1.5 + Math.random() * 3);
// a drop, somewhere
function drip(a) {
  const f = 1300 + Math.random() * 1500, p = Math.random() * 2 * Math.PI, v = 0.01 + Math.random() * 0.028;
  a.tone({ f, f2: f * 0.55, ft: 0.08, a: 0.002, d: 0.11, peak: v, way: p, dry: 0.3, send: 1.2 });
  if (Math.random() < 0.35) a.tone({ f: f * 1.2, f2: f * 0.7, ft: 0.07, a: 0.002, d: 0.09, peak: v * 0.6, way: p, dry: 0.3, send: 1.2, delay: 0.13 + Math.random() * 0.1 });
}
// A few bars of something cheerful. On level 0 it is heard through too many walls; in the last stadium
// it is given a destination (the exit cue) and plays clearly: this is where it came from. Whoever goes in there hears one more
// round of it on the other side, out of the door behind them (`behind`), and that is the last of it.
function tune(a, dest, behind) {
  const sc = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33];
  let i = 2 + Math.floor(Math.random() * 3), t = 0;
  const n = 14 + Math.floor(Math.random() * 12);
  const o = behind ? { way: a.facing + Math.PI, off: 0.8, dry: 0.7, send: 0.7, peak: 0.05, lp: 1100, wow: 9, vital: true } : dest ? { dest, peak: 0.13, lp: 2400, wow: 5 } : { way: a.tuneWay, off: 0.7, dry: 0.12, send: 1.5, peak: 0.011, lp: 650, wow: 14 };
  for (let k = 0; k < n; k++) {
    i = Math.max(0, Math.min(sc.length - 1, i + Math.floor(Math.random() * 5) - 2));
    const d = [0.45, 0.45, 0.9, 0.9, 1.35][Math.floor(Math.random() * 5)];
    a.tone({ ...o, type: 'triangle', f: sc[i], a: 0.06, d: d + 0.5, delay: t });
    if (k % 4 === 0) a.tone({ ...o, type: 'sine', f: sc[i] / 2, a: 0.08, d: 1.6, peak: o.peak * 0.8, lp: o.lp * 0.6, delay: t });
    t += d;
  }
  return t;
}
export const tuneBehind = (a) => { tune(a, null, true); };
// A few bars wound out of a musical box that wants winding: it slows, and stops in the middle, and goes on.
// Returns how long it lasts.
function musicBox(a, dest) {
  const sc = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66], n = 9 + Math.floor(Math.random() * 9);
  let t = .1, i = 2 + Math.floor(Math.random() * 3), gap = .26 + Math.random() * .05;
  for (let k = 0; k < n; k++) {
    i = Math.max(0, Math.min(sc.length - 1, i + Math.floor(Math.random() * 5) - 2));
    const f = sc[i] * .994;
    a.tone({ dest, f, a: .002, d: 1.5, peak: .11, delay: t });
    a.tone({ dest, f: f * 2.98, a: .001, d: .34, peak: .035, delay: t });
    a.tone({ dest, f: f * 5.42, a: .001, d: .1, peak: .016, delay: t });
    if (k % 4 === 0) a.tone({ dest, f: f / 2, a: .003, d: 1.8, peak: .06, delay: t });
    gap *= 1.03;
    t += gap * [1, 1, 1, 2][Math.floor(Math.random() * 4)];
  }
  return t;
}
// schedule the music a little ahead: a chord every eight beats
function muzak(a, M, now) {
  if (M.t < now - 1) M.t = now + 0.5;   // the page was asleep
  while (M.t < now + 0.8) {
    const [bass, chord] = CHORDS[M.n % CHORDS.length], t = M.t;
    M.n++; M.t += BEAT * 8;
    if (Math.random() < 0.06) continue;   // a bar where the tape drops out
    for (const m of chord) mnote(a, M, 'pad', midi(m), t, BEAT * 8, 0.035);
    chord.forEach((m, k) => mnote(a, M, 'ep', midi(m), t + k * 0.03, BEAT * 3.2, 0.05));
    chord.forEach((m, k) => mnote(a, M, 'ep', midi(m), t + BEAT * 3.5 + k * 0.02, BEAT * 2.6, 0.03));
    mnote(a, M, 'bass', midi(bass + 12), t, BEAT * 3, 0.09);
    mnote(a, M, 'bass', midi(bass + 12), t + BEAT * 4, BEAT * 3, 0.07);
    if (Math.random() < 0.45) {   // a few notes of a tune
      let i = Math.floor(Math.random() * MELODY.length), tt = t + BEAT * (1 + Math.floor(Math.random() * 3));
      for (let k = 2 + Math.floor(Math.random() * 4); k > 0 && tt < t + BEAT * 7.5; k--) {
        mnote(a, M, 'mel', midi(MELODY[i]), tt, BEAT * 2, 0.045);
        i = Math.max(0, Math.min(MELODY.length - 1, i + Math.floor(Math.random() * 5) - 2));
        tt += BEAT * [1, 1, 1.5, 2][Math.floor(Math.random() * 4)];
      }
    }
  }
}
// one note of it: 'ep' (a bell-ish FM piano), 'pad' (two detuned triangles, slow), 'bass', 'mel'
function mnote(a, M, kind, f, t, dur, v) {
  const ctx = a.ctx, g = ctx.createGain(), oscs = [];
  const osc = (type, fr) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = fr; M.wow.connect(o.detune); oscs.push(o); return o; };
  g.gain.setValueAtTime(0.0001, t);
  let end = t + dur;
  if (kind === 'pad') {
    const lp = filter(ctx, 'lowpass', 1100); lp.connect(g);
    osc('triangle', f).connect(lp); osc('triangle', f * 1.004).connect(lp);
    g.gain.exponentialRampToValueAtTime(v, t + 1.8); g.gain.setValueAtTime(v, t + dur - 0.4);
    end = t + dur + 1.6; g.gain.exponentialRampToValueAtTime(0.0001, end);
  } else if (kind === 'ep') {
    const c = osc('sine', f), mo = osc('sine', f), md = ctx.createGain();
    md.gain.setValueAtTime(f * 1.6, t); md.gain.exponentialRampToValueAtTime(f * 0.08, t + 0.9);
    mo.connect(md); md.connect(c.frequency); c.connect(g);
    g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(v * 0.35, t + 0.7);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
  } else if (kind === 'bass') {
    osc('sine', f).connect(g);
    g.gain.exponentialRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, end);
  } else {
    const o2 = ctx.createGain(); o2.gain.value = 0.25; o2.connect(g);
    osc('sine', f).connect(g); osc('triangle', f * 2).connect(o2);
    g.gain.exponentialRampToValueAtTime(v, t + 0.04); g.gain.exponentialRampToValueAtTime(v * 0.5, t + 0.5);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
  }
  g.connect(M.bus);
  for (const o of oscs) {
    o.start(t); o.stop(end + 0.05);
    o.onended = () => { try { M.wow.disconnect(o.detune); } catch (e) { /* already gone */ } g.disconnect(); };
  }
}

// echo      the reverb of its rooms: length (s), how it falls off, how bright
// room(h)   how much of it there is under a ceiling h metres up; deep(rooms): how much of the second, longer one (A.deep: what `reverb` gave)
// cue       the way out: from how far it is heard (m), how loud at the most, and how much of that goes to the reverb
// gap       seconds between two things far off: at least, and up to so much more
// bed       what is always there (A.cue feeds the way out, out and rs the room and its reverb; keep(source): until the level ends).
//           What is all round them is made of a.wide (another noise in either ear); one thing somewhere has a Place.
//           update() in audio.js looks after A.hum, water, pour and deep, if they are there
// frame     what goes on by itself (every frame; loud, near: of the way out's cue); event: one thing far off (far(): some way or other; r: 0..1, which)
export const SOUND = [
  { // 0 — offices
    echo: [1.1, 2.6, 0.35], cue: { far: 75, loud: 1.7, send: 0.5 }, gap: [9, 24],   // (the pit is loud, but only in its throbs)
    room: (h) => Math.min(0.75, 0.16 + 0.07 * Math.max(0, h - 2.6)), deep: (rooms) => 0.3 * (rooms?.shaft?.v || 0),
    bed(a, A, keep, out, rs) {
      const { ctx } = a;
      A.hum = ctx.createGain(); A.hum.gain.value = 0; A.hum.connect(out);
      const hs = ctx.createGain(); hs.gain.value = 0.35; A.hum.connect(hs); hs.connect(rs);
      const lp = filter(ctx, 'lowpass', 520); lp.connect(A.hum);
      keep(a.osc('sawtooth', 120, 0.035, lp)); keep(a.osc('sawtooth', 120.4, 0.02, lp));
      keep(a.osc('sine', 60, 0.07, A.hum)); keep(a.osc('sine', 180.2, 0.012, A.hum));
      const fizz = keep(a.loop(a.white, 'bandpass', 3400, 1.2, 0.5, ctx.createGain()));
      const am = ctx.createGain(); am.gain.value = 0.5; fizz.gain.disconnect(); fizz.gain.connect(am);
      keep(a.osc('sine', 120, 0.5, am.gain));
      const fg = ctx.createGain(); fg.gain.value = 0.02; am.connect(fg); fg.connect(A.hum);
      keep(a.loop(a.wide.brown, 'lowpass', 150, 0.4, 0.5, out));
      keep(a.loop(a.wide.white, 'bandpass', 2200, 0.3, 0.0035, out));
      // the stairs between the sections: a longer echo than any of the rooms has (update() lets it in)
      A.deep = a.reverb(2.9, 1.9, 0.5); A.deep.connect(A.out);
      // the pit: a very low chord and air moving somewhere below, coming up in slow throbs
      // (`frame` swells and lets go of A.pulse)
      A.pulse = ctx.createGain(); A.pulse.gain.value = 0.04; A.pulse.connect(A.cue);
      const cl = filter(ctx, 'lowpass', 120); cl.connect(A.pulse);
      keep(a.osc('sawtooth', 36.71, 0.5, cl)); keep(a.osc('sawtooth', 36.95, 0.4, cl)); keep(a.osc('sine', 55, 0.35, cl));
      keep(a.osc('sine', 77.8, 0.12, A.pulse));
      const howl = keep(a.loop(a.white, 'bandpass', 230, 7, 0.35, A.pulse));
      keep(a.osc('sine', 0.08, 70, howl.filter.frequency));
      keep(a.loop(a.brown, 'lowpass', 70, 0.5, 0.9, A.pulse));
    },
    frame(a, dt, s, A, now) {
      every(a, 'tune', dt, () => { tune(a); return 75 + Math.random() * 90; });
      every(a, 'throb', dt, () => {   // the pit throbs: a quick swell, a slower fall, nearly nothing, about every 1.2 s
        const g = A.pulse.gain;
        g.cancelScheduledValues(now);
        g.setTargetAtTime(1, now, 0.05);
        g.setTargetAtTime(0.04, now + 0.3, 0.2);
        return 1.15 + Math.random() * 0.15;
      });
    },
    event(a, far, r) {
      if (r < 0.3) {          // something heavy, far away
        a.tone({ f: 58 + Math.random() * 14, f2: 34, a: 0.01, d: 1.1, peak: 0.16, way: far(), dry: 0.3, send: 1.4 });
        a.burst({ brown: true, f: 240, a: 0.01, d: 0.5, peak: 0.25, way: far(), dry: 0.2, send: 1.2 });
      } else if (r < 0.55) {  // steps? knocks? evenly spaced, behind a wall
        const n = 3 + Math.floor(Math.random() * 4), p = far(), gap = 0.5 + Math.random() * 0.25;
        for (let i = 0; i < n; i++) {
          a.burst({ f: 260, a: 0.005, d: 0.09, peak: 0.035, way: p, dry: 0.15, send: 1.2, delay: i * gap });
          a.tone({ f: 84, f2: 60, a: 0.004, d: 0.07, peak: 0.03, way: p, dry: 0.15, send: 1.2, delay: i * gap });
        }
      } else if (r < 0.75) {  // a duct breathing out
        a.burst({ type: 'bandpass', f: 420, f2: 300, q: 2.2, a: 1.6, d: 3.5, peak: 0.03, way: far(), dry: 0.5, send: 1 });
      } else if (r < 0.9) {   // metal settling
        const f = 290 + Math.random() * 120;
        a.tone({ type: 'triangle', f, f2: f * 1.12, a: 0.25, d: 1.0, peak: 0.01, way: far(), dry: 0.2, send: 1.5, lp: 1200 });
      } else {                // ballast dropping out for a second
        a.tone({ type: 'sawtooth', f: 120, f2: 96, a: 0.05, d: 1.8, peak: 0.012, way: far(), dry: 0.4, send: 1, lp: 700 });
      }
    },
  },
  { // 1 — baths
    echo: [4.2, 1.8, 0.9], cue: { far: 60, loud: 0.55, send: 1.1 }, gap: [7, 16],
    room: (h) => Math.min(1.1, 0.55 + 0.07 * Math.max(0, h - 3)),
    bed(a, A, keep, out, rs) {
      const { ctx } = a;
      // the room tone, as if heard through more tile and more water: low, soft and far off
      const bed = filter(ctx, 'lowpass', 650, 0.3);
      const bg = ctx.createGain(); bg.gain.value = 0.55; bed.connect(bg); bg.connect(out);
      const bs = ctx.createGain(); bs.gain.value = 0.45; bed.connect(bs); bs.connect(rs);
      keep(a.loop(a.wide.brown, 'lowpass', 170, 0.4, 0.15, bed));
      keep(a.loop(a.wide.white, 'bandpass', 900, 0.4, 0.0012, bed));
      keep(a.osc('sine', 49, 0.015, bed)); keep(a.osc('sine', 98.3, 0.003, bed));
      // water moving against tile, round a corner or two
      A.water = ctx.createGain(); A.water.gain.value = 0;
      const wlp = filter(ctx, 'lowpass', 1500, 0.4);
      const wg = ctx.createGain(); wg.gain.value = 0.55; A.water.connect(wlp); wlp.connect(wg); wg.connect(out);
      const ws = ctx.createGain(); ws.gain.value = 0.5; wlp.connect(ws); ws.connect(rs);
      const mk = (f, q, base, r1, r2) => {
        const h = keep(a.loop(a.wide.white, 'bandpass', f, q, base, A.water));
        keep(a.osc('sine', r1, base * 0.7, h.gain.gain)); keep(a.osc('sine', r2, base * 0.5, h.gain.gain));
        keep(a.osc('sine', r1 * 0.37, f * 0.25, h.filter.frequency));
      };
      mk(620, 0.9, 0.5, 0.17, 0.41); mk(1900, 1.4, 0.2, 0.29, 0.73);
      // water falling into water, from where it is: a roar low down, and the hiss of it breaking up
      const P = (A.pour = { at: new Place(ctx) });   // (audio.js puts P.out on both, while there is any)
      P.out = ctx.createGain(); P.out.gain.value = 0; P.at.node.connect(out);
      P.send = ctx.createGain(); P.send.gain.value = .55; P.send.connect(rs);
      P.low = keep(a.loop(a.brown, 'bandpass', 260, .5, .9, P.out));
      P.mid = keep(a.loop(a.white, 'bandpass', 900, .5, .16, P.out));
      P.hiss = keep(a.loop(a.white, 'highpass', 3000, .4, .05, P.out));
      keep(a.osc('sine', .31, .03, P.mid.gain.gain)); keep(a.osc('sine', .77, .02, P.hiss.gain.gain));
      // the light at the bottom of the exit pool: a wide, bright, slowly breathing chord coming up out of the water
      const hs = filter(ctx, 'lowpass', 3200); hs.connect(A.cue);
      [146.83, 220, 293.66, 369.99, 440, 659.25, 880].forEach((f, i) => {
        const g = ctx.createGain(); g.gain.value = 0.09 / (1 + i * 0.25); g.connect(hs);
        keep(a.osc('sine', f, 1, g)); keep(a.osc('sine', f * 1.003 + 0.3, 0.8, g));
        keep(a.osc('sine', 0.07 + i * 0.043, 0.05 / (1 + i * 0.25), g.gain));
      });
      keep(a.loop(a.white, 'bandpass', 5200, 3, 0.012, A.cue));
    },
    frame(a, dt) { every(a, 'drip', dt, () => { drip(a); return 0.6 + Math.random() * 4.5; }); },
    event(a, far, r) {
      if (r < 0.35) {
        a.tone({ f: 380 + Math.random() * 120, f2: 170, a: 0.006, d: 0.3, peak: 0.05, way: far(), dry: 0.2, send: 1.6 });
        a.burst({ type: 'bandpass', f: 1700, q: 0.8, a: 0.01, d: 0.4, peak: 0.02, way: far(), dry: 0.1, send: 1.5 });
      } else if (r < 0.6) {   // pipe
        a.tone({ f: 74, f2: 55, a: 1.2, d: 3.2, peak: 0.05, way: far(), dry: 0.4, send: 1.2 });
      } else if (r < 0.8) {   // something metal, a long way through the halls
        const p = far();
        for (const [f, k] of [[523, 1], [1318, 0.5], [2093, 0.3], [3410, 0.15]]) a.tone({ f: f * (0.98 + Math.random() * 0.04), a: 0.002, d: 1.8, peak: 0.012 * k, way: p, dry: 0.1, send: 1.8 });
      } else {
        a.burst({ type: 'bandpass', f: 300, f2: 1800, q: 0.6, a: 0.03, d: 1.3, peak: 0.03, way: far(), dry: 0.1, send: 1.8 });
      }
    },
  },
  { // 2 — the mall
    echo: [3.2, 2.0, 0.7], cue: { far: 60, loud: 0.6, send: 0.9 }, gap: [10, 22],
    room: (h) => Math.min(1.0, 0.38 + 0.06 * Math.max(0, h - 3)), deep: (rooms) => 0.42 * (rooms?.atrium?.v || 0),
    bed(a, A, keep, out, rs) {
      const { ctx } = a;
      // air handling: a wide, soft hush that never changes
      const tone = ctx.createGain(); tone.gain.value = 1; tone.connect(out); tone.connect(rs);
      keep(a.loop(a.wide.brown, 'lowpass', 300, 0.4, 0.2, tone));
      keep(a.loop(a.wide.white, 'bandpass', 800, 0.3, 0.0045, tone));
      keep(a.loop(a.wide.white, 'highpass', 6000, 0.3, 0.0009, tone));
      // the lights: a thin mains hum
      A.hum = ctx.createGain(); A.hum.gain.value = 0; A.hum.connect(out);
      keep(a.osc('sine', 100, 0.02, A.hum)); keep(a.osc('sine', 200.3, 0.005, A.hum)); keep(a.osc('sine', 50, 0.028, A.hum));
      // the music: through a cheap ceiling speaker (no bass, a honk in the middle), muffled by
      // walls in the shops (`frame` sets both), and a long reverb of its own: it is far off
      const M = (A.music = { t: ctx.currentTime + 4, n: Math.floor(Math.random() * CHORDS.length) });
      M.bus = ctx.createGain(); M.bus.gain.value = 1;
      const spk = filter(ctx, 'highpass', 340, 0.8);
      const cone = filter(ctx, 'peaking', 1400, 1.1, 6);
      M.lp = filter(ctx, 'lowpass', 900, 0.6);
      M.out = ctx.createGain(); M.out.gain.value = 0;
      M.bus.connect(spk); spk.connect(cone); cone.connect(M.lp); M.lp.connect(M.out);
      const near = ctx.createGain(); near.gain.value = 0.25; M.out.connect(near); near.connect(out);
      const hall = a.reverb(5.5, 1.5, 0.45);
      const far = ctx.createGain(); far.gain.value = 1.1; M.out.connect(hall); hall.connect(far); far.connect(out);
      // (and an atrium has it for everything else: your steps come back from the galleries)
      A.deep = hall;
      // a tape played too often: the pitch wanders, slowly and not quite evenly
      M.wow = ctx.createGain(); M.wow.gain.value = 1;
      keep(a.osc('sine', 0.29, 7, M.wow)); keep(a.osc('sine', 0.067, 13, M.wow));
      // the one escalator still running: motor and belt (`frame` adds the steps passing the comb). The further down it they are, the
      // more of it comes back off the walls of the shaft, late and hollow
      const slap = ctx.createDelay(.3), again = ctx.createGain(), pipe = filter(ctx, 'bandpass', 330, 1.4);
      slap.delayTime.value = .093; again.gain.value = .6; A.hollow = ctx.createGain(); A.hollow.gain.value = 0; A.sent = A.cueSend.gain.value;
      A.cue.connect(slap); slap.connect(pipe); pipe.connect(again); again.connect(slap); again.connect(A.hollow); A.hollow.connect(A.cueAt.node);
      const lp = filter(ctx, 'lowpass', 190); lp.connect(A.cue);
      keep(a.osc('sawtooth', 49.6, 0.42, lp)); keep(a.osc('sawtooth', 99.5, 0.2, lp)); keep(a.osc('sine', 24.8, 0.3, A.cue));
      const belt = keep(a.loop(a.white, 'bandpass', 420, 4, 0.2, A.cue));
      keep(a.osc('sine', 2.33, 60, belt.filter.frequency));
      keep(a.loop(a.brown, 'lowpass', 90, 0.5, 0.6, A.cue));
    },
    frame(a, dt, s, A, now, loud, near) {
      glide(A.hollow.gain, 1.5 * (s.down || 0), now, .3);
      glide(A.cueSend.gain, A.sent * (1 + 2.5 * (s.down || 0)), now, .3);
      every(a, 'clack', dt, () => {   // steps of the running escalator going over the comb, as loud as its motor
        if (loud > 0.004) {
          a.burst({ type: 'bandpass', f: 1500, q: 3, a: 0.002, d: 0.05, peak: 0.22 * loud, way: s.exitWay, off: near, send: 0.9 });
          a.tone({ f: 94, f2: 68, a: 0.004, d: 0.09, peak: 0.3 * loud, way: s.exitWay, off: near, send: 0.6 });
        }
        return 0.43;
      });
      // the music: clear only out in the hallways; in a shop it comes through the wall; it stops for a chase
      const m = s.music || 0, calm = a.strain > 1 ? 0 : Math.max(0, 1 - a.fear * 1.6) * (s.pa ? 0.12 : 1);
      glide(A.music.out.gain, (0.035 + 0.2 * Math.pow(m, 1.3)) * calm, now, s.pa ? 0.15 : 0.9);
      glide(A.music.lp.frequency, 420 + 2700 * Math.pow(m, 1.5), now, 0.7);
      if (a.strain < 2) muzak(a, A.music, now);
    },
    event(a, far, r) {
      if (r < 0.31) {         // a shutter moving in its guides
        const n = 5 + Math.floor(Math.random() * 6), p = far();
        for (let i = 0; i < n; i++) a.burst({ type: 'bandpass', f: 1200 + Math.random() * 1500, q: 2, a: 0.002, d: 0.05, peak: 0.018, way: p, dry: 0.1, send: 1.5, delay: i * (0.05 + Math.random() * 0.05) });
      } else if (r < 0.59) {  // a fire door, floors away
        a.tone({ f: 62 + Math.random() * 14, f2: 36, a: 0.01, d: 1.0, peak: 0.13, way: far(), dry: 0.2, send: 1.5 });
        a.burst({ brown: true, f: 300, a: 0.01, d: 0.4, peak: 0.2, way: far(), dry: 0.15, send: 1.3 });
      } else if (r < 0.8) {   // one wheel of something
        const f = 880 + Math.random() * 300;
        a.tone({ type: 'triangle', f, f2: f * 1.2, a: 0.12, d: 0.5, peak: 0.005, way: far(), dry: 0.1, send: 1.6, lp: 2400 });
      } else {                // the air handling shifting down
        a.burst({ type: 'bandpass', f: 340, f2: 220, q: 1.8, a: 2.0, d: 4.0, peak: 0.03, way: far(), dry: 0.5, send: 1 });
      }
    },
  },
  { // 3 — the sports centre
    echo: [3.0, 2.2, 0.55], cue: { far: 60, loud: 0.75, send: 0.7 }, gap: [8, 18],
    room: (h) => Math.min(1.0, 0.3 + 0.065 * Math.max(0, h - 2.6)), frame: homeTune,
    bed(a, A, keep, out, rs) {
      const { ctx } = a;
      // a sports hall after hours: big fans somewhere in the roof that nobody turned off, their two
      // motors never quite in step, and the air they push coming down a long way off
      const hall = ctx.createGain(); hall.gain.value = 1; hall.connect(out); hall.connect(rs);
      keep(a.loop(a.wide.brown, 'lowpass', 210, 0.4, 0.24, hall));
      const draught = keep(a.loop(a.wide.white, 'bandpass', 620, 0.35, 0.0036, hall));
      keep(a.osc('sine', 0.061, 170, draught.filter.frequency));
      const fan = filter(ctx, 'lowpass', 160); fan.connect(hall);
      keep(a.osc('triangle', 43.6, 0.02, fan)); keep(a.osc('triangle', 43.93, 0.016, fan));
      // the high-bay lamps: a hard mains hum with an edge to it
      A.hum = ctx.createGain(); A.hum.gain.value = 0; A.hum.connect(out);
      const lp = filter(ctx, 'lowpass', 950); lp.connect(A.hum);
      keep(a.osc('sawtooth', 100, 0.014, lp)); keep(a.osc('sine', 200.4, 0.008, A.hum)); keep(a.osc('sine', 50, 0.02, A.hum));
      home(a, A, keep);
    },
    event(a, far, r) {
      if (r < 0.26) {         // a ball, let go of somewhere, bouncing itself out
        const p = far(), f = 88 + Math.random() * 50;
        let t = 0, gap = 0.62 + Math.random() * 0.25, v = 1;
        while (gap > 0.045) {
          a.tone({ f, f2: f * 0.7, a: 0.003, d: 0.11, peak: 0.075 * v, way: p, dry: 0.12, send: 1.5, delay: t });
          a.burst({ type: 'bandpass', f: 620, q: 1.6, a: 0.002, d: 0.05, peak: 0.022 * v, way: p, dry: 0.1, send: 1.4, delay: t });
          t += gap; gap *= 0.79; v *= 0.82;
        }
      } else if (r < 0.44) {  // a loaded bar put down, floors away, and its plates settling
        const p = far();
        a.tone({ f: 54 + Math.random() * 12, f2: 33, a: 0.006, d: 1.0, peak: 0.17, way: p, dry: 0.2, send: 1.4 });
        for (let i = 0; i < 4; i++) for (const [f, k] of [[611, 1], [1407, 0.5], [2290, 0.25]]) a.tone({ f: f * (0.98 + Math.random() * 0.04), a: 0.002, d: 0.5, peak: 0.011 * k * Math.pow(0.6, i), way: p, dry: 0.08, send: 1.7, delay: 0.02 + i * (0.09 + Math.random() * 0.03) });
      } else if (r < 0.62) {  // one shoe turning on a court: two or three squeaks, then nothing
        const p = far(), n = 1 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) {
          const f = 1500 + Math.random() * 700;
          a.tone({ type: 'triangle', f, f2: f * 1.25, a: 0.02, d: 0.09, peak: 0.008, way: p, dry: 0.08, send: 1.7, lp: 3200, delay: i * (0.28 + Math.random() * 0.3) });
        }
      } else if (r < 0.78) {  // a locker door
        const p = far();
        a.burst({ type: 'bandpass', f: 520, q: 1.4, a: 0.002, d: 0.16, peak: 0.07, way: p, dry: 0.12, send: 1.5 });
        a.tone({ type: 'triangle', f: 214, f2: 196, a: 0.003, d: 0.42, peak: 0.02, way: p, dry: 0.1, send: 1.6, lp: 1300 });
        a.burst({ type: 'bandpass', f: 1900, q: 3, a: 0.002, d: 0.04, peak: 0.018, way: p, dry: 0.08, send: 1.5, delay: 0.07 });
      } else if (r < 0.88) {  // a whistle, once
        const p = far(), f = 2350 + Math.random() * 200;
        a.tone({ f, a: 0.02, d: 0.34, peak: 0.0055, way: p, dry: 0.05, send: 1.8 });
        a.tone({ f: f * 1.021, a: 0.02, d: 0.34, peak: 0.0045, way: p, dry: 0.05, send: 1.8 });
      } else {                // the end of something: the scoreboard's horn, through a lot of doors
        const p = far();
        for (const f of [233, 294, 349.5]) a.tone({ type: 'sawtooth', f, a: 0.03, d: 1.9, peak: 0.011, way: p, dry: 0.1, send: 1.5, lp: 620 });
      }
    },
  },
  { // 4 — the estate
    echo: [2.4, 2.6, 0.45], cue: { far: 60, loud: 0.75, send: 0.7 }, gap: [9, 20],
    room: (h) => (h < 5 ? 0.34 : 0.2), frame: homeTune,   // (its rooms ring a little, the street hardly at all)
    bed(a, A, keep, out, rs) {
      const { ctx } = a;
      // night air, indoors
      keep(a.loop(a.wide.brown, 'lowpass', 110, 0.5, 0.3, out));
      const air = ctx.createGain(); air.gain.value = 1; air.connect(out); air.connect(rs);
      keep(a.loop(a.wide.white, 'bandpass', 500, 0.3, 0.0022, air));
      // crickets, or a recording of crickets: two voices that never quite line up
      const cricket = (f, rate, slow, where) => {
        const fast = ctx.createGain(); fast.gain.value = 0.5; keep(a.osc('square', rate, 0.5, fast.gain));
        const gate = ctx.createGain(); gate.gain.value = 0.5; keep(a.osc('square', slow, 0.5, gate.gain));
        const p = new Place(ctx); p.aim(where);
        keep(a.osc('sine', f, 0.0028, fast)); fast.connect(gate); gate.connect(p.node); p.node.connect(air);
      };
      cricket(4350, 15.5, 0.43, -0.7); cricket(4720, 13.2, 0.29, 0.6); cricket(3980, 17, 0.19, 0.1);
      // street lights: a ballast buzz that follows them
      A.hum = ctx.createGain(); A.hum.gain.value = 0; A.hum.connect(out);
      const bl = filter(ctx, 'lowpass', 800); bl.connect(A.hum);
      keep(a.osc('sawtooth', 100, 0.016, bl)); keep(a.osc('sine', 50, 0.03, A.hum));
      home(a, A, keep);
    },
    event(a, far, r) {
      if (r < 0.3) {          // a car, a few streets over, that never comes round the corner
        const p = far();
        a.burst({ brown: true, f: 170, f2: 330, a: 3.2, d: 5.0, peak: 0.09, way: p, dry: 0.5, send: 0.7 });
        a.burst({ type: 'bandpass', f: 800, f2: 1300, q: 0.5, a: 3.2, d: 4.5, peak: 0.005, way: p, dry: 0.5, send: 0.7 });
      } else if (r < 0.5) {   // a sprinkler
        const n = 8 + Math.floor(Math.random() * 8), p = far();
        for (let i = 0; i < n; i++) a.burst({ type: 'highpass', f: 3200, a: 0.002, d: 0.045, peak: 0.011, way: p, dry: 0.4, send: 0.5, delay: i * 0.17 });
      } else if (r < 0.68) {  // a gate
        const p = far();
        a.tone({ type: 'triangle', f: 190, f2: 120, a: 0.004, d: 0.5, peak: 0.02, way: p, dry: 0.3, send: 1.0, lp: 900 });
        a.burst({ type: 'bandpass', f: 700, q: 1.5, a: 0.003, d: 0.12, peak: 0.03, way: p, dry: 0.3, send: 1.0 });
      } else if (r < 0.88) {  // air moving through the hall
        a.burst({ type: 'bandpass', f: 300, f2: 520, q: 1.5, a: 2.5, d: 4.0, peak: 0.03, way: far(), dry: 0.6, send: 0.6 });
      } else {                // a door closing, indoors
        a.tone({ f: 92, f2: 50, a: 0.006, d: 0.35, peak: 0.07, way: far(), dry: 0.3, send: 0.9 });
        a.burst({ f: 320, a: 0.004, d: 0.1, peak: 0.04, way: far(), dry: 0.3, send: 0.9 });
      }
    },
  },
  { // 5 — the playground
    echo: [2.2, 2.3, 0.5], cue: { far: 60, loud: 1.0, send: 0.9 }, gap: [8, 20],
    room: (h) => Math.min(0.95, 0.2 + 0.075 * Math.max(0, h - 2)),
    bed(a, A, keep, out, rs) {
      const { ctx } = a;
      // the blowers that keep things inflated, in some other hall, and one of them with a bad bearing; the
      // air of a big soft room, which takes the edge off everything
      const hall = ctx.createGain(); hall.gain.value = 1; hall.connect(out); hall.connect(rs);
      keep(a.loop(a.wide.brown, 'lowpass', 240, 0.4, 0.2, hall));
      const blow = keep(a.loop(a.wide.white, 'bandpass', 410, 0.6, 0.0052, hall));
      keep(a.osc('sine', 0.083, 60, blow.filter.frequency));
      const motor = filter(ctx, 'lowpass', 330); motor.connect(hall);
      keep(a.osc('triangle', 73.4, 0.012, motor)); keep(a.osc('triangle', 74.1, 0.009, motor));
      const whine = keep(a.osc('sine', 587, 0.0009, hall)); keep(a.osc('sine', 0.21, 5, whine.src.frequency));
      A.hum = ctx.createGain(); A.hum.gain.value = 0; A.hum.connect(out);
      keep(a.osc('sine', 100, 0.017, A.hum)); keep(a.osc('sine', 200.3, 0.005, A.hum));
      // the way out: a musical box, going round somewhere down in a tube of plastic, and the breath of the tube
      const pipe = filter(ctx, 'peaking', 920, 2.2, 9);
      const mouth = filter(ctx, 'lowpass', 3400); pipe.connect(mouth); mouth.connect(A.cue);
      const slap = ctx.createDelay(.2), again = ctx.createGain(); slap.delayTime.value = .064; again.gain.value = .46; mouth.connect(slap); slap.connect(again); again.connect(slap); again.connect(A.cue);
      A.box = ctx.createGain(); A.box.gain.value = 1; A.box.connect(pipe);
      const draught = keep(a.loop(a.white, 'bandpass', 178, 9, 0.5, A.cue));
      keep(a.osc('sine', 0.11, 22, draught.filter.frequency));
      keep(a.osc('sine', 89, 0.05, A.cue)); keep(a.osc('sine', 133.7, 0.022, A.cue));
      a.timers.box = 0;
    },
    frame(a, dt, s, A, now, loud) { if (loud > 0) every(a, 'box', dt, () => musicBox(a, A.box) + .5); },
    event(a, far, r) {
      const p = far();
      if (r < 0.24) {         // balls, a great many, let go of all at once somewhere
        for (let i = 0; i < 46; i++) { const t = 2.6 * Math.random() ** 1.6, f = 520 + Math.random() * 500; a.tone({ type: 'triangle', f, f2: f * .8, a: .002, d: .05, peak: .006 * (1 - t / 3.4), way: p, dry: .1, send: 1.4, lp: 1900, delay: t }); }
        a.burst({ type: 'bandpass', f: 900, f2: 600, q: .7, a: .2, d: 2.2, peak: .012, way: p, dry: .1, send: 1.4 });
      } else if (r < 0.42) {  // somebody coming down a slide, and nobody getting up at the end of it
        a.burst({ brown: true, type: 'bandpass', f: 180, f2: 320, q: 1.4, a: 1.5, d: .5, peak: .12, way: p, dry: .12, send: 1.4 });
        for (let i = 0; i < 5; i++) a.tone({ f: 120, f2: 90, a: .003, d: .1, peak: .035, way: p, dry: .1, send: 1.4, delay: .3 + i * .28 - i * i * .02 });
        a.tone({ f: 66, f2: 40, a: .006, d: .6, peak: .11, way: p, dry: .15, send: 1.3, delay: 1.75 });
      } else if (r < 0.58) {  // a balloon going
        a.burst({ f: 2600, a: .001, d: .05, peak: .1, way: p, dry: .1, send: 1.8 });
        a.tone({ f: 190, f2: 70, a: .001, d: .09, peak: .08, way: p, dry: .1, send: 1.6 });
      } else if (r < 0.76) {  // a ride that takes a coin, running down: half a bar, flat
        [392, 493.9, 587.3, 493.9, 392, 440].slice(0, 3 + Math.floor(Math.random() * 4)).forEach((f, i) => a.tone({ type: 'square', f: f * (1 - .012 * i * i), a: .02, d: .3, peak: .0035, way: p, dry: .08, send: 1.7, lp: 1100, delay: i * (.24 + .03 * i), wow: 20 }));
      } else if (r < 0.9) {   // something soft falling over
        a.burst({ brown: true, f: 170, f2: 80, a: .02, d: .5, peak: .24, way: p, dry: .2, send: 1.1 });
        a.burst({ type: 'bandpass', f: 520, q: .7, a: .04, d: .4, peak: .012, way: p, dry: .1, send: 1.2, delay: .05 });
      } else {                // a spring, rocking, not for long
        for (let i = 0; i < 7; i++) { const f = i & 1 ? 610 : 545; a.tone({ type: 'triangle', f, f2: f * 1.1, a: .06, d: .16, peak: .006 * (1 - i / 9), way: p, dry: .08, send: 1.6, lp: 1800, delay: i * .47 }); }
      }
    },
  },
  { // 6 — the terminal
    echo: [2.9, 1.9, 0.6], cue: { far: 70, loud: 1.1, send: 0.7 }, gap: [9, 24],
    room: (h) => Math.min(1.05, 0.16 + 0.12 * Math.max(0, h - 2.4)),
    bed(a, A, keep, out, rs) {
      const { ctx } = a;
      // the air of a building that is never switched off, a long way of it in both directions, and somewhere under the floor
      // everything that runs
      const hall = ctx.createGain(); hall.gain.value = 1; hall.connect(out); hall.connect(rs);
      keep(a.loop(a.wide.brown, 'lowpass', 160, 0.5, 0.26, hall));
      const vent = keep(a.loop(a.wide.white, 'bandpass', 520, 0.5, 0.0046, hall)); keep(a.osc('sine', 0.047, 140, vent.filter.frequency));
      keep(a.osc('sine', 48.8, 0.02, hall)); keep(a.osc('triangle', 97.9, 0.004, hall));
      // and the metro: none of that, but the draught that is always in it, up one tunnel and down the next, and whatever hums behind the doors
      const deep = ctx.createGain(); deep.gain.value = 0; A.hall = hall; A.metro = new Valve(deep, out, rs);
      keep(a.loop(a.brown, 'lowpass', 95, 0.7, 0.42, deep));
      const moan = keep(a.loop(a.white, 'bandpass', 215, 4, 0.03, deep)); keep(a.osc('sine', 0.061, 60, moan.filter.frequency)); keep(a.osc('sine', 0.023, 0.014, moan.gain.gain));
      keep(a.osc('triangle', 100, 0.0035, deep)); keep(a.osc('sine', 58.4, 0.012, deep));
      A.hum = ctx.createGain(); A.hum.gain.value = 0; A.hum.connect(out);
      const lp = filter(ctx, 'lowpass', 900); lp.connect(A.hum);
      keep(a.osc('sawtooth', 100, 0.011, lp)); keep(a.osc('sine', 100.2, 0.02, A.hum)); keep(a.osc('sine', 300.4, 0.004, A.hum));
      // the way out: air, a great deal of it, coming down a long steel box from something with its engines on, and in it three
      // notes that never move
      const box = filter(ctx, 'peaking', 310, 1.6, 8); box.connect(A.cue);
      A.rush = ctx.createGain(); A.rush.gain.value = 0.3; A.rush.connect(box);
      const air = keep(a.loop(a.white, 'bandpass', 760, 0.45, 0.42, A.rush)); keep(a.osc('sine', 0.09, 120, air.filter.frequency));
      keep(a.loop(a.brown, 'lowpass', 240, 0.5, 0.9, A.rush));
      const whine = keep(a.osc('sine', 1870, 0.016, A.rush)); keep(a.osc('sine', 0.13, 14, whine.src.frequency)); keep(a.osc('sine', 1122, 0.012, A.rush));
      for (const [f, g] of [[146.83, 0.12], [220, 0.09], [329.63, 0.055]]) { keep(a.osc('sine', f, g, A.cue)); keep(a.osc('sine', f * 1.0025, g * 0.7, A.cue)); }
      // the aircraft itself, once they are on the way into it: its air, its engines, and what comes up through the floor (`frame`)
      const jet = (A.jet = { out: ctx.createGain() }); jet.out.gain.value = 0; jet.on = new Valve(jet.out, out);
      jet.low = keep(a.loop(a.brown, 'lowpass', 120, 0.6, 0.9, jet.out)); jet.roar = keep(a.loop(a.white, 'bandpass', 420, 0.5, 0, jet.out)); jet.fan = keep(a.osc('sawtooth', 96, 0, jet.out)); jet.whine = keep(a.osc('sine', 900, 0, jet.out));
      A.wreck = new WreckSound(a, out, keep);   // (and then as it comes apart)
      A.pa = new Announcer(a); a.timers.creak = 3;
    },
    // (from far off it is the notes; close to there is hardly anything but the air)
    frame(a, dt, s, A, now, loud) {
      const b = s.board || { in: 0, power: 0, roll: 0 }, J = A.jet, to = (p, v, tc = 0.3) => glide(p, v, now, tc);
      A.down = s.below || 0; to(A.hall.gain, 1 - 0.75 * A.down, 0.8); A.metro.set(A.down, now, 0.8);
      const left = (1 - (b.gone || 0)) ** 2 * (1 - 0.7 * (b.thin || 0));   // (of the engines and the way in, when it is all gone into the white)
      A.wreck.update(s.exitDist < 60, s.board);
      if (b.on) { A.cueOn.set(loud * left, now, 0.2); to(A.bed.gain, (1 - (b.gone || 0)) * (1 - 0.6 * b.air)); }
      to(A.rush.gain, left * (b.on ? 0.3 : 1) * (0.12 + 1.5 * Math.max(0, 1 - s.exitDist / 26) ** 2)); A.pa.update(dt, { quiet: !!s.chase || b.in > 0.5 || !!s.held, open: s.roomH > 9 && !(s.below > 0.05), below: s.below || 0, gate: s.exitDist });
      J.on.set(0.5 * b.in * left, now, 0.3);
      if (b.in > 0) { to(J.low.filter.frequency, 110 + 260 * b.power + 160 * b.roll); to(J.low.gain.gain, 0.45 + 0.75 * b.power + 0.7 * b.roll);
      to(J.roar.gain.gain, 0.02 + 0.26 * b.power ** 2); to(J.roar.filter.frequency, 380 + 900 * b.power);
      to(J.fan.src.frequency, 88 + 150 * b.power, 0.5); to(J.fan.gain.gain, 0.012 + 0.035 * b.power); to(J.whine.src.frequency, 820 + 2600 * b.power, 0.5); to(J.whine.gain.gain, 0.004 + 0.012 * b.power); }
      if (b.in > 0.05 && !b.on) every(a, 'creak', dt, () => { a.creak(0.5 + 0.5 * Math.random()); return 1.6 + 4 * Math.random(); });
    },
    event(a, far, r) {
      const p = far();
      if (a.amb.down > 0.5) { metro(a, p, r); return; }
      if (r < 0.2) {          // the chime, and nobody after it, from the far end of another pier
        [659.25, 523.25, 392].forEach((f, i) => { a.tone({ f, a: 0.01, d: 1.9, peak: 0.011, way: p, dry: 0.06, send: 1.8, lp: 1500, delay: i * 0.62 }); });
      } else if (r < 0.44) {  // wheels on stone, a long way off, a joint every metre; they do not come nearer
        const n = 6 + Math.floor(Math.random() * 9), gap = 0.42 + Math.random() * 0.14;
        for (let i = 0; i < n; i++) for (const [d, g] of [[0, 1], [0.05, 0.6]]) a.burst({ type: 'bandpass', f: 640 + 90 * (i & 1), q: 2.2, a: 0.002, d: 0.035, peak: 0.028 * g * Math.sin(Math.PI * (i + 0.5) / n), way: p, dry: 0.08, send: 1.7, delay: i * gap + d });
        a.burst({ brown: true, type: 'bandpass', f: 420, q: 0.8, a: n * gap * 0.4, d: n * gap * 0.6, peak: 0.05, way: p, dry: 0.08, send: 1.4 });
      } else if (r < 0.62) {  // something let go of at the top of a chute, and what it lands on
        a.burst({ brown: true, type: 'bandpass', f: 300, f2: 520, q: 0.9, a: 0.4, d: 0.7, peak: 0.16, way: p, dry: 0.12, send: 1.4 });
        a.tone({ f: 74, f2: 41, a: 0.004, d: 0.7, peak: 0.15, way: p, dry: 0.15, send: 1.4, delay: 1.05 });
        a.burst({ type: 'bandpass', f: 380, q: 1.2, a: 0.003, d: 0.16, peak: 0.05, way: p, dry: 0.1, send: 1.5, delay: 1.06 });
      } else if (r < 0.78) {  // a belt somewhere starting, running a little, and stopping: the buzzer first
        for (const t of [0, 0.5, 1]) a.tone({ type: 'square', f: 392, a: 0.01, d: 0.26, peak: 0.004, way: p, dry: 0.06, send: 1.6, lp: 1200, delay: t });
        a.burst({ brown: true, f: 260, a: 0.8, d: 5, peak: 0.13, way: p, dry: 0.12, send: 1.2, delay: 1.7 });
        a.tone({ type: 'triangle', f: 46, f2: 98, ft: 0.9, a: 0.5, d: 4.6, peak: 0.02, way: p, dry: 0.1, send: 1.3, delay: 1.7 });
      } else if (r < 0.9) {   // a barrier, or a steel door, that shuts by itself
        a.tone({ f: 96, f2: 58, a: 0.004, d: 0.5, peak: 0.1, way: p, dry: 0.12, send: 1.5 });
        a.burst({ type: 'bandpass', f: 720, q: 1.3, a: 0.002, d: 0.1, peak: 0.05, way: p, dry: 0.1, send: 1.6 });
        a.burst({ type: 'bandpass', f: 1500, q: 3, a: 0.001, d: 0.03, peak: 0.02, way: p, dry: 0.08, send: 1.6, delay: 0.09 });
      } else {                // engines, somewhere over the roof, going up and thinking better of it
        a.burst({ brown: true, type: 'bandpass', f: 130, f2: 310, q: 0.6, a: 4.5, d: 6, peak: 0.16, way: p, dry: 0.4, send: 0.8 });
        a.tone({ f: 610, f2: 880, ft: 4, a: 4, d: 5, peak: 0.0022, way: p, dry: 0.3, send: 1 });
      }
    },
  },
];

// What is heard now and then in the metro under the airport, a tunnel or two away
function metro(a, p, r) {
  if (r < 0.34) {         // water, a drop at a time, into what there is of it already
    for (let i = 0, n = 2 + Math.floor(Math.random() * 4), t = 0; i < n; i++, t += 0.9 + Math.random() * 1.5) { const f = 900 + Math.random() * 700; a.tone({ f, f2: f * 1.5, a: 0.001, d: 0.05, peak: 0.02, way: p, dry: 0.12, send: 2, delay: t }); }
  } else if (r < 0.58) {  // the rails, cooling, or something a long way along them
    for (let i = 0, n = 3 + Math.floor(Math.random() * 5), t = 0; i < n; i++, t += 0.08 + Math.random() ** 3 * 1.4) for (const k of [1, 2.76]) a.tone({ f: 1350 * k * (0.97 + 0.06 * Math.random()), a: 0.001, d: 0.22 / k, peak: 0.0055 / k, way: p, dry: 0.08, send: 1.9, delay: t });
  } else if (r < 0.78) {  // a door that the draught shuts, and opens again a little
    a.tone({ f: 82, f2: 51, a: 0.004, d: 0.55, peak: 0.13, way: p, dry: 0.12, send: 1.7 }); a.burst({ type: 'bandpass', f: 610, q: 1.2, a: 0.002, d: 0.12, peak: 0.045, way: p, dry: 0.1, send: 1.8 });
    a.tone({ type: 'triangle', f: 310, f2: 270, a: 0.2, d: 0.9, peak: 0.0035, way: p, dry: 0.06, send: 1.6, lp: 900, delay: 1.3, wow: 30 });
  } else if (r < 0.9) {   // the air pushed ahead of something, and nothing after it
    a.burst({ brown: true, type: 'bandpass', f: 120, f2: 260, q: 0.8, a: 3.5, d: 4.5, peak: 0.2, way: p, dry: 0.3, send: 0.9 });
  } else {                // a relay behind a panel, and a fan that runs up to speed for nobody
    a.burst({ type: 'bandpass', f: 1900, q: 2, a: 0.001, d: 0.025, peak: 0.04, way: p, dry: 0.1, send: 1.6 }); a.tone({ type: 'sawtooth', f: 40, f2: 96, ft: 2.5, a: 1.2, d: 5, peak: 0.007, way: p, dry: 0.08, send: 1.1, lp: 420, delay: 0.2 });
  }
}
