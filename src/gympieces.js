// What is built into the halls of the climbing gym (rock.js), each a convex solid with flat faces:
//
//   climbing walls   along every wall of a hall: facets five to eight metres across, between uprights (`upright`) and at heights (`rises`)
//                    that go on through all the halls the wall runs through, so that it reads as one wall that one person drew. A wall
//                    has a way of its own (`WAYS`): it leans out, it juts in prows, it is pleated like a screen, it has a roof at the height
//                    of a man and a headwall over it, or it lies back as a slab. Where it stops short of an opening it ends in a clean side
//   corner walls     across a corner of a hall, folded once
//   boulders, towers in the middle of the floor, and up to the ceiling
//   terraces         a deck under one half of every well and another over the other half: nobody falls far (rock.js)
//   walls alone      up through every well to the edge of the next floor, from terrace to terrace, up to the platforms (`stem`)
//   platforms        in front of the doorways into the rooms, ramps up onto what is a cube higher
//   mats             a hand and a half thick, along the feet of the walls, bevelled where one steps onto them
//   volumes          plywood pyramids bolted to the facets
//
// A piece: { P: its planes, out of it, five numbers each (rock.js `depth`), faces: [{ n, v: its corners, finish, paint, set }], box, id,
// group: pieces of one thing, that fit each other and need not be cut }. They run a little into the shell behind them, so that no two faces lie in one plane.
// Pure (no three.js, no DOM).
import { hash, frand, makeRng } from './rng.js';
import { S, N, SIDE, depth } from './rock.js';

// what panels are painted (linear, times the finish): white, warm grey, sea green, ochre, brick, slate blue, sand, charcoal, sky, and the steel of the ceilings
export const PAINTS = [[1, 1, 1], [.4, .39, .375], [.17, .42, .4], [.76, .43, .1], [.52, .13, .085], [.13, .2, .4], [.82, .7, .5], [.075, .078, .085], [.4, .62, .78], [.62, .64, .66]];
const IN = 0.003;                   // how far they go on into what they stand against (m)
const STAND = 6.6, DEEP = 3.9;    // from one upright of a wall to the next; the furthest it comes out
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mix = (a, b, t) => a + (b - a) * t;
const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const less3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// ---- how far a wall comes out, at upright n and height k, by its way of being. (along: a number of its own, 0..1)
const WAYS = {
  arch: (k, n, along) => [0.25, 0.7, 2.3, 4.9, 6.6, 7][Math.min(k, 5)] * (0.8 + 0.35 * along),
  lean: (k, n, along) => 0.25 + 1.35 * k + 1.5 * along * Math.min(k, 1) - (k > 3 ? 1.5 * (k - 3) : 0),
  prow: (k, n, along) => 0.25 + (k & 1 ? (n & 1 ? 2.2 + 1.7 * along : 0.5 * along) : n & 1 ? 0.4 * along : 1.6 * along),
  pleat: (k, n) => (n & 1 ? 2.7 : 0.3) + 0.45 * k,
  cave: (k, n, along) => [0.3, 0.55, 3.1, 1.9, 1.5, 2.4][Math.min(k, 5)] + (k > 1 ? 0.5 * (along - 0.5) : 0),
  low: (k, n, along) => 0.2 + (k ? 1 : 0.6) * along * (n & 1 ? 1 : 0.4),   // (what is one cube high)
  slab: (k, n, along) => Math.max(0.25, 3.5 - 1.15 * k + 0.8 * (along - 0.5)),
};
const NAMES = ['arch', 'arch', 'lean', 'lean', 'prow', 'prow', 'prow', 'pleat', 'cave', 'cave', 'slab'];

export function build(rock, h) {
  const out = [], { I, q, K, f, t } = h, X = I * N, Z = K * N, r = makeRng(hash(h.id, 1)), style = rock.style(I, q, K);
  const cover = (kind, v) => rock.world.cfg.finish(kind, style, v);
  let any = false, made = 0;
  for (let k = h.z0; k < h.z1 && !any; k++) for (let j = f; j < t && !any; j++) for (let i = h.x0; i < h.x1 && !any; i++) any = rock.air(X + i, j, Z + k);
  if (!any) return out;
  const put = (P, faces, group, on = null) => {
    const box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], M = P.length;
    // (its corners: wherever three of its planes meet and the others allow it)
    for (let a = 0; a < M; a++) for (let b = a + 1; b < M; b++) for (let c = b + 1; c < M; c++) {
      const u = cross(P[b], P[c]), d = dot(P[a], u);
      if (Math.abs(d) < 1e-7) continue;
      const v = cross(P[c], P[a]), w = cross(P[a], P[b]), p = [0, 1, 2].map((m) => (P[a][3] * u[m] + P[b][3] * v[m] + P[c][3] * w[m]) / d);
      if (P.every((e) => dot(e, p) - e[3] < 1e-6)) for (let m = 0; m < 3; m++) { box[m] = Math.min(box[m], p[m]); box[m + 3] = Math.max(box[m + 3], p[m]); }
    }
    if (box[0] > 1e8) return null;
    const id = hash(h.id, ++made, 2);
    const p = { P: Float64Array.from(P.flatMap((e) => [e[0], e[1], e[2], e[3], e[4] ? 1 : 0])), faces, box, id, group: group ?? id, on };
    out.push(p);
    return p;
  };

  // a convex solid by its planes alone: [nx, ny, nz, d, seam, what it is covered with]
  const solid = (P, group) => {
    const faces = [];
    P.forEach((e, k) => {
      const a = Math.abs(e[1]) < 0.8 ? [0, 1, 0] : [1, 0, 0], u = unit(cross(a, e)), v = cross(e, u);
      // (seen from the middle of the hall, or numbers this size leave nothing of a millimetre)
      const c = [(I + 0.5) * SIDE, f * S, (K + 0.5) * SIDE], g = dot(e, c) - e[3], m = c.map((x, i) => x - e[i] * g);
      let Q = [[-60, -60], [60, -60], [60, 60], [-60, 60]].map(([x, y]) => [0, 1, 2].map((i) => m[i] + u[i] * x + v[i] * y));
      P.forEach((o2, j) => { if (j !== k && Q) Q = under(Q, o2); });
      if (Q) faces.push({ n: [e[0] + 0, e[1] + 0, e[2] + 0], v: Q, ...(e[5] || cover('side', 0.9)) });
    });
    return put(P, faces, group);
  };

  // ------------------------------------------------------------------------------------------
  // The walls of the hall. Side s (0 W, 1 E, 2 N, 3 S) as somebody sees it who stands in front of it: u metres along it (x or z), v up from where
  // it stands, d out of it
  // ------------------------------------------------------------------------------------------
  const at0 = rock.floorAt(f * S + 5), mouths = [...rock.mouths(I, K, at0), ...rock.mouths(I, K, at0 + 1)];
  const side = (s, line) => {
    const sg = s & 1 ? -1 : 1, first = line - (s & 1), W = { s, line, sg, first };
    W.at = (u, y, d) => (s < 2 ? [line * S + sg * d, y, u] : [u, y, line * S + sg * d]);
    W.n = (u, y, d) => (s < 2 ? [sg * d, y, u] : [u, y, sg * d]);   // (a direction)
    W.cell = (a, j, d) => (s < 2 ? rock.air(first + sg * d, j, a) : rock.air(a, j, first + sg * d));   // (d cubes out; -1: behind it)
    // how many cubes of wall there are over cube a along it, standing on a floor at j (0: none)
    W.high = (a, j) => {
      if (!W.cell(a, j, 0) || W.cell(a, j - 1, 0)) return 0;
      if (door(W, a, j) || ramps.has(`${s},${line},${a}`)) return 0;
      let n = 0;
      while (n < 12 && W.cell(a, j + n, 0) && !W.cell(a, j + n, -1)) n++;
      return n;
    };
    W.seed = hash(rock.seed + 50, s, line, q); W.bare = ((W.seed >>> 8) & 255) < 22; W.name = NAMES[W.seed % NAMES.length];
    if (s & 1 && W.name === 'arch') W.name = 'prow';   // (they come far out, and never from both sides)
    W.way = WAYS[W.name];
    return W;
  }, ramps = new Set(), walls = [side(0, X + h.x0), side(1, X + h.x1), side(2, Z + h.z0), side(3, Z + h.z1)];
  function door(W, a, j) {
    for (const m of rock.mouths(Math.floor((W.s < 2 ? W.first : a) / N), Math.floor((W.s < 2 ? a : W.first) / N), rock.floorAt(j * S + 5))) if (m.side === W.s && Math.abs(m.at - W.line * S) < 0.1 && a * S < m.b + 0.8 && a * S + S > m.a - 0.8) return true;
    return false;
  }
  const upright = (W, n) => (n + 0.5 + 0.55 * (frand(W.seed, n, 3) - 0.5)) * STAND;
  const rises = (W) => { const v = [0]; for (let k = 0; v[k] < 42; k++) v.push(v[k] + (W.name === 'cave' && k < 2 ? (k ? 0.9 : 2.7 + 0.7 * frand(W.seed, k, 4)) : 3.6 + 3.2 * frand(W.seed, k, 4))); return v; };
  const outAt = (W, n, k) => clamp(W.way(k, n, frand(W.seed, n, k + 6)), 0.22, W.name === 'arch' ? 7.4 : DEEP);
  // how far it comes out at u, at height rises[k]
  const comes = (W, u, k) => { let n = Math.round(u / STAND - 0.5) - 1; while (upright(W, n + 1) <= u) n++; const a = upright(W, n), b = upright(W, n + 1); return mix(outAt(W, n, k), outAt(W, n + 1, k), (u - a) / (b - a)); };

  const line = (W, a0, a1) => {
    // (it may stand on the roof of a room, a cube or more over the floor of the hall)
    const foot = (a) => { let j = f; while (j < t && !W.cell(a, j, 0)) j++; return j; };
    for (let a = a0; a < a1;) {
      const j = foot(a), n = j < t ? W.high(a, j) : 0;
      let b = a + 1;
      while (b < a1 && n > 0 && foot(b) === j && W.high(b, j) === n && W.cell(b, j + n, 0) === W.cell(a, j + n, 0)) b++;
      if (n > 1) wall(W, a, b, j, n); else if (n) wall({ ...W, seed: hash(W.seed, 1), way: WAYS.low, name: 'low', bare: false }, a, b, j, n);
      a = b;
    }
  };
  // ---- up onto what is a cube higher, the raised part of a floor or the next hall's: a ramp here and there, to walk up
  const rise = (s, line, a, b) => {   // (side s of the lower floor: a line of steps along cubes a to b)
    const sg = s & 1 ? -1 : 1, at = (u, y, d) => (s < 2 ? [line * S + sg * d, y, u] : [u, y, line * S + sg * d]), dir = (u, y, d) => (s < 2 ? [sg * d, y, u] : [u, y, sg * d]), first = line - (s & 1), cell = (c, j, d) => (s < 2 ? rock.air(first + sg * d, j, c) : rock.air(c, j, first + sg * d));
    const fits = [];
    for (let c = a; c + 1 < b; c++) { let ok = true; for (let e = 0; e < 2 && ok; e++) { ok = !cell(c + e, f, -1) && cell(c + e, f + 1, -1) && cell(c + e, f + 2, -1); for (let d = 0; d < 3 && ok; d++) ok = cell(c + e, f, d) && !cell(c + e, f - 1, d); } if (ok) fits.push(c); }
    if (!fits.length || r() > 0.7) return;
    const c = r.pick(fits); for (let e = -1; e < 3; e++) ramps.add(`${s},${line},${c + e}`);
    const long = r.range(5.4, 7.2), u0 = c * S + r.range(0.2, 1), u1 = u0 + r.range(3, 4.6), y = f * S, g = unit(dir(0, long, S)), side = (e, u) => { const o = dir(e, 0, 0); return [...o, dot(o, at(u, 0, 0)), 0, cover('fascia')]; };
    solid([[...g, dot(g, at(0, y + S, 0)), 0, cover('mat')], [0, -1, 0, IN - y, 1], [...dir(0, 0, -1), dot(dir(0, 0, -1), at(0, 0, -IN)), 1], side(-1, u0), side(1, u1)]);
  };
  if (h.step) {
    const e = h.step;
    if (e.x1 < h.x1) rise(0, X + e.x1, Z + e.z0, Z + e.z1); else if (e.x0 > h.x0) rise(1, X + e.x0, Z + e.z0, Z + e.z1);
    if (e.z1 < h.z1) rise(2, Z + e.z1, X + e.x0, X + e.x1); else if (e.z0 > h.z0) rise(3, Z + e.z0, X + e.x0, X + e.x1);
  }
  if (h.x0 === 0 && rock.level(I - 1, q, K) === f + 1) rise(0, X, Z + h.z0, Z + h.z1);
  if (h.x1 === N && rock.level(I + 1, q, K) === f + 1) rise(1, X + N, Z + h.z0, Z + h.z1);
  if (h.z0 === 0 && rock.level(I, q, K - 1) === f + 1) rise(2, Z, X + h.x0, X + h.x1);
  if (h.z1 === N && rock.level(I, q, K + 1) === f + 1) rise(3, Z + N, X + h.x0, X + h.x1);
  for (const W of walls) line(W, W.s < 2 ? Z + h.z0 : X + h.x0, W.s < 2 ? Z + h.z1 : X + h.x1);
  if (h.step) {   // (the sides of the raised part of the floor)
    const e = h.step;
    if (e.x1 < h.x1) line(side(0, X + e.x1), Z + e.z0, Z + e.z1);
    if (e.x0 > h.x0) line(side(1, X + e.x0), Z + e.z0, Z + e.z1);
    if (e.z1 < h.z1) line(side(2, Z + e.z1), X + e.x0, X + e.x1);
    if (e.z0 > h.z0) line(side(3, Z + e.z0), X + e.x0, X + e.x1);
  }
  function wall(W, a, b, j, n) {
    const y0 = j * S, H = n * S, group = hash(h.id, W.s, a, 3), shut = !W.cell(a, j + n, 0), base = [];
    // what is beside it: 'corner' (another wall), 'on' (more of this one), or nothing
    const beside = (c) => { let k = 0; while (k < n && !W.cell(c, j + k, 0)) k++; return k === n ? 'corner' : W.high(c, j) > 1 ? 'on' : 'end'; };
    const L = beside(a - 1), R = beside(b);
    if (!W.bare) {
      const v = rises(W), u = [a * S], end = b * S;
      for (let k = Math.floor(a * S / STAND) - 1; upright(W, k) < end; k++) if (upright(W, k) > a * S + 1.6 && upright(W, k) < end - 1.6) u.push(upright(W, k));
      u.push(end);
      let top = 0;
      while (v[top] < H - 0.9) top++;
      const lev = v.slice(0, top), free = (i) => (i === 0 && L === 'end') || (i === u.length - 1 && R === 'end');
      lev.push(H);
      const out2 = (i, k) => {
        const x = u[i], d = k < top ? comes(W, x, k) : mix(comes(W, x, top - 1), comes(W, x, top), (H - v[top - 1]) / (v[top] - v[top - 1]));
        return free(i) ? Math.min(0.55, 0.3 + 0.2 * d) : d;
      };
      const D = u.map((_, i) => lev.map((_, k) => out2(i, k)));
      // (a rope down some of them, from the top, clear of all of it: rockmesh.js)
      if (H > 8.5) for (let i = 1; i + 1 < u.length; i++) if (frand(W.seed, Math.round(u[i] * 8), 13) < 0.34) { const d = Math.max(...D[i]) + 0.16; (h.ropes ||= []).push({ at: W.at(u[i], y0, d), top: y0 + H - 0.5, colour: hash(W.seed, i) % 3 }); }
      D.forEach((d) => base.push(d[0]));
      const ux = u.slice(); if (L === 'corner') ux[0] -= IN; if (R === 'corner') ux[u.length - 1] += IN;
      const vy = lev.map((x) => y0 + x); vy[0] -= IN; if (shut) vy[top] += IN;
      for (let i = 0; i + 1 < u.length; i++) for (let k = 0; k < top; k++) {
        const c = [[ux[i], vy[k], D[i][k]], [ux[i + 1], vy[k], D[i + 1][k]], [ux[i + 1], vy[k + 1], D[i + 1][k + 1]], [ux[i], vy[k + 1], D[i][k + 1]]], h1 = hash(W.seed, Math.floor(u[i] / STAND + 0.5), k, 9);
        const flat = Math.abs(c[0][2] + c[2][2] - c[1][2] - c[3][2]) < 1e-6, tris = flat ? [[0, 1, 2, 3]] : h1 & 1 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]];
        tris.forEach((T, e) => {
          const Q = T.map((x) => c[x]), F = Q.map(([x, y, d]) => W.at(x, y, d));
          let m = unit(cross(less3(F[1], F[0]), less3(F[2], F[0])));
          if (dot(m, W.n(0, 0, 1)) < 0) m = m.map((x) => -x);
          const P = [[...m, dot(m, F[0])], [...W.n(0, 0, -1), dot(W.n(0, 0, -1), W.at(0, 0, -IN)), 1]], mid = [0, 1].map((x) => Q.reduce((s, p) => s + p[x], 0) / Q.length);
          const faces = [{ n: m, v: F, ...cover('facet', frand(h1, e && !((h1 >> 3) & 3) ? 1 : 0, 1)), set: { seed: W.seed, ax: W.s < 2 ? [0, 0, 1] : [1, 0, 0], y0, way: W.name } }, { n: W.n(0, 0, -1), v: Q.map(([x, y]) => W.at(x, y, -IN)), ...cover('side', 0.9) }];
          for (let x = 0; x < Q.length; x++) {
            const p = Q[x], o = Q[(x + 1) % Q.length], du = o[0] - p[0], dv = o[1] - p[1], l = Math.hypot(du, dv);
            let nu = dv / l, nv = -du / l;
            if (nu * (mid[0] - p[0]) + nv * (mid[1] - p[1]) > 0) { nu = -nu; nv = -nv; }
            const g = W.n(nu, nv, 0), side = du ? null : nu < 0 && i === 0 ? L : nu > 0 && i + 2 === u.length ? R : null, over = !dv && nv > 0 && k + 1 === top, below = !dv && nv < 0 && !k;
            P.push([...g, dot(g, W.at(p[0], p[1], 0)), side || over || below ? 0 : 1]);
            if (!side && !over && !below) continue;
            faces.push({ n: g, v: [[p[0], p[1], 0], [o[0], o[1], 0], o, p].map(([x2, y2, d2]) => W.at(x2, y2, d2)), ...cover(over ? 'top' : 'side', frand(W.seed, 11, 1)), set: side === 'end' ? { seed: W.seed + 1, ax: W.n(0, 0, 1).map(Math.abs), y0, way: 'side' } : null });
          }
          const p = put(P, faces, group);
          if (p) bolt(F, m, h1 + e, group);
        });
      }
    }
    // ---- the mats at its foot
    const need = W.bare ? 0 : Math.max(...base);
    let room = 0;
    while (room < 3 && Array.from({ length: b - a }, (_, k) => W.cell(a + k, j, room) && !W.cell(a + k, j - 1, room)).every(Boolean)) room++;
    const wide = Math.min(room * S - 0.7, need + 2.3 + 0.9 * frand(W.seed, 1, 12));
    if (wide < need + 1 || cover('floor').finish === cover('mat').finish) return;
    const high = 0.32, sl = 0.5, g = W.n(0, Math.sqrt(1 - sl * sl), sl), M = [[0, 1, 0, y0 + high, 0, cover('mat')], [0, -1, 0, IN - y0, 1], [...W.n(0, 0, -1), dot(W.n(0, 0, -1), W.at(0, 0, -IN)), 1], [...g, dot(g, W.at(0, y0 + high, wide)), 0, cover('mat')]];
    for (const [side, c, e] of [[-1, a * S, L], [1, b * S, R]]) {
      const o = W.n(side * (e === 'end' ? sl : 1), e === 'end' ? Math.sqrt(1 - sl * sl) : 0, 0);
      M.push([...o, dot(o, W.at(c + (e === 'corner' ? side * IN : e === 'end' ? -side * 0.62 : 0), y0 + high, 0)), 0, cover('mat')]);
    }
    solid(M);
  }
  // a volume on a facet F that is big enough: a plywood pyramid, its point off centre
  function bolt(F, m, seed, on) {
    if (frand(seed, 1, 21) > 0.42) return;
    const c = [0, 1, 2].map((x) => F.reduce((s, p) => s + p[x], 0) / F.length);
    let room = 9;
    for (let k = 0; k < F.length; k++) { const a = F[k], b = less3(F[(k + 1) % F.length], a); room = Math.min(room, Math.hypot(...cross(less3(c, a), b)) / Math.hypot(...b)); }
    if (room < 0.9 || m[1] > 0.6) return;
    const R = Math.min(room - 0.15, 0.7 + 0.95 * frand(seed, 2, 21)), n = 3 + (hash(seed, 3) & 1) + (hash(seed, 4) & 1), a0 = frand(seed, 5, 21) * 7, e1 = unit(less3(F[1], F[0])), e2 = cross(m, e1), tall = R * (0.32 + 0.3 * frand(seed, 6, 21)), off = 0.45 * R * frand(seed, 7, 21), a1 = frand(seed, 8, 21) * 7;
    const at = (x, y, z) => [0, 1, 2].map((k) => c[k] + e1[k] * x + e2[k] * y + m[k] * z), tip = at(off * Math.cos(a1), off * Math.sin(a1), tall), foot = [];
    for (let k = 0; k < n; k++) { const a = a0 + (k + 0.35 * (frand(seed, 9 + k, 21) - 0.5)) * 2 * Math.PI / n; foot.push(at(R * Math.cos(a), R * Math.sin(a), 0)); }
    const w = cover('volume', frand(seed, 20, 21)), P = [[-m[0], -m[1], -m[2], -dot(m, c) + 0.15, 1]], faces = [];
    for (let k = 0; k < n; k++) {
      const a = foot[k], b = foot[(k + 1) % n];
      let g = unit(cross(less3(b, a), less3(tip, a)));
      if (dot(g, less3(a, c)) < 0) g = g.map((x) => -x);
      P.push([...g, dot(g, a)]); faces.push({ n: g, v: [a, b, tip], ...w, set: { seed: seed + k, ax: null, y0: 0, way: 'volume' } });
    }
    put(P, faces, undefined, on);
  }

  // ------------------------------------------------------------------------------------------
  // across the corners
  // ------------------------------------------------------------------------------------------
  for (let c = 0; c < 4; c++) {
    const A = walls[c & 1], C = walls[2 + (c >> 1)], sa = c & 1 ? -1 : 1, sc = c >> 1 ? -1 : 1, i0 = A.first, k0 = C.first;
    if (r() > 0.58) continue;
    const u = r.range(3.6, 7.8), w = clamp(u * r.range(0.7, 1.4), 3.2, 7.6);   // (along each of the two walls)
    let ok = true;
    for (let k = 0; k < 3 && ok; k++) { if (k * S < w + 0.6) ok = A.high(k0 + sc * k, f) >= t - f; if (ok && k * S < u + 0.6) ok = C.high(i0 + sa * k, f) >= t - f; }
    for (let k = 0; k < 3 && ok; k++) for (let i = 0; i < 3 && ok; i++) if (i * S / u + k * S / w < 1) ok = rock.air(i0 + sa * i, f, k0 + sc * k) && !rock.air(i0 + sa * i, f - 1, k0 + sc * k) && !rock.air(i0 + sa * i, t, k0 + sc * k);
    if (!ok) continue;
    const x = A.line * S, z = C.line * S, y = f * S, tall = (t - f) * S, fold = tall * r.range(0.25, 0.65), lean = r.range(0.08, 0.34), back = r.range(-0.1, 0.22);
    const set = { seed: hash(h.id, c, 5), ax: unit([sa / w, 0, -sc / u]), y0: y, way: 'corner' };
    // (it goes through (u, 0) and (0, w) at the fold)
    const face = (dy, v) => { const g = unit([sa / u, 0, sc / w]), m = unit([g[0], dy, g[2]]); return [...m, dot(m, [x + sa * u, y + fold, z]), 0, { ...cover('facet', v), set }]; };
    solid([[-sa, 0, 0, -sa * x + IN, 1], [0, 0, -sc, -sc * z + IN, 1], [0, -1, 0, IN - y, 1], [0, 1, 0, y + tall + IN, 1], face(-lean, r()), face(back + 0.02, r())]);
  }
  // ------------------------------------------------------------------------------------------
  // on the floor
  // ------------------------------------------------------------------------------------------
  // is there floor all round (x, z) out to R, and (to: how high) nothing over it?
  const clearAt = (x, z, R, roof) => { for (let k = 0; k < 9; k++) { const a = k * Math.PI / 4, d = k < 8 ? R : 0, i = Math.floor((x + d * Math.cos(a)) / S), c = Math.floor((z + d * Math.sin(a)) / S); if (!rock.air(i, f, c) || rock.air(i, f - 1, c) || (roof ? rock.air(i, t, c) : !rock.air(i, f + 1, c) || !rock.air(i, f + 2, c))) return false; } return true; };
  const wideX = (h.x1 - h.x0) * S, wideZ = (h.z1 - h.z0) * S;
  const lump = (x, z, R, tall, lean, n, roof) => {
    const y = f * S, a0 = r() * 7, P = [[0, -1, 0, IN - y, 1]], group = hash(h.id, out.length, 6), seed = hash(group, 1);
    for (let k = 0; k < n; k++) {
      const a = a0 + (k + r.range(-0.22, 0.22)) * 2 * Math.PI / n, dy = lean(k), g = unit([Math.cos(a), dy, Math.sin(a)]), d = R * r.range(0.82, 1.08);
      P.push([...g, dot(g, [x + d * Math.cos(a), y + tall * (roof ? 0.5 : 0.6), z + d * Math.sin(a)]), 0, { ...cover(roof ? 'facet' : 'boulder', r()), set: { seed: seed + k, ax: [-Math.sin(a), 0, Math.cos(a)], y0: y, way: 'boulder' } }]);
    }
    if (roof) P.push([0, 1, 0, y + tall + IN, 1]);
    else { const a = r() * 7, s = r() < 0.4 ? 0 : r.range(0.05, 0.22), g = unit([s * Math.cos(a), 1, s * Math.sin(a)]); P.push([...g, dot(g, [x, y + tall, z]), 0, cover('top')]); }
    solid(P);
    if (roof || cover('floor').finish === cover('mat').finish) return;
    // (its mat: eight-sided)
    const M = [[0, 1, 0, y + 0.32, 0, cover('mat')], [0, -1, 0, IN - y, 1]], w = R + 2;
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, g = [0.5 * Math.cos(a), Math.sqrt(0.75), 0.5 * Math.sin(a)]; M.push([...g, dot(g, [x + w * Math.cos(a), y + 0.32, z + w * Math.sin(a)]), 0, cover('mat')]); }
    solid(M);
  };
  if (Math.min(wideX, wideZ) >= 18) {
    const cx = (I + 0.5) * SIDE, cz = (K + 0.5) * SIDE, v = r(), x = cx + r.range(-3.5, 3.5), z = cz + r.range(-3.5, 3.5);
    if (v < 0.16) { if (clearAt(x, z, 3.4, true)) lump(x, z, r.range(1.7, 2.5), (t - f) * S, () => r.range(-0.16, 0.16), r.int(4, 6), true); }
    else if (v < 0.62 && clearAt(x, z, 4.4, false)) lump(x, z, r.range(1.6, 2.7), r.range(2.6, 4.4), () => r.range(-0.42, 0.12), r.int(4, 7), false);
  }
  // ------------------------------------------------------------------------------------------
  // the decks at the well, and the platforms at the doorways
  // ------------------------------------------------------------------------------------------
  const X0 = I * SIDE, Z0 = K * SIDE, w = h.well, up = rock.hall(I, q + 1, K), roof = up.t * S;
  h.hung = [];   // (what hangs from a ceiling on rods: rockmesh.js)
  // (a little higher or lower if there is a doorway where it would be)
  const deck = ([x0, x1, z0, z1], top, thick, tries = [0, 0.8, -0.8, 1.6, -1.6, 2.6, -2.6]) => {
    for (const by of tries) {
      const P = [[-1, 0, 0, -x0], [1, 0, 0, x1], [0, 0, -1, -z0], [0, 0, 1, z1]].map((e) => [...e, 0, cover('fascia')]), y = top + by;
      P.push([0, 1, 0, y, 0, cover('deck')], [0, -1, 0, thick - y, 0, { ...cover('under'), set: { seed: hash(h.id, 7), ax: [1, 0, 0], y0: y, way: 'roof' } }]);
      const p = solid(P);
      if (mouths.some((m) => inWay(p, m))) { out.pop(); continue; }
      h.hung.push([x0, x1, z0, z1, y, y < w.j0 * S ? w.j0 * S : roof]);
      return y;
    }
    return null;
  };
  // A wall by itself, to climb straight up to what is at height y1: across the line `at` on axis k (0 x, 2 z), its face towards `to` (-1 or 1), from a to b along the other
  const stem = (k, at, to, a, b, y0, y1) => {
    const c = r.range(0.01, 0.06), v = r(), at2 = (x, y, z) => (k ? [z, y, x] : [x, y, z]), n = unit(at2(to, c, 0)), face = { ...cover('facet', v), set: { seed: hash(h.id, out.length, 9), ax: at2(0, 0, 1), y0, way: 'stem' } }, side = cover('side', r());
    solid([[...n, dot(n, at2(at + to * 0.16, y1, 0)), 0, face], [...at2(-to, 0, 0), -to * at + 0.62, 0, { ...cover('facet', r()), set: { seed: hash(h.id, out.length, 10), ax: at2(0, 0, 1), y0, way: 'stem' } }],
      [...at2(0, 0, -1), -a, 0, side], [...at2(0, 0, 1), b, 0, side], [0, 1, 0, y1, 0, cover('deck')], [0, -1, 0, IN - y0, 1]]);
  };
  if (h.tall && w.j1 > w.j0) {
    // a quarter each, one higher than the last, round and round, from the one over the well from below; the third lies level with the gallery. A wall leads up from
    // the floor to the first, and from each to the next
    const y0 = f * S, tall = roof - y0, mx = X0 + 4 * S, mz = Z0 + 4 * S, turn = [0, 1, 3, 2][rock.frame(I, q - 1, K).well.c], way = r() < 0.5 ? 1 : 3, rim = w.j1 * S, first = Math.max(y0 + 0.46 * (rim - y0), roof - 20);
    const ys = [first, first < rim - 4 ? (first + rim) / 2 : rim, rim, Math.min(rim + r.range(2.8, 3.6), roof - 3)], quarter = (n) => { const c = (turn + n * way) & 3; return [c === 1 || c === 2, c > 1]; };
    let last = null;
    for (let n = 0; n < 4; n++) {
      const [east, south] = quarter(n), R = [...(east ? [mx, X0 + w.x1 * S] : [X0 + w.x0 * S, mx]), ...(south ? [mz, Z0 + w.z1 * S] : [Z0 + w.z0 * S, mz])], y = deck(R, ys[n], 0.5, n === 2 ? [0] : undefined);
      if (y === null) { last = null; continue; }
      // (which of its sides is the one towards the last of them)
      const [e0, s0] = n ? quarter(n - 1) : [!east, south], k = e0 !== east ? 0 : 2, at = k ? mz : mx, to = (k ? south : east) ? -1 : 1, a = k ? R[0] : R[2], b = k ? R[1] : R[3], m = (a + b) / 2, u = Math.min((b - a) / 2, r.range(1.6, 2.8)), from = n ? last : y0;
      if (from !== null && y > from + 1) stem(k, at, to, m - u, m + u, from, y);
      last = y;
    }
  } else if (w.j1 > w.j0) {
    const along = ((h.id >> 5) & 1) === 1, R = [X0 + w.x0 * S, X0 + w.x1 * S, Z0 + w.z0 * S, Z0 + w.z1 * S], east = w.c & 1, south = w.c >> 1, k = along ? 2 : 0, mid = (R[k] + R[k + 1]) / 2;
    const near = along ? !south : !east;   // (the half by the wall has the deck under it)
    // one half of it, `over` past the middle; beyond the well out to the wall it is nearest to, if that is near (g: whose walls)
    const half = (first, over, g) => {
      const e = R.slice();
      if (g) {
        e[0] = !east && X0 + g.x0 * S > e[0] - 3.1 && g.x0 ? X0 + g.x0 * S - IN : e[0] - 0.9; e[1] = east && X0 + g.x1 * S < e[1] + 3.1 && g.x1 < N ? X0 + g.x1 * S + IN : e[1] + 0.9;
        e[2] = !south && Z0 + g.z0 * S > e[2] - 3.1 && g.z0 ? Z0 + g.z0 * S - IN : e[2] - 0.9; e[3] = south && Z0 + g.z1 * S < e[3] + 3.1 && g.z1 < N ? Z0 + g.z1 * S + IN : e[3] + 0.9;
      } else { e[0] -= IN; e[1] += IN; e[2] -= IN; e[3] += IN; }
      if (first) e[k + 1] = mid + over; else e[k] = mid - over;
      return e;
    };
    // (they stop short of each other: past the lower one the well is open)
    const under = w.j0 * S - 2.7, low = Math.max(under, roof - 20), high = w.j1 * S + clamp(20 - (w.j1 - f) * S, 2.7, 4.3);
    if (low > f * S + 3) deck(half(near, 0.5, low > under + 0.7 ? null : h), low, 0.45);
    if (high < roof - 2.4) deck(half(!near, 0.5, up), high, 0.45);
    // ... and up that half goes a wall, from this floor to the next, at the far end of it or, if there is a doorway there, at one of its sides. (Unless the wall of the hall does)
    const o = 2 - k, far = near ? R[k + 1] : R[k], u0 = near ? mid + 0.7 : R[k], u1 = near ? R[k + 1] : mid - 0.7, y1 = w.j1 * S;
    for (const [ax, at, to, a, b] of [[k, far, near ? -1 : 1, R[o] + 0.3, R[o + 1] - 0.3], [o, R[o], 1, u0, u1], [o, R[o + 1], -1, u0, u1]]) {
      const j = Math.floor((at - to * 0.5) / S), c = Math.floor((a + b) / 2 / S), n0 = out.length;
      if (!(ax ? rock.air(c, f + 1, j) : rock.air(j, f + 1, c))) break;
      stem(ax, at, to, a, b, f * S, y1);
      if (!mouths.some((m) => inWay(out[n0], m))) break;
      out.length = n0;
    }
  }
  // (nothing of all that in front of a doorway)
  for (const m of mouths) for (const p of out.slice()) if (inWay(p, m)) for (let k = out.length - 1; k >= 0; k--) if (out[k].group === p.group || out[k].on === p.group) out.splice(k, 1);
  if (h.q % 3 === 0) for (const m of rock.mouths(I, K, at0)) {
    const mid = (Math.floor((m.a + 0.01) / SIDE) + 0.5) * SIDE, sg = m.side & 1 ? -1 : 1, W = { n: (u, y, d) => (m.side < 2 ? [sg * d, y, u] : [u, y, sg * d]), at: (u, y, d) => (m.side < 2 ? [m.at + sg * d, y, u] : [u, y, m.at + sg * d]) };
    const deep = 4.7, flat = m.y - f * S < 2.4, g = flat ? W.n(0, -1, 0) : unit(W.n(0, -1, 0.42)), fascia = cover('fascia');
    const side = (e) => { const o = W.n(e, 0, 0); return [...o, dot(o, W.at(mid + e * 6, 0, 0)), 0, fascia]; }, front = W.n(0, 0, 1), rear = W.n(0, 0, -1);
    solid([[0, 1, 0, m.y, 0, cover('landing')], [...g, flat ? IN - f * S : dot(g, W.at(0, m.y - 0.45, deep)), flat ? 1 : 0, { ...cover('under'), set: { seed: hash(h.id, 8), ax: W.n(1, 0, 0), y0: m.y, way: 'roof' } }],
      side(-1), side(1), [...front, dot(front, W.at(0, 0, deep)), 0, fascia], [...rear, dot(rear, W.at(0, 0, -IN)), 1]]);
    // (a wall leads up to it, at one end or the other of its edge, from the floor or whatever is under there)
    const e = r() < 0.5 ? -1 : 1, at = W.at(mid + e * 4, 0, deep);
    if (!flat) stem(m.side < 2 ? 0 : 2, m.side < 2 ? at[0] : at[2], sg, mid + e * 4 - 1.8, mid + e * 4 + 1.8, f * S, m.y);
  }
  return out;
}
// is any of piece p in the first three metres in front of doorway m?
function inWay(p, m) {
  const across = m.side < 2 ? 0 : 2, along = 2 - across, sg = m.side & 1 ? -1 : 1, lo = [0, m.y + 0.05, 0], hi = [0, m.y + m.h + 0.1, 0];
  lo[across] = Math.min(m.at, m.at + sg * 3.3); hi[across] = Math.max(m.at, m.at + sg * 3.3); lo[along] = m.a - 0.4; hi[along] = m.b + 0.4;
  if ([0, 1, 2].some((d) => p.box[d] > hi[d] || p.box[d + 3] < lo[d])) return false;
  const nx = Math.ceil((hi[0] - lo[0]) / 0.5), nz = Math.ceil((hi[2] - lo[2]) / 0.5);
  for (let a = 0; a <= nx; a++) for (let c = 0; c <= nz; c++) for (let b = 0; b <= 12; b++) if (depth(p.P, lo[0] + (hi[0] - lo[0]) * a / nx, lo[1] + (hi[1] - lo[1]) * b / 12, lo[2] + (hi[2] - lo[2]) * c / nz) < 0) return true;
  return false;
}
// what of polygon Q is on the inner side of plane [nx, ny, nz, d]
function under(Q, [a, b, c, d]) {
  const out = [], D = Q.map((p) => a * p[0] + b * p[1] + c * p[2] - d);
  for (let i = 0; i < Q.length; i++) {
    const j = (i + 1) % Q.length, p = Q[i], q = Q[j];
    if (D[i] <= 0) out.push(p);
    if ((D[i] > 0 && D[j] < 0) || (D[i] < 0 && D[j] > 0)) { const t = D[i] / (D[i] - D[j]); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]); }
  }
  return out.length > 2 ? out : null;
}
