// The way out of the airport, and of the game: a jet bridge from the one gate that is open, which somewhere along it is not one any more, and comes up
// to the side of an aircraft. A zone of its own, a block wide, along one side of a piece of terminal (airport-plan.js). The aircraft itself is
// fuselage.js, and what happens in it boarding.js.
import { B, CELL } from './genlib.js';
import { Part } from './part.js';
import { exitSide, districtAt, GATE, GATE_W, W } from './airport-plan.js';
import { CARPET, PANEL, STEEL, WHITE, RIBBED, STUDS, PLASTER, COLD, DAY, room } from './airport-kit.js';
import { LENGTH, DOOR } from './fuselage.js';

export const AIRCRAFT_ZONE = {};
// Cells of it, u from the west, v from the north. The aircraft stands north to south, its nose north: its aisle lies either side of the line `axis`, its
// cockpit bulkhead is at row `front`, and its door, two cells of its west side, is `door` rows further on. The bridge comes in at GATE, from the east or
// the west, turns at column x, goes south past the nose, and turns east into the door
export const CRAFT = { x: 14, w: GATE_W, axis: 30, front: 70, door: [1, 2], length: LENGTH / CELL };
const boardedFromEast = (world, bi, bj) => exitSide(world, districtAt(world, bi, bj)) === W;   // (it lies to the west of the rest of its district)

AIRCRAFT_ZONE.aircraft = {
  H: () => 2.5,
  gen(c) {
    const K = CRAFT, P = new Part(c, 0, 0, B, c.D), v = K.front, a = K.axis;
    c.keep.fill(0); c.fillSolid(0, 0, B, c.D);
    bridge(P, boardedFromEast(c.world, c.zd.bx, c.zd.bz));
    // where the aircraft stands there is only floor, and nothing of it is seen: all that is (fuselage.js, which says what of it is solid too)
    room(P, a - 4, v, a + 4, v + K.length, 2.6, CARPET, WHITE, WHITE);
    // (the light that somebody standing in it is in)
    for (const [dv, n, E] of [[1, 2, .8], ...Array.from({ length: 6 }, (_, k) => [8 + 6 * k, 4, .6])]) P.light(a - 1, v + dv, 2, n, { well: 0, col: DAY, E, stay: true, flick: false });
  },
};
// from the gate, round the corner, and down to where it meets the aircraft
function bridge(P, east) {
  const { x, w, axis, front } = CRAFT, tube = (u, v, a, b, col, E, flick = false) => P.light(u, v, a, b, { well: 0, col, E, stay: true, flick });
  const turn = front - 1;   // (its last leg is rows turn .. turn + w)
  room(P, east ? x : 0, GATE, east ? B : x + w, GATE + w, 2.5, STUDS, RIBBED, PLASTER);
  room(P, x, GATE, x + w, turn + w, 2.5, STUDS, RIBBED, PLASTER);
  room(P, x, turn, axis - 4, turn + w, 2.5, STUDS, RIBBED, PLASTER);
  // one section slides in the next: a steel ring, and a hand lower
  for (const v of [32, 44, 56]) room(P, x, v, x + w, v + 1, 2.38, STUDS, STEEL, STEEL);
  // and somewhere along it, it is not steel any more
  for (let v = 45; v < turn + w; v++) for (let u = x; u < axis - 4; u++) if (v !== 56 && (v >= turn || u < x + w)) { const i = P.i(u, v); P.wm[i] = v < 56 ? PANEL : WHITE; if (v > 57) { P.fm[i] = CARPET; P.cm[i] = WHITE; } }
  for (let u = east ? x + w + 1 : 3; u + 2 < (east ? B : x); u += 5) tube(u, GATE + 2, 2, 1, COLD, 1.1);
  for (let v = GATE + 3; v < front - 6; v += 6) if (![32, 44, 56].includes(v)) tube(x + 2, v, 1, 2, v > 44 ? DAY : COLD, 1, v === 35);
  for (const u of [x + 1, x + 7]) tube(u, turn + 2, 2, 1, DAY, .9);
}

// Where it all lies, for exits.js, in metres: its gate, the middle of its aisle, the inside of its cockpit bulkhead, its door and the two cells of
// that, from where on they are aboard, its end
export function craftAt(world, bi, bj) {
  const east = boardedFromEast(world, bi, bj), x = (u) => (bi * B + u) * CELL, z = (v) => (bj * B + v) * CELL, K = CRAFT;
  return { x: x(east ? B - 2 : 2), z: z(GATE + 2.5), aisle: x(K.axis), front: z(K.front), door: { x: x(K.axis) - 1.9, z: z(K.front) + DOOR.z },
    cells: K.door.map((dv) => [bi * B + K.axis - 4, bj * B + K.front + dv]), aboard: z(K.front) + 5, end: z(K.front) + LENGTH };
}
