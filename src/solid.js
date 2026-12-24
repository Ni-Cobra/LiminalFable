// The exact surfaces round a body, wherever it is: the faces of the rock (rock.js: flat polygons at any
// angle) and, in the rooms, the floors, walls and ceilings of the cells, as the same kind of face.
// What the operator collides with, stands on and climbs in the sports centre, and what the mesher drew.
// Pure JS (no three.js, no DOM).
//
// A face: { n: unit normal into the open, v: [x, y, z, ...] a convex polygon, counter-clockwise seen
// from the open, held: has holds, id, finish }, and what `ready` adds: its box, plane and edges.
import { B, CELL, SIDES, WALK_NY, floorOf, ceilOf, holdOf, finishOf } from './genlib.js';
import { S as SPACING } from './rock.js';
import { faceHolds, columnHolds, ladderHolds, ladderLow, tangents } from './holds.js';
import { hash } from './rng.js';

// the room, if any, that the block of cell (gx, gz) is taken up by on the floor height y is on
const boxAt = (r, gx, gz, y) => r.box(Math.floor(gx / B), Math.floor(gz / B), r.floorAt ? r.floorAt(y) : 0);

// Is what is at height y in cell (gx, gz) rock, and not one of the rooms set in it? Each floor of the level has
// rooms of its own; over and under them, and where there are none, there is nothing but rock.
export function isRock(chunks, gx, gz, y) {
  const r = chunks.rock;
  if (!r) return false;
  const b = boxAt(r, gx, gz, y);
  return !b || y < b[0] * SPACING || y >= b[1] * SPACING;
}

function ready(f) {
  if (f.box) return f;
  const { v, n } = f, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (let i = 0; i < v.length; i++) { const k = i % 3; if (v[i] < b[k]) b[k] = v[i]; if (v[i] > b[k + 3]) b[k + 3] = v[i]; }
  f.box = b;
  f.plane = n[0] * v[0] + n[1] * v[1] + n[2] * v[2];
  return f;
}

// the point of a face nearest to (x, y, z), into `out` [x, y, z]; returns the distance squared
const at = [0, 0, 0];
export function closest(f, x, y, z, out = at) {
  const { n, v } = f, m = v.length, h = n[0] * x + n[1] * y + n[2] * z - f.plane;
  const px = x - h * n[0], py = y - h * n[1], pz = z - h * n[2];
  let inside = true, best = 1e18;
  for (let i = 0; i < m; i += 3) {
    const j = i + 3 === m ? 0 : i + 3, ax = v[i], ay = v[i + 1], az = v[i + 2], ex = v[j] - ax, ey = v[j + 1] - ay, ez = v[j + 2] - az;
    const qx = px - ax, qy = py - ay, qz = pz - az;
    // (which side of the edge: e x q along n)
    if ((ey * qz - ez * qy) * n[0] + (ez * qx - ex * qz) * n[1] + (ex * qy - ey * qx) * n[2] >= 0) continue;
    inside = false;
    const l = ex * ex + ey * ey + ez * ez, t = l > 1e-12 ? Math.max(0, Math.min(1, (qx * ex + qy * ey + qz * ez) / l)) : 0;
    const cx = ax + t * ex, cy = ay + t * ey, cz = az + t * ez, d = (x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2;
    if (d < best) { best = d; out[0] = cx; out[1] = cy; out[2] = cz; }
  }
  if (inside) { out[0] = px; out[1] = py; out[2] = pz; return h * h; }
  return best;
}

// Where a ray (unit direction) first meets one of these faces: { t, f } or null. From behind a face
// only with `both`.
export function rayFaces(faces, ox, oy, oz, dx, dy, dz, max, both = false) {
  let t = max, hit = null;
  for (const f of faces) {
    const { n, v } = f, s = n[0] * dx + n[1] * dy + n[2] * dz;
    if (both ? Math.abs(s) < 1e-9 : s > -1e-9) continue;
    const u = (f.plane - n[0] * ox - n[1] * oy - n[2] * oz) / s;
    if (u < 0 || u >= t) continue;
    const x = ox + u * dx, y = oy + u * dy, z = oz + u * dz;
    let ok = true;
    for (let i = 0, m = v.length; i < m && ok; i += 3) {
      const j = i + 3 === m ? 0 : i + 3, ex = v[j] - v[i], ey = v[j + 1] - v[i + 1], ez = v[j + 2] - v[i + 2], qx = x - v[i], qy = y - v[i + 1], qz = z - v[i + 2];
      ok = (ey * qz - ez * qy) * n[0] + (ez * qx - ex * qz) * n[1] + (ex * qy - ey * qx) * n[2] >= -1e-7;
    }
    if (ok) { t = u; hit = f; }
  }
  return hit ? { t, f: hit } : null;
}

// ... or the rock, from cube to cube
export function raycast(rock, ox, oy, oz, dx, dy, dz, max, both = false) {
  const S = SPACING, d = [dx, dy, dz], c = [Math.floor(ox / S), Math.floor(oy / S), Math.floor(oz / S)], o = [ox, oy, oz], next = [], step = [], by = [];
  for (let k = 0; k < 3; k++) {
    step.push(d[k] > 0 ? 1 : -1);
    by.push(Math.abs(d[k]) < 1e-12 ? 1e18 : S / Math.abs(d[k]));
    next.push(Math.abs(d[k]) < 1e-12 ? 1e18 : ((c[k] + (d[k] > 0 ? 1 : 0)) * S - o[k]) / d[k]);
  }
  for (let at = 0; at <= max;) {
    const faces = rock.faces(c[0], c[1], c[2]);
    if (faces.length) {
      for (const f of faces) ready(f);
      const h = rayFaces(faces, ox, oy, oz, dx, dy, dz, max, both);
      if (h) return h;
    }
    const k = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2;
    at = next[k]; next[k] += by[k]; c[k] += step[k];
  }
  return null;
}

// ------------------------------------------------------------------------------------------
// Everything near a point, kept until the point has moved on
// ------------------------------------------------------------------------------------------
const REACH = 2.6, STAY = .6;   // metres gathered round it; how far it may go before they are gathered again
const quad = (n, v, held, id, finish, cell) => ready({ n, v, held, id, finish, cell });

export class Near {
  constructor() { this.x = this.y = this.z = 1e9; this.chunks = null; this.rock = null; this.faces = []; }
  forget() { this.x = 1e9; }
  // Every face within reach of (x, y, z). `rocky`: is any of it rock?
  gather(chunks, x, y, z) {
    if (this.chunks === chunks && this.rock === chunks.rock && Math.max(Math.abs(x - this.x), Math.abs(y - this.y), Math.abs(z - this.z)) < STAY) return this.faces;
    this.chunks = chunks; this.rock = chunks.rock; this.x = x; this.y = y; this.z = z;
    const out = this.faces = [], lo = [x - REACH, y - REACH, z - REACH], hi = [x + REACH, y + REACH, z + REACH];
    const add = (f) => { const b = f.box; if (b[0] <= hi[0] && b[3] >= lo[0] && b[1] <= hi[1] && b[4] >= lo[1] && b[2] <= hi[2] && b[5] >= lo[2]) out.push(f); };
    if (chunks.rock) {
      const S = SPACING, a = lo.map((v) => Math.floor(v / S)), b = hi.map((v) => Math.floor(v / S));
      for (let i = a[0]; i <= b[0]; i++) for (let j = a[1]; j <= b[1]; j++) for (let k = a[2]; k <= b[2]; k++) for (const f of chunks.rock.faces(i, j, k)) add(ready(f));
    }
    this.rocky = out.length > 0;
    // (the cells: one square per floor and ceiling, one strip per stretch of wall)
    for (let gz = Math.floor(lo[2] / CELL); gz <= hi[2] / CELL; gz++) for (let gx = Math.floor(lo[0] / CELL); gx <= hi[0] / CELL; gx++) this.cell(chunks, gx, gz, lo[1], hi[1]);
    return out;
  }
  cell(chunks, gx, gz, lo, hi) {
    const y = (lo + hi) / 2, c = chunks.cell(gx, gz, y), i = chunks.ci, out = this.faces;
    if (!c || c.F[i] > 5000 || (chunks.rock && !boxAt(chunks.rock, gx, gz, y))) return;
    const x0 = gx * CELL, x1 = x0 + CELL, z0 = gz * CELL, z1 = z0 + CELL, count = 1 + (c.decks ? c.decks.length : 0);
    for (let k = 0; k < count; k++) {
      const a = floorOf(c, i, k), b = ceilOf(c, i, k);
      if (a > 5000 || a > hi) break;
      if (b < lo || isRock(chunks, gx, gz, a + .5)) continue;
      const id = hash(gx, gz, k, 91);
      out.push(quad([0, 1, 0], [x0, a, z0, x0, a, z1, x1, a, z1, x1, a, z0], false, id, finishOf(c, i, k), true));
      out.push(quad([0, -1, 0], [x0, b, z0, x1, b, z0, x1, b, z1, x0, b, z1], false, id ^ 1, 0, true));
      const holds = holdOf(c, i, k);
      for (let d = 0; d < 4; d++) {
        const o = chunks.cell(gx + SIDES[d][0], gz + SIDES[d][1], y), j = chunks.ci;
        if (o && isRock(chunks, gx + SIDES[d][0], gz + SIDES[d][1], a + .5)) continue;   // (the way out into the gym)
        const n = o ? 1 + (o.decks ? o.decks.length : 0) : 0;
        let s = a;
        const strip = (t) => {
          if (t - s < 1e-3 || t < lo || s > hi) return;
          const v = d === 0 ? [x0, s, z1, x0, s, z0, x0, t, z0, x0, t, z1] : d === 1 ? [x1, s, z0, x1, s, z1, x1, t, z1, x1, t, z0]
            : d === 2 ? [x0, s, z0, x1, s, z0, x1, t, z0, x0, t, z0] : [x1, s, z1, x0, s, z1, x0, t, z1, x1, t, z1];
          const f = quad([-SIDES[d][0], 0, -SIDES[d][1]], v, !!((holds >> d) & 1), id ^ (2 + d), 0, true);
          f.wall = { side: d, plane: d === 0 ? gx : d === 1 ? gx + 1 : d === 2 ? gz : gz + 1, along: d < 2 ? gz : gx, lo: a + .22, hi: t - .07 };
          // (the baths have no holds but ladders: the middle of it, at the wall)
          if (f.held && chunks.world?.cfg.joints) {
            const m = ((d < 2 ? gz : gx) | 1) * CELL, p = f.wall.plane * CELL;
            f.ladder = d < 2 ? { x: p, z: m } : { x: m, z: p }; f.wall.lo = ladderLow(a, k ? -1e9 : c.wat[i]);
          }
          out.push(f);
        };
        for (let q = 0; q < n && s < b - 1e-3; q++) {
          const f = floorOf(o, j, q), h = ceilOf(o, j, q);
          if (f > 5000) break;
          if (f < b && h > s) { strip(f); s = Math.max(s, h); }
        }
        if (s < b - 1e-3) strip(b);
      }
    }
  }
}

// the holds of a face: the ones the mesher bolted there
export function holdsOf(f, seed) {
  if (f.holds) return f.holds;
  if (!f.held) return (f.holds = []);
  if (!f.wall) return (f.holds = faceHolds(seed, f));
  const { side, plane, along, lo, hi } = f.wall, t = tangents(f.n), p = plane * CELL;
  return (f.holds = (f.ladder ? ladderHolds(plane, along, lo, hi) : columnHolds(seed, side, plane, along, lo, hi)).map((h) => ({ ...h, x: side < 2 ? p : h.u, y: h.v, z: side < 2 ? h.u : p, n: f.n, tu: t.tu, tv: t.tv, roll: h.turn })));
}

// ------------------------------------------------------------------------------------------
// Walking on rock: slopes up to WALK_NY, steps up to STEP_UP, and nothing of the body in anything
// ------------------------------------------------------------------------------------------
// The lowest height at which a ball of radius r centred over (x, z) rests on face f from above
// (the height of its underside), or -1e9 if it would miss it
function rest(f, x, z, r) {
  const { n, v } = f, cx = x - n[0] * r, cz = z - n[2] * r, m = v.length;
  let inside = true, best = -1e9;
  for (let i = 0; i < m; i += 3) {
    const j = i + 3 === m ? 0 : i + 3, ax = v[i], ay = v[i + 1], az = v[i + 2], ex = v[j] - ax, ey = v[j + 1] - ay, ez = v[j + 2] - az;
    if (ez * (cx - ax) - ex * (cz - az) < 0) inside = false;
    // the ball coming down on the edge: the highest of y(t) + sqrt(r² - h(t)²)
    const px = ax - x, pz = az - z, a = ex * ex + ez * ez, b = px * ex + pz * ez, c = px * px + pz * pz;
    const h = (t) => { const q = r * r - (c + 2 * b * t + a * t * t); return q >= 0 ? ay + ey * t + Math.sqrt(q) : -1e9; };
    if (a > 1e-12) {
      const mid = -b / a, q = r * r - (c - b * b / a);
      if (q > 0) {
        const s = ey / Math.sqrt(a), off = Math.sqrt(q) * s / Math.sqrt(1 + s * s) / Math.sqrt(a);
        const lo = Math.max(0, mid - Math.sqrt(q / a) * .9999), hi = Math.min(1, mid + Math.sqrt(q / a) * .9999);
        if (hi >= lo) best = Math.max(best, h(Math.max(lo, Math.min(hi, mid + off))));
      }
    } else best = Math.max(best, h(0));
  }
  if (inside) best = (f.plane - n[0] * cx - n[2] * cz) / n[1] + n[1] * r;
  return best - r;
}
const FOOT = .16, R = .28;
// the ground under (x, z) no higher than `most`, for a foot of radius r: { y, f } or null
export function groundAt(faces, x, z, most, r = FOOT) {
  let y = -1e9, on = null;
  for (const f of faces) {
    if (f.n[1] < WALK_NY || f.box[0] > x + r || f.box[3] < x - r || f.box[2] > z + r || f.box[5] < z - r || f.box[1] > most) continue;
    const h = rest(f, x, z, r);
    if (h > y && h <= most) { y = h; on = f; }
  }
  return on ? { y, f: on } : null;
}
// Push the walker p out of the rock and find what is under and over it: { ground, roof, face }. The
// cells of the rooms are the walker's own business (player.js collide). In the air it is pushed
// straight out of what it hits and slides down it; on foot only sideways, over the ground it stands on.
const Q = [0, 0, 0], found = { ground: -1e9, roof: 1e9, face: null };
export function walkRock(p, faces, height, step, hit) {
  const air = !p.grounded, low = (air ? .02 : step) + R, n = Math.max(2, Math.ceil((height - R - low) / .3) + 1);
  for (let it = 0; it < 4; it++) {
    let deep = 1e-4, dx = 0, dy = 0, dz = 0;
    for (let k = 0; k < n; k++) {
      const y = p.y + low + (height - R - low) * k / (n - 1);
      for (const f of faces) {
        if (f.cell) continue;
        const m = f.n, h = m[0] * p.x + m[1] * y + m[2] * p.z - f.plane;
        if (h > R || h < -R) continue;
        const d = Math.sqrt(closest(f, p.x, y, p.z, Q)), on = d - Math.abs(h) < 1e-6;
        if (h < 0 && !on) continue;
        const depth = h < 0 ? R + d : R - d;
        if (depth <= deep) continue;
        const flat = on || d < 1e-6, x = flat ? m[0] : (p.x - Q[0]) / d, u = flat ? m[1] : (y - Q[1]) / d, z = flat ? m[2] : (p.z - Q[2]) / d;
        if (air) { if (u > WALK_NY && m[1] >= WALK_NY && depth < .12) continue; deep = depth; dx = x; dy = u; dz = z; }
        else {
          const w = Math.hypot(x, z);
          if (w < .12 || (u > 0 && m[1] >= WALK_NY)) continue;   // (the ground sees to itself)
          const out = Math.min(.12, depth / w);
          if (out > deep) { deep = out; dx = x / w; dy = 0; dz = z / w; }
        }
      }
    }
    if (deep <= 1e-4) break;
    p.x += dx * deep; p.y += dy * deep; p.z += dz * deep;
    const into = -(p.vx * dx + p.vy * dy + p.vz * dz);
    if (into > 0) { p.vx += into * dx; p.vy += into * dy; p.vz += into * dz; hit(dx, dz, into * Math.hypot(dx, dz)); }
  }
  const g = groundAt(faces, p.x, p.z, p.y + (air ? .1 : step));
  found.ground = g ? g.y : -1e9; found.face = g ? g.f : null; found.roof = 1e9;
  for (const f of faces) {
    if (f.n[1] > -.05 || f.box[4] < p.y + 1) continue;
    const h = rayFaces([f], p.x, p.y + 1, p.z, 0, 1, 0, 3);
    if (h) found.roof = Math.min(found.roof, p.y + 1 + h.t);
  }
  return found;
}
// Keep the lens in the open: on the near side of anything between it and the body, and clear of it
export function clearLens(l, faces, x, y, z, room = .1) {
  const dx = l.x - x, dy = l.y - y, dz = l.z - z, d = Math.hypot(dx, dy, dz);
  if (d > 1e-4) {
    const h = rayFaces(faces, x, y, z, dx / d, dy / d, dz / d, d);
    if (h) { l.x = x + dx * h.t / d; l.y = y + dy * h.t / d; l.z = z + dz * h.t / d; }
  }
  for (let it = 0; it < 3; it++) {
    let moved = false;
    for (const f of faces) {
      const h = f.n[0] * l.x + f.n[1] * l.y + f.n[2] * l.z - f.plane;
      if (h > room || h < -room) continue;
      const e = Math.sqrt(closest(f, l.x, l.y, l.z, Q));
      if (e >= room || (h < 0 && e - Math.abs(h) > 1e-6)) continue;
      const k = h < 0 ? room + e : room - e;
      if (e < 1e-6 || h < 0 || e - h < 1e-6) { l.x += f.n[0] * k; l.y += f.n[1] * k; l.z += f.n[2] * k; }
      else { l.x += (l.x - Q[0]) / e * k; l.y += (l.y - Q[1]) / e * k; l.z += (l.z - Q[2]) / e * k; }
      moved = true;
    }
    if (!moved) break;
  }
}
