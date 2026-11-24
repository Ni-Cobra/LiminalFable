// First-person walker over the cell field: a circle that slides along blocked cells, climbs
// anything up to one stair riser, and falls off everything else. A cell may have a second
// storey; the body is in whichever of the two spaces has room for it at its current height.
// In water too deep to stand in it swims (genlib.js): it floats with its feet SWIM under the
// surface and its head clear, goes at SWIM_SPEED, and hauls itself out wherever it swims into an
// edge no more than CLIMB above the surface.
import { CELL } from './worldgen.js';
import { SWIM, CLIMB, wade } from './genlib.js';

const R = 0.28, HEIGHT = 1.75, EYE = 1.62, STEP_UP = 0.32;
const WALK = 2.7, RUN = 5.0;

export class Player {
  constructor(chunks) {
    this.chunks = chunks;
    this.x = 0; this.y = 0; this.z = 0;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.yaw = 0; this.pitch = 0;
    this.grounded = false;
    this.camFeet = 0; this.bob = 0; this.stride = 0;
    this.waterLevel = -1e4; this.waterDepth = 0; this.under = false;
    this.swimming = false; this.swimT = 0; this.dryT = 9; this.breathT = 2; this.treadT = 1; this.haul = 0; this.wasUnder = false;
    this.speed = 0; this.surface = 0; this.frozen = false; this.fl = 0; this.upper = false; this.roomH = 2.6;
    this.boost = 1;   // fear: main.js raises it while something is after you
    this.events = [];
    this.ledge = null; this._run = false;
  }
  spawn(s) {
    this.x = s.x; this.y = s.y; this.z = s.z; this.yaw = s.yaw; this.pitch = s.falling ? -0.25 : 0;
    this.vx = this.vy = this.vz = 0;
    this.grounded = !s.falling; this.camFeet = s.y; this.stride = 0;
    this.wasInWater = false; this.swimming = false; this.haul = 0; this.wasUnder = false;
  }
  // can the body stand in / pass through this cell? sets this.fl to the floor it would be over
  blocked(gx, gz, feet) {
    const c = this.chunks.cell(gx, gz);
    if (!c) return true;
    const i = this.chunks.ci, f = c.F[i];
    if (f > 5000) return true;
    if (f <= feet + STEP_UP && c.C[i] - Math.max(f, feet) >= HEIGHT) { this.fl = f; return false; }
    if (!c.F2) return true;
    const g = c.F2[i];
    if (g > feet + STEP_UP || c.C2[i] - Math.max(g, feet) < HEIGHT) return true;
    this.fl = g;
    return false;
  }
  // could a swimmer haul itself out onto this cell (a floor no more than CLIMB above the water,
  // with room to stand)? returns that floor or null
  ledgeAt(gx, gz) {
    const c = this.chunks.cell(gx, gz);
    if (!c) return null;
    const i = this.chunks.ci, top = this.waterLevel + CLIMB + 0.02;
    if (c.F[i] <= top && c.C[i] - c.F[i] >= HEIGHT) return c.F[i];
    if (c.F2 && c.F2[i] <= top && c.C2[i] - c.F2[i] >= HEIGHT) return c.F2[i];
    return null;
  }
  // push the circle out of blocked cells; returns the highest floor it rests on. A swimmer pushed
  // back by an edge it is swimming into, low enough to climb, remembers it in this.ledge
  collide() {
    const feet = this.y, sw = this.swimming, v = Math.hypot(this.vx, this.vz);
    for (let it = 0; it < 3; it++) {
      let hit = false;
      const gx0 = Math.floor((this.x - R) / CELL), gx1 = Math.floor((this.x + R) / CELL);
      const gz0 = Math.floor((this.z - R) / CELL), gz1 = Math.floor((this.z + R) / CELL);
      for (let gz = gz0; gz <= gz1; gz++) for (let gx = gx0; gx <= gx1; gx++) {
        if (!this.blocked(gx, gz, feet)) continue;
        const ax = gx * CELL, az = gz * CELL;
        const cx = Math.max(ax, Math.min(this.x, ax + CELL)), cz = Math.max(az, Math.min(this.z, az + CELL));
        const dx = this.x - cx, dz = this.z - cz, d2 = dx * dx + dz * dz;
        if (d2 >= R * R) continue;
        hit = true;
        if (sw && d2 > 1e-10 && v > 0.3) {
          const d = Math.sqrt(d2), into = -(dx * this.vx + dz * this.vz) / (d * v);
          if (into > 0.45 && (!this.ledge || into > this.ledge.into)) {
            const f = this.ledgeAt(gx, gz);
            if (f !== null) this.ledge = { f, x: cx - (dx / d) * 0.12, z: cz - (dz / d) * 0.12, into };
          }
        }
        if (d2 > 1e-10) { const d = Math.sqrt(d2), p = (R - d) / d; this.x += dx * p; this.z += dz * p; }
        else {
          const l = this.x - ax, r = ax + CELL - this.x, u = this.z - az, b = az + CELL - this.z, m = Math.min(l, r, u, b);
          if (m === l) this.x = ax - R; else if (m === r) this.x = ax + CELL + R; else if (m === u) this.z = az - R; else this.z = az + CELL + R;
        }
      }
      if (!hit) break;
    }
    let ground = -1e9;
    const gx0 = Math.floor((this.x - R) / CELL), gx1 = Math.floor((this.x + R) / CELL);
    const gz0 = Math.floor((this.z - R) / CELL), gz1 = Math.floor((this.z + R) / CELL);
    for (let gz = gz0; gz <= gz1; gz++) for (let gx = gx0; gx <= gx1; gx++) {
      const ax = gx * CELL, az = gz * CELL;
      const cx = Math.max(ax, Math.min(this.x, ax + CELL)), cz = Math.max(az, Math.min(this.z, az + CELL));
      const dx = this.x - cx, dz = this.z - cz;
      if (dx * dx + dz * dz >= R * R * 0.98) continue;
      if (this.blocked(gx, gz, feet)) continue;
      if (this.fl > ground) ground = this.fl;
    }
    return ground;
  }
  update(dt, keys) {
    this.events.length = 0;
    const here = this.chunks.cell(Math.floor(this.x / CELL), Math.floor(this.z / CELL));
    this.frozen = !here;
    if (!here) return;
    const hi = this.chunks.ci;
    this.upper = !!here.F2 && here.F2[hi] < 5000 && this.y >= here.F2[hi] - STEP_UP;   // on the second storey
    this.surface = this.upper ? here.fm2[hi] : here.fm[hi];
    this.waterLevel = this.upper ? -1e4 : here.wat[hi];
    this.roomH = this.upper ? here.C2[hi] - here.F2[hi] : here.C[hi] - here.F[hi];
    this.waterDepth = Math.max(0, this.waterLevel - this.y);

    const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const run = keys.ShiftLeft || keys.ShiftRight;
    let wx = -Math.sin(this.yaw) * f + Math.cos(this.yaw) * s, wz = -Math.cos(this.yaw) * f - Math.sin(this.yaw) * s;
    const wl = Math.hypot(wx, wz);
    const sp = (run ? RUN : WALK) * this.boost * wade(this.waterDepth);   // swimming: SWIM_SPEED of it
    if (wl > 0) { wx = (wx / wl) * sp; wz = (wz / wl) * sp; }
    const acc = Math.min(1, dt * (this.swimming ? 4.5 : this.grounded ? 11 : 1.5));
    this.vx += (wx - this.vx) * acc; this.vz += (wz - this.vz) * acc;

    const px = this.x, pz = this.z;
    const dist = Math.hypot(this.vx, this.vz) * dt;
    const n = Math.max(1, Math.ceil(dist / 0.12));
    let ground = -1e9, climbed = false;
    this.ledge = null;
    for (let k = 0; k < n; k++) {
      this.x += (this.vx * dt) / n; this.z += (this.vz * dt) / n;
      ground = this.collide();
      if (this.grounded && ground > this.y && ground <= this.y + STEP_UP) this.y = ground;   // climb mid-step
      // swimming into an edge low enough to climb: haul yourself out onto it
      if (this.ledge && this.swimming && wl > 0 && this.y > this.waterLevel - SWIM - 0.45) {
        const L = this.ledge;
        this.x = L.x; this.z = L.z; this.y = L.f; this.vy = 0;
        this.swimming = false; this.grounded = true; climbed = true;
        this.vx *= 0.3; this.vz *= 0.3;
        this.haul = 1;
        this.events.push({ type: 'climb' });
        ground = this.collide();
        this.ledge = null;
        break;
      }
      this.ledge = null;
    }
    const moved = Math.hypot(this.x - px, this.z - pz);
    this.speed = moved / Math.max(dt, 1e-5);

    // vertical
    if (climbed) { this.waterLevel = -1e4; }
    const float = this.waterLevel - SWIM;   // where a swimmer's feet hang
    if (!climbed && float > ground + 1e-3 && this.y <= this.waterLevel + 0.02) {
      // too deep to stand in: the water carries you, your head just clear of it
      if (!this.swimming) {
        const v = -this.vy;
        if (!this.wasInWater) {   // (wading on into deeper water is quieter: the strokes say it)
          if (v > 2.5) this.events.push({ type: 'splash', v });
          else if (this.dryT > 0.8) this.events.push({ type: 'swimIn', v: Math.max(0, v) + Math.hypot(this.vx, this.vz) * 0.3 });
        }
        this.breathT = 1.2 + Math.random();
      }
      this.swimming = true; this.grounded = true; this.dryT = 0;
      this.vy += ((float - this.y) * 22 - this.vy * 5.5) * dt;   // buoyancy, and the water's drag
      this.y += this.vy * dt;
      if (this.y < ground) { this.y = ground; if (this.vy < 0) this.vy = 0; }
    } else if (this.y <= ground + 1e-4) {
      if (!this.grounded && this.vy < -3) this.events.push({ type: 'land', v: -this.vy });
      this.y = ground; this.vy = 0; this.grounded = true; this.swimming = false;
    } else if (this.grounded && this.y - ground <= 0.45) {
      this.y = ground; this.swimming = false;              // walking down a stair
    } else {
      this.grounded = false; this.swimming = false;
      const drag = this.waterDepth > 0.3 ? 5 : 0;
      this.vy -= 17 * dt;
      this.vy -= this.vy * Math.min(1, drag * dt);
      if (this.vy < -36) this.vy = -36;
      this.y += this.vy * dt;
      if (this.y <= ground) {
        if (this.vy < -3) this.events.push({ type: 'land', v: -this.vy });
        this.y = ground; this.vy = 0; this.grounded = true;
      }
    }
    if (!this.swimming) this.dryT += dt;
    // water transitions (falling into water you can stand in)
    const inWater = this.waterLevel > this.y + 0.04;
    if (inWater && !this.wasInWater && !this.swimming && this.vy < -2.5) this.events.push({ type: 'splash', v: -this.vy });
    this.wasInWater = inWater || this.swimming;

    // stride / footsteps / strokes / head bob
    if (this.swimming) {
      this.swimT += dt;
      if (this.speed > 0.3) {
        const before = Math.floor(this.stride);
        this.stride += moved / (run ? 1.7 : 1.3);
        if (Math.floor(this.stride) !== before) this.events.push({ type: 'stroke', v: Math.min(1.4, this.speed / 2.2), left: Math.floor(this.stride) & 1 });
        this.treadT = 0.8;
      } else if ((this.treadT -= dt) <= 0) {
        this.treadT = 1.1 + Math.random() * 1.3;           // treading water
        this.events.push({ type: 'tread' });
      }
      // breathing at the surface: faster when you hurry, or when something is after you
      const hard = this.boost > 1.05 || (run && this.speed > 2.5);
      if ((this.breathT -= dt) <= 0 && !this.under) {
        this.breathT = hard ? 1.3 + Math.random() * 0.5 : 2.6 + Math.random() * 2.2;
        this.events.push({ type: 'breath', hard });
      }
      // the swell lifts and drops you a little; each stroke pushes your head up
      const pull = Math.abs(Math.sin(this.stride * Math.PI));
      const want = Math.sin(this.swimT * 1.9) * 0.03 + Math.sin(this.swimT * 0.7 + 1) * 0.02 + (this.speed > 0.3 ? pull * 0.05 - 0.025 : 0);
      this.bob += (want - this.bob) * Math.min(1, dt * 6);
    } else if (this.grounded && this.speed > 0.4) {
      const len = run ? 1.45 : 1.0;
      const before = Math.floor(this.stride);
      this.stride += moved / len;
      if (Math.floor(this.stride) !== before) this.events.push({ type: 'step', run, left: Math.floor(this.stride) & 1 });
      const amp = Math.min(1, this.speed / WALK);
      this.bob += (Math.abs(Math.sin(this.stride * Math.PI)) * -0.045 * amp - this.bob) * Math.min(1, dt * 14);
    } else this.bob += (0 - this.bob) * Math.min(1, dt * 8);

    // climbing out takes a moment: the view comes up after the body
    this.haul = Math.max(0, this.haul - dt * 2.2);
    if (this.grounded) {
      this.camFeet += (this.y - this.camFeet) * (1 - Math.exp(-dt * (this.haul > 0 ? 7 : 15)));
      const lag = this.haul > 0 ? 1.4 : 0.5;
      if (this.camFeet < this.y - lag) this.camFeet = this.y - lag;
      if (this.camFeet > this.y + 0.5) this.camFeet = this.y + 0.5;
    } else this.camFeet = this.y;
    this.under = this.waterLevel > this.eyeY();
    if (this.wasUnder && !this.under && this.swimming) { this.events.push({ type: 'surface' }); this.breathT = 1.8 + Math.random(); }
    this.wasUnder = this.under;
  }
  eyeY() { return this.camFeet + EYE + this.bob; }
}
