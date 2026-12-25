// Small, allocation-free joint operations. World metres, +y up, yaw zero down -z.
// The walker also runs in Node without the renderer.
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const unit = x => clamp(x, 0, 1);
export const ease = x => { const t = unit(x); return t*t*(3 - 2*t); };
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const point = () => ({ x: 0, y: 0, z: 0 });

export function offset(out, root, yaw, right, up, forward) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  out.x = root.x + right*c - forward*s;
  out.y = root.y + up;
  out.z = root.z - right*s - forward*c;
}

// One driven degree of freedom. Integrate velocity first, in steps <= 1/120 s.
// w is the natural frequency in radians/s, zeta the damping ratio.
export class Joint {
  constructor() { this.reset(0); }
  reset(x) { this.x = x; this.v = 0; }
  drive(dt, target, w, zeta, force = 0) {
    this.v += dt * (w*w*(target - this.x) - 2*zeta*w*this.v + force);
    this.x += dt * this.v;
    return this.x;
  }
}

// Two rigid links with a preferred bend direction. Project the pole onto
// the joint circle. At full extension shorten the reach, never stretch bone.
export function bend(base, joint, end, a, b, px, py, pz) {
  let x = end.x - base.x, y = end.y - base.y, z = end.z - base.z;
  const length = Math.hypot(x, y, z);
  if (length < 1e-8) { x = 0; y = -1; z = 0; }
  else { x /= length; y /= length; z /= length; }
  const d = clamp(length, Math.abs(a-b) + .001, a+b - .0001);
  if (length !== d) {
    end.x = base.x + x*d; end.y = base.y + y*d; end.z = base.z + z*d;
  }
  const along = (a*a - b*b + d*d) / (2*d);
  const dot = x*px + y*py + z*pz;
  px -= dot*x; py -= dot*y; pz -= dot*z;
  if (px*px + py*py + pz*pz < 1e-10) {
    if (Math.abs(y) < .9) { px = -z; py = 0; pz = x; }
    else { px = y; py = -x; pz = 0; }
  }
  const h = Math.sqrt(Math.max(0, a*a-along*along)) / Math.hypot(px, py, pz);
  joint.x = base.x + x*along + px*h;
  joint.y = base.y + y*along + py*h;
  joint.z = base.z + z*along + pz*h;
}
