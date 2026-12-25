// How often a picture is made, and how fine it is. The player is asked nothing: a device gets what it can do evenly, and what it could do the last time is
// where it begins the next (localStorage). An even 40 a second is better than an uneven 70.
//
//   pictures   a phone's screen may show 120 a second: it gets every second one (60), or, if the least fine picture is still too much for that,
//              every third (40; on a screen of 60, 30). A computer always gets all of them.
//   lines      the scene is drawn finer or less fine (`SCALES` of what the screen has; on a phone of the tape's 576 lines, as nothing more ever gets
//              onto the tape). The tape after it, the clock and the deck's words are always the same.
//
// What is late is counted, not how long the pictures take on average: one long one, when a block arrives, is no reason to do anything. It goes down within
// a second or two of trouble, and tries the next step up after a good while without any; if that does not hold, twice as long passes before it tries again.
// Pure but for `store`.
export const TAPE = 576;
const SCALES = [1, .88, .77, .67, .58], LEAST = 300;   // (and never fewer lines than that)
const LATE = .14;                          // the share of pictures that may be late
const TRY = 25, TRIAL = 6, PATIENCE = 900; // s: how long all is well before it tries more, how long that has to hold, the longest it ever waits
const RATES = [60, 72, 90, 120, 144, 165, 240];
const KEY = 'liminal-fable-pace';

export class Pace {
  // lines, fps: fixed from outside (?lines=, ?fps=), for finding things out on a phone
  constructor({ phone = false, store = null, lines = 0, fps = 0 } = {}) {
    this.phone = phone; this.store = store; this.fixed = lines; this.fps = fps;
    this.high = 0;             // how many lines the screen has of it (main.js `resize`)
    this.k = 0; this.slow = 0; // which of SCALES; whether every second or third picture has been given up as well
    this.tick = 1000 / 60;     // ms from one refresh of the screen to the next, as far as can be told
    this.last = this.shown = 0; this.gaps = []; this.busy = 0;
    this.n = this.late = 0; this.t = 0; this.calm = 0; this.wait = TRY; this.trial = 0;
    try { const s = JSON.parse(store?.getItem(KEY)); if (s) { this.k = Math.max(0, Math.min(SCALES.length - 1, s.k | 0)); this.slow = phone && s.slow ? 1 : 0; this.wait = Math.max(TRY, Math.min(4 * TRY, +s.wait || TRY)); } } catch (e) { /* as if for the first time, then */ }
  }
  // dots of the canvas for each of the page's, for a picture h of those high
  ratio(h, dots) { const most = Math.min(dots, 1.5); return this.phone ? Math.min(most, TAPE / Math.max(1, h)) : most; }
  get scale() { return this.fixed ? Math.min(2, this.fixed / Math.max(1, this.high)) : Math.min(1, Math.max(SCALES[this.k], LEAST / Math.max(1, this.high))); }
  // ms from one picture to the next
  get every() {
    if (this.fps) return 1000 / this.fps;
    const n = this.phone ? Math.max(1, Math.floor(1000 / 60 / this.tick + .3)) : 1;
    return this.tick * (n + this.slow);
  }
  // The screen is about to refresh (now, ms): is it time for a picture?
  due(now) {
    const gap = now - this.last; this.last = now;
    if (gap > 2 && gap < 100) { this.gaps.push(gap); if (this.gaps.length >= 40) this.time(); }
    if ((this.phone || this.fps) && now - this.shown < this.every - this.tick / 2) return false;
    this.took = now - this.shown; this.shown = now;
    return true;
  }
  // The shortest gaps say how fast the screen is: the long ones are ours. (It never counts as slower again: a phone that goes from 120 to 60 to save power
  // is still given a picture every 1/60 s)
  time() {
    const short = this.gaps.sort((a, b) => a - b)[4], rate = RATES.reduce((a, b) => (Math.abs(1000 / b - short) < Math.abs(1000 / a - short) ? b : a));
    this.gaps = []; this.tick = Math.min(this.tick, 1000 / rate);
  }
  spent(ms) { this.busy += (ms - this.busy) * .06; }   // of the main thread, on this picture
  // After every picture. idle: nothing to go by just now (a level is loading, the page is hidden); playing: somebody would see a change. Returns whether `scale` is another
  step(idle, playing = true) {
    if (this.fixed || this.fps) return false;
    if (idle || this.took > 1000) { this.n = this.late = this.t = 0; return false; }
    const was = this.scale;
    this.n++; this.t += this.took / 1000; if (this.took > (this.phone ? this.every : Math.max(this.every, 18)) * 1.4) this.late++;   // (a computer: under 40 a second)
    // (behind the deck's first page nobody sees it change, and it finds its place sooner)
    if (this.t < (playing ? 1.6 : .7)) return false;
    const bad = this.late / this.n > LATE, took = this.t;
    this.n = this.late = this.t = 0;
    if (bad) {
      if (this.trial > 0) this.wait = Math.min(PATIENCE, this.wait * 2);   // (that was too much)
      this.trial = 0; this.calm = 0;
      // (fewer lines are no help if it is the processor that is late)
      const script = this.busy > this.every * .75, next = this.k + 1;
      if (!script && next < SCALES.length && this.at(next) < this.at(this.k)) this.k = next; else if (this.phone && !this.slow) { this.slow = 1; if (!script) this.k = Math.max(0, this.k - 2); }
      this.keep();
    } else {
      this.calm += took;
      if (this.trial > 0 && (this.trial -= took) <= 0) this.keep();
      if (this.calm > this.wait && (this.k || this.slow)) {
        this.calm = 0; this.trial = TRIAL;
        // (first the pictures, if there is that much room, then the lines)
        if (this.slow && (this.k === 0 || this.busy < this.every * .3)) { this.slow = 0; this.k = Math.min(SCALES.length - 1, this.k + 1); } else if (this.k) this.k--;
      }
    }
    return this.scale !== was;
  }
  at(k) { return Math.min(1, Math.max(SCALES[k], LEAST / Math.max(1, this.high))); }
  keep() { try { this.store?.setItem(KEY, JSON.stringify({ k: this.k, slow: this.slow, wait: Math.round(this.wait) })); } catch (e) { /* then it is found out again the next time */ } }
}
