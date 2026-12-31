// Made-up rock for the climbing test: closed solids of flat faces, with the same questions answered
// as Rock (src/rock.js) and Chunks do.
import { S } from '../../src/rock.js';
import { WALK_NY } from '../../src/genlib.js';
import { closest } from '../../src/solid.js';

let id = 1;
// a polygon in (x, y), counter-clockwise and convex, drawn out along z
export function prism(poly, z0, z1) {
  const out = [], face = (n, v) => { const l = Math.hypot(...n); n = n.map((a) => a / l); out.push({ n, v, plane: n[0] * v[0] + n[1] * v[1] + n[2] * v[2], held: n[1] < WALK_NY, finish: 0, set: {}, id: id++ }); };
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length];
    face([by - ay, -(bx - ax), 0], [ax, ay, z1, ax, ay, z0, bx, by, z0, bx, by, z1]);
  }
  face([0, 0, 1], poly.flatMap(([x, y]) => [x, y, z1]));
  face([0, 0, -1], [...poly].reverse().flatMap(([x, y]) => [x, y, z0]));
  return out;
}
export class Shapes {
  constructor(...solids) {
    this.solids = solids; this.map = new Map(); this.holdSeed = 7; this.rock = this; this.ci = 0;
    for (const f of solids.flat()) {
      const lo = [0, 1, 2].map((k) => Math.floor(Math.min(...f.v.filter((_, i) => i % 3 === k)) / S)), hi = [0, 1, 2].map((k) => Math.floor(Math.max(...f.v.filter((_, i) => i % 3 === k)) / S));
      for (let i = lo[0]; i <= hi[0]; i++) for (let j = lo[1]; j <= hi[1]; j++) for (let k = lo[2]; k <= hi[2]; k++) { const q = i + ',' + j + ',' + k; if (!this.map.has(q)) this.map.set(q, []); this.map.get(q).push(f); }
    }
    this.c = { rock: true, F: new Float32Array(1), C: new Float32Array(1).fill(50), fm: new Uint8Array(1), wat: new Float32Array(1).fill(-1e4), decks: null, hold: null };
  }
  faces(i, j, k) { return this.map.get(i + ',' + j + ',' + k) || []; }
  box() { return null; }
  cell() { this.ci = 0; return this.c; }
  // how far (x, y, z) is from the nearest solid; negative inside one
  value(x, y, z) {
    let d = 1e9;
    for (const s of this.solids) {
      let h = -1e9, e = 1e9;
      for (const f of s) { h = Math.max(h, f.n[0] * x + f.n[1] * y + f.n[2] * z - f.plane); e = Math.min(e, Math.sqrt(closest(f, x, y, z))); }
      d = Math.min(d, h < 0 ? -e : e);
    }
    return d;
  }
}
// you stand at x > 0; the thing to climb is at x < 0
const FLOOR = prism([[-30, -1], [30, -1], [30, 0], [-30, 0]], -20, 20), up = (poly, z0 = -10, z1 = 10) => prism(poly, z0, z1);
export const SHAPES = {
  wall: [6, FLOOR, up([[-12, 0], [0, 0], [0, 6], [-12, 6]])],
  slab: [6, FLOOR, up([[-14, 0], [0, 0], [-3, 6], [-14, 6]])],
  notch: [6, FLOOR, up([[-12, 0], [0, 0], [0, 4], [2.2, 2.6], [2.6, 6], [-12, 6]])],   // a wall under a roof that leans back over it
  overhang: [6, FLOOR, up([[-12, 0], [0, 0], [3, 6], [-12, 6]])],
  roof: [7, FLOOR, up([[-12, 0], [0, 0], [0, 5], [-12, 5]]), up([[-12, 5], [4, 5], [4, 7], [-12, 7]])],
  bulge: [8, FLOOR, up([[-12, 0], [0, 0], [1.2, 2.5], [1.2, 4], [-.5, 6], [-.5, 8], [-12, 8]])],
};
// two walls that meet in a corner, and a pillar to go round
export const corner = () => new Shapes(FLOOR, up([[-12, 0], [0, 0], [0, 9], [-12, 9]]), up([[-12, 0], [12, 0], [12, 9], [-12, 9]], -12, -2));
export const pillar = () => new Shapes(FLOOR, up([[-2, 0], [0, 0], [0, 9], [-2, 9]], -1, 1));
export const slope = (deg, high = 3) => new Shapes(FLOOR, up([[-12, 0], [0, 0], [-high / Math.tan(deg * Math.PI / 180), high], [-12, high]]));
export const cleft = () => new Shapes(up([[-9, -9], [0, -9], [-3, 6], [-9, 6]]), up([[0, -9], [9, -9], [9, 6], [3, 6]]));
