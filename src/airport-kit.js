// What the airport (level 6) is put together with, above and below: its finishes, and the few things every room of it needs. P is always a Part
// (part.js): the room as seen from its own front, whichever way round it lies.
import { CELL, LAYER, SOLID } from './genlib.js';
import { lineOf, under, BED, MOUTH } from './belts.js';
import { TREAD, STEEL } from './beltmesh.js';
import { tidy } from './tidy.js';

// textures.js: the level's own layers
export const STONE = 0, CARPET = 1, PANEL = 2, BALLAST = 3, SLATS = 4, WHITE = 12, TILED = 13, RIBBED = 14, STUDS = 16, COACH = 17, PAVED = 18, TRAIN = 19, CONCRETE = 20, WEAVE = 21, BLINDS = 22, TUBE = 23;
export { TREAD, STEEL };
export const PLASTER = LAYER.PLASTER, DARK = LAYER.DARK, SKY = LAYER.SKY;
// light colours (LEVELS[6].lightCols)
export const COLD = 0, WARM = 1, SODIUM = 2, SCREEN = 3, DAY = 4;
export const HIGHEST = 16;               // where the walls of a hall end that have nothing over them but the roof, which is somewhere far above that (m; airport-roof.js)
export const YELLOW = 0xb98a1c, PALE = 0x9a9d98;
export const RISE = .25;                 // one step of a stair (m), a cell deep: as steep as an escalator
const WIDE = .75;                        // half of a belt (m)

// ---- space
// a rectangle of cells as one open space: floor F, ceiling C (m, over the zone's base), their finishes, and that of the walls round it
export function room(P, u0, v0, u1, v1, C, f, w, m, F = 0) {
  const { base } = P;
  for (let v = v0; v < v1; v++) for (let u = u0; u < u1; u++) if (P.inb(u, v)) { const i = P.i(u, v); P.single(u, v, base + F, base + C); P.fm[i] = f; P.wm[i] = w; P.cm[i] = m; }
}
// a box that stands on the floor: solid up to h, its sides in finish `side` (they are painted by the cells round it). h over 1e3: solid for good
export function solid(P, u0, v0, u1, v1, h, side, top = PLASTER) {
  for (let v = v0 - 1; v <= v1; v++) for (let u = u0 - 1; u <= u1; u++) if (P.inb(u, v)) {
    const i = P.i(u, v), f = P.F[i];
    if (u >= u0 && u < u1 && v >= v0 && v < v1) { if (h > 1e3) P.setSolid(u, v); else { P.F[i] = P.base + h; P.fm[i] = top; } }
    else if (side !== null && Math.abs(f - P.base) < .01 && P.C[i] > P.base + Math.min(h, 2)) P.wm[i] = side;
  }
}
// something that stands on the floor: a raised rectangle, drawn as what it is. False if it is in the way of anything. (On the lower of two floors; else `standAt`)
export function stand(P, name, u, v, w, d, front, h, gap = 0) {
  u = Math.round(u); v = Math.round(v);
  if (!P.inb(u - gap, v - gap) || !P.inb(u + w + gap - 1, v + d + gap - 1) || P.anyKeep(u - gap, v - gap, u + w + gap, v + d + gap)) return false;
  const at = P.i(u, v), fl = P.fm[at], f = P.F[at];
  if (f > 5000 || fl === STEEL) return false;   // (on top of something else)
  for (let b = v - gap; b < v + d + gap; b++) for (let a = u - gap; a < u + w + gap; a++) { const i = P.i(a, b); if (P.F[i] !== f || (a >= u && b >= v && a < u + w && b < v + d && P.C[i] < f + h + .1)) return false; }
  P.piece(name, [u, v], [u + w - 1, v + d - 1], front, f, h, fl);
  for (let b = v; b < v + d; b++) for (let a = u; a < u + w; a++) { const i = P.i(a, b); P.F[i] = f + h; P.fm[i] = STEEL; }
  return true;
}
// Where a corridor goes over a tunnel its cells have two spaces, and over a train in it three. `spaceAt`: the space of cell i whose floor is at height y, as
// { F, C, fm, wm, cm, up }; null: there is none. `lay2`: a rectangle of space from F to C, over whatever there is under it
const spaces = (P) => [P, ...P.c.decks];
export function spaceAt(P, i, y) { const all = spaces(P); for (let k = 0; k < all.length && all[k].F[i] < 5000; k++) if (Math.abs(all[k].F[i] - y) < .01) return { F: all[k].F, C: all[k].C, fm: all[k].fm, wm: all[k].wm, cm: all[k].cm, up: k }; return null; }
export function lay2(P, u0, v0, u1, v1, F, C, f, w, m) {
  const all = spaces(P);
  for (let v = v0; v < v1; v++) for (let u = u0; u < u1; u++) if (P.inb(u, v)) {
    const i = P.i(u, v); let k = 0;
    while (k < all.length - 1 && all[k].F[i] < F - 1 && all[k].C[i] < F) k++;
    for (let q = k + 1; q < all.length; q++) all[q].F[i] = all[q].C[i] = SOLID;
    all[k].F[i] = F; all[k].C[i] = C; all[k].fm[i] = f; all[k].wm[i] = w; all[k].cm[i] = m;
  }
}
// is there wall in cell (u, v) at height y? (any other space there does not count)
export function wallAt(P, u, v, y) { if (P.sol(u, v)) return true; const i = P.i(u, v); return !spaces(P).some((s) => s.F[i] < 5000 && s.F[i] < y && s.C[i] > y); }
// `stand`, on the floor that is at height y (over the zone's base), whichever of the two it is; its cells must all be alike
export function standAt(P, y, name, u, v, w, d, front, h, gap = 0) {
  let s = null; const f = P.base + y;
  if (P.anyKeep(u - gap, v - gap, u + w + gap, v + d + gap)) return false;
  for (let b = v - gap; b < v + d + gap; b++) for (let a = u - gap; a < u + w + gap; a++) { if (!P.inb(a, b)) return false; const q = spaceAt(P, P.i(a, b), f); if (!q || (s && q.up !== s.up) || q.fm[P.i(a, b)] === STEEL) return false; s = q; }
  const fl = s.fm[P.i(u, v)];
  for (let b = v; b < v + d; b++) for (let a = u; a < u + w; a++) if (s.C[P.i(a, b)] < f + h + .1) return false;
  P.piece(name, [u, v], [u + w - 1, v + d - 1], front, f, h, fl);
  for (let b = v; b < v + d; b++) for (let a = u; a < u + w; a++) { const i = P.i(a, b); s.F[i] = f + h; s.fm[i] = STEEL; }
  return true;
}
// a lamp in the ceiling over the floor at height y
export function lampAt(P, y, u, v, w, d, o) {
  let up = null;
  for (let b = v; b < v + d; b++) for (let a = u; a < u + w; a++) { const s = P.inb(a, b) && spaceAt(P, P.i(a, b), P.base + y); if (!s || (up !== null && s.up !== up)) return false; up = s.up; }
  P.light(u, v, w, d, { well: 0, ...o, up });
  return true;
}
// a line painted on the floor, from and to (cells)
export const paint = (P, u0, v0, u1, v1, w, colour, lift = 0) => {
  const [x0, z0] = P.point(u0, v0), [x1, z1] = P.point(u1, v1); P.c.marks.push({ x0: x0 / CELL, z0: z0 / CELL, x1: x1 / CELL, z1: z1 / CELL, w, colour, lift });
};

// ---- light
// long lamps in rows; `out(u, v)`: this one is dead whatever happens
export function lamps(P, r, u0, v0, u1, v1, pu, pv, lw, ld, o = {}) {
  const { dead = .1, flick = .04, out = null, ...rest } = o;
  for (let v = v0; v + ld <= v1; v += pv) for (let u = u0; u + lw <= u1; u += pu) P.light(u, v, lw, ld, { well: 0, col: COLD, ...rest, dead: (out && out(u, v)) || r() < dead, flick: r() < flick });
}
// The light of a place that has the great roof over it comes from everywhere: no lamps, and no pools of it on the floor
export function skylight(P, u0, v0, u1, v1, E = 1) {
  const w = u1 - u0, d = v1 - v0, n = Math.max(1, Math.round(w / 15)), m = Math.max(1, Math.round(d / 15)), share = Math.min(1, w / n / 15) * Math.min(1, d / m / 15);
  for (let k = 0; k < m; k++) for (let j = 0; j < n; j++) P.light(Math.round(u0 + (j + .5) * w / n) - 1, Math.round(v0 + (k + .5) * d / m) - 1, 2, 2, { ghost: true, high: true, y: P.base + 9, E: 17 * E * (.35 + .65 * share) / P.zd.E0, col: DAY });
}

// ---- stairs
// n steps down along v from row v0 (the last of the floor they begin on, at height y, m) to row v0 + n, w cells wide. With room for it an escalator on
// either side, long stopped: drawn as such over the cells of its sides, which are bare steps ('twin': two of those and nothing else, 8 cells). Else steps only,
// with a rail to hold along both walls
export function flight(P, u, w, v0, n, y, foot = STONE, tread = STONE, kind = '') {
  const grand = w >= 12 || kind === 'twin', sides = grand ? [0, 3, w - 4, w - 1] : [], on = (i, f) => spaceAt(P, i, f) || P, under = on(P.i(u, v0), y).fm[P.i(u, v0)];
  for (let k = 1; k < n; k++) for (let j = 0; j < w; j++) {
    const i = P.i(u + j, v0 + k), step = y - k * RISE, mid = !grand || (j > 3 && j < w - 4), s = on(i, step);
    s.F[i] = step; s.fm[i] = mid ? tread : TREAD;
    if (sides.includes(j)) { P.pieceAlong(k === n - 1 && (n - 1) % 5 ? 'newel' : 'cell', [u + j, v0 + k], [u + j, v0 + k], [0, -1], step, 1, TREAD); s.F[i] += 1; }
  }
  for (const j of sides) {
    P.pieceAlong('newel', [u + j, v0], [u + j, v0], [0, 1], y, 1, under); on(P.i(u + j, v0), y).F[P.i(u + j, v0)] = y + 1;
    if ((n - 1) % 5 === 0) { const i = P.i(u + j, v0 + n), f = y - n * RISE; P.pieceAlong('newel', [u + j, v0 + n], [u + j, v0 + n], [0, -1], f, 1, foot); on(i, f).F[i] = f + 1; }
  }
  if (grand) for (const j of [0, w - 4]) for (let k = 1; k + 4 <= n; k += 5) P.pieceAlong('escalator', [u + j, v0 + k], [u + j + 3, v0 + k + 4], [0, -1], y - (k + 2) * RISE - .75, .75, null);
  else for (const [j, s] of [[0, 1], [w - 1, -1]]) for (let k = 1; k < n; k += 7) { const e = Math.min(n, k + 7); climbing(P, 'stairrail', [u + j, v0 + k], [u + j, v0 + e - 1], [s, 0], [0, -1], y - (k + e) / 2 * RISE, (e - k) * RISE); }
}
// something on a wall that goes up along it (its front to the room, as ever): there is one of it for each way, `name` up to the right as it faces, `nameL` to the left
export function climbing(P, name, a, b, front, up, y, h) { const [fx, fz] = P.dir(...front), [ux, uz] = P.dir(...up); P.piece(name + (fz * ux - fx * uz > 0 ? '' : 'L'), a, b, front, y, h, null); }

// ---- belts
// a belt through `way` (cells and metres of height: [u, y, v] ...), v m/s. every: every so many metres there may be something on it (cargo.js)
export function belt(P, way, v, o = {}) {
  const { every = 0, ...rest } = o, { c } = P, line = lineOf(way.map(([a, y, b]) => { const [x, z] = P.point(a, b); return [x, P.base + y, z]; }), o.r || 1.25, !!o.loop);
  const b = { id: `${c.zd.key}/${c.belts.length}`, ...line, v, half: WIDE, floor: P.base, walk: false, loop: false, kind: 'bag', every, g0: 0, ...rest };
  c.belts.push(b);
  return b;
}
// keep everything clear of a belt that has not been laid yet (`low`: only where it is lower than that over the floor)
export function clearOf(c, b, low = 1e3) { under(b, (gx, gz, y) => { const x = gx - c.gx0, z = gz - c.gz0; if (c.inb(x, z) && y < low + c.base) c.markKeep(x - 1, z - 1, x + 2, z + 2); }); }
// moving walkways from v0 to v1, side by side: their glass, their combs, and how each runs (m/s along v; negative: the other way)
export function walkways(P, u, v0, v1, speeds) {
  const n = speeds.length, { base } = P;
  for (let k = 0; k <= n; k++) for (let v = v0, a = u + 4 * k; v < v1; v += 8) {
    const e = Math.min(v1, v + 8), fl = P.fm[P.i(a, v)];
    P.piece('handrail', [a, v], [a, e - 1], [1, 0], base, 1, fl);
    if (v === v0) P.pieceAlong('railend', [a, v - 1], [a, v - 1], [0, 1], base, 1, null);
    if (e === v1) P.pieceAlong('railend', [a, e], [a, e], [0, -1], base, 1, null);
    for (let q = v; q < e; q++) { const i = P.i(a, q); P.F[i] = base + 1; P.fm[i] = STEEL; }
  }
  speeds.forEach((s, k) => {
    const m = u + 4 * k + 2.5, back = s < 0;
    belt(P, [[m, .012, back ? v1 : v0], [m, .012, back ? v0 : v1]], Math.abs(s), { walk: true });
    for (const v of [v0 - .3, v1 + .3]) paint(P, m - 1.4, v, m + 1.4, v, .16, YELLOW);
  });
}
// Once everything else stands: the cells under every belt (raised, or a deck where it hangs in the air), and the holes in the walls it goes through
function lay(c, b) {
  const plinth = [], hangs = [];
  under(b, (gx, gz, y) => {
    const x = gx - c.gx0, z = gz - c.gz0;
    if (!c.inb(x, z)) return;
    const i = c.i(x, z);
    if (b.walk) { c.fm[i] = TREAD; return; }
    y = Math.round(y * 200) / 200;
    if (c.F[i] > 5000) { c.single(x, z, y, y + MOUTH); c.fm[i] = STEEL; c.wm[i] = STEEL; c.cm[i] = DARK; return; }
    // (through a box that stands on the floor: what is over it stays)
    if (c.F[i] > y + MOUTH + .2 && c.F2[i] > 5000) {
      c.F2[i] = c.F[i]; c.C2[i] = c.C[i]; c.fm2[i] = c.fm[i]; c.wm2[i] = c.wm[i]; c.cm2[i] = c.cm[i];
      c.F[i] = y; c.C[i] = y + MOUTH; c.fm[i] = STEEL; c.wm[i] = STEEL; c.cm[i] = DARK; return;
    }
    if (c.F[i] > y || (c.F2[i] < 5000 && c.F2[i] < y + .5)) return;
    if (y - BED - c.F[i] >= (c.F[i] > c.base + .1 ? 2.1 : 2.3) && c.F2[i] > 5000) { c.deck(x, z, y, c.C[i], y - BED); c.fm2[i] = STEEL; c.wm2[i] = c.wm[i]; c.cm2[i] = c.cm[i]; c.cm[i] = STEEL; hangs.push(x, z); return; }
    plinth.push(gx, gz, y, c.F[i], c.fm[i]);
    c.F[i] = y; c.fm[i] = STEEL;
  });
  b.plinth = plinth;
  // (what hangs is steel from the side as well, and the side of it is drawn by the cells beside it)
  for (let k = 0; k < hangs.length; k += 2) for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = hangs[k] + u, z = hangs[k + 1] + v; if (c.inb(x, z) && x && z && c.F[c.i(x, z)] < 5000 && ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, e]) => c.inb(x + a, z + e) && c.F[c.i(x + a, z + e)] > 5000)) c.wm[c.i(x, z)] = STEEL; }
  if (b.walk) return;
  // strips of rubber wherever it goes in or out
  const P = b.pts, n = P.length / 3, low = (k) => {
    const x = Math.floor(P[k * 3] / CELL) - c.gx0, z = Math.floor(P[k * 3 + 2] / CELL) - c.gz0;
    if (!c.inb(x, z)) return null;
    const i = c.i(x, z), y = P[k * 3 + 1] + .1, C = c.F2[i] < 5000 && c.F2[i] <= y ? c.C2[i] : c.C[i];
    return C - y < 1.3;
  };
  for (let k = 0, was = null; k < n; k++) {
    const now = low(k);
    if (now !== null && (was === null ? now && (k === 0 || low(k - 1) === null) : now !== was) || (k === n - 1 && now)) {
      const a = Math.max(0, k - 1), e = Math.min(n - 1, k + 1), dx = P[e * 3] - P[a * 3], dz = P[e * 3 + 2] - P[a * 3 + 2], l = Math.hypot(dx, dz), tx = dx / l, tz = dz / l;
      // (exactly where the wall begins: they all go through square on, on the lines of the cells)
      const on = (v, t) => (Math.abs(t) > .5 ? Math.round(v / CELL) * CELL : v), x = on(P[k * 3], tx), z = on(P[k * 3 + 2], tz), s = now ? 1 : -1;
      c.flaps.push({ x: x - s * tx * .03, y: P[k * 3 + 1], z: z - s * tz * .03, tx, tz, half: b.half, h: MOUTH });
      const fx = Math.floor((x + s * tx * .2) / CELL) - c.gx0, fz = Math.floor((z + s * tz * .2) / CELL) - c.gz0;
      for (let u = -1; u <= 1; u++) { const X = fx + (Math.abs(tz) > .5 ? u : 0), Z = fz + (Math.abs(tx) > .5 ? u : 0); if (c.inb(X, Z)) c.shut[c.i(X, Z)] = 1; }
    }
    was = now;
  }
}

// Every opening is as high, as low and as finished as the place behind it; then the belts; and nobody shut in
export function airportPost(c) {
  const at = (i, j) => { c.bare(i); if (c.F2[j] < 5000) { c.F2[i] = c.F2[j]; c.C2[i] = c.C2[j]; c.fm2[i] = c.fm2[j]; c.wm2[i] = c.wm2[j]; c.cm2[i] = c.cm2[j]; } c.F[i] = c.F[j]; c.C[i] = c.C[j]; c.fm[i] = c.fm[j]; c.wm[i] = c.wm[j]; c.cm[i] = c.cm[j]; };
  for (const p of c.ports) if (p.side === 0 || p.side === 2) {
    for (let t = 0; t < p.w; t++) {
      const x = p.side === 0 ? 0 : p.a + t, z = p.side === 0 ? p.a + t : 0, i = c.i(x, z), j = p.side === 0 ? c.i(1, z) : c.i(x, 1);
      if (c.F[j] > 5000) { c.setSolid(x, z); continue; }
      at(i, j);
      if (p.gh) c.C[i] = Math.min(c.C[i], c.F[i] + p.gh);
    }
  }
  for (const b of c.belts) lay(c, b);
  tidy(c);
}
