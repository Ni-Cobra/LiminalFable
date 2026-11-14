// All surfaces are painted procedurally into one 16-layer array texture per level.
import * as THREE from 'three';

const S = 512;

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

function paint(level) {
  const L = new Array(16).fill(null);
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
    L[8] = (x, y) => {   // a door (1 m x 2.1 m), v up
      const u = x / S, v = y / S;
      if (v < 0.01) return [0.01, 0.01, 0.01];
      if (u < 0.07 || u > 0.93 || v > 0.958) return mul([0.2, 0.14, 0.09], 0.85 + 0.3 * tn(x, y, 4, 40, 71));
      if (u < 0.08 || u > 0.92 || v > 0.951) return [0.03, 0.02, 0.015];
      let k = 0.85 + 0.3 * tn(x, y, 40, 3, 72);
      const panel = (v0, v1) => {
        if (u > 0.2 && u < 0.8 && v > v0 && v < v1) {
          const e = Math.min(u - 0.2, 0.8 - u) * 2.1 < 0.03 || Math.min(v - v0, v1 - v) < 0.014;
          k *= e ? 0.6 : 0.9;
        }
      };
      panel(0.09, 0.44); panel(0.53, 0.9);
      const kx = (u - 0.855) / 0.03, ky = (v - 0.47) / (0.03 / 2.1);
      const kd = kx * kx + ky * ky;
      if (kd < 1) return mul([0.72, 0.6, 0.3], 0.5 + 0.7 * Math.max(0, 1 - Math.hypot(kx + 0.3, ky - 0.3)));
      if (kd < 1.9) k *= 0.6;
      return mul([0.4, 0.28, 0.16], k);
    };
    L[9] = plaster([0.045, 0.04, 0.035], 81, 0.5);
    L[10] = (x, y) => {  // carpet gone dark and damp
      const c = carpet([0.5, 0.43, 0.25], 1)(x, y);
      return mul(c, 0.22 + 0.3 * fbm(x, y, 4, 91));
    };
  } else {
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
  }
  L[15] = (x, y) => {    // diffuser panel, 0.5 m modules
    const q = S / 2, fx = x % q, fy = y % q, edge = Math.min(fx, q - fx, fy, q - fy);
    if (edge < 5) return [0.42, 0.42, 0.42];
    const prism = ((x >> 3) ^ (y >> 3)) & 1 ? 1 : 0.93;
    return mul([1, 1, 1], prism * Math.min(1, 0.8 + edge / 60));
  };
  return L;
}

export const UV_SCALE = [
  [0.6, 0.6, 1, 1, 1, 0.5, 1, 1, 1, 0.5, 0.6, 1, 1, 1, 1, 1],
  [1.25, 1.25, 1.25, 1.25, 0.5, 0.5, 1.25, 1.25, 1, 0.5, 0.5, 1, 1, 1, 1, 1],
];

export function buildTextureArray(level, renderer) {
  const layers = paint(level);
  const data = new Uint8Array(S * S * 4 * 16);
  for (let l = 0; l < 16; l++) {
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
  const tex = new THREE.DataArrayTexture(data, S, S, 16);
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
