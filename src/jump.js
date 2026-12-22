// Plan the last stride and the push while there is still ground to push on.
// After takeoff only gravity, water and contact can change the flight.
import { CELL, SWIM } from './genlib.js';
import { unit } from './kinematics.js';

export const GRAVITY = 9.81;
const HEIGHT = .5, LIFT = Math.sqrt(2 * GRAVITY * HEIGHT), FLIGHT = 2 * LIFT / GRAVITY;

// Look along the actual run-up, on this storey. A drop in the floor is a
// gap even when there is a water surface level with the starting bank.
function drop(p, dx, dz, distance) {
  const c = p.chunks.cell(Math.floor((p.x + dx*distance)/CELL), Math.floor((p.z + dz*distance)/CELL));
  if (!c) return false;
  const i = p.chunks.ci;
  const f = c.F2 && c.F2[i] <= p.y + HEIGHT ? c.F2[i] : c.F[i];
  return f < p.y - .45;
}

// Touch screens have no Space bar, so there the operator jumps by themselves when the way they
// are going asks for it (main.js, through `keys.jumpPressed`, a wish like any other):
// - a rise too high to step up (STEP_UP) and low enough to land on (RISE_MAX), met at a pace
//   that carries the body onto it: the knees start to load once the takeoff point, after the
//   run-up the loading takes, is just far enough back for the feet to clear the lip;
// - a drop of more than 0.45 m with a bank at about the same height on the far side, within
//   the reach of the push; none where `noGap` (by a way out, which is a drop you mean to take).
// Never a wall, nothing without a bank to land on, and never standing or slow: routes never
// need a jump, so when in doubt it walks.
const STEP_UP = .32, RISE_MAX = .45, R = .28, TALL = 1.75;
export function autoJump(p, run, noGap = false) {
  const j = p.jump;
  if (!p.grounded || p.swimming || p.climb || j.loading || j.airborne || j.down || p.waterDepth >= SWIM) return false;
  const v = Math.hypot(p.vx, p.vz);
  if (v < .8) return false;
  const dx = p.vx/v, dz = p.vz/v, ci = p.chunks.ci;
  const lead = v * (run ? .2 : .36 - .06*unit(v/2.7));   // ground covered while the knees load
  const at = (d) => {
    const c = p.chunks.cell(Math.floor((p.x + dx*d)/CELL), Math.floor((p.z + dz*d)/CELL));
    if (!c) return null;
    if (c.F2 && c.F2[ci] <= p.y + HEIGHT) return { f: c.F2[ci], c: c.C2[ci] };
    return { f: c.F[ci], c: c.C[ci] };
  };
  const rise = (h) => (LIFT - Math.sqrt(LIFT*LIFT - 2*GRAVITY*h)) / GRAVITY;   // time for the feet to clear h
  const far = lead + v*rise(RISE_MAX) + R + .3;
  for (let d = .05; d <= far; d += .05) {
    const g = at(d);
    if (!g || g.f > 5000) return false;
    const h = g.f - p.y;
    if (h > STEP_UP) {
      if (h > RISE_MAX || g.c - g.f < TALL || p.roof - p.y < TALL + h + .05) return false;   // a wall, or no room
      const need = lead + v*rise(h) + R;
      return d >= need - .05 && d <= need + .3;
    }
    if (h < -.45) {
      if (noGap || d > lead + .2) return false;
      // a bank on the far side, a shoe-length on, within the push's reach from about here
      for (let e = d + .25; e <= d + (run ? 4 : 3) - .1; e += .0625) {
        const b = at(e);
        if (!b || b.f > 5000) return false;
        if (b.f >= p.y - .45 && b.f <= p.y + STEP_UP && b.c - b.f >= TALL) return true;
      }
      return false;
    }
  }
  return false;
}

export class Jump {
  constructor() { this.reset(); }
  reset() {
    this.down = this.loading = this.airborne = false;
    this.crouch = this.time = 0;
  }
  prepare(dt, p, pressed, sprint) {
    if (pressed && !this.down && !this.loading && p.grounded && !p.swimming && !p.climb && p.waterDepth < SWIM) {
      this.loading = true;
      this.sprint = sprint;
      this.plant = null;
      this.time = 0;
      this.duration = sprint ? .2 : .36 - .06*unit(p.speed/2.7);
    }
    this.down = pressed;
    if (!this.loading) return;
    this.time += dt;
    // Flex both knees, then extend quickly over the last third of the push.
    const u = unit(this.time/this.duration);
    this.crouch = (this.sprint ? .085 : .21) * Math.sin(Math.PI * u**1.45)**2;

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
    const limit = this.sprint ? 4 : 3;
    let reach = v * FLIGHT;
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
    const impulse = Math.min(limit, reach) / FLIGHT - v;
    p.vx += dx * impulse; p.vz += dz * impulse;
    p.vy += LIFT;
    p.grounded = false;
    this.crouch = 0; this.loading = false; this.airborne = true;
    this.time = 0;
    p.events.push({ type: 'jump', run: this.sprint, x: p.x, z: p.z });
  }
  travel(dt) {
    // Resolve the fraction of a step that actually precedes touchdown
    // at takeoff height. A lower floor leaves the body in free fall.
    if (!this.airborne) return dt;
    const left = FLIGHT - this.time;
    this.time += dt;
    return left > 0 ? Math.min(left, dt) : dt;
  }
}
