// Level 6 — an airport at night, nobody there. This is a piece of its terminal (airport-plan.js says where they lie, and that the only way from one to
// the next is the metro: arch-metro.js; terminal-plan.js draws the corridors and the rooms of one). Everything is solid to begin with, and
// is taken out of it, in this order:
//   the corridors   6 to 20 m wide, their roof the great one that is not there (SKY: airport-roof.js) or a ceiling of their own, high or low
//   their ends      a stair down, a door to one, the one gate that is open; or a wall
//   the rooms       terminal-rooms.js has the kinds; every room says itself what is between it and its corridor: a wall all the way up, one that stops
//                   short of the roof, one to look over, or none
//   what is on the walls, once it is known where there still are any (terminal-walls.js), and what stands about in the corridors (`furnish`)
//
// To add to it: a kind of room is an entry in ROOMS; something in a corridor, a case in `furnish`; something on a wall, one in terminal-walls.js.
import { Part } from './part.js';
import { districtAt, TICKET, GATE_W } from './airport-plan.js';
import { terminalPlan } from './terminal-plan.js';
import { pick, suite, view, join } from './terminal-rooms.js';
import { dress } from './terminal-walls.js';
import { STONE, CARPET, PANEL, SLATS, TILED, STUDS, WEAVE, STEEL, PLASTER, SKY, COLD, WARM, HIGHEST, room, solid, stand, skylight, flight, walkways } from './airport-kit.js';

export const TERMINAL = {};

TERMINAL.concourse = { H: () => HIGHEST, gen(c, r) { concourse(c, r); } };
TERMINAL.arrivals = TERMINAL.concourse;

export const PASSAGE = 5, STEPS = 22;   // a stair down that is in the terminal: cells from the metro's edge to its foot; how many steps

function concourse(c, r) {
  const { world, zd } = c, plan = terminalPlan(world, districtAt(world, zd.bx, zd.bz)), { U, V, ways, rooms } = plan, T = new Part(c, 0, 0, U, V, plan.opts);
  c.keep.fill(0); c.fillSolid(0, 0, c.W, c.D);
  c.H = HIGHEST; c.own = new Set();   // (own: cells beside a wall that has been seen to already)
  finish(r, ways);
  for (const w of ways) room(T, w.u0, w.v0, w.u1, w.v1, w.h, w.fl, w.wall, w.ceil);
  for (const w of ways) if (w.end) stairOrGate(T, r, w);
  if (plan.suite) suite(T, r, plan.suite, zd.isStart);
  for (const q of rooms) { const P = view(T, q); pick(P, r, q); }
  join(T, r, plan.suite ? [...rooms, plan.suite.front] : rooms);
  for (const w of ways) furnish(T, r, w);
  for (const w of ways) dress(T, r, w, w.h, [...(w.ax === 'u' ? ['v0', 'v1'] : ['u0', 'u1']), ...(w.blind ? [w.blind] : [])]);
  for (const w of ways) light(T, r, w);
  c.keep.fill(0);
}

// How each corridor is finished. The long way is one place, and so has one roof
function finish(r, ways) {
  const great = { h: HIGHEST, ceil: SKY }, own = r() < .84 ? great : { h: r.pick([5.6, 6.4]), ceil: SLATS }, stone = r() < .8 ? STONE : CARPET, small = r.pick([CARPET, WEAVE, STUDS, STONE]);
  for (const w of ways) {
    const roof = w.rank === 0 ? own : w.rank === 1 ? (r() < .5 ? own : r() < .6 ? { h: r.pick([4.4, 5.2]), ceil: SLATS } : { h: 3.6, ceil: PLASTER }) : r() < .18 ? great : r() < .5 ? { h: r.pick([3.6, 4.4]), ceil: SLATS } : { h: r.pick([2.8, 3, 3.4]), ceil: PLASTER };
    // (nobody goes down to a train through a stair whose roof is not over the corridor to it)
    Object.assign(w, w.hall ? great : roof, { fl: w.rank < 2 ? stone : small, wall: w.rank < 2 ? PANEL : PLASTER });
    w.open = w.h === HIGHEST;
  }
}
// ---- where a corridor ends. P: that end of it, seen from outside: v = 0 is the wall of the district
function endOf(T, w) {
  const { side } = w.end, P = side === 'u0' ? T.part(0, w.v0, w.u1, w.v1, side) : side === 'u1' ? T.part(w.u0, w.v0, T.W, w.v1, side) : side === 'v0' ? T.part(w.u0, 0, w.u1, w.v1, side) : T.part(w.u0, w.v0, w.u1, T.D, side);
  return { P, at: w.end.at - (side[0] === 'u' ? w.v0 : w.u0) };
}
function stairOrGate(T, r, w) {
  const { P, at } = endOf(T, w), e = w.end;
  if (e.gate) return gate(P, r, w, at - 2);
  const a = Math.round(at - e.w / 2), n = e.w;
  if (e.link.host === 'M') {   // it is on the other side: a doorway, and a sign over it
    room(P, a, 0, a + n, 1, 3, STONE, TILED, PLASTER);
    P.piece('overhead', [a + 1, 5], [a + n - 2, 5], [0, 1], P.base, Math.min(w.h, 4.4), null);
    P.piece('portalframe', [a, 1], [a + n - 1, 1], [0, 1], P.base, 3, null);
    P.markKeep(a - 1, 0, a + n + 1, 9);
    return;
  }
  // the stair is on this side: a passage under the end wall of the corridor, steps up from it into the floor, and a parapet round the hole, or walls
  const top = PASSAGE + STEPS - 1, H = 2.9, strips = [[0, a], [a + n, P.W]];
  for (let v = 0; v < PASSAGE; v++) for (let u = 0; u < P.W; u++) if (u < a || u >= a + n) P.setSolid(u, v); else if (P.inb(u, v)) P.column(u, v, [[TICKET, TICKET + H, { f: STONE, w: TILED, c: PLASTER }]]);
  flight(P.part(a, 0, a + n, top + 1, 'v1'), 0, n, 0, STEPS, P.base);
  // (tiled from under the floor on; but where its sides or its end go on up to the great roof they are what the corridor is)
  const tall = w.h > 6 && strips.some(([x0, x1]) => x1 - x0 < 5);
  for (let v = PASSAGE; v < top - 5; v++) for (let u = a; u < a + n; u++) if (!tall && (v > PASSAGE || w.h < 6)) P.wm[P.i(u, v)] = TILED;
  for (const [x0, x1] of strips) for (let v = PASSAGE; v < top; v++) for (let u = x0; u < x1; u++) {
    const i = P.i(u, v), edge = u === a - 1 || u === a + n;
    if (x1 - x0 < 5) P.setSolid(u, v); else if (edge) { P.F[i] = P.base + 1; P.fm[i] = STEEL; }
  }
  if (n > 12) for (const j of [0, 3, 10, 13]) stand(P, 'barrier', a + j, 2, 1, 3, [0, 1], 1);
  if (n > 12) stand(P, 'ticketbooth', a + 6, 2, 2, 3, [0, 1], 2.3);
  // light all the way down it, less and less; and on the wall over its mouth whatever there is on a wall
  for (const [v, y, E] of [[top - 5, 1, .5], [top - 12, -1, .42], [PASSAGE + 3, -2.6, .34]]) P.light(a + (n >> 1) - 1, v, 2, 2, { ghost: true, y: P.base + y, E, col: COLD });
  P.light(a + (n >> 1) - 2, 3, 4, 1, { well: 0, col: r() < .6 ? COLD : WARM, E: .55, stay: true });
  P.piece('overhead', [a + 1, top + 1], [a + n - 2, top + 1], [0, 1], P.base, Math.min(w.h, 4.4), null);
  if (w.h > 9) P.piece(r() < .4 && n > 12 ? 'greatclock' : r() < .6 ? 'advert' : 'adout', [a + (n >> 1) - 4, PASSAGE], [a + (n >> 1) + 3, PASSAGE], [0, 1], P.base + 3.4, 4.2, null);
  P.markKeep(a - 1, 0, a + n + 1, top + 6);
}
// The one gate that is open. It is dimmer about it, and its light comes a long way out
function gate(P, r, w, a) {
  room(P, a, 0, a + GATE_W, 1, 2.5, STUDS, STEEL, PLASTER);
  w.dim = { v: 40 };
  P.piece('gatesign', [a - 1, 1], [a + GATE_W, 1], [0, 1], P.base, 3.05, null);
  for (const [v, E] of [[3, .6], [8, .45], [14, .25]]) P.light(a + 2, v, 1, 1, { ghost: true, y: P.base + 1.6, E, col: COLD });
  P.markKeep(a - 2, 0, a + GATE_W + 2, 9);
  for (const x of [a - 6, a + GATE_W + 3]) if (stand(P, 'podium', x, 5, 3, 2, [0, 1], 1.1, 1)) break;
  for (let v = 12; v < 34; v += 4) for (let u = 2; u + 6 < P.W; u += 7) if (r() < .85) stand(P, 'gateseats', u, v, 6, 1, [0, -1], .45, 1);
}

// ---- what stands about in a corridor. L: along it, x across
function furnish(T, r, w) {
  const long = w.ax === 'u', P = T.part(w.u0, w.v0, w.u1, w.v1, long ? 'u0' : 'v0'), { W: wide, D: len } = P;
  if (w.end) { const { P: E } = endOf(T, w); E.markKeep(0, 0, E.W, w.end.gate ? 34 : 31); }
  const q = r();
  if (w.rank === 0 && wide >= 22 && len > 46 && q < .34 && !w.hall) {   // walkways down the middle of it
    const n = wide >= 30 && r() < .3 ? 3 : 2, u = (wide - 4 * n - 1) >> 1; let v0 = 8, v1 = len - 8;
    while (v0 < v1 && P.anyKeep(u - 1, v0 - 3, u + 4 * n + 2, v0 + 8)) v0++;
    while (v1 > v0 && P.anyKeep(u - 1, v1 - 8, u + 4 * n + 2, v1 + 3)) v1--;
    if (v1 - v0 >= 32) {
      const s = r() < .5 ? 1 : -1; walkways(P, u, v0, v1, Array.from({ length: n }, (_, k) => (r() < .78 ? r.pick([.7, .8, .9]) : 0) * (k & 1 ? -s : s)));
      P.markKeep(u - 1, v0 - 5, u + 4 * n + 2, v1 + 5);
    }
  } else if (wide >= 20) for (let v = r.int(10, 16); v + 14 < len; v += r.int(20, 30)) island(P, r, w, v);
  // along its walls: a seat here and there, somebody's trolleys, a machine
  for (let v = r.int(4, 10); v + 6 < len; v += r.int(9, 18)) {
    const s = r() < .5, name = r.pick(['bench', 'bench', 'vending', 'trolleys', 'planter', 'gateseats', 'airbench', 'airbench', 'airpost', 'airbin', 'airbin', 'airfount', 'airchair', 'airscrub', 'airmats']), f = [s ? 1 : -1, 0];
    const [d, l, h] = { bench: [1, 4, .45], vending: [2, 2, 1.9], trolleys: [2, (v & 1) ? 12 : 5, .95], planter: [2, 2, .7], gateseats: [1, 6, .45], airbench: [1, 6, .45], airpost: [1, 1, 1.25], airbin: [1, 1, .85], airfount: [1, 1, .9], airchair: [2, 2, .95], airscrub: [3, 2, 1.05], airmats: [1, 3, 1.5] }[name], u = s ? 0 : wide - d;
    let wall = true; for (let k = -1; k <= l; k++) if (!P.sol(s ? -1 : wide, v + k)) wall = false;
    if (wall && wide >= 10) stand(P, name, u, v, d, l, name === 'trolleys' ? [0, 1] : f, h);
  }
}
// in the middle of a wide one, now and then, so that nobody sees all the way along it
function island(P, r, w, v) {
  const { W: wide } = P, mid = wide >> 1, q = r(), free = (d, l) => !P.anyKeep(mid - d - 2, v - 2, mid + d + 2, v + l + 2) && [v, v + l - 1].every((b) => P.F[P.i(mid, b)] === P.base);
  if (q < .3 && free(2, 2) && wide >= 24) { for (const u of [mid - 1]) solid(P, u, v, u + 3, v + 3, 1e4, w.wall); }   // a pier
  else if (q < .5 && free(4, 10) && w.open) {   // a wall that belongs to nothing, somebody's advertisement on either side of it
    const l = r.int(8, 12); solid(P, mid - 1, v, mid + 1, v + l, 4.2, w.wall, PLASTER);
    for (const s of [1, -1]) P.piece(r() < .7 ? 'lightbox' : 'boxout', [s > 0 ? mid + 1 : mid - 2, v + 1], [s > 0 ? mid + 1 : mid - 2, v + l - 2], [s, 0], P.base + .5, 3.2, null);
  } else if (q < .68 && free(4, 8)) { stand(P, 'gateseats', mid, v, 1, 8, [1, 0], .45); stand(P, 'gateseats', mid - 1, v, 1, 8, [-1, 0], .45); }
  else if (q < .8 && free(4, 6)) stand(P, 'planter', mid - 2, v, 4, 4, [0, 1], .7);
  else if (free(4, 3) && w.h > 4) P.piece('flapboard', [mid - 5, v], [mid + 4, v], [0, r() < .5 ? 1 : -1], P.base, Math.min(w.h, 5.2), null), w.open && P.piece('boardposts', [mid - 5, v], [mid + 4, v], [0, 1], P.base, 5.2, null), w.open && [mid - 5, mid + 4].forEach((u) => { const i = P.i(u, v); P.F[i] = P.base + 1.2; P.fm[i] = STEEL; P.piece('cell', [u, v], [u, v], [0, 1], P.base, 1.2, w.fl); });
}

// ---- its light
function light(T, r, w) {
  const long = w.ax === 'u', P = T.part(w.u0, w.v0, w.u1, w.v1, long ? 'u0' : 'v0'), { W: wide, D: len } = P;
  if (w.open) {
    const far = w.end?.gate && w.end.side[1] === '1', cut = w.dim ? w.dim.v : 0;   // (there is little of it round the gate)
    skylight(P, 0, far ? 0 : cut, wide, far ? len - cut : len, w.E = r.pick([.7, .85, 1, 1]));
    if (cut) skylight(P, 0, far ? len - cut : 0, wide, far ? len : cut, .26);
    return;
  }
  const n = Math.max(1, Math.round(wide / 11)), low = w.h < 4, fail = r() < .25 ? r.range(.3, .6) : .08;
  for (let k = 0; k < n; k++) { const u = Math.round((k + .5) * wide / n) - 1; for (let v = 3; v + 6 < len; v += low ? 9 : 10) P.light(u, v, low ? 2 : 1, low ? 2 : 6, { well: 0, col: COLD, E: low ? .95 : 1, dead: r() < fail || (w.dim && r() < .7), flick: r() < .04 }); }
}
