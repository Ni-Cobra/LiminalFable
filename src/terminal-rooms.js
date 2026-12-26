// The rooms of the terminal (arch-terminal.js), each seen from the corridor it is on: u along its front, v into it, its wall all round one cell thick.
// q: the rectangle it is: `front` { a, b, way } the stretch of its front that is on a corridor, `doors` the same for its other sides
//
// A kind is an entry in ROOMS: `fits(W, D, q)`, how likely it is (0: never), and `build(P, r, q)`. It opens itself to its front with `front` and to
// the rest with `ways`; what stands in it keeps clear of what those reserve. Its walls are dressed after it (terminal-walls.js) unless it is `bare`. No room is there for anything to be done in it.
import { stand, solid, room, lamps, skylight, belt, clearOf, STONE, CARPET, PANEL, SLATS, TILED, STUDS, WEAVE, STEEL, PLASTER, DARK, SKY, COLD, WARM, HIGHEST } from './airport-kit.js';
import { HIGH, MOUTH } from './belts.js';
import { AIRSIDE, sorting } from './arch-airside.js';
import { dress } from './terminal-walls.js';
import { loops } from './airport-loops.js';
import { hash, makeRng } from './rng.js';

// The room q as somebody sees it who comes in from the corridor it is on: from the side with the most of a front to it
const TURN = { v0: { v0: 'v0', v1: 'v1', u0: 'u0', u1: 'u1' }, v1: { v0: 'v1', v1: 'v0', u0: 'u0', u1: 'u1' }, u0: { v0: 'u0', v1: 'u1', u0: 'v0', u1: 'v1' }, u1: { v0: 'u0', v1: 'u1', u1: 'v0', u0: 'v1' } };
export function view(T, q) {
  const worth = (o) => (o.b - o.a) * (o.way.rank < 2 ? 1.5 : 1), { side } = q.opens.reduce((a, b) => (worth(b) > worth(a) ? b : a));
  const all = seenFrom(q, side);
  q.front = all.find((o) => o.side === 'v0'); q.doors = all.filter((o) => o.side !== 'v0');
  return T.part(q.u0, q.v0, q.u1, q.v1, side);
}
// where it is on a corridor, as seen from side `from` of it
function seenFrom(q, from) {
  const D = from[0] === 'v' ? q.v1 - q.v0 : q.u1 - q.u0;
  return q.opens.map((o) => {
    const side = TURN[from][o.side], c = o.side[0] === 'v' ? q.u0 : q.v0, back = side[0] === 'u' && from[1] === '1';   // (counted from the front, which may be the far end)
    return { side, a: back ? D - (o.b - c) : o.a - c, b: back ? D - (o.a - c) : o.b - c, way: o.way };
  });
}

// ---- walls and ways in
// The room itself, taken out of the solid. h: its ceiling (HIGHEST: it is under the great roof)
export function hollow(P, h, f, w, c = h === HIGHEST ? SKY : PLASTER) { room(P, 1, 1, P.W - 1, P.D - 1, h, f, w, c); P.h = h; P.fl = f; }
// An opening in the wall on `side`, from a to b, h high (no higher than either side of it)
export function open(P, side, a, b, h, wayH) {
  const top = Math.min(h, P.h, wayH);
  for (let t = a; t < b; t++) {
    const [u, v, x, y] = side === 'v0' ? [t, 0, t, 1] : side === 'v1' ? [t, P.D - 1, t, P.D - 2] : side === 'u0' ? [0, t, 1, t] : [P.W - 1, t, P.W - 2, t];
    if (!P.inb(u, v)) continue;
    const i = P.i(u, v), j = P.i(x, y);
    P.single(u, v, P.base, P.base + top); P.fm[i] = P.fm[j]; P.wm[i] = P.wm[j]; P.cm[i] = top === HIGHEST ? SKY : PLASTER;
  }
  const [k, l] = [4, 1];
  if (side === 'v0') P.markKeep(a - l, -2, b + l, k); else if (side === 'v1') P.markKeep(a - l, P.D - k, b + l, P.D + 2); else if (side === 'u0') P.markKeep(-2, a - l, k, b + l); else P.markKeep(P.W - k, a - l, P.W + 2, b + l);
}
// A wall that stops short: h high along the front from a to b, with the roof over both sides of it going on
function low(P, a, b, h, side = P.wm[P.i(a, 1)]) { for (let u = a; u < b; u++) if (P.inb(u, 0)) { const i = P.i(u, 0); P.single(u, 0, P.base + h, P.base + HIGHEST); P.fm[i] = h < 1.5 ? STEEL : PLASTER; P.wm[i] = side; P.cm[i] = SKY; } }
// What there is between a room and its corridor. how: 'low' to look over, 'short' of the roof, 'piers' and nothing between them, 'mouth' one way in
export function front(P, r, q, how) {
  const { a, b, way } = q.front, x0 = Math.max(1, a), x1 = Math.min(P.W - 1, b), n = x1 - x0, roof = P.h === HIGHEST && way.open;
  if (!roof && (how === 'low' || how === 'short')) how = r() < .6 ? 'piers' : 'mouth';
  if (n < 14) how = 'mouth';
  if (how === 'mouth') { const w = Math.min(n, r.pick([6, 8, 10, 14])), s = x0 + r.int(0, n - w); open(P, 'v0', s, s + w, r.pick([2.7, 3.2, 4]), way.h); return how; }
  if (how === 'piers') { const gap = r.pick([7, 9, 11]); for (let u = x0; u < x1; u += gap + 2) open(P, 'v0', u, Math.min(x1, u + gap), HIGHEST, way.h); return how; }
  low(P, x0, x1, how === 'low' ? 1.2 : r.pick([3, 3.6, 4.6]), how === 'low' ? PANEL : undefined);
  const m = n > 30 ? 2 : 1; for (let k = 0; k < m; k++) { const w = r.pick([5, 6, 8]), l = n / m | 0, s = x0 + k * l + r.int(0, Math.max(0, l - w)); open(P, 'v0', s, s + w, HIGHEST, way.h); }
  return how;
}
// ... and to the corridors on its other sides: one way in on each, or not, but never none at all if there must be one
export function ways(P, r, q, p = .6, w = [4, 6, 8]) {
  for (const o of q.doors) if (r() < p) { const n = Math.min(r.pick(w), o.b - o.a - 2), s = r.int(Math.max(1, o.a + 1), Math.max(1, Math.min((o.side[0] === 'u' ? P.D : P.W) - 1, o.b - 1) - n)); if (n >= 3) open(P, o.side, s, s + n, r.pick([2.4, 2.7, 3.2]), o.way.h); }
}
// light: that of the great roof, or lamps in rows
function lit(P, r, E = 1, o = {}) {
  if (P.h === HIGHEST) skylight(P, 0, 0, P.W, P.D, E);
  else if (P.h > 4) lamps(P, r, 3 + (P.W - 6) % 9 / 2 | 0, 3, P.W - 2, P.D - 2, 9, 9, 6, 1, { dead: .1, E, ...o });
  else lamps(P, r, 3 + (P.W - 5) % 7 / 2 | 0, 3, P.W - 2, P.D - 2, 7, 7, 2, 2, { dead: .1, E: .9 * E, ...o });
}
const roofOf = (r, q, p = .5) => (q.front.way.open && r() < p ? HIGHEST : r.pick([3.6, 4.4, 5.2]));
const ceil = (h) => (h === HIGHEST ? SKY : h > 4 ? SLATS : PLASTER);

// ---- what was left about in them
// its own dice, so that what else a room is stays as it was
const dice = (P, q, salt) => makeRng(hash(P.c.zd.seed, q.u0, q.v0, salt));
// `count` of a thing, wherever there is room for it between `v0` and `v1` (w x d cells, h high; `turns`: it may lie along the room as well as across)
function leave(P, r, name, count, w, d, h, turns = true, v0 = 2, v1 = P.D - 2) {
  for (let t = 0; count > 0 && t < 30; t++) {
    const turn = turns && r() < .5, a = turn ? d : w, b = turn ? w : d, u = r.int(2, Math.max(2, P.W - 2 - a)), v = r.int(v0, Math.max(v0, v1 - b));
    if (stand(P, name, u, v, a, b, turn ? [r() < .5 ? 1 : -1, 0] : [0, r() < .5 ? 1 : -1], h, 1)) count--;
  }
}

// ---- the kinds
export const ROOMS = {
  // where people waited to be let out. Every seat faces the gates; none of them is open, and where there was a view of what they were waiting for the blinds are down
  lounge: {
    fits: (W, D) => (W >= 20 && D >= 18 ? 26 : 0),
    build(P, r, q) {
      const { W, D } = P, h = roofOf(r, q), fl = r() < .6 ? CARPET : WEAVE;
      hollow(P, h, fl, PANEL, ceil(h)); front(P, r, q, r.pick(['low', 'low', 'short', 'piers', 'piers'])); ways(P, r, q, .8);
      gates(P, r);
      const every = r.pick([4, 4, 5]), back = r() < .5, d = dice(P, q, 3501), lies = d.int(0, 3);   // (1: benches with arms; 2: seats that face one another)
      const seats = lies === 1 ? 'airbench' : 'gateseats';
      for (let v = 5; v < D - 9; v += back && ((v - 5) / every | 0) & 1 ? 2 : every) for (let u = 4; u + 6 < W - 2;) { const w = r.pick([6, 6, 8]); if (u + w < W - 2 && r() < .88) stand(P, seats, u, v, w, 1, [0, lies === 2 && ((v - 5) / every | 0) & 1 ? -1 : 1], .45, 1); u += w + r.int(2, 4); }
      leave(P, d, 'airpost', d.int(1, 5), 1, 1, 1.25, false, 3, D - 6);
      leave(P, d, 'airbin', d.int(1, 3), 1, 1, .85, false);
      if (d() < .25) leave(P, d, 'airmats', 1, 3, 1, 1.5);
      if (d() < .2) leave(P, d, 'airchair', 1, 2, 2, .95);
      if (d() < .2) leave(P, d, 'airfount', 1, 1, 1, .9, false);
      if (r() < .4) stand(P, 'planter', r.int(3, W - 8), 3, 4, 4, [0, 1], .7);
      if (h > 4 && r() < .5) board(P, r, W >> 1, 3);
      lit(P, r, r.pick([.8, 1, 1]));
    },
  },
  checkin: {
    fits: (W, D) => (W >= 28 && D >= 24 ? 13 : 0),
    build(P, r, q) {
      const { W, D } = P, h = roofOf(r, q, .7);
      hollow(P, h, STONE, PANEL, ceil(h)); front(P, r, q, r.pick(['low', 'short', 'piers', 'piers'])); ways(P, r, q, .85);
      // a row of desks, behind them a belt, and at the end of it a machine it goes through
      const m = D - 4.5, x = r() < .5 ? 0 : 1, X = (u) => (x ? W - u : u), a = Math.min(X(W - 11), X(W - 5)), b = belt(P, [[X(4), HIGH, m], [X(W - 3), HIGH, m]], .7, { every: 6.5, g0: r.range(0, 60) });
      solid(P, a, D - 7, a + 6, D - 2, 2.4, STEEL, STEEL); clearOf(P.c, b);
      for (let u = 5; u + 4 < W - 13; u += 6) { const k = x ? W - u - 4 : u; if (stand(P, 'checkdesk', k, D - 10, 4, 2, [0, -1], 1.1)) P.piece('deskboard', [k, D - 9], [k + 3, D - 9], [0, -1], P.base, 2.9, null); }
      // a maze of ropes before them: back and forth, with nobody in it
      if (r() < .8) for (let v = 6, j = 0; v < D - 14; v += 4, j++) for (let u = 5 + (j & 1 ? 4 : 0); u + 6 <= W - 8 + (j & 1 ? 4 : 0); u += 6) stand(P, 'ropes', u, v, 6, 1, [0, 1], .95);
      const d = dice(P, q, 3502);
      leave(P, d, 'airscale', d.int(1, 3), 2, 2, 1.3, true, D - 15, D - 10);
      leave(P, d, 'airwrap', d.int(0, 2), 3, 3, 2);
      leave(P, d, 'airbin', d.int(1, 2), 1, 1, .85, false);
      if (d() < .4) leave(P, d, 'airchair', d.int(1, 3), 2, 2, .95);
      lit(P, r);
    },
  },
  security: {
    fits: (W, D) => (W >= 24 && D >= 32 ? 9 : 0),
    build(P, r, q) {
      const { W, D, base } = P, h = roofOf(r, q, .5), m = (D >> 1) + r.int(-2, 3);
      hollow(P, h, STONE, PANEL, ceil(h)); front(P, r, q, r.pick(['piers', 'mouth', 'short'])); ways(P, r, q, 1);
      // a wall across that is only as high as a room; at every lane a belt through a hole in it, and an arch to walk through
      for (let u = 1; u < W - 1; u++) if (!P.anyKeep(u, m, u + 1, m + 3)) solid(P, u, m, u + 1, m + 3, Math.min(2.8, h), PANEL);
      const roofs = (u, v, top, to, f) => (h - to > .5 ? P.column(u, v, [[base, base + top, f], [base + to, base + h, { f: STEEL, w: PANEL, c: ceil(h) }]]) : P.column(u, v, [[base, base + top, f]]));
      let n = 0;
      for (let u = 3 + ((W - 6) % 10 >> 1); u + 8 < W; u += 10) {
        if (P.anyKeep(u - 1, m - 9, u + 9, m + 11)) continue;
        n++;
        belt(P, [[u + 1.5, HIGH, m - 6], [u + 1.5, HIGH, m + 9]], r() < .8 ? .35 : 0, { every: 2.2, kind: 'tray', r: 1 });
        P.piece('scanner', [u, m - 2], [u + 2, m + 4], [0, 1], base, 1.75, null);
        for (const v of [m - 2, m - 1, m + 3, m + 4]) for (let k = u; k < u + 3; k++) roofs(k, v, HIGH + MOUTH, 1.75, { f: STONE, w: STEEL, c: DARK });
        for (let v = m; v < m + 3; v++) for (let k = u + 4; k < u + 7; k++) roofs(k, v, 2.3, 2.8, { f: STONE, w: STEEL, c: PLASTER });
        P.piece('detector', [u + 4, m + 1], [u + 6, m + 1], [0, 1], base, 2.3, null);
        for (const v of [m - 8, m + 9]) {   // where the trays come from and where they go: a steel box over the end of the belt
          P.piece('traybox', [u, v], [u + 2, v + 1], [0, 1], base, 1.05, STONE);
          for (let b = v; b < v + 2; b++) for (let k = u; k < u + 3; k++) { const i = P.i(k, b); P.F[i] = base + 1.05; P.fm[i] = STEEL; }
        }
      }
      if (!n) for (let v = m; v < m + 3; v++) for (let u = W >> 1; u < (W >> 1) + 4; u++) P.F[P.i(u, v)] = base, P.fm[P.i(u, v)] = STONE;
      for (let u = 4; u + 6 < W - 2; u += 8) stand(P, 'ropes', u, 5, 6, 1, [0, 1], .95);
      for (let u = 4; u + 4 < W - 2; u += 9) if (r() < .7) stand(P, 'bench', u, D - 3, 4, 1, [0, -1], .45, 1);
      const d = dice(P, q, 3503);
      leave(P, d, 'airbin', d.int(2, 4), 1, 1, .85, false, 3, m - 8);
      if (d() < .35) leave(P, d, 'airchair', d.int(1, 2), 2, 2, .95);
      lit(P, r);
    },
  },
  reclaim: {
    fits: (W, D) => (W >= 28 && D >= 30 ? 10 : 0),
    build(P, r, q) { reclaim(P, r, q, null); },
  },
  // shops, a row of them, with roofs of their own. Some have left their lights on; some have let their shutter down, not always all the way
  shops: {
    bare: true,
    fits: (W, D) => (D >= 10 && W >= 10 ? (D < 24 ? 26 : 9) : 0),
    build(P, r, q) {
      const { W } = P, D = Math.min(P.D, r.int(12, 20)), { a, b, way } = q.front;
      for (let u = Math.max(0, a); u + 8 <= Math.min(W, b);) {
        let w = r.int(9, 17); if (Math.min(W, b) - u - w < 8) w = Math.min(W, b) - u;
        shop(P, r, u, w, D, way); u += w;
      }
      // (often the whole row is a box that stands in the hall: the roof goes on over it)
      if (way.open && r() < .6) boxed(P, Math.max(0, a), Math.min(W, b), D, 4.2);
    },
  },
  // too much room, and one thing in it. Or not even that
  hall: {
    fits: (W, D, q) => (W >= 26 && D >= 24 && q.front.way.open ? 13 : 0),
    build(P, r, q) {
      const { W, D, base } = P;
      hollow(P, HIGHEST, r() < .75 ? STONE : CARPET, PANEL); front(P, r, q, r.pick(['piers', 'piers', 'short', 'low'])); ways(P, r, q, .9, [6, 8, 10]);
      const m = W >> 1, k = r();
      if (k < .4 && W >= 32) {   // a board as wide as a street that turns over to nothing, and rows of seats to watch it from
        const w = Math.min(26, W - 8), u = m - (w >> 1), v = D - 7;
        P.piece('bigboard', [u, v], [u + w - 1, v], [0, -1], base, 6.4, null);
        for (const x of [u, u + w - 1]) { const i = P.i(x, v); P.F[i] = base + 1.2; P.fm[i] = STEEL; }
        for (let y = D - 14; y > 5; y -= 4) for (let x = 4; x + 8 < W - 2; x += 10) stand(P, 'gateseats', x, y, 8, 1, [0, 1], .45, 1);
      } else if (k < .46) { const n = Math.min(W - 12, 22); stand(P, 'trolleys', (W - n) >> 1, D >> 1, n, 2, [0, 1], .95); }   // one row of trolleys, as long as a bus
      else if (k < .5) { stand(P, 'airscrub', m - 1, D >> 1, 2, 3, [0, -1], 1.05); }
      else if (k < .62) for (let y = 7; y + 4 < D - 4; y += 11) for (let x = 6; x + 3 < W - 4; x += 12) solid(P, x, y, x + 3, y + 3, 1e4, PANEL);   // piers
      else if (k < .76) stand(P, 'gateseats', m - 4, D >> 1, 8, 1, [0, -1], .45);
      else if (k < .86) stand(P, 'trolleys', m, D >> 1, 5, 2, [1, 0], .95);
      else for (const x of [6, W - 10]) for (const y of [6, D - 10]) stand(P, 'planter', x, y, 4, 4, [0, 1], .7);
      const d = dice(P, q, 3504);
      if (d() < .5) leave(P, d, d.pick(['airbin', 'airpost']), d.int(1, 3), 1, 1, 1.25, false);
      lit(P, r, r.pick([.7, 1]));
    },
  },
  // tiled to the ceiling, lower than anything else: a row of basins with nothing over them, cubicles, their doors all shut or all open
  washroom: {
    bare: true,
    fits: (W, D) => (W >= 14 && D >= 12 ? 9 : 0),
    build(P, r, q) {
      const { a, b, way } = q.front, D = Math.min(P.D, 20), W = Math.min(P.W, r.int(18, 30)), s = Math.max(a, 0) + r.int(0, Math.max(0, Math.min(b, P.W) - Math.max(a, 0) - W)), R = P.part(s, 0, Math.min(s + W, P.W), D);
      // (white sheet instead of tile in some, and in most a band of another colour round them)
      const d = dice(P, q, 3505), tint = d.int(0, 6), walls = d() < .25 ? PANEL : TILED;
      hollow(R, 2.6, STUDS, walls);
      // (in, and round a corner. If there is room for it at both ends, and it has two doors: nobody has to come out the way they went in)
      const both = R.W >= 18, lt = both || r() < .5 ? 1 : R.W - 5, gap = (u) => (u >= lt && u < lt + 4) || (both && u >= R.W - 5);
      room(R, 1, 1, R.W - 1, 5, 2.6, STUDS, walls, PLASTER);
      for (let u = 1; u < R.W - 1; u++) if (!gap(u)) R.setSolid(u, 5);
      const m = R.W >> 1; for (const d of both ? [m - 5, m + 1] : [lt === 1 ? R.W - 6 : 2]) { const at = Math.max(1, Math.min(R.W - 5, d)); open(R, 'v0', at, at + 4, 2.3, way.h); }
      for (let u = lt === 1 ? 6 : 2; u + 2 < (lt === 1 && !both ? R.W - 1 : R.W - 5); u += 2) stand(R, 'basin', u, 6, 2, 1, [0, 1], .85);
      for (let u = 1; u + 3 <= R.W - 1; u += 3) if (D >= 13) stand(R, 'cubicle', u, D - 4, 3, 3, [0, -1], 2);
      if (tint < 5) for (const [v, f] of [[1, 1], [D - 2, -1]]) for (let u = 2, a = -1; u < R.W; u++) {
        const on = u < R.W - 1 && R.sol(u, v - f) && !R.sol(u, v) && R.C[R.i(u, v)] - R.base > 1.8;
        if (on && a < 0) a = u;
        if (!on && a >= 0) { if (u - a > 2) R.piece('airband' + tint, [a, v], [u - 1, v], [0, f], R.base + 1.4, .24, null); a = -1; }
      }
      leave(R, d, 'airbin', d.int(0, 2), 1, 1, .85, false, 6, D - 5);
      if (d() < .12) leave(R, d, 'airscrub', 1, 2, 3, 1.05, false, 6, D - 4);
      lamps(R, r, 3, 3, R.W - 2, 5, 6, 4, 2, 1, { dead: .15, E: .9 }); lamps(R, r, 3, 8, R.W - 2, D - 5, 6, 5, 2, 1, { dead: .25, flick: .12, E: .9 });
    },
  },
  // the hidden side of it (arch-airside.js): behind a plain door
  staff: { bare: true, fits: (W, D) => (W >= 22 && D >= 22 ? 13 : 0), build(P, r, q) { AIRSIDE.staff(P, r, q); } },
  stowage: { bare: true, fits: (W, D) => (W >= 38 && D >= 36 ? 9 : 0), build(P, r, q) { AIRSIDE.stowage(P, r, q); } },
  jetways: { bare: true, fits: (W, D) => (W >= 34 && D >= 34 ? 7 : 0), build(P, r, q) { AIRSIDE.jetways(P, r, q); } },
  // nothing at all: it is wall
  shut: { bare: true, fits: (W, D) => (W * D > 1500 ? 2 : 9), build() {} },
};
// (never the same twice running)
export function pick(P, r, q) {
  const made = P.c.made || (P.c.made = []), list = Object.entries(ROOMS).map(([name, k]) => [name, k.fits(P.W, P.D, q) * (made.at(-1) === name ? 0 : made.includes(name) ? .45 : 1)]).filter((k) => k[1] > 0);
  const name = list.length ? r.weighted(list) : 'shut';
  made.push(name);
  const { bare = false, build } = ROOMS[name];
  build(P, r, q);
  if (P.h && !bare) q.room = P;
}

// ---- pieces of them
// Once all of them stand: doors from one into the next, wherever there is floor on both sides of the walls between them, so that a room is seldom the end of a way
// (whoever is run after must have somewhere to run); and then what is on their walls (but for the one that some do themselves: `P.own`)
export function join(T, r, rooms) {
  const free = (u, v) => { const i = T.i(u, v); return T.F[i] === T.base && T.C[i] > T.base + 2.5 && !T.keep[i]; };
  for (const a of rooms) for (const b of rooms) if (a.room && b.room) for (const x of [0, 1]) {
    // (along the wall between them: t; across it: from two cells this side of it to two on the other)
    const at = (t, k) => (x ? [t, a.v1 + k] : [a.u1 + k, t]), wall = x ? a.v1 === b.v0 : a.u1 === b.u0, lo = Math.max(x ? a.u0 : a.v0, x ? b.u0 : b.v0) + 2, hi = Math.min(x ? a.u1 : a.v1, x ? b.u1 : b.v1) - 2;
    if (!wall || hi - lo < 8 || r() < .3) continue;
    const w = r.pick([3, 4, 4, 6]);
    for (let go = 0; go < 12; go++) {
      const t0 = r.int(lo, hi - w); let ok = true;
      for (let t = t0 - 1; t <= t0 + w && ok; t++) for (const k of [-4, -3, -2, 1, 2, 3]) if (!free(...at(t, k))) { ok = false; break; }
      if (!ok) continue;
      for (let t = t0; t < t0 + w; t++) for (const k of [-1, 0]) { const [u, v] = at(t, k), i = T.i(u, v), j = T.i(...at(t, k ? -2 : 1)); T.single(u, v, T.base, T.base + 2.5); T.fm[i] = T.fm[j]; T.wm[i] = T.wm[j]; T.cm[i] = PLASTER; }
      const [p, q] = [at(t0 - 1, -4), at(t0 + w, 3)]; T.markKeep(Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]) + 1, Math.max(p[1], q[1]) + 1);
      break;
    }
  }
  loops(T, r);
  for (const { room: P } of rooms) if (P && P.h > 3.3) dress(P, r, { u0: 1, v0: 1, u1: P.W - 1, v1: P.D - 1 }, P.h, ['v0', 'u0', 'u1', ...(P.own ? [] : ['v1'])], .6);
}
// Along the far wall: gates, shut, their signs out, a desk before each, and between them tall blinds with something pale behind them
function gates(P, r) {
  P.own = true;
  const { W, D, base } = P, n = Math.max(1, (W - 6) / 18 | 0), w = (W - 2) / n;
  const clear = (a, k) => { for (let u = a; u < a + k; u++) if (!P.inb(u, D - 2) || !P.sol(u, D - 1) || P.keep[P.i(u, D - 2)]) return false; return true; };
  const blinds = (a, e) => { for (let u = a; u + 4 <= e; u += 6) { const k = Math.min(6, e - u); if (k >= 4 && clear(u, k)) P.piece(r() < .1 ? 'blindgap' : 'blindwall', [u, D - 2], [u + k - 1, D - 2], [0, -1], base + .5, Math.min(3.4, P.h - .8), null); } };
  let at = 2;
  for (let k = 0; k < n; k++) {
    const g = Math.round(1 + (k + .5) * w) - 3 + r.int(-3, 3);
    if (!clear(g, 6)) continue;
    P.piece('deadsign', [g, D - 2], [g + 5, D - 2], [0, -1], base, 3.05, null); P.piece('flushdoor', [g + 1, D - 2], [g + 4, D - 2], [0, -1], base, 2.2, null);
    if (r() < .85) stand(P, 'podium', g + (r() < .5 ? -4 : 7), D - 6, 3, 2, [0, -1], 1.1, 1);
    blinds(at, g - 1); at = g + 7;
  }
  blinds(at, W - 2);
}
function board(P, r, u, v) { if (u - 5 > 1 && u + 5 < P.W - 1) P.piece('flapboard', [u - 5, v], [u + 4, v], [0, 1], P.base, Math.min(P.h, 5.4), null); if (P.h === HIGHEST && u - 5 > 1 && u + 5 < P.W - 1) P.piece('boardposts', [u - 5, v], [u + 4, v], [0, 1], P.base, 5.4, null); }
// What stands in columns a to b, D deep, gets a roof of its own at height h, and over that the great one
function boxed(P, a, b, D, h) {
  const { base } = P;
  for (let v = 0; v < D; v++) for (let u = a; u < b; u++) if (P.inb(u, v)) {
    const i = P.i(u, v);
    if (P.F[i] > 5000) { P.single(u, v, base + h, base + HIGHEST); P.fm[i] = PLASTER; P.wm[i] = PANEL; P.cm[i] = SKY; }
    else { P.F2[i] = base + h; P.C2[i] = base + HIGHEST; P.fm2[i] = PLASTER; P.wm2[i] = PANEL; P.cm2[i] = SKY; }
  }
}
// a shop, w cells of the front from u, D deep
function shop(P, r, u, w, D, way) {
  const { base } = P, k = r(), h = Math.min(way.h, 3.2), f = r.pick([STONE, CARPET, WEAVE, STUDS]), shutter = k < .3, half = k < .42, dark = k > .8;
  P.piece('fascia', [u + 1, -1], [u + w - 2, -1], [0, -1], base, Math.min(way.h, 3.7) - .02, null);
  for (let x = u; x < u + w; x++) if (P.inb(x, -1)) P.c.own.add(P.i(x, -1));
  if (shutter) { P.piece('shutter', [u + 1, -1], [u + w - 2, -1], [0, -1], base, 2.6, null); return; }
  const S = P.part(u, 0, u + w, D); hollow(S, h, f, r.pick([PANEL, PLASTER])); open(S, 'v0', 1, w - 1, half ? 1.1 : 2.7, way.h);
  if (half) P.piece('shuttertop', [u + 1, -1], [u + w - 2, -1], [0, -1], base + 1.05, 1.55, null);
  // (what it sold: shelves or machines; 2: clothes, their rails left; 3: cases; 4: it was a cafe; 5: nothing, it was being packed up)
  const d = makeRng(hash(P.c.zd.seed, u, D, 3506)), sold = d.int(0, 5);
  const row = r() < .5 ? 'shelf' : 'vending';
  if (sold < 2) for (let x = 2; x + 2 < w - 1; x += row === 'shelf' ? 5 : 3) stand(S, row, x, D - (row === 'shelf' ? 2 : 3), row === 'shelf' ? 4 : 2, row === 'shelf' ? 1 : 2, [0, -1], 1.9);
  else if (sold === 2) { for (let v = 4; v + 1 < D - 1; v += 3) for (let x = 2; x + 3 < w - 1; x += 4) if (d() < .7) stand(S, 'rack', x, v, 3, 1, [0, -1], 1.3); }
  else if (sold === 3) { for (let x = 1; x + 1 < w - 1; x += 1) if (d() < .5) stand(S, 'case', x, D - 2 - d.int(0, 1), 1, 1, [0, -1], .7); leave(S, d, 'airwrap', 1, 3, 3, 2, false); }
  else if (sold === 4) { for (let v = 3; v + 3 < D - 2; v += 6) for (let x = 2; x + 3 < w - 1; x += 6) if (d() < .8) stand(S, 'table', x, v, 2, 2, [0, -1], .72, 1); if (d() < .7) stand(S, 'vending', w - 4, D - 3, 2, 2, [0, -1], 1.9); }
  else for (let v = 4; v + 3 < D - 1; v += 3) for (const x of [1, w - 3]) if (d() < .75) stand(S, d.pick(['cartons', 'cartons', 'rollcage']), x, v, 2, x > 1 ? 1 : d.pick([1, 2]), [x > 1 ? -1 : 1, 0], .84);
  if (w > 11) stand(S, 'counter', 3, D >> 1, w - 7, 1, [0, -1], 1.05); else stand(S, 'counter', 2, 6, 1, Math.min(6, D - 10), [1, 0], 1.05);
  for (const s of [0, 1]) if (r() < .5) for (let v = 4; v + 4 < D - 3; v += 5) stand(S, 'shelf', s ? w - 2 : 1, v, 1, 4, [s ? -1 : 1, 0], 1.9);
  for (let x = 3; x + 2 < w; x += 5) for (let v = 3; v + 2 < D; v += 7) S.light(x, v, 2, 2, { well: 0, col: r() < .4 ? WARM : COLD, E: .75, dead: dark || (half ? r() < .6 : r() < .12), stay: !dark && r() < .5 });
}
// A carousel: round, through a box with the noise of it inside, and out again. feed: a belt out of the back wall onto it, at that u
export function reclaim(P, r, q, feed) {
  const { W, D, base } = P, h = q.front.way.open && r() < .3 ? HIGHEST : r.pick([4.4, 5.2, 5.2]), fl = r() < .6 ? STONE : CARPET;
  hollow(P, h, fl, PANEL, ceil(h)); front(P, r, q, r.pick(['piers', 'piers', 'short', 'low'])); ways(P, r, q, .9);
  const n = W >= 46 && feed === null && r() < .6 ? 2 : 1;
  for (let k = 0; k < n; k++) {
    const cx = feed ?? Math.round((k + .5) * W / n), w = Math.min(r.pick([5, 6, 7]), (W / n >> 1) - 7), v0 = D - (feed === null ? 7 : 9), v1 = r.int(8, 11), on = feed !== null || r() < .7, v = on ? r.pick([.5, .6]) : 0;
    solid(P, cx - w - 4, D - (feed === null ? 9 : 11), cx + w + 4, D - (feed === null ? 2 : 6), 2.4, r.pick([STEEL, PANEL]), STEEL);
    const way = [[cx - w, HIGH, v0], [cx + w, HIGH, v0], [cx + w, HIGH, v1 + .5], [cx - w, HIGH, v1 + .5]];
    clearOf(P.c, belt(P, r() < .5 ? way : way.reverse(), v, { loop: true, r: 1.75, kind: 'case', every: on || r() < .8 ? 1e3 : 0, g0: r.range(0, 30) }));
    for (let z = v1 + 2; z < D - 11; z++) for (let u = cx - w + 2; u < cx + w - 1; u++) { const i = P.i(u, z); P.F[i] = base + .3; P.fm[i] = STEEL; }
    P.markKeep(cx - w - 1, v1 - 1, cx + w + 2, D - 2);
    if (h > 4) P.piece('overhead', [cx - 4, v1 - 3], [cx + 3, v1 - 3], [0, -1], base, Math.min(h, 4.6), null);
  }
  for (const u of [2, W - 7]) if (r() < .7) stand(P, 'trolleys', u, D - 4, 5, 2, [1, 0], .95, 0);
  for (let u = 4; u + 4 < W - 2; u += 9) if (r() < .5) stand(P, 'bench', u, 2, 4, 1, [0, 1], .45);
  const d = dice(P, q, 3507);
  if (d() < .5) leave(P, d, 'airchair', d.int(1, 4), 2, 2, .95);
  if (d() < .3) leave(P, d, 'airwrap', 1, 3, 3, 2);
  if (d() < .25) leave(P, d, 'airscrub', 1, 2, 3, 1.05);
  leave(P, d, 'airbin', d.int(0, 2), 1, 1, .85, false);
  lit(P, r);
}
// Two rooms with a belt through the wall between them: a carousel, and what is behind it (where somebody comes down who has just got here: arch-airside.js)
export function suite(T, r, s, start) {
  const { front: q, back: k, side } = s, all = seenFrom(q, side), F = T.part(q.u0, q.v0, q.u1, q.v1, side), K = T.part(k.u0, k.v0, k.u1, k.v1, side), at = r.int(14, F.W - 15);
  q.front = all.find((o) => o.side === 'v0'); q.doors = all.filter((o) => o.side !== 'v0');
  reclaim(F, r, q, at); q.room = F;
  sorting(K, r, seenFrom(k, side), at, start);
}
