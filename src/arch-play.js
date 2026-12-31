// Level 5 — the playground: a soft-play centre with no end to it, the lights on and nobody there.
//   (frame: the thing itself, in arch-frame.js)
//   sea     a hall whose whole floor is balls, ankle deep here and over your head there, and islands in it
//   shafts  holes ten to twenty metres deep with balls at the bottom and a stair round the wall
//   party   rooms with tables laid for nobody, off corridors with coat pegs at the height of your knee
//   burrow  passages cut out of solid foam, low, one colour at a time, some of them full of balls
//   splash  paddling pools
//   blocks  building blocks, the size of rooms
//   cloaks  the cloakroom (where you start: at the door of a playhouse, which from the other side was a house)
//   (garden, school: the gardens and the school, in arch-garden.js and arch-school.js)
//   chute   the way out: a dark hall, and in it a slide lit from inside that goes down through the floor
//
// What is different about this place is the way down. A cell may hold balls (`bal`), which stop a fall; a floor may
// just end over them; and there are slides (`slides`: a line through the air, slide.js takes a body along it). None
// of those lead back up, so none of them counts as a way through: everything can be walked as well.
import { piece } from './setpieces.js';
import { hash, vnoise, makeRng } from './rng.js';
import { B, CELL, STEP, LAYER, distField } from './genlib.js';
import { noted } from './threshold.js';
import { plant, GRASS } from './growth.js';
import { COIL } from './arrival.js';
import { tube, pad, bar, roll, TINT, VINYL, STEEL } from './softplay.js';

export const PLAY = {};

// textures.js: the level's own layers
export const MATS = 0, ROADS = 1, LINO = 2, RED = 3, YELLOW = 4, BLUE = 6, GREEN = 7, MURAL = 11, TILES = 12, PAINT = 13, PLASTIC = 14;
export const DECK = 16, ORANGE = 17, WET = 18, AQUA = 19, PLY = 20, PARTY = 21, FELT = 22, FLOOR = 9;   // (FLOOR: what is under the balls)
export const PADS = [RED, YELLOW, BLUE, GREEN, ORANGE];
// the plastic of the slides (linear light, as it tints what comes through it)
const PLASTICS = [[0.56, 0.03, 0.018], [0.6, 0.29, 0.012], [0.02, 0.1, 0.5], [0.022, 0.3, 0.06], [0.6, 0.13, 0.012], [0.24, 0.05, 0.38]];

export const RAIL = 0.95;        // a padded edge: higher than a jump
// the way out: half the hole (cells), and the metres under the floor between which the picture goes
export const CHUTE = { half: 6, fade: [5, 23] };

// (the arrays are single precision: 0.4 is not quite 0.4 in them)
const onFloor = (c, i) => Math.abs(c.F[i] - c.base) < 1e-3;
export const q2 = (v) => Math.round(v / STEP) * STEP;

// ------------------------------------------------------------------------------------------
// Slides. A line of points (metres, world) SEG apart along the bottom of the trough, falling as it goes. `ok(x, z)`:
// may it be there? `turns`: the radius of its bends, or one radius and a sign for a spiral. Returns whether it found a way.
// ------------------------------------------------------------------------------------------
export const SEG = 0.3;
// how far out the plastic is from the middle: a tube, and an open trough. Both go through a hole two cells (1 m) wide and DOORWAY high, which
// is what is made for them in the panel or wall they begin at; and they keep 0.3 m from anything they run along
export const TUBE = .47, TROUGH = .44, DOORWAY = 1.15;
export function slide(c, r, x, y, z, dx, dz, end, ok, o = {}) {
  const tube = o.tube !== false, rad = o.r || (tube ? TUBE : TROUGH), near = (2 * rad + 0.3) ** 2;
  for (let go = 0; go < (o.tries || 50); go++) {
    const pts = [x, y, z], steep = o.steep || r.range(0.42, 0.56);
    let px = x, py = y, pz = z, a = Math.atan2(dx, dz), left = o.lead || r.range(0.9, 1.8), bend = 0, s = 0, good = true;
    while (py > end + 0.02) {
      // it begins level, steepens, and runs out nearly level at the bottom
      const fall = Math.min(steep, 0.1 + s * 0.35, 0.09 + (py - end) * 0.8), flat = Math.sqrt(1 - fall * fall);
      if ((left -= SEG * flat) < 0) {
        if (o.spiral) { bend = 1 / o.spiral; left = 1e9; }
        else { bend = r() < 0.25 ? 0 : (r() < 0.5 ? -1 : 1) / r.pick([1.6, 1.9, 2.4, 3.2]); left = r.range(1.2, 5); }
      }
      a += bend * SEG * flat;
      px += Math.sin(a) * SEG * flat; pz += Math.cos(a) * SEG * flat; py -= fall * SEG; s += SEG;
      if (!ok(px, pz, py) || s > 140 || (o.clear && s > 1.1 && !clear(c, px, py, pz, a, rad))) { good = false; break; }
      const n = pts.length / 3;
      for (let k = 0; k < n - 8 && good; k++) if ((pts[k * 3] - px) ** 2 + (pts[k * 3 + 1] - py) ** 2 + (pts[k * 3 + 2] - pz) ** 2 < near) good = false;
      for (const q of c.slides) for (let k = 0; k < q.pts.length && good; k += 6) if ((q.pts[k] - px) ** 2 + (q.pts[k + 1] - py) ** 2 + (q.pts[k + 2] - pz) ** 2 < near + 0.3) good = false;
      if (!good) break;
      pts.push(px, py, pz);
    }
    // (it throws you a good two metres on from its end: that has to be over the balls as well)
    if (!good || pts.length < 18 || !(o.spiral ? [] : [0.9, 1.7, 2.5]).every((q) => ok(px + Math.sin(a) * q, pz + Math.cos(a) * q))) continue;
    c.slides.push({ pts: Float32Array.from(pts), r: rad, tube, colour: o.colour || r.pick(PLASTICS), glow: o.glow || 0, ...(o.rims && { rims: o.rims }) });
    return true;
  }
  return false;
}
// Is there nothing solid in the plastic at (x, y, z), heading a, nor within 0.3 m of either side of it? (The cells of the zone as they are:
// whatever is to be built must be there already)
function clear(c, x, y, z, a, r) {
  const sx = Math.cos(a), sz = -Math.sin(a), open = (u, h) => {
    const gx = Math.floor((x + sx * u) / CELL) - c.gx0, gz = Math.floor((z + sz * u) / CELL) - c.gz0;
    if (!c.inb(gx, gz)) return false;
    const i = c.i(gx, gz), inside = (q) => q.F[i] < 5000 && y + h >= q.F[i] - 0.02 && y + h <= q.C[i] + 0.02;
    return inside(c) || c.decks.some(inside);
  };
  // (round the plastic itself, and 0.3 m out from it on both sides)
  for (let k = 0; k < 12; k++) { const t = (k / 12) * 2 * Math.PI; if (!open((r + 0.03) * Math.sin(t), r - (r + 0.02) * Math.cos(t))) return false; }
  return open(r + 0.32, r) && open(-r - 0.32, r);
}
// what holds a slide up, every few metres, wherever it hangs clear of the ground: a post with a plate at its foot, and a band round the plastic
export function poles(c, s) {
  for (let k = 8; k < s.pts.length / 3 - 4; k += 9) {
    const x = s.pts[k * 3], z = s.pts[k * 3 + 2], lx = Math.floor(x / CELL) - c.gx0, lz = Math.floor(z / CELL) - c.gz0;
    if (!c.inb(lx, lz)) continue;
    const f = c.F[c.i(lx, lz)], y = s.pts[k * 3 + 1];
    if (y - f < 0.8 || y - f > 20) continue;
    // (not through a slide that passes under this one, nor through a lower turn of it)
    if (c.slides.some((q) => { for (let e = 0; e < q.pts.length; e += 3) if (q.pts[e + 1] < y - 0.5 && Math.hypot(q.pts[e] - x, q.pts[e + 2] - z) < q.r + 0.15) return true; return false; })) continue;
    tube(c, [x, f, z], [x, y - 0.05, z], 0.045, TINT.grey, { skin: STEEL });
    tube(c, [x, y - 0.14, z], [x, y - 0.015, z], 0.1, TINT.grey, { skin: STEEL, ends: 1 });
  }
}
// a loose ball, or a balloon (kinds: toys.js). Local cells, height in metres
export function toy(c, kind, x, y, z, colour) { c.toys.push((c.gx0 + x) * CELL, y, (c.gz0 + z) * CELL, kind, colour); }
export const BALL = 0, AFLOAT = 1, SUNK = 2;
// balls that got out: most of them just beside where they came from
export function strays(c, r, many = 1) {
  if (!c.bal) return;
  const src = new Uint8Array(c.W * c.D);
  let any = false;
  for (let i = 0; i < src.length; i++) if (c.bal[i] > -5000 && c.F[i] < 5000) { src[i] = 1; any = true; }
  const d = any ? distField(c.W, c.D, src, true) : null;
  for (let z = 2; z < c.D - 1; z++) for (let x = 2; x < c.W - 1; x++) {
    const i = c.i(x, z);
    if (c.F[i] > 5000 || (d && !d[i])) continue;
    const p = (d && d[i] > 0 ? 0.22 * Math.exp(-(d[i] - 1) / 2.2) : 0) + 0.0022;
    if (r() < p * many) toy(c, BALL, x + r.range(0.15, 0.85), c.F[i], z + r.range(0.15, 0.85), r.int(0, 5));
  }
}
// balloons: against the ceiling with their strings hanging, or lying about
export function balloons(c, r, x, z, n, spread, floor = 0.3) {
  for (let k = 0; k < n; k++) {
    const u = x + r.range(-spread, spread), v = z + r.range(-spread, spread), gx = Math.floor(u), gz = Math.floor(v);
    if (!c.inb(gx, gz) || c.sol(gx, gz)) continue;
    const i = c.i(gx, gz), low = r() < floor;
    if (c.bal && c.bal[i] > -5000 && low) continue;
    toy(c, low ? SUNK : AFLOAT, u, low ? c.F[i] : c.C[i], v, r.int(0, 5));
  }
}
export const colours = (r) => r.shuffle(PADS.slice());
// how dark a hall may be, and how its lamps hang
export function lamps(c, r, step, o = {}) { c.lightGrid(r, step, step, Math.min(1, c.zd.lightP + 0.12), { size: [2, 2], well: 0, ...o }); }

// ------------------------------------------------------------------------------------------
// What the halls have in common
// ------------------------------------------------------------------------------------------
// The shell of one: a shed. Lattice girders every six metres across its short side with purlins on them, a steel post under both ends of each, wrapped in foam
// as high as anybody could run into, and the lamps in rows between the girders. (A room too low for that has its lamps in the ceiling)
export function hall(c, r, o = {}) {
  const { W, D, base, H } = c, turn = D > W, long = turn ? D : W, wide = turn ? W : D, step = o.step || 10, p = Math.min(1, c.zd.lightP + 0.12), BAY = 12;
  if (H < 4.5) { lamps(c, r, step, o); return; }
  const first = r.int(3, step - 1);
  for (let t = BAY / 2; t < long; t += BAY) for (let s = first; s < wide - 3; s += step) if (r() < p) { const at = t + (r() < .5 ? 0 : 1); c.panel(turn ? s : at, turn ? at : s, { size: [2, 2], well: 0, ...(o.E && { E: o.E }) }); }
  const steel = r.pick([TINT.grey, TINT.grey, [.5, .5, .47], [.16, .24, .3]]), wrap = TINT[r.pick(['blue', 'red', 'yellow', 'green'])], top = base + H, X = (t, s) => (turn ? [(c.gx0 + s) * CELL, (c.gz0 + t) * CELL] : [(c.gx0 + t) * CELL, (c.gz0 + s) * CELL]);
  const beam = (t0, s0, t1, s1, y0, y1, w) => { const [a, b] = X(t0, s0), [d, e] = X(t1, s1); const i = a === d ? w : 0, j = b === e ? w : 0; bar(c, [Math.min(a, d) - i, y0, Math.min(b, e) - j], [Math.max(a, d) + i, y1, Math.max(b, e) + j], steel, { fine: 3, hide: i ? 48 : 3 }); };
  for (let t = BAY; t < long; t += BAY) {
    for (let s = 0; s < wide; s += B) {
      const a = Math.max(1, s), b = Math.min(wide, s + B);
      beam(t, a, t, b, top - 0.13, top - 0.05, 0.05); beam(t, a, t, b, top - 0.62, top - 0.55, 0.045);
      for (let q = s; q < s + B; q += 4) for (const [u, v] of [[q, q + 2], [q + 4, q + 2]]) if (Math.min(u, v) >= 1) { const [x0, z0] = X(t, u), [x1, z1] = X(t, v); tube(c, [x0, top - 0.12, z0], [x1, top - 0.58, z1], 0.022, steel, { n: 5, skin: STEEL }); }
    }
    for (const s of [1, wide - 1]) {
      const [x, z] = turn ? [s, t] : [t, s], i = c.i(x, z);
      if (c.keep[i] || !onFloor(c, i) || (c.bal && c.bal[i] > -5000) || [-2, -1, 1, 2].some((k) => { const [a, b] = turn ? [s, t + k] : [t + k, s]; return !c.inb(a, b) || c.keep[c.i(a, b)] || !onFloor(c, c.i(a, b)); })) continue;
      const seen = [[c.F[i], c.C[i], { f: c.fm[i], w: c.wm[i], c: c.cm[i] }]], [a, b] = X(t, s === 1 ? 1 : wide), e = s === 1 ? 1 : -1, box = (d, w, y0, y1, make, ...more) => { const p0 = turn ? [a + (e < 0 ? -d : 0), y0, b - w + .25] : [a - w + .25, y0, b + (e < 0 ? -d : 0)], p1 = turn ? [a + (e < 0 ? 0 : d), y1, b + w + .25] : [a + w + .25, y1, b + (e < 0 ? 0 : d)]; make(c, p0, p1, ...more.slice(0, 1), { ...more[1], hide: 4 | (turn ? (e > 0 ? 1 : 2) : e > 0 ? 16 : 32) }); };   // (nobody sees the back of it)
      c.setSolid(x, z); c.seem(x, z, seen);
      box(0.2, 0.08, base, top - 0.55, bar, steel); box(0.29, 0.17, base, base + 1.9, pad, wrap, { quilt: 0.95, ch: 0.05, foot: 1 });
    }
  }
  for (let s = 6; s < wide; s += 6) for (let t = 0; t < long; t += BAY) beam(Math.max(1, t), s, t + BAY, s, top - 0.05, top - 0.002, 0.04);
}
// The edge of whatever is dug into a floor at y (`dug`: which cells): a kerb of foam, a hand high, in lengths of two metres with a joint between them
export function coping(c, y, tint, o = {}) {
  const { W, D } = c, dug = o.dug || ((i) => c.bal && c.bal[i] > -5000 && c.F[i] < 5000 && Math.abs(c.bal[i] - y) < 0.3), w = o.w || 0.2, h = o.h || 0.07, over = 0.03;
  const is = (x, z) => c.inb(x, z) && dug(c.i(x, z)), rim = (x, z) => { if (!c.inb(x, z) || x < 1 || z < 1 || is(x, z)) return false; const i = c.i(x, z), f = c.thin?.get(i)?.[0]?.[0] ?? c.F[i]; return Math.abs(f - y) < 0.01; };
  const put = (x0, z0, x1, z1) => pad(c, [(c.gx0 + x0) * CELL, y - 0.14, (c.gz0 + z0) * CELL], [(c.gx0 + x1) * CELL, y + h, (c.gz0 + z1) * CELL], tint, { ch: 0.035, hide: 4, ...o.pad });
  const e = w / CELL, v = over / CELL, into = (x, z) => (!c.inb(x, z) || c.F[c.i(x, z)] > 5000 ? 0.04 : 0);   // (a hair into the wall it ends at)
  // along x (s: the side of the line the pit is on), those round the outer corners; then along z, between them
  for (const s of [1, -1]) for (let z = 1; z <= D; z++) for (let x = 1; x < W;) {
    const edge = (a) => is(a, s > 0 ? z : z - 1) && rim(a, s > 0 ? z - 1 : z);
    if (!edge(x)) { x++; continue; }
    const a0 = x; while (x < W && edge(x) && (x === a0 || (c.gx0 + x) % 4)) x++;
    const row = s > 0 ? z - 1 : z, wrap = (a) => !is(a, s > 0 ? z : z - 1) && rim(a, row), z0 = s > 0 ? z - e : z - v, z1 = s > 0 ? z + v : z + e;
    put(a0 - (wrap(a0 - 1) ? e : is(a0 - 1, row) ? v : into(a0 - 1, row)), z0, x + (wrap(x) ? e : is(x, row) ? v : into(x, row)), z1);
  }
  for (const s of [1, -1]) for (let x = 1; x <= W; x++) for (let z = 1; z < D;) {
    const edge = (a) => is(s > 0 ? x : x - 1, a) && rim(s > 0 ? x - 1 : x, a);
    if (!edge(z)) { z++; continue; }
    const a0 = z; while (z < D && edge(z) && (z === a0 || (c.gz0 + z) % 4)) z++;
    // (at an inner corner, where it is the kerb that sticks out, it stops short of the other one; at an outer one it begins under the overhang)
    const col = s > 0 ? x - 1 : x, short = (a) => is(col, a), x0 = s > 0 ? x - e : x - v, x1 = s > 0 ? x + v : x + e, wet = (a) => !is(s > 0 ? x : x - 1, a);
    put(x0, a0 + (short(a0 - 1) ? e : rim(col, a0 - 1) && wet(a0 - 1) ? v : -into(col, a0 - 1)), x1, z - (short(z) ? e : rim(col, z) && wet(z) ? v : -into(col, z)));
  }
}
// What carries the roof where it is too low for a girder: a column n cells square to a body, round to the eye, on a block of foam, wrapped to over your head
export function column(c, x, z, n, tint, foot) {
  const { base, H } = c, X = (c.gx0 + x + n / 2) * CELL, Z = (c.gz0 + z + n / 2) * CELL, R = n * CELL * 0.4, f = c.F[c.i(x, z)], y = Math.max(f, base - 1.5), low = Math.max(base, f) + 0.22, h = Math.min(base + 2.3, base + H - 0.3);
  for (let v = z; v < z + n; v++) for (let u = x; u < x + n; u++) { const i = c.i(u, v), seen = [[c.F[i], base + H, { f: c.fm[i], w: c.wm[i], c: c.pal.ceil }]]; c.setSolid(u, v); c.seem(u, v, seen); c.hush(u, v, -4000); }
  const a = n * CELL / 2 + 0.04;
  pad(c, [X - a, y, Z - a], [X + a, low, Z + a], foot, { ch: 0.06, hide: 4 });
  tube(c, [X, low - 0.05, Z], [X, h, Z], R, tint, { n: 20 });
  tube(c, [X, h - 0.05, Z], [X, h + 0.05, Z], R + 0.025, foot, { n: 20, ends: 1 });
  tube(c, [X, h, Z], [X, base + H, Z], R * 0.72, [.5, .49, .45], { n: 18, skin: STEEL });
}
// foam in every corner between a wall and the floor or the roof over it: rooms cut out of foam have none. tint(i): the colour of it in cell i
export function coves(c, tint) {
  const { W, D } = c, solid = (x, z) => !c.inb(x, z) || c.F[c.i(x, z)] > 5000;
  for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const up of [1, -1]) for (let s = 1; s < (nx ? W : D); s++) for (let t = 1; t < (nx ? D : W);) {
    // (s: which line of cells, t: along it; the wall is on the side (nx, nz) looks away from)
    const cell = (q) => (nx ? [s, q] : [q, s]), y = (q) => { const [x, z] = cell(q); if (!c.inb(x, z) || x < 1 || z < 1) return null; const i = c.i(x, z); return c.F[i] > 5000 || !solid(x - nx, z - nz) || (up > 0 && c.bal[i] > -5000) ? null : up > 0 ? c.F[i] : c.C[i]; }, h = y(t);
    if (h === null) { t++; continue; }
    const t0 = t, hue = c.wm[c.i(...cell(t))]; while (t < (nx ? D : W) && y(t) === h && c.wm[c.i(...cell(t))] === hue && t - t0 < 12) t++;
    const [ax, az] = cell(t0), [bx, bz] = cell(t), at = (x, z) => [(c.gx0 + x + (nx < 0 ? 1 : 0)) * CELL, h, (c.gz0 + z + (nz < 0 ? 1 : 0)) * CELL];
    c.built.push({ k: 'cove', a: at(ax, az), b: at(bx, bz), way: [nx, nz], up, r: up > 0 ? 0.13 : 0.3, tint: tint(c.i(ax, az)), skin: VINYL });
  }
}
// A fence as high as your ribs, from one point to another (m): posts, a panel of foam between them, a roll along the top
export function fence(c, a, b, y, tints, o = {}) {
  const dx = b[0] - a[0], dz = b[1] - a[1], long = Math.hypot(dx, dz), ux = dx / long, uz = dz / long, n = Math.max(1, Math.round(long / 2.4)), at = (s) => [a[0] + ux * s, a[1] + uz * s], h = o.h || RAIL, w = 0.05;
  for (let k = 0; k <= n; k++) if (!(k === 0 && o.from) && !(k === n && o.to)) { const [x, z] = at(long * k / n); tube(c, [x, y, z], [x, y + h + 0.05, z], 0.075, tints[0], { ends: 1 }); }
  for (let k = 0; k < n; k++) {
    const [x0, z0] = at(long * k / n + 0.07), [x1, z1] = at(long * (k + 1) / n - 0.07);
    pad(c, [Math.min(x0, x1) - w * Math.abs(uz), y + 0.03, Math.min(z0, z1) - w * Math.abs(ux)], [Math.max(x0, x1) + w * Math.abs(uz), y + h - 0.1, Math.max(z0, z1) + w * Math.abs(ux)], tints[1], { quilt: 1.1, foot: 1 });
    tube(c, [x0, y + h - 0.08, z0], [x1, y + h - 0.08, z1], 0.08, tints[2]);
  }
}
const LOOKS = { [RED]: 'red', [YELLOW]: 'yellow', [BLUE]: 'blue', [GREEN]: 'green', [ORANGE]: 'orange' };
export const tintOf = (layer) => TINT[LOOKS[layer]] || TINT.cream;
// an island: a round of foam (or of plastic grass), or a square one, standing in the balls; its cells inside what is seen of it
export function island(c, x, z, a, round, y, layer, up = 0) {
  const tint = layer === GRASS ? [1, 1, 1] : tintOf(layer), skin = layer === GRASS ? GRASS : VINYL, X = (c.gx0 + x) * CELL, Z = (c.gz0 + z) * CELL;
  let far = 0;
  for (let v = -a; v < a; v++) for (let u = -a; u < a; u++) {
    if (round && Math.hypot(u + .5, v + .5) > a - .2) continue;
    const i = c.i(x + u, z + v), top = up && (round ? Math.hypot(u + .5, v + .5) < a - 1.7 : Math.max(Math.abs(u + .5), Math.abs(v + .5)) < a - 1.7);
    far = Math.max(far, Math.hypot(Math.max(Math.abs(u), Math.abs(u + 1)), Math.max(Math.abs(v), Math.abs(v + 1))));
    c.F[i] = y + (top ? up : 0); c.bal[i] = -1e4; c.fm[i] = layer; c.hush(x + u, z + v, y - .22);
  }
  if (!round) { const s = a * CELL + .02; pad(c, [X - s, y - .5, Z - s], [X + s, y, Z + s], tint, { ch: .07, skin, hide: 4 }); if (up) pad(c, [X - s + 1, y - .05, Z - s + 1], [X + s - 1, y + up, Z + s - 1], TINT.cream, { ch: .07, hide: 4 }); return; }
  const disc = (R, h, t, sk) => { c.built.push({ k: 'disc', at: [X, Z], y: h, r: R - .14, tint: t, skin: sk }); const N = 28; roll(c, Array.from({ length: N }, (_, e) => [X + (R - .14) * Math.cos(e / N * 2 * Math.PI), h - .24, Z - (R - .14) * Math.sin(e / N * 2 * Math.PI)]), .24, sk === GRASS ? TINT.green : t, { closed: true, n: 7 }); };
  disc(far * CELL, y, tint, skin);
  if (up) disc((a - 1.7) * CELL + .3, y + up, TINT.cream, VINYL);
}

// ------------------------------------------------------------------------------------------
// The sea: balls from wall to wall, square to the room as a pool is, with a walk round it and a jetty in to every doorway.
// ------------------------------------------------------------------------------------------
PLAY.sea = {
  H: (r, lv, big) => (big >= 4 ? r.pick([5.4, 6.4, 8]) : r.pick([4, 5, 6])),
  gen(c, r) {
    const { W, D, base } = c, level = base - 0.2, big = c.zd.bw * c.zd.bh;
    c.ring(r.int(4, 6));
    const sd = r.int(0, 1e6), wide = r.range(9, 17), hue = colours(r);
    // how deep it is where cannot be seen: shelves of it, and holes a good deal deeper
    const deep = r() < 0.75, orchard = r() < 0.22;
    for (let z = 1; z < D; z++) for (let x = 1; x < W; x++) {
      const i = c.i(x, z);
      if (c.keep[i]) continue;
      const v = vnoise(sd, x / wide, z / wide) * 0.7 + vnoise(sd + 1, x / 5, z / 5) * 0.3;
      let d = 0.4 + 0.9 * v;
      if (v > 0.56 && deep) d += 1 + (v - 0.56) * 9;
      c.F[i] = level - Math.max(0.2, q2(d)); c.bal[i] = level; c.fm[i] = FLOOR; c.wm[i] = hue[0];
    }
    // (no coves a body could be wedged in: whatever is balls is so for four cells each way)
    const wet = new Uint8Array(W * D), kept = new Uint8Array(W * D);
    for (let i = 0; i < wet.length; i++) wet[i] = c.bal[i] > -5000 ? 1 : 0;
    for (let z = 1; z < D - 3; z++) for (let x = 1; x < W - 3; x++) {
      let all = 1;
      for (let v = 0; v < 4 && all; v++) for (let u = 0; u < 4; u++) if (!wet[c.i(x + u, z + v)]) { all = 0; break; }
      if (all) for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) kept[c.i(x + u, z + v)] = 1;
    }
    for (let i = 0; i < wet.length; i++) if (wet[i] && !kept[i]) { c.F[i] = base; c.bal[i] = -1e4; c.fm[i] = c.pal.floor; }
    const open = (x0, z0, x1, z1) => { for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) if (!c.inb(x, z) || !(c.bal[c.i(x, z)] > -5000)) return false; return true; };
    coping(c, base, tintOf(hue[1]));
    // columns, in a grid that takes no notice of any of it, each standing in the balls
    const step = r.pick([12, 15, 16]), o = r.int(8, 11), wrap = tintOf(hue[2]), columned = r() < 0.75;
    if (orchard) lamps(c, r, 10); else hall(c, r, { step: r.pick([8, 10, 12]) });   // (before the trees, which push them aside)
    if (orchard || columned) for (let z = o; z < D - 5; z += step) for (let x = o; x < W - 5; x += step) if (open(x - 3, z - 3, x + 5, z + 5)) {
      if (orchard) { if ((x + z) % 5) plant(c, r, x, z, { form: 'broad', near: 0, R: r.range(1.4, 1.9) }); continue; }   // (or an orchard, in rows, up to its knees in them)
      column(c, x, z, 2, wrap, tintOf(hue[3]));
    }
    // islands, and what stands on them
    for (let k = 0, n = r.int(2, 4) * big; k < n; k++) for (let t = 0; t < 12; t++) {
      const a = r.int(3, 6), x = r.int(8, W - 9), z = r.int(8, D - 9), round = r() < 0.6;
      if (!open(x - a - 3, z - a - 3, x + a + 3, z + a + 3)) continue;
      const grove = r() < 0.4, up = !grove && a > 3 && r() < 0.4 ? 0.4 : 0;
      island(c, x, z, a, round, base, grove ? GRASS : hue[1 + k % 3], up);
      if (grove) plant(c, r, x, z, { form: 'broad', near: 1 }); else if (r() < 0.6) balloons(c, r, x, z, r.int(2, 5), 3, 0.2);
      break;
    }
    strays(c, r, 1.4);
    if (r() < 0.6) balloons(c, r, W / 2, D / 2, r.int(8, 22) * big, W / 2.2, 0.05);
  },
};

// ------------------------------------------------------------------------------------------
// Shafts: a square hole with a stair of foam blocks once round its wall, balls at the bottom, a board out over the
// middle, and usually a slide that winds down through it.
// ------------------------------------------------------------------------------------------
PLAY.shafts = {
  H: (r) => r.pick([4.6, 5, 5.4]),
  gen(c, r) {
    const { base, H } = c, hue = colours(r), done = [];
    for (let bj = 0; bj < c.zd.bh; bj++) for (let bi = 0; bi < c.zd.bw; bi++) {
      const a = r.pick([5, 6, 6, 7]), w = 3, o = a + w;   // half the hole, the width of the stair
      const cx = bi * B + r.int(o + 11, B - o - 7), cz = bj * B + r.int(o + 11, B - o - 7);
      if (c.anyKeep(cx - o - 2, cz - o - 2, cx + o + 2, cz + o + 2)) continue;
      // round it, from one corner back to it: down a riser of .4 a cell, with a landing at each corner
      const rise = r.pick([0.4, 0.4, 0.5]), bottom = -(rise * (4 * 2 * a - 5)), turn = r.int(0, 3), flip = r() < 0.5;
      const put = (u, v) => { if (flip) [u, v] = [v, u]; for (let k = 0; k < turn; k++) [u, v] = [-v - 1, u]; return [cx + u, cz + v]; };
      const hueDeep = hue[done.length % 4], ring = new Map(), flight = [];
      let y = 0, n = 0;
      for (let side = 0; side < 4; side++) {
        for (let k = 0; k < 2 * a + w; k++) {
          if (k < 2 * a && !(side === 0 && k < 1) && n < 4 * 2 * a - 5) { y -= rise; n++; }
          flight.push({ y, cells: [] });
          for (let t = 0; t < w; t++) {
            // side 0 runs along +u over the top of the hole (v = -a-1-t), and so on round
            const s = -a + k, q = -a - 1 - t, [u, v] = side === 0 ? [s, q] : side === 1 ? [-q - 1, s] : side === 2 ? [-s - 1, -q - 1] : [q, -s - 1];
            const [x, z] = put(u, v), i = c.i(x, z);
            c.F[i] = base + y; c.fm[i] = side === 3 && k >= 2 * a ? hueDeep : hue[(done.length + side) % 4]; c.wm[i] = hueDeep; c.cm[i] = c.pal.ceil;
            ring.set(i, y); flight.at(-1).cells.push([x, z]);
          }
        }
      }
      const deep = r.range(4.4, 6), level = base + bottom - 0.15;
      for (let v = -a; v < a; v++) for (let u = -a; u < a; u++) { const [x, z] = put(u, v), i = c.i(x, z); c.F[i] = level - deep; c.bal[i] = level; c.fm[i] = FLOOR; c.wm[i] = hueDeep; }
      // a padded edge along the top, but for where the stair begins
      for (let u = -o - 1; u <= o; u++) for (let v = -o - 1; v <= o; v++) {
        if (u > -o - 1 && u < o && v > -o - 1 && v < o) continue;
        const [x, z] = put(u, v), i = c.i(x, z);
        if (v < -a && u < -a) { c.fm[i] = hue[3]; continue; }   // the corner it starts at
        c.F[i] = base + RAIL; c.fm[i] = hue[3];
      }
      for (let u = -o - 2; u <= o + 1; u++) for (let v = -o - 2; v <= o + 1; v++) if (u === -o - 2 || u === o + 1 || v === -o - 2 || v === o + 1) { const [x, z] = put(u, v); if (c.inb(x, z) && onFloor(c, c.i(x, z))) c.wm[c.i(x, z)] = hue[1]; }
      // (the corner before the first step belongs to the last landing: it is the way on from the deck)
      for (let t = 0; t < w; t++) for (let k = 0; k < w; k++) { const [x, z] = put(-a - 1 - k, -a - 1 - t), i = c.i(x, z); ring.delete(i); c.F[i] = base; c.fm[i] = hue[3]; }
      // out over the middle: from the edge half way round, where the stair is well under it
      const board = (side, wide, len, off = 0) => {
        const cells = [];
        let ok = true;
        for (let k = 0; k <= w + len; k++) for (let t = 0; t < wide; t++) {
          const s = off - (wide >> 1) + t, q = -o - 1 + k, [u, v] = side === 1 ? [-q - 1, s] : side === 2 ? [-s - 1, -q - 1] : [q, -s - 1];
          const [x, z] = put(u, v), i = c.i(x, z);
          if (k && k <= w && !(ring.get(i) < -2.6)) ok = false;
          cells.push([x, z, k, t, i]);
        }
        if (!ok) return null;
        for (const [x, z, k, , i] of cells) { if (!k) { c.F[i] = base; c.wm[i] = hue[1]; continue; } c.column(x, z, [[c.F[i], base - 0.3, { f: c.fm[i], w: hueDeep, c: PLY }], [base, base + H, { f: hue[3], w: hue[1], c: c.pal.ceil }]]); }
        return cells;
      };
      board(2, 2, 2);
      // the slide's own landing: a panel across the end of it with a hole in it
      if (a >= 6 && r() < 0.85) {
        // (it goes in beside the middle, so as to wind round it)
        const lim = a * CELL - 0.8, off = (r() < 0.5 ? 1 : -1) * Math.floor((lim - 0.33) / CELL), side = r() < 0.5 ? 1 : 3, cells = board(side, 4, 0, off);
        if (cells) {
          for (const [x, z, k, t] of cells) if (k === w) {
            const i = c.i(x, z), low = c.F[i];
            if (t === 0 || t === 3) c.column(x, z, [[low, base - 0.3, { f: c.fm[i], w: hueDeep, c: PLY }], [base + 2, base + H, { f: hue[3], w: hue[1], c: c.pal.ceil }]]);
            else c.column(x, z, [[low, base - 0.3, { f: c.fm[i], w: hueDeep, c: PLY }], [base, base + DOORWAY, { f: hue[3], w: hue[3], c: hue[3] }], [base + 2, base + H, { f: hue[3], w: hue[1], c: c.pal.ceil }]]);
          }
          // where the middle of the hole's side is, and the way in from it
          const e = cells.filter((q) => q[2] === w && (q[3] === 1 || q[3] === 2)), s0 = cells.find((q) => q[2] === w - 1 && q[3] === 1), e0 = cells.find((q) => q[2] === w && q[3] === 1);
          const dx = e0[0] - s0[0], dz = e0[1] - s0[1], ex = ((e[0][0] + e[1][0]) / 2 + 0.5 + dx * 0.5 + c.gx0) * CELL, ez = ((e[0][1] + e[1][1]) / 2 + 0.5 + dz * 0.5 + c.gz0) * CELL;
          const mx = (c.gx0 + cx) * CELL, mz = (c.gz0 + cz) * CELL, turnR = Math.abs(off) * CELL, sx = mx - ex + dx * a * CELL * -1, sz = mz - ez + dz * a * CELL * -1;
          const ok = (x, z) => ((x - ex) * dx + (z - ez) * dz < 0.9 && Math.abs((x - ex) * dz + (z - ez) * dx) < 0.06) || (Math.abs(x - mx) < lim && Math.abs(z - mz) < lim);
          slide(c, r, ex - dx * 0.5, base + 0.1, ez - dz * 0.5, dx, dz, level + 0.45, ok, { spiral: (dz * sx - dx * sz > 0 ? 1 : -1) * turnR, lead: a * CELL + 0.5, steep: r.range(0.44, 0.52), tries: 6, clear: true });
        }
      }
      // ---- what is seen of all that: every step in its own skin, and the edge at the top a fence with posts, wherever there is one
      const M = (x, z) => [(c.gx0 + x + 0.5) * CELL, (c.gz0 + z + 0.5) * CELL], tint = (k) => tintOf(hue[(done.length + k) % 4]);
      let was = null, count = 0;
      for (const g of flight) {
        if (!ring.has(c.i(...g.cells[0]))) continue;
        const y = base + g.y, A = M(...g.cells[0]), Z = M(...g.cells[w - 1]), e = 0.25 + 0.006;
        if (g.y !== was) { count++; was = g.y; }
        // (over the edge of the hole by a finger's breadth, and as far as the wall on the other side)
        pad(c, [Math.min(A[0], Z[0]) - e, y - 0.55, Math.min(A[1], Z[1]) - e], [Math.max(A[0], Z[0]) + e, y + 0.02, Math.max(A[1], Z[1]) + e], tint(count & 1), { ch: 0.04, hide: 4 });
      }
      const rail = [tintOf(hue[1]), tintOf(hue[2]), tintOf(hue[3])], sides = [0, 1, 2, 3].map((q) => Array.from({ length: 2 * o + 2 }, (_, k) => { const t = -o - 1 + k; return put(...(q === 0 ? [t, -o - 1] : q === 1 ? [o, t] : q === 2 ? [-1 - t, o] : [-o - 1, -1 - t])); }));
      for (const row of sides) for (let k = 0; k < row.length;) {
        const high = (q) => q < row.length && Math.abs(c.F[c.i(...row[q])] - base - RAIL) < 1e-3;
        if (!high(k)) { k++; continue; }
        const k0 = k; while (high(k)) k++;
        for (let q = k0; q < k; q++) c.seem(...row[q], [[base, base + H, { f: c.pal.floor, w: hue[1], c: c.pal.ceil }]]);
        if (k - k0 > 1) fence(c, M(...row[k0]), M(...row[k - 1]), base, rail, { to: k === row.length });
      }
      // it is lit from the bottom
      const col = r.pick([1, 3, 3, 4, 5]);
      for (const [u, v] of [[-a + 2, -a + 2], [a - 3, a - 3]]) { const [x, z] = put(u, v); c.light(x, z, 1, 1, { ghost: true, y: level + 1.5, E: 1.15, col }); }
      if (r() < 0.7) { const [x, z] = put(0, 0); c.light(x, z, 1, 1, { ghost: true, y: base + bottom * 0.5, E: 0.75, col }); }
      done.push([cx, cz]);
    }
    hall(c, r, { step: r.pick([8, 10]) });
    // benches to put your shoes under
    strays(c, r, 0.3);
    benches(c, r, 4 * c.zd.bw * c.zd.bh);
  },
};

// ------------------------------------------------------------------------------------------
// Furniture: name -> cells across, cells deep, height
// ------------------------------------------------------------------------------------------
export const KIT = {
  pegs: [6, 1, 0.3], cubbies: [4, 1, 0.9], laid: [7, 2, 0.55], laid2: [11, 2, 0.55], rocker: [2, 1, 0.75], shapes: [3, 2, 0.6], trough: [4, 1, 0.55], toadstool: [2, 2, 0.5], tower: [2, 2, 1.3], cartons: [2, 1, 0.84],
  playstack: [1, 1, 1.05], playtheatre: [5, 2, 1.9], playsand: [3, 2, 0.55], playshoes: [4, 1, 0.8], playboat: [4, 2, 0.6], playsink: [4, 1, 0.6], playchange: [3, 2, 0.85], playdress: [2, 2, 0.7], playeasel: [2, 1, 1.1], playrolls: [3, 2, 0.6],
  rack: [3, 1, 1.35], parkbench: [4, 1, 0.45], seesaw: [5, 1, 0.5], lowlockers: [6, 1, 0.95], toyshelf: [4, 1, 1.05], wallbars: [4, 1, 0.6], mess: [7, 3, 0.62], teacher: [4, 2, 0.74], pupil: [2, 1, 0.6], smallchair: [1, 1, 0.64], cake: [2, 2, 0.6],
};
// Stand a piece at (x, z), its front towards side s (0 W, 1 E, 2 N, 3 S), if there are two clear cells round it; with its back
// to a wall if `wall`, which must go on past both its ends
// (the zone's own outside walls are only put up once it is done, and those to the east and south are the neighbour's)
export const walled = (c, x, z) => x <= 0 || z <= 0 || x >= c.W || z >= c.D || c.sol(x, z);
export function stand(c, name, x, z, s, wall = false) {
  const [across, deep, h] = KIT[name], w = s < 2 ? deep : across, d = s < 2 ? across : deep, back = s ^ 1, y = c.F[c.i(x, z)];
  for (let v = z - 2; v < z + d + 2; v++) for (let u = x - 2; u < x + w + 2; u++) {
    const off = back === 0 ? x - u : back === 1 ? u - x - w + 1 : back === 2 ? z - v : v - z - d + 1;
    if (wall && off > 0) { if (off === 1 && !walled(c, u, v)) return false; continue; }
    if (!c.inb(u, v)) return false;
    const i = c.i(u, v), inside = u >= x && v >= z && u < x + w && v < z + d;
    if (c.keep[i] || Math.abs(c.F[i] - y) > 0.01 || c.C[i] - y < 2.1 || c.dd[i] || (c.decks && c.decks[0].F[i] < 5000 && inside) || (c.bal && c.bal[i] > y)) return false;
  }
  const f = c.fm[c.i(x, z)];
  piece(c, name.replace(/\d$/, ''), [x, z], [x + w - 1, z + d - 1], [[-1, 0], [1, 0], [0, -1], [0, 1]][s], y, h, f);
  for (let v = z; v < z + d; v++) for (let u = x; u < x + w; u++) c.F[c.i(u, v)] += h;
  return true;
}
// up against whatever walls there are
export function lineWalls(c, r, names, n, tries = 900 * c.zd.bw * c.zd.bh) {
  for (let t = 0; t < tries && n > 0; t++) {
    const name = r.pick(names), s = r.int(0, 3), x = r.int(1, c.W - 1), z = r.int(1, c.D - 1);
    if (c.sol(x, z)) continue;
    const deep = KIT[name][1], bx = s === 0 ? x + deep : s === 1 ? x - 1 : x, bz = s === 2 ? z + deep : s === 3 ? z - 1 : z;
    if (!walled(c, bx, bz)) continue;
    if (stand(c, name, x, z, s, true)) n--;
  }
}
const benches = (c, r, n) => lineWalls(c, r, ['pegs', 'cubbies', 'pegs'], n);

// ------------------------------------------------------------------------------------------
// Rooms by a BSP: corridors, and off them parties, cloakrooms, washrooms, a room of balloons
// ------------------------------------------------------------------------------------------
function rooms(c, r, min, floor) {
  const out = [], doors = [], x1 = c.W, z1 = c.D;
  const wall = (v, s, a0, a1, more) => {
    for (let a = a0; a < a1; a++) v ? c.setSolid(s, a) : c.setSolid(a, s);
    for (let k = 1 + (more ? Math.floor((a1 - a0) / 15) : 0); k > 0; k--) { const w = r() < 0.7 ? 2 : 4, a = r.int(a0 + 1, Math.max(a0 + 1, a1 - w - 1)); doors.push([v, s, a, Math.min(w, a1 - a)]); }
  };
  const cut = (xa, za, xb, zb, deep) => {
    const w = xb - xa, d = zb - za;
    if ((w < 2 * min + 1 && d < 2 * min + 1) || (deep > 1 && w * d < 380 && r() < 0.45)) { out.push({ x0: xa, z0: za, x1: xb, z1: zb }); return; }
    const v = w >= 2 * min + 1 && (d < 2 * min + 1 || (w > d ? r() < 0.85 : r() < 0.15)), a0 = v ? xa : za, a1 = v ? xb : zb, p0 = v ? za : xa, p1 = v ? zb : xb;
    const sub = (lo, hi) => (v ? cut(lo, za, hi, zb, deep + 1) : cut(xa, lo, xb, hi, deep + 1));
    if (a1 - a0 >= 2 * min + 7 && deep < 2 && r() < 0.75) {
      const cw = r.int(4, 5), s = r.int(a0 + min, a1 - min - cw - 2);
      wall(v, s, p0, p1, true); wall(v, s + cw + 1, p0, p1, true);
      out.push(v ? { x0: s + 1, z0: za, x1: s + cw + 1, z1: zb, hall: 1 } : { x0: xa, z0: s + 1, x1: xb, z1: s + cw + 1, hall: 2 });
      sub(a0, s); sub(s + cw + 2, a1);
    } else { const s = r.int(a0 + min, a1 - min - 1); wall(v, s, p0, p1, false); sub(a0, s); sub(s + 1, a1); }
  };
  cut(1, 1, x1, z1, 0);
  const open = () => { for (const [v, s, a, w] of doors) for (let t = 0; t < w; t++) for (let k = -2; k <= 2; k++) {
    const x = v ? s + k : a + t, z = v ? a + t : s + k;
    if (x < 1 || z < 1 || x >= c.W || z >= c.D) continue;
    const i = c.i(x, z);
    if (k === 0 || c.F[i] > 5000) { c.single(x, z, c.base, c.base + (k === 0 ? 2.2 : c.H)); c.fm[i] = floor; }
  } };
  open();
  return { out, doors, open };
}
PLAY.party = {
  H: (r) => r.pick([2.8, 3, 3.2]),
  gen(c, r) {
    const { base } = c, { out, doors } = rooms(c, r, 9, LINO);
    const near = new Uint8Array(c.W * c.D);   // (a door, and what has to stay clear in front of it)
    for (const [v, s, a, w] of doors) for (let t = -1; t <= w; t++) for (let k = -4; k <= 4; k++) { const x = v ? s + k : a + t, z = v ? a + t : s + k; if (c.inb(x, z)) near[c.i(x, z)] = 1; }
    for (const m of out) {
      const w = m.x1 - m.x0, d = m.z1 - m.z0, cx = (m.x0 + m.x1) >> 1, cz = (m.z0 + m.z1) >> 1;
      const kind = m.hall ? 'hall' : w * d < 90 ? r.pick(['wash', 'store', 'cloak', 'change']) : r.weighted([['party', 38], ['waiting', 8], ['cakes', 7], ['play', 14], ['balloons', 10], ['cloak', 8], ['balls', 12], ['puppets', 9], ['paint', 10], ['nap', 7], ['away', 7]]);
      const fm = { hall: LINO, wash: WET, store: LINO, cloak: LINO, party: LINO, waiting: FELT, cakes: LINO, play: ROADS, balloons: MATS, balls: MATS, change: WET, puppets: FELT, paint: LINO, nap: FELT, away: LINO }[kind];
      const wm = { hall: PAINT, wash: WET, store: LAYER.PLASTER, cloak: PAINT, party: PARTY, waiting: PARTY, cakes: PARTY, play: MURAL, balloons: PARTY, balls: r.pick(PADS), change: WET, puppets: r.pick(PADS), paint: PAINT, nap: PAINT, away: LAYER.PLASTER }[kind];
      for (let z = m.z0; z < m.z1; z++) for (let x = m.x0; x < m.x1; x++) { const i = c.i(x, z); if (c.F[i] > 5000) continue; c.fm[i] = fm; c.wm[i] = wm; c.cm[i] = TILES; }
      const lit = kind !== 'waiting' && r() < c.zd.lightP + 0.1;
      if (m.hall) { for (let t = 4; t < (m.hall === 1 ? d : w) - 2; t += 8) if (r() < c.zd.lightP + 0.2) m.hall === 1 ? c.panel(cx, m.z0 + t, { size: [2, 2] }) : c.panel(m.x0 + t, cz, { size: [2, 2] }); }
      else for (let z = m.z0 + 4; z < m.z1 - 2; z += 8) for (let x = m.x0 + 4; x < m.x1 - 2; x += 8) if (lit) c.panel(x, z, { size: [2, 2] });
      if (kind === 'party') {
        // tables as long as the room, laid
        const long = w > d, len = long ? w : d, name = len >= 17 ? 'laid2' : 'laid', n = KIT[name][0], across = long ? d : w;
        for (let v = 3; v + 4 < across; v += 6) for (let u = 3; u + n + 2 < len; u += n + 3) {
          const x = long ? m.x0 + u : m.x0 + v, z = long ? m.z0 + v : m.z0 + u;
          if (!stand(c, name, x, z, long ? 3 : 1)) continue;
          if (r() < 0.6) balloons(c, r, x + (long ? n / 2 : 1), z + (long ? 1 : n / 2), r.int(1, 3), 2.4, 0.25);
        }
      } else if (kind === 'waiting') {   // everything is ready, and the lights have been put out but for the one over the cake
        const long = w > d, n = KIT.laid[0];
        if (stand(c, 'laid', long ? cx - (n >> 1) : cx - 1, long ? cz - 1 : cz - (n >> 1), long ? 3 : 1)) c.panel(cx, cz, { size: [2, 2], stay: true, flick: false, E: 1.05, col: 1 });
        balloons(c, r, cx, cz, r.int(5, 9), Math.min(w, d) / 2 - 1, 0);
      } else if (kind === 'cakes') {     // a cake to a table, and tables from wall to wall
        for (let z = m.z0 + 2; z + 3 < m.z1; z += 4) for (let x = m.x0 + 2; x + 3 < m.x1; x += 4) stand(c, 'cake', x, z, 3);
      } else if (kind === 'balloons') balloons(c, r, cx, cz, Math.round(w * d / 5), Math.min(w, d) / 2 - 0.8, 0.35);
      else if (kind === 'balls') {   // the whole of the floor, a step down
        const deep = q2(r.range(0.6, 1.2));
        for (let z = m.z0 + 1; z < m.z1 - 1; z++) for (let x = m.x0 + 1; x < m.x1 - 1; x++) { const i = c.i(x, z); if (!onFloor(c, i) || near[i] || c.keep[i]) continue; c.F[i] = base - deep; c.bal[i] = base - 0.12; c.fm[i] = FLOOR; c.wm[i] = wm; }
      } else if (kind === 'play') {
        for (let k = 0; k < 7; k++) stand(c, r.pick(['shapes', 'tower', 'rocker', 'toadstool', 'rocker', 'playboat', 'playsand', 'playdress']), r.int(m.x0 + 2, m.x1 - 5), r.int(m.z0 + 2, m.z1 - 5), r.int(0, 3));
      } else if (kind === 'puppets') {   // a theatre at one end, its curtain shut, and every chair turned to it
        const long = w > d, len = long ? w : d, across = long ? d : w, back = r() < 0.5, at = (u, v) => [m.x0 + (long ? (back ? len - 1 - u : u) : v), m.z0 + (long ? v : (back ? len - 1 - u : u))];
        const toward = long ? (back ? 1 : 0) : back ? 3 : 2, mid = across >> 1;
        const [tx, tz] = at(2, mid - 2), [ux, uz] = at(3, mid + 2);
        stand(c, 'playtheatre', Math.min(tx, ux), Math.min(tz, uz), toward ^ 1);
        for (let u = 8; u < len - 3; u += 3) for (let v = 2; v < across - 2; v += 2) if (r() < 0.9) stand(c, 'smallchair', ...at(u, v), toward);
      } else if (kind === 'paint') {
        for (let z = m.z0 + 3; z + 3 < m.z1; z += 5) for (let x = m.x0 + 3; x + 3 < m.x1; x += 5) if (r() < 0.8) stand(c, r.pick(['playeasel', 'playeasel', 'playeasel', 'playsand']), x, z, r.int(0, 1) + 2);
        lineWalls(c, r, ['playsink'], 4);
      } else if (kind === 'nap') {   // the mats out, one beside the next, with room between for somebody to walk round and look
        const col = r.pick([BLUE, RED, GREEN]);
        for (let z = m.z0 + 2; z + 4 < m.z1; z += 6) for (let x = m.x0 + 2; x + 2 < m.x1; x += 4) if (r() < 0.93) for (let v = z; v < z + 4; v++) for (let u = x; u < x + 2; u++) { const i = c.i(u, v); if (onFloor(c, i)) c.fm[i] = col; }
        lineWalls(c, r, ['playrolls', 'playrolls', 'playshoes'], 4);
      } else if (kind === 'away') {   // tables gone, chairs put one on another
        for (let k = 0; k < Math.round(w * d / 26); k++) stand(c, r.pick(['playstack', 'playstack', 'playstack', 'playrolls', 'cartons', 'playdress']), r.int(m.x0 + 2, m.x1 - 4), r.int(m.z0 + 2, m.z1 - 4), r.int(0, 3));
      } else if (kind === 'change') {
        stand(c, 'playchange', cx - 1, cz - 1, r.int(0, 3)); stand(c, 'playsink', cx - 2, m.z0 + 2, 3);
      }
    }
    coping(c, base, TINT[r.pick(['red', 'blue', 'yellow'])]);
    lineWalls(c, r, ['pegs', 'pegs', 'cubbies', 'trough', 'cartons', 'shapes', 'playshoes', 'playstack', 'playsink', 'playchange', 'playdress'], 13 * c.zd.bw * c.zd.bh);
    strays(c, r);
  },
};
// The cloakroom: aisles of pegs, nobody's coats, and the way through
PLAY.cloaks = {
  H: () => 3.2,
  gen(c, r) {
    const { out } = rooms(c, r, 13, LINO), pick = (m) => hash(c.zd.seed, m.x0, m.z0, 3401) % 4;   // (0, 1: pegs, as ever; 2: where the shoes went; 3: the dressing-up)
    for (const m of out) {
      const k = m.hall ? 0 : pick(m);
      for (let z = m.z0; z < m.z1; z++) for (let x = m.x0; x < m.x1; x++) { const i = c.i(x, z); if (c.F[i] < 5000) { c.wm[i] = m.hall ? PAINT : [MURAL, MURAL, PAINT, PARTY][k]; c.cm[i] = TILES; c.fm[i] = m.hall ? LINO : [MATS, MATS, LINO, FELT][k]; } }
      for (let z = m.z0 + 4; z < m.z1 - 1; z += 8) for (let x = m.x0 + 4; x < m.x1 - 1; x += 8) c.panel(x, z, { size: [2, 2] });
    }
    playhouse(c, r);
    for (const m of out) {
      if (m.hall) continue;
      const k = pick(m), names = [['cubbies', 'cubbies', 'pegs', 'pegs', 'pegs'], ['cubbies', 'pegs', 'pegs', 'playrolls'], ['playshoes', 'playshoes', 'playshoes', 'cubbies'], ['playdress', 'playdress', 'rack', 'smallchair', 'playtheatre']][k];
      for (let z = m.z0 + 4; z + 3 < m.z1; z += 5) for (let x = m.x0 + 3; x + 8 < m.x1; x += 9) stand(c, r.pick(names), x, z, 3);
    }
    lineWalls(c, r, ['pegs', 'pegs', 'pegs', 'cubbies', 'playshoes', 'playstack'], 16);
    strays(c, r, 2);
    for (let k = 0; k < 3; k++) balloons(c, r, r.int(8, 40), r.int(8, 40), 2, 2, 0.4);
  },
};
// Where you come out: the house in the stadium (`final` in arch-sports.js) again, every light on, its door as high as it was and all the rest of it
// shrunk to fit under the ceiling of a cloakroom. One small room, nothing in it, and no way on through it. It stands clear of everything,
// its door to the longest view there is (`spawn`: a step out of that door, facing away from it).
const HUT = { w: 8, d: 6, before: 5 };
function playhouse(c, r) {
  let best = null;
  const free = (x0, z0, x1, z1) => { if (x0 < 1 || z0 < 1 || x1 > c.W || z1 > c.D || c.anyKeep(x0, z0, x1, z1)) return false; for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) if (!onFloor(c, c.i(x, z))) return false; return true; };
  // (u across the front of it, v from its door inwards)
  const map = (dir, x, z) => (u, v) => (dir === 2 ? [x + u, z + v] : dir === 3 ? [x + u, z - v] : dir === 0 ? [x + v, z + u] : [x - v, z + u]);
  for (let t = 0; t < 1600; t++) {
    const dir = r.int(0, 3), P = map(dir, r.int(2, c.W - 2), r.int(2, c.D - 2)), a = P(-1, -HUT.before), b = P(HUT.w, HUT.d);
    if (!free(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]) + 1, Math.max(a[1], b[1]) + 1)) continue;
    let far = 0;
    for (; far < 40; far++) { const [x, z] = P(HUT.w / 2, -1 - far); if (!c.inb(x, z) || !onFloor(c, c.i(x, z))) break; }
    if (!best || far > best.far) best = { far, P };
  }
  if (!best) return;   // (then you just start somewhere in it)
  const { P } = best, { base } = c, top = base + c.H, door = HUT.w / 2 - 1, rh = (v) => Math.min(top - 0.2, base + 2.4 + 0.2 * Math.min(v, HUT.d - 1 - v));
  for (let v = -1; v <= HUT.d; v++) for (let u = -1; u <= HUT.w; u++) {
    const [x, z] = P(u, v), i = c.i(x, z), R = rh(v), out = u < 0 || v < 0 || u === HUT.w || v === HUT.d, edge = !out && (u === 0 || v === 0 || u === HUT.w - 1 || v === HUT.d - 1);
    const way = v === 0 && u >= door && u < door + 2, pane = edge && !way && ((v === 0 || v === HUT.d - 1) ? u === 1 || u === HUT.w - 2 : v === 2 || v === 3);
    if (out) { c.deck(x, z, base + 2.4, top, base + 2.25); c.cm[i] = LAYER.PLASTER; c.wm[i] = PLY; }
    else if (edge && !way && !pane) { c.single(x, z, R, top); c.fm[i] = RED; c.wm[i] = PLY; continue; }
    else { c.F[i] = pane ? base + 0.9 : base; c.C[i] = base + (way || pane ? 2.05 : 2.2); c.F2[i] = R; c.C2[i] = top; c.dd[i] = 0; c.fm[i] = pane ? PLY : FELT; c.wm[i] = PARTY; c.cm[i] = LAYER.PLASTER; }
    c.fm2[i] = RED; c.wm2[i] = PLY; c.cm2[i] = TILES;
  }
  for (const u of [1, HUT.w - 3]) { const [ax, az] = P(u, 2), [bx, bz] = P(u + 1, 3); c.light(Math.min(ax, bx), Math.min(az, bz), 2, 2, { well: 0, stay: true, flick: false, dead: false, col: 1, E: 1.1 }); }
  const f0 = P(1, -HUT.before), f1 = P(HUT.w - 2, -1);
  c.markKeep(Math.min(f0[0], f1[0]), Math.min(f0[1], f1[1]), Math.max(f0[0], f1[0]) + 1, Math.max(f0[1], f1[1]) + 1);   // (nobody's pegs in front of it)
  const [sx, sz] = P(door, -2), [tx, tz] = P(door + 1, -2), [ox, oz] = P(door, -3);
  c.spawn = { x: (c.gx0 + (sx + tx + 1) / 2) * CELL, z: (c.gz0 + (sz + tz + 1) / 2) * CELL, y: base, yaw: Math.atan2(-(ox - sx), -(oz - sz)) };
}

// ------------------------------------------------------------------------------------------
// The burrow: cut out of solid foam. Nodes on a grid, passages between them, all of it low; where a passage dips it is
// full of balls.
// ------------------------------------------------------------------------------------------
PLAY.burrow = {
  H: (r) => r.pick([2.8, 3.2]),
  gen(c, r) {
    const { W, D, base } = c, S = 9, nx = Math.floor((W - 6) / S), nz = Math.floor((D - 6) / S), hue = colours(r);
    const lies = hash(c.zd.seed, 0, 0, 3411) % 4, one = hue[0];   // (1: all of it one colour; 2: things were carried in and left; 3: two colours, a band of each)
    c.fillSolid(1, 1, W, D);
    const X = (i) => 5 + i * S + ((W - 6 - nx * S) >> 1), Z = (j) => 5 + j * S + ((D - 6 - nz * S) >> 1), tint = (x, z) => (lies === 1 ? one : lies === 3 ? hue[Math.floor((x + z) / 5) & 1] : hue[hash(c.zd.seed, Math.floor(x / 11), Math.floor(z / 11), 3) % 5]);
    const carve = (x0, z0, x1, z1, h, sink = 0) => {
      for (let z = Math.max(1, z0); z < Math.min(D, z1); z++) for (let x = Math.max(1, x0); x < Math.min(W, x1); x++) {
        const i = c.i(x, z), was = c.F[i] < 5000;
        if (was && sink) continue;   // (a dip does not undo what is there)
        if (was && !sink && c.F[i] < base) { c.bal[i] = -1e4; }
        c.C[i] = Math.max(was ? c.C[i] : -1e9, base + h); c.F[i] = base - sink;
        if (sink) c.bal[i] = base - 0.1;
        c.fm[i] = c.wm[i] = c.cm[i] = tint(x, z);
        if (sink) c.fm[i] = FLOOR;
      }
    };
    const n = nx * nz, uf = new Int32Array(n).map((_, k) => k), find = (a) => { while (uf[a] !== a) a = uf[a] = uf[uf[a]]; return a; }, links = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { if (i + 1 < nx) links.push([i, j, 1, 0]); if (j + 1 < nz) links.push([i, j, 0, 1]); }
    r.shuffle(links);
    // chambers first, some of them tall
    const size = [];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const a = r() < 0.5 ? 2 : r.int(3, 6), h = a > 3 ? r.pick([2.4, c.H, c.H]) : r.pick([2, 2.2]);
      size.push(a); carve(X(i) - (a >> 1), Z(j) - (a >> 1), X(i) + ((a + 1) >> 1), Z(j) + ((a + 1) >> 1), h);
      if (a > 3 && r() < c.zd.lightP) c.light(X(i) - 1, Z(j) - 1, 2, 2, { E: 0.9, col: r() < 0.55 ? undefined : r.int(2, 5) });
    }
    for (const [i, j, dx, dz] of links) {
      const A = find(i + j * nx), C2 = find(i + dx + (j + dz) * nx);
      if (A === C2 && r() > 0.3) continue;
      uf[A] = C2;
      const w = r() < 0.7 ? 2 : 3, x = X(i) - 1, z = Z(j) - 1, h = r.pick([1.8, 1.8, 2, 2.2]);
      if (r() < 0.34) {   // full of balls, with a sill at each end
        const s = q2(r.range(0.6, 1.4)), e = 3;
        if (dx) { carve(x + e, z, x + S - e + 1, z + w, h, s); carve(x, z, x + e, z + w, h); carve(x + S - e + 1, z, x + S + 2, z + w, h); }
        else { carve(x, z + e, x + w, z + S - e + 1, h, s); carve(x, z, x + w, z + e, h); carve(x, z + S - e + 1, x + w, z + S + 2, h); }
      } else if (dx) carve(x, z, x + S + 2, z + w, h); else carve(x, z, x + w, z + S + 2, h);
    }
    // the doorways: straight in as far as the first node's line, then along it
    for (const p of c.ports) {
      const m = p.a + (p.w >> 1) - 1, V = p.side < 2 ? W : D, e = p.side & 1;
      const i = p.side < 2 ? (e ? nx - 1 : 0) : Math.max(0, Math.min(nx - 1, Math.round((m - X(0)) / S))), j = p.side < 2 ? Math.max(0, Math.min(nz - 1, Math.round((m - Z(0)) / S))) : e ? nz - 1 : 0;
      const nxt = p.side < 2 ? X(i) : Z(j), to = p.side < 2 ? Z(j) : X(i), from = e ? V : 1;
      const lo = Math.min(from, nxt - 1), hi = Math.max(from, nxt + 1), a = Math.min(m, to - 1), b = Math.max(m + 2, to + 1);
      if (p.side < 2) { carve(lo, m, hi, m + 2, 2.2); carve(nxt - 1, a, nxt + 1, b, 2.2); } else { carve(m, lo, m + 2, hi, 2.2); carve(a, nxt - 1, b, nxt + 1, 2.2); }
    }
    // (what one passage has left of another's dip, if it is no more than a ditch, is floor)
    for (let z = 1; z < D; z++) for (let x = 1; x < W; x++) if (c.bal[c.i(x, z)] > -5000 && c.anyKeep(x - 2, z - 2, x + 3, z + 3)) { const i = c.i(x, z); c.F[i] = base; c.bal[i] = -1e4; c.fm[i] = c.wm[i]; }
    const dip = (x, z) => c.inb(x, z) && c.F[c.i(x, z)] < base - 0.1, thin = [];
    for (let z = 1; z < D; z++) for (let x = 1; x < W; x++) if (dip(x, z) && ![[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([a, b]) => dip(x + a, z + b) && dip(x + a + 1, z + b) && dip(x + a, z + b + 1) && dip(x + a + 1, z + b + 1))) thin.push(c.i(x, z));
    for (const i of thin) { c.F[i] = base; c.bal[i] = -1e4; c.fm[i] = c.wm[i]; }
    // foam in every corner of it, along the floor and under the roof: nothing in here has an edge. And in the longer dark, a lamp behind a grille
    coves(c, (i) => tintOf(c.wm[i]));
    for (const [i, j, dx, dz] of links) if (r() < 0.6 * c.zd.lightP + 0.15) {
      const x = X(i) + dx * (S >> 1), z = Z(j) + dz * (S >> 1), q = c.i(x, z);
      if (!c.inb(x, z) || c.F[q] > 5000 || c.C[q] - base > 2.3) continue;
      const mx = (c.gx0 + x) * CELL, mz = (c.gz0 + z) * CELL, y = c.C[q], col = r() < 0.7 ? 1 : r.int(2, 5);
      c.light(x, z, 1, 1, { ghost: true, y: y - 0.12, E: 0.5, col });
      pad(c, [mx - 0.12, y - 0.06, mz - 0.12], [mx + 0.12, y - 0.003, mz + 0.12], [1, 1, 1], { ch: 0.03, glow: c.cfg.lightCols[col].map((v) => v * 2) });
      for (const e of [-1, 1]) bar(c, [mx - 0.15, y - 0.08, mz + e * 0.07 - 0.008], [mx + 0.15, y - 0.055, mz + e * 0.07 + 0.008], TINT.grey);
    }
    // (in some of the chambers, something somebody pushed in there: it was not small enough to take out again)
    const d = makeRng(hash(c.zd.seed, 0, 0, 3412));
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (size[i + j * nx] > 4 && d() < (lies === 2 ? 0.85 : 0.22)) {
      const what = d.pick(['shapes', 'playboat', 'playdress', 'rocker', 'playstack', 'playrolls', 'toadstool']);
      stand(c, what, X(i) - 1, Z(j) - 1, d.int(0, 3));
    }
    strays(c, r, 0.8);
  },
};

// ------------------------------------------------------------------------------------------
// Paddling pools: round, painted, a hand deep, one after another
// ------------------------------------------------------------------------------------------
PLAY.splash = {
  H: (r) => r.pick([3.2, 4.6, 5.4]),
  gen(c, r) {
    const { W, D, base } = c, S = r.pick([13, 15, 17]), hue = colours(r), lies = hash(c.zd.seed, 0, 0, 3421) % 4;   // (1: troughs, long and straight; 2: drained, and the boats left in them)
    c.fm.fill(WET);
    if (lies === 1) {   // long straight ones side by side, the walks between them
      const turn = hash(c.zd.seed, 0, 0, 3422) & 1, along = turn ? D : W, across = turn ? W : D, wide = r.int(5, 8);
      for (let v = 6; v + wide < across - 5; v += wide + r.int(5, 7)) for (let u0 = r.int(5, 9); u0 + 8 < along - 5;) {
        const len = Math.min(r.int(16, 34), along - 5 - u0), at = (u, q) => (turn ? [q, u] : [u, q]), dry = r() < 0.15;
        const [ax, az] = at(u0, v), [bx, bz] = at(u0 + len, v + wide);
        if (!c.anyKeep(ax - 2, az - 2, bx + 2, bz + 2)) for (let z = az; z < bz; z++) for (let x = ax; x < bx; x++) {
          const i = c.i(x, z); if (!onFloor(c, i)) continue;
          c.F[i] = base - 0.3; c.fm[i] = c.wm[i] = AQUA; if (!dry) c.wat[i] = base - 0.08;
        }
        u0 += len + r.int(5, 8);
      }
    } else if (r() < 0.25) {   // one of them, for all of the children there are
      const src = c.keep.slice(); for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) if (x < 2 || z < 2 || x >= W - 1 || z >= D - 1) src[c.i(x, z)] = 1;
      const far = distField(W, D, src, true), i = far.reduce((b, f, k) => (f > far[b] ? k : b), 0), a = Math.min(20, far[i] / 1.08 - 3.5), cx = i % W, cz = (i / W) | 0, n = Math.ceil(a) + 2;
      for (let v = -n; v < n; v++) for (let u = -n; u < n; u++) if (Math.hypot(u + 0.5, v + 0.5) < a) { const q = c.i(cx + u, cz + v); c.F[q] = base - 0.4; c.fm[q] = c.wm[q] = AQUA; c.wat[q] = base - 0.1; }
      c.props.push({ name: 'inflated', x: c.gx0 + cx - n, z: c.gz0 + cz - n, w: 2 * n, d: 2 * n, yaw: 0, y: base, h: a * CELL });
    } else for (let z = 7; z + 5 < D; z += S) for (let x = 7; x + 5 < W; x += S) {
      const a = r.range(3.2, S / 2 - 1.6), cx = x + r.int(0, 3), cz = z + r.int(0, 3), n = Math.ceil(a) + 2, dry = r() < 0.2;
      if (cx - n < 3 || cz - n < 3 || cx + n > W - 3 || cz + n > D - 3 || c.anyKeep(cx - n, cz - n, cx + n, cz + n)) continue;
      const deep = r() < 0.75 ? 0.3 : 0.45, ring = r.int(0, 3), empty = dry || lies === 2;
      for (let v = -n; v < n; v++) for (let u = -n; u < n; u++) {
        const e = Math.hypot(u + 0.5, v + 0.5), i = c.i(cx + u, cz + v);
        if (e < a) { c.F[i] = base - deep; c.fm[i] = AQUA; c.wm[i] = AQUA; if (!empty) c.wat[i] = base - 0.08; }
      }
      if (lies === 2 && a > 4) stand(c, hash(c.zd.seed, cx, cz, 3423) % 3 ? 'playboat' : 'playdress', cx - 2, cz - 1, ring);
      // the ring blown up round it: only to look at, you step over it
      c.props.push({ name: 'inflated', x: c.gx0 + cx - n, z: c.gz0 + cz - n, w: 2 * n, d: 2 * n, yaw: ring * Math.PI / 2, y: base, h: a * CELL });
      if (r() < 0.35) toy(c, SUNK, cx, base - deep, cz, r.int(0, 5));
    }
    if (lies === 1) coping(c, base, [.74, .77, .74], { dug: (i) => c.fm[i] === AQUA && c.F[i] < base - 0.1, w: 0.24, h: 0.035, pad: { ch: 0.016 } });   // (bullnosed, a tile high)
    for (let k = 0; k < 10; k++) stand(c, r.pick(['toadstool', 'rocker', 'shapes', 'playsand', 'playboat']), r.int(4, W - 6), r.int(4, D - 6), r.int(0, 3));
    hall(c, r, { step: r.pick([8, 10]) });
    lineWalls(c, r, ['pegs', 'cubbies', 'pegs', 'playshoes', 'playshoes', 'playchange'], 7 * c.zd.bw * c.zd.bh);
    strays(c, r, 1.5);
  },
};

// ------------------------------------------------------------------------------------------
// Building blocks the size of rooms: cubes, slabs on slabs, bridges you walk under. Something was being built.
// ------------------------------------------------------------------------------------------
PLAY.blocks = {
  H: (r, lv, big) => (big > 1 ? r.pick([7, 8, 9]) : r.pick([5.4, 6.4])),
  gen(c, r) {
    const { W, D, base, H } = c, used = new Uint8Array(W * D), hue = colours(r).slice(0, 4), big = c.zd.bw * c.zd.bh;
    const free = (x0, z0, x1, z1, g) => { if (x0 - g < 3 || z0 - g < 3 || x1 + g > W - 2 || z1 + g > D - 2 || c.anyKeep(x0 - g, z0 - g, x1 + g, z1 + g)) return false; for (let z = z0 - g; z < z1 + g; z++) for (let x = x0 - g; x < x1 + g; x++) if (used[x + z * W]) return false; return true; };
    const mark = (x0, z0, x1, z1) => { for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) used[x + z * W] = 1; };
    const block = (x0, z0, x1, z1, y0, y1, hu, seen = y1) => {   // solid from y0 to y1 over its cells (seen: and what is on top of it is another)
      for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
        const i = c.i(x, z);
        c.hush(x, z, base, y0 > 0);
        if (y0 <= 0) { c.single(x, z, base + y1, base + H); c.fm[i] = c.wm[i] = hu; c.cm[i] = c.pal.ceil; }
        else c.column(x, z, [[base, base + y0, { f: c.pal.floor, w: hu, c: hu }], [base + y1, base + H, { f: hu, w: hu, c: c.pal.ceil }]]);
      }
      foam(x0, z0, x1, z1, Math.max(0, y0), seen, hu);
    };
    // (cut from one piece, its edges rounded, a seam to every two metres where it is longer than the cloth is wide)
    const foam = (x0, z0, x1, z1, y0, y1, hu) => {
      const n = Math.max(1, Math.round((x1 - x0) / 5)), m = Math.max(1, Math.round((z1 - z0) / 5)), X = (k) => (c.gx0 + x0 + (x1 - x0) * k / n) * CELL, Z = (k) => (c.gz0 + z0 + (z1 - z0) * k / m) * CELL;
      for (let b = 0; b < m; b++) for (let a = 0; a < n; a++) pad(c, [X(a), base + (y0 || -0.07), Z(b)], [X(a + 1), base + y1, Z(b + 1)], tintOf(hu), { ch: 0.06, foot: y0 ? 0 : 1, hide: y0 ? 0 : 4 });
    };
    const way = r(), lies = hash(c.zd.seed, 0, 0, 3431) % 4;   // (1: walls, to chest and higher, going nowhere; 2: gates, one behind another)
    if (lies === 1) {
      for (let k = 0; k < 16 * big; k++) {
        const flat = r() < 0.5, len = r.int(8, 22), x = r.int(4, W - 6), z = r.int(4, D - 6), a = flat ? len : 3, b = flat ? 3 : len;
        if (!free(x, z, x + a, z + b, 3)) continue;
        mark(x, z, x + a, z + b); block(x, z, x + a, z + b, 0, r.pick([1.2, 1.6, 2, 2.4]), r.pick(hue));
      }
    } else if (lies === 2) {
      const flat = r() < 0.5, x = r.int(6, W >> 1), z = r.int(6, D >> 1), hu = r.pick(hue);
      for (let k = 0; k < 7 * big; k++) {
        const u = flat ? x + k * 6 : x, v = flat ? z : z + k * 6, a = flat ? 3 : 14, b = flat ? 14 : 3;
        if (u + a > W - 4 || v + b > D - 4) break;
        if (!free(u, v, u + a, v + b, 1)) continue;
        mark(u, v, u + a, v + b);
        for (const o of [0, 11]) block(flat ? u : u + o, flat ? v + o : v, flat ? u + 3 : u + o + 3, flat ? v + o + 3 : v + 3, 0, 3, hu, 2.2);
        block(u, v, u + a, v + b, 2.2, 3, hue[(k & 1) + 1]);
      }
    } else if (way < 0.2) {          // put away: every one the same size, the same way round and as far from the next; and one that is not
      const s = r.pick([4, 5, 6]), step = s + r.pick([3, 4]), all = [];
      for (let z = 4; z + s < D - 3; z += step) for (let x = 4; x + s < W - 3; x += step) if (free(x, z, x + s, z + s, 1)) all.push([x, z]);
      const odd = r.int(0, Math.max(0, all.length - 1));
      all.forEach(([x, z], k) => { mark(x, z, x + s, z + s); if (k !== odd) block(x, z, x + s, z + s, 0, q2(s * CELL), hue[0]); else if (r() < 0.6) block(x, z, x + s, z + s, 0, 0.6, hue[1]); });
    }
    for (let k = 0, n = 26 * big; k < n; k++) {
      const s = r.pick([4, 5, 6, 8]), x = r.int(4, W - 12), z = r.int(4, D - 12), t = r(), hu = r.pick(hue), h = q2(s * CELL);
      if (t < 0.4) {   // a cube, and sometimes another on it, not quite square
        if (!free(x, z, x + s, z + s, 2)) continue;
        mark(x, z, x + s, z + s);
        block(x, z, x + s, z + s, 0, h, hu);
        if (r() < 0.5 && 2 * h < H - 1.2) { const h2 = h * 2 - 0.4; for (let v = 1; v < s; v++) for (let u = 1; u < s; u++) { const i = c.i(x + u, z + v); c.F[i] = base + h2; c.fm[i] = hu; } foam(x + 1, z + 1, x + s, z + s, h, h2, r.pick(hue)); }
      } else if (t < 0.72) {   // two uprights and a slab across them
        const len = s + r.int(5, 9), up = q2(r.range(2.2, Math.min(3.4, H - 2.6))), v = r() < 0.5, a = v ? len : 4, b = v ? 4 : len;
        if (!free(x, z, x + a, z + b, 2)) continue;
        mark(x, z, x + a, z + b);
        block(x, z, x + a, z + b, up, up + 0.8, r.pick(hue));
        for (const o of [0, len - 3]) block(v ? x + o : x, v ? z : z + o, v ? x + o + 3 : x + a, v ? z + b : z + o + 3, 0, up + 0.8, hu, up);
      } else {   // a flight of slabs, going up to nothing
        const n2 = r.int(5, 9), v = r() < 0.5, a = v ? n2 * 2 : 5, b = v ? 5 : n2 * 2;
        if (!free(x, z, x + a, z + b, 2)) continue;
        mark(x, z, x + a, z + b);
        for (let e = 0; e < n2; e++) if ((e + 1) * 0.4 < H - 2) block(v ? x + e * 2 : x, v ? z : z + e * 2, v ? x + e * 2 + 2 : x + a, v ? z + b : z + e * 2 + 2, 0, (e + 1) * 0.4, hue[e % 4]);
      }
    }
    for (let k = 0; k < 10 * big; k++) stand(c, r.pick(['shapes', 'tower', 'toadstool', 'playrolls', 'playstack']), r.int(4, W - 6), r.int(4, D - 6), r.int(0, 3));
    hall(c, r, { step: r.pick([9, 11, 13]) });
    strays(c, r, 3);
    if (r() < 0.4) balloons(c, r, W / 2, D / 2, 6 * big, W / 2.4, 0.2);
  },
};

// ------------------------------------------------------------------------------------------
// The way out. Every lamp is dead. In the middle of the hall stairs of foam go up to a hole in a panel, and out of it
// comes a slide that is lit from inside: it winds down, through the floor, and on down for as far as you can see.
// ------------------------------------------------------------------------------------------
PLAY.chute = {
  H: () => 9,
  gen(c, r) {
    const { W, D, base, H } = c, { px, pz, dir } = c.world.exitSpot(c.zd.bx, c.zd.bz), a = CHUTE.half;
    c.fm.fill(MATS); c.wm.fill(BLUE);
    // (u, v): u from the stairs over the hole, v across, from its middle
    const at = (u, v) => { for (let k = 0; k < dir; k++) [u, v] = [-v - 1, u]; return [px + u, pz + v]; };
    for (let v = -a; v < a; v++) for (let u = -a; u < a; u++) { const [x, z] = at(u, v), i = c.i(x, z); c.F[i] = base - 90; c.fm[i] = c.wm[i] = LAYER.DARK; }
    for (let v = -a - 2; v < a + 2; v++) for (let u = -a - 2; u < a + 2; u++) if (u < -a || v < -a || u >= a || v >= a) { const [x, z] = at(u, v); c.fm[c.i(x, z)] = FELT; }
    const top = 12, h = top * 0.4, posts = [TINT.yellow, TINT.red, TINT.yellow];
    for (let v = -a - 5; v < 8; v++) for (let u = -a - 5; u < -a; u++) {
      const [x, z] = at(u, v), i = c.i(x, z), k = Math.min(top, v + a + 6);
      c.F[i] = base + k * 0.4; c.fm[i] = v >= 1 ? RED : [RED, YELLOW][k & 1]; c.hush(x, z, base);
      if (v >= 1 && u === -a - 1) {   // the panel, and the hole in it
        const hole = v === 3 || v === 4;
        c.column(x, z, hole ? [[base + h, base + h + DOORWAY, { f: RED, w: RED, c: RED }], [base + h + 2, base + H, { f: YELLOW, w: BLUE, c: c.pal.ceil }]] : [[base + h + 2, base + H, { f: YELLOW, w: BLUE, c: c.pal.ceil }]]);
      } else if (v === 7 || (v >= 1 && u === -a - 5)) { c.F[i] = base + h + RAIL; c.seem(x, z, [[base + h, base + H, { f: RED, w: BLUE, c: c.pal.ceil }]]); }
    }
    // what is seen of it: a tower like any in the frames, and a flight of blocks of foam up to it
    const M = (u, v) => { const [x0, z0] = at(0, 0), [x1, z1] = at(1, 0), [x2, z2] = at(0, 1); return [(c.gx0 + x0 + 0.5 + (x1 - x0) * (u - 0.5) + (x2 - x0) * (v - 0.5)) * CELL, (c.gz0 + z0 + 0.5 + (z1 - z0) * (u - 0.5) + (z2 - z0) * (v - 0.5)) * CELL]; };
    const slab = (u0, v0, u1, v1, y0, y1, tint, o) => { const p = M(u0, v0), q = M(u1, v1); pad(c, [Math.min(p[0], q[0]), y0, Math.min(p[1], q[1])], [Math.max(p[0], q[0]), y1, Math.max(p[1], q[1])], tint, o); };
    const U = [-a - 4.5, -a - 0.5], V = [1.1, 4, 7.5], y1 = base + h, w = 0.1;
    for (let k = 1; k <= top; k++) slab(-a - 5, k - a - 6 + 0.01, -a, k - a - 5 - 0.01, base, base + k * 0.4, k & 1 ? TINT.yellow : TINT.red, { ch: 0.05, hide: 4 });
    slab(-a - 5, 1, -a, 8, y1 - 0.16, y1, TINT.red, { quilt: 1.25, ch: 0.04 });
    for (const v of V) for (const u of U) { const [x, z] = M(u, v), y2 = u === U[0] ? y1 + RAIL + 0.05 : y1 + 2.05; tube(c, [x, base, z], [x, y1 - 0.17, z], 0.08, TINT.yellow, { ends: 1 }); tube(c, [x, y1 + 0.005, z], [x, y2, z], 0.08, TINT.yellow, { ends: 1 }); }
    for (const u of U) for (let e = 0; e < 2; e++) {
      const [x0, z0] = M(u, V[e]), [x1, z1] = M(u, V[e + 1]);
      for (const y of [1.6, 3.2, 4.55]) tube(c, [x0, base + y, z0], [x1, base + y, z1], 0.06, TINT.blue);
      for (const [p, q] of [[0.03, 1.5], [1.7, 3.1], [3.3, 4.45]]) slab(u - w, V[e] + 0.2, u + w, V[e + 1] - 0.2, base + p, base + q, (e ^ (p > 1 && p < 3)) & 1 ? TINT.blue : TINT.green, { quilt: 1.4 });
    }
    { const [x0, z0] = M(U[0], V[2]), [x1, z1] = M(U[1], V[2]); for (const y of [1.6, 3.2, 4.55]) tube(c, [x0, base + y, z0], [x1, base + y, z1], 0.06, TINT.blue); for (const [p, q] of [[0.03, 1.5], [1.7, 3.1], [3.3, 4.45]]) slab(U[0] + 0.2, V[2] - w, U[1] - 0.2, V[2] + w, base + p, base + q, TINT.green, { quilt: 1 }); fence(c, [x0, z0], [x1, z1], y1, posts, { from: 1, to: 1 }); }
    fence(c, M(U[0], V[0]), M(U[0], V[2]), y1, posts, { from: 1, to: 1 });
    { const p = M(U[1] - 0.08, V[0] + 0.15), q = M(U[1] + 0.08, V[2] - 0.15), m = M(U[1], 4), ax = Math.abs(p[0] - q[0]) < Math.abs(p[1] - q[1]) ? 0 : 2; c.built.push({ k: 'port', p: [Math.min(p[0], q[0]), y1 + 0.01, Math.min(p[1], q[1])], q: [Math.max(p[0], q[0]), y1 + 1.95, Math.max(p[1], q[1])], ax, at: [ax ? m[0] : m[1], y1 + 0.1 + COIL.r], r: COIL.r + 0.05, tint: TINT.blue, skin: VINYL }); tube(c, [...[M(U[1], V[0])].map(([x, z]) => [x, y1 + 2.02, z])[0]], [...[M(U[1], V[2])].map(([x, z]) => [x, y1 + 2.02, z])[0]], 0.075, TINT.red, { ends: 1 }); }
    // straight in, then round and round. (Cells to metres: the middle of the hole, and 2 m out from it)
    const [x0, z0] = at(-a, 4), [x1, z1] = at(-a + 1, 4), dx = x1 - x0, dz = z1 - z0, across = at(-a, 5), sx = across[0] - x0, sz = across[1] - z0;
    const mx = (c.gx0 + px) * CELL, mz = (c.gz0 + pz) * CELL, ex = mx - dx * a * CELL + sx * 2, ez = mz - dz * a * CELL + sz * 2;
    slide(c, r, ex - dx * 0.5, base + h + 0.1, ez - dz * 0.5, dx, dz, base - 42, () => true, { spiral: (dx * sz - dz * sx > 0 ? 1 : -1) * COIL.radius, lead: a * CELL + 0.8, steep: COIL.steep, tries: 1, r: COIL.r, colour: COIL.colour, glow: COIL.glow, rims: [0.13, 0.31] });
    // (it has no end: arrival.js. Far enough down there is no other light on it than its own)
    const way = c.slides.at(-1); Object.assign(way, { coil: [20, way.pts.length / 3 - 10], endless: true, own: [base - 2, base - 7] });
    for (const y of [0.6, 2.2, 4]) c.light(px - 1, pz - 1, 2, 2, { ghost: true, y: base + y, E: 1, col: 6 });
    for (let z = 6; z < D - 3; z += 9) for (let x = 6; x < W - 3; x += 9) c.panel(x, z, { dead: true, well: 0, size: [2, 2] });
    strays(c, r, 3);
  },
};

for (const a of Object.values(PLAY)) a.gen = noted(a.gen);
