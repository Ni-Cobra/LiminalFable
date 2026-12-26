// What in the world could make a sound, and what of that can be heard from where somebody stands. Pure (no three.js,
// no audio): the worker lists the things in a block as it meshes it (`placesOf`, sent along as `places`), and main.js
// asks a few times a second which rooms are near enough to hear (`listen`). What they sound like is roomtone.js; the
// things that only happen now and then are happenings.js.
import { B, CELL, storeyAt, floorOf, ceilOf } from './genlib.js';
import { groundOf } from './relief.js';
import { unit } from './kinematics.js';

export const PLACE_FLOATS = 5;   // kind, x, y, z, yaw (m; y: where the sound comes out)
export const KIND = { phone: 0, shower: 1, treadmill: 2, screen: 3, counter: 4, dock: 5, fountain: 6, rocker: 7, door: 8, board: 9, clock: 10, birds: 11, fridge: 12, rails: 13 };
// the pieces of furniture that are one (setpieces.js), and how high up the sound comes out of them
const PIECES = { shower: ['shower', 2.1], treadmill: ['treadmill', .3], screen: ['screen', 1], servery: ['counter', .6], vending: ['fridge', .3], rails: ['rails', .3], freezer: ['fridge', .3], dockedge: ['dock', 1], fountain: ['fountain', 1], rocker: ['rocker', .3], flapboard: ['board', 3], blindclock: ['clock', 0], birdsong: ['birds', 2.6] };
// A telephone is found by its foot (`phone` in models.js): whatever stood it there, on a desk, on a shelf or half in a wall
const FOOT = [.227, .048, .209];
const near = (a, b) => Math.abs(a - b) < 1e-4;

// boxes: the instanced parts of the block, `stride` numbers each
export function placesOf(reg, bi, bj, boxes, stride) {
  const out = [], x0 = bi * B, z0 = bj * B, { dd } = reg;
  for (const p of reg.props) {
    const q = PIECES[p.name], x = p.x + p.w / 2, z = p.z + p.d / 2;
    if (q && x >= x0 && x < x0 + B && z >= z0 && z < z0 + B) out.push(KIND[q[0]], x * CELL, p.y + q[1], z * CELL, p.yaw);
  }
  for (let i = 0; i < boxes.length; i += stride) if (near(boxes[i + 3], FOOT[0]) && near(boxes[i + 4], FOOT[1]) && near(boxes[i + 5], FOOT[2])) out.push(KIND.phone, boxes[i], boxes[i + 1], boxes[i + 2], 0);
  // the doors that do not open
  for (let z = 0; z < B; z++) for (let x = 0; x < B; x++) {
    const i = x + x0 - reg.x0 + (z + z0 - reg.z0) * reg.w;
    if (dd[i] && reg.F[i] < 5000) out.push(KIND.door, (x0 + x + .5) * CELL, reg.F[i] + 1.2, (z0 + z + .5) * CELL, 0);
  }
  return Float32Array.from(out);
}

// every one of a kind within `far` metres, on the floor you are on: f(x, y, z, yaw, d, c)
export function each(chunks, p, kind, far, f) {
  const n = Math.ceil(far / (B * CELL)), bi = Math.floor(p.x / (B * CELL)), bj = Math.floor(p.z / (B * CELL));
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const c = chunks.get(bi + i, bj + j), a = c?.places;
    if (a) for (let k = 0; k < a.length; k += PLACE_FLOATS) if (a[k] === kind) {
      const d = Math.hypot(a[k + 1] - p.x, a[k + 3] - p.z, 1.4 * (a[k + 2] - p.y - 1.4));
      if (d < far) f(a[k + 1], a[k + 2], a[k + 3], a[k + 4], d, c);
    }
  }
}
const closest = (chunks, p, kind, far, arch) => {
  let best = null;
  each(chunks, p, kind, far, (x, y, z, yaw, d, c) => { if ((!best || d < best.d) && (!arch || c.zone.arch === arch)) best = { x, y, z, yaw, d }; });
  return best;
};

// The little window at the back of the auditorium: as far as you get from the screen, going the way it faces
function booth(chunks, s) {
  const dx = Math.sin(s.yaw), dz = Math.cos(s.yaw);
  let t = 4;
  for (; t < 60; t += .5) {
    const c = chunks.cell(Math.floor((s.x + dx * t) / CELL), Math.floor((s.z + dz * t) / CELL), s.y);
    if (!c) return null;
    const i = chunks.ci;
    if (c.F[i] > 5000 || c.C[i] < s.y + .5) break;
  }
  return { x: s.x + dx * (t - .4), y: s.y + 2.2, z: s.z + dz * (t - .4) };
}

// The rooms that can be heard from here: { kind: { x, y, z, v (0..1), d, open } }. find: the level's own (`hears` in worldgen.js:
// one of the three below, given a `put` that weighs a sound by how far off it is). clear: whether there is a line of air between
// two points; what is behind a wall comes through it dull and small (`open`).
export function listen(chunks, p, find, clear) {
  const out = {}, eye = p.y + 1.5;
  find?.(chunks, p, out, (kind, q, far, d = Math.hypot(q.x - p.x, q.z - p.z, q.y - eye)) => {
    const v = unit(1 - d / far) ** 2;
    if (v > .002) out[kind] = { x: q.x, y: q.y, z: q.z, v, d, open: clear(p.x, eye, p.z, q.x, q.y, q.z) ? 1 : 0 };
  }, clear);
  return out;
}
// the big rooms behind the mall's shops
export function mallRooms(chunks, p, out, put) {
  const s = closest(chunks, p, KIND.screen, 58), b = s && booth(chunks, s);
  if (b) put('projector', b, 34);
  const m = closest(chunks, p, KIND.counter, 30, 'foodhall');
  if (m) put('cooler', { x: m.x - 1.6 * Math.sin(m.yaw), y: m.y, z: m.z - 1.6 * Math.cos(m.yaw) }, 26);
  else { const q = closest(chunks, p, KIND.fridge, 13); if (q) put('cooler', q, 12); }   // (a machine that is still on, in some shop)
  const k = closest(chunks, p, KIND.dock, 34);
  if (k) put('dock', k, 34);
  // (an atrium is all round you, and what you hear in it is above)
  const f = closest(chunks, p, KIND.fountain, 40);
  if (f) { const d = Math.hypot(f.x - p.x, f.z - p.z), v = unit((19 - d) / 7) * unit((p.roomH - 5) / 6 + (p.y > f.y + 2 ? .6 : 0)); if (v > 0) out.atrium = { x: f.x, y: f.y + 19, z: f.z, v, d: 0, open: 1 }; }
}
// a stair between two of the offices' sections: how much floor there is at other heights than yours, close by
export function stairwell(chunks, p, out, put, clear) {
  const gx = Math.floor(p.x / CELL), gz = Math.floor(p.z / CELL);
  let lo = 0, hi = 0, sx = 0, sz = 0, n = 0;
  for (let b = -10; b <= 10; b += 2) for (let a = -10; a <= 10; a += 2) {
    const c = chunks.cell(gx + a, gz + b, p.y);
    if (!c) continue;
    const i = chunks.ci, h = c.F[i] - p.y;
    if (c.F[i] > 5000 || Math.abs(h) < .3 || Math.abs(h) > 8) continue;
    if (!clear(p.x, p.y + 1.5, p.z, (gx + a + .5) * CELL, c.F[i] + 1.4, (gz + b + .5) * CELL)) continue;
    lo = Math.min(lo, h); hi = Math.max(hi, h); sx += a; sz += b; n++;
  }
  const v = unit((hi - lo - 1.6) / 2.4) * unit(n / 9);
  if (v > .02) out.shaft = { x: p.x + sx / n * CELL, y: p.y + (hi > -lo ? hi : lo), z: p.z + sz / n * CELL, v, d: Math.hypot(sx, sz) / n * CELL, open: 1 };
}
// a belt that is running: the nearest stretch of one
export function machinery(chunks, p, out, put) {
  let best = null;
  const bi = Math.floor(p.x / (B * CELL)), bj = Math.floor(p.z / (B * CELL));
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const b of chunks.get(bi + i, bj + j)?.belts || []) if (b.v) {
    for (let k = 0, P = b.pts; k < P.length; k += 6) { const d = Math.hypot(P[k] - p.x, P[k + 2] - p.z, 1.6 * (P[k + 1] - p.y)); if (!best || d < best.d) best = { x: P[k], y: P[k + 1], z: P[k + 2], d, walk: b.walk }; }
  }
  if (best) put(best.walk ? 'walkway' : 'belt', best, best.walk ? 16 : 26);
}
// the playground's gardens, where a bird is played from somewhere up in a tree; and the clocks of its school
export function gardenSchool(chunks, p, out, put) {
  const b = closest(chunks, p, KIND.birds, 34), k = closest(chunks, p, KIND.clock, 13);
  if (b) put('birdsong', b, 32);
  if (k) put('clock', k, 12);
}
// the climbing gym, from the rooms beside it
export function gymNextDoor(chunks, p, out, put) {
  if (!chunks.rock) return;
  const side = B * CELL, bi = Math.floor(p.x / side), bj = Math.floor(p.z / side), L = chunks.rock.floorAt(p.y + .9);
  let best = null;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (!chunks.rock.box(bi + i, bj + j, L)) {
    const x = Math.max((bi + i) * side + .1, Math.min((bi + i + 1) * side - .1, p.x)), z = Math.max((bj + j) * side + .1, Math.min((bj + j + 1) * side - .1, p.z)), d = Math.hypot(x - p.x, z - p.z);
    if (!best || d < best.d) best = { x, z, d, cx: (bi + i + .5) * side, cz: (bj + j + .5) * side };
  }
  if (best) put('gym', { x: best.x + .1 * (best.cx - best.x), y: p.y + 1.5, z: best.z + .1 * (best.cz - best.z) }, 26, best.d);
}

// the floor and the ceiling at (x, y, z), or null
// (rise: how far over y a floor may be and still be the one they are on. out: where to put it)
export function roomAt(chunks, x, y, z, out = {}, rise = .4) {
  const c = chunks.cell(Math.floor(x / CELL), Math.floor(z / CELL), y);
  if (!c) return null;
  const i = chunks.ci;
  if (c.F[i] > 5000) return null;
  const k = storeyAt(c, i, y, rise);
  out.f = k ? floorOf(c, i, k) : groundOf(c, i, x, z); out.c = ceilOf(c, i, k); out.wat = k ? -1e4 : c.wat[i]; out.lit = ((k ? c.decks[k - 1] : c).lit?.[i] ?? 255) / 255; out.bal = !k && c.bal ? c.bal[i] : -1e4;
  return out;
}
