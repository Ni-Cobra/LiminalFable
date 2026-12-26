// Somebody in all their clothes coming out of water. How much of it there is to hear goes by how deep they were in it (v: 0..1) and by how they come out:
// over an edge on their stomach, up a ladder with it falling off them into the water, or up stairs with it going down their legs as they rise.
// First everything at once, then streams, then drops, fewer and fewer for a good ten seconds; and for a dozen steps their shoes are full of it.
const DRIPS = [15, 2.1, 1.1, 7];    // drops a second to begin with, how fast that falls off (s), and the few that go on after (a second, s)

export class Soaked {
  constructor(audio) { this.a = audio; this.wet = 0; this.t = 0; this.next = 0; this.over = 0; }
  dry() { this.wet = 0; }
  // out it comes. way: 'edge' | 'shelf' (up onto something still under water) | 'ladder' | 'stairs'
  out(v, way) {
    const { a } = this;
    if (!a.awake) return;
    const r = Math.random, first = r() < .5 ? -1 : 1, vital = true;
    if (way === 'edge' || way === 'shelf') {
      // both hands flat on wet tile, one just before the other
      for (const [side, delay] of [[first, 0], [-first, .07 + .07*r()]]) this.slap(way === 'edge' ? 1 : .5, .3*side, delay);
      a.effort(way === 'edge' ? 1 : .6, .24);
      // the front of them dragged across it, and a knee
      if (way === 'edge') {
        this.drag(.5 + .1*r(), .55); this.drag(.92, .34);
        this.knee(.8, .72 + .06*r(), .16*first);
      }
    }
    // what was in their clothes goes at once: a sheet off the back, and a stream off each side
    const at = way === 'edge' ? .2 : .04, k = v*(way === 'ladder' ? 1.1 : 1);
    a.burst({ vital, type: 'bandpass', f: 620, f2: 1500, q: .55, a: .13, d: .95 + .5*v, peak: .17*k, send: .7, delay: at });
    a.burst({ vital, brown: true, type: 'bandpass', f: 240, f2: 420, q: .7, a: .08, d: .55, peak: .22*k, send: .45, delay: at });
    for (const side of [-1, 1]) {
      a.burst({ type: 'bandpass', f: 1250 + 500*r(), f2: 2500 + 500*r(), q: .7, a: .12 + .12*r(), d: 1 + .8*r(), peak: .06*k, pan: .5*side, send: .75, delay: at + .1 + .2*r() });
      a.burst({ type: 'highpass', f: 2900, q: .5, a: .2, d: 1.5 + 1.2*r(), peak: .022*k, pan: -.42*side, send: .8, delay: at + .35 });
    }
    this.wet = Math.max(this.wet, v); this.t = 0; this.next = at + .45; this.over = way === 'ladder' ? 1 : 0;
  }
  // rising out of it on stairs (v: how much of them came out just now)
  drain(v) {
    const { a } = this, side = Math.random() < .5 ? -1 : 1;
    a.burst({ type: 'bandpass', f: 480, f2: 1150 + 500*Math.random(), q: .7, a: .1, d: .5 + .3*Math.random(), peak: .11*v, pan: .2*side, send: .6 });
    a.burst({ type: 'highpass', f: 2300, a: .12, d: .6, peak: .022*v, pan: -.3*side, send: .7, delay: .1 });
  }
  slap(v, pan, delay = 0) {
    const { a } = this, f = 1500 + 500*Math.random();
    a.burst({ vital: true, type: 'bandpass', f, f2: f*.5, q: .7, a: .0015, d: .055, peak: .27*v, pan, send: .95, delay });
    a.burst({ vital: true, type: 'lowpass', f: 330, f2: 140, a: .002, d: .07, peak: .2*v, pan, send: .5, delay });
    a.burst({ type: 'highpass', f: 2600, f2: 3600, a: .006, d: .12, peak: .035*v, pan: pan*1.4, send: .9, delay: delay + .012 });
  }
  // heavy wet cloth over an edge: it catches and lets go
  drag(at, d) {
    const { a } = this;
    for (let i = 0; i < 3; i++) a.burst({ type: 'bandpass', f: 340 + 160*Math.random(), f2: 620 + 260*Math.random(), q: .9, a: .05 + .04*Math.random(), d: d*(.4 + .3*Math.random()), peak: .08*(1 - .22*i), pan: .3*(Math.random() - .5), send: .35, delay: at + i*d*.3 });
  }
  knee(v, at, pan) {
    const { a } = this;
    a.tone({ f: 96, f2: 52, a: .003, d: .14, peak: .14*v, pan, send: .5, delay: at });
    a.burst({ type: 'bandpass', f: 900, f2: 420, q: .8, a: .002, d: .07, peak: .1*v, pan, send: .8, delay: at });
  }
  // a shoe full of water (v: how full): pressed out under the foot, and sucked back in as it lifts
  shoe(v, left, run) {
    const { a } = this, pan = left ? -.13 : .13, off = run ? .085 : .17, r = Math.random;
    a.burst({ type: 'bandpass', f: 430 + 120*r(), f2: 980 + 300*r(), q: 1.5, a: .012, d: .07, peak: .15*v, pan, send: .35, delay: .012 });
    a.burst({ type: 'bandpass', f: 900 + 250*r(), f2: 380, q: 1.9, a: .02, d: .06, peak: .11*v, pan, send: .35, delay: off });
    const f = 260 + 130*r();
    a.tone({ f, f2: f*(1.7 + .5*r()), a: .006, d: .05, peak: .05*v, pan, send: .3, delay: off + .02 });
  }
  drop(pan, over) {
    const { a } = this, r = Math.random, f = over ? 1050 + 900*r() : 1900 + 1500*r(), v = .4 + .8*r()*r();
    a.tone({ f, f2: over ? f*1.45 : f*.6, ft: over ? .05 : .03, a: .0015, d: over ? .075 : .03, peak: (over ? .026 : .02)*v, pan, dry: .7, send: 1.1 });
    if (!over) a.burst({ type: 'bandpass', f: 2600 + 1400*r(), q: 1.2, a: .001, d: .018, peak: .042*v, pan, send: .9 });
  }
  // speed: how fast they go (the drops fall behind, and less of them on one spot); over: over water
  update(dt, swimming) {
    if (this.wet <= 0) return;
    if (swimming) { if (this.t > .5) this.wet = 0; return; }   // (in again)
    this.t += dt;
    if (this.t > 16) { this.wet = 0; return; }
    if ((this.next -= dt) > 0) return;
    const rate = (DRIPS[0]*Math.exp(-this.t/DRIPS[1]) + DRIPS[2]*Math.exp(-this.t/DRIPS[3]))*(.35 + .65*this.wet)/(1 + this.a.strain);
    this.next = -Math.log(1 - .97*Math.random())/Math.max(.05, rate);
    this.drop(1.1*(Math.random() - .5), this.over && this.t < 4);
  }
}
