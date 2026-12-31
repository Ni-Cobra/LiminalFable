// Shared pieces of the generator: constants, the per-zone drawing context and a few field helpers.
// Pure JS (no three.js, no DOM) — used by worldgen.js and the per-level archetype files.

export const CELL = 0.5;      // metres per cell
export const B = 48;          // cells per block
export const STEP = 0.2;      // stair rise
export const RG = 4;          // blocks per exit region
export const SOLID = 1e4;
export const NOWATER = -1e4;
// a level whose rooms are set in rock (rock.js) has floors of them, one over another without end: floor L is all
// between L x FLOOR + FLOOR_LOW and as much under the next one. (Without end but for this: a cell whose floor is over
// 5000 is solid, so there are about a hundred of them up and a hundred down)
export const FLOOR = 48, FLOOR_LOW = -18;
export const PIT_DEPTH = 90;
export const DOOR_H = 2.1;
export const SLAB = 0.4;      // thickness of the deck between two storeys
export const STOREYS = 12;    // the most open spaces a cell can have, one above the other (rooms: `layers` in LEVELS, 4 at most; the rest is for the gym over and under them: air.js)

// The body (player.js, nav.js, the tests): how tall it stands, and the highest thing it steps onto
// without a jump or its hands. The generator's own stairs rise STEP at a time.
export const BODY = 1.75, STEP_UP = 0.5;
export const JUMP_UP = 0.8;       // ... with a jump at a walk or a run (jump.js)
export const LEDGE_UP = 1.5;      // ... and with its hands, a knee and some time (getup.js)
export const STOOP = 1.3;         // ... bent over: as much room over the edge as it needs where it comes from, and where it lets itself down
// how steep a face of rock (rock.js) may be and still be walked on: the least its normal may point up.
// Every steeper one, a wall, an overhang or a roof, has holds on it
export const WALK_NY = 0.7;
export const CLIMB_OVER = 1.61;   // (levels with `climbs`) zones further apart in height than this are joined by a wall to climb

// texture layers shared by convention between levels
export const LAYER = { PLASTER: 5, DOOR: 8, DARK: 9, SPECIAL: 10, SKY: 11, LIGHT: 15 };

// Swimming (the same rules in player.js, nav.js and test/gen.test.mjs). In water more than SWIM
// deep over the floor, a body holding Space swims with its feet SWIM under the surface (its head
// clear of it), at SWIM_SPEED of its pace on land, and can climb out onto any floor at most CLIMB
// above the surface (as high as a stair riser): that surface swimmer is what the walkability model
// checks. (Let go and it sinks, as deep as the water goes, and can always swim straight back up:
// see player.js.) Wading never slows you down more than swimming does.
export const SWIM = 1.3, CLIMB = 0.3, SWIM_SPEED = 0.75;
// what a body rests on in a cell with floor f and water w: the floor, or the water if it is too deep
export const support = (f, w) => (w - SWIM > f ? w - SWIM : f);
// your pace in water this deep, as a share of your pace on land
export const wade = (depth) => Math.max(SWIM_SPEED, 1 - 0.5 * Math.min(1, depth / 1.1));

// Balls (the playground: pit.js, arch-play.js). A cell may have them up to a height `bal`, lying on its
// first floor. A body sinks into them until it is SINK deep and no further (a fall carries it down
// deeper, and it works its way up again), so that is what it rests on, or the floor if that is higher.
// It may crawl out of them, however deep they are, onto anything at most CLIMB above them.
// ballPace: its pace in them, as a share of that on land
export const SINK = 1.0;
export const ballPace = (depth) => Math.max(0.3, 1 - 0.7 * Math.min(1, depth / SINK));

// ------------------------------------------------------------------------------------------
// The open spaces of a cell. A block (or a region, or a zone) has the first space of each of its
// cells in F / C and, where a level has storeys, the ones above it in `decks`: a list of
// { F, C, fm, ... }, from the bottom up. A cell without a second space has F = SOLID there, and in
// every deck above. k counts spaces from 0.
// ------------------------------------------------------------------------------------------
export const floorOf = (c, i, k) => (k ? c.decks[k - 1].F[i] : c.F[i]);
export const ceilOf = (c, i, k) => (k ? c.decks[k - 1].C[i] : c.C[i]);
export const finishOf = (c, i, k) => (k ? c.decks[k - 1].fm[i] : c.fm[i]);
// the space of cell i a body with its feet at y is in: the highest whose floor is no more than
// `rise` above them (0 if there is none)
export function storeyAt(c, i, y, rise = 0) {
  let k = 0;
  if (c.decks) for (let n = 0; n < c.decks.length && c.decks[n].F[i] <= y + rise; n++) k = n + 1;
  return k;
}
// is every height from lo to hi open in cell i?
export function openTo(c, i, lo, hi) {
  if (lo >= c.F[i] && hi <= c.C[i]) return true;
  if (c.decks) for (const d of c.decks) if (lo >= d.F[i] && hi <= d.C[i]) return true;
  return false;
}

// Is every height from lo to hi in cell i open to the eye, though a body is stopped there: netting, or the room round a post? (`veil`: a cell,
// from, to, for each such stretch of a block)
export function through(c, i, lo, hi) {
  if (!c.veil || !c.veil.length) return false;
  if (!c.veiled) { c.veiled = new Map(); for (let k = 0; k < c.veil.length; k += 3) { const at = c.veil[k]; if (!c.veiled.has(at)) c.veiled.set(at, []); c.veiled.get(at).push(c.veil[k + 1], c.veil[k + 2]); } }
  const q = c.veiled.get(i);
  if (q) for (let k = 0; k < q.length; k += 2) if (lo >= q[k] && hi <= q[k + 1]) return true;
  return false;
}

// Climbing walls. `hold` (one per space, like F) has a bit for every side of a cell on which the
// wall is covered in holds (or, on the baths, has a ladder: two cells side by side, the first an even one): 1 W, 2 E, 4 N, 8 S (the order of SIDES). Where the wall of cell j ends,
// for someone at its foot at height h in the cell beside it: the lowest floor of j above them,
// with nothing open in between; null if there is none (it goes up to the ceiling) or if it is no
// higher than a step.
export const SIDES = [[-1, 0], [1, 0], [0, -1], [0, 1]];
export function wallTop(c, j, h) {
  for (let k = 0, n = 1 + (c.decks ? c.decks.length : 0); k < n; k++) {
    const f = floorOf(c, j, k);
    if (f > 5000) return null;
    if (ceilOf(c, j, k) <= h + 0.1) continue;   // under their feet
    return f > h + STEP_UP + 1e-3 ? f : null;
  }
  return null;
}
export const holdOf = (c, i, k) => (k ? c.decks[k - 1].hold : c.hold)?.[i] || 0;

// Where a body can stand on the four cells (x..x+1, z..z+1) (a 2x2 footprint): at most STOREYS places,
// one above the other. `cells` is anything with the `cell(gx, gz)` / `ci` lookup of Chunks. Fills S
// (see `newStances`) and returns how many there are. Each stands on the highest thing under it (a
// floor, or water too deep to stand in), every two cells side by side no more than a step apart,
// with room over it. S.at[n]: the space it is in in each of the cells, four bits a cell: a body
// never changes storey inside a cell. `fly`: bands of air at least that tall instead, for something
// that is carried through them. `steep`: on a slope too steep to stand on as well (for someone who climbs it; S.steep says which).
// S.swim: 1 in deep water, 2 in balls, and S.out the highest floor it may climb out onto from there.
export const newStances = () => ({
  n: 0, stand: new Float32Array(STOREYS), head: new Float32Array(STOREYS), swim: new Uint8Array(STOREYS), out: new Float32Array(STOREYS), steep: new Uint8Array(STOREYS), at: new Uint16Array(STOREYS),
  f: new Float64Array(STOREYS * 4), c: new Float64Array(STOREYS * 4), w: new Uint8Array(4), b: new Float64Array(4), m: new Uint8Array(4),
});
const PAIRS = [[0, 1], [2, 3], [0, 2], [1, 3]];
const NEXT = [0, 0, 0, 0];
export function stances(S, cells, x, z, fly = 0, steep = false) {
  S.n = 0;
  for (let k = 0; k < 4; k++) {
    const c = cells.cell(x + (k & 1), z + (k >> 1)), i = cells.ci;
    if (!c || c.F[i] > 5000) return 0;
    const wet = c.wat[i], bal = c.bal && c.bal[i] > c.F[i] + 0.05 ? c.bal[i] : -1e9;
    S.f[k * STOREYS] = fly ? Math.max(c.F[i], wet, bal) : Math.max(support(c.F[i], wet), bal - SINK); S.b[k] = bal; S.c[k * STOREYS] = c.C[i];
    S.w[k] = wet > c.F[i] && S.f[k * STOREYS] > c.F[i] + 1e-3 ? 1 : 0;
    let m = 1;
    if (c.decks) for (const d of c.decks) { if (d.F[i] > 5000) break; S.f[k * STOREYS + m] = d.F[i]; S.c[k * STOREYS + m] = d.C[i]; m++; }
    S.m[k] = m;
  }
  let last = -1e9;
  NEXT[0] = NEXT[1] = NEXT[2] = NEXT[3] = 0;
  while (S.n < STOREYS) {
    // the next floor up, among the four cells
    let y = 1e9;
    for (let k = 0; k < 4; k++) {
      let m = NEXT[k];
      while (m < S.m[k] && S.f[k * STOREYS + m] <= last + 1e-3) m++;
      NEXT[k] = m;   // (they are in order: what is under the last one is done with)
      if (m < S.m[k] && S.f[k * STOREYS + m] < y) y = S.f[k * STOREYS + m];
    }
    if (y > 5000) break;
    last = y;
    let ok = true, hi = 1e9, swim = 0, out = -1e9, at = 0, slope = 0;
    for (let k = 0; k < 4 && ok; k++) {
      let m = NEXT[k] - 1;
      for (let q = m + 1; q < S.m[k] && S.f[k * STOREYS + q] <= y + 1e-3; q++) m = q;
      if (m < 0) { ok = false; break; }
      at |= m << (k * 4);
      if (S.c[k * STOREYS + m] < hi) hi = S.c[k * STOREYS + m];
      if (!m && S.w[k] && S.f[k * STOREYS] > y - 1e-3) { swim = 1; out = y + SWIM + CLIMB; }
      if (!m && S.b[k] > y) { swim = 2; out = Math.max(out, S.b[k] + CLIMB); }
    }
    if (!ok || hi - y < (fly || BODY)) continue;
    if (!fly) for (const [a, b] of PAIRS) if (Math.abs(S.f[a * STOREYS + ((at >> (a * 4)) & 15)] - S.f[b * STOREYS + ((at >> (b * 4)) & 15)]) > STEP_UP + 1e-3) { slope = 1; break; }
    if (slope && !steep) continue;
    S.stand[S.n] = y; S.head[S.n] = hi; S.swim[S.n] = swim; S.out[S.n] = out; S.steep[S.n] = slope; S.at[S.n] = at;
    S.n++;
  }
  return S.n;
}
// are two footprints (dx, dz) cells apart in the same space of every cell they share? (a, b: their
// S.at)
export function sameSpaces(a, b, dx, dz) {
  for (let k = 0; k < 4; k++) {
    const u = (k & 1) - dx, v = (k >> 1) - dz;
    if (u >= 0 && u <= 1 && v >= 0 && v <= 1 && ((a >> (k * 4)) & 15) !== ((b >> ((u + v * 2) * 4)) & 15)) return false;
  }
  return true;
}
// Can a body standing at height y on footprint (x, z) (in spaces `at`) climb the wall on side d of it?
// Both its cells must have holds on that side. Returns the height the wall ends at, or null. Whether
// there is somewhere to stand up there is for the caller to check (the footprint two cells on).
const FACING = [[0, 2], [1, 3], [0, 1], [2, 3]];
export function climbTop(cells, x, z, at, y, d) {
  let top = null;
  for (const k of FACING[d]) {
    const gx = x + (k & 1), gz = z + (k >> 1);
    let c = cells.cell(gx, gz);
    if (!c || !((holdOf(c, cells.ci, (at >> (k * 4)) & 15) >> d) & 1)) return null;
    c = cells.cell(gx + SIDES[d][0], gz + SIDES[d][1]);
    const t = c ? wallTop(c, cells.ci, y) : null;
    if (t === null || (top !== null && Math.abs(t - top) > STEP_UP)) return null;
    top = top === null ? t : Math.max(top, t);
  }
  return top;
}

// ------------------------------------------------------------------------------------------
// Zone generation context
// ------------------------------------------------------------------------------------------
export class Ctx {
  constructor(world, zd) {
    this.world = world; this.zd = zd; this.cfg = world.cfg;
    const W = (this.W = zd.bw * B), D = (this.D = zd.bh * B), n = W * D;
    this.gx0 = zd.bx * B; this.gz0 = zd.bz * B;
    this.base = zd.base; this.H = zd.H; this.pal = zd.pal;
    this.F = new Float32Array(n).fill(zd.base);
    this.C = new Float32Array(n).fill(zd.base + zd.H);
    this.fm = new Uint8Array(n).fill(zd.pal.floor);
    this.wm = new Uint8Array(n).fill(zd.pal.wall);
    this.cm = new Uint8Array(n).fill(zd.pal.ceil);
    this.wat = new Float32Array(n).fill(NOWATER);
    this.bal = this.cfg.balls ? new Float32Array(n).fill(NOWATER) : null;   // how high the balls in a cell come
    this.slides = [];  // what there is to slide down: { pts, r, tube, colour, ... } (arch-play.js, slide.js)
    this.grown = [];   // trees, hedges, sand, and what is painted by the vertex (growth.js)
    this.built = [];   // what is built of tubes, pads and girders, piece by piece (softplay.js)
    this.thin = null;  // cells that are solid to a body and hardly there to the eye and to the light (a post, a net): cell -> its spaces as they are seen (`seem`)
    this.bed = null;   // ... of those, the ones whose ground is drawn all the same
    this.mute = null;  // cells nothing is drawn of but the ceiling of the hall, the rest being `built`: the height of the ground there, for the walls of what is dug beside them
    this.belts = [];   // what runs (belts.js): moving walkways, baggage belts, carousels
    this.flaps = [];   // the strips of rubber where one goes through a wall: { x, y, z, tx, tz, half, h }
    this.shut = this.cfg.belts ? new Uint8Array(n) : null;   // ... and the cells behind them: nobody sees through
    this.toys = [];    // loose balls and balloons: x, y, z (metres), kind, colour each (toys.js)
    this.emi = new Float32Array(n);
    this.emc = new Uint8Array(n);
    this.dd = new Uint8Array(n);
    this.keep = new Uint8Array(n);
    this.pending = [];
    this.props = [];
    this.marks = [];   // lines painted on the floor: { x0, z0, x1, z1 (global cells), w (metres), colour, lift }
    this.soft = this.G = null;   // ground that bends: which cells, and the heights of their corners (relief.js)
    this.hold = this.cfg.climbs || this.cfg.joints ? new Uint8Array(n) : null;
    this.falls = [];   // water going over an edge: { x, z (cell corner it begins at), ax, w, nx, nz, y, to, spout } (sections.js, falls.js)
    this.bar = this.cfg.joints ? new Uint8Array(n) : null;   // what the archetype may not touch (sections.js)
    // the spaces above the first (only on levels with `layers`: how many a cell may have in all)
    this.decks = null;
    this.F2 = this.C2 = this.fm2 = this.wm2 = this.cm2 = this.emi2 = this.emc2 = null;
    if (this.cfg.layers > 1) {
      this.decks = Array.from({ length: this.cfg.layers - 1 }, () => ({
        F: new Float32Array(n).fill(SOLID), C: new Float32Array(n).fill(SOLID),
        fm: new Uint8Array(n).fill(zd.pal.floor2), wm: new Uint8Array(n).fill(zd.pal.wall), cm: new Uint8Array(n).fill(zd.pal.ceil),
        emi: new Float32Array(n), emc: new Uint8Array(n), hold: this.cfg.climbs ? new Uint8Array(n) : null,
      }));
      // (the second space by its own names, for the archetypes that only ever have two)
      const d = this.decks[0];
      this.F2 = d.F; this.C2 = d.C; this.fm2 = d.fm; this.wm2 = d.wm; this.cm2 = d.cm; this.emi2 = d.emi; this.emc2 = d.emc;
    }
  }
  i(x, z) { return x + z * this.W; }
  inb(x, z) { return x >= 0 && z >= 0 && x < this.W && z < this.D; }
  sol(x, z) { return this.inb(x, z) && this.F[x + z * this.W] > 5000; }
  setSolid(x, z) {
    if (!this.inb(x, z)) return;
    const i = x + z * this.W;
    this.F[i] = SOLID; this.C[i] = SOLID; if (this.bal) this.bal[i] = NOWATER;
    this.bare(i);
  }
  // nothing above the first space of cell i, and no holds on its walls
  bare(i) {
    if (this.decks) for (const d of this.decks) { d.F[i] = SOLID; d.C[i] = SOLID; if (d.hold) d.hold[i] = 0; }
    if (this.hold) this.hold[i] = 0;
  }
  fillSolid(x0, z0, x1, z1) { for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) this.setSolid(x, z); }
  // one open interval from f to c (drops anything above it)
  single(x, z, f, c) {
    const i = x + z * this.W;
    this.F[i] = f; this.C[i] = c;
    this.bare(i);
  }
  // balls over a rectangle of cells, up to height y
  pour(x0, z0, x1, z1, y) { for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) { const i = this.i(x, z); if (this.F[i] < y - 0.05) this.bal[i] = y; } }
  // the whole column at once: spaces [[floor, ceiling, { f, w, c } finishes], ...] from the bottom up
  // (none: solid)
  column(x, z, list) {
    if (!list.length) return this.setSolid(x, z);
    const i = x + z * this.W;
    this.bare(i);
    list.forEach(([f, c, m], k) => {
      const d = k ? this.decks[k - 1] : this;
      d.F[i] = f; d.C[i] = c;
      if (m) { d.fm[i] = m.f; d.wm[i] = m.w; d.cm[i] = m.c; }
    });
  }
  // the cell is seen and lit as if its spaces were these ([floor, ceiling, { f, w, c }], as for `column`), whatever a body finds there
  seem(x, z, list) { (this.thin ||= new Map()).set(x + z * this.W, list); }
  // ... and none of its faces are drawn. y: how high the ground is there
  hush(x, z, y, bed = false) { if (bed || this.bed) (this.bed ||= new Uint8Array(this.W * this.D))[x + z * this.W] = +bed; (this.mute ||= new Float32Array(this.W * this.D).fill(NOWATER))[x + z * this.W] = y; }
  // holds on side `dir` (0 W, 1 E, 2 N, 3 S) of the walls of space k of cell (x, z)
  setHold(x, z, k, dir) { (k ? this.decks[k - 1] : this).hold[x + z * this.W] |= 1 << dir; }
  // put a deck over the cell: the lower space keeps its floor and ends under the slab,
  // a second space runs from f2 up to c2
  deck(x, z, f2, c2, under = f2 - SLAB) {
    const i = x + z * this.W;
    if (this.F[i] > 5000) return;
    this.C[i] = under; this.F2[i] = f2; this.C2[i] = c2;
  }
  markKeep(x0, z0, x1, z1, v = 1) {
    x0 = Math.max(1, x0); z0 = Math.max(1, z0); x1 = Math.min(this.W, x1); z1 = Math.min(this.D, z1);
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) this.keep[x + z * this.W] = v;
  }
  anyKeep(x0, z0, x1, z1) {
    x0 = Math.max(0, x0); z0 = Math.max(0, z0); x1 = Math.min(this.W, x1); z1 = Math.min(this.D, z1);
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) if (this.keep[x + z * this.W]) return true;
    return false;
  }
  // is any of a rectangle not the archetype's own?
  barred(x0, z0, x1, z1) {
    if (this.bar) for (let z = Math.max(0, z0); z < Math.min(this.D, z1); z++) for (let x = Math.max(0, x0); x < Math.min(this.W, x1); x++) if (this.bar[x + z * this.W]) return true;
    return false;
  }
  ring(wd) {
    const { W, D } = this;
    for (let z = 1; z < D; z++) for (let x = 1; x < W; x++)
      if (x <= wd || z <= wd || x >= W - wd || z >= D - wd) this.keep[x + z * W] = this.keep[x + z * W] || 1;
  }
  // queue a light fixture (validated once the geometry is final); o.up: which space above the first
  // it hangs in (true: the second)
  light(x, z, w, d, o = {}) { this.pending.push({ x, z, w, d, ...o }); }
  panel(x, z, o = {}) {
    const s = o.size || this.zd.lsize;
    const w = s[0], d = s[1];
    x -= w >> 1; z -= d >> 1;
    x -= (this.gx0 + x) & 1; z -= (this.gz0 + z) & 1;
    this.light(x, z, w, d, { well: this.zd.lwell, ...o });
  }
  lightGrid(r, px, pz, p, o) {
    const ox = r.int(3, 2 + px), oz = r.int(3, 2 + pz);
    for (let z = oz; z < this.D - 2; z += pz) for (let x = ox; x < this.W - 2; x += px) if (r() < p) this.panel(x, z, o);
  }
}

// BFS distance (in cells) to the nearest source cell; `eight` uses the chessboard metric
export function distField(W, D, src, eight) {
  const d = new Int16Array(W * D).fill(-1);
  const q = new Int32Array(W * D);
  let qh = 0, qt = 0;
  for (let i = 0; i < W * D; i++) if (src[i]) { d[i] = 0; q[qt++] = i; }
  while (qh < qt) {
    const i = q[qh++], x = i % W, z = (i / W) | 0, nd = d[i] + 1;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dz) continue;
      if (!eight && dx && dz) continue;
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= W || nz >= D) continue;
      const j = nx + nz * W;
      if (d[j] < 0) { d[j] = nd; q[qt++] = j; }
    }
  }
  return d;
}

export function lines(r, len, smin, smax) {
  const xs = [0];
  let x = 0;
  for (;;) { x += r.int(smin, smax); if (x > len - 4) break; xs.push(x); }
  xs.push(len);
  return xs;
}

export function addWater(c, wl) {
  const n = c.W * c.D;
  for (let i = 0; i < n; i++) if (c.F[i] < wl - 0.04) c.wat[i] = wl;
}

// Force a height field (in metres) to be 1-step Lipschitz so every cell can be walked onto from
// its neighbours: min-plus envelope, two raster passes are exact for the Manhattan metric.
export function walkable(h, W, D) {
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const i = x + z * W;
    if (x > 0) h[i] = Math.min(h[i], h[i - 1] + STEP);
    if (z > 0) h[i] = Math.min(h[i], h[i - W] + STEP);
  }
  for (let z = D - 1; z >= 0; z--) for (let x = W - 1; x >= 0; x--) {
    const i = x + z * W;
    if (x < W - 1) h[i] = Math.min(h[i], h[i + 1] + STEP);
    if (z < D - 1) h[i] = Math.min(h[i], h[i + W] + STEP);
  }
  return h;
}

// Fill back any sunken cell that a 2x2 footprint could not walk (or swim and climb) out of one
// riser at a time (the same model as test/gen.test.mjs, without ceilings).
export function fillTraps(c, fm) {
  const { W, D, F, wat, base } = c, n = W * D, UP = STEP + 0.06;
  const E = new Float32Array(n);   // what a body rests on: the floor, or water too deep to stand in
  for (let i = 0; i < n; i++) E[i] = support(F[i], wat[i]);
  const fits = (i) => {
    const a = E[i], b = E[i + 1], d = E[i + W], e = E[i + W + 1];
    return a < 5000 && b < 5000 && d < 5000 && e < 5000 && Math.abs(a - b) <= UP && Math.abs(d - e) <= UP && Math.abs(a - d) <= UP && Math.abs(b - e) <= UP;
  };
  const top = (i) => Math.max(E[i], E[i + 1], E[i + W], E[i + W + 1]);
  const swims = (i) => top(i) > Math.max(F[i], F[i + 1], F[i + W], F[i + W + 1]) + 1e-3;
  const ok = new Uint8Array(n), seen = new Uint8Array(n), q = [];
  for (let z = 0; z < D - 1; z++) for (let x = 0; x < W - 1; x++) {
    const i = x + z * W;
    if (fits(i) && Math.min(E[i], E[i + 1], E[i + W], E[i + W + 1]) >= base - 0.01) { seen[i] = 1; q.push(i); }
  }
  while (q.length) {
    const i = q.pop(), x = i % W, z = (i / W) | 0;
    ok[i] = ok[i + 1] = ok[i + W] = ok[i + W + 1] = 1;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= W - 1 || nz >= D - 1) continue;
      const j = nx + nz * W;
      if (seen[j] || !fits(j)) continue;
      // next door it is a riser; two cells off, a swimmer in j climbing out onto i
      if (Math.abs(dx + dz) === 1 || (swims(j) && top(i) <= top(j) + SWIM + CLIMB)) { seen[j] = 1; q.push(j); }
    }
  }
  for (let i = 0; i < n; i++) if (!ok[i] && F[i] < base - 0.01) { F[i] = base; c.wat[i] = NOWATER; if (fm !== undefined) c.fm[i] = fm; }
}

// the quaternion that takes x, y, z to three unit vectors at right angles
export function basis(x, y, z) {
  const t = x[0] + y[1] + z[2];
  if (t > 0) { const s = Math.sqrt(t + 1) * 2; return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
  if (x[0] > y[1] && x[0] > z[2]) { const s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
  if (y[1] > z[2]) { const s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
  const s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2;
  return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
}
