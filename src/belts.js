// Belts (level 6, arch-terminal.js): moving walkways, baggage belts, carousels. Each is a line through the world, a point every
// DS metres along the middle of its surface, half a width and a speed; what stands under it are ordinary raised cells, so
// everything that asks for a floor gets one, and it can be walked on, off and against anywhere. This is the line itself: drawing one,
// laying it on the cells, and finding where on it somebody is. beltmesh.js draws them, ride.js is the body on one, cargo.js what
// else is. Pure.
import { CELL, B } from './genlib.js';
import { clamp } from './kinematics.js';

export const DS = .25;         // from one point to the next (m), or as near as makes a whole number of them
export const LIP = .05;        // the steel edge of a baggage belt, over the rubber and outside it
export const BED = .45;        // how thick one is that hangs in the air
export const HIGH = .4;        // how high the rubber lies over the floor: a step
export const MOUTH = 1;        // how high a hole in a wall is that one goes through, over the rubber

// The points of a line through `way` ([x, y, z] ...; metres): its corners rounded with radius r, its height even from each to the next. loop: round again
export function lineOf(way, r, loop = false) {
  const out = [], n = way.length;
  const put = (x, y, z) => { const q = out.at(-1); if (!q || Math.hypot(x - q[0], z - q[2]) > 1e-4) out.push([x, y, z]); };
  for (let k = 0; k < n; k++) {
    const p = way[k], a = loop ? way[(k + n - 1) % n] : way[k - 1], b = loop ? way[(k + 1) % n] : way[k + 1];
    if (!a || !b) { put(...p); continue; }
    const la = Math.hypot(p[0] - a[0], p[2] - a[2]), lb = Math.hypot(b[0] - p[0], b[2] - p[2]);
    const ux = (p[0] - a[0]) / la, uz = (p[2] - a[2]) / la, vx = (b[0] - p[0]) / lb, vz = (b[2] - p[2]) / lb, turn = Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz);
    if (Math.abs(turn) < .02) { put(...p); continue; }
    const cut = Math.min(r * Math.tan(Math.abs(turn) / 2), la / 2, lb / 2), R = cut / Math.tan(Math.abs(turn) / 2), s = Math.sign(turn);
    const x0 = p[0] - ux * cut, z0 = p[2] - uz * cut, cx = x0 - uz * s * R, cz = z0 + ux * s * R, N = Math.max(4, Math.ceil(Math.abs(turn) * R / .2));
    for (let j = 0; j <= N; j++) {
      const t = turn * j / N, c = Math.cos(t), q = Math.sin(t), rx = x0 - cx, rz = z0 - cz;
      const h = j < N / 2 ? p[1] + (a[1] - p[1]) * cut / la * (1 - 2 * j / N) : p[1] + (b[1] - p[1]) * cut / lb * (2 * j / N - 1);
      put(cx + rx * c - rz * q, h, cz + rx * q + rz * c);
    }
  }
  if (loop) out.push(out[0]);
  // the same line, evenly divided
  let len = 0;
  const at = [0];
  for (let k = 1; k < out.length; k++) at.push(len += Math.hypot(out[k][0] - out[k - 1][0], out[k][2] - out[k - 1][2]));
  const m = Math.max(1, Math.round(len / DS)), pts = new Float64Array((m + 1) * 3);
  for (let j = 0, k = 1; j <= m; j++) {
    const s = len * j / m;
    while (k < at.length - 1 && at[k] < s) k++;
    const u = clamp((s - at[k - 1]) / (at[k] - at[k - 1] || 1), 0, 1);
    for (let i = 0; i < 3; i++) pts[j * 3 + i] = out[k - 1][i] + (out[k][i] - out[k - 1][i]) * u;
  }
  return { pts, len, d: len / m };
}

// Where along belt b the point (x, z) is: { s, side (to its right), y, tx, tz, bend (rad per metre) }, or null if it is not on it.
// y: only if its surface is within `tol` of that. out: the object to fill
export function onBelt(b, x, z, y, tol, out, pad = 0) {
  const P = b.pts, n = P.length / 3, half = b.half + pad;
  let best = half * half + 1e-6, at = -1, bu = 0;
  for (let k = 0; k < n - 1; k++) {
    const i = k * 3, rx = x - P[i], rz = z - P[i + 2], d2 = rx * rx + rz * rz;
    if (d2 > 9 * (half + b.d) ** 2) { k += Math.max(0, Math.floor((Math.sqrt(d2) - half) / b.d) - 2); continue; }   // (nowhere near for so long)
    const dx = P[i + 3] - P[i], dz = P[i + 5] - P[i + 2], l2 = dx * dx + dz * dz, t = (rx * dx + rz * dz) / l2;
    if (t < -.5 || t > 1.5 || (t < 0 && k === 0 && !b.loop) || (t > 1 && k === n - 2 && !b.loop)) continue;
    const u = clamp(t, 0, 1), ex = rx - u * dx, ez = rz - u * dz, q = ex * ex + ez * ez;
    if (q >= best || Math.abs(P[i + 1] + (P[i + 4] - P[i + 1]) * u - y) > tol) continue;
    best = q; at = k; bu = u;
  }
  return at < 0 ? null : pointAt(b, (at + bu) * b.d, out, x, z);
}
// the line at s metres along (past its ends it goes straight on)
export function pointAt(b, s, o, x, z) {
  const P = b.pts, n = P.length / 3 - 1;
  if (b.loop) s = ((s % b.len) + b.len) % b.len;
  const f = s / b.d, k = clamp(Math.floor(f), 0, n - 1), u = f - k, i = k * 3;
  const dx = P[i + 3] - P[i], dz = P[i + 5] - P[i + 2], l = Math.hypot(dx, dz);
  o.s = s; o.tx = dx / l; o.tz = dz / l;
  o.x = P[i] + dx * u; o.z = P[i + 2] + dz * u; o.y = P[i + 1] + (P[i + 4] - P[i + 1]) * clamp(u, 0, 1); o.slope = (P[i + 4] - P[i + 1]) / l;
  o.side = x === undefined ? 0 : -(x - o.x) * o.tz + (z - o.z) * o.tx;
  // (how it turns: from the piece before to the piece after)
  const a = b.loop ? (k + n - 1) % n : Math.max(0, k - 1), c = b.loop ? (k + 1) % n : Math.min(n - 1, k + 1), A = a * 3, C = c * 3;
  const ax = P[A + 3] - P[A], az = P[A + 5] - P[A + 2], cx = P[C + 3] - P[C], cz = P[C + 5] - P[C + 2];
  o.bend = a === c || u < 0 || u > 1 ? 0 : -Math.atan2(ax * cz - az * cx, ax * cx + az * cz) / (2 * b.d);   // (as yaw goes)
  return o;
}
// the cells whose middle it lies over: f(gx, gz, height of its surface there)
export function under(b, f) {
  const P = b.pts, o = {}, seen = new Set(), n = P.length / 3, r = Math.ceil(b.half / CELL) + 1;
  for (let k = 0; k < n; k++) {
    const gx = Math.floor(P[k * 3] / CELL), gz = Math.floor(P[k * 3 + 2] / CELL);
    for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) {
      const x = gx + u, z = gz + v, key = x + ',' + z;
      if (seen.has(key)) continue;
      seen.add(key);
      const q = onBelt(b, (x + .5) * CELL, (z + .5) * CELL, P[k * 3 + 1], 1.3, o);
      if (q) f(x, z, q.y);
    }
  }
}
// does any of it come over block (bi, bj)?
export function crosses(b, bi, bj) {
  const P = b.pts, S = B * CELL, x0 = bi * S - 1, z0 = bj * S - 1;
  for (let k = 0; k < P.length; k += 3) if (P[k] > x0 && P[k] < x0 + S + 2 && P[k + 2] > z0 && P[k + 2] < z0 + S + 2) return true;
  return false;
}
