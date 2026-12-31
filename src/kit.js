// The modelling kit: what the crafted props are made with (crafted.js, docs/models.md). Pure: it runs in the worker and in Node.
//
// Metres; y up, +z the front, the origin on the floor in the middle of what the thing stands on. A recipe is run four times, once for every
// level of detail, and never has to know: `k.tol` is how far a curve may be off at the distance that level is for, and every shape takes as
// many edges as that asks for; what would be less than a pixel there is left out. So give real radii, however small, and real parts.
//
// Everything is made of two things: `grid`, a surface of rows and columns with smooth normals (its texture lies on it in metres, along it),
// and `sweep`, an outline carried through space. All of it goes through `form` (bends, if there are any) and the place in hand (`at`).
import { FINISHES, idOf } from './finishes.js';

const PI = Math.PI, TAU = 2 * PI;

// far: up to how many metres off a level is drawn; tol: how far a curve may be off; least: what is smaller than this is left out (m).
// A pixel of the tape is 1.7 mm wide for every metre something is away.
export const LODS = [{ far: 3, tol: .0009, least: .0014 }, { far: 9, tol: .0032, least: .0085 }, { far: 24, tol: .0085, least: .024 }, { far: 1e9, tol: .024, least: .065 }];

const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const shaded = (f, m) => ({ ...f, rgb: f.rgb.map((v, i) => Math.round(clamp(v * (Array.isArray(m) ? m[i] : m), 0, 255))) });

// yaw about y, then pitch about x, then roll about z, as everywhere in the game (props.js `rotation`): the three columns of it
function turned([yaw = 0, pitch = 0, roll = 0]) {
  const a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(pitch), d = Math.sin(pitch), e = Math.cos(roll), f = Math.sin(roll);
  return [[a * e + b * d * f, c * f, -b * e + a * d * f], [-a * f + b * d * e, c * e, b * f + a * d * e], [b * c, -d, a * c]];
}

// ---------------------------------------------------------------- outlines
// An outline is a list of points going round anticlockwise, each [x, y, normal x, normal y, mitre x, mitre y, how much of an edge it is]. A sharp
// corner is there twice, with a normal each.

// Round off the corners of a polygon: points [x, y, r] (r: its radius, or `r` for all of them). k: whose tolerance
export function poly(k, points, r = 0, closed = true) {
  const n = points.length, out = [];
  const area = points.reduce((s, p, i) => { const q = points[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
  const P = closed && area < 0 ? [...points].reverse() : points;
  for (let i = 0; i < n; i++) {
    const p = P[i], a = P[(i + n - 1) % n], b = P[(i + 1) % n];
    if (!closed && (i === 0 || i === n - 1)) { const q = i ? a : b, s = i ? 1 : -1, l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, tx = s * (p[0] - q[0]) / l, ty = s * (p[1] - q[1]) / l; out.push([p[0], p[1], ty, -tx, ty, -tx, 0]); continue; }
    let ux = p[0] - a[0], uy = p[1] - a[1], vx = b[0] - p[0], vy = b[1] - p[1];
    const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
    if (lu < 1e-7 || lv < 1e-7) continue;
    ux /= lu; uy /= lu; vx /= lv; vy /= lv;
    const turn = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy), half = Math.tan(Math.abs(turn) / 2);
    let R = p[2] ?? r;
    if (Math.abs(turn) < .02) { out.push([p[0], p[1], uy, -ux, uy, -ux, 0]); continue; }
    R = Math.min(R, .499 * lu / half, .499 * lv / half);
    const m = 1 / Math.max(.15, 1 + ux * vx + uy * vy), mx = (uy + vy) * m, my = -(ux + vx) * m;
    if (R < k.tol * .8) {
      if (Math.abs(turn) < .44) out.push([p[0], p[1], ...norm2(uy + vy, -ux - vx), mx, my, 0]);
      else { out.push([p[0], p[1], uy, -ux, mx, my, turn > 0 ? .5 : 0]); out.push([p[0], p[1], vy, -vx, mx, my, turn > 0 ? .5 : 0]); }
      continue;
    }
    const s = Math.sign(turn), cx = p[0] - ux * R * half - uy * R * s, cy = p[1] - uy * R * half + ux * R * s, N = k.steps(R, Math.abs(turn)), a0 = Math.atan2(-ux * s, uy * s);
    for (let j = 0; j <= N; j++) {
      const t = a0 + turn * j / N, c = Math.cos(t), d = Math.sin(t);
      out.push([cx + c * R, cy + d * R, c * s, d * s, c * s, d * s, turn > 0 ? Math.sin(PI * j / N) * Math.min(1, turn) : 0]);
    }
  }
  return out;
}
const norm2 = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
// the usual ones. `corner`: one radius, or four from (+x, +y) anticlockwise
export const rect = (k, w, h, corner = 0, x = 0, y = 0) => { const c = Array.isArray(corner) ? corner : [corner, corner, corner, corner]; return poly(k, [[x + w / 2, y + h / 2, c[0]], [x - w / 2, y + h / 2, c[1]], [x - w / 2, y - h / 2, c[2]], [x + w / 2, y - h / 2, c[3]]]); };
export const circle = (k, d, x = 0, y = 0, e = d) => { const n = Math.max(k.lod > 1 ? 5 : 8, k.steps(Math.max(d, e) / 2, TAU)), out = []; for (let i = 0; i < n; i++) { const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a), [nx, ny] = norm2(c * e, s * d); out.push([x + c * d / 2, y + s * e / 2, nx, ny, nx, ny, 0]); } return out; };
// a hole: the same the other way round, facing inwards
const inside = (o) => o.map(([x, y, a, b, c, d]) => [x, y, -a, -b, -c, -d, 0]).reverse();

// A smooth line through points in the plane or in space, as many of them as the tolerance asks for
export function curve(k, points, closed = false) {
  const out = [], n = points.length, D = points[0].length, at = (i) => points[closed ? ((i % n) + n) % n : clamp(i, 0, n - 1)];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), f = (t) => Array.from({ length: D }, (_, j) => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3));
    const mid = f(.5), sag = Math.hypot(...mid.map((v, j) => v - (b[j] + c[j]) / 2)), m = clamp(Math.ceil(Math.sqrt(sag / k.tol)), 1, 14);
    for (let j = 0; j < m; j++) out.push(f(j / m));
  }
  if (!closed) out.push([...points[n - 1]]);
  return out;
}

// ---------------------------------------------------------------- triangles for a flat face (points [x, y], holes the other way round): ear clipping
function fill(ring, holes = []) {
  let R = ring.map((_, i) => i); const P = [...ring];
  const cr = (a, b, c) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]);
  const starts = []; for (const h of holes) { starts.push(P.length); P.push(...h); }
  // each hole is let in by a cut from its rightmost point
  const order = holes.map((h, i) => { let b = 0; for (let j = 1; j < h.length; j++) if (h[j][0] > h[b][0]) b = j; return { h, s: starts[i], b }; }).sort((p, q) => q.h[q.b][0] - p.h[p.b][0]);
  for (const { h, s, b } of order) {
    const m = s + b; let best = -1, bd = 1e9;
    for (let i = 0; i < R.length; i++) {
      const q = R[i], d = Math.hypot(P[q][0] - P[m][0], P[q][1] - P[m][1]);
      if (d >= bd || P[q][0] < P[m][0] - 1e-9) continue;
      let ok = true;
      for (let j = 0; j < R.length && ok; j++) { const a = R[j], c = R[(j + 1) % R.length]; if (a !== q && c !== q && cr(m, q, a) * cr(m, q, c) < -1e-14 && cr(a, c, m) * cr(a, c, q) < -1e-14) ok = false; }
      const pv = R[(i + R.length - 1) % R.length], nx = R[(i + 1) % R.length];
      if (ok && cr(pv, q, nx) >= 0 && !(cr(pv, q, m) >= -1e-12 && cr(q, nx, m) >= -1e-12)) ok = false;
      if (ok) { best = i; bd = d; }
    }
    if (best < 0) continue;
    const loop = h.map((_, j) => s + (b + j) % h.length);
    R = [...R.slice(0, best + 1), ...loop, m, ...R.slice(best)];
  }
  const T = [];
  let turn = 0, i = 0;
  while (R.length > 3 && turn < R.length) {
    const n = R.length, a = R[(i + n - 1) % n], b = R[i % n], c = R[(i + 1) % n];
    const flat = cr(a, b, c);
    let ear = flat > 1e-13;
    if (ear) for (const q of R) { if (q === a || q === b || q === c || (P[q][0] === P[a][0] && P[q][1] === P[a][1]) || (P[q][0] === P[c][0] && P[q][1] === P[c][1]) || (P[q][0] === P[b][0] && P[q][1] === P[b][1])) continue; if (cr(a, b, q) >= 0 && cr(b, c, q) >= 0 && cr(c, a, q) >= 0) { ear = false; break; } }
    if (ear || Math.abs(flat) <= 1e-13) { if (ear) T.push(a, b, c); R.splice(i % n, 1); turn = 0; i = (i + 1) % Math.max(1, R.length); } else { i = (i + 1) % n; turn++; }   // (on by two: long fans make slivers)
  }
  if (R.length === 3) T.push(...R);
  return { P, T };
}

export class Kit {
  constructor(lod = 0, r = Math.random) {
    Object.assign(this, LODS[lod]); this.lod = lod; this.r = r;
    this.pos = []; this.nor = []; this.uv = []; this.paint = []; this.kind = []; this.tri = []; this.clear = [];
    this.M = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], o: [0, 0, 0], flip: false }; this.bends = []; this.reach = 0; this.parts = 0; this.cuts = 0;
  }

  // ---------------------------------------------------------------- of what
  // One of the FINISHES (finishes.js), in a colour (sRGB). tint: 1 or 2: it takes the colour of the one it is (`dress`, crafted.js) times this one; wear: how much its edges are rubbed
  // (0 none, 1 what is usual, 2 a great deal); gloss: -1 duller .. 1 shinier than it usually is; grime: how much dirt and dust there is on it (0..1)
  of(name, colour = 0xffffff, { tint = 0, wear = 1, gloss = 0, grime = .4 } = {}) {
    return { name, id: idOf(name), rgb: [colour >> 16, colour >> 8 & 255, colour & 255], slot: tint, wear: wear / 2, gloss: Math.round(128 + 127 * clamp(gloss, -1, 1)), grime: Math.round(255 * clamp(grime, 0, 1)), edge: FINISHES[name].edge, clear: FINISHES[name].clear > 0 };
  }
  // what a mesh of `f` is from far off: a sheet that covers `part` of what is behind it
  veil(f, part) { return { ...f, name: 'veil', id: idOf('veil'), gloss: Math.round(255 * clamp(part, 0, 1)), wear: 0, clear: true }; }

  // ---------------------------------------------------------------- where
  // everything `f` makes is made there: at (x, y, z), turned (yaw, pitch, roll), and that many times as large
  at([x = 0, y = 0, z = 0], turn, f, scale = 1) {
    if (typeof turn === 'function') { scale = f ?? 1; f = turn; turn = [0]; }
    const was = this.M, [a, b, c] = turned(turn), s = Array.isArray(scale) ? scale : [scale, scale, scale], go = (v, q = 1) => add(add([was.x[0] * v[0] * q, was.x[1] * v[0] * q, was.x[2] * v[0] * q], was.y, v[1] * q), was.z, v[2] * q);
    this.M = { x: go(a, s[0]), y: go(b, s[1]), z: go(c, s[2]), o: add(was.o, go([x, y, z])), flip: was.flip !== (s[0] * s[1] * s[2] < 0) };
    f(); this.M = was;
  }
  // For what is drawn as an outline or a line in x and y. `lying`: it lies on its back at `place`, x still to the right, y away from you, and faces up (a table top, a plate).
  // `side`: it is seen from its left: x is towards the front, y up, and how thick it is goes across (the side of a shelf, a cast leg, the profile of a telephone)
  lying(place, f) { this.at(place, [0, -PI / 2], f); }
  side(place, f) { this.at(place, [-PI / 2], f); }
  // twice: as it is, and the other way round in a mirror across x = 0 (f gets 1 and -1)
  mirror(f) { f(1); const was = this.M; this.M = { ...was, x: was.x.map((v) => -v), flip: !was.flip }; f(-1); this.M = was; }
  // n times round the y axis (f gets which, and the angle)
  ring(n, f, from = 0) { for (let i = 0; i < n; i++) this.at([0, 0, 0], [from + i / n * TAU], () => f(i, from + i / n * TAU)); }
  // n times along (dx, dy, dz) from one to the next, in the middle of where it is
  row(n, [dx = 0, dy = 0, dz = 0], f) { for (let i = 0; i < n; i++) { const t = i - (n - 1) / 2; this.at([dx * t, dy * t, dz * t], () => f(i, t)); } }
  // Everything `f` makes goes through `bend`: ([x, y, z]) => [x, y, z]. How a flat thing is made to curve. radius: about how tightly, at the tightest (m).
  // It bends what is made in the place in hand, before that place is turned
  bend(bend, radius, f) {
    const was = [this.reach, this.bends], M = this.M; this.reach = Math.min(this.reach || 1e9, Math.sqrt(8 * this.tol * radius) * (this.lod ? 1.2 : 1));
    this.bends = [{ bend, M }, ...this.bends]; this.M = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1], o: [0, 0, 0], flip: false };
    f(); this.M = M; [this.reach, this.bends] = was;
  }
  // only near by, up to level `most` of detail (0: at arm's length, 1: across a small room, 2: across a hall); or only from `least` on
  near(most, f) { if (this.lod <= most) f(); }
  beyond(least, f) { if (this.lod >= least) f(); }

  // ---------------------------------------------------------------- how fine
  steps(radius, angle) { const e = 1 - this.tol / Math.max(radius, this.tol * 1.02); return clamp(Math.ceil(angle / (2 * Math.acos(e)) - .02), 1, 72); }
  // is this less than anybody could see?
  tiny(w, h, d) { const [, b, c] = [Math.abs(w), Math.abs(h), Math.abs(d)].sort((p, q) => p - q); return c < 1.5 * this.least || b < .25 * this.least; }
  cut(length) { return this.reach ? Math.max(1, Math.ceil(length / this.reach)) : 1; }

  // ---------------------------------------------------------------- corners
  vertex(f, p, n, u, v, edge = 0) {
    const put = (M) => { p = [M.x[0] * p[0] + M.y[0] * p[1] + M.z[0] * p[2] + M.o[0], M.x[1] * p[0] + M.y[1] * p[1] + M.z[1] * p[2] + M.o[1], M.x[2] * p[0] + M.y[2] * p[1] + M.z[2] * p[2] + M.o[2]]; const { x, y, z } = M, a = 1 / (dot(x, x) || 1), b = 1 / (dot(y, y) || 1), c = 1 / (dot(z, z) || 1); n = unit([x[0] * n[0] * a + y[0] * n[1] * b + z[0] * n[2] * c, x[1] * n[0] * a + y[1] * n[1] * b + z[1] * n[2] * c, x[2] * n[0] * a + y[2] * n[1] * b + z[2] * n[2] * c]); };
    put(this.M);
    for (const { bend, M } of this.bends) {
      const e = 1e-4, t = unit(Math.abs(n[1]) < .8 ? cross(n, [0, 1, 0]) : cross(n, [1, 0, 0])), b = cross(n, t), q = bend(p);
      n = unit(cross(sub(bend(add(p, t, e)), q), sub(bend(add(p, b, e)), q)));
      p = q; put(M);
    }
    const i = this.pos.length / 3;
    this.pos.push(...p); this.nor.push(...n); this.uv.push(u, v);
    this.paint.push(f.rgb[0], f.rgb[1], f.rgb[2], Math.round(255 * clamp(edge * f.wear, 0, 1))); this.kind.push(f.id, f.slot, f.gloss, f.grime);
    return i;
  }
  face(f, a, b, c) { if (a === b || b === c || a === c) return; const flips = this.bends.reduce((s, q) => s !== q.M.flip, this.M.flip); (f.clear ? this.clear : this.tri).push(...(flips ? [a, c, b] : [a, b, c])); }
  // where on its board, bolt or sheet a part was cut from
  offset() { const h = Math.sin(++this.cuts * 12.9898) * 43758.5453, g = Math.sin(this.cuts * 78.233) * 24634.6345; return [h - Math.floor(h), g - Math.floor(g)]; }

  // ---------------------------------------------------------------- a surface of rows and columns
  // P(i, j): the point at column i (0..nu) of row j (0..nv). Seen from outside, columns go to the right and rows up. wrap: column nu is column 0 again.
  // edge(i, j): how worn it gets. along: which way the grain goes, 'u' along the columns or 'v'. tint(i, j): what its colour is times there
  // (a number, or [r, g, b]): a stain, a smear, a picture painted in soft patches
  grid(f, nu, nv, P, { wrap = false, edge = null, along = 'u', tint = null } = {}) {
    const W = nu + 1, pts = [], n = Array.from({ length: W * (nv + 1) }, () => [0, 0, 0]);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pts.push(wrap && i === nu ? pts[j * W] : P(i, j));
    const sum = (a, b, c) => { const q = cross(sub(pts[b], pts[a]), sub(pts[c], pts[a])); for (const i of [a, b, c]) for (let k = 0; k < 3; k++) n[i][k] += q[k]; };
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = i + j * W, b = a + 1, c = a + W, d = c + 1; sum(a, b, d); sum(a, d, c); sum(a, b, c); sum(b, d, c); }
    if (wrap) for (let j = 0; j <= nv; j++) { const a = j * W, b = a + nu; n[a] = n[b] = add(n[a], n[b]); }
    // where a whole row is one point, that has one normal
    for (const j of [0, nv]) if (len(sub(pts[j * W], pts[j * W + (nu >> 1)])) < 1e-6 && len(sub(pts[j * W], pts[j * W + (nu / 3 | 0)])) < 1e-6) { let s = [0, 0, 0]; for (let i = 0; i < W; i++) s = add(s, n[i + j * W]); for (let i = 0; i < W; i++) n[i + j * W] = s; }
    // metres along it: the longest row, the middle column
    const U = new Float64Array(W), V = new Float64Array(nv + 1); let most = 0;
    for (let j = 0; j <= nv; j++) { let l = 0; const row = [0]; for (let i = 1; i <= nu; i++) row.push(l += len(sub(pts[i + j * W], pts[i - 1 + j * W]))); if (l > most) { most = l; U.set(row); } }
    for (let j = 1; j <= nv; j++) { let d = 0; for (const i of [0, nu >> 2, nu >> 1, (nu * 3) >> 2]) d += len(sub(pts[i + j * W], pts[i + (j - 1) * W])) / 4; V[j] = V[j - 1] + d; }
    const [ou, ov] = this.offset(), first = this.pos.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = i + j * W, u = U[i] + ou, v = V[j] + ov; this.vertex(tint ? shaded(f, tint(i, j)) : f, pts[q], len(n[q]) > 1e-15 ? unit(n[q]) : [0, 1, 0], along === 'u' ? u : v, along === 'u' ? v : u, edge ? edge(i, j) : 0); }
    const same = (a, b) => len(sub(pts[a], pts[b])) < 1e-7;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = i + j * W, b = a + 1, c = a + W, d = c + 1; if (!same(a, b)) this.face(f, first + a, first + b, first + d); if (!same(c, d)) this.face(f, first + a, first + d, first + c); }
    this.parts++;
  }

  // A surface that is printed on (one of the PRINTS), so that what is printed curls and creases with it. P(u, v): u, v 0..1 from its lower left as it is read.
  // Seen from the front only: give it a back of its own. f: what of('print', ...) gave, its colour that of the paper
  page(f, nu, nv, P, which) {
    const k = which % 16, u0 = (k % 4) / 4, v0 = Math.floor(k / 4) / 4, first = this.pos.length / 3, W = nu + 1, pts = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pts.push(P(i / nu, j / nv));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const q = i + j * W, a = pts[j * W + Math.min(nu, i + 1)], b = pts[j * W + Math.max(0, i - 1)], c = pts[Math.min(nv, j + 1) * W + i], d = pts[Math.max(0, j - 1) * W + i];
      this.vertex(f, pts[q], unit(cross(sub(a, b), sub(c, d))), u0 + (.005 + .99 * i / nu) / 4, v0 + (.005 + .99 * (1 - j / nv)) / 4);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = first + i + j * W, b = a + 1, c = a + W, d = c + 1; this.face(f, a, b, d); this.face(f, a, d, c); }
    this.parts++;
  }

  // ---------------------------------------------------------------- outlines pushed out into things
  // An outline in x and y, `depth` thick along z (its middle is at 0), its edges rounded to r. holes: outlines cut out of it. grain: 'x' | 'y' | 'z', the way
  // its material runs (else the long way). r: a number, or [front, back]. side: another finish for its edge all round (plywood, a lipping). open: no face at the 'front', the 'back' or 'both'
  extrude(f, outline, depth, { r = Math.min(f.edge, .25 * depth), holes = [], grain = null, open = '', side: edging = f } = {}) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const [x, y] of outline) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const w = x1 - x0, h = y1 - y0; if (this.tiny(w, h, depth)) return;
    grain ||= depth > w && depth > h ? 'z' : w >= h ? 'x' : 'y';
    const [rf, rb] = (Array.isArray(r) ? r : [r, r]).map((v) => (v < this.tol * .9 ? 0 : Math.min(v, depth / 2, w / 2, h / 2))), [ou, ov] = this.offset();
    const loops = [outline, ...holes.filter((o) => { const a = o.map((p) => p[0]), b = o.map((p) => p[1]); return !this.tiny(Math.max(...a) - Math.min(...a), Math.max(...b) - Math.min(...b), depth + 1); }).map(inside)].map((o) => this.divide(o));
    // the rounding, from the side round to the face: how far in, how far out, how it faces, how worn
    const round = (R) => { if (!R) return [[0, 0, 1, 0, .3]]; const n = this.steps(R, PI / 2), out = []; for (let i = 0; i <= n; i++) { const a = PI / 2 * i / n; out.push([R * (1 - Math.cos(a)), R * Math.sin(a) - R, Math.cos(a), Math.sin(a), n === 1 ? .6 : Math.sin(PI * i / n)]); } return out; };
    const F = round(rf), Bk = round(rb), D = depth / 2;
    const uvOf = (x, y, z, t) => (grain === 'z' ? [z + ou, t + ov] : [t + ou, z + ov]);
    for (const o of loops) {
      const n = o.length, len2 = [0]; for (let i = 1; i <= n; i++) len2.push(len2[i - 1] + Math.hypot(o[i % n][0] - o[i - 1][0], o[i % n][1] - o[i - 1][1]));
      const rows = [...Bk.map((q) => [q[0], -D - q[1], q[2], -q[3], q[4]]).reverse()], cuts = this.cut(depth);
      for (let c = 1; c < cuts; c++) rows.push([0, lerp(-D + rb, D - rf, c / cuts), 1, 0, 0]);
      rows.push(...F.map((q) => [q[0], D + q[1], q[2], q[3], q[4]]));
      const first = this.pos.length / 3, W = n + 1;
      for (const [inn, z, a, b, e] of rows) for (let i = 0; i <= n; i++) {
        const p = o[i % n], [u, v] = uvOf(p[0], p[1], z, len2[i]);
        this.vertex(edging, [p[0] - p[4] * inn, p[1] - p[5] * inn, z], [p[2] * a, p[3] * a, b], u, v, Math.max(p[6] * a, e * (Math.abs(b) > .01 || !rf ? 1 : 0)));
      }
      for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < n; i++) {
        const p = o[i], q = o[(i + 1) % n]; if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) < 1e-9) continue;
        const a = first + i + j * W, b = a + 1, c = a + W, d = c + 1; this.face(edging, a, b, d); this.face(edging, a, d, c);
      }
    }
    for (const [side, R] of [[1, rf], [-1, rb]]) {
      if (open === 'both' || open === (side > 0 ? 'front' : 'back')) continue;
      const flat = loops.map((o) => { const s = []; for (const p of o) { const q = [p[0] - p[4] * R, p[1] - p[5] * R]; const l = s.at(-1); if (!l || Math.abs(l[0] - q[0]) + Math.abs(l[1] - q[1]) > 1e-7) s.push(q); } const a = s[0], b = s.at(-1); if (s.length > 1 && Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 1e-7) s.pop(); return s; });
      if (flat[0].length < 3) continue;
      const place = (x, y) => this.vertex(f, [x, y, side * D], [0, 0, side], grain === 'y' ? y + ou : x + ou, grain === 'y' ? x + ov : y + ov, 0);
      if (this.reach && !holes.length) this.disc(f, flat[0], side, place);
      else {
        const { P, T } = fill(flat[0], flat.slice(1)), ids = P.map(([x, y]) => place(x, y));
        const tris = []; for (let i = 0; i < T.length; i += 3) tris.push([T[i], T[i + 1], T[i + 2]]);
        if (this.reach) this.split(P, tris, ids, place);
        for (const [a, b, c] of tris) if (side > 0) this.face(f, ids[a], ids[b], ids[c]); else this.face(f, ids[a], ids[c], ids[b]);
      }
    }
    this.parts++;
  }
  // points along the straights of an outline too, if it is going to be bent
  divide(o) {
    if (!this.reach) return o;
    const out = [];
    for (let i = 0; i < o.length; i++) {
      const p = o[i], q = o[(i + 1) % o.length], n = this.cut(Math.hypot(q[0] - p[0], q[1] - p[1])); out.push(p);
      const [nx, ny] = norm2(q[1] - p[1], p[0] - q[0]);
      for (let j = 1; j < n; j++) { const t = j / n; out.push([lerp(p[0], q[0], t), lerp(p[1], q[1], t), nx, ny, nx, ny, Math.min(p[6], q[6])]); }
    }
    return out;
  }
  // a face that will be bent: rings from its middle out to its rim
  disc(f, ring, side, place) {
    let cx = 0, cy = 0; for (const [x, y] of ring) { cx += x / ring.length; cy += y / ring.length; }
    const far = Math.max(...ring.map(([x, y]) => Math.hypot(x - cx, y - cy))), n = Math.max(2, this.cut(far)), N = ring.length;
    let last = Array(N).fill(place(cx, cy));
    for (let j = 1; j <= n; j++) {
      const now = ring.map(([x, y]) => place(lerp(cx, x, j / n), lerp(cy, y, j / n)));
      for (let i = 0; i < N; i++) { const a = last[i], b = last[(i + 1) % N], c = now[i], d = now[(i + 1) % N]; if (side > 0) { this.face(f, a, c, d); if (a !== b) this.face(f, a, d, b); } else { this.face(f, a, d, c); if (a !== b) this.face(f, a, b, d); } }
      last = now;
    }
  }
  split(P, tris, ids, place) {
    const mids = new Map(), mid = (a, b) => { const key = a < b ? a * 65536 + b : b * 65536 + a; if (!mids.has(key)) { const p = [(P[a][0] + P[b][0]) / 2, (P[a][1] + P[b][1]) / 2]; P.push(p); ids.push(place(...p)); mids.set(key, P.length - 1); } return mids.get(key); };
    for (let pass = 0, more = true; more && pass < 7; pass++) {
      more = false;
      for (let i = tris.length - 1; i >= 0; i--) {
        const [a, b, c] = tris[i], l = [[a, b, c], [b, c, a], [c, a, b]].map(([p, q, o]) => [Math.hypot(P[p][0] - P[q][0], P[p][1] - P[q][1]), p, q, o]).filter(([d]) => d > this.reach * 1.3);
        if (!l.length) continue; more = true;
        l.sort((p, q) => q[0] - p[0]); const [, p, q, o] = l[0], m = mid(p, q); tris[i] = [p, m, o]; tris.push([m, q, o]);
      }
    }
  }

  // A box, its middle at `at`. r: how round its edges are (m; else as what it is made of has them); corner: ... and the four along `up` ('x', 'y' or 'z': y), if they are rounder. turn: [yaw, pitch, roll]
  box(f, at, [w, h, d], { r = Math.min(f.edge, .25 * Math.min(w, h, d)), corner = r, up = 'y', turn = [0], grain = null, open = '', side = f } = {}) {
    if (this.tiny(w, h, d)) return;
    this.at(at, turn, () => {
      const long = grain || (w >= h && w >= d ? 'x' : h >= d ? 'y' : 'z');
      if (up === 'z') this.extrude(f, rect(this, w, h, corner), d, { r, grain: long, open, side });
      // (as somebody looks at it from over it, or from its side)
      else if (up === 'y') this.at([0, 0, 0], [0, -PI / 2], () => this.extrude(f, rect(this, w, d, corner), h, { r, grain: { x: 'x', y: 'z', z: 'y' }[long], open, side }));
      else this.at([0, 0, 0], [PI / 2], () => this.extrude(f, rect(this, d, h, corner), w, { r, grain: { x: 'z', y: 'y', z: 'x' }[long], open, side }));
    });
  }
  // Sheet metal or bent plywood: a line of points [x, y, r] in the plane (r: the radius it is bent to there, along its middle), `t` thick and `width` wide along z
  sheet(f, line, width, t, { r = .004, edge = t * .3, grain = 'x' } = {}) {
    const P = this.fillet(line.map(([x, y, q]) => [x, y, 0, q ?? r])), n = P.length, side = (s) => P.map((p, i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = (b[1] - a[1]) / l * s, ny = -(b[0] - a[0]) / l * s; return [p[0] + nx * t / 2, p[1] + ny * t / 2, nx, ny, nx, ny, 0]; });
    const A = side(1), Z = side(-1).reverse(), cap = (p, q) => { const [nx, ny] = norm2(q[1] - p[1], p[0] - q[0]), m = 1 / Math.max(.3, 1 + nx * p[2] + ny * p[3]); return [[p[0], p[1], nx, ny, (nx + p[2]) * m, (ny + p[3]) * m, .5], [q[0], q[1], nx, ny, (nx + q[2]) * m, (ny + q[3]) * m, .5]]; };
    const e = cap(A.at(-1), Z[0]), g = cap(Z.at(-1), A[0]); for (const [o, i, c] of [[A, A.length - 1, e[0]], [Z, 0, e[1]], [Z, Z.length - 1, g[0]], [A, 0, g[1]]]) { o[i][4] = c[4]; o[i][5] = c[5]; }
    this.extrude(f, [...A, ...e, ...Z, ...g], width, { r: Math.min(edge, t * .49), grain: grain === 'x' ? 'x' : 'z' });
  }

  // ---------------------------------------------------------------- turned on a lathe
  // profile: points [radius, height, how round it is there (m)], from the bottom up its outside (and down the inside, if it is hollow). A corner with no
  // radius is a sharp one if it turns by more than 25 degrees. arc: how much of the way round (and `from` where)
  lathe(f, profile, { at = [0, 0, 0], turn = [0], arc = TAU, from = 0, along = 'u' } = {}) {
    const most = Math.max(...profile.map((p) => p[0])), hs = profile.map((p) => p[1]), high = Math.max(...hs) - Math.min(...hs);
    if (this.tiny(2 * most, 2 * most, high)) return;
    if (profile[0][0] < 1e-6 && profile.at(-1)[0] < 1e-6) { let s = 0; for (let i = 1; i < profile.length; i++) s += profile[i - 1][0] * profile[i][1] - profile[i][0] * profile[i - 1][1]; if (s < 0) profile = [...profile].reverse(); }   // (a whole one may be told from the top down)
    const n = Math.max(arc > 5 ? (this.lod > 1 ? 4 : this.lod ? 6 : 10) : 2, this.steps(most, arc)), runs = this.profile(profile);
    this.at(at, turn, () => { for (const run of runs) this.grid(f, n, run.length - 1, (i, j) => { const a = from + i / n * arc, [q, y] = run[j]; return [Math.sin(a) * q, y, Math.cos(a) * q]; }, { wrap: arc > TAU - .001, edge: (i, j) => run[j][2], along }); });
  }
  // a line of points [x, y, r] rounded off and cut into the stretches that are smooth: [x, y, edge]
  profile(line) {
    const o = poly(this, line.map((p) => [p[0], p[1], p[2] || 0]), 0, false), runs = [[]];
    for (let i = 0; i < o.length; i++) {
      const p = o[i], q = o[i + 1], s = runs.at(-1);
      s.push([p[0], p[1], p[6]]);
      if (q && Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) < 1e-9 && i + 1 < o.length) { runs.push([[q[0], q[1], q[6]]]); i++; }
    }
    return runs.filter((r) => r.length > 1).map((r) => { const out = [r[0]]; for (let i = 1; i < r.length; i++) { const a = r[i - 1], b = r[i], n = Math.max(1, this.cut(Math.hypot(a[0] - b[0], a[1] - b[1]))); for (let j = 1; j <= n; j++) out.push([lerp(a[0], b[0], j / n), lerp(a[1], b[1], j / n), n > 1 && j < n ? 0 : b[2]]); } return out; });
  }
  // a plain disc or short cylinder of diameter d and height h, standing on `at`
  drum(f, at, d, h, { r = .001, turn = [0], top = d } = {}) { this.lathe(f, [[0, 0], [d / 2, 0, r], [top / 2, h, r], [0, h]], { at, turn }); }

  // ---------------------------------------------------------------- pushed along a line
  // a line through space [x, y, z, r] rounded off to its radii
  fillet(points, r = 0, closed = false) {
    const n = points.length, out = [];
    for (let i = 0; i < n; i++) {
      const p = points[i]; if (!closed && (i === 0 || i === n - 1)) { out.push([p[0], p[1], p[2]]); continue; }
      const a = points[(i + n - 1) % n], b = points[(i + 1) % n], u = sub(p, a), v = sub(b, p), lu = len(u), lv = len(v);
      if (lu < 1e-7 || lv < 1e-7) continue;
      const d = clamp(dot(u, v) / lu / lv, -1, 1), angle = Math.acos(d), half = Math.tan(angle / 2); let R = p[3] ?? r;
      if (angle < .015) { out.push([p[0], p[1], p[2]]); continue; }
      R = Math.min(R, .499 * lu / half, .499 * lv / half); if (R < 1e-6) { out.push([p[0], p[1], p[2]]); continue; }
      const m = Math.max(1, this.steps(R, angle)), U = unit(u), V = unit(v), s = add(p, U, -R * half), nn = unit(sub(V, [U[0] * d, U[1] * d, U[2] * d]));
      for (let j = 0; j <= m; j++) { const t = angle * j / m; out.push(add(add(s, U, R * Math.sin(t)), nn, R * (1 - Math.cos(t)))); }
    }
    return out;
  }
  // `section` (an outline) along the line. up: which way its y points (else it turns as little as it can). size(t): how large it is at 0..1 of the way
  sweep(f, line, section, { up = null, closed = false, ends = true, size = null, along = 'u' } = {}) {
    const n = line.length; if (n < 2) return;
    const dir = line.map((p, i) => { const a = line[closed ? (i + n - 1) % n : Math.max(0, i - 1)], b = line[closed ? (i + 1) % n : Math.min(n - 1, i + 1)], A = unit(sub(p, a)), Z = unit(sub(b, p)); return unit(add(len(sub(p, a)) ? A : Z, len(sub(b, p)) ? Z : A)); });
    let y = up ? unit(up) : unit(cross(Math.abs(dir[0][1]) < .9 ? [0, 1, 0] : [1, 0, 0], dir[0])); if (!up) y = cross(dir[0], y);
    const frames = dir.map((d, i) => { if (up) y = unit(up); y = unit(add(y, d, -dot(y, d))); return [cross(y, d), y, d]; });
    const m = section.length, W = m + 1, first = this.pos.length / 3, per = [0], along2 = [0], [ou, ov] = this.offset(), N = closed ? n + 1 : n;
    if (closed && !up) {   // (back where it began it must stand as it stood there)
      const [X, Y] = frames[0], e = unit(add(frames[n - 1][1], dir[0], -dot(frames[n - 1][1], dir[0]))), twist = Math.atan2(dot(e, X), dot(e, Y));
      frames.forEach((q, i) => { const a = twist * i / n, c = Math.cos(a), s = Math.sin(a), [A, B2] = q; q[0] = add([A[0] * c, A[1] * c, A[2] * c], B2, s); q[1] = add([B2[0] * c, B2[1] * c, B2[2] * c], A, -s); });
    }
    for (let i = 1; i <= m; i++) per.push(per[i - 1] + Math.hypot(section[i % m][0] - section[i - 1][0], section[i % m][1] - section[i - 1][1]));
    for (let i = 1; i < N; i++) along2.push(along2[i - 1] + len(sub(line[i % n], line[i - 1])));
    for (let i = 0; i < N; i++) { const [X, Y] = frames[i % n], c = line[i % n], s = size ? size(along2[i] / along2[N - 1]) : 1, [sx, sy] = Array.isArray(s) ? s : [s, s]; for (let j = 0; j <= m; j++) { const q = section[j % m], a = along2[i] + ou, b = per[j] + ov; this.vertex(f, add(add(c, X, q[0] * sx), Y, q[1] * sy), unit(add([X[0] * q[2], X[1] * q[2], X[2] * q[2]], Y, q[3])), along === 'u' ? a : b, along === 'u' ? b : a, q[6]); } }
    for (let i = 0; i + 1 < N; i++) for (let j = 0; j < m; j++) { const p = section[j], q = section[(j + 1) % m]; if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) < 1e-9) continue; const a = first + j + i * W, b = a + 1, c = a + W, d = c + 1; this.face(f, a, b, d); this.face(f, a, d, c); }
    if (ends && !closed) for (const [i, s] of [[0, -1], [n - 1, 1]]) {
      const [X, Y, Z] = frames[i], g = size ? size(i ? 1 : 0) : 1, [sx, sy] = Array.isArray(g) ? g : [g, g], flat = section.filter((p, j) => { const q = section[(j + 1) % m]; return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) > 1e-9; }), { T } = fill(flat);
      const ids = flat.map((q) => this.vertex(f, add(add(line[i], X, q[0] * sx), Y, q[1] * sy), [Z[0] * s, Z[1] * s, Z[2] * s], q[0] + ou, q[1] + ov));
      for (let t = 0; t < T.length; t += 3) if (s > 0) this.face(f, ids[T[t]], ids[T[t + 1]], ids[T[t + 2]]); else this.face(f, ids[T[t]], ids[T[t + 2]], ids[T[t + 1]]);
    }
    this.parts++;
  }
  // A tube or a rod, `d` thick, through points [x, y, z, r] (r: the radius of the bend there; `bend` for all of them). Another section than a round one: section: [w, h, r].
  // round: its ends are half balls. up: which way the h of its section points
  tube(f, points, d, { bend = 0, section = null, closed = false, up = null, ends = true, round = false, size = null } = {}) {
    const [w, h, q] = section || [d, d, d / 2]; let long = 0; for (let i = 1; i < points.length; i++) long += len(sub(points[i], points[i - 1]));
    if (this.tiny(w, h, long)) return;
    let line = this.fillet(points, bend, closed); if (this.reach) line = this.along(line);
    let o; if (section) o = rect(this, w, h, q); else { const m = Math.max(this.lod > 1 ? 3 : this.lod || d < 9 * this.tol ? 4 : 6, this.steps(d / 2, TAU)); o = []; for (let i = 0; i < m; i++) { const a = i / m * TAU, c = Math.cos(a), s = Math.sin(a); o.push([c * d / 2, s * d / 2, c, s, c, s, 0]); } }
    if (round && !this.lod && !section) {   // (its two ends drawn in)
      const n = 3, e = [], z = [], sizes = []; const A = unit(sub(line[0], line[1])), Z = unit(sub(line.at(-1), line.at(-2)));
      for (let i = 0; i < n; i++) { const a = PI / 2 * i / n; e.push(add(line[0], A, d / 2 * (Math.cos(a) - 1) )); sizes.push(Math.max(.02, Math.sin(a))); }
      for (let i = n - 1; i >= 0; i--) { const a = PI / 2 * i / n; z.push(add(line.at(-1), Z, d / 2 * (Math.cos(a) - 1))); }
      line = [...e, add(line[0], A, -d / 2), ...line.slice(1, -1), add(line.at(-1), Z, -d / 2), ...z]; const N = line.length, all = [...sizes, ...Array(N - 2 * n).fill(1), ...sizes.reverse()];
      const l = [0]; for (let i = 1; i < N; i++) l.push(l[i - 1] + len(sub(line[i], line[i - 1])));
      size = (t) => { let i = 0; while (i < N - 1 && l[i] / l[N - 1] < t - 1e-7) i++; return all[i]; };
    }
    this.sweep(f, line, o, { up, closed, ends, size });
  }
  along(line) { const out = [line[0]]; for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], n = this.cut(len(sub(a, b))); for (let j = 1; j <= n; j++) out.push([lerp(a[0], b[0], j / n), lerp(a[1], b[1], j / n), lerp(a[2], b[2], j / n)]); } return out; }
  // a cable from a to b that hangs through by `sag`, or any smooth line through points
  cable(f, points, d, { sag = 0 } = {}) {
    if (sag) { const [a, b] = points, n = 5; points = Array.from({ length: n }, (_, i) => { const t = i / (n - 1), p = [0, 1, 2].map((j) => lerp(a[j], b[j], t)); p[1] -= 4 * sag * t * (1 - t); return p; }); }
    if (!this.tiny(d, d, .2)) this.tube(f, curve(this, points), d);
  }
  // a coiled lead or a spring along such a line: `wide` across, a turn every `pitch`
  coil(f, points, d, wide, pitch) {
    const line = curve({ tol: .002 }, points), l = [0]; for (let i = 1; i < line.length; i++) l.push(l[i - 1] + len(sub(line[i], line[i - 1])));
    const long = l.at(-1), turns = long / pitch; if (this.lod > 1) { this.tube(f, line, wide * .8); return; }
    const per = this.lod ? 5 : 7, N = Math.ceil(turns * per), at = (s) => { let i = 1; while (i < l.length - 1 && l[i] < s) i++; const t = (s - l[i - 1]) / (l[i] - l[i - 1] || 1); return [add(line[i - 1], sub(line[i], line[i - 1]), t), unit(sub(line[i], line[i - 1]))]; };
    const pts = []; let y = null;
    for (let i = 0; i <= N; i++) { const [p, t] = at(long * i / N); y ||= unit(cross(t, Math.abs(t[1]) < .9 ? [0, 1, 0] : [1, 0, 0])); y = unit(add(y, t, -dot(y, t))); const x = cross(y, t), a = i / per * TAU; pts.push(add(add(p, x, Math.cos(a) * (wide - d) / 2), y, Math.sin(a) * (wide - d) / 2)); }
    const m = this.lod ? 3 : 4, o = Array.from({ length: m }, (_, i) => { const a = i / m * TAU, c = Math.cos(a), s = Math.sin(a); return [c * d / 2, s * d / 2, c, s, c, s, 0]; });
    this.sweep(f, pts, o);
  }

  // ---------------------------------------------------------------- moulded
  // Sections one over the other, from the bottom up, and the skin over them: { y, w, d, corner, x, z } each (x, z: where its middle is). For whatever is moulded or
  // pressed: a casing, a tub, a bin, the back of a screen. smooth: they are points of a curve and not edges. r: how round the two ends are. open: 'top', 'bottom' or 'both'.
  // wall: it is hollow and open at the top, this thick, with a rounded rim
  loft(f, sections, { smooth = false, r = 0, open = '', wall = 0 } = {}) {
    const keys = ['y', 'w', 'd', 'corner', 'x', 'z'], raw = sections.map((s) => keys.map((k) => s[k] ?? 0)), big = Math.max(...raw.map((s) => Math.max(s[1], s[2]))), tall = Math.abs(raw.at(-1)[0] - raw[0][0]);
    if (this.tiny(big, big, tall)) return;
    let rows = (smooth ? curve(this, raw) : raw).map((s) => ({ s, edge: 0 }));
    const inset = (s, i, y) => [y, s[1] - 2 * i, s[2] - 2 * i, Math.max(.0002, s[3] - i), s[4], s[5]];
    if (r > this.tol) {
      const n = this.steps(r, PI / 2), A = rows[0].s, Z = rows.at(-1).s, up = Math.sign(Z[0] - A[0]) || 1, a = [], z = [], t0 = Math.min(1, r / Math.max(1e-6, Math.abs((rows[1]?.s[0] ?? Z[0]) - A[0]))), t1 = Math.min(1, r / Math.max(1e-6, Math.abs(Z[0] - (rows.at(-2)?.s[0] ?? A[0]))));
      const mid = (p, q, t) => p.map((v, i) => lerp(v, q[i], t)), B0 = mid(A, rows[1]?.s ?? Z, t0), Z0 = mid(Z, rows.at(-2)?.s ?? A, t1);
      for (let i = 0; i < n; i++) { const t = PI / 2 * i / n; a.push({ s: inset(A, r * (1 - Math.sin(t)), A[0] + up * r * (1 - Math.cos(t))), edge: Math.sin(2 * t) }); z.unshift({ s: inset(Z, r * (1 - Math.sin(t)), Z[0] - up * r * (1 - Math.cos(t))), edge: Math.sin(2 * t) }); }
      const lo = open === 'bottom' || open === 'both', hi = open === 'top' || open === 'both' || wall;
      rows = [...(lo ? [rows[0]] : [...a, { s: B0, edge: 0 }]), ...rows.slice(1, -1), ...(hi ? [rows.at(-1)] : [{ s: Z0, edge: 0 }, ...z])];
    }
    if (wall) {   // over the rim and down the inside
      const n = this.steps(wall / 2, PI), Z = rows.at(-1).s, rim = [], from = rows.map((q) => q.s);
      for (let i = 1; i < n; i++) { const t = PI * i / n; rim.push({ s: inset(Z, wall / 2 * (1 - Math.cos(t)), Z[0] + wall / 2 * Math.sin(t)), edge: .8 }); }
      if (this.lod < 3) { const floor = from[0][0] + wall; for (let i = from.length - 1; i >= 0; i--) if (from[i][0] >= floor || i === 0) rim.push({ s: inset(from[i], wall, Math.max(floor, from[i][0])), edge: 0 }); }
      else rim.push({ s: inset(Z, wall, Z[0] - tall * .35), edge: 0 });
      rows.push(...rim);
    }
    // every ring has the same corners, as many as the roundest one asks for
    const c = Math.max(...rows.map((q) => q.s[3])), n = c < this.tol ? 1 : Math.max(1, this.steps(c, PI / 2)), sharp = c < this.tol, sx = this.cut(big), ring = (s) => {
      const [y, w, d, q, x, z] = s, R = Math.min(q, w / 2, d / 2), out = [], C = [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]];
      for (const [a, b, k] of C) {
        for (let i = 0; i <= n; i++) { const t = (k + i / n) * PI / 2; out.push([x + a * (w / 2 - R) + Math.cos(t) * R, y, z + b * (d / 2 - R) + Math.sin(t) * R]); }
        const e = C[(k + 1) % 4], A = out.at(-1), t1 = (k + 1) * PI / 2, Z = [x + e[0] * (w / 2 - R) + Math.cos(t1) * R, y, z + e[1] * (d / 2 - R) + Math.sin(t1) * R]; for (let i = 1; i < sx; i++) out.push([lerp(A[0], Z[0], i / sx), y, lerp(A[2], Z[2], i / sx)]);
      }
      return out;
    };
    const rings = rows.map((q) => ring(q.s)), N = rings[0].length, up = raw.at(-1)[0] >= raw[0][0];
    // cut where the skin has an edge along it
    const runs = [[0]]; for (let j = 1; j < rows.length; j++) { runs.at(-1).push(j); if (j + 1 < rows.length && !smooth) { const u = sub(rings[j][0], rings[j - 1][0]), v = sub(rings[j + 1][0], rings[j][0]), g = sub(rings[j][N >> 1], rings[j - 1][N >> 1]), h = sub(rings[j + 1][N >> 1], rings[j][N >> 1]); const bent = (p, q) => len(p) > 1e-7 && len(q) > 1e-7 && dot(unit(p), unit(q)) < .82; if ((bent(u, v) || bent(g, h)) && rows[j].edge === 0 && rows[j + 1].edge === 0 && rows[j - 1].edge === 0) runs.push([j]); } }
    const sheet = (pick, wrap) => { for (const run of runs) if (run.length > 1) this.grid(f, wrap ? N : pick.length - 1, run.length - 1, (i, j) => { const o = rings[run[j]]; return o[wrap ? (up ? (N - i) % N : i % N) : pick[up ? pick.length - 1 - i : i]]; }, { wrap, edge: (i, j) => rows[run[j]].edge }); };
    if (!sharp) sheet(null, true); else for (let k = 0; k < 4; k++) { const per = n + sx, a = k * per + n; sheet(Array.from({ length: sx + 1 }, (_, i) => (a + i) % N), false); }
    const cap = (o, s) => {   // (flat, or the end of what is round)
      const flat = []; for (const p of o) if (!flat.length || len(sub(p, flat.at(-1))) > 1e-7) flat.push(p); if (len(sub(flat[0], flat.at(-1))) < 1e-7) flat.pop(); if (flat.length < 3) return;
      const [ou, ov] = this.offset(), { T } = fill(flat.map((p) => [p[0], p[2]])), wide = Math.max(...raw.map((q) => q[1])) >= Math.max(...raw.map((q) => q[2])), ids = flat.map((p) => this.vertex(f, p, [0, s, 0], (wide ? p[0] : p[2]) + ou, (wide ? p[2] : p[0]) + ov));
      for (let t = 0; t < T.length; t += 3) if (s < 0) this.face(f, ids[T[t]], ids[T[t + 1]], ids[T[t + 2]]); else this.face(f, ids[T[t]], ids[T[t + 2]], ids[T[t + 1]]);
    };
    if (open !== 'bottom' && open !== 'both') cap(rings[0], up ? -1 : 1);
    if (wall ? this.lod < 3 || true : open !== 'top' && open !== 'both') cap(rings.at(-1), up ? 1 : -1);
  }

  // Something stuffed: a seat, a mattress, a pillow, [w, h, d] with its middle at `at`. corner: seen from over it; edge: how square its side is (2 a pillow, 6 a slab of foam);
  // crown: how far its top stands up in the middle (m), and `under` its underside; dents: [x, z, how wide, how deep] where people sit; piping: a finish for the welt round its top
  // edge and its bottom one; seams: lines across it at these x, pulled in; creased: how much the cover wrinkles (m)
  cushion(f, at, [w, h, d], { corner = .04, edge = 5, crown = .012, under = 0, dents = [], piping = null, pipe = .008, seams = [], creased = .0012, turn = [0] } = {}) {
    const S = this.r() * 50; if (this.tiny(w, h, d)) return;
    const wob = (x, z) => Math.sin(x * 31 + S + 2.1 * Math.sin(z * 23 + S)) * Math.sin(z * 37 + S * 1.7 + 1.6 * Math.sin(x * 19));
    const top = (s, x, z) => { let y = crown * (1 - s ** 2.2); for (const [a, b, q, deep] of dents) { const e = ((x - a) ** 2 + (z - b) ** 2) / (q * q); y -= deep * Math.exp(-e * 1.4); } for (const a of seams) y -= .011 * Math.exp(-(((x - a) / .009) ** 2)); return y + creased * wob(x, z) * (.35 + s); };
    this.at(at, turn, () => {
      const o = this.divide2(rect(this, w, d, Math.min(corner, w / 2, d / 2)), this.lod ? .12 * this.lod : .07), N = o.length, bevel = h / 2, rows = [];
      const ins = Math.min(bevel, w / 2, d / 2) * Math.min(1, 1.9 / edge), n = Math.max(1, Math.min(3, this.steps(ins, PI / 2))), rings = [5, 3, 1, 1][this.lod], below = under && !this.lod ? 3 : 1;
      for (let i = 0; i < rings; i++) rows.push([lerp(0, 1, i / rings), 0, 1]);   // [how far out over the top, how far round the edge, side]
      for (let i = 0; i <= n; i++) rows.push([1, i / n, 1]);
      if (h - 2 * ins > this.least) rows.push([1, 1, 0]);
      for (let i = n; i >= 0; i--) rows.push([1, i / n, -1]);
      for (let i = below - 1; i >= 0; i--) rows.push([i / below, 0, -1]);
      const P = (i, j) => {
        const [s, e, side] = rows[j], p = o[i % N], a = e * PI / 2, back = ins * (1 - Math.sin(a)), k = Math.max(0, 1 - ins / Math.min(w, d) * 2), rim = [p[0] - p[4] * back, p[1] - p[5] * back], x = rim[0] * s, z = -rim[1] * s, l = e ? 1 : s, bulge = side ? 0 : .006;
        const y = side === 0 ? 0 : side * (h / 2 - ins * (1 - Math.cos(a))) + (side > 0 ? top(l, x, z) * (1 - e * .8) : -under * (1 - l * l));
        return [x + p[4] * bulge * k, y, z - p[5] * bulge * k];
      };
      this.grid(f, N, rows.length - 1, (i, j) => P(i, rows.length - 1 - j), { wrap: true, edge: (i, j) => (rows[rows.length - 1 - j][1] > 0 ? .5 : 0) });
      if (piping) for (const side of [[1, -1], [1], [], []][this.lod]) {
        const e = .55, a = e * PI / 2, back = ins * (1 - Math.sin(a)), line = o.map((p) => { const x = p[0] - p[4] * back, z = -(p[1] - p[5] * back); return [x + p[4] * pipe * .2, side * (h / 2 - ins * (1 - Math.cos(a)) + pipe * .12) + (side > 0 ? top(1, x, z) * .56 : 0), z - p[5] * pipe * .2]; });
        this.tube(piping, line.filter((p, i) => len(sub(p, line[(i + 1) % N])) > 1e-6), pipe, { closed: true });
      }
    });
  }
  divide2(o, step) { const was = this.reach; this.reach = this.reach ? Math.min(this.reach, step) : step; const out = this.divide(o); this.reach = was; return out; }

  // ---------------------------------------------------------------- cloth
  // A piece of cloth [w, d] let fall from over `at` onto what is there: solids [{ box: [x, y, z, w, h, d] } | { rod: [x0, y0, z0, x1, y1, z1, r] }], and the floor.
  // pins: corners or places [u, v, x, y, z] (0..1 along it) that are held; crumpled: how much it is bunched up before it falls (0..1); turn: yaw. The same at every level of detail
  cloth(f, at, [w, d], { solids = [], pins = [], crumpled = 0, turn = 0, stiff = .5, thick = .004, floor = 0, time = 90 } = {}) {
    const ph = this.r() * 9, key = 'cloth' + ph, G = (this.memo ||= {}); let S = G[key];
    const n = Math.max(8, Math.min(30, Math.round(w / .035))), m = Math.max(8, Math.min(30, Math.round(d / .035))), W = n + 1;
    if (!S) {
      const N = W * (m + 1), X = new Float64Array(N * 3), V = new Float64Array(N * 3), c = Math.cos(turn), s = Math.sin(turn), sq = 1 - .55 * crumpled, L = [];
      for (let j = 0, q = 0; j <= m; j++) for (let i = 0; i <= n; i++, q += 3) { const u = (i / n - .5) * w * sq, v = (j / m - .5) * d * sq, y = crumpled * .12 * (Math.sin(u * 40 + ph) * Math.cos(v * 34 - ph) + Math.sin((u + v) * 23)); V[q] = X[q] = at[0] + c * u + s * v; V[q + 1] = X[q + 1] = at[1] + y + .001 * Math.sin(i * 1.7 + j * 2.3); V[q + 2] = X[q + 2] = at[2] + c * v - s * u; }
      // threads that do not stretch, along, across and (softer) aslant; and every second one kept apart a little, which is all the stiffness cloth has
      const a = w / n, b = d / m, link = (p, q, l, k) => L.push(p * 3, q * 3, l, k);
      for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const q = i + j * W; if (i < n) link(q, q + 1, a, 1); if (j < m) link(q, q + W, b, 1); if (i < n && j < m) { link(q, q + W + 1, Math.hypot(a, b), .5); link(q + 1, q + W, Math.hypot(a, b), .5); } if (i < n - 1) link(q, q + 2, 2 * a, stiff * .5); if (j < m - 1) link(q, q + 2 * W, 2 * b, stiff * .5); }
      const hold = pins.map(([u, v, ...p]) => [3 * (Math.round(u * n) + Math.round(v * m) * W), p]), P = [0, 0, 0], Q = [0, 0, 0];
      for (let t = 0; t < time; t++) {
        for (let q = 0; q < N * 3; q++) { const v = (X[q] - V[q]) * .965; V[q] = X[q]; X[q] += v - (q % 3 === 1 ? .0011 : 0); }
        for (let it = 0; it < 5; it++) {
          for (let e = 0; e < L.length; e += 4) { const p = L[e], q = L[e + 1], l = L[e + 2], k = L[e + 3], x = X[q] - X[p], y = X[q + 1] - X[p + 1], z = X[q + 2] - X[p + 2], r = Math.sqrt(x * x + y * y + z * z) || 1e-6; if (k < 1 && r > l) continue; const g = (r - l) / r * .5 * k; X[p] += x * g; X[p + 1] += y * g; X[p + 2] += z * g; X[q] -= x * g; X[q + 1] -= y * g; X[q + 2] -= z * g; }
          for (const [q, p] of hold) for (let o = 0; o < 3; o++) X[q + o] = p[o];
          if (it & 1) continue;
          for (let q = 0; q < N * 3; q += 3) { for (let o = 0; o < 3; o++) { P[o] = X[q + o]; Q[o] = V[q + o]; } if (this.outside(P, Q, solids, thick, floor)) for (let o = 0; o < 3; o++) { X[q + o] = P[o]; V[q + o] = Q[o]; } }
        }
      }
      S = G[key] = Array.from({ length: N }, (_, q) => [X[q * 3], X[q * 3 + 1], X[q * 3 + 2]]);
    }
    const step = [1, 2, 3, 4][this.lod], N = Math.max(2, Math.round(n / step)), Q = Math.max(2, Math.round(m / step)), P = (i, j) => S[Math.round(i / N * n) + Math.round(j / Q * m) * W];
    this.grid(f, N, Q, (i, j) => P(i, Q - j)); const back = (i, j) => add(P(N - i, Q - j), [0, -1, 0], thick * .4); this.grid(f, N, Q, back);
  }
  // p (which was at v) out of whatever it is in. True if it was in something
  outside(p, v, solids, t, floor) {
    let hit = false; const rub = (k) => { hit = true; for (let i = 0; i < 3; i++) v[i] += (p[i] - v[i]) * k; };
    if (p[1] < floor + t / 2) { p[1] = floor + t / 2; rub(.5); }
    for (const { box, rod } of solids) {
      if (box) {
        const x = p[0] - box[0], y = p[1] - box[1], z = p[2] - box[2], a = box[3] / 2 + t / 2 - Math.abs(x), b = box[4] / 2 + t / 2 - Math.abs(y), c = box[5] / 2 + t / 2 - Math.abs(z); if (a <= 0 || b <= 0 || c <= 0) continue;
        if (y > 0 && b < Math.min(a, c) + .02) p[1] += b; else if (a < c) p[0] += Math.sign(x) * a; else p[2] += Math.sign(z) * c; rub(.45);
      } else {
        const [ax, ay, az, bx, by, bz, R0] = rod, R = R0 + t / 2, dx = bx - ax, dy = by - ay, dz = bz - az, s = clamp(((p[0] - ax) * dx + (p[1] - ay) * dy + (p[2] - az) * dz) / (dx * dx + dy * dy + dz * dz), 0, 1), x = p[0] - ax - dx * s, y = p[1] - ay - dy * s, z = p[2] - az - dz * s, l = Math.sqrt(x * x + y * y + z * z); if (l >= R) continue;
        const g = l > 1e-6 ? (R - l) / l : 0; p[0] += x * g; p[1] += y * g; p[2] += z * g; rub(.4);
      }
    }
    return hit;
  }

  // A curtain, or a cloth on a rail: `w` wide along x, hanging `h` down from `at` in folds. folds: how many (else one to every 11 cm), deep: how far they stand out; drawn: 0 pulled together at the
  // left .. 1 hanging as wide as it is
  curtain(f, at, w, h, { folds = Math.max(3, Math.round(w / .11)), deep = .045, drawn = 1, turn = [0] } = {}) {
    const p = this.r() * 9, per = [8, 5, 2, 2][this.lod], nu = folds * per, nv = [7, 4, 2, 1][this.lod], W = w * (.22 + .78 * drawn), D = deep * (1.6 - .6 * drawn);
    // (no two folds alike: each is a little wider, deeper and further round than the last, and they open towards the hem)
    const P = (i, j, back = 0) => { const u = i / nu, v = 1 - j / nv, a = u * folds + .16 * Math.sin(u * 17 + p) + .1 * v * Math.sin(u * 29 - p), z = D * (.62 + .38 * v) * (.75 + .25 * Math.sin(u * 11 + p)) * Math.sin(a * TAU) * .5; return [(u - .5) * W + .012 * v * Math.sin(u * 23 + p) - (w - W) / 2, -h * v - (v === 1 ? .008 * Math.sin(u * 9 + p) : 0), z - back]; };
    this.at(at, turn, () => { this.grid(f, nu, nv, (i, j) => P(i, j)); this.grid(f, nu, nv, (i, j) => P(nu - i, j, .0015)); });
  }

  // ---------------------------------------------------------------- pieces that come up again and again
  // (each stands on its own origin and faces +z unless it says otherwise)
  // a screw head, [x, y, z] and the way it faces. head: 'pan' or 'hex'
  screw(f, at, d = .008, turn = [0], head = 'pan') {
    if (this.lod > 1 || this.tiny(d, d, d)) return;
    this.at(at, turn, () => { if (head === 'hex') this.extrude(f, poly(this, Array.from({ length: 6 }, (_, i) => [d / 2 * Math.cos(i * PI / 3), d / 2 * Math.sin(i * PI / 3)])), d * .8, { r: d * .06 }); else this.lathe(f, [[d / 2, 0], [d * .44, d * .16, d * .1], [d * .2, d * .3], [0, d * .3]], { turn: [0, PI / 2] }); });
    if (head === 'pan') this.at(at, turn, () => this.at([0, 0, d * .27], [0, 0, 1.1], () => { this.box(this.of('dark', 0x101010), [0, 0, 0], [d * .5, d * .1, d * .08]); this.box(this.of('dark', 0x101010), [0, 0, 0], [d * .1, d * .5, d * .08]); }));
  }
  // slots in a face [w, h]: n of them, one over the other (each a dark, sunken line with a lip under it)
  vent(f, at, [w, h], n, { turn = [0], upright = false } = {}) {
    const dark = this.of('dark', 0x0b0b0c), p = h / n;
    if (this.lod > 1) return;
    this.at(at, turn, () => this.at([0, 0, 0], [0, 0, upright ? PI / 2 : 0], () => { for (let i = 0; i < n; i++) { const y = (i - (n - 1) / 2) * p; this.box(dark, [0, y, .0002], [w, p * .5, .0012], { r: 0 }); if (!this.lod) this.box(f, [0, y - p * .34, .0008], [w, p * .16, .0026], { r: .0008 }); } }));
  }
  // Wires across a frame: `quad` is four corners [x, y, z] going round, nu wires from its first side to the opposite one, nv the other way, d thick. Further off a sheet that lets through
  // as much as they did. rim: thickness of the wire all round
  mesh(f, quad, nu, nv, d, { rim = 0, bulge = null } = {}) {
    const P = (u, v) => { const a = [0, 1, 2].map((i) => lerp(lerp(quad[0][i], quad[1][i], u), lerp(quad[3][i], quad[2][i], u), v)); return bulge ? add(a, bulge(u, v)) : a; };
    const w = len(sub(quad[1], quad[0])), h = len(sub(quad[3], quad[0]));
    if (rim) this.tube(f, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], rim, { closed: true, bend: rim });
    if (this.lod < 2 && !this.tiny(d, d, .3)) {
      const bow = bulge ? 6 : 1, line = (g) => Array.from({ length: bow + 1 }, (_, i) => g(i / bow)), n = unit(cross(sub(quad[1], quad[0]), sub(quad[3], quad[0])));
      for (let i = 0; i < nu; i++) { const u = (i + (rim ? 1 : 0)) / (nu - 1 + (rim ? 2 : 0) || 1); this.tube(f, line((t) => add(P(u, t), n, d * .45)), d, { ends: !this.lod }); }
      for (let i = 0; i < nv; i++) { const v = (i + (rim ? 1 : 0)) / (nv - 1 + (rim ? 2 : 0) || 1); this.tube(f, line((t) => add(P(t, v), n, -d * .45)), d, { ends: !this.lod }); }
    } else {
      const part = 1 - (1 - Math.min(.9, nu * d / w)) * (1 - Math.min(.9, nv * d / h)), g = this.veil(f, part);
      this.grid(g, 1, 1, (i, j) => P(i, j)); this.grid(g, 1, 1, (i, j) => P(1 - i, j));
    }
  }
  // A wheel in the plane of y and z, its middle at `at`: a tyre with a tread, a hub, a bolt. d across, w wide
  wheel({ tyre, hub, bolt = null }, at, d, w, { rim = .62, turn = [0], hidden = 0 } = {}) {   // (hidden: 1 or -1: its side towards +x or -x is against something)
    if (this.tiny(d, d, w)) return;
    this.at(at, turn, () => this.at([0, 0, 0], [0, 0, PI / 2], () => {
      const r = w * .28; if (d < 9 * this.tol) { this.drum(tyre, [0, -w / 2, 0], d, w, { r: 0 }); return; }
      this.lathe(tyre, d < .08 ? [[d * rim / 2, -w * .45], [d / 2 - r * .5, -w / 2], [d / 2, -w * .28], [d / 2, w * .28], [d / 2 - r * .5, w / 2], [d * rim / 2, w * .45]] : [[d * rim / 2, -w * .42], [d / 2 - r * .6, -w / 2, r * .5], [d / 2, -w * .2, r], [d / 2, w * .2, r], [d / 2 - r * .6, w / 2, r * .5], [d * rim / 2, w * .42]]);
      if (hidden !== -1) this.lathe(hub, [[0, -w * .5], [d * .1, -w * .5, .001], [d * .13, -w * .3, .002], [d * rim / 2, -w * .34], [d * rim / 2, -w * .42]]); if (hidden !== 1) this.lathe(hub, [[d * rim / 2, w * .42], [d * rim / 2, w * .34], [d * .13, w * .3, .002], [d * .1, w * .5, .001], [0, w * .5]]);
      if (bolt && !this.lod) for (const s of [-1, 1]) this.at([0, s * w * .5, 0], [0, s > 0 ? 0 : PI], () => this.drum(bolt, [0, 0, 0], d * .12, w * .1));
    }));
  }
  // A swivel castor under a point [x, y, z] (y: where its stem goes in), `d` its wheels. twin: the two wheels under a hood an office chair has; else one in a pressed fork. yaw: which way it trails
  castor({ tyre, hub, fork, stem }, at, d, { twin = true, yaw = 0 } = {}) {
    const high = at[1];
    this.at([at[0], 0, at[2]], [yaw], () => {
      const off = d * .36, y = d / 2;
      if (d < 24 * this.tol) {   // (from further off: the wheels as one, and what holds them)
        this.at([-d * .3, y, -off], [0, 0, -PI / 2], () => this.drum(tyre, [0, 0, 0], d, d * (twin ? .6 : .3), { r: 0 })); if (this.lod < 3) this.box(fork, [0, (y + high) / 2, -off * .4], [d * .34, Math.max(.004, high - y), d * .5], { r: 0 }); return;
      }
      if (twin) {
        for (const s of [-1, 1]) this.wheel({ tyre, hub }, [s * d * .3, y, -off], d, d * .3, { rim: .74, hidden: s });
        this.at([0, y, -off], [PI / 2], () => this.extrude(fork, poly(this, [[-d * .5, -d * .06, d * .04], [-d * .54, 0], ...Array.from({ length: 5 }, (_, i) => [-d * .55 * Math.cos(i / 4 * PI), d * .55 * Math.sin(i / 4 * PI), d * .2]), [d * .54, 0], [d * .5, -d * .06, d * .04]]), d * .26, { r: d * .02 }));
        this.drum(fork, [0, y, 0], d * .34, Math.max(.001, high - y - d * .05), { r: d * .05 });
      } else {
        this.wheel({ tyre, hub, bolt: stem }, [0, y, -off], d, d * .26);
        for (const s of [-1, 1]) this.at([s * d * .19, 0, 0], [PI / 2], () => this.extrude(fork, poly(this, [[-off - d * .1, y - d * .1, d * .09], [off * .0 + d * .16, d * 1.08], [-d * .22, d * 1.08], [-off + d * .1, y - d * .1, d * .09]].map(([a, b, c]) => [-a, b, c])), .003, { r: .0008 }));
        this.box(fork, [0, d * 1.09, 0], [d * .42, .004, d * .44], { r: .001, corner: .004 }); this.lathe(stem, [[0, 0], [d * .2, 0, .002], [d * .2, d * .1, .003], [d * .13, d * .14], [d * .13, Math.max(d * .15, high - d * 1.1 - .0009)], [0, Math.max(d * .15, high - d * 1.1 - .0009)]], { at: [0, d * 1.1, 0] });
      }
      this.tube(stem, [[0, y, 0], [0, high, 0]], d * .2);
    });
  }
  // A bow handle across x: `w` between its feet, standing out by `out`, of a rod d thick (section: another section for it)
  handle(f, at, w, out, d, { turn = [0], section = null, bend = out * .6 } = {}) { this.at(at, turn, () => this.tube(f, [[-w / 2, 0, 0], [-w / 2, 0, out, bend], [w / 2, 0, out, bend], [w / 2, 0, 0]], d, { section, up: section ? [0, 1, 0] : null })); }
  // a sheet of paper crumpled into a ball, d across, its middle at `at`
  wad(f, at, d) {
    const p = this.r() * 40; if (this.tiny(d, d, d)) return;   // (every level of detail must ask `r` for as much as the others)
    const n = [16, 9, 5, 4][this.lod], bump = (a, b, c) => { let v = 9; for (let i = 0; i < 9; i++) { const s = p + i * 2.4, y = 1 - (i + .5) / 4.5, q = Math.sqrt(1 - y * y), d = a * q * Math.sin(s) + b * y + c * q * Math.cos(s); if (d > .2) v = Math.min(v, (.78 + .1 * Math.sin(s * 5)) / d); } return Math.min(1.1, v) * (1 + .07 * Math.sin(a * 9 + p) * Math.sin(b * 8 - p) + .05 * Math.sin(c * 13 + p)); };   // (flats, and creases between them)
    this.at(at, [p, p * 2], () => this.grid(f, n, n >> 1, (i, j) => { const a = i / n * TAU, b = (j / (n >> 1) - .5) * PI, c = Math.cos(b), q = [Math.sin(a) * c, Math.sin(b), Math.cos(a) * c], s = d / 2 * bump(...q); return q.map((v) => v * s); }, { wrap: true }));
  }
  // the cylinder of a lock in a face
  lock(f, at, d = .016, turn = [0]) { this.at(at, turn, () => { this.lathe(f, [[d * .62, 0], [d * .62, .002, .0008], [d * .5, .0025], [d * .46, .0015], [0, .0015]], { turn: [0, PI / 2] }); this.near(0, () => this.box(this.of('dark', 0x080808), [0, 0, .0016], [d * .1, d * .5, .0008], { r: 0 })); }); }
  // Something printed on a flat face, never to be read: which: one of the PRINTS in finishes.js. [w, h]
  print(at, [w, h], which, { turn = [0], paper = 0xe8e4d8, thick = .0004 } = {}) {
    if (this.lod > 2 || this.tiny(w, h, .001)) return;
    const f = this.of('print', paper), k = which % 16, u0 = (k % 4) / 4, v0 = Math.floor(k / 4) / 4;
    this.at(at, turn, () => { const id = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => this.vertex(f, [a * w / 2, b * h / 2, thick], [0, 0, 1], u0 + (.01 + .48 * (a + 1)) / 4, v0 + (.01 + .48 * (1 - b)) / 4)); this.face(f, id[0], id[1], id[2]); this.face(f, id[0], id[2], id[3]); });
  }
}

// What is misspelt or left out is said at once, and not found out by looking: every shape checks its finish and the names of its options
const OPTIONS = {
  of: 'tint wear gloss grime', grid: 'wrap edge along tint', extrude: 'r holes grain open side', box: 'r corner up turn grain open side', sheet: 'r edge grain', lathe: 'at turn arc from along', drum: 'r turn top', sweep: 'up closed ends size along', tube: 'bend section closed up ends round size',
  cable: 'sag', loft: 'smooth r open wall', cushion: 'corner edge crown under dents piping pipe seams creased turn', cloth: 'solids pins crumpled turn stiff thick floor time', curtain: 'folds deep drawn turn', vent: 'turn upright', mesh: 'rim bulge', wheel: 'rim turn hidden', castor: 'twin yaw', handle: 'turn section bend', print: 'turn paper thick',
};
for (const [name, list] of Object.entries(OPTIONS)) {
  const f = Kit.prototype[name], known = new Set(list.split(' ')), made = !['of', 'wheel', 'castor', 'print'].includes(name);
  Kit.prototype[name] = function (...a) {
    if (made && !(a[0]?.id >= 0)) throw new Error(`k.${name}: what is it made of? The first thing it takes is a finish: k.of(...)`);
    const o = a.length > 1 ? a.at(-1) : null;
    if (o && Object.getPrototypeOf(o) === Object.prototype && !('id' in o) && !('tyre' in o)) for (const k in o) if (!known.has(k)) throw new Error(`k.${name} knows nothing of "${k}", only of ${list.split(' ').join(', ')}`);
    return f.apply(this, a);
  };
}
