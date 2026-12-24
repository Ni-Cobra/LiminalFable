// Shapes out of nothing but distances. A body is not boxes: a hand, a shoe or a head is written as a function
// that says how far a point is from it (round cones that melt into each other), and `sculpt` finds the surface of
// that and covers it in triangles (surface nets), with normals, a colour and how deep in a crease each point lies.
// Pure: no three.js. figure.js uses it, once, when the game starts.

export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };
export const len = (x, y, z) => Math.sqrt(x * x + y * y + z * z);

// a cone with round ends from a to b (points), radius ra to rb
export function cone(a, b, ra, rb) {
  const [ax, ay, az] = a, dx = b[0] - ax, dy = b[1] - ay, dz = b[2] - az, q = 1 / (dx * dx + dy * dy + dz * dz);
  return (x, y, z) => {
    const px = x - ax, py = y - ay, pz = z - az, t = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) * q));
    return len(px - dx * t, py - dy * t, pz - dz * t) - ra - (rb - ra) * t;
  };
}
// near enough the distance to an ellipsoid
export const egg = (c, r) => (x, y, z) => {
  const px = (x - c[0]) / r[0], py = (y - c[1]) / r[1], pz = (z - c[2]) / r[2], k = len(px, py, pz), g = len(px / r[0], py / r[1], pz / r[2]);
  return g < 1e-6 ? -Math.min(...r) : k * (k - 1) / g;
};

// f: the distance; [lo, hi]: the box it is in; s: how fine (m); paint(x, y, z, nx, ny, nz) -> [r, g, b, material];
// deep: how far out a crease is looked for (m)
export function sculpt(f, lo, hi, s, paint, deep = .012) {
  const n = lo.map((v, k) => Math.ceil((hi[k] - v) / s) + 1), [nx, ny, nz] = n, at = (i, j, k) => i + nx * (j + ny * k);
  const D = new Float32Array(nx * ny * nz).fill(1);
  // (in lumps of six: most of the box is nowhere near the surface)
  const E = 6, far = s * E * .87;
  for (let k0 = 0; k0 < nz; k0 += E) for (let j0 = 0; j0 < ny; j0 += E) for (let i0 = 0; i0 < nx; i0 += E) {
    const m = f(lo[0] + (i0 + 2.5) * s, lo[1] + (j0 + 2.5) * s, lo[2] + (k0 + 2.5) * s), skip = Math.abs(m) > far * 1.25;
    for (let k = k0; k < Math.min(nz, k0 + E); k++) for (let j = j0; j < Math.min(ny, j0 + E); j++) for (let i = i0; i < Math.min(nx, i0 + E); i++)
      D[at(i, j, k)] = skip ? m : f(lo[0] + i * s, lo[1] + j * s, lo[2] + k * s);
  }
  const V = new Int32Array(nx * ny * nz).fill(-1), pos = [], norm = [], col = [], crease = [], index = [], e = s * .25;
  const grad = (x, y, z) => {
    const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = len(a, b, c) || 1;
    return [a / l, b / l, c / l];
  };
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let x = 0, y = 0, z = 0, c = 0;
    for (let q = 0; q < 8; q++) for (let a = 0; a < 3; a++) if (!(q >> a & 1)) {
      const r = q | 1 << a, u = D[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))], v = D[at(i + (r & 1), j + (r >> 1 & 1), k + (r >> 2))];
      if (u < 0 === v < 0) continue;
      const t = u / (u - v);
      x += (q & 1) + (a === 0 ? t : 0); y += (q >> 1 & 1) + (a === 1 ? t : 0); z += (q >> 2) + (a === 2 ? t : 0); c++;
    }
    if (!c) continue;
    let X = lo[0] + (i + x / c) * s, Y = lo[1] + (j + y / c) * s, Z = lo[2] + (k + z / c) * s, g = grad(X, Y, Z);
    const d = Math.max(-s * .5, Math.min(s * .5, f(X, Y, Z)));
    X -= g[0] * d; Y -= g[1] * d; Z -= g[2] * d; g = grad(X, Y, Z);
    V[at(i, j, k)] = pos.length / 3;
    pos.push(X, Y, Z); norm.push(...g); col.push(...paint(X, Y, Z, ...g));
    crease.push(Math.max(0, Math.min(1, .5 * f(X + g[0] * deep, Y + g[1] * deep, Z + g[2] * deep) / deep + .5 * f(X + g[0] * deep * .4, Y + g[1] * deep * .4, Z + g[2] * deep * .4) / (deep * .4))));
  }
  const step = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) for (let a = 0; a < 3; a++) {
    const o = at(i, j, k), u = D[o] < 0, v = D[o + step[a]] < 0;
    if (u === v) continue;
    const p = step[(a + 1) % 3], q = step[(a + 2) % 3], w = [V[o], V[o - p], V[o - p - q], V[o - q]];
    if (w.some((t) => t < 0)) continue;
    index.push(...(u ? [w[0], w[1], w[2], w[0], w[2], w[3]] : [w[0], w[2], w[1], w[0], w[3], w[2]]));
  }
  return { pos, norm, col, crease, index };
}
