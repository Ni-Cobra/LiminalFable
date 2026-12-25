// The way out of the airport, and the end of the game: a jet bridge that turns into an aircraft (`aircraft` in arch-terminal.js), and what happens once
// somebody is far enough in it. The door behind them shuts. A chime; the lights blink as the power changes over, and go down; something under the
// floor winds up; it rolls, faster than anything rolls; a blind goes up by itself and there is nothing behind it but white. Then
// it comes apart, small things first, and is left behind, until there is only the white and the piece of floor under them. Nobody is there.
// In that blink the cabin the generator made is changed for one that can come apart (fuselage.js, drawn by wreck.js: `scene`).
// main.js passes on what is to be heard (`events`, `sound`), what shakes (`shake`), how white it is (`fade`) and when it is over (`done`).
import * as THREE from 'three';
import { CELL } from './genlib.js';
import { hash } from './rng.js';
import { unit, ease } from './kinematics.js';
import { Wreck } from './wreck.js';

// seconds after the door: when it is shut, the chimes, the blink, how long the lights take to go down, the engines from and to, when it begins to
// roll, when it is let go, when the air has it, when all of it goes into the white, the end
export const FLIGHT = { door: .9, chimes: [1.9, 2.5], blink: 3.4, dark: .13, dim: [3.5, 5], spool: [2.2, 8], roll: 4.2, full: 6.2, air: 8.4, white: [17.9, 20.1], end: 20.9 };
const NEAR = 60;   // from how far off it is made ready (m)

export class Boarding {
  constructor(scene, material, uniforms) {
    // the door: a white slab that comes across, and its handle. (Lit by nothing but itself: there is a lamp right over it)
    this.leaf = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.06, .09), material); this.white = material.color.clone(); this.paint = material;
    const part = (w, h, x, y, k) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, .13), new THREE.MeshBasicMaterial({ color: this.white.clone().multiplyScalar(k) })); m.position.set(x, y, 0); this.leaf.add(m); };
    part(.26, .34, 0, .42, .45); part(.2, .28, 0, .42, .8); part(.44, .07, -.2, -.05, .3); part(1.5, .02, 0, -.62, .5);   // (its blind, down as well; a lever)
    this.leaf.visible = false; this.leaf.frustumCulled = false;
    scene.add(this.leaf);
    this.wreck = new Wreck(uniforms);
    this.reset();
  }
  reset() { this.on = false; this.t = 0; this.shake = this.power = this.roll = this.dim = this.fade = this.air = 0; this.done = false; this.events = []; this.leaf.visible = false; this.bump = 0; this.wreck.drop(); }
  // what there is to be seen, once that is not the level any more
  get scene() { return this.on && this.t > FLIGHT.blink + FLIGHT.dark / 2 ? this.wreck.scene : null; }
  // e: the nearest way out (exits.js: a level whose way out `boards`), p: the player
  update(dt, e, p, chunks) {
    this.events.length = 0;
    if (!e?.cells) { if (this.on || this.wreck.key) this.reset(); return; }
    if (!this.on) {
      if (Math.hypot(p.x - e.x, p.z - e.z) < NEAR && p.y > -2) this.wreck.make(hash(chunks.world.seed, e.bi, e.bj, 904), e.aisle, e.door + CELL / 2);
      if (Math.abs(p.x - e.aisle) > 2.4 || p.z < e.aboard || p.z > e.end || p.y > 2) return;
      this.on = true; this.t = 0; this.events.push({ type: 'shut', x: e.aisle, y: 1, z: e.door });
      // (solid from now on, for whoever is on either side of it)
      this.shut(chunks, e.cells);
    }
    const was = this.t, t = (this.t += dt), F = FLIGHT, at = (s) => was < s && t >= s;
    this.leaf.position.set(e.aisle + 1.5 * (1 - ease(t / F.door)), 1.03, e.door); this.leaf.visible = true;
    if (at(F.door)) this.events.push({ type: 'latch', x: e.aisle, y: 1, z: e.door });
    for (const c of F.chimes) if (at(c)) this.events.push({ type: 'ding' });
    if (at(F.blink)) this.events.push({ type: 'relay' });
    const out = t > F.blink && t < F.blink + F.dark ? 1 : 0;
    this.dim = Math.max(out, .62 * ease((t - F.dim[0]) / (F.dim[1] - F.dim[0])));
    this.paint.color.copy(this.white).multiplyScalar(1 - this.dim); for (const m of this.leaf.children) m.material.color.setScalar(this.white.g * (1 - this.dim) * .5);
    // it winds up, waits a moment, and then all of it. When there is not much left to shake it stops, in the white
    const calm = 1 - ease((t - F.white[0] + .4) / 2);
    this.power = .5 * ease((t - F.spool[0]) / 2.6) + .5 * ease((t - F.full) / 3);
    this.roll = (.25 * ease((t - F.roll) / 1.2) + .75 * ease((t - F.full) / 6.5)) * calm;
    this.air = ease((t - F.air) / 7);
    this.shake = (.08 * this.power + .5 * this.roll + .5 * this.air) * calm;
    this.fade = ease((t - F.white[1] + .5) / 1.1);
    // the last of the current: it fails as the cables go
    const flicker = t > 9.5 ? (Math.sin(t * 41) * Math.sin(t * 17.3) > -.2 - .9 * unit((13.5 - t) / 4) ? 1 : .12) : 1;
    const power = (1 - this.dim) * flicker * unit((14 - t) / .4), haze = unit((t - 11) / 5), close = ease((t - F.white[0]) / (F.white[1] - F.white[0]));
    this.wreck.update(t, dt, p, { shake: this.shake, power, veil: (260 - 130 * haze) * .0035 ** close });
    for (const ev of this.wreck.order.events) this.events.push({ ...ev, x: ev.x + this.wreck.x, z: ev.z + this.wreck.z, delay: Math.max(0, (ev.at ?? t) - t) });
    this.hold(chunks);
    // over the joints of the concrete: further apart in time than in space, until there is no concrete under it
    if (t < F.air + 1 && (this.bump -= dt * (1 + 12 * this.roll)) <= 0 && this.roll > .05) { this.bump = 1.7; this.events.push({ type: 'joint', v: .3 + this.roll }); }
    this.done = t >= F.end;
  }
  shut(chunks, cells) { for (const [gx, gz] of cells) { const c = chunks.cell(gx, gz); if (c) c.F[chunks.ci] = c.C[chunks.ci] = 1e4; } }
  // nobody walks out over nothing: where the floor has gone there is no way on
  hold(chunks) {
    for (const g of this.wreck.order.craft.groups) {
      if (!g.gone || g.held || (g.kind !== 'aisle' && g.kind !== 'floor')) continue;
      g.held = true;
      const cells = [], x0 = g.kind === 'aisle' ? -.75 : g.side < 0 ? -2.25 : .75, z0 = this.wreck.craftZ(g);
      for (let x = x0 + .25; x < x0 + 1.5; x += CELL) for (let z = z0[0] + .25; z < z0[1]; z += CELL) cells.push([Math.floor((this.wreck.x + x) / CELL), Math.floor((this.wreck.z + z) / CELL)]);
      this.shut(chunks, cells);
    }
  }
  // how the floor leans, once it means it: they are pressed back
  get tilt() { return .06 * ease((this.t - FLIGHT.full) / 2) * (1 - ease((this.t - FLIGHT.white[0]) / 2)); }
  // (for audio.js) how much of all this there is: the air, the rattling, and how thin it has got
  get sound() { const t = this.t; return { on: this.on, power: this.power * (1 - .75 * this.air), roll: this.roll, air: this.air, rattle: ease((t - FLIGHT.roll) / 6) * (1 - unit((t - 14) / 4)), thin: ease((t - 15.6) / 3.6), gone: ease((t - 18.2) / 1.7) }; }
}
