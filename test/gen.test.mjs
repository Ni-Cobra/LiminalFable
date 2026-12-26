// Headless checks for the generator: every portal of every zone must be mutually reachable on
// foot (and, where a wall has holds on it, by climbing it: src/genlib.js `climbTop`), and nowhere
// you can fall into may be impossible to walk back out of (pits excepted).
// On the estate a portal may be upstairs (`up`): it must have a way down, and if it is
// entered from this side (`from`: the face of the line it is reached from, -1 both) a way up to it
// too; one that is only a way out of the next zone (a crossing that ends over a balcony) need not.
// Water too deep to stand in is swum (src/genlib.js): a body rests on it SWIM under the surface
// (holding Space), and may climb out onto any floor at most CLIMB above the surface. It may also
// let itself sink, as deep as the water goes; so nothing may come lower over deep water than a
// swimmer's head, or a body swimming back up could be held under.
import { World, LEVELS, B, STEP, PIT_DEPTH, NOWATER } from '../src/worldgen.js';
import { SWIM, CLIMB, STOREYS, STEP_UP, LEDGE_UP, STOOP, BODY as EYE, SIDES, FLOOR, FLOOR_LOW, floorOf, ceilOf, newStances, stances, sameSpaces, climbTop, holdOf } from '../src/genlib.js';
import { junction } from '../src/sections.js';
import { under, onBelt } from '../src/belts.js';
import { Player } from '../src/player.js';
import { Cells } from './lib/cells.mjs';
import { checkRock } from './lib/rock.mjs';

// The level 1 exit is a pool with the light at the bottom: someone who lets go of Space at its
// surface should reach the bottom promptly. Check the duration of the descent.
function diveExit(w, e) {
  // (main.js keeps what exitInfo gives it, and once wrote over the depth of the pool)
  if (!Object.isFrozen(e)) return { err: 'anybody can write on what exitInfo returns' };
  if (w.exitProgress(e, e.x, e.y, e.z).fade > 0) return { err: 'it begins at the surface' };
  const p = new Player(new Cells(w)), DT = 1 / 60;
  p.spawn({ x: e.x + 0.1, z: e.z + 0.1, y: e.y - SWIM, yaw: 0, falling: false });
  const keys = { Space: true };
  for (let k = 0; k < 30; k++) p.update(DT, keys);
  keys.Space = false;
  let fade = 0;
  for (let t = 0; t < 40; t += DT) {
    p.update(DT, keys);
    const pr = w.exitProgress(e, p.x, p.y, p.z);
    fade = Math.max(fade, pr.fade);
    if (pr.done) return p.held < 10 ? { held: p.held } : { err: `descent took ${p.held.toFixed(1)} s` };
  }
  return { err: `never got there (fade ${fade.toFixed(2)}, stopped at ${(e.y - p.y).toFixed(1)} m under)` };
}

const UP = STEP_UP + 1e-3, LEAP = LEDGE_UP + .02;

function analyze(world, zd) {
  const d = world.getData(zd);
  const M = 3, W = d.W + 2 * M, D = d.D + 2 * M, N = W * D;
  const reg = world.fillRegion(d.gx0 - M, d.gz0 - M, W, D);
  const F = reg.F, C = reg.C, wat = reg.wat, cells = { ci: 0, cell(x, z) { this.ci = x + z * W; return reg; } };
  const allow = new Uint8Array(N);
  for (let z = 0; z < d.D; z++) for (let x = 0; x < d.W; x++) allow[x + M + (z + M) * W] = 1;
  const anchors = [], upper = [];   // { a: footprint, p: portal }
  for (const p of d.ports) {
    for (let t = 0; t < p.w; t++) for (let k = 1; k <= M; k++) {
      let x, z;
      if (p.side === 0) { x = -k; z = p.a + t; } else if (p.side === 1) { x = d.W - 1 + k; z = p.a + t; }
      else if (p.side === 2) { x = p.a + t; z = -k; } else { x = p.a + t; z = d.D - 1 + k; }
      allow[x + M + (z + M) * W] = 1;
    }
    // (at the foot, or the top, of a climb: clear of the wall)
    // (between two sections of the baths, sections.js: on the upper side of the wall, whichever that is)
    const q = p.climb ? 1 : 0, near = p.j ? M - 1 + (p.lower ? -1 : 2) : M - 1 - q, far = p.j ? M - 1 + (p.lower ? 2 : -1) : M - 1 + 2 * q;
    let a;
    if (p.side === 0) a = [near, p.a + M]; else if (p.side === 1) a = [d.W + far, p.a + M];
    else if (p.side === 2) a = [p.a + M, near]; else a = [p.a + M, d.D + far];
    (p.up ? upper : anchors).push({ a, p });
  }
  for (let i = 0; i < N; i++) if (!allow[i]) for (const s of [reg, ...(reg.decks || [])]) s.F[i] = s.C[i] = 1e4;
  // a node is a place to stand on a 2x2-cell footprint: position * STOREYS + which of them, from the
  // bottom up (src/genlib.js `stances`: on the highest thing under it, floor or deep water, every
  // side-by-side pair of cells no more than a step apart, with headroom)
  const NN = N * STOREYS, count = new Uint8Array(N), S = newStances();
  const valid = new Uint8Array(NN), stand = new Float32Array(NN), head = new Float32Array(NN), swim = new Uint8Array(NN), leave = new Float32Array(NN), at = new Uint16Array(NN);
  for (let z = 0; z < D - 1; z++) for (let x = 0; x < W - 1; x++) {
    const i = x + z * W, n = stances(S, cells, x, z);
    count[i] = n;
    for (let k = 0; k < n; k++) {
      if (S.stand[k] < zd.base - PIT_DEPTH + 5) continue;       // inside the exit pit: not a place
      const a = i * STOREYS + k;
      valid[a] = 1; stand[a] = S.stand[k]; head[a] = S.head[k]; swim[a] = S.swim[k]; leave[a] = S.out[k]; at[a] = S.at[k];
    }
  }
  // can a body on a get to b, `dist` cells away towards `side`? (generous: anything someone might
  // manage, or be carried to)
  const edge = (a, b, dx, dz, dist, side, generous) => {
    if (!valid[a] || !valid[b]) return false;
    if (runs && !generous && against(a, b, dx, dz)) return false;
    if (dist === 2 && side >= 0 && stand[b] > stand[a] + UP && head[a] >= stand[b] + EYE) {
      const p = (a / STOREYS) | 0, top = climbTop(cells, p % W, (p / W) | 0, at[a], stand[a], side);
      if (top !== null && Math.abs(top - stand[b]) <= UP) return true;
    }
    // along a wall you hang on, onto something beside it
    if (generous && dist === 1 && stand[b] > stand[a] + UP && head[a] >= stand[b] + EYE) for (const s of side < 2 ? [2, 3] : [0, 1]) if (held(a, s) && held(b, s)) return true;
    if (!sameSpaces(at[a], at[b], dx, dz)) return false;             // cannot change storey inside a cell
    // (up with their hands: src/getup.js; onto something next to them or a cell further on)
    if (generous && !swim[a] && side >= 0 && stand[b] <= stand[a] + LEAP && head[a] >= stand[b] + STOOP && head[b] > stand[a]) return true;
    const out = swim[a] && stand[b] <= leave[a];                     // climbing out of the water, or the balls, onto a ledge
    if (dist === 1) return generous ? out || stand[b] <= stand[a] + UP : (out || stand[b] <= stand[a] + UP) && head[b] >= stand[a] + EYE - 1e-3;
    if (generous) return (out || stand[b] <= stand[a] + UP) && (!reg.decks || head[b] > stand[a]);   // never through a deck
    return out || (stand[b] < stand[a] && head[b] >= stand[a] + EYE);
  };
  const held = (a, s) => {
    const p = (a / STOREYS) | 0, k = [0, 1, 0, 2][s];
    cells.cell((p % W) + (k & 1), ((p / W) | 0) + (k >> 1));
    return (holdOf(reg, cells.ci, (at[a] >> (k * 4)) & 15) >> s) & 1;
  };
  // Belts that run: no way may depend on going against one. The way each goes in every cell it covers (they are at most two deep)
  const runs = reg.belts?.some((b) => b.v) ? new Map() : null;
  if (runs) for (const b of reg.belts) if (b.v) under(b, (gx, gz, y) => { const x = gx - d.gx0 + M, z = gz - d.gz0 + M; if (x < 0 || z < 0 || x >= W || z >= D) return; const q = onBelt(b, (gx + .5) / 2, (gz + .5) / 2, y, .5, {}), i = x + z * W; if (!runs.has(i)) runs.set(i, []); runs.get(i).push({ b, y, tx: q.tx, tz: q.tz }); });
  // (a footprint is on one if any of its cells is)
  const rides = new Map(), riding = (a) => { if (!rides.has(a)) rides.set(a, rider(a)); return rides.get(a); };
  const rider = (a) => { const p = (a / STOREYS) | 0; for (const o of [0, 1, W, W + 1]) for (const q of runs.get(p + o) || []) if (Math.abs(q.y - stand[a]) < .3) return q; return null; };
  const against = (a, b, dx, dz) => { const p = riding(a), q = p && riding(b); return !!q && q.b === p.b && dx * p.tx + dz * p.tz < -.5; };
  const moves = [];
  for (const s of [1, 2]) SIDES.forEach(([dx, dz], k) => moves.push([dx * s, dz * s, s, k]));
  const gmoves = moves.concat([[1, 1, 2, -1], [1, -1, 2, -1], [-1, 1, 2, -1], [-1, -1, 2, -1]]);
  // What is too thin to stand on in that model, a wall one cell thick, somebody can still get up on, go along and come down from on any side (src/getup.js): the
  // tops of those, each with the places it can be got onto from (`up`) and those it leads down (or on up) to (`off`)
  const thin = [], upTo = new Map(), offTo = new Map();
  {
    const at4 = (p, x, z, a) => (at[a] >> (((x - p % W) + 2 * (z - ((p / W) | 0))) * 4)) & 15, of = new Map(), note = (m, k, v) => { if (!m.has(k)) m.set(k, []); m.get(k).push(v); };
    for (let z = 1; z < D - 1; z++) for (let x = 1; x < W - 1; x++) for (let k = 0, i = x + z * W, n = 1 + (reg.decks ? reg.decks.length : 0); k < n; k++) {
      const f = floorOf(reg, i, k);
      if (f > 5000) break;
      if (ceilOf(reg, i, k) - f < EYE || wat[i] > f && !k || reg.bal && reg.bal[i] > f && !k) continue;
      let wide = false;
      for (const p of [i, i - 1, i - W, i - W - 1]) for (let a = p * STOREYS, e = a + count[p]; a < e; a++) if (valid[a] && at4(p, x, z, a) === k) wide = true;
      if (wide) continue;
      const t = { i, f, k, up: [], off: [], on: [] };
      for (const [dx, dz] of [[1, 0], [1, -1], [-2, 0], [-2, -1], [0, 1], [-1, 1], [0, -2], [-1, -2]]) {
        const p = i + dx + dz * W;
        if (x + dx < 0 || z + dz < 0 || x + dx >= W - 1 || z + dz >= D - 1) continue;
        for (let a = p * STOREYS, e = a + count[p]; a < e; a++) if (valid[a]) {
          if (f <= stand[a] + LEAP && f > stand[a] - 1e-3 && head[a] >= f + STOOP && !swim[a]) { t.up.push(a); note(upTo, a, t); }
          if (stand[a] <= f + LEAP && head[a] >= f + STOOP && (stand[a] <= f || ceilOf(reg, i, k) >= stand[a] + EYE)) { t.off.push(a); note(offTo, a, t); }
        }
      }
      thin.push(t); note(of, i, t);
    }
    for (const t of thin) for (const d of [1, -1, W, -W]) for (const u of of.get(t.i + d) || []) if (u.f <= t.f + LEAP && ceilOf(reg, t.i, t.k) >= u.f + STOOP && ceilOf(reg, u.i, u.k) > t.f + .3) { t.on.push(u); (u.from ||= []).push(t); }
  }
  const bfs = (starts, mv, generous, reverse) => {
    const seen = new Uint8Array(NN), q = [], tops = new Set(), climb = [];
    const over = (list) => { for (const t of list || []) if (!tops.has(t)) { tops.add(t); climb.push(t); } while (climb.length) { const t = climb.pop(); for (const a of reverse ? t.up : t.off) if (!seen[a]) { seen[a] = 1; q.push(a); } for (const u of (reverse ? t.from : t.on) || []) if (!tops.has(u)) { tops.add(u); climb.push(u); } } };
    for (const s of starts) if (!seen[s]) { seen[s] = 1; q.push(s); }
    while (q.length) {
      const a = q.pop(), ap = (a / STOREYS) | 0, ax = ap % W, az = (ap / W) | 0;
      if (generous) over((reverse ? offTo : upTo).get(a));
      for (const [dx, dz, dist, side] of mv) {
        const bx = ax + dx, bz = az + dz;
        if (bx < 0 || bz < 0 || bx >= W - 1 || bz >= D - 1) continue;
        const bp = bx + bz * W;
        for (let b = bp * STOREYS, end = b + count[bp]; b < end; b++) {
          if (seen[b] || !valid[b]) continue;
          if (reverse ? edge(b, a, -dx, -dz, dist, side < 0 ? -1 : side ^ 1, generous) : edge(a, b, dx, dz, dist, side, generous)) { seen[b] = 1; q.push(b); }
        }
      }
    }
    return seen;
  };
  // (a portal on the ground is at the floor of the zone that owns it, stairs and all, unless it is
  // over a climb or says itself how high it is; one upstairs, on the highest space there is)
  const A = anchors.map(({ a: [x, z], p }) => {
    const i = (x + z * W) * STOREYS, y = p.level ?? p.j?.yo ?? (!p.rock && (p.climb || p.side === 0 || p.side === 2) ? p.nb.base : zd.base);
    for (let k = 0; k < STOREYS; k++) if (valid[i + k] && Math.abs(stand[i + k] - y) < .5) return i + k;
    return -1;
  });
  const AU = upper.map(({ a: [x, z] }) => (x + z * W) * STOREYS + Math.max(0, count[x + z * W] - 1));
  const errs = [];
  for (let i = 0; i < N; i++) {
    if (!allow[i] || F[i] > 5000 || !(wat[i] - F[i] > SWIM) || C[i] - wat[i] >= EYE - SWIM - 1e-3) continue;
    errs.push(`ceiling ${(C[i] - wat[i]).toFixed(2)} m over deep water at local (${(i % W) - M}, ${((i / W) | 0) - M})`);
    break;
  }
  A.forEach((a, k) => { if (a < 0) errs.push(`anchor ${k} (side ${anchors[k].p.side}) invalid`); });
  AU.forEach((a, k) => { if (!valid[a] || stand[a] < zd.base + 2) errs.push(`upper anchor ${k} (side ${upper[k].p.side}) invalid`); });
  if (!A.length) return { errs: d.ports.length || d.F.some((f) => f < 5000) ? [...errs, 'no portal on the ground'] : errs, reg, W, D, M };   // (a block that is all solid is no place, and has no way in)
  // Slides: no way through (they only go down), but where they begin must be a place that can be reached, and
  // wherever they throw a body is one it may be in
  const ridden = () => {
    const ends = [], mouths = [];
    const nodes = (x, z, y, up) => { const gx = Math.floor(x * 2) - d.gx0 + M, gz = Math.floor(z * 2) - d.gz0 + M, out = []; for (let v = -2; v <= 1; v++) for (let u = -2; u <= 1; u++) { const p = gx + u + (gz + v) * W; for (let k = 0; k < count[p]; k++) { const a = p * STOREYS + k; if (valid[a] && stand[a] < y + up && (up > 1 || stand[a] > y - 0.4)) out.push(a); } } return out; };
    for (const s of d.slides || []) {
      const P = s.pts, n = P.length, dx = P[n - 3] - P[n - 6], dz = P[n - 1] - P[n - 4], l = Math.hypot(dx, dz) || 1;
      const ex = (P[3] - P[0]) / Math.hypot(P[3] - P[0], P[5] - P[2]), ez = (P[5] - P[2]) / Math.hypot(P[3] - P[0], P[5] - P[2]);
      if (!s.arrives) mouths.push(nodes(P[0] - ex * 0.5, P[2] - ez * 0.5, P[1], 0.4));
      // (the one somebody comes in the airport by, arrival.js, lets go of them on their feet)
      if (s.arrives) ends.push(...nodes(P[n - 3] + dx / l * 1.5, P[n - 1] + dz / l * 1.5, P[n - 2], .5));
      else if (!zd.isExit) for (const q of [0.5, 1.5, 2.5]) ends.push(...nodes(P[n - 3] + dx / l * q, P[n - 1] + dz / l * q, P[n - 2], 1.01).filter((a) => swim[a] === 2));
    }
    return { ends, mouths };
  };
  if (errs.length) return { errs, reg, W, D, M };
  // (a fall that has no ladder: a way in from above and no way out)
  const inOnly = (k) => anchors[k].p.j?.one && anchors[k].p.lower, root = A[anchors.findIndex((_, k) => !inOnly(k))];
  const R = bfs([root], moves, false, false), Bk = bfs([root], moves, false, true), thrown = ridden(), G = bfs(A.concat(AU, thrown.ends), gmoves, true, false), Out = bfs([root], moves, true, true);
  A.forEach((a, k) => { if ((!R[a] && !inOnly(k)) || !Bk[a]) errs.push(`portal ${k} (side ${anchors[k].p.side}, ${anchors[k].p.kind}) not connected fwd=${R[a]} back=${Bk[a]}`); });
  AU.forEach((a, k) => {
    const p = upper[k].p, face = p.side === 0 || p.side === 2 ? 1 : 0;   // which face of the line this zone is on
    if (!Bk[a]) errs.push(`upper portal ${k} (side ${p.side}, ${p.kind}) has no way down`);
    if ((p.from === undefined || p.from < 0 || p.from === face) && !R[a]) errs.push(`upper portal ${k} (side ${p.side}, ${p.kind}) cannot be reached from below`);
  });
  thrown.mouths.forEach((m, k) => { if (!m.some((a) => R[a])) errs.push(`the mouth of slide ${k} cannot be reached`); });
  let traps = 0, first = null;
  const trap = new Uint8Array(N);
  // (where there are platforms all over the place someone will jump from one to another: there
  // must be a way out of everywhere there is to stand)
  // (what lies wholly in the margin is for the zone next door to answer for: here it is cut off all round)
  const mine = (i) => { const p = (i / STOREYS) | 0, x = p % W, z = (p / W) | 0; return x >= M - 1 && z >= M - 1 && x < M + d.W && z < M + d.D; };
  for (let i = 0; i < NN; i++) if (mine(i) && (G[i] || (world.cfg.tall && !zd.isExit && valid[i])) && !Bk[i] && !Out[i]) { traps++; if (first === null) first = i; trap[(i / STOREYS) | 0] = 1; }
  if (traps) { const fp = (first / STOREYS) | 0; errs.push(`${traps} trap nodes, first at local (${(fp % W) - M}, ${((fp / W) | 0) - M}) place ${first % STOREYS} stand=${stand[first].toFixed(2)} base=${zd.base.toFixed(2)}`); }
  let reach = 0, open = 0, reach2 = 0, climbs = 0;
  for (let i = 0; i < NN; i++) { if (valid[i]) open++; if (R[i]) { reach++; if (at[i]) reach2++; } }
  // how many of the ways out of the zone need a climb?
  if (world.cfg.climbs) {
    const flat = new Uint8Array(NN), q = [A[0]];
    flat[A[0]] = 1;
    while (q.length) {
      const a = q.pop(), ap = (a / STOREYS) | 0;
      for (const [dx, dz, dist, side] of moves) {
        const bx = (ap % W) + dx, bz = ((ap / W) | 0) + dz;
        if (bx < 0 || bz < 0 || bx >= W - 1 || bz >= D - 1) continue;
        const bp = bx + bz * W;
        for (let b = bp * STOREYS, end = b + count[bp]; b < end; b++) if (!flat[b] && valid[b] && stand[b] <= stand[a] + UP && edge(a, b, dx, dz, dist, side, false)) { flat[b] = 1; q.push(b); }
      }
    }
    for (const a of A) if (!flat[a]) climbs++;
  }
  return { errs, reach, open, reach2, reg, W, D, M, trap, climbs };
}

// A room set in rock (level 3): it keeps inside what the rock leaves it, and has a wall all round it with
// nothing open in it towards the gym but the doorways.
function enclosed(w, zd) {
  const d = w.getData(zd), errs = [], spaces = [d, ...(d.decks || [])];
  for (let b = 0; b < zd.bh; b++) for (let a = 0; a < zd.bw; a++) {
    const box = w.rock.box(zd.bx + a, zd.bz + b, w.L);
    if (box[0] * 3 < w.lift + FLOOR_LOW || box[1] * 3 > w.lift + FLOOR_LOW + FLOOR) errs.push(`its box ${box[0] * 3}..${box[1] * 3} is not on its floor`);
    let lo = 1e9, hi = -1e9;
    for (let z = b * B; z < b * B + B; z++) for (let x = a * B; x < a * B + B; x++) for (const s of spaces) if (s.F[x + z * d.W] < 5000) { lo = Math.min(lo, s.F[x + z * d.W]); hi = Math.max(hi, s.C[x + z * d.W]); }
    if (lo < box[0] * 3 || hi > box[1] * 3) errs.push(`its rooms go from ${lo.toFixed(1)} to ${hi.toFixed(1)}, its box from ${box[0] * 3} to ${box[1] * 3}`);
  }
  let holes = 0;
  for (const p of d.ports) if (p.nb.arch === 'climbing') for (let t = p.blk * B; t < p.blk * B + B; t++) {
    const i = p.side < 2 ? (p.side ? d.W - 1 : 0) + t * d.W : t + (p.side === 3 ? d.D - 1 : 0) * d.W;
    if (spaces.some((s) => s.F[i] < 5000) !== (t >= p.a && t < p.a + p.w)) holes++;
  }
  if (holes) errs.push(`${holes} cells of its outside wall are open where there is no doorway, or the other way round`);
  return errs;
}
// The floors of such a level: each its own plan and its own ways out, the same whatever order they are asked
// for in; and the rock they are set in, closed and all in one piece from one floor to the next.
const FLOORS = [-2, -1, 0, 1, 2, 3];
function floors(seed, level, short) {
  const w = new World(level, seed), v = new World(level, seed), errs = [], [a, b] = w.startBlock, R = 10, plan = {}, exits = {};
  for (const L of FLOORS) {
    const f = w.floor(L);
    plan[L] = '';
    for (let j = b - R; j < b + R; j++) for (let i = a - R; i < a + R; i++) plan[L] += f.zoneAt(i, j).arch[0];
    exits[L] = 0;
    for (let rz = -2; rz <= 2; rz++) for (let rx = -2; rx <= 2; rx++) { const e = f.exitInfo(rx, rz); if (e) { exits[L]++; if (w.rock.floorAt(e.y) !== L) errs.push(`an exit of floor ${L} is on floor ${w.rock.floorAt(e.y)}`); } }
    if (exits[L] < 5) errs.push(`only ${exits[L]} exits on floor ${L}`);
    for (const M of FLOORS) if (M < L) { let same = 0; for (let k = 0; k < plan[L].length; k++) if (plan[L][k] === plan[M][k]) same++; if (same / plan[L].length > 0.8) errs.push(`floor ${L} is floor ${M} again`); }
  }
  for (const L of [...FLOORS].reverse()) {
    const f = v.floor(L), g = w.floor(L);
    for (let k = 0; k < 6; k++) {
      const i = a - 3 + k, j = b + 2 - k, p = f.fillRegion(i * B, j * B, B, B), q = g.fillRegion(i * B, j * B, B, B);
      if (p.F.some((y, n) => y !== q.F[n]) || p.fm.some((y, n) => y !== q.fm[n])) errs.push(`block ${i},${j} of floor ${L} depends on what was asked for before it`);
      for (let n = 0; n < 40; n++) { const x = i * 24 + n * 0.61, y = L * FLOOR + n * 0.9, z = j * 24 + 7; if (w.rock.value(x, y, z) !== v.rock.value(x, y, z)) { errs.push(`the rock at ${x}, ${y}, ${z} depends on what was asked for before it`); break; } }
    }
  }
  // (the region of the start: there is gym in every region, on every floor)
  const n = w.rg, i0 = Math.floor(a / n) * n, j0 = Math.floor(b / n) * n, r = checkRock(w, i0, j0, i0 + n, j0 + n, ...(short ? [-1, 3] : [-1, 4]));
  errs.push(...r.errs);
  if (r.lost || r.open) errs.push(`${r.lost} doorways cut off, ${r.open} open edges`);
  if (r.floors.length < 2) errs.push('there are doorways on one floor only');
  if (errs.length) console.log(`seed ${seed} L${level} floors:`, errs.slice(0, 8).join(' | '));
  console.log(`seed ${seed} L${level} floors ${FLOORS[0]}..${FLOORS.at(-1)}: exits ${Object.values(exits)}; rock: ${r.faces} faces, ${(100 * r.main).toFixed(1)}% in one piece, ${r.doors} doorways on floors ${r.floors} joined`);
  return errs.length;
}

// Where the sections of the baths meet (sections.js): what there is of each kind; and of the falls with no ladder, that
// there is a way round every one of them, through three rooms next door
function borders(w, R) {
  const kinds = {}, one = new Set();
  let edges = 0, bad = 0;
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) for (const side of [0, 1]) {
    if (w.zoneAt(i, j) === (side ? w.zoneAt(i, j - 1) : w.zoneAt(i - 1, j))) continue;
    const J = junction(w, i, j, side);
    edges++;
    if (!J) continue;
    const k = J.one ? 'fall' : J.kind === 'drop' ? (J.wet ? 'ladder out of water' : 'ladder') : J.kind;
    (kinds[k] ||= []).push(J.y0 - J.b);
    if (J.one) one.add(i + ',' + j + ',' + side);
  }
  for (let q = -R; q < R; q++) for (let p = -R; p < R; p++) {
    const n = [[p + 1, q, 0], [p + 1, q + 1, 0], [p, q + 1, 1], [p + 1, q + 1, 1]].filter((e) => one.has(e.join())).length;
    if (!((p + q) & 1) && n > 1) { bad++; console.log(`no way round the falls at ${p},${q}`); }
  }
  console.log(`  ${edges} edges between zones: ${Object.entries(kinds).map(([k, v]) => `${v.length} ${k} (${Math.min(...v).toFixed(1)}-${Math.max(...v).toFixed(1)} m)`).join(', ')}`);
  return bad;
}

// up: which storey above the first to draw (0: the ground)
export function dump(world, zd, up = 0, res = null) {
  const d = world.getData(zd), u = up && d.decks && d.decks[up - 1];
  const rows = [];
  for (let z = 0; z < d.D; z++) {
    let s = '';
    for (let x = 0; x < d.W; x++) {
      const i = x + z * d.W, f = d.F[i];
      if (res && res.trap && res.trap[x + res.M + (z + res.M) * res.W]) { s += 'T'; continue; }   // a trap footprint starts here
      if (up) {   // floor height above base in half metres (base 36), lights as * / o
        if (f > 5000) s += '#';
        else if (!u || u.F[i] > 5000) s += d.C[i] - f < 1.5 ? '=' : ' ';
        else if (u.emi[i] > 0) s += u.emi[i] < 0.1 ? 'o' : '*';
        else s += Math.max(0, Math.min(35, Math.round((u.F[i] - zd.base) * 2))).toString(36);
        continue;
      }
      if (f > 5000) s += '#';
      else if (d.emi[i] > 0) s += d.emi[i] < 0.1 ? 'o' : '*';
      else if (d.dd[i]) s += 'D';
      else if (d.C[i] - f < 1.5) s += '=';
      else if (d.wat[i] > f && !process.env.NOW) s += d.wat[i] - f > 10 ? '@' : d.wat[i] - f > SWIM ? '%' : '~';   // over 10 m deep, deep enough to swim in, or wading
      else {
        const k = Math.round((f - zd.base) / STEP);
        s += k === 0 ? (d.C[i] - f < 2.3 ? ':' : d.decks && d.decks[0].F[i] < 5000 ? ',' : '.') : k > 0 ? (k < 10 ? String(k) : '^') : (k > -27 ? String.fromCharCode(96 - k) : ' ');
      }
    }
    rows.push(s);
  }
  return rows.join('\n');
}

const args = process.argv.slice(2);
if (args[0] === 'dump') {
  const w = new World(+args[1], +(args[4] ?? 1234));
  const zd = w.zoneAt(+args[2], +args[3]);
  console.log(zd.arch, 'base', zd.base.toFixed(2), 'H', zd.H, 'size', zd.bw, zd.bh);
  const res = analyze(w, zd);
  console.log(dump(w, zd, 0, process.env.TRAPS ? res : null));
  for (let k = 1; k < (w.cfg.layers || 1); k++) if (w.getData(zd).decks[k - 1].F.some((f) => f < 5000)) console.log(`\nstorey ${k + 1}:\n` + dump(w, zd, k));
  console.log(res.errs);
} else if (args[0] === 'find') {
  const w = new World(+args[1], +(args[3] ?? 1234));
  for (let bj = -12; bj < 12; bj++) for (let bi = -12; bi < 12; bi++) { const zd = w.zoneAt(bi, bj); if (zd.arch === args[2]) console.log(bi, bj, zd.bw, zd.bh); }
} else {
  let bad = 0, total = 0;
  const range = +(args[0] ?? 9);
  const LVS = args[1] !== undefined ? args[1].split(',').map(Number) : LEVELS.map((_, k) => k);   // optional: which levels
  const SEEDS = args[2] !== undefined ? args[2].split(',').map(Number) : [1234, 99, 4242, 7, 31337];   // optional: which seeds
  for (const seed of SEEDS) for (const level of LVS) {
    const ground = new World(level, seed), layers = ground.rock ? FLOORS : [0];
    if (ground.rock && floors(seed, level, range < 6)) bad++;   // (fewer floors on a small radius)
    for (const L of layers) {
    const w = ground.floor(L), R = L ? Math.min(5, range) : range;
    const counts = {}, seen = new Set();
    const t0 = performance.now();
    let reach = 0, open = 0, reach2 = 0, climbs = 0;
    for (let bj = -R; bj <= R; bj++) for (let bi = -R; bi <= R; bi++) {
      const zd = w.zoneAt(bi, bj);
      if (seen.has(zd.key)) continue;
      seen.add(zd.key);
      counts[zd.arch] = (counts[zd.arch] || 0) + 1;
      if (w.rock && zd.arch === 'climbing') continue;   // (it is what `floors` looks at)
      const res = analyze(w, zd);
      if (w.rock) res.errs.push(...enclosed(w, zd));
      total++;
      reach += res.reach || 0; open += res.open || 0; reach2 += res.reach2 || 0; climbs += res.climbs ? 1 : 0;
      if (res.errs.length) { bad++; if (bad <= 25) console.log(`seed ${seed} L${level} zone ${zd.key} ${zd.arch} ${zd.bw}x${zd.bh}:`, res.errs.join(' | ')); }
    }
    const s = ground.findStart(), e = [];
    for (let rz = -3; rz <= 3; rz++) for (let rx = -3; rx <= 3; rx++) { const x = w.exitInfo(rx, rz); if (x) e.push(Math.hypot(x.x - s.x, x.z - s.z)); }
    let dive = '';
    if (level === 1) {
      bad += borders(w, R);
      let worst = 0, n = 0;
      for (let rz = -2; rz <= 2; rz++) for (let rx = -2; rx <= 2; rx++) {
        const x = w.exitInfo(rx, rz);
        if (!x) continue;
        const d = diveExit(w, x);
        n++;
        if (d.err) { bad++; console.log(`seed ${seed} L1 exit ${x.bi},${x.bj}: ${d.err}`); } else worst = Math.max(worst, d.held);
      }
      dive = `, ${n} exit pools dived, worst ${worst.toFixed(1)} s under water`;
    }
    console.log(`seed ${seed} L${level}${L ? ` floor ${L}` : ''}: ${seen.size} zones in ${(performance.now() - t0).toFixed(0)}ms, reachable ${(100 * reach / open).toFixed(1)}%${w.cfg.layers ? ` (${(100 * reach2 / reach).toFixed(0)}% of it upstairs)` : ''}${w.cfg.climbs ? `, ${(100 * climbs / seen.size).toFixed(0)}% of zones cannot be crossed without climbing` : ''}, start->nearest exit ${Math.min(...e).toFixed(0)}m${dive}`, JSON.stringify(counts));
    }
  }
  console.log(bad ? `FAILED: ${bad}/${total} zones with problems` : `OK: ${total} zones, all portals connected, no traps`);
  process.exit(bad ? 1 : 0);
}
