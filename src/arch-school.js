// Level 5's school: long corridors with pegs and lockers no higher than your waist, and off them classrooms, desks and chairs for people a
// metre high all facing a board somebody has wiped. And in the middle of it, where there would be a yard, a pit of balls a floor
// down: the corridor and the rooms round it have windows on it, in one place the floor just ends over it, and a stair goes down by the wall to
// the corridor along its edge and to the rooms under the classrooms.
//
// There is nothing to read, nowhere: not on the boards, not on the clocks, not on the globe.
import { piece } from './setpieces.js';
import { CELL, STEP, LAYER } from './genlib.js';
import { noted } from './threshold.js';
import { coping, tintOf, DOORWAY, slide, strays, balloons, toy, colours, q2, KIT, MURAL, LINO, TILES, PLY, FLOOR, PAINT, PARTY, MATS, ROADS, WET, FELT, RED, BLUE, GREEN, YELLOW, ORANGE } from './arch-play.js';

export const SCHOOL = {};
const DOWN = 2.6, UNDER = 2.2;     // how far down the floor below is, and how high it is under the rooms (m)
const PLASTER = LAYER.PLASTER;
const WAY = [[-1, 0], [1, 0], [0, -1], [0, 1]];

// Which space of a cell has its floor at y (-1: none), and that space
const space = (c, i, y) => { if (Math.abs(c.F[i] - y) < .01) return 0; if (c.decks) for (let k = 0; k < c.decks.length; k++) if (Math.abs(c.decks[k].F[i] - y) < .01) return k + 1; return -1; };
const of = (c, k) => (k ? c.decks[k - 1] : c);
const closed = (c, x, z, y) => x <= 0 || z <= 0 || x >= c.W || z >= c.D || (space(c, c.i(x, z), y) < 0 && !(c.F[c.i(x, z)] < y + 1.5 && c.C[c.i(x, z)] > y + .2) && !(c.decks && c.decks[0].F[c.i(x, z)] < y + 1.5 && c.decks[0].C[c.i(x, z)] > y + .2));

// Stand something on the floor at y, on whichever storey that is; front towards side s. clear: cells round it that have to be bare floor
function put(c, taken, name, x, z, s, y, clear = 0, wall = false) {
  const [across, deep, h] = KIT[name], w = s < 2 ? deep : across, d = s < 2 ? across : deep, back = s ^ 1;
  if (wall) for (let t = 0; t < across; t++) { const u = s === 0 ? x + w : s === 1 ? x - 1 : x + t, v = s === 2 ? z + d : s === 3 ? z - 1 : z + t; if (!closed(c, u, v, y)) return false; }
  for (let v = z - clear; v < z + d + clear; v++) for (let u = x - clear; u < x + w + clear; u++) {
    const off = back === 0 ? x - u : back === 1 ? u - x - w + 1 : back === 2 ? z - v : v - z - d + 1;
    if (wall && off > 0) continue;
    if (u < 1 || v < 1 || u >= c.W || v >= c.D) { if (u >= x && v >= z && u < x + w && v < z + d) return false; continue; }
    const i = c.i(u, v), inside = u >= x && v >= z && u < x + w && v < z + d;
    if (inside ? space(c, i, y) < 0 || c.keep[i] || taken[i] || (c.bal && c.bal[i] > y + h - .05) : taken[i] === 1 && !wall) return false;
  }
  const S = of(c, space(c, c.i(x, z), y)), f = S.fm[c.i(x, z)];
  piece(c, name, [x, z], [x + w - 1, z + d - 1], WAY[s], y, h, f);
  for (let v = z; v < z + d; v++) for (let u = x; u < x + w; u++) { const i = c.i(u, v); of(c, space(c, i, y)).F[i] += h; taken[i] = 1; }
  return true;
}
// On the wall behind the cells from (x, z) on, n of them along it, that wall being on side s of them: a board, a clock, a painting
const onWall = (c, x, z, n, s) => { const X = c.gx0 + x, Z = c.gz0 + z; return { x: X, z: Z, w: s < 2 ? 1 : n, d: s < 2 ? n : 1, yaw: [Math.PI / 2, -Math.PI / 2, 0, Math.PI][s] }; };
function sheet(c, r, x, z, n, s, off, y, w, h, o) {
  // (its left end, seen from the room, `off` metres in)
  const [nx, nz] = [-WAY[s][0], -WAY[s][1]], ux = nz, uz = -nx, len = n * CELL, px = (c.gx0 + x + (s === 1 ? 1 : 0)) * CELL, pz = (c.gz0 + z + (s === 3 ? 1 : 0)) * CELL;
  const x0 = px + (ux < 0 ? len : 0) + ux * off + nx * o.out, z0 = pz + (uz < 0 ? len : 0) + uz * off + nz * o.out;
  c.grown.push({ k: 'sheet', x: x0, y, z: z0, ux, uz, nx, nz, w, h, seed: r.int(0, 1e9), ...o });
}
function board(c, r, x, z, n, s, y) {
  const w = n * CELL - .1, h = 1.15;
  c.props.push({ name: 'board', ...onWall(c, x, z, n, s), y, h });
  sheet(c, r, x, z, n, s, .05, y + .76, w, h - .02, { out: .037, chalk: true });
}
const clock = (c, x, z, s, y) => c.props.push({ name: 'blindclock', ...onWall(c, x, z, 1, s), y, h: 0 });

// ------------------------------------------------------------------------------------------
SCHOOL.school = {
  H: (r) => r.pick([3.4, 3.6, 3.8]),
  gen(c, r) {
    const { W, D, base, H } = c, hue = colours(r), taken = new Uint8Array(W * D);
    // u runs along the corridors, v across them
    const turned = W > D ? false : D > W ? true : r() < .5, U = turned ? D : W, V = turned ? W : D, at = (u, v) => (turned ? [v, u] : [u, v]), I = (u, v) => (turned ? v + u * W : u + v * W);
    const side = (s) => (turned ? s ^ 2 : s);   // (0 and 1: towards less and more u)
    const kept = (u0, v0, u1, v1) => (turned ? c.anyKeep(v0, u0, v1, u1) : c.anyKeep(u0, v0, u1, v1));
    c.fm.fill(LINO); c.wm.fill(PAINT); c.cm.fill(TILES);
    const doors = [], rooms = [], wells = [], halls = [], w2 = r.pick([5, 5, 6]);
    const solid = (u, v) => c.setSolid(...at(u, v)), open = (u, v, lo, hi, f = LINO) => { const [x, z] = at(u, v); c.single(x, z, base + lo, base + hi); const i = c.i(x, z); c.fm[i] = f; c.wm[i] = PAINT; c.cm[i] = PLASTER; };
    for (let b = 0; b < V / 48; b++) {
      const v0 = b * 48, s0 = v0 + r.int(19, 48 - 20 - w2), s1 = s0 + w2;
      if (b) for (let u = 1; u < U; u++) solid(u, v0);
      for (let u = 1; u < U; u++) { solid(u, s0 - 1); solid(u, s1); }
      halls.push([s0, s1]);
      for (const [a0, a1, sp, door] of [[v0 + 1, s0 - 1, 1, s0 - 1], [s1 + 1, v0 + 48, 0, s1]]) {   // the rooms on either side of it (sp: which side of them the corridor is)
        // where a pit would go: as wide a stretch as there is with no way in or out of the zone in it
        let pit = null;
        const lim = Math.min(U - 2, 1e9);
        for (let u = 1; u < lim; u++) { let e = u; while (e < lim && e - u < 34 && !kept(e, a0, e + 1, a1)) e++; if (e - u >= 14 && (!pit || e - u > pit[1] - pit[0])) pit = [u, e]; u = Math.max(u, e); }
        if (pit && (wells.length > 1 || r() > (wells.length ? .3 : .92))) pit = null;
        if (pit) { if (pit[1] - pit[0] > 26) { const k = r.int(20, 26), o = r.int(0, pit[1] - pit[0] - k); pit = [pit[0] + o, pit[0] + o + k]; } // (nothing is left beside it that is too narrow to be a room)
          if (pit[0] < 11) pit[0] = kept(1, a0, pit[0], a1) ? 11 : 1; if (U - pit[1] < 11) pit[1] = kept(pit[1], a0, U, a1) ? U - 11 : U; if (pit[1] - pit[0] < 13) pit = null; }
        const cuts = [];
        const fill = (lo, hi) => { let u = lo; while (hi - u > 0) { let k = r.int(13, 20); if (hi - u - k < 11) k = hi - u; rooms.push({ u0: u, u1: u + k, v0: a0, v1: a1, sp, door }); u += k + 1; if (u - 1 < hi) cuts.push(u - 1); } };
        if (pit) {
          if (pit[0] > 1) { fill(1, pit[0] - 1); cuts.push(pit[0] - 1); }
          if (pit[1] < U) { cuts.push(pit[1]); fill(pit[1] + 1, U); }
          wells.push({ u0: pit[0], u1: pit[1], v0: a0, v1: a1, sp, door });
        } else fill(1, U);
        for (const u of cuts) for (let v = a0; v < a1; v++) solid(u, v);
      }
    }
    const near = new Uint8Array(W * D);
    const doorAt = (u, v, alongU, n = 2) => { for (let t = 0; t < n; t++) { const a = alongU ? u + t : u, b = alongU ? v : v + t; open(a, b, 0, 2.2); } for (let t = -1; t <= n; t++) for (let k = -3; k <= 3; k++) { const a = alongU ? u + t : u + k, b = alongU ? v + k : v + t; if (a > 0 && b > 0 && a < U && b < V) near[I(a, b)] = 1; } };
    // ---- doors to the corridor, and windows on it over a sill
    for (const m of rooms) {
      const n = m.u1 - m.u0 > 15 && r() < .4 ? 2 : 1, d0 = r() < .5 ? m.u0 + 1 : m.u1 - 3;
      m.doors = n > 1 ? [m.u0 + 1, m.u1 - 3] : [d0];
      for (const u of m.doors) doorAt(u, m.door, true);
      if (r() < .62) for (let u = m.u0 + 1; u < m.u1 - 1; u++) if ((u - m.u0) % 5 && !m.doors.some((d) => u >= d - 1 && u <= d + 2)) open(u, m.door, 1.05, 2.3, PLY);
    }
    for (let k = 0; k < rooms.length; k++) for (const n of rooms) if (n.u0 === rooms[k].u1 + 1 && n.v0 === rooms[k].v0 && r() < .3) doorAt(n.u0 - 1, r.int(n.v0 + 3, n.v1 - 6), false);
    // (two corridors side by side: rooms back to back, joined through some of them)
    if (V > 48) { const A = rooms.filter((m) => m.v1 === 48), done = []; for (const m of r.shuffle(A)) for (const n of rooms) if (n.v0 === 49 && done.length < 1 + U / 48) { const lo = Math.max(m.u0, n.u0) + 1, hi = Math.min(m.u1, n.u1) - 3; if (hi > lo && !done.includes(m)) { doorAt(r.int(lo, hi), 48, true); done.push(m); } } }
    // ---- the pits
    for (const m of wells) well(c, r, m, { at, I, U, V, open, solid, doorAt, near, side, hue, rooms, kept, taken });
    if (wells.length) coping(c, base - DOWN, tintOf(hue[2]));
    // ---- what the corridors are
    for (const [s0, s1] of halls) {
      for (let u = 4; u < U - 2; u += 8) if (r() < c.zd.lightP + .15) { const [x, z] = at(u, (s0 + s1) >> 1); c.panel(x, z, { size: [2, 2] }); }
      for (let t = 0, n = Math.round(U / 7); t < 200 && n > 0; t++) {   // (against one wall or the other, never so that the way is blocked)
        const u = r.int(2, U - 8), up = r() < .5, [x, z] = at(u, up ? s0 : s1 - 1);
        if ([0, 2, 4, 5].some((k) => near[I(u + k, up ? s0 : s1 - 1)])) continue;
        if (put(c, taken, r.pick(['pegs', 'pegs', 'lowlockers', 'lowlockers', 'cubbies']), x, z, side(up ? 3 : 2), base, 0, true)) n--;
      }
      for (let u = r.int(3, 9), up = 0; u < U - 4; u += r.int(5, 11), up ^= 1) hang(u, up ? s0 : s1 - 1, up ? 2 : 3, 1.55);
      if (r() < .7) { const u = r.int(6, U - 6), v = s0; if (closed(c, ...at(u, v - 1), base + 2.3)) { const [x, z] = at(u, v); clock(c, x, z, side(2), base + 2.6); } }
    }
    // the same painting: hung on the wall on side s of cell (u, v), if there is a wall
    function hang(u, v, s, y, w = .62, h = .46) {
      const [x, z] = at(u, v), S = side(s), [dx, dz] = WAY[S], i = c.i(x, z);
      if (!c.inb(x, z) || c.keep[i] || taken[i] === 1 && y < 1.2 || c.F[i] > base + 1 || Math.abs(c.F[i] - base) > 1.3) return;
      for (let k = -1; k < 2; k++) { const a = x + dx + (dz ? k : 0), b = z + dz + (dx ? k : 0); if (a > 0 && b > 0 && a < c.W && b < c.D && c.F[c.i(a, b)] < 5000) return; if (c.keep[c.i(Math.min(c.W - 1, Math.max(0, x + (dz ? k : 0))), Math.min(c.D - 1, Math.max(0, z + (dx ? k : 0))))]) return; }
      sheet(c, r, x, z, 1, S, (CELL - w) / 2, Math.max(base, c.F[i]) + y + r.range(-.02, .02), w, h, { out: .012, pic: true, dim: .92 });
    }
    // ---- the rooms
    for (const m of rooms) classroom(c, r, m, { at, I, side, near, taken, kept, hue, hang, base, open, U, V });
    mend(c, base, (i) => c.keep[i]);
    if (wells.length) mend(c, base - DOWN, (i) => Math.abs(c.F[i] - base + DOWN) < .01 && c.fm[i] === MATS && c.C[i] > base);
    strays(c, r, 1.2);
  },
};

// Whatever furniture shuts somebody in who has climbed over it is taken away again. Places to stand (two cells by two) on the floor at y, or
// a step or so off it, that cannot be walked to from the doorways (`from`: cells to begin in)
function mend(c, y, from) {
  const { W, D } = c, f = new Float32Array(W * D), what = new Int32Array(W * D);
  const list = c.props.filter((p) => p.floor !== undefined && Math.abs(p.y - y) < 1.3);
  for (let turn = 0; turn < 14; turn++) {
    f.fill(1e4); what.fill(0);
    for (let i = W + 1; i < f.length; i++) if (i % W) { const F = [c.F[i], ...(c.decks || []).map((d) => d.F[i])].filter((a) => a > y - .5 && a < y + 1.9); if (F.length) f[i] = Math.max(...F); }
    list.forEach((p, k) => { if (!p.gone) for (let v = p.z - c.gz0; v < p.z - c.gz0 + p.d; v++) for (let u = p.x - c.gx0; u < p.x - c.gx0 + p.w; u++) what[u + v * W] = k + 1; });
    const fits = (i) => { const a = f[i], b = f[i + 1], d = f[i + W], e = f[i + W + 1]; return Math.max(a, b, d, e) < 5000 && Math.abs(a - b) < .505 && Math.abs(d - e) < .505 && Math.abs(a - d) < .505 && Math.abs(b - e) < .505; }, high = (i) => Math.max(f[i], f[i + 1], f[i + W], f[i + W + 1]);
    const seen = new Uint8Array(W * D), Q = [];
    for (let i = 0; i < W * (D - 1) - 1; i++) if (from(i) && fits(i)) { seen[i] = 1; Q.push(i); }
    while (Q.length) { const i = Q.pop(); for (const j of [i - 1, i + 1, i - W, i + W]) if (j > 0 && j < W * (D - 1) - 1 && !seen[j] && fits(j) && Math.abs(high(i) - high(j)) < .505) { seen[j] = 1; Q.push(j); } }
    let n = 0;
    for (let z = 1; z < D - 1; z++) for (let x = 1; x < W - 1; x++) {
      const i = x + z * W;
      if (seen[i] || !fits(i) || (what[i] && what[i] === what[i + W + 1])) continue;   // (on top of something is no pocket)
      for (let v = -1; v < 3; v++) for (let u = -1; u < 3; u++) {
        const k = x + u < W && z + v < D ? what[i + u + v * W] : 0, p = k && list[k - 1];
        if (!p || p.gone) continue;
        p.gone = true; n++;
        for (let b = p.z - c.gz0; b < p.z - c.gz0 + p.d; b++) for (let a = p.x - c.gx0; a < p.x - c.gx0 + p.w; a++) { const j = c.i(a, b), q = space(c, j, p.y + p.h); if (q >= 0) of(c, q).F[j] -= p.h; }
      }
    }
    if (!n) break;
  }
  c.props = c.props.filter((p) => !p.gone);
}

// A pit where the yard would be. Down by the wall a stair, along the far side the lower corridor, the rest of it balls; and
// under the room next door another room, whose window is at the height of the balls
function well(c, r, m, { at, I, U, V, open, solid, doorAt, near, side, hue, rooms, kept }) {
  const { base, H } = c, { u0, u1, v0, v1, sp, door } = m, y = base - DOWN, q = (k) => (sp ? v1 - 1 - k : v0 + k), deep = v1 - v0;   // (q: k cells in from the corridor)
  const left = r() < .5, across = (t) => (left ? u0 + t : u1 - 1 - t), wide = u1 - u0, bottom = q2(r.range(.9, 2.6)), balls = y - .15, last = deep - 4;
  const foot = (u, v, f, fm, bal) => { const i = I(u, v); c.F[i] = f; c.C[i] = base + H; c.fm[i] = fm; c.wm[i] = hue[0]; if (bal) c.bal[i] = bal; };
  for (let k = 0; k < deep; k++) for (let t = 0; t < wide; t++) {
    const stair = t < 3, far = k >= last;
    if (stair) foot(across(t), q(k), Math.max(y, base - STEP * k), k < 13 ? LINO : MATS);
    else if (far) foot(across(t), q(k), y, MATS);
    else foot(across(t), q(k), y - bottom, FLOOR, balls);
    if (t === 3 && k && k < 13) c.wm[I(across(t), q(k))] = PLASTER;   // (the side of the stair: not the padding of the wall behind it)
  }
  // the way to the stair, and the wall between the corridor and the drop: a sill you can lean on, and one gap in it
  doorAt(Math.min(across(0), across(1)), door, true);
  const gap = r.int(6, wide - 4), mouth = wide > 15 ? r.int(6, wide - 6) : -9, slip = Math.abs(gap - mouth) > 4 ? mouth : -9;
  for (let t = 4; t < wide - 1; t++) {
    const u = across(t);
    if (t === gap || t === gap + 1) { open(u, door, 0, 2.3, hue[1]); for (let k = 1; k < 3; k++) near[I(u, door + (sp ? k : -k))] = 1; }
    else if (t !== gap - 1 && t !== gap + 2 && !(t >= slip - 1 && t <= slip + 2) && t % 6) open(u, door, .95, 2.3, PLY);
  }
  // a slide, out of the corridor
  if (slip > 0) {
    const a = across(slip), b = across(slip + 1), [x0, z0] = at(Math.max(a, b), door), [x1, z1] = at(Math.max(a, b), q(0)), dx = x1 - x0, dz = z1 - z0;
    // (the middle of the hole's outer face)
    const ex = (c.gx0 + x0 + (dx ? .5 + dx * .5 : 0)) * CELL, ez = (c.gz0 + z0 + (dz ? .5 + dz * .5 : 0)) * CELL, inside = (px, pz) => { const gx = Math.floor(px / CELL) - c.gx0, gz = Math.floor(pz / CELL) - c.gz0; return c.inb(gx, gz) && c.bal[c.i(gx, gz)] > -5000; };
    const ok = (px, pz) => ((px - ex) * dx + (pz - ez) * dz < .9 ? Math.abs((px - ex) * dz + (pz - ez) * dx) < .06 : [[.78, 0], [-.78, 0], [0, .78], [0, -.78]].every(([p, s]) => inside(px + p, pz + s)));
    if (slide(c, r, ex - dx * .5, base + .1, ez - dz * .5, dx, dz, balls + .42, ok, { tube: r() < .5, lead: r.range(1.3, 2.2), steep: r.range(.48, .6), tries: 90, clear: true })) {
      for (const u of [a, b]) { open(u, door, 0, DOORWAY, hue[2]); for (let k = 1; k < 3; k++) near[I(u, door + (sp ? k : -k))] = 1; }
    }
  }
  // windows on it from the rooms either side; and under one of those a room at the bottom of the stair
  for (const e of [0, 1]) {
    const u = e ? u1 : u0 - 1, n = rooms.find((o) => o.v0 === v0 && (e ? o.u0 === u1 + 1 : o.u1 === u0 - 1));
    if (!n) continue;
    const stair = across(0) === (e ? u1 - 1 : u0), under = !stair || r() < .5, span = r.int(9, 14);
    let far = e ? u + 1 : u;   // (as far as there is no doorway of the zone over it)
    while (Math.abs(far - u) < span && (e ? far < n.u1 : far > n.u0) && !kept(e ? far : far - 1, v0, e ? far + 1 : far, v1)) far += e ? 1 : -1;
    const a = e ? u + 1 : far, b = e ? far : u;
    const clear = b - a > 7;
    for (let k = 1; k < deep - 1; k++) {
      const v = q(k), [x, z] = at(u, v), low = [], P = { f: PLY, w: hue[0], c: PLASTER };
      if (under && clear) {
        if (k >= last + 1 && k < last + 3) low.push([y, y + 2.1, { f: MATS, w: hue[0], c: PLASTER }]);
        else if (!stair && k > 1 && k < last - 1 && k % 6) low.push([y + .95, y + 1.95, P]);
      }
      if (k % 6 && k > 1 && k < deep - 2) low.push([base + .95, base + 2.3, { f: PLY, w: PLASTER, c: PLASTER }]);
      if (low.length) c.column(x, z, low);
    }
    if (!(under && clear)) continue;
    // (its own floor, walls, and lamps between the joists)
    for (let v = v0; v < v1; v++) for (let w = a; w < b; w++) { const [x, z] = at(w, v), i = c.i(x, z), was = { f: c.fm[i], w: c.wm[i], c: c.cm[i] }; c.column(x, z, [[y, y + UNDER, { f: LINO, w: MURAL, c: PLASTER }], [base, base + H, was]]); }
    m.under = { u0: a, u1: b, v0, v1, sp, door, low: true, e };
    n.over = true;
    rooms.push(m.under); m.under.doors = [];
    for (let k = last; k < last + 4; k++) for (let w = 0; w < 4; w++) { const uu = e ? a + w : b - 1 - w; near[I(uu, q(Math.min(deep - 1, k)))] |= 2; }
  }
  const col = r.pick([undefined, undefined, 1, 4]), lit = (t, k) => { const [x, z] = at(across(t), q(k)); c.panel(x, z, { size: [2, 2], stay: true, E: 1.1, col }); };
  for (let t = 5; t < wide - 1; t += 8) for (let k = 4; k < deep - 2; k += 8) lit(t, k);
  if (r() < .5) { const [x, z] = at(across(wide >> 1), q(last >> 1)); balloons(c, r, x, z, r.int(2, 6), 3, 0); }
}

// ------------------------------------------------------------------------------------------
// One room. (p, q): along the wall the board is on, and away from it
// ------------------------------------------------------------------------------------------
function classroom(c, r, m, { at, I, side, near, taken, kept, hue, hang, base, open }) {
  const { u0, u1, v0, v1, low } = m, y = low ? base - DOWN : base, w = u1 - u0, d = v1 - v0, busy = kept(u0, v0, u1, v1), bit = low ? 2 : 1;
  const got = low ? new Uint8Array(taken.length) : taken;   // (what stands upstairs is not in the way down here)
  const kind = low ? r.weighted([['rows', 40], ['toys', 25], ['mats', 20], ['circle', 15]])
    : r.weighted([['rows', 38], ['tiers', m.over ? 0 : 12], ['packed', busy ? 0 : 9], ['single', 9], ['circle', 8], ['toys', 11], ['mats', 9], ['canteen', w > 13 ? 11 : 0], ['flooded', m.over ? 0 : 9], ['gallery', 5]]);
  const fm = kind === 'mats' ? MATS : kind === 'toys' ? LINO : kind === 'canteen' ? WET : r.pick([LINO, LINO, PLY]), wm = kind === 'toys' || low ? MURAL : kind === 'mats' ? PLASTER : r.pick([PAINT, PAINT, PLASTER]);
  const each = (f) => { for (let v = v0; v < v1; v++) for (let u = u0; u < u1; u++) { const i = I(u, v), k = space(c, i, y); if (k >= 0) f(i, of(c, k), u, v, k); } };
  if (!low || kind === 'mats') each((i, S) => { S.fm[i] = fm; S.wm[i] = low ? S.wm[i] : wm; });
  // the wall for the board: the one with the longest piece of it that has nothing in it (`left` and `right`: at which end what it has begins)
  let best = null;
  const cell = (s, t, n = 0) => (s === 0 ? [u0 + n, v0 + t] : s === 1 ? [u1 - 1 - n, v0 + t] : s === 2 ? [u0 + t, v0 + n] : [u0 + t, v1 - 1 - n]);
  for (let s = 0; s < 4; s++) {
    const len = s < 2 ? d : w, [ox, oz] = WAY[s];
    let run = 0;
    for (let t = 0; t <= len; t++) {
      let ok = t < len;
      if (ok) { const [u, v] = cell(s, t), [x, z] = at(u, v), [a, b] = at(u + ox, v + oz); ok = !c.keep[c.i(x, z)] && !(near[I(u, v)] & bit) && space(c, c.i(x, z), y) >= 0 && closed(c, a, b, y); }
      if (ok) run++;
      else { const v = run + r() * 1.5 + (s === m.sp + 2 ? -3 : 0); if (run >= 6 && (!best || v > best.v)) best = { s, t0: t - run, n: run, v }; run = 0; }
    }
  }
  const lamp = (step, p, o = {}) => { for (let v = v0 + 3; v < v1 - 2; v += step) for (let u = u0 + 3; u < u1 - 2; u += step) if (r() < p) { const [x, z] = at(u, v); c.panel(x, z, { size: [2, 2], up: m.over || low ? (low ? 0 : 1) : 0, ...o }); } };
  const E = low ? 1.7 : 1.4;
  if (kind === 'single' || !best) { if (kind !== 'single') lamp(7, c.zd.lightP + .05, { E }); } else lamp(7, c.zd.lightP + .05, { E });
  if (!best) return;
  const s = best.s, long = s < 2 ? d : w, back = s < 2 ? w : d, S = side(s), P = (p, q) => cell(s, p, q);
  // the furniture faces the board: something `across` wide at p, `q` from it
  const stand = (name, p, q, o = {}) => {
    const f = o.face ?? s, [A, B2] = KIT[name], alongU = f < 2 ? B2 : A, alongV = f < 2 ? A : B2, [a, b] = P(p, q), [e, g] = P(p + (s < 2 ? alongV : alongU) - 1, q + (s < 2 ? alongU : alongV) - 1), ua = Math.min(a, e), va = Math.min(b, g);
    if (ua < u0 || va < v0 || ua + alongU > u1 || va + alongV > v1) return false;
    for (let v = va; v < va + alongV; v++) for (let u = ua; u < ua + alongU; u++) if (near[I(u, v)] & bit) return false;
    const [x, z] = at(ua, va);
    return put(c, got, name, x, z, side(f), o.y ?? y, o.clear ?? 0, o.wall);
  };
  const n = Math.min(best.n - 1, long > 26 ? 10 : 8) & ~1, t0 = best.t0 + ((best.n - n) >> 1), mid = t0 + (n >> 1);
  const wall = (t, k) => { const [a, b] = cell(s, t), [e, g] = cell(s, t + k - 1); return at(Math.min(a, e), Math.min(b, g)); };
  const slate = () => { const [x, z] = wall(t0, n); board(c, r, x, z, n, S, y); if (c.H > 3.2 && !low) { const [a, b] = wall(t0 + n - 1 < t0 + best.n ? mid : t0, 1); clock(c, a, b, S, y + 2.5); } };
  const pupil = (p, q, o) => { if (stand('pupil', p, q, o)) stand('smallchair', p + r.int(0, 1), q + 1, o); };
  const desk = () => { if (back > 11) stand('teacher', Math.max(1, Math.min(long - 5, mid + r.pick([-5, -2, 2]))), 2, { face: s ^ 1, clear: 1 }); };
  const shelves = (k) => { for (let t = 0; t < 60 && k > 0; t++) { const f = r.int(0, 3); if (f === s && kind !== 'toys') continue; const len = f < 2 ? d : w, [a, b] = cell(f, r.int(1, Math.max(1, len - 5))), [x, z] = at(a, b); let ok = true; for (let q = 0; q < 4; q++) { const [u, v] = f < 2 ? [a, b + q] : [a + q, b]; if (u >= u1 || v >= v1 || near[I(u, v)] & bit) ok = false; } if (ok && put(c, got, 'toyshelf', x, z, side(f ^ 1), y, 0, true)) k--; } };
  const rug = (a, b, e, f2) => { for (let q = a; q < e; q++) for (let p = b; p < f2; p++) { const [u, v] = P(p, q); if (u < u0 || v < v0 || u >= u1 || v >= v1) continue; const i = I(u, v), k = space(c, i, y); if (k >= 0) of(c, k).fm[i] = ROADS; } };
  if (kind === 'rows') {
    slate(); desk();
    for (let q = 6; q + 2 < back; q += 4) for (let p = 1 + ((long - 2) % 4 >> 1); p + 2 < long; p += 4) if (r() < .985) pupil(p, q);
    shelves(1);
  } else if (kind === 'packed') {   // every desk there was, up to the board and up to the door
    slate();
    for (let q = 2; q + 1 < back; q += 2) for (let p = long & 1; p + 1 < long; p += 2) pupil(p, q);
  } else if (kind === 'tiers') {
    // a step up to every row, and down again to the door
    slate(); desk();
    const T = new Map(), from = [];
    each((i, X, u, v) => { if (near[I(u, v)] & 1 || c.keep[i]) from.push([u, v]); });
    for (let q = 0; q < back; q++) for (let p = 0; p < long; p++) {
      const [u, v] = P(p, q), i = I(u, v), door = from.reduce((e, [a, b]) => Math.min(e, Math.max(Math.abs(a - u), Math.abs(b - v))), 99), k = Math.min(q < 6 ? 0 : 1 + Math.floor((q - 6) / 4), 3, Math.floor(door / 2));
      if (k > 0 && Math.abs(c.F[i] - y) < .01) { T.set(i, k); c.F[i] = y + .4 * k; c.fm[i] = PLY; }
    }
    for (let q = 7; q + 2 < back; q += 4) for (let p = 1 + ((long - 2) % 4 >> 1); p + 2 < long; p += 4) { const k = T.get(I(...P(p, q))); if (k) pupil(p, q, { y: y + .4 * k }); }
  } else if (kind === 'single') {   // one desk, a long way from the board, with the only lamp over it
    slate();
    const p = mid - 1, q = back >> 1;
    pupil(p, q);
    const [x, z] = at(...P(p + 1, q));
    c.panel(x, z, { size: [2, 2], stay: true, up: m.over ? 1 : 0, E: 1.6 });
  } else if (kind === 'circle') {   // a ring of chairs, all of them facing out of it
    rug((back >> 1) - 3, mid - 3, (back >> 1) + 3, mid + 3); slate();
    const R = Math.min(long, back) / 2 - 3.5, N = Math.max(7, Math.round(R * 2.6));
    const gone = r.int(0, N - 1);   // (some of them have been taken away: there is a way in)
    for (let k = 0; k < N; k++) { if ((k - gone + N) % N < Math.max(3, N / 5)) continue; const a = k / N * 2 * Math.PI, p = Math.round(long / 2 + R * Math.cos(a) - .5), q = Math.round(back / 2 + 1 + R * Math.sin(a) - .5), out = Math.abs(Math.cos(a)) > Math.abs(Math.sin(a)) ? (Math.cos(a) > 0 ? 'p+' : 'p-') : Math.sin(a) > 0 ? 'q+' : 'q-'; stand('smallchair', p, q, { face: out === 'q+' ? s ^ 1 : out === 'q-' ? s : (s < 2 ? 2 : 0) + (out === 'p+' ? 1 : 0) }); }
  } else if (kind === 'toys') {
    rug(3, 3, back - 3, long - 3); shelves(r.int(3, 5));
    for (let k = 0; k < 30; k++) { const f = r.int(1, long - 3), q = r.int(2, back - 3); if (r() < .3 && stand(r.pick(['smallchair', 'smallchair', 'tower', 'shapes', 'rocker']), f, q, { clear: 2, face: r.int(0, 3) }) && r() < .4) break; }
  } else if (kind === 'mats') {   // where they are made to climb: bars on a wall, and what there is to land on
    const col = r.pick([BLUE, RED, GREEN]);
    for (let k = 0; k + 4 <= best.n; k += 4) stand('wallbars', best.t0 + k, 0, { face: s ^ 1, wall: true });
    each((i, X, u, v) => { if (X.fm[i] === MATS && !c.keep[i]) { const q = s === 0 ? u - u0 : s === 1 ? u1 - 1 - u : s === 2 ? v - v0 : v1 - 1 - v; if (q > 0 && q < 5) X.fm[i] = col; } });
    for (let k = 0; k < 14; k++) stand('shapes', r.int(1, long - 4), r.int(6, Math.max(6, back - 4)), { clear: 2, face: r.int(0, 3) });
  } else if (kind === 'canteen') {
    for (let q = 4; q + 3 < back; q += 5) for (let p = 1; p + 7 < long; p += 9) stand('mess', p, q);
    // the hatch: a hole over a counter, and behind it nobody has put the light on
    const k = Math.min(6, best.n - 2);
    for (let t = 0; t < k; t++) { const [u, v] = cell(s, best.t0 + ((best.n - k) >> 1) + t), a = u + WAY[s][0], b = v + WAY[s][1], e = u + 2 * WAY[s][0], f = v + 2 * WAY[s][1], [x2, z2] = at(e, f); if (a > 0 && b > 0 && c.inb(x2, z2) && !c.sol(x2, z2) && !m.over && c.F[c.i(...at(a, b))] > 5000 && (c.bal[c.i(x2, z2)] < -5000)) { open(a, b, .8, 1.65, LINO); } }
  } else if (kind === 'flooded') {   // balls up to the seats
    slate();
    const deep = [];
    each((i, X, u, v) => { if (!(near[I(u, v)] & 1) && !c.anyKeep(...at(u - 1, v - 1), ...at(u + 2, v + 2)) && u > u0 && v > v0 && u < u1 - 1 && v < v1 - 1) deep.push(i); });
    const in1 = new Set(deep), fit = (i, a, b) => [0, a, b, a + b].every((o) => in1.has(i + o));
    for (const i of deep) if ([[1, W2(c)], [-1, W2(c)], [1, -W2(c)], [-1, -W2(c)]].some(([a, b]) => fit(i, a, b))) { c.F[i] = y - .4; c.bal[i] = y - .05; c.fm[i] = FLOOR; c.wm[i] = hue[0]; }
    for (let q = 5; q + 2 < back; q += 4) for (let p = 2; p + 2 < long; p += 4) pupil(p, q, { y: y - .4 });
  } else if (kind === 'gallery') for (let q = 3; q < back - 3; q += 9) { const [x, z] = at(...P(long >> 1, q)); c.panel(x, z, { size: [2, 2] }); }
  // ---- and on the walls, the painting
  const many = kind === 'gallery' ? 1 : low ? 0 : kind === 'packed' ? 0 : r.pick([0, .25, .5]);
  for (let f = 0; f < 4; f++) if (f !== s || kind === 'gallery') for (let t = 1; t < (f < 2 ? d : w) - 1; t += 2) if (r() < many) { const [u, v] = cell(f, t); hang(u, v, f, 1.35); if (kind === 'gallery') hang(u, v, f, 2.05); }
}
const W2 = (c) => c.W;
SCHOOL.school.gen = noted(SCHOOL.school.gen);
