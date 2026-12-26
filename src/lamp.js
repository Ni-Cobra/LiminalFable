// The light on top of the camcorder. It has a sensor of its own: it comes on by itself after a
// moment somewhere dark, and goes off again a while after there is light enough. What it goes by
// is the baked light of the cells around the operator and just ahead of the lens (chunkgen.js
// `lit`), never the picture. Pure: main.js gives it to the shaders (materials.js `uLamp`).
import { CELL, storeyAt } from './genlib.js';

export const LAMP = {
  on: .05, off: .09,          // brightness (0..1) it comes on under, and goes off over
  wait: [.7, 1.6],            // seconds of dark before it comes on, of light before it goes off
  warm: [14, 9],              // how fast the filament heats and cools (1/s)
  power: 2,                   // of the beam, in the bake's own units at about 1 m
  // while something is after them it does not wait: it is on at once under this brightness, stays on until that is over, and is this much stronger and thrown wide
  hunted: .3, run: 6.5,
};

// how bright it is about (x, z) and a few metres along yaw, as far as the first wall (null: not loaded)
// power(x, y, z): what is left of that light where a circuit has gone for a moment (happenings.js)
export function brightness(chunks, x, y, z, yaw, power = null) {
  const at = (px, pz) => {
    const c = chunks.cell(Math.floor(px/CELL), Math.floor(pz/CELL), y);
    if (!c || !c.lit) return null;
    const i = chunks.ci;
    if (c.F[i] > 5000) return null;
    const k = storeyAt(c, i, y, .4);
    return (k ? c.decks[k - 1] : c).lit[i]/255*(power ? power(px, y + 1, pz) : 1);
  };
  let here = 0, n = 0;
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
    const v = at(x + a, z + b);
    if (v !== null) { here += v; n++; }
  }
  if (!n) return null;
  here /= n;
  let ahead = 0, m = 0;
  for (let d = 1.5; d <= 5; d += .5) {
    const v = at(x - Math.sin(yaw)*d, z - Math.cos(yaw)*d);
    if (v === null) break;
    ahead += v; m++;
  }
  return m ? (here + ahead/m)/2 : here;
}

export class Lamp {
  constructor() { this.reset(); }
  reset() { this.on = false; this.glow = 0; this.t = 0; this.wide = 0; }
  // level: brightness, or null to leave the switch as it is. hunted: something is after them. True when it has just switched.
  advance(dt, level, hunted = false) {
    let clicked = false;
    this.wide += ((hunted ? 1 : 0) - this.wide)*(1 - Math.exp(-dt*(hunted ? 20 : 1.2)));
    if (hunted) {
      this.t = 0;
      if (!this.on && (level === null || level < LAMP.hunted)) { this.on = clicked = true; this.glow = 1; }   // (nobody has a quarter of a second for a filament)
    } else if (level !== null) {
      this.t = (this.on ? level > LAMP.off : level < LAMP.on) ? this.t + dt : 0;
      if (this.t >= LAMP.wait[this.on ? 1 : 0]) { this.on = !this.on; this.t = 0; clicked = true; }
    }
    this.glow += ((this.on ? 1 : 0) - this.glow)*(1 - Math.exp(-dt*LAMP.warm[this.on ? 0 : 1]));
    if (this.glow < .002 && !this.on) this.glow = 0;
    return clicked;
  }
}
