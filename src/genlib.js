// Shared pieces of the generator: constants, the per-zone drawing context and a few field helpers.
// Pure JS (no three.js, no DOM) — used by worldgen.js and the per-level archetype files.

export const CELL = 0.5;      // metres per cell
export const B = 48;          // cells per block
export const STEP = 0.2;      // stair rise
export const RG = 5;          // blocks per exit region
export const SOLID = 1e4;
export const NOWATER = -1e4;
export const PIT_DEPTH = 90;
export const DOOR_H = 2.1;
export const SLAB = 0.4;      // thickness of the deck between two storeys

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
    this.emi = new Float32Array(n);
    this.emc = new Uint8Array(n);
    this.dd = new Uint8Array(n);
    this.keep = new Uint8Array(n);
    this.pending = [];
    this.props = [];
    // second storey (only on levels that use it): an optional open interval [F2, C2] above C
    this.F2 = this.C2 = this.fm2 = this.wm2 = this.cm2 = this.emi2 = this.emc2 = null;
    if (this.cfg.layers) {
      this.F2 = new Float32Array(n).fill(SOLID);
      this.C2 = new Float32Array(n).fill(SOLID);
      this.fm2 = new Uint8Array(n).fill(zd.pal.floor2);
      this.wm2 = new Uint8Array(n).fill(zd.pal.wall);
      this.cm2 = new Uint8Array(n).fill(zd.pal.ceil);
      this.emi2 = new Float32Array(n);
      this.emc2 = new Uint8Array(n);
    }
  }
  i(x, z) { return x + z * this.W; }
  inb(x, z) { return x >= 0 && z >= 0 && x < this.W && z < this.D; }
  sol(x, z) { return this.inb(x, z) && this.F[x + z * this.W] > 5000; }
  setSolid(x, z) {
    if (!this.inb(x, z)) return;
    const i = x + z * this.W;
    this.F[i] = SOLID; this.C[i] = SOLID;
    if (this.F2) { this.F2[i] = SOLID; this.C2[i] = SOLID; }
  }
  fillSolid(x0, z0, x1, z1) { for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) this.setSolid(x, z); }
  // one open interval from f to c (drops any second storey)
  single(x, z, f, c) {
    const i = x + z * this.W;
    this.F[i] = f; this.C[i] = c;
    if (this.F2) { this.F2[i] = SOLID; this.C2[i] = SOLID; }
  }
  // put a deck over the cell: the lower space keeps its floor and ends under the slab,
  // a second space runs from f2 up to c2
  deck(x, z, f2, c2, under = f2 - SLAB) {
    const i = x + z * this.W;
    if (this.F[i] > 5000) return;
    this.C[i] = under; this.F2[i] = f2; this.C2[i] = c2;
  }
  has2(x, z) { return !!this.F2 && this.F2[x + z * this.W] < 5000; }
  markKeep(x0, z0, x1, z1, v = 1) {
    x0 = Math.max(1, x0); z0 = Math.max(1, z0); x1 = Math.min(this.W, x1); z1 = Math.min(this.D, z1);
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) this.keep[x + z * this.W] = v;
  }
  anyKeep(x0, z0, x1, z1) {
    x0 = Math.max(0, x0); z0 = Math.max(0, z0); x1 = Math.min(this.W, x1); z1 = Math.min(this.D, z1);
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) if (this.keep[x + z * this.W]) return true;
    return false;
  }
  ring(wd) {
    const { W, D } = this;
    for (let z = 1; z < D; z++) for (let x = 1; x < W; x++)
      if (x <= wd || z <= wd || x >= W - wd || z >= D - wd) this.keep[x + z * W] = this.keep[x + z * W] || 1;
  }
  // queue a light fixture (validated once the geometry is final); o.up puts it in the second storey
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
