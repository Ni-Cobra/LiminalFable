// What the rock of a level (src/rock.js) must be, whatever the seed: closed, the same from every
// side, and all of it within reach.
import { S, N, SIDE } from '../../src/rock.js';
import { WALK_NY } from '../../src/genlib.js';

const key = (v, k) => Math.round(v[k] * 1000) + ',' + Math.round(v[k + 1] * 1000) + ',' + Math.round(v[k + 2] * 1000);

// every face over blocks [bi0, bi1) x [bj0, bj1) between chunks J0 and J1; returns the mistakes and some numbers
export function checkRock(world, bi0, bj0, bi1, bj1, J0, J1) {
  const R = world.rock, errs = [], F = [], say = (e) => { if (errs.length < 12) errs.push(e); };
  const edges = new Map();
  let holed = 0;
  for (let k = bj0 * N; k < bj1 * N; k++) for (let j = J0 * N; j < J1 * N; j++) for (let i = bi0 * N; i < bi1 * N; i++) {
    const list = R.faces(i, j, k);
    // (the cubes at the rim have neighbours that are not looked at)
    const rim = i === bi0 * N || i === bi1 * N - 1 || j === J0 * N || j === J1 * N - 1 || k === bj0 * N || k === bj1 * N - 1;
    for (const f of list) {
      const v = f.v, m = v.length / 3, id = F.length;
      let cx = 0, cy = 0, cz = 0;
      for (let q = 0; q < v.length; q += 3) { cx += v[q] / m; cy += v[q + 1] / m; cz += v[q + 2] / m; }
      F.push({ f, c: [cx, cy, cz], up: id });
      if (f.held !== f.n[1] < WALK_NY) say(`face ${f.id}: held is wrong`);
      // the value agrees with the face: air in front of it, rock behind it
      if (R.value(cx + f.n[0] * 0.01, cy + f.n[1] * 0.01, cz + f.n[2] * 0.01) <= -0.02) say(`no air in front of a face at ${cx.toFixed(2)}, ${cy.toFixed(2)}, ${cz.toFixed(2)}`);
      const door = !R.taken(i, j, k) && R.value(cx - f.n[0] * 0.01, cy - f.n[1] * 0.01, cz - f.n[2] * 0.01) > 0.02;
      if (door) say(`no rock behind a face at ${cx.toFixed(2)}, ${cy.toFixed(2)}, ${cz.toFixed(2)}`);
      for (let q = 0; q < m; q++) {
        const a = key(v, q * 3), b = key(v, ((q + 1) % m) * 3);
        if (a === b) continue;
        const up = a < b, k2 = up ? a + '|' + b : b + '|' + a;
        let e = edges.get(k2);
        if (!e) edges.set(k2, (e = { s: 0, f: [], rim: false, at: [v[q * 3], v[q * 3 + 1], v[q * 3 + 2]], to: [v[((q + 1) % m) * 3], v[((q + 1) % m) * 3 + 1], v[((q + 1) % m) * 3 + 2]] }));
        e.s += up ? 1 : -1; e.f.push(id); e.rim = e.rim || rim;
      }
    }
  }
  // ---- closed: every edge has as many faces on one side as on the other (but round a doorway)
  const holes = [];
  for (let bj = bj0; bj < bj1; bj++) for (let bi = bi0; bi < bi1; bi++) for (let L = R.floorAt(J0 * SIDE); L <= R.floorAt(J1 * SIDE); L++) for (const m of R.mouths(bi, bj, L)) holes.push({ ...m, bi, bj, L });
  const doors = holes.filter((m) => m.y > J0 * SIDE + 3 && m.y + m.h < J1 * SIDE - 3);   // (those that are wholly in here)
  const byDoor = (p) => holes.some((m) => { const [e, t] = m.side < 2 ? [p[0], p[2]] : [p[2], p[0]]; return Math.abs(e - m.at) < 0.01 && t > m.a - 3.1 && t < m.b + 3.1 && p[1] > m.y - 3.1 && p[1] < m.y + m.h + 3.1; });
  let open = 0;
  for (const e of edges.values()) if (e.s && !e.rim) { if (byDoor(e.at)) holed++; else { open++; say(`an open edge at ${e.at.map((x) => x.toFixed(2))}`); } }
  // ---- all of it within reach: over the edges between faces, wherever there is room for a body
  const find = (a) => { while (F[a].up !== a) a = F[a].up = F[F[a].up].up; return a; };
  const room = (p, n) => R.value(p[0] + n[0] * 0.45, p[1] + n[1] * 0.45, p[2] + n[2] * 0.45) > 0 && R.value(p[0] + n[0] * 0.8, p[1] + n[1] * 0.8, p[2] + n[2] * 0.8) > 0;
  for (const e of edges.values()) for (let k = 1; k < e.f.length; k++) {
    const A = F[e.f[0]], C = F[e.f[k]], n = [0, 1, 2].map((q) => A.f.n[q] + C.f.n[q]), l = Math.hypot(...n);
    if (l < 0.2) continue;
    const p = e.at.map((x, q) => (x + e.to[q]) / 2);
    if (room(p, n.map((x) => x / l))) F[find(e.f[0])].up = find(e.f[k]);
  }
  // (round a doorway the wall is in pieces that do not share their corners: join what lies beside each other)
  const size = new Map();
  F.forEach((f, k) => { const r = find(k); size.set(r, (size.get(r) || 0) + 1); });
  const main = [...size].sort((a, b) => b[1] - a[1])[0];
  let lost = 0;
  for (const m of doors) {
    const t = (m.a + m.b) / 2, u = m.at + (m.side & 1 ? -1.5 : 1.5), x = m.side < 2 ? u : t, z = m.side < 2 ? t : u;
    const i = Math.floor(x / S), k = Math.floor(z / S), j = Math.floor(m.y / S);
    const floor = R.faces(i, j, k).filter((f) => f.n[1] > 0.999 && Math.abs(f.v[1] - m.y) < 0.01);
    if (!floor.length) { say(`no landing in front of the doorway at ${x}, ${m.y}, ${z}`); continue; }
    for (let h = 0.3; h < m.h; h += 0.4) for (let o = 0.2; o < 3; o += 0.7) if (R.value(m.side < 2 ? m.at + (m.side & 1 ? -o : o) : x, m.y + h, m.side < 2 ? z : m.at + (m.side & 1 ? -o : o)) <= 0) { say(`the doorway at ${x}, ${m.y}, ${z} is blocked`); h = 99; break; }
    const at = F.findIndex((f) => floor.some((g) => g.id === f.f.id));
    if (find(at) !== main[0]) { lost++; say(`the landing at ${x}, ${m.y}, ${z} is cut off (${size.get(find(at))} faces with it)`); }
  }
  return { errs, faces: F.length, open, holed, doors: doors.length, floors: [...new Set(doors.map((m) => m.L))].sort((a, b) => a - b), lost, main: main[1] / F.length, parts: size.size };
}
