// How a piece of terminal (a district of the airport, airport-plan.js) is laid out: corridors, and the rooms along them. Rectangles only, pure
// numbers; arch-terminal.js builds it.
//
// Its four stairs stand at alternate corners, so it can always be looked at so that they come in like this (`turn`), whichever way round it lies:
//
//            u ->            B
//        +-----------------+ | +--+        A, B, C, D: the ends of the corridors, each with its stair (or with the way out; or with nothing)
//    v   | rooms           | | |  |        one long way from A to C, which steps aside once in the middle (the `cross`), so that nobody
//    |   A------------+  r | | |  |        sees from one end of it to the other; now and then the cross is a hall. B and D come into it
//    v   +--+ | +--+  |    | | |  |        from the sides
//        |  | | |  |  +----+-+-+--C
//        |  | | |  |  | rooms     |
//        +--+ D +--+--+-----------+
//
// What is left over between them is cut up: smaller corridors go into the big pieces, square off the ones there are, and walls go across the rest
// (`cut`), until every piece is of a size for a room. Every room is on a corridor, as every cut keeps it so. Two rooms
// one behind the other may be a `suite`: a belt goes through the wall from what is behind into the front one.
import { makeRng, hash } from './rng.js';
import { B } from './genlib.js';
import { linkOf, exitSide, handOf, GATE, W, E, N, S } from './airport-plan.js';

// Which way round to look at a district: the options of a Part (part.js), and which side of the world is u = 0, u = U, v = 0, v = V then
function turn(hand, along) {
  if (!along) return hand > 0 ? { opts: {}, sides: [W, E, N, S] } : { opts: { fu: true }, sides: [E, W, N, S] };
  return hand > 0 ? { opts: { swap: true, fv: true }, sides: [N, S, E, W] } : { opts: { swap: true }, sides: [N, S, W, E] };
}
export const terminalPlan = (world, d) => {
  const key = world.startBlock ? 'plans' : 'drafts', all = world.airport[key] || (world.airport[key] = new Map());
  let p = all.get(d.seed);
  if (!p) { if (all.size > 300) all.clear(); all.set(d.seed, (p = lay(world, d))); }
  return p;
};

function lay(world, d) {
  const r = makeRng(hash(d.seed, 830)), out = exitSide(world, d), hand = handOf(world, d), t = turn(hand, r() < .5);
  const wide = (d.bw - (out !== null)) * B, deep = d.bh * B, U = t.opts.swap ? deep : wide, V = t.opts.swap ? wide : deep;
  // the ends: { u or v of its middle, w, link or gate }
  const end = (k) => {
    const side = t.sides[k], x = side === N || side === S, n = x ? wide : deep, flip = x ? (t.opts.swap ? t.opts.fv : t.opts.fu) : false;
    if (side === out) return { at: GATE + 2, w: 22, gate: true };
    const l = linkOf(world, d, side);
    if (!l) return null;
    const at = l.at - (x && out === W ? B : 0);
    return { at: flip ? n - at : at, w: l.w, link: l };
  };
  const A = end(0), C = end(1), Bb = end(2), D = end(3), big = U >= 2.5 * B && V >= 2.5 * B, ways = [];
  const way = (u0, v0, u1, v1, ax, rank, o = {}) => { const w = { u0: Math.max(1, u0), v0: Math.max(1, v0), u1: Math.min(U - 1, u1), v1: Math.min(V - 1, v1), ax, rank, ...o }; ways.push(w); return w; };
  // the long way. (A strip too thin for anything is the corridor's own)
  const even = (n) => Math.round(n / 2) * 2, wA = Math.max((A?.w || 0) + 6, r.pick(big ? [20, 22, 26, 30, 34] : [18, 20, 24])), wC = Math.max((C?.w || 0) + 6, r.pick(big ? [20, 22, 26, 30] : [18, 20, 24]));
  const vA = A ? A.at : r.int(9, V * .32 | 0), vC = C ? C.at : V - r.int(9, V * .32 | 0);
  const wB = Bb ? Math.max(Bb.w + 6, r.pick([14, 18, 22])) : 0, wD = D ? Math.max(D.w + 6, r.pick([14, 18, 22])) : 0;
  // (hole: how far in from the end of a corridor the stair reaches that goes down in it)
  const hole = (e, or) => (e?.link?.host === 'T' ? 28 : or);
  const lo = Math.max(D ? D.at + wD / 2 : 14, hole(A, 4) + 10), hi = Math.min(Bb ? Bb.at - wB / 2 : U - 14, U - 10 - hole(C, 4)), hall = r() < (big ? .3 : .16);
  let wX = even(hall ? r.int(big ? 32 : 28, big ? 44 : 34) : r.int(14, big ? 26 : 18));
  wX = Math.min(wX, Math.max(14, hi - lo));
  // (where it steps aside: well to one side if it can, so that there is room for something big on the other)
  const slack = hi - lo - wX, m0 = Math.round(lo + (slack <= 0 ? slack / 2 : slack < 26 ? (r() < .5 ? 0 : slack) : r.pick([0, 0, slack, slack, r.int(12, slack - 12)]))), m1 = m0 + wX;
  // (where a stair goes down in the end of it there must be a way past, to whatever comes in from the side)
  const past = (e, o) => (e?.link?.host === 'T' && o ? e.w / 2 + 9 : 0);
  const leg1 = way(1, vA - wA / 2, m1, vA + Math.max(wA / 2, past(A, D)), 'u', 0, { end: A && { ...A, side: 'u0' }, blind: !A && 'u0' }), leg2 = way(m0, vC - Math.max(wC / 2, past(C, Bb)), U - 1, vC + wC / 2, 'u', 0, { end: C && { ...C, side: 'u1' }, blind: !C && 'u1' });
  const cross = way(m0, leg1.v0, m1, leg2.v1, 'v', 0, { hall });
  const b = Bb && way(Bb.at - wB / 2, 1, Bb.at + wB / 2, leg2.v0, 'v', 1, { end: { ...Bb, side: 'v0' } }), dd = D && way(D.at - wD / 2, leg1.v1, D.at + wD / 2, V - 1, 'v', 1, { end: { ...D, side: 'v1' } });
  // ---- what is left over
  const rooms = [], open = (side, a, e, w) => ({ side, a, b: e, way: w }), rect = (u0, v0, u1, v1, opens) => ({ u0, v0, u1, v1, opens: opens.filter((o) => o.b - o.a >= 4) });
  // (and nothing opens beside such a hole)
  const a0 = hole(A, 1), c1 = U - hole(C, 1), b0 = hole(Bb, 1), d1 = V - hole(D, 1), bu = b ? b.u0 : U - 1;
  const left = [
    rect(1, 1, m1, leg1.v0, [open('v1', a0, m1, leg1)]),
    rect(m0, leg2.v1, U - 1, V - 1, [open('v0', m0, c1, leg2)]),
    rect(m1, 1, bu, leg2.v0, [open('u0', leg1.v0, leg2.v0, cross), open('v1', m1, Math.min(bu, c1), leg2), ...(b ? [open('u1', b0, leg2.v0, b)] : [])]),
    rect(dd ? dd.u1 : 1, leg1.v1, m0, V - 1, [open('u1', leg1.v1, leg2.v1, cross), open('v0', Math.max(a0, dd ? dd.u1 : 1), m0, leg1), ...(dd ? [open('u0', leg1.v1, d1, dd)] : [])]),
    ...(b ? [rect(b.u1, 1, U - 1, leg2.v0, [open('u0', b0, leg2.v0, b), open('v1', b.u1, c1, leg2)])] : []),
    ...(dd ? [rect(1, leg1.v1, dd.u0, V - 1, [open('u1', leg1.v1, d1, dd), open('v0', a0, dd.u0, leg1)])] : []),
  ].filter((q) => q.u1 - q.u0 >= 10 && q.v1 - q.v0 >= 10 && q.opens.length);
  const suite = suiteIn(r, left);
  for (const q of left) cut(r, q, r.int(34, 50), ways, rooms, 0);
  return { U, V, opts: t.opts, ways, rooms, suite };
}

// A rectangle seen from one of its sides: how long that is, how deep it goes, and back again: (a, deep) .. to the rectangle it is
const seen = (q, side) => (side[0] === 'v' ? [q.u1 - q.u0, q.v1 - q.v0] : [q.v1 - q.v0, q.u1 - q.u0]);
function piece(q, side, a0, e0, a1, e1) {
  const c = side === 'v0' ? [q.u0 + a0, q.v0 + e0, q.u0 + a1, q.v0 + e1] : side === 'v1' ? [q.u0 + a0, q.v1 - e1, q.u0 + a1, q.v1 - e0] : side === 'u0' ? [q.u0 + e0, q.v0 + a0, q.u0 + e1, q.v0 + a1] : [q.u1 - e1, q.v0 + a0, q.u1 - e0, q.v0 + a1];
  const p = { u0: c[0], v0: c[1], u1: c[2], v1: c[3] };
  // (what of its sides is still on a corridor)
  p.opens = q.opens.flatMap((o) => { const v = o.side[0] === 'v'; if (p[o.side] !== q[o.side]) return []; const a = Math.max(o.a, v ? p.u0 : p.v0), b = Math.min(o.b, v ? p.u1 : p.v1); return b - a >= 4 ? [{ ...o, a, b }] : []; });
  return p;
}
const OPPOSITE = { u0: 'u1', u1: 'u0', v0: 'v1', v1: 'v0' };
// what belongs to a side: the interval of o along it, in cells from the corner of q
const span = (q, o) => { const c = o.side[0] === 'v' ? q.u0 : q.v0; return [o.a - c, o.b - c]; };

// Takes two rooms, one behind the other, out of one of the pieces, if there is one that has the room: { front, back, side: the way in to the front one,
// door: which side of the back one is on a corridor }. What is left of the piece goes back on the list
function suiteIn(r, left) {
  const found = [];
  left.forEach((q, k) => { for (const o of q.opens) {
    const [L, D] = seen(q, o.side), [a, b] = span(q, o), reach = b - a;
    if (reach < 34 || D < 70) continue;
    for (const p of q.opens) if (p.side[0] !== o.side[0]) {
      // (the corridor at the side goes back at least this far)
      const [c, e] = span(q, p), far = o.side === 'v0' || o.side === 'u0' ? e : D - c;
      if (far < 40) continue;
      const at = p.side === 'u0' || p.side === 'v0';   // (it is at the low end of the front side)
      if (at ? a > 0 : b < L) continue;
      found.push({ q, k, o, p, L, D, far, at, reach });
    }
  } });
  if (!found.length) return null;
  const f = found.reduce((a, b) => (Math.min(b.reach, 46) * Math.min(b.D, 92) > Math.min(a.reach, 46) * Math.min(a.D, 92) ? b : a)), { q, k, o, L, D } = f;
  const w = L <= 58 && f.reach >= L ? L : Math.min(f.reach, r.int(40, 48)), a0 = f.at ? 0 : L - w, front = r.int(32, Math.max(32, Math.min(40, D - 40, f.far - 10))), back = Math.min(D, front + (D - front - 48 < 14 ? D - front : r.int(40, 46)));
  const F = piece(q, o.side, a0, 0, a0 + w, front), K = piece(q, o.side, a0, front, a0 + w, back);
  if (!K.opens.some((x) => x.b - x.a >= 6)) return null;
  left.splice(k, 1);
  if (w < L) left.push(f.at ? piece(q, o.side, w, 0, L, D) : piece(q, o.side, 0, 0, L - w, D));
  if (back < D) { const rest = piece(q, o.side, a0, back, a0 + w, D); if (rest.opens.length) left.push(rest); }
  return { front: F, back: K, side: o.side };
}

// Cuts a piece up until it is rooms: a corridor into it, off one of those it is on, or only a wall across
function cut(r, q, most, ways, rooms, depth) {
  const w = q.u1 - q.u0, d = q.v1 - q.v0;
  if (Math.min(w, d) < 10 || !q.opens.length) return;
  if ((w <= most && d <= most) || depth > 5) { rooms.push(q); return; }
  const sides = q.opens.map((o) => { const [L, D] = seen(q, o.side), [a, b] = span(q, o); return { o, L, D, a, b }; });
  // too deep for its front: a corridor in, along one side of it or through the middle
  const deep = sides.filter((s) => s.D > most && s.b - s.a >= 14 && s.L >= 26 && !q.opens.some((o) => o.side[0] !== s.o.side[0] && o.b - o.a > .8 * s.D)), long = sides.filter((s) => s.L > most);
  if (deep.length && (!long.length || r() < .5)) {
    const { o, L, D, a, b } = r.pick(deep), cw = r.pick([10, 12, 12, 16]), spots = [];
    if (a === 0) spots.push(0); if (b === L) spots.push(L - cw);
    for (let k = 0; k < 4; k++) { const s = r.int(a, b - cw); if (s >= 16 && s <= L - cw - 16) spots.push(s, s); }
    const s = spots.length ? r.pick(spots) : r.int(a, b - cw), c = piece(q, o.side, s, 0, s + cw, D), side = o.side;
    ways.push({ ...c, opens: undefined, ax: side[0] === 'v' ? 'v' : 'u', rank: 2, blind: OPPOSITE[side] });
    const W2 = ways.at(-1), lo = side[0] === 'v' ? 'u' : 'v';
    for (const [x0, x1, face] of [[0, s, lo + '1'], [s + cw, L, lo + '0']]) if (x1 - x0 >= 10) { const p = piece(q, side, x0, 0, x1, D); p.opens.push({ side: face, a: lo === 'u' ? p.v0 : p.u0, b: lo === 'u' ? p.v1 : p.u1, way: W2 }); cut(r, p, most, ways, rooms, depth + 1); }
    return;
  }
  if (long.length) {   // a wall across, where both halves still have a way out
    const s = r.pick(long), { o, L, D, a, b } = s, x = r.int(Math.max(a + 8, L * .35 | 0), Math.max(a + 8, Math.min(b - 8, L * .65 | 0)));
    const p = piece(q, o.side, 0, 0, x, D), k = piece(q, o.side, x, 0, L, D);
    if (p.opens.length && k.opens.length) { cut(r, p, most, ways, rooms, depth + 1); cut(r, k, most, ways, rooms, depth + 1); return; }
  }
  // (deep, and there is a corridor along it already: a wall across that way)
  const s = sides.find((t) => t.L > most) || sides.find((t) => t.D > most);
  if (s && s.D > most) { const x = r.int(s.D * .4 | 0, s.D * .6 | 0), p = piece(q, s.o.side, 0, 0, s.L, x), k = piece(q, s.o.side, 0, x, s.L, s.D); if (k.opens.length) { cut(r, p, most, ways, rooms, depth + 1); cut(r, k, most, ways, rooms, depth + 1); } else cut(r, p, most, ways, rooms, depth + 1); return; }
  rooms.push(q);
}
