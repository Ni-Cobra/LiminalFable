// The sound of particular places, and of what now and then happens in them. audio.js has what is all round you on a
// level; this has what is somewhere: the projector at the back of a cinema, the compressors behind the menus, the
// draught in a stairwell, the gym on the other side of a wall (which of them are near: places.js), and the telephone, the
// shower, the lights of a hall going out (happenings.js). All of it goes through a Place of its own, so it is heard from where
// it is and stays there as they turn; behind a wall it is dull and small.
import { Place, CENTRE, filter, glide } from './recording.js';

const R = (a, b) => a + (b - a) * Math.random();
const TAU = 2 * Math.PI;

// A second or two of something that goes round and round, written out sample by sample: `hits` [at (s), gain, [[Hz, decay (s), level] ...]].
// What still rings at the end goes on at the beginning, so it never clicks.
export function wheel(rate, seconds, hits) {
  const n = Math.round(rate * seconds), out = new Float32Array(n);
  for (const [at, gain, modes] of hits) for (const [hz, decay, level] of modes) {
    const from = Math.floor(at * rate), len = Math.floor(6 * decay * rate), w = TAU * hz / rate, k = Math.exp(-1 / (decay * rate)), rise = .0006 * rate;
    for (let i = 0, a = gain * level; i < len; i++, a *= k) out[(from + i) % n] += a * Math.sin(w * i) * Math.min(1, i / rise);
  }
  return out;
}

// a: the GameAudio; to: where it all goes; keep(h): keeps what has to be stopped. Each returns { tick(dt, s) } or nothing
export const VOICES = {
  // ---- rooms
  // film that is not there going through a gate twenty-four times a second, a fan, and the lamp house humming
  projector(a, to, keep) {
    const hits = [];
    for (let k = 0; k < 48; k++) { const g = (k % 4 ? .7 : 1) * R(.75, 1.1); hits.push([k / 24, g, [[1730, .0035, 1], [2950, .002, .7], [640, .006, .8]]], [k / 24 + .017, g * .5, [[1240, .003, 1], [410, .007, .7]]]); }
    keep(a.wheelLoop(wheel(24000, 2, hits), 24000, .1, to));
    keep(a.loop(a.brown, 'lowpass', 620, .5, .5, to));
    keep(a.loop(a.white, 'bandpass', 2600, .6, .012, to));
    keep(a.osc('triangle', 119, .05, to)); keep(a.osc('sine', 238.4, .014, to));
  },
  // the cold cupboards behind the counters: two compressors, and a tray on top of one of them. Each goes off by itself, with a shudder, and comes on again
  cooler(a, to, keep) {
    const ctx = a.ctx, both = [[49.3, 1], [58.1, .7]].map(([f, k]) => {
      const g = ctx.createGain(), lp = filter(ctx, 'lowpass', 330); g.gain.value = k; lp.connect(g); g.connect(to);
      keep(a.osc('sawtooth', f, .2, lp)); keep(a.osc('sawtooth', f * 2.007, .13, lp)); keep(a.osc('triangle', f * 5.02, .06, lp));
      return { g, k, on: true, t: R(12, 45) };
    });
    const tray = []; for (let k = 0; k < 37; k++) tray.push([k / 24.65, R(.1, 1) ** 2, [[2210 + 300 * (k % 3), .009, 1], [3480, .005, .5]]]);
    keep(a.wheelLoop(wheel(24000, 37 / 24.65, tray), 24000, .022, both[0].g));
    keep(a.loop(a.brown, 'bandpass', 420, .5, .35, to));
    return { tick(dt, s) { for (const c of both) if ((c.t -= dt) <= 0) {
      c.on = !c.on; c.t = c.on ? R(25, 60) : R(8, 22);
      c.g.gain.setTargetAtTime(c.on ? c.k : 0, ctx.currentTime, c.on ? .25 : .09);
      a.tone({ dest: s.out, f: c.on ? 60 : 74, f2: 34, a: .008, d: .4, peak: .3 }); a.burst({ dest: s.out, type: 'bandpass', f: 900, q: 1.4, a: .003, d: .09, peak: .08, delay: .03 });
    } } };
  },
  // wind under a steel shutter that has never been up, and the slats of it moving
  dock(a, to, keep) {
    const w = keep(a.loop(a.white, 'bandpass', 230, 7, .5, to)); keep(a.osc('sine', .071, 70, w.filter.frequency)); keep(a.osc('sine', .193, .22, w.gain.gain));
    const v = keep(a.loop(a.white, 'bandpass', 470, 12, .2, to)); keep(a.osc('sine', .113, 60, v.filter.frequency)); keep(a.osc('sine', .137, .14, v.gain.gain));
    keep(a.loop(a.brown, 'lowpass', 130, .5, .8, to));
    let t = R(2, 7);
    return { tick(dt, s) { if ((t -= dt) <= 0) { t = R(4, 15); for (let k = 0, n = 3 + Math.floor(R(0, 6)), at = 0; k < n; k++, at += R(.05, .13)) a.burst({ dest: s.out, type: 'bandpass', f: R(700, 1500), q: 3, a: .002, d: .07, peak: R(.03, .12) * (1 - k / (n + 1)), delay: at }); } } };
  },
  // twenty metres of air with galleries round it, and up there a cord tapping on the pole of a banner
  atrium(a, to, keep) {
    keep(a.loop(a.brown, 'bandpass', 170, .5, .55, to));
    const w = keep(a.loop(a.white, 'bandpass', 780, .8, .016, to)); keep(a.osc('sine', .057, 260, w.filter.frequency));
    let t = R(3, 9);
    return { tick(dt, s) { if ((t -= dt) <= 0) { t = R(6, 22); for (let k = 0, n = 2 + Math.floor(R(0, 4)), at = 0; k < n; k++, at += R(.34, .7)) for (const [f, l] of [[1390, 1], [3630, .4]]) a.tone({ dest: s.out, f: f * R(.99, 1.01), a: .002, d: .5, peak: .028 * l * R(.5, 1), delay: at }); } } };
  },
  // a stairwell between two pieces of the building that are not at the same height: the air goes up it
  shaft(a, to, keep) {
    const h = keep(a.loop(a.white, 'bandpass', 148, 9, .75, to)); keep(a.osc('sine', .067, 26, h.filter.frequency)); keep(a.osc('sine', .109, .32, h.gain.gain));
    const q = keep(a.loop(a.white, 'bandpass', 372, 11, .4, to)); keep(a.osc('sine', .083, 40, q.filter.frequency)); keep(a.osc('sine', .149, .26, q.gain.gain));
    keep(a.loop(a.brown, 'lowpass', 85, .5, .3, to));
  },
  // the climbing gym: more air than a building should have in it, and a great many panels on a frame
  gym(a, to, keep) {
    keep(a.loop(a.brown, 'lowpass', 190, .4, .8, to));
    const w = keep(a.loop(a.white, 'bandpass', 430, .7, .1, to)); keep(a.osc('sine', .049, 150, w.filter.frequency));
    keep(a.osc('triangle', 36.4, .1, to));
    let t = R(2, 8);
    return { tick(dt, s) { if ((t -= dt) <= 0) {
      t = R(5, 19);
      const f = R(88, 150), dest = s.out;
      if (Math.random() < .6) { a.tone({ dest, f, f2: f * .75, a: .004, d: .3, peak: .3 }); a.burst({ dest, brown: true, type: 'bandpass', f: 310, q: 1.2, a: .004, d: .16, peak: .4 }); }
      else { a.tone({ dest, type: 'triangle', f: R(210, 330), f2: R(240, 380), a: .3, d: .7, peak: .035, lp: 900 }); a.burst({ dest, type: 'bandpass', f: 520, f2: 760, q: 5, a: .25, d: .6, peak: .1 }); }
    } } };
  },
  // a bird, on a tape, out of a small loudspeaker among the leaves: the same three phrases in the same order, and where the tape ends its hum stops too, and begins
  // again. Whoever recorded it was standing a long way off
  birdsong(a, to, keep) {
    const hiss = keep(a.loop(a.white, 'bandpass', 3100, .6, .012, to)), hum = keep(a.osc('triangle', 100, .02, to));
    const SONG = [[0, 2950, 3500, .09], [.14, 3480, 2900, .12], [.33, 2950, 3520, .09], [.47, 3480, 2900, .12], [2.1, 2400, 2430, .3], [2.5, 2400, 3300, .1], [2.66, 3300, 2500, .1], [2.82, 3300, 2500, .1], [5.2, 2950, 3500, .09], [5.34, 3480, 2900, .12], [5.6, 2150, 2080, .5]];
    let t = 9.4;
    return { tick(dt, s) {
      if ((t += dt) < 11.7) { if (t > 8.6 && t - dt <= 8.6) { hiss.gain.gain.setTargetAtTime(0, a.ctx.currentTime, .02); hum.gain.gain.setTargetAtTime(0, a.ctx.currentTime, .02); a.burst({ dest: s.out, type: 'bandpass', f: 1400, q: 1, a: .001, d: .03, peak: .05 }); } return; }
      t = 0; hiss.gain.gain.setTargetAtTime(.012, a.ctx.currentTime, .08); hum.gain.gain.setTargetAtTime(.02, a.ctx.currentTime, .08);
      for (const [at, f, f2, d] of SONG) { const w = 1 + .012 * Math.sin(at * 2.3); a.tone({ dest: s.out, f: f * w, f2: f2 * w, ft: d, a: .012, d: d + .03, peak: .075, delay: at + .5 }); a.tone({ dest: s.out, f: f * w * .5, f2: f2 * w * .5, ft: d, a: .02, d, peak: .012, delay: at + .56 }); }
    } };
  },
  // a clock with no hands, still going: a slave of some other one, that moves once a second and a little harder every tenth time
  clock(a, to, keep) {
    const hits = []; for (let k = 0; k < 10; k++) { const g = k ? R(.7, .85) : 1.15; hits.push([k + .02, g, [[1980, .004, 1], [3350, .0025, .6], [620, .009, .5]]], [k + .055, g * .4, [[1420, .004, 1], [440, .01, .5]]]); }
    keep(a.wheelLoop(wheel(24000, 10, hits), 24000, .16, to)); keep(a.osc('triangle', 100, .008, to));
  },
  // ---- what happens
  // two gongs and a clapper, on a desk
  bell(a, to, keep) {
    const hits = [], gong = (f) => [[f, .16, 1], [f * 2.41, .09, .5], [f * 3.86, .04, .3], [f * .52, .05, .25]];
    for (let k = 0; k < 20; k++) hits.push([k / 20, R(.8, 1), gong(k & 1 ? 1236 : 1058)]);
    keep(a.wheelLoop(wheel(24000, 1, hits), 24000, .1, to));
    keep(a.loop(a.brown, 'bandpass', 300, 1, .06, to));
  },
  shower(a, to, keep) {
    const g = keep(a.loop(a.white, 'bandpass', 2400, .35, .3, to)); keep(a.osc('sine', .37, .03, g.gain.gain));
    keep(a.loop(a.white, 'bandpass', 640, .8, .11, to)); keep(a.loop(a.brown, 'bandpass', 170, .8, .4, to));
    keep(a.osc('sine', 412, .006, to));   // (the pipe sings)
  },
  treadmill(a, to, keep) {
    const lp = filter(a.ctx, 'lowpass', 520); lp.connect(to);
    const all = [keep(a.osc('sawtooth', 93, .13, lp)), keep(a.osc('sawtooth', 187.4, .06, lp)), keep(a.osc('triangle', 611, .025, lp))], f = [93, 187.4, 611];
    const belt = keep(a.wheelLoop(wheel(24000, 1.31, [[.1, 1, [[128, .03, 1], [340, .014, .8], [980, .005, .5]]], [.74, .3, [[210, .02, 1], [1300, .004, .5]]]]), 24000, .34, to));
    const rub = keep(a.loop(a.white, 'bandpass', 860, .7, .05, to));
    return { tick(dt, s) { const now = a.ctx.currentTime, v = .12 + .88 * (s.speed ?? 1); all.forEach((o, i) => o.src.frequency.setTargetAtTime(f[i] * v, now, .1)); belt.src.playbackRate.setTargetAtTime(v, now, .1); rub.filter.frequency.setTargetAtTime(300 + 560 * v, now, .1); } };
  },
  // a baggage belt: rubber over rollers, a motor under it somewhere, and the seam coming round
  belt(a, to, keep) {
    const hits = []; for (let k = 0; k < 26; k++) hits.push([k / 13, R(.5, 1), [[96, .02, 1], [R(180, 240), .012, .6], [R(700, 1100), .004, .25]]]);
    hits.push([.31, 2.6, [[74, .05, 1], [310, .02, .5]]], [.37, 1.6, [[88, .04, 1], [420, .012, .5]]]);
    keep(a.wheelLoop(wheel(24000, 2, hits), 24000, .2, to));
    keep(a.loop(a.brown, 'lowpass', 210, .5, .75, to)); keep(a.loop(a.white, 'bandpass', 640, .7, .022, to));
    const lp = filter(a.ctx, 'lowpass', 420); lp.connect(to);
    keep(a.osc('sawtooth', 49.6, .09, lp)); keep(a.osc('triangle', 148.9, .05, lp));
    let t = R(2, 8);
    return { tick(dt, s) { if ((t -= dt) <= 0) { t = R(5, 17); const f = R(1900, 2700); a.tone({ dest: s.out, type: 'triangle', f, f2: f * R(.9, 1.15), a: .05, d: R(.12, .5), peak: .012, lp: 3200 }); } } };   // (a roller that wants oil)
  },
  // a moving walkway: a hum, the pallets going under the comb, a handrail that drags
  walkway(a, to, keep) {
    const hits = []; for (let k = 0; k < 8; k++) hits.push([k / 4 + R(0, .01), 1, [[1250, .003, .5], [530, .007, .7], [165, .012, .8]]]);
    keep(a.wheelLoop(wheel(24000, 2, hits), 24000, .11, to));
    keep(a.loop(a.brown, 'bandpass', 150, .6, .6, to)); keep(a.osc('triangle', 97.6, .05, to)); keep(a.osc('sine', 195.6, .025, to));
    const rub = keep(a.loop(a.white, 'bandpass', 900, 1.2, .012, to)); keep(a.osc('sine', .31, .007, rub.gain.gain));
  },
  // four small hard wheels over a joint in the stone every metre, in pairs
  wheels(a, to, keep) {
    const hits = []; for (let k = 0; k < 4; k++) for (const [d, g] of [[0, 1], [.025, .7], [.36, .9], [.385, .6]]) hits.push([k * .95 + .1 + d, g * R(.8, 1), [[410, .012, 1], [1130, .006, .6], [2300, .003, .3]]]);
    keep(a.wheelLoop(wheel(24000, 3.8, hits), 24000, .22, to));
    keep(a.loop(a.brown, 'bandpass', 520, .8, .7, to)); keep(a.loop(a.white, 'bandpass', 1700, .9, .03, to));
  },
  // a train in a tunnel, coming: first the rails, thin and high, then the air it pushes, then wheels over the joints, faster than they should be
  train(a, to, keep) {
    const sing = keep(a.loop(a.white, 'bandpass', 3150, 26, .5, to)), two = keep(a.loop(a.white, 'bandpass', 4720, 34, .3, to)); keep(a.osc('sine', .7, .2, sing.gain.gain));
    const air = keep(a.loop(a.brown, 'lowpass', 90, .7, 1.1, to)), wind = keep(a.loop(a.white, 'bandpass', 340, .9, 0, to));
    const hits = []; for (let k = 0; k < 4; k++) for (const [d, g] of [[0, 1], [.09, .85]]) hits.push([k * .5 + d, g * R(.85, 1), [[72, .05, 1], [205, .02, .6], [840, .006, .25]]]);
    const joints = keep(a.wheelLoop(wheel(24000, 2, hits), 24000, 0, to));
    return { tick(dt, s) { const now = a.ctx.currentTime, v = s.speed ?? 0, set = (p, x) => p.setTargetAtTime(x, now, .2); set(air.filter.frequency, 70 + 260 * v * v); set(wind.gain.gain, .16 * v ** 3); set(wind.filter.frequency, 260 + 420 * v); set(two.gain.gain, .3 + .4 * v); set(joints.gain.gain, .8 * Math.max(0, v - .45) ** 1.3); set(joints.src.playbackRate, .8 + .5 * v); } };
  },
  // a few hundred leaves of thin plastic turning over
  leaves(a, to, keep) {
    const hits = []; for (let k = 0; k < 150; k++) hits.push([R(0, 1.9), R(.2, 1), [[R(1500, 3900), .0022, 1], [R(500, 900), .004, .5]]]);
    keep(a.wheelLoop(wheel(24000, 1.93, hits), 24000, .13, to));
  },
  ballast(a, to, keep) {
    const bz = filter(a.ctx, 'bandpass', 1900, 2); bz.connect(to);
    keep(a.osc('square', 120, .5, bz)); keep(a.osc('sawtooth', 120.3, .06, to));
  },
};
// how loud each is: right beside it, for a room; happenings fall off with distance (`reach`, m)
export const LEVEL = { projector: .4, cooler: .42, dock: .75, atrium: .42, shaft: 1.7, gym: .6, bell: .62, shower: .34, treadmill: 1.3, ballast: .14, belt: .62, walkway: .42, wheels: .8, leaves: .6, birdsong: .55, clock: .5, train: 1.5 };
const REACH = { train: 26, bell: 12, shower: 8, treadmill: 9, ballast: 3, wheels: 13, leaves: 9 };
const SEND = { projector: .3, cooler: .3, dock: .6, atrium: .9, shaft: .8, gym: 1, bell: .55, shower: .8, treadmill: .6, ballast: .2, belt: .5, walkway: .4, wheels: .9, leaves: .7, birdsong: .5, clock: .3, train: 1 };

const LOUD = { cut: 2.4, strike: 4, tick: 6, lift: 1.3, valve: 1.5, spring: 2.4, tock: 2.4, plip: 1, pin: 1.7, knock: 1.6, roll: 1, stand: 2, castor: 1.3, cage: 1.5, hangers: 1.2, carton: 1.8, foam: 1.6, post: 1.4, tin: 1.4, hollow: 1.5, wood: 1.6, iron: 1.8, shoe: 1.6, paper: 1.2, bounce: 1.8, scrape: 1.5, chain: 1.4, lesson: 2.2 };

// What things sound like when they are walked into, fall over or run up against a wall (loose.js): a, where it goes, how hard (0..1)
const thump = (a, o, v, f, d = .1) => { a.tone({ ...o, f, f2: f * .62, a: .003, d, peak: .2 * v }); a.burst({ ...o, brown: true, type: 'bandpass', f: f * 3.2, q: .9, a: .002, d: d * .7, peak: .4 * v }); };
const ring = (a, o, v, f, d, peak = .05) => a.tone({ ...o, type: 'triangle', f: f * R(.96, 1.04), a: .001, d, peak: peak * v, lp: 5200 });
const click = (a, o, v, f, delay = 0) => a.burst({ ...o, type: 'bandpass', f: f * R(.85, 1.15), q: 1.8, a: .001, d: .018, peak: .11 * v, delay });
const KNOCKS = {
  castor(a, o, v) { a.burst({ ...o, brown: true, type: 'bandpass', f: 260 + 240 * v, q: 1, a: .03, d: .2, peak: .4 * v }); click(a, o, v, 1500); click(a, o, .6 * v, 1200, R(.04, .11)); if (v > .3) thump(a, o, .6 * v, 150); },
  cage(a, o, v) { for (const [f, d] of [[312, .3], [871, .24], [1490, .16]]) ring(a, o, v, f, d, .045); for (let k = 0; k < a.some(3); k++) click(a, o, v, 2300, R(0, .16)); a.burst({ ...o, brown: true, type: 'bandpass', f: 230, q: .8, a: .03, d: .24, peak: .45 * v }); },
  hangers(a, o, v) { a.burst({ ...o, type: 'bandpass', f: 1100, f2: 700, q: .6, a: .06, d: .3, peak: .06 * v }); for (let k = 0; k < a.some(5); k++) ring(a, { ...o, delay: R(0, .3) }, v * R(.3, 1), 2900, .05, .03); },
  carton(a, o, v) { thump(a, o, v, 96, .12); a.burst({ ...o, type: 'bandpass', f: 720, f2: 460, q: .7, a: .02, d: .2, peak: .1 * v }); },
  foam(a, o, v) { a.burst({ ...o, brown: true, type: 'lowpass', f: 240, a: .012, d: .16, peak: .7 * v }); a.burst({ ...o, type: 'bandpass', f: 900, q: .8, a: .04, d: .14, peak: .025 * v }); },
  post(a, o, v) { ring(a, o, v, 418, .5); ring(a, o, v, 1127, .34, .03); thump(a, o, .4 * v, 170); },
  tin(a, o, v) { ring(a, o, v, 540, .16, .07); ring(a, o, v, 1360, .1, .04); click(a, o, v, 2100); },
  hollow(a, o, v) { ring(a, o, v, 330, .06, .09); click(a, o, v, 1300); },
  wood(a, o, v) { ring(a, o, v, 620, .06, .1); ring(a, o, v, 1420, .035, .04); click(a, o, v, 2400); },
  // (four thin steel feet over lino, that catch as they go)
  scrape(a, o, v) { for (let k = 0, at = 0, n = 3 + Math.floor(R(0, 4)); k < n; k++, at += R(.018, .045)) a.burst({ ...o, type: 'bandpass', f: R(820, 1350), q: 6, a: .004, d: R(.03, .07), peak: .2 * v * R(.4, 1), delay: at }); ring(a, o, .5 * v, 1870, .07, .03); thump(a, o, .35 * v, 210, .05); },
  chain(a, o, v) { for (let k = 0; k < 4; k++) ring(a, { ...o, delay: R(0, .2) }, v * R(.4, 1), R(2300, 3400), .05, .035); a.tone({ ...o, type: 'triangle', f: 480, f2: 610, a: .12, d: .3, peak: .035 * v, lp: 1700, delay: .1 }); },
  iron(a, o, v) { thump(a, o, v, 88, .16); ring(a, o, v, 1840, .22, .025); },
  shoe(a, o, v) { thump(a, o, .5 * v, 190, .05); a.burst({ ...o, type: 'bandpass', f: 1250, q: .8, a: .015, d: .09, peak: .07 * v }); },
  cloth(a, o, v) { a.burst({ ...o, type: 'bandpass', f: 520, q: .6, a: .03, d: .14, peak: .06 * v }); },
  china(a, o, v) { ring(a, o, v, 2240, .09, .06); ring(a, o, v, 3710, .05, .03); click(a, o, v, 1900); },
  paper(a, o, v) { for (let k = 0; k < a.some(3); k++) a.burst({ ...o, type: 'highpass', f: R(2600, 4200), a: .01, d: R(.03, .09), peak: .035 * (.4 + v), delay: R(0, .14) }); },
  bounce(a, o, v) { a.tone({ ...o, f: 168, f2: 118, a: .002, d: .09, peak: .2 * v }); a.burst({ ...o, type: 'bandpass', f: 820, q: 1.2, a: .001, d: .03, peak: .1 * v }); },
};

const LASTS = { lift: 10, valve: 14, chime: 12 };   // how long what happens once goes on, if it is more than 3 s

export class RoomTone {
  constructor(audio) { this.a = audio; this.on = {}; this.hushed = false; }
  // (audio.js has stopped everything that was kept: a level has ended)
  clear() { this.on = {}; }
  voice(kind) {
    const { a } = this, ctx = a.ctx, A = a.amb, s = { srcs: [], quiet: 0 };
    s.out = ctx.createGain(); s.gain = ctx.createGain(); s.gain.gain.value = 0;
    s.wall = filter(ctx, 'lowpass', 900, .4);
    s.at = new Place(ctx);
    s.out.connect(s.gain).connect(s.wall).connect(s.at.node);
    s.at.node.connect(A.bed);
    s.far = ctx.createGain(); s.far.gain.value = SEND[kind] * CENTRE; s.wall.connect(s.far); s.far.connect(A.bedSend);
    s.does = VOICES[kind](a, s.out, (h) => { s.srcs.push(h.src); A.srcs.push(h.src); return h; });
    return (this.on[kind] = s);
  }
  drop(kind) {
    const s = this.on[kind], { srcs } = this.a.amb;
    for (const q of s.srcs) { try { q.stop(); } catch (e) { /* already stopped */ } const i = srcs.indexOf(q); if (i >= 0) srcs.splice(i, 1); }
    s.at.node.disconnect(); s.far.disconnect();
    delete this.on[kind];
  }
  // rooms: { kind: { v, d, way, open } }; what: the one thing happening that goes on ({ kind, v, d, way, open, speed }), or null
  update(dt, rooms, what) {
    const now = this.a.ctx.currentTime;
    // (`dull`: where the top goes behind a wall. A telephone gets through one better than a room does)
    const play = (kind, q, v, tc, dull) => {
      const s = this.on[kind] || (v > .001 ? this.voice(kind) : null);
      if (!s) return;
      glide(s.gain.gain, v * LEVEL[kind] * (q.open ? 1 : .5), now, tc);
      glide(s.wall.frequency, q.open ? 9000 : dull + 900 * Math.max(0, 1 - q.d / 12), now, .3);
      s.at.aim(this.a.side(q.way, Math.min(1, q.d / 4)), now, .025);
      s.speed = q.speed; s.wanted = true;
      s.does?.tick(dt, s);
    };
    if (rooms) for (const k in rooms) play(k, rooms[k], rooms[k].v, .4, 850);
    if (what) play(what.kind, what, what.v / (1 + (what.d / REACH[what.kind]) ** 1.5), what.kind === 'bell' ? (what.v ? .006 : .05) : what.kind === 'ballast' ? .008 : .12, 1700);
    for (const kind in this.on) {
      const s = this.on[kind];
      if (!s.wanted) { glide(s.gain.gain, 0, now, .25); if ((s.quiet += dt) > 3) this.drop(kind); } else s.quiet = 0;
      s.wanted = false;
    }
  }
  // Something that happens once, `d` metres off, `way` (audio.js)
  event(ev, d, way, open = 1) {
    const { a } = this;
    if (!a.ctx || !a.amb || a.dead || a.ended) return;
    // (one place for all of it, taken away when it is over)
    const from = (where) => { const to = a.out(where); a.after(a.ctx.currentTime + (LASTS[ev.type] || 3), to, ...to.rest); return to; };
    const chime = ev.type === 'chime', k = 1 / (1 + d / 7), g = LOUD[ev.type] || 1, o = { dest: from(chime ? { way, off: .5, dry: .8, send: 1.1 } : { way, off: Math.min(1, d / 4), dry: (open ? 1 : .4) * k * g, send: .75 * Math.sqrt(k) * g }) };
    if (ev.type === 'cut') {          // a contactor letting go of a row of tubes, and the tubes
      a.burst({ ...o, brown: true, f: 700, f2: 160, a: .002, d: .11, peak: .55 });
      a.tone({ ...o, f: 118, f2: 58, a: .003, d: .2, peak: .16 });
      a.burst({ ...o, type: 'bandpass', f: 2500, q: 2, a: .001, d: .025, peak: .09, delay: .006 });
    } else if (ev.type === 'strike') { // and a row of them finding out whether they still can
      for (const at of [0, .16, .27]) {
        a.burst({ ...o, type: 'bandpass', f: R(3000, 4300), q: 2.5, a: .001, d: .02, peak: R(.05, .11), delay: at + R(0, .02) });
        a.tone({ ...o, type: 'triangle', f: R(1900, 2700), a: .001, d: .09, peak: .015, delay: at + .004 });
      }
      a.tone({ ...o, type: 'sawtooth', f: 120, a: .02, d: .35, peak: .035, lp: 700, delay: .27 });
    } else if (ev.type === 'tick') {
      a.burst({ ...o, type: 'bandpass', f: R(3300, 5500), q: 2, a: .001, d: .025, peak: .12 });
      a.tone({ ...o, f: R(2200, 2600), a: .001, d: .03, peak: .02 });
    } else if (ev.type === 'lift') {
      for (const [f, l, dd] of [[932, 1, 1.5], [1866, .3, .8], [2571, .16, .35]]) a.tone({ ...o, f, a: .002, d: dd, peak: .13 * l });
      for (const at of [1.1, 5.6]) {   // open; and shut
        a.burst({ ...o, brown: true, type: 'bandpass', f: 210, f2: 330, q: .8, a: .5, d: 1.1, peak: .5, delay: at });
        a.burst({ ...o, type: 'bandpass', f: 1500, f2: 1100, q: 2.4, a: .45, d: 1, peak: .028, delay: at });
        a.tone({ ...o, f: 78, f2: 43, a: .004, d: .3, peak: .3, delay: at + 1.45 });
      }
    } else if (chime) { // out of a ceiling speaker
      const spk = filter(a.ctx, 'peaking', 1500, 1, 7), hp = filter(a.ctx, 'highpass', 380);
      spk.connect(hp).connect(o.dest); a.after(a.ctx.currentTime + LASTS.chime, spk, hp);
      const q = { dest: spk };
      [783.99, 659.25, 523.25].forEach((f, i) => { a.tone({ ...q, f, a: .008, d: 1.8, peak: .085, delay: .3 + i * .62 }); a.tone({ ...q, f: f * 2.01, a: .006, d: .8, peak: .018, delay: .3 + i * .62 }); });
      a.burst({ ...q, brown: true, f: 900, a: .002, d: .06, peak: .35, delay: 3.6 });
      a.held({ ...q, type: 'bandpass', f: 1300, q: .4, peak: .011, delay: 3.62, d: 5.2 });   // a room, somewhere, with the microphone open
      a.tone({ ...q, f: 100, a: .05, d: 6, peak: .02, delay: 3.62 });
      a.burst({ ...q, type: 'bandpass', f: 420, f2: 300, q: 3, a: .1, d: .35, peak: .03, delay: 5.9 });   // (a chair)
      a.burst({ ...q, brown: true, f: 700, a: .002, d: .07, peak: .4, delay: 8.82 });
    } else if (ev.type === 'valve') {
      a.tone({ ...o, type: 'triangle', f: 640, f2: 910, a: .05, d: .2, peak: .03, lp: 2400 });
      a.tone({ ...o, f: 82, f2: 57, a: .004, d: .4, peak: .24, delay: .16 });
      a.burst({ ...o, type: 'bandpass', f: 480, q: 2, a: .003, d: .09, peak: .12, delay: .17 });
      for (let i = 0, t = .8; i < (ev.drips || 0); i++, t += .35 + .22 * i) { const f = R(1500, 2300); a.tone({ ...o, f, f2: f * .55, ft: .07, a: .002, d: .1, peak: .05, delay: t }); }
    } else if (ev.type === 'spring') {
      const f = ev.odd ? 610 : 545;
      a.tone({ ...o, type: 'triangle', f, f2: f * 1.12, a: .07, d: .2, peak: .06 * ev.v, lp: 1900 });
      a.burst({ ...o, type: 'bandpass', f: 1700, f2: 2100, q: 7, a: .06, d: .16, peak: .07 * ev.v });
      a.tone({ ...o, f: 96, f2: 70, a: .01, d: .16, peak: .12 * ev.v });
    } else if (ev.type === 'pin') {   // a bottle of maple, hit
      const f = R(980, 1380);
      a.tone({ ...o, type: 'triangle', f, f2: f * .94, a: .001, d: .07, peak: .1 * ev.v, lp: 3800 });
      a.tone({ ...o, f: f * .43, a: .001, d: .06, peak: .06 * ev.v }); a.burst({ ...o, type: 'bandpass', f: 2600, q: 1.2, a: .001, d: .018, peak: .1 * ev.v });
    } else if (ev.type === 'knock') { // seven kilos against, or onto, something
      a.tone({ ...o, f: 118, f2: 72, a: .003, d: .16, peak: .22 * ev.v }); a.burst({ ...o, brown: true, type: 'bandpass', f: 420, q: 1, a: .002, d: .07, peak: .4 * ev.v });
    } else if (ev.type === 'roll') {  // and going along boards: one of many short pieces, laid over one another
      a.burst({ ...o, brown: true, type: 'bandpass', f: 95 + 130 * ev.v, q: .9, a: .09, d: .26, peak: .5 * ev.v });
    } else if (ev.type === 'lesson') {  // a whole class gets up at once, two walls off; and that was all of it
      for (let k = 0, n = a.some(15); k < n; k++) { const at = .9 * Math.random() ** 1.6; for (let q = 0; q < 3; q++) a.burst({ ...o, type: 'bandpass', f: R(780, 1300), q: 5, a: .006, d: R(.05, .11), peak: R(.05, .14), delay: at + q * R(.03, .05) }); }
      for (let k = 0; k < a.some(6); k++) a.burst({ ...o, brown: true, type: 'bandpass', f: R(180, 320), q: 1, a: .003, d: .08, peak: R(.12, .3), delay: R(.3, 1.4) });
    } else if (KNOCKS[ev.type]) {     // something that was in the way (loose.js)
      KNOCKS[ev.type](a, o, ev.v);
    } else if (ev.type === 'stand') {   // the case is stood up, and its handle goes in
      a.tone({ ...o, f: 150, f2: 90, a: .002, d: .12, peak: .2 }); a.burst({ ...o, type: 'bandpass', f: 900, q: 1.5, a: .001, d: .04, peak: .12 });
      for (const at of [.62, .71]) a.burst({ ...o, type: 'bandpass', f: 1900, q: 2, a: .001, d: .02, peak: .1, delay: at });
    } else if (ev.type === 'plip') {
      const f = R(1350, 1700);
      a.tone({ ...o, f, f2: f * 1.5, ft: .05, a: .002, d: .09, peak: .08 }); a.tone({ ...o, f: f * .6, f2: f * .9, ft: .06, a: .002, d: .07, peak: .04, delay: .035 });
      a.burst({ ...o, type: 'highpass', f: 3000, a: .001, d: .02, peak: .03 });
    } else if (ev.type === 'tock') for (const [at, v] of [[0, 1], [.21, .5], [.33, .3]]) {
      a.tone({ ...o, type: 'triangle', f: R(640, 760), f2: 560, a: .001, d: .06, peak: .09 * v, lp: 2600, delay: at });
      a.burst({ ...o, type: 'bandpass', f: 2100, q: 1.6, a: .001, d: .014, peak: .1 * v, delay: at });
    }
  }
}
