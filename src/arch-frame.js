// Level 5's frame: the thing itself, a soft-play centre. Steel tubes in sleeves of foam on a grid of two and a half metres, every post standing on the
// one under it; decks of padded ply between them, up to four floors; black netting laced from tube to tube, and panels where somebody did not want
// it seen through; round pits of balls, in a shed far too big for it.
//
// It is planned as such things are: a pit first, then along each of its sides a wing one or two bays deep and so many floors high, a tower
// where two of them meet, all of it square. Then what a body needs: `K[L][m]` says what bay m is on floor L, `ev` / `eh` what stands on the line
// between two of them; the ways between bays are a random spanning tree and more than that, and every one of them can be gone both ways; then
// come the ones that only go down.
//
// A bay is `P` cells, one of which is the line. A body meets half a metre of something there (the cells); what is seen is the size it would be (softplay.js).
import { hash, frand } from './rng.js';
import { CELL } from './genlib.js';
import { noted } from './threshold.js';
import { plant } from './growth.js';
import { tube, pad, TINT, VINYL, STEEL } from './softplay.js';
import { slide, poles, strays, balloons, hall, coping, q2, TUBE, DOORWAY, RAIL, YELLOW, BLUE, RED, GREEN, ORANGE, FLOOR, PLY, MATS } from './arch-play.js';

export const FRAME = {};
const R = 2.6, P = 5, SLAB = .2, HEAD = 2.1;    // from one floor to the next; cells to a bay; how thick a deck is; how high the netting of the top floor goes (m)
const NONE = 0, ROOM = 1, FOOT = 2, UNDER = 3, WELL = 4, HOLE = 5, FULL = 6;
// what a line can be: nothing; the floor going on; a panel; a padded bar at the height of your ribs, and nothing over it; a hole for a slide; a stair; netting
const FREE = 0, OPEN = 1, WALL = 3, BAR = 4, PORT = 5, STAIR = 6, NET = 7;
const shut = (t) => t === WALL || t === NET;
// what goes with what: posts, beams, decks, panels one way and the other. (By 1995 nobody had thought of any others)
const SCHEMES = [
  ['yellow', 'red', 'blue', 'green', 'blue'], ['red', 'yellow', 'blue', 'yellow', 'green'], ['blue', 'yellow', 'red', 'orange', 'yellow'],
  ['green', 'yellow', 'orange', 'blue', 'green'], ['blue', 'red', 'green', 'red', 'yellow'], ['orange', 'blue', 'green', 'blue', 'yellow'],
];
const LAYERS = { red: RED, yellow: YELLOW, blue: BLUE, green: GREEN, orange: ORANGE };

FRAME.frame = {
  H: (r, lv, big) => (big >= 4 ? r.pick([10.6, 11.4, 12.2]) : big === 2 ? r.pick([8.2, 8.2, 9.2, 10.6]) : r.pick([5.4, 8, 8])),
  gen(c, r) {
    const { W, D, base, H } = c, big = c.zd.bw * c.zd.bh, floors = Math.min(4, Math.floor((H - 2.75) / R + 1e-6) + 1);
    const nx = Math.floor((W - 11) / P), nz = Math.floor((D - 11) / P), ox = 5 + ((W - 10 - nx * P) >> 1), oz = 5 + ((D - 10 - nz * P) >> 1), n = nx * nz;
    const at = (i, j) => (i < 0 || j < 0 || i >= nx || j >= nz ? -1 : i + j * nx);
    const box = (i, j) => [ox + i * P, oz + j * P, ox + i * P + P + 1, oz + j * P + P + 1];
    const kept = (i, j) => c.anyKeep(...box(i, j));
    // ---- the pits, and the wings along their sides
    const pit = new Uint8Array(n), pits = [], high = new Uint8Array(n);
    for (let t = 0, want = big >= 4 ? r.int(2, 3) : big === 2 ? r.int(1, 2) : 1; t < 60 && pits.length < want; t++) {
      const w = Math.min(nx - 2, big >= 4 ? r.int(3, 5) : r.int(2, 4)), d = Math.min(nz - 2, big >= 4 ? r.int(3, 6) : r.int(2, 4));
      const i0 = r.int(0, nx - w), j0 = r.int(0, nz - d);
      if (pits.some((q) => i0 < q.i1 + 2 && i0 + w > q.i0 - 2 && j0 < q.j1 + 2 && j0 + d > q.j0 - 2)) continue;
      const q = { i0, j0, i1: i0 + w, j1: j0 + d, deep: r() < 0.6 ? q2(r.range(1.6, 3)) : q2(r.range(0.6, 1)), level: base - 0.15 };
      let ok = true;
      for (let j = j0; j < q.j1; j++) for (let i = i0; i < q.i1; i++) if (kept(i, j)) ok = false;
      if (!ok) continue;
      // W E N S: how deep and how high. The side with most room gets the highest of them, and one side is left open to the hall
      const room = [i0, nx - q.i1, j0, nz - q.j1], order = [0, 1, 2, 3].sort((a, b) => room[b] - room[a] || a - b), wing = [];
      order.forEach((s, k) => { const deep = Math.min(room[s], k === 0 ? r.int(2, 4) : k === 3 ? (r() < .3 ? 1 : 0) : r.pick([1, 2, 2])); wing[s] = { deep, up: Math.max(1, k === 0 ? floors : floors - r.int(0, 2)) }; });
      const tower = r() < .5;
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
        const u = i < i0 ? 0 : i >= q.i1 ? 1 : -1, v = j < j0 ? 2 : j >= q.j1 ? 3 : -1, a = u === 0 ? i0 - i : i - q.i1 + 1, b = v === 2 ? j0 - j : j - q.j1 + 1;
        const A = u >= 0 && a <= wing[u].deep ? wing[u].up : 0, C = v >= 0 && b <= wing[v].deep ? wing[v].up : 0;
        const h = u >= 0 && v >= 0 ? (A && C ? (tower ? Math.min(floors, Math.max(A, C) + 1) : Math.min(A, C)) : 0) : Math.max(A, C);
        high[at(i, j)] = Math.max(high[at(i, j)], h);
      }
      for (let j = j0; j < q.j1; j++) for (let i = i0; i < q.i1; i++) pit[at(i, j)] = pits.length + 1;
      pits.push(q);
    }
    // more of it, in blocks by themselves, until most of the hall is taken
    for (let t = 0, taken = high.reduce((s, h) => s + (h > 0), 0) + pit.reduce((s, h) => s + (h > 0), 0); t < 90 && taken < .6 * n; t++) {
      const w = r.int(2, 4), d = r.int(3, 6), turn = r() < .5, a = turn ? d : w, b = turn ? w : d, i0 = r.int(0, Math.max(0, nx - a)), j0 = r.int(0, Math.max(0, nz - b)), h = r.int(Math.min(2, floors), floors);
      let ok = i0 + a <= nx && j0 + b <= nz;
      for (let j = j0 - 1; j <= j0 + b && ok; j++) for (let i = i0 - 1; i <= i0 + a; i++) if (at(i, j) >= 0 && (high[at(i, j)] || pit[at(i, j)])) { ok = false; break; }
      if (!ok) continue;
      for (let j = j0; j < j0 + b; j++) for (let i = i0; i < i0 + a; i++) high[at(i, j)] = Math.max(1, h - (h > 2 && (turn ? i - i0 : j - j0) < 2 ? 1 : 0));   // (lower at one end)
      taken += a * b;
    }
    // (a hall with no room for a pit has a block of it all the same, a passage right round it)
    if (!high.some((h) => h)) for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) high[at(i, j)] = i > 1 && i < nx - 2 ? floors : Math.max(1, floors - 1);
    // (now and then a tree stands in one of them, out of the balls and up past every floor there is)
    let tree = null;
    if (H > 7.5 && r() < 0.3) for (const q of pits) if (!tree && q.i1 - q.i0 > 3 && q.j1 - q.j0 > 3) tree = [ox + ((q.i0 + q.i1) >> 1) * P + 1 - r.int(0, 3), oz + ((q.j0 + q.j1) >> 1) * P + 1 - r.int(0, 3)];
    const K = Array.from({ length: floors }, () => new Uint8Array(n));
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const m = at(i, j); if (!pit[m] && !kept(i, j)) for (let L = 0; L < high[m]; L++) K[L][m] = ROOM; }
    // (a bit of the hall shut in on all sides is a room too)
    const out0 = new Uint8Array(n), H0 = [];
    for (let m = 0; m < n; m++) { const i = m % nx, j = (m / nx) | 0; if (!K[0][m] && !pit[m] && (!i || !j || i === nx - 1 || j === nz - 1)) { out0[m] = 1; H0.push(m); } }
    while (H0.length) { const m = H0.pop(), i = m % nx, j = (m / nx) | 0; for (const q of [at(i - 1, j), at(i + 1, j), at(i, j - 1), at(i, j + 1)]) if (q >= 0 && !out0[q] && !K[0][q] && !pit[q]) { out0[q] = 1; H0.push(q); } }
    for (let m = 0; m < n; m++) if (!out0[m] && !K[0][m] && !pit[m]) K[0][m] = ROOM;
    // ---- stairs: from the bay they begin in, over the line, into the next, which has nothing under it
    const stairs = [], go = (m, d) => { const i = m % nx, j = (m / nx) | 0; return at(i + [1, -1, 0, 0][d], j + [0, 0, 1, -1][d]); };
    for (let L = 0; L < floors - 1; L++) {
      let up = 0;
      for (let m = 0; m < n; m++) if (K[L + 1][m]) up++;
      const all = [];
      for (let m = 0; m < n; m++) for (let d = 0; d < 4; d++) all.push([m, d]);
      r.shuffle(all);
      let want = Math.max(1, Math.round(up / 11));
      for (const [m, d] of all) {
        if (!want) break;
        const q = go(m, d), back = go(m, d ^ 1);
        if (q < 0 || K[L][m] !== ROOM || K[L][q] !== ROOM || K[L + 1][m] !== ROOM || K[L + 1][q] !== ROOM) continue;
        if (back < 0 || K[L][back] !== ROOM) continue;   // (somewhere to come to it from)
        if (stairs.some((s) => s.L === L - 1 && (s.q === m || s.q === q))) continue;   // (another one comes up here)
        K[L][m] = FOOT; K[L][q] = UNDER; K[L + 1][m] = WELL;
        stairs.push({ L, m, q, d }); want--;
      }
    }
    for (let L = 1; L < floors; L++) for (let m = 0; m < n; m++) if (K[L][m] === ROOM && K[L - 1][m] === ROOM && !stairs.some((s) => s.L === L - 1 && s.q === m) && r() < 0.06) K[L][m] = HOLE;
    // ---- what can be got to at all; what cannot is shut off
    const node = (L, m) => m >= 0 && (K[L][m] === ROOM || K[L][m] === FOOT), id = (L, m) => m + L * n;
    const climbs = new Map();
    for (const s of stairs) { climbs.set(id(s.L, s.m), id(s.L + 1, s.q)); climbs.set(id(s.L + 1, s.q), id(s.L, s.m)); }
    // (two bays with steps in them side by side: their floors need not meet anywhere)
    const steps = new Set(climbs.keys()), meets = (L, m, q) => !(steps.has(id(L, m)) && steps.has(id(L, q)));
    const outside = (m, d) => { const q = go(m, d); return q < 0 || (!K[0][q] && !pit[q]); };
    const seen = new Uint8Array(n * floors), Q = [];
    for (let m = 0; m < n; m++) if (node(0, m) && [0, 1, 2, 3].some((d) => outside(m, d))) { seen[m] = 1; Q.push(m); }
    while (Q.length) {
      const a = Q.pop(), L = (a / n) | 0, m = a % n, up = climbs.get(a);
      if (up !== undefined && !seen[up]) { seen[up] = 1; Q.push(up); }
      for (let d = 0; d < 4; d++) { const q = go(m, d); if (node(L, q) && !seen[id(L, q)] && meets(L, m, q) && !stairs.some((s) => s.L === L && ((s.m === m && s.d === d) || (s.m === q && s.d === (d ^ 1))))) { seen[id(L, q)] = 1; Q.push(id(L, q)); } }
    }
    for (let L = 0; L < floors; L++) for (let m = 0; m < n; m++) if (node(L, m) && !seen[id(L, m)]) K[L][m] = FULL;
    // ---- the lines between them
    const line = (m, d) => { const i = m % nx, j = (m / nx) | 0; return d < 2 ? { v: 1, k: i + (d === 0 ? 1 : 0) + j * (nx + 1) } : { v: 0, k: i + (j + (d === 2 ? 1 : 0)) * nx }; };
    const ev = Array.from({ length: floors }, () => new Uint8Array((nx + 1) * nz)), eh = Array.from({ length: floors }, () => new Uint8Array(nx * (nz + 1)));
    const setE = (L, m, d, t) => { const e = line(m, d); (e.v ? ev : eh)[L][e.k] = t; };
    const getE = (L, m, d) => { const e = line(m, d); return (e.v ? ev : eh)[L][e.k]; };
    const uf = new Int32Array(n * floors + 1).map((_, k) => k), find = (a) => { while (uf[a] !== a) a = uf[a] = uf[uf[a]]; return a; };
    const join = (a, b) => { const x = find(a), y = find(b); if (x === y) return false; uf[x] = y; return true; };
    const HALL = n * floors, list = [];
    for (const s of stairs) if (K[s.L][s.m] === FOOT) join(id(s.L, s.m), id(s.L + 1, s.q));
    for (let L = 0; L < floors; L++) for (let m = 0; m < n; m++) for (let d = 0; d < 4; d++) if (K[L][m]) {
      const q = go(m, d), other = q < 0 ? NONE : K[L][q];
      if (other && d & 1) continue;   // (each line once)
      list.push([L, m, d, q, other]);
    }
    r.shuffle(list);
    for (const [L, m, d, q, other] of list) {
      const a = node(L, m), full = K[L][m] === FULL || other === FULL || K[L][m] === UNDER || other === UNDER;
      let t = WALL;   // (nobody is to see that there is nothing behind it)
      if (full) t = WALL;
      else if (other) {
        const b = node(L, q);
        if (a && b && !meets(L, m, q)) t = r() < 0.7 ? NET : WALL;
        else if (a && b) t = join(id(L, m), id(L, q)) || r() < 0.42 ? OPEN : r() < 0.62 ? NET : WALL;
        else if ((K[L][m] === HOLE && b) || (other === HOLE && a)) t = OPEN;
        else t = r() < 0.85 ? NET : WALL;
      } else if (a && !L) {
        const wet = q >= 0 && pit[q];
        if (wet) t = r() < 0.55 ? OPEN : r() < 0.6 ? BAR : NET;
        else t = join(m, HALL) || r() < 0.25 ? OPEN : r() < 0.75 ? NET : WALL;
      } else if (a) t = q >= 0 && pit[q] && r() < 0.24 ? (r() < 0.6 ? OPEN : BAR) : r() < 0.8 ? NET : WALL;   // (OPEN: the floor just ends, over the balls)
      else if (L) t = NET;
      setE(L, m, d, t);
    }
    // (from half way up a stair a bar beside it is only a step)
    for (const s of stairs) if (K[s.L][s.m] === FOOT) { for (let d = 0; d < 4; d++) if (getE(s.L, s.m, d) === BAR) setE(s.L, s.m, d, NET); setE(s.L, s.m, s.d, STAIR); setE(s.L + 1, s.m, s.d, FREE); }
    // (round a pit where there is nothing of the frame: a wall as high as your ribs, and ways in)
    for (let m = 0; m < n; m++) if (pit[m]) for (let d = 0; d < 4; d++) { const q = go(m, d); if (q < 0 || (!pit[q] && !K[0][q])) setE(0, m, d, r() < 0.6 ? BAR : OPEN); }
    // ---- slides, out over the balls
    const rim = TUBE + 0.31, chutes = [];
    for (const [L, m, d, q] of list) {
      if (!L || q < 0 || !pit[q] || K[L][m] !== ROOM) continue;
      if (r() > 0.62 || getE(L, m, d) === OPEN || stairs.some((s) => s.L === L - 1 && s.q === m)) continue;
      if (chutes.length >= 2 + big * 2 || chutes.some((s) => s.m === m && s.d === d)) continue;   // (one hole over another would stop it up)
      const b = pits[pit[q] - 1], i = m % nx, j = (m / nx) | 0, dx = [1, -1, 0, 0][d], dz = [0, 0, 1, -1][d];
      const mx = (c.gx0 + ox + i * P + (d === 0 ? P + 1 : d === 1 ? 0 : 3)) * CELL, mz = (c.gz0 + oz + j * P + (d === 2 ? P + 1 : d === 3 ? 0 : 3)) * CELL;
      const x0 = (c.gx0 + ox + b.i0 * P + 1) * CELL + rim, x1 = (c.gx0 + ox + b.i1 * P) * CELL - rim, z0 = (c.gz0 + oz + b.j0 * P + 1) * CELL + rim, z1 = (c.gz0 + oz + b.j1 * P) * CELL - rim;
      const round = r() < 0.62;
      // (the first metre is still in the doorway of it)
      const ok = (x, z) => ((x - mx) * dx + (z - mz) * dz < rim + 0.1 && Math.abs((x - mx) * dz + (z - mz) * dx) < 0.05) || (x > x0 && x < x1 && z > z0 && z < z1 && (!tree || Math.hypot(x / CELL - c.gx0 - tree[0], z / CELL - c.gz0 - tree[1]) > 2.8));
      chutes.push({ L, m, d, go: () => slide(c, r, mx - dx * 0.5, base + L * R + 0.1, mz - dz * 0.5, dx, dz, b.level + 0.42, ok, { tube: round, lead: 1.5, steep: round ? undefined : r.range(0.4, 0.5), clear: true, rims: [.155, .3] }) });
      setE(L, m, d, PORT);
      // (and nothing open right under it, or there would be more spaces in the line than a cell can have)
      for (let k = 0; k < L; k++) if (!shut(getE(k, m, d)) && getE(k, m, d) !== PORT && floors > 3) setE(k, m, d, k ? NET : BAR);
    }
    // ---- a way out of every pit
    for (let k = 0; k < pits.length; k++) {
      const b = pits[k], side = [];
      let out = 0;
      for (let j = b.j0; j < b.j1; j++) for (let i = b.i0; i < b.i1; i++) for (let d = 0; d < 4; d++) {
        const m = at(i, j), q = go(m, d);
        if (q >= 0 && pit[q]) continue;
        if (q >= 0 && K[0][q] && !node(0, q)) continue;
        if (getE(0, m, d) === OPEN) out++; else side.push([m, d]);
      }
      r.shuffle(side);
      for (let e = 0; out < 2 && e < side.length; e++) { setE(0, side[e][0], side[e][1], OPEN); out++; }
    }
    // ---- cells
    const one = r() < 0.12 ? r.pick(['red', 'yellow', 'blue', 'green', 'orange']) : null, scheme = one ? SCHEMES[0].map(() => one) : r.pick(SCHEMES), [post, beam, deck, wall1, wall2] = scheme, F = LAYERS[deck], M = LAYERS[wall1];
    const under = new Map(stairs.map((s) => [id(s.L + 1, s.q), s])), foot = new Map(stairs.map((s) => [id(s.L, s.m), s]));
    const RUN = 6, riser = R / RUN;
    // the height of a stair over its foot, u cells along it (0..3 in the first bay, 4 on the line, 5.. in the next)
    const tread = (u) => Math.max(0, Math.min(RUN, u - 1)) * riser;
    const along = (s, lx, lz) => { const v = s.d < 2 ? lx - 1 : lz - 1; return s.d & 1 ? 3 - v : v; };
    // what floor L is like in a cell: null for solid, or { f: floor (null: none), hi }; one for the body, and one for the eye (`e`)
    const inner = (L, m, lx, lz) => {
      const k = m < 0 ? NONE : K[L][m];
      if (k === NONE || k === WELL || k === HOLE) return { f: null };
      if (k === UNDER || k === FULL) return null;
      let f = L * R;
      const s = k === FOOT ? foot.get(id(L, m)) : under.get(id(L, m));
      if (s && K[s.L][s.m] === FOOT) f = s.L * R + tread(k === FOOT ? along(s, lx, lz) : 5 + along(s, lx, lz));
      return { f };
    };
    const edge = (L, a, b, t, u, eye) => {
      const f = L * R;
      if (t === FREE) return { f: null, well: (a >= 0 && K[L][a]) || (b >= 0 && K[L][b]) };
      if (t === WALL) return null;
      if (t === NET) return eye ? { f } : null;
      if (t === BAR) return { f: eye ? f : f + RAIL };
      if (t === PORT) return u > 0 && u < 3 ? { f, hi: f + DOORWAY } : null;
      if (t === STAIR) return { f: f + tread(4) };
      return { f };
    };
    const water = (q, p) => { c.F[q] = base - p.deep; c.fm[q] = FLOOR; c.wm[q] = LAYERS[wall2]; c.bal[q] = p.level; };
    const build = (x, z) => {
      const i = Math.floor((x - ox) / P), j = Math.floor((z - oz) / P), lx = (x - ox) % P, lz = (z - oz) % P, q = c.i(x, z);
      const A = lx ? at(i, j) : at(i - 1, j), C2 = lx ? at(i, j - 1) : at(i, j), here = at(i, j);
      let S, frame = true;
      if (lx && lz) {
        if (pit[here]) { water(q, pits[pit[here] - 1]); return; }
        frame = here >= 0 && K[0][here] > 0;
        S = (L) => inner(L, here, lx, lz);
      } else if (lx || lz) {
        const a = lz ? A : C2, b = here;   // the bays either side of the line (a: west or north of it)
        if (a >= 0 && b >= 0 && pit[a] && pit[a] === pit[b]) { water(q, pits[pit[a] - 1]); return; }
        const E = lz ? ev : eh, k = lz ? i + j * (nx + 1) : i + j * nx;
        if ((lz && j >= nz) || (lx && i >= nx)) return;
        frame = (a >= 0 && K[0][a] > 0) || (b >= 0 && K[0][b] > 0);
        S = (L, eye) => (L && !frame ? { f: null } : edge(L, a, b, E[L][k], (lz || lx) - 1, eye));
      } else {
        const four = [at(i - 1, j - 1), here, at(i - 1, j), at(i, j - 1)];
        if (four.every((m) => m >= 0 && pit[m] && pit[m] === pit[four[0]])) { water(q, pits[pit[here] - 1]); return; }
        frame = four.some((m) => m >= 0 && K[0][m]);
        const low = !frame && [[-1, 0, 0], [0, 0, 0], [-1, 0, 1], [0, 0, 1]].some(([a, , v]) => (v ? j + a >= 0 && j + a < nz && ev[0][i + (j + a) * (nx + 1)] === BAR : i + a >= 0 && i + a < nx && eh[0][i + a + j * nx] === BAR));
        S = (L, eye) => (four.some((m) => m >= 0 && K[L][m]) ? (eye ? { f: L * R } : null) : { f: low && !L ? (eye ? 0 : RAIL) : null });
      }
      const column = (eye) => {
        const spec = [], out = [];
        let any = false;
        for (let L = 0; L < floors; L++) { const s = S(L, eye); spec.push(s); if (!s || s.f !== null || s.well) any = true; }
        if (!any) return null;   // (the hall's own floor)
        for (let L = 0; L < floors; L++) {
          const s = spec[L];
          if (!s) continue;
          const next = spec[L + 1], lid = L < floors - 1 && (!next || next.f !== null), lo = s.f === null ? L * R : s.f;
          let hi = L === floors - 1 ? H : lid ? (L + 1) * R - SLAB : (L + 1) * R;
          if (s.hi !== undefined) hi = Math.min(hi, s.hi);
          if (hi - lo < 0.25) continue;
          const l = out[out.length - 1];
          if (l && l[1] >= lo - 1e-6) l[1] = hi;
          else out.push([lo, hi, { f: L || lo ? F : frame ? MATS : c.pal.floor, w: M, c: PLY }]);
        }
        while (out.length > 4) out.shift();
        return out.map(([lo, hi, m]) => [base + lo, base + hi, hi > H - 0.01 ? { ...m, c: c.pal.ceil } : m]);
      };
      const met = column(false), eye = column(true);
      if (!met && !eye) return;
      c.column(x, z, met || []);
      if (JSON.stringify(met) !== JSON.stringify(eye)) c.seem(x, z, eye || []); else c.thin?.delete(q);
      if (frame) c.hush(x, z, base);
    };
    for (let z = oz; z <= oz + nz * P; z++) for (let x = ox; x <= ox + nx * P; x++) build(x, z);
    if (tree) plant(c, r, ...tree, { form: 'broad', near: 1, R: r.range(2.2, 2.9), h: Math.min(H - 1.2, r.range(4.6, 6.4)), thick: true });
    // ---- the slides, out of their holes, when everything they might run into is there. One that finds no way down leaves no hole: there is a panel there after all
    for (const s of chutes) if (!s.go()) {
      setE(s.L, s.m, s.d, WALL);
      const i = s.m % nx, j = (s.m / nx) | 0;
      for (let t = 1; t < P; t++) build(ox + (s.d === 0 ? i * P + P : s.d === 1 ? i * P : i * P + t), oz + (s.d === 2 ? j * P + P : s.d === 3 ? j * P : j * P + t));
    }
    for (const s of c.slides) poles(c, s);
    put(c, { nx, nz, ox, oz, floors, K, ev, eh, at, stairs, tread, under, id }, { post, beam, deck, wall1, wall2 });
    coping(c, base, TINT[beam]);
    hall(c, r, { step: r.pick([9, 10, 11]), E: 1.05 });
    strays(c, r);
    if (r() < 0.5) balloons(c, r, W / 2, D / 2, 5 * big, W / 3, 0.1);
  },
};

// ------------------------------------------------------------------------------------------
// What is seen of it. The posts stand in the middle of the cells where the lines cross
// ------------------------------------------------------------------------------------------
function put(c, G, hue) {
  const { nx, nz, ox, oz, floors, K, ev, eh, at, stairs, tread, under, id } = G, { base } = c;
  const X = (i) => (c.gx0 + ox + i * P + .5) * CELL, Z = (j) => (c.gz0 + oz + j * P + .5) * CELL, Y = (L) => base + L * R, S = P * CELL, T = Object.fromEntries(Object.entries(hue).map(([k, v]) => [k, TINT[v]]));
  const has = (L, m) => L < floors && m >= 0 && K[L][m] > 0, floored = (L, m) => has(L, m) && K[L][m] !== WELL && K[L][m] !== HOLE;
  const panel = (i, j, L) => (hash(c.zd.seed, i >> 1, j >> 1, L + 40) & 1 ? T.wall1 : T.wall2);
  const climb = new Map(stairs.filter((s) => K[s.L][s.m] === FOOT).map((s) => [id(s.L, s.m), s]));
  // ---- posts: a tube, foam over it from joint to joint, the clamps bare
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const four = [at(i - 1, j - 1), at(i, j - 1), at(i - 1, j), at(i, j)], x = X(i), z = Z(j);
    let top = 0;
    for (let L = 0; L < floors; L++) if (four.some((m) => has(L, m))) top = L + 1;
    if (top) {
      const y1 = Y(top - 1) + HEAD + .1;
      tube(c, [x, base, z], [x, y1, z], .03, TINT.grey, { n: 6, skin: STEEL, ends: 1 });
      for (let L = 0; L < top; L++) tube(c, [x, Y(L) + (L ? .1 : .012), z], [x, L === top - 1 ? y1 - .13 : Y(L + 1) - .24, z], .08, T.post, { ends: 1, foot: 1 });
    } else if ((j > 0 && ev[0][i + (j - 1) * (nx + 1)] === BAR) || (j < nz && ev[0][i + j * (nx + 1)] === BAR) || (i > 0 && eh[0][i - 1 + j * nx] === BAR) || (i < nx && eh[0][i + j * nx] === BAR)) tube(c, [x, base, z], [x, base + RAIL + .06, z], .09, T.post, { ends: 1 });
  }
  // ---- what stands on the lines
  for (let L = 0; L < floors; L++) for (const v of [1, 0]) for (let j = 0; j < nz + (v ? 0 : 1); j++) for (let i = 0; i < nx + (v ? 1 : 0); i++) {
    const t = (v ? ev : eh)[L][i + j * (v ? nx + 1 : nx)], a = v ? at(i - 1, j) : at(i, j - 1), b = at(i, j), A = has(L, a), C = has(L, b);
    // (s, d: how far along the line from its first post, and across it)
    const p = (s, y, d = 0) => (v ? [X(i) + d, y, Z(j) + s] : [X(i) + s, y, Z(j) + d]), y = Y(L), slab = (s0, s1, y0, y1, d, tint, o) => pad(c, p(s0, y0, -d), p(s1, y1, d), tint, o);
    if (!A && !C) { if (!L && t === BAR) { slab(.115, S - .115, y + .01, y + RAIL - .1, .05, panel(i, j, 0), { quilt: 1.1, foot: 1 }); tube(c, p(.02, y + RAIL - .07), p(S - .02, y + RAIL - .07), .085, T.beam); } continue; }
    const fa = floored(L, a), fb = floored(L, b), up = has(L + 1, a) || has(L + 1, b);
    // the beam under the edge of the deck (on the ground there is none: it is bolted down), and where nothing is over it, one along the top
    if (L && t !== STAIR) tube(c, p(.03, y - .1 - (fa && fb ? .09 : 0)), p(S - .03, y - .1 - (fa && fb ? .09 : 0)), fa && fb ? .075 : .1, T.beam, fa && fb ? { n: 6 } : {});
    if (!up) tube(c, p(.03, y + HEAD), p(S - .03, y + HEAD), .075, T.beam);
    const lid = up ? y + R - .28 : y + HEAD - .07, foot = y + (L ? .012 : .035);
    if (t === WALL) slab(.115, S - .115, foot, lid, .04, panel(i, j, L), { quilt: 1.15, foot: 1 });
    else if (t === NET) {
      c.props.push({ name: 'net', x: c.gx0 + ox + i * P + (v ? 0 : .5), z: c.gz0 + oz + j * P + (v ? .5 : 0), w: v ? 1 : P, d: v ? P : 1, yaw: v ? Math.PI / 2 : 0, y: foot, h: lid - foot });
      if (!A || !C) tube(c, p(.05, y + 1.04), p(S - .05, y + 1.04), .045, T.beam, { n: 6 });
    } else if (t === BAR) {
      slab(.115, S - .115, foot, y + RAIL - .1, .05, panel(i, j, L), { quilt: 1.1, foot: 1 }); tube(c, p(.03, y + RAIL - .07), p(S - .03, y + RAIL - .07), .085, T.beam);
    } else if (t === PORT) {
      const q0 = p(.1, foot, -.04), q1 = p(S - .1, lid, .04);
      c.built.push({ k: 'port', p: q0, q: q1, ax: v ? 0 : 2, at: [(v ? Z(j) : X(i)) + S / 2, y + .1 + TUBE], r: TUBE + .06, tint: panel(i, j, L), skin: VINYL });
    }
  }
  // ---- the decks
  for (let L = 0; L < floors; L++) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const m = at(i, j), y = Y(L), s = under.get(id(L, m)), on = s && climb.has(id(s.L, s.m)) ? s : null;
    if (climb.has(id(L, m))) steps(c, climb.get(id(L, m)), X(i), Z(j), y, tread, T);
    if (!floored(L, m)) continue;
    // as far as the middle of the line, or past it where the floor just ends there
    const far = (d, u = i) => { const q = [at(u + 1, j + row), at(u - 1, j + row), at(u, j + 1), at(u, j - 1)][d], e = d < 2 ? ev[L][u + (d ? 0 : 1) + (j + row) * (nx + 1)] : eh[L][u + (j + (d === 2 ? 1 : 0)) * nx]; return floored(L, q) ? 0 : !L || e === OPEN ? .25 : .02; };
    let row = 0;
    const x0 = X(i) - far(1), x1 = X(i + 1) + far(0), z0 = Z(j) - far(3), z1 = Z(j + 1) + far(2);
    // (what goes past the line in front or behind is a strip of its own, and stops short of a deck beside it that comes past its own line there)
    const lay = (f) => { f(x0, x1, Z(j), Z(j + 1)); for (const [d, a, b, e] of [[3, z0, Z(j), -1], [2, Z(j + 1), z1, 1]]) if (far(d)) { const l = floored(L, at(i - 1, j + e)), r = floored(L, at(i + 1, j + e)); row = e; const p = l ? X(i) + far(0, i - 1) : x0, q = r ? X(i + 1) - far(1, i + 1) : x1; row = 0; f(p, q, a, b); } };
    if (!L) { lay((a, b, d, e) => pad(c, [a, y, d], [b, y + .03, e], (i + j) & 1 ? T.deck : T.wall2, { quilt: 1.25, ch: 0, hide: 4 | (far(1) ? 0 : 1) | (far(0) ? 0 : 2) | (far(3) ? 0 : 16) | (far(2) ? 0 : 32) })); continue; }
    if (on) continue;
    lay((a, b, d, e) => pad(c, [a, y - .14, d], [b, y, e], T.deck, { quilt: 1.25, ch: 0, hide: 55 }));   // (its edges are in the foam of the beams)
    lay((a, b, d, e) => pad(c, [a, y - SLAB, d], [b, y - .14, e], [.62, .62, .62], { ch: 0, skin: PLY, hide: 59 }));
    [[X(i + 1), 0], [X(i), 1], [Z(j + 1), 2], [Z(j), 3]].forEach(([w, d]) => { if (far(d) < .1) return; const o = w + (d & 1 ? -.25 : .25); d < 2 ? tube(c, [o, y - .1, z0], [o, y - .1, z1], .1, T.beam, { ends: 1 }) : tube(c, [x0, y - .1, o], [x1, y - .1, o], .1, T.beam, { ends: 1 }); });
    // a lamp on the underside of some of them, in a cage
    if (frand(c.zd.seed, m, L, 71) < .2 && K[L - 1][m] === ROOM) {
      const x = X(i) + S / 2, z = Z(j) + S / 2, col = frand(c.zd.seed, m, L, 72) < .6 ? 1 : 0, g = c.cfg.lightCols[col];
      c.light(ox + i * P + 2, oz + j * P + 2, 1, 1, { ghost: true, y: y - SLAB - .1, E: .45, col });
      pad(c, [x - .13, y - SLAB - .07, z - .13], [x + .13, y - SLAB, z + .13], [1, 1, 1], { ch: .03, glow: g.map((q) => q * 2.2) });
      for (const e of [-1, 1]) pad(c, [x - .16, y - SLAB - .09, z + e * .08 - .008], [x + .16, y - SLAB - .07, z + e * .08 + .008], TINT.grey, { ch: 0, skin: STEEL });
    }
  }
}
// a stair: blocks of foam, each as high as your knee, every one in its own skin
function steps(c, s, x, z, y, tread, T) {
  const S = P * CELL, [dx, dz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][s.d], ox = s.d === 1 ? x + S : x, oz = s.d === 3 ? z + S : z;   // (from the line behind it)
  const at = (u, v) => [ox + dx * u + Math.abs(dz) * v, oz + dz * u + Math.abs(dx) * v];
  const block = (u0, u1, h, tint) => { const a = at(u0, .06), b = at(u1, S - .06); pad(c, [Math.min(a[0], b[0]), y + .01, Math.min(a[1], b[1])], [Math.max(a[0], b[0]), y + h, Math.max(a[1], b[1])], tint, { ch: .05, hide: 4 }); };
  for (let u = 2; u < 7; u++) block(.25 + u * CELL + .004, .75 + u * CELL - .004, tread(u), u & 1 ? T.post : T.beam);
  block(.25 + 7 * CELL + .004, 2 * S, tread(7), T.deck);
}
FRAME.frame.gen = noted(FRAME.frame.gen);
