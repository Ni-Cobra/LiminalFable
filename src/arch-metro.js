// The underground beneath the airport (level 6): what one goes through to get from one piece of the terminal to the next. metro-plan.js says where
// everything is; here it is built, lowest first: the tunnels and the station (metro-station.js), then the stairs up from it, the ticket hall and the
// corridors, which go over the rails on a floor of their own (a cell may have several spaces: `lay2`). It is older than what is over it, and nobody has
// wiped it down: tiles, paving worn down the middle, few lamps and not all of them on, and never much room over anybody's head.
import { frand, hash } from './rng.js';
import { Part } from './part.js';
import { districtAt, TICKET, PLATFORM } from './airport-plan.js';
import { metroPlan, middle, PITCH, WELL, DOWN } from './metro-plan.js';
import { station } from './metro-station.js';
import { STONE, PAVED, TILED, CONCRETE, PANEL, STUDS, PLASTER, COLD, WARM, SODIUM, RISE, room, flight, climbing, lay2, standAt, lampAt, wallAt, spaceAt } from './airport-kit.js';

export const METRO = {};
METRO.underground = {
  H: () => 3,
  gen(c, r) {
    const { world, zd } = c, plan = metroPlan(world, districtAt(world, zd.bx, zd.bz)), M = new Part(c, 0, 0, plan.U, plan.V, { swap: plan.swap }), q = r();
    // what all of it is made of, and lit by
    const look = { wall: q < .66 ? TILED : q < .84 ? PANEL : CONCRETE, ceil: r() < .65 ? PLASTER : CONCRETE, h: r.pick([2.7, 2.9, 3.1]), col: r.weighted([[COLD, 55], [WARM, 33], [SODIUM, 12]]), E: r.range(.6, .85), dead: r.pick([.08, .16, .3, .42]) };
    if (look.wall === CONCRETE) look.E *= 1.35;   // (it swallows half of it)
    c.keep.fill(0); c.fillSolid(0, 0, c.W, c.D);
    c.H = 3;
    station(M, r, plan, look);
    corridors(M, r, plan, look);
    hall(M, r, plan, look);
    for (const s of plan.stairs) down(M, r, s, look);
    for (const l of plan.links) entrance(M, r, l, look);
    for (const s of plan.stubs) stub(M, r, s, look);
    for (const s of plan.rooms) service(M, r, s);
    walls(M, r, plan);
    bands(M, plan, look);
    c.keep.fill(0);
  },
};

// ---- corridors. Some of the places they join are a few steps higher than the rest
const LIFT = 1;
function corridors(M, r, plan, look) {
  const { nu, ways, hall: H } = plan, level = new Set(), half = new Map(), rails = [], id = (i, j) => i + j * nu;
  // (but not those beside a stair, which may be wider than a corridor)
  for (const [i, j] of [...plan.links.map((l) => l.node), ...plan.stairs.map((s) => s.node), ...plan.station.ups.map((s) => s.node)]) for (const [p, q] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) level.add(id(i + p, j + q));
  for (const [i, j] of plan.straight) level.add(id(i, j));
  const inHall = (i, j) => i >= H.i0 && i < H.i1 && j >= H.j0 && j < H.j1;
  const up = (plan.up = (i, j) => (level.has(id(i, j)) || inHall(i, j) || frand(plan.seed, i >> 1, j >> 1, 861) > .3 ? 0 : LIFT));
  for (const { a, b, w } of ways) for (const [i, j] of [a, b]) half.set(id(i, j), Math.max(half.get(id(i, j)) || 0, w / 2));
  plan.half = (i, j) => half.get(id(i, j)) || 0;
  for (const { a, b, w } of ways) {
    // (along it, whichever way it goes: k cells on from the middle of a)
    const du = b[0] - a[0], dv = b[1] - a[1], u = middle(a[0]), v = middle(a[1]), h0 = TICKET + up(...a), h1 = TICKET + up(...b), S = h1 - h0;
    const P = du ? M.part(...(du > 0 ? [u, v - w / 2, u + PITCH, v + w / 2, 'u0'] : [u - PITCH, v - w / 2, u, v + w / 2, 'u1'])) : M.part(...(dv > 0 ? [u - w / 2, v, u + w / 2, v + PITCH, 'v0'] : [u - w / 2, v - PITCH, u + w / 2, v, 'v1']));
    for (let k = 0; k < PITCH; k++) {
      const n = Math.max(0, Math.min(4, k - 3)), F = h0 + S * n / 4, steps = S && k > 3 && k < 8, C = (steps ? Math.max(h0, h1) : F) + look.h;
      lay2(P, 0, k, w, k + 1, F, C, steps ? STONE : PAVED, look.wall, look.ceil);
    }
    if (S) for (const [x, s] of [[0, 1], [w - 1, -1]]) rails.push(() => { for (let k = 3; k < 9; k++) if (!wallAt(P, x - s, k, Math.max(h0, h1) + 1)) return; climbing(P, 'stairrail', [x, 4], [x, 7], [s, 0], [0, Math.sign(S)], (h0 + h1) / 2, 1); });
    if (!S && r() >= look.dead) lampAt(P, up(...a) + TICKET, (w >> 1) - 1, 5, 2, 1, { col: look.col, E: look.E, flick: r() < .06 });
  }
  for (const [n, h] of half) { const i = n % nu, j = (n / nu) | 0; if (inHall(i, j)) continue; const y = TICKET + up(i, j), u = middle(i), v = middle(j); lay2(M, u - h, v - h, u + h, v + h, y, y + look.h, PAVED, look.wall, look.ceil); if (r() >= look.dead) lampAt(M, y, u - 1, v - 1, 2, 2, { col: look.col, E: look.E, stay: r() < .3, flick: r() < .05 }); }
  for (const f of rails) f();   // (once it is known where there is wall)
}

// ---- the ticket hall: machines, a booth, a row of barriers right across it that let anybody through
function hall(M, r, plan, look) {
  const { hall: H, ways } = plan, u0 = PITCH * H.i0 + 2, v0 = PITCH * H.j0 + 2, u1 = PITCH * H.i1 - 2, v1 = PITCH * H.j1 - 2, h = r.pick([3.4, 3.8, 4.2]), y = TICKET;
  lay2(M, u0, v0, u1, v1, y, y + h, STONE, look.wall, look.ceil);
  const inside = ([i, j]) => i >= H.i0 && i < H.i1 && j >= H.j0 && j < H.j1;
  for (const { a, b, w } of ways) if (inside(a) !== inside(b)) { const u = (middle(a[0]) + middle(b[0])) / 2, v = (middle(a[1]) + middle(b[1])) / 2, k = w / 2 + 1, m = 7; if (a[0] !== b[0]) M.markKeep(u - m, v - k, u + m, v + k); else M.markKeep(u - k, v - m, u + k, v + m); }
  const long = u1 - u0 >= v1 - v0, P = M.part(u0, v0, u1, v1, long ? 'v0' : 'u0'), { W, D } = P, m = (W >> 1) + r.int(-4, 4);
  for (let v = 0; v < D; v += 3) if (standAt(P, y, 'barrier', m - 1, v, 3, 1, [1, 0], 1) && v + 3 >= D - 1) break;
  standAt(P, y, 'ticketbooth', m + 5, r.int(2, D - 5), 2, 3, [-1, 0], 2.3, 1);
  for (const s of [0, 1]) for (let u = 2, on = r() < .7; u + 2 < W - 1 && on; u += 2) if (Math.abs(u - m) > 4 && r() < .55) standAt(P, y, 'ticketmachine', u, s ? D - 1 : 0, 2, 1, [0, s ? -1 : 1], 1.8);
  for (let u = 6; u + 3 < W - 3; u += 11) for (const v of D > 22 ? [6, D - 8] : [(D >> 1) - 1]) if (Math.abs(u - m) > 4 && !P.anyKeep(u - 2, v - 2, u + 4, v + 4) && r() < .8) for (let k = 0; k < 4; k++) { const i = P.i(u + (k & 1), v + (k >> 1)), s = spaceAt(P, i, y); if (s && s.up === 0) P.setSolid(u + (k & 1), v + (k >> 1)); }
  P.piece('overhead', [m - 6, 1], [m - 6, D - 2], [1, 0], y, Math.min(h, 3.6), null);
  for (let k = 0, n = hash(plan.seed, 1, 0, 872) % 4; k < 12 && n > 0; k++) {
    const q = hash(plan.seed, k, 1, 873), u = 2 + q % Math.max(1, W - 6), v = 2 + (q >>> 8) % Math.max(1, D - 6), [name, a, b, t] = [['airbin', 1, 1, .85], ['airbench', 6, 1, .45], ['airchair', 2, 2, .95], ['airscale', 2, 2, 1.3]][(q >>> 16) % 4];
    if (Math.abs(u - m) > 4 && standAt(P, y, name, u, v, a, b, [0, q & 1 ? 1 : -1], t, 1)) n--;
  }
  for (let v = 4; v + 1 < D; v += 7) for (let u = 3; u + 4 < W; u += 8) if (r() >= look.dead * .7) lampAt(P, y, u, v, 4, 1, { col: look.col, E: look.E * 1.1, stay: r() < .35, flick: r() < .05 });
}

// ---- up and down
// (the ceiling over a stair comes down with it, but in a few big steps: k: which stair, and the one its piece of ceiling goes by)
const over = (k) => k - (k % 6);
// To the platforms: from a place of the lattice along the line, against the wall of the platform or down the middle of it. Its ceiling comes down with it
function down(M, r, s, look) {
  const [i, j] = s.node, u = middle(i), v = middle(j), P = M.part(...(s.way > 0 ? [u + 3, v - 4, u + 4 + DOWN, v + 4, 'u0'] : [u - 4 - DOWN, v - 4, u - 3, v + 4, 'u1'])), twin = r() < .55, a = twin ? 0 : 1, w = twin ? 8 : 6, top = PLATFORM + 3.55;
  // (P: u across it, v down it: its first row is the last of the floor up there)
  lay2(P, a, 0, a + w, 1, TICKET, TICKET + look.h, PAVED, look.wall, look.ceil);
  for (let k = 1; k < DOWN; k++) for (let x = 0; x < 8; x++) { const y = TICKET - k * RISE; if (x < a || x >= a + w) P.setSolid(x, k); else P.column(x, k, [[y, Math.max(TICKET - over(k) * RISE + 2.9, top), { f: STONE, w: look.wall, c: look.ceil }]]); }
  flight(P, a, w, 0, DOWN, TICKET, PAVED, STONE, twin ? 'twin' : 'plain');
  P.markKeep(0, 0, 8, DOWN + 4);
  for (const [k, y, E] of [[5, TICKET + 1, .3], [12, TICKET - 1.6, .24]]) P.light(3, k, 2, 2, { ghost: true, y, E, col: look.col });
}
// To the terminal: a few metres as wide as the stair that comes down there; or that stair itself, if it is on this side
function entrance(M, r, l, look) {
  const D = l.own ? WELL + 8 : 10, a = l.at - l.w / 2, P = l.sd === 'u0' ? M.part(0, a, D, a + l.w, 'u0') : l.sd === 'u1' ? M.part(M.W - D, a, M.W, a + l.w, 'u1') : l.sd === 'v0' ? M.part(a, 0, a + l.w, D) : M.part(a, M.D - D, a + l.w, M.D, 'v1'), w = l.w;
  if (!l.own) {
    lay2(P, 0, 0, w, D, TICKET, TICKET + 2.9, STONE, look.wall, look.ceil);
    lampAt(P, TICKET, (w >> 1) - 2, 5, 4, 1, { col: look.col, E: look.E, stay: true }); P.markKeep(0, 0, w, D);
    return;
  }
  const top = WELL - 22, H = 3.1;
  room(P, 0, 0, w, top + 1, 3, STONE, look.wall, PLASTER);
  for (let k = 1; k < 22; k++) lay2(P, 0, top + k, w, top + k + 1, -k * RISE, -over(k) * RISE + H, STONE, look.wall, look.ceil);
  lay2(P, 0, WELL, w, D, TICKET, TICKET + look.h, PAVED, look.wall, look.ceil);
  flight(P, 0, w, top, 22, P.base);
  P.markKeep(0, 0, w, D);
  P.light((w >> 1) - 2, 1, 4, 1, { well: 0, col: COLD, E: .8, stay: true }); lampAt(P, TICKET, (w >> 1) - 1, WELL + 3, 2, 1, { col: look.col, E: look.E, stay: true });
  for (const [k, E] of [[5, .5], [11, .45], [17, .4]]) P.light((w >> 1) - 1, top + k, 2, 2, { ghost: true, y: -k * RISE + 2.4, E, col: k < 8 ? COLD : look.col });
  P.piece('overhead', [1, WELL + 2], [w - 2, WELL + 2], [0, 1], TICKET, look.h, null);
}

// ---- ways that go nowhere: a shutter, or some steps up to one
function stub(M, r, s, look) {
  const [i, j] = s.node, u = middle(i), v = middle(j), h = 3;
  const P = s.di ? M.part(...(s.di > 0 ? [u + h, v - h, u + h + 9, v + h, 'u0'] : [u - h - 9, v - h, u - h, v + h, 'u1'])) : M.part(...(s.dj > 0 ? [u - h, v + h, u + h, v + h + 9, 'v0'] : [u - h, v - h - 9, u + h, v - h, 'v1']));
  const F = spaceAt(P, P.i(2, -1), TICKET) ? TICKET : TICKET + LIFT, n = 6; let clear = r() < .6;
  for (let b = 0; b < n + 1 && clear; b++) for (let a = 0; a < 6; a++) if (!P.inb(a, b) || !wallAt(P, a, b, F + 1) || !wallAt(P, a, b, F + 2.5)) { clear = false; break; }
  if (clear) { for (let k = 0; k < n; k++) lay2(P, 0, k, 6, k + 1, F + (k + 1) * RISE, F + (k + 1) * RISE + 2.4, STONE, look.wall, look.ceil); for (const [x, q] of [[0, 1], [5, -1]]) climbing(P, 'stairrail', [x, 0], [x, n - 1], [q, 0], [0, 1], F + (n + 1) / 2 * RISE, n * RISE); }
  P.piece('shutter', [0, clear ? n - 1 : -1], [5, clear ? n - 1 : -1], [0, -1], clear ? F + n * RISE : F, 2.3, null);
}

// ---- behind a door: whatever kept all of it going, or whoever did
function service(M, r, s) {
  const [i, j] = s.node, u = middle(i), v = middle(j), R = 5, P = M.part(u - R, v - R, u + R, v + R, s.di ? (s.di > 0 ? 'u0' : 'u1') : s.dj > 0 ? 'v0' : 'v1');   // (its door is in its front)
  let F = null; for (let k = -1; k > -6 && F === null; k--) for (const y of [TICKET, TICKET + LIFT]) if (spaceAt(P, P.i(4, k), y) && spaceAt(P, P.i(5, k), y)) { F = y; lay2(P, 4, k + 1, 6, 0, y, y + 2.2, PAVED, PLASTER, PLASTER); break; }
  if (F === null) return;
  const kind = r.pick(['switch', 'switch', 'pumps', 'store', 'rest', 'dark']), f = kind === 'rest' ? STUDS : CONCRETE;
  lay2(P, 0, 0, 10, 10, F, F + 2.6, f, kind === 'rest' ? PLASTER : CONCRETE, CONCRETE);
  P.markKeep(3, 0, 7, 3);
  const put = (...a) => standAt(P, F, ...a);
  if (kind === 'switch') { for (let k = 0; k < 10; k += 2) if (r() < .9) put('cabinet', k, 9, 2, 1, [0, -1], 2); for (let k = 3; k < 8; k += 2) if (r() < .6) put('cabinet', 0, k, 1, 2, [1, 0], 2); }
  else if (kind === 'pumps') { for (const a of [1, 5]) put('pump', a, 5, 3, 3, [0, -1], 1.1); put('cabinet', 0, 9, 2, 1, [0, -1], 2); }
  // (along its walls, and one thing in the middle: anywhere else three of them might shut somebody in)
  else if (kind === 'store') { for (let t = 0; t < 16; t++) { const n = r.pick(['cartons', 'cartons', 'shelf', 'rollcage']), [u, v] = r.pick([[0, r.int(3, 8)], [8, r.int(3, 8)], [r.int(0, 8), 8]]); if (n === 'shelf') put('shelf', Math.min(u, 6), 9, 4, 1, [0, -1], 1.9); else put(n, u, v, 2, n === 'cartons' ? 1 : 2, [0, -1], n === 'cartons' ? .84 : 1.7); } if (r() < .6) put('rollcage', 4, 5, 2, 2, [0, -1], 1.7); }
  else if (kind === 'rest') { put('lockers', 0, 9, 2, 1, [0, -1], 1.9); put('lockers', 2, 9, 2, 1, [0, -1], 1.9); put('table', 4, 5, 3, 2, [0, 1], .75); put('chair', 5, 7, 2, 2, [0, -1], .46); put('bench', 0, 3, 1, 4, [1, 0], .45); }
  lampAt(P, F, 4, 5, 2, 1, { col: r() < .5 ? COLD : WARM, E: .8, dead: kind === 'dark' || r() < .25, flick: r() < .1 });
}

// ---- a district's own colour, in a band of small tiles along every corridor, so that somebody who has been in one knows that this is another. (Some have none)
function bands(M, plan, look) {
  const tint = hash(plan.seed, 0, 0, 871) % 6;
  if (tint === 5 || look.wall === CONCRETE) return;
  for (const { a, b, w } of plan.ways) {
    if (plan.up(...a) !== plan.up(...b)) continue;
    const y = TICKET + plan.up(...a), du = b[0] - a[0], u = Math.min(middle(a[0]), middle(b[0])), v = Math.min(middle(a[1]), middle(b[1]));
    for (const s of [0, 1]) {
      const P = du ? M.part(u, v - w / 2, u + PITCH, v + w / 2, s ? 'v1' : 'v0') : M.part(u - w / 2, v, u + w / 2, v + PITCH, s ? 'u1' : 'u0');
      for (let k = 0, from = -1; k <= PITCH; k++) {
        const on = k < PITCH && P.inb(k, -1) && wallAt(P, k, -1, y + .8) && wallAt(P, k, -1, y + 1.2) && !!spaceAt(P, P.i(k, 0), y);
        if (on && from < 0) from = k;
        if (!on && from >= 0) { if (k - from > 1) P.piece('airband' + tint, [from, 0], [k - 1, 0], [0, 1], y + .8, .42, null); from = -1; }
      }
    }
  }
}

// ---- what is on the walls: frames with somebody's poster in them, or what was behind it; a plan of the line with nothing written on it; pipes, a bench
function walls(M, r, plan) {
  for (const { a, b, w } of plan.ways) {
    const y = TICKET + plan.up(...a); if (plan.up(...a) !== plan.up(...b)) continue;
    const du = b[0] - a[0], u = Math.min(middle(a[0]), middle(b[0])), v = Math.min(middle(a[1]), middle(b[1]));
    for (const s of [0, 1]) {
      const P = du ? M.part(u, v - w / 2, u + PITCH, v + w / 2, s ? 'v1' : 'v0') : M.part(u - w / 2, v, u + w / 2, v + PITCH, s ? 'u1' : 'u0'), q = r();
      if (q > .52) continue;
      const n = 4, x = 4; let ok = true; for (let k = -1; k <= n; k++) if (!wallAt(P, x + k, -1, y + 1.2) || !spaceAt(P, P.i(x + k, 0), y)) ok = false;
      if (!ok) continue;
      if (q < .34) P.piece(r() < .7 ? 'metroposter' : 'posterbare', [x, 0], [x + n - 1, 0], [0, 1], y, 2.4, null); else if (q < .4) P.piece('linemap', [x, 0], [x + n - 1, 0], [0, 1], y + .9, 1.3, null); else if (q < .46) P.piece('cabinetwall', [x + 1, 0], [x + 2, 0], [0, 1], y + .7, 1.1, null); else P.piece('flushdoor', [x, 0], [x + 2, 0], [0, 1], y, 2.1, null);
    }
  }
}
