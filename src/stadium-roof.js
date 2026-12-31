// The roof over a stadium, and what its walls are made of above the height of a door. A ceiling of cells is flat; this is a roof that somebody
// had to work out, as nothing holds it up in the middle: it spans 72 or 96 metres from wall to wall. `planRoof` draws it (a few numbers, by hash):
//
//   vault   a shallow barrel of boards on laminated timber arches, a steel tie across the foot of each, some of its boards skylights gone dark
//   truss   a low pitch on steel lattice girders, two storeys apart
//   saw     teeth of ribbed steel, each with a row of windows in its upright side, painted over
//   tent    a white membrane, folded over steel hoops and drawn down between them
//   frame   a flat deck on a space frame: a lattice in three directions, the whole hall across
//
// `roofAt` is how high it is anywhere, for everybody: the cells of the hall take their ceilings from it (worldgen.js), so the light, the haze, the creature and
// whatever else goes by cells agree with what is seen; and the mesher draws the roof itself (`roofSkin`: squares of three metres) and leaves
// those ceilings out. What it is made of and what hangs from it (girders, ducts, lamps) are parts like any other (`roofParts`, for details.js).
// Lamps hang from the structure, on its own grid (`lampsOf`; a light with `hung`, worldgen.js).
//
// The walls: over a band of blockwork ribbed cladding goes up to the roof, with uprights where the roof comes down on them, braced here and there, on
// some sides a row of windows painted over, or a gallery with a door to it and no stairs. All of that begins over the doors (`shy`), and none
// of it can be reached: it is only drawn.
// Pure (no three.js, no DOM).
import { hash, frand } from './rng.js';
import { B, CELL } from './genlib.js';

const G = 3, SIDE = B * CELL;                       // the squares it is drawn in (m)
const DECK = 17, BOARDS = 2, DARK = 9, WHITE = 5, DOOR = 8;    // finishes (textures.js)
const TIMBER = [.52, .29, .135], STEEL = [.4, .41, .42], PALE = [.62, .63, .62], GALV = [.36, .375, .39], RED = [.33, .08, .05], BLACK = [.03, .032, .035];
const KINDS = [['vault', 30], ['truss', 24], ['saw', 17], ['tent', 14], ['frame', 15]];
const mod = (a, n) => ((a % n) + n) % n;

// c: the zone (Ctx), when its height is known. Its rises over the floor of the zone: low where the roof meets the walls, top at its highest
export function planRoof(c, r, kinds = null) {
  const { W, D, zd, base } = c, seed = hash(zd.seed, 71), H = zd.H;
  // (the highest doorway there is: a climb may lead up to one)
  let door = 2.4;
  for (const p of c.ports) door = Math.max(door, p.nb.base - base + (p.h || 3.2), 3.2);
  const kind = r.weighted(kinds || KINDS);
  const top = H - 0.3, low = Math.min(top - 1.5, Math.max(door + 1.4, { vault: 0.5 * H, truss: 0.64 * H, saw: top - 3.6, tent: 0.55 * H, frame: top }[kind]));
  const band = Math.min(low - 1.6, Math.max(door + 0.7, 4.4));
  return {
    kind, seed, ax: r.int(0, 1), x0: c.gx0 * CELL, z0: c.gz0 * CELL, w: W * CELL, d: D * CELL, base, low: base + low, top: base + top, band: base + band,
    // (the inner faces of its walls: W E N S)
    walls: [c.gx0 * CELL + CELL, (c.gx0 + W) * CELL, c.gz0 * CELL + CELL, (c.gz0 + D) * CELL],
    doors: c.ports.map((p) => ({ side: p.side, a: (p.side < 2 ? c.gz0 : c.gx0) * CELL + p.a * CELL, b: (p.side < 2 ? c.gz0 : c.gx0) * CELL + (p.a + p.w) * CELL, y: p.nb.base + (p.h || 3.2), rock: !!p.rock })),
    paint: kind === 'tent' ? 0 : r.pick([0, 0, 9, 8, 6]), clad: r.pick([9, 9, 8, 2, 6, 1]), panes: hash(seed, 1) & 15, gallery: r() < 0.55 ? r.int(0, 3) : -1, duct: r() < 0.7, glass: r() < 0.65, wood: r() < 0.7, lamps: [],
  };
}
// across and along: how far (x, z) is over the span, and down the length of it
const span = (R) => (R.ax ? R.d : R.w), long = (R) => (R.ax ? R.w : R.d);
const at = (R, s, l) => (R.ax ? [R.x0 + l, R.z0 + s] : [R.x0 + s, R.z0 + l]);
const TOOTH = 12, FOLD = 12;
// how high it is where two lines of the squares cross (after: just past it along its length, where a tooth has come down again)
function height(R, s, l, after) {
  const t = 2 * s / span(R) - 1, up = R.top - R.low;
  if (R.kind === 'vault') return R.low + up * (1 - t * t);
  if (R.kind === 'truss') return R.low + up * (1 - Math.abs(t));
  if (R.kind === 'saw') { const q = mod(l, TOOTH); return R.low + up * (q === 0 && !after ? 1 : q / TOOTH); }
  if (R.kind === 'tent') { const q = mod(l, FOLD) / FOLD, ridge = R.low + (up - 0.4) * (1 - t * t), sag = [1, 0.28, 0, 0.28][Math.round(q * 4) & 3]; return ridge - (1 - sag) * (1.1 + 2.1 * (1 - t * t)) + 0.4; }
  return R.top;
}
export function roofAt(R, x, z) {
  const s = R.ax ? z - R.z0 : x - R.x0, l = R.ax ? x - R.x0 : z - R.z0, i = Math.floor(s / G), k = Math.floor(l / G), u = s / G - i, v = l / G - k;
  return (height(R, i * G, k * G, true) * (1 - u) + height(R, (i + 1) * G, k * G, true) * u) * (1 - v) + (height(R, i * G, (k + 1) * G, false) * (1 - u) + height(R, (i + 1) * G, (k + 1) * G, false) * u) * v;
}
// where its lamps hang: [x, z (cells of the zone), y] each, on its own lines
export function lampsOf(R) {
  const out = [], n = Math.round(span(R) / 9), m = Math.round(long(R) / 12);
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
    const s = (i + 0.5) * span(R) / n, l = (j + 0.5) * 12, [x, z] = at(R, Math.round(s), l), y = R.kind === 'truss' ? R.low - 1.05 : R.kind === 'frame' ? R.top - 3 : R.kind === 'saw' ? R.low - 0.6 : roofAt(R, x, z) - (R.kind === 'tent' ? 1.4 : 1.7);
    out.push([Math.round((x - R.x0) / CELL), Math.round((z - R.z0) / CELL), y]);
  }
  return out;
}
// is there a doorway of side s under (or in) what stands at height y between a and b metres along it?
const shy = (R, s, a, b, y) => R.doors.some((q) => q.side === s && a < q.b + 0.4 && b > q.a - 0.4 && y < q.y + 0.9);

// ------------------------------------------------------------------------------------------
// The surfaces, for the block (bi, bj): quad(corners, uv of each, layer, paint, normal). They come in the light of the cells under them
// ------------------------------------------------------------------------------------------
export function roofSkin(R, bi, bj, quad) {
  const X = bi * SIDE, Z = bj * SIDE, S0 = R.ax ? Z - R.z0 : X - R.x0, L0 = R.ax ? X - R.x0 : Z - R.z0, mid = span(R) / 2;
  const p = (s, l, y) => { const [x, z] = at(R, s, l); return [x, y, z]; };
  for (let s = S0; s < S0 + SIDE; s += G) for (let l = L0; l < L0 + SIDE; l += G) {
    const y = [height(R, s, l, true), height(R, s + G, l, true), height(R, s + G, l + G, false), height(R, s, l + G, false)];
    // skylights: a run of squares along either side of the ridge, gone dark; a few of them boarded up
    const sky = R.glass && (R.kind === 'vault' || R.kind === 'truss') && Math.abs(Math.abs(s + G / 2 - mid) - 4.5) < 1.6 && mod(l, 12) >= 3 && mod(l, 12) < 9;
    const layer = sky ? DARK : R.kind === 'vault' && R.wood ? BOARDS : R.kind === 'tent' ? WHITE : DECK, k = R.kind === 'tent' || layer === DARK ? 0 : R.paint;
    const slope = Math.hypot(1, (y[1] - y[0]) / G);
    quad([p(s, l, y[0]), p(s + G, l, y[1]), p(s + G, l + G, y[2]), p(s, l + G, y[3])], [[l, s * slope], [l, (s + G) * slope], [l + G, (s + G) * slope], [l + G, s * slope]], layer, k, [0, -1, 0]);
    // (the upright side of a tooth: panes that somebody has painted over, badly)
    if (R.kind === 'saw' && l > 0 && mod(l, TOOTH) === 0) {
      const a = R.low, b = R.top, old = frand(R.seed, s / G, l / G, 5);
      quad([p(s, l, a), p(s + G, l, a), p(s + G, l, b), p(s, l, b)], [[s, a], [s + G, a], [s + G, b], [s, b]], old < 0.2 ? DARK : WHITE, old < 0.2 ? 0 : old < 0.7 ? 7 : 1, R.ax ? [1, 0, 0] : [0, 0, 1]);
    }
  }
  // ---- the walls
  for (let s = 0; s < 4; s++) {
    const w = R.walls[s], [o, len] = s < 2 ? [R.z0, R.d] : [R.x0, R.w], here = s < 2 ? w - (s ? 0.01 : 0) >= X && w - (s ? 0.01 : 0) < X + SIDE : w - (s & 1 ? 0.01 : 0) >= Z && w - (s & 1 ? 0.01 : 0) < Z + SIDE;
    if (!here) continue;
    const from = s < 2 ? Z : X, sg = s & 1 ? -1 : 1, n = s < 2 ? [sg, 0, 0] : [0, 0, sg], q = (u, y, d) => (s < 2 ? [w + sg * d, y, u] : [u, y, w + sg * d]), roof = (u) => { const [x, , z] = q(u, 0, 0.1); return roofAt(R, x, z) + 0.25; };
    for (let u = from; u < from + SIDE; u += G) {
      const a = Math.max(u, o + CELL), b = Math.min(u + G, o + len), y0 = R.band, ya = roof(a + 0.01), yb = roof(b - 0.01);
      if (b - a < 0.1 || shy(R, s, a, b, y0) || Math.min(ya, yb) < y0 + 0.6) continue;
      quad([q(a, y0, 0.07), q(b, y0, 0.07), q(b, yb, 0.07), q(a, ya, 0.07)], [[a, y0], [b, y0], [b, yb], [a, ya]], DECK, R.clad, n);
      quad([q(a, y0, 0), q(b, y0, 0), q(b, y0, 0.07), q(a, y0, 0.07)], [[a, 0], [b, 0], [b, 0.07], [a, 0.07]], DECK, R.clad, [0, -1, 0]);
      if (glazed(R, s, u, Math.min(ya, yb))) {
        const g = y0 + 0.9, h = g + 1.9, old = frand(R.seed, u / G, s, 6);
        quad([q(a + 0.12, g, 0.1), q(b - 0.12, g, 0.1), q(b - 0.12, h, 0.1), q(a + 0.12, h, 0.1)], [[a, g], [b, g], [b, h], [a, h]], old < 0.25 ? DARK : WHITE, old < 0.25 ? 0 : old < 0.75 ? 7 : 1, n);
      }
      if (R.gallery === s && gallery(R, s, u) && mod(u, 24) === 12) { const y = R.band + 0.02, d = a + 1; quad([q(d, y, 0.12), q(d + 1, y, 0.12), q(d + 1, y + 2.1, 0.12), q(d, y + 2.1, 0.12)], [[0, 0], [1, 0], [1, 2.1], [0, 2.1]], DOOR, 0, n); }
    }
  }
}
const glazed = (R, s, u, roof) => (R.panes >> s) & 1 && R.gallery !== s && roof > R.band + 3.4 && mod(Math.round(u / G), 4) !== 0;
const gallery = (R, s, u) => { const [o, len] = s < 2 ? [R.z0, R.d] : [R.x0, R.w]; return u >= o + 6 && u + G <= o + len - 6 && ![-1, 0, 1].some((k) => shy(R, s, u + k * G, u + (k + 1) * G, R.band)); };

// ------------------------------------------------------------------------------------------
// The parts, for the block (bi, bj): bar(from, to, width, height, colour, finish) and pipe(from, to, thickness, colour); lamp(x, y, z, how it is, its light: 0 dead, 1, 2 failing)
// ------------------------------------------------------------------------------------------
export function roofParts(R, bi, bj, bar, pipe, lamp) {
  const X = bi * SIDE, Z = bj * SIDE, S0 = R.ax ? Z - R.z0 : X - R.x0, L0 = R.ax ? X - R.x0 : Z - R.z0, S = span(R), L = long(R);
  const p = (s, l, y) => { const [x, z] = at(R, s, l); return [x, y, z]; };
  const each = (step, from, f) => { for (let v = Math.ceil(from / step) * step; v < from + SIDE; v += step) f(v); };
  const steel = R.wood ? STEEL : PALE;
  if (R.kind === 'vault') {
    const wood = R.wood ? TIMBER : PALE;
    each(6, L0, (l) => each(G, S0, (s) => {
      const a = height(R, s, l, true), b = height(R, s + G, l, true);
      if (l > 0) bar(p(s, l, a - 0.62), p(s + G, l, b - 0.62), 0.24, 0.95, wood, 1);
      // (its tie, from foot to foot, and a rod up to the arch now and then)
      if (l > 0 && l % 12 === 0) { bar(p(s, l, R.low - 0.35), p(s + G, l, R.low - 0.35), 0.06, 0.06, steel, 2); if (s % 12 === 0 && s) bar(p(s, l, R.low - 0.35), p(s, l, a - 0.9), 0.035, 0.035, steel, 2); }
    }));
    each(6, L0, (l) => each(G, S0, (s) => { if (s) { const y = height(R, s, l, true) - 0.13; bar(p(s, l, y), p(s, l + 6, y), 0.12, 0.2, wood, 1); } }));
  } else if (R.kind === 'truss') {
    each(12, L0, (l) => { if (l > 0) each(G, S0, (s) => {
      const y0 = R.low - 0.75, a = height(R, s, l, true) - 0.3, b = height(R, s + G, l, true) - 0.3;
      bar(p(s, l, a), p(s + G, l, b), 0.24, 0.26, steel, 2); bar(p(s, l, y0), p(s + G, l, y0), 0.22, 0.22, steel, 2);
      bar(p(s, l, y0), p(s, l, a), 0.12, 0.12, steel, 2);
      if ((s < S / 2) === (s % 6 === 0)) bar(p(s, l, y0), p(s + G, l, b), 0.1, 0.1, steel, 2); else bar(p(s, l, a), p(s + G, l, y0), 0.1, 0.1, steel, 2);
    }); });
    each(6, L0, (l) => each(G, S0, (s) => { if (s) { const y = height(R, s, l, true) - 0.12; bar(p(s, l, y), p(s, l + 6, y), 0.12, 0.2, steel, 2); } }));
  } else if (R.kind === 'saw') {
    each(TOOTH, L0, (l) => { if (l > 0) each(G, S0, (s) => {
      const d = 0.16;
      bar(p(s, l + d, R.low), p(s + G, l + d, R.low), 0.24, 0.3, steel, 2); bar(p(s, l + d, R.top - 0.12), p(s + G, l + d, R.top - 0.12), 0.2, 0.24, steel, 2);
      for (const u of [0, 1.5]) bar(p(s + u, l + d, R.low), p(s + u, l + d, R.top), u ? 0.06 : 0.12, u ? 0.06 : 0.12, steel, 2);
      if (s % 6 === 0) { bar(p(s, l + 0.3, R.low), p(s + G, l + 0.3, R.top), 0.09, 0.09, steel, 2); bar(p(s + 6, l + 0.3, R.low), p(s + G, l + 0.3, R.top), 0.09, 0.09, steel, 2); }
    }); });
    each(G, S0, (s) => { if (s % 6 === 0 && s) each(G, L0, (l) => bar(p(s, l, height(R, s, l, true) - 0.16), p(s, l + G, height(R, s, l + G, false) - 0.16), 0.16, 0.3, steel, 2)); });
  } else if (R.kind === 'tent') {
    each(FOLD, L0, (l) => { if (l > 0) each(G, S0, (s) => { const a = height(R, s, l, true), b = height(R, s + G, l, true); bar(p(s, l, a - 0.16), p(s + G, l, b - 0.16), 0.2, 0.26, PALE, 2); if (s % 6 === 0) { const y = height(R, s, l + 3, true) - 0.04; bar(p(s, l, a - 0.2), p(s, l + 3, y), 0.05, 0.05, PALE, 2); bar(p(s, l, a - 0.2), p(s, l - 3, y), 0.05, 0.05, PALE, 2); } }); });
    each(6, L0, (l) => { if (l % FOLD === 6) each(G, S0, (s) => bar(p(s, l, height(R, s, l, true) - 0.05), p(s + G, l, height(R, s + G, l, true) - 0.05), 0.05, 0.05, STEEL, 2)); });
  } else {
    const M = 4, y1 = R.top - 0.3, y0 = R.top - 2.5, h = M / 2;
    for (let s = S0; s < S0 + SIDE; s += M) for (let l = L0; l < L0 + SIDE; l += M) {
      bar(p(s, l, y1), p(s + M, l, y1), 0.1, 0.1, steel, 2); bar(p(s, l, y1), p(s, l + M, y1), 0.09, 0.09, steel, 2);
      if (s + M + h < S) bar(p(s + h, l + h, y0), p(s + M + h, l + h, y0), 0.11, 0.11, steel, 2);
      if (l + M + h < L) bar(p(s + h, l + h, y0), p(s + h, l + M + h, y0), 0.1, 0.1, steel, 2);
      for (const [a, b] of [[0, 0], [M, 0], [0, M], [M, M]]) bar(p(s + h, l + h, y0), p(s + a, l + b, y1), 0.075, 0.075, steel, 2);
    }
  }
  // ---- ducts, down the length of it
  if (R.duct && R.kind !== 'saw' && R.kind !== 'tent') for (const s of [Math.round(S * 0.17), Math.round(S * 0.83)]) if (s >= S0 && s < S0 + SIDE) {
    const y = R.kind === 'frame' ? R.top - 3.2 : R.kind === 'truss' ? R.low - 1.5 : height(R, Math.round(s / G) * G, 0, true) - 1.9;
    each(6, L0, (l) => {
      const a = Math.max(l, 1.2), b = Math.min(l + 6, L - 1.2);
      pipe(p(s, a, y), p(s, b, y), 0.9, GALV); pipe(p(s, b - 0.04, y), p(s, b + 0.04, y), 1, GALV);
      bar(p(s, l + 3, y + 0.4), p(s, l + 3, y + 1.3), 0.03, 0.03, STEEL, 2);
      bar(p(s - 0.25, l + 1.6, y - 0.42), p(s - 0.25, l + 2.6, y - 0.42), 0.3, 0.06, BLACK, 0);
    });
  }
  // ---- the walls: uprights where the roof comes down, or against the wind; a rail along the foot of the cladding; braces; a gallery
  for (let s = 0; s < 4; s++) {
    const w = R.walls[s], [o, len] = s < 2 ? [R.z0, R.d] : [R.x0, R.w], e = s & 1 ? 0.01 : 0, sg = s & 1 ? -1 : 1;
    if (s < 2 ? w - e < X || w - e >= X + SIDE : w - e < Z || w - e >= Z + SIDE) continue;
    const from = s < 2 ? Z : X, q = (u, y, d) => (s < 2 ? [w + sg * d, y, u] : [u, y, w + sg * d]), side = (s < 2) === !R.ax, roof = (u) => { const [x, , z] = q(u, 0, 0.3); return roofAt(R, x, z); };
    const post = R.kind === 'vault' && R.wood && side ? TIMBER : steel, y0 = R.band;
    for (let u = from; u < from + SIDE; u += G) {
      const a = Math.max(u, o + CELL), b = Math.min(u + G, o + len), k = Math.round((u - o) / G), up = roof((a + b) / 2);
      if (!shy(R, s, a, b, y0) && up > y0 + 0.6) {
        bar(q(a, y0, 0.12), q(b, y0, 0.12), 0.24, 0.16, steel, 2);
        if (glazed(R, s, u, up - 0.4)) { const g = y0 + 0.9; for (const y of [g, g + 1.9]) bar(q(a, y, 0.14), q(b, y, 0.14), 0.09, 0.09, PALE, 2); for (const t of [0.08, 1.05, 1.95, 2.92]) bar(q(u + t, g, 0.14), q(u + t, g + 1.9, 0.14), 0.06, 0.08, PALE, 2); }
      }
      if (k % 2 === 0 && k && !shy(R, s, u - 0.3, u + 0.3, 2.9 + R.base)) {
        // (on a bracket well over anybody's head)
        const foot = R.base + 3.1, d = side ? 0.5 : 0.3;
        bar(q(u, foot, d / 2), q(u, roof(u + 0.01) + 0.1, d / 2), side ? 0.3 : 0.2, d, post, post === TIMBER ? 1 : 2);
        bar(q(u, foot - 0.45, 0.06), q(u, foot, d - 0.08), side ? 0.24 : 0.16, 0.14, post, post === TIMBER ? 1 : 2);
      }
      if (k % 8 === 2 && k + 2 < len / G && !shy(R, s, u, u + 6, y0) && R.gallery !== s) { const t = Math.min(roof(u), roof(u + 6)) - 0.5; if (t > y0 + 2) { bar(q(u, y0 + 0.2, 0.34), q(u + 6, t, 0.34), 0.05, 0.09, RED, 2); bar(q(u + 6, y0 + 0.2, 0.4), q(u, t, 0.4), 0.05, 0.09, RED, 2); } }
      if (R.gallery === s && gallery(R, s, u)) {
        const y = y0, d = 1.35;
        bar(q(u, y - 0.08, d / 2 + 0.1), q(u + G, y - 0.08, d / 2 + 0.1), d, 0.12, STEEL, 2);
        bar(q(u, y - 0.95, 0.1), q(u, y - 0.12, d), 0.08, 0.1, STEEL, 2);
        for (const h of [0.5, 1.02]) bar(q(u, y + h, d), q(u + G, y + h, d), 0.045, 0.045, PALE, 2);
        for (const t of [0, 1.5]) bar(q(u + t, y, d), q(u + t, y + 1.02, d), 0.045, 0.045, PALE, 2);
        for (const t of [-1, 1]) if (!gallery(R, s, u + t * G)) { const v = t < 0 ? u : u + G; for (const h of [0.5, 1.02]) bar(q(v, y + h, 0.1), q(v, y + h, d), 0.045, 0.045, PALE, 2); }
      }
    }
  }
  for (const [x, z, y, on, col] of R.lamps) if (x >= X && x < X + SIDE && z >= Z && z < Z + SIDE) lamp(x, y, z, on, col);
}
