// The slides (arch-play.js), as something solid to whatever is not going down them: the creature, its feet, and what it
// can be seen through. The cells know nothing of them. Each is taken as a row of balls along its axis, listed by the cells
// they come near. Pure: it needs the `cell(gx, gz)` / `ci` lookup of Chunks and the `slides` its blocks carry.
import { B, CELL } from './genlib.js';
import { frameAt } from './slidemesh.js';

const REACH = 0.45;   // a ball is listed in every cell this close to it (m): no query may ask wider than that
const F = {};

// What there is of slides about cell (gx, gz) of block c: a list of { x, y, z, r, tube }, or null
export function pipesAt(src, c, gx, gz) {
  if (!c.slides || src.rock) return null;
  if (c.pipes === undefined || (c.pipesDue && !--c.pipesDue)) build(src, c, Math.floor(gx / B), Math.floor(gz / B));
  return (c.pipes && c.pipes.get(gx - Math.floor(gx / B) * B + (gz - Math.floor(gz / B) * B) * B)) || null;
}
function build(src, c, bi, bj) {
  const ci = src.ci, map = new Map();
  c.pipesDue = 0;
  // (a slide is kept with the block it begins in, which need not be the one it passes through)
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
    const o = a || b ? src.cell((bi + a) * B, (bj + b) * B) : c;
    if (!o) { c.pipesDue = 3000; continue; }   // (not there yet: asked again later)
    for (const { pts, r, tube } of o.slides || []) for (let k = 0; k < pts.length / 3; k++) {
      frameAt(pts, k, F);
      const x = pts[k * 3] + F.ux * r, y = pts[k * 3 + 1] + F.uy * r, z = pts[k * 3 + 2] + F.uz * r, w = r + REACH;
      let q = null;
      for (let j = Math.floor((z - w) / CELL); j <= Math.floor((z + w) / CELL); j++) for (let i = Math.floor((x - w) / CELL); i <= Math.floor((x + w) / CELL); i++) {
        const u = i - bi * B, v = j - bj * B;
        if (u < 0 || v < 0 || u >= B || v >= B) continue;
        const at = u + v * B;
        if (!map.has(at)) map.set(at, []);
        map.get(at).push(q ||= { x, y, z, r, tube });
      }
    }
  }
  c.pipes = map.size ? map : null;
  src.ci = ci;
}
// is the point in one? returns which ball of it
export function within(L, x, y, z) {
  for (const q of L) if ((q.tube || y < q.y) && (x - q.x) ** 2 + (y - q.y) ** 2 + (z - q.z) ** 2 < q.r * q.r) return q;
  return null;
}
// does the line from a to b go through one? (not judged: the last hand's breadth, where a foot stands)
export function crossed(L, ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, l2 = dx * dx + dy * dy + dz * dz || 1e-9, end = 1 - 0.12 / Math.sqrt(l2);
  for (const q of L) {
    const t = Math.max(0, Math.min(end, ((q.x - ax) * dx + (q.y - ay) * dy + (q.z - az) * dz) / l2)), y = ay + dy * t;
    if ((q.tube || y < q.y) && (ax + dx * t - q.x) ** 2 + (y - q.y) ** 2 + (az + dz * t - q.z) ** 2 < q.r * q.r * 0.88) return true;
  }
  return false;
}
// does a box `w` either side of the line from (x0, z0) to (x1, z1), between two heights, touch one?
export function swept(L, x0, z0, x1, z1, lo, hi, w) {
  const dx = x1 - x0, dz = z1 - z0, l2 = dx * dx + dz * dz || 1e-9;
  for (const q of L) {
    if (hi <= q.y - q.r || lo >= q.y + q.r) continue;
    const t = Math.max(0, Math.min(1, ((q.x - x0) * dx + (q.z - z0) * dz) / l2));
    if ((x0 + dx * t - q.x) ** 2 + (z0 + dz * t - q.z) ** 2 < (q.r + w) ** 2) return true;
  }
  return false;
}
