// Ground that is meant to be ground: carpeted dunes, a lawn that rolls, sand. The generator makes them as it makes everything, cell by cell, and
// here the cells of them (`soft`) are given the heights of their four corners as well (`G`), out of what lies round each corner, so that the floor is
// one sheet that bends and not a pile of blocks. Two cells side by side have the same corners between them, so there is never a gap; where the
// sheet meets a floor that is not soft (a doorway, the pad under a piece of furniture, a path) it has the height of that. Steps, terraces and platforms stay as they are.
//
// `groundOf` is the height at a point, for everybody: the feet, the mesh, what lies about, the creature. The F of a soft cell is the middle of its own four, so whatever
// goes by whole cells (the walkability model, routes, the light) goes on as it did, and is never more than a hand's breadth out. Pure.
import { CELL, STEP_UP } from './genlib.js';

const REACH = 2.6;   // how far a corner looks round it (cells)
const BELL = [];     // [dx, dz, weight]: the cells round a corner, from it to (dx, dz)
for (let z = -3; z < 3; z++) for (let x = -3; x < 3; x++) { const d = Math.hypot(x + .5, z + .5); if (d < REACH) BELL.push([x, z, .5 + .5 * Math.cos(Math.PI * d / REACH)]); }

// The height of the floor of space s of a cell (a block, or one of its decks) at (x, z) in metres
export function groundOf(s, i, x, z) {
  if (!s.soft || !s.soft[i]) return s.F[i];
  const g = s.G, q = i * 4, u = Math.max(0, Math.min(1, x / CELL - Math.floor(x / CELL))), v = Math.max(0, Math.min(1, z / CELL - Math.floor(z / CELL)));
  return (g[q] * (1 - u) + g[q + 1] * u) * (1 - v) + (g[q + 2] * (1 - u) + g[q + 3] * u) * v;
}
// ... at the point of cell (gx, gz) nearest to (x, z), so that nobody has to be in it
export function groundNear(s, i, gx, gz, x, z) {
  if (!s.soft || !s.soft[i]) return s.F[i];
  const g = s.G, q = i * 4, u = Math.max(0, Math.min(1, x / CELL - gx)), v = Math.max(0, Math.min(1, z / CELL - gz));
  return (g[q] * (1 - u) + g[q + 1] * u) * (1 - v) + (g[q + 2] * (1 - u) + g[q + 3] * u) * v;
}
// A slope never takes the feet up by more than this for so much further on (m): anything steeper is a riser
export const RAMP = .85;

// The archetype says so, once the ground is there and before anything is put on it. on(i): which cells; raw: their heights before they were rounded to steps, if it has them
export function relief(c, on, raw = null) {
  const n = c.W * c.D;
  c.soft = new Uint8Array(n); c.ground = c.F.slice(); c.raw = raw || c.ground;
  for (let i = 0; i < n; i++) if (c.F[i] < 5000 && !c.keep[i] && on(i)) c.soft[i] = 1;
}

// The last thing done to a zone: whatever has been put on it since has flat ground under it.
export function settle(c) {
  const { W, D, F, soft, ground: was, raw } = c, n = W * D;
  const flat = (x0, z0, x1, z1) => { for (let z = Math.max(0, z0); z < Math.min(D, z1); z++) for (let x = Math.max(0, x0); x < Math.min(W, x1); x++) soft[x + z * W] = 0; };
  for (const p of c.props) if (p.floor != null || (p.h > 0 && c.inb(p.x - c.gx0, p.z - c.gz0) && p.y < was[c.i(p.x - c.gx0, p.z - c.gz0)] + .3)) flat(p.x - c.gx0, p.z - c.gz0, p.x - c.gx0 + p.w, p.z - c.gz0 + p.d);
  for (const g of c.grown) if (g.k === 'sand') flat(g.x0 - c.gx0, g.z0 - c.gz0, g.x1 - c.gx0, g.z1 - c.gz0);
  for (const s of c.slides) for (const k of [0, s.pts.length - 3]) { const x = Math.floor(s.pts[k] / CELL) - c.gx0, z = Math.floor(s.pts[k + 2] / CELL) - c.gz0; flat(x - 3, z - 3, x + 4, z + 4); }
  // the ground everywhere, as somebody pushing the furniture aside would find it
  const ref = new Float32Array(n);
  let any = false;
  for (let i = 0; i < n; i++) {
    if (soft[i] && (F[i] !== was[i] || c.keep[i] || c.dd[i] || c.wat[i] > F[i] || (c.bal && c.bal[i] > F[i]) || (c.emi[i] > 0 && c.emc[i] & 64) || (c.decks && c.decks[0].F[i] < 5000))) soft[i] = 0;
    ref[i] = F[i] > 5000 ? 1e9 : soft[i] ? raw[i] : F[i] > was[i] + STEP_UP ? was[i] : F[i];
    if (soft[i]) any = true;
  }
  if (!any) { c.soft = null; return; }
  const V = new Float32Array((W + 1) * (D + 1)), G = (c.G = new Float32Array(n * 4));
  const four = [0, 0, 0, 0];
  for (let z = 0; z <= D; z++) for (let x = 0; x <= W; x++) {
    let here = 0, own = null, pin = 0, pins = 0;
    for (let k = 0; k < 4; k++) { const u = x - (k & 1), v = z - (k >> 1); four[k] = u < 0 || v < 0 || u >= W || v >= D ? -1 : u + v * W; }
    for (const i of four) { if (i >= 0 && soft[i]) { here++; own = own === null ? raw[i] : (own + raw[i]) / 2; } }
    if (!here) continue;
    for (const i of four) { if (i >= 0 && !soft[i] && ref[i] < 5000 && Math.abs(ref[i] - own) <= STEP_UP) { pin += ref[i]; pins++; } }
    let sum = 0, all = 0;
    if (!pins) for (const [dx, dz, w] of BELL) {
      const u = x + dx, v = z + dz;
      if (u < 0 || v < 0 || u >= W || v >= D) continue;
      const h = ref[u + v * W];
      if (Math.abs(h - own) < 1.4) { sum += w * (h - own); all += w; }
    }
    V[x + z * (W + 1)] = pins ? pin / pins : own + sum / all;
  }
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const i = x + z * W;
    if (!soft[i]) continue;
    const v = x + z * (W + 1), q = i * 4;
    for (const [k, o] of [[0, v], [1, v + 1], [2, v + W + 1], [3, v + W + 2]]) G[q + k] = V[o];
    F[i] = (G[q] + G[q + 1] + G[q + 2] + G[q + 3]) / 4;
  }
  // what lies about on it goes up or down with it
  const lift = (x, y, z) => { const u = Math.floor(x / CELL) - c.gx0, v = Math.floor(z / CELL) - c.gz0, i = u + v * W; return c.inb(u, v) && soft[i] && Math.abs(y - was[i]) < .3 ? groundOf(c, i, x, z) - was[i] : 0; };
  for (let k = 0; k < c.toys.length; k += 5) c.toys[k + 1] += lift(c.toys[k], c.toys[k + 1], c.toys[k + 2]);
  if (c.spawn) c.spawn.y += lift(c.spawn.x, c.spawn.y, c.spawn.z);
}
