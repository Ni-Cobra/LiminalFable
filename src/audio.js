// Everything you hear is synthesised: tube hum that follows the light, room tone, footsteps per
// surface, swimming, water, far-off events, a faint tune from somewhere else, the mall's music
// coming down from its ceiling speakers, and the pull of the exit (a drone from the pit, a chord
// from the stair, a motor from the escalator, the tune from the house).
// The thing that hunts you has its own voice (voice.js); what is here of it is your own breath,
// panting right at the mic while it is after you.
// The dive and bubbles reach you directly through the body bus, bypassing the muffling.
// All of it is heard as the tape kept it: the camcorder's auto level, then the tape and the deck
// (recording.js). What has a place of its own, a room or something happening in one, is in roomtone.js.

import { footfall, SHOE_RATE } from './footsteps.js';
import { Tape, Mic, alcStep } from './recording.js';
import { RoomTone } from './roomtone.js';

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

export class GameAudio {
  constructor() {
    this.ctx = null; this.level = -1; this.pending = null;
    this.amb = null; this.t = 0;
    this.nextEvent = 8; this.nextDrip = 2; this.nextTune = 45; this.clack = 0; this.nextHome = 1; this.nextBox = 0; this.throb = 0;
    this.tuneFront = Math.random() * 2 - 1;   // the far-off tune is always somewhere off that way
    this.flickWas = 1; this.ended = false; this.dead = false;
    this.panT = 0; this.fear = 0; this.hiss = null;
    this.alc = { g: 1, hold: 0 }; this.paused = false;
    this.rooms = new RoomTone(this); this.hushed = 0;   // (what is somewhere, and not all round)
  }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = (this.ctx = new AC());
    this.master = ctx.createGain(); this.master.gain.value = 0;
    this.muffle = ctx.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 20000;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.01; comp.release.value = 0.3;
    // The little electret in the case. Retain enough bass for the
    // distant exit cues and stereo direction even on a narrow recording.
    const low = ctx.createBiquadFilter(); low.type = 'highpass'; low.frequency.value = 36; low.Q.value = -3;
    const presence = ctx.createBiquadFilter(); presence.type = 'peaking'; presence.frequency.value = 2750;
    presence.Q.value = .8; presence.gain.value = 2.4;
    const top = ctx.createBiquadFilter(); top.type = 'lowpass'; top.frequency.value = 9700; top.Q.value = -3;
    const preamp = ctx.createWaveShaper();
    preamp.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i - 512) / 400) / 1.28);
    // the camcorder's auto level rides this gain from what the mic hears (record())
    this.mic = ctx.createGain();
    this.master.connect(low).connect(presence).connect(top).connect(this.mic).connect(preamp).connect(this.muffle);
    this.ear = ctx.createAnalyser(); this.ear.fftSize = 2048; this.earBuf = new Float32Array(2048);
    top.connect(this.ear);
    // and everything goes onto the tape, and comes back off it
    this.tape = new Tape(ctx);
    this.muffle.connect(comp); comp.connect(this.tape.input); this.tape.output.connect(ctx.destination);
    // the deck's own buttons, in the room with you: not on the tape, so not muted by its pause
    this.deckOut = ctx.createGain(); this.deckOut.gain.value = 0.6; this.deckOut.connect(ctx.destination);
    // your own body (under water): close, dull, and not behind the water the way the rest is
    this.body = ctx.createGain();
    const blp = ctx.createBiquadFilter(); blp.type = 'lowpass'; blp.frequency.value = 1400; blp.Q.value = 0.5;
    this.bodyOut = ctx.createGain(); this.bodyOut.gain.value = 0.9;
    this.body.connect(blp); blp.connect(this.bodyOut); this.bodyOut.connect(comp);
    this.dry = ctx.createGain(); this.dry.connect(this.master);
    this.send = ctx.createGain();
    this.conv = ctx.createConvolver();
    this.wet = ctx.createGain(); this.wet.gain.value = 0.3;
    this.send.connect(this.conv); this.conv.connect(this.wet); this.wet.connect(this.master);
    const sr = ctx.sampleRate;
    this.white = ctx.createBuffer(1, sr * 3, sr);
    this.brown = ctx.createBuffer(1, sr * 5, sr);
    const w = this.white.getChannelData(0), b = this.brown.getChannelData(0);
    for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;
    let acc = 0;
    for (let i = 0; i < b.length; i++) { acc = (acc + 0.02 * (Math.random() * 2 - 1)) / 1.02; b[i] = acc * 3.5; }
    // pink (equal energy per octave): breath has body, where white noise is only hiss
    this.pink = ctx.createBuffer(1, sr * 3, sr);
    const pk = this.pink.getChannelData(0);
    let p0 = 0, p1 = 0, p2 = 0, ppeak = 1e-6;
    for (let i = 0; i < pk.length; i++) {
      const r = Math.random() * 2 - 1;
      p0 = 0.99765 * p0 + r * 0.099046; p1 = 0.963 * p1 + r * 0.2965164; p2 = 0.57 * p2 + r * 1.0526913;
      pk[i] = p0 + p1 + p2 + r * 0.1848; ppeak = Math.max(ppeak, Math.abs(pk[i]));
    }
    for (let i = 0; i < pk.length; i++) pk[i] /= ppeak;
    // the operator's breath goes in here: dull (it reaches the mic round the side of the case, from
    // a mouth not quite in front of it), with the boom of a mic held that close
    this.lungs = ctx.createGain();
    const lhp = ctx.createBiquadFilter(); lhp.type = 'highpass'; lhp.frequency.value = 80; lhp.Q.value = 0.5;
    const dull = ctx.createBiquadFilter(); dull.type = 'lowpass'; dull.frequency.value = 1300; dull.Q.value = 0.5;
    const boom = ctx.createBiquadFilter(); boom.type = 'lowshelf'; boom.frequency.value = 250; boom.gain.value = 4;
    this.lungs.connect(lhp).connect(dull).connect(boom).connect(this.master);
    this.ir = [this.makeIR(1.1, 2.6, 0.35), this.makeIR(4.2, 1.8, 0.9), this.makeIR(3.2, 2.0, 0.7), this.makeIR(3.0, 2.2, 0.55), this.makeIR(2.4, 2.6, 0.45), this.makeIR(2.2, 2.3, 0.5)];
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
    this.wind = this.loop(this.white, 'bandpass', 500, 0.7, 0, this.master);
    this.rumble = this.loop(this.brown, 'lowpass', 320, 0.5, 0, this.master);
    this.scrape = this.loop(this.white, 'bandpass', 400, 0.8, 0, this.master);
    this.barrel = this.loop(this.brown, 'bandpass', 150, 2.2, 0, this.master);
    this.rattle = this.loop(this.white, 'bandpass', 1150, 1.6, 0, this.master);
    this.master.gain.setTargetAtTime(0.9, ctx.currentTime, 0.8);
    if (this.pending !== null) this.setLevel(this.pending);
  }
  // one channel: the room reaches one mic (two decorrelated channels would lose 3 dB in the mono mix)
  makeIR(len, pow, bright) {
    const ctx = this.ctx, sr = ctx.sampleRate, n = Math.floor(len * sr);
    const buf = ctx.createBuffer(1, n, sr);
    for (let ch = 0; ch < 1; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const k = bright * (1 - t * 0.85) + 0.03;        // tail gets darker
        lp += ((Math.random() * 2 - 1) - lp) * k;
        d[i] = lp * Math.pow(1 - t, pow) * (i < 300 ? i / 300 : 1);
      }
    }
    return buf;
  }
  // looping noise through a filter into a gain; returns handles
  loop(buf, type, f, q, gain, dest) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    src.loopStart = 0; src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(fl); fl.connect(g); g.connect(dest);
    src.start(ctx.currentTime, Math.random() * 2);
    return { src, filter: fl, gain: g };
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
  setLevel(level) {
    this.pending = level;
    if (!this.ctx) return;
    this.quietHands();
    const ctx = this.ctx, now = ctx.currentTime;
    if (this.amb) {
      const old = this.amb;
      old.out.gain.setTargetAtTime(0, now, 0.4);
      setTimeout(() => { for (const s of old.srcs) { try { s.stop(); } catch (e) { /* already stopped */ } } old.out.disconnect(); if (old.deep) this.send.disconnect(old.deep); }, 2500);
    }
    this.level = level;
    this.conv.buffer = this.ir[level];
    const top = ctx.createGain(); top.gain.value = 0; top.gain.setTargetAtTime(1, now + 0.3, 1.2);
    top.connect(this.dry);
    // everything the building does by itself goes through one gain, and what it sends to the reverb through
    // another: they stop when it does (happenings.js `still`). The way out does not
    const out = ctx.createGain(); out.connect(top);
    const rs = ctx.createGain(); rs.connect(this.send);
    const A = (this.amb = { out: top, srcs: [], bed: out, bedSend: rs });
    this.rooms.clear(); this.hushed = 0;
    const keep = (h) => { A.srcs.push(h.src); return h; };
    // exit cue bus, heard through the mic from wherever the exit is (update() aims it)
    A.cue = ctx.createGain(); A.cue.gain.value = 0;
    A.cueMic = new Mic(ctx);
    A.cue.connect(A.cueMic.input); A.cueMic.output.connect(top);
    const cueSend = ctx.createGain(); cueSend.gain.value = [0.5, 1.1, 0.9, 0.7, 0.7, 0.9][level]; A.cueMic.output.connect(cueSend); cueSend.connect(this.send);
    // failing tube buzz
    A.buzz = ctx.createGain(); A.buzz.gain.value = 0;
    const bz = ctx.createBiquadFilter(); bz.type = 'bandpass'; bz.frequency.value = 2100; bz.Q.value = 2.5;
    keep(this.osc('square', 120, 1, bz)); bz.connect(A.buzz); A.buzz.connect(out);

    if (level === 0) {
      A.hum = ctx.createGain(); A.hum.gain.value = 0; A.hum.connect(out);
      const hs = ctx.createGain(); hs.gain.value = 0.35; A.hum.connect(hs); hs.connect(rs);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 520; lp.connect(A.hum);
      keep(this.osc('sawtooth', 120, 0.035, lp)); keep(this.osc('sawtooth', 120.4, 0.02, lp));
      keep(this.osc('sine', 60, 0.07, A.hum)); keep(this.osc('sine', 180.2, 0.012, A.hum));
      const fizz = keep(this.loop(this.white, 'bandpass', 3400, 1.2, 0.5, ctx.createGain()));
      const am = ctx.createGain(); am.gain.value = 0.5; fizz.gain.disconnect(); fizz.gain.connect(am);
      const amo = keep(this.osc('sine', 120, 0.5, am.gain));
      const fg = ctx.createGain(); fg.gain.value = 0.02; am.connect(fg); fg.connect(A.hum);
      void amo;
      keep(this.loop(this.brown, 'lowpass', 150, 0.4, 0.5, out));
      keep(this.loop(this.white, 'bandpass', 2200, 0.3, 0.0035, out));
      // the stairs between the sections: a longer echo than any of the rooms has (update() lets it in)
      A.deep = ctx.createGain(); A.deep.gain.value = 0; this.send.connect(A.deep);
      const well = ctx.createConvolver(); well.buffer = this.makeIR(2.9, 1.9, 0.5); A.deep.connect(well); well.connect(top);
      // the pit: a very low chord and air moving somewhere below, coming up in slow throbs
      // (update() swells and lets go of A.pulse)
      A.pulse = ctx.createGain(); A.pulse.gain.value = 0.04; A.pulse.connect(A.cue);
      const cl = ctx.createBiquadFilter(); cl.type = 'lowpass'; cl.frequency.value = 120; cl.connect(A.pulse);
      keep(this.osc('sawtooth', 36.71, 0.5, cl)); keep(this.osc('sawtooth', 36.95, 0.4, cl)); keep(this.osc('sine', 55, 0.35, cl));
      keep(this.osc('sine', 77.8, 0.12, A.pulse));
      const howl = keep(this.loop(this.white, 'bandpass', 230, 7, 0.35, A.pulse));
      keep(this.osc('sine', 0.08, 70, howl.filter.frequency));
      keep(this.loop(this.brown, 'lowpass', 70, 0.5, 0.9, A.pulse));
    } else if (level === 1) {
      // the room tone, as if heard through more tile and more water: low, soft and far off
      const bed = ctx.createBiquadFilter(); bed.type = 'lowpass'; bed.frequency.value = 650; bed.Q.value = 0.3;
      const bg = ctx.createGain(); bg.gain.value = 0.55; bed.connect(bg); bg.connect(out);
      const bs = ctx.createGain(); bs.gain.value = 0.45; bed.connect(bs); bs.connect(rs);
      keep(this.loop(this.brown, 'lowpass', 170, 0.4, 0.15, bed));
      keep(this.loop(this.white, 'bandpass', 900, 0.4, 0.0012, bed));
      keep(this.osc('sine', 49, 0.015, bed)); keep(this.osc('sine', 98.3, 0.003, bed));
      // water moving against tile, round a corner or two
      A.water = ctx.createGain(); A.water.gain.value = 0;
      const wlp = ctx.createBiquadFilter(); wlp.type = 'lowpass'; wlp.frequency.value = 1500; wlp.Q.value = 0.4;
      const wg = ctx.createGain(); wg.gain.value = 0.55; A.water.connect(wlp); wlp.connect(wg); wg.connect(out);
      const ws = ctx.createGain(); ws.gain.value = 0.5; wlp.connect(ws); ws.connect(rs);
      const mk = (f, q, base, r1, r2) => {
        const h = keep(this.loop(this.white, 'bandpass', f, q, base, A.water));
        keep(this.osc('sine', r1, base * 0.7, h.gain.gain)); keep(this.osc('sine', r2, base * 0.5, h.gain.gain));
        keep(this.osc('sine', r1 * 0.37, f * 0.25, h.filter.frequency));
      };
      mk(620, 0.9, 0.5, 0.17, 0.41); mk(1900, 1.4, 0.2, 0.29, 0.73);
      // water falling into water, somewhere you could turn to: a roar low down, and the hiss of it breaking up
      const P = (A.pour = { mic: new Mic(ctx) });
      P.out = ctx.createGain(); P.out.gain.value = 0; P.out.connect(P.mic.input); P.mic.output.connect(out);
      const ps = ctx.createGain(); ps.gain.value = .55; P.out.connect(ps); ps.connect(rs);
      P.low = keep(this.loop(this.brown, 'bandpass', 260, .5, .9, P.out));
      P.mid = keep(this.loop(this.white, 'bandpass', 900, .5, .16, P.out));
      P.hiss = keep(this.loop(this.white, 'highpass', 3000, .4, .05, P.out));
      keep(this.osc('sine', .31, .03, P.mid.gain.gain)); keep(this.osc('sine', .77, .02, P.hiss.gain.gain));
      // the light at the bottom of the exit pool: a wide, bright, slowly breathing chord coming up out of the water
      const hs = ctx.createBiquadFilter(); hs.type = 'lowpass'; hs.frequency.value = 3200; hs.connect(A.cue);
      [146.83, 220, 293.66, 369.99, 440, 659.25, 880].forEach((f, i) => {
        const g = ctx.createGain(); g.gain.value = 0.09 / (1 + i * 0.25); g.connect(hs);
        keep(this.osc('sine', f, 1, g)); keep(this.osc('sine', f * 1.003 + 0.3, 0.8, g));
        keep(this.osc('sine', 0.07 + i * 0.043, 0.05 / (1 + i * 0.25), g.gain));
      });
      keep(this.loop(this.white, 'bandpass', 5200, 3, 0.012, A.cue));
    } else if (level === 2) {
      // air handling: a wide, soft hush that never changes
      const tone = ctx.createGain(); tone.gain.value = 1; tone.connect(out); tone.connect(rs);
      keep(this.loop(this.brown, 'lowpass', 300, 0.4, 0.2, tone));
      keep(this.loop(this.white, 'bandpass', 800, 0.3, 0.0045, tone));
      keep(this.loop(this.white, 'highpass', 6000, 0.3, 0.0009, tone));
      // the lights: a thin mains hum
      A.hum = ctx.createGain(); A.hum.gain.value = 0; A.hum.connect(out);
      keep(this.osc('sine', 100, 0.02, A.hum)); keep(this.osc('sine', 200.3, 0.005, A.hum)); keep(this.osc('sine', 50, 0.028, A.hum));
      // the music: through a cheap ceiling speaker (no bass, a honk in the middle), muffled by
      // walls in the shops (update() sets both), and a long reverb of its own: it is far off
      const M = (A.music = { t: ctx.currentTime + 4, n: Math.floor(Math.random() * CHORDS.length) });
      M.bus = ctx.createGain(); M.bus.gain.value = 1;
      const spk = ctx.createBiquadFilter(); spk.type = 'highpass'; spk.frequency.value = 340; spk.Q.value = 0.8;
      const cone = ctx.createBiquadFilter(); cone.type = 'peaking'; cone.frequency.value = 1400; cone.Q.value = 1.1; cone.gain.value = 6;
      M.lp = ctx.createBiquadFilter(); M.lp.type = 'lowpass'; M.lp.frequency.value = 900; M.lp.Q.value = 0.6;
      M.out = ctx.createGain(); M.out.gain.value = 0;
      M.bus.connect(spk); spk.connect(cone); cone.connect(M.lp); M.lp.connect(M.out);
      const near = ctx.createGain(); near.gain.value = 0.25; M.out.connect(near); near.connect(out);
      const hall = ctx.createConvolver(); hall.buffer = this.makeIR(5.5, 1.5, 0.45);
      const far = ctx.createGain(); far.gain.value = 1.1; M.out.connect(hall); hall.connect(far); far.connect(out);
      // (and an atrium has it for everything else: your steps come back from the galleries)
      A.deep = ctx.createGain(); A.deep.gain.value = 0; this.send.connect(A.deep); A.deep.connect(hall);
      // a tape played too often: the pitch wanders, slowly and not quite evenly
      M.wow = ctx.createGain(); M.wow.gain.value = 1;
      keep(this.osc('sine', 0.29, 7, M.wow)); keep(this.osc('sine', 0.067, 13, M.wow));
      // the one escalator still running: motor and belt (update() adds the steps passing the comb)
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 190; lp.connect(A.cue);
      keep(this.osc('sawtooth', 49.6, 0.42, lp)); keep(this.osc('sawtooth', 99.5, 0.2, lp)); keep(this.osc('sine', 24.8, 0.3, A.cue));
      const belt = keep(this.loop(this.white, 'bandpass', 420, 4, 0.2, A.cue));
      keep(this.osc('sine', 2.33, 60, belt.filter.frequency));
      keep(this.loop(this.brown, 'lowpass', 90, 0.5, 0.6, A.cue));
    } else if (level === 3) {
      // a sports hall after hours: big fans somewhere in the roof that nobody turned off, their two
      // motors never quite in step, and the air they push coming down a long way off
      const hall = ctx.createGain(); hall.gain.value = 1; hall.connect(out); hall.connect(rs);
      keep(this.loop(this.brown, 'lowpass', 210, 0.4, 0.24, hall));
      const draught = keep(this.loop(this.white, 'bandpass', 620, 0.35, 0.0036, hall));
      keep(this.osc('sine', 0.061, 170, draught.filter.frequency));
      const fan = ctx.createBiquadFilter(); fan.type = 'lowpass'; fan.frequency.value = 160; fan.connect(hall);
      keep(this.osc('triangle', 43.6, 0.02, fan)); keep(this.osc('triangle', 43.93, 0.016, fan));
      // the high-bay lamps: a hard mains hum with an edge to it
      A.hum = ctx.createGain(); A.hum.gain.value = 0; A.hum.connect(out);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 950; lp.connect(A.hum);
      keep(this.osc('sawtooth', 100, 0.014, lp)); keep(this.osc('sine', 200.4, 0.008, A.hum)); keep(this.osc('sine', 50, 0.02, A.hum));
      this.home(A, keep);
    } else if (level === 5) {
      // the blowers that keep things inflated, in some other hall, and one of them with a bad bearing; the
      // air of a big soft room, which takes the edge off everything
      const hall = ctx.createGain(); hall.gain.value = 1; hall.connect(out); hall.connect(rs);
      keep(this.loop(this.brown, 'lowpass', 240, 0.4, 0.2, hall));
      const blow = keep(this.loop(this.white, 'bandpass', 410, 0.6, 0.0052, hall));
      keep(this.osc('sine', 0.083, 60, blow.filter.frequency));
      const motor = ctx.createBiquadFilter(); motor.type = 'lowpass'; motor.frequency.value = 330; motor.connect(hall);
      keep(this.osc('triangle', 73.4, 0.012, motor)); keep(this.osc('triangle', 74.1, 0.009, motor));
      const whine = keep(this.osc('sine', 587, 0.0009, hall)); keep(this.osc('sine', 0.21, 5, whine.src.frequency));
      A.hum = ctx.createGain(); A.hum.gain.value = 0; A.hum.connect(out);
      keep(this.osc('sine', 100, 0.017, A.hum)); keep(this.osc('sine', 200.3, 0.005, A.hum));
      // the way out: a musical box, going round somewhere down in a tube of plastic, and the breath of the tube
      const pipe = ctx.createBiquadFilter(); pipe.type = 'peaking'; pipe.frequency.value = 920; pipe.Q.value = 2.2; pipe.gain.value = 9;
      const mouth = ctx.createBiquadFilter(); mouth.type = 'lowpass'; mouth.frequency.value = 3400; pipe.connect(mouth); mouth.connect(A.cue);
      const slap = ctx.createDelay(.2), again = ctx.createGain(); slap.delayTime.value = .064; again.gain.value = .46; mouth.connect(slap); slap.connect(again); again.connect(slap); again.connect(A.cue);
      A.box = ctx.createGain(); A.box.gain.value = 1; A.box.connect(pipe);
      const draught = keep(this.loop(this.white, 'bandpass', 178, 9, 0.5, A.cue));
      keep(this.osc('sine', 0.11, 22, draught.filter.frequency));
      keep(this.osc('sine', 89, 0.05, A.cue)); keep(this.osc('sine', 133.7, 0.022, A.cue));
      this.nextBox = 0;
    } else {
      // night air, indoors
      keep(this.loop(this.brown, 'lowpass', 110, 0.5, 0.3, out));
      const air = ctx.createGain(); air.gain.value = 1; air.connect(out); air.connect(rs);
      keep(this.loop(this.white, 'bandpass', 500, 0.3, 0.0022, air));
      // crickets, or a recording of crickets: two voices that never quite line up
      const cricket = (f, rate, slow, where) => {
        const fast = ctx.createGain(); fast.gain.value = 0.5; keep(this.osc('square', rate, 0.5, fast.gain));
        const gate = ctx.createGain(); gate.gain.value = 0.5; keep(this.osc('square', slow, 0.5, gate.gain));
        const p = ctx.createGain(); p.gain.value = where;   // (how near: they are all round, not anywhere)
        keep(this.osc('sine', f, 0.0028, fast)); fast.connect(gate); gate.connect(p); p.connect(air);
      };
      cricket(4350, 15.5, 0.43, 0.6); cricket(4720, 13.2, 0.29, 0.65); cricket(3980, 17, 0.19, 0.9);
      // street lights: a ballast buzz that follows them
      A.hum = ctx.createGain(); A.hum.gain.value = 0; A.hum.connect(out);
      const bl = ctx.createBiquadFilter(); bl.type = 'lowpass'; bl.frequency.value = 800; bl.connect(A.hum);
      keep(this.osc('sawtooth', 100, 0.016, bl)); keep(this.osc('sine', 50, 0.03, A.hum));
      this.home(A, keep);
    }
  }
  // the house (the last level's way out): a warm, steady chord (update() plays the tune over it)
  home(A, keep) {
    const ctx = this.ctx, hp = ctx.createBiquadFilter(); hp.type = 'lowpass'; hp.frequency.value = 1400; hp.connect(A.cue);
    [130.81, 196, 261.63, 329.63].forEach((f, i) => {
      const g = ctx.createGain(); g.gain.value = 0.07 / (1 + i * 0.35); g.connect(hp);
      keep(this.osc('sine', f, 1, g)); keep(this.osc('sine', f * 1.002 + 0.2, 0.7, g));
      keep(this.osc('sine', 0.05 + i * 0.031, 0.03 / (1 + i * 0.35), g.gain));
    });
  }
  // ------------------------------------------------------------------ one-shots
  // Where a one-shot comes from, as the mic hears it: o.front (the cosine off the lens) and o.off
  // (how much that matters) when it has a place. A sound that only says left or right (o.pan) is
  // somewhere off to that side, ahead or behind. Returns the node to feed.
  out(o) {
    const ctx = this.ctx, m = new Mic(ctx), pan = Math.max(-1, Math.min(1, o.pan || 0));
    if (o.front !== undefined) m.aim(o.front, o.off ?? 1);
    else m.aim((Math.random() < 0.5 ? -1 : 1) * Math.sqrt(1 - pan * pan), Math.min(1, Math.abs(pan) * 1.5));
    const d = ctx.createGain(); d.gain.value = o.dry ?? 1; m.output.connect(d); d.connect(this.dry);
    const s = ctx.createGain(); s.gain.value = o.send ?? 0.3; m.output.connect(s); s.connect(this.send);
    return m.input;
  }
  burst(o) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + (o.delay || 0);
    const src = ctx.createBufferSource(); src.buffer = o.brown ? this.brown : this.white; src.loop = true;
    src.playbackRate.value = o.rate || 1;
    const f = ctx.createBiquadFilter(); f.type = o.type || 'lowpass'; f.frequency.setValueAtTime(o.f, t); f.Q.value = o.q || 0.7;
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + o.a + o.d);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.peak), t + o.a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.a + o.d);
    src.connect(f); f.connect(g); g.connect(o.dest || this.out(o));
    src.start(t, Math.random() * 2); src.stop(t + o.a + o.d + 0.05);
  }
  // noise that stays as loud as it is for `d` seconds
  held(o) {
    const ctx = this.ctx, t = ctx.currentTime + (o.delay || 0), src = ctx.createBufferSource(); src.buffer = this.white; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = o.type; f.frequency.value = o.f; f.Q.value = o.q || .7;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.peak, t + .02); g.gain.setValueAtTime(o.peak, t + o.d); g.gain.linearRampToValueAtTime(0, t + o.d + .01);
    src.connect(f).connect(g).connect(o.dest); src.start(t); src.stop(t + o.d + .05);
  }
  tone(o) {
    if (!this.ctx) return;
    const ctx = this.ctx, t = ctx.currentTime + (o.delay || 0);
    const src = ctx.createOscillator(); src.type = o.type || 'sine';
    src.frequency.setValueAtTime(o.f, t);
    if (o.f2) src.frequency.exponentialRampToValueAtTime(o.f2, t + (o.ft || o.a + o.d));
    if (o.wow) { const l = ctx.createOscillator(); l.frequency.value = 0.7; const lg = ctx.createGain(); lg.gain.value = o.wow; l.connect(lg); lg.connect(src.detune); l.start(t); l.stop(t + o.a + o.d + 0.1); }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.peak), t + o.a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.a + o.d);
    let head = g;
    if (o.lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; g.connect(f); head = f; }
    src.connect(g); head.connect(o.dest || this.out(o));
    src.start(t); src.stop(t + o.a + o.d + 0.05);
  }
  // Do not leave a rub or a breath hanging when simulation stops.
  quietHands() {
    if (!this.ctx) return;
    for (const h of [this.rub, this.sleeve, this.breathing, this.scrape, this.barrel, this.rattle]) h.gain.gain.setTargetAtTime(0, this.ctx.currentTime, .05);
    this.gripT = 0;
  }
  handling(dt, rig, player) {
    if (!this.ctx || this.dead || this.ended) return;
    if (rig.rest?.hold === 1) { this.quietHands(); return; }
    const now = this.ctx.currentTime;
    const { turn, brake, gait, effort, impact } = rig;
    const pull = Math.min(1, rig.rub + .48 * turn + .38 * brake);
    this.rub.gain.gain.setTargetAtTime(.052 * pull, now, .045);
    this.rub.filter.frequency.setTargetAtTime(92 + 72 * pull, now, .07);
    // (and falling, the air tears at the sleeves and the mic)
    const fall = player.grounded || player.swimming ? 0 : Math.max(0, Math.min(1, (-player.vy - 4) / 18));
    this.sleeve.gain.gain.setTargetAtTime(.011 * pull + .002 * gait + .05 * fall, now, .074);
    this.sleeve.filter.frequency.setTargetAtTime(800 + 900 * pull + 500 * fall, now, .1);

    // Air past the mic after a run. Move with the operator's chest.
    // In the pool the player's own breath and dive events take over; in a chase, the panting.
    const air = Math.sin(rig.breath);
    const exertion = player.swimming || player.under ? 0 : effort * effort * Math.max(0, 1 - 2.5 * this.fear);
    this.breathing.gain.gain.setTargetAtTime(.025 * exertion * air * air, now, .06);
    this.breathing.filter.frequency.setTargetAtTime(air < 0 ? 1360 : 640, now, .09);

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
  step(kind, run, left, depth, force = 1) {
    if (!this.ctx) return;
    const pan = left ? -.115 : .115;
    const deep = kind === 'water' ? Math.min(1, depth / .8) : 0;
    const src = this.ctx.createBufferSource();
    src.buffer = this.ctx.createBuffer(1, SHOE_RATE * .4, SHOE_RATE);
    const send = footfall(src.buffer.getChannelData(0), kind, run, left, force * (1 - .88 * deep));
    src.connect(this.out({ pan, dry: 1, send }));
    src.start();
    if (kind === 'water') {
      // The tile disappears under the splash as the water deepens.
      const v = force * (.58 + .42 * deep);
      this.burst({ type: 'bandpass', f: 500 + Math.random() * 700, f2: 1500 + Math.random() * 900, q: .8, a: .012, d: .22 + deep * .2, peak: .16 * v, pan, send: .7 });
      this.burst({ type: 'highpass', f: 2600, q: .5, a: .02, d: .14, peak: .035 * v, pan: -pan, send: .6, delay: .04 });
      this.tone({ f: 190 + Math.random() * 90, f2: 90, a: .008, d: .12, peak: .07 * v * (.4 + deep), pan, send: .4 });
    }
  }
  land(v, kind) {
    const k = Math.min(1, v / 14);
    this.step(kind, true, false, 0, .7 + 1.25 * k);
    this.tone({ f: 70, f2: 34, a: .004, d: .35, peak: .38 * k, send: .6 });
    // a real drop: the knees and then both hands go down, everything they carry with them, and the breath
    // is knocked out of them
    const h = Math.min(1, (v - 5.5) / 11);
    if (h <= 0) return;
    const soft = kind === 'carpet' || kind === 'mat' || kind === 'grass';
    this.tone({ f: 52, f2: 27, a: .004, d: .3 + .35 * h, peak: .3 * h, send: .8, delay: .012 });
    for (const pan of [-.2, .2]) this.burst({ type: 'bandpass', f: soft ? 420 : 1100 + 300 * Math.random(), f2: soft ? 200 : 520, q: .8, a: .003, d: .07, peak: (soft ? .1 : .13) * h, pan, send: .5, delay: .08 + .05 * Math.random() });
    this.burst({ dest: this.master, type: 'bandpass', f: 620, f2: 1300, q: .8, a: .02, d: .16 + .14 * h, peak: .05 * h, delay: .03 });
    this.exhale(.22 + .3 * h, .06 + .1 * h, 0, 0, .03);
    if (h > .4) this.breath(true);
  }
  splash(v) {
    const k = Math.min(1, v / 9);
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
  setDown() {
    this.burst({ dest: this.master, brown: true, f: 420, f2: 90, a: .002, d: .23, peak: .33 });
    this.tone({ f: 345, f2: 156, a: .001, d: .105, peak: .14, send: .55 });
    for (const delay of [.006, .029, .054]) this.burst({ dest: this.master, type: 'bandpass',
      f: 2450, f2: 1250, q: 1.8, a: .001, d: .055, peak: .135*Math.exp(-32*delay), delay });
    // Heave a knee onto the edge while the case is still on the floor.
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
    const soft = kind === 'carpet' || kind === 'mat' || kind === 'grass';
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
  // hauling yourself out: a sheet of water runs off you, then it drips for a while
  climbOut() {
    this.burst({ type: 'bandpass', f: 700, f2: 1800, q: 0.6, a: 0.05, d: 0.9, peak: 0.065, send: 0.6 });
    this.burst({ type: 'lowpass', f: 500, f2: 200, a: 0.02, d: 0.3, peak: 0.05, send: 0.3 });   // your weight on the edge
    this.burst({ type: 'highpass', f: 2600, a: 0.1, d: 1.2, peak: 0.016, send: 0.7, delay: 0.2 });
    for (let i = 0; i < 14; i++) {
      const f = 1400 + Math.random() * 1800;
      this.tone({ f, f2: f * 0.6, ft: 0.07, a: 0.002, d: 0.08, peak: 0.004 + Math.random() * 0.01, pan: Math.random() * 0.8 - 0.4, dry: 0.8, send: 0.9, delay: 0.4 + Math.pow(Math.random(), 1.6) * 3.5 });
    }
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
  tock(v, delay = 0, pan = Math.random() * 1.2 - .6) {
    const f = 560 + Math.random() * 620;
    this.tone({ type: 'triangle', f, f2: f * .82, a: .001, d: .035 + Math.random() * .03, peak: .02 * v, pan, send: .5, lp: 2600, delay });
    this.burst({ type: 'bandpass', f: 1700 + Math.random() * 1500, q: 1.6, a: .001, d: .014, peak: .022 * v, pan, send: .35, delay });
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
    for (let i = 0, n = 16 + Math.round(46 * k); i < n; i++) this.tock((.4 + .9 * Math.random()) * (.5 + .6 * k), .02 + (.5 + 1.5 * k) * Math.random() ** 1.7);
  }
  bottom(v) {   // the floor of the pit, through a metre of them
    this.burst({ brown: true, f: 210, f2: 80, a: .01, d: .26, peak: Math.min(.3, .06 * v), send: .3 });
  }
  heave(v, left) {
    this.burst({ type: 'bandpass', f: 1050, f2: 1450, q: 1, a: .07, d: .24, peak: .06 * v, pan: left ? -.2 : .2, send: .25 });
    for (let i = 0; i < 9; i++) this.tock(.3 + .4 * Math.random(), .4 * Math.random());
    this.breath(true);
  }
  ballsOut() {
    this.burst({ type: 'bandpass', f: 700, f2: 1200, q: .8, a: .14, d: .5, peak: .05, send: .3 });
    this.burst({ brown: true, f: 240, f2: 110, a: .03, d: .3, peak: .14, delay: .35, send: .3 });
    for (let i = 0; i < 12; i++) this.tock(.3 + .4 * Math.random(), .1 + .9 * Math.random());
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
  slideOut(v) { this.burst({ type: 'bandpass', f: 900, f2: 380, q: .7, a: .01, d: .25, peak: .03 * Math.min(2, v / 3), send: .5 }); }
  // A few bars wound out of a musical box that wants winding: it slows, and stops in the middle, and goes on.
  // Returns how long it lasts.
  musicBox(dest) {
    const sc = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66], n = 9 + Math.floor(Math.random() * 9);
    let t = .1, i = 2 + Math.floor(Math.random() * 3), gap = .26 + Math.random() * .05;
    for (let k = 0; k < n; k++) {
      i = Math.max(0, Math.min(sc.length - 1, i + Math.floor(Math.random() * 5) - 2));
      const f = sc[i] * .994;
      this.tone({ dest, f, a: .002, d: 1.5, peak: .11, delay: t });
      this.tone({ dest, f: f * 2.98, a: .001, d: .34, peak: .035, delay: t });
      this.tone({ dest, f: f * 5.42, a: .001, d: .1, peak: .016, delay: t });
      if (k % 4 === 0) this.tone({ dest, f: f / 2, a: .003, d: 1.8, peak: .06, delay: t });
      gap *= 1.03;
      t += gap * [1, 1, 1, 2][Math.floor(Math.random() * 4)];
    }
    return t;
  }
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
  event() {
    const far = () => Math.random() * 1.8 - 0.9, r = Math.random();
    if (this.level === 0) {
      if (r < 0.3) {          // something heavy, far away
        this.tone({ f: 58 + Math.random() * 14, f2: 34, a: 0.01, d: 1.1, peak: 0.16, pan: far(), dry: 0.3, send: 1.4 });
        this.burst({ brown: true, f: 240, a: 0.01, d: 0.5, peak: 0.25, pan: far(), dry: 0.2, send: 1.2 });
      } else if (r < 0.55) {  // steps? knocks? evenly spaced, behind a wall
        const n = 3 + Math.floor(Math.random() * 4), p = far(), gap = 0.5 + Math.random() * 0.25;
        for (let i = 0; i < n; i++) {
          this.burst({ f: 260, a: 0.005, d: 0.09, peak: 0.035, pan: p, dry: 0.15, send: 1.2, delay: i * gap });
          this.tone({ f: 84, f2: 60, a: 0.004, d: 0.07, peak: 0.03, pan: p, dry: 0.15, send: 1.2, delay: i * gap });
        }
      } else if (r < 0.75) {  // a duct breathing out
        this.burst({ type: 'bandpass', f: 420, f2: 300, q: 2.2, a: 1.6, d: 3.5, peak: 0.03, pan: far(), dry: 0.5, send: 1 });
      } else if (r < 0.9) {   // metal settling
        const f = 290 + Math.random() * 120;
        this.tone({ type: 'triangle', f, f2: f * 1.12, a: 0.25, d: 1.0, peak: 0.01, pan: far(), dry: 0.2, send: 1.5, lp: 1200 });
      } else {                // ballast dropping out for a second
        this.tone({ type: 'sawtooth', f: 120, f2: 96, a: 0.05, d: 1.8, peak: 0.012, pan: far(), dry: 0.4, send: 1, lp: 700 });
      }
    } else if (this.level === 2) {
      if (r < 0.31) {         // a shutter moving in its guides
        const n = 5 + Math.floor(Math.random() * 6), p = far();
        for (let i = 0; i < n; i++) this.burst({ type: 'bandpass', f: 1200 + Math.random() * 1500, q: 2, a: 0.002, d: 0.05, peak: 0.018, pan: p, dry: 0.1, send: 1.5, delay: i * (0.05 + Math.random() * 0.05) });
      } else if (r < 0.59) {  // a fire door, floors away
        this.tone({ f: 62 + Math.random() * 14, f2: 36, a: 0.01, d: 1.0, peak: 0.13, pan: far(), dry: 0.2, send: 1.5 });
        this.burst({ brown: true, f: 300, a: 0.01, d: 0.4, peak: 0.2, pan: far(), dry: 0.15, send: 1.3 });
      } else if (r < 0.8) {   // one wheel of something
        const f = 880 + Math.random() * 300;
        this.tone({ type: 'triangle', f, f2: f * 1.2, a: 0.12, d: 0.5, peak: 0.005, pan: far(), dry: 0.1, send: 1.6, lp: 2400 });
      } else {                // the air handling shifting down
        this.burst({ type: 'bandpass', f: 340, f2: 220, q: 1.8, a: 2.0, d: 4.0, peak: 0.03, pan: far(), dry: 0.5, send: 1 });
      }
    } else if (this.level === 3) {
      if (r < 0.26) {         // a ball, let go of somewhere, bouncing itself out
        const p = far(), f = 88 + Math.random() * 50;
        let t = 0, gap = 0.62 + Math.random() * 0.25, v = 1;
        while (gap > 0.045) {
          this.tone({ f, f2: f * 0.7, a: 0.003, d: 0.11, peak: 0.075 * v, pan: p, dry: 0.12, send: 1.5, delay: t });
          this.burst({ type: 'bandpass', f: 620, q: 1.6, a: 0.002, d: 0.05, peak: 0.022 * v, pan: p, dry: 0.1, send: 1.4, delay: t });
          t += gap; gap *= 0.79; v *= 0.82;
        }
      } else if (r < 0.44) {  // a loaded bar put down, floors away, and its plates settling
        const p = far();
        this.tone({ f: 54 + Math.random() * 12, f2: 33, a: 0.006, d: 1.0, peak: 0.17, pan: p, dry: 0.2, send: 1.4 });
        for (let i = 0; i < 4; i++) for (const [f, k] of [[611, 1], [1407, 0.5], [2290, 0.25]]) this.tone({ f: f * (0.98 + Math.random() * 0.04), a: 0.002, d: 0.5, peak: 0.011 * k * Math.pow(0.6, i), pan: p, dry: 0.08, send: 1.7, delay: 0.02 + i * (0.09 + Math.random() * 0.03) });
      } else if (r < 0.62) {  // one shoe turning on a court: two or three squeaks, then nothing
        const p = far(), n = 1 + Math.floor(Math.random() * 3);
        for (let i = 0; i < n; i++) {
          const f = 1500 + Math.random() * 700;
          this.tone({ type: 'triangle', f, f2: f * 1.25, a: 0.02, d: 0.09, peak: 0.008, pan: p, dry: 0.08, send: 1.7, lp: 3200, delay: i * (0.28 + Math.random() * 0.3) });
        }
      } else if (r < 0.78) {  // a locker door
        const p = far();
        this.burst({ type: 'bandpass', f: 520, q: 1.4, a: 0.002, d: 0.16, peak: 0.07, pan: p, dry: 0.12, send: 1.5 });
        this.tone({ type: 'triangle', f: 214, f2: 196, a: 0.003, d: 0.42, peak: 0.02, pan: p, dry: 0.1, send: 1.6, lp: 1300 });
        this.burst({ type: 'bandpass', f: 1900, q: 3, a: 0.002, d: 0.04, peak: 0.018, pan: p, dry: 0.08, send: 1.5, delay: 0.07 });
      } else if (r < 0.88) {  // a whistle, once
        const p = far(), f = 2350 + Math.random() * 200;
        this.tone({ f, a: 0.02, d: 0.34, peak: 0.0055, pan: p, dry: 0.05, send: 1.8 });
        this.tone({ f: f * 1.021, a: 0.02, d: 0.34, peak: 0.0045, pan: p, dry: 0.05, send: 1.8 });
      } else {                // the end of something: the scoreboard's horn, through a lot of doors
        const p = far();
        for (const f of [233, 294, 349.5]) this.tone({ type: 'sawtooth', f, a: 0.03, d: 1.9, peak: 0.011, pan: p, dry: 0.1, send: 1.5, lp: 620 });
      }
    } else if (this.level === 5) {
      const p = far();
      if (r < 0.24) {         // balls, a great many, let go of all at once somewhere
        for (let i = 0; i < 46; i++) { const t = 2.6 * Math.random() ** 1.6, f = 520 + Math.random() * 500; this.tone({ type: 'triangle', f, f2: f * .8, a: .002, d: .05, peak: .006 * (1 - t / 3.4), pan: p, dry: .1, send: 1.4, lp: 1900, delay: t }); }
        this.burst({ type: 'bandpass', f: 900, f2: 600, q: .7, a: .2, d: 2.2, peak: .012, pan: p, dry: .1, send: 1.4 });
      } else if (r < 0.42) {  // somebody coming down a slide, and nobody getting up at the end of it
        this.burst({ brown: true, type: 'bandpass', f: 180, f2: 320, q: 1.4, a: 1.5, d: .5, peak: .12, pan: p, dry: .12, send: 1.4 });
        for (let i = 0; i < 5; i++) this.tone({ f: 120, f2: 90, a: .003, d: .1, peak: .035, pan: p, dry: .1, send: 1.4, delay: .3 + i * .28 - i * i * .02 });
        this.tone({ f: 66, f2: 40, a: .006, d: .6, peak: .11, pan: p, dry: .15, send: 1.3, delay: 1.75 });
      } else if (r < 0.58) {  // a balloon going
        this.burst({ f: 2600, a: .001, d: .05, peak: .1, pan: p, dry: .1, send: 1.8 });
        this.tone({ f: 190, f2: 70, a: .001, d: .09, peak: .08, pan: p, dry: .1, send: 1.6 });
      } else if (r < 0.76) {  // a ride that takes a coin, running down: half a bar, flat
        [392, 493.9, 587.3, 493.9, 392, 440].slice(0, 3 + Math.floor(Math.random() * 4)).forEach((f, i) => this.tone({ type: 'square', f: f * (1 - .012 * i * i), a: .02, d: .3, peak: .0035, pan: p, dry: .08, send: 1.7, lp: 1100, delay: i * (.24 + .03 * i), wow: 20 }));
      } else if (r < 0.9) {   // something soft falling over
        this.burst({ brown: true, f: 170, f2: 80, a: .02, d: .5, peak: .24, pan: p, dry: .2, send: 1.1 });
        this.burst({ type: 'bandpass', f: 520, q: .7, a: .04, d: .4, peak: .012, pan: p, dry: .1, send: 1.2, delay: .05 });
      } else {                // a spring, rocking, not for long
        for (let i = 0; i < 7; i++) { const f = i & 1 ? 610 : 545; this.tone({ type: 'triangle', f, f2: f * 1.1, a: .06, d: .16, peak: .006 * (1 - i / 9), pan: p, dry: .08, send: 1.6, lp: 1800, delay: i * .47 }); }
      }
    } else if (this.level === 4) {
      if (r < 0.3) {          // a car, a few streets over, that never comes round the corner
        const p = far();
        this.burst({ brown: true, f: 170, f2: 330, a: 3.2, d: 5.0, peak: 0.09, pan: p, dry: 0.5, send: 0.7 });
        this.burst({ type: 'bandpass', f: 800, f2: 1300, q: 0.5, a: 3.2, d: 4.5, peak: 0.005, pan: p, dry: 0.5, send: 0.7 });
      } else if (r < 0.5) {   // a sprinkler
        const n = 8 + Math.floor(Math.random() * 8), p = far();
        for (let i = 0; i < n; i++) this.burst({ type: 'highpass', f: 3200, a: 0.002, d: 0.045, peak: 0.011, pan: p, dry: 0.4, send: 0.5, delay: i * 0.17 });
      } else if (r < 0.68) {  // a gate
        const p = far();
        this.tone({ type: 'triangle', f: 190, f2: 120, a: 0.004, d: 0.5, peak: 0.02, pan: p, dry: 0.3, send: 1.0, lp: 900 });
        this.burst({ type: 'bandpass', f: 700, q: 1.5, a: 0.003, d: 0.12, peak: 0.03, pan: p, dry: 0.3, send: 1.0 });
      } else if (r < 0.88) {  // air moving through the hall
        this.burst({ type: 'bandpass', f: 300, f2: 520, q: 1.5, a: 2.5, d: 4.0, peak: 0.03, pan: far(), dry: 0.6, send: 0.6 });
      } else {                // a door closing, indoors
        this.tone({ f: 92, f2: 50, a: 0.006, d: 0.35, peak: 0.07, pan: far(), dry: 0.3, send: 0.9 });
        this.burst({ f: 320, a: 0.004, d: 0.1, peak: 0.04, pan: far(), dry: 0.3, send: 0.9 });
      }
    } else {
      if (r < 0.35) {
        this.tone({ f: 380 + Math.random() * 120, f2: 170, a: 0.006, d: 0.3, peak: 0.05, pan: far(), dry: 0.2, send: 1.6 });
        this.burst({ type: 'bandpass', f: 1700, q: 0.8, a: 0.01, d: 0.4, peak: 0.02, pan: far(), dry: 0.1, send: 1.5 });
      } else if (r < 0.6) {   // pipe
        this.tone({ f: 74, f2: 55, a: 1.2, d: 3.2, peak: 0.05, pan: far(), dry: 0.4, send: 1.2 });
      } else if (r < 0.8) {   // something metal, a long way through the halls
        const p = far();
        for (const [f, k] of [[523, 1], [1318, 0.5], [2093, 0.3], [3410, 0.15]]) this.tone({ f: f * (0.98 + Math.random() * 0.04), a: 0.002, d: 1.8, peak: 0.012 * k, pan: p, dry: 0.1, send: 1.8 });
      } else {
        this.burst({ type: 'bandpass', f: 300, f2: 1800, q: 0.6, a: 0.03, d: 1.3, peak: 0.03, pan: far(), dry: 0.1, send: 1.8 });
      }
    }
  }
  drip() {
    const f = 1300 + Math.random() * 1500, p = Math.random() * 1.6 - 0.8, v = 0.01 + Math.random() * 0.028;
    this.tone({ f, f2: f * 0.55, ft: 0.08, a: 0.002, d: 0.11, peak: v, pan: p, dry: 0.3, send: 1.2 });
    if (Math.random() < 0.35) this.tone({ f: f * 1.2, f2: f * 0.7, ft: 0.07, a: 0.002, d: 0.09, peak: v * 0.6, pan: p, dry: 0.3, send: 1.2, delay: 0.13 + Math.random() * 0.1 });
  }
  // A few bars of something cheerful. On level 0 it is heard through too many walls; on the last
  // level it is given a destination (the exit cue) and plays clearly: this is where it came from.
  tune(dest) {
    const sc = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33];
    let i = 2 + Math.floor(Math.random() * 3), t = 0;
    const n = 14 + Math.floor(Math.random() * 12);
    const o = dest ? { dest, peak: 0.13, lp: 2400, wow: 5 } : { front: this.tuneFront, off: 0.6, dry: 0.12, send: 1.5, peak: 0.011, lp: 650, wow: 14 };
    for (let k = 0; k < n; k++) {
      i = Math.max(0, Math.min(sc.length - 1, i + Math.floor(Math.random() * 5) - 2));
      const d = [0.45, 0.45, 0.9, 0.9, 1.35][Math.floor(Math.random() * 5)];
      this.tone({ ...o, type: 'triangle', f: sc[i], a: 0.06, d: d + 0.5, delay: t });
      if (k % 4 === 0) this.tone({ ...o, type: 'sine', f: sc[i] / 2, a: 0.08, d: 1.6, peak: o.peak * 0.8, lp: o.lp * 0.6, delay: t });
      t += d;
    }
    return t;
  }
  // ------------------------------------------------------------------ per-frame
  update(dt, s) {
    if (!this.ctx || !this.amb || this.ended || this.dead) return;
    const ctx = this.ctx, now = ctx.currentTime, A = this.amb;
    const set = (p, v, tc = 0.25) => p.setTargetAtTime(v, now, tc);
    // exit cue: louder as you approach it, and full and clear when the camera faces it (the mic
    // points where the lens does); close to it, it is all round you
    const lv = this.level;
    const cv = Math.max(0, 1 - s.exitDist / (lv === 0 ? 75 : 60));
    const cg = cv * cv * [1.7, 0.55, 0.6, 0.75, 0.75, 1.0][lv];   // (the pit's is loud, but only in its throbs)
    const near = Math.min(1, s.exitDist / 4);
    set(A.cue.gain, cg, 0.4);
    // the rooms that have a sound of their own, and what is happening in them
    this.rooms.update(dt, s.rooms, s.what);
    if (A.deep) set(A.deep.gain, lv === 0 ? 0.3 * (s.rooms?.shaft?.v || 0) : 0.42 * (s.rooms?.atrium?.v || 0), 0.6);
    const hush = s.hush || 0;
    if (hush !== this.hushed) {
      this.hushed = hush;
      set(A.bed.gain, 1 - hush, hush ? 0.05 : 0.7); set(A.bedSend.gain, 1 - hush, hush ? 0.05 : 0.7);
      if (!hush && this.fear < 0.05) this.burst({ brown: true, f: 190, f2: 90, a: 0.01, d: 0.5, peak: 0.16, dry: 0.4, send: 1.1 });   // something large, starting
    }
    A.cueMic.aim(s.exitFront, near, now, 0.12);
    if (A.hum) set(A.hum.gain, 0.15 + 0.85 * s.lightAmt, 0.5);
    if (A.water) set(A.water.gain, 0.05 + 0.4 * s.waterNear + (s.swim ? 0.2 : 0), 0.6);   // in it, it laps round you
    if (A.pour) {
      const p = s.pour, v = p ? p.v : 0;
      set(A.pour.out.gain, .34 * v, .5);
      if (p) {
        A.pour.mic.aim(p.front, Math.min(1, p.d / 4), now, .15);
        set(A.pour.low.filter.frequency, 190 + 420 / (1 + p.h), .4);   // (the further it falls, the deeper)
        set(A.pour.hiss.gain.gain, .015 + .06 * Math.max(0, 1 - p.d / 11), .4);   // (and only close to is there any top to it)
      }
    }
    set(A.buzz.gain, s.flickNear * (s.flick > 0.5 ? 0.012 : 0.0), 0.01);
    if (s.flickNear > 0.05 && (s.flick > 0.5) !== (this.flickWas > 0.5)) this.tick(s.flickNear);
    this.flickWas = s.flick;
    // under water everything is muffled (a little, with your ears at the surface as you swim)
    // (and under balls, by degrees)
    set(this.muffle.frequency, s.under ? 380 : s.swim ? 7000 : s.buried ? 700 + 19300 * (1 - s.buried) ** 3 : 20000, s.under || s.buried ? 0.08 : 0.015);
    // the seat of your trousers on plastic: a roar in a tube, a hiss in the open; balls shoved aside as you wade
    const ride = Math.min(1, (s.slide || 0) / 7);
    set(this.scrape.gain.gain, ride * ride * (s.tube ? .3 : .16) + (s.brake ? .05 : 0), .06);
    set(this.scrape.filter.frequency, (s.tube ? 230 : 640) + 520 * ride + (s.brake ? 500 : 0), .08);
    set(this.barrel.gain.gain, s.tube ? .34 * ride : 0, .08);
    set(this.barrel.filter.frequency, 120 + 90 * ride, .1);
    set(this.rattle.gain.gain, Math.min(.05, .05 * (s.wade || 0)), .09);
    set(this.rumble.gain.gain, s.under ? 0.5 : 0, 0.15);
    const fs = Math.max(0, s.fall - 5) / 25;
    set(this.wind.gain.gain, Math.min(1, fs * fs) * 0.5, 0.2);
    set(this.wind.filter.frequency, 380 + s.fall * 40, 0.2);
    const wet = lv === 0 ? Math.min(0.75, 0.16 + 0.07 * Math.max(0, s.roomH - 2.6))
      : lv === 1 ? Math.min(1.1, 0.55 + 0.07 * Math.max(0, s.roomH - 3))
      : lv === 2 ? Math.min(1.0, 0.38 + 0.06 * Math.max(0, s.roomH - 3))
      : lv === 3 ? Math.min(1.0, 0.3 + 0.065 * Math.max(0, s.roomH - 2.6))
      : lv === 5 ? Math.min(0.95, 0.2 + 0.075 * Math.max(0, s.roomH - 2))
      : s.roomH < 5 ? 0.34 : 0.2;   // the estate: rooms ring a little, the street hardly at all
    set(this.wet.gain, wet, 1.0);
    if (!s.held) this.nextEvent -= dt;   // (nothing far off while something is happening)
    if (this.nextEvent <= 0) { this.event(); this.nextEvent = [9, 7, 10, 8, 9, 8][lv] + Math.random() * [24, 16, 22, 18, 20, 20][lv]; }
    if (lv === 1) { this.nextDrip -= dt; if (this.nextDrip <= 0) { this.drip(); this.nextDrip = 0.6 + Math.random() * 4.5; } }
    if (lv === 0) { this.nextTune -= dt; if (this.nextTune <= 0) { this.tune(); this.nextTune = 75 + Math.random() * 90; } }
    if (A.pulse) {   // the pit throbs: a quick swell, a slower fall, nearly nothing, about every 1.2 s
      this.throb -= dt;
      if (this.throb <= 0) {
        this.throb = 1.15 + Math.random() * 0.15;
        const g = A.pulse.gain;
        g.cancelScheduledValues(now);
        g.setTargetAtTime(1, now, 0.05);
        g.setTargetAtTime(0.04, now + 0.3, 0.2);
      }
    }
    if (lv === 2) {   // steps of the running escalator going over the comb, as loud as its motor
      this.clack -= dt;
      if (this.clack <= 0) {
        this.clack = 0.43;
        if (cg > 0.004) {
          this.burst({ type: 'bandpass', f: 1500, q: 3, a: 0.002, d: 0.05, peak: 0.22 * cg, front: s.exitFront, off: near, send: 0.9 });
          this.tone({ f: 94, f2: 68, a: 0.004, d: 0.09, peak: 0.3 * cg, front: s.exitFront, off: near, send: 0.6 });
        }
      }
    }
    if (A.box) { this.nextBox -= dt; if (this.nextBox <= 0) this.nextBox = this.musicBox(A.box) + .5; }
    if (lv === 3 || lv === 4) { this.nextHome -= dt; if (this.nextHome <= 0) this.nextHome = this.tune(A.cue) + 1.5 + Math.random() * 3; }
    if (A.music) {   // clear only out in the hallways; in a shop it comes through the wall; it stops for a chase
      const m = s.music || 0, calm = Math.max(0, 1 - this.fear * 1.6) * (s.pa ? 0.12 : 1);
      set(A.music.out.gain, (0.035 + 0.2 * Math.pow(m, 1.3)) * calm, s.pa ? 0.15 : 0.9);
      set(A.music.lp.frequency, 420 + 2700 * Math.pow(m, 1.5), 0.7);
      this.muzak(A.music, now);
    }
  }
  // schedule the music a little ahead: a chord every eight beats
  muzak(M, now) {
    if (M.t < now - 1) M.t = now + 0.5;   // the page was asleep
    while (M.t < now + 0.8) {
      const [bass, chord] = CHORDS[M.n % CHORDS.length], t = M.t;
      M.n++; M.t += BEAT * 8;
      if (Math.random() < 0.06) continue;   // a bar where the tape drops out
      for (const m of chord) this.mnote(M, 'pad', midi(m), t, BEAT * 8, 0.035);
      chord.forEach((m, k) => this.mnote(M, 'ep', midi(m), t + k * 0.03, BEAT * 3.2, 0.05));
      chord.forEach((m, k) => this.mnote(M, 'ep', midi(m), t + BEAT * 3.5 + k * 0.02, BEAT * 2.6, 0.03));
      this.mnote(M, 'bass', midi(bass + 12), t, BEAT * 3, 0.09);
      this.mnote(M, 'bass', midi(bass + 12), t + BEAT * 4, BEAT * 3, 0.07);
      if (Math.random() < 0.45) {   // a few notes of a tune
        let i = Math.floor(Math.random() * MELODY.length), tt = t + BEAT * (1 + Math.floor(Math.random() * 3));
        for (let k = 2 + Math.floor(Math.random() * 4); k > 0 && tt < t + BEAT * 7.5; k--) {
          this.mnote(M, 'mel', midi(MELODY[i]), tt, BEAT * 2, 0.045);
          i = Math.max(0, Math.min(MELODY.length - 1, i + Math.floor(Math.random() * 5) - 2));
          tt += BEAT * [1, 1, 1.5, 2][Math.floor(Math.random() * 4)];
        }
      }
    }
  }
  // one note of it: 'ep' (a bell-ish FM piano), 'pad' (two detuned triangles, slow), 'bass', 'mel'
  mnote(M, kind, f, t, dur, v) {
    const ctx = this.ctx, g = ctx.createGain(), oscs = [];
    const osc = (type, fr) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = fr; M.wow.connect(o.detune); oscs.push(o); return o; };
    g.gain.setValueAtTime(0.0001, t);
    let end = t + dur;
    if (kind === 'pad') {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; lp.connect(g);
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
    if (!this.ctx || this.dead || this.ended || this.paused || !air || L < 0.04) { this.panT = Math.min(this.panT, 0.3); return; }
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
    if (!this.ctx) return;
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
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q;
      bp.frequency.setValueAtTime(f, t); bp.frequency.linearRampToValueAtTime(f * o.glide, end);
      const gg = ctx.createGain(); gg.gain.value = g;
      src.connect(bp); if (voice) vg.connect(bp);
      bp.connect(gg); gg.connect(env);
    }
    src.start(t, Math.random() * 2); src.stop(end + 0.05);
    for (const n of [voice, wob]) if (n) { n.start(t); n.stop(end + 0.05); }
  }
  // the recording stops: everything goes at once, and only tape hiss is left
  cut() {
    if (!this.ctx) return;
    const ctx = this.ctx, now = ctx.currentTime;
    this.dead = true;
    for (const p of [this.master.gain, this.bodyOut.gain]) {
      p.cancelScheduledValues(now);
      p.setValueAtTime(p.value, now);
      p.linearRampToValueAtTime(0, now + 0.012);
    }
    const src = ctx.createBufferSource(); src.buffer = this.white; src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 1800;
    const g = ctx.createGain(); g.gain.value = 0;
    g.gain.setValueAtTime(0.05, now + 0.012); g.gain.exponentialRampToValueAtTime(0.004, now + 0.5);
    src.connect(f); f.connect(g); g.connect(this.tape.input); src.start(now);
    this.hiss = { src, g };
  }
  // the next tape starts
  restore() {
    this.dead = false; this.fear = 0; this.panT = 0;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.hiss) { const h = this.hiss; h.g.gain.cancelScheduledValues(now); h.g.gain.setTargetAtTime(0, now, 0.1); h.src.stop(now + 1); this.hiss = null; }
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setTargetAtTime(0.9, now + 0.4, 0.8);
    this.bodyOut.gain.cancelScheduledValues(now);
    this.bodyOut.gain.setTargetAtTime(0.9, now + 0.4, 0.8);
    this.muffle.frequency.setTargetAtTime(20000, now, 0.1);
  }
  duck(v, tc = 0.6) { if (this.ctx) this.dry.gain.setTargetAtTime(v, this.ctx.currentTime, tc); }
  // a button on the deck pressed (PLAY, PAUSE, or one it refuses): the plastic key, then the
  // mechanism behind it. Heard however the tape is doing
  button() {
    if (!this.ctx) return;
    const dest = this.deckOut;
    this.burst({ type: 'bandpass', f: 3200 + Math.random() * 600, q: 1.6, a: 0.001, d: 0.012, peak: 0.5, dest });
    this.tone({ type: 'triangle', f: 1900, f2: 1500, a: 0.001, d: 0.01, peak: 0.08, dest });
    this.burst({ type: 'bandpass', f: 900, q: 1.2, a: 0.002, d: 0.05, peak: 0.28, dest, delay: 0.045 });
    this.tone({ f: 130, f2: 70, a: 0.003, d: 0.09, peak: 0.3, dest, delay: 0.045 });
  }
  // paused: almost silent. hard: back at once, no fade
  suspend(on, hard = false) {
    if (!this.ctx || this.ended || this.dead) return;
    this.paused = on; this.tape.pause(on);
    if (on) this.quietHands();
    const now = this.ctx.currentTime;
    for (const g of [this.master.gain, this.bodyOut.gain]) {
      if (hard && !on) { g.cancelScheduledValues(now); g.setValueAtTime(0.9, now); }
      else g.setTargetAtTime(on ? 0.12 : 0.9, now, 0.3);
    }
  }
  end() {
    if (!this.ctx) return;
    this.quietHands();
    this.ended = true;
    const now = this.ctx.currentTime;
    this.muffle.frequency.setTargetAtTime(20000, now, 0.1);
    if (this.amb) { this.amb.cue.gain.setTargetAtTime(0.5, now, 1.5); this.amb.cueMic.aim(1, 0, now, 1); }
    this.master.gain.setTargetAtTime(0, now + 5, 3.5);
    this.bodyOut.gain.setTargetAtTime(0, now, 0.5);
    this.tape.fade(now + 5, 3.5);
  }
  // Every frame, playing or not: the tape runs (slip: the picture's tracking slip, post.slip; chase:
  // how hard a chase is, 0 when there is none; lost: the picture lost to snow, post.lost), and
  // while the camcorder is recording its auto level listens to the mic and rides the gain. It holds
  // while paused, caught or finished, or the silence would wind it all the way up.
  record(dt, slip, chase = 0, lost = 0) {
    if (!this.ctx) return;
    this.tape.update(dt, slip, chase, lost);
    if (this.paused || this.dead || this.ended || dt <= 0) return;
    const b = this.earBuf;
    this.ear.getFloatTimeDomainData(b);
    let sum = 0;
    for (let i = 0; i < b.length; i++) sum += b[i] * b[i];
    this.heard = Math.sqrt(sum / b.length);   // RMS at the mic
    this.mic.gain.setTargetAtTime(alcStep(this.alc, this.heard, dt), this.ctx.currentTime, 0.015);
  }
}
