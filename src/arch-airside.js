// The hidden side of the airport (level 6, arch-terminal.js), in the gaps between its islands: what the belts go through, and the
// rooms of whoever saw to them. Nobody was ever meant to see any of it, so nothing here is as high, as bright or as clean.
//   sorting    the belt comes in through one wall, climbs over a loop that sorts nothing any more, and leaves by the other
//              (arrivals: the same, and where you come down a chute)
//   stowage    beside it: what was never collected goes round and round, one ring inside another, and over the middle of them
//              a belt ends in the air
//   staff      on its other side: corridors, low, with a room behind every door: lockers, a canteen, an interview, cases in rows
//   jetway     a gate like any other, open; and behind it jet bridges that lead to jet bridges, and back
//
// `sorting` is the middle row of a gap; the others are rows 0 and 2 (`annex`), mirrored: k counts cells from the side that is away from it.
import { piece } from './setpieces.js';
import { hash } from './rng.js';
import { B, CELL, LAYER } from './genlib.js';
import { under, HIGH } from './belts.js';
import { STONE, CARPET, PANEL, WHITE, RIBBED, STUDS, NIGHT, CONCRETE, STEEL, COLD, WARM, SODIUM, DAY, MAIN, YELLOW, STAFFDOOR, bandOf, rowOf, gapWay, annex, annexDoor, belt, room, stand, solid, lamps, paint } from './arch-terminal.js';

export const AIRSIDE = {};
const PLASTER = LAYER.PLASTER, DARK = LAYER.DARK;
const HALL = 6.8, UP = 3;                 // how high the sorting halls are, and how high up a belt goes to get over another (m)
const SPUR = [18, 16];                    // where the belt into a stowage leaves the sorting hall: to the south, to the north (cells along the way its belt goes)
const across = (d, x) => (d > 0 ? x : B - x);
const flip = (north) => (k) => (north ? B - k : k);   // (north: the sorting hall is to the north of it)

// ------------------------------------------------------------------------------------------
function sorting(c, r, start) {
  const { base, zd, world } = c, p = bandOf(zd.bz), d = gapWay(world, zd.bx, p), E = (x) => across(d, x);
  c.keep.fill(0); c.fillSolid(0, 0, B, B);
  c.H = HALL;
  room(c, 1, 2, B, 46, base + HALL, CONCRETE, RIBBED, DARK);
  for (const q of c.ports) {
    if (q.side < 2) { c.markKeep(q.side ? B - 6 : 1, q.a - 1, q.side ? B : 6, q.a + q.w + 1); continue; }
    room(c, q.a, q.side === 2 ? 1 : 46, q.a + 2, q.side === 2 ? 2 : B, base + 2.2, CONCRETE, PLASTER, PLASTER);
    c.markKeep(q.a - 1, q.side === 2 ? 1 : 42, q.a + 3, q.side === 2 ? 6 : B);
  }
  belt(c, [[E(0), HIGH, MAIN], [E(6), HIGH, MAIN], [E(6), HIGH, 21], [E(6), UP, 7], [E(6), UP, 5], [E(24), UP, 5], [E(24), UP, 40], [E(27), UP, 40], [E(41), HIGH, 40], [E(43), HIGH, 40], [E(43), HIGH, MAIN], [E(B), HIGH, MAIN]], .7, { every: 6.5, g0: d * (c.gx0 + E(0)) * CELL });
  belt(c, [[E(14), HIGH, 13], [E(34), HIGH, 13], [E(34), HIGH, 33], [E(14), HIGH, 33]], r() < .8 || start ? .8 : 0, { loop: true, r: 1.5, kind: 'case', every: 1e3, g0: r.range(0, 30) });
  // what could not be read goes out through the side of the room, under the other one if it is in the way
  if (annex(world, zd.bx, p, 2) === 'stowage') { belt(c, [[E(SPUR[0]), HIGH, 36.5], [E(SPUR[0]), HIGH, B]], .7, { every: 8 }); hood(c, E(SPUR[0]) - 1.5, 35); }
  if (annex(world, zd.bx, p, 0) === 'stowage') { belt(c, [[E(SPUR[1]), HIGH, 9.5], [E(SPUR[1]), HIGH, 0]], .7, { every: 8 }); hood(c, E(SPUR[1]) - 1.5, 9); }
  for (const b of c.belts) under(b, (gx, gz) => { const x = gx - c.gx0, z = gz - c.gz0; if (c.inb(x, z)) c.markKeep(x - 1, z - 1, x + 2, z + 2); });
  // what it hangs from
  for (const [x, z, f] of [[15, 5, 0], [24, 16, 1], [24, 26, 1], [24, 36, 1]]) { const X = Math.floor(E(x) - .01 * d); piece(c, 'hanger', f ? [X - 1, z] : [X, z - 1], f ? [X + 1, z] : [X, z + 1], f ? [0, 1] : [1, 0], base + UP, HALL - UP, null); }
  if (start) {   // where you come down: a chute out of the wall, onto the belt just inside it
    const x = Math.round(E(4)) - 1;
    piece(c, 'chute', [x, 25], [x + 1, 36], [0, -1], base, 2.2, null);
    solid(c, x - 1, 37, x + 3, 39, 5.4, STEEL, STEEL);
    c.markKeep(x - 2, 24, x + 4, 39);
    c.spawn = { x: (c.gx0 + E(3)) * CELL, z: (c.gz0 + MAIN) * CELL, y: base + HIGH, yaw: d > 0 ? -Math.PI / 2 : Math.PI / 2 };
  }
  // in the middle of the loop, where nobody can have wanted to sit: a chair and a panel of buttons, and yellow lines round it
  stand(c, 'control', Math.round(E(29)) - 1, 22, 2, 1, [0, 1], 1.5); stand(c, 'chair', Math.round(E(29)) - 1, 24, 2, 2, [0, -1], .46);
  for (const [a, b, e, f] of [[-3, 19, 3, 19], [3, 19, 3, 28], [3, 28, -3, 28], [-3, 28, -3, 19]]) paint(c, E(29) + a, b, E(29) + e, f, .1, YELLOW);
  for (let k = 0; k < 34; k++) {
    const q = r(), x = r.int(2, 42), z = r.int(3, 41), turn = r() < .5;
    if (q < .3) stand(c, 'dolly', x, z, turn ? 5 : 3, turn ? 3 : 5, turn ? [0, 1] : [1, 0], .5, 1);
    else if (q < .5) stand(c, 'shelf', x, z, turn ? 6 : 2, turn ? 2 : 6, turn ? [0, 1] : [1, 0], 2, 1);
    else if (q < .66) stand(c, 'cartons', x, z, 2, 1, [0, 1], .84, 1);
    else if (q < .8) stand(c, 'rollcage', x, z, 2, 2, turn ? [0, 1] : [1, 0], 1.7, 1);
    else if (q < .92) stand(c, 'case', x, z, 1, 1, turn ? [0, 1] : [1, 0], .7, 1);
    else stand(c, 'control', x, z, 2, 1, turn ? [0, 1] : [0, -1], 1.5, 1);
  }
  for (const [z, dead] of [[9, start ? .1 : .3], [22, start ? .1 : .3], [37, .3]]) lamps(c, r, 4, z, B - 4, z + 1, 12, 9, 6, 1, { dead, E: 1.5 });
  c.light(r.int(14, 34), 43, 1, 1, { well: 0, col: SODIUM, E: .35, stay: true, flick: false });
  c.keep.fill(0);
}
// a steel box over the end of a belt: where what lies on it comes from
function hood(c, x, z) { solid(c, x, z, x + 3, z + 2, 1.5, STEEL, STEEL); }
AIRSIDE.sorting = { H: () => HALL, gen(c, r) { sorting(c, r, false); } };
AIRSIDE.arrivals = { H: () => HALL, gen(c, r) { sorting(c, r, true); } };

// ------------------------------------------------------------------------------------------
// What nobody came for. Two rings, one in the other and each the other way round, a case or two on them; and the belt from next door, which climbs
// over both and ends over a heap of the rest
AIRSIDE.stowage = {
  H: () => HALL,
  gen(c, r) {
    const { base, zd, world } = c, north = rowOf(zd.bz) === 2, Z = flip(!north), d = gapWay(world, zd.bx, bandOf(zd.bz)), X = across(d, north ? SPUR[0] : SPUR[1]), door = c.ports.find((q) => q.side > 1);
    // (Z(k): k cells from the sorting hall)
    const box = (x0, k0, x1, k1, ...o) => room(c, x0, Math.min(Z(k0), Z(k1)) + (north ? 0 : 1), x1, Math.max(Z(k0), Z(k1)) + (north ? 0 : 1), ...o);
    c.keep.fill(0); c.fillSolid(0, 0, B, B);
    c.H = HALL;
    box(2, 2, 46, 46, base + HALL, CONCRETE, RIBBED, DARK);
    box(door.a, 0, door.a + 2, 2, base + 2.2, CONCRETE, PLASTER, PLASTER);
    c.markKeep(door.a - 1, Math.min(Z(1), Z(7)), door.a + 3, Math.max(Z(1), Z(7)) + 1);
    const ring = (a, b, e, f, v, back, g0) => { const way = [[a, HIGH, Z(b)], [e, HIGH, Z(b)], [e, HIGH, Z(f)], [a, HIGH, Z(f)]]; belt(c, back ? way.reverse() : way, v, { loop: true, r: 1.6, kind: 'case', every: 1e3, g0 }); };
    // (it goes over them first: whatever is under it is laid after it)
    const mid = across(d, 23), end = 30, over = 3.6;   // (so high that there is room under it for somebody on the heap)
    belt(c, [[X, HIGH, Z(0)], [X, HIGH, Z(2)], [X, over, Z(17)], [mid, over, Z(22)], [mid, over, Z(end)]], .7, { every: 8, r: 1.4 });
    const both = r() < .8;
    ring(6.5, 15.5, 41.5, 43.5, .6, false, r.range(0, 60)); if (both) ring(14.5, 22.5, 33.5, 37.5, .45, true, r.range(0, 40));
    for (const b of c.belts) under(b, (gx, gz, y) => { const x = gx - c.gx0, z = gz - c.gz0; if (c.inb(x, z) && y < 1.6 + base) c.markKeep(x - 1, z - 1, x + 2, z + 2); });
    for (const k of [18, 26]) piece(c, 'hanger', [Math.floor(k < 20 ? X : mid) - 1, Z(k)], [Math.floor(k < 20 ? X : mid) + 1, Z(k)], [0, 1], base + over, HALL - over, null);
    // the heap: cases on cases, in steps that somebody who has come down with them can get off by
    const hx = Math.floor(mid), hz = Z(end + 2);
    for (let v = -4; v <= 4; v++) for (let u = -5; u <= 5; u++) {
      const x = hx + u, z = hz + v, q = Math.hypot(u / 1.15, v) + .8 * (hash(zd.seed, u, v, 3) % 100 / 100), n = q < 1.6 ? 3 : q < 2.9 ? 2 : q < 4.1 ? 1 : 0, i = c.i(x, z);
      if (n && !c.keep[i]) { c.F[i] = base + .3 * n; c.fm[i] = CONCRETE; c.markKeep(x, z, x + 1, z + 1, 2); }
    }
    piece(c, 'caseheap', [hx - 5, hz - 4], [hx + 5, hz + 4], [0, 1], base, .9, null);
    for (let v = -4; v <= 4; v++) for (let u = -5; u <= 5; u++) { const i = c.i(hx + u, hz + v); if (c.F[i] > base + .1 && c.F[i] < base + 1 && c.keep[i] === 2) { const h = c.F[i] - base; piece(c, 'cell', [hx + u, hz + v], [hx + u, hz + v], [0, 1], base, h, CONCRETE); } }
    // cages and shelves of it along the walls (and nothing under what hangs)
    under(c.belts[0], (gx, gz) => { const x = gx - c.gx0, z = gz - c.gz0; if (c.inb(x, z)) c.markKeep(x - 1, z - 1, x + 2, z + 2); });
    for (let t = 0; t < 26; t++) {
      const q = r(), turn = r() < .5, x = r.pick([r.int(2, 3), r.int(43, 44), r.int(3, 42)]), z = r.int(3, 43);
      if (q < .45) stand(c, 'rollcage', x, z, 2, 2, turn ? [0, 1] : [1, 0], 1.7); else if (q < .7) stand(c, 'case', x, z, 1, 1, turn ? [0, 1] : [1, 0], .7); else stand(c, 'dolly', x, z, turn ? 5 : 3, turn ? 3 : 5, turn ? [0, 1] : [1, 0], .5);
    }
    lamps(c, r, 5, Z(10), B - 4, Z(10) + 1, 14, 9, 6, 1, { dead: .2, E: 1.7 }); lamps(c, r, 5, Z(40), B - 4, Z(40) + 1, 14, 9, 6, 1, { dead: .25, E: 1.7 });
    c.light(hx - 1, Z(29), 2, 1, { well: 0, col: COLD, E: 1.5, stay: true, flick: false }); c.light(hx + 4, Z(33), 2, 1, { well: 0, col: COLD, E: 1.1, stay: true, flick: false });
    c.keep.fill(0);
  },
};

// ------------------------------------------------------------------------------------------
// Two corridors across and one between them, rooms on every side. k: cells from the far side, where the staff's doors to the islands are at STAFFDOOR
const LOW = 3;
AIRSIDE.staff = {
  H: () => LOW,
  gen(c, r) {
    const { base } = c, back = rowOf(c.zd.bz) === 2, Z = flip(back), out = c.ports.find((q) => q.side > 1), wide = 4;
    c.keep.fill(0); c.fillSolid(0, 0, B, B);
    const carve = (x0, k0, x1, k1, h = LOW, f = STUDS, w = PLASTER, m = PLASTER) => { for (let k = k0; k < k1; k++) for (let x = x0; x < x1; x++) { const z = Z(k); if (x < 1 || z < 1 || x >= B || z >= B) continue; const i = c.i(x, z); c.F[i] = base; c.C[i] = base + h; c.fm[i] = f; c.wm[i] = w; c.cm[i] = m; } };
    const A = r.int(14, 17), C = STAFFDOOR - 1, west = c.ports.some((q) => q.side === 0), east = c.ports.some((q) => q.side === 1);
    // the corridors: to the doors, and a little past the last room where there is none
    carve(west ? 1 : 3, C, east ? B : 45, C + wide); carve(3, A, 45, A + wide);
    const link = r.int(12, 32); carve(link, A + wide, link + wide, C);
    carve(out.a - 1, C + wide, out.a + 3, B);
    const rooms = [], fill = (x0, x1, k0, k1, door) => { let x = x0; while (x1 - x >= 7) { let w = r.int(9, 15); if (x1 - x - w < 8) w = x1 - x; rooms.push({ x0: x, x1: x + w, k0, k1, door }); x += w + 1; } };
    fill(2, 46, 2, A - 1, A - 1); fill(2, link - 1, A + wide + 1, C - 1, r() < .5 ? C - 1 : A + wide); fill(link + wide + 1, 46, A + wide + 1, C - 1, r() < .5 ? C - 1 : A + wide);
    fill(2, out.a - 2, C + wide + 1, B - 1, C + wide); fill(out.a + 4, 46, C + wide + 1, B - 1, C + wide);
    // (something stands on the floor at (x, k), its front towards more k (1), less (-1), or along)
    const put = (name, x, k, w, d, f, h, gap = 0) => stand(c, name, x, back ? Z(k + d - 1) : k, w, d, [f[0], back ? -f[1] : f[1]], h, gap);
    const line = (name, m, w, d, h, gap = 1) => { for (let x = m.x0 + 1; x + w < m.x1; x += w + (gap - 1)) put(name, x, m.door < m.k0 ? m.k1 - d : m.k0, w, d, [0, m.door < m.k0 ? -1 : 1], h); };
    for (const m of rooms) {
      const x = r() < .5 ? m.x0 + 1 : m.x1 - 3, w = m.x1 - m.x0, deep = m.k1 - m.k0, shut = r() < .14;
      if (shut) continue;   // (then it is only wall there, and a door in it)
      const kind = r.weighted([['lockers', 22], ['canteen', deep > 9 ? 18 : 0], ['office', 16], ['store', 16], ['rows', 16], ['interview', 12], ['briefing', deep > 9 ? 14 : 0], ['bare', 8]]);
      const f = kind === 'office' || kind === 'briefing' ? CARPET : kind === 'store' || kind === 'rows' ? CONCRETE : STUDS;
      carve(m.x0, m.k0, m.x1, m.k1, LOW, f, kind === 'canteen' ? WHITE : PLASTER);
      const door = m.door < m.k0 ? m.k0 - 1 : m.k1;
      carve(x, Math.min(door, m.door), x + 2, Math.max(door, m.door) + 1, 2.1, f);
      const inner = m.door < m.k0 ? m.k0 : m.k1 - 3; c.markKeep(x - 1, Math.min(Z(inner), Z(inner + 2)), x + 3, Math.max(Z(inner), Z(inner + 2)) + 1);
      const lit = (n, E, o = {}) => { for (let u = m.x0 + (n > 1 ? 2 : (w >> 1) - 1); u + 2 <= m.x1; u += n > 1 ? 5 : 99) for (let k = m.k0 + 3; k + 2 < m.k1; k += 6) c.light(u, Z(k), 2, 1, { well: 0, col: COLD, E, dead: r() < .2, flick: r() < .08, ...o }); };
      if (kind === 'lockers') { line('lockers', m, 2, 1, 1.9); for (let k = m.k0 + 4; k + 2 < m.k1; k += 6) for (let u = m.x0 + 2; u + 5 < m.x1; u += 6) put('bench', u, k, 4, 1, [0, 1], .45, 1); lit(2, .95); }
      else if (kind === 'canteen') { line('vending', m, 2, 2, 1.9, 2); for (let k = m.k0 + 4; k + 3 < m.k1; k += 5) for (let u = m.x0 + 2; u + 4 < m.x1; u += 6) { put('table', u, k, 4, 2, [0, 1], .75, 1); if (r() < .6) put('chair', u + 1, k + 2, 2, 2, [0, -1], .46); } lit(2, 1.05); }
      else if (kind === 'office') { line('files', m, 2, 1, 1.32); for (let k = m.k0 + 3; k + 4 < m.k1; k += 6) for (let u = m.x0 + 2; u + 4 < m.x1; u += 6) if (r() < .8 && put('desk', u, k, 4, 2, [0, 1], .8, 1)) put('chair', u + 1, k + 2, 2, 2, [0, -1], .46); lit(2, .95); }
      else if (kind === 'store') { line('shelf', m, 4, 1, 2); for (let t = 0; t < 12; t++) { const n = r.pick(['cartons', 'rollcage', 'cart']); put(n, r.int(m.x0 + 1, m.x1 - 4), r.int(m.k0 + 2, Math.max(m.k0 + 2, m.k1 - 3)), 2, n === 'cartons' ? 1 : 2, [0, 1], n === 'cartons' ? .84 : n === 'cart' ? 1 : 1.7, 1); } lit(1, 1); }
      else if (kind === 'rows') { for (let k = m.k0 + 1; k + 1 < m.k1; k += 2) for (let u = m.x0 + 1; u + 1 < m.x1; u += 2) put('case', u, k, 1, 1, [0, 1], .7); lit(1, 1.1, { dead: false }); }   // every case there was, stood up, in rows, looking one way
      else if (kind === 'interview') { const u = (m.x0 + m.x1 >> 1) - 1, k = (m.k0 + m.k1 >> 1) - 1; put('table', u - 1, k, 4, 2, [0, 1], .75); put('chair', u, k - 2, 2, 2, [0, 1], .46); put('chair', u, k + 2, 2, 2, [0, -1], .46); c.light(u, Z(k), 2, 2, { well: 0, col: DAY, E: 1, stay: true }); }
      else if (kind === 'briefing') { const s = m.door < m.k0 ? 1 : -1, wall = s > 0 ? m.k1 - 1 : m.k0; piece(c, 'videowall', [m.x0 + 2, Z(wall)], [m.x1 - 3, Z(wall)], [0, (back ? -1 : 1) * -s], base + .7, 1.6, null); for (let k = m.k0 + 3; k + 3 < m.k1; k += 3) for (let u = m.x0 + 2; u + 4 < m.x1; u += 5) put('chairs', u, k, 4, 1, [0, s], .45, 1); lit(2, .7); }
      else lit(1, .6, { dead: r() < .5 });
    }
    c.keep.fill(0);
    const tube = (x, k) => c.light(x, Z(k), 2, 1, { well: 0, col: COLD, E: 1.15, dead: r() < .16, flick: r() < .07 });
    for (let x = 6; x < 43; x += 8) { tube(x, C + 1); if (x > 6) tube(x, A + 1); }
    tube(link + 1, (A + wide + C) >> 1); tube(out.a, C + wide + 3);
    // a trolley left along the wall here and there; and what is not there: a line on the floor that goes round every corner, and stops
    for (let t = 0, n = 3; t < 30 && n; t++) if (put(r.pick(['rollcage', 'cart', 'cartons']), r.int(4, 40), r.pick([A, C]), 2, 1, [0, 1], .84)) n--;
    const q = C + 3.2, z = (k) => (back ? B + 1 - k : k); paint(c, 4, z(q), link + wide - .7, z(q), .09, YELLOW); paint(c, link + wide - .7, z(q), link + wide - .7, z(A + .7), .09, YELLOW); paint(c, link + wide - .7, z(A + .7), 40, z(A + .7), .09, YELLOW);
  },
};

// ------------------------------------------------------------------------------------------
// Jet bridges, joined end to end and side to side: nine places where one can turn, a tree of bridges between them and one or two more, so that they come
// back to where they were. There is no aircraft on any of them. Where one ends its door is shut, or there is glass, and the night
AIRSIDE.jetway = {
  H: () => 2.5,
  gen(c, r) {
    const { base } = c, W5 = 5, X = [3, 21, 40], ZS = [3, 20, 39];
    c.keep.fill(0); c.fillSolid(0, 0, B, B);
    const at = (n) => [X[n % 3], ZS[(n / 3) | 0]];
    const run = (a, b) => {   // from place a to place b, which are next to each other
      const [x0, z0] = at(Math.min(a, b)), [x1, z1] = at(Math.max(a, b)), ax = z0 === z1, len = ax ? x1 - x0 : z1 - z0;
      room(c, x0, z0, x1 + W5, z1 + W5, base + 2.5, STUDS, RIBBED, PLASTER);
      for (const t of [W5 + 1, len - 2, (len + W5) >> 1]) for (let j = 0; j < W5; j++) { const i = ax ? c.i(x0 + t, z0 + j) : c.i(x0 + j, z0 + t); c.C[i] = base + 2.36; c.wm[i] = STEEL; c.cm[i] = STEEL; }
      const m = (W5 + len) >> 1; for (const t of [m - 4, m + 3]) if (ax) tube(x0 + t, z0 + 2, 2, 1); else tube(x0 + 2, z0 + t, 1, 2);
    };
    const tube = (x, z, w, d) => c.light(x, z, w, d, { well: 0, col: COLD, E: 1.15, dead: r() < .17, flick: r() < .08 });
    // from the middle of the side with a gate: a tree, and then what closes it
    const from = c.ports.some((q) => q.side === 0) ? 3 : 5, near = (n) => [n % 3 && n - 1, n % 3 < 2 && n + 1, n > 2 && n - 3, n < 6 && n + 3].filter((v) => v !== false && v !== 0 || (v === 0 && (n === 1 || n === 3))), seen = new Set([from]), ends = new Map(), join = (a, b) => { run(a, b); for (const n of [a, b]) ends.set(n, (ends.get(n) || 0) + 1); done.add(Math.min(a, b) * 9 + Math.max(a, b)); }, done = new Set(), stack = [from], n = r.int(6, 9);
    while (stack.length && seen.size < n) {
      const a = stack.at(-1), to = near(a).filter((b) => !seen.has(b));
      if (!to.length || (stack.length > 2 && r() < .25)) { stack.pop(); if (!stack.length && to.length) stack.push(a); continue; }
      const b = r.pick(to); seen.add(b); join(a, b); stack.push(b);
    }
    // (a way to the other gate, if there is one)
    if (c.ports.length > 1 && !seen.has(8 - from)) { const a = seen.has(4) ? 4 : null; if (a === null) { join(from, 4); seen.add(4); } join(4, 8 - from); seen.add(8 - from); }
    for (let t = 0, k = r.int(1, 2); t < 30 && k; t++) { const a = r.pick([...seen]), b = r.pick(near(a)); if (seen.has(b) && !done.has(Math.min(a, b) * 9 + Math.max(a, b))) { join(a, b); k--; } }
    for (const m of seen) {
      const [x, z] = at(m), dead = (ends.get(m) || 0) < 2 && m !== from && !(c.ports.length > 1 && m === 8 - from);
      // where one turns: a drum a little wider than what comes into it, and lower
      for (let v = -1; v <= W5; v++) for (let u = -1; u <= W5; u++) { const e = u < 0 || v < 0 || u === W5 || v === W5; if (e && ((u < 0 || u === W5) && (v < 0 || v === W5))) continue; const i = c.i(x + u, z + v); if (e && c.F[i] < 5000) { c.C[i] = base + 2.3; c.wm[i] = STEEL; continue; } c.F[i] = base; c.C[i] = base + (e ? 2.3 : 2.5); c.fm[i] = STUDS; c.wm[i] = PANEL; c.cm[i] = e ? STEEL : PLASTER; }
      c.light(x + 2, z + 2, 1, 1, { well: 0, col: dead ? WARM : COLD, E: .7, dead: r() < .15 });
      if (!dead) continue;
      const w = near(m).find((b) => done.has(Math.min(m, b) * 9 + Math.max(m, b))), [a, b] = at(w), dx = Math.sign(x - a), dz = Math.sign(z - b);   // (on from where they came)
      if (r() < .6) for (let t = 0; t < W5; t++) c.wm[dx ? c.i(x + (dx > 0 ? W5 : -1), z + t) : c.i(x + t, z + (dz > 0 ? W5 : -1))] = NIGHT;
      else for (const t of [1, 2]) { const i = dx ? c.i(x + (dx > 0 ? W5 : -1), z + t) : c.i(x + t, z + (dz > 0 ? W5 : -1)); c.dd[i] |= dx < 0 ? 1 : dx > 0 ? 2 : dz < 0 ? 4 : 8; }
    }
    for (const q of c.ports) room(c, q.side ? 41 : 1, q.a, q.side ? B : 5, q.a + q.w, base + 2.5, STUDS, RIBBED, PLASTER);
  },
};
