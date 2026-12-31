// What the gym (src/rock.js) must be, whatever the seed: closed, the same from every side, nothing twice in one place,
// no long way to fall, and every doorway in reach of every other.
import { S, N, SIDE } from '../../src/rock.js';
import { WALK_NY } from '../../src/genlib.js';
import { raycast } from '../../src/solid.js';
import { makeRng } from '../../src/rng.js';

const FALL = 23.5;   // (from the ceiling to the floor under it, but for one place in a hundred)

// everything over blocks [bi0, bi1) x [bj0, bj1) between chunks J0 and J1; returns the mistakes and some numbers
export function checkRock(world, bi0, bj0, bi1, bj1, J0, J1, rays = 9000) {
  const R = world.rock, errs = [], say = (e) => { if (errs.length < 12) errs.push(e); };
  let faces = 0, open = 0, twice = 0;
  for (let k = bj0 * N; k < bj1 * N; k++) for (let j = J0 * N; j < J1 * N; j++) for (let i = bi0 * N; i < bi1 * N; i++) {
    const list = R.faces(i, j, k);
    faces += list.length;
    list.forEach((f, at) => {
      const v = f.v, m = v.length / 3, c = [0, 0, 0];
      for (let q = 0; q < v.length; q++) c[q % 3] += v[q] / m;
      if (f.held !== f.n[1] < WALK_NY) say(`face ${f.id}: held is wrong`);
      if (inside(f, c, 0.02) === false) return;   // (a shaving, along an edge)
      // the value agrees with the face: air in front of it, solid behind it
      if (R.value(c[0] + f.n[0] * 0.01, c[1] + f.n[1] * 0.01, c[2] + f.n[2] * 0.01) <= -0.02) say(`no air in front of a face at ${c.map((x) => x.toFixed(2))}`);
      if (R.value(c[0] - f.n[0] * 0.01, c[1] - f.n[1] * 0.01, c[2] - f.n[2] * 0.01) > 0.02) say(`nothing behind a face at ${c.map((x) => x.toFixed(2))}`);
      // and no other lies in the same place (or the two would flicker)
      for (let q = 0; q < at; q++) {
        const g = list[q];
        if (g.n[0] * f.n[0] + g.n[1] * f.n[1] + g.n[2] * f.n[2] < 0.9998 || Math.abs(f.n[0] * (g.v[0] - c[0]) + f.n[1] * (g.v[1] - c[1]) + f.n[2] * (g.v[2] - c[2])) > 0.004) continue;
        if (inside(g, c, 0.01)) { twice++; say(`two faces in one place at ${c.map((x) => x.toFixed(2))}`); }
      }
    });
  }
  // ---- closed: whatever way one looks from out in the air, the first face looks back, and solid begins there; and how far one falls
  const r = makeRng(world.seed + 5), falls = [], doorway = (p, d, t) => { for (let s = 0; s < t; s += 0.2) if (R.taken(...p.map((x, k) => Math.floor((x + d[k] * s) / S)))) return true; return false; };
  for (let n = 0; n < rays;) {
    const p = [r.range(bi0 + 1, bi1 - 1) * SIDE, r.range(J0 + 0.5, J1 - 0.5) * SIDE, r.range(bj0 + 1, bj1 - 1) * SIDE];
    if (R.value(...p) < 0.05) continue;
    n++;
    const u = r.range(-1, 1), a = r() * 7, q = Math.sqrt(1 - u * u), d = [q * Math.cos(a), u, q * Math.sin(a)];
    const hole = (p) => {
      const h = raycast(R, ...p, ...d, 24, true), s = h && h.f.n[0] * d[0] + h.f.n[1] * d[1] + h.f.n[2] * d[2];
      return h && (s > 0 || (s < -0.1 && R.value(...p.map((x, k) => x + d[k] * (h.t + 0.02))) > 0.03)) && !doorway(p, d, h.t);
    };
    // (a crack a finger would not go into does not count)
    if (hole(p) && [[0.02, 0, 0], [-0.02, 0, 0], [0, 0.02, 0], [0, -0.02, 0], [0, 0, 0.02], [0, 0, -0.02]].filter((e) => hole(p.map((x, k) => x + e[k]))).length > 3) { open++; say(`a hole: from ${p.map((x) => x.toFixed(2))} along ${d.map((x) => x.toFixed(3))}`); }
    if (n % 3 === 0) { const f = raycast(R, ...p, 0, -1, 0, 60), c = raycast(R, ...p, 0, 1, 0, 60); falls.push((f ? f.t : 60) + (c ? c.t : 60)); }
  }
  falls.sort((a, b) => a - b);
  const fall = falls[Math.floor(falls.length * 0.99)];
  if (fall > FALL) say(`one place in a hundred has ${fall.toFixed(1)} m of air over its floor`);
  // ---- every doorway: level ground before it, nothing in it, and a way from there through the air to all the others, for a body and its elbows
  const doors = [];
  for (let bj = bj0; bj < bj1; bj++) for (let bi = bi0; bi < bi1; bi++) for (let L = R.floorAt(J0 * SIDE); L <= R.floorAt(J1 * SIDE); L++) for (const m of R.mouths(bi, bj, L)) if (m.y > J0 * SIDE + 3 && m.y + m.h < J1 * SIDE - 3) doors.push({ ...m, L });
  const nx = (bi1 - bi0) * SIDE, ny = (J1 - J0) * SIDE, nz = (bj1 - bj0) * SIDE, A = new Uint8Array(nx * ny * nz), stack = new Int32Array(nx * ny * nz);   // (0: not looked at, 1: air, 2: no room, over 2: air, by which piece)
  const is = (x, y, z) => { const q = x + (y + z * ny) * nx; if (!A[q]) A[q] = R.value(bi0 * SIDE + x + 0.5, J0 * SIDE + y + 0.5, bj0 * SIDE + z + 0.5) > 0.3 ? 1 : 2; return A[q]; };
  const flood = (x, y, z, id) => {
    let n = 0, size = 0;
    const see = (a, b, c) => { if (a >= 0 && b >= 0 && c >= 0 && a < nx && b < ny && c < nz && is(a, b, c) === 1) { const q = a + (b + c * ny) * nx; A[q] = id; stack[n++] = q; size++; } };
    see(x, y, z);
    while (n) { const q = stack[--n], a = q % nx, b = ((q / nx) | 0) % ny, c = (q / nx / ny) | 0; see(a - 1, b, c); see(a + 1, b, c); see(a, b - 1, c); see(a, b + 1, c); see(a, b, c - 1); see(a, b, c + 1); }
    return size;
  };
  const parts = [], of = [];
  for (const m of doors) {
    const t = (m.a + m.b) / 2, u = m.at + (m.side & 1 ? -1.5 : 1.5), x = m.side < 2 ? u : t, z = m.side < 2 ? t : u;
    if (!R.faces(Math.floor(x / S), Math.floor((m.y + 0.01) / S), Math.floor(z / S)).some((f) => f.n[1] > 0.999 && Math.abs(f.v[1] - m.y) < 0.01)) say(`no landing in front of the doorway at ${x}, ${m.y}, ${z}`);
    for (let h = 0.3; h < m.h; h += 0.4) for (let o = 0.2; o < 3; o += 0.7) if (R.value(m.side < 2 ? m.at + (m.side & 1 ? -o : o) : x, m.y + h, m.side < 2 ? z : m.at + (m.side & 1 ? -o : o)) <= 0) { say(`the doorway at ${x}, ${m.y}, ${z} is blocked`); h = 99; break; }
    const p = [Math.floor(x - bi0 * SIDE), Math.floor(m.y + 1.3 - J0 * SIDE), Math.floor(z - bj0 * SIDE)], v = is(...p);
    if (v === 1) { parts.push(flood(...p, parts.length + 3)); of.push(parts.length - 1); } else of.push(v === 2 ? -1 : v - 3);
  }
  const main = parts.indexOf(Math.max(...parts));
  let lost = 0;
  doors.forEach((m, k) => { if (of[k] !== main) { lost++; say(`the doorway at ${m.a}, ${m.y}, ${m.at} (side ${m.side}) is cut off`); } });
  return { errs, faces, open, twice, doors: doors.length, floors: [...new Set(doors.map((m) => m.L))].sort((a, b) => a - b), lost, fall, main: Math.max(...parts) / parts.reduce((a, b) => a + b, 0) };
}
// is point c (in its plane) inside face f, by more than e?
function inside({ n, v }, c, e) {
  for (let i = 0; i < v.length; i += 3) {
    const j = (i + 3) % v.length, ex = v[j] - v[i], ey = v[j + 1] - v[i + 1], ez = v[j + 2] - v[i + 2], qx = c[0] - v[i], qy = c[1] - v[i + 1], qz = c[2] - v[i + 2], l = Math.hypot(ex, ey, ez);
    if (l > 1e-6 && ((ey * qz - ez * qy) * n[0] + (ez * qx - ex * qz) * n[1] + (ex * qy - ey * qx) * n[2]) / l < e) return false;
  }
  return true;
}
