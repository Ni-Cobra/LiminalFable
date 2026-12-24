// Level 0 stands on sections: large flat pieces of ground, several zones across, each at a height of its own, and
// staircases where two of them meet. The hooks of a level that has them (`LEVELS[n].stairs`; nothing else uses this):
//   sectionBase  how high a zone stands: that of the section it lies in
//   ports        where the doorway of an edge between two heights is
//   reserve      what the staircases and galleries of a zone take of it, before its archetype is drawn (keep)
//   build        the staircases, and the openings between a high section and a low one
// An edge between two heights has one zone that holds its stairs (`hostOf`: either, by hash; not the start or
// the way out, if it can be helped). The doorway is at the other's floor, so the other sees nothing but a door, and the whole climb is inside
// the host: up out of its floor if it is the lower one, down into it if it is the higher. A host lays out all the
// stairs it holds at once (`planOf`), so that no two are in each other's way. Everything here is a pure
// function of the zones either side of an edge, so both agree and neither has to be generated for the other.
import { B, STEP, SOLID, LAYER } from './genlib.js';
import { hash, frand, makeRng, vnoise } from './rng.js';

// ---- sections

const ACROSS = 4.5;   // blocks from the middle of one section to the next, about
// Heights in risers, and how common each is. The furthest two can be apart is two storeys, 6.4 m (32 risers: `fallback` counts on it)
const HEIGHTS = [[0, 32], [16, 15], [-16, 15], [6, 8], [-6, 8], [10, 6], [-10, 6], [3, 6], [-3, 6]];

// The height of the section that (bx, bz) (blocks) is in. (The baths have sections too, with a table and a size of their own: sections.js)
export function sectionHeight(s, bx, bz, across, heights) {
  const wx = bx / across, wz = bz / across;
  const x = wx + (vnoise(s + 21, wx * 2, wz * 2) - 0.5) * 0.7, z = wz + (vnoise(s + 22, wx * 2, wz * 2) - 0.5) * 0.7;
  let best = 1e9, at = null;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const gx = Math.floor(x) + i, gz = Math.floor(z) + j;
    const d = Math.hypot(gx + 0.1 + 0.8 * frand(s, gx, gz, 1501) - x, gz + 0.1 + 0.8 * frand(s, gx, gz, 1502) - z);
    if (d < best) { best = d; at = [gx, gz]; }
  }
  return makeRng(hash(s, ...at, 1503)).weighted(heights) * STEP;
}
export const sectionBase = (world, bx, bz, bw, bh) => sectionHeight(world.seed, bx + bw / 2, bz + bh / 2, ACROSS, HEIGHTS);

// ---- edges. One is a side of one block of a zone: { side, blk, nb, key }, the key the same from both sides of it

const risers = (a, b) => Math.round((b - a) / STEP);
function edgesOf(world, zd) {
  const out = [], { bx, bz, bw, bh } = zd;
  for (let j = 0; j < bh; j++) out.push([0, j, bx - 1, bz + j, bx, bz + j], [1, j, bx + bw, bz + j, bx + bw, bz + j]);
  for (let i = 0; i < bw; i++) out.push([2, i, bx + i, bz - 1, bx + i, bz], [3, i, bx + i, bz + bh, bx + i, bz + bh]);
  return out.map(([side, blk, ni, nj, ei, ej]) => ({ side, blk, nb: world.zoneAt(ni, nj), key: `${ei},${ej},${side >> 1}`, seed: hash(world.seed, ei, ej, 1510 + (side >> 1)) }));
}
const OPEN = ['pillars', 'void', 'halfwalls', 'records', 'plinths', 'arcade', 'terrace', 'hills'];   // halls: the whole of one can be made as high as what looks down into it
const fixed = (zd) => zd.isStart || zd.isExit;

function hostOf(zd, e) {
  const nb = e.nb;
  if (fixed(zd) && fixed(nb)) return e.side & 1 ? nb : zd;   // (two ways out side by side: on its W and N sides there is room beside the pit)
  if (fixed(zd)) return nb;
  if (fixed(nb)) return zd;
  if ((zd.arch === 'nested') !== (nb.arch === 'nested')) return zd.arch === 'nested' ? nb : zd;
  const [lo, hi] = zd.base < nb.base ? [zd, nb] : [nb, zd];
  return frand(e.seed, 1) < (OPEN.includes(lo.arch) ? 0.75 : 0.55) ? lo : hi;
}

// ---- the kinds of staircase. Each is drawn on a sheet of its own: `a` runs along the wall it starts from, `v` out from
// it (from 1). Heights are in metres over the host's floor, which is where a staircase ends: at the edge of its sheet, on the ring of plain
// floor there is round every one of them. The doorway (`door`: a, width) is on a landing at n risers, s: up (1) or down (-1).

// the floors between a landing at n and the floor, a cell each: flights of about `run` risers with landings `rest` cells long between them
function flight(n, run, rest) {
  const out = [];
  for (let l = n - 1, k = 1; l > 0; l--, k++) { out.push(l); if (k % run === 0 && l > 1) for (let t = 1; t < rest; t++) out.push(l); }
  return out;
}
// ... and one that goes past where it is going, first or last, and comes back
function detour(r, n) {
  const e = r.int(4, 8), rest = r.int(3, 8), out = [];
  if (r() < 0.5) { for (let l = n + 1; l < n + e; l++) out.push(l); for (let t = 0; t < rest; t++) out.push(n + e); for (let l = n + e - 1; l > 0; l--) out.push(l); }
  else { for (let l = n - 1; l > -e; l--) out.push(l); for (let t = 0; t < rest; t++) out.push(-e); for (let l = -e + 1; l < 0; l++) out.push(l); }
  return out;
}

class Sheet {
  constructor(L, K, o) { this.L = L; this.K = K; this.cells = []; this.lamps = []; Object.assign(this, o); }
  // (c: how high the ceiling is over the host's floor; null: the ceiling of the hall it stands in)
  put(a, v, f, c = null, o = 0) { this.cells.push([a, v, f, c, o]); }
  wall(a, v) { this.cells.push([a, v, SOLID, SOLID, 0]); }
  lamp(a, v, w, d) { this.lamps.push([a, v, w, d]); }
}
const RAIL = 1, SIDE = { OPEN: 0, RAIL: 1, WALL: 2 };
const sideOf = (r, n) => r.weighted([[SIDE.OPEN, n < 8 ? 30 : 12], [SIDE.RAIL, 45], [SIDE.WALL, 35]]);

// one flight of `wide` cells between two sides, straight: along the wall, or straight out from it. prof: the floors after the landing
function straight(r, s, n, prof, wide, land, side, out, o = {}) {
  const edge = side ? 1 : 0, len = land + prof.length, h = (l) => s * l * STEP;
  const lev = [...Array(land).fill(n), ...prof], F = lev.map(h);
  // between walls the ceiling comes down with the steps; a landing at a time if they are few, else step by step
  const head = r.pick([2.4, 2.4, 2.6]), high = lev.map((_, k) => Math.max(...F.slice(Math.max(0, k - 2), k + 3)) + head);
  const roof = side === SIDE.WALL ? (k) => high[k] : () => null;
  // the rail beside a flight: along the steps, or, where it goes down into the floor, along the hole
  const rail = (k) => (s > 0 ? F[k] : Math.max(F[k], 0)) + 1;
  const first = out ? 0 : edge, sh = out ? new Sheet(wide + 2 * edge, len, { door: [edge, wide] }) : new Sheet(len + edge, wide + edge, { door: [edge, Math.min(o.door || wide, land)] });
  const at = (k, t, f, c, m) => { const [a, v] = out ? [t + edge, k + 1] : [k + first, t + 1]; if (f === SOLID) sh.wall(a, v); else sh.put(a, v, f, c, m); };
  for (let k = 0; k < len; k++) {
    for (let t = 0; t < wide; t++) at(k, t, F[k], roof(k));
    for (const t of out ? [-1, wide] : [wide]) if (side === SIDE.WALL) at(k, t, SOLID); else if (side) at(k, t, rail(k), null, RAIL);
  }
  if (!out && edge) for (let t = 0; t <= wide; t++) if (side === SIDE.WALL) at(-1, t, SOLID); else at(-1, t, rail(0), null, RAIL);
  // a lamp over every landing, or every so often
  for (let k = 0, since = 9; k < len; k++, since++) {
    const flat = k + 1 < len && lev[k] === lev[k + 1] && (roof(k) === roof(k + 1));
    if (since < 6 || (!flat && (side !== SIDE.WALL ? since < 9 : true))) continue;
    for (let t = wide > 8 ? 2 : (wide - 2) >> 1; t < wide - 1; t += 8) if (out) sh.lamp(t + edge, k + 1, 2, 2); else sh.lamp(k + first, t + 1, 2, 2);
    since = 0;
  }
  sh.shut = side === SIDE.WALL;
  return sh;
}

const KINDS = {
  // up along the wall of the room
  along(r, s, n) {
    const wide = r.int(3, 5);
    return straight(r, s, n, flight(n, r.int(7, 12), 3), wide, r.int(3, 5), sideOf(r, n), false, { door: r.int(2, 4) });
  },
  // straight out from the door
  across(r, s, n) { return straight(r, s, n, flight(n, r.int(7, 12), r.int(2, 4)), r.int(2, 5), r.int(2, 4), sideOf(r, n), true); },
  // narrow, between two walls, and far too long for what it joins
  passage(r, s, n) {
    const out = r() < 0.5;
    return straight(r, s, n, n <= 10 && r() < 0.45 ? detour(r, n) : flight(n, r.int(1, 4), r.int(2, 7)), r.int(2, 3), r.int(3, 5), SIDE.WALL, out, { door: 2 });
  },
  // as wide as a street
  grand(r, s, n) { return straight(r, s, n, flight(n, r.int(5, 9), r.int(3, 5)), r.int(11, 22), r.int(3, 5), r() < 0.55 ? SIDE.RAIL : SIDE.OPEN, true); },
  // a landing in the middle and a flight to either side of it
  twin(r, s, n) {
    const wide = r.int(3, 4), land = r.int(4, 8), prof = flight(n, r.int(7, 10), 3).map((l) => s * l * STEP), len = prof.length, y = s * n * STEP, rail = r() < 0.75;
    const sh = new Sheet(land + 2 * len, wide + (rail ? 1 : 0), { door: [len + ((land - 2) >> 2), land - 2 * ((land - 2) >> 2)] });
    for (let a = 0; a < sh.L; a++) {
      const f = a < len ? prof[len - 1 - a] : a < len + land ? y : prof[a - len - land];
      for (let v = 1; v <= wide; v++) sh.put(a, v, f);
      if (rail) sh.put(a, wide + 1, (s > 0 ? f : Math.max(f, 0)) + 1, null, RAIL);
    }
    sh.lamp(len + (land >> 1) - 1, wide - 2, 2, 2);
    return sh;
  },
  // a stairwell: two flights side by side in a shaft, turning on a landing half way
  well(r, s, n, small) {
    const wide = small ? 3 : r.int(2, 4), n1 = Math.ceil(n / 2), m = n - n1, h = (l) => s * l * STEP, land = wide + (small ? 0 : r.int(0, 1));
    const turn = 1 + land + n1 - 1, L = turn + wide + 1, K = 2 * wide + 2, roof = Math.max(0, h(n)) + r.pick([2.6, 2.8, 3]);
    const sh = new Sheet(L, K, { door: [1, Math.min(land, r.int(2, 3))], shut: true, finish: r() < 0.6 ? LAYER.PLASTER : 0 });
    const f1 = (a) => (a <= land ? n : n - (a - land)), f2 = (a) => Math.max(0, m - (turn - a)), pier = r() < 0.4;
    const end = r() < 0.5;   // which way you come out at the foot of it: on, or round to the room
    for (let a = 0; a < L; a++) for (let v = 1; v <= K; v++) {
      const lane = v <= wide ? 1 : v <= wide + 1 ? 0 : 2;
      if (v === K ? end || a < 1 || a > Math.min(land, 3) : a === L - 1 || (a === 0 && !(end && lane === 2))) { sh.wall(a, v); continue; }
      if (v === K || a === 0) { sh.put(a, v, 0, 2.2); continue; }
      if (a >= turn) { sh.put(a, v, h(m), roof); continue; }
      if (lane) sh.put(a, v, h(lane === 1 ? f1(a) : f2(a)), roof);
      else if (pier) sh.wall(a, v);
      else sh.put(a, v, Math.max(h(f1(a)), h(f2(a))) + 1, roof, RAIL);
    }
    sh.lamp(turn + ((wide - 2) >> 1), wide, 2, 2);
    sh.lamp(1 + ((land - 2) >> 1), 1, 2, 2);
    return sh;
  },
};
// what suits a climb of n risers
const choice = (r, n) => r.weighted(n < 5 ? [['grand', 30], ['across', 24], ['passage', 30], ['along', 10]]
  : n < 11 ? [['grand', 26], ['across', 14], ['passage', 20], ['along', 14], ['twin', 16], ['well', 6]]
  : n < 17 ? [['grand', 26], ['across', 8], ['passage', 8], ['along', 20], ['twin', 12], ['well', 28]]
  : [['grand', 22], ['across', 8], ['along', 24], ['well', 42]]);

// ---- where they go

// cells (u along side `side` of a zone W x D, v out from it, both ends) as a box x0, z0, x1, z1 (the last two not in it)
const boxOf = (side, W, D, u0, u1, v0, v1) => (side === 0 ? [v0, u0, v1 + 1, u1] : side === 1 ? [W - v1, u0, W - v0 + 1, u1] : side === 2 ? [u0, v0, u1, v1 + 1] : [u0, D - v1, u1, D - v0 + 1]);
const meet = (a, b, by) => a[0] < b[2] + by && b[0] < a[2] + by && a[1] < b[3] + by && b[1] < a[3] + by;

// The stairs a zone holds: [{ side, blk, key, nb, sheet, u0, flip, box, a, w, y (the floor of its doorway), top, kind }]. The three cells along every
// other side of it stay free (doorways, galleries), and so do two round every staircase
export function planOf(world, zd) {
  if (zd.flights) return zd.flights;
  const W = zd.bw * B, D = zd.bh * B;
  const mine = edgesOf(world, zd).filter((e) => e.nb.base !== zd.base && hostOf(zd, e) === zd);
  const r = makeRng(hash(zd.seed, 1520)), tight = zd.arch === 'nested' || fixed(zd);
  const seat = (e, kind, sheet, u0) => {
    const len = e.side < 2 ? D : W, flip = r() < 0.5, [a, w] = sheet.door;
    return { ...e, kind, sheet, u0, flip, len, box: boxOf(e.side, W, D, u0, u0 + sheet.L, 1, sheet.K), a: u0 + (flip ? sheet.L - a - w : a), w, y: e.nb.base };
  };
  let done = null;
  for (let go = 0; go < 8 && !done; go++) {
    const list = [];
    for (const e of r.shuffle([...mine])) {
      const rise = risers(zd.base, e.nb.base), n = Math.abs(rise), s = Math.sign(rise), len = e.side < 2 ? D : W, deep = (e.side < 2 ? W : D) - 10;
      const lo = e.blk * B + (e.blk ? 1 : 4), hi = (e.blk + 1) * B - ((e.blk + 1) * B === len ? 4 : 1);
      let q = null;
      for (let t = 0; t < 14 && !q; t++) {
        const kind = choice(r, n), sheet = KINDS[kind](r, s, n);
        if (sheet.L > hi - lo || sheet.K > (tight ? 10 : deep)) continue;
        q = seat(e, kind, sheet, r.int(lo, hi - sheet.L));
        if (list.some((o) => meet(o.box, q.box, 2))) q = null;
      }
      if (!q) break;
      list.push(q);
    }
    if (list.length === mine.length) done = list;
  }
  // (nothing fits: a stairwell to each side, one after another round the block, where there is always room)
  if (!done) done = mine.map((e) => {
    const rise = risers(zd.base, e.nb.base), n = Math.abs(rise), s = Math.sign(rise), [lo, hi] = e.side === 0 || e.side === 3 ? [12, 44] : [4, 36];
    const sheet = n < 6 ? straight(r, s, n, flight(n, 9, 3), 3, 3, SIDE.RAIL, false) : KINDS.well(r, s, n, true);
    return seat(e, 'well', sheet, e.blk * B + r.int(lo, hi - sheet.L));
  });
  for (const q of done) q.top = Math.max(zd.base, q.nb.base) + 2.6 + STEP * (hash(q.seed, 2) % 4);
  return (zd.flights = done);
}

// What there is to see from the higher side of an edge into the lower one: { u0, u1 (along the zone that holds the stairs), style, hi (its floor),
// top (the ceiling over it), deep (how much of the lower zone is a hall for it) }, or null
function viewOf(world, host, q) {
  if (q.view !== undefined) return q.view;
  q.view = null;
  const nb = q.nb, n = Math.abs(risers(host.base, nb.base)), r = makeRng(hash(q.seed, 1530));
  if (n < 5 || fixed(nb) || fixed(host) || r() < 0.2) return null;
  const lo = host.base < nb.base ? host : nb;
  if (lo.arch === 'nested') return null;
  const u = q.blk * B, spans = [[u + 5, q.u0 - 2], [q.u0 + q.sheet.L + 2, u + B - 5]].sort((a, b) => b[1] - b[0] - a[1] + a[0]);
  let [u0, u1] = spans[0];
  if (u1 - u0 < 6) return null;
  if (u1 - u0 > 14 && r() < 0.4) { const len = r.int(8, u1 - u0 - 2); u0 = r.int(u0, u1 - len); u1 = u0 + len; }
  let deep = 3;
  if (!OPEN.includes(lo.arch)) {
    // (cut a hall out of it, as deep as its own staircases allow)
    const off = lo === host ? 0 : q.side < 2 ? (host.bz - lo.bz) * B : (host.bx - lo.bx) * B, side = lo === host ? q.side : q.side ^ 1;
    const others = planOf(world, lo).filter((o) => o !== q);
    for (deep = r.int(9, 15); deep >= 6; deep--) { const box = boxOf(side, lo.bw * B, lo.bh * B, u0 + off, u1 + off, 1, deep); if (!others.some((o) => meet(o.box, box, 1))) break; }
    if (deep < 6) return null;
  }
  const style = r.weighted([['parapet', 45], ['windows', 38], ['ledge', n <= 16 ? 14 : 0]]);
  return (q.view = { u0, u1, style, deep, hi: Math.max(host.base, nb.base), H: (host.base > nb.base ? host : nb).H, top: q.top, every: style === 'windows' ? r.int(4, 7) : r.pick([8, 10, 99]), seen: lo });
}

// A wooden coping over a balustrade: `list` its cells in a line, [x, z, top], next to one another. The steps of the wall go under it
function coping(c, list) {
  const n = list.length;
  if (n < 2) return;
  const dx = (list[1][0] - list[0][0]) / 2, dz = (list[1][1] - list[0][1]) / 2, y = (k) => list[k][2], colour = 0x604832;
  const lay = (x0, z0, y0, x1, z1, y1) => c.marks.push({ x0: c.gx0 + x0 + 0.5, z0: c.gz0 + z0 + 0.5, x1: c.gx0 + x1 + 0.5, z1: c.gz0 + z1 + 0.5, y0, y1, w: 0.56, colour });
  for (let k = 0; k < n - 1;) {
    const slope = y(k + 1) - y(k);
    let e = k + 1;
    while (e < n - 1 && e - k < 6 && Math.abs(y(e + 1) - y(e) - slope) < 0.01) e++;
    const p = k ? 0 : 1, q = e === n - 1 ? 1 : 0;   // (out to the ends of the first cell and the last)
    lay(list[k][0] - p * dx, list[k][1] - p * dz, y(k) - p * slope / 2, list[e][0] + q * dx, list[e][1] + q * dz, y(e) + q * slope / 2);
    k = e;
  }
}

// A staircase or a hall cut out of a row of arches leaves lintels with nothing to rest on at one end: they go up
// into the ceiling, one cell after another, as far as the next pier
function lintels(c) {
  if (!['arcade', 'maze', 'offices'].includes(c.zd.arch)) return;
  const { W, D, F, C, base } = c, low = (i) => F[i] > 5000 || C[i] < base + 2.9;
  for (let again = true, n = 0; again && n < 24; n++) {
    again = false;
    for (let z = 2; z < D - 1; z++) for (let x = 2; x < W - 1; x++) {
      const i = c.i(x, z);
      if (F[i] !== base || C[i] > base + 2.85) continue;
      for (const [o, t] of [[1, W], [W, 1]]) {   // (o: along it, t: through it)
        const high = Math.min(C[i + t], C[i - t]);
        if (F[i + t] < 5000 && F[i - t] < 5000 && high > C[i] + 0.35 && !(low(i + o) && low(i - o))) { C[i] = high; again = true; break; }
      }
    }
  }
}

export const stairs = {
  // the doorways: what `World.zonePortals` found for a zone, those between two heights put where their stairs are
  // (`level`: the height of their floor)
  ports(world, zd, ports) {
    for (const p of ports) {
      if (p.nb.base === zd.base) continue;
      const e = edgesOf(world, zd).find((o) => o.side === p.side && o.blk === p.blk), host = hostOf(zd, e);
      const q = planOf(world, host).find((o) => o.key === e.key);
      p.stair = q; p.held = host === zd; p.off = p.held ? 0 : p.side < 2 ? (host.bz - zd.bz) * B : (host.bx - zd.bx) * B;
      p.a = q.a + p.off; p.pos = p.a - p.blk * B; p.w = q.w; p.n = 0; p.level = q.y;
      p.kind = q.w < 3 ? 'door' : q.w < 7 ? 'opening' : 'wide';
      p.view = viewOf(world, host, q);
    }
  },
  reserve(c) {
    const { W, D, zd } = c;
    c.reach = [6, 6, 6, 6];   // how far in from each side somebody may have to walk past
    for (const p of c.ports) if (p.stair) {
      const q = p.stair, v = p.view, low = zd.base < p.nb.base;
      if (p.held) {
        c.markKeep(q.box[0] - 3, q.box[1] - 3, q.box[2] + 3, q.box[3] + 3);
        c.reach[p.side] = Math.max(c.reach[p.side], q.sheet.K + 4);
      }
      if (v) {
        const deep = low ? v.deep : 3;
        c.markKeep(...boxOf(p.side, W, D, v.u0 + p.off, v.u1 + p.off, 1, deep));
        if (low) c.reach[p.side] = Math.max(c.reach[p.side], deep + 1);
      }
      // a hall somebody looks down into, or that has an open flight in it, is as high as they are
      if (low && OPEN.includes(zd.arch) && (v || (p.held && !q.sheet.shut))) c.H = Math.max(c.H, Math.round((q.top - zd.base) / STEP) * STEP);
    }
    c.C.fill(c.base + c.H);
  },
  build(c, r) {
    const { W, D, base, zd, pal } = c;
    const at = (side, u, v) => (side === 0 ? [v, u] : side === 1 ? [W - v, u] : side === 2 ? [u, v] : [u, D - v]);
    const mine = c.ports.filter((p) => p.held);
    // the lamps the archetype hung there are in the way
    const taken = mine.map((p) => p.stair.box);
    // a high ceiling over part of the zone: the middle of the lamps on it
    const hall = (box, top, E) => {
      for (let z = Math.max(1, box[1]); z < Math.min(D, box[3]); z++) for (let x = Math.max(1, box[0]); x < Math.min(W, box[2]); x++) { const i = c.i(x, z); if (c.keep[i] && c.F[i] < 5000) c.C[i] = Math.max(c.C[i], top); }
      taken.push(box);
      const nx = Math.max(1, Math.round((box[2] - box[0]) / 9)), nz = Math.max(1, Math.round((box[3] - box[1]) / 9));
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++)
        if (r() < zd.lightP) c.light((box[0] + Math.round((box[2] - box[0]) * (i + 0.5) / nx) - 1) & ~1, (box[1] + Math.round((box[3] - box[1]) * (j + 0.5) / nz) - 1) & ~1, 2, 2, { E, hall: true });
    };
    const low = c.ports.filter((p) => p.stair && zd.base < p.nb.base);
    const halls = [];
    if (!OPEN.includes(zd.arch)) for (const p of low) {
      const q = p.stair, v = p.view;
      if (v) halls.push([boxOf(p.side, W, D, v.u0 + p.off, v.u1 + p.off, 1, v.deep), v.top]);
      // (an open flight up out of a low room: the room is cut away round it, as far as there is nothing else)
      if (p.held && !q.sheet.shut) halls.push([boxOf(p.side, W, D, q.u0 - 2, q.u0 + q.sheet.L + 2, 1, q.sheet.K + 3), q.top]);
    }
    for (const [box, top] of halls) hall(box, top, 0.9);
    c.pending = c.pending.filter((l) => l.hall || !taken.some((b) => meet([l.x, l.z, l.x + l.w, l.z + l.d], b, 0)));
    for (const p of mine) {
      const q = p.stair, sh = q.sheet, u = (a) => q.u0 + (q.flip ? sh.L - 1 - a : a), wm = sh.finish || (sh.shut ? pal.wall2 : pal.wall);
      const roof = Math.max(base + c.H, base < q.y && !sh.shut ? q.top : 0);
      for (const [a, v, f, h, o] of sh.cells) {
        const [x, z] = at(p.side, u(a), v), i = c.i(x, z);
        if (f === SOLID) { c.setSolid(x, z); continue; }
        c.single(x, z, base + f, h === null ? roof : base + h);
        c.fm[i] = o === RAIL ? LAYER.PLASTER : pal.floor; c.wm[i] = wm; c.cm[i] = pal.ceil;
      }
      // the rails, a line of cells at a time, along the wall and out from it
      const rails = new Map(sh.cells.filter((l) => l[4] === RAIL).map(([a, v, f]) => [a + v * 1000, base + f]));
      for (const [da, dv, d] of [[1, 0, 1], [0, 1, 1000]]) for (const k0 of rails.keys()) if (!rails.has(k0 - d) && rails.has(k0 + d)) {
        const list = [];
        for (let k = k0, a = k0 % 1000, v = Math.floor(k0 / 1000); rails.has(k); k += d, a += da, v += dv) list.push([...at(p.side, u(a), v), rails.get(k)]);
        coping(c, list);
      }
      const dark = frand(q.seed, 5) < 0.2;   // (some of them nobody has looked after)
      for (const [a, v, w, d] of sh.lamps) {
        const [x0, z0] = at(p.side, Math.min(u(a), u(a + w - 1)), v), [x1, z1] = at(p.side, Math.max(u(a), u(a + w - 1)), v + d - 1);
        c.light(Math.min(x0, x1), Math.min(z0, z1), Math.abs(x1 - x0) + 1, Math.abs(z1 - z0) + 1, dark ? { E: 0.8 } : { E: 0.8, stay: true, flick: frand(q.seed, 6, a) < 0.12 });
      }
    }
    // the wall between the two is this zone's to cut, on its W and N sides
    for (const p of c.ports) if (p.stair && !(p.side & 1)) {
      const q = p.stair, v = p.view, cut = (t, f, h, o) => { const [x, z] = at(p.side, t, 0), i = c.i(x, z); c.single(x, z, f, f + h); c.fm[i] = o || pal.floor; c.wm[i] = pal.wall; c.cm[i] = pal.ceil; };
      const host = p.held ? zd : p.nb, other = p.held ? p.nb : zd, up = p.w < 3 ? 2.2 : Math.min(3.2, other.H, other.base > host.base ? q.top - other.base : 9);
      for (let t = 0; t < p.w; t++) if (p.w < 12 || t % 6 !== 5 || t >= p.w - 1) cut(p.a + t, q.y, Math.max(2.2, up));
      if (!v) continue;
      let run = [];
      for (let t = v.u0 + 1; t < v.u1; t++) {
        if (t === v.u1 - 1 || (t - v.u0) % v.every === 0) { coping(c, run); run = []; continue; }
        if (v.style === 'parapet') run.push([...at(p.side, t + p.off, 0), v.hi + 1]);
        if (v.style === 'windows') cut(t + p.off, v.hi + 1, 1, LAYER.PLASTER);
        else if (v.style === 'parapet') cut(t + p.off, v.hi + 1, Math.min(v.H, v.top - v.hi) - 1, LAYER.PLASTER);
        else cut(t + p.off, v.hi, Math.min(v.H, v.top - v.hi));
      }
    }
    if (mine.length || halls.length) lintels(c);
  },
};
