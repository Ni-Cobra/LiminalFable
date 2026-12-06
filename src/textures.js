// All surfaces are painted procedurally into one array texture per level (NL layers of 512 px).
import * as THREE from 'three';

const S = 512;
export const NL = 24;

function rnd(x, y, s) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// tileable smooth noise: px/py lattice cells across the texture
function tn(x, y, px, py, s) {
  const u = (x / S) * px, v = (y / S) * py;
  const xi = Math.floor(u), yi = Math.floor(v);
  let fx = u - xi, fy = v - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % px) + px) % px, x1 = (x0 + 1) % px, y0 = ((yi % py) + py) % py, y1 = (y0 + 1) % py;
  const a = rnd(x0, y0, s), b = rnd(x1, y0, s), c = rnd(x0, y1, s), d = rnd(x1, y1, s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
const fbm = (x, y, p, s) => tn(x, y, p, p, s) * 0.5 + tn(x, y, p * 2, p * 2, s + 1) * 0.3 + tn(x, y, p * 4, p * 4, s + 2) * 0.2;
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const carpet = (base, seed) => (x, y) => {
  const fiber = 0.82 + 0.36 * rnd(x, y, seed);
  const blot = 0.88 + 0.24 * fbm(x, y, 6, seed + 5);
  const twill = ((x + y * 2) & 7) < 2 ? 0.94 : 1;
  const fleck = rnd(x >> 1, y >> 1, seed + 9) > 0.985 ? 1.25 : 1;
  return mul(base, fiber * blot * twill * fleck);
};
const plaster = (base, seed, amt = 0.1) => (x, y) => mul(base, 1 - amt / 2 + amt * fbm(x, y, 5, seed) + 0.03 * (rnd(x, y, seed) - 0.5));
const tiles = (n, base, grout, vary, seed, alt) => (x, y) => {
  const px = S / n, tx = Math.floor(x / px), ty = Math.floor(y / px);
  const fx = x - tx * px, fy = y - ty * px;
  const edge = Math.min(fx, px - fx, fy, px - fy);
  if (edge < Math.max(1.2, px * 0.03)) return mul(grout, 0.9 + 0.2 * rnd(x, y, seed));
  let c = alt && (tx + ty) & 1 ? alt : base;
  c = mul(c, 1 + vary * (rnd(tx, ty, seed) - 0.5));
  const glaze = 1 + 0.05 * ((fy - fx) / px) + (edge < px * 0.09 ? -0.04 : 0);
  return mul(c, glaze * (0.985 + 0.03 * rnd(x, y, seed + 3)));
};

// a door leaf (1 m x 2.1 m, v up) in its frame
const door = (frame, leaf, knob, seed) => (x, y) => {
  const u = x / S, v = y / S;
  if (v < 0.01) return [0.01, 0.01, 0.01];
  if (u < 0.07 || u > 0.93 || v > 0.958) return mul(frame, 0.85 + 0.3 * tn(x, y, 4, 40, seed));
  if (u < 0.08 || u > 0.92 || v > 0.951) return [0.03, 0.02, 0.015];
  let k = 0.85 + 0.3 * tn(x, y, 40, 3, seed + 1);
  const panel = (v0, v1) => {
    if (u > 0.2 && u < 0.8 && v > v0 && v < v1) {
      const e = Math.min(u - 0.2, 0.8 - u) * 2.1 < 0.03 || Math.min(v - v0, v1 - v) < 0.014;
      k *= e ? 0.6 : 0.9;
    }
  };
  panel(0.09, 0.44); panel(0.53, 0.9);
  const kx = (u - 0.855) / 0.03, ky = (v - 0.47) / (0.03 / 2.1);
  const kd = kx * kx + ky * ky;
  if (kd < 1) return mul(knob, 0.5 + 0.7 * Math.max(0, 1 - Math.hypot(kx + 0.3, ky - 0.3)));
  if (kd < 1.9) k *= 0.6;
  return mul(leaf, k);
};
// terrazzo: chips of stone in a ground, with thin metal joints every metre
const terrazzo = (base, chips, seed) => (x, y) => {
  const edge = Math.min(x, S - x, y, S - y);
  if (edge < 1.5) return [0.55, 0.47, 0.25];
  let c = mul(base, 0.95 + 0.1 * fbm(x, y, 4, seed));
  for (let k = 0; k < 3; k++) {
    const q = 3 + k * 2, cx = Math.floor(x / q), cy = Math.floor(y / q), h = rnd(cx, cy, seed + 10 + k);
    if (h > 0.8) {
      const ox = (rnd(cx, cy, seed + 20 + k) - 0.5) * q * 0.5, oy = (rnd(cx, cy, seed + 30 + k) - 0.5) * q * 0.5;
      if (Math.hypot(x - (cx + 0.5) * q - ox, y - (cy + 0.5) * q - oy) < q * (0.25 + 0.2 * rnd(cx, cy, seed + 40))) c = mul(chips[Math.floor(h * 97) % chips.length], 0.9 + 0.2 * rnd(cx, cy, seed + 50));
    }
  }
  return c;
};
// horizontal boards or slats: `n` per metre, each with a lit top edge and a shadow under it
const boards = (n, base, seed, depth = 0.25) => (x, y) => {
  const h = S / n, k = Math.floor(y / h), fy = (y - k * h) / h;
  const shade = fy < 0.1 ? 1 - depth * 1.6 : fy > 0.9 ? 1 + depth * 0.3 : 1 - depth * 0.25 * (1 - fy);
  return mul(base, shade * (0.94 + 0.12 * rnd(k, 0, seed)) * (0.95 + 0.1 * tn(x, y, 6, 48, seed + 1)));
};
// running bond: bricks or blocks, nx across and ny courses per metre
const bond = (nx, ny, base, mortar, vary, seed) => (x, y) => {
  const bh = S / ny, row = Math.floor(y / bh), bw = S / nx, xx = (x + (row & 1) * bw * 0.5) % S, col = Math.floor(xx / bw);
  const fx = xx - col * bw, fy = y - row * bh, edge = Math.min(fx, bw - fx, fy, bh - fy);
  if (edge < Math.max(1.5, bh * 0.07)) return mul(mortar, 0.9 + 0.2 * rnd(x, y, seed));
  return mul(base, (1 + vary * (rnd(col, row, seed + 1) - 0.5)) * (0.9 + 0.2 * fbm(x, y, 12, seed + 2)));
};
const speckle = (base, amt, seed, big = 0.985) => (x, y) => {
  const k = 1 - amt / 2 + amt * rnd(x, y, seed), peb = rnd(x >> 1, y >> 1, seed + 3) > big ? 1.9 : 1;
  return mul(base, k * peb * (0.85 + 0.3 * fbm(x, y, 5, seed + 5)));
};

function paint(level) {
  const L = new Array(NL).fill(null);
  if (level === 0) {
    L[0] = carpet([0.5, 0.43, 0.25], 1);
    L[1] = carpet([0.3, 0.36, 0.33], 2);
    L[2] = (x, y) => {   // yellowed wallpaper with a faint lozenge
      const u = x / S, v = y / S;
      const stripe = Math.sin(u * Math.PI * 16) * 0.018;
      const du = Math.abs(((u * 8) % 1) - 0.5), dv = Math.abs(((v * 8 + (Math.floor(u * 8) & 1) * 0.5) % 1) - 0.5);
      const loz = du + dv < 0.2 ? (du + dv < 0.12 ? 0.95 : 1.05) : 1;
      const streak = 0.92 + 0.16 * tn(x, y, 24, 2, 11);
      const stain = 0.9 + 0.2 * fbm(x, y, 3, 12);
      return mul([0.69, 0.6, 0.33], (1 + stripe) * loz * streak * stain * (0.98 + 0.04 * rnd(x, y, 13)));
    };
    L[3] = (x, y) => {   // pale sage stripes
      const u = x / S;
      const s = Math.floor(u * 16) & 1;
      const base = s ? [0.6, 0.64, 0.47] : [0.69, 0.71, 0.55];
      const line = (u * 16) % 1 < 0.06 ? 0.9 : 1;
      return mul(base, line * (0.9 + 0.2 * fbm(x, y, 3, 21)) * (0.94 + 0.12 * tn(x, y, 32, 2, 22)));
    };
    L[4] = (x, y) => {   // acoustic ceiling tiles, 0.5 m
      const px = S / 2, fx = x % px, fy = y % px;
      const edge = Math.min(fx, px - fx, fy, px - fy);
      if (edge < 3) return [0.36, 0.34, 0.28];
      let k = 0.93 + 0.1 * fbm(x, y, 8, 31);
      if (rnd(x >> 1, y >> 1, 32) > 0.955) k *= 0.6;
      if (tn(x, y, 20, 20, 33) > 0.84) k *= 0.8;
      if (edge < 6) k *= 0.9;
      return mul([0.76, 0.73, 0.62], k);
    };
    L[5] = plaster([0.72, 0.7, 0.62], 41);
    L[6] = (x, y) => {   // wood panelling, 12.5 cm planks
      const pw = S / 8, p = Math.floor(x / pw), fx = x - p * pw;
      if (fx < 2) return [0.1, 0.07, 0.04];
      const tone = 0.8 + 0.4 * rnd(p, 0, 51);
      const grain = 0.8 + 0.4 * tn(x + p * 37, y, 64, 3, 52) * (0.7 + 0.6 * tn(x, y, 16, 1, 53));
      return mul([0.4, 0.26, 0.14], tone * grain);
    };
    L[7] = (x, y) => {   // linoleum checker, 25 cm
      const q = S / 4, a = (Math.floor(x / q) + Math.floor(y / q)) & 1;
      const fx = x % q, fy = y % q, edge = Math.min(fx, q - fx, fy, q - fy);
      const base = a ? [0.56, 0.53, 0.42] : [0.3, 0.31, 0.27];
      const speck = rnd(x, y, 61) > 0.93 ? 1.18 : 1;
      return mul(base, speck * (edge < 1.5 ? 0.7 : 1) * (0.88 + 0.24 * fbm(x, y, 5, 62)));
    };
    L[8] = door([0.2, 0.14, 0.09], [0.4, 0.28, 0.16], [0.72, 0.6, 0.3], 71);
    L[9] = plaster([0.045, 0.04, 0.035], 81, 0.5);
    L[10] = (x, y) => {  // carpet gone dark and damp
      const c = carpet([0.5, 0.43, 0.25], 1)(x, y);
      return mul(c, 0.22 + 0.3 * fbm(x, y, 4, 91));
    };
  } else if (level === 1) {
    L[0] = tiles(8, [0.84, 0.86, 0.84], [0.5, 0.54, 0.54], 0.06, 101);
    L[1] = tiles(16, [0.5, 0.78, 0.82], [0.72, 0.84, 0.84], 0.16, 102);
    L[2] = tiles(4, [0.86, 0.87, 0.85], [0.56, 0.58, 0.57], 0.04, 103);
    L[3] = tiles(8, [0.16, 0.46, 0.46], [0.5, 0.62, 0.6], 0.14, 104);
    L[4] = plaster([0.8, 0.82, 0.82], 105, 0.06);
    L[5] = plaster([0.55, 0.56, 0.55], 106, 0.18);
    L[6] = tiles(8, [0.07, 0.11, 0.2], [0.24, 0.3, 0.36], 0.25, 107);
    L[7] = tiles(4, [0.86, 0.87, 0.85], [0.5, 0.55, 0.56], 0.05, 108, [0.3, 0.58, 0.66]);
    L[9] = plaster([0.03, 0.035, 0.04], 109, 0.5);
    L[10] = () => [0.97, 0.97, 0.97];
  } else if (level === 2) {   // the mall after hours (0 and 1 are only ever the hallways' floors)
    L[0] = terrazzo([0.76, 0.72, 0.64], [[0.42, 0.34, 0.28], [0.88, 0.86, 0.8], [0.56, 0.4, 0.3], [0.3, 0.3, 0.31]], 201);
    L[1] = (x, y) => {   // big polished slabs, 1 m, hairline joints, a faint vein
      const q = S / 2, tx = Math.floor(x / q), ty = Math.floor(y / q), fx = x - tx * q, fy = y - ty * q;
      if (Math.min(fx, q - fx, fy, q - fy) < 1) return [0.3, 0.29, 0.27];
      const vein = Math.pow(1 - Math.abs(tn(x + tx * 97, y + ty * 61, 6, 6, 231) - 0.5) * 2, 18) * 0.12;
      return mul([0.66, 0.64, 0.6], (0.93 + 0.1 * rnd(tx, ty, 232)) * (0.96 + 0.06 * fbm(x, y, 4, 233)) - vein);
    };
    L[2] = (x, y) => {   // cream wall panels, a joint every metre and a rail line
      const edge = Math.min(x, S - x), k = edge < 2 ? 0.8 : 1, v = y / S;
      const rail = v > 0.46 && v < 0.5 ? 0.86 : 1;
      return mul([0.8, 0.76, 0.67], k * rail * (0.95 + 0.1 * fbm(x, y, 3, 203)));
    };
    L[3] = (x, y) => {   // supermarket vinyl, 50 cm squares, speckled
      const c = tiles(2, [0.74, 0.74, 0.71], [0.56, 0.56, 0.53], 0.05, 234)(x, y);
      return rnd(x, y, 235) > 0.96 ? mul(c, 0.8) : rnd(x >> 1, y >> 1, 236) > 0.992 ? mul(c, 0.55) : c;
    };
    L[4] = (x, y) => {   // lay-in ceiling tiles, 0.5 m
      const px = S / 2, fx = x % px, fy = y % px, edge = Math.min(fx, px - fx, fy, px - fy);
      if (edge < 3) return [0.52, 0.52, 0.5];
      return mul([0.84, 0.84, 0.81], (0.95 + 0.08 * fbm(x, y, 8, 206)) * (rnd(x >> 1, y >> 1, 207) > 0.97 ? 0.75 : 1));
    };
    L[5] = plaster([0.7, 0.7, 0.67], 208, 0.1);
    L[6] = (x, y) => {   // dark carpet with confetti
      let c = carpet([0.1, 0.11, 0.2], 209)(x, y);
      const q = 16, cx = Math.floor(x / q), cy = Math.floor(y / q), h = rnd(cx, cy, 210);
      if (h > 0.55) {
        const ang = rnd(cx, cy, 211) * Math.PI, dx = x - (cx + 0.5) * q, dy = y - (cy + 0.5) * q;
        const a = dx * Math.cos(ang) + dy * Math.sin(ang), b = -dx * Math.sin(ang) + dy * Math.cos(ang);
        if (Math.abs(a) < 6 && Math.abs(b) < 1.4) c = mul([[0.75, 0.25, 0.5], [0.2, 0.65, 0.65], [0.8, 0.7, 0.25]][Math.floor(h * 131) % 3], 0.7 + 0.5 * rnd(x, y, 212));
      }
      return c;
    };
    L[7] = speckle([0.36, 0.36, 0.34], 0.12, 213, 0.997);   // concrete
    L[8] = door([0.3, 0.31, 0.32], [0.46, 0.48, 0.5], [0.7, 0.7, 0.72], 214);
    L[9] = plaster([0.025, 0.025, 0.028], 215, 0.5);
    L[10] = (x, y) => {  // escalator tread: ribbed steel
      const rib = ((x >> 2) & 1) ^ ((y >> 5) & 1) ? 1 : 0.62;
      return mul([0.34, 0.35, 0.37], rib * (0.9 + 0.2 * rnd(x >> 2, y >> 2, 216)));
    };
    // goods on shelves: four shelves to a texture, packs of every colour, gaps where nobody restocked
    const packs = [[0.7, 0.16, 0.12], [0.85, 0.7, 0.2], [0.18, 0.3, 0.6], [0.86, 0.84, 0.8], [0.2, 0.5, 0.26], [0.85, 0.42, 0.12], [0.5, 0.2, 0.45], [0.3, 0.6, 0.7]];
    const shelf = [];
    for (let k = 0; k < 4; k++) {
      const row = [];
      for (let x = 0; x < S;) {
        const w = 10 + Math.floor(rnd(k, x, 241) * 34), gap = rnd(k, x, 242) < 0.2;
        row.push({ x0: x, x1: Math.min(S, x + w), gap, h: 40 + Math.floor(rnd(k, x, 243) * 70), c: packs[Math.floor(rnd(k, x, 244) * packs.length)], n: 1 + Math.floor(rnd(k, x, 245) * 4) });
        x += w;
      }
      shelf.push(row);
    }
    L[12] = (x, y) => {
      const k = Math.floor(y / (S / 4)), fy = y - k * (S / 4);
      if (fy < 9) return mul([0.62, 0.63, 0.64], fy < 2 ? 0.4 : 0.9 + 0.1 * rnd(x, k, 246));   // the shelf edge
      const p = shelf[k].find((q) => x >= q.x0 && x < q.x1);
      const back = mul([0.16, 0.16, 0.17], (((x >> 3) + (y >> 3)) & 1 ? 1 : 0.8) * (0.9 + 0.2 * rnd(x >> 3, y >> 3, 247)));
      if (!p || p.gap || fy - 9 > p.h) return back;
      const fx = (x - p.x0) % Math.max(4, Math.floor((p.x1 - p.x0) / p.n));
      if (fx < 1) return mul(p.c, 0.45);
      const label = fy - 9 > p.h * 0.35 && fy - 9 < p.h * 0.6 ? 1.35 : 1;
      return mul(p.c, label * (0.85 + 0.15 * (1 - (fy - 9) / p.h)) * (0.92 + 0.16 * rnd(x >> 2, y >> 2, 248)));
    };
    L[13] = (x, y) => mul([0.56, 0.57, 0.59], 0.85 + 0.3 * tn(x, y, 3, 96, 218));   // brushed metal
    L[14] = (x, y) => {  // strip floor, pale and varnished
      const pw = S / 10, p = Math.floor(x / pw), fx = x - p * pw, yy = (y + Math.floor(rnd(p, 0, 251) * S)) % S;
      if (fx < 1.2 || yy < 2) return [0.2, 0.14, 0.08];
      return mul([0.62, 0.46, 0.27], (0.85 + 0.3 * rnd(p, 0, 252)) * (0.9 + 0.2 * tn(x + p * 31, y, 48, 2, 253)));
    };
    L[16] = boards(12, [0.47, 0.48, 0.5], 220, 0.5);        // roller shutter
    L[17] = (x, y) => {  // teal laminate in tall strips
      const pw = S / 4, p = Math.floor(x / pw), fx = x - p * pw;
      if (fx < 2) return [0.05, 0.1, 0.1];
      return mul([0.13, 0.42, 0.42], (0.9 + 0.2 * rnd(p, 0, 204)) * (0.93 + 0.14 * tn(x, y, 3, 30, 205)));
    };
    L[18] = (x, y) => {  // coral gloss panels, 50 cm
      const pw = S / 2, fx = x % pw;
      if (fx < 2) return [0.2, 0.07, 0.06];
      return mul([0.74, 0.3, 0.25], (0.9 + 0.12 * (1 - fx / pw)) * (0.95 + 0.08 * fbm(x, y, 3, 254)));
    };
    L[19] = (x, y) => {  // black and white checker, 25 cm, worn
      const q = S / 4, a = (Math.floor(x / q) + Math.floor(y / q)) & 1;
      const fx = x % q, fy = y % q, edge = Math.min(fx, q - fx, fy, q - fy);
      return mul(a ? [0.78, 0.77, 0.72] : [0.08, 0.08, 0.09], (edge < 1.5 ? 0.8 : 1) * (0.9 + 0.2 * fbm(x, y, 5, 255)));
    };
  } else {   // the estate
    const asphalt = speckle([0.085, 0.085, 0.09], 0.5, 301);
    const line = (x, y, d) => (d < 0.065 * S ? mix(asphalt(x, y), [0.62, 0.6, 0.5], 0.75 * (0.6 + 0.4 * fbm(x, y, 10, 302))) : asphalt(x, y));
    L[0] = asphalt;
    L[1] = (x, y) => {   // paving slabs, 0.5 m
      const q = S / 2, fx = x % q, fy = y % q, edge = Math.min(fx, q - fx, fy, q - fy);
      if (edge < 2) return [0.14, 0.14, 0.13];
      return mul([0.4, 0.4, 0.38], (0.9 + 0.12 * rnd(Math.floor(x / q), Math.floor(y / q), 303)) * (0.9 + 0.2 * fbm(x, y, 10, 304)) * (0.96 + 0.08 * rnd(x, y, 305)));
    };
    L[2] = boards(8, [0.78, 0.78, 0.73], 306);
    L[3] = bond(4, 12, [0.4, 0.2, 0.15], [0.46, 0.44, 0.4], 0.35, 307);
    L[4] = plaster([0.72, 0.72, 0.69], 308, 0.08);
    L[5] = (x, y) => mul([0.68, 0.63, 0.52], (0.95 + 0.1 * fbm(x, y, 3, 309)) * (1 + 0.02 * Math.sin((x / S) * Math.PI * 24)));
    L[6] = (x, y) => {   // roof tiles in courses
      const h = S / 6, row = Math.floor(y / h), w = S / 5, xx = (x + (row & 1) * w * 0.5) % S, col = Math.floor(xx / w);
      const fy = (y - row * h) / h, fx = (xx - col * w) / w;
      const k = (fy < 0.12 ? 0.5 : 0.8 + 0.3 * fy) * (fx < 0.04 ? 0.6 : 1) * (0.85 + 0.3 * rnd(col, row, 310));
      return mul([0.19, 0.15, 0.14], k * (0.9 + 0.2 * rnd(x, y, 311)));
    };
    L[7] = (x, y) => {   // turf, mown in bands
      const band = Math.floor((y / S) * 2) & 1 ? 1.08 : 0.94;
      return mul([0.11, 0.22, 0.08], band * (0.7 + 0.6 * rnd(x, y >> 2, 312)) * (0.85 + 0.3 * fbm(x, y, 8, 313)));
    };
    L[8] = door([0.74, 0.74, 0.7], [0.36, 0.1, 0.09], [0.72, 0.6, 0.3], 314);
    L[9] = (x, y) => {   // pebbledash (the estate has no use for the dark layer)
      const p = rnd(x >> 1, y >> 1, 315), k = p > 0.8 ? 1.2 : p < 0.2 ? 0.74 : 0.9 + 0.2 * rnd(x, y, 328);
      return mul([0.52, 0.5, 0.45], k * (0.86 + 0.28 * fbm(x, y, 6, 329)));
    };
    L[10] = () => [1.0, 0.98, 0.93];
    L[11] = (x, y) => {  // the sky: paint on panels, 4 m to a panel
      const edge = Math.min(x, S - x, y, S - y);
      const cloud = Math.pow(fbm(x, y, 3, 316), 3) * 1.6;
      let c = mix([0.1, 0.14, 0.36], [0.3, 0.33, 0.52], Math.min(1, cloud));
      const q = 32, cx = Math.floor(x / q), cy = Math.floor(y / q), h = rnd(cx, cy, 317);
      if (h > 0.9) {   // painted stars
        const d = Math.hypot(x - (cx + 0.3 + 0.4 * rnd(cx, cy, 326)) * q, y - (cy + 0.3 + 0.4 * rnd(cx, cy, 327)) * q);
        if (d < 2.5 + (h - 0.9) * 45) c = [1, 0.97, 0.8];
      }
      return edge < 1.5 ? mul(c, 0.45) : c;
    };
    L[12] = (x, y) => {  // clipped hedge
      const leaf = rnd(x >> 2, y >> 2, 318), k = leaf > 0.7 ? 1.5 : leaf < 0.25 ? 0.45 : 1;
      return mul([0.05, 0.12, 0.045], k * (0.7 + 0.6 * fbm(x, y, 12, 319)));
    };
    L[13] = carpet([0.42, 0.36, 0.29], 320);
    L[14] = (x, y) => line(x, y, Math.min(x, S - x));   // a painted line along z
    L[16] = (x, y) => line(x, y, Math.min(y, S - y));   // and along x
    L[17] = (x, y) => {  // sectional garage door
      const h = S / 2, fy = (y % h) / h, rib = (x % (S / 4)) < 3 ? 0.85 : 1;
      return mul([0.66, 0.66, 0.63], (fy < 0.04 ? 0.5 : fy > 0.94 ? 0.75 : 1) * rib * (0.94 + 0.1 * fbm(x, y, 6, 321)));
    };
    L[18] = boards(8, [0.42, 0.5, 0.55], 322);
    L[19] = (x, y) => {  // strip floor, varnished
      const pw = S / 10, p = Math.floor(x / pw), fx = x - p * pw, yy = (y + Math.floor(rnd(p, 0, 323) * S)) % S;
      if (fx < 1.2 || yy < 2) return [0.14, 0.09, 0.05];
      return mul([0.5, 0.34, 0.17], (0.85 + 0.3 * rnd(p, 0, 324)) * (0.9 + 0.2 * tn(x + p * 31, y, 48, 2, 325)));
    };
    // inside the ranges of flats
    L[20] = (x, y) => {  // wallpaper gone yellow: a stripe and a little sprig, water stains
      const u = x / S, v = y / S;
      const stripe = Math.floor(u * 10) & 1 ? 0.93 : 1;
      const cx = ((u * 5) % 1) - 0.5, cy = ((v * 5 + (Math.floor(u * 5) & 1) * 0.5) % 1) - 0.5;
      const sprig = cx * cx * 3 + cy * cy < 0.02 ? 0.78 : 1;
      const stain = 0.84 + 0.22 * fbm(x, y, 3, 331) - (tn(x, y, 6, 2, 335) > 0.8 ? 0.12 : 0);
      return mul([0.62, 0.55, 0.4], stripe * sprig * stain * (0.97 + 0.06 * rnd(x, y, 332)));
    };
    L[21] = tiles(8, [0.78, 0.82, 0.78], [0.42, 0.45, 0.43], 0.06, 333);   // bathroom tile, 12.5 cm
    L[22] = (x, y) => {  // kitchen lino: worn checker, speckled
      const q = S / 4, a = (Math.floor(x / q) + Math.floor(y / q)) & 1;
      const speck = rnd(x, y, 336) > 0.94 ? 0.82 : 1;
      return mul(a ? [0.56, 0.5, 0.38] : [0.36, 0.33, 0.27], speck * (0.86 + 0.22 * fbm(x, y, 5, 337)));
    };
    L[23] = speckle([0.42, 0.42, 0.4], 0.2, 334, 0.995);   // bare concrete: stairwells, stores
  }
  L[15] = (x, y) => {    // diffuser panel, 0.5 m modules
    const q = S / 2, fx = x % q, fy = y % q, edge = Math.min(fx, q - fx, fy, q - fy);
    if (edge < 5) return [0.42, 0.42, 0.42];
    const prism = ((x >> 3) ^ (y >> 3)) & 1 ? 1 : 0.93;
    return mul([1, 1, 1], prism * Math.min(1, 0.8 + edge / 60));
  };
  return L;
}

// repeats per metre for every layer
const pad = (a) => a.concat(new Array(NL - a.length).fill(1));
export const UV_SCALE = [
  pad([0.6, 0.6, 1, 1, 1, 0.5, 1, 1, 1, 0.5, 0.6]),
  pad([1.25, 1.25, 1.25, 1.25, 0.5, 0.5, 1.25, 1.25, 1, 0.5, 0.5]),
  pad([0.5, 0.5, 0.8, 1, 1, 0.5, 0.8, 0.5, 1, 0.5, 2, 1, 0.8, 1, 1, 1, 1, 1, 1, 1]),
  pad([1, 1, 1, 1, 0.5, 0.5, 1, 0.5, 1, 0.5, 0.5, 0.25, 0.5, 0.6, 1, 1, 1, 1, 1, 1, 0.5, 1, 1, 0.5]),
];

export function buildTextureArray(level, renderer) {
  const layers = paint(level);
  const data = new Uint8Array(S * S * 4 * NL);
  for (let l = 0; l < NL; l++) {
    const fn = layers[l] || (() => [0.5, 0.5, 0.5]);
    let o = l * S * S * 4;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const c = fn(x, y);
      data[o++] = Math.max(0, Math.min(255, c[0] * 255));
      data[o++] = Math.max(0, Math.min(255, c[1] * 255));
      data[o++] = Math.max(0, Math.min(255, c[2] * 255));
      data[o++] = 255;
    }
  }
  const tex = new THREE.DataArrayTexture(data, S, S, NL);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  tex.needsUpdate = true;
  return tex;
}
