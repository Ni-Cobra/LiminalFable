// The way out of the airport, and of the game: a jet bridge from the one gate that is open; and somewhere along it, it is not one any more. A zone of
// its own, a block wide, along one side of a piece of terminal (airport-plan.js). What happens in it is boarding.js.
import { B, CELL } from './genlib.js';
import { Part } from './part.js';
import { exitSide, districtAt, GATE, GATE_W, W } from './airport-plan.js';
import { CARPET, PANEL, STEEL, WHITE, RIBBED, STUDS, BLINDS, PLASTER, COLD, DAY, room, stand } from './airport-kit.js';

export const AIRCRAFT_ZONE = {};
// Cells of it, u counted from the side it is boarded from, v from the north: the bridge comes in at GATE, turns at x and goes south; the door of the
// aircraft, and the cabin behind it (its first row of cells, the end, where the seats begin across it, how wide it is)
export const CRAFT = { x: 22, w: GATE_W, door: 72, cabin: 79, end: 139, seats: 20, wide: 9 };
const AISLE = CRAFT.seats + 3;
const boardedFromEast = (world, bi, bj) => exitSide(world, districtAt(world, bi, bj)) === W;   // (it lies to the west of the rest of its district)

AIRCRAFT_ZONE.aircraft = {
  H: () => 2.5,
  gen(c) {
    const K = CRAFT, P = new Part(c, 0, 0, B, c.D, { fu: boardedFromEast(c.world, c.zd.bx, c.zd.bz) }), m = AISLE;
    c.keep.fill(0); c.fillSolid(0, 0, B, c.D);
    bridge(P);
    // narrower, a threshold, and a galley
    room(P, m - 1, 66, m + 4, K.door, 2.3, CARPET, WHITE, WHITE);
    room(P, m, K.door, m + 3, K.door + 1, 2.05, STEEL, STEEL, WHITE);
    room(P, K.seats + 1, K.door + 1, K.seats + 8, K.cabin, 2.2, CARPET, WHITE, WHITE);
    cabin(P);
    for (const [v, n, E] of [[68, 2, .8], [K.door + 3, 2, .7]]) P.light(m + 1, v, 1, n, { well: 0, col: DAY, E, stay: true, flick: false });
  },
};
// from the gate, round the corner, and down to where it meets the aircraft
function bridge(P) {
  const { x, w } = CRAFT, tube = (u, v, a, b, col, E, flick = false) => P.light(u, v, a, b, { well: 0, col, E, stay: true, flick });
  room(P, 0, GATE, x + w, GATE + w, 2.5, STUDS, RIBBED, PLASTER);
  room(P, x, GATE, x + w, 66, 2.5, STUDS, RIBBED, PLASTER);
  // one section slides in the next: a steel ring, and a hand lower
  for (const v of [32, 44, 56]) room(P, x, v, x + w, v + 1, 2.38, STUDS, STEEL, STEEL);
  for (let v = 45; v < 66; v++) for (let u = x; u < x + w; u++) if (v !== 56) { const i = P.i(u, v); P.wm[i] = v < 56 ? PANEL : WHITE; if (v > 57) { P.fm[i] = CARPET; P.cm[i] = WHITE; } }
  for (let u = 3; u + 2 < x; u += 5) tube(u, GATE + 2, 2, 1, COLD, 1.1);
  for (let v = GATE + 3; v < 64; v += 6) if (![32, 44, 56].includes(v)) tube(x + 2, v, 1, 2, v > 44 ? DAY : COLD, 1, v === 35);
}
// three seats, the aisle, three seats, and every blind down
function cabin(P) {
  const { seats, cabin: v0, end, wide } = CRAFT, { base } = P;
  room(P, seats, v0, seats + wide, end, 2.25, CARPET, BLINDS, WHITE);
  for (let v = v0; v < end; v++) for (let u = 0; u < wide - 4; u++) P.wm[P.i(seats + 2 + u, v)] = WHITE;
  for (const a of [seats, seats + wide - 2]) {
    for (let v = v0; v < end; v++) for (const q of [0, 1]) P.C[P.i(a + q, v)] = base + 1.8;
    for (let v = v0; v + 6 <= end; v += 6) P.piece('bins', [a, v], [a + 1, v + 5], [a === seats ? 1 : -1, 0], base, 1.8, null);
  }
  for (let v = v0 + 2; v + 2 < end; v += 2) for (const a of [0, 6]) stand(P, 'cabinseats', seats + a, v, 3, 1, [0, -1], .45);
  for (let v = v0 + 1; v + 4 < end; v += 6) P.light(AISLE + 1, v, 1, 4, { well: 0, col: DAY, E: .6, stay: true, flick: false });
}

// Where it all lies, for exits.js, in metres: its gate, the middle of its aisle, its door and the three cells of that, from where on they are aboard, its end
export function craftAt(world, bi, bj) {
  const east = boardedFromEast(world, bi, bj), x = (u) => (bi * B + (east ? B - u : u)) * CELL, z = (v) => (bj * B + v) * CELL, m = AISLE;
  return { x: x(2), z: z(GATE + 2.5), aisle: x(m + 1.5), door: z(CRAFT.door + .5), cells: [0, 1, 2].map((k) => [Math.floor(x(m + k + .5) / CELL), bj * B + CRAFT.door]), aboard: z(CRAFT.cabin + 5), end: z(CRAFT.end) };
}
