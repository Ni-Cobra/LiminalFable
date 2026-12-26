// The hidden side of the airport (level 6): what the belts go through, and the rooms of whoever saw to them. It lies among the rooms of the terminal
// (terminal-rooms.js), behind plain doors. Nobody was ever meant to see any of it, so nothing here is as high, as bright or as clean.
//   sorting    behind a carousel: the belt that feeds it climbs over a loop that sorts nothing any more. The way in for whoever has just got here
//   stowage    what was never collected goes round and round, one ring inside another, and over the middle of them a belt ends in the air
//   staff      a corridor, low, with a room behind every door: lockers, a canteen, an interview, cases in rows
//   jetways    a gate like any other, open; and behind it jet bridges that lead to jet bridges, and back
// P: the room, as seen from its front (part.js)
import { hash } from './rng.js';
import { HIGH } from './belts.js';
import { lastSlide } from './arrival.js';
import { hollow, open, ways } from './terminal-rooms.js';
import { CARPET, PANEL, WHITE, RIBBED, STUDS, CONCRETE, STEEL, PLASTER, DARK, COLD, WARM, SODIUM, DAY, YELLOW, room, stand, solid, lamps, paint, belt, clearOf } from './airport-kit.js';

export const AIRSIDE = {};
const HALL = 6.8, UP = 3;                 // how high the sorting halls are, and how high up a belt goes to get over another (m)

// a door in the front wall that nobody was meant to use but those who worked there
function plain(P, r, q, u = null) {
  const a = Math.max(2, q.front.a + 1), b = Math.min(P.W - 4, q.front.b - 3), at = Math.max(a, Math.min(b, u ?? r.int(a, Math.max(a, b))));
  open(P, 'v0', at, at + 2, 2.2, q.front.way.h);
  return at;
}
// a steel box over the end of a belt: where what lies on it comes from
const hood = (P, u, v) => solid(P, u, v, u + 3, v + 2, 1.5, STEEL, STEEL);
// what a belt hangs in, over cell (u, v), across the way it goes there
const hang = (P, u, v, across) => P.piece('hanger', across ? [u - 1, v] : [u, v - 1], across ? [u + 1, v] : [u, v + 1], across ? [0, 1] : [1, 0], P.base + UP, HALL - UP, null);

// ------------------------------------------------------------------------------------------
// K: the room behind a carousel, which stands at u = `at` in the one in front; doors: where its walls are on a corridor. The belt goes out through v = 0
export function sorting(K, r, doors, at, start) {
  const { W, D, base } = K, far = at < W / 2 ? W - 5 : 5, s = Math.sign(far - at), room_ = Math.abs(far - at);
  hollow(K, HALL, CONCRETE, RIBBED, DARK);
  // a way out on foot, always, and by every side there is a corridor on
  const most = Math.max(...doors.map((o) => o.b - o.a));
  for (const o of doors) if (o.side !== 'v0' && (o.b - o.a >= 6 || o.b - o.a === most)) { const t = Math.round((Math.max(2, o.a) + Math.min((o.side[0] === 'u' ? D : W) - 2, o.b)) / 2) - 1; open(K, o.side, t, t + 2, 2.2, o.way.h); }
  const belts = [];
  if (start) {   // where they come down: out of the ceiling, once round, and along over the belt that takes them out
    belts.push(belt(K, [[at + .5, HIGH, D - 4], [at + .5, HIGH, -8]], .7, { every: 0 })); hood(K, at - 1, D - 5);
    const run = Math.min(8, (D - 22) / 2), v1 = D - 8 - run * 2, [x, z] = K.point(at + .5, v1), [dx, dz] = K.dir(0, -1), slide = lastSlide(x, base + 1.25, z, dx, dz, run, base + HALL);
    K.c.slides.push(slide);
    // the shaft it comes down, as wide as it goes round, and black
    const { c } = K, P = slide.pts, high = []; for (let q = 0; q < P.length; q += 3) if (P[q + 1] > base + HALL - 1.5) high.push([P[q], P[q + 2]]);
    const middle = (k) => (Math.min(...high.map((q) => q[k])) + Math.max(...high.map((q) => q[k]))) / 2, mx = middle(0), mz = middle(1), R = 2.62 + .5;
    for (let gz = Math.floor((mz - R) * 2); gz <= (mz + R) * 2; gz++) for (let gx = Math.floor((mx - R) * 2); gx <= (mx + R) * 2; gx++) {
      const i = c.i(gx - c.gx0, gz - c.gz0); if (Math.hypot((gx + .5) / 2 - mx, (gz + .5) / 2 - mz) < R && c.inb(gx - c.gx0, gz - c.gz0) && c.F[i] < 5000) { c.C[i] = P[1] + 1.6; c.wm[i] = DARK; }
    }
    K.markKeep(at - 9, v1 - 4, at + 10, D - 1);
    const [sx, sz] = K.point(at + .5, v1 - 3); K.c.spawn = { x: sx, z: sz, y: base + HIGH, yaw: Math.atan2(-dx, -dz) };
    for (const v of [v1 + 2, v1 + 10]) if (v < D - 9) K.piece('slidefoot', [at - 2, v], [at + 2, v], [0, 1], base, 1.2 + (v - v1) * .02, null);
  } else {
    belts.push(belt(K, [[far, HIGH, 5], [far, HIGH, 7], [far, UP, 20], [far, UP, D - 5], [at + .5, UP, D - 5], [at + .5, UP, D - 7], [at + .5, HIGH, D - 22], [at + .5, HIGH, -8]], .7, { every: 6.5, g0: r.range(0, 40) })); hood(K, far - 1, 3);
    hang(K, far, D - 9, true); if (room_ > 12) hang(K, Math.round((far + at) / 2), D - 5, false);
  }
  const a = at + s * (start ? 13 : 6), b = far - s * (start ? 1 : 6);
  if ((b - a) * s >= 6) {   // the loop, and in the middle of it, where nobody can have wanted to sit, a chair and a panel of buttons, with yellow lines round it
    const v0 = 6.5, v1 = D - (start ? 7.5 : 11.5), m = Math.round((a + b) / 2), n = Math.round((v0 + v1) / 2);
    belts.push(belt(K, [[a, HIGH, v0], [b, HIGH, v0], [b, HIGH, v1], [a, HIGH, v1]], r() < .8 || start ? .8 : 0, { loop: true, r: 1.5, kind: 'case', every: 1e3, g0: r.range(0, 30) }));
    for (const q of belts) clearOf(K.c, q);
    if (Math.abs(b - a) >= 12) { stand(K, 'control', m - 1, n - 2, 2, 1, [0, 1], 1.5); stand(K, 'chair', m - 1, n, 2, 2, [0, -1], .46); for (const [p, q, e, f] of [[-3, -5, 3, -5], [3, -5, 3, 4], [3, 4, -3, 4], [-3, 4, -3, -5]]) paint(K, m + p, n + q, m + e, n + f, .1, YELLOW); }
  } else for (const q of belts) clearOf(K.c, q);
  for (let k = 0; k < 34; k++) {
    const q = r(), u = r.int(2, W - 6), v = r.int(2, D - 6), turn = r() < .5, f = turn ? [0, 1] : [1, 0];
    if (q < .3) stand(K, 'dolly', u, v, turn ? 5 : 3, turn ? 3 : 5, f, .5, 1);
    else if (q < .5) stand(K, 'shelf', u, v, turn ? 6 : 2, turn ? 2 : 6, f, 2, 1);
    else if (q < .66) stand(K, 'cartons', u, v, 2, 1, [0, 1], .84, 1);
    else if (q < .8) stand(K, 'rollcage', u, v, 2, 2, f, 1.7, 1);
    else if (q < .92) stand(K, 'case', u, v, 1, 1, f, .7, 1);
    else stand(K, 'control', u, v, 2, 1, [0, turn ? 1 : -1], 1.5, 1);
  }
  for (let v = 8; v + 1 < D - 2; v += 13) lamps(K, r, 4, v, W - 3, v + 1, 12, 9, 6, 1, { dead: start ? .12 : .3, E: 1.5 });
  K.light(r.int(6, W - 8), D - 3, 1, 1, { well: 0, col: SODIUM, E: .35, stay: true, flick: false });
}

// ------------------------------------------------------------------------------------------
// What nobody came for. Two rings, one in the other and each the other way round, a case or two on them; and a belt from the front, which climbs
// over both and ends over a heap of the rest
AIRSIDE.stowage = (P, r, q) => {
  const { W, D, base, zd } = P;
  hollow(P, HALL, CONCRETE, RIBBED, DARK);
  const X = W - 7, mid = W >> 1; plain(P, r, q, r.int(3, W - 16)); ways(P, r, q, .8, [2, 2, 4]);
  const over = 3.6, end = Math.round((15.5 + D - 5) / 2), ring = (a, b, e, f, v, back, g0) => { const way = [[a, HIGH, b], [e, HIGH, b], [e, HIGH, f], [a, HIGH, f]]; return belt(P, back ? way.reverse() : way, v, { loop: true, r: 1.6, kind: 'case', every: 1e3, g0 }); };
  // (it goes over them first: whatever is under it is laid after it; so high that there is room under it for somebody on the heap)
  const b0 = belt(P, [[X, HIGH, 3], [X, HIGH, 4], [X, over, 18], [mid, over, 22], [mid, over, end]], .7, { every: 8, r: 1.4 }); hood(P, X - 1, 1);
  const rings = [ring(5.5, 15.5, W - 5.5, D - 4.5, .6, false, r.range(0, 60))];
  if (W >= 46 && D >= 46) rings.push(ring(14, 22.5, W - 14, D - 11, .45, true, r.range(0, 40)));
  clearOf(P.c, b0, 1.6); for (const b of rings) clearOf(P.c, b);
  hang(P, X, 19, true); hang(P, mid, Math.max(24, end - 2), true);
  // the heap: cases on cases, in steps that somebody who has come down with them can get off by
  const hz = end + 2, heaped = [];
  for (let v = -4; v <= 4; v++) for (let u = -5; u <= 5; u++) {
    const k = Math.hypot(u / 1.15, v) + .8 * (hash(zd.seed, u, v, 3) % 100 / 100), n = k < 1.6 ? 3 : k < 2.9 ? 2 : k < 4.1 ? 1 : 0, i = P.i(mid + u, hz + v);
    if (n && !P.keep[i]) { P.F[i] = base + .3 * n; P.fm[i] = CONCRETE; heaped.push([mid + u, hz + v, .3 * n]); }
  }
  for (const [u, v, h] of heaped) { P.markKeep(u, v, u + 1, v + 1); P.piece('cell', [u, v], [u, v], [0, 1], base, h, CONCRETE); }
  P.piece('caseheap', [mid - 5, hz - 4], [mid + 5, hz + 4], [0, 1], base, .9, null);
  // cages and shelves of it along the walls (and nothing under what hangs)
  clearOf(P.c, b0);
  for (let t = 0; t < 26; t++) {
    const k = r(), turn = r() < .5, u = r.pick([r.int(2, 3), r.int(W - 5, W - 4), r.int(3, W - 6)]), v = r.int(3, D - 6), f = turn ? [0, 1] : [1, 0];
    if (k < .45) stand(P, 'rollcage', u, v, 2, 2, f, 1.7); else if (k < .7) stand(P, 'case', u, v, 1, 1, f, .7); else stand(P, 'dolly', u, v, turn ? 5 : 3, turn ? 3 : 5, f, .5);
  }
  for (const v of [9, D - 8]) lamps(P, r, 5, v, W - 3, v + 1, 14, 9, 6, 1, { dead: .2, E: 1.7 });
  P.light(mid - 1, end + 1, 2, 1, { well: 0, col: COLD, E: 1.5, stay: true, flick: false }); P.light(mid + 4, end + 5, 2, 1, { well: 0, col: COLD, E: 1.1, stay: true, flick: false });
};

// ------------------------------------------------------------------------------------------
// One corridor across, or two with one between them, and rooms on every side
const LOW = 3;
AIRSIDE.staff = (P, r, q) => {
  const { W, D } = P, wide = 4, two = D >= 42, A = two ? r.int(11, 13) : r.int(8, Math.max(8, Math.min(14, D - 14))), C = two ? r.int(D - 16, D - 14) : A;
  const carve = (u0, v0, u1, v1, h = LOW, f = STUDS, w = PLASTER) => room(P, u0, v0, u1, v1, h, f, w, PLASTER);
  P.h = LOW;
  carve(1, A, W - 1, A + wide); if (two) carve(1, C, W - 1, C + wide);
  const link = r.int(8, W - 14); if (two) carve(link, A + wide, link + wide, C);
  const in_ = plain(P, r, q); carve(in_ - 1, 1, in_ + 3, A);
  const rooms = [], fill = (x0, x1, k0, k1, door) => { let x = x0; while (x1 - x >= 7) { let w = r.int(9, 15); if (x1 - x - w < 8) w = x1 - x; rooms.push({ x0: x, x1: x + w, k0, k1, door }); x += w + 1; } };
  fill(1, in_ - 2, 1, A - 1, A - 1); fill(in_ + 4, W - 1, 1, A - 1, A - 1); fill(1, W - 1, C + wide + 1, Math.min(D - 1, C + wide + 15), C + wide);
  if (two) for (const [a, b] of [[1, link - 1], [link + wide + 1, W - 1]]) fill(a, b, A + wide + 1, C - 1, r() < .5 ? C - 1 : A + wide);
  // the corridor may come out at its ends as well
  for (const o of q.doors) if (o.side[0] === 'u' && o.a < A && o.b > A + wide) open(P, o.side, A + 1, A + 3, 2.2, o.way.h);
  const put = (name, u, v, w, d, f, h, gap = 0) => stand(P, name, u, v, w, d, f, h, gap), line = (name, m, w, d, h, gap = 1) => { for (let u = m.x0 + 1; u + w < m.x1; u += w + (gap - 1)) put(name, u, m.door < m.k0 ? m.k1 - d : m.k0, w, d, [0, m.door < m.k0 ? -1 : 1], h); };
  for (const m of rooms) {
    const x = r() < .5 ? m.x0 + 1 : m.x1 - 3, w = m.x1 - m.x0, deep = m.k1 - m.k0;
    if (deep < 6 || r() < .16) { for (const u of [x, x + 1]) if (m.door < m.k0) P.door(u, m.k0 - 2, 0, 1); else P.door(u, m.k1 + 1, 0, -1); continue; }   // (then there is only wall, and a door in it that does not open)
    const kind = r.weighted([['lockers', 22], ['canteen', deep > 9 ? 18 : 0], ['office', 16], ['store', 16], ['rows', 16], ['interview', 12], ['briefing', deep > 9 ? 14 : 0], ['bare', 8]]);
    const f = kind === 'office' || kind === 'briefing' ? CARPET : kind === 'store' || kind === 'rows' ? CONCRETE : STUDS, down = m.door < m.k0;   // (down: its door is at its near side)
    carve(m.x0, m.k0, m.x1, m.k1, LOW, f, kind === 'canteen' ? WHITE : PLASTER);
    const wall = down ? m.k0 - 1 : m.k1; carve(x, wall, x + 2, wall + 1, 2.1, f);
    const inner = down ? m.k0 : m.k1 - 3; P.markKeep(x - 1, inner, x + 3, inner + 3);
    const bright = (n, E, o = {}) => { for (let u = m.x0 + (n > 1 ? 2 : (w >> 1) - 1); u + 2 <= m.x1; u += n > 1 ? 5 : 99) for (let v = m.k0 + 3; v + 2 < m.k1; v += 6) P.light(u, v, 2, 1, { well: 0, col: COLD, E, dead: r() < .2, flick: r() < .08, ...o }); };
    if (kind === 'lockers') { line('lockers', m, 2, 1, 1.9); for (let v = m.k0 + 4; v + 2 < m.k1; v += 6) for (let u = m.x0 + 2; u + 5 < m.x1; u += 6) put('bench', u, v, 4, 1, [0, 1], .45, 1); bright(2, .95); }
    else if (kind === 'canteen') { line('vending', m, 2, 2, 1.9, 2); for (let v = m.k0 + 4; v + 3 < m.k1; v += 5) for (let u = m.x0 + 2; u + 4 < m.x1; u += 6) { put('table', u, v, 4, 2, [0, 1], .75, 1); if (r() < .6) put('chair', u + 1, v + 2, 2, 2, [0, -1], .46); } bright(2, 1.05); }
    else if (kind === 'office') { line('files', m, 2, 1, 1.32); for (let v = m.k0 + 3; v + 4 < m.k1; v += 6) for (let u = m.x0 + 2; u + 4 < m.x1; u += 6) if (r() < .8 && put('desk', u, v, 4, 2, [0, 1], .8, 1)) put('chair', u + 1, v + 2, 2, 2, [0, -1], .46); bright(2, .95); }
    else if (kind === 'store') { line('shelf', m, 4, 1, 2); for (let t = 0; t < 12; t++) { const n = r.pick(['cartons', 'rollcage', 'cart']); put(n, r.int(m.x0 + 1, m.x1 - 4), r.int(m.k0 + 2, Math.max(m.k0 + 2, m.k1 - 3)), 2, n === 'cartons' ? 1 : 2, [0, 1], n === 'cartons' ? .84 : n === 'cart' ? 1 : 1.7, 1); } bright(1, 1); }
    else if (kind === 'rows') { for (let v = m.k0 + 1; v + 1 < m.k1; v += 2) for (let u = m.x0 + 1; u + 1 < m.x1; u += 2) put('case', u, v, 1, 1, [0, 1], .7); bright(1, 1.1, { dead: false }); }   // every case there was, stood up, in rows, looking one way
    else if (kind === 'interview') { const u = (m.x0 + m.x1 >> 1) - 1, v = (m.k0 + m.k1 >> 1) - 1; put('table', u - 1, v, 4, 2, [0, 1], .75); put('chair', u, v - 2, 2, 2, [0, 1], .46); put('chair', u, v + 2, 2, 2, [0, -1], .46); P.light(u, v, 2, 2, { well: 0, col: DAY, E: 1, stay: true }); }
    else if (kind === 'briefing') { const s = down ? 1 : -1, back = s > 0 ? m.k1 - 1 : m.k0; P.piece('videowall', [m.x0 + 2, back], [m.x1 - 3, back], [0, -s], P.base + .7, 1.6, null); for (let v = m.k0 + 3; v + 3 < m.k1; v += 3) for (let u = m.x0 + 2; u + 4 < m.x1; u += 5) put('chairs', u, v, 4, 1, [0, s], .45, 1); bright(2, .7); }
    else bright(1, .6, { dead: r() < .5 });
  }
  const tube = (u, v) => P.light(u, v, 2, 1, { well: 0, col: COLD, E: 1.15, dead: r() < .16, flick: r() < .07 });
  for (const k of two ? [A, C] : [A]) for (let u = 4; u < W - 4; u += 8) tube(u, k + 1);
  if (two) tube(link + 1, (A + wide + C) >> 1); tube(in_, A >> 1);
  // a trolley left along the wall here and there; and what is not there: a line on the floor that goes round every corner, and stops
  for (let t = 0, n = 3; t < 30 && n; t++) if (put(r.pick(['rollcage', 'cart', 'cartons']), r.int(4, W - 6), two ? r.pick([A, C]) : A, 2, 1, [0, 1], .84)) n--;
  if (two) { const c = C + 3.2, e = link + wide - .7; paint(P, 4, c, e, c, .09, YELLOW); paint(P, e, c, e, A + .7, .09, YELLOW); paint(P, e, A + .7, W - 8, A + .7, .09, YELLOW); } else { paint(P, in_ + 2.3, 1, in_ + 2.3, A + 3.2, .09, YELLOW); paint(P, in_ + 2.3, A + 3.2, W - 6, A + 3.2, .09, YELLOW); }
};

// ------------------------------------------------------------------------------------------
// Jet bridges, joined end to end and side to side: nine places where one can turn, a tree of bridges between them and one or two more, so that they come
// back to where they were. There is no aircraft on any of them. Where one ends its door is shut
AIRSIDE.jetways = (P, r, q) => {
  const { W, D, base } = P, N = 5, U = [2, (W - N) >> 1, W - N - 2], V = [5, (D - N + 3) >> 1, D - N - 2], at = (n) => [U[n % 3], V[(n / 3) | 0]];
  const tube = (u, v, w, d) => P.light(u, v, w, d, { well: 0, col: COLD, E: 1.15, dead: r() < .17, flick: r() < .08 });
  // the gate it is all behind: like any other, with its door open and nobody at it, and its sign out
  const from = [0, 1, 2].filter((n) => U[n] >= q.front.a && U[n] + N <= q.front.b), first = from.length ? r.pick(from) : 1, g = U[first];
  P.h = 2.5; for (let v = 1; v < V[0]; v++) for (let u = g; u < g + N; u++) room(P, u, v, u + 1, v + 1, 2.5, STUDS, RIBBED, PLASTER);
  open(P, 'v0', g, g + N, 2.5, q.front.way.h);
  P.piece('deadsign', [g - 1, -1], [g + N, -1], [0, -1], base, 3.05, null); stand(P, 'podium', g + (g > W / 2 ? -5 : N + 2), -5, 3, 2, [0, -1], 1.1);
  const run = (a, b) => {   // from place a to place b, which are next to each other
    const [u0, v0] = at(Math.min(a, b)), [u1, v1] = at(Math.max(a, b)), ax = v0 === v1, len = ax ? u1 - u0 : v1 - v0;
    room(P, u0, v0, u1 + N, v1 + N, 2.5, STUDS, RIBBED, PLASTER);
    for (const t of [N + 1, len - 2, (len + N) >> 1]) for (let j = 0; j < N; j++) { const i = ax ? P.i(u0 + t, v0 + j) : P.i(u0 + j, v0 + t); P.C[i] = base + 2.36; P.wm[i] = STEEL; P.cm[i] = STEEL; }
    const m = (N + len) >> 1; for (const t of len > 17 ? [m - 4, m + 3] : [m - 2]) if (ax) tube(u0 + t, v0 + 2, 2, 1); else tube(u0 + 2, v0 + t, 1, 2);
  };
  const near = (n) => [n % 3 > 0 && n - 1, n % 3 < 2 && n + 1, n > 2 && n - 3, n < 6 && n + 3].filter((v) => v !== false), seen = new Set([first]), ends = new Map(), done = new Set(), stack = [first], most = r.int(6, 9), key = (a, b) => Math.min(a, b) * 9 + Math.max(a, b);
  const join = (a, b) => { run(a, b); for (const n of [a, b]) ends.set(n, (ends.get(n) || 0) + 1); done.add(key(a, b)); };
  while (stack.length && seen.size < most) {
    const a = stack.at(-1), to = near(a).filter((b) => !seen.has(b));
    if (!to.length || (stack.length > 2 && r() < .25)) { stack.pop(); if (!stack.length && to.length) stack.push(a); continue; }
    const b = r.pick(to); seen.add(b); join(a, b); stack.push(b);
  }
  for (let t = 0, k = r.int(1, 2); t < 30 && k; t++) { const a = r.pick([...seen]), b = r.pick(near(a)); if (seen.has(b) && !done.has(key(a, b))) { join(a, b); k--; } }
  for (const m of seen) {
    const [u, v] = at(m), end = (ends.get(m) || 0) < 2 && m !== first;
    // where one turns: a drum a little wider than what comes into it, and lower
    for (let b = -1; b <= N; b++) for (let a = -1; a <= N; a++) {
      const e = a < 0 || b < 0 || a === N || b === N, i = P.i(u + a, v + b);
      if (e && ((a < 0 || a === N) && (b < 0 || b === N))) continue;
      if (e && P.F[i] < 5000) { P.C[i] = base + 2.3; P.wm[i] = STEEL; continue; }
      if (e && (u + a < 1 || v + b < 1 || u + a > W - 2 || v + b > D - 2)) continue;
      P.single(u + a, v + b, base, base + (e ? 2.3 : 2.5)); P.fm[i] = STUDS; P.wm[i] = PANEL; P.cm[i] = e ? STEEL : PLASTER;
    }
    P.light(u + 2, v + 2, 1, 1, { well: 0, col: end ? WARM : COLD, E: .7, dead: r() < .15 });
    if (!end) continue;
    const w = near(m).find((b) => done.has(key(m, b))), [a, b] = at(w), du = Math.sign(u - a), dv = Math.sign(v - b);   // (on from where they came)
    let e = N; while (e < N + 3 && !P.sol(u + (du ? (du > 0 ? e : N - 1 - e) : 1), v + (dv ? (dv > 0 ? e : N - 1 - e) : 1))) e++;
    for (const t of [1, 2]) P.door(u + (du ? (du > 0 ? e - 1 : N - e) : t), v + (dv ? (dv > 0 ? e - 1 : N - e) : t), du, dv);
  }
};
