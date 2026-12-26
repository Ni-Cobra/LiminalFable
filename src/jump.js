// Plan the last stride and the push while there is still ground to push on.
// After takeoff only gravity, water and contact can change the flight, but for a lean onto a ledge.
import { CELL, SWIM, STEP_UP, JUMP_UP, BODY as TALL, storeyAt, floorOf, ceilOf } from './genlib.js';
import { unit } from './kinematics.js';

export const GRAVITY = 9.81;
const HEIGHT = JUMP_UP + .03, LIFT = Math.sqrt(2 * GRAVITY * HEIGHT), FLIGHT = 2 * LIFT / GRAVITY;
// Standing still, with nowhere to jump to: a hop, off the ankles
const HOP = { lift: Math.sqrt(2 * GRAVITY * .25), load: .12, crouch: .05 };

// Look along the actual run-up, on this storey. A drop in the floor is a
// gap even when there is a water surface level with the starting bank.
function drop(p, dx, dz, distance) {
  const c = p.chunks.cell(Math.floor((p.x + dx*distance)/CELL), Math.floor((p.z + dz*distance)/CELL), p.y + .9);
  if (!c) return false;
  const i = p.chunks.ci;
  if (c.soft?.[i]) return false;   // (going down a slope is no gap: relief.js)
  return floorOf(c, i, storeyAt(c, i, p.y, HEIGHT)) < p.y - STEP_UP;
}

// Touch screens have no Space bar, so there the operator jumps by themselves when the way they
// are going asks for it (main.js, through `keys.jumpPressed`, a wish like any other): at a drop of
// more than a step with a bank at about the same height on the far side, within the reach of the
// push; not where `noGap` (by a way out, which is a drop you mean to take). (Anything a jump could
// land them on is no higher than a step: they just walk up it.) Never at a wall, nothing without a
// bank to land on, and never standing or slow: routes never need a jump, so when in doubt it walks.
const BANK = .5;   // how much higher than the takeoff the far bank may be
export function autoJump(p, run, noGap = false) {
  const j = p.jump;
  if (noGap || !p.grounded || p.swimming || p.climb || p.climber.on || p.getup.on || j.loading || j.airborne || j.down || p.waterDepth >= SWIM) return false;
  const v = Math.hypot(p.vx, p.vz);
  if (v < .8) return false;
  const dx = p.vx/v, dz = p.vz/v;
  const at = (d) => {
    const c = p.chunks.cell(Math.floor((p.x + dx*d)/CELL), Math.floor((p.z + dz*d)/CELL), p.y + .9);
    if (!c) return null;
    const i = p.chunks.ci, k = storeyAt(c, i, p.y, HEIGHT), f = floorOf(c, i, k);
    return f > 5000 ? null : { f: c.soft?.[i] ? p.y : f, c: ceilOf(c, i, k) };
  };
  // ground covered while the knees load
  const lead = v * (run ? .2 : .36 - .06*unit(v/2.7));
  for (let d = .05; d <= lead + .2; d += .05) {
    const g = at(d);
    if (!g || g.f - p.y > STEP_UP) return false;
    if (g.f - p.y >= -STEP_UP) continue;
    // a bank on the far side, a shoe-length on, within the push's reach from about here
    for (let e = d + .25; e <= d + (run ? 4 : 3) - .1; e += .0625) {
      const b = at(e);
      if (!b) return false;
      if (b.f >= p.y - STEP_UP && b.f <= p.y + BANK && b.c - b.f >= TALL) return true;
    }
    return false;
  }
  return false;
}

export class Jump {
  constructor() { this.reset(); }
  reset() {
    this.down = this.loading = this.airborne = false;
    this.crouch = this.time = 0; this.hop = false; this.flight = FLIGHT;
  }
  prepare(dt, p, pressed, sprint, moving) {
    if (pressed && !this.down && !this.loading && p.grounded && !p.swimming && !p.climb && p.waterDepth < SWIM) {
      this.loading = true;
      this.sprint = sprint;
      this.plant = null;
      this.time = 0;
      this.hop = !moving && p.speed < .8;
      this.duration = this.hop ? HOP.load : sprint ? .2 : .36 - .06*unit(p.speed/2.7);
    }
    this.down = pressed;
    if (!this.loading) return;
    this.time += dt;
    // Flex both knees, then extend quickly over the last third of the push.
    const u = unit(this.time/this.duration);
    this.crouch = (this.hop ? HOP.crouch : this.sprint ? .085 : .21) * Math.sin(Math.PI * u**1.45)**2;

    // Shorten the final step if the run-up would carry the last foot
    // off the lip before it can push. Keep the line of that plant.
    const v = Math.hypot(p.vx, p.vz);
    if (v < .001) return;
    const dx = p.vx/v, dz = p.vz/v;
    const left = Math.max(dt,this.duration-this.time+dt);
    for (let d = 0; d < v*left+.04; d += .04) {
      if (!drop(p, dx, dz, d)) continue;
      // Spread braking over the time still available, right down to
      // the last few centimetres. The planted foot can then redirect it.
      const brake = Math.max(0, v - Math.max(0,d-.04)/left);
      p.vx -= brake*dx; p.vz -= brake*dz;
      this.plant = { dx, dz };
      return;
    }
    this.plant = null;
  }
  push(p, moving) {
    if (!this.loading) return;
    if (!p.grounded || p.swimming) {
      this.loading = false; this.crouch = 0;
      return;
    }
    if (this.time + 1e-8 < this.duration) return;
    const v = Math.hypot(p.vx, p.vz);
    const dx = this.plant?.dx ?? p.vx/(v || 1), dz = this.plant?.dz ?? p.vz/(v || 1);
    if (moving && this.hop && this.plant) this.hop = false;   // (there is something to get over after all)
    const lift = this.hop ? HOP.lift : LIFT;
    this.flight = 2 * lift / GRAVITY;
    const limit = this.sprint ? 4.6 : 3;
    let reach = v * this.flight;
    if (moving && (v > .1 || this.plant)) {
      // Aim a shoe-length onto the far side. On level ground preserve
      // momentum. At a wide gap give it the full available push.
      let gap = false;
      for (let d = 0; d <= limit; d += .0625) {
        if (drop(p, dx, dz, d)) {
          if (!gap && d > reach + .35) break;
          gap = true;
        } else if (gap) {
          reach = d + .22;
          break;
        }
        if (gap) reach = limit;
      }
    }
    const impulse = Math.min(limit, reach) / this.flight - v;
    p.vx += dx * impulse; p.vz += dz * impulse;
    p.vy += lift;
    p.grounded = false;
    this.crouch = 0; this.loading = false; this.airborne = true;
    this.time = 0;
    p.events.push({ type: 'jump', hop: this.hop, run: this.sprint, x: p.x, z: p.z });
  }
  // Up against the thing they are jumping onto, the wall has taken all their speed by the time they are
  // over its edge: lean onto it. Never faster than a slow walk, so a jump in the open goes where it was aimed.
  lean(dt, p, wx, wz) {
    const w = Math.hypot(wx, wz);
    if (!this.airborne || w < .1) return;
    const on = (p.vx*wx + p.vz*wz)/w;
    if (on < 1.5) { const k = Math.min(1.5 - on, 14*dt)/w; p.vx += wx*k; p.vz += wz*k; }
  }
  travel(dt) {
    // Resolve the fraction of a step that actually precedes touchdown
    // at takeoff height. A lower floor leaves the body in free fall.
    if (!this.airborne) return dt;
    const left = this.flight - this.time;
    this.time += dt;
    return left > 0 ? Math.min(left, dt) : dt;
  }
}
