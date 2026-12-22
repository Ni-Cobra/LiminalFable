// All surfaces are painted procedurally into colour and microsurface arrays (NL layers of 512 px).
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

// Twisted pairs of yarn. Coarse variations in the nap have a direction, with
// a second, much finer loop pattern running across them.
const carpet = (base, seed) => (x, y) => {
  const strand = tn(x, y, 128, 64, seed);
  const twist = Math.sin((x * 3 + y) * Math.PI / 4 + strand * 4);
  const tuft = .64 + .47 * rnd(x, y, seed + 3) + .25 * strand + .103 * twist;
  const pile = .82 + .23 * tn(x, y, 32, 8, seed + 22) + .12 * tn(x, y, 8, 8, seed + 1);
  const lint = rnd(x >> 1, y >> 1, seed + 4);
  return mul(base, tuft * pile * (lint < .035 ? .51 : lint > .97 ? 1.36 : 1));
};
const plaster = (base, seed, amt = .15) => (x, y) => {
  const grit = rnd(x, y, seed) - .5;
  return mul(base, 1 + amt * (fbm(x, y, 5, seed) - .5) + .074 * grit + .074 * (tn(x, y, 80, 80, seed) - .5));
};
function tiles(n, base, grout, vary, seed, alt) {
  // Keep the displacement inside the joint, including at the texture wrap.
  const px = S / n, half = px / 2, joint = Math.max(1.16, px * .011);
  const laid = Array.from({ length: n * n }, (_, i) => ({
    x: (rnd(i, 1, seed + 5) - .5) * joint * .78,
    y: (rnd(i, 2, seed + 5) - .5) * joint * .78,
    tilt: (rnd(i, 3, seed + 5) - .5) * .88 * joint / half,
  }));
  return (x, y) => {
    const tx = Math.floor(x / px), ty = Math.floor(y / px), tile = laid[tx + ty * n];
    const u = x - tx * px + .5 - half - tile.x, v = y - ty * px + .5 - half - tile.y;
    const edge = half - Math.max(Math.abs(u + tile.tilt * v), Math.abs(v - tile.tilt * u));
    const grain = rnd(x, y, seed), wear = tn(x, y, 24, 24, seed);
    const gap = joint + .4 * (wear - .5);
    if (edge < gap) {
      const fill = mul(grout, .47 + .26 * grain + .44 * wear);
      fill[3] = 1;
      return fill;
    }
    const c = alt && ((tx + ty) & 1) ? alt : base;
    const glaze = 1 + (.08 + vary) * (rnd(tx, ty, seed) - .5) + .07 * (wear - .5);
    const lip = Math.min(1, (edge - gap) * .52);
    return mul(c, glaze * (.78 + lip * .22) * (.98 + grain * .04));
  };
}

// Embossed, half-drop wallpaper with a botanical repeat.
const paper = (base, seed, density, amount) => (x, y) => {
  const u = x * density / S, v = y * density / S;
  const a = Math.abs(u % 1 - .5), b = (v + .5 * (Math.floor(u) & 1)) % 1 - .5;
  const line = Math.abs(a - .25 - .15 * Math.cos(b * Math.PI * 2));
  const leaf = (p, q, size) => (p - q) ** 2 + (p + q) ** 2 * 4 < size;
  const sprig = leaf(a - .065, .065 - b, .009) || leaf(a - .085, -.081 - b, .015)
    || a < .012 && b > -.21 && b < .17 || a ** 2 + (b - .18) ** 2 < .0022;
  const stamp = sprig ? 1 : line < .012 ? .68 : line < .038 ? -.16 : 0;
  const dye = .89 + .12 * tn(x, y, 48, 3, seed) + .093 * tn(x, y, 8, 8, seed + 9);
  return mul(base, dye * (1 - stamp * amount) * (.955 + .09 * rnd(x, y, seed)));
};

function wood(base, n, seed, floor = false) {
  return (x, y) => {
    const p = Math.floor(x * n / S), u = x * n / S - p;
    const seam = floor && (y + Math.floor(rnd(p, 0, seed + 4) * S)) % S < 2;
    if (u < .018 || seam) return mul(base, .36);
    const bend = tn(x, y, 9, 3, seed) * 7;
    const grain = tn(x + bend, y, 118, 4, seed + 1);
    const cut = Math.abs(Math.sin(grain * 6 + x * Math.PI / 8));
    return mul(base, (.81 + .31 * rnd(p, 1, seed)) * (.84 + .22 * grain + cut * .12)
      * (u < .044 ? 1.16 : 1) * (.97 + .06 * rnd(x, y, seed)));
  };
}

function mineral(base, seed) {
  return (x, y) => {
    const a = x % 256, b = y % 256, edge = Math.min(a, 255 - a, b, 255 - b);
    if (edge < 2) return [.55, .54, .49];
    if (edge < 4) return [.245, .234, .22];
    const voids = tn(x, y, 96, 142, seed);
    const v = rnd(x, y, seed + 1);
    const tone = voids > .78 ? .61 : v < .042 ? .69 : .86 + .15 * v + .12 * voids;
    return mul(base, tone * (.94 + .12 * tn(x, y, 16, 16, seed + 2)));
  };
}

// A door leaf (1 m x 2.1 m, v up). The lower panels are recessed into routed
// mouldings. The mesher fits a handle and escutcheon on top of the paint.
const door = (frame, leaf, seed) => (x, y) => {
  const u = x / S, v = y / S;
  if (v < 0.01) return [0.01, 0.01, 0.01];
  if (u < 0.07 || u > 0.93 || v > 0.958) return mul(frame, 0.85 + 0.3 * tn(x, y, 4, 40, seed));
  if (u < 0.08 || u > 0.92 || v > 0.951) return [0.03, 0.02, 0.015];
  let k = .76 + .25 * tn(x, y, 52, 4, seed + 1) + .21 * tn(x, y, 162, 5, seed + 2);
  const panel = (v0, v1) => {
    const e = Math.min(u - .185, .815 - u, (v - v0) * 2.1, (v1 - v) * 2.1);
    if (e < 0) return;
    k *= e < .005 ? .46 : e < .014 ? 1.24 : e < .021 ? .97 : e < .027 ? .53 : e < .039 ? .78 : .93;
  };
  panel(0.09, 0.44); panel(0.53, 0.9);
  return mul(leaf, k);
};
// Terrazzo with irregular angular inclusions and brass spacing strips.
const terrazzo = (base, chips, seed) => (x, y) => {
  const edge = Math.min(x, S - x, y, S - y);
  if (edge < 1.5) return [0.55, 0.47, 0.25];
  let c = mul(base, 0.95 + 0.1 * fbm(x, y, 4, seed));
  for (let k = 0; k < 3; k++) {
    const q = 3 + k * 2, cx = Math.floor(x / q), cy = Math.floor(y / q), h = rnd(cx, cy, seed + 10 + k);
    if (h > 0.8) {
      const ox = (rnd(cx, cy, seed + 20 + k) - 0.5) * q * 0.5, oy = (rnd(cx, cy, seed + 30 + k) - 0.5) * q * 0.5;
      const u = x - (cx + .5) * q - ox, v = y - (cy + .5) * q - oy;
      const size = Math.max(Math.abs(u + v * (h - .9) * 7), Math.abs(v - u * .31), .6 * Math.abs(v + u));
      if (size < q * (.19 + .2 * rnd(cx, cy, seed + 40)))
        c = mix(c, chips[Math.floor(h * 97) % chips.length], .58 + .39 * rnd(cx, cy, seed + 50));
    }
  }
  return c;
};
// horizontal boards or slats: `n` per metre, each with a lit top edge and a shadow under it
const boards = (n, base, seed, depth = 0.25) => (x, y) => {
  const h = S / n, k = Math.floor(y / h), fy = (y - k * h) / h;
  const lip = fy < .067 ? .28 : fy < .15 ? .64 : fy > .937 ? 1.21 : 1;
  const shade = 1 - depth * (.72 - .8 * fy) ** 2;
  const grain = .87 + .09 * rnd(k, 0, seed) + .13 * tn(x, y, 6, 96, seed + 1) + .047 * rnd(x, y, seed + 2);
  return mul(base, lip * shade * grain);
};
// running bond: bricks or blocks, nx across and ny courses per metre
const bond = (nx, ny, base, mortar, vary, seed) => (x, y) => {
  const bh = S / ny, row = Math.floor(y / bh), bw = S / nx, xx = (x + (row & 1) * bw * 0.5) % S, col = Math.floor(xx / bw);
  const fx = xx - col * bw, fy = y - row * bh, edge = Math.min(fx, bw - fx, fy, bh - fy);
  const grit = rnd(x, y, seed), pit = tn(x, y, 97, 81, seed + 6);
  const lip = edge - bh * .06 - (pit - .5) * 3;
  if (lip < 0) return mul(mortar, .52 + .26 * grit + .27 * pit);
  const clay = mix(base, [.31, .224, .18], .62 * rnd(col, row, seed + 4));
  const kiln = 1 + vary * (rnd(col, row, seed + 1) - .5);
  const face = .63 + .27 * pit + .29 * fbm(x, y, 12, seed + 2) + .18 * grit;
  return mul(clay, kiln * face * (lip < 1.25 ? .56 : lip < 2.4 ? 1.13 : 1));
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
    L[2] = paper([.737, .647, .389], 11, 6, .191);
    L[3] = (x, y) => {   // pale sage stripes
      const u = x / S;
      const s = Math.floor(u * 16) & 1;
      const base = s ? [0.6, 0.64, 0.47] : [0.69, 0.71, 0.55];
      const line = (u * 16) % 1 < 0.06 ? 0.9 : 1;
      return mul(base, line * (0.9 + 0.2 * fbm(x, y, 3, 21)) * (0.94 + 0.12 * tn(x, y, 32, 2, 22)));
    };
    L[4] = mineral([.748, .73, .655], 31);
    L[5] = plaster([.72, .7, .62], 41);
    L[6] = wood([.493, .348, .218], 5, 52);
    L[7] = (x, y) => {   // linoleum checker, 25 cm
      const q = S / 4, a = (Math.floor(x / q) + Math.floor(y / q)) & 1;
      const fx = x % q, fy = y % q, edge = Math.min(fx, q - fx, fy, q - fy);
      const base = a ? [0.56, 0.53, 0.42] : [0.3, 0.31, 0.27];
      const speck = rnd(x, y, 61) > 0.93 ? 1.18 : 1;
      return mul(base, speck * (edge < 1.5 ? 0.7 : 1) * (0.88 + 0.24 * fbm(x, y, 5, 62)));
    };
    L[8] = door([0.2, 0.14, 0.09], [0.4, 0.28, 0.16], 71);
    L[9] = plaster([0.045, 0.04, 0.035], 81, 0.5);
    L[10] = (x, y) => {  // carpet gone dark and damp
      const c = L[0](x, y);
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
      const warp = 32 * (fbm(x,y,7,231) - .5) + 4 * (tn(x,y,86,86,235) - .5);
      const u = x + (ty === 1 ? .57 : -.43) * y + warp + 77 * tx;
      const vein = Math.abs(tn(u,y,11,3,242) + .37 * tn(u,y,37,8,243) - .61);
      const cut = Math.exp(-vein * 54) * (.04 + .073 * tn(x,y,16,16,245));
      return mul([.674, .65, .61], (.931 + .098 * rnd(tx,ty,232)) *
        (.85 + .21 * fbm(u,y,6,233) + .082 * tn(u,y,55,7,244) + .026 * rnd(x,y,233)) - cut);
    };
    L[2] = (x, y) => {   // cream wall panels, a joint every metre and a rail line
      const edge = Math.min(x, S - x), k = edge < 2 ? 0.8 : 1, v = y / S;
      const rail = v > 0.46 && v < 0.5 ? 0.86 : 1;
      return mul([0.8, 0.76, 0.67], k * rail * (0.95 + 0.1 * fbm(x, y, 3, 203)));
    };
    const vinyl = tiles(2, [.74,.74,.71], [.56,.56,.53], .05, 234);
    L[3] = (x, y) => {   // supermarket vinyl, 50 cm squares, speckled
      const c = vinyl(x, y);
      return rnd(x, y, 235) > 0.96 ? mul(c, 0.8) : rnd(x >> 1, y >> 1, 236) > 0.992 ? mul(c, 0.55) : c;
    };
    L[4] = mineral([.802, .804, .78], 206);
    L[5] = plaster([0.7, 0.7, 0.67], 208, 0.1);
    const navy = carpet([.102,.115,.18], 209);
    L[6] = (x, y) => {   // dark carpet with confetti
      let c = navy(x, y);
      const q = 16, cx = Math.floor(x / q), cy = Math.floor(y / q), h = rnd(cx, cy, 210);
      if (h > 0.55) {
        const ang = rnd(cx, cy, 211) * Math.PI, dx = x - (cx + 0.5) * q, dy = y - (cy + 0.5) * q;
        const a = dx * Math.cos(ang) + dy * Math.sin(ang), b = -dx * Math.sin(ang) + dy * Math.cos(ang);
        if (Math.abs(a) < 6 && Math.abs(b) < 1.4) c = mul([[0.75, 0.25, 0.5], [0.2, 0.65, 0.65], [0.8, 0.7, 0.25]][Math.floor(h * 131) % 3], 0.7 + 0.5 * rnd(x, y, 212));
      }
      return c;
    };
    L[7] = speckle([0.36, 0.36, 0.34], 0.12, 213, 0.997);   // concrete
    L[8] = door([0.3, 0.31, 0.32], [0.46, 0.48, 0.5], 214);
    L[9] = plaster([0.025, 0.025, 0.028], 215, 0.5);
    L[10] = (x, y) => {  // escalator tread: ribbed steel
      const rib = ((x >> 2) & 1) ^ ((y >> 5) & 1) ? 1 : 0.62;
      return mul([0.34, 0.35, 0.37], rib * (0.9 + 0.2 * rnd(x >> 2, y >> 2, 216)));
    };
    L[13] = (x, y) => mul([0.56, 0.57, 0.59], 0.85 + 0.3 * tn(x, y, 3, 96, 218));   // brushed metal
    L[14] = wood([.62, .46, .27], 8, 252, true);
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
    const asphalt = (x, y) => {
      const grit = tn(x,y,108,108,301), chip = rnd(x,y,346);
      const rough = .42 + .48 * chip + .31 * grit + .35 * tn(x,y,23,23,348);
      return mul([.112,.113,.121], rough * (grit < .22 ? .38 : chip > .935 ? 1.68 : 1));
    };
    const line = (x, y, d) => {
      const c = asphalt(x, y);
      if (d >= .067 * S) return c;
      const wear = tn(x,y,72,72,353);
      if (wear < .12 || d > .061 * S + 3 * wear) return c;
      return mix(c, [.69,.66,.55], .28 + .36 * wear + .27 * fbm(x,y,10,302));
    };
    L[0] = asphalt;
    L[1] = (x, y) => {   // paving slabs, 0.5 m
      const q = S / 2, fx = x % q, fy = y % q, edge = Math.min(fx, q - fx, fy, q - fy);
      if (edge < 2) return [0.14, 0.14, 0.13];
      return mul([0.4, 0.4, 0.38], (0.9 + 0.12 * rnd(Math.floor(x / q), Math.floor(y / q), 303)) * (0.9 + 0.2 * fbm(x, y, 10, 304)) * (0.96 + 0.08 * rnd(x, y, 305)));
    };
    L[2] = boards(8, [0.78, 0.78, 0.73], 306);
    L[3] = bond(4, 12, [0.4, 0.2, 0.15], [0.46, 0.44, 0.4], 0.35, 307);
    L[4] = plaster([0.72, 0.72, 0.69], 308, 0.08);
    L[5] = paper([.719, .665, .56], 309, 8, .142);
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
    L[8] = door([0.74, 0.74, 0.7], [0.36, 0.1, 0.09], 314);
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
    L[19] = wood([.52, .372, .233], 7, 324, true);
    L[20] = paper([.637, .565, .439], 331, 8, .238);
    L[21] = tiles(8, [0.78, 0.82, 0.78], [0.42, 0.45, 0.43], 0.06, 333);   // bathroom tile, 12.5 cm
    L[22] = (x, y) => {  // kitchen lino: worn checker, speckled
      const q = S / 4, a = (Math.floor(x / q) + Math.floor(y / q)) & 1;
      const speck = rnd(x, y, 336) > 0.94 ? 0.82 : 1;
      return mul(a ? [0.56, 0.5, 0.38] : [0.36, 0.33, 0.27], speck * (0.86 + 0.22 * fbm(x, y, 5, 337)));
    };
    L[23] = speckle([0.42, 0.42, 0.4], 0.2, 334, 0.995);   // bare concrete: stairwells, stores
  }
  L[15] = (x, y) => {
    const a = x % 256, b = y % 256;
    const edge = Math.min(a, b, 255 - a, 255 - b);
    const mask = edge < 3 ? .179 : edge < 7 ? .33 : edge < 11 ? .13 : 1;
    const t = Math.abs(((a - 10) % 118) / 118 - .5);
    const tube = level === 0 ? .43 + .57 * Math.exp(-t * t * 9) : .93;
    const prism = ((x >> 2) ^ (y >> 2)) & 1 ? 1 : .938;
    return mul([1, 1, .995], mask * tube * prism);
  };
  return L;
}

// repeats per metre for every layer
const pad = (a) => a.concat(new Array(NL - a.length).fill(1));
export const UV_SCALE = [
  pad([0.75, 0.75, 1, 1, 1, 0.5, 1, 1, 1, 0.5, 0.6]),
  pad([1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 0.5, 0.5]),
  pad([0.5, 0.5, 1, 1, 1, 0.5, 0.8, 0.5, 1, 0.5, 2, 1, 0.8, 1, 1, 1, 1, 1, 1, 1]),
  pad([1, 1, 1, 1, 0.5, 0.5, 1, 0.5, 1, 0.5, 0.5, 0.25, 0.5, 0.6, 1, 1, 1, 1, 1, 1, 0.5, 1, 1, 0.5]),
];

export function buildTextureArray(level, renderer) {
  const layers = paint(level);
  const data = new Uint8Array(S * S * 4 * NL);
  const relief = new Uint8Array(data.length);
  const heights = new Float32Array(S * S);
  // Per-layer microsurface roughness. The second array holds tangent slopes,
  // local roughness and grout coverage, mipmapped in linear space.
  const rough = [
    [.95,.96,.78,.82,.91,.84,.48,.41,.53,.9,.51],
    [.28,.23,.22,.23,.84,.79,.19,.28,.8,.9,.39],
    [.28,.23,.46,.39,.84,.78,.98,.85,.39,.93,.35,.9,.51,.27,.39,.9,.32,.4,.36,.38],
    [.78,.81,.62,.85,.82,.79,.69,.97,.45,.86,.75,.9,.97,.96,.78,.9,.78,.45,.51,.41,.76,.32,.43,.88]
  ][level];
  const byte = v => Math.max(0, Math.min(255, v * 255));

  for (let l = 0; l < NL; l++) {
    const fn = layers[l];
    if (!fn) continue;
    const polish = rough[l] ?? .9;
    const depth = level === 1 ? .57 : polish > .7 ? .56 : .22;
    let o = l * S * S * 4;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const c = fn(x, y);
      data[o++] = Math.max(0, Math.min(255, c[0] * 255));
      data[o++] = Math.max(0, Math.min(255, c[1] * 255));
      data[o++] = Math.max(0, Math.min(255, c[2] * 255));
      data[o++] = 255;
      relief[o - 1] = c[3] ? 255 : 0;
      heights[x + y * S] = (c[0] + 2 * c[1] + c[2]) * .25;
    }
    o = l * S * S * 4;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = x + y * S;
      const dx = heights[((x + 1) & 511) + y * S] - heights[((x - 1) & 511) + y * S];
      const dy = heights[x + ((y + 1) & 511) * S] - heights[x + ((y - 1) & 511) * S];
      relief[o++] = byte(.5 - dx * depth);
      relief[o++] = byte(.5 - dy * depth);
      relief[o++] = byte(polish + .11 * (rnd(x, y, l) - .5) + .36 * (Math.abs(dx) + Math.abs(dy)));
      o++;  // coverage from the paint pass
    }
  }
  const color = texture(data, THREE.SRGBColorSpace, renderer);
  const surface = texture(relief, THREE.NoColorSpace, renderer);
  return { color, surface, dispose() { color.dispose(); surface.dispose(); } };
}

function texture(data, space, renderer) {
  const tex = new THREE.DataArrayTexture(data, S, S, NL);
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.colorSpace = space;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  tex.needsUpdate = true;
  return tex;
}
