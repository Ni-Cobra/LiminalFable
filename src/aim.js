// A reach in angle space. For a fixed endpoint the minimum-jerk curve
// is a quintic. Retarget from the current angle, velocity AND acceleration
// whenever more mouse travel arrives, including halfway through braking.
import { clamp } from './kinematics.js';

export const SENSITIVITY = .0021;

class Reach {
  constructor() { this.reset(0); }
  reset(x) {
    this.x = this.goal = x;
    this.v = this.a = this.remaining = 0;
  }
  advance(h) {
    if (this.remaining <= 0) return;
    if (h >= this.remaining) { this.reset(this.goal); return; }
    const t = this.remaining, u = h/t;
    const d = this.goal - this.x, v = this.v*t, a = this.a*t*t;
    const c3 = 10*d - 6*v - 1.5*a;
    const c4 = -15*d + 8*v + 1.5*a;
    const c5 = 6*d - 3*v - .5*a;
    this.x += u*(v + u*(.5*a + u*(c3 + u*(c4 + u*c5))));
    this.v = (v + u*(a + u*(3*c3 + u*(4*c4 + 5*u*c5)))) / t;
    this.a = (a + u*(6*c3 + u*(12*c4 + 20*u*c5))) / (t*t);
    this.remaining -= h;
  }
}

export class Aim {
  constructor() {
    this.yaw = new Reach();
    this.pitch = new Reach();
  }
  reset(p) {
    this.yaw.reset(p.yaw);
    this.pitch.reset(p.pitch);
    this.changed = false;
  }
  mouse(dx, dy) {
    // Preserve unwrapped travel through a full revolution. Never queue
    // several seconds of spinning if the mouse delivers a huge delta.
    const yaw = this.yaw;
    yaw.goal = clamp(yaw.goal - SENSITIVITY*dx, yaw.x - 2*Math.PI, yaw.x + 2*Math.PI);
    this.pitch.goal = clamp(this.pitch.goal - SENSITIVITY*dy, -1.5, 1.5);
    this.changed = true;
  }
  advance(dt, p) {
    const { yaw, pitch } = this;
    if (this.changed) {
      // Short tracking corrections take little time. The interval grows
      // with reach, with a floor for braking an already moving arm.
      const d = Math.hypot(yaw.goal - yaw.x, pitch.goal - pitch.x);
      const speed = Math.hypot(yaw.v, pitch.v);
      const duration = Math.max(.041 + .089*Math.sqrt(d) + .044*d, .034 + .006*speed);
      yaw.remaining = pitch.remaining = duration;
      this.changed = false;
    }
    if (yaw.remaining > 0) {
      yaw.advance(dt);
      pitch.advance(dt);
      p.yaw = yaw.x;
      p.pitch = clamp(pitch.x, -1.5, 1.5);
    }
  }
}
