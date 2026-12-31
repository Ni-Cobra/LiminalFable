// Level 5's gardens: a lawn indoors, artificial, under a ceiling, with hills and a sky painted round it; and trees.
//   sunken     terraces down to a pond that is balls (or water), and a slide into it from the top
//   mound      terraces up, to a tree and a bench
//   hedges     clipped, in rings round nothing much, with a way through each
//   lawn       open ground that rolls a little: a picket fence round nothing, a paddling pool, sand, a swing
//   grove      a ceiling as low as an office's, and trunks going up through the tiles of it in rows
// Down is easy here too: a terrace is a drop, or a bank to slide down, and up is by steps, which are somewhere else.
import { piece } from './setpieces.js';
import { relief } from './relief.js';
import { hash, vnoise } from './rng.js';
import { CELL, STEP, LAYER, distField, walkable } from './genlib.js';
import { noted } from './threshold.js';
import { plant, LEAF, GRASS } from './growth.js';
import { coping, tintOf, island, DOORWAY, slide, poles, strays, balloons, lamps, stand, toy, colours, q2, KIT, MURAL, LINO, TILES, PLY, AQUA, FLOOR, WET } from './arch-play.js';

export const GARDEN = {};
const RISE = 1;                              // from one terrace to the next (m): five steps
const SAND = LAYER.PLASTER;
const solidAt = (c, x, z) => !c.inb(x, z) || x < 1 || z < 1 || c.F[c.i(x, z)] > 5000;
const level = (c, x0, z0, x1, z1, y) => { for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) { if (x < 1 || z < 1 || !c.inb(x, z)) return false; const i = c.i(x, z); if (Math.abs(c.F[i] - y) > .01 || c.keep[i] || (c.bal && c.bal[i] > y) || c.wat[i] > y) return false; } return true; };

// The sun: a dish of white glass let into the ceiling, with a ring round it, warm, and never out
function sun(c, r, x, z, a = 5) {
  const at = [(c.gx0 + x) * CELL, (c.gz0 + z) * CELL], y = c.base + c.H, R = (a - .4) * CELL, N = 32;
  c.built.push({ k: 'disc', at, y: y - .05, r: R, down: true, tint: [1, 1, 1], skin: 4, glow: [2.5, 2.2, 1.75] });
  c.built.push({ k: 'roll', pts: Array.from({ length: N }, (_, e) => [at[0] + R * Math.cos(e / N * 2 * Math.PI), y - .09, at[1] - R * Math.sin(e / N * 2 * Math.PI)]), r: .09, flat: 1, closed: true, n: 6, tint: [.7, .66, .56], skin: 7, dim: 1.4 });
  for (let v = -a; v < a; v += 2) {
    const w = 2 * Math.round(Math.sqrt(Math.max(0, a * a - (v + 1) ** 2)) / 2);
    for (let u = -w; u < w; u += 4) { const wide = Math.min(4, w - u); c.light(x + u, z + v, wide, 2, { well: 0, stay: true, dead: false, flick: false, col: 1, E: .29, bare: true, sun: true }); }
  }
}
// something that stands with its feet in some of its cells and can be walked under: drawn from a prop, solid where its posts are
function frame(c, name, x0, z0, w, d, yaw, y, h, posts) {
  c.props.push({ name, x: c.gx0 + x0, z: c.gz0 + z0, w, d, yaw, y, h });
  for (const [x, z] of posts) { const f = c.fm[c.i(x, z)]; piece(c, 'post', [x, z], [x, z], [0, 1], y, 1.9, f); c.F[c.i(x, z)] += 1.9; }
}
function swings(c, r, x, z) {
  const long = r() < .5, w = long ? 8 : 4, d = long ? 4 : 8, y = c.F[c.i(x, z)];
  if (!level(c, x - 2, z - 2, x + w + 2, z + d + 2, y) || c.C[c.i(x, z)] - y < 2.6) return false;
  const yaw = long ? 0 : Math.PI / 2, seats = r() < .25 ? [-1] : [-1, 1];
  frame(c, 'swingframe', x, z, w, d, yaw, y, 2.2, long ? [[x, z], [x, z + 3], [x + 7, z], [x + 7, z + 3]] : [[x, z], [x + 3, z], [x, z + 7], [x + 3, z + 7]]);
  for (const s of seats) {   // (each by itself: it swings if you brush against it. One of them has been thrown over the bar)
    const X = long ? x + 4 + s * 1.5 : x + 2, Z = long ? z + 2 : z + 4 - s * 1.5;
    c.props.push({ name: 'swingseat', x: c.gx0 + X - .5, z: c.gz0 + Z - .5, w: 1, d: 1, yaw, y, h: s > 0 && r() < .3 ? 1.35 : .42 });
  }
  for (const s of seats) { const X = Math.floor(long ? x + 4 + s * 1.5 : x + 2), Z = Math.floor(long ? z + 2 : z + 4 - s * 1.5); for (const [a, b] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) if (c.inb(X + a, Z + b)) c.fm[c.i(X + a, Z + b)] = FLOOR; }   // (rubber, in case anybody should fall off)
  return true;
}
// a paddling pool set into the lawn
function pond(c, r, x, z, a, hue) {
  const y = c.F[c.i(x, z)], n = Math.ceil(a) + 2;
  if (!level(c, x - n, z - n, x + n, z + n, y)) return false;
  for (let v = -n; v < n; v++) for (let u = -n; u < n; u++) if (Math.hypot(u + .5, v + .5) < a) { const i = c.i(x + u, z + v); c.F[i] = y - .3; c.fm[i] = c.wm[i] = AQUA; c.wat[i] = y - .08; }
  c.props.push({ name: 'inflated', x: c.gx0 + x - n, z: c.gz0 + z - n, w: 2 * n, d: 2 * n, yaw: hue * Math.PI / 2, y, h: a * CELL });
  return true;
}
function sandpit(c, r, x, z, w, d) {
  const y = c.F[c.i(x, z)];
  if (!level(c, x - 2, z - 2, x + w + 2, z + d + 2, y)) return false;
  for (let v = z; v < z + d; v++) for (let u = x; u < x + w; u++) { const i = c.i(u, v); c.F[i] = y - .2; c.fm[i] = SAND; c.wm[i] = PLY; }
  c.grown.push({ k: 'sand', x: (c.gx0 + x) * CELL, y: y - .2, z: (c.gz0 + z) * CELL, x0: c.gx0 + x, z0: c.gz0 + z, x1: c.gx0 + x + w, z1: c.gz0 + z + d, seed: r.int(0, 1e6) });
  c.props.push({ name: 'kerb', x: c.gx0 + x, z: c.gz0 + z, w, d, yaw: 0, y: y - .2, h: .2 });
  if (r() < .7) stand(c, r.pick(['shapes', 'tower', 'toadstool']), x + 2 + r.int(0, Math.max(0, w - 7)), z + 2 + r.int(0, Math.max(0, d - 6)), r.int(0, 3));
  return true;
}
// pickets round a square of lawn like any other. No gate
function fenced(c, r, x, z, w, d) {
  const y = c.F[c.i(x, z)];
  if (!level(c, x - 2, z - 2, x + w + 2, z + d + 2, y)) return false;
  // (low enough to be got over with a jump, in and out)
  const side = (x0, z0, x1, z1, yaw, lx, lz) => { const n = Math.max(x1 - x0, z1 - z0); for (let k = 0; k < n; k += 6) { const m = Math.min(6, n - k), a = [x0 + lx * k, z0 + lz * k], b = [x0 + lx * (k + m - 1), z0 + lz * (k + m - 1)]; piece(c, 'picket', a, b, yaw, y, .7, GRASS); for (let q = 0; q < m; q++) c.F[c.i(a[0] + lx * q, a[1] + lz * q)] += .7; } };
  side(x, z, x + w, z + 1, [0, -1], 1, 0); side(x, z + d - 1, x + w, z + d, [0, 1], 1, 0); side(x, z + 1, x + 1, z + d - 1, [-1, 0], 0, 1); side(x + w - 1, z + 1, x + w, z + d - 1, [1, 0], 0, 1);
  return true;
}
// a bench with its face to a wall, or to a hedge
function faced(c, r, n) {
  for (let t = 0; t < 700 && n > 0; t++) {
    const s = r.int(0, 3), x = r.int(3, c.W - 5), z = r.int(3, c.D - 5), [dx, dz] = [[-1, 0], [1, 0], [0, -1], [0, 1]][s], far = s & 1 ? 3 : 2;
    const wall = (k) => { const u = x + dx * k, v = z + dz * k; return solidAt(c, u, v) || c.F[c.i(u, v)] > c.F[c.i(x, z)] + 1; };
    if (solidAt(c, x, z) || wall(far) || !wall(far + 1)) continue;
    if (stand(c, 'parkbench', x, z, s)) n--;
  }
}
// Trees wherever there is room for one, no nearer than `gap` cells to the last. where: which cells will do
function trees(c, r, n, gap, o = {}, where = null) {
  const at = c.grown.filter((g) => g.k === 'tree').map((g) => [g.x / CELL - c.gx0, g.z / CELL - c.gz0]);
  for (let t = 0; t < 60 * n && n > 0; t++) {
    const x = r.int(5, c.W - 7), z = r.int(5, c.D - 7);
    if (at.some(([a, b]) => Math.hypot(a - x, b - z) < gap) || (where && !where(x, z)) || (c.bal && c.bal[c.i(x, z)] > -5000) || c.wat[c.i(x, z)] > -5000) continue;
    // (its leaves may hang over a drop, but do not grow into the wall)
    const form = o.form || r.weighted([['broad', 62], ['ball', 12], ['cone', 16], ['bare', 7]]), wide = form === 'broad' ? 4 : 2;
    if (x - wide < 1 || z - wide < 1 || x + wide >= c.W || z + wide >= c.D) continue;
    let ok = true;
    for (let v = -wide; v <= wide && ok; v += 2) for (let u = -wide; u <= wide; u += 2) { const i = c.i(x + u, z + v); if (c.F[i] > c.F[c.i(x, z)] + 1.7) { ok = false; break; } }
    if (!ok || !plant(c, r, x, z, { ...o, form, thick: form === 'broad' && r() < .22 })) continue;
    at.push([x, z]); n--;
  }
}

GARDEN.garden = {
  H: (r, lv, big) => (big >= 4 ? r.pick([3, 5.4, 6.4, 7.6]) : big === 2 ? r.pick([3, 4.6, 5.4, 6.4]) : r.pick([3, 4.6, 5, 5.4])),
  gen(c, r) {
    const { W, D, base, H } = c, big = c.zd.bw * c.zd.bh, hue = colours(r);
    c.fm.fill(GRASS); c.wm.fill(MURAL); c.cm.fill(TILES);
    c.grown.push({ k: 'hedges', x: 0, y: 0, z: 0 });
    // how far it is to a wall or to a doorway: everything here is laid out by that, so it has the shape of the room, and of the ways in
    const src = new Uint8Array(W * D);
    for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) if (c.keep[x + z * W] || x <= 1 || z <= 1 || x >= W - 1 || z >= D - 1) src[x + z * W] = 1;
    const far = distField(W, D, src, true), deep = far.reduce((a, b) => Math.max(a, b), 0);
    const kind = H < 3.5 ? 'grove' : r.weighted([['sunken', 44], ['mound', H > 5.3 ? 20 : 0], ['hedges', 24], ['lawn', 26]]);
    const mid = () => { let best = 0; for (let i = 1; i < far.length; i++) if (far[i] > far[best]) best = i; return [best % W, (best / W) | 0]; };
    if (kind !== 'grove') {
      for (let b = 0; b < c.zd.bh; b++) for (let a = 0; a < c.zd.bw; a++) if (r() < (big === 1 ? 1 : .6)) sun(c, r, a * 48 + r.int(17, 31), b * 48 + r.int(17, 31), r.pick([5, 6, 7]));
      lamps(c, r, r.pick([9, 10, 12]), { E: 1.4 });
    }
    GROUNDS[kind](c, r, { far, deep, mid: mid(), hue, big });
    // (a lamp is made as strong as its height over what is under it asks (worldgen.js). Over a pond three metres down that is a glare: the sun is the same sun everywhere)
    for (const l of c.pending) if (l.sun) { let f = 1e4; for (let v = l.z; v < l.z + l.d; v++) for (let u = l.x; u < l.x + l.w; u++) if (c.F[c.i(u, v)] < 5000) f = Math.min(f, c.F[c.i(u, v)]); if (f < base) l.E *= (H / (H + base - f)) ** 1.6; }
    // (somewhere in one of the trees a bird sings, off a tape: roomtone.js)
    const all = c.grown.filter((g) => g.k === 'tree');
    if (all.length && r() < .75) { const g = r.pick(all); c.props.push({ name: 'birdsong', x: Math.floor(g.x / CELL), z: Math.floor(g.z / CELL), w: 1, d: 1, yaw: 0, y: base, h: 0 }); }
    faced(c, r, 2 * big);
    strays(c, r, .4);
    if (r() < .3) balloons(c, r, W / 2, D / 2, 3 * big, W / 3, .1);
  },
};

const GROUNDS = {
  // ---- terraces, up (`way` 1) or down (-1)
  terraces(c, r, { far, deep }, way, most, wide) {
    const { W, D, base } = c, n = Math.min(most, Math.floor((deep - 5) / wide)), edge = r() < .6 ? PLY : LEAF, T = new Int8Array(W * D);
    for (let i = 0; i < far.length; i++) {
      const k = far[i] <= 0 ? 0 : Math.max(0, Math.min(n, Math.floor((far[i] - 4) / wide) + (far[i] >= 4 ? 1 : 0)));
      T[i] = k; c.F[i] = base + way * k * RISE;
    }
    // the steps from each to the next: four cells wide, cut into the higher of the two. (u, v): out of the lower one, and across
    for (let k = 1; k <= n; k++) {
      const at = [];
      for (let z = 6; z < D - 6; z++) for (let x = 6; x < W - 6; x++) if (T[x + z * W] === (way > 0 ? k : k - 1)) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const hi = T[x + z * W], lo = way > 0 ? k - 1 : k;
        let ok = true;
        for (let v = -1; v < 5 && ok; v++) for (let u = -3; u < 6; u++) { const a = x + dx * u + dz * v, b = z + dz * u + dx * v; if (!c.inb(a, b) || T[a + b * W] !== (u < 0 ? lo : hi)) { ok = false; break; } }
        if (ok) at.push([x, z, dx, dz]);
      }
      r.shuffle(at);
      // (every piece of it has to have some: one that has no room for them is not there)
      const part = new Int16Array(W * D), steps = [];
      let parts = 0;
      // (a body is two cells wide: pieces that only touch at a corner are not one)
      const room = (i) => T[i] >= k && T[i + 1] >= k && T[i + W] >= k && T[i + W + 1] >= k, seen = new Uint8Array(W * D);
      for (let i = 0; i < T.length; i++) if (!seen[i] && room(i)) { const Q = [i]; seen[i] = 1; parts++; while (Q.length) { const a = Q.pop(); for (const j of [a, a + 1, a + W, a + W + 1]) part[j] ||= parts; for (const j of [a - 1, a + 1, a - W, a + W]) if (!seen[j] && room(j)) { seen[j] = 1; Q.push(j); } } }
      for (let i = 0; i < T.length; i++) if (T[i] >= k && !part[i]) { T[i] = k - 1; c.F[i] = base + way * (k - 1) * RISE; }
      for (let e = 1; e <= parts; e++) {
        const done = [];
        for (const q of at) {
          const [x, z, dx, dz] = q, i = c.i(way > 0 ? x : x - dx, way > 0 ? z : z - dz);
          if (part[i] !== e || done.length > 1 + (n > 1 && W > 48) || done.some(([a, b]) => Math.hypot(a - x, b - z) < 16)) continue;
          done.push(q);
        }
        if (!done.length) for (let i = 0; i < T.length; i++) if (part[i] === e) { T[i] = k - 1; c.F[i] = base + way * (k - 1) * RISE; }
        steps.push(...done);
      }
      for (const [x, z, dx, dz] of steps) {
        const low = base + way * (way > 0 ? k - 1 : k) * RISE;
        for (let v = 0; v < 4; v++) for (let u = 0; u < 4; u++) { const i = c.i(x + dx * u + dz * v, z + dz * u + dx * v); c.F[i] = low + (u + 1) * STEP; c.fm[i] = LINO; T[i] = way > 0 ? -1 : -2; }
      }
    }
    for (let i = 0; i < T.length; i++) if (T[i] < 0) T[i] = 0;
    // what holds each terrace up is planks, or a hedge
    for (let z = 1; z < D; z++) for (let x = 1; x < W; x++) if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => { const f = c.inb(x + a, z + b) ? c.F[c.i(x + a, z + b)] : 0; return f < 5000 && f > c.F[c.i(x, z)] + .3; })) c.wm[c.i(x, z)] = edge;
    return n;
  },
  sunken(c, r, o) {
    const { W, D, base, H } = c, { far, deep, hue, big } = o, wide = r.pick([5, 6]), n = this.terraces(c, r, o, -1, big > 1 ? r.pick([2, 3, 3]) : r.pick([1, 2, 2]), wide), low = c.F.reduce((a, b) => Math.min(a, b), base);
    // the pond in the middle: balls, mostly
    const from = 4 + (n - 1) * wide + 4, balls = r() < .72, deepest = r.range(.9, 2.4), in1 = new Uint8Array(W * D);
    let any = 0;
    for (let z = 2; z < D - 2; z++) for (let x = 2; x < W - 2; x++) { const i = c.i(x, z); if (far[i] >= from && Math.abs(c.F[i] - low) < .01) in1[i] = 1; }
    for (let z = 2; z < D - 2; z++) for (let x = 2; x < W - 2; x++) {   // (three cells across wherever it is anything)
      const i = c.i(x, z);
      let all = 1; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) all &= +(in1[i + u + v * W] > 0);
      if (all) for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) in1[i + u + v * W] = 2;
    }
    for (let i = 0; i < in1.length; i++) if (in1[i] === 2) {
      any++;
      if (balls) { c.F[i] = low - q2(Math.min(deepest, .5 + .3 * Math.max(0, far[i] - from))); c.bal[i] = low - .1; c.fm[i] = FLOOR; c.wm[i] = hue[0]; }
      else { c.F[i] = low - .4; c.wat[i] = low - .1; c.fm[i] = AQUA; c.wm[i] = AQUA; }
    }
    coping(c, low, balls ? tintOf(hue[1]) : [.62, .6, .55], { dug: (i) => in1[i] === 2, h: .06 });
    // an island, if there is room for one, and a tree on it
    if (any > 420) for (let t = 0; t < 40; t++) {
      const x = r.int(8, W - 9), z = r.int(8, D - 9), a = 3;
      let ok = true;
      for (let v = -a - 3; v <= a + 3 && ok; v++) for (let u = -a - 3; u <= a + 3; u++) if (!c.inb(x + u, z + v) || in1[c.i(x + u, z + v)] !== 2) { ok = false; break; }
      if (!ok) continue;
      for (let v = -a; v < a; v++) for (let u = -a; u < a; u++) if (Math.hypot(u + .5, v + .5) <= a - .2) { const i = c.i(x + u, z + v); c.wat[i] = -1e4; in1[i] = 0; }
      island(c, x, z, a, true, low, GRASS);
      plant(c, r, x, z, { form: 'broad', near: 1, R: r.range(1.8, 2.5) });
      break;
    }
    trees(c, r, 6 * big + 1, 9);
    // (last, so that it can keep clear of all of it)
    if (balls && any > 60 && n > 1) this.chute(c, r, in1, low, hue, (from - 3) * CELL + 1.6);   // (about how far it is to the balls)
  },
  // the bank: a panel on the top edge with a hole in it, and out of that a slide over the terraces and into the balls
  chute(c, r, pool, low, hue, reach) {
    const { W, D, base, H } = c, over = (px, pz, py) => { const x = Math.floor(px / CELL) - c.gx0, z = Math.floor(pz / CELL) - c.gz0; if (!c.inb(x, z)) return false; const i = c.i(x, z); return c.F[i] < 5000 && (pool[i] === 2 ? py > c.bal[i] + .1 : py > c.F[i] + .12); };
    const at = [];
    for (let z = 5; z < D - 5; z++) for (let x = 5; x < W - 5; x++) if (Math.abs(c.F[c.i(x, z)] - base) < .01) for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const f = (u, v) => c.F[c.i(x + dx * u + dz * v, z + dz * u + dx * v)];
      if ([-1, 0, 1, 2].every((v) => Math.abs(f(0, v) - base) < .01 && Math.abs(f(-1, v) - base) < .01 && Math.abs(f(-2, v) - base) < .01 && f(1, v) < base - .9 && f(2, v) < base - .9) && ![0, 1].some((v) => c.keep[c.i(x + dz * v, z + dx * v)] || c.keep[c.i(x - dx * 2 + dz * v, z - dz * 2 + dx * v)])) at.push([x, z, dx, dz]);
    }
    r.shuffle(at);
    for (const [x, z, dx, dz] of at.slice(0, 80)) {
      const wx = (c.gx0 + x + .5 + dx * .5 + dz * .5) * CELL, wz = (c.gz0 + z + .5 + dz * .5 + dx * .5) * CELL;   // (the middle of the hole, on the outside of the panel)
      // (over the first metre it is still in the hole; and it must have come down among the balls well before it lets go)
      const ok = (px, pz, py) => { const s = (px - wx) * dx + (pz - wz) * dz; if (s < .8) return Math.abs((px - wx) * dz + (pz - wz) * dx) < .3; if (py === undefined) { const a = Math.floor(px / CELL) - c.gx0, b = Math.floor(pz / CELL) - c.gz0; return c.inb(a, b) && pool[c.i(a, b)] === 2; } return [[0, 0], [.78, 0], [-.78, 0], [0, .78], [0, -.78]].every(([a, b]) => s + a * dx + b * dz < .05 || over(px + a, pz + b, py)); };
      if (!slide(c, r, wx - dx * .5, base + .1, wz - dz * .5, dx, dz, low + .3, ok, { tube: r() < .35, steep: Math.max(.24, Math.min(.5, (base - low - .4) / (reach * r.range(.95, 1.3)))), lead: reach * r.range(.5, 1.2), tries: 16, clear: true })) continue;
      for (const v of [-1, 0, 1, 2]) {
        const a = x + dz * v, b = z + dx * v, hole = v === 0 || v === 1;
        c.column(a, b, hole ? [[base, base + DOORWAY, { f: GRASS, w: hue[1], c: hue[1] }], [base + 2, base + H, { f: hue[2], w: MURAL, c: TILES }]] : [[base + 2, base + H, { f: hue[2], w: MURAL, c: TILES }]]);
        for (const s of [-1, 1]) c.wm[c.i(a + dx * s, b + dz * s)] = hue[1];
      }
      poles(c, c.slides[c.slides.length - 1]);
      return;
    }
  },
  mound(c, r, o) {
    const n = this.terraces(c, r, o, 1, Math.min(o.big > 1 ? 3 : 2, Math.floor((c.H - 3.1) / RISE)), r.pick([6, 7])), [x, z] = o.mid, y = c.F[c.i(x, z)];
    plant(c, r, x, z, { form: 'broad', R: r.range(2, 2.7), thick: true });
    for (let t = 0, k = 0; t < 60 && k < 2; t++) if (stand(c, 'parkbench', x + r.int(-7, 7), z + r.int(-7, 7), r.int(0, 3))) k++;
    trees(c, r, 5 * o.big + n, 9, {}, (a, b) => Math.abs(c.F[c.i(a, b)] - y) > .01);
    for (let k = 0; k < o.big; k++) for (let t = 0; t < 20; t++) if (sandpit(c, r, r.int(6, c.W - 16), r.int(6, c.D - 16), r.pick([6, 8]), r.pick([6, 8]))) break;
  },
  // ---- rings of hedge, one in another
  hedges(c, r, { far, deep, mid, big, hue }) {
    const { W, D, base } = c, step = r.pick([6, 6, 7]), from = 4, tall = c.H > 4.9 && r() < .4, ring = (i) => (far[i] < from || far[i] > deep - 3 ? -1 : (far[i] - from) % step < 2 ? Math.floor((far[i] - from) / step) : -1);
    const hedge = new Uint8Array(W * D);
    for (let i = 0; i < hedge.length; i++) { const k = ring(i); if (k >= 0) hedge[i] = k + 1; }
    // the ways through: some at random, and then as many as it takes to join it all up. (The gaps are not in line)
    const gaps = [], cut = (i, d) => { const [dx, dz] = d, x = i % W, z = (i / W) | 0; for (let v = 0; v < 3; v++) for (let u = 0; u < 2; u++) hedge[c.i(x + dx * u + dz * v, z + dz * u + dx * v)] = 0; };
    for (let z = 4; z < D - 5; z++) for (let x = 4; x < W - 5; x++) for (const d of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [dx, dz] = d; let ok = true;
      for (let v = -1; v < 4 && ok; v++) for (let u = -2; u < 4; u++) { const a = x + dx * u + dz * v, b = z + dz * u + dx * v; if (!c.inb(a, b) || (hedge[c.i(a, b)] > 0) !== (u === 0 || u === 1)) { ok = false; break; } }
      if (ok) gaps.push([c.i(x, z), d]);
    }
    r.shuffle(gaps);
    const taken = [], clear = (i) => taken.every((j) => Math.hypot(i % W - j % W, ((i / W) | 0) - ((j / W) | 0)) > 9);
    for (const [i, d] of gaps) if (taken.length < 2 * big && clear(i)) { cut(i, d); taken.push(i); }
    for (let turn = 0; turn < 60; turn++) {
      const seen = new Uint8Array(W * D), Q = [];
      for (let i = 0; i < seen.length; i++) if (far[i] >= 0 && far[i] < from && i % W > 1 && i > 2 * W && !hedge[i]) { seen[i] = 1; Q.push(i); }
      while (Q.length) { const i = Q.pop(); for (const j of [i - 1, i + 1, i - W, i + W]) if (far[j] > 0 && !hedge[j] && !seen[j]) { seen[j] = 1; Q.push(j); } }
      const way = gaps.find(([i, d]) => { const j = i - d[0] - d[1] * W, k = i + 2 * (d[0] + d[1] * W); return hedge[i] && seen[j] !== seen[k]; });
      if (!way) break;
      cut(...way); taken.push(way[0]);
    }
    const high = (k) => (tall && k % 2 ? 2.2 : 1.2) ;
    for (let z = 1; z < D; z++) for (let x = 1; x < W; x++) { const i = c.i(x, z); if (hedge[i]) { c.F[i] = base + high(hedge[i]); c.fm[i] = LEAF; } }
    for (let z = 1; z < D - 1; z++) for (let x = 1; x < W - 1; x++) { const i = c.i(x, z); if (!hedge[i] && (hedge[i - 1] || hedge[i + 1] || hedge[i - W] || hedge[i + W])) c.wm[i] = LEAF; }
    // and in the middle of it all
    const [x, z] = mid;
    if (!r.weighted([[() => plant(c, r, x, z, { form: 'broad', R: 2 }), 40], [() => sandpit(c, r, x - 3, z - 3, 6, 6), 20], [() => stand(c, 'parkbench', x - 1, z, r.int(0, 3)), 30], [() => fenced(c, r, x - 2, z - 2, 5, 5), 20]])()) stand(c, 'toadstool', x, z, 0);
    // (balls and cones on stalks, at the corners of the paths)
    for (let t = 0, n = 5 * big; t < 600 && n > 0; t++) { const a = r.int(4, W - 5), b = r.int(4, D - 5); if (Math.abs(c.F[c.i(a, b)] - base) < .01 && far[c.i(a, b)] < from + 1 && plant(c, r, a, b, { form: r.pick(['ball', 'ball', 'cone']) })) n--; }
  },
  // ---- open ground
  lawn(c, r, { far, hue, big }) {
    const { W, D, base } = c, sd = r.int(0, 1e6), high = r.pick([0, .8, 1.4]), h = new Float32Array(W * D);
    if (high) {
      for (let i = 0; i < h.length; i++) h[i] = Math.max(0, far[i] < 3 ? 0 : Math.min((far[i] - 2) * .1, high * 1.9 * (vnoise(sd, (i % W) / 13, ((i / W) | 0) / 13) - .34)));
      walkable(h, W, D);
      for (let i = 0; i < h.length; i++) c.F[i] = base + q2(h[i]);
      relief(c, () => true, h.map((v) => base + v));
    }
    const tries = (n, f) => { for (let t = 0; t < 50 && n > 0; t++) if (f(r.int(6, W - 18), r.int(6, D - 18))) n--; };
    tries(big, (x, z) => pond(c, r, x + 6, z + 6, r.range(3.4, 5.6), r.int(0, 3)));
    tries(big, (x, z) => swings(c, r, x, z));
    tries(Math.ceil(big * .7), (x, z) => fenced(c, r, x, z, r.int(6, 9), r.int(6, 9)));
    tries(Math.ceil(big * .7), (x, z) => sandpit(c, r, x, z, r.pick([6, 8, 10]), r.pick([6, 8])));
    trees(c, r, 7 * big, 8);
    for (let t = 0, n = 2 * big; t < 200 && n > 0; t++) if (stand(c, r.pick(['seesaw', 'parkbench', 'rocker', 'toadstool']), r.int(4, W - 9), r.int(4, D - 9), r.int(0, 3))) n--;
  },
  // ---- trunks through the ceiling, in rows, and the rest of each of them somewhere over it
  grove(c, r, { far, big, deep }) {
    const { W, D, base } = c, step = r.pick([7, 8, 9]), o = r.int(3, step), dx = r() < .5 ? 0 : step >> 1;
    lamps(c, r, step, { E: 1.45 });
    // a hollow in the middle of it, a step at a time
    const sink = r() < .55 ? r.range(1, 2) : 0;
    if (sink) for (let i = 0; i < far.length; i++) if (far[i] > 6) c.F[i] = base - Math.min(q2(sink), STEP * Math.floor((far[i] - 5) / 2 + .01));
    if (sink) relief(c, () => true);
    let n = 0;
    for (let z = o, k = 0; z < D - 3; z += step, k++) for (let x = o + (k & 1) * dx; x < W - 3; x += step) {
      const q = hash(c.zd.seed, x, z, 5) % 100;
      if (q < 9) continue;   // (one is missing here and there, and the hole in the ceiling with it)
      if (plant(c, r, x, z, { form: 'trunk', near: 0, thick: q > 84 })) n++;
    }
    for (let k = 0; k < big; k++) for (let t = 0; t < 30; t++) if (pond(c, r, r.int(9, W - 10), r.int(9, D - 10), 3, r.int(0, 3))) break;
  },
};
for (const a of Object.values(GARDEN)) a.gen = noted(a.gen);
