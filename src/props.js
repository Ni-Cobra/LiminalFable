// Loose objects share the furniture recipes. Compose the rotations of the object
// and its parts in the worker, including for rods, handles and sloped keypads.
import { model } from './models.js';

const sizes = {
  radio: [.44, .18, .273], flask: [.122, .122, .322], phone: [.23, .26, .18],
  suitcase: [.64, .21, .486], fan: [.334, .23, .465],
  files: [.5, .36, 1.36], chair: [1, 1, .91], cartons: [1, .5, .84],
};

// Unit quaternion, local pitch followed by yaw.
export function rotation(yaw, pitch = 0) {
  const s = Math.sin(yaw / 2), c = Math.cos(yaw / 2), t = Math.sin(pitch / 2), u = Math.cos(pitch / 2);
  return [c*t, s*u, -s*t, c*u];
}

export function compose([x, y, z, w], [a, b, c, d]) {
  return [w*a + x*d + y*c - z*b, w*b - x*c + y*d + z*a,
    w*c + x*b - y*a + z*d, w*d - x*a - y*b - z*c];
}

function rotate([a, b, c, d], x, y, z) {
  const u = 2*(b*z - c*y), v = 2*(c*x - a*z), w = 2*(a*y - b*x);
  return [x + d*u + b*w - c*v, y + d*v + c*u - a*w, z + d*w + a*v - b*u];
}

// No additional collision cells. The clear space in front of a wall is narrow,
// and a floor object must be lower than a step. Measure the rotated assembly
// before placing it, so even a sideways one stays within those limits.
export function loose(name, surface, r, emit, x = 0, y = 0, z = 0) {
  const wall = surface === 'wall', ceiling = surface === 'ceiling', upright = surface === 'upright';
  const file = name === 'files';
  const turn = r.range(-1, 1) * (file ? .09 : wall || upright ? .48 : Math.PI);
  const tilt = upright ? 0 : r.range(-1, 1) * (file ? .09 : wall ? .52 : 1.38);
  const roll = upright ? 0 : r.range(-1, 1) * (file ? .65 : Math.PI);
  const pose = compose(rotation(turn, tilt), [0, 0, Math.sin(roll / 2), Math.cos(roll / 2)]);
  const parts = [], lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  model(name, ...sizes[name], r, (u, v, t, w, h, d, color, mat, yaw = 0, pitch = 0, round) => {
    const p = rotate(pose, u, v, t), q = compose(pose, rotation(yaw, pitch));
    const a = rotate(q, w/2, 0, 0), b = rotate(q, 0, h/2, 0), c = rotate(q, 0, 0, d/2);
    for (let i = 0; i < 3; i++) {
      const extent = Math.abs(b[i]) + (round ? Math.hypot(a[i], c[i]) : Math.abs(a[i]) + Math.abs(c[i]));
      lo[i] = Math.min(lo[i], p[i] - extent);
      hi[i] = Math.max(hi[i], p[i] + extent);
    }
    parts.push({ p, w, h, d, color, mat, round, q });
  });
  x -= (lo[0] + hi[0]) / 2;
  if (wall) {
    const depth = hi[2] - lo[2];
    // Don't break through the other face of a single-cell partition.
    if (depth > .64) return;
    y += r.range(file ? -.16 : .18, 1.91 - (hi[1] - lo[1])) - lo[1];
    z += Math.max(depth - .49, Math.min(r.range(.085, .15), depth * .72)) - hi[2];
  } else {
    z -= (lo[2] + hi[2]) / 2;
    const span = hi[1] - lo[1];
    if (upright) y -= lo[1];
    else if (ceiling) y -= lo[1] + Math.min(.59, span * r.range(.39, .82));
    else {
      if (span > .54) return;  // leave the underside of a 40 cm slab intact
      y += Math.max(span - .39, Math.min(.15, span * r.range(.33, .77))) - hi[1];
    }
  }
  for (const { p, w, h, d, color, mat, round, q } of parts)
    emit(x + p[0], y + p[1], z + p[2], w, h, d, color, mat, 0, 0, round, q);
}
