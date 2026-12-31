// How much of the room every place in and round a crafted prop can see: a small volume of N x N x N places over it (and a margin of the floor and the air round it), two
// numbers each: [how much light comes to it from all round, how much from over it], 255: all of it. The shader looks it up a little way off every surface (crafted-material.js), so
// it is dark under a seat, between drawers and where a foot stands, whatever the triangles are; and the shadow it all has on the floor is the bottom of the same volume. Pure.
export const N = 32;
// The volumes lie side by side in one texture: how many along x, y and, at the most, z. So many kinds of props there can be at a time (of two levels), and a slab of it is 4 MB (crafted-view.js `deepen`)
export const SLOTS = [8, 8, 8], SLAB = SLOTS[0] * SLOTS[1], NSLOTS = SLAB * SLOTS[2];

// the 26 ways from a place to those next to it, and how much of the light comes that way: more from over it
const WAYS = [];
for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) if (x || y || z) {
  const l = Math.hypot(x, y, z), up = y / l; WAYS.push({ x, y, z, all: (1 / l) * (y < 0 ? .42 : y ? 1.25 : .85), over: y > 0 ? up ** 3 : 0, sky: y < 0 ? .42 : 1 });
}

// pos: corners (m), three numbers each; tri: indices. bounds: [x0, y0, z0, x1, y1, z1]. Returns { box, data }: the box the volume is stretched over
export function occlude(pos, tri, bounds) {
  const [x0, y0, z0, x1, y1, z1] = bounds, big = Math.max(x1 - x0, z1 - z0), m = Math.max(.02, Math.min(.3, .16 * big + .1 * (y1 - y0)));
  const box = [x0 - m, y0 - .001, z0 - m, x1 + m, y1 + m * .5, z1 + m], s = [0, 1, 2].map((k) => N / (box[k + 3] - box[k])), size = s.map((v) => 1 / v);
  // how much there is in each place: the area of what passes through it, against that of its side
  const A = new Float32Array(N ** 3), side = Math.min(size[0] * size[1], size[1] * size[2], size[0] * size[2]), step = .55 * Math.min(...size);
  for (let i = 0; i < tri.length; i += 3) {
    const a = tri[i] * 3, b = tri[i + 1] * 3, c = tri[i + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz), area = .5 * l; if (area < 1e-10) continue;
    // (a little way in: what counts is the thing behind its skin, or the skin would lie in its own way)
    const ix = -.55 * size[0] * nx / l, iy = -.55 * size[1] * ny / l, iz = -.55 * size[2] * nz / l;
    const n = Math.max(1, Math.min(90, Math.ceil(Math.max(Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz), Math.hypot(ux - vx, uy - vy, uz - vz)) / step))), each = area / (n * n);
    for (let p = 0; p < n; p++) for (let q = 0; q < n; q++) { let u = (p + .5) / n, v = (q + .5) / n; if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const X = Math.min(N - 1, Math.max(0, (pos[a] + ix + ux * u + vx * v - box[0]) * s[0] | 0)), Y = Math.min(N - 1, Math.max(0, (pos[a + 1] + iy + uy * u + vy * v - box[1]) * s[1] | 0)), Z = Math.min(N - 1, Math.max(0, (pos[a + 2] + iz + uz * u + vz * v - box[2]) * s[2] | 0));
      A[X + (Y + Z * N) * N] += each; }
  }
  const pass = new Float32Array(N ** 3); for (let i = 0; i < pass.length; i++) pass[i] = Math.exp(-1.15 * A[i] / side);
  // Light comes in from every side and is let through from place to place; the places it comes from first
  const all = new Float32Array(N ** 3), over = new Float32Array(N ** 3), T = new Float32Array(N ** 3); let sa = 0, so = 0;
  const order = (d) => (d > 0 ? [N - 1, -1, -1] : [0, N, 1]);
  for (const w of WAYS) {
    const [xa, xb, xs] = order(w.x), [ya, yb, ys] = order(w.y), [za, zb, zs] = order(w.z); sa += w.all; so += w.over;
    for (let z = za; z !== zb; z += zs) for (let y = ya; y !== yb; y += ys) for (let x = xa; x !== xb; x += xs) {
      const X = x + w.x, Y = y + w.y, Z = z + w.z, i = x + (y + z * N) * N; let t = w.sky;
      if (X >= 0 && Y >= 0 && Z >= 0 && X < N && Y < N && Z < N) { const j = X + (Y + Z * N) * N; t = T[j] * pass[j]; }
      T[i] = t; all[i] += w.all * t; if (w.over) over[i] += w.over * t;
    }
  }
  const data = new Uint8Array(N ** 3 * 2);
  for (let i = 0; i < all.length; i++) { data[2 * i] = Math.min(255, 255 * all[i] / sa); data[2 * i + 1] = Math.min(255, 255 * over[i] / so); }
  return { box, data };
}
