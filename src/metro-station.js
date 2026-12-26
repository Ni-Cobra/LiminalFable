// The station of a piece of the metro (arch-metro.js), and its line: platforms, two rails to a track and what they lie on, trains that are
// going nowhere, and the tunnels at either end, which are both shut. The rails run along u; `by` is the side of a track its platform is on.
import { TICKET, PLATFORM, RAILS } from './airport-plan.js';
import { UP } from './metro-plan.js';
import { BALLAST, PAVED, STUDS, STEEL, COACH, TRAIN, TUBE, CONCRETE, PLASTER, COLD, WARM, SODIUM, YELLOW, RISE, room, flight, stand, standAt, paint, lampAt } from './airport-kit.js';

const TOP = PLATFORM + 3.55, WIDE = 6, CAR = 34;   // the ceiling; how wide a track is, how long a carriage (cells)

export function station(M, r, plan, look) {
  const { U, station: st } = plan, { u0, u1, platforms, tracks } = st, ends = [r.int(1, u0 - 7), U - r.int(1, U - u1 - 7)], lo = Math.min(...tracks.map((t) => t.v0)), hi = Math.max(...tracks.map((t) => t.v0)) + WIDE, joined = st.kind === 'sides';
  for (const { n } of st.ups) ends[n] = n ? U - 2 : 2;
  const y = PLATFORM, z = RAILS;
  for (const [a, b] of joined ? [[lo, hi]] : tracks.map((t) => [t.v0, t.v0 + WIDE])) {
    room(M, ends[0], a, ends[1], b, TOP, BALLAST, TUBE, CONCRETE, z);
    for (let u = u0; u < u1; u++) for (let v = a; v < b; v++) M.wm[M.i(u, v)] = look.wall === CONCRETE ? CONCRETE : look.wall;
  }
  for (const p of platforms) room(M, u0, p.v0, u1, p.v1, TOP, PAVED, look.wall, look.ceil, y);
  // steps up from the rails at both ends of each platform, and let into its edge, for whoever has got down where there are none
  const taken = tracks.map(() => null);
  for (const p of platforms) for (const e of p.edge) {
    const at = (k) => (e > 0 ? p.v1 - 1 - k : p.v0 + k);
    for (let k = 0; k < 4; k++) for (const u of [u0 - 1 - k, u1 + k]) for (let j = 0; j < 4; j++) room(M, u, at(j), u + 1, at(j) + 1, TOP, CONCRETE, look.wall, CONCRETE, y - (k + 1) * .25);
  }
  const back = round(M, r, st, ends, joined ? [[lo, hi]] : tracks.map((t) => [t.v0, t.v0 + WIDE]), joined, look);
  tracks.forEach((t, k) => {
    for (let u = ends[0]; u + WIDE <= ends[1]; u += WIDE) M.piece('rails', [u, t.v0], [u + 5, t.v0 + 5], [0, 1], z, .16, null);
    if (r() < .7) { const n = u1 - u0 > 2 * CAR + 8 && r() < .6 ? 2 : 1, a = r.int(u0 + 3, u1 - 3 - n * CAR), q = r(); taken[k] = [a, a + n * CAR]; train(M, r, a, a + n * CAR, t.v0, q < .55 ? [t.by] : q < .75 ? [-1, 1] : [], r() < .6); }
  });
  for (const p of platforms) p.edge.forEach((e) => {
    const k = tracks.findIndex((t) => (e > 0 ? t.v0 === p.v1 : t.v0 + WIDE === p.v0)), at = (q) => (e > 0 ? p.v1 - 1 - q : p.v0 + q);
    for (let u = u0 + 12; u + 12 < u1; u += 20) if (!taken[k] || u + 4 < taken[k][0] || u - 1 > taken[k][1]) { for (let j = 0; j < 4; j++) for (let a = 0; a < 3; a++) { const i = M.i(u + a, at(j)); M.F[i] = z + .25 * (j + 1); M.fm[i] = STUDS; M.wm[i] = CONCRETE; } M.markKeep(u - 1, Math.min(at(0), at(4)), u + 4, Math.max(at(0), at(4)) + 1); }
    // the edge: studs underfoot, and a yellow line nobody is to go over
    for (let u = u0; u < u1; u++) for (let j = 1; j < 3; j++) { const i = M.i(u, at(j)); if (Math.abs(M.F[i] - y) < .01) M.fm[i] = STUDS; }
    for (let u = u0; u + 8 <= u1; u += 8) paint(M, u, (e > 0 ? p.v1 : p.v0) - e * .55, u + 8, (e > 0 ? p.v1 : p.v0) - e * .55, .22, YELLOW);
    M.markKeep(u0, Math.min(at(0), at(3)), u1, Math.max(at(0), at(3)) + 1);
  });
  // the stairs come down here
  for (const s of plan.stairs) { const u = 12 * s.node[0] + 6, v = 12 * s.node[1] + 6; M.markKeep(Math.min(u - 4, u + s.way * 26), v - 4, Math.max(u + 4, u + s.way * 26), v + 4); }
  furnish(M, r, plan, look);
  tunnels(M, r, st, ends, joined ? [[lo, hi]] : tracks.map((t) => [t.v0, t.v0 + WIDE]), joined, back);
}

// columns, benches, posters, signs over the platform, and few lamps
function furnish(M, r, plan, look) {
  const { u0, u1, platforms } = plan.station, y = PLATFORM;
  for (const p of platforms) {
    const island = p.edge.length > 1, d = p.v1 - p.v0, back = p.edge[0] > 0 ? p.v0 : p.v1 - 1, f = [0, p.edge[0]], mid = island ? (p.v0 + p.v1) / 2 - 1 : back + p.edge[0] * 7 - (p.edge[0] > 0 ? 0 : 1);
    for (let u = u0 + 7; u + 6 < u1; u += 12) if (!M.anyKeep(u - 2, mid - 1, u + 4, mid + 3)) for (let k = 0; k < 4; k++) M.setSolid(u + (k & 1), mid + (k >> 1));
    for (let u = u0 + 3; u + 6 < u1; u += r.int(8, 13)) {
      const q = r();
      const seat = plan.seed % 3 ? 'bench' : 'airbench';
      if (island) { if (q < .6) standAt(M, y, seat, u, mid + (r() < .5 ? -2 : 3), 4, 1, [0, 1], .45); else if (q < .72) standAt(M, y, 'airbin', u, mid + (u & 1 ? -2 : 3), 1, 1, [0, 1], .85); continue; }
      if (M.anyKeep(u - 1, Math.min(back, back + f[1]), u + 5, Math.max(back, back + f[1]) + 1)) continue;
      if (q < .36) standAt(M, y, seat, u, back, 4, 1, f, .45); else if (q < .4) standAt(M, y, 'airbin', u, back, 1, 1, f, .85); else if (q < .5) standAt(M, y, 'vending', u, back + (f[1] > 0 ? 0 : -1), 2, 2, f, 1.9); else if (q < .62) M.piece('linemap', [u, back], [u + 5, back], f, y + .9, 1.3, null);
      else { M.piece(r() < .7 ? 'metroposter' : 'posterbare', [u, back], [u + 3, back], f, y, 2.4, null); if (r() < .5) M.light(u + 1, back + f[1], 2, 1, { ghost: true, y: y + 1.4, E: .13, col: COLD }); }
    }
    for (let u = u0 + 14; u + 6 < u1; u += r.int(24, 34)) M.piece('overhead', [u, p.v0 + (island ? 5 : 3)], [u, p.v1 - (island ? 6 : 4)], [1, 0], y, 3.45, null);
    for (const v of island ? [p.v0 + 4, p.v1 - 5] : [p.edge[0] > 0 ? p.v1 - 4 : p.v0 + 3, ...(d > 12 ? [back + f[1] * 3] : [])]) for (let u = u0 + 2, k = 0; u + 6 < u1; u += 9, k++) if (r() >= look.dead) lampAt(M, y, u, v, 6, 1, { col: look.col, E: look.E * 1.15, flick: r() < .06, stay: k % 3 === 0 });
  }
}

// The way round behind it: a door in the end wall of every platform, a passage for whoever saw to the line, low and no wider than they are, and at the far
// end of it a few steps down into the tunnel. So nobody who has run along the rails, or to the end of a platform, has to come back the same way; and what
// is behind them has to fold itself up to follow. Returns at which ends the front of a train fills the tunnel
function round(M, r, st, ends, bores, joined, look) {
  const { u0, u1, platforms } = st, y = PLATFORM, z = RAILS, full = [ends[0], ends[1]].map((e, n) => !st.ups.some((q) => q.n === n) && (n ? e - u1 : u0 - e) > 24 && r() < .4 && !joined);
  const cut = (a, b, c, d, F, h = 2.3) => room(M, Math.min(a, b), Math.min(c, d), Math.max(a, b), Math.max(c, d), F + h, CONCRETE, CONCRETE, CONCRETE, F);
  for (const n of [0, 1]) for (const p of platforms) {
    // (s: the way along u that leads away from it; at: the first of the three rows of cells where the passage turns to the tunnel)
    if (!(p.edge.length > 1) && st.ups.some((q) => q.n === n && q.d === -p.edge[0])) continue;   // (there are the steps up instead)
    const s = n ? 1 : -1, edge = n ? u1 : u0, last = ends[n] - s * (full[n] ? 11 : 2), island = p.edge.length > 1, v = island ? (p.v0 + p.v1 >> 1) - 1 : p.edge[0] > 0 ? p.v0 + 5 : p.v1 - 8;
    cut(edge, last, v, v + 3, y);
    M.piece('portalframe', [n ? u1 - 1 : u0, v], [n ? u1 - 1 : u0, v + 2], [-s, 0], y, 2.3, null);
    for (const e of p.edge) {
      const from = e > 0 ? v + 3 : v, far = Math.abs((e > 0 ? p.v1 : p.v0) - from);
      for (let k = 0; k < far; k++) { const F = Math.max(z, y - .25 * Math.max(0, k - far + 5)), q = e > 0 ? from + k : from - k - 1; cut(last, last - 3 * s, q, q + 1, F); }
    }
    const m = Math.min(last, last - 3 * s) + 1, w = (edge + last) >> 1;
    lampAt(M, y, m, v + 1, 1, 1, { col: SODIUM, E: .8, stay: true }); if (Math.abs(edge - last) > 14) lampAt(M, y, w, v + 1, 1, 1, { col: WARM, E: .7, flick: r() < .3 });
    M.markKeep(Math.min(edge, edge - 5 * s), v - 1, Math.max(edge, edge - 5 * s), v + 4);
  }
  // the steps up: their first row is the floor of a corridor (metro-plan.js has the place it leads to)
  for (const { d, from, node } of st.ups) {
    const m = 12 * node[0] + 6, v = 12 * node[1] + 6, flat = d < 0 ? from - UP - v : v - from - UP, P = M.part(m - 2, d < 0 ? from - UP : from, m + 2, d < 0 ? from : from + UP, d < 0 ? 'v0' : 'v1');
    for (let k = -flat; k < UP; k++) { const t = Math.max(0, k); room(P, 0, k, 4, k + 1, TICKET - (t - t % 6) * RISE + 2.4, CONCRETE, CONCRETE, CONCRETE, TICKET - t * RISE); }
    flight(P, 0, 4, 0, UP, TICKET, CONCRETE, CONCRETE);
    P.markKeep(0, -flat, 4, UP + 3);
    P.piece('portalframe', [0, UP], [3, UP], [0, 1], RAILS, 2.4, null);
    for (const [k, y, E] of [[4, TICKET + 1.2, .4], [11, TICKET - .6, .34], [18, TICKET - 2.4, .4]]) P.light(1, k, 2, 2, { ghost: true, y, E, col: k < 12 ? look.col : SODIUM });
  }
  return full;
}

// What is left of the line at either end: a bulkhead across it, or the front of a train that fills it; lamps far apart; a place in the wall to stand in when one comes
function tunnels(M, r, st, ends, bores, joined, full) {
  const { u0, u1 } = st, z = RAILS;
  for (const [n, a, b] of [[0, ends[0], u0], [1, u1, ends[1]]]) for (const [v0, v1] of bores) {
    const len = b - a, last = n ? b - 1 : a, f = [n ? -1 : 1, 0];
    if (full[n]) { const e = n ? [b - 10, b] : [a, a + 10]; train(M, r, e[0], e[1], v0, [], false); }
    else M.piece('bulkhead', [last, v0], [last, v1 - 1], f, z, TOP - z, null);
    if (joined) for (let u = a + 5; u + 4 < b; u += 9) for (let k = 0; k < 4; k++) M.setSolid(u + (k & 1), v0 + WIDE + (k >> 1));
    for (let u = a + 6; u + 5 < b; u += 12) for (const [p, q] of [[v0 - 2, v0], [v1, v1 + 2]]) { let free = r() < .5; for (let k = u - 1; k < u + 4 && free; k++) for (let v = p; v < q; v++) if (!M.sol(k, v)) free = false; if (free && p > 1 && q < M.D - 1) room(M, u, p, u + 3, q, 2.4 + z, CONCRETE, CONCRETE, CONCRETE, z); }
    for (let u = a + 3 + r.int(0, 4); u + 2 < b; u += 14) lampAt(M, z, u, joined ? v0 + WIDE : v0 + 3, 1, 1, { col: r() < .7 ? WARM : COLD, E: 1, dead: r() < .3, flick: r() < .15 });
    if (len > 9 && r() < .6) { const u = r.int(a + 2, b - 3), v = r() < .5 ? v0 : v1 - 1; M.piece('signal', [u, v], [u, v], [n ? 1 : -1, 0], z, 2.4, null); M.light(u + (n ? -1 : 1), v, 1, 1, { ghost: true, y: z + 2.1, E: .07, col: SODIUM }); }
  }
}

// A train that is going nowhere, from u0 to u1 on the track that begins at v0. doors: its sides (-1, 1, along v) that stand open; none: shut, and dark
function train(M, r, u0, u1, v0, doors, lit) {
  const y = PLATFORM, v1 = v0 + WIDE, roof = y + 2.75;
  for (let u = u0 - 1; u <= u1; u++) for (let v = v0 - 1; v <= v1; v++) if ((u < u0 || u === u1 || v < v0 || v === v1) && M.inb(u, v)) { const i = M.i(u, v); if (M.F[i] < 5000) M.wm[i] = TRAIN; }
  for (let v = v0; v < v1; v++) for (let u = u0; u < u1; u++) {
    const m = (u - u0) % CAR, side = v === v0 ? -1 : v === v1 - 1 ? 1 : 0, door = side && doors.includes(side) && (m - 5) % 11 < 3 && m > 4 && m < 32, i = M.i(u, v), end = u === u0 || u === u1 - 1;
    const shell = end || !doors.length || (side && !door) || ((m === 0 || m === CAR - 1) && (v < v0 + 2 || v > v0 + 3));
    if (shell) { M.single(u, v, roof, TOP); M.fm[i] = STEEL; M.cm[i] = CONCRETE; M.wm[i] = CONCRETE; continue; }
    M.column(u, v, [[y, y + (door ? 2.05 : 2.25), { f: STUDS, w: door ? STEEL : COACH, c: PLASTER }], [roof, TOP, { f: STEEL, w: CONCRETE, c: CONCRETE }]]);
  }
  for (const [u, f] of [[u0 - 1, -1], [u1, 1]]) if (M.inb(u, v0 + 2) && M.F[M.i(u, v0 + 2)] < y - .5) M.piece('coachend', [u, v0], [u, v1 - 1], [f, 0], y, 2.7, null);
  if (!doors.length) return;
  for (let u = u0 + 9; u + 4 < u1 - 1; u += 11) for (const s of [0, 1]) if ((u - u0) % CAR < 30) stand(M, 'coachseat', u, s ? v1 - 2 : v0 + 1, 4, 1, [0, s ? -1 : 1], .45);
  for (let u = u0 + 3; u < u1 - 3; u += 6) M.light(u, v0 + 2, 2, 2, { well: 0, col: COLD, E: .6, dead: !lit || r() < .12, flick: lit && r() < .12, stay: lit });
}
