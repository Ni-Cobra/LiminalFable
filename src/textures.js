// All surfaces are painted procedurally into colour and microsurface arrays (NL layers of 512 px).
// Pure (no three.js, no DOM): a worker paints them, a layer at a time (worker.js, paints.js)
export const S = 512;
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
  const px = S / n, half = px / 2, joint = Math.max(1.16, px * (n > 4 ? .024 : .011));
  const laid = Array.from({ length: n * n }, (_, i) => ({
    x: (rnd(i, 1, seed + 5) - .5) * joint * .6,
    y: (rnd(i, 2, seed + 5) - .5) * joint * .6,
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
  const k = 1 - amt / 2 + amt * rnd(x, y, seed), peb = rnd(x >> 1, y >> 1, seed + 3) > big ? 1.32 : 1;   // (paler than that and a dark wall is a night sky)
  return mul(base, k * peb * (0.85 + 0.3 * fbm(x, y, 5, seed + 5)));
};

function offices(L) {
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
  // carpet squares of 50 cm, every other one laid across, so that the light takes them differently
  const slate = carpet([.27, .31, .37], 92);
  L[11] = (x, y) => {
    const q = S / 2, a = (Math.floor(x / q) + Math.floor(y / q)) & 1, edge = Math.min(x % q, q - x % q, y % q, q - y % q);
    return mul(a ? slate(y, x) : slate(x, y), (a ? .9 : 1.07) * (edge < 1.5 ? .66 : 1) * (.95 + .1 * rnd(Math.floor(x / q), Math.floor(y / q), 93)));
  };
  // rust brown, with a small lozenge every hand's breadth
  const rust = carpet([.43, .25, .15], 94);
  L[12] = (x, y) => {
    const q = S / 8, row = Math.floor(y / q), u = (x + (row & 1) * q / 2) % q - q / 2, v = y % q - q / 2, d = Math.abs(u) + Math.abs(v), c = rust(x, y);
    return d < 7 ? mul(c, d < 3 ? .6 : 1.75) : c;
  };
  L[13] = paper([.62, .43, .38], 95, 5, .22);   // dusty rose
  L[14] = (x, y) => {   // woodchip under a coat of paint that was white
    const chip = rnd(x >> 2, y >> 2, 96) > .84 ? 1.11 : rnd(x >> 1, y >> 2, 97) > .93 ? .86 : 1;
    return mul([.66, .67, .62], chip * (.93 + .1 * fbm(x, y, 4, 98) + .03 * rnd(x, y, 99)));
  };
  L[16] = speckle([.43, .42, .38], .2, 100, .994);   // the screed, where nothing was ever laid on it
}
// how much one tile differs from the next is up to the shader: it never repeats
function baths(L) {
  L[0] = tiles(8, [0.84, 0.86, 0.84], [0.5, 0.54, 0.54], -0.03, 101);
  L[1] = tiles(16, [0.5, 0.78, 0.82], [0.72, 0.84, 0.84], -0.02, 102);
  L[2] = tiles(4, [0.86, 0.87, 0.85], [0.56, 0.58, 0.57], -0.04, 103);
  L[3] = tiles(8, [0.16, 0.46, 0.46], [0.5, 0.62, 0.6], -0.03, 104);
  L[4] = plaster([0.8, 0.82, 0.82], 105, 0.06);
  L[5] = plaster([0.55, 0.56, 0.55], 106, 0.18);
  L[6] = tiles(8, [0.13, 0.225, 0.37], [0.36, 0.42, 0.47], -0.02, 107);
  L[7] = tiles(4, [0.86, 0.87, 0.85], [0.5, 0.55, 0.56], -0.04, 108, [0.3, 0.58, 0.66]);
  L[9] = plaster([0.03, 0.035, 0.04], 109, 0.5);
  L[10] = () => [0.97, 0.97, 0.97];
  L[11] = tiles(24, [0.3, 0.5, 0.38], [0.66, 0.7, 0.66], 0.3, 110);   // green mosaic, no two alike
  L[12] = tiles(6, [0.72, 0.55, 0.32], [0.5, 0.46, 0.38], 0.05, 111, [0.62, 0.36, 0.22]);   // ochre and terracotta, chequered
}
// after hours (0 and 1 are only ever the hallways' floors)
function mall(L) {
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
  L[11] = (x, y) => {   // cream tiles of 30 cm with a little dark one where four meet, set on the cross
    const q = S / 4, fx = x % q, fy = y % q, ex = Math.min(fx, q - fx), ey = Math.min(fy, q - fy), d = ex + ey;
    if (d < 17) return mul([.2, .17, .15], .9 + .2 * fbm(x, y, 6, 270));
    if (Math.min(ex, ey) < 1.3 || d < 19.5) return [.36, .33, .28];
    return mul([.75, .71, .6], (.93 + .09 * rnd(Math.floor(x / q), Math.floor(y / q), 271)) * (.9 + .18 * fbm(x, y, 5, 272)) * (.98 + .04 * rnd(x, y, 273)));
  };
  L[13] = (x, y) => mul([0.56, 0.57, 0.59], 0.9 + 0.09 * tn(x, y, 3, 170, 218) + 0.07 * tn(x, y, 2, 47, 219) + 0.05 * fbm(x, y, 3, 221));   // brushed metal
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
  L[20] = tiles(6, [0.43, 0.25, 0.17], [0.27, 0.22, 0.18], 0.24, 260);   // brown quarry tile
  L[21] = (x, y) => {  // red drapes, floor to ceiling, gone dark
    const u = x / S * 5 + .22 * tn(x, y, 5, 1, 261), f = Math.abs(u % 1 - .5) * 2;
    return mul([.36, .062, .06], (.24 + .95 * f * f) * (.88 + .24 * tn(x, y, 60, 3, 262)));
  };
  L[22] = (x, y) => {  // block work under thick cream paint (2 m to the picture)
    const h = S / 10, w = S / 5, row = Math.floor(y / h), u = (x + (row & 1) * w / 2) % w, v = y - row * h;
    const e = Math.min(u, w - u, v, h - v), k = rnd(Math.floor((x + (row & 1) * w / 2) / w) % 5, row, 263);
    return mul([.6, .58, .5], (e < 1.6 ? .66 : e < 3.4 ? (v > h - 4 ? 1.08 : .86) : 1) * (.94 + .08 * k) * (.84 + .16 * tn(x, y, 80, 80, 265) + .16 * fbm(x, y, 5, 266)));
  };
  L[23] = tiles(16, [.27, .37, .38], [.4, .4, .36], .34, 264);     // the small tiles of a fountain, gone grey
}
function sports(L) {
  // painted ply for the walls you climb: panels of 1 m x 2 m, a grid of threaded holes for the
  // holds, chalk where hands have been, and black streaks of rubber where shoes have
  const nuts = (base, seed, paint) => (x, y) => {
    const px = S / 2, py = S, ex = Math.min(x % px, px - 1 - x % px), ey = Math.min(y % py, py - 1 - y % py), edge = Math.min(ex, ey);
    if (edge < (paint ? 1.6 : 1)) return paint ? mul(base, .34) : [.07, .065, .06];   // (white panels are painted over, but the ply behind them has moved since)
    // (what they are screwed down with, a hand in from the edge: filled once, and rusty through it)
    const sx = Math.min(x % px, px - 1 - x % px) - 11, sy = ((y % py) + 40) % 86 - 43, screw = paint ? Math.hypot(sx, sy) : 9;
    if (screw < 3.2) return screw < 1.5 ? [.36, .3, .25] : mul(base, .84);
    // (rows 18 cm apart, every other one shifted by half a space)
    const q = S / 10, row = Math.floor(y / q), off = row & 1 ? q / 2 : 0, u = (x + off) % q - q / 2, v = y - (row + .5) * q, d = Math.hypot(u, v);
    if (d < (paint ? 1.5 : 2.1)) return paint ? [.2, .2, .2] : [.025, .023, .02];
    const grit = rnd(x, y, seed), sweep = tn(x, y, 9, 21, seed + 3);
    // (painted: a skin of sand in the paint, a few millimetres to a grain; bare: birch ply, its grain faint)
    const sand = paint ? (rnd(x >> 1, y >> 1, seed + 11) - .5) * .055 + (tn(x, y, 170, 170, seed + 12) - .5) * .065 : 0;
    let c = paint
      ? mul(base, .95 + .03 * grit + .035 * fbm(x, y, 6, seed + 1) + sand)
      : mul(base, (.88 + .11 * tn(x + 9 * tn(x, y, 5, 3, seed), y, 5, 46, seed + 1) + .09 * grit) * (.96 + .07 * rnd(Math.floor(x / px), 0, seed + 4)));
    if (d < (paint ? 2.5 : 3.6)) c = mul(c, paint ? .86 : 1.22 - .3 * (v > 0));   // the lip of the hole
    const chalk = Math.max(0, tn(x, y, 11, 13, seed + 6) - .62) * 1.5 * (.5 + .5 * tn(x, y, 61, 57, seed + 7));
    c = mix(c, paint ? [.99, .985, .97] : [.8, .79, .76], Math.min(.5, chalk));
    const scuff = tn(x + y * .4, y, 61, 37, seed + 8) > .84 && tn(x, y, 7, 5, seed + 9) > .62;
    if (scuff) c = mul(c, paint ? .86 + .12 * sweep : .75 + .2 * sweep);
    return edge < (paint ? 4 : 2.6) ? mul(c, paint ? (edge < 2.8 ? 1.05 : .9) : .78) : c;
  };
  const granules = (base, flecks, amount, seed) => (x, y) => {
    const h = rnd(x >> 1, y >> 1, seed), g = rnd(x, y, seed + 1);
    const c = h < amount ? flecks[Math.floor(h / amount * flecks.length)] : base;
    return mul(c, .72 + .38 * g + .22 * tn(x, y, 88, 88, seed + 2) - .1 * (1 - fbm(x, y, 5, seed + 3)));
  };
  L[0] = (() => {   // rubber matting in 1 m tiles, black with a few flecks of colour
    const g = granules([.082, .083, .088], [[.2, .31, .46], [.4, .41, .42], [.2, .31, .46]], .055, 401);
    return (x, y) => { const e = Math.min(x, S - 1 - x, y, S - 1 - y); return e < 1.6 ? [.026, .026, .028] : g(x, y); };
  })();
  L[1] = (x, y) => {   // plastic grass, laid in strips, going flat, with black crumb in it
    const lean = tn(x, y, 7, 7, 411), blade = rnd(x + (y >> 4), y >> 3, 412), crumb = rnd(x, y, 413);
    const base = mix([.105, .255, .095], [.21, .31, .125], tn(x, y, 24, 24, 414) * .55 + .3 * (lean - .4));
    if (crumb > .965) return [.05, .05, .048];
    const seam = Math.abs(x - S / 2) < 1.3 ? .7 : 1;
    return mul(base, seam * (.55 + .7 * blade) * (.86 + .28 * lean));
  };
  L[2] = (() => {   // the boards of a sports hall: narrow maple strips under forty coats of varnish
    const strip = wood([.69, .478, .272], 28, 421, true);
    return (x, y) => { const c = strip(x, y); return mul(mix(c, [.6, .42, .25], .35), 1.04 - .1 * tn(x, y, 5, 5, 422)); };
  })();
  L[3] = (x, y) => {   // sand: ripples, footprints long filled in, shell
    const bend = 26 * (fbm(x, y, 3, 431) - .5), ripple = Math.sin((y + bend + 9 * tn(x, y, 6, 6, 432)) * Math.PI * 2 * 11 / S);
    const dent = Math.max(0, tn(x, y, 10, 10, 433) - .6) * .7, h = rnd(x, y, 434);
    return mul([.71, .595, .415], (.86 + .055 * ripple - dent * .4 + .19 * (h - .5) + .12 * tn(x, y, 120, 120, 435)) * (h > .994 ? 1.28 : h < .012 ? .6 : 1));
  };
  L[4] = nuts([.9, .905, .895], 441, true);
  L[5] = plaster([.72, .725, .7], 445, .09);
  L[6] = (x, y) => {   // painted blockwork, too many coats of it: 40 cm by 20, the joints half filled, runs and roller marks
    const h = S / 10, w = S / 5, row = Math.floor(y / h), u = (x + (row & 1) * w / 2) % w, v = y - row * h, e = Math.min(u, w - u, v, h - v), one = rnd(Math.floor((x + (row & 1) * w / 2) / w) % 5, row, 446);
    const joint = e < 1.4 ? .74 : e < 3.2 ? (v > h - 4 ? 1.06 : .9) : 1, pit = rnd(x >> 1, y >> 1, 447) > .985 && e > 3 ? .87 : 1;
    return mul([.655, .67, .65], joint * pit * (.965 + .05 * one) * (.9 + .1 * tn(x, y, 80, 80, 448) + .08 * fbm(x, y, 5, 449)));
  };
  L[7] = granules([.43, .15, .105], [[.3, .1, .07], [.56, .24, .17]], .3, 451);   // running track
  L[8] = (x, y) => {   // a flush door: a slot of wired glass, a push plate, a kick plate
    const u = x / S, v = y / S;
    if (v < .01) return [.01, .01, .01];
    if (u < .06 || u > .94 || v > .962) return mul([.42, .44, .46], .9 + .12 * tn(x, y, 40, 4, 456));
    if (u < .07 || u > .93 || v > .955) return [.02, .02, .025];
    if (v < .13) return mul([.5, .51, .52], .8 + .3 * tn(x, y, 3, 90, 457));
    if (u > .66 && u < .8 && v > .5 && v < .87) {
      const e = Math.min(u - .66, .8 - u, (v - .5) * 2.1, (.87 - v) * 2.1);
      return e < .012 ? [.2, .2, .21] : mul([.05, .06, .065], (x % 13 < 1 || y % 7 < 1 ? 2.4 : 1) * (.8 + .4 * v));
    }
    if (u > .76 && u < .88 && v > .4 && v < .485) return [.55, .56, .57];
    return mul([.12, .24, .36], .86 + .16 * tn(x, y, 4, 60, 458) + .06 * rnd(x, y, 459));
  };
  L[9] = plaster([.03, .032, .036], 461, .5);
  L[10] = () => [1, .98, .93];
  L[11] = boards(8, [.76, .765, .72], 462);                 // the house: clapboard
  L[12] = (x, y) => {   // crash mats: vinyl over foam, 2 m x 1 m, taped where they meet
    const ey = Math.min(y % (S / 2), S / 2 - 1 - y % (S / 2)), ex = Math.min(x, S - 1 - x), e = Math.min(ex, ey);
    if (e < 1.5) return [.02, .024, .04];
    const pull = ey < ex ? tn(x, y, 58, 5, 465) : tn(x, y, 5, 50, 465), fold = Math.max(0, pull - .5) * Math.exp(-e / (10 + 34 * tn(x, y, 7, 6, 464))), slack = tn(x + .6 * y, y - .3 * x + S, 6, 9, 463);
    const dust = Math.max(0, tn(x + y, x - y, 9, 7, 466) - .55) * .45;
    return mix(mul([.085, .165, .36], Math.min(1, .74 + e / 90) * (1 - .8 * fold) * (.9 + .16 * slack + .06 * fbm(x, y, 6, 467) + .05 * rnd(x, y, 468))), [.6, .6, .6], dust * .45);
  };
  L[13] = nuts([.67, .52, .345], 471, false);
  L[14] = tiles(10, [.74, .78, .77], [.4, .42, .41], .06, 475);
  L[16] = (x, y) => {   // the house: roof tiles
    const h = S / 6, row = Math.floor(y / h), w = S / 5, xx = (x + (row & 1) * w * .5) % S, col = Math.floor(xx / w);
    const fy = (y - row * h) / h, fx = (xx - col * w) / w;
    return mul([.2, .155, .14], (fy < .12 ? .5 : .8 + .3 * fy) * (fx < .04 ? .6 : 1) * (.85 + .3 * rnd(col, row, 477)) * (.9 + .2 * rnd(x, y, 478)));
  };
  L[17] = (x, y) => {   // roof deck: ribbed steel, sprayed white once
    const q = S / 4, f = (x % q) / q, k = f < .08 ? .42 : f < .16 ? .78 : f > .62 ? (f < .7 ? 1.12 : .72) : 1;
    return mul([.46, .475, .48], k * (.9 + .16 * fbm(x, y, 5, 481) + .05 * rnd(x, y, 482)));
  };
  L[18] = (() => {   // corridor vinyl: one colour, marbled, scuffed
    const base = [.33, .4, .42];
    return (x, y) => {
      // (the marbling runs aslant, in smears a few centimetres long; heels have left their black here and there)
      const u = x + y + 14 * tn(x, y, 9, 9, 485), v = x - y + 14 * tn(x, y, 8, 8, 484), m = .6 * tn(u, v, 17, 46, 486) + .4 * tn(u, v, 41, 97, 483), bright = rnd(x, y, 487) > .988 ? 1.25 : 1;
      const a = tn(x, y, 13, 11, 488), heel = Math.abs(a - .5) < .022 && tn(x, y, 7, 6, 489) > .8 ? .8 + .1 * rnd(x, y, 482) : 1;
      return mul(base, bright * heel * (.8 + .32 * m + .06 * rnd(x, y, 481)));
    };
  })();
  L[19] = nuts([.5, .34, .17], 491, true);
  L[20] = carpet([.42, .36, .29], 495);
  L[21] = paper([.719, .665, .56], 496, 8, .142);
  L[22] = speckle([.42, .42, .405], .2, 497, .995);
  L[23] = granules([.12, .27, .37], [[.16, .34, .46], [.08, .19, .27]], .34, 499);   // hard court
}
function estate(L) {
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
// moulded plastic, white (the slides': their colour is the light's): a seam to a length, fine scratches along it
const moulded = (x, y) => {
  const u = x / S, seam = Math.min(u, 1 - u);
  return mul([.93, .93, .93], (seam < .012 ? .42 : seam < .03 ? 1.05 : 1) * (.95 + .02 * tn(x, y, 2, 190, 605) + .05 * fbm(x, y, 5, 606)));
};
function playground(L) {
  // vinyl over foam, in squares of a metre with a welt between them, the skin gathered where it is pulled over the edge;
  // sat on, leant on, gone dull
  const pad = (base, seed) => (x, y) => {
    const q = S / 2, fx = x % q, fy = y % q, ex = Math.min(fx, q - 1 - fx), ey = Math.min(fy, q - 1 - fy), e = Math.min(ex, ey), one = rnd(Math.floor(x / q), Math.floor(y / q), seed + 6);
    if (e < 1.5) return mul(base, .2);
    const welt = e < 7 ? .74 + .42 * Math.sin((e - 1.5) / 5.5 * Math.PI) : e < 9 ? .8 : 1, puff = Math.min(1, .78 + e / 150);
    const pull = ex < ey ? tn(x, y, 5, 62, seed) : tn(x, y, 62, 5, seed), fold = Math.max(0, pull - .52) * Math.exp(-e / (16 + 26 * tn(x, y, 6, 6, seed + 1)));
    const slack = tn(x + .5 * y, y - .3 * x + S, 6, 9, seed + 2), worn = Math.max(0, tn(x, y, 5, 4, seed + 7) - .52);
    const c = mul(base, welt * puff * (1 - .45 * fold) * (.93 + .1 * one) * (.93 + .1 * slack) * (.95 + .05 * fbm(x, y, 6, seed + 3) + .045 * rnd(x, y, seed + 4)));
    return mix(c, [.75, .74, .71], .12 * worn + (e > 9 && rnd(x >> 1, y >> 1, seed + 5) > .996 ? .1 : 0));
  };
  const jig = [[.15, .27, .39], [.47, .19, .14], [.53, .425, .19], [.21, .36, .22]];
  L[0] = (() => {   // jigsaw mats, a metre each: four colours that were bright once
    const q = S / 2, near = (t) => Math.abs((t + q / 2) % q - q / 2) < 10;
    // (tabs, widest at their tip)
    const tab = (t, across) => { const f = (((t % (S / 8)) + S / 8) % (S / 8)) / (S / 8), o = ((across + q / 2) % q) - q / 2; return Math.abs(f - .5) < .2 + .006 * o ? 7 : -1; };
    const which = (x, y) => { const u = x + (near(x) ? tab(y, x) : 0), v = y + (near(y) ? tab(x, y) : 0); return (Math.floor((u + S) / q) & 1) + 2 * (Math.floor((v + S) / q) & 1); };
    return (x, y) => {
      const id = which(x, y), cut = id !== which(x + 2, y) || id !== which(x, y + 2) || id !== which(x + 1, y + 1), lip = !cut && (id !== which(x + 5, y) || id !== which(x, y + 5));
      const tex = ((x >> 1) + (y >> 1)) % 3 ? 1 : .93, dirt = fbm(x, y, 6, 512);
      return mix(mul(jig[id], (cut ? .34 : lip ? 1.08 : 1) * tex * (.84 + .16 * rnd(x, y, 511))), [.27, .26, .24], .14 + .5 * Math.max(0, dirt - .45));
    };
  })();
  L[1] = (() => {   // the rug with the roads on it: four metres of town, over and over
    const grass = carpet([.2, .33, .15], 521), tar = carpet([.17, .17, .18], 522), roofs = [[.52, .14, .1], [.6, .45, .12], [.14, .25, .47], [.5, .5, .47]];
    return (x, y) => {
      const u = x / S, v = y / S, k = grass(x, y), wob = (tn(x, y, 6, 6, 523) - .5) * .02;
      const road = Math.min(Math.abs(u - .3), Math.abs(v - .62), Math.hypot(u - .3, v - .62) < .0 ? 0 : 1, Math.abs(Math.hypot(u - .72, (v - .2)) - .17));
      if (road < .052) {
        const on = road < .005 && (Math.floor((u + v) * 26) & 1);
        return on ? [.62, .6, .52] : road > .047 ? [.5, .49, .44] : tar(x, y);
      }
      if (Math.hypot((u - .72) * 1.2, v - .2 + wob) < .075) return mul([.13, .3, .47], .8 + .3 * rnd(x, y, 524));
      const hx = Math.floor(u * 8), hy = Math.floor(v * 8), fu = u * 8 - hx, fv = v * 8 - hy, h = rnd(hx, hy, 525);
      if (h > .55 && fu > .22 && fu < .8 && fv > .22 && fv < .8) return mul(roofs[Math.floor(h * 97) % 4], (Math.abs(fv - .5) < .03 ? .6 : 1) * (.7 + .4 * rnd(x, y, 526)));
      if (h < .2 && Math.hypot(fu - .5, fv - .5) < .27) return mul([.09, .2, .08], .7 + .6 * rnd(x, y, 527));
      return k;
    };
  })();
  L[2] = (() => { const g = speckle([.6, .59, .53], .13, 531, .996); return (x, y) => (rnd(x >> 2, y >> 2, 532) > .985 ? mul([.35, .45, .5], .9) : g(x, y)); })();
  // (all five colours of padded wall are this one picture, white, and dyed by the shader (`dye`, materials.js). The places of the other four are for what is built
  // piece by piece, softplay.js, which brings its own colour: a skin without a seam, one sewn in cushions, painted steel; and for the walls of the halls)
  L[3] = pad([.95, .94, .92], 541);
  L[4] = (x, y) => {   // vinyl: a grain like leather, pulled a little here and there (2 m to the picture; the dirt on it is the shader's, where hands and feet get to)
    const grain = tn(x, y, 170, 170, 545), pull = Math.max(0, tn(x + .35 * y, y, 9, 34, 546) - .6), worn = Math.max(0, tn(x, y, 5, 5, 547) - .5);
    return mul([.95, .945, .93], (.93 + .06 * grain + .02 * rnd(x, y, 548)) * (1 - .1 * pull) * (1 - .06 * worn));
  };
  L[6] = (x, y) => {   // the same sewn up in cushions, two by two to the picture, with a welt between them and the skin gathered at it
    const q = S / 2, fx = x % q, fy = y % q, ex = Math.min(fx, q - 1 - fx), ey = Math.min(fy, q - 1 - fy), e = Math.min(ex, ey);
    if (e < 1) return [.3, .3, .29];
    const welt = e < 5 ? .74 + .3 * Math.sin((e - 1) / 4 * Math.PI) : 1, puff = Math.min(1, .8 + .2 * Math.sqrt(Math.min(1, e / 46)));
    const pull = ex < ey ? tn(x, y, 5, 58, 551) : tn(x, y, 58, 5, 551), fold = Math.max(0, pull - .54) * Math.exp(-e / (10 + 22 * tn(x, y, 6, 6, 552)));
    return mul([.95, .945, .93], welt * puff * (1 - .5 * fold) * (.93 + .05 * tn(x, y, 170, 170, 553) + .02 * rnd(x, y, 554)) * (1 - .06 * Math.max(0, tn(x, y, 5, 4, 555) - .52)));
  };
  L[7] = (x, y) => {   // steel, painted, a long time ago, and knocked about since
    const chip = tn(x, y, 60, 60, 556) > .93 && rnd(x >> 2, y >> 2, 557) > .4;
    return chip ? [.4, .36, .32] : mul([.92, .92, .91], .92 + .07 * fbm(x, y, 5, 558) + .02 * rnd(x, y, 559));
  };
  L[17] = (x, y) => {   // blockwork under many coats of paint: courses of 20 cm, blocks of 40, the joints nearly filled (2 m to the picture)
    const h = S / 10, w = S / 5, row = Math.floor(y / h), xx = (x + (row & 1) * w / 2) % S, col = Math.floor(xx / w), e = Math.min(xx - col * w, (col + 1) * w - xx, y - row * h, (row + 1) * h - y);
    return mul([.74, .725, .67], (e < 1.6 ? .8 : e < 3 ? .93 : 1) * (.965 + .05 * rnd(col, row, 561)) * (.95 + .06 * tn(x, y, 90, 90, 562) + .04 * fbm(x, y, 5, 563)));
  };
  L[5] = plaster([.74, .72, .66], 565, .1);
  L[8] = door([.62, .6, .54], [.2, .4, .47], 571);
  L[9] = plaster([.03, .03, .034], 575, .5);
  L[11] = (x, y) => {   // somebody painted this: hills, a sky, clouds with a hard edge. v: the wall from its foot, 4 m (the clouds, and one sun, keep clear of its sides: the shader leaves most of them out)
    const u = x / S, v = y / S, brush = .93 + .1 * tn(x, y, 5, 60, 581) + .05 * rnd(x, y, 582), w = Math.PI * 2;
    const near = .16 + .05 * Math.sin(u * w + 1) + .025 * Math.sin(2 * u * w), far = .27 + .055 * Math.sin(u * w + 4) + .02 * Math.sin(3 * u * w + 2);
    if (v < near) {   // (daisies: a dab of the brush each)
        const q = 24, cx = Math.floor(x / q), cy = Math.floor(y / q), f = rnd(cx, cy, 583), dx = x - (cx + .3 + .4 * rnd(cx, cy, 586)) * q, dy = y - (cy + .3 + .4 * rnd(cx, cy, 587)) * q, d = Math.hypot(dx, dy);
        if (f > .8 && d < 5.4 * (.78 + .22 * Math.cos(5 * Math.atan2(dy, dx) + 9 * f))) return mul(d < 1.7 ? [.72, .52, .12] : f > .95 ? [.68, .36, .34] : [.76, .74, .66], brush);
        return mul([.2, .4, .16], brush * (rnd(x >> 1, y >> 3, 588) > .9 ? 1.13 : 1));
      }
    if (v < far) return mul([.32, .5, .2], brush);
    for (let k = 0; k < 4; k++) {
      const cx = .2 + .6 * rnd(k, 1, 584), cy = .45 + .42 * rnd(k, 2, 584);
      for (let j = -1; j < 3; j++) { let d = u - cx - j * .045; d -= Math.round(d); if (Math.hypot(d, (v - cy) * 1.2 - (j === 0 || j === 1 ? .014 : 0)) < .036 + .012 * (j % 2 ? 0 : 1)) return mul([.8, .8, .78], brush); }
    }
    { let d = u - .8; d -= Math.round(d); const a = Math.hypot(d, v - .72); if (a < .06) return mul([.78, .58, .13], brush); }
    return mul([.36, .55, .68], brush);
  };
  L[12] = mineral([.78, .77, .72], 591);
  L[13] = (x, y) => {   // gloss to the height of a child, cream over it, a line of handprints where the two meet
    const v = y / S * 4, cream = mul([.76, .72, .6], .95 + .08 * fbm(x, y, 4, 595) + .03 * rnd(x, y, 596));
    if (v > 1.22) {
      const q = S / 9, k = Math.floor(x / q), a = (rnd(k, 0, 597) - .5) * 1.1, dx = x - (k + .5) * q, dy = y - (1.42 + .12 * rnd(k, 1, 597)) / 4 * S, px = (dx * Math.cos(a) + dy * Math.sin(a)) / 9, py = (dy * Math.cos(a) - dx * Math.sin(a)) / 9;
      let hand = Math.hypot(px, py) < .62;
      for (let f = 0; f < 5 && !hand; f++) { const b = f ? .55 - .36 * (f - 1) : 1.45, l = f ? 1.35 : 1, t = Math.max(.4, Math.min(l, px * Math.sin(b) + py * Math.cos(b))); if (Math.hypot(px - t * Math.sin(b), py - t * Math.cos(b)) < .15) hand = true; }
      return hand && rnd(k, 3, 597) > .3 ? mix(cream, [[.6, .2, .14], [.16, .32, .5], [.68, .5, .14], [.22, .42, .24]][k % 4], .55 + .3 * rnd(x, y, 598)) : cream;
    }
    if (v > 1.18) return mul([.6, .24, .12], .9 + .1 * rnd(x, y, 599));
    return mul([.24, .46, .47], .86 + .16 * fbm(x, y, 5, 600) + .05 * rnd(x, y, 601));
  };
  L[14] = moulded;
  L[16] = (x, y) => {   // a black roof with its ribs and ducts, so that nobody looks up
    const q = S / 4, f = (x % q) / q, k = f < .08 ? .4 : f < .16 ? .8 : f > .62 ? (f < .7 ? 1.3 : .7) : 1;
    return mul([.1, .1, .115], k * (.85 + .3 * fbm(x, y, 5, 611)));
  };
  L[18] = tiles(8, [.76, .78, .73], [.42, .42, .39], .06, 615, [.56, .7, .68]);
  L[19] = (x, y) => {   // the bottom of a paddling pool: aqua paint, and fish that all swim one way
    const base = mul([.2, .54, .6], .9 + .14 * fbm(x, y, 4, 621) + .04 * rnd(x, y, 622)), q = S / 3, cx = Math.floor(x / q), cy = Math.floor(y / q);
    const u = (x - (cx + .35 + .3 * rnd(cx, cy, 623)) * q) / q, v = (y - (cy + .35 + .3 * rnd(cx, cy, 624)) * q) / q;
    const fish = Math.hypot(u / .2, v / .1) < 1 || (u > .15 && u < .29 && Math.abs(v) < (u - .13) * .62);
    if (Math.hypot(u + .12, v - .02) < .014) return [.05, .06, .07];
    return fish ? mix(base, [[.72, .4, .12], [.7, .62, .2], [.62, .2, .2]][(cx + cy) % 3], .82) : base;
  };
  L[20] = wood([.5, .36, .22], 2, 631);
  L[21] = (x, y) => {   // party paper: pale, with balloons printed on it in threes, slightly out of register, and gone thin (2 m to the picture)
    const c = mul([.74, .685, .59], .94 + .07 * tn(x, y, 40, 3, 641) + .04 * rnd(x, y, 642)), q = S / 5, dye = [[.62, .25, .2], [.25, .42, .56], [.7, .55, .24], [.35, .5, .32]];
    const row = Math.floor(y / q), xx = (x + (row & 1) * q / 2) % S, col = Math.floor(xx / q), u = xx / q - col - .5, v = y / q - row - .5, h = Math.floor(rnd(col, row, 644) * 4), flip = rnd(col, row, 645) < .5 ? -1 : 1;
    for (const [k, bx, by, R] of [[0, -.13, .16, .092], [1, .13, .2, .098], [2, .015, .3, .104]]) {
      const du = u * flip - bx, dv = v - by, d = Math.hypot(du / R, dv / (R * 1.24));
      if (d < 1) return mix(c, dye[(h + k) % 4], (Math.hypot(du + R * .35, dv - R * .5) < R * .2 ? .25 : .6) + .12 * tn(x, y, 60, 60, 646));
      if (dv < 0 && v > -.3 && Math.abs(u * flip - bx * Math.max(0, (v + .3) / (by + .3)) ** .7) < .006) return mul(c, .7);
    }
    if (Math.abs(v + .3) < .02 && Math.abs(u) < .045 - 1.2 * Math.abs(v + .3)) return mix(c, dye[h], .6);
    return Math.hypot(((u + .5) % .5) - .25, ((v + .55) % .5) - .25) < .009 ? mul(c, .78) : c;
  };
  L[22] = carpet([.075, .078, .1], 651);
  L[10] = (() => {   // leaves, three deep, every one pointing its own way and shining a little; nothing but dark between them (2 m to the picture)
    const n = 15, q = S / n;
    return (x, y) => {
      let c = mul([.05, .08, .03], .6 + .8 * rnd(x >> 1, y >> 1, 661));
      for (let d = 0; d < 3; d++) {
        const gx = Math.floor(x / q + d * .37), gy = Math.floor(y / q + d * .61);
        let best = 9, at = 0, rib = 0, one = 0;
        for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
          const i = (gx + a + n) % n, k = (gy + b + n) % n, h = rnd(i, k, 662 + d), t = h * 6.283 * 3;
          const u = (x / q + d * .37 - (gx + a + .25 + .5 * rnd(i, k, 666 + d))), v = (y / q + d * .61 - (gy + b + .25 + .5 * rnd(i, k, 670 + d)));
          const l = (u * Math.cos(t) + v * Math.sin(t)) / .72, w = (v * Math.cos(t) - u * Math.sin(t)) / (.3 * (1 - .5 * l)), e = l * l + w * w;   // (wide at the stalk, thin at the tip)
          if (e < 1 && h < best) { best = h; at = l; rib = w; one = rnd(i, k, 674 + d); }
        }
        if (best < 9) c = mul(mix([.15, .3, .08], [.31, .44, .14], one), (.5 + .25 * d) * (.82 + .2 * at) * (Math.abs(rib) < .07 ? 1.3 : rib > 0 ? 1.1 : .86) * (.95 + .1 * rnd(x, y, 678)));
      }
      return c;
    };
  })();
  L[23] = (x, y) => {   // plastic grass, laid in strips a metre wide, trodden flat along the ways people never went (2 m to the picture)
    const lean = tn(x, y, 7, 7, 681), blade = rnd(x + (y >> 4), y >> 3, 682), odd = rnd(x, y, 683), base = mix([.1, .27, .07], [.2, .36, .1], tn(x, y, 24, 24, 684) * .6 + .3 * (lean - .4));
    return mul(odd > .985 ? [.36, .38, .16] : base, (x % (S / 2) < 1.6 ? .66 : 1) * (.52 + .74 * blade) * (.84 + .3 * lean));
  };
}
// cold, hard and wiped every night; and what is under it, which is not
function terminal(L) {
  L[0] = (() => {   // polished stone, slabs of a metre with hardly a joint (2 m to the picture)
    const chips = terrazzo([.6, .615, .62], [[.3, .32, .34], [.78, .79, .79], [.42, .42, .4], [.2, .21, .23]], 701), q = S / 2;
    return (x, y) => { const u = x % q, v = y % q, e = Math.min(u, q - 1 - u, v, q - 1 - v); return e < 1 ? [.24, .25, .26] : mul(chips(3 + (x % (S - 6)), 3 + (y % (S - 6))), .95 + .07 * rnd(Math.floor(x / q), Math.floor(y / q), 702)); };
  })();
  const pile = carpet([.13, .17, .23], 705), other = carpet([.26, .16, .13], 706);
  L[1] = (x, y) => { const k = Math.floor(x / 32), h = rnd(k, Math.floor(y / 128 + rnd(k, 0, 707)) % 4, 708), c = pile(x, y); return h > .82 ? mul(c, 2.1) : h < .16 ? mul(c, .55) : c; };   // blue, with dashes in it, so that it never looks dirty
  L[21] = (x, y) => { const c = other(x, y), t = ((x + y) % 64 + 64) % 64; return t < 5 ? mul(c, 1.7) : t > 34 && t < 38 ? mul(c, .5) : c; };
  L[2] = (x, y) => {   // white metal panels, a metre by two, a dark joint between them
    const u = Math.min(x, S - 1 - x), v = Math.min(y % (S / 2), S / 2 - 1 - y % (S / 2)), e = Math.min(u, v);
    return mul([.74, .755, .755], (e < 2 ? .22 : e < 4 ? 1.06 : 1) * (.965 + .05 * fbm(x, y, 3, 711) + .02 * rnd(x, y, 712)));
  };
  L[4] = (x, y) => {   // a ceiling of long white blades with the dark between them
    const q = S / 5, f = (y % q) / q;
    return f < .2 ? [.03, .032, .035] : mul([.72, .73, .73], (f < .27 ? .7 : f > .95 ? .8 : 1) * (.95 + .06 * tn(x, y, 3, 60, 721)));
  };
  L[5] = plaster([.62, .635, .64], 723, .1);
  L[6] = (x, y) => {   // belt: black rubber, ribbed across every few centimetres, scuffed pale along the middle, a seam once in a metre
    const rib = y % 16, grey = Math.max(0, tn(x, y, 7, 3, 731) - .5) * .7, seam = Math.abs(((x * .35 + y) % S) - 256) < 2.4;
    const c = mul([.052, .054, .058], (rib < 2 ? 1.9 : rib < 4 ? .5 : 1) * (.8 + .4 * rnd(x, y, 732)));
    return seam ? [.17, .17, .165] : mix(c, [.2, .2, .19], grey * (.4 + .6 * rnd(x >> 1, y >> 2, 733)));
  };
  L[7] = (x, y) => {   // the pallets of a walkway: grooves along it, a joint every 40 cm, yellow at their edges
    const v = y % (S / 2.5 | 0), g = (x >> 2) & 1, u = x % (S / 1.5 | 0);
    if (v < 3) return [.03, .03, .032];
    if (v < 9 && u > 6) return mul([.6, .43, .06], g ? .9 : .4);
    return mul([.3, .31, .325], (g ? 1.1 : .36) * (.88 + .2 * rnd(x >> 2, y >> 3, 736)));
  };
  L[8] = door([.3, .32, .33], [.42, .45, .46], 741);
  L[9] = plaster([.02, .021, .024], 743, .5);
  L[10] = (x, y) => mul([.48, .495, .505], .9 + .09 * tn(x, y, 3, 170, 745) + .06 * tn(x, y, 2, 47, 746) + .07 * fbm(x, y, 3, 747) - (tn(x, y, 40, 5, 748) > .9 ? .12 : 0));
  L[3] = (x, y) => {   // what rails lie on: stones the size of a fist, black with oil
    const q = S / 40, cx = Math.floor(x / q), cy = Math.floor(y / q); let d = 99, h = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const i = (cx + a + 40) % 40, k = (cy + b + 40) % 40, e = Math.hypot(x - (cx + a + .2 + .6 * rnd(i, k, 715)) * q, y - (cy + b + .2 + .6 * rnd(i, k, 716)) * q); if (e < d) { d = e; h = rnd(i, k, 717); } }
    return mul([.2, .19, .175], (.35 + .8 * h) * (1.15 - .085 * d) * (.8 + .4 * fbm(x, y, 5, 718)));
  };
  L[11] = () => [.8, .8, .8];   // (never seen: airport-roof.js)
  L[12] = moulded;   // (what the slide is made of that one comes by, so it must be the playground's)
  const tile = tiles(12, [.6, .61, .56], [.26, .26, .24], .09, 755);
  L[13] = (x, y) => { const c = tile(x, y), v = y / S; return mul(v > .5 && v < .583 && !c[3] ? [.1, .2, .26] : c, .72 + .4 * fbm(x, y, 4, 756)); };   // the underground's: cream, a line of blue, a century of hands
  L[14] = (x, y) => {   // the wall of a jet bridge: pressed steel, painted, a rib every quarter of a metre
    const q = S / 4, f = (x % q) / q, k = f < .1 ? .62 : f < .2 ? 1.12 : f > .5 && f < .56 ? .82 : 1;
    return mul([.55, .57, .575], k * (.92 + .1 * fbm(x, y, 4, 761) + .03 * rnd(x, y, 762)) * (tn(x, y, 30, 2, 763) > .86 ? .86 : 1));
  };
  L[16] = (x, y) => {   // rubber with round studs, dark grey
    const q = S / 16, d = Math.hypot(x % q - q / 2, y % q - q / 2) / q;
    return mul([.135, .14, .15], (d < .27 ? 1.35 : d < .33 ? .6 : 1) * (.85 + .2 * rnd(x, y, 765) + .2 * fbm(x, y, 5, 766)));
  };
  L[17] = (x, y) => {   // inside a carriage (2 m to the picture, from its floor): grey to the knee, windows with nothing in them
    const v = y / S * 2, u = x / S * 2 % 1, wear = .93 + .1 * fbm(x, y, 4, 771);
    if (v < .06) return [.05, .05, .055];
    if (v > .86 && v < 1.62 && u > .06 && u < .94) return (v < .9 || v > 1.58 || u < .09 || u > .91) ? [.2, .2, .2] : mul([.022, .026, .032], .8 + .7 * tn(x, y, 3, 5, 772));
    return mul(v < .42 ? [.3, .31, .31] : [.6, .58, .49], wear);
  };
  L[18] = (() => {   // the paving of the underground: squares of a foot, brown and buff, worn pale where everybody walked (2 m to the picture)
    const n = 6, q = S / n, chip = terrazzo([.36, .33, .285], [[.2, .185, .165], [.47, .44, .385], [.28, .22, .17], [.4, .39, .36]], 785);
    return (x, y) => {
      const i = Math.floor(x / q), j = Math.floor(y / q), u = x - i * q, v = y - j * q, e = Math.min(u, q - u, v, q - v), h = rnd(i, j, 786);
      if (e < 1.7) return [.085, .08, .07];
      return mul(chip(3 + (x % (S - 6)), 3 + (y % (S - 6))), (.74 + .42 * h) * (.78 + .5 * fbm(x, y, 3, 787)) * (e < 4 ? .84 : 1));
    };
  })();
  L[19] = (x, y) => {   // outside of one (4 m to the picture; its floor is at the foot of it): a band of black windows, a band of colour gone chalky
    const v = y / S * 4, u = x / S * 4 % 1, soot = .8 + .25 * fbm(x, y, 5, 774) - (tn(x, y, 60, 2, 775) > .8 ? .1 : 0);
    if (v > 3) return mul([.075, .075, .08], soot);   // (the skirt under it)
    if (v > .92 && v < 1.72 && u > .08 && u < .92) return (v < .96 || v > 1.68 || u < .11 || u > .89) ? [.09, .09, .095] : mul([.02, .024, .03], .8 + .7 * tn(x, y, 5, 4, 776));
    return mul(v < .62 && v > .18 ? [.3, .1, .075] : v > 1.95 ? [.36, .37, .37] : [.5, .5, .47], soot * (Math.min(x, S - 1 - x) < 2 ? .5 : 1));
  };
  L[20] = plaster([.2, .2, .195], 777, .34);
  L[22] = (x, y) => {   // the side of a cabin (2 m to the picture, from its floor): a window to every metre, every blind right down
    const v = y / S * 2, u = Math.abs(x / S * 2 % 1 - .5), a = Math.max(0, u - .055), b = Math.max(0, Math.abs(v - 1.12) - .11), d = Math.hypot(a, b), k = .97 + .03 * fbm(x, y, 4, 778);
    if (v < .28) return mul([.3, .32, .36], k * (.9 + .1 * rnd(x, y, 779)));
    if (d < .085) return mul([.66, .655, .62], k * (v < 1.0 ? (v < .965 ? .8 : .93) : 1));
    if (d < .115) return mul([.4, .4, .385], 1 - (.115 - d) * 9);
    return mul([.79, .785, .755], k * (d < .13 ? .9 : 1) * (x % (S / 2) < 1.2 ? .8 : 1));
  };
  L[23] = (x, y) => {   // the wall of a tunnel (4 m to the picture): rings of concrete, and what is fixed along it, black with dust
    const v = y / S * 4, ring = x % (S / 4), at = [.9, 1.05, 1.16, 2.3, 2.42], line = at.some((h) => Math.abs(v - h) < .022), under = at.some((h) => v < h && v > h - .09);
    return mul(line ? [.09, .09, .09] : [.215, .21, .2], (ring < 2.4 ? .45 : 1) * (under ? .6 : 1) * (.62 + .5 * fbm(x, y, 5, 781) + .12 * rnd(x, y, 782)) * (tn(x, y, 20, 2, 783) > .8 ? .75 : 1));
  };
}
// a luminous ceiling panel, on every level (tubes: you see the lamps in it)
const panel = (tubes) => (x, y) => {
  const a = x % 256, b = y % 256;
  const edge = Math.min(a, b, 255 - a, 255 - b);
  const mask = edge < 3 ? .179 : edge < 7 ? .33 : edge < 11 ? .13 : 1;
  const t = Math.abs(((a - 10) % 118) / 118 - .5);
  const tube = tubes ? .43 + .57 * Math.exp(-t * t * 9) : .93;
  const prism = ((x >> 2) ^ (y >> 2)) & 1 ? 1 : .938;
  return mul([1, 1, .995], mask * tube * prism);
};

// The surfaces of each level, by its number; everything in it goes by layer.
//   paint      fills in L, what is painted there
//   scale      repeats per metre (1 if it does not say)
//   rough      how rough it is (.9)
//   polished   the floors that mirror the room (reflection.js picks the planes and the shader the receivers by the same mask)
//   underfoot  what it sounds like to walk on (`hard`; footsteps.js has the kinds)
const mask = (layers) => layers.reduce((m, l) => m | (1 << l), 0);
export const SURFACES = [
  { paint: offices, tubes: true,
    scale: [0.75, 0.75, 1, 1, 1, 0.5, 1, 1, 1, 0.5, 0.6, 1, 0.75, 1, 0.75, 1, 0.5],
    rough: [.95,.96,.78,.82,.91,.84,.48,.41,.53,.9,.51,.95,.96,.8,.86,.9,.88],
    polished: mask([7]),   // lino
    underfoot: { 0: 'carpet', 1: 'carpet', 7: 'lino', 10: 'soaked', 11: 'carpet', 12: 'carpet', 16: 'concrete' } },
  { paint: baths, relief: .57,
    scale: [1, 1, 1, 1, 0.5, 0.5, 1, 1, 1, 0.5, 0.5, 1, 1],
    rough: [.28,.23,.22,.23,.84,.79,.19,.28,.8,.9,.39,.24,.33],
    polished: mask([0, 1, 2, 3, 6, 7, 11, 12]),   // tile
    underfoot: { 0: 'wet', 1: 'wet', 2: 'wet', 3: 'wet', 6: 'wet', 7: 'wet', 11: 'wet', 12: 'wet' } },
  { paint: mall,
    scale: [0.5, 0.5, 1, 1, 1, 0.5, 0.8, 0.5, 1, 0.5, 2, 1, 0.8, 1, 1, 1, 1, 1, 1, 1, 1, 0.5, 0.5, 1],
    rough: [.28,.23,.46,.39,.84,.78,.98,.85,.39,.93,.35,.28,.51,.27,.39,.9,.32,.4,.36,.38],
    polished: mask([0, 1, 3, 11, 14, 19, 20]),   // terrazzo, slabs, vinyl, wood, checker and quarry tile
    underfoot: { 3: 'lino', 6: 'carpet', 14: 'wood', 7: 'concrete', 10: 'metal', 13: 'metal' } },
  { paint: sports,
    scale: [1, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 1, 1, 0.5, 0.5, 1, 0.5, 0.5, 1, 1, 1, 1, 0.5, 0.5, 0.75, 1, 0.5, 1],
    rough: [.9,.95,.26,.97,.8,.83,.62,.93,.42,.9,.75,.62,.47,.72,.27,.9,.78,.5,.36,.8,.95,.76,.88,.86],
    polished: mask([2, 14, 18]),   // boards, wet room tile, corridor vinyl
    underfoot: { 0: 'rubber', 1: 'grass', 2: 'wood', 3: 'sand', 7: 'rubber', 12: 'mat', 13: 'wood', 17: 'metal', 18: 'lino', 20: 'carpet', 22: 'concrete', 23: 'rubber' } },
  { paint: estate,
    scale: [1, 1, 1, 1, 0.5, 0.5, 1, 0.5, 1, 0.5, 0.5, 0.25, 0.5, 0.6, 1, 1, 1, 1, 1, 1, 0.5, 1, 1, 0.5],
    rough: [.78,.81,.62,.85,.82,.79,.69,.97,.45,.86,.75,.9,.97,.96,.78,.9,.78,.45,.51,.41,.76,.32,.43,.88],
    polished: mask([0, 1, 14, 16, 19, 21, 22]),   // streets, paving and hard floors
    underfoot: { 0: 'asphalt', 14: 'asphalt', 16: 'asphalt', 7: 'grass', 12: 'grass', 13: 'carpet', 19: 'wood', 22: 'lino', 23: 'concrete' } },
  { paint: playground,
    scale: [0.5, 0.25, 0.8, 0.5, 0.5, 0.5, 0.5, 0.5, 1, 0.5, 0.5, 0.25, 1, 0.25, 1, 1, 1, 0.5, 1, 0.33, 0.5, 0.5, 1, 0.5],
    rough: [.86,.97,.46,.47,.52,.83,.5,.44,.5,.9,.62,.78,.93,.58,.3,.9,.85,.62,.27,.36,.62,.8,.97,.96],
    polished: mask([2, 18]),   // lino, washroom tile
    underfoot: { 0: 'mat', 1: 'carpet', 2: 'lino', 3: 'mat', 4: 'mat', 6: 'mat', 7: 'mat', 17: 'mat', 20: 'wood', 22: 'carpet', 5: 'sand', 9: 'rubber', 10: 'grass', 23: 'grass' } },
  { paint: terminal, tubes: true,
    scale: [0.5, 0.5, 0.5, 0.5, 1, 0.5, 1, 1, 1, 0.5, 1, 0.5, 1, 0.5, 1, 1, 1, 0.5, 0.5, 0.25, 0.5, 0.5, 0.5, 0.25],
    rough: [.17,.97,.42,.97,.7,.84,.72,.42,.45,.9,.33,.8,.3,.4,.5,.9,.78,.5,.62,.46,.92,.97,.5,.93],
    polished: mask([0]),   // the stone
    underfoot: { 1: 'carpet', 21: 'carpet', 3: 'asphalt', 20: 'concrete', 6: 'rubber', 7: 'metal', 10: 'metal', 16: 'hollow' } },
];
// (a uniform array has to have them all)
export const scales = (level) => Array.from({ length: NL }, (_, l) => SURFACES[level].scale[l] ?? 1);
const byte = v => Math.max(0, Math.min(255, v * 255));

// One layer of a level: its colours, and its microsurface (tangent slopes, local roughness and grout
// coverage, to be mipmapped in linear space). null: nothing is painted there
let recipe = { level: -1, layers: null };
export function paintLayer(level, l) {
  const { paint, rough, relief: carved, tubes } = SURFACES[level];
  if (recipe.level !== level) { recipe = { level, layers: new Array(NL).fill(null) }; recipe.layers[15] = panel(tubes); paint(recipe.layers); }
  const fn = recipe.layers[l];
  if (!fn) return null;
  const color = new Uint8Array(S * S * 4), relief = new Uint8Array(color.length), heights = new Float32Array(S * S);
  const polish = rough[l] ?? .9;
  const depth = carved ?? (polish > .7 ? .56 : .22);
  let o = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const c = fn(x, y);
    color[o++] = Math.max(0, Math.min(255, c[0] * 255));
    color[o++] = Math.max(0, Math.min(255, c[1] * 255));
    color[o++] = Math.max(0, Math.min(255, c[2] * 255));
    color[o++] = 255;
    relief[o - 1] = c[3] ? 255 : 0;
    heights[x + y * S] = (c[0] + 2 * c[1] + c[2]) * .25;
  }
  o = 0;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = heights[((x + 1) & 511) + y * S] - heights[((x - 1) & 511) + y * S];
    const dy = heights[x + ((y + 1) & 511) * S] - heights[x + ((y - 1) & 511) * S];
    relief[o++] = byte(.5 - dx * depth);
    relief[o++] = byte(.5 - dy * depth);
    relief[o++] = byte(polish + .11 * (rnd(x, y, l) - .5) + .36 * (Math.abs(dx) + Math.abs(dy)));
    o++;  // coverage from the paint pass
  }
  return { color, relief };
}
