// The mall's big rooms: what every mall has besides hallways and shops, each once in a long while, behind
// the shops. Every one is a plan for `shops` (arch-mall.js): it takes its own piece of the zone, has the rest
// split into shops (which are what meets the zone's portals), and builds the room once the doors are cut.
//
//   atrium     a square shaft up through three galleries of shut shops to a dead rooflight, one lamp
//              up there still on over a fountain that has been dry for years. Escalators, stopped, go up as
//              far as they go: not always to the gallery that has its lights on.
//   cinema     a foyer of ropes and empty poster frames, and behind it an auditorium raked down five
//              metres or so to a screen that is on and shows nothing. It is the only light in there.
//   foodhall   tables bolted to the floor by the hundred, and all along the side one counter after another with
//              its menu lit and nothing on it. The menus light the hall.
//   docks      the back of the mall: a service corridor from one side of the zone to the other, and beside it a
//              loading bay, lorry trailers backed up to it, in a hall with no way in for a lorry. Behind the
//              one shutter that is up there is a wall.
//
// A room is planned in a frame (u along it, v across), turned any way round by `frame`. Whatever stands on a floor
// keeps to furnish's rules: two cells clear of anything else, three of any wall.
import { piece } from './setpieces.js';
import { B, SOLID, LAYER } from './genlib.js';

const PANEL = 2, VINYL = 3, TILE = 4, CARPET = 6, CONCRETE = 7, METAL = 13, SHUTTER = 16, TEAL = 17, CORAL = 18, CHECKER = 19;
const QUARRY = 20, DRAPES = 21, BLOCK = 22, MOSAIC = 23, PLASTER = LAYER.PLASTER, DARK = LAYER.DARK, TREAD = LAYER.SPECIAL;
const WARM = 0, COOL = 1, WHITE = 3, GREEN = 4, AMBER = 6;

// u runs along x (ax 0) or z (ax 1), from either end; v across it, likewise. Cells 1 .. size - 1 of the zone
// both ways (0 is its W / N wall).
function frame(c, ax, fu, fv) {
  const L = ax ? c.D : c.W, M = ax ? c.W : c.D;
  const xz = (u, v) => { const a = fu ? L - u : u, b = fv ? M - v : v; return ax ? [b, a] : [a, b]; };
  const rect = (u0, v0, u1, v1) => {   // [u0, u1) x [v0, v1), in the zone's cells
    const [xa, za] = xz(u0, v0), [xb, zb] = xz(u1 - 1, v1 - 1);
    return { x0: Math.min(xa, xb), z0: Math.min(za, zb), x1: Math.max(xa, xb) + 1, z1: Math.max(za, zb) + 1 };
  };
  const I = (u, v) => c.i(...xz(u, v));
  const du = ax ? [0, fu ? -1 : 1] : [fu ? -1 : 1, 0], dv = ax ? [fv ? -1 : 1, 0] : [0, fv ? -1 : 1];
  const bit = ([x, z]) => (x < 0 ? 1 : x > 0 ? 2 : z < 0 ? 4 : 8);
  const neg = ([x, z]) => [-x, -z];
  return {
    L, M, xz, rect, I, U: du, V: dv, nU: neg(du), nV: neg(dv), bit,
    inv: (x, z) => { const a = ax ? z : x, b = ax ? x : z; return [fu ? L - a : a, fv ? M - b : b]; },
    each: (u0, v0, u1, v1, f) => { for (let v = v0; v < v1; v++) for (let u = u0; u < u1; u++) f(I(u, v), u, v); },
    set: (u, v, f, h, m) => { const i = I(u, v); c.F[i] = f; c.C[i] = h; if (m) { c.fm[i] = m[0]; c.wm[i] = m[1]; c.cm[i] = m[2]; } },
    piece: (name, u0, v0, u1, v1, front, y, h, floor = null) => piece(c, name, xz(u0, v0), xz(u1 - 1, v1 - 1), front, y, h, floor),
    light: (u, v, w, d, o) => { const q = rect(u, v, u + w, v + d); c.light(q.x0, q.z0, q.x1 - q.x0, q.z1 - q.z0, { well: 0, ...o }); },
    // the line of cells at u (or at v), from a to b, as `wall` and `hits` want it
    atU: (f, u, a, b) => { const q = rect(u, a, u + 1, b); return ax ? f(false, q.z0, q.x0, q.x1) : f(true, q.x0, q.z0, q.z1); },
    atV: (f, v, a, b) => { const q = rect(a, v, b, v + 1); return ax ? f(true, q.x0, q.z0, q.z1) : f(false, q.z0, q.x0, q.x1); },
    clear: (u0, v0, u1, v1) => { const q = rect(u0, v0, u1, v1); return !c.anyKeep(q.x0, q.z0, q.x1, q.z1); },
  };
}
const long = (c, r) => (c.W === c.D ? r.int(0, 1) : c.D > c.W ? 1 : 0);
// the first of a few tries at a wall's place, in lo .. hi, that no doorway of the zone is in the way of
export const ROOMS = { atrium, cinema, foodhall, docks };   // (mallPortal keeps the doorways of their zones in the middle of each block)
function place(r, lo, hi, bad) {
  for (let k = 0; k < 14; k++) { const s = r.int(lo, hi); if (!bad(s)) return s; }
  for (let s = lo; s <= hi; s++) if (!bad(s)) return s;
  return -1;
}
// something that stands on the floor of a room: its cells are raised and it is drawn in their place. False if
// there is not the room round it
function stand(c, f, name, u0, v0, u1, v1, front, h, gap = 2) {
  const base = c.F[f.I(u0, v0)];
  // (nor where the room is not even as long as that: a foyer can be 15 cells deep)
  let ok = base < 5000 && u0 > 0 && v0 > 0 && u1 < f.L && v1 < f.M && f.clear(u0 - 2, v0 - 2, u1 + 2, v1 + 2);
  if (ok) f.each(u0 - gap, v0 - gap, u1 + gap, v1 + gap, (i) => { if (Math.abs(c.F[i] - base) > 0.01) ok = false; });
  if (!ok) return false;
  f.piece(name, u0, v0, u1, v1, front, base, h, c.fm[f.I(u0, v0)]);
  f.each(u0, v0, u1, v1, (i) => { c.F[i] = base + h; });
  return true;
}
const line = (c, f, u0, v0, u1, v1, w, colour) => {
  // (a stroke between two points of the frame, in cells; the frame's cells are whole, its points are not)
  const p = (u, v) => {
    const [x, z] = f.xz(Math.floor(u), Math.floor(v)), a = u - Math.floor(u) - 0.5, b = v - Math.floor(v) - 0.5;
    return [x + 0.5 + a * f.U[0] + b * f.V[0], z + 0.5 + a * f.U[1] + b * f.V[1]];
  };
  const [x0, z0] = p(u0, v0), [x1, z1] = p(u1, v1);
  c.marks.push({ x0: x0 + c.gx0, z0: z0 + c.gz0, x1: x1 + c.gx0, z1: z1 + c.gz0, w, colour, lift: 1 });
};

// ------------------------------------------------------------------------------------------
export function foodhall({ c, r, split, wall, hits, leaves }) {
  const f = frame(c, long(c, r), r.int(0, 1), r.int(0, 1)), { L, M } = f, base = c.base, both = M > B;
  const bad = (v) => f.atV(hits, v, 1, L);
  const lo = both ? place(r, 10, 17, bad) : 0, hi = place(r, M - 13, M - 10, bad);
  if (lo < 0 || hi < 0) return false;
  const DEEP = 6, H = 6, zones = [];   // (a line of counters is this deep, off the wall behind it)
  for (const [v, d] of both ? [[lo, 1], [hi, -1]] : [[hi, -1]]) {
    f.atV(wall, v, 1, L);
    const q = d > 0 ? f.rect(1, 1, L, v) : f.rect(1, v + 1, L, M);
    split(q.x0, q.z0, q.x1, q.z1);
    // where each counter is: [first cell (a pier), one past the last]
    const at = (k) => v + d * (k + 1), units = [];
    for (let u = 2; u + 9 < L - 2;) {
      const w = Math.min(r.int(9, 13), L - 3 - u);
      if (w < 9) break;
      const a = at(0), b = at(DEEP + 1);
      if (!f.clear(u - 1, Math.min(a, b), u + w + 2, Math.max(a, b) + 1)) { u += 3; continue; }
      units.push([u, u + w]);
      u += w + (r() < 0.12 ? 5 : 0);
    }
    zones.push({ v, d, at, units });
  }
  const dark = r() < 0.12 ? 0.75 : r.range(0.06, 0.25), floor = r.pick([QUARRY, VINYL, QUARRY]);   // (once in a while nearly all of them are off)
  const back = (u, k) => { let n = -1; zones.forEach((z) => { const j = z.d * (k - z.v) - 1; if (j >= 0 && j < DEEP) z.units.forEach(([a, b], q) => { if (u >= a && u <= b) n = u === a || u === b ? -2 : q + 1 + (z.d > 0 ? 50 : 0); }); }); return n; };
  leaves.push({
    ...f.rect(1, both ? lo + 1 : 1, L, hi), cor: false,
    style: { fl: floor, wl: r.pick([PANEL, TEAL, CORAL]), ce: DARK, col: WARM, h: H, dead: 1, flick: 0 },
    part: (x, z) => { const n = back(...f.inv(x, z)); return n === -1 ? 0 : n === -2 ? -1 : n; },
    build() {
      const band = r() < 0.7 ? DARK : 0;   // (what is over the menus)
      for (const Z of zones) for (const [a, b] of Z.units) {
        const k = (n) => Z.at(n), wl = r.pick([TEAL, CORAL, METAL, PLASTER, PANEL]), fl = r.pick([CHECKER, QUARRY, VINYL]);
        const span = (k0, k1) => [Math.min(k(k0), k(k1)), Math.max(k(k0), k(k1)) + 1], out = Z.d > 0 ? f.V : f.nV;
        const [p0, p1] = span(0, 4), [q0, q1] = span(0, DEEP - 1);
        f.each(a, q0, b + 1, q1, (i, u, v) => { c.C[i] = base + 3.4; c.cm[i] = PLASTER; if ((v - k(4)) * Z.d <= 0) { c.fm[i] = fl; c.wm[i] = wl; } });
        for (const u of [a, b]) f.each(u, p0, u + 1, p1, (i) => { c.F[i] = c.C[i] = SOLID; });
        // the counter, but for the flap you go in by
        const end = r.int(0, 1), g0 = end ? a + 1 : a + 3, g1 = end ? b - 2 : b;
        f.each(g0, k(4), g1, k(4) + 1, (i) => { c.F[i] = base + 1.05; });
        f.piece('servery', g0, k(4), g1, k(4) + 1, out, base, 1.05, fl);
        f.each(a + 1, k(5), b, k(5) + 1, (i) => { c.wm[i] = METAL; });
        if (band) f.each(a, k(6), b + 1, k(6) + 1, (i) => { c.wm[i] = band; });
        // steel along the back, wherever there is no door
        const shut = (u) => [-2, -1, 0, 1, 2].every((q) => c.F[f.I(u + q, Z.v)] > 5000);
        let u0 = a + 1; while (u0 < b && !shut(u0)) u0++;
        let u1 = u0; while (u1 < b && u1 - u0 < 8 && shut(u1)) u1++;
        if (u1 - u0 >= 4) { f.each(u0, k(0), u1, k(0) + 1, (i) => { c.F[i] = base + 0.9; }); f.piece('galley', u0, k(0), u1, k(0) + 1, out, base, 0.9, fl); }
        // the menu over it
        f.piece('menu', a + 1, k(5), b, k(5) + 1, out, base + 2.32, 0.92);
        if (r() >= dark) for (const u of [a + 2 + ((b - a) >> 2), b - 2 - ((b - a) >> 2)]) f.light(u, k(5), 1, 1, { ghost: true, y: base + 2.7, E: 0.62, col: r.pick([WARM, WARM, WHITE, COOL, AMBER]) });
      }
      // the tables: a grid of them right across, a few taken up (four bolts left), pillars in the same rhythm
      const v0 = both ? lo + 1 : 1, v1 = hi, h = 0.75 + 0.002 * r.int(0, 2), ou = r.int(4, 6), ov = v0 + (both ? DEEP : 0) + 3 + r.int(0, 2), last = v1 - DEEP - 2;   // (two cells clear of the counters)
      for (let v = ov, b = 0; v + 3 <= last; v += 6, b++) for (let u = ou, a = 0; u + 6 < L - 1; u += 6, a++) {
        if (a % 4 === 2 && b % 3 === 1) { if (f.clear(u - 2, v - 2, u + 4, v + 4)) f.each(u, v, u + 2, v + 2, (i) => { c.F[i] = c.C[i] = SOLID; }); continue; }
        if (r() < 0.05) continue;
        stand(c, f, 'mealtable', u, v, u + 3, v + 3, f.V, h);
      }
      for (let v = v0 + 2; v + 2 < v1; v += 12) for (let u = 7; u + 4 < L; u += 12) f.light(u, v, 4, 1, { col: WARM, dead: r() < 0.72, flick: r() < 0.3, E: 0.6 });
    },
  });
  return true;
}

// ------------------------------------------------------------------------------------------
export function cinema({ c, r, split, wall, hits, leaves }) {
  const f = frame(c, long(c, r), r.int(0, 1), r.int(0, 1)), { L, M } = f, base = c.base;
  const uf = place(r, ...(r() < 0.5 ? [15, 18] : [35, 39]), (u) => f.atU(hits, u, 1, M)), ue = place(r, L - 13, L - 10, (u) => f.atU(hits, u, 1, M));
  if (uf < 0 || ue < 0) return false;
  const va = r.int(10, M > B ? 16 : 11), vb = M - r.int(10, M > B ? 16 : 11);   // the walls beside the auditorium
  f.atU(wall, uf, 1, M); f.atU(wall, ue, 1, M);
  f.atV(wall, va, uf + 1, ue); f.atV(wall, vb, uf + 1, ue);
  for (const q of [f.rect(uf + 1, 1, ue, va), f.rect(uf + 1, vb + 1, ue, M), f.rect(ue + 1, 1, L, M)]) split(q.x0, q.z0, q.x1, q.z1);
  const doors = [va + 1, vb - 4], cm = r.pick([DARK, TILE]);
  leaves.push({
    ...f.rect(1, 1, uf, M), style: { fl: CARPET, wl: r.pick([CORAL, CORAL, TEAL]), ce: DARK, col: AMBER, h: 3.6, dead: 1, flick: 0 },
    build() {
      // ---- the auditorium: tiers of three cells, a row of seats on each, down to a stage and the screen
      const u0 = uf + 1, front = ue - 11, rows = Math.floor((front - u0 - 4) / 3), DROP = 0.4, top = base + 4.4;
      const depth = (u) => { const t = u - u0 - 4; if (t < 0) return 0; const n = Math.floor(t / 3); return n >= rows ? rows * DROP : (n + (t % 3 === 2 ? 1.5 : 1)) * DROP; };
      f.each(u0, va + 1, ue, vb, (i, u) => {
        c.F[i] = base - Math.min(rows * DROP, depth(u)); c.C[i] = top; c.fm[i] = CARPET; c.wm[i] = DRAPES; c.cm[i] = cm;
      });
      const low = base - rows * DROP;
      f.each(ue - 4, va + 1, ue, vb, (i) => { c.F[i] = low + 1.1; c.fm[i] = DARK; c.wm[i] = DARK; });
      f.each(ue - 5, va + 1, ue - 4, vb, (i) => { c.wm[i] = DARK; });
      const wide = vb - va - 1, mid = wide >= 34 ? [((va + vb) >> 1) - 1, ((va + vb) >> 1) + 3] : null;
      const blocks = mid ? [[va + 4, mid[0]], [mid[1], vb - 3]] : [[va + 4, vb - 3]];
      for (let k = 0; k < rows; k++) {
        const u = u0 + 4 + 3 * k, y = base - DROP * (k + 1);
        for (const [a, b] of blocks) for (let s = a; s < b;) {
          const e = Math.min(b, s + 8 > b - 3 ? b : s + 8);
          f.each(u, s, u + 1, e, (i) => { c.F[i] = y + 1; });
          f.piece('seats', u, s, u + 1, e, f.U, y, 1, CARPET);
          s = e;
        }
        // a glimmer at the end of every other row
        if (k % 2 === 0) for (const v of [va + 3, vb - 3, ...(mid ? [mid[0]] : [])]) f.light(u, v, 1, 1, { floor: true, col: AMBER, E: 0.035, emi: 0.5, stay: true, flick: false });
      }
      // the screen: on, and nothing on it
      const s0 = va + 3, s1 = vb - 2, y0 = low + 1.7, y1 = Math.min(top - 0.5, y0 + (s1 - s0) * 0.5 / 1.6), n = Math.round((s1 - s0) / 8);
      for (let k = 0; k < n; k++) f.piece('screen', ue - 1, s0 + Math.round(k * (s1 - s0) / n), ue, s0 + Math.round((k + 1) * (s1 - s0) / n), f.nU, y0, y1 - y0);
      for (let v = s0 + 1; v < s1; v += 4) f.light(ue - 1, v, 1, 1, { ghost: true, y: (y0 + y1) / 2, E: 0.95, col: COOL });
      // (as much of it as gets to the rows, less and less)
      for (let k = 1; k <= 4; k++) for (let v = va + 7; v < vb - 4; v += 12) f.light(Math.round(front - (front - u0) * (k - 0.6) / 4), v, 1, 1, { ghost: true, y: top - 1, E: 0.85 / k, col: COOL });
      // ---- the two ways in, and a box over each with no title in it
      for (const v of doors) {
        f.each(uf, v, uf + 1, v + 3, (i) => { c.F[i] = base; c.C[i] = base + 2.2; c.fm[i] = CARPET; c.wm[i] = DARK; c.cm[i] = DARK; });
        f.piece('marquee', uf - 1, v - 1, uf, v + 4, f.nU, base + 2.45, 0.7);
        f.light(uf - 2, v + 1, 1, 1, { ghost: true, y: base + 2.8, E: 0.42, col: AMBER });
      }
      // ---- the foyer: ropes for a queue, frames on the walls, a counter, bulbs in the ceiling
      const queue = (vb - va > 20 ? [(va + vb) >> 1] : []);
      for (const m of queue) for (let k = -1; k <= 1; k++) stand(c, f, 'ropes', Math.max(2, uf - 15 + (k & 1)), m + 4 * k, uf - 4, m + 4 * k + 1, f.V, 0.98);
      const wallAt = (u, v, w) => { for (let q = -1; q <= w; q++) if (c.F[f.I(u, v + q)] < 5000) return false; return true; };
      for (let v = 3; v < M - 5; v += 5) if (wallAt(uf, v, 3) && !doors.some((d) => v + 3 > d - 2 && v < d + 5)) {
        f.piece('poster', uf - 1, v, uf, v + 3, f.nU, base + 0.55, 1.95);
        if (r() < 0.6) f.light(uf - 1, v + 1, 1, 1, { ghost: true, y: base + 1.5, E: 0.36, col: r.pick([WARM, WHITE, COOL]) });
      }
      for (let v = 5; v + 9 < M - 4; v += r.int(11, 15)) if (r() < 0.75 && stand(c, f, 'servery', 6, v, 7, v + 8, f.U, 1.05)) {
        f.piece('menu', 6, v, 7, v + 8, f.U, base + 2.4, 0.8);
        if (r() < 0.7) f.light(7, v + 4, 1, 1, { ghost: true, y: base + 2.7, E: 0.6, col: WARM });
      }
      for (let v = 3; v < M - 2; v += 4) for (let u = 3; u < uf - 1; u += 4) f.light(u, v, 1, 1, { col: AMBER, dead: r() < 0.62, flick: r() < 0.08, E: 0.2 });
    },
  });
  return true;
}

// ------------------------------------------------------------------------------------------
export function docks({ c, r, split, wall, hits, leaves }) {
  const f = frame(c, long(c, r), r.int(0, 1), r.int(0, 1)), { L, M } = f, base = c.base, big = M > B;
  const bad = (v) => f.atV(hits, v, 1, L);
  // strip of shops | corridor | loading bay | strip of shops
  const a = place(r, big ? 35 : 10, big ? 42 : 12, (v) => bad(v) || bad(v + 6));
  const e = place(r, M - 13, M - 10, (v) => bad(v) || bad(v - 1) || bad(v - 2));
  if (a < 0 || e < 0) return false;
  const b = a + 6;   // walls at a, b and e, where between p0 and p1 it is thick enough for the recesses of the shutters
  for (const v of [a, b, e]) f.atV(wall, v, 1, L);
  for (const q of [f.rect(1, 1, L, a), f.rect(1, e + 1, L, M)]) split(q.x0, q.z0, q.x1, q.z1);
  const v1 = e - 2, edge = b + 1 + (big ? r.int(8, 11) : 7), PIT = 1.2, H = big ? 8 : 6.6, p0 = 9, p1 = L - 8;
  leaves.push({
    ...f.rect(1, a + 1, L, b), cor: true, style: { fl: CONCRETE, wl: BLOCK, ce: PLASTER, col: GREEN, h: 3, dead: 0.5, flick: 0.1 },
    build() {
      // ---- the corridor: pipes, a light now and then, doors that do not open
      for (let u = 1; u + 8 <= L; u += 8) f.piece('services', u, a + 1, u + 8, b, f.U, base, 3);
      for (let u = 5; u + 2 < L; u += 9) f.light(u, a + 2, 2, 1, { col: GREEN, dead: r() < 0.45, flick: r() < 0.15, E: 0.65 });
      line(c, f, 1.5, b - 1.4, L - 0.5, b - 1.4, 0.07, 0xb99a35);
      for (const [v, to, d] of [[a + 1, a, f.nV], [b - 1, b, f.V]]) for (let u = 4 + r.int(0, 4); u + 5 < L; u += r.int(8, 15)) {
        let [x, z] = f.xz(u, v), [x2, z2] = f.xz(u + 1, v);
        const g = Math.min(x + c.gx0, x2 + c.gx0) * Math.abs(f.U[0]) + Math.min(z + c.gz0, z2 + c.gz0) * Math.abs(f.U[1]), s = g & 1 ? 1 : 0;
        if ([-1, 0, 1, 2, 3].every((q) => c.F[f.I(u + s + q, to)] > 5000)) for (const q of [0, 1]) c.dd[f.I(u + s + q, v)] |= f.bit(d);
      }
    },
  });
  leaves.push({
    ...f.rect(1, b + 1, L, e), style: { fl: CONCRETE, wl: BLOCK, ce: DARK, col: COOL, h: H, dead: 0.7, flick: 0.1 },
    part: (x, z) => { const [u, v] = f.inv(x, z); return v < v1 ? 0 : u < p0 ? 1 : u > p1 ? 2 : -1; },   // (no doors where the lorries come in)
    build() {
      // ---- the pit, its floor down from the dock and up again by steps at both ends of it
      const low = base - PIT;
      f.each(p0, v1, p1, e, (i) => { c.F[i] = c.C[i] = SOLID; });
      f.each(p0, edge, p1, v1, (i) => { c.F[i] = low; });
      for (const [u, s] of [[p0, 1], [p1 - 1, -1]]) for (let k = 0; k < 5; k++) f.each(u + s * k, edge + 1, u + s * k + 1, edge + 5, (i) => { c.F[i] = base - 0.2 * (k + 1); });
      line(c, f, p0, edge - 0.45, p1, edge - 0.45, 0.14, 0xb99a35);
      // ---- a shutter to every bay. One of them is up, and there is the wall
      const bays = [];
      for (let u = p0 + 7; u + 8 <= p1 - 6; u += 11) bays.push(u);
      const up = r.int(0, bays.length - 1);
      bays.forEach((u, k) => {
        const open = k === up, n = open ? 2 : 1;
        f.each(u, v1, u + 7, v1 + n, (i, _, v) => { c.F[i] = low; c.C[i] = low + (open ? 4 : 4.4); c.fm[i] = CONCRETE; c.wm[i] = open ? BLOCK : SHUTTER; c.cm[i] = PLASTER; });
        if (open) f.light(u + 2, v1, 3, 1, { col: WHITE, E: 0.8, stay: true, flick: false });
        f.piece('dockedge', u, edge - 1, u + 7, edge, f.V, base, 0.3);
        for (const s of [u - 2, u + 8]) line(c, f, s + 0.5, edge + 6, s + 0.5, v1 - 1, 0.1, 0xa9a698);
        // ---- a trailer backed up to it: a box you walk into off the dock
        if (open || r() > (big ? 0.6 : 0.5)) return;
        const len = Math.min(v1 - edge - 3, 20), w0 = u, w1 = u + 7, end = edge + len, roof = base + 2.9, floor = { f: CONCRETE, w: PANEL, c: PANEL };
        f.each(w0 - 1, edge - 1, w1 + 1, end + 1, (i) => { c.wm[i] = PANEL; });
        for (let v = edge; v < end; v++) for (let q = w0; q < w1; q++) {
          const [x, z] = f.xz(q, v), side = q === w0 || q === w1 - 1 || v === end - 1;
          if (side) { f.set(q, v, roof, base + H); c.fm[f.I(q, v)] = METAL; }
          else c.column(x, z, [[base, roof - 0.3, floor], [roof, base + H, { f: METAL, w: BLOCK, c: DARK }]]);
        }
        f.piece('trailer', w0, edge, w1, end, f.V, low, roof - low);
        if (r() < 0.6) { const cage = r() < 0.5; stand(c, f, cage ? 'rollcage' : 'cartons', u + 2, end - (cage ? 4 : 3), u + 4, end - 2, f.nV, cage ? 1.6 : 0.84, 0); }
      });
      // ---- what is left on the dock, and the lamps
      for (let u = 5; u + 4 < L; u += r.int(5, 12)) if (r() < 0.7) stand(c, f, 'rollcage', u, edge - 4 - (big ? r.int(0, 2) : 0), u + 2, edge - 2, f.V, 1.6, 2);
      for (let u = 6; u + 4 < L; u += 11) {
        f.light(u + 1, edge - 4, 2, 2, { col: COOL, dead: r() < 0.72, flick: r() < 0.25, E: 0.8 });
        f.light(u + 1, edge + 5, 2, 2, { col: AMBER, dead: r() < 0.6, flick: r() < 0.1, E: 0.8 });
      }
    },
  });
  return true;
}

// ------------------------------------------------------------------------------------------
const RISE = 5, ROOF = 21.4, STEPS = 20;   // from gallery to gallery, up to the roof, treads to an escalator
export function atrium({ c, r, split, wall, hits, leaves, style }) {
  const { W, D, base } = c;
  if (W < 2 * B || D < 2 * B) return false;
  const w0 = place(r, 10, 17, (s) => hits(true, s, 1, D)), w1 = place(r, W - 14, W - 10, (s) => hits(true, s, 1, D));
  const n0 = place(r, 10, 17, (s) => hits(false, s, 1, W)), n1 = place(r, D - 14, D - 10, (s) => hits(false, s, 1, W));
  if (Math.min(w0, w1, n0, n1) < 0) return false;
  for (const x of [w0, w1]) wall(true, x, 1, D);
  for (const z of [n0, n1]) wall(false, z, 1, W);
  split(1, 1, w0, D); split(w1 + 1, 1, W, D); split(w0 + 1, 1, w1, n0); split(w0 + 1, n1 + 1, w1, D);
  // the shaft: 48 cells square, the galleries are what is left, 6 to 13 cells deep
  const S = 48, a0 = (w0 + w1 + 1 - S) >> 1, b0 = (n0 + n1 + 1 - S) >> 1, a1 = a0 + S, b1 = b0 + S, cx = a0 + S / 2, cz = b0 + S / 2;
  const levels = r.weighted([[0, 14], [1, 24], [2, 28], [3, 34]]);   // how many of them the escalators go to
  const lit = r.weighted([[1, 1], [2, 2], [3, 5]]);                  // the gallery with its lights on
  const wl = r.pick([PLASTER, PANEL]), y = (k) => base + RISE * k, clearH = 3.6;
  leaves.push({
    x0: w0 + 1, z0: n0 + 1, x1: w1, z1: n1, style: { fl: QUARRY, wl, ce: PLASTER, col: WARM, h: 4, dead: 1, flick: 0 },
    build() {
      const inside = (x, z) => x >= a0 && x < a1 && z >= b0 && z < b1;
      const fin = { f: CARPET, w: wl, c: PLASTER };
      // a space from floor `f` to `top` in a cell, over whatever is there
      const over = (x, z, fl, top, m) => {
        const i = c.i(x, z);
        if (c.F[i] > 5000) { c.F[i] = fl; c.C[i] = top; c.fm[i] = m.f; c.wm[i] = m.w; c.cm[i] = m.c; return; }
        const d = c.decks.find((q) => q.F[i] > 5000);
        d.F[i] = fl; d.C[i] = top; d.fm[i] = m.f; d.wm[i] = m.w; d.cm[i] = m.c;
      };
      // ---- the shaft and its roof: a dead rooflight, and one lamp in it
      for (let z = b0; z < b1; z++) for (let x = a0; x < a1; x++) {
        const i = c.i(x, z), e = Math.min(x - a0, z - b0, a1 - 1 - x, b1 - 1 - z), bar = Math.max(Math.abs(x + 0.5 - cx), Math.abs(z + 0.5 - cz)) < 4 || (x - a0) % 8 === 0 || (z - b0) % 8 === 0;
        c.C[i] = base + ROOF + (e >= 8 && !bar ? 1.6 : 0); c.cm[i] = e >= 8 && !bar ? DARK : PLASTER;
      }
      // (the escalators' sides are steel, whichever cell of the shaft looks at them)
      const steelBeside = (x, z) => { for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (inside(x + dx, z + dz)) c.wm[c.i(x + dx, z + dz)] = METAL; };
      // ---- the galleries. `gate`: where the edge is open onto an escalator
      const gates = new Set(), rail = [];
      // from (along an edge of the shaft, 0 .. S-1; into the shaft) to a cell: W, E, N, S
      const side = [(u, v) => [a0 + v, b0 + u], (u, v) => [a1 - 1 - v, b0 + u], (u, v) => [a0 + u, b0 + v], (u, v) => [a0 + u, b1 - 1 - v]];
      const order = r.shuffle([0, 1, 2, 3]), us = 12, steel = { f: METAL, w: METAL, c: METAL };
      for (let k = 0; k < levels; k++) {
        const at = side[order[k]], flip = r() < 0.5, A = (u, v) => at(flip ? S - 1 - u : u, v), L0 = y(k);
        const hang = (x, z, floor, top, m) => {   // solid down to 0.7 m under it, unless that is nearly on the ground
          const i = c.i(x, z), under = floor - 0.7;
          if (under < base + 1) { c.F[i] = floor; c.fm[i] = m.f; c.wm[i] = m.w; return; }
          c.C[i] = under; over(x, z, floor, top, m); c.cm[i] = METAL;
        };
        for (let j = 0; j < STEPS; j++) for (let v = 0; v < 4; v++) {
          const [x, z] = A(us + j, v), edge = v === 0 || v === 3, s = L0 + 0.25 * (j + 1);
          const roof = c.C[c.i(x, z)];
          steelBeside(x, z);
          hang(x, z, s + (edge ? 1 : 0), roof, { ...steel, f: edge ? METAL : TREAD, w: v ? METAL : wl });   // (the first lane has the gallery's edge beside it)
          if (edge && s - 0.7 >= base + 1) c.C[c.i(x, z)] = s - 0.7;
        }
        // what is drawn of it: bare steps where the cells of its sides are, and on them, 2.5 m at a time, the decks and the rails
        const [xa, za] = A(us, 0), [xb, zb] = A(us + 1, 0), up = [xb - xa, zb - za];
        for (let j = 0; j < STEPS; j++) for (const v of [0, 3]) { const q = A(us + j, v); piece(c, 'cell', q, q, [0, 1], L0 + 0.25 * (j + 1), 1, METAL); }
        for (let j = 0; j < STEPS; j += 5) piece(c, 'escalator', A(us + j, 0), A(us + j + 4, 3), [-up[1], up[0]], L0 + 0.25 * j, 0.75, null);
        if (!k) for (const v of [0, 3]) {   // (and where they begin, if that is on the ground)
          const q = A(us - 1, v), i = c.i(...q);
          c.F[i] = L0 + 1.25; piece(c, 'newel', q, q, [-up[1], up[0]], L0, 1.25, c.fm[i]);
        }
        // a landing at either end, level with the gallery
        for (const [u0, fl, away] of [[us + STEPS, y(k + 1), 3], ...(k ? [[us - 4, L0, 0]] : [])]) for (let j = 0; j < 4; j++) for (let v = 0; v < 4; v++) {
          const [x, z] = A(u0 + j, v), pane = v === 3 || j === away, roof = c.C[c.i(x, z)];
          hang(x, z, fl + (pane ? 1.05 : 0), roof, { f: CARPET, w: v ? METAL : wl, c: METAL });
          if (pane) c.C[c.i(x, z)] = fl - 0.7;
          if (v === 3) rail.push([x, z, order[k], fl, 1]); else if (j === away) rail.push([x, z, (order[k] < 2 ? 2 : 0) + ((away === 3) !== flip ? 1 : 0), fl, 0]);
          if (v === 0 && !pane) { const q = at(flip ? S - 1 - (u0 + j) : u0 + j, -1); gates.add(q + '/' + fl); }
        }
      }
      for (let z = n0 + 1; z < n1; z++) for (let x = w0 + 1; x < w1; x++) {
        if (inside(x, z)) continue;
        const ring = x >= a0 - 1 && x <= a1 && z >= b0 - 1 && z <= b1;
        const post = ring && (x - a0 + 1) % 7 === 0 && (z - b0 + 1) % 7 === 0;
        if (post && ![1, 2, 3].some((k) => gates.has([x, z] + '/' + y(k)))) { c.setSolid(x, z); continue; }
        for (let k = 1; k < 4; k++) {
          const pane = ring && !gates.has([x, z] + '/' + y(k));
          over(x, z, y(k) + (pane ? 1.05 : 0), y(k) + clearH, fin);
          if (pane) rail.push([x, z, x < a0 ? (z < b0 || z >= b1 ? -1 : 0) : x >= a1 ? (z < b0 || z >= b1 ? -1 : 1) : z < b0 ? 2 : 3, y(k), -1]);
        }
      }
      // the panes: runs of cells along one side at one height. dir: which side of the shaft; out: -1 the gallery's own edge, 1 a
      // landing's far edge (both face the shaft), 0 the end of a landing
      const seen = new Map(rail.map((q) => [q[0] + ',' + q[1] + ',' + q[3], q]));
      const IN = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const q of rail) {
        const [x, z, s, fl, out] = q;
        if (s < 0 || q.done) continue;
        const step = s < 2 ? [0, 1] : [1, 0], same = (t) => { const p = seen.get((x + step[0] * t) + ',' + (z + step[1] * t) + ',' + fl); return p && p[2] === s && p[4] === out && !p.done ? p : null; };
        if (same(-1)) continue;
        let n = 0; while (n < 7 && same(n)) same(n++).done = 1;
        piece(c, 'balustrade', [x, z], [x + step[0] * (n - 1), z + step[1] * (n - 1)], out === 0 ? IN[s ^ 1] : IN[s], fl, 1.05, CARPET);
      }
      // (what a corner or a leftover cell of the edge gets: a post)
      for (const q of rail) if (q[2] < 0) piece(c, 'balustrade', [q[0], q[1]], [q[0], q[1]], [q[0] < a0 ? 1 : -1, 0], q[3], 1.05, CARPET);

      // ---- shops round every gallery: shut, or with nothing in them, over the ones on the ground
      const walls = [[w0, n0 + 1, n1, 0, -1], [w1, n0 + 1, n1, 0, 1], [n0, w0 + 1, w1, 1, -1], [n1, w0 + 1, w1, 1, 1]];
      for (let k = 1; k < 4; k++) for (const [s, lo, hi, ax, d] of walls) {
        const at = (t, v) => (ax ? [t, s + d * v] : [s + d * v, t]);
        for (let t = lo + 1; t + 8 < hi;) {
          const n = Math.min(r.int(8, 14), hi - 1 - t), open = r() < 0.4;
          const st = style(r, 'empty'), m = open ? { f: st.fl, w: r.pick([st.wl, TEAL, CORAL]), c: st.ce } : { f: CONCRETE, w: SHUTTER, c: PLASTER };
          for (let q = t; q < t + n; q++) for (let v = 0; v < (open ? 9 : 1); v++) if (v || (q > t && q < t + n - 1) || !open) over(...at(q, v), y(k), y(k) + (v ? 3 : 2.8), m);
          const [xa, za] = at(t, -1), [xb, zb] = at(t + n - 1, -1);
          piece(c, 'front', [xa, za], [xb, zb], ax ? [0, -d] : [-d, 0], y(k), clearH, null);
          if (open && r() < (k === lit ? 0.9 : 0.15)) {
            const [x, z] = at(t + (n >> 1), 4), i = c.i(x, z);
            for (let up = 0; up < 4; up++) if (Math.abs((up ? c.decks[up - 1].F : c.F)[i] - y(k)) < 0.01) c.light(x, z, 2, 2, { up, well: 0, col: r.pick([WARM, COOL, WHITE]), dead: false, stay: true, flick: r() < 0.1, E: 0.7 });
          }
          t += n + 1;
        }
      }
      // ---- lights under the galleries: one of them has all of its own, the rest hardly any
      for (let k = 0; k < 4; k++) for (let t = w0 + 5; t < w1 - 5; t += 8) for (const s of [0, 1, 2, 3]) {
        const g = s & 1 ? (s < 2 ? a1 + 4 : b1 + 4) : (s < 2 ? a0 - 6 : b0 - 6), [x, z] = s < 2 ? [g, t] : [t, g];
        const on = k === lit ? r() < 0.92 : r() < (k ? 0.12 : 0.2);
        c.light(x, z, 2, 2, { up: k, well: 0, col: WARM, dead: !on, stay: on && k === lit, flick: on && r() < 0.1, E: k === lit ? 1 : 0.7 });
      }
      c.light(cx - 2, cz - 2, 4, 4, { well: 0, col: WHITE, E: 1.45, stay: true, flick: false });

      // ---- the court under the lamp: three steps down to a square basin with nothing in it but coins
      const R = 15, sunk = 3;
      for (let z = b0; z < b1; z++) for (let x = a0; x < a1; x++) {
        const i = c.i(x, z), q = Math.max(Math.abs(x + 0.5 - cx), Math.abs(z + 0.5 - cz));
        if (q >= R || c.F[i] !== base) continue;
        const down = Math.min(sunk, Math.ceil(R - q)) * 0.2;
        c.F[i] = base - down; c.wm[i] = MOSAIC;
        if (q < 9) { c.F[i] = q >= 8 ? base - down + 0.45 : base - down; c.fm[i] = q >= 8 ? PANEL : MOSAIC; }
        if (Math.hypot(x + 0.5 - cx, z + 0.5 - cz) < 3) c.F[i] += 1.1;
      }
      piece(c, 'fountain', [cx - 3, cz - 3], [cx + 2, cz + 2], [0, 1], base - sunk * 0.2, 1.1, MOSAIC);
      c.props.at(-1).open = true;   // (round, on a square of cells)
      const f = frame(c, 0, 0, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        const px = cx + sx * 16 - 2, pz = cz + sz * 16 - 2;
        stand(c, f, 'planter', px, pz, px + 4, pz + 4, [1, 0], 0.7);
        // cloths hung down the shaft
        if (r() < 0.75) piece(c, 'banner', [cx + sx * 11 - 1, cz + sz * 11], [cx + sx * 11 + 1, cz + sz * 11], [0, 1], base + r.range(6, 9), 9, null);
      }
    },
  });
  return true;
}
