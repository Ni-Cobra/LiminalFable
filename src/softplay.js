// What the playground is built of, at the size such things really are: steel tubes in sleeves of foam, laced panels, decks of padded ply, round
// copings, blocks with soft edges, girders. A cell is half a metre and a post is fifteen centimetres; so where one of these stands the cells
// say what a body meets, and the mesh here what is seen (`thin`, `mute`: genlib.js; docs/world-model.md, Built by the piece).
//
// `c.built` is a list of pieces, in metres of the world. Each belongs to the block its middle is in, and may hang over the edge of it (`reach`):
//   tube   from a to b, thickness r, n sides; ends: closed with a cap
//   pad    a box from p to q with soft edges (ch: how soft); quilt: sewn in cushions of about that size (m), or one skin; hide: faces nobody sees
//   port   a panel with a round hole in it, for a slide to start from
//   roll   a round edge along a line of points, closed or not
//   disc   a round floor at y (or a ceiling: down), its picture in metres
//   cove   the foam in the corner of a wall and a floor or a ceiling
// All have `tint` (a colour, linear, by which the white skin is multiplied) and `skin` (a layer). Pure: chunkgen.js has it meshed in the worker.
import { B, CELL } from './genlib.js';

export const VINYL = 4, QUILT = 6, STEEL = 7;     // skins: the pictures in the places of three of the five padded walls (textures.js, `playground`)
const SIDE = B * CELL, TAU = 2 * Math.PI, LIGHT = 15;
// the five colours it has always come in, as they were by 1995, and what goes with them
export const TINT = { red: [.42, .03, .02], yellow: [.62, .3, .022], blue: [.022, .085, .34], green: [.03, .2, .055], orange: [.55, .11, .014], cream: [.55, .5, .39], grey: [.2, .21, .22], black: [.012, .013, .015], white: [.7, .7, .67] };

export const tube = (c, a, b, r, tint, o = {}) => c.built.push({ k: 'tube', a, b, r, tint, n: 8, skin: VINYL, ...o });
export const pad = (c, p, q, tint, o = {}) => c.built.push({ k: 'pad', p, q, tint, ch: .03, skin: o.quilt ? QUILT : VINYL, ...o });
export const bar = (c, p, q, tint, o = {}) => pad(c, p, q, tint, { ch: 0, skin: STEEL, ...o });
export const roll = (c, pts, r, tint, o = {}) => c.built.push({ k: 'roll', pts, r, tint, n: 8, skin: VINYL, ...o });

// ------------------------------------------------------------------------------------------
// The mesh. light(x, y, z): r, g, b, flicker there. put(V, T, layer, w): V a list of [x, y, z, u, v, r, g, b, a, nx, ny, nz], T three to a triangle
// ------------------------------------------------------------------------------------------
// plain: as it is drawn from further off and in a mirror, tubes with four sides and no soft edges
export function meshBuilt(built, bi, bj, lamp, put, plain = false) {
  let lo = 1e9, hi = -1e9;
  const X = bi * SIDE, Z = bj * SIDE, mine = (x, z) => x >= X && x < X + SIDE && z >= Z && z < Z + SIDE;
  // the light at a point on something that faces (nx, nz): of the cells round it, a hand's breadth out from it
  const light = (x, y, z, nx, nz) => {
    const s = [0, 0, 0, 0]; let n = 0;
    for (let k = 0; k < 4; k++) { const l = lamp(x + .2 * nx + (k & 1 ? .2 : -.2), y, z + .2 * nz + (k & 2 ? .2 : -.2)); if (l[0] + l[1] + l[2] + l[3] > 0) { n++; for (let j = 0; j < 4; j++) s[j] += l[j]; } }
    return n ? s.map((v) => v / n) : s;
  };
  // (its colour goes to the shader beside the light and not in it, five bits to each of the three: a light that flickers has a colour of its own)
  const packed = (t) => -10002 - t.reduce((s, v) => s * 32 + Math.max(0, Math.min(31, Math.round(31 * Math.sqrt(v)))), 0);
  for (const own of built) {
    const g = plain ? { ...own, ch: 0, n: own.r < .05 ? 3 : own.r > .2 ? 9 : 4, fine: 2.6 } : own;
    const [mx, mz] = g.k === 'tube' ? [(g.a[0] + g.b[0]) / 2, (g.a[2] + g.b[2]) / 2] : g.k === 'cove' ? [(g.a[0] + g.b[0]) / 2 + g.way[0] * .1, (g.a[2] + g.b[2]) / 2 + g.way[1] * .1] : g.k === 'disc' ? g.at : g.k === 'roll' ? [0, 0] : [(g.p[0] + g.q[0]) / 2, (g.p[2] + g.q[2]) / 2];
    if (g.k !== 'roll' && !mine(mx, mz)) continue;
    const V = [], T = [], dim = g.dim || 1;
    const vert = (x, y, z, u, v, nx, ny, nz, k = 1) => {
      if (y < lo) lo = y; if (y > hi) hi = y;
      if (g.glow) return V.push([x, y, z, u, v, ...g.glow, 0, nx, ny, nz]) - 1;
      const l = light(x, y, z, nx, nz), m = k * dim * (ny < -.5 ? .66 : 1);
      return V.push([x, y, z, u, v, l[0] * m, l[1] * m, l[2] * m, l[3] * m, nx, ny, nz]) - 1;
    };
    MESH[g.k](g, vert, T, mine);
    if (T.length) put(V, T, g.glow ? LIGHT : g.skin, packed(g.glow ? [1, 1, 1] : g.tint));
  }
  return [lo, hi];
}
const quad = (T, a, b, c, d) => T.push(a, b, c, a, c, d);
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

const MESH = {
  tube(g, vert, T) {
    const { a, b, r, n } = g, d = unit(b.map((v, k) => v - a[k])), s = unit(Math.abs(d[1]) > .9 ? [1, 0, 0] : cross(d, [0, 1, 0])), u = cross(s, d), long = Math.hypot(...b.map((v, k) => v - a[k]));
    const cuts = Math.max(1, Math.round(long / 2.7)), ring = [];
    for (let k = 0; k <= cuts; k++) {
      const t = k / cuts, row = [];
      for (let e = 0; e <= n; e++) { const w = e / n * TAU, m = s.map((v, j) => v * Math.cos(w) + u[j] * Math.sin(w)); row.push(vert(a[0] + d[0] * long * t + m[0] * r, a[1] + d[1] * long * t + m[1] * r, a[2] + d[2] * long * t + m[2] * r, e / n * Math.max(.3, TAU * r), long * t, ...m)); }
      ring.push(row);
      if (k) for (let e = 0; e < n; e++) quad(T, ring[k - 1][e], ring[k][e], ring[k][e + 1], ring[k - 1][e + 1]);
    }
    if (g.ends) for (const [p, w] of [[a, -1], [b, 1]]) {
      const m = d.map((v) => v * w), c = vert(...p.map((v, k) => v + m[k] * r * .3), 0, 0, ...m), row = [];
      for (let e = 0; e < n; e++) { const h = e / n * TAU, q = s.map((v, j) => v * Math.cos(h) + u[j] * Math.sin(h)); row.push(vert(...p.map((v, k) => v + q[k] * r), q[0] * r, q[1] * r, ...unit(q.map((v, k) => v + m[k])))); }
      for (let e = 0; e < n; e++) { const f = (e + 1) % n; w > 0 ? T.push(c, row[f], row[e]) : T.push(c, row[e], row[f]); }
    }
  },
  // hide: which faces are not there (bit 0..5: -x, +x, -y, +y, -z, +z). Its corners are cut off, and the light runs round them
  pad(g, vert, T) {
    const { p, q } = g, size = q.map((v, k) => v - p[k]), ch = Math.min(g.ch, .49 * Math.min(...size)), hide = g.hide || 0;
    const cuts = size.map((v) => Math.max(1, Math.round(v / (g.fine || 1.3)))), rim = [];
    for (let f = 0; f < 6; f++) {
      const ax = f >> 1, w = f & 1 ? 1 : -1, i = ax === 0 ? 2 : 0, j = ax === 1 ? 2 : 1, n = cuts[i], m = cuts[j], norm = [0, 0, 0], row = [];
      norm[ax] = w;
      const many = (k) => (g.quilt ? Math.max(1, Math.round(size[k] / g.quilt)) : size[k]);
      for (let b = 0; b <= m; b++) for (let a = 0; a <= n; a++) {
        const v = [0, 0, 0], s = a / n, t = b / m;
        v[ax] = f & 1 ? q[ax] : p[ax]; v[i] = p[i] + ch + (size[i] - 2 * ch) * s; v[j] = p[j] + ch + (size[j] - 2 * ch) * t;
        const low = ax !== 1 && !b && g.foot ? .7 : 1;   // (where it stands on something it is darker)
        row.push(vert(...v, s * many(i), t * many(j), ...norm, low));
      }
      rim.push({ row, n, m, i, j });
      if (hide >> f & 1) continue;
      for (let b = 0; b < m; b++) for (let a = 0; a < n; a++) { const k = a + b * (n + 1); face(T, row[k], row[k + 1], row[k + n + 2], row[k + n + 1], ax, w); }
    }
    if (ch < 1e-4) return;
    // the soft edges: between the borders of every two faces that meet
    const line = (f, axis, side) => {   // the vertices of face f along the border where it meets the face of `axis` on that side
      const { row, n, m, i } = rim[f], out = [];
      if (axis === i) for (let b = 0; b <= m; b++) out.push(row[(side ? n : 0) + b * (n + 1)]); else for (let a = 0; a <= n; a++) out.push(row[a + (side ? m : 0) * (n + 1)]);
      return out;
    };
    for (let f = 0; f < 6; f++) for (let h = f + 1; h < 6; h++) {
      const A = f >> 1, C = h >> 1;
      if (A === C || (hide >> f & 1) || (hide >> h & 1)) continue;
      const one = line(f, C, h & 1), two = line(h, A, f & 1), along = 3 - A - C, out = [0, 0, 0]; out[A] = f & 1 ? 1 : -1; out[C] = h & 1 ? 1 : -1;
      // which way round: along x (from one to two) against the way out of the edge
      const step = [0, 0, 0], over = [0, 0, 0]; step[along] = 1; over[A] = -out[A]; over[C] = out[C];
      const n = cross(step, over), way = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] > 0;
      for (let k = 0; k + 1 < one.length; k++) way ? quad(T, one[k], one[k + 1], two[k + 1], two[k]) : quad(T, one[k], two[k], two[k + 1], one[k + 1]);
    }
    for (let k = 0; k < 8; k++) {
      const s = [k & 1, k >> 1 & 1, k >> 2 & 1], F = s.map((v, a) => a * 2 + v);
      if (F.some((f) => hide >> f & 1)) continue;
      const at = F.map((f) => { const { row, n, m, i, j } = rim[f]; return row[(s[i] ? n : 0) + (s[j] ? m : 0) * (n + 1)]; });
      (s[0] + s[1] + s[2]) & 1 ? T.push(at[0], at[1], at[2]) : T.push(at[0], at[2], at[1]);
    }
  },
  // the hole's middle is at `at` (along the panel, height), its radius r. The panel is thin across `ax` (0: x, 2: z)
  port(g, vert, T) {
    const { p, q, ax, at, r } = g, al = 2 - ax, N = 24;
    for (const w of [-1, 1]) {
      const norm = [0, 0, 0], inner = [], outer = [], lip = []; norm[ax] = w;
      for (let e = 0; e <= N; e++) {
        const t = e / N * TAU, s = Math.sin(t), h = Math.cos(t), sx = s > 0 ? (q[al] - at[0]) / s : s < 0 ? (p[al] - at[0]) / s : 1e9, sy = h > 0 ? (q[1] - at[1]) / h : h < 0 ? (p[1] - at[1]) / h : 1e9, R = Math.min(Math.abs(sx), Math.abs(sy));
        const v = (k) => { const o = [0, 0, 0]; o[ax] = w > 0 ? q[ax] : p[ax]; o[al] = at[0] + s * k; o[1] = at[1] + h * k; return o; };
        const a = v(r), b = v(R), n = [0, -h, 0]; n[al] = -s;
        inner.push(vert(...a, a[al], a[1], ...norm)); outer.push(vert(...b, b[al], b[1], ...norm)); lip.push(vert(...a, t * r, w * .04, ...n, .7));
      }
      for (let e = 0; e < N; e++) (w > 0) !== (ax === 2) ? quad(T, inner[e], outer[e], outer[e + 1], inner[e + 1]) : quad(T, inner[e], inner[e + 1], outer[e + 1], outer[e]);
      if (w < 0) g.lip = lip; else for (let e = 0; e < N; e++) ax !== 2 ? quad(T, g.lip[e], lip[e], lip[e + 1], g.lip[e + 1]) : quad(T, g.lip[e], g.lip[e + 1], lip[e + 1], lip[e]);
    }
    delete g.lip;
    // (the corners of the rectangle, which the rays to its sides pass by)
    for (const w of [-1, 1]) for (const [s, h] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const norm = [0, 0, 0], C = [s > 0 ? q[al] : p[al], h > 0 ? q[1] : p[1]], put = (a, b) => { const o = [0, 0, 0]; norm[ax] = w; o[ax] = w > 0 ? q[ax] : p[ax]; o[al] = a; o[1] = b; return vert(...o, a, b, ...norm); };
      const corner = Math.atan2(C[0] - at[0], C[1] - at[1]), e = Math.floor((corner < 0 ? corner + TAU : corner) / TAU * N), end = (k) => { const t = k / N * TAU, S = Math.sin(t), H = Math.cos(t), R = Math.min(Math.abs(S) < 1e-9 ? 1e9 : ((S > 0 ? q[al] : p[al]) - at[0]) / S, Math.abs(H) < 1e-9 ? 1e9 : ((H > 0 ? q[1] : p[1]) - at[1]) / H); return put(at[0] + S * R, at[1] + H * R); };
      const a = end(e), b = end(e + 1), c2 = put(...C);
      (w > 0) !== (ax === 2) ? T.push(a, c2, b) : T.push(a, b, c2);
    }
  },
  // half round, lying on what is under it: flat: how high it is for its width
  roll(g, vert, T, mine) {
    const { pts, r, n } = g, m = pts.length, last = g.closed ? m : m - 1, flat = g.flat || 1;
    for (let k = 0; k < last; k++) {
      const a = pts[k], b = pts[(k + 1) % m];
      if (!mine((a[0] + b[0]) / 2, (a[2] + b[2]) / 2)) continue;
      const side = (j) => { const p = g.closed ? pts[(j - 1 + m) % m] : pts[Math.max(0, j - 1)], q = g.closed ? pts[(j + 1) % m] : pts[Math.min(m - 1, j + 1)]; return unit([q[2] - p[2], 0, p[0] - q[0]]); };
      const rows = [[a, side(k), k], [b, side((k + 1) % m), k + 1]].map(([p, s, j]) => Array.from({ length: n + 1 }, (_, e) => { const w = e / n * Math.PI, co = Math.cos(w), si = Math.sin(w); return vert(p[0] + s[0] * co * r, p[1] + si * r * flat, p[2] + s[2] * co * r, w * r, j * .4, ...unit([s[0] * co * flat, si, s[2] * co * flat])); }));
      for (let e = 0; e < n; e++) quad(T, rows[0][e], rows[0][e + 1], rows[1][e + 1], rows[1][e]);
    }
  },
  // foam let into the corner of a wall and what it stands on (up 1) or meets overhead (-1), hollow, r across: from a to b, the wall being behind (nx, nz)
  cove(g, vert, T) {
    const { a, b, r, up, way: [nx, nz] } = g, N = g.n === undefined ? 4 : 2, long = Math.hypot(b[0] - a[0], b[2] - a[2]), cuts = Math.max(1, Math.round(long / 1.5)), rows = [];
    for (let k = 0; k <= cuts; k++) rows.push(Array.from({ length: N + 1 }, (_, e) => { const w = e / N * Math.PI / 2, o = r * (1 - Math.sin(w)), h = r * (1 - Math.cos(w)), t = k / cuts; return vert(a[0] + (b[0] - a[0]) * t + nx * (o + .004), a[1] + up * (h + .004), a[2] + (b[2] - a[2]) * t + nz * (o + .004), long * t, w * r, nx * Math.sin(w), up * Math.cos(w), nz * Math.sin(w)); }));
    const right = ((b[2] - a[2]) * nx - (b[0] - a[0]) * nz) * up < 0;
    for (let k = 0; k < cuts; k++) for (let e = 0; e < N; e++) right ? quad(T, rows[k][e], rows[k + 1][e], rows[k + 1][e + 1], rows[k][e + 1]) : quad(T, rows[k][e], rows[k][e + 1], rows[k + 1][e + 1], rows[k + 1][e]);
    // (its ends, where the wall stops before it does)
    const d = [(b[0] - a[0]) / long, 0, (b[2] - a[2]) / long];
    for (const [p, w, q] of [[a, -1, 0], [b, 1, cuts]]) { const c = vert(p[0], p[1], p[2], 0, 0, d[0] * w, 0, d[2] * w), E = rows[q].map((_, e) => { const t = e / N * Math.PI / 2, o = r * (1 - Math.sin(t)), h = r * (1 - Math.cos(t)); return vert(p[0] + nx * (o + .004), p[1] + up * (h + .004), p[2] + nz * (o + .004), o, h, d[0] * w, 0, d[2] * w); }); for (let e = 0; e < N; e++) right === (w > 0) ? T.push(c, E[e + 1], E[e]) : T.push(c, E[e], E[e + 1]); }
  },
  disc(g, vert, T) {
    const [x, z] = g.at, R = g.r, N = 28, rings = Math.max(1, Math.round(R / 1.1)), up = g.down ? -1 : 1, c = vert(x, g.y, z, x, z, 0, up, 0);
    let was = null;
    for (let k = 1; k <= rings; k++) {
      const row = Array.from({ length: N }, (_, e) => { const w = e / N * TAU, a = x + Math.cos(w) * R * k / rings, b = z + Math.sin(w) * R * k / rings; return vert(a, g.y, b, a, b, 0, up, 0); });
      for (let q = 0; q < N; q++) { const e = up > 0 ? q : (q + 1) % N, f = up > 0 ? (q + 1) % N : q; was ? quad(T, was[e], was[f], row[f], row[e]) : T.push(c, row[f], row[e]); }
      was = row;
    }
  },
};
// one square of a face of a box, which way round goes by which way it faces
function face(T, a, b, c, d, ax, w) {
  // (a to b goes along axis i, a to d along the other one)
  (ax === 2 ? w > 0 : w < 0) ? quad(T, a, b, c, d) : quad(T, a, d, c, b);
}
