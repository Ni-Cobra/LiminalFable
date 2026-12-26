// What was here before. The plainest rooms of a level are not given anything new: they show what has been taken out of them, or
// what somebody left on their way out. Runs last of all over a zone (`furnish` in worldgen.js), once its floors, doors and stairs
// are what they are, and changes nothing but by putting a few things down with a clear way round them (`put`).
//   offices  pale patches in the carpet where desks and cabinets stood, their dents, the plates and cables that served them; telephones
//            that were not wanted; the lines of partitions, a floor plan at full size; paler paper where pictures hung
//   mall     in shops where no light works any more: a machine that is still on, a lamp in a room set, a freezer, a form for pinning dresses on
//   baths    a chair, a row of loungers, a sign on the floor, a towel, a float in the water. Next to nothing, and never at the way out
import { piece } from './setpieces.js';
import { bathFinish, bathThings, mallThings } from './extras.js';

const SIDE = [[0, 1], [1, 0], [0, -1], [-1, 0]];
const HALLS = ['void', 'plinths', 'terrace', 'hills', 'pillars', 'arcade'];

// (what a floor and a wall of the offices were like when they were new: models-traces.js)
export const stood = (floor) => (floor === 1 || floor === 11 ? 'stoodcool' : 'stood');
const hung = (wall) => (wall === 3 ? 'hungcool' : wall === 6 || wall === 13 ? 'hungwarm' : 'hung');

export class Room {
  constructor(c, r) {
    this.c = c; this.r = r; this.lamps = new Uint8Array(c.W * c.D); this.used = new Uint8Array(c.W * c.D);
    for (const l of c.pending) for (let z = l.z; z < l.z + l.d; z++) for (let x = l.x; x < l.x + l.w; x++) if (c.inb(x, z)) this.lamps[c.i(x, z)] = 1;
  }
  // the height of the floor of [x0, x1) x [z0, z1), or null if it is not all one, dry, clear of furniture, and with somebody's height over it
  floor(x0, z0, x1, z1) {
    const { c } = this;
    if (x0 < 1 || z0 < 1 || x1 > c.W || z1 > c.D) return null;
    const y = c.F[c.i(x0, z0)];
    if (y > 5000) return null;
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) { const i = c.i(x, z); if (Math.abs(c.F[i] - y) > .01 || c.C[i] < y + 2.1 || c.wat[i] > y) return null; }
    return y;
  }
  free(x0, z0, x1, z1) { const { c } = this; for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) if (this.used[c.i(x, z)]) return false; return true; }
  take(x0, z0, x1, z1) { const { c } = this; for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) this.used[c.i(x, z)] = 1; }
  // something drawn at the cells a to b and nothing else (turn: rad, off its front)
  mark(name, a, b, front, y, h, turn = 0) { const { c } = this; if (name === 'stood') name = stood(c.fm[c.i(...a)]); piece(c, name, a, b, front, y, h, null); if (turn) c.props.at(-1).yaw += turn; }
  // something solid, w across and d deep, its front towards side s, its corner at (x, z): two cells clear all round, but that
  // its back may be to a wall (`wall`). False if there is not the room
  put(name, x, z, w, d, h, s, wall = false) {
    const { c } = this, [fx, fz] = SIDE[s], W = fx ? d : w, D = fx ? w : d;
    const y = this.floor(x, z, x + W, z + D);
    if (y === null || !this.free(x, z, x + W, z + D)) return false;
    for (let v = z - 2; v < z + D + 2; v++) for (let u = x - 2; u < x + W + 2; u++) {
      if (!c.inb(u, v)) return false;
      const i = c.i(u, v), inside = u >= x && v >= z && u < x + W && v < z + D;
      const back = fx > 0 ? x - u : fx < 0 ? u - x - W + 1 : fz > 0 ? z - v : v - z - D + 1;
      if (wall && back > 0) { if (back === 1 && !c.sol(u, v)) return false; continue; }
      if (Math.abs(c.F[i] - y) > .01 || c.C[i] < y + 2.19 || c.keep[i] || c.dd[i] || c.wat[i] > y || (inside && (this.lamps[i] || c.C[i] < y + h + .3))) return false;
      if (inside && c.zd.isStart && Math.hypot(u - 24, v - 24) < 6) return false;
    }
    piece(c, name, [x, z], [x + W - 1, z + D - 1], [fx, fz], y, h, c.fm[c.i(x, z)]);
    for (let v = z; v < z + D; v++) for (let u = x; u < x + W; u++) c.F[c.i(u, v)] = y + h;
    this.take(x, z, x + W, z + D);
    return true;
  }
  // is there plain wall behind cells (x, z) .. n of them along, whose fronts face side s? (as far as h over the floor)
  wall(x, z, s, n, h) {
    const { c } = this, [fx, fz] = SIDE[s], X = x + (fx ? 1 : n), Z = z + (fx ? n : 1);
    if (this.floor(x, z, X, Z) === null || !this.free(x, z, X, Z)) return false;
    for (let t = -1; t <= n; t++) {
      const u = x + (fx ? 0 : t), v = z + (fx ? t : 0);
      if (!c.sol(u - fx, v - fz)) return false;
      if (t >= 0 && t < n) { const i = c.i(u, v); if (c.dd[i] || c.C[i] < c.F[i] + h) return false; }
    }
    return true;
  }
  // `name` on it
  hang(name, x, z, s, n, y, h) { const [fx, fz] = SIDE[s]; if (name === 'hung') name = hung(this.c.wm[this.c.i(x, z)]); this.mark(name, [x, z], [x + (fx ? 0 : n - 1), z + (fx ? n - 1 : 0)], [fx, fz], this.c.F[this.c.i(x, z)] + y, h); this.take(x, z, x + (fx ? 1 : n), z + (fx ? n : 1)); }
}

// ------------------------------------------------------------------------------------------ the offices
// Where the desks of an open floor were: rows of them, all facing the same end
function desks(R, kind) {
  const { c, r } = R, across = r() < .5, L = across ? c.D : c.W, M = across ? c.W : c.D, at = (u, v) => (across ? [v, u] : [u, v]);
  const pu = r.int(6, 8), pv = r.int(5, 7), ou = r.int(4, 7), ov = r.int(4, 7), front = across ? [1, 0] : [0, 1], s = across ? 1 : 0;
  const served = r() < .7, pairs = r() < .4;   // (two and two, face to face)
  let left = 0, seen = 0;
  for (let v = ov, b = 0; v + 2 < M - 3; v += pairs && !(b & 1) ? 2 : pv, b++) for (let u = ou; u + 4 < L - 3; u += pu) {
    const p = at(u, v), q = at(u + 3, v + 1), y = R.floor(p[0], p[1], q[0] + 1, q[1] + 1);
    if (y === null || !R.free(p[0], p[1], q[0] + 1, q[1] + 1) || r() < .12) continue;
    // (one in thirty was not worth taking)
    if (++seen % 30 === 9 && left < 3 && R.put('desk', p[0], p[1], 4, 2, .8, s)) { left++; continue; }
    R.mark('stood', p, q, front, y, .1); R.take(p[0], p[1], q[0] + 1, q[1] + 1);
    const m = at(u + 1, v + 1), n = at(u + 2, v);
    if (served && r() < .6) R.mark('socket', m, m, front, y, .1);
    if (kind === 'phones' && r() < .8) R.mark('phone', n, n, front, y, .18, r.range(-.5, .5));
    if (r() < .05) R.mark('sheet', at(u + 3, v), at(u + 3, v), front, y, .01, r.range(-3, 3));
  }
}
// The lines of the partitions that made rooms of it: where they were screwed down there is still the glue
function plan(R) {
  const { c, r } = R, stroke = (x0, z0, x1, z1) => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 2));
    for (let k = 0; k < n; k++) {
      const at = (t) => [x0 + (x1 - x0) * t / n, z0 + (z1 - z0) * t / n], [a, b] = at(k), [d, e] = at(k + 1), x = Math.floor(Math.min(a, d)), z = Math.floor(Math.min(b, e));
      if (R.floor(Math.max(1, x - 1), Math.max(1, z - 1), x + 3, z + 3) === null || r() < .06) continue;
      c.marks.push({ x0: c.gx0 + a, z0: c.gz0 + b, x1: c.gx0 + d, z1: c.gz0 + e, w: .055, colour: 0x2a2013, lift: 0 });
    }
  };
  const cut = (x0, z0, x1, z1, depth) => {
    const w = x1 - x0, d = z1 - z0;
    if (Math.max(w, d) < 13 || (depth > 2 && r() < .3)) { if (r() < .4) { const x = x0 + r.int(1, Math.max(1, w - 5)), z = z0 + r.int(1, Math.max(1, d - 3)), y = R.floor(x, z, x + 4, z + 2); if (y !== null) R.mark('stood', [x, z], [x + 3, z + 1], [0, 1], y, .1); } return; }
    const vert = w > d, lo = vert ? x0 : z0, hi = vert ? x1 : z1, a = vert ? z0 : x0, b = vert ? z1 : x1, s = r.int(lo + 5, hi - 5), g = r.int(a + 1, Math.max(a + 1, b - 3));
    const run = (p, q) => { if (q > p) vert ? stroke(s, p, s, q) : stroke(p, s, q, s); };
    run(a, g); run(g + 2, b);   // (and that was a door)
    if (vert) { cut(x0, z0, s, z1, depth + 1); cut(s, z0, x1, z1, depth + 1); } else { cut(x0, z0, x1, s, depth + 1); cut(x0, s, x1, z1, depth + 1); }
  };
  const m = 4;
  for (const [a, b, d, e] of [[m, m, c.W - m, m], [m, c.D - m, c.W - m, c.D - m], [m, m, m, c.D - m], [c.W - m, m, c.W - m, c.D - m]]) stroke(a, b, d, e);
  cut(m, m, c.W - m, c.D - m, 0);
}
export function officeTraces(c, r) {
  const { W, D, zd } = c, R = new Room(c, r), size = zd.bw * zd.bh, hall = HALLS.includes(zd.arch);
  if (zd.isExit) return R;
  if (hall) {
    const kind = r.weighted([['desks', 34], ['phones', 14], ['plan', 24], ['none', zd.arch === 'void' ? 8 : 28]]);
    if (kind === 'plan') plan(R); else if (kind !== 'none') desks(R, kind);
    // (one or two things that stayed, on their own)
    if (['void', 'plinths', 'terrace'].includes(zd.arch)) for (let k = r.int(0, 2) + size - 1, t = 0; k > 0 && t < 60; t++) { const [n, w, d, h] = r.pick([['chair', 2, 2, .91], ['chair', 2, 2, .91], ['cartons', 2, 1, .84], ['files', 2, 1, 1.36], ['desk', 4, 2, .8]]); if (R.put(n, r.int(3, W - 6), r.int(3, D - 6), w, d, h, r.int(0, 3))) k--; }
  }
  // Pictures, all round a hall at one distance from each other; elsewhere here and there. And where cabinets had their backs to a wall
  const even = hall && r() < .5 ? r.int(7, 11) : 0, ph = r.int(0, 10), n = r.int(2, 3), y = 1.12 + .06 * r.int(0, 3), h = r.pick([.55, .7, .85]);
  if (even) for (let s = 0; s < 4; s++) for (let z = 1; z < D; z++) for (let x = 1; x < W; x++) {
    const t = (SIDE[s][0] ? z + c.gz0 : x + c.gx0) - ph;
    if (((t % even) + even) % even || !R.wall(x, z, s, n, 2.1)) continue;
    R.hang(r() < .07 ? 'picture' : 'hung', x, z, s, n, y, h);
  }
  const many = (hall ? 5 : zd.arch === 'offices' ? 13 : 9) * size;
  for (let k = 0, t = 0; k < many && t < 900 * size; t++) {
    const x = r.int(1, W - 2), z = r.int(1, D - 2), s = r.int(0, 3), what = r(), n = what < .5 ? r.int(2, 3) : r.int(2, 4);
    if (!R.wall(x, z, s, n, 2.1)) continue;
    if (what < .5) R.hang(r() < .12 ? 'picture' : 'hung', x, z, s, n, r.range(1.1, 1.3), r.range(.45, .8));
    else {
      R.hang('hung', x, z, s, n, .125, r.pick([1.24, 1.24, 1.86, .76]));
      const [fx, fz] = SIDE[s], deep = n > 2 ? 1 : r.int(1, 2), X = x + (fx < 0 ? 1 - deep : 0), Z = z + (fz < 0 ? 1 - deep : 0), w = fx ? deep : n, d = fx ? n : deep, f = R.floor(X, Z, X + w, Z + d);
      if (f !== null) R.mark('stood', [X, Z], [X + w - 1, Z + d - 1], [fx, fz], f, .1);
    }
    k++;
  }
  return R;
}

// ------------------------------------------------------------------------------------------ the baths
export function bathers(c, r) {
  const { W, D, zd } = c, R = new Room(c, r), size = zd.bw * zd.bh;
  if (zd.isExit) return;
  const state = bathFinish(c, r);
  const some = (n, f, goes = 80) => { for (let t = 0; n > 0 && t < goes; t++) if (f(r.int(2, W - 3), r.int(2, D - 3), r.int(0, 3))) n--; };
  const count = (p) => { let n = 0; for (let k = 0; k < size; k++) if (r() < p) n++; return n; };
  const deep = (x, z) => c.inb(x, z) && c.F[c.i(x, z)] < 5000 && c.wat[c.i(x, z)] > c.F[c.i(x, z)] + 1;
  // ---- what stands: loungers in a row, as if there were a sun; a few chairs, not together; a bench; where somebody sat to watch
  some(count(.75), (x, z, s) => {
    const [fx, fz] = SIDE[s], many = r.int(3, 9); let n = 0;
    for (let k = 0; k < many; k++) { const u = x + (fx ? 0 : k * 4), v = z + (fx ? k * 4 : 0); if (R.put('lounger', u, v, 2, 4, .36, s, true)) n++; else if (n) break; else if (!k) return false; }
    return n > 0;
  }, 300);
  some(count(1.2), (x, z, s) => R.put('bathchair', x, z, 1, 1, .82, s, r() < .7), 120);
  some(count(.45), (x, z, s) => R.put('tilebench', x, z, r.int(4, 7), 1, .45, s, true), 160);
  some(count(.3), (x, z, s) => { const [fx, fz] = SIDE[s]; return (deep(x + fx * 4, z + fz * 4) || deep(x + fx * 5, z + fz * 5)) && R.put('highchair', x, z, 2, 2, 1.9, s); }, 400);
  some(count(.5), (x, z, s) => R.wall(x, z, s, 2, 2.1) && (R.hang('lifering', x, z, s, 2, 0, 1.42), true), 160);
  // ---- what lies about, on level dry floor, and what is in the water
  const dry = (x, z) => { const y = R.floor(x, z, x + 1, z + 1); return y !== null && !R.used[c.i(x, z)] ? y : null; };
  const near = (x, z, n) => { for (const [a, b] of SIDE) for (let k = 1; k <= n; k++) if (deep(x + a * k, z + b * k)) return true; return false; };
  const lay = (name, x, z, h) => { const y = dry(x, z); if (y === null) return false; R.mark(name, [x, z], [x, z], SIDE[0], y, h, r.range(-3.1, 3.1)); R.take(x, z, x + 1, z + 1); return true; };
  some(count(.45), (x, z) => R.floor(x - 1, z - 1, x + 2, z + 2) !== null && lay('wetsign', x, z, .62));
  some(count(1.4), (x, z) => near(x, z, 3) && lay('float', x, z, .04), 200);
  some(count(1.3), (x, z) => (near(x, z, 4) || r() < .15) && lay('towel', x, z, .1), 200);
  some(count(1), (x, z) => { if (!lay('slipper', x, z, .06)) return false; if (r() < .6) lay('slipper', x + r.int(0, 1), z + 1, .06); return true; });
  some(count(.45), (x, z) => R.floor(x - 1, z - 1, x + 2, z + 2) !== null && lay('bucket', x, z, .27));
  some(count(1.6), (x, z) => { const i = c.i(x, z); if (!deep(x, z) || c.wat[i] < c.zd.base - 9) return false; R.mark('float', [x, z], [x, z], SIDE[0], c.wat[i] - .012, .04, r.range(-3.1, 3.1)); return true; }, 200);
  bathThings(R, state);
}

// ------------------------------------------------------------------------------------------ the mall
export function shopThings(c, r) {
  const { W, D, zd } = c, R = new Room(c, r), size = zd.bw * zd.bh, hall = zd.arch === 'hallway';
  if (zd.isExit) return;
  const lamps = c.pending.filter((l) => !l.dead && !(l.floor && l.E < .1) && (l.stay || c.world.power(c.gx0 + l.x, c.gz0 + l.z) > 0));
  const lit = (x, z, n) => lamps.some((l) => Math.hypot(l.x + l.w / 2 - x, l.z + l.d / 2 - z) < n);
  // what a shop sold, by what stands about (x, z), with no wall between
  const round = (x, z) => { const near = new Set(); for (const p of c.props) if (p.floor !== null && Math.hypot(p.x + p.w / 2 - c.gx0 - x, p.z + p.d / 2 - c.gz0 - z) < 9) { let clear = true; const n = 6, X = p.x + p.w / 2 - c.gx0, Z = p.z + p.d / 2 - c.gz0; for (let k = 1; k < n && clear; k++) if (c.sol(Math.floor(x + (X - x) * k / n), Math.floor(z + (Z - z) * k / n))) clear = false; if (clear) near.add(p.name); } return near; };
  const glow = (x, z, s, y, E, col) => { const [fx, fz] = SIDE[s]; c.light(x + fx, z + fz, 1, 1, { ghost: true, y: zd.base + y, E, col }); };
  let dark = 0, some = 2 * size;
  for (let k = 0; k < size; k++) if (r() < .8) dark++;
  for (let t = 0; t < 700 * size && (dark > 0 || some > 0); t++) {
    const x = r.int(2, W - 6), z = r.int(2, D - 6), s = r.int(0, 3), i = c.i(x, z);
    if (Math.abs(c.F[i] - zd.base) > .01 || (hall && c.C[i] > zd.base + 4.5)) continue;
    const [fx, fz] = SIDE[s], near = round(x, z), black = !lit(x, z, 10);
    if (black && dark > 0) {
      let done = false;
      if (near.has('bed') || near.has('sofa') || near.has('wardrobe')) { done = R.put('floorlamp', x, z, 1, 1, 1.6, s); if (done) { glow(x - fx, z - fz, s, 1.35, .5, 6); lamps.push({ x, z, w: 1, d: 1 }); } }
      else if ((near.has('shelf') || near.has('retail')) && !near.has('rack') && r() < .6) {
        // three or four of them end to end, and one that still has its light
        const n = r.int(2, 4), on = r.int(0, n - 1), got = [];
        for (let k = 0; k < n; k++) { const u = x + (fx ? 0 : k * 4), v = z + (fx ? k * 4 : 0); if (!R.put('freezer', u, v, 4, 2, .9, s)) { if (!k) break; continue; } got.push([u, v]); }
        if (got.length) { const [u, v] = got[Math.min(on, got.length - 1)]; c.light(u + (fx ? 0 : 1), v + (fx ? 1 : 0), 2, 2, { ghost: true, y: zd.base + 1.15, E: .5, col: 1 }); lamps.push({ x, z, w: 1, d: 1 }); done = true; }
      } else if (near.has('ladder') ? r() < .5 : !near.size && r() < .12) { done = R.put('worklamp', x, z, 1, 1, 1.5, s); if (done) { glow(x, z, s, 1.4, .8, 0); lamps.push({ x, z, w: 1, d: 1 }); } }
      else if (r() < .5) {   // back until there is a wall behind it
        let u = x, v = z, n = 0;
        while (n++ < 12 && !c.sol(u - fx, v - fz)) { u -= fx; v -= fz; }
        if (fx < 0) u--; if (fz < 0) v--;
        if (n < 12 && R.put('vending', u, v, 2, 2, 1.9, s, true)) {
          done = true; lamps.push({ x: u, z: v, w: 1, d: 1 });
          if (r() < .75) c.light(u + (fx > 0 ? 2 : fx ? -1 : r.int(0, 1)), v + (fz > 0 ? 2 : fz ? -1 : r.int(0, 1)), 1, 1, { ghost: true, y: zd.base + 1.2, E: .55, col: r.pick([1, 3, 5, 0]) });
        }
      }
      if (done) { dark--; continue; }
    }
    if (some > 0) {
      if (near.has('rack') && r() < .5) { if (R.put('dressform', x, z, 1, 1, 1.55, s)) some--; }
      else if ((near.has('shelf') || hall) && r() < .3 && R.put('trolley', x, z, 2, 2, 1, s)) some--;
      else if (near.has('ladder') && R.floor(x, z, x + 1, z + 1) !== null && R.free(x, z, x + 1, z + 1)) { R.mark('bucket', [x, z], [x, z], SIDE[s], zd.base, .27, r.range(-3, 3)); R.take(x, z, x + 1, z + 1); some--; }
    }
  }
  mallThings(R);
}
