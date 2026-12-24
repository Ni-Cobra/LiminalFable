// Level 0's rarer rooms, each with a logic of its own (the everyday ones are in worldgen.js).
//   nested     a room inside a room inside a room: the same room every time, a fifth smaller, its
//              ceiling lower and its doors with it, down to one a chair just fits in
//   halfwalls  a whole floor of offices whose walls stop at the chest: you see all of it, and every
//              door in it standing up on its own, and still have to walk round
import { STEP, LAYER } from './genlib.js';
import { piece } from './setpieces.js';

const round = (v) => Math.round(v / STEP) * STEP;

export const nested = {
  H: (r, lv, big) => (big >= 4 ? r.pick([5.6, 6.4, 7.2]) : big === 2 ? r.pick([4.4, 5.2]) : r.pick([3.8, 4.4])),
  gen(c, r) {
    const { W, D, base, pal } = c;
    // the biggest box clear of every vestibule, with room to walk all the way round it
    const lo = [7, 7], hi = [W - 6, D - 6];
    c.reach.forEach((v, side) => { const a = side >> 1; if (side & 1) hi[a] = Math.min(hi[a], (a ? D : W) - v); else lo[a] = Math.max(lo[a], v + 1); });
    const mid = lo.map((v, a) => ((v + hi[a]) >> 1) | 1), size = mid.map((m, a) => Math.min(m - lo[a], hi[a] - m));   // (odd: lamps keep to the ceiling grid)
    // half the size of each room, walls included: always a share of the one round it
    const share = r.pick([0.74, 0.78, 0.82]);
    const inside = (out) => {
      const list = [out];
      for (;;) {
        const next = list.at(-1).map((h) => Math.min(h - 4, Math.round(h * share)));
        if (Math.min(...next) < 5) return list;
        list.push(next);
      }
    };
    // (the outermost gives up a little if that makes the last one small enough)
    const tight = (l) => Math.min(...l.at(-1)) + (l[0] === size ? 0 : 0.1) - l.length;
    const rooms = [0, 1, 2, 3].map((k) => inside(k ? size.map((h) => h - k) : size)).sort((a, b) => tight(a) - tight(b))[0];
    const n = rooms.length;
    // Every room has a door on two opposite sides, so there is always a way on. In line, they are all on one
    // axis and you look through the lot of them; by turns, you walk a quarter round between any two.
    const first = size[0] === size[1] ? r.int(0, 1) : size[0] > size[1] ? 0 : 1, turns = r() < 0.3;
    const slope = r.pick([-2, -1, 0, 1, 1, 2]);   // risers from each room to the next one in
    const F = [base], C = [base + c.H];
    for (let k = 1; k <= n; k++) {
      F[k] = F[k - 1] + slope * STEP;
      C[k] = Math.max(F[k] + 2.2, Math.min(C[k - 1] - STEP, F[k] + round(2.2 + (c.H - 2.2) * (1 - k / n) ** 1.3)));
    }
    rooms.forEach(([hx, hz], q) => {
      const k = q + 1, wm = k & 1 ? pal.wall2 : pal.wall, fm = k & 1 ? pal.floor2 : pal.floor;
      for (let z = mid[1] - hz; z < mid[1] + hz; z++) for (let x = mid[0] - hx; x < mid[0] + hx; x++) {
        const i = c.i(x, z);
        if (x === mid[0] - hx || x === mid[0] + hx - 1 || z === mid[1] - hz || z === mid[1] + hz - 1) { c.setSolid(x, z); continue; }
        c.F[i] = F[k]; c.C[i] = C[k]; c.wm[i] = wm; c.fm[i] = fm;
      }
      const axis = turns ? (first + q) & 1 : first, h = [hx, hz], w = Math.max(1, Math.round(h[1 - axis] * 0.2));
      const f = F[k] - Math.trunc(slope / 2) * STEP, top = Math.min(C[k], F[k] + Math.max(2, round((C[k] - F[k]) * 0.8)));
      for (const e of [mid[axis] - h[axis], mid[axis] + h[axis] - 1]) for (let t = -w; t < w; t++) {
        const a = mid[1 - axis] + t, i = axis ? c.i(a, e) : c.i(e, a);
        c.F[i] = f; c.C[i] = top; c.wm[i] = wm; c.fm[i] = fm;
      }
    });
    // A lamp over the middle of every side of every ring, and two in the last room, either side of what is in it
    const lamp = (x, z, o) => c.panel(x, z, { size: [2, 2], well: 0, ...o });
    for (let k = 0; k < n; k++) {
      const out = rooms[k], inn = rooms[k + 1];
      if (!inn) break;
      for (const a of [0, 1]) for (const s of [-1, 1]) {
        // (one row wide in a narrow ring, so that it is never hard up against the wall)
        const open = out[a] - inn[a] - 1, w = open < 4 ? 1 : 2, l = w === 1 ? 4 : 2, at = [0, 0], dim = [l, l];
        dim[a] = w; at[a] = mid[a] + (s < 0 ? -out[a] + 1 : inn[a]) + ((open - w) >> 1); at[1 - a] = mid[1 - a] - (l >> 1);
        c.light(...at, ...dim, turns || a === first ? { stay: true, flick: false } : {});
        for (const t of [-1, 1]) if (r() < c.zd.lightP * 0.6) {
          at[1 - a] = mid[1 - a] + t * (inn[1 - a] - 1) - (l >> 1);
          c.light(...at, ...dim);
        }
      }
    }
    for (const s of [-2, 3]) lamp(first ? mid[0] + s : mid[0], first ? mid[1] : mid[1] + s, { stay: true, flick: false, E: 1.3 });
    // (and a grid of them in the hall round it all)
    for (let z = 4; z < D - 2; z += 10) for (let x = 4; x < W - 2; x += 10)
      if ((Math.abs(x - mid[0]) > rooms[0][0] + 1 || Math.abs(z - mid[1]) > rooms[0][1] + 1) && r() < c.zd.lightP * 0.8) lamp(x, z);
    if (r() < 0.85) {
      piece(c, 'chair', [mid[0] - 1, mid[1] - 1], [mid[0], mid[1]], [0, 1], F[n], 0.91, c.fm[c.i(...mid)]);
      for (let z = -1; z < 1; z++) for (let x = -1; x < 1; x++) c.F[c.i(mid[0] + x, mid[1] + z)] += 0.91;
    }
  },
};

export const halfwalls = {
  H: (r, lv, big) => (big >= 4 ? r.pick([3.2, 3.6, 4]) : r.pick([2.8, 3.2])),
  gen(c, r) {
    const { W, D, base, pal } = c, high = r.pick([1, 1.1]);
    const room = new Int16Array(W * D).fill(-1), rooms = [];
    const split = (x0, z0, x1, z1) => {
      const w = x1 - x0, d = z1 - z0, vert = w === d ? r() < 0.5 : w > d, len = vert ? w : d;
      if (len < 13 || (w * d < 130 && r() < 0.5)) { rooms.push([x0, z0, x1, z1]); return; }
      const cut = r.int(6, len - 7);
      // (now and then a corridor between the two halves)
      const way = len > 26 && r() < 0.6 ? r.int(3, 4) : 0, a = way ? Math.min(cut, len - way - 8) : cut;
      if (vert) { split(x0, z0, x0 + a, z1); if (way) rooms.push([x0 + a + 1, z0, x0 + a + 1 + way, z1]); split(x0 + a + 1 + (way && way + 1), z0, x1, z1); }
      else { split(x0, z0, x1, z0 + a); if (way) rooms.push([x0, z0 + a + 1, x1, z0 + a + 1 + way]); split(x0, z0 + a + 1 + (way && way + 1), x1, z1); }
    };
    split(1, 1, W, D);
    rooms.forEach(([x0, z0, x1, z1], k) => {
      const wm = r.pick([pal.wall, pal.wall, pal.wall2, LAYER.PLASTER]), fm = r() < 0.3 ? pal.floor2 : pal.floor;
      for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) { const i = c.i(x, z); room[i] = k; c.wm[i] = wm; c.fm[i] = fm; }
    });
    for (let z = 1; z < D; z++) for (let x = 1; x < W; x++) { const i = c.i(x, z); if (room[i] < 0) { c.F[i] = base + high; c.fm[i] = LAYER.PLASTER; } }
    // every stretch of wall between two rooms: { a, b, vert, s (the wall's line), lo, hi (along it) }
    const runs = new Map();
    for (const vert of [true, false]) for (let s = 2; s < (vert ? W : D) - 1; s++) for (let t = 1; t < (vert ? D : W); t++) {
      const at = (o) => (vert ? c.i(s + o, t) : c.i(t, s + o)), a = room[at(-1)], b = room[at(1)];
      if (room[at(0)] >= 0 || a < 0 || b < 0) continue;
      const key = `${a},${b}`, e = runs.get(key);
      if (e) e.hi = t; else runs.set(key, { a, b, vert, s, lo: t, hi: t });
    }
    const group = rooms.map((_, k) => k), find = (k) => { while (group[k] !== k) k = group[k]; return k; };
    for (const e of r.shuffle([...runs.values()].filter((v) => v.hi - v.lo >= 3))) {
      const a = find(e.a), b = find(e.b), len = e.hi - e.lo + 1, tree = a !== b;
      group[a] = b;
      const cells = (t0, w, f) => { for (let t = t0; t < t0 + w; t++) f(...(e.vert ? [e.s, t] : [t, e.s])); };
      const put = (t0) => (e.vert ? [[e.s, t0], [e.s, t0 + 1], [1, 0]] : [[t0, e.s], [t0 + 1, e.s], [0, 1]]);
      let t0 = r.int(e.lo + 1, e.hi - 2);
      if (tree || r() < 0.55) {
        // (a wide gap here and there: with nothing but doors nobody could get away from anything in here)
        const wide = len > 9 && r() < 0.3 ? r.int(4, 6) : 2;
        t0 = Math.min(t0, e.hi - wide);
        cells(t0, wide, (x, z) => { const i = c.i(x, z); c.F[i] = base; c.fm[i] = pal.floor; c.wm[i] = pal.wall; });
        const [p, q, front] = put(t0);
        if (wide === 2 && r() < 0.8 && !c.anyKeep(Math.min(p[0], q[0]) - 1, Math.min(p[1], q[1]) - 1, Math.max(p[0], q[0]) + 2, Math.max(p[1], q[1]) + 2)) piece(c, 'doorframe', p, q, front, base, 2.1);
      } else if (len > 5 && r() < 0.35) {
        // a door that is shut, as tall as a door has to be: just the width of it stands up out of the wall
        const [p, q] = put(t0);
        if (c.anyKeep(Math.min(p[0], q[0]) - 1, Math.min(p[1], q[1]) - 1, Math.max(p[0], q[0]) + 2, Math.max(p[1], q[1]) + 2)) continue;
        cells(t0, 2, (x, z) => {
          c.F[c.i(x, z)] = base + 2.2;
          if (e.vert) { c.dd[c.i(x - 1, z)] |= 2; c.dd[c.i(x + 1, z)] |= 1; } else { c.dd[c.i(x, z - 1)] |= 8; c.dd[c.i(x, z + 1)] |= 4; }
        });
      }
    }
    c.lightGrid(r, 8, 8, Math.max(0.8, c.zd.lightP));
  },
};
