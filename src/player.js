// First-person walker over the cell heightfield: a circle that slides along blocked cells,
// climbs anything up to one stair riser, and falls off everything else.
import { CELL } from './worldgen.js';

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
    this.speed = 0; this.surface = 0; this.frozen = false;
    this.events = [];
  }
  spawn(s) {
    this.x = s.x; this.y = s.y; this.z = s.z; this.yaw = s.yaw; this.pitch = s.falling ? -0.25 : 0;
    this.vx = this.vy = this.vz = 0;
    this.grounded = !s.falling; this.camFeet = s.y; this.stride = 0;
    this.wasInWater = false;
  }
  blocked(gx, gz, feet) {
    const c = this.chunks.cell(gx, gz);
    if (!c) return true;
    const i = this.chunks.ci, f = c.F[i];
    if (f > 5000 || f > feet + STEP_UP) return true;
    return c.C[i] - Math.max(f, feet) < HEIGHT;
  }
  // push the circle out of blocked cells; returns the highest floor it rests on
  collide() {
    const feet = this.y;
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
      if (this.blocked(gx, gz, feet)) continue;
      const ax = gx * CELL, az = gz * CELL;
      const cx = Math.max(ax, Math.min(this.x, ax + CELL)), cz = Math.max(az, Math.min(this.z, az + CELL));
      const dx = this.x - cx, dz = this.z - cz;
      if (dx * dx + dz * dz >= R * R * 0.98) continue;
      const f = this.chunks.cell(gx, gz).F[this.chunks.ci];
      if (f > ground) ground = f;
    }
    return ground;
  }
  update(dt, keys) {
    this.events.length = 0;
    const here = this.chunks.cell(Math.floor(this.x / CELL), Math.floor(this.z / CELL));
    this.frozen = !here;
    if (!here) return;
    const hi = this.chunks.ci;
    this.surface = here.fm[hi];
    this.waterLevel = here.wat[hi];
    this.waterDepth = Math.max(0, this.waterLevel - this.y);

    const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const s = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
    const run = keys.ShiftLeft || keys.ShiftRight;
    let wx = -Math.sin(this.yaw) * f + Math.cos(this.yaw) * s, wz = -Math.cos(this.yaw) * f - Math.sin(this.yaw) * s;
    const wl = Math.hypot(wx, wz);
    let sp = run ? RUN : WALK;
    sp *= 1 - 0.5 * Math.min(1, this.waterDepth / 1.1);
    if (wl > 0) { wx = (wx / wl) * sp; wz = (wz / wl) * sp; }
    const acc = Math.min(1, dt * (this.grounded ? 11 : 1.5));
    this.vx += (wx - this.vx) * acc; this.vz += (wz - this.vz) * acc;

    const px = this.x, pz = this.z;
    const dist = Math.hypot(this.vx, this.vz) * dt;
    const n = Math.max(1, Math.ceil(dist / 0.12));
    let ground = -1e9;
    for (let k = 0; k < n; k++) {
      this.x += (this.vx * dt) / n; this.z += (this.vz * dt) / n;
      ground = this.collide();
      if (this.grounded && ground > this.y && ground <= this.y + STEP_UP) this.y = ground;   // climb mid-step
    }
    const moved = Math.hypot(this.x - px, this.z - pz);
    this.speed = moved / Math.max(dt, 1e-5);

    // vertical
    if (this.y <= ground + 1e-4) {
      if (!this.grounded && this.vy < -3) this.events.push({ type: 'land', v: -this.vy });
      this.y = ground; this.vy = 0; this.grounded = true;
    } else if (this.grounded && this.y - ground <= 0.45) {
      this.y = ground;                                    // walking down a stair
    } else {
      this.grounded = false;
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
    // water transitions
    const inWater = this.waterLevel > this.y + 0.04;
    if (inWater && !this.wasInWater && this.vy < -2.5) this.events.push({ type: 'splash', v: -this.vy });
    this.wasInWater = inWater;

    // stride / footsteps / head bob
    if (this.grounded && this.speed > 0.4) {
      const len = run ? 1.45 : 1.0;
      const before = Math.floor(this.stride);
      this.stride += moved / len;
      if (Math.floor(this.stride) !== before) this.events.push({ type: 'step', run, left: Math.floor(this.stride) & 1 });
      const amp = Math.min(1, this.speed / WALK);
      this.bob += (Math.abs(Math.sin(this.stride * Math.PI)) * -0.045 * amp - this.bob) * Math.min(1, dt * 14);
    } else this.bob += (0 - this.bob) * Math.min(1, dt * 8);

    if (this.grounded) {
      this.camFeet += (this.y - this.camFeet) * (1 - Math.exp(-dt * 15));
      if (this.camFeet < this.y - 0.5) this.camFeet = this.y - 0.5;
      if (this.camFeet > this.y + 0.5) this.camFeet = this.y + 0.5;
    } else this.camFeet = this.y;
    this.under = this.waterLevel > this.eyeY();
  }
  eyeY() { return this.camFeet + EYE + this.bob; }
}
