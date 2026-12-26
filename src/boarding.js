// The way out of the airport, and of the game: a jet bridge that comes up to the side of an aircraft, and what happens once somebody has gone in
// by its door. The door behind them swings to and shuts. Two chimes; the lights blink as the power changes over, and go down; something under the
// floor winds up; it rolls, faster than anything rolls; a blind goes up by itself and there is nothing behind it but white. Then
// it comes apart, small things first, and is left behind, until there is only the white and the piece of floor under them. Nobody is there.
// The cabin is drawn by one thing from first to last (fuselage.js, wreck.js): it stands in the level until that blink, and is then taken out of it
// into the white (`scene`). What can be walked on in it is not the generator's but its own (`SOLIDS`).
// main.js passes on what is to be heard (`events`, `sound`), what shakes (`shake`), how white it is (`fade`) and when it is over (`done`).
import { CELL } from './genlib.js';
import { hash } from './rng.js';
import { unit, ease } from './kinematics.js';
import { SOLIDS, LENGTH } from './fuselage.js';
import { Wreck } from './wreck.js';

// seconds after the door begins to move: when it is shut, the chimes, the blink, how long the lights take to go down, the engines from and to, when it
// begins to roll, when it is let go, when the air has it, when the lamps begin to fail and when the cables are gone, when the haze begins, when all
// of it goes into the white, the end. (What breaks off when is `LOAD` in fuselage.js; the sounds of it follow these)
export const FLIGHT = { door: 1.8, chimes: [3, 3.7], blink: 4.8, dark: .13, dim: [5.2, 7], spool: [3.6, 12.6], roll: 6.5, full: 9.5, air: 12.8, flicker: 15.6, cables: 20.6, haze: 17, white: [26.4, 28.6], end: 29.8 };
const NEAR = 60;    // from how far off it is made ready (m)
const SEEN = 20;    // and from how far off any of it is drawn: round the last corner of the bridge there is nothing of it to see (m)
const LINGER = 9;   // s somebody may stand about inside before the door shuts anyway
const ABOARD = 4.5; // m from the cockpit door: whoever is further in than this is aboard

export class Boarding {
  constructor(scene, uniforms) {
    this.wreck = new Wreck(uniforms, scene);
    this.reset();
  }
  reset() { this.on = false; this.t = 0; this.linger = 0; this.shake = this.power = this.roll = this.dim = this.fade = this.air = 0; this.done = false; this.events = []; this.bump = 0; this.wreck.drop(); }
  // what there is to be seen, once that is not the level any more
  get scene() { return this.on && this.wreck.left ? this.wreck.scene : null; }
  // e: the nearest way out (exits.js: a level whose way out `boards`), p: the player
  update(dt, e, p, chunks) {
    this.events.length = 0;
    if (!e?.cells) { if (this.on || this.wreck.key) this.reset(); return; }
    const F = FLIGHT;
    if (!this.on) {
      const d = Math.min(Math.hypot(p.x - e.x, p.z - e.z), Math.hypot(p.x - e.aisle, p.z - e.front));
      if (d < NEAR && p.y > -2) this.wreck.make(hash(chunks.world.seed, e.bi, e.bj, 904), e.aisle, e.front);
      if (!this.wreck.mesh) return;
      this.wreck.mesh.visible = this.wreck.bridge.visible = Math.hypot(p.x - e.aisle, p.z - Math.max(e.front, Math.min(e.end, p.z))) < SEEN && p.y > -2;
      this.wreck.look(p);
      if (d > NEAR) return;
      this.solid(chunks, e);
      const x = p.x - e.aisle, z = p.z - e.front, inside = x > -1.25 && x < 1.6 && z > 0 && z < LENGTH && p.y < 2 && p.y > -1;
      this.linger = inside ? this.linger + dt : 0;
      if (!inside || (z < ABOARD && this.linger < LINGER)) return;
      this.on = true; this.t = 0; this.events.push({ type: 'shut', x: e.door.x, y: 1, z: e.door.z });
      // (solid from now on, for whoever is on either side of it)
      this.shut(chunks, e.cells);
    }
    const was = this.t, t = (this.t += dt), at = (s) => was < s && t >= s;
    this.wreck.door(Math.PI * (1 - ease(t / F.door)));
    if (at(F.door)) this.events.push({ type: 'latch', x: e.door.x, y: 1, z: e.door.z });
    for (const c of F.chimes) if (at(c)) this.events.push({ type: 'ding' });
    if (at(F.blink)) this.events.push({ type: 'relay' });
    const out = t > F.blink && t < F.blink + F.dark ? 1 : 0;
    if (t > F.blink + F.dark / 2) this.wreck.leave();
    this.dim = Math.max(out, .62 * ease((t - F.dim[0]) / (F.dim[1] - F.dim[0])));
    // it winds up, waits a moment, and then all of it. When there is not much left to shake it stops, in the white
    const calm = 1 - ease((t - F.white[0] + .4) / 2);
    this.power = .5 * ease((t - F.spool[0]) / 3) + .5 * ease((t - F.full) / 3.1);
    this.roll = (.25 * ease((t - F.roll) / 1.6) + .75 * ease((t - F.full) / 7)) * calm;
    this.air = ease((t - F.air) / 8);
    this.shake = (.08 * this.power + .5 * this.roll + .5 * this.air) * calm;
    this.fade = ease((t - F.white[1] + .5) / 1.1);
    // the last of the current: it fails as the cables go
    const flicker = t > F.flicker ? (Math.sin(t * 41) * Math.sin(t * 17.3) > -.2 - .9 * unit((F.cables - .5 - t) / 4) ? 1 : .12) : 1;
    const power = (1 - this.dim) * flicker * unit((F.cables - t) / .4), haze = unit((t - F.haze) / 5), close = ease((t - F.white[0]) / (F.white[1] - F.white[0]));
    this.wreck.update(t, dt, p, { shake: this.shake, power, veil: (260 - 130 * haze) * .0035 ** close });
    for (const ev of this.wreck.order.events) this.events.push({ ...ev, x: ev.x + this.wreck.x, z: ev.z + this.wreck.z, delay: Math.max(0, (ev.at ?? t) - t) });
    this.hold(chunks);
    // over the joints of the concrete: further apart in time than in space, until there is no concrete under it
    if (t > F.roll && t < F.air + 1 && (this.bump -= dt * (1 + 12 * this.roll)) <= 0 && this.roll > .05) { this.bump = 1.7; this.events.push({ type: 'joint', v: .3 + this.roll }); }
    this.done = t >= F.end;
  }
  shut(chunks, cells) { for (const [gx, gz] of cells) { const c = chunks.cell(gx, gz); if (c && c.F[chunks.ci] !== 1e4) c.F[chunks.ci] = c.C[chunks.ci] = 1e4; } }
  // the walls, the galleys, the seats: there to be walked into, though the generator has only an empty floor there (a block that came back is
  // as empty as before, so this is asked again)
  solid(chunks, e) {
    if (this.walls?.of !== this.wreck.key) {
      const cells = [];
      for (const [x0, x1, z0, z1] of SOLIDS) for (let x = x0 + CELL / 2; x < x1; x += CELL) for (let z = z0 + CELL / 2; z < z1; z += CELL) cells.push([Math.floor((e.aisle + x) / CELL), Math.floor((e.front + z) / CELL)]);
      this.walls = { of: this.wreck.key, cells };
    }
    this.shut(chunks, this.walls.cells);
  }
  // nobody walks out over nothing: where the floor has gone there is no way on
  hold(chunks) {
    for (const g of this.wreck.order.craft.groups) {
      if (!g.gone || g.held || (g.kind !== 'aisle' && g.kind !== 'floor')) continue;
      g.held = true;
      const cells = [], [x0, x1] = g.kind === 'aisle' ? [-.75, .75] : g.side < 0 ? [-1.75, -.75] : [.75, 1.75], [z0, z1] = this.wreck.craftZ(g);
      for (let x = x0 + .25; x < x1; x += CELL) for (let z = z0 + .25; z < z1; z += CELL) cells.push([Math.floor((this.wreck.x + x) / CELL), Math.floor((this.wreck.z + z) / CELL)]);
      this.shut(chunks, cells);
    }
  }
  // how the floor leans, once it means it: they are pressed back
  get tilt() { return .06 * ease((this.t - FLIGHT.full) / 2) * (1 - ease((this.t - FLIGHT.white[0]) / 2)); }
  // (for audio.js) how much of all this there is: the air, the rattling, and how thin it has got
  get sound() {
    const t = this.t, F = FLIGHT, w = F.white[0];
    return { on: this.on, power: this.power * (1 - .75 * this.air), roll: this.roll, air: this.air, rattle: ease((t - F.roll) / 8) * (1 - unit((t - F.cables) / 4)), thin: ease((t - w + 2.3) / 3.6), gone: ease((t - w - .3) / 1.9) };
  }
}
