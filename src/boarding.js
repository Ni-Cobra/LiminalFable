// The way out of the airport: a jet bridge that turns into an aircraft (`aircraft` in arch-terminal.js), and what happens once
// somebody is far enough in it. The door behind them shuts. A chime; the lights go down; something under the floor winds up, and up; it
// begins to roll; and the tape cuts. Nobody is there. Pure, but for the door that is drawn: main.js passes on what is to be
// heard (`events`, `power`), what shakes (`shake`) and when it is over (`done`).
import * as THREE from 'three';
import { B, CELL } from './genlib.js';
import { unit, ease } from './kinematics.js';

// seconds after the door: when it is shut, the chimes, the lights, the engines from and to, when it begins to roll, when it lets go of the brakes, the end
export const FLIGHT = { door: .9, chimes: [3.2, 3.9, 13.5], dim: [5, 7.5], spool: [4.5, 19], roll: 9, full: 17.5, end: 27 };

export class Boarding {
  constructor(scene, material) {
    // the door: a white slab that comes across, and its handle. (Lit by nothing but itself: there is a lamp right over it)
    this.leaf = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.06, .09), material); this.white = material.color.clone(); this.paint = material;
    const part = (w, h, x, y, k) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, .13), new THREE.MeshBasicMaterial({ color: this.white.clone().multiplyScalar(k) })); m.position.set(x, y, 0); this.leaf.add(m); };
    part(.26, .34, 0, .42, .45); part(.2, .28, 0, .42, .8); part(.44, .07, -.2, -.05, .3); part(1.5, .02, 0, -.62, .5);   // (its blind, down as well; a lever)
    this.leaf.visible = false; this.leaf.frustumCulled = false;
    scene.add(this.leaf);
    this.reset();
  }
  reset() { this.on = false; this.t = 0; this.shake = this.power = this.roll = this.dim = 0; this.done = false; this.events = []; this.leaf.visible = false; this.bump = 0; }
  // e: the nearest way out (exits.js: a level whose way out `boards`), p: the player
  update(dt, e, p, chunks) {
    this.events.length = 0;
    if (!e?.cells) { if (this.on) this.reset(); return; }
    if (!this.on) {
      if (Math.abs(p.x - e.aisle) > 2.4 || p.z < e.aboard || p.z > e.end || p.y > 2) return;
      this.on = true; this.t = 0; this.events.push({ type: 'shut', x: e.aisle, z: e.door });
      // (solid from now on, for whoever is on either side of it)
      for (const [gx, gz] of e.cells) { const c = chunks.cell(gx, gz); if (c) c.F[chunks.ci] = c.C[chunks.ci] = 1e4; }
    }
    const was = this.t, t = (this.t += dt), F = FLIGHT, at = (s) => was < s && t >= s;
    this.leaf.position.set(e.aisle + 1.5 * (1 - ease(t / F.door)), 1.03, e.door); this.leaf.visible = true;
    if (at(F.door)) this.events.push({ type: 'latch', x: e.aisle, z: e.door });
    for (const c of F.chimes) if (at(c)) this.events.push({ type: 'ding' });
    if (at(F.dim[0])) this.events.push({ type: 'relay' });
    this.dim = .72 * unit((t - F.dim[0]) / (F.dim[1] - F.dim[0]));
    this.paint.color.copy(this.white).multiplyScalar(1 - this.dim); for (const m of this.leaf.children) m.material.color.setScalar(this.white.g * (1 - this.dim) * .5);
    // it winds up, waits a little at the holding point, and then all of it
    this.power = .5 * ease((t - F.spool[0]) / 5) + .5 * ease((t - F.full) / 4);
    this.roll = .3 * ease((t - F.roll) / 2) * (1 - .6 * ease((t - F.full + 3) / 1.5)) + .85 * ease((t - F.full) / 7);
    this.shake = .1 * this.power + .75 * this.roll;
    // over the joints of the concrete: further apart in time than in space, and then not
    if ((this.bump -= dt * (1 + 9 * this.roll)) <= 0 && this.roll > .05) { this.bump = 1.7; this.events.push({ type: 'joint', v: .3 + this.roll }); }
    this.done = t >= F.end;
  }
  // how the floor leans, once it means it: they are pressed back
  get tilt() { return .06 * ease((this.t - FLIGHT.full) / 3); }
}
