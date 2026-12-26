// Time. There are two kinds of it, and everything that moves, waits or is heard goes by one of them:
//
//   the footage's   seconds of what the camcorder recorded. It goes on by `dt` once a frame (main.js: `footage.advance`), whatever the world does is
//                   given that `dt`, and it stands still while the deck is paused: nothing in the world can tell that it was. What has to happen
//                   some time later in it is asked of `footage.later`, never of the browser. The sound of the footage has the same clock in
//                   another place: `currentTime` of its AudioContext, which is put to sleep with it (audio.js `suspend`).
//   the room's      `wall()`: the deck, its buttons and its words, and whatever looks after the machine. It never stops. Nothing that was
//                   recorded may go by it.
//
// So no other file asks a browser what time it is or to be woken (test/footage.test.mjs looks for that, and says who may use the wall's).
export const wall = () => performance.now() / 1000;
export const today = () => Date.now() / 1000;                      // the same after a reload, or tomorrow
export const soon = (f, seconds = 0) => { setTimeout(f, seconds * 1000); };   // (the machine's own errands)

const LONGEST = .05;   // s of footage in one frame, however late it is

export class Footage {
  constructor() { this.time = 0; this.running = true; this.waiting = []; }
  // A frame, `raw` seconds after the last one. Returns how much footage that is: nothing, if it stands still
  advance(raw) {
    if (!this.running) return 0;
    const dt = Math.min(LONGEST, raw);
    this.time += dt;
    const due = this.waiting.filter((w) => w.at <= this.time);
    if (due.length) { this.waiting = this.waiting.filter((w) => w.at > this.time); for (const w of due) w.f(); }
    return dt;
  }
  // f, that many seconds of footage from now, at the beginning of a frame (0: of the next one)
  later(seconds, f) { this.waiting.push({ at: this.time + seconds, f }); }
}
