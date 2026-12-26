// A rectangle of a zone, as somebody sees it who stands at one side of it and looks in: u goes along that side, v away from it. What the airport is
// built of (level 6) is written once, for a room with its front at v = 0, and put down any way round: turned, or in a mirror. A Part answers to
// the same names as the zone's own context (Ctx in genlib.js), as far as rooms need them, so a part of a part works as well.
//   u, v       cells, from its corner; what is outside it (or behind it: v < 0) can be reached too, to cut a door
//   i(u, v)    the number of that cell in the zone's arrays (F, C, fm, ...), which are the zone's own
//   at(u, v)   that cell in the zone; point(u, v) the same for a place in between, in metres of the world; dir(du, dv): a direction
import { CELL } from './genlib.js';
import { piece } from './setpieces.js';

const ARRAYS = ['F', 'C', 'fm', 'wm', 'cm', 'dd', 'keep', 'F2', 'C2', 'fm2', 'wm2', 'cm2'];

export class Part {
  // o: the context, or the Part, it is a part of; (x, z): its corner there; W, D: its size, as it sees it. swap: u goes along z; fu, fv: the other way
  constructor(o, x, z, W, D, { swap = false, fu = false, fv = false } = {}) {
    const [a, b, c, d, e, f] = o.map || [1, 0, 0, 1, 0, 0], su = fu ? -1 : 1, sv = fv ? -1 : 1, u0 = fu ? W - 1 : 0, v0 = fv ? D - 1 : 0;
    // (u, v) to the zone's cells: x = a u + b v + e, z = c u + d v + f
    const p = swap ? [0, sv, su, 0, x + v0, z + u0] : [su, 0, 0, sv, x + u0, z + v0];
    this.map = [a * p[0] + b * p[2], a * p[1] + b * p[3], c * p[0] + d * p[2], c * p[1] + d * p[3], a * p[4] + b * p[5] + e, c * p[4] + d * p[5] + f];
    this.c = o.c || o; this.W = W; this.D = D;
    this.world = this.c.world; this.zd = this.c.zd; this.base = this.c.base;
    for (const k of ARRAYS) this[k] = this.c[k];
  }
  // the part of it from (u0, v0), as wide and as deep as that, seen from its side `front`: 'v0', 'v1' (the far one), 'u0', 'u1'
  part(u0, v0, u1, v1, front = 'v0') {
    const w = u1 - u0, d = v1 - v0;
    if (front === 'v0') return new Part(this, u0, v0, w, d);
    if (front === 'v1') return new Part(this, u0, v0, w, d, { fv: true });
    return new Part(this, u0, v0, d, w, { swap: true, fv: front === 'u1' });
  }
  at(u, v) { const [a, b, c, d, e, f] = this.map; return [a * u + b * v + e, c * u + d * v + f]; }
  i(u, v) { const [a, b, c, d, e, f] = this.map; return a * u + b * v + e + (c * u + d * v + f) * this.c.W; }
  dir(du, dv) { const [a, b, c, d] = this.map; return [a * du + b * dv, c * du + d * dv]; }
  // (a cell that is counted backwards begins at its far edge)
  point(u, v) { const [a, b, c, d, e, f] = this.map; return [(this.c.gx0 + a * u + b * v + e + (a + b < 0 ? 1 : 0)) * CELL, (this.c.gz0 + c * u + d * v + f + (c + d < 0 ? 1 : 0)) * CELL]; }
  // the rectangle of cells [u0, u1) x [v0, v1) in the zone: x, z, width, depth
  rect(u0, v0, u1, v1) { const [x, z] = this.at(u0, v0), [p, q] = this.at(u1 - 1, v1 - 1); return [Math.min(x, p), Math.min(z, q), Math.abs(p - x) + 1, Math.abs(q - z) + 1]; }
  // may the zone's own cell (u, v) be written on? (its walls to the west and north are the first row and column; it has some of its own on the other sides)
  inb(u, v) { const [x, z] = this.at(u, v); return x >= 1 && z >= 1 && x < this.c.W && z < this.c.D; }
  sol(u, v) { const [x, z] = this.at(u, v); return this.c.sol(x, z) || !this.c.inb(x, z); }
  setSolid(u, v) { this.c.setSolid(...this.at(u, v)); }
  single(u, v, f, c) { this.c.single(...this.at(u, v), f, c); }
  column(u, v, list) { this.c.column(...this.at(u, v), list); }
  markKeep(u0, v0, u1, v1, n = 1) { const [x, z, w, d] = this.rect(u0, v0, u1, v1); this.c.markKeep(x, z, x + w, z + d, n); }
  anyKeep(u0, v0, u1, v1) { const [x, z, w, d] = this.rect(u0, v0, u1, v1); return this.c.anyKeep(x, z, x + w, z + d); }
  light(u, v, w, d, o) { this.c.light(...this.rect(u, v, u + w, v + d), o); }
  // a piece of furniture (setpieces.js) over cells a to b, its front towards `front`
  piece(name, a, b, front, y, h, floor) { piece(this.c, name, this.at(...a), this.at(...b), this.dir(...front), y, h, floor); }
  // ... and one with a head and a tail (an escalator goes up along its own x, and is no other in a mirror): (du, dv) is the way that goes
  pieceAlong(name, a, b, [du, dv], y, h, floor) { const [x, z] = this.dir(du, dv); piece(this.c, name, this.at(...a), this.at(...b), [-z, x], y, h, floor); }
  // a painted leaf in the wall on side (du, dv) of a cell: a door that does not open
  door(u, v, du, dv) { const [x, z] = this.dir(du, dv); this.dd[this.i(u, v)] |= x < 0 ? 1 : x > 0 ? 2 : z < 0 ? 4 : 8; }
}
