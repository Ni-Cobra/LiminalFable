// The open air of a level whose rooms are set in rock (rock.js), as cells: over each of them everything there
// is to be in, from the bottom up, whether it is a room of one floor or another or the gym between them,
// in the form everybody who looks at cells knows (genlib.js: F and C, then `decks`). It covers the cube
// of 24 m that `J` says and the ones over and under it. The creature and its routes go by this.
//
// The air of the gym is as good as half a metre lets it be; for the faces themselves ask rock.js.
// Pure (no three.js, no DOM): Chunks has one, and so have the tests (test/lib/cells.mjs).
import { B, CELL, SOLID, NOWATER, STOREYS, floorOf, ceilOf } from './genlib.js';
import { SIDE } from './rock.js';

const MAT = 12, BB = B * B;

export class Air {
  // rooms(bi, bj, L): the cells of a block of rooms on floor L (null: not there yet).
  // spans(I, J, K): the air of the gym in a cube, { spanCount: how many per cell, spans: [floor, ceiling ...],
  // glow: how bright each is (or null) } (rockmesh.js); null: not there yet
  constructor(rock, rooms, spans) {
    this.rock = rock; this.rooms = rooms; this.spans = spans;
    this.J = 0; this.ci = 0; this.map = new Map();
    this.last = null; this.li = NaN; this.lk = NaN;
  }
  // look at the heights round y from now on; returns whether that is a change
  at(y) {
    const J = Math.floor(y / SIDE);
    if (J === this.J) return false;
    this.J = J; this.last = null; this.li = NaN;
    return true;
  }
  clear() { this.map.clear(); this.last = null; this.li = NaN; }
  // something has come or gone in block column (bi, bj)
  forget(bi, bj) {
    for (const k of this.map.keys()) if (k.startsWith(bi + ',' + bj + ',')) this.map.delete(k);
    this.last = null; this.li = NaN;
  }
  cell(gx, gz) {
    const bi = Math.floor(gx / B), bj = Math.floor(gz / B);
    if (bi !== this.li || bj !== this.lk) { this.last = this.column(bi, bj, this.J); this.li = bi; this.lk = bj; }
    if (!this.last) return null;
    this.ci = gx - bi * B + (gz - bj * B) * B;
    return this.last;
  }
  column(bi, bj, J) {
    const key = bi + ',' + bj + ',' + J;
    let c = this.map.get(key);
    if (c !== undefined) return c;
    c = this._column(bi, bj, J);
    if (this.map.size > 160) this.map.delete(this.map.keys().next().value);
    this.map.set(key, c);
    return c;
  }
  _column(bi, bj, J) {
    const { rock } = this, cubes = [this.spans(bi, J - 1, bj), this.spans(bi, J, bj), this.spans(bi, J + 1, bj)];
    if (!cubes[1]) return null;
    const rooms = [];
    let whole = true;   // (is there no gym here at the height of the rooms?)
    for (let L = rock.floorAt((J - 1) * SIDE); L <= rock.floorAt((J + 2) * SIDE - 1); L++) {
      const b = rock.box(bi, bj, L);
      if (!b) { whole = false; continue; }
      if (b[1] * 3 <= (J - 1) * SIDE || b[0] * 3 >= (J + 2) * SIDE) continue;
      const r = this.rooms(bi, bj, L);
      if (r) rooms.push([b, r]); else if (b[0] * 3 < (J + 1) * SIDE && b[1] * 3 > J * SIDE) return null;
    }
    const at = [0, 0, 0], f = [], c = [], g = [], src = [], mid = (J + 0.5) * SIDE, out = { rock: !whole, zone: { base: -1e6 }, lights: [] };
    let most = 1;
    const layers = [];
    const layer = (k) => {
      if (!layers[k]) layers[k] = { F: new Float32Array(BB).fill(SOLID), C: new Float32Array(BB).fill(SOLID), fm: new Uint8Array(BB).fill(MAT), lit: new Uint8Array(BB), hold: new Uint8Array(BB) };
      return layers[k];
    };
    layer(0);
    const wat = new Float32Array(BB).fill(NOWATER);
    for (let i = 0; i < BB; i++) {
      let n = 0;
      for (let q = 0; q < 3; q++) {
        const s = cubes[q];
        if (!s || !s.spanCount) continue;
        for (let e = s.spanCount[i]; e > 0; e--) {
          const p = at[q]++, a = s.spans[p * 2], b = s.spans[p * 2 + 1];
          // (what goes on from one cube into the next is one space)
          if (n && Math.abs(c[n - 1] - a) < 1e-3 && src[n - 1] < 0) { c[n - 1] = b; continue; }
          f[n] = a; c[n] = b; g[n] = s.glow ? s.glow[p] : 0; src[n] = -1; n++;
        }
      }
      for (let q = 0; q < rooms.length; q++) {
        const r = rooms[q][1];
        for (let k = 0, m = 1 + (r.decks ? r.decks.length : 0); k < m; k++) {
          const a = floorOf(r, i, k);
          if (a > 5000) break;
          let p = n++;
          for (; p > 0 && f[p - 1] > a; p--) { f[p] = f[p - 1]; c[p] = c[p - 1]; g[p] = g[p - 1]; src[p] = src[p - 1]; }
          const d = k ? r.decks[k - 1] : r;
          f[p] = a; c[p] = ceilOf(r, i, k); g[p] = d.lit ? d.lit[i] : 0; src[p] = q * 16 + k;
        }
      }
      // (more than there is room for: those round the middle)
      let lo = 0;
      while (n - lo > STOREYS) { if (Math.abs(f[lo] - mid) > Math.abs(f[n - 1] - mid)) lo++; else n--; }
      if (n - lo > most) most = n - lo;
      for (let k = lo; k < n; k++) {
        const o = layer(k - lo);
        o.F[i] = f[k]; o.C[i] = c[k]; o.lit[i] = g[k];
        if (src[k] >= 0 && !(src[k] & 15)) { const r = rooms[src[k] >> 4][1]; if (r.soft?.[i]) { if (!o.soft) { o.soft = new Uint8Array(BB); o.G = new Float32Array(BB * 4); } o.soft[i] = 1; o.G.set(r.G.subarray(i * 4, i * 4 + 4), i * 4); } }
        if (src[k] >= 0) { const r = rooms[src[k] >> 4][1], d = src[k] & 15 ? r.decks[(src[k] & 15) - 1] : r; o.fm[i] = d.fm[i]; if (d.hold) o.hold[i] = d.hold[i]; }
      }
    }
    return Object.assign(out, layers[0], { wat, decks: most > 1 ? layers.slice(1, most) : null });
  }
}
// the air of a cube of the gym cell by cell, worked out on the spot
export function spansOf(rock, I, J, K) {
  const spanCount = new Uint8Array(BB), spans = [], col = [];
  for (let z = 0; z < B; z++) for (let x = 0; x < B; x++) {
    rock.column(I * SIDE + (x + 0.5) * CELL, K * SIDE + (z + 0.5) * CELL, J * SIDE, (J + 1) * SIDE, col);
    let n = 0;
    for (let q = 0; q < col.length; q += 2) if (col[q + 1] - col[q] >= 0.05) { spans.push(col[q], col[q + 1]); n++; }
    spanCount[x + z * B] = n;
  }
  return { spanCount, spans: Float32Array.from(spans), glow: null };
}
