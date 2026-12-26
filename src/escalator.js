// The escalator of the mall's way out (level 2), as far as it goes. Its head is in the last block of a hallway (arch-mall.js), where it goes down
// in an open well of cells; at the block's end it goes in under the end wall, and on from there, 26 m down in all, it is not cells at all: whatever
// lies over it, a shop or another hallway's, knows nothing of it. It is drawn by itself (chunkgen.js), and the body walks on spans put under
// those cells' own. Pure.
//
// A `run` is one escalator: (gx, gz) the global cell of its head (k 0, on the hallway's floor `base`) in its first lane (j 0), `ax` whether it
// goes along z, `dir` which way. k counts cells along it, down RISE each; j lanes 0..3 across (balustrade, step, step, balustrade), 1 m up.
import { B, CELL } from './genlib.js';

export const RISE = .25;       // down per cell (the models' handrails go by it: 1 in 2)
export const MOUTH = 29;       // the first cell that is under the end wall
export const END = 104;        // ... and the last there is
export const HIGH = 3.2;       // room over the steps, under the wall
export const SPEED = .75;      // how fast it takes somebody standing on it along (m/s)
export const SINK = 20;        // m down, where they are gone (exits.js)
const LAMPS = [34, 50];        // the last two there are
const WIDE = 4 * CELL;

// the global cell of (k, j)
export const cellOf = (r, k, j) => (r.ax ? [r.gx + j, r.gz + k * r.dir] : [r.gx + k * r.dir, r.gz + j]);
// ... and the other way about: which part of it under the wall the global cell (x, z) is over, or null
export function under(r, x, z) {
  const j = r.ax ? x - r.gx : z - r.gz, k = (r.ax ? z - r.gz : x - r.gx) * r.dir;
  return j >= 0 && j < 4 && k >= MOUTH && k <= END ? { k, j } : null;
}
// is the global cell (x, z) one of its sides: a balustrade, or the parapet round the well? Nobody gets up on those (getup.js)
export function sideOf(r, x, z) {
  const j = r.ax ? x - r.gx : z - r.gz, k = (r.ax ? z - r.gz : x - r.gx) * r.dir;
  return k >= 0 && k <= END && (j === 0 || j === 3 || ((j === -1 || j === 4) && k < MOUTH));
}
export const floorAt = (r, k) => r.base - k * RISE;
// the head's middle (world m) and the way it goes down
export function headOf(r) {
  return r.ax ? { x: (r.gx + 2) * CELL, z: (r.gz + .5) * CELL, dx: 0, dz: r.dir } : { x: (r.gx + .5) * CELL, z: (r.gz + 2) * CELL, dx: r.dir, dz: 0 };
}
// where (x, z) is by it: s metres along from the head, a to the side
export function along(r, x, z) {
  const h = headOf(r), u = x - h.x, v = z - h.z;
  return { s: u * h.dx + v * h.dz, a: u * h.dz - v * h.dx };
}
// the nearest place on it to (x, z): where it is heard from
export function nearOn(r, x, z) {
  const h = headOf(r), s = Math.max(0, Math.min(END * CELL, along(r, x, z).s));
  return { x: h.x + h.dx * s, z: h.z + h.dz * s };
}

// does any of it lie over block (bi, bj)?
export function over(r, bi, bj) {
  const [ax, az] = cellOf(r, 0, 0), [bx, bz] = cellOf(r, END, 3);
  return Math.max(ax, bx) >= bi * B && Math.min(ax, bx) < (bi + 1) * B && Math.max(az, bz) >= bj * B && Math.min(az, bz) < (bj + 1) * B;
}

// ---- what of it is in block (bi, bj)
const DIM = [.12, .116, .106];
// the light there is at s metres along: nearly none, and the two lamps
export function glowAt(s) {
  let e = 1;
  for (const k of LAMPS) e += 3 * Math.exp(-(((s - k * CELL) / 2.2) ** 2));
  return [DIM[0] * e, DIM[1] * e, DIM[2] * e, 0];
}
// its handrails, decks and panes, 2.5 m at a time, as props (details.js), from head to foot: those whose middle is in the block
export function rails(r, bi, bj) {
  const out = [], up = r.ax ? [0, -r.dir] : [-r.dir, 0], front = [-up[1], up[0]];
  for (let k = 1; k + 4 <= END; k += 5) {
    const [x0, z0] = cellOf(r, k, 0), [x1, z1] = cellOf(r, k + 4, 3);
    const x = Math.min(x0, x1), z = Math.min(z0, z1), w = Math.abs(x1 - x0) + 1, d = Math.abs(z1 - z0) + 1;
    if (x + w / 2 < bi * B || x + w / 2 >= (bi + 1) * B || z + d / 2 < bj * B || z + d / 2 >= (bj + 1) * B) continue;
    const p = { name: 'escalator', x, z, w, d, yaw: Math.atan2(front[0], front[1]), y: floorAt(r, k + 2) - .75, h: .75, floor: null };
    if (k + 2 >= MOUTH) { const l = glowAt((k + 2) * CELL); p.light = [...l, 0, 0, 0, p.y]; }   // (the cells there have someone else's light)
    out.push(p);
  }
  return out;
}

// Everything of it that is under the wall, in block (bi, bj): quad(points, normal, layer, lights), with `lights` one per point.
// finish: the layers of its steps, its walls, its ceiling and its lamps
export function mesh(r, bi, bj, finish, quad) {
  const { tread, wall, ceil, lamp } = finish, h = headOf(r);
  const at = (s, a, y) => [h.x + h.dx * s + h.dz * a, y, h.z + h.dz * s - h.dx * a];
  // (j goes towards +x or +z, `a` to the right of the way down: the same or not)
  const side = (j) => (r.ax ? (j - 2) * CELL * r.dir : -(j - 2) * CELL * r.dir);
  let lo = 1e9, hi = -1e9;
  for (let k = MOUTH; k <= END; k++) for (let j = 0; j < 4; j++) {
    const [gx, gz] = cellOf(r, k, j);
    if (gx < bi * B || gx >= (bi + 1) * B || gz < bj * B || gz >= (bj + 1) * B) continue;
    const s0 = (k - .5) * CELL, s1 = (k + .5) * CELL, y = floorAt(r, k), c0 = r.base - s0 * RISE / CELL + HIGH, c1 = r.base - s1 * RISE / CELL + HIGH;
    const a0 = side(j), a1 = side(j + 1), L0 = glowAt(s0), L1 = glowAt(s1), up = y + RISE;
    lo = Math.min(lo, y); hi = Math.max(hi, c0);
    quad([at(s0, a0, y), at(s1, a0, y), at(s1, a1, y), at(s0, a1, y)], [0, 1, 0], tread, [L0, L1, L1, L0]);
    // the riser behind it, seen from further down
    const R = L0.map((v) => v * .55);
    quad([at(s0, a0, y), at(s0, a1, y), at(s0, a1, up), at(s0, a0, up)], [h.dx, 0, h.dz], tread, [R, R, R, R]);
    quad([at(s0, a0, c0), at(s1, a0, c1), at(s1, a1, c1), at(s0, a1, c0)], [0, -1, 0], ceil, [L0, L1, L1, L0]);
    // the walls either side
    for (const [edge, mine, inward] of [[a0, j === 0, 1], [a1, j === 3, -1]]) {
      if (!mine) continue;
      const out = (side(4) - side(0) > 0 ? 1 : -1) * inward;
      quad([at(s0, edge, y), at(s1, edge, y), at(s1, edge, c1), at(s0, edge, c0)], [h.dz * out, 0, -h.dx * out], wall, [L0, L1, L1, L0]);
    }
    if (k === END) quad([at(s1, a0, y), at(s1, a1, y), at(s1, a1, c1), at(s1, a0, c1)], [-h.dx, 0, -h.dz], wall, [L1, L1, L1, L1]);
    if (LAMPS.includes(k) && (j === 1 || j === 2)) {
      const E = [2.2, 2.1, 1.85, 0], drop = .02;
      quad([at(s0, a0, c0 - drop), at(s1, a0, c1 - drop), at(s1, a1, c1 - drop), at(s0, a1, c0 - drop)], [0, -1, 0], lamp, [E, E, E, E]);
    }
  }
  return lo > hi ? null : [lo, hi];
}

// Standing on it, or walking: the step takes them down. Returns how far it moves them (x, z) in dt, or null if they are not on it
export function carried(r, p, dt) {
  const { s, a } = along(r, p.x, p.z), k = Math.round(s / CELL);
  if (!p.grounded || Math.abs(a) > WIDE / 2 || k < 1 || k >= END || Math.abs(p.y - floorAt(r, k)) > .4) return null;
  const h = headOf(r);
  return [h.dx * SPEED * dt, h.dz * SPEED * dt];
}
