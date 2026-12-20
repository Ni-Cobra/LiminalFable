// What is written on the picture. Two layers, both drawn with a 5x7 pixel font
// into small canvases (red: the letters, green: their dark edge):
// - the camcorder's clock, which it wrote into the picture as it recorded, so
//   it goes to tape and wears with it (post.js `final`, tStamp);
// - the deck the tape is played back on, which lays PLAY or PAUSE over the
//   picture for a few seconds, clean (post.js `display`, tOsd).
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
  '>': [0x10, 0x18, 0x1c, 0x1e, 0x1c, 0x18, 0x10],   // play
  '|': [0x1b, 0x1b, 0x1b, 0x1b, 0x1b, 0x1b, 0x1b],   // pause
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
    this.clear();
  }
  clear() {
    this.ctx.fillStyle = '#000';
    this.ctx.fillRect(0, 0, W, H);
  }
  // lines: [{ text, x, y, align }]; s: size of one font pixel (w, h)
  draw(key, lines, sx, sy) {
    if (key === this.key) return;
    this.key = key;
    this.clear();
    // bold strokes and a wide dark edge: thin ones would not survive the tape
    const ctx = this.ctx, bold = Math.round(sx * .5), edge = Math.max(3, Math.round(sx * .8));
    for (const pass of [0, 1]) {
      ctx.fillStyle = pass ? '#f00' : '#0f0';
      const grow = pass ? 0 : edge;
      for (const { text, x, y, align } of lines) {
        const width = text.length * 6 * sx - sx;
        let left = align === 'right' ? x - width : x;
        for (const ch of text) {
          const rows = FONT[ch] || FONT[' '];
          for (let r = 0; r < 7; r++) for (let b = 0; b < 5; b++) {
            if (rows[r] & (16 >> b)) ctx.fillRect(left + b * sx - grow, y + r * sy - grow, sx + bold + 2 * grow, sy + 2 * grow);
          }
          left += 6 * sx;
        }
      }
    }
    this.texture.needsUpdate = true;
  }
}

export class Osd {
  constructor() {
    this.stamp = new Layer();
    this.deck = new Layer();
    this.seed(0);
  }
  // a new tape: its own night
  seed(seed) {
    this.start = night(seed);
    this.word = null; this.wordT = 0;
  }
  // what the deck says for the next few seconds ('PLAY', 'PAUSE'), or nothing
  say(word, seconds = 4) { this.word = word; this.wordT = seconds; }
  // recorded: seconds of footage on the tape; paused: the deck is on pause
  update(dt, recorded, paused) {
    const { time, date } = clock(this.start, recorded);
    this.stamp.draw(time + date, [
      { text: time, x: W - 62, y: H - 118, align: 'right' },
      { text: date, x: W - 62, y: H - 74, align: 'right' },
    ], 4, 4);
    if (!paused) this.wordT -= dt;
    const word = paused ? 'PAUSE |' : this.wordT > 0 && this.word ? `${this.word} >` : '';
    this.deck.draw(word, word ? [{ text: word, x: 60, y: 46, align: 'left' }] : [], 4, 3);
  }
}
