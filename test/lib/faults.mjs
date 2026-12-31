// What is wrong with the shape of a prop, found by measuring it (tools/audit.mjs, test/crafted.test.mjs).
import { craft } from '../../src/crafted.js';
import { NAMES } from '../../src/finishes.js';

// near by, as triangles: { pos: [[x, y, z]], tri: [[a, b, c]], of: which part each triangle belongs to (what hangs together), ... }
export function modelled(key) {
  const m = typeof key === 'string' ? craft(key) : key, pos = [], tri = [], of = [], root = []; const [o, n, a, b] = m.ranges[0], used = new Set(), I = m.index;
  const top = Math.max(0, ...I.subarray(o, o + n), ...(b ? I.subarray(a, a + b) : [0])) + 1; for (let i = 0; i < top; i++) { pos.push([m.pos[i * 4] * m.unit, m.pos[i * 4 + 1] * m.unit, m.pos[i * 4 + 2] * m.unit]); root.push(i); used.add(NAMES[m.kind[i * 4]]); }
  const at = new Map(); pos.forEach((p, i) => { const k = p.map((v) => Math.round(v * 4000)).join(); if (at.has(k)) root[find(root, i)] = find(root, at.get(k)); else at.set(k, i); });
  for (const [s, c] of [[o, n], [a, b]]) for (let i = s; i < s + c; i += 3) { const t = [I[i], I[i + 1], I[i + 2]]; tri.push(t); root[find(root, t[1])] = find(root, t[0]); root[find(root, t[2])] = find(root, t[0]); }
  for (const t of tri) of.push(find(root, t[0]));
  return { pos, tri, of, parts: new Set(of).size, boxes: 0, lods: m.ranges.map((r) => (r[1] + r[3]) / 3), finishes: [...used].join(' '), kb: Math.round(kbOf(m)) };
}
// kB on the GPU: 24 bytes a corner, 4 an index (crafted-library.js); the volume of its light, 64 kB, is besides
export const kbOf = (m) => (m.pos.length * 6 + m.index.length * 4) / 1024;
// The most triangles near by, from 3, 9 and 24 m, and kB, for a prop so large (its longest side, m); and what there are many of (more than MANY to a block) must be simpler from afar,
// where all of them are in the picture. docs/models.md, What it may cost
export const BUDGET = [[.22, 'held in a hand', [2500, 1000, 300, 120], 110], [.7, 'on a desk', [5000, 2000, 500, 220], 230], [1e9, 'furniture', [8000, 3500, 1200, 600], 400]], MANY = 5, OF_MANY = [8000, 1600, 600, 300];
export function over({ lods, kb, finishes }, longest, often = 0) {
  const [, name, most, room] = BUDGET.find((b) => longest <= b[0]), out = [], from = ['near by', 'from 3 m', 'from 9 m', 'from 24 m'];
  lods.forEach((t, l) => { const many = often > MANY, m = many ? Math.min(most[l], OF_MANY[l]) : most[l]; if (t > m) out.push(`${t} triangles ${from[l]} (${m} for ${many && m < most[l] ? `what there are ${often.toFixed(0)} of to a block` : `what is ${name}`})`); });
  if (kb > room) out.push(`${kb} kB (${room})`); const n = finishes.split(' ').length; if (n > 7) out.push(`${n} finishes (7)`);
  return out;
}
const find = (r, i) => { while (r[i] !== i) i = r[i] = r[r[i]]; return i; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// Faces of two parts in one plane (they flicker), edges with nothing on their other side, parts that touch nothing, what is under the floor, and closed parts that are inside out
export function faults({ pos, tri, of }) {
  const planes = new Map(), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], boxes = new Map(), edges = new Map(), key = (p) => p.map((v) => Math.round(v * 2500)).join();
  tri.forEach((t, i) => {
    const P = t.map((k) => pos[k]), n = cross(sub(P[1], P[0]), sub(P[2], P[0])), l = Math.hypot(...n); let b = boxes.get(of[i]); if (!b) boxes.set(of[i], b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]);
    for (const p of P) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); b[k] = Math.min(b[k], p[k]); b[k + 3] = Math.max(b[k + 3], p[k]); }
    for (let e = 0; e < 3; e++) { const a = key(P[e]), c = key(P[(e + 1) % 3]); if (a === c) continue; const id = a < c ? a + '/' + c : c + '/' + a, q = edges.get(id); if (q) q[0]++; else edges.set(id, [1, Math.hypot(...sub(P[e], P[(e + 1) % 3]))]); }
    if (l < 2e-5) return; const u = n.map((v) => v / l), d = u[0] * P[0][0] + u[1] * P[0][1] + u[2] * P[0][2], id = u.map((v) => Math.round(v * 60)).join() + '/' + Math.round(d * 2500);
    if (!planes.has(id)) planes.set(id, []); planes.get(id).push([i, u, P]);
  });
  let flicker = 0; const where = new Map(); for (const list of planes.values()) for (let a = 0; a < list.length && list.length < 900; a++) for (let b = a + 1; b < list.length; b++) if (of[list[a][0]] !== of[list[b][0]]) { const s = common(list[a], list[b]); if (s) { flicker += s; const at = [0, 1, 2].map((k) => ((list[a][2][0][k] + list[b][2][0][k] + list[a][2][1][k] + list[b][2][1][k] + list[a][2][2][k] + list[b][2][2][k]) / 6).toFixed(2)).join(' '); where.set(at, (where.get(at) || 0) + s); } }
  let open = 0; for (const [n, l] of edges.values()) if (n === 1) open += l;
  const parts = new Map(); tri.forEach((t, i) => { const [a, b, c] = t.map((k) => pos[k]), q = parts.get(of[i]) || [0, 0]; q[0] += (a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; for (let e = 0; e < 3; e++) { const u = key(t.map((k) => pos[k])[e]), v = key(t.map((k) => pos[k])[(e + 1) % 3]); if (u !== v && edges.get(u < v ? u + '/' + v : v + '/' + u)[0] === 1) q[1]++; } parts.set(of[i], q); });
  const inside = [...parts].filter(([, [v, gaps]]) => !gaps && v < -1e-9).map(([k]) => boxes.get(k).map((v) => v.toFixed(2)).join(' '));
  const B2 = [...boxes.values()], r = B2.map((_, i) => i), e = .0025; for (let a = 0; a < B2.length; a++) for (let b = a + 1; b < B2.length; b++) if ([0, 1, 2].every((k) => B2[a][k] <= B2[b][k + 3] + e && B2[b][k] <= B2[a][k + 3] + e)) r[find(r, a)] = find(r, b);
  const loose = new Set(B2.filter((b) => b[1] > .004).map((b) => find(r, B2.indexOf(b)))), grounded = new Set(B2.filter((b) => b[1] <= .004).map((b) => find(r, B2.indexOf(b)))); const groups = new Set(r.map((_, i) => find(r, i)));
  return { inside, flicker: flicker * 1e4, where: [...where].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([p, s]) => `${(s * 1e4).toFixed(0)} cm2 near ${p}`), open, floating: grounded.size ? [...loose].filter((g) => !grounded.has(g)).length : groups.size - 1, under: Math.max(0, -lo[1]), box: [...lo, ...hi] };
}
// the area two triangles of one plane have in common
function common([, n, P], [, , Q]) {
  const k = [0, 1, 2].sort((a, b) => Math.abs(n[b]) - Math.abs(n[a]))[0], [i, j] = [0, 1, 2].filter((q) => q !== k), two = (T) => T.map((p) => [p[i], p[j]]), area = (T) => { let s = 0; for (let q = 0; q < T.length; q++) { const a = T[q], b = T[(q + 1) % T.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
  let A = two(P); const C = two(Q); if (area(A) < 0) A.reverse(); if (area(C) < 0) C.reverse();
  for (let e = 0; e < 3 && A.length; e++) { const a = C[e], b = C[(e + 1) % 3], side = (p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]), next = []; for (let q = 0; q < A.length; q++) { const p = A[q], o = A[(q + 1) % A.length], s = side(p), t = side(o); if (s >= 0) next.push(p); if (s * t < 0) { const f = s / (s - t); next.push([p[0] + (o[0] - p[0]) * f, p[1] + (o[1] - p[1]) * f]); } } A = next; }
  const s = A.length > 2 ? Math.abs(area(A)) / Math.abs(n[k]) : 0; return s > 4e-6 ? s : 0;
}

