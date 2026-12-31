// The holds bolted to a climbing wall. Where each one is, what it is and which way up it was
// screwed on is a pure function of (world seed, wall, place on it), so the mesher that draws them
// (details.js) and the hands and feet that use them (climb.js) agree without telling each other.
// Pure JS: it runs in the worker, on the main thread and in Node.
//
// A wall is the plane between two rows of cells: `side` (0 W, 1 E, 2 N, 3 S: which side of the
// open cells it is on) and `plane` (its x, or its z, in cells). Along it, tiles of one cell (0.5 m)
// wide and as high carry up to three holds each. A route is a run of one colour that wanders up
// the wall, mostly of one kind of hold. Some stretches of wall have been set and some have not (`thick`): there are
// clusters, routes that thin out half way, and bare panel with nothing on it but the odd chip for a foot; but
// never two tiles by two without a hold, so that there is always one within a reach.
import { CELL, floorOf, ceilOf } from './genlib.js';
import { hash, frand, vnoise } from './rng.js';

export const JUG = 0, CRIMP = 1, SLOPER = 2, PINCH = 3, POCKET = 4, VOLUME = 5, CHIP = 6;
export const KINDS = 7;
// width, height and how far it stands out (m), and how good it is to hang on (1: a handle)
const SHAPE = [
  [.155, .1, .085, 1], [.15, .052, .042, .62], [.235, .185, .085, .45], [.088, .185, .082, .7],
  [.17, .135, .068, .8], [.5, .44, .17, .5], [.062, .046, .034, .3],
];
// sRGB: the resin colours of a gym that has been buying them for thirty years. Strong: a route has to be told by its colour from the floor
export const COLOURS = [0xe8321c, 0x1560d8, 0xf5c400, 0x14a048, 0xf26b0a, 0x8a2cb8, 0xf0ede2, 0x22252b, 0xee4a92, 0x0fb8c4, 0x8ed318, 0x8a5230];
// how much larger than its shape says a hold is bolted on
const LARGE = 1.48;

const ROUTE = 1.15;   // metres of wall to a route
// the route a point of the wall (metres along, height) belongs to: { colour, kind }
function route(seed, side, plane, u, v) {
  const w = hash(seed, plane, side, 5021);
  const wander = (vnoise(w, u * .35, v * .45) - .5) * 2.6;
  const n = Math.floor((u + wander) / ROUTE), h = hash(w, n, 1);
  return { colour: COLOURS[h % COLOURS.length], kind: [JUG, JUG, CRIMP, SLOPER, PINCH, POCKET][(h >>> 8) % 6], hard: ((h >>> 16) & 255) / 255 };
}

// how much of what could be there is, from a noise 0..1: nothing over about a third of it, all of it in the middle of a cluster
const set = (v) => { const t = Math.max(0, Math.min(1, (v - .36) / .3)); return t * t * (3 - 2 * t); };

// The holds of one tile: i along the wall (cells), j up it (0.5 m each, from height 0).
// Each: { u, v (the middle of it, metres along the wall and height), w, h, d (size), kind, turn
// (radians, in the plane of the wall), colour, grip, id }
export function tileHolds(seed, side, plane, i, j) {
  const s = hash(hash(seed, plane, side, 5011), i, j), out = [];
  const q = (n) => frand(s, n, 77);
  const t = set(vnoise(hash(seed, plane, side, 5023), (i + .3 * j) / 4.3, j / 3.7));
  let n = q(0) < .06 * t ? 3 : q(0) < .4 * t ? 2 : q(0) < t ? 1 : 0;
  // (one tile of every four has to have one)
  const stray = !n && (hash(hash(seed, plane, side, 5029), i >> 1, j >> 1) & 3) === (i & 1) + 2 * (j & 1);
  if (stray) n = 1;
  const flip = q(1) < .5 ? 1 : -1;
  for (let k = 0; k < n; k++) {
    // two of them share the tile across a diagonal; the odd one goes where it fits
    const cx = k === 2 ? .5 : .5 + flip * (k ? .23 : -.23), cy = k === 2 ? .5 : .5 + (k ? .24 : -.24);
    const u = (i + cx + (q(2 + k) - .5) * .32) * CELL, v = (j + cy + (q(5 + k) - .5) * .34) * CELL;
    const r = route(seed, side, plane, u, v), odd = q(8 + k) * (stray ? .5 : 1) + (stray ? .5 : 0);
    let kind = odd < .62 ? r.kind : odd < .78 ? CHIP : Math.floor(q(11 + k) * 5);
    if (k === 2) kind = CHIP;
    if (!k && !stray && n < 3 && q(14) < .045) kind = VOLUME;
    const [w, h, d, grip] = SHAPE[kind], size = kind === VOLUME ? .72 + .5 * q(17) : (.8 + .5 * q(17 + k) - .16 * r.hard) * (kind === CHIP ? 1.12 : 1.36);
    // most are set to be pulled down on; pinches and slopers are turned any way that looks good
    const spread = kind === PINCH ? 1.1 : kind === SLOPER || kind === VOLUME || kind === CHIP ? Math.PI : .45;
    out.push({
      u, v, w: w * size, h: h * size * (.88 + .24 * q(20 + k)), d: d * size, kind, turn: (q(23 + k) - .5) * 2 * spread,
      colour: kind === VOLUME && q(26) < .6 ? 0xb99b6b : r.colour, grip: grip * (1 - .25 * r.hard), id: (s ^ k) >>> 0,
    });
    if (kind === VOLUME) break;
  }
  return out;
}

// every hold of column i of the wall whose middle is between heights lo and hi
export function columnHolds(seed, side, plane, i, lo, hi) {
  const out = [];
  for (let j = Math.floor(lo / CELL); j <= Math.floor(hi / CELL); j++)
    for (const h of tileHolds(seed, side, plane, i, j)) if (h.v >= lo && h.v <= hi) out.push(h);
  return out;
}

// The part of a wall that has holds on it: the side of space k of cell i (of c) towards cell j (of o).
// It starts above the ankles and stops just short of where the wall does: the first floor next door above
// ours, or our own ceiling.
export function wallSpan(c, i, k, o, j) {
  const floor = floorOf(c, i, k);
  let top = ceilOf(c, i, k);
  for (let q = 0, n = 1 + (o.decks ? o.decks.length : 0); q < n; q++) {
    const f = floorOf(o, j, q);
    if (f < 5000 && f > floor + .1) { top = Math.min(top, f); break; }
  }
  return { floor, lo: floor + .22, hi: top - .07 };
}

// ------------------------------------------------------------------------------------------
// A steel ladder up a tiled wall (the baths). Its two cells, the first of them an even one, have their `hold` bits set, and
// it stands on the line between them: the rungs are the holds, half of each to a cell, a left one and a right
// one. They are counted down from the edge at the top (`hi`, as wallSpan has it), to `lo`: a little over the
// floor, or as far under the water as a swimmer's feet.
// ------------------------------------------------------------------------------------------
export const RUNG = .3, LADDER = { half: .25, off: .15, under: 1.75 };   // from rung to rung; half its width, how far off the wall it stands, how far it goes under water (m)
export const ladderLow = (floor, water) => Math.max(floor + .08, water - LADDER.under);
export const rungs = (lo, hi) => { const out = []; for (let v = hi + .07 - .2; v > lo + .06; v -= RUNG) out.push(v); return out; };
export function ladderHolds(plane, i, lo, hi) {
  const u = ((i | 1) + (i & 1 ? .3 : -.3)) * CELL;
  return rungs(lo, hi).map((v, k) => ({ u, v, w: .2, h: .034, d: LADDER.off / .6, kind: CRIMP, turn: 0, colour: 0xb5b7b3, grip: 1, id: hash(plane, i, k, 5061) }));
}

// ------------------------------------------------------------------------------------------
// The holds of a face of the gym (rock.js): a flat polygon at any angle, { n, v, id, set, soft }. They were set by somebody: a wall is divided
// into lines a metre and a half to two and a half wide, and up each of them goes a route of one colour, mostly of one kind of hold, a hand's reach
// from one to the next and by turns to the left and to the right of its line, from where one can step onto it to the top; now and then
// a chip for a foot. It carries on over the edges from one facet to the next. One line in four has never been set, or has been stripped, and so have whole parts of the gym (`part`): there
// is nothing there but the odd chip or crimp, one to every square of a metre and a half, so that there is something within a reach of anywhere.
// What you could nearly stand on (up to 52 degrees) has none: from above it looks like floor,
// and it goes on palms and shoes (climb.js `press`). Nor has the steel under the ceilings, nor the edge of a deck (faces with no `set`).
//
// set: { seed: of the wall, ax: the direction along it, y0: the floor it stands on, way: what it is }. soft: the planes ([axis, where]) at which it was only cut
// up, and goes on in the next cube.
// Each: { x, y, z (on the face), n, tu, tv (unit tangents: along, and up the face), kind, colour,
// w, h, d (size), roll (radians, in the plane), grip, id }
// ------------------------------------------------------------------------------------------
const EDGE = .075, UP = .42, SPARE = 1.45;
export function tangents(n) {
  // up the face; on a level one (a roof, a floor) any fixed way will do
  let x = -n[1] * n[0], y = 1 - n[1] * n[1], z = -n[1] * n[2], l = Math.hypot(x, y, z);
  if (l < .12) { x = 1 - n[0] * n[0]; y = -n[0] * n[1]; z = -n[0] * n[2]; l = Math.hypot(x, y, z); }
  const tv = [x / l, y / l, z / l];
  return { tv, tu: [tv[1] * n[2] - tv[2] * n[1], tv[2] * n[0] - tv[0] * n[2], tv[0] * n[1] - tv[1] * n[0]] };
}
export function faceHolds(seed, face) {
  const { n, v, set } = face, { tu, tv } = tangents(n), m = v.length / 3, P = [], E = [], out = [];
  if (!set || n[1] > .62) return out;
  const off = v[0] * n[0] + v[1] * n[1] + v[2] * n[2], soft = face.soft || [];
  let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
  for (let i = 0; i < m; i++) {
    const x = v[3 * i], y = v[3 * i + 1], z = v[3 * i + 2], a = x * tu[0] + y * tu[1] + z * tu[2], b = x * tv[0] + y * tv[1] + z * tv[2];
    P.push([a, b]);
    u0 = Math.min(u0, a); u1 = Math.max(u1, a); v0 = Math.min(v0, b); v1 = Math.max(v1, b);
  }
  // clear of the edges (P is counter-clockwise, seen from in front; E: from where, which way and how far each goes, and whether it is one)
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m, [ax, ay] = P[i], [bx, by] = P[j], ex = bx - ax, ey = by - ay, l = Math.hypot(ex, ey);
    if (l > 1e-6) E.push(ax, ay, ex, ey, l, soft.some(([d, at]) => Math.abs(v[3 * i + d] - at) < 1e-4 && Math.abs(v[3 * j + d] - at) < 1e-4) ? 1 : 0);
  }
  // (how far (a, b) is from the nearest edge; negative: outside)
  const inside = (a, b) => {
    let d = 9;
    for (let i = 0; i < E.length; i += 6) { const e = ((b - E[i + 1]) * E[i + 2] - (a - E[i]) * E[i + 3]) / E[i + 4]; if (E[i + 5] ? e < 0 : e < d) d = E[i + 5] ? -1 : e; }
    return d;
  };
  const bolt = (a, b, h, kind, colour, hard) => {
    const room = inside(a, b);
    if (room < EDGE) return false;
    const q = (c) => frand(h, c, 79), [w, hh, d, grip] = SHAPE[kind];
    const size = Math.min(kind === VOLUME ? .9 + .8 * q(6) : (.95 + .65 * q(6) - .2 * hard) * (kind === CHIP ? 1.15 : LARGE), 2 * room / Math.hypot(w, hh)), spread = kind === PINCH ? 1.1 : kind === SLOPER || kind === VOLUME || kind === CHIP ? Math.PI : .5;
    out.push({
      x: a * tu[0] + b * tv[0] + off * n[0], y: a * tu[1] + b * tv[1] + off * n[1], z: a * tu[2] + b * tv[2] + off * n[2], n, tu, tv, kind, colour: kind === VOLUME && q(7) < .6 ? 0xb99b6b : colour,
      w: w * size, h: hh * size * (.88 + .24 * q(8)), d: d * size, roll: (q(9) - .5) * 2 * spread, grip: grip * (1 - .25 * hard), id: h >>> 0,
    });
    return true;
  };
  // how far along its wall a point (a, b) of the face is: U = cu a + cv b + c0
  const wall = set.seed ?? hash(seed, Math.round(n[0]), Math.round(n[2]), 5057), side = set.ax || [Math.abs(n[2]), 0, Math.abs(n[0])];
  let cu = tu[0] * side[0] + tu[1] * side[1] + tu[2] * side[2], cv = tv[0] * side[0] + tv[1] * side[1] + tv[2] * side[2], c0 = off * (n[0] * side[0] + n[1] * side[1] + n[2] * side[2]);
  if (Math.abs(cu) < .35) { cu = 1; cv = 0; c0 = 0; }
  const wide = 1.3 + .8 * frand(wall, 1, 5058), cx = (v[0] + v[3] + v[6]) / 3, cy = (v[1] + v[4] + v[7]) / 3, cz = (v[2] + v[5] + v[8]) / 3;
  const part = vnoise(seed + 5056, (cx - cy * .5) / 17, (cz + cy * .8) / 17), bare = part < .27 ? 1 : set.way === 'shell' ? .5 : set.way === 'roof' ? .36 : .14, taken = [];
  const at = (a, b) => cu * a + cv * b + c0, ends = [at(u0, v0), at(u1, v0), at(u0, v1), at(u1, v1)];
  for (let r = Math.floor(Math.min(...ends) / wide - .5); r <= Math.floor(Math.max(...ends) / wide + .5); r++) {
    const g = hash(wall, r, 5055), hard = ((g >>> 16) & 255) / 255;
    if (((g >>> 24) & 255) / 255 < bare) continue;
    const colour = COLOURS[g % COLOURS.length], like = [JUG, JUG, CRIMP, SLOPER, PINCH, POCKET][(g >>> 8) % 6], often = .97 - .3 * hard;
    for (let k = Math.floor(v0 / UP); k * UP < v1; k++) {
      const h = hash(g, k, 5059), q = (c) => frand(h, c, 77);
      const b = (k + .5 + .5 * (q(0) - .5)) * UP, line = (r + .5 + .55 * (vnoise(g, b * .3, r * 1.7) - .5)) * wide + (k & 1 ? 1 : -1) * (.12 + .22 * q(1)), a = (line - cv * b - c0) / cu;
      if (a < u0 || a > u1 || q(2) > often) continue;
      const odd = q(3), kind = odd < .72 ? like : odd < .84 ? CHIP : odd < .865 ? VOLUME : Math.floor(q(4) * 5);
      if (bolt(a, b, h, kind, colour, hard)) taken.push(a, b);
      // (a foot, off to the other side)
      if (q(5) < .22) bolt(a - (k & 1 ? 1 : -1) * (.3 + .25 * q(6)), b - .2, h ^ 0x5bd1e995, CHIP, colour, hard);
    }
  }
  // what is left where nobody set anything, or it was taken away
  for (let j = Math.floor(v0 / SPARE); j * SPARE < v1; j++) for (let i = Math.floor(u0 / SPARE); i * SPARE < u1; i++) {
    const h = hash(wall, i, j, 5051), q = (c) => frand(h, c, 78), a = (i + .15 + .7 * q(0)) * SPARE, b = (j + .15 + .7 * q(1)) * SPARE;
    let near = false;
    for (let t = 0; t < taken.length && !near; t += 2) near = (taken[t] - a) ** 2 + (taken[t + 1] - b) ** 2 < .5;
    if (near || a < u0 || a > u1 || b < v0 || b > v1) continue;
    bolt(a, b, h, q(2) < .7 ? CHIP : CRIMP, COLOURS[h % COLOURS.length], .5);
  }
  return out;
}

// ------------------------------------------------------------------------------------------
// Their shapes: one closed-front surface each, RINGS rings of SEGS points round a point in the
// middle of the front, the last ring on the wall. Unit box, +z out of the wall, +y up.
// ------------------------------------------------------------------------------------------
export const SEGS = 16, RINGS = 6, POINTS = 1 + RINGS * SEGS;

function shapePoint(kind, ring, seg) {
  const t = ring / RINGS, a = seg / SEGS * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a);
  const lump = (n, amt) => 1 + amt * (vnoise(4400 + kind, (c + 1) * n, (s + 1) * n) - .5);
  let x, y, z;
  switch (kind) {
    case JUG: {
      // a deep bun with its top edge pulled forward and up into a lip, and a trough behind it
      const r = Math.sin(t * Math.PI / 2) ** .8;
      z = Math.cos(t * Math.PI / 2) ** .62;
      x = .5 * r * c * lump(1.7, .22);
      y = .5 * r * s * lump(1.9, .2);
      const top = Math.max(0, s) ** 1.3 * r;
      y += .24 * z * top - .16 * (1 - z) * top;        // incut: the edge overhangs its own back
      z += .1 * top * Math.sin(Math.PI * t);
      break;
    }
    case CRIMP: {
      // a flat-topped rail that runs out into the wall below
      const r = Math.sin(t * Math.PI / 2) ** .55;
      z = Math.cos(t * Math.PI / 2) ** .5;
      x = .5 * r * Math.sign(c) * Math.abs(c) ** .62 * lump(2.3, .14);
      y = .5 * r * Math.sign(s) * Math.abs(s) ** .5;
      if (s > 0) y = .36 * r * Math.abs(s) ** .28 + .1 * z;
      else z *= 1 - .45 * -s * r;
      break;
    }
    case SLOPER: {
      const r = Math.sin(t * Math.PI / 2);
      z = Math.cos(t * Math.PI / 2) ** 1.05 * lump(1.2, .3);
      x = .5 * r * c * lump(1.1, .3); y = .5 * r * s * lump(1.3, .3) + .05 * z;
      break;
    }
    case PINCH: {
      // waisted, for a thumb on one side and four fingers on the other
      const r = Math.sin(t * Math.PI / 2) ** .7;
      z = Math.cos(t * Math.PI / 2) ** .55;
      y = .5 * r * s * lump(1.4, .14);
      x = .5 * r * c * (.66 + .5 * Math.abs(y * 2) ** 1.6) * lump(2.1, .12);
      z *= .84 + .3 * Math.abs(y);
      break;
    }
    case POCKET: {
      // a ring round a hole for two fingers
      const r = Math.sin(t * Math.PI / 2) ** .85;
      x = .5 * r * c * lump(1.3, .2); y = .5 * r * s * lump(1.5, .2);
      z = Math.cos(t * Math.PI / 2) ** .7;
      if (ring === 0) z = .1; else if (ring === 1) z = .22; else if (ring === 2) z = 1;
      if (ring === 1) { x *= .8; y *= .72; }
      if (ring === 2) { x *= .92; y *= .9; }
      break;
    }
    case VOLUME: {
      // a plywood pyramid with its point off centre, and flat sides
      const corners = 5, k = Math.floor(seg / SEGS * corners), f = seg / SEGS * corners - k;
      const at = (n) => { const b = (n % corners) / corners * 2 * Math.PI + .4 + .5 * frand(4477, n % corners, 1); return [.5 * Math.cos(b), .5 * Math.sin(b)]; };
      const p = at(k), q = at(k + 1), ox = .1, oy = .07, u = t ** 1.0;
      x = ox + (p[0] + (q[0] - p[0]) * f - ox) * u; y = oy + (p[1] + (q[1] - p[1]) * f - oy) * u;
      z = 1 - u;
      break;
    }
    default: {
      const r = Math.sin(t * Math.PI / 2) ** .6;
      z = Math.cos(t * Math.PI / 2) ** .6;
      x = .5 * r * c * lump(2, .25); y = .5 * r * s * lump(2.2, .25) + .1 * z;
    }
  }
  if (ring === RINGS) z = -.06;   // (a little into the wall: no crack of light behind it)
  return [x, y, z];
}

// positions and normals of all of them: [kind][point] -> x, y, z
export function sculpt() {
  const pos = [], norm = [], id = (r, s) => (r ? 1 + (r - 1) * SEGS + ((s % SEGS) + SEGS) % SEGS : 0);
  for (let kind = 0; kind < KINDS; kind++) {
    const P = [shapePoint(kind, 0, 0)];
    for (let r = 1; r <= RINGS; r++) for (let s = 0; s < SEGS; s++) P.push(shapePoint(kind, r, s));
    const N = P.map(() => [0, 0, 0]);
    for (const [a, b, c] of triangles(1)) {
      const u = P[b].map((v, k) => v - P[a][k]), w = P[c].map((v, k) => v - P[a][k]);
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      for (const k of [a, b, c]) for (let j = 0; j < 3; j++) N[k][j] += n[j];
    }
    pos.push(P);
    norm.push(N.map((n) => { const l = Math.hypot(...n) || 1; return n.map((v) => v / l); }));
  }
  return { pos, norm, id };
}

// the surface as triangles, every `skip`-th ring and point (1: all of them; 2: from far away). flat: nothing between its point and the wall
export function triangles(skip = 1, flat = false) {
  const out = [], id = (r, s) => (r ? 1 + (r - 1) * SEGS + s % SEGS : 0);
  const rings = [0];
  for (let r = skip; r < RINGS && !flat; r += skip) rings.push(r);
  rings.push(RINGS);
  for (let k = 1; k < rings.length; k++) for (let s = 0; s < SEGS; s += skip) {
    const a = rings[k - 1], b = rings[k];
    if (!a) out.push([0, id(b, s), id(b, s + skip)]);
    else out.push([id(a, s), id(b, s), id(b, s + skip)], [id(a, s), id(b, s + skip), id(a, s + skip)]);
  }
  return out;
}
