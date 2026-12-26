// Everything you hear is synthesised: footsteps per surface, swimming, climbing, your own breath, panting right at the mic
// while something is after you, and round it all the level (ambience.js: what each of them sounds like), which this keeps going
// and aims. The thing that hunts you has its own voice (voice.js).
// The dive and bubbles reach you directly through the body bus, bypassing the muffling.
// All of it is heard as the tape kept it: the camcorder's auto level, then the tape and the deck
// (recording.js). What has a place of its own, a room or something happening in one, is in roomtone.js.
//
// A place is a bearing (`way`: rad, as a yaw is, so it stays where it is when they turn) and how much that matters (`off`: 0 for what is all round them, or
// right at the ear; 1 a few metres off). What belongs to the body has only a side (`pan`: -1 left .. 1 right).
//
// The clock of all this is the context's own `currentTime`, and it is the footage's (clock.js): paused, the context is put to sleep, and every note, tail and
// wait in it goes on from there. The deck's button is heard all the same: deck.js.

import { footfall, stepSeconds, SHOE_RATE } from './footsteps.js';
import { Tape, Place, CENTRE, Valve, alcStep, filter, glide, loosen } from './recording.js';
import { Deck } from './deck.js';
import { Rush } from './rush.js';
import { wall, soon } from './clock.js';
import { RoomTone } from './roomtone.js';
import { Soaked } from './soaked.js';
import { SOUND, tuneBehind } from './ambience.js';
import { PHONE } from './cores.js';

// The tape keeps nothing over 6 kHz, so nothing is worked out for more than twice that and a bit: half the samples of a sound card
const RATE = 24000;
// How long a phone may be late with the sound before it is heard (s), to begin with: more, and a step is heard after the foot is down. If that
// was not enough it gets twice as much from the next level on, up to the second
const SLACK = [.045, .16];
const SOFT = new Set(['carpet', 'soaked', 'mat', 'grass', 'sand']);   // what a knee goes into
const LIFT = .004;          // s: how fast the sound is taken away at a pause, and given back (no click, and no more than that)
const TURN = .025;          // s: how fast a sound that goes on follows the head round
const STRAIN = 3;           // how much can be shed (`strain`)
const FULL = [110, 60, 34, 20];   // how many sounds that end by themselves there may be at once, by how strained it is

export class GameAudio {
  constructor() {
    this.ctx = null; this.level = -1; this.pending = null;
    this.amb = null; this.t = 0;
    this.nextEvent = 8; this.timers = { drip: 2, tune: 45, clack: 0, home: 1, box: 0, throb: 0 };   // (seconds until each comes round: ambience.js)
    this.tuneWay = Math.random() * 2 * Math.PI;   // the far-off tune is always somewhere off that way
    this.facing = 0;        // which way they look (`turn`)
    this.spots = new Set();   // the sounds that end by themselves and have a place: { place, way, off }
    this.spent = [];        // what is to be done once the sound has got that far: [time, f]
    this.deck = new Deck();
    this.flickWas = 1; this.ended = false; this.dead = false;
    this.panT = 0; this.fear = 0; this.hiss = null;
    this.alc = { g: 1, hold: 0 }; this.paused = false;
    this.soaked = new Soaked(this);   // the water in their clothes
    this.rooms = new RoomTone(this); this.hushed = 0;   // (what is somewhere, and not all round)
    this.flying = 0;        // how many sounds there are that end by themselves
    this.strain = 0;        // 0..STRAIN: how much is left out because the machine cannot keep up (`shed`)
    this.clock = { at: 0, was: -1, stuck: 0, tries: 0, bad: 0, base: null, low: 1e9, end: 0, seen: 0, last: -1e9, calm: 0 };   // (`watch`)
    this.gaps = { n: 0, ms: 0 };   // what has been heard of that
    this.asked = -1e9; this.slack = SLACK[0]; this.forgiven = 0;
    if (globalThis.document?.addEventListener) {
      // Anything can take the sound away: a call, another tab, the screen going dark, a browser that waits to be touched. It comes back with
      // the first sign of somebody
      for (const e of ['pointerdown', 'pointerup', 'touchend', 'keydown']) window.addEventListener(e, () => this.wake(true), { capture: true, passive: true });
      for (const e of ['pageshow', 'focus']) window.addEventListener(e, () => this.wake());
      document.addEventListener('visibilitychange', () => { if (document.hidden) { this.deck.sleep(); if (this.ctx && !this.ended) this.ctx.suspend?.().catch(() => {}); } else this.wake(); });
    }
  }
  // Is it running, or about to? (Asleep, the time stands still, and whatever was begun would all be heard at once on waking.
  // One with no latency is an offline one: tests)
  get awake() { const { ctx } = this; return !!ctx && !this.paused && (ctx.state === 'running' || this.offline || (ctx.state === 'suspended' && wall() - this.asked < 1.2)); }
  // (by hand: somebody touched something, and then a browser lets it)
  wake(byHand = false) {
    const { ctx } = this;
    if (!ctx || !this.wanted || this.paused || ctx.state === 'running' || this.offline || globalThis.document?.hidden) return;
    if (ctx.state === 'closed') { this.rebuild(); return; }
    if (byHand && wall() - this.asked > 1.2) this.asked = wall();
    ctx.resume().catch(() => {});
  }
  // The tape is played: from here on it is meant to be heard
  start() { this.wanted = true; this.build(); this.deck.wake(); this.wake(true); }
  // All of it, ready before anybody has touched anything (main.js, once there is a level): making it takes a moment, and the first tap
  // should not have to wait for that
  build() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const make = (latencyHint) => { for (const o of [{ sampleRate: RATE, latencyHint }, undefined]) { try { return new AC(o); } catch (e) { /* not at that rate, then */ } } return null; };
    this.deck.build(() => make('interactive'));
    const ctx = make(PHONE ? this.slack : 'balanced');
    if (!ctx) return;
    this.ctx = ctx; this.flying = 0; this.offline = !!globalThis.OfflineAudioContext && ctx instanceof OfflineAudioContext;
    ctx.addEventListener?.('statechange', () => { this.clock.base = null; if (this.ctx === ctx && ctx.state !== 'running') this.wake(); });
    const both = () => { const g = ctx.createGain(); g.channelCount = 2; g.channelCountMode = 'explicit'; return g; };   // (two channels, always: Tape)
    this.master = both(); this.master.gain.value = 0;
    this.muffle = filter(ctx, 'lowpass', 20000);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.01; comp.release.value = 0.3;
    // The little electrets in the case. Retain enough bass for the
    // distant exit cues and their direction even on a narrow recording.
    const low = filter(ctx, 'highpass', 36, -3);
    const presence = filter(ctx, 'peaking', 2750, .8, 2.4);
    const top = filter(ctx, 'lowpass', 9700, -3);
    const preamp = ctx.createWaveShaper();
    preamp.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i - 512) / 400) / 1.28);
    // the camcorder's auto level rides this gain from what the mic hears (record())
    this.mic = ctx.createGain();
    this.master.connect(low).connect(presence).connect(top).connect(this.mic).connect(preamp).connect(this.muffle);
    this.ear = ctx.createAnalyser(); this.ear.fftSize = ctx.sampleRate > 30000 ? 2048 : 1024; this.earBuf = new Float32Array(this.ear.fftSize);
    top.connect(this.ear);
    this.makeNoise();
    // and everything goes onto the tape, and comes back off it
    this.tape = new Tape(ctx, this.wide.white);
    this.muffle.connect(comp); comp.connect(this.tape.input);
    // the heads on it, or lifted off (`suspend`)
    this.heads = both(); this.heads.gain.value = this.paused ? 0 : 1;
    this.tape.output.connect(this.heads); this.heads.connect(ctx.destination);
    // your own body (under water): close, dull, and not behind the water the way the rest is
    this.body = ctx.createGain();
    const blp = filter(ctx, 'lowpass', 1400, 0.5);
    this.bodyOut = ctx.createGain(); this.bodyOut.gain.value = 0.9;
    this.body.connect(blp); blp.connect(this.bodyOut); this.bodyOut.connect(comp);
    this.dry = both(); this.dry.connect(this.master);
    // (what goes into the echo has no side, and what comes out of it is all round)
    this.send = ctx.createGain(); this.send.channelCount = 1; this.send.channelCountMode = 'explicit';
    this.conv = ctx.createGain(); this.echo = true;   // (the room: setLevel)
    this.wet = ctx.createGain(); this.wet.gain.value = 0.3;
    this.send.connect(this.conv); this.conv.connect(this.wet); this.wet.connect(this.master);
    // the operator's breath goes in here: dull (it reaches the mic round the side of the case, from
    // a mouth not quite in front of it), with the boom of a mic held that close
    this.lungs = ctx.createGain();
    const lhp = filter(ctx, 'highpass', 80, 0.5);
    const dull = filter(ctx, 'lowpass', 1300, 0.5);
    const boom = filter(ctx, 'lowshelf', 250, 1, 4);
    this.lungs.connect(lhp).connect(dull).connect(boom).connect(this.master);
    // always-there layers
    // Close, dry sounds. They go through the recording chain, never
    // through the room reverb. The transport runs even at a standstill.
    this.loop(this.white, 'bandpass', 4800, .56, .0031, this.master);
    const drum = this.loop(this.brown, 'bandpass', 720, 9, .017, this.master);
    this.osc('sine', .63, 8, drum.filter.frequency);
    this.rub = this.loop(this.brown, 'bandpass', 115, .95, 0, this.master);
    this.sleeve = this.loop(this.white, 'bandpass', 1200, .65, 0, this.master);
    this.breathing = this.loop(this.white, 'bandpass', 800, 1, 0, this.master);
    this.gripT = 0;
    // (and these are only there while there is something of them to hear)
    this.rush = new Rush(this);
    this.rumble = this.sometimes(this.brown, 'lowpass', 320, 0.5);
    this.scrape = this.sometimes(this.white, 'bandpass', 400, 0.8);
    this.barrel = this.sometimes(this.brown, 'bandpass', 150, 2.2);
    this.rattle = this.sometimes(this.white, 'bandpass', 1150, 1.6);
    this.master.gain.setTargetAtTime(0.9, ctx.currentTime, 0.2);
    if (this.pending !== null) this.setLevel(this.pending);
    if ((!this.wanted || this.paused) && !this.offline) ctx.suspend().catch(() => {});   // (not before the tape plays, whatever the browser would allow)
  }
  // White, brown and pink. They are what they are at 48 kHz, whatever this runs at: made at that rate and halved, so that there is as much of them
  // in every band as there always was
  makeNoise() {
    const { ctx } = this, sr = ctx.sampleRate, k = Math.max(1, Math.round(48000 / sr)), made = (seconds, next) => {
      const buf = ctx.createBuffer(1, sr * seconds, sr), d = buf.getChannelData(0);
      let peak = 1e-6;
      for (let i = 0; i < d.length; i++) { let v = 0; for (let j = 0; j < k; j++) v += next(); d[i] = v / k; peak = Math.max(peak, Math.abs(d[i])); }
      return { buf, d, peak };
    };
    this.white = made(4, () => Math.random() * 2 - 1).buf;
    let acc = 0;
    this.brown = made(5, () => { acc = (acc + 0.02 * (Math.random() * 2 - 1)) / 1.02; return acc * 3.5; }).buf;
    // pink (equal energy per octave): breath has body, where white noise is only hiss
    let p0 = 0, p1 = 0, p2 = 0;
    const pink = made(3, () => {
      const r = Math.random() * 2 - 1;
      p0 = 0.99765 * p0 + r * 0.099046; p1 = 0.963 * p1 + r * 0.2965164; p2 = 0.57 * p2 + r * 1.0526913;
      return p0 + p1 + p2 + r * 0.1848;
    });
    for (let i = 0; i < pink.d.length; i++) pink.d[i] /= pink.peak;
    this.pink = pink.buf;
    // the same for either ear (the other half of it goes round at the same time): air is all round, and not in the middle of the head
    const pair = ({ length: n, sampleRate }, L) => { const b = ctx.createBuffer(2, n, sampleRate), R = b.getChannelData(1); b.getChannelData(0).set(L); R.set(L.subarray(n >> 1)); R.set(L.subarray(0, n >> 1), n - (n >> 1)); return b; };
    this.wide = { white: pair(this.white, this.white.getChannelData(0)), brown: pair(this.brown, this.brown.getChannelData(0)) };
  }
  // Two channels that have nothing to do with one another: a room answers from everywhere. Each is as loud as one there would be
  // at 48 kHz, which a ConvolverNode asked to `normalize` one at half that would not make it
  reverb(len, pow, bright) {
    const { ctx } = this, sr = ctx.sampleRate, half = Math.max(1, Math.round(48000 / sr)), n = Math.floor(len * sr);
    const buf = ctx.createBuffer(2, n, sr);
    const conv = ctx.createConvolver(); conv.normalize = false;
    for (const d of [buf.getChannelData(0), buf.getChannelData(1)]) {
      let lp = 0, sum = 0, fade = 1, step = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        if ((i & 63) === 0) { fade = Math.pow(1 - t, pow); step = (Math.pow(Math.max(0, 1 - (i + 64) / n), pow) - fade) / 64; }
        const k = bright * (1 - t * 0.85) + 0.03;        // tail gets darker
        let v = 0;
        for (let j = 0; j < half; j++) { lp += ((Math.random() * 2 - 1) - lp) * k; const o = lp * fade * Math.min(1, (i * half + j) / 300); sum += o * o; v += o; }
        d[i] = v / half; fade += step;
      }
      const scale = Math.pow(10, -58 / 20) * 44100 / sr / Math.sqrt(sum / (n * half));   // (as `normalize` has it: Web Audio, ConvolverNode)
      for (let i = 0; i < n; i++) d[i] *= scale;
    }
    conv.buffer = buf;
    return conv;
  }
  // looping noise through a filter into a gain; returns handles
  loop(buf, type, f, q, gain, dest) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    src.loopStart = 0; src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const fl = filter(ctx, type, f, q);
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(fl); fl.connect(g); g.connect(dest);
    src.start(ctx.currentTime, Math.random() * 2);
    return { src, filter: fl, gain: g };
  }
  // ... that is silent most of the time (`set` its valve)
  sometimes(buf, type, f, q, dest = this.master) {
    const h = this.loop(buf, type, f, q, 0, dest);
    h.gain.disconnect(); h.valve = new Valve(h.gain, dest);
    return h;
  }
  // a buffer that goes round for ever (roomtone.js `wheel`)
  wheelLoop(data, rate, gain, dest) {
    const ctx = this.ctx, src = ctx.createBufferSource(); src.buffer = ctx.createBuffer(1, data.length, rate); src.buffer.getChannelData(0).set(data); src.loop = true;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(g); g.connect(dest); src.start(ctx.currentTime, Math.random() * data.length / rate);
    return { src, gain: g };
  }
  osc(type, f, gain, dest) {
    const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f;
    const g = this.ctx.createGain(); g.gain.value = gain;
    o.connect(g); g.connect(dest); o.start();
    return { src: o, gain: g };
  }
  // through the lit house: its tune once more, out of the door they have just come through
  behind() { if (this.awake) tuneBehind(this); }
  setLevel(level) {
    this.soaked.dry();
    this.pending = level;
    if (!this.ctx) return;
    if (PHONE && this.gaps.n - this.forgiven > 3 && this.slack < SLACK[1]) { this.slack *= 2; this.forgiven = this.gaps.n; this.clock.rebuilt = undefined; this.rebuild(); return; }
    this.quietHands();
    const ctx = this.ctx, now = ctx.currentTime;
    if (this.amb) {
      const old = this.amb;
      old.out.gain.setTargetAtTime(0, now, 0.4); old.bedSend.gain.setTargetAtTime(0, now, 0.4);
      this.spent.push([now + 2.5, () => {
        for (const s of old.srcs) { try { s.stop(); } catch (e) { /* already stopped */ } }
        for (const n of [old.out, old.bedSend, old.cueSend]) n.disconnect();
        if (old.deepIn) this.send.disconnect(old.deepIn);
      }]);
    }
    this.level = level;
    // (another room every time: a convolver given another buffer would click)
    if (this.echo) this.send.disconnect(this.conv);
    this.conv.disconnect(); this.conv = this.reverb(...SOUND[level].echo); this.conv.connect(this.wet); this.echo = false;
    this.strain = Math.max(0, this.strain - 1); this.shed();
    const top = ctx.createGain(); top.gain.value = 0; top.gain.setTargetAtTime(1, now, this.wasOn ? 0.6 : 0.25); this.wasOn = true;
    top.connect(this.dry);
    // everything the building does by itself goes through one gain, and what it sends to the reverb through
    // another: they stop when it does (happenings.js `still`). The way out does not
    const out = ctx.createGain(); out.connect(top);
    const rs = ctx.createGain(); rs.connect(this.send);
    const A = (this.amb = { out: top, srcs: [], bed: out, bedSend: rs });
    this.rooms.clear(); this.hushed = 0;
    const keep = (h) => { A.srcs.push(h.src); return h; };
    // exit cue bus, heard from wherever the exit is (update() aims it)
    A.cue = ctx.createGain(); A.cue.gain.value = 0;
    A.cueAt = new Place(ctx); A.cueAt.node.connect(top);
    A.cueSend = ctx.createGain(); A.cueSend.gain.value = SOUND[level].cue.send * CENTRE; A.cueSend.connect(this.send);
    A.cueOn = new Valve(A.cue, A.cueAt.node, A.cueSend); A.cueOn.hold = 9;   // (too far away to hear it, there is none)
    // failing tube buzz
    A.buzz = ctx.createGain(); A.buzz.gain.value = 0;
    const bz = filter(ctx, 'bandpass', 2100, 2.5);
    keep(this.osc('square', 120, 1, bz)); bz.connect(A.buzz); A.buzzOn = new Valve(A.buzz, out);

    SOUND[level].bed(this, A, keep, out, rs);
    // (what else is seldom heard: an echo longer than the room's, let in by `deep`, and water falling)
    if (A.deep) { A.deepIn = ctx.createGain(); A.deepIn.gain.value = 0; this.send.connect(A.deepIn); A.deepOn = new Valve(A.deepIn, A.deep); }
    if (A.pour) A.pour.on = new Valve(A.pour.out, A.pour.at.node, A.pour.send);
  }
  // ------------------------------------------------------------------ a machine that cannot keep up
  // What is left out goes by how little it is missed: first the second echoes and half of whatever comes by the dozen
  // (strain 1), then what happens far off, the rooms with a sound of their own and the music (2), then the echo of the room (3). Never the
  // footsteps, the body, the creature or the way out: those ask for nobody's leave (`once`: vital).
  shed() {
    if (!this.ctx) return;
    const on = this.strain < STRAIN;
    if (on === this.echo) return;
    this.echo = on;
    if (on) this.send.connect(this.conv); else this.send.disconnect(this.conv);
  }
  // May there be one more? (vital: whatever happens)
  room(o) { return this.awake && (o.vital || o.dest || this.flying < FULL[this.strain]); }
  // A sound that ends by itself: when it has, all of it is taken apart
  once(src, ...nodes) {
    this.flying++;
    const { ctx } = this;
    src.onended = () => { if (ctx === this.ctx) this.flying--; for (const n of [src, ...nodes]) this.part(n); };
  }
  part(n) { n.disconnect(); if (n.spot) this.spots.delete(n.spot); }
  // these can go, once it is `at` (looked at every frame, by the clock of the sound itself: it may have stood still)
  after(at, ...nodes) { this.spent.push([at, () => { for (const n of nodes) this.part(n); }]); }
  sweep(now) { if (this.spent.length) this.spent = this.spent.filter(([at, f]) => { if (at > now) return true; f(); return false; }); }
  // They have turned: whatever has a place stays there. (Every frame; yaw: where the lens points)
  turn(yaw) {
    if (Math.abs(yaw - this.facing) < .002) return;
    this.facing = yaw;
    if (this.spots.size && this.awake) { const now = this.ctx.currentTime; for (const { place, way, off } of this.spots) place.aim(this.side(way, off), now, .015); }
  }
  // how far to the right of them something is that lies `way` (-1 .. 1)
  side(way, off = 1) { return off * Math.sin(this.facing - way); }
  // Every frame, even with nothing on the screen but the card at the end of a tape: is the sound still there?
  watch() {
    const { ctx, clock: c } = this;
    this.deck.rest();
    if (!ctx || this.offline || !this.wanted || globalThis.document?.hidden) { c.base = null; c.stuck = 0; return; }
    this.sweep(ctx.currentTime);
    if (this.paused) {   // (once the heads are off it: asleep. Whatever began to wake it before they paused, too)
      c.base = null; c.stuck = c.end = 0; c.was = -1; c.low = 1e9; c.seen = null; c.at = 1000 * wall();
      this.settle(); return;
    }
    const at = 1000 * wall(), dt = Math.min(1, (at - c.at) / 1000), t = ctx.currentTime;
    c.at = at;
    if (ctx.state !== 'running') { c.base = null; if ((c.stuck += dt) > 1) { c.stuck = 0; this.wake(); } return; }
    // a clock that stands still in one that says it runs: the device went away under it. Ask twice, then start again from nothing
    if (t === c.was) {
      if ((c.stuck += dt) > 1.2) { c.stuck = 0; c.base = null; if (++c.tries > 2) this.rebuild(); else ctx.suspend().then(() => ctx.resume()).catch(() => {}); }
      return;
    }
    if (t - c.was > 0 && c.stuck > 0) c.stuck = 0;
    c.was = t;
    // Gaps. The browser counts them, if it is a new one; else the clock is held against the one on the wall: it falls behind by what was not played
    const st = ctx.playbackStats || ctx.playoutStats, before = this.gaps.n;
    if (st && (st.underrunEvents ?? st.fallbackFramesEvents) !== undefined) {
      const n = st.underrunEvents ?? st.fallbackFramesEvents, s = st.underrunDuration ?? st.fallbackFramesDuration;
      if (c.seen === ctx) this.gaps.n += Math.max(0, n - c.n), this.gaps.ms += 1000 * Math.max(0, s - c.s);
      c.seen = ctx; c.n = n; c.s = s;
    } else {
      c.low = Math.min(c.low, at / 1000 - t);
      if (at > c.end) {   // (the least it was behind, twice a second: a busy frame only ever adds to it)
        if (c.base !== null && c.low - c.base > .03) { this.gaps.n++; this.gaps.ms += 1000 * (c.low - c.base); }
        c.base = c.end ? (c.base === null ? c.low : c.low > c.base ? c.low : c.base + .2 * (c.low - c.base)) : null;
        c.low = 1e9; c.end = at + 500;
      }
    }
    // more than one in ten seconds: leave something out; two minutes without any, and it may come back
    if (this.gaps.n > before) {
      if (at - c.last < 10000 && at - (c.shedAt || 0) > 4000 && this.strain < STRAIN) { this.strain++; c.shedAt = at; this.shed(); }
      c.last = at;
    } else if (this.strain && at - Math.max(c.last, c.shedAt || 0) > 120000) { this.strain--; c.shedAt = at; this.shed(); }
  }
  // Everything thrown away and made again: the device is gone, or something in it has gone out of its mind and stays there
  rebuild() {
    const old = this.ctx, c = this.clock;
    if (1000 * wall() - (c.rebuilt || -1e9) < 8000) return;
    c.rebuilt = 1000 * wall(); c.again = (c.again || 0) + 1; c.tries = c.bad = c.stuck = 0; c.base = null; c.was = -1;
    this.ctx = null; this.amb = null; this.hiss = null; this.wasOn = false; this.rooms.clear(); this.spent = []; this.spots.clear();
    try { old?.close?.().catch(() => {}); } catch (e) { /* it was */ }
    this.build(); this.wake();
    if (this.ctx && (this.dead || this.ended)) this.master.gain.value = 0, loosen(this.master.gain, 0);
  }
  // ------------------------------------------------------------------ one-shots
  // Where a one-shot comes from: o.way and o.off if it has a place, else o.pan (the head of this file). Returns the node to feed.
  out(o) {
    const ctx = this.ctx, place = new Place(ctx), to = ctx.createGain(), dry = Math.max(.001, o.dry ?? 1);
    to.gain.value = dry; to.connect(place.node); place.node.connect(this.dry);
    const s = ctx.createGain(); s.gain.value = (o.send ?? 0.3) * CENTRE / dry; to.connect(s); s.connect(this.send);
    if (o.way !== undefined) { const off = o.off ?? 1; place.aim(this.side(o.way, off)); this.spots.add(to.spot = { place, way: o.way, off }); } else place.aim(Math.max(-1, Math.min(1, o.pan || 0)));
    to.rest = [place.node, s];   // (what goes with it, for `once`)
    return to;
  }
  burst(o) {
    if (!this.ctx || !this.room(o)) return;
    const ctx = this.ctx, t = ctx.currentTime + (o.delay || 0);
    const src = ctx.createBufferSource(); src.buffer = o.brown ? this.brown : this.white; src.loop = true;
    src.playbackRate.value = o.rate || 1;
    const f = filter(ctx, o.type || 'lowpass', o.f, o.q || 0.7), most = f.frequency.maxValue; f.frequency.setValueAtTime(Math.min(most, o.f), t);
    if (o.f2) f.frequency.exponentialRampToValueAtTime(Math.min(most, o.f2), t + o.a + o.d);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.peak), t + o.a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.a + o.d);
    const to = o.dest || this.out(o);
    src.connect(f); f.connect(g); g.connect(to);
    this.once(src, f, g, ...(o.dest ? [] : [to, ...to.rest]));
    src.start(t, Math.random() * 2); src.stop(t + o.a + o.d + 0.05);
  }
  // noise that stays as loud as it is for `d` seconds
  held(o) {
    if (!this.ctx || !this.awake) return;
    const ctx = this.ctx, t = ctx.currentTime + (o.delay || 0), src = ctx.createBufferSource(); src.buffer = this.white; src.loop = true;
    const f = filter(ctx, o.type, o.f, o.q || .7);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.peak, t + .02); g.gain.setValueAtTime(o.peak, t + o.d); g.gain.linearRampToValueAtTime(0, t + o.d + .01);
    src.connect(f).connect(g).connect(o.dest); this.once(src, f, g); src.start(t); src.stop(t + o.d + .05);
  }
  tone(o) {
    if (!this.ctx || !this.room(o)) return;
    const ctx = this.ctx, t = ctx.currentTime + (o.delay || 0);
    const src = ctx.createOscillator(); src.type = o.type || 'sine';
    src.frequency.setValueAtTime(o.f, t);
    if (o.f2) src.frequency.exponentialRampToValueAtTime(o.f2, t + (o.ft || o.a + o.d));
    if (o.wow) { const l = ctx.createOscillator(); l.frequency.value = 0.7; const lg = ctx.createGain(); lg.gain.value = o.wow; l.connect(lg); lg.connect(src.detune); l.start(t); l.stop(t + o.a + o.d + 0.1); }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.peak), t + o.a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.a + o.d);
    let head = g;
    if (o.lp) { const f = filter(ctx, 'lowpass', o.lp); g.connect(f); head = f; }
    const to = o.dest || this.out(o);
    src.connect(g); head.connect(to);
    this.once(src, g, head, ...(o.dest ? [] : [to, ...to.rest]));
    src.start(t); src.stop(t + o.a + o.d + 0.05);
  }
  // Do not leave a rub or a breath hanging when simulation stops.
  quietHands() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const h of [this.rub, this.sleeve, this.breathing]) glide(h.gain.gain, 0, now, .05);
    for (const h of [this.scrape, this.barrel, this.rattle]) h.valve.set(0, now, .05);
    this.gripT = 0;
  }
  handling(dt, rig, player) {
    if (!this.ctx || this.dead || this.ended) return;
    if (rig.rest?.hold === 1) { this.quietHands(); return; }
    const now = this.ctx.currentTime;
    const { turn, brake, gait, effort, impact } = rig;
    const pull = Math.min(1, rig.rub + .48 * turn + .38 * brake);
    glide(this.rub.gain.gain, .052 * pull, now, .045);
    glide(this.rub.filter.frequency, 92 + 72 * pull, now, .07);
    glide(this.sleeve.gain.gain, .011 * pull + .002 * gait, now, .074);
    glide(this.sleeve.filter.frequency, 800 + 900 * pull, now, .1);

    // Air past the mic after a run. Move with the operator's chest.
    // In the pool the player's own breath and dive events take over; in a chase, the panting.
    const air = Math.sin(rig.breath);
    const exertion = player.swimming || player.under ? 0 : effort * effort * Math.max(0, 1 - 2.5 * this.fear);
    glide(this.breathing.gain.gain, .025 * exertion * air * air, now, .06);
    glide(this.breathing.filter.frequency, air < 0 ? 1360 : 640, now, .09);

    // Sometimes the strap or plastic shell shifts as the wrist catches
    // the camera. Trigger on the impulse, not every frame of a pan.
    this.gripT -= dt;
    if ((brake > .54 && this.gripT <= 0) || impact > 1.7) {
      this.gripT = .32 + .35 * Math.random();
      const v = Math.max(brake, impact * .6);
      this.burst({ dest: this.master, brown: true, f: 195, f2: 90, a: .008, d: .16, peak: .11 * v });
      this.burst({ dest: this.master, type: 'bandpass', f: 450 + 340 * Math.random(), f2: 1450,
        a: .016, d: .14, peak: .028 * v, delay: .01 + .03 * Math.random() });
      if (Math.random() < .38) this.burst({ dest: this.master, f: 2300, q: 2, a: .001, d: .028, peak: .035 * v, delay: .064 });
    }
  }
  // o: { puddle, room } (footsteps.js)
  step(kind, run, left, depth, force = 1, o = {}) {
    if (!this.awake) return;
    const { ctx } = this, pan = left ? -.115 : .115;
    const deep = kind === 'water' ? Math.min(1, depth / .8) : 0;
    const src = ctx.createBufferSource();
    src.buffer = ctx.createBuffer(1, SHOE_RATE * stepSeconds(kind, o.room), SHOE_RATE);
    const send = footfall(src.buffer.getChannelData(0), kind, run, left, force * (1 - .88 * deep), Math.random, o);
    const to = this.out({ pan, dry: 1, send });
    src.connect(to); this.once(src, to, ...to.rest);
    src.start();
    if (kind === 'water') {
      // The tile disappears under the splash as the water deepens.
      const v = force * (.58 + .42 * deep), vital = true;
      this.burst({ vital, type: 'bandpass', f: 500 + Math.random() * 700, f2: 1500 + Math.random() * 900, q: .8, a: .012, d: .22 + deep * .2, peak: .16 * v, pan, send: .7 });
      this.burst({ vital, type: 'highpass', f: 2600, q: .5, a: .02, d: .14, peak: .035 * v, pan: -pan, send: .6, delay: .04 });
      this.tone({ vital, f: 190 + Math.random() * 90, f2: 90, a: .008, d: .12, peak: .07 * v * (.4 + deep), pan, send: .4 });
    }
  }
  land(v, kind, o = {}) {
    const k = Math.min(1, v / 14);
    this.step(kind, true, false, 0, .7 + 1.25 * k, o);
    this.tone({ vital: true, f: 70, f2: 34, a: .004, d: .35, peak: .38 * k, send: .6 });
    // (both feet, and all the water there was under them)
    if (kind === 'wet') this.burst({ vital: true, type: 'bandpass', f: 1500, f2: 2700, q: .6, a: .006, d: .12 + .3 * k, peak: (.05 + .16 * k) * (1 + (o.puddle || 0)), send: .9 });
    // a real drop: the knees and then both hands go down, everything they carry with them, and the breath
    // is knocked out of them
    const h = Math.min(1, (v - 5.5) / 11);
    if (h <= 0) return;
    const soft = SOFT.has(kind);
    this.tone({ f: 52, f2: 27, a: .004, d: .3 + .35 * h, peak: .3 * h, send: .8, delay: .012 });
    for (const pan of [-.2, .2]) this.burst({ type: 'bandpass', f: soft ? 420 : 1100 + 300 * Math.random(), f2: soft ? 200 : 520, q: .8, a: .003, d: .07, peak: (soft ? .1 : .13) * h, pan, send: .5, delay: .08 + .05 * Math.random() });
    this.burst({ dest: this.master, type: 'bandpass', f: 620, f2: 1300, q: .8, a: .02, d: .16 + .14 * h, peak: .05 * h, delay: .03 });
    this.exhale(.22 + .3 * h, .06 + .1 * h, 0, 0, .03);
    if (h > .4) this.breath(true);
  }
  splash(v) {
    const k = Math.min(1, v / 9);
    this.rush?.stop();   // (the water shuts it off)
    this.burst({ type: 'bandpass', f: 320, f2: 2400, q: 0.5, a: 0.02, d: 1.1, peak: 0.5 * k, send: 1 });
    this.burst({ type: 'highpass', f: 1800, a: 0.05, d: 1.6, peak: 0.16 * k, send: 1, delay: 0.06 });
    this.tone({ f: 120, f2: 40, a: 0.01, d: 0.5, peak: 0.45 * k, send: 0.5 });
    for (let i = 0; i < 6; i++) this.tone({ f: 900 + Math.random() * 1600, f2: 500, a: 0.004, d: 0.07, peak: 0.03 * k, pan: Math.random() * 1.4 - 0.7, send: 1, delay: 0.5 + Math.random() * 1.4 });
  }
  // ------------------------------------------------------------------ swimming (quiet, close, dry-ish)
  // a stroke: an arm pulled through the water and the water pushed past you (v ~ 0.5 to 1.4)
  stroke(v, left) {
    const pan = left ? -0.25 : 0.25, k = Math.min(1.3, v);
    this.burst({ type: 'bandpass', f: 380 + Math.random() * 120, f2: 900 + Math.random() * 300, q: 0.9, a: 0.12, d: 0.32, peak: 0.05 * k, pan, send: 0.45 });
    this.tone({ f: 120 + Math.random() * 40, f2: 70, a: 0.03, d: 0.25, peak: 0.028 * k, pan, send: 0.3, delay: 0.05 });
    this.burst({ type: 'highpass', f: 2200 + Math.random() * 800, a: 0.02, d: 0.12, peak: 0.01 * k, pan: pan * 0.5, send: 0.6, delay: 0.22 });   // the hand coming out
    for (let i = 0; i < 2; i++) this.tone({ f: 900 + Math.random() * 900, f2: 600, ft: 0.05, a: 0.003, d: 0.05, peak: 0.006 * k, pan: Math.random() - 0.5, send: 0.8, delay: 0.25 + Math.random() * 0.2 });
  }
  // treading water: a slow lap of it round you
  tread() {
    const pan = Math.random() * 0.8 - 0.4;
    this.burst({ type: 'bandpass', f: 300 + Math.random() * 150, f2: 520, q: 1.1, a: 0.25, d: 0.5, peak: 0.02, pan, send: 0.5 });
    this.burst({ type: 'bandpass', f: 1400, q: 1.5, a: 0.08, d: 0.2, peak: 0.005, pan: -pan, send: 0.7, delay: 0.3 });
  }
  // a breath at the surface, in through the mouth and out; quick and hard when you hurry
  breath(hard) {
    const k = hard ? 1.7 : 1;
    this.burst({ type: 'bandpass', f: 1500, f2: 1900, q: 1.4, a: hard ? 0.1 : 0.28, d: hard ? 0.16 : 0.35, peak: 0.008 * k, send: 0.08 });
    this.burst({ type: 'bandpass', f: 800, f2: 600, q: 1.2, a: hard ? 0.05 : 0.15, d: hard ? 0.22 : 0.5, peak: 0.005 * k, send: 0.08, delay: hard ? 0.32 : 0.75 });
  }
  // stepping or slipping in where it is too deep to stand: the water closes round you
  slipIn(v) {
    const k = Math.min(1, 0.4 + v / 4);
    this.burst({ type: 'bandpass', f: 280, f2: 1300, q: 0.7, a: 0.03, d: 0.6, peak: 0.11 * k, send: 0.8 });
    this.tone({ f: 110, f2: 55, a: 0.02, d: 0.35, peak: 0.1 * k, send: 0.4 });
    for (let i = 0; i < 4; i++) this.tone({ f: 700 + Math.random() * 1200, f2: 450, ft: 0.06, a: 0.003, d: 0.06, peak: 0.01 * k, pan: Math.random() - 0.5, send: 0.9, delay: 0.2 + Math.random() * 0.6 });
  }
  // The recorder itself touches the tile. The shell knock couples
  // straight into the mic, with a smaller latch rattle on the rebound.
  setDown(bare) {
    this.burst({ dest: this.master, brown: true, f: 420, f2: 90, a: .002, d: .23, peak: .33 });
    this.tone({ f: 345, f2: 156, a: .001, d: .105, peak: .14, send: .55 });
    for (const delay of [.006, .029, .054]) this.burst({ dest: this.master, type: 'bandpass',
      f: 2450, f2: 1250, q: 1.8, a: .001, d: .055, peak: .135*Math.exp(-32*delay), delay });
    // Heave a knee onto the edge while the case is still on the floor.
    if (bare) return;   // (getup.js says when)
    this.burst({ f: 390, f2: 160, a: .016, d: .3, peak: .12, delay: .39, send: .48 });
    this.burst({ type: 'bandpass', f: 610, f2: 1050, a: .08, d: .44, peak: .054, delay: .16 });
  }
  // the light on the camcorder switching itself on or off: a small relay in the case, and the
  // filament's faint ping as it heats
  lamp(on) {
    this.burst({ dest: this.master, type: 'bandpass', f: on ? 2900 : 2300, q: 1.7, a: .001, d: .014, peak: .16 });
    this.burst({ dest: this.master, type: 'bandpass', f: 1150, q: 1.4, a: .001, d: .03, peak: .07, delay: .012 });
    if (on) this.tone({ dest: this.master, f: 3400, f2: 3650, a: .02, d: .16, peak: .006, delay: .03 });
  }
  pickUp({ lag, slip, slipAt, calm }) {
    this.burst({ dest: this.master, type: 'bandpass', f: 1430, f2: 450, a: .03, d: .16, peak: .055 });
    // The second hand catches the weight. A slipping grip squeaks
    // against the plastic right as the lens dips.
    this.burst({ dest: this.master, brown: true, f: 150, f2: 360, a: .018, d: .24, peak: .17, delay: lag });
    if (slip > 0) this.burst({ dest: this.master, type: 'bandpass', f: 1230, f2: 620, q: 1.5,
      a: .012, d: .11, peak: .085*slip, delay: slipAt });
    if (!calm) this.breath(true);
  }
  // Somebody bends down to it where it lies: cloth, a knee on the floor (kind: surfaceKind) beside
  // the mic, and fingers finding the case. Snatched up, there is no knee.
  crouch(kind, calm) {
    const soft = SOFT.has(kind);
    this.burst({ type: 'bandpass', f: 720, f2: 1250, q: .8, a: .1, d: .3, peak: calm ? .05 : .085, dry: .9, send: .2 });
    if (calm) {
      this.burst({ brown: true, f: soft ? 170 : 300, f2: 80, a: .008, d: .17, peak: .2, delay: .2, send: .25 });
      if (!soft) this.burst({ type: 'bandpass', f: 950, f2: 500, q: 1.2, a: .003, d: .05, peak: .05, delay: .2, send: .4 });
    }
    for (const delay of [.27, .32]) this.burst({ dest: this.master, type: 'bandpass', f: 1700 + 700*Math.random(), q: 1.8,
      a: .002, d: .03, peak: .035 + .03*Math.random(), delay: delay + .02*Math.random() });
  }
  // One breath in as they straighten up, held a moment, and let go; close to the mic, not afraid
  sigh() {
    if (!this.ctx) return;
    this.inhale(.62 + .2*Math.random(), .13, 0, 0);
    this.exhale(.85 + .3*Math.random(), .11, 0, 0, .95 + .2*Math.random());
  }
  kick() {
    this.burst({ type: 'bandpass', f: 260, f2: 660, a: .012, d: .32, peak: .09, send: .58 });
    this.burst({ type: 'highpass', f: 1700, f2: 3100, a: .055, d: .5, peak: .038, delay: .034, send: .72 });
  }
  // ------------------------------------------------------------------ up onto something (getup.js), dry. (Out of water: soaked.js)
  // what it costs: the breath held and let go with a sound in it (v: how much)
  effort(v, delay = 0) {
    if (!this.awake) return;
    const len = .16 + .2 * v + .06 * Math.random(), m = .94 + .14 * Math.random();
    this.huff({ delay, len, peak: .05 + .13 * v, body: .3, glide: .86, curve: this.shape(len, (k) => (k < .12 ? k / .12 : Math.exp(-2.1 * (k - .12))) * (k > .8 ? (1 - k) / .2 : 1)),
      formants: [[430 * m, 1.6, 1], [900 * m, 1.9, .5], [1900 * m, 2, .12]], voice: v > .45 ? { type: 'sawtooth', f: 118 + 26 * Math.random(), f2: .8, amount: .05 + .07 * v } : null });
  }
  reach(v) { this.burst({ type: 'bandpass', f: 620, f2: 1050, q: .8, a: .06, d: .2, peak: .035 * v, send: .2 }); }
  // a hand coming down flat on the edge of it
  edge(v, left, kind) {
    const soft = SOFT.has(kind), pan = left ? -.26 : .26;
    this.burst({ type: 'bandpass', f: soft ? 460 : 1150 + 300 * Math.random(), f2: soft ? 240 : 560, q: .8, a: .002, d: .06, peak: (soft ? .09 : .1) * v, pan, send: soft ? .2 : .55 });
    this.burst({ type: 'lowpass', f: 300, f2: 130, a: .003, d: .08, peak: .09 * v, pan, send: .35 });
  }
  // the toe of a shoe finding something to push off, down the side of it
  toe(v, left, kind) {
    const soft = SOFT.has(kind), pan = left ? -.13 : .13;
    this.burst({ type: 'bandpass', f: soft ? 640 : 1200 + 400 * Math.random(), f2: soft ? 420 : 700, q: 1, a: .02, d: .09 + .06 * Math.random(), peak: .05 * v, pan, send: .35 });
    this.burst({ type: 'lowpass', f: 240, f2: 110, a: .004, d: .08, peak: .08 * v, pan, send: .4, delay: .02 });
  }
  // sleeves and the front of a coat over it
  drag(v) { this.burst({ type: 'bandpass', f: 520, f2: 980, q: .8, a: .12, d: .32, peak: .045 * v, send: .25 }); }
  // a knee put down (kind: on what), with nothing said
  kneel(v, kind) {
    const soft = SOFT.has(kind);
    this.tone({ f: soft ? 74 : 92, f2: 46, a: .004, d: .15, peak: .12 * v, send: .45 });
    this.burst({ type: 'bandpass', f: soft ? 320 : 700, f2: soft ? 170 : 330, q: .7, a: .004, d: .09, peak: .09 * v, send: .4 });
  }
  // ------------------------------------------------------------------ climbing (climb.js)
  // The wall is plywood on a frame: whatever touches it, the whole panel answers, a different one
  // each time. grip: how good the hold is (a poor one is skin sliding on resin before it stays).
  panel(v, pan, delay = 0) {
    const f = 92 + Math.random() * 74;
    this.tone({ f, f2: f * .72, a: .003, d: .11 + Math.random() * .06, peak: .055 * v, pan, send: .55, delay });
    this.burst({ brown: true, type: 'bandpass', f: 230 + Math.random() * 120, q: 1.3, a: .003, d: .07, peak: .1 * v, pan, send: .4, delay });
  }
  // both hands on the wall for the first time (v: how hard)
  grab(v) {
    for (const [pan, delay] of [[-.18, 0], [.2, .05 + Math.random() * .06]]) {
      this.burst({ type: 'bandpass', f: 900 + Math.random() * 500, f2: 520, q: .8, a: .002, d: .055, peak: .07 * v, pan, send: .35, delay });
      this.panel(v * .9, pan, delay + .004);
    }
  }
  // a hand closing on a hold
  hold(v, left, grip) {
    const pan = left ? -.24 : .24;
    this.burst({ type: 'bandpass', f: 1500 + Math.random() * 900, f2: 800, q: .9, a: .012, d: .05 + .07 * (1 - grip), peak: .017 * v, pan, send: .2 });
    this.burst({ type: 'lowpass', f: 640, f2: 280, a: .003, d: .05, peak: .042 * v, pan, send: .3, delay: .014 });
    this.panel(v * .36, pan, .018);
    if (Math.random() < .16) this.burst({ type: 'bandpass', f: 2700 + Math.random() * 900, q: 5, a: .001, d: .02, peak: .02 * v, pan, send: .4, delay: .05 });   // one that is not done up tight
  }
  // the toe of a shoe finding its place: a brush of rubber, then the weight
  scuff(v, left, grip) {
    const pan = left ? -.13 : .13;
    this.burst({ type: 'bandpass', f: 1050 + Math.random() * 500, f2: 640, q: 1.1, a: .018, d: .06 + .05 * (1 - grip), peak: .026 * v, pan, send: .35 });
    this.panel(v * .62, pan, .03);
  }
  // ---- a steel ladder, wet, bolted to a tiled wall: a tube with a dull ring of its own, never quite the same rung
  // twice, and the brackets answering a moment later. The room does the rest.
  ring(v, pan, delay = 0) {
    const f = 196 + Math.random() * 74;
    for (const [k, a, d] of [[1, 1, .34], [2.76, .5, .2], [5.4, .22, .1]]) this.tone({ f: f * k * (.99 + .02 * Math.random()), a: .002, d: d * (.8 + .5 * Math.random()), peak: .03 * v * a, pan, dry: .7, send: 1, delay });
    if (Math.random() < .3) this.burst({ type: 'bandpass', f: 1500 + Math.random() * 700, q: 4, a: .001, d: .03, peak: .02 * v, pan, send: .8, delay: delay + .03 + .03 * Math.random() });
  }
  // a wet hand closing on a rung (off: and coming off it)
  rung(v, left, off = false) {
    const pan = left ? -.24 : .24;
    this.burst({ type: 'bandpass', f: 1900 + Math.random() * 800, f2: 900, q: .9, a: .006, d: .06, peak: .03 * v, pan, send: .3 });
    if (!off) this.burst({ type: 'lowpass', f: 520, f2: 240, a: .002, d: .05, peak: .05 * v, pan, send: .3, delay: .01 });
    this.ring(v * (off ? .5 : .62), pan, .008);
    if (Math.random() < .45) this.drop(pan, .2 + Math.random() * .5);
  }
  // ... and a wet shoe
  rungFoot(v, left) {
    const pan = left ? -.13 : .13;
    this.burst({ type: 'bandpass', f: 950 + Math.random() * 350, f2: 520, q: 1, a: .008, d: .07, peak: .04 * v, pan, send: .4 });
    this.ring(v * .85, pan, .012);
    if (Math.random() < .3) this.drop(pan, .3 + Math.random() * .6);
  }
  // a drop off the clothes, into whatever is down there
  drop(pan, delay) {
    const f = 1300 + Math.random() * 1500;
    this.tone({ f, f2: f * .55, ft: .08, a: .002, d: .1, peak: .006 + .01 * Math.random(), pan, dry: .4, send: 1.1, delay });
  }
  // a foot coming off: the sole squeaks down the ply (or the steel), and the breath catches
  slip(v, left, steel) {
    const pan = left ? -.13 : .13, f = 720 + Math.random() * 260;
    this.tone({ type: 'triangle', f, f2: f * .62, a: .006, d: .11, peak: .016 * v, pan, send: .5, lp: 2600 });
    this.burst({ type: 'bandpass', f: 1300, f2: 520, q: 1.2, a: .008, d: .17, peak: .05 * v, pan, send: .45 });
    if (steel) this.ring(v, pan, .06); else this.panel(v * .8, pan, .08);
    this.burst({ type: 'bandpass', f: 1700, f2: 1350, q: 1.3, a: .03, d: .1, peak: .012 * v, send: .06, delay: .12 });
  }
  // over the edge: the chest and sleeves dragged across it, and what it costs
  overEdge() {
    this.burst({ type: 'bandpass', f: 560, f2: 1150, q: .8, a: .16, d: .5, peak: .04, send: .3 });
    this.burst({ dest: this.master, brown: true, f: 170, f2: 90, a: .05, d: .32, peak: .1, delay: .2 });
    this.burst({ type: 'bandpass', f: 620, f2: 900, q: 1.5, a: .12, d: .32, peak: .017, send: .08, delay: .3 });
  }
  knee(v) {
    this.tone({ f: 82, f2: 48, a: .004, d: .17, peak: .13 * v, send: .5 });
    this.burst({ f: 420, f2: 160, a: .005, d: .13, peak: .09 * v, send: .4 });
    this.breath(true);
  }
  // both hands coming off it, one just after the other: skin dragged off resin, the panel springing back with
  // nobody's weight on it, and the sleeves as the arms fly up (v: how far off the ground, more or less)
  letGo(v) {
    const first = Math.random() < .5 ? -1 : 1;
    for (const [side, delay] of [[first, 0], [-first, .025 + .04 * Math.random()]]) {
      this.burst({ type: 'bandpass', f: 1250 + 400 * Math.random(), f2: 620, q: 1, a: .004, d: .07 + .04 * v, peak: .034 * (.5 + .5 * v), pan: .22 * side, send: .3, delay });
    }
    this.panel(.5 * v, 0, .02);
    this.burst({ dest: this.master, type: 'bandpass', f: 520, f2: 1150, q: .8, a: .04, d: .2, peak: .03 * v, delay: .05 });
  }
  // coming up after going under: water off your face, a gasp (bigger, and let out again, after a
  // long time down)
  surface(held = 0) {
    const k = Math.min(1, held / 15);
    this.burst({ type: 'bandpass', f: 900, f2: 2200, q: 0.6, a: 0.02, d: 0.45, peak: 0.055, send: 0.5 });
    this.burst({ type: 'bandpass', f: 1700, f2: 1300 - 400 * k, q: 1.2, a: 0.04, d: 0.22 + 0.3 * k, peak: 0.018 + 0.045 * k, send: 0.1, delay: 0.12 });
    if (k > 0.4) this.burst({ type: 'bandpass', f: 700, f2: 950, q: 1, a: 0.06, d: 0.4, peak: 0.025 * k, send: 0.1, delay: 0.55 + 0.2 * k });
  }
  // ------------------------------------------------------------------ balls and slides (pit.js, slide.js, toys.js)
  // one hollow ball against something
  some(n) { return Math.round(n / (1 + this.strain)); }   // (of many small things, as many as there may be)
  tock(v, delay = 0, pan = Math.random() * 1.2 - .6) {
    const f = 560 + Math.random() * 620;
    // (they come by the dozen: both parts of it come from one place, and there is no filter for the little there would be over the note)
    if (!this.ctx || !this.room({})) return;
    const dest = this.out({ pan, send: .45 }), { currentTime: t } = this.ctx;
    this.tone({ type: 'triangle', f, f2: f * .82, a: .001, d: .035 + Math.random() * .03, peak: .018 * v, dest, delay });
    this.burst({ type: 'bandpass', f: 1700 + Math.random() * 1500, q: 1.6, a: .001, d: .014, peak: .022 * v, dest, delay });
    this.after(t + delay + .2, dest, ...dest.rest);
  }
  squeak(v) {   // rubber along rubber
    const f = 420 + Math.random() * 260;
    this.tone({ type: 'sawtooth', f, f2: f * (1.2 + .5 * Math.random()), a: .03, d: .09, peak: .006 * v, send: .3, lp: 1900 });
    this.tone({ f: 128, f2: 96, a: .004, d: .16, peak: .05 * v, send: .35 });
  }
  // into them (v: how fast): the weight of a body among a few hundred of them, and then they go on and on
  ballsIn(v) {
    const k = Math.min(1, v / 11);
    this.burst({ brown: true, f: 420, f2: 130, a: .01, d: .4, peak: .5 * k + .08, send: .4 });
    this.burst({ type: 'bandpass', f: 1500, f2: 760, q: .7, a: .012, d: .42 + .5 * k, peak: .16 * k + .05, send: .5 });
    for (let i = 0, n = this.some(16 + 46 * k); i < n; i++) this.tock((.4 + .9 * Math.random()) * (.5 + .6 * k), .02 + (.5 + 1.5 * k) * Math.random() ** 1.7);
  }
  bottom(v) {   // the floor of the pit, through a metre of them
    this.burst({ brown: true, f: 210, f2: 80, a: .01, d: .26, peak: Math.min(.3, .06 * v), send: .3 });
  }
  heave(v, left) {
    this.burst({ type: 'bandpass', f: 1050, f2: 1450, q: 1, a: .07, d: .24, peak: .06 * v, pan: left ? -.2 : .2, send: .25 });
    for (let i = 0; i < this.some(9); i++) this.tock(.3 + .4 * Math.random(), .4 * Math.random());
    this.breath(true);
  }
  ballsOut() {
    this.burst({ type: 'bandpass', f: 700, f2: 1200, q: .8, a: .14, d: .5, peak: .05, send: .3 });
    this.burst({ brown: true, f: 240, f2: 110, a: .03, d: .3, peak: .14, delay: .35, send: .3 });
    for (let i = 0; i < this.some(12); i++) this.tock(.3 + .4 * Math.random(), .1 + .9 * Math.random());
  }
  slideIn(tube) {
    this.burst({ brown: true, f: 330, f2: 120, a: .008, d: .2, peak: .26, send: tube ? .9 : .4 });
    this.tone({ f: 118, f2: 84, a: .004, d: .26, peak: .12, send: tube ? 1 : .4 });
  }
  seam(v) {   // over a joint in it
    const k = Math.min(1, v / 7);
    this.tone({ f: 132 + Math.random() * 14, f2: 92, a: .002, d: .1, peak: .11 * k, send: .7 });
    this.burst({ type: 'bandpass', f: 520, q: 1.3, a: .002, d: .045, peak: .08 * k, send: .6 });
  }
  // ------------------------------------------------------------------ the way out of the airport (boarding.js)
  // a long steel box, moving a little on its wheels
  creak(v) {
    const f = 210 + 260 * Math.random();
    this.tone({ vital: true, type: 'sawtooth', f, f2: f * (1.1 + .5 * Math.random()), a: .08, d: .3 + .5 * Math.random(), peak: .012 * v, lp: 1300, pan: 1.4 * Math.random() - .7, send: 1, wow: 30 });
    this.tone({ vital: true, f: 58, f2: 44, a: .02, d: .9, peak: .12 * v, send: .9 });
  }
  // r: where it is, if it is anywhere (main.js `rel`)
  boarded(ev, r) {
    if (ev.type === 'blind' || ev.type === 'off') { this.amb?.wreck?.event(ev, r); return; }
    const at = r ? { way: r.way, off: Math.min(1, r.d / 3) } : {};   // (the door: behind them)
    if (ev.type === 'shut') this.burst({ ...at, vital: true, brown: true, type: 'bandpass', f: 260, f2: 420, q: .8, a: .3, d: .6, peak: .2, send: .4 });
    else if (ev.type === 'latch') { this.tone({ ...at, vital: true, f: 88, f2: 42, a: .002, d: .5, peak: .4, send: .5 }); this.burst({ vital: true, type: 'bandpass', f: 900, q: 1.2, a: .001, d: .09, peak: .12, send: .4 }); this.tone({ vital: true, f: 61, f2: 50, a: .003, d: .3, peak: .2, delay: .32, send: .3 }); }
    else if (ev.type === 'ding') { this.tone({ vital: true, f: 587.3, a: .004, d: 1.5, peak: .07, send: .25 }); this.tone({ vital: true, f: 1174.7, a: .003, d: .7, peak: .014, send: .25 }); }
    else if (ev.type === 'relay') this.burst({ vital: true, type: 'bandpass', f: 2100, q: 2, a: .001, d: .02, peak: .06 });
    else if (ev.type === 'joint') for (const at of [0, .11]) { this.tone({ vital: true, f: 70, f2: 38, a: .003, d: .16, peak: .22 * ev.v, delay: at }); this.burst({ vital: true, type: 'bandpass', f: 700, q: 1, a: .002, d: .05, peak: .03 * ev.v, delay: at }); }   // (and everything in the lockers)
  }
  // ------------------------------------------------------------------ belts (ride.js, cargo.js)
  // the ground starting to go, or stopping: shoes that slide a little, and a thump on what is under the rubber
  onBelt(v, on, walk) {
    this.burst({ type: 'bandpass', f: walk ? 1500 : 620, q: .9, a: .004, d: .12, peak: .05 * Math.min(1.4, v), send: .3 });
    this.tone({ f: walk ? 164 : 92, f2: 60, a: .003, d: .16, peak: (on ? .12 : .06) * Math.min(1.4, v), send: .4 });
  }
  lieDown() {
    this.burst({ brown: true, f: 280, f2: 110, a: .05, d: .35, peak: .26, send: .3 });
    this.tone({ f: 84, f2: 52, a: .004, d: .22, peak: .16, delay: .3, send: .4 });
    this.burst({ type: 'bandpass', f: 900, f2: 500, q: .7, a: .08, d: .3, peak: .03, delay: .12, send: .3 });
  }
  getUp() { this.burst({ type: 'bandpass', f: 640, f2: 950, q: .8, a: .12, d: .32, peak: .035, send: .3 }); this.tone({ f: 88, f2: 60, a: .004, d: .15, peak: .1, delay: .28, send: .4 }); }
  // strips of rubber dragging over somebody, one after another
  flaps() {
    for (let i = 0, t = 0; i < 7; i++, t += .03 + .07 * Math.random()) { this.burst({ brown: true, type: 'bandpass', f: 330 + 200 * Math.random(), q: .8, a: .01, d: .12, peak: .2 * (.6 + .5 * Math.random()), delay: t, send: .25 }); this.burst({ type: 'bandpass', f: 1500 + 600 * Math.random(), q: 1.4, a: .004, d: .05, peak: .025, delay: t + .02, send: .2 }); }
  }
  slideOut(v) { this.burst({ type: 'bandpass', f: 900, f2: 380, q: .7, a: .01, d: .25, peak: .03 * Math.min(2, v / 3), send: .5 }); }
  // ------------------------------------------------------------------ under water: your own body
  // the water closing over your head (v: how fast you went in)
  dive(v) {
    const b = this.body, k = Math.min(1, 0.35 + v / 6);
    this.burst({ dest: b, brown: true, f: 260, f2: 120, a: 0.02, d: 0.7, peak: 0.28 * k });
    this.tone({ dest: b, f: 90, f2: 45, a: 0.01, d: 0.4, peak: 0.1 * k });
    this.bubbles(3 + Math.floor(Math.random() * 4), 0, 0.05);
  }
  // air let go of on the way down: a few bubbles, low and close (lower the deeper you are)
  bubbles(n, deep = 0, delay = 0) {
    if (!this.ctx) return;
    let t = delay;
    for (let i = 0; i < n; i++) {
      const f = (220 + Math.random() * 520) * (1 - Math.min(0.35, deep * 0.015));
      this.tone({ dest: this.body, f, f2: f * (1.3 + Math.random() * 0.5), ft: 0.04 + Math.random() * 0.04, a: 0.003, d: 0.05 + Math.random() * 0.06, peak: 0.02 + Math.random() * 0.03, delay: t });
      t += 0.03 + Math.random() * 0.12;
    }
  }
  tick(near) {
    this.burst({ type: 'bandpass', f: 3800 + Math.random() * 2500, q: 2, a: 0.001, d: 0.03, peak: 0.07 * near, pan: Math.random() - 0.5, send: 0.2 });
    if (Math.random() < 0.4) this.tone({ f: 2400, a: 0.001, d: 0.012, peak: 0.02 * near, send: 0.2 });
  }
  // every breaker of the building going one after another, all of it at once to anybody in it; and back in (failing.js)
  breakers(back) {
    const o = { vital: true, off: 0 };
    if (back) {
      this.tone({ ...o, f: 74, f2: 41, a: .003, d: .4, peak: .4, send: .9 }); this.burst({ ...o, brown: true, f: 900, f2: 200, a: .002, d: .12, peak: .4, send: 1 });
      for (let i = 0, t = .03; i < 7; i++, t += .03 + .06 * Math.random()) this.burst({ ...o, type: 'bandpass', f: 2900 + 1500 * Math.random(), q: 2.5, a: .001, d: .02, peak: .035, delay: t, pan: 1.4 * Math.random() - .7, send: .9 });
      this.tone({ ...o, type: 'sawtooth', f: 100, a: .05, d: .9, peak: .035, lp: 600, send: .6 });
      return;
    }
    this.tone({ ...o, f: 58, f2: 24, a: .004, d: 1.3, peak: .75, send: 1 }); this.burst({ ...o, brown: true, f: 420, f2: 60, a: .003, d: .7, peak: .7, send: 1.2 });
    // (and the ones further off, and the halls answering)
    for (const [at, v] of [[.13, .5], [.24, .34], [.43, .24], [.7, .13]]) { this.tone({ ...o, f: 66, f2: 34, a: .004, d: .4, peak: .5 * v, delay: at, send: 1.2 }); this.burst({ ...o, brown: true, f: 300, f2: 80, a: .003, d: .3, peak: .5 * v, delay: at, send: 1.4 }); }
  }
  // something far off, once: all of it from one way
  event() { const way = Math.random() * 2 * Math.PI; SOUND[this.level].event(this, () => way, Math.random()); }
  // ------------------------------------------------------------------ per-frame
  update(dt, s) {
    if (!this.amb || !this.awake || this.ended || this.dead) return;
    const ctx = this.ctx, now = ctx.currentTime, A = this.amb;
    const set = (p, v, tc = 0.25) => glide(p, v, now, tc);
    // exit cue: louder as you approach it, and from where it is; close to it, it is all round you
    const level = SOUND[this.level], { cue } = level;
    const cv = Math.max(0, 1 - (s.exitDist ?? 1e9) / cue.far), cg = cv * cv * cue.loud;
    const near = Math.min(1, s.exitDist / 4);
    A.cueOn.set(cg, now, 0.4); this.sweep(now);
    // the rooms that have a sound of their own, and what is happening in them
    this.rooms.update(dt, this.strain > 1 ? null : s.rooms, s.what);
    this.soaked.update(dt, s.swim);
    if (A.deepOn) A.deepOn.set(this.strain ? 0 : level.deep(s.rooms), now, 0.6);
    const hush = s.hush || 0;
    if (hush !== this.hushed) {
      this.hushed = hush;
      set(A.bed.gain, 1 - hush, hush ? 0.05 : 0.7); set(A.bedSend.gain, 1 - hush, hush ? 0.05 : 0.7);
      if (!hush && this.fear < 0.05) this.burst({ brown: true, f: 190, f2: 90, a: 0.01, d: 0.5, peak: 0.16, dry: 0.4, send: 1.1 });   // something large, starting
    }
    A.cueAt.aim(this.side(s.exitWay ?? 0, near), now, TURN);
    if (A.hum) set(A.hum.gain, 0.15 + 0.85 * s.lightAmt, 0.5);
    if (A.water) set(A.water.gain, 0.05 + 0.4 * s.waterNear + (s.swim ? 0.2 : 0), 0.6);   // in it, it laps round you
    if (A.pour) {
      const p = s.pour, v = p ? p.v : 0;
      A.pour.on.set(.34 * v, now, .5);
      if (p) {
        A.pour.at.aim(this.side(p.way, Math.min(1, p.d / 4)), now, TURN);
        set(A.pour.low.filter.frequency, 190 + 420 / (1 + p.h), .4);   // (the further it falls, the deeper)
        set(A.pour.hiss.gain.gain, .015 + .06 * Math.max(0, 1 - p.d / 11), .4);   // (and only close to is there any top to it)
      }
    }
    A.buzzOn.set(s.flickNear * (s.flick > 0.5 ? 0.012 : 0.0), now, 0.01);
    if (s.flickNear > 0.05 && (s.flick > 0.5) !== (this.flickWas > 0.5)) this.tick(s.flickNear);
    this.flickWas = s.flick;
    // under water everything is muffled (a little, with your ears at the surface as you swim)
    // (and under balls, by degrees)
    set(this.muffle.frequency, s.under ? 380 : s.swim ? 7000 : s.buried ? 700 + 19300 * (1 - s.buried) ** 3 : 20000, s.under || s.buried ? 0.08 : 0.015);
    // the seat of your trousers on plastic: a roar in a tube, a hiss in the open; balls shoved aside as you wade
    const ride = Math.min(1, (s.slide || 0) / 7);
    this.scrape.valve.set(ride * ride * (s.tube ? .3 : .16) + (s.brake ? .05 : 0), now, .06);
    set(this.scrape.filter.frequency, (s.tube ? 230 : 640) + 520 * ride + (s.brake ? 500 : 0), .08);
    this.barrel.valve.set(s.tube ? .34 * ride : 0, now, .08);
    set(this.barrel.filter.frequency, 120 + 90 * ride, .1);
    this.rattle.valve.set(Math.min(.05, .05 * (s.wade || 0)), now, .09);
    this.rumble.valve.set(s.under ? 0.5 : 0, now, 0.15);
    this.rush.update(s.under || s.swim ? 0 : s.fall, s.shaft || 0, now);
    set(this.wet.gain, level.room(s.roomH), 1.0);
    if (!s.held) this.nextEvent -= dt;   // (nothing far off while something is happening)
    if (this.nextEvent <= 0) { if (this.strain < 2) this.event(); this.nextEvent = level.gap[0] + Math.random() * level.gap[1]; }
    level.frame(this, dt, s, A, now, cg, near);
  }
  // ------------------------------------------------------------------ your breath, in a chase
  // Your breath, right at the mic: nothing until something is after you, then fast, ragged and
  // loud, faster the closer it is and the harder you run; it takes a long while to settle once it
  // has gone. level 0..1 (how frightened: monster.panic), near 0..1 (how close: monster.threat),
  // effort (the operator's: handheld.effort), air: your face is out of the water and the footage
  // is playing (swimming, player.js breathes for you). It goes to the mic dry, like the handling,
  // and dull (`lungs`): the camcorder is at your face, and its auto level dips on the loudest.
  pant(dt, level, near, effort, air) {
    this.fear += (level - this.fear) * Math.min(1, dt * (level > this.fear ? 3 : 0.12));
    const L = this.fear;
    if (!this.awake || this.dead || this.ended || !air || L < 0.04) { this.panT = Math.min(this.panT, 0.3); return; }
    if ((this.panT -= dt) > 0) return;
    const ex = Math.min(1.2, effort);
    // breaths a second: about 0.5 as it settles, 1.3 flat out with the thing close behind
    const rate = 0.3 + 0.42 * L + 0.3 * near + 0.25 * ex;
    const period = (0.88 + 0.24 * Math.random()) / rate;
    this.panT = period;
    const v = Math.min(1, L * 1.3) * (0.7 + 0.2 * near + 0.1 * ex) * (0.8 + 0.35 * Math.random());
    const inLen = period * (0.36 + 0.1 * Math.random()), outLen = period * (0.34 + 0.12 * Math.random());
    this.inhale(inLen, v, near, 0);
    this.exhale(outLen, v, near, ex, inLen + period * 0.04 * Math.random());
  }
  // In through the mouth: rough and rising, cut off short at the top; often in two or three
  // catches and trembling when it is close.
  inhale(len, v, near, delay) {
    const catches = Math.random() < 0.12 + 0.35 * near ? 2 + Math.floor(Math.random() * 2) : 1;
    const shake = 0.22 * near + 0.08 * Math.random(), hz = 8 + Math.random() * 5;
    const curve = this.shape(len, (k) => {
      let e = k < 0.85 ? Math.pow(k / 0.85, 1.4) : Math.cos((k - 0.85) / 0.15 * Math.PI / 2) ** 2;
      if (catches > 1) e *= 0.4 + 0.6 * Math.abs(Math.sin(Math.PI * k * catches));
      return e * (1 - shake * (0.5 + 0.5 * Math.sin(2 * Math.PI * hz * k * len)));
    });
    const m = 0.9 + 0.2 * Math.random();
    if (Math.random() < 0.2 + 0.2 * near) {   // the lips coming apart
      this.burst({ dest: this.lungs, type: 'bandpass', f: 1500 + 800 * Math.random(), q: 2, a: 0.001, d: 0.015, peak: 0.02 * v, delay });
    }
    this.huff({
      delay, len, peak: 0.72 * v, curve, glide: 1.06 + 0.08 * Math.random(), body: 0.35,
      formants: [[650 * m, 1.2, 0.7], [1250 * m, 1.5, 0.6], [2100 * m, 1.8, 0.3]],
    });
  }
  // Out through the mouth, hard: a "hah", now and then with a little voice under it, and often
  // straight onto the mic.
  exhale(len, v, near, ex, delay) {
    const atk = 0.06 + 0.08 * Math.random(), fall = 2.2 + 1.6 * Math.random();
    const curve = this.shape(len, (k) => (k < atk ? Math.sin(k / atk * Math.PI / 2) : Math.exp(-(k - atk) * fall))
      * (k > 0.75 ? (1 - k) / 0.25 : 1));
    const m = 0.92 + 0.16 * Math.random();
    this.huff({
      delay, len, peak: v, curve, glide: 0.92 + 0.05 * Math.random(), body: 0.5,
      formants: [[480 * m, 1.3, 1], [1050 * m, 1.6, 0.55], [1800 * m, 2, 0.2]],
      voice: Math.random() < 0.1 + 0.3 * near + 0.1 * ex ? { type: 'sawtooth', f: 140 + 50 * Math.random(), f2: 0.85, amount: 0.06 + 0.08 * Math.random() } : null,
    });
    if (Math.random() < 0.3 + 0.3 * ex) {   // breath blowing on the mic
      this.burst({ dest: this.lungs, brown: true, f: 140 + 100 * Math.random(), a: 0.015, d: 0.1 + 0.1 * Math.random(), peak: (0.05 + 0.1 * Math.random()) * v, delay });
    }
  }
  // an envelope (0..1 over the breath, `fn` of its fraction) as a curve to set a gain by, never
  // quite smooth: air through a mouth is rough
  shape(len, fn) {
    const n = Math.max(8, Math.ceil(len * 120)), c = new Float32Array(n);
    let rough = 0;
    for (let i = 0; i < n; i++) {
      rough += (Math.random() - 0.5 - rough) * 0.6;
      c[i] = Math.max(0, fn(i / (n - 1)) * (1 + 0.3 * rough));
    }
    c[n - 1] = 0;
    return c;
  }
  // One breath: pink noise (and with o.voice a throat) through the mouth's broad resonances
  // (o.formants: [f, q, gain]), which move by o.glide over it, with o.body of it straight through,
  // shaped by o.curve to o.peak, into `lungs`.
  huff(o) {
    if (!this.awake) return;
    const ctx = this.ctx, t = ctx.currentTime + (o.delay || 0), end = t + o.len;
    const src = ctx.createBufferSource(); src.buffer = this.pink; src.loop = true;
    const env = ctx.createGain(); env.gain.value = 0;
    env.gain.setValueCurveAtTime(o.curve.map((e) => e * o.peak), t, o.len);
    env.connect(this.lungs);
    const direct = ctx.createGain(); direct.gain.value = o.body || 0;
    src.connect(direct); direct.connect(env);
    let voice = null, wob = null;
    if (o.voice) {
      voice = ctx.createOscillator(); voice.type = o.voice.type;
      voice.frequency.setValueAtTime(o.voice.f, t); voice.frequency.exponentialRampToValueAtTime(o.voice.f * o.voice.f2, end);
      wob = ctx.createOscillator(); wob.frequency.value = 5 + 4 * Math.random();   // it shakes
      const depth = ctx.createGain(); depth.gain.value = 25 + 30 * Math.random();
      wob.connect(depth); depth.connect(voice.detune);
    }
    const vg = ctx.createGain(); vg.gain.value = o.voice ? o.voice.amount : 0;
    if (voice) voice.connect(vg);
    for (const [f, q, g] of o.formants) {
      const bp = filter(ctx, 'bandpass', f, q);
      bp.frequency.setValueAtTime(f, t); bp.frequency.linearRampToValueAtTime(f * o.glide, end);
      const gg = ctx.createGain(); gg.gain.value = g;
      src.connect(bp); if (voice) vg.connect(bp);
      bp.connect(gg); gg.connect(env);
    }
    this.once(src, env);
    src.start(t, Math.random() * 2); src.stop(end + 0.05);
    for (const n of [voice, wob]) if (n) { n.start(t); n.stop(end + 0.05); }
  }
  // the recording stops: everything goes at once, and only tape hiss is left
  cut() {
    this.soaked.dry();
    if (!this.ctx) return;
    const ctx = this.ctx, now = ctx.currentTime;
    this.dead = true;
    for (const p of [this.master.gain, this.bodyOut.gain]) {
      p.cancelScheduledValues(now);
      p.setValueAtTime(p.value, now);
      p.linearRampToValueAtTime(0, now + 0.012);
    }
    const src = ctx.createBufferSource(); src.buffer = this.white; src.loop = true;
    const f = filter(ctx, 'highpass', 1800);
    const g = ctx.createGain(); g.gain.value = 0;
    g.gain.setValueAtTime(0.05, now + 0.012); g.gain.exponentialRampToValueAtTime(0.004, now + 0.5);
    src.connect(f); f.connect(g); g.connect(this.tape.input); src.start(now);
    this.hiss = { src, g };
  }
  // the next tape starts
  restore() {
    this.dead = this.ended = false; this.fear = 0; this.panT = 0;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.tape.floor.gain.cancelScheduledValues(now); this.tape.floor.gain.setTargetAtTime(1, now, .1);
    if (this.hiss) { const h = this.hiss; h.g.gain.cancelScheduledValues(now); h.g.gain.setTargetAtTime(0, now, 0.1); h.src.stop(now + 1); this.hiss = null; }
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0.9, now + 0.4, 0.8);
    this.bodyOut.gain.cancelScheduledValues(now);
    this.bodyOut.gain.setTargetAtTime(0.9, now + 0.4, 0.8);
    glide(this.muffle.frequency, 20000, now, 0.1);
  }
  // a button on the deck pressed (PLAY, PAUSE, or one it refuses): the plastic key, then the
  // mechanism behind it. Heard however the tape is doing (deck.js)
  button() { this.deck.press(); }
  // ... and what it does where a tape ends (ending.js `events`)
  deckDoes(ev) {
    if (ev.type === 'button') this.deck.press(); else if (ev.type === 'rewind') this.deck.rewind(ev.s); else if (ev.type === 'clunk') this.deck.clunk();
    else if (ev.type === 'cease') this.ceased();
  }
  // the recording has stopped: not a sound of it, nor of the tape, which has nothing on it
  ceased() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const p of [this.master.gain, this.bodyOut.gain, this.tape.floor.gain]) { p.cancelScheduledValues(now); p.setTargetAtTime(0, now, .08); }
  }
  // The tape stops where it is, in the middle of whatever is to be heard; and goes on from there, with the same note, the same tail and the same waits. The
  // heads come off it first and go down on it last (LIFT), or it would click; asleep it is once they are off (`watch`), a few hundredths of a second later.
  // (A page that is hidden, or a telephone, puts it to sleep the same way, and without that: they do not wait)
  suspend(on) {
    const { ctx } = this;
    this.paused = on;
    if (!ctx) return;
    const now = ctx.currentTime, g = this.heads.gain, asleep = ctx.state !== 'running' && !this.offline;
    if (on) {
      g.setTargetAtTime(0, now, LIFT); this.lifted = now + 6 * LIFT; this.held = wall();
      soon(() => this.settle(), 7 * LIFT);   // (or it goes on as long as a slow frame does)
      if (asleep) ctx.suspend().catch(() => {});   // (it may have been about to wake)
    } else {
      if (asleep) { g.cancelScheduledValues(now); g.setValueAtTime(0, now); }
      g.setTargetAtTime(1, now, LIFT);
      this.wake(true);
    }
  }
  settle() {
    const { ctx } = this;
    if (this.paused && !this.offline && ctx?.state === 'running' && (ctx.currentTime >= this.lifted || wall() - this.held > .4)) ctx.suspend().catch(() => {});
  }
  // silent: it has been already (boarding.js), and nothing comes back but the tape
  end(silent) {
    if (!this.ctx) return;
    this.quietHands();
    this.ended = true;
    const now = this.ctx.currentTime;
    glide(this.muffle.frequency, 20000, now, 0.1);
    if (this.amb) { this.amb.cueOn.set(silent ? 0 : 0.5, now, silent ? 0.1 : 1.5); this.amb.cueAt.aim(0, now, 1); }
    this.master.gain.setTargetAtTime(0, silent ? now : now + 5, silent ? 0.4 : 3.5);
    this.bodyOut.gain.setTargetAtTime(0, now, 0.5);
    this.tape.fade(now + 5, 3.5);
  }
  // Every frame of footage: the tape runs (slip: the picture's tracking slip, post.slip; chase:
  // how hard a chase is, 0 when there is none; lost: the picture lost to snow, post.lost), and
  // while the camcorder is recording its auto level listens to the mic and rides the gain. It holds
  // while caught or finished, or the silence would wind it all the way up.
  record(dt, slip, chase = 0, lost = 0) {
    if (!this.awake) return;
    this.tape.update(dt, slip, chase, lost);
    if (this.dead || this.ended || dt <= 0) return;
    const b = this.earBuf;
    this.ear.getFloatTimeDomainData(b);
    let sum = 0;
    for (let i = 0; i < b.length; i++) sum += b[i] * b[i];
    this.heard = Math.sqrt(sum / b.length);   // RMS at the mic
    // (a filter or the compressor that has once had to do with no number at all never gives another sound: everything new)
    if (!Number.isFinite(this.heard)) { if (++this.clock.bad > 5) this.rebuild(); return; }
    this.clock.bad = 0;
    glide(this.mic.gain, alcStep(this.alc, this.heard, dt), this.ctx.currentTime, 0.015);
  }
}
