// Where a tape ends, as the deck it is played on shows it: at the end of the game, and after a catch. Pure: main.js moves it on by the footage's
// seconds, post.js (`deck`) makes the picture that is asked for, osd.js writes the words over it, deck.js is heard.
//
// The end of the game: the white holds with the camcorder's clock standing in it; the recording stops, and the picture tears, rolls and drops into
// the snow of a tape with nothing more on it; then the deck's own blue, with the words; the deck stops the tape, winds it back, its picture racing
// backwards through what was on it (`Kept`), and clicks; and there it stays until somebody presses something, which is the first tape again.
// After a catch the same, shorter: the picture tears, snow, the blue, and the card, with what gets them the next footage.
import { clock } from './osd.js';
import { ORDER } from './worldgen.js';

// seconds after the end: the recording stops, nothing but snow, the deck's blue, the words come on, the deck's STOP, it rewinds from and to, a key is taken
export const END = { stop: 2.4, blank: 3.4, blue: 4.7, words: 6.3, halt: 10, rewind: 11.2, rewound: 16.6, done: 17 };
// ... after a catch: snow from, the blue, the button (and from then on a press is taken: hands that were busy a moment ago skip nothing)
export const CARD = { snow: .18, blue: .55, button: 1.6 };

const two = (v) => String(Math.floor(v)).padStart(2, '0');
// as a deck counts it
export const counter = (s) => `${Math.floor(s / 3600)}:${two((s / 60) % 60)}:${two(s % 60)}`;
const unit = (v) => Math.max(0, Math.min(1, v));

export class Ending {
  constructor() { this.stop(); }
  stop() { this.kind = null; this.t = 0; this.events = []; this.pressed = false; }
  // played: seconds of footage on the tape; start: its night (osd.js `night`); number: which footage this is (the card); frames: what was kept of it
  begin(kind, { played = 0, start = 0, number = 1, frames = [] } = {}) { this.stop(); Object.assign(this, { kind, played, start, number, frames: [...frames] }); }
  // the recording has stopped: what is on the screen from here is the deck's
  get deck() { return this.kind === 'catch' || this.kind === 'end' && this.t >= END.stop; }
  // is a key or a tap taken?
  get ready() { return this.kind === 'catch' ? this.t >= CARD.button : this.kind === 'end' && this.t >= END.done; }
  update(dt) {
    this.events.length = 0;
    if (!this.kind) return;
    const was = this.t, t = (this.t += dt), at = (s) => was < s && t >= s;
    if (this.kind !== 'end') return;
    if (at(END.stop)) this.events.push({ type: 'cease' });   // (the recording, and with it all that was recorded)
    if (at(END.halt)) this.events.push({ type: 'button' });
    if (at(END.rewind)) this.events.push({ type: 'rewind', s: END.rewound - END.rewind });
    if (at(END.rewound)) this.events.push({ type: 'clunk' });
  }
  get rewound() { return unit((this.t - END.rewind) / (END.rewound - END.rewind)); }
  // what the deck is to make of the tape (post.js `deck`)
  get picture() {
    const t = this.t, p = { t, last: 0, blue: 0, roll: 0, tear: 0, snow: 0, gone: 0, bars: 0, tile: null, track: [.5, 0, 20] };
    // the blue of a deck with nothing to show, a band of tracking wandering through it
    const blue = () => { p.blue = 1; p.track = [.5 + .42 * Math.sin(t * .41) * Math.sin(t * .17 + 2), .28 + .2 * Math.max(0, Math.sin(t * 1.3) * Math.sin(t * .53)), 9 + 5 * Math.sin(t * .9)]; };
    // the picture that was last: torn sideways, rolling, then dropping out altogether
    const dying = (u) => { p.last = 1; p.tear = 46 * Math.sin(u * 2.6) ** 2; p.roll = u * u * 1.7; p.snow = unit((u - .45) * 1.6); p.gone = unit((u - .7) * 3); p.track = [1 - u, .9 * u, 30]; };
    if (this.kind === 'catch') {
      if (t < CARD.snow) dying(.4 + .6 * t / CARD.snow);
      else if (t < CARD.blue) { p.snow = 1; p.bars = 1; }
      else { blue(); p.snow = .6 * unit(1 - (t - CARD.blue) / .25); }
      return p;
    }
    if (t < END.blank) dying(unit((t - END.stop) / (END.blank - END.stop)));
    else if (t < END.blue) { p.snow = 1; p.bars = 1; p.tear = 6 * unit(1 - (t - END.blank) / .3); }
    else if (t < END.rewind || t >= END.rewound) {
      blue();
      p.snow = .7 * unit(1 - (t - END.blue) / .22);
      if (t >= END.rewound) { p.snow = .5 * unit(1 - (t - END.rewound) / .3); p.tear = 18 * unit(1 - (t - END.rewound) / .25); }
    } else {
      // backwards: the newest of what was kept first
      const u = this.rewound, n = this.frames.length, q = u * u * (1.6 - .6 * u), k = Math.min(n - 1, Math.floor(q * n));
      p.bars = .8; p.snow = .1 + .5 * unit(1 - u * 8) + .5 * unit((u - .92) / .08);
      p.roll = .012 * Math.sin(t * 37) - (q * n % 1) * .03; p.tear = 5 + 4 * Math.sin(t * 23);
      if (n) p.tile = this.frames[k].slot; else p.snow = 1;
      p.track = [(t * .9) % 1, .7, 14];
    }
    return p;
  }
  // its words, as osd.js writes them: { key, items }. touch: there is a finger and no key
  get words() {
    const t = this.t, items = [];
    if (this.kind === 'catch') {
      if (t >= CARD.blue) {
        const p = this.played;
        items.push({ text: `# FOOTAGE ${two(this.number)} ENDS HERE`, x: 384, y: 210, align: 'center', sx: 3, sy: 3 });
        items.push({ text: `${two(p / 3600)}:${two((p / 60) % 60)}:${two(p % 60)}:${two((p % 1) * 25)}`, x: 384, y: 258, align: 'center', sx: 3, sy: 3, a: .6 });
      }
      if (t >= CARD.button) items.push({ box: [384 - 138, 336, 276, 57] }, { text: 'NEXT FOOTAGE', x: 384, y: 354, align: 'center', sx: 3, sy: 3 });
      return { key: `card ${t >= CARD.blue} ${t >= CARD.button} ${this.number}`, items };
    }
    if (t < END.blue) return { key: 'end', items };
    const rewinding = t >= END.rewind && t < END.rewound, count = counter(this.played * (t < END.rewind ? 1 : 1 - this.rewound));
    // (it comes on as the deck writes things: there, not there, there)
    const u = t - END.words, on = u > 0 && (u > .5 || Math.floor(u * 14) % 2 === 0);
    if (on && !rewinding) {
      const { date, time } = clock(this.start, this.played);
      items.push({ text: 'THANK YOU FOR PLAYING', x: 384, y: 250, align: 'center', sx: 4, sy: 4 });
      items.push({ text: `${date}  ${time}`, x: 384, y: 316, align: 'center', sx: 3, sy: 3, a: .55 });
    }
    if (u > 0 || rewinding) items.push({ text: count, x: 708, y: 46, align: 'right', sx: 4, sy: 3, a: .85 });
    if (t >= END.halt && t < END.rewind) items.push({ text: 'STOP #', x: 60, y: 46, sx: 4, sy: 3 });
    if (rewinding && Math.floor(t * 3) % 4 !== 3) items.push({ text: '<<', x: 60, y: 46, sx: 4, sy: 3 });
    return { key: `end ${items.length} ${on} ${count} ${rewinding} ${items.at(-1)?.text}`, items };
  }
}

// ---- what is kept of a tape for winding it back: now and then the picture, small, a few of every level (post.js `keep`)
export const KEPT = { per: 5, every: 9, first: 4 };   // of each level, seconds of play between them, and before the first
export class Kept {
  constructor() { this.reset(); }
  reset() { this.frames = []; this.level = null; this.wait = 0; this.n = 0; this.count = {}; }
  // a frame of play on `level`: where the picture is to be put now, or null
  due(dt, level) {
    const row = ORDER.indexOf(level);
    if (row < 0) return null;
    if (level !== this.level) { this.level = level; this.wait = KEPT.first; }
    if ((this.wait -= dt) > 0) return null;
    this.wait = KEPT.every;
    const slot = row * KEPT.per + ((this.count[row] = (this.count[row] || 0) + 1) - 1) % KEPT.per;
    this.frames = [{ slot, at: ++this.n }, ...this.frames.filter((f) => f.slot !== slot)];   // (the newest first)
    return slot;
  }
}
