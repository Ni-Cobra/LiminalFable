// What is written on the picture. Two layers, both drawn with a 5x7 pixel font
// into small canvases (red: the letters, green: their dark edge, blue: how far
// the picture under them is dimmed):
// - the camcorder's clock, which it wrote into the picture as it recorded, so
//   it goes to tape and wears with it (post.js `final`, tStamp);
// - the deck the tape is played back on, clean over the picture (post.js
//   `display`, tOsd): PLAY, PAUSE or ERROR for a moment, its page of controls
//   before the tape plays and while it is paused, on a touch screen the
//   four arrows you walk with and the fast-forward mark that takes you to the
//   next level; and where a tape ends, what ending.js has to say (`end`).
// The date comes from the world's seed: a night in the late nineties, a
// different one on every tape.
import * as THREE from 'three';
import { frand } from './rng.js';

// rows top to bottom, 5 bits each, high bit on the left
const FONT = {
  '0': [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e], '1': [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  '2': [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f], '3': [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  '4': [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02], '5': [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  '6': [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e], '7': [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  '8': [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e], '9': [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  A: [0x0e, 0x11, 0x11, 0x11, 0x1f, 0x11, 0x11], B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e], D: [0x1c, 0x12, 0x11, 0x11, 0x11, 0x12, 0x1c],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f], F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f], H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e], J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11], L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11], N: [0x11, 0x11, 0x19, 0x15, 0x13, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e], P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d], R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e], T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e], V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x15, 0x0a], X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x11, 0x0a, 0x04, 0x04, 0x04], Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  ':': [0x00, 0x0c, 0x0c, 0x00, 0x0c, 0x0c, 0x00], '.': [0x00, 0x00, 0x00, 0x00, 0x00, 0x0c, 0x0c],
  '-': [0x00, 0x00, 0x00, 0x1f, 0x00, 0x00, 0x00], ' ': [0, 0, 0, 0, 0, 0, 0],
  '/': [0x01, 0x01, 0x02, 0x04, 0x08, 0x10, 0x10], ',': [0x00, 0x00, 0x00, 0x00, 0x0c, 0x04, 0x08],
  '>': [0x10, 0x18, 0x1c, 0x1e, 0x1c, 0x18, 0x10],   // play
  '<': [0x01, 0x03, 0x07, 0x0f, 0x07, 0x03, 0x01],   // back
  '#': [0x00, 0x1f, 0x1f, 0x1f, 0x1f, 0x1f, 0x00],   // stop
  '|': [0x1b, 0x1b, 0x1b, 0x1b, 0x1b, 0x1b, 0x1b],   // pause
};
// what the deck says, and the mark after it
const WORDS = { PLAY: 'PLAY >', PAUSE: 'PAUSE |', ERROR: 'ERROR', FF: 'FF >>' };
// the four arrows on a touch screen: their centre and how far each sits from it, in tape samples
export const PAD = { x: 150, y: 420, r: 60 };
// where the fast-forward mark is on a touch screen: its right edge and its top, in tape samples
export const FF = { x: 708, y: 46 };
// an arrow pointing up, 7x7; the others are it turned
const UP = [0x08, 0x1c, 0x3e, 0x7f, 0x1c, 0x1c, 0x1c];
const bit = (rows, r, b) => (rows[r] >> (6 - b)) & 1;
const turn = (f) => Array.from({ length: 7 }, (_, r) => { let v = 0; for (let b = 0; b < 7; b++) v |= f(r, b) << (6 - b); return v; });
const ARROWS = {
  up: UP, down: turn((r, b) => bit(UP, 6 - r, b)),
  left: turn((r, b) => bit(UP, b, r)), right: turn((r, b) => bit(UP, 6 - b, r)),
};
const MONTHS = ['JAN.', 'FEB.', 'MAR.', 'APR.', 'MAY', 'JUNE', 'JULY', 'AUG.', 'SEPT', 'OCT.', 'NOV.', 'DEC.'];

// when the tape of world `seed` was started (ms, UTC): a night between 1994 and 1999, 8 pm to 4 am
export function night(seed) {
  const r = (k) => frand(9101 + k, seed);
  const year = 1994 + Math.floor(r(1) * 6), month = Math.floor(r(2) * 12), day = 1 + Math.floor(r(3) * 28);
  const hour = (20 + Math.floor(r(4) * 8)) % 24;
  return Date.UTC(year, month, day, hour, Math.floor(r(5) * 60), Math.floor(r(6) * 60));
}
// what the camcorder's clock reads `recorded` seconds into that tape
export function clock(start, recorded) {
  const t = new Date(start + recorded * 1000);
  const h = t.getUTCHours(), two = (v) => String(v).padStart(2, '0');
  return {
    time: `${(h % 12) || 12}:${two(t.getUTCMinutes())}:${two(t.getUTCSeconds())} ${h < 12 ? 'AM' : 'PM'}`,
    date: `${MONTHS[t.getUTCMonth()]} ${t.getUTCDate()} ${t.getUTCFullYear()}`,
  };
}
// the picture, in tape samples (4:3 at 576 lines)
const W = 768, H = 576;

class Layer {
  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = W; this.canvas.height = H;
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.NoColorSpace;
    this.texture.generateMipmaps = false;
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    this.key = null;
    this.clear(0);
  }
  clear(dim) {
    this.ctx.fillStyle = `rgb(0,0,${Math.round(dim * 255)})`;
    this.ctx.fillRect(0, 0, W, H);
  }
  // items: text { text, x, y, align } or a glyph { rows, x, y } (7 bits a row), each with its own
  // font pixel size (sx, sy) and strength (a, 0..1), or the outline of a box { box: [x, y, w, h] };
  // dim: how far the picture is darkened under all of it
  draw(key, items, dim = 0) {
    if (key === this.key) return;
    this.key = key;
    this.clear(dim);
    const ctx = this.ctx, blue = Math.round(dim * 255);
    for (const pass of [0, 1]) {
      for (const it of items) {
        const sx = it.sx, sy = it.sy, a = Math.round((it.a ?? 1) * 255);
        // bold strokes and a wide dark edge: thin ones would not survive the tape
        const bold = Math.round(sx * .5), grow = pass ? 0 : Math.max(3, Math.round(sx * .8));
        ctx.fillStyle = pass ? `rgb(${a},0,${blue})` : `rgb(0,${a},${blue})`;
        const glyph = (rows, bits, left, top) => {
          for (let r = 0; r < 7; r++) for (let b = 0; b < bits; b++) {
            if (rows[r] & (1 << (bits - 1 - b))) ctx.fillRect(left + b * sx - grow, top + r * sy - grow, sx + bold + 2 * grow, sy + 2 * grow);
          }
        };
        if (it.rows) { glyph(it.rows, 7, it.x, it.y); continue; }
        if (it.box) {
          const [x, y, w, h] = it.box, t = 3, e = pass ? 0 : 3;
          for (const [bx, by, bw, bh] of [[x, y, w, t], [x, y + h - t, w, t], [x, y, t, h], [x + w - t, y, t, h]]) ctx.fillRect(bx - e, by - e, bw + 2 * e, bh + 2 * e);
          continue;
        }
        const width = it.text.length * 6 * sx - sx;
        let left = it.align === 'right' ? it.x - width : it.align === 'center' ? it.x - width / 2 : it.x;
        for (const ch of it.text) { glyph(FONT[ch] || FONT[' '], 5, left, it.y); left += 6 * sx; }
      }
    }
    this.texture.needsUpdate = true;
  }
}

// The deck's page of controls, as rows of [what you press, what it does]
export const CONTROLS = {
  keys: [['WASD / ZQSD', 'MOVE'], ['MOUSE', 'LOOK'], ['SHIFT', 'RUN'], ['SPACE', 'JUMP'], ['HOLD SPACE', 'CLIMB, SWIM UP'], null, ['HEADPHONES', 'REQUIRED']],
  touch: [['ARROWS', 'MOVE, CLIMB'], ['DRAG', 'LOOK'], ['TOP LEFT', 'PAUSE'], ['TOP RIGHT', 'NEXT LEVEL'], null, ['HEADPHONES', 'REQUIRED']],
};

export class Osd {
  constructor() {
    this.stamp = new Layer();
    this.deck = new Layer();
    this.seed(0);
  }
  // a new tape: its own night
  seed(seed) {
    this.start = night(seed);
    this.word = null; this.wordT = 0; this.then = null;
  }
  // what the deck says for the next few seconds ('PLAY', 'PAUSE', 'ERROR', 'FF'), or nothing; then: a
  // word to say after it, for its usual few seconds
  say(word, seconds = 4, then = null) { this.word = word; this.wordT = seconds; this.then = then; }
  // where a tape ends: only what ending.js says
  end({ key, items }) { this.deck.draw(key, items, 0); }
  // recorded: seconds of footage on the tape; paused: the deck is on pause; deck: what else it
  // shows: { page: 'keys' | 'touch' | null (its page of controls), go: the word that starts it
  // (lit, or null), pad: the arrows ({ up, down, left, right }: held) or null, mark: a faint
  // pause mark where the words go, to tap, next: is there a level to fast-forward to (its mark is
  // drawn along with the pause mark, and its row on the page) }
  update(dt, recorded, paused, deck = {}) {
    const { time, date } = clock(this.start, recorded);
    this.stamp.draw(time + date, [
      { text: time, x: W - 62, y: H - 118, align: 'right', sx: 4, sy: 4 },
      { text: date, x: W - 62, y: H - 74, align: 'right', sx: 4, sy: 4 },
    ]);
    if (!paused) {
      this.wordT -= dt;
      if (this.wordT <= 0 && this.then) this.say(this.then);
    }
    const word = paused ? WORDS.PAUSE : this.wordT > 0 && this.word ? WORDS[this.word] : '';
    const items = [], { page, go, pad, mark, next } = deck;
    if (word) items.push({ text: word, x: 60, y: 46, sx: 4, sy: 3 });
    else if (mark) items.push({ text: '|', x: 60, y: 46, sx: 4, sy: 3, a: .3 });
    if (mark && next) items.push({ text: '>>', x: FF.x, y: FF.y, align: 'right', sx: 4, sy: 3, a: .3 });
    if (page) {
      // two columns about the middle, what you press on the left
      const rows = CONTROLS[page].filter((row) => next || !row || row[1] !== 'NEXT LEVEL'), n = rows.length + 2, top = Math.round(H / 2 - n * 20) + 4;
      rows.forEach((row, k) => {
        if (!row) return;
        items.push({ text: row[0], x: 300, y: top + k * 40, align: 'right', sx: 3, sy: 3 });
        items.push({ text: row[1], x: 348, y: top + k * 40, sx: 3, sy: 3, a: .62 });
      });
      if (go) items.push({ text: go, x: 300, y: top + (n - 1) * 40, align: 'right', sx: 3, sy: 3 });
    }
    if (pad) {
      for (const [k, dx, dy] of [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]]) {
        items.push({ rows: ARROWS[k], x: PAD.x + dx * PAD.r - 17, y: PAD.y + dy * PAD.r - 17, sx: 5, sy: 5, a: pad[k] ? .9 : .32 });
      }
    }
    const key = word + '|' + page + '|' + go + '|' + (pad ? [pad.up, pad.down, pad.left, pad.right].join() : '') + '|' + (mark && !word) + '|' + (next ? mark : 'last');
    this.deck.draw(key, items, page ? .45 : 0);
  }
}
