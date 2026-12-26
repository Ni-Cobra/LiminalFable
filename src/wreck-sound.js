// How the end of it all sounds (boarding.js): the door, the engines, everything loose in the cabin, the aircraft coming apart, and the air. What is played is
// made beforehand (wreck-making.js), a slice a frame, from the moment they are on their way to the gate; after that every sound is a buffer, and nothing is worked
// out while it is needed.
//
//   beds   what is always there for a while, each behind a valve of its own: the ventilation, two engines, the wheels, what rattles, what whistles, the gale
//   voices what happens once (`event`): each where it is and as big as it is, and then it is left behind, as fast as wreck.js draws it: quieter, duller, lower
//
// It is recorded by a cheap camcorder, which can do about 20 dB; so it is put together like something to be recorded (`TELL`). There are never more than ALL
// sources at once: when there is no room the least of them goes. Of what is small only so much is heard, at first hardly anything. Whatever is great is
// announced: the frame groans, everything that rattles is pressed together and is still, and nothing else is heard until it goes.
import { Valve, Place, filter, glide } from './recording.js';
import { makings } from './wreck-making.js';

export const ALL = 24;       // sources there may be at once
const FROM = 110;            // m from the gate at which it begins to be made
export const TELL = {
  small: [[13, .8], [15, 1.2], [17, 2.6], [19.5, 6], [23, 5], [25, 1.5], [27, .5]],      // how many a second are heard of what is small, at (s)
  large: [[13, .4], [16, .8], [18.5, 2.2], [20.5, 4], [23.5, 5], [25, 2], [26.4, .7], [27.5, .3]],   // ... and of what is not
  hush: { stern: 1, hull: .8, front: .7, cockpit: .4, entry: .4 }, still: .16,      // s nothing else is heard before a great one, and how much is left of the beds
  after: .4,                 // s nothing small is heard after one
};
const SMALL = { blind: .5, card: .1, cloth: .16, cup: .2, lamp: .4, door: .75, matting: .1 };           // (how much there is of each to hear)
const LARGE = { panel: .7, ceiling: .8, skin: .9, roof: .95, keel: .9, floor: .85, aisle: .9, ribs: .75, seats: 1, locker: 1, cupboard: 1 };
const along = (list, t) => { let k = 0; while (k < list.length - 2 && list[k + 1][0] <= t) k++; const [a, x] = list[k], [b, y] = list[k + 1]; return x + (y - x) * Math.max(0, Math.min(1, (t - a) / (b - a))); };
const unit = (v) => Math.max(0, Math.min(1, v)), any = (a, b) => a + (b - a) * Math.random();

// (once: it is the same aircraft, and if the sound has to be made again in the middle of it (audio.js `rebuild`) this need not be. Gone with it)
let made = null, making = null;

export class WreckSound {
  // out: where all of it goes; keep: for what is to be stopped with the level (audio.js)
  constructor(a, out, keep) {
    this.a = a; this.out = out; this.keep = keep; this.voices = []; this.t = 0; this.great = []; this.last = -9; this.small = this.large = 0; this.facing = null; this.dropped = this.most = 0; this.over = false;
    this.bed = a.ctx.createGain(); this.bed.connect(out); this.on = {}; this.held = 1;
    if (made?.done) this.load();
  }
  get ready() { return !!made?.done; }
  beds() { let n = 0; for (const b of Object.values(this.on)) if (b.valve.open) n += b.n; return n; }
  make() {
    if (!making) { making = makings(); made = { set: {}, loops: {}, done: false }; }
    const { value, done } = making.next();
    if (done) { made.done = true; this.load(); return; }
    if (!value) return;
    const b = this.a.ctx.createBuffer(value.data.length, value.data[0].length, value.rate); value.data.forEach((d, k) => b.copyToChannel(d, k));
    ((value.loop ? made.loops : made.set)[value.name] ||= []).push(b);
  }
  // the beds, once there is what they are made of
  load() {
    const { a, keep } = this, { ctx } = a, L = made.loops, now = ctx.currentTime;
    const bed = (name, n) => { const g = ctx.createGain(); g.gain.value = 0; return (this.on[name] = { g, n, valve: new Valve(g, this.bed) }); };
    const loop = (buffer, to) => { const src = ctx.createBufferSource(); src.buffer = buffer; src.loop = true; src.connect(to); src.start(now, Math.random() * buffer.duration); keep({ src }); return src; };
    const vent = bed('vent', 2); keep(a.loop(a.wide.white, 'bandpass', 720, .4, .5, vent.g)); keep(a.loop(a.wide.brown, 'lowpass', 210, .5, .5, vent.g));
    // two engines, each its own, under the wings
    this.engines = [0, 1].map((k) => {
      const e = bed('engine' + k, 2), at = new Place(ctx), far = filter(ctx, 'lowpass', 9000, .4), whine = ctx.createGain(), saw = ctx.createGain(); whine.gain.value = saw.gain.value = 0;
      e.valve.to = [far]; far.connect(at.node); at.node.connect(this.bed); whine.connect(e.g); saw.connect(e.g);
      return Object.assign(e, { at, far, whine, saw, fan: loop(L.whine[0], whine), buzz: loop(L.saw[k], saw) });
    });
    const roar = bed('roar', 2); this.low = keep(a.loop(a.wide.brown, 'lowpass', 160, .5, 1, roar.g)); this.mid = keep(a.loop(a.wide.white, 'bandpass', 420, .5, .2, roar.g));
    const wheels = bed('wheels', 1); this.tyres = keep(a.loop(a.wide.brown, 'bandpass', 150, .7, 1, wheels.g));
    for (const k of ['lids', 'galley', 'squeaks', 'whistle', 'gale']) { const b = bed(k, 1); b.src = loop(L[k][0], b.g); }
    // (the gale has a door that opens: by how much of the hull is gone)
    this.mouth = filter(ctx, 'lowpass', 300, .3); const { gale } = this.on; gale.src.disconnect(); gale.src.connect(this.mouth); this.mouth.connect(gale.g);
    const high = bed('high', 1); this.thin = keep(a.loop(a.wide.white, 'bandpass', 3400, 1.1, 1, high.g));
  }
  // the end of it: none of it is wanted again on this tape
  forget() { this.over = true; made = making = null; }
  // dist: how far it is to the gate (m); s: `sound` of boarding.js
  update(dist, s) {
    const { a } = this, now = a.ctx.currentTime, on = !!s?.on;
    if (!this.ready) { if ((dist < FROM || on) && !this.over) { this.make(); if (on && !this.ready) this.make(); } }
    if (!on || this.over) return;
    this.a.closed(s.t > 2.4);
    const dt = Math.max(0, s.t - this.t), t = (this.t = s.t), B = this.on;
    this.small = Math.min(1.5, this.small + dt * along(TELL.small, t)); this.large = Math.min(1.6, this.large + dt * along(TELL.large, t));
    this.move(now);
    if (!this.ready) return;
    const { roll, air, shake, thin, gone, hole, leak, left, vent, engines, sides } = s, set = (k, v, tc) => B[k].valve.set(v * this.held, now, tc), to = (p, v, tc = .3) => glide(p, v, now, tc);
    // before a great one everything is still, and then all of it is back at once
    this.great = this.great.filter((g) => g.at > now - TELL.after);
    const hush = this.great.some((g) => now > g.at - g.hush && now < g.at - .02), was = this.held; this.held = hush ? TELL.still : 1;
    const q = (1 - gone) ** 2, tc = hush ? .09 : was < 1 ? .02 : .16;
    set('vent', .075 * vent, .07);
    engines.forEach((e, k) => {
      const E = this.engines[k], p = e.power, b = this.held ? 1 / this.held : 1;
      E.at.aim(a.side(sides[k].way, sides[k].off), now, .03);
      // (it is not silent before a great one: an engine does not hold its breath)
      set('engine' + k, .72 * (hush ? .45 * b : 1) * e.near * q, .15);
      const f = .17 + .83 * p ** .8 + .004 * Math.sin(t * (1.1 + k)); to(E.fan.playbackRate, f * e.pitch * (1 + .006 * k), .12); to(E.buzz.playbackRate, f * e.pitch * (1 + .009 * k), .12);
      to(E.whine.gain, .012 + .045 * p * (1 - .55 * p), .2); to(E.saw.gain, .19 * unit((p - .55) / .4) ** 1.5 * (.85 + .15 * Math.sin(t * 2.3 + 2 * k)), .2); to(E.far.frequency, 700 + 8300 * e.near ** 2, .2);
    });
    const jets = (engines[0].power * engines[0].near + engines[1].power * engines[1].near) / 2;
    set('roar', jets > .001 ? .03 + .6 * jets ** 1.7 : 0, .25); to(this.low.filter.frequency, 90 + 330 * jets); to(this.mid.gain.gain, .05 + .5 * jets ** 1.5); to(this.mid.filter.frequency, 300 + 520 * jets);
    set('wheels', s.ground ? .9 * roll : 0, s.ground ? .2 : .05); to(this.tyres.filter.frequency, 90 + 260 * roll, .3);
    // what is loose, each for itself, now this and now that. (In the air, while it is still whole, there are moments when nothing shakes)
    const stir = (k) => .35 + .65 * (.5 + .5 * Math.sin(t * (1.13 + .21 * k) + 2.1 * k) * Math.sin(t * (.47 + .13 * k) + k)), loose = shake * (s.ground ? 1 : (.2 + .8 * air) * (1 - unit(1 - 4 * hole) * unit(1.6 * Math.sin(2.1 * t) - .1))) * unit(1.6 * left) * q;
    set('lids', .85 * unit((loose - .12) / .5) * stir(0), tc); set('galley', .5 * unit((loose - .05) / .5) * stir(1) * unit(3 * left - 1), tc); set('squeaks', .8 * unit((loose - .2) / .45) * stir(2), tc);
    for (const k of ['lids', 'galley', 'squeaks']) to(B[k].src.playbackRate, .84 + .3 * shake + .05 * Math.sin(t * .9 + k.length));
    // the air: a note at the first cracks; and with every hole more of it, until there is nothing to blow through and it goes by, high up
    const shut = 1 - .93 * thin;
    set('whistle', .2 * unit(1.8 * leak) * (1 - hole) ** 1.5 * unit(1.4 - hole) * q, tc); to(B.whistle.src.playbackRate, 1.05 - .45 * hole, .4);
    set('gale', (.07 * air + 3.4 * hole ** 1.3) * shut * q * (.7 + .3 * Math.sin(t * 2.9) * Math.sin(t * 1.27 + 1)), tc); to(this.mouth.frequency, (260 + 480 * leak + 6500 * hole ** 1.3) * (1 - .85 * thin) + 120, .2); to(B.gale.src.playbackRate, .72 + .4 * hole, .4);
    set('high', .2 * thin * (1 - gone), .3); to(this.thin.filter.frequency, 2500 + 1700 * thin + 500 * gone, .4);
  }
  // ---- what happens once
  // where a voice is by now, and what that makes of it
  move(now) {
    const { a } = this, turned = a.facing !== this.facing; this.facing = a.facing;
    this.voices = this.voices.filter((v) => !v.over);
    for (const v of this.voices) {
      const f = now - v.from;
      if (v.top && f > 0) {
        const z = v.top * f * f * f / (f * f + v.late * v.late); v.dz = v.z0 + z; v.d = Math.hypot(v.dx, v.dz);
        glide(v.g.gain, v.v * nearby(v.d) / v.n0, now, .05); if (v.lp) glide(v.lp.frequency, dull(v.d), now, .06);
        // (going away it is lower, by as much as it is faster)
        if (v.d > 3) glide(v.src.playbackRate, v.rate / (1 + Math.max(0, z / f) * v.dz / v.d / 340), now, .08);
      }
      if (v.top && f > 0 || turned) v.place.aim(v.wide * a.side(Math.atan2(-v.dx, -v.dz), Math.min(1, v.d / 4)), now, .03);
    }
  }
  // o: { r (where: `rel` of main.js), at (s from now), go: { top, late } it is left behind like that, rate, wide }
  play(name, v, o = {}) {
    const { a } = this, list = made?.set[name];
    if (!list || !a.awake || v < .004) return null;
    const { ctx } = a, now = ctx.currentTime, r = o.r || { d: 0, way: a.facing }, n0 = nearby(r.d), loud = v * n0;
    // room for one more? if not, the least there is makes some
    const cap = Math.max(6, (a.strain > 1 ? 14 : ALL) - this.beds()); this.voices = this.voices.filter((x) => !x.over);
    if (this.voices.length >= cap) {
      const worth = (x) => x.loud * (x.until - now > .4 ? 1 : .4), least = this.voices.reduce((p, x) => (worth(x) < worth(p) ? x : p));
      this.dropped++; if (worth(least) >= loud) return null;
      least.over = true; least.g.gain.cancelScheduledValues(now); least.g.gain.setTargetAtTime(0, now, .012); least.src.stop(now + .08); this.voices.splice(this.voices.indexOf(least), 1);
    }
    if (o.go !== undefined) v *= 1.7;   // (whatever comes off: this is the one time that anything may be loud)
    const src = ctx.createBufferSource(), g = ctx.createGain(), place = new Place(ctx), lp = o.go?.top || r.d > 6 ? filter(ctx, 'lowpass', dull(r.d), .3) : null;
    // (never the same one twice running)
    let k = Math.floor(Math.random() * list.length); if (list.length > 1 && list.was === k) k = (k + 1) % list.length; list.was = k;
    const at = now + (o.at || 0), rate = (o.rate || 1) * any(.88, 1.13), dx = -Math.sin(r.way) * r.d, dz = -Math.cos(r.way) * r.d, wide = o.wide ?? 1;
    src.buffer = list[k]; src.playbackRate.value = rate; g.gain.value = v * n0; src.connect(g); if (lp) { g.connect(lp); lp.connect(place.node); } else g.connect(place.node); place.node.connect(this.out);
    place.aim(wide * a.side(r.way, Math.min(1, r.d / 4)));
    const voice = { src, g, place, lp, v: v * n0, n0, loud, rate, wide, dx, dz, z0: dz, d: r.d, top: o.go?.top || 0, late: o.go?.late || 1, from: at + (o.go?.after || 0), until: at + list[k].duration / rate, over: false };
    a.once(src, g, place.node, ...(lp ? [lp] : [])); const end = src.onended; src.onended = () => { voice.over = true; end(); };
    src.start(at); this.voices.push(voice); this.most = Math.max(this.most, this.voices.length + this.beds());
    return voice;
  }
  // is it lost in something greater? (at: s from now)
  drowned(at) { const t = this.a.ctx.currentTime + at; return this.great.some((g) => t > g.at - g.hush && t < g.at + TELL.after); }
  // ev: an event of boarding.js; r: how far off it is and which way (main.js `rel`)
  event(ev, r) {
    const { a } = this, now = a.ctx.currentTime, at = ev.delay || 0, k = ev.type === 'blind' ? 'blind' : ev.kind;
    switch (ev.type) {
      case 'shut': this.play('door', 1.1, { r, rate: 1 }); return;
      case 'latch': this.play('latch', 1.9, { r, rate: 1 }); return;
      // (three little loudspeakers in the ceiling, one after another down the aisle)
      case 'ding': for (const [d, v, pan] of [[0, 1, 0], [.011, .5, -.3], [.024, .3, .35]]) { a.tone({ vital: true, f: 587.3, a: .004, d: 1.3, peak: .05 * v, pan, send: 0, delay: d }); a.tone({ vital: true, f: 1762, a: .002, d: .4, peak: .009 * v, pan, send: 0, delay: d }); } return;
      case 'relay': this.play('relay', .34); return;
      case 'joint': {   // the wheels at the nose, and then the others: closer together the faster it is
        const v = .3 + .85 * ev.v; this.play('joint', .5 * v, { rate: 1.12 }); this.play('joint', .8 * v, { at: .5 / (1 + 5 * ev.v), rate: .92 }); return;
      }
      case 'gear': this.play('gear', .5, { rate: 1 }); return;
      case 'surge': this.play('surge', 1.3, { r, rate: 1 }); return;
      case 'strain': {
        const T = now + ev.in, hush = TELL.hush[k]; if (this.great.some((g) => Math.abs(g.at - T) < .3)) return;
        this.great.push({ at: T, hush: Math.min(hush, this.great.length ? .35 : 9) });
        this.play('groan', (hush > .5 ? 1.25 : .7), { r, rate: 2.35 / ev.in, wide: .8 }); if (hush > .5) this.play('groan', .55, { r: { d: 2, way: r.way + 2 }, at: .3 * ev.in, rate: 3.5 / ev.in, wide: .8 });
        return;
      }
      case 'blind': case 'off': break;
      default: return;
    }
    const go = ev.top ? { top: ev.top, late: ev.late, after: .2 } : null, o = { r, at, go }, plus = (d, more) => ({ ...o, at: at + d, ...more });
    if (TELL.hush[k] || k === 'tail') {
      this.last = now + at;
      if (k === 'cockpit' || k === 'entry') { this.play('blown', 1.5, { ...o, go: null, wide: .8 }); this.play('tear', .5, plus(.12, { rate: 1.2 })); this.play('pass', .9, plus(.18)); return; }
      this.play('boom', k === 'stern' ? 2.3 : k === 'hull' ? 2.1 : 1.6, { ...o, go: null, rate: k === 'stern' ? .82 : k === 'hull' ? 1 : 1.12, wide: .55 });
      this.play('tear', 1.3, plus(.02, { rate: .72 })); this.play('zip', .8, { r, at: Math.max(0, at - .45), rate: 1.25 }); this.play('pass', 1.2, plus(.45, { rate: .75 })); this.play('beam', .7, plus(.3, { rate: .7 }));
      return;
    }
    if (this.drowned(at)) return;
    const close = nearby(r.d), size = SMALL[k] ?? LARGE[k] ?? .5, worth = size * close, small = SMALL[k] !== undefined;
    // is there room for it in all this? (what is near and large sooner than what is not)
    if ((small ? this.small : this.large) < 1.25 - 1.1 * worth || Math.abs(now + at - this.last) < .035) return;
    if (small) this.small -= 1; else this.large -= 1;
    this.last = now + at;
    const p = Math.random();
    if (k === 'blind') this.play('blind', .8, { r });
    else if (k === 'card' || k === 'cloth') this.play('paper', k === 'card' ? .22 : .2, { ...o, rate: k === 'card' ? 1 : .6 });
    else if (k === 'matting') this.play('paper', .3, { ...o, rate: .45 });
    else if (k === 'cup') this.play('cup', .35, o);
    else if (k === 'door') this.play('lid', .95, o);
    else if (k === 'lamp') { this.play('cup', .4, { ...o, rate: 1.5 }); this.play('plastic', .4, plus(.03, { rate: 1.35 })); }
    else if (k === 'panel' || k === 'ceiling') { this.play('plastic', .95, { ...o, rate: k === 'ceiling' ? .78 : 1 }); if (r.d < 7) this.play('pass', .5, plus(.35, { rate: 1.3 })); }
    else if (k === 'skin' || k === 'roof' || k === 'keel') {
      if (p < .55) { this.play('zip', .75, { r, at: Math.max(0, at - .3) }); if (p < .3) this.play('tear', .75, plus(.25, { rate: k === 'keel' ? .75 : 1 })); } else this.play('tear', 1, { ...o, rate: k === 'keel' ? .75 : 1.05 });
      if (r.d < 10) this.play('pass', .7, plus(.5, { rate: .95 }));
    } else if (k === 'locker') { this.play('locker', 1.1, { ...o, at: Math.max(0, at - .25) }); if (r.d < 8) this.play('pass', .6, plus(.4)); }
    else if (k === 'seats') { this.play('seat', 1.1, { ...o, at: Math.max(0, at - .4) }); if (r.d < 8) this.play('pass', .6, plus(.4, { rate: .9 })); }
    else if (k === 'cupboard') { this.play('locker', 1, { ...o, rate: .85 }); this.play('beam', .5, plus(.2, { rate: 1.7 })); }
    else { this.play('beam', .85, o); if (p < .4) this.play('zip', .5, { r, rate: 1.1 }); }   // (ribs, floor)
  }
}
// how much of something is left at so many metres, and of the top of it
const nearby = (d) => 1 / (1 + (d / 6) ** 1.25), dull = (d) => 10500 / (1 + (d / 13) ** 1.3);
