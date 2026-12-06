// Headless checks for the generator: every portal of every zone must be mutually reachable on
// foot, and nowhere you can fall into may be impossible to walk back out of (pits excepted).
// On two-storey levels a portal may be upstairs (`up`): it must have a way down, and if it is
// entered from this side (`from`: the face of the line it is reached from, -1 both) a way up to it
// too; one that is only a way out of the next zone (a crossing that ends over a balcony) need not.
// Water too deep to stand in is swum (src/genlib.js): a body rests on it SWIM under the surface
// (holding Space), and may climb out onto any floor at most CLIMB above the surface. It may also
// let itself sink, as deep as the water goes; so nothing may come lower over deep water than a
// swimmer's head, or a body swimming back up could be held under.
import { World, LEVELS, B, STEP, PIT_DEPTH, NOWATER } from '../src/worldgen.js';
import { SWIM, CLIMB, support } from '../src/genlib.js';
import { Player, BREATH } from '../src/player.js';
import { Cells } from './lib/cells.mjs';

// The level 1 exit is a pool with the light at the bottom: someone who lets go of Space at its
// surface and just sinks must get to the end of it (World.exitProgress done) on one breath, before
// the picture even starts to go (BREATH[0]). Returns the breath it took, or an error.
function diveExit(w, e) {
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
    if (pr.done) return p.held < BREATH[0] ? { held: p.held } : { err: `took ${p.held.toFixed(1)} s of breath` };
    if (p.held >= BREATH[1]) return { err: 'drowned on the way down' };
  }
  return { err: `never got there (fade ${fade.toFixed(2)}, stopped at ${(e.y - p.y).toFixed(1)} m under)` };
}

const EYE = 1.75, UP = 0.3 + 1e-4;

function analyze(world, zd) {
  const d = world.getData(zd);
  const M = 3, W = d.W + 2 * M, D = d.D + 2 * M, N = W * D;
  const reg = world.fillRegion(d.gx0 - M, d.gz0 - M, W, D);
  const F = reg.F, C = reg.C, wat = reg.wat, two = !!reg.F2, F2 = reg.F2, C2 = reg.C2, NL = two ? 2 : 1;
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
    let a;
    if (p.side === 0) a = [M - 1, p.a + M]; else if (p.side === 1) a = [d.W - 1 + M, p.a + M];
    else if (p.side === 2) a = [p.a + M, M - 1]; else a = [p.a + M, d.D - 1 + M];
    (p.up ? upper : anchors).push({ a, p });
  }
  for (let i = 0; i < N; i++) if (!allow[i]) { F[i] = C[i] = 1e4; if (two) F2[i] = C2[i] = 1e4; }
  // a node is a 2x2-cell footprint on one storey: index = position + storey * N. Where a cell
  // has no second storey its single space serves both. A body stands on the highest thing under
  // it (floor, or deep water: then it swims). The water is in the lower space only.
  const valid = new Uint8Array(N * 2), stand = new Float32Array(N * 2), head = new Float32Array(N * 2), swim = new Uint8Array(N * 2);
  const dbl = (i) => two && F2[i] < 5000;
  for (let l = 0; l < NL; l++) for (let z = 0; z < D - 1; z++) for (let x = 0; x < W - 1; x++) {
    const i = x + z * W, f = [], c = [];
    let any2 = false, floor = -1e9;
    for (const j of [i, i + 1, i + W, i + W + 1]) {
      const up = l && dbl(j), fj = up ? F2[j] : F[j];
      if (dbl(j)) any2 = true;
      f.push(support(fj, up ? NOWATER : wat[j])); c.push(up ? C2[j] : C[j]);
      floor = Math.max(floor, fj);
    }
    if (l && !any2) continue;
    const fmax = Math.max(...f), cmin = Math.min(...c);
    if (fmax > 5000) continue;
    if (fmax < zd.base - PIT_DEPTH + 5) continue;       // inside the exit pit: not a place
    // every side-by-side pair must be a climbable step (diagonals may differ by two steps)
    if (Math.abs(f[0] - f[1]) > UP || Math.abs(f[2] - f[3]) > UP || Math.abs(f[0] - f[2]) > UP || Math.abs(f[1] - f[3]) > UP) continue;
    if (cmin - fmax < EYE) continue;
    valid[i + l * N] = 1; stand[i + l * N] = fmax; head[i + l * N] = cmin; swim[i + l * N] = fmax > floor + 1e-3 ? 1 : 0;
  }
  const edge = (a, b, dist, generous) => {
    if (!valid[a] || !valid[b]) return false;
    const out = swim[a] && stand[b] <= stand[a] + SWIM + CLIMB;   // climbing out of the water onto a ledge
    if (dist === 1) return generous || out || head[b] >= stand[a] + EYE - 1e-3;
    if (generous) return (out || stand[b] <= stand[a] + UP) && (!two || head[b] > stand[a]);   // never through a deck
    return out || (stand[b] < stand[a] && head[b] >= stand[a] + EYE);
  };
  // do the footprints at position a and at a + (dx, dz) share a cell that has two storeys?
  const sharedDouble = (a, dx, dz) => {
    if (!two) return false;
    const ax = a % W, az = (a / W) | 0;
    for (let v = 0; v < 2; v++) for (let u = 0; u < 2; u++) {
      const x = ax + u, z = az + v;
      if (x >= ax + dx && x <= ax + dx + 1 && z >= az + dz && z <= az + dz + 1 && dbl(x + z * W)) return true;
    }
    return false;
  };
  const moves = [];
  for (const s of [1, 2]) moves.push([s, 0, s], [-s, 0, s], [0, s, s], [0, -s, s]);
  const gmoves = moves.concat([[1, 1, 2], [1, -1, 2], [-1, 1, 2], [-1, -1, 2]]);
  const bfs = (starts, mv, generous, reverse) => {
    const seen = new Uint8Array(N * 2), q = [];
    for (const s of starts) if (!seen[s]) { seen[s] = 1; q.push(s); }
    while (q.length) {
      const a = q.pop(), la = a >= N ? 1 : 0, ap = a - la * N, ax = ap % W, az = (ap / W) | 0;
      for (const [dx, dz, dist] of mv) {
        const bx = ax + dx, bz = az + dz;
        if (bx < 0 || bz < 0 || bx >= W - 1 || bz >= D - 1) continue;
        const bp = bx + bz * W;
        for (let lb = 0; lb < NL; lb++) {
          const b = bp + lb * N;
          if (seen[b] || !valid[b]) continue;
          if (la !== lb && sharedDouble(ap, dx, dz)) continue;   // cannot change storey inside a cell
          if (reverse ? edge(b, a, dist, generous) : edge(a, b, dist, generous)) { seen[b] = 1; q.push(b); }
        }
      }
    }
    return seen;
  };
  // (an upstairs portal stands on the second storey, or on the only one where a doorway has nothing under it)
  const A = anchors.map(({ a: [x, z] }) => x + z * W), AU = upper.map(({ a: [x, z] }) => (valid[x + z * W + N] ? x + z * W + N : x + z * W));
  const errs = [];
  for (let i = 0; i < N; i++) {
    if (!allow[i] || F[i] > 5000 || !(wat[i] - F[i] > SWIM) || C[i] - wat[i] >= EYE - SWIM - 1e-3) continue;
    errs.push(`ceiling ${(C[i] - wat[i]).toFixed(2)} m over deep water at local (${(i % W) - M}, ${((i / W) | 0) - M})`);
    break;
  }
  A.forEach((a, k) => { if (!valid[a]) errs.push(`anchor ${k} (side ${anchors[k].p.side}) invalid`); });
  AU.forEach((a, k) => { if (!valid[a] || stand[a] < zd.base + 2) errs.push(`upper anchor ${k} (side ${upper[k].p.side}) invalid`); });
  if (!A.length) errs.push('no portal on the ground');
  if (errs.length) return { errs, reg, W, D, M };
  const R = bfs([A[0]], moves, false, false), Bk = bfs([A[0]], moves, false, true), G = bfs(A.concat(AU), gmoves, true, false);
  A.forEach((a, k) => { if (!R[a] || !Bk[a]) errs.push(`portal ${k} (side ${anchors[k].p.side}, ${anchors[k].p.kind}) not connected fwd=${R[a]} back=${Bk[a]}`); });
  AU.forEach((a, k) => {
    const p = upper[k].p, face = p.side === 0 || p.side === 2 ? 1 : 0;   // which face of the line this zone is on
    if (!Bk[a]) errs.push(`upper portal ${k} (side ${p.side}, ${p.kind}) has no way down`);
    if ((p.from === undefined || p.from < 0 || p.from === face) && !R[a]) errs.push(`upper portal ${k} (side ${p.side}, ${p.kind}) cannot be reached from below`);
  });
  let traps = 0, first = null;
  const trap = new Uint8Array(N);
  for (let i = 0; i < N * 2; i++) if (G[i] && !Bk[i]) { traps++; if (first === null) first = i; trap[i % N] = 1; }
  if (traps) { const fp = first % N; errs.push(`${traps} trap nodes, first at local (${(fp % W) - M}, ${((fp / W) | 0) - M}) storey ${first >= N ? 2 : 1} stand=${stand[first].toFixed(2)} base=${zd.base.toFixed(2)}`); }
  let reach = 0, open = 0, reach2 = 0;
  for (let i = 0; i < N * 2; i++) { if (valid[i]) open++; if (R[i]) { reach++; if (i >= N) reach2++; } }
  return { errs, reach, open, reach2, reg, W, D, M, trap };
}

export function dump(world, zd, up = false, res = null) {
  const d = world.getData(zd);
  const rows = [];
  for (let z = 0; z < d.D; z++) {
    let s = '';
    for (let x = 0; x < d.W; x++) {
      const i = x + z * d.W, f = d.F[i];
      if (res && res.trap && res.trap[x + res.M + (z + res.M) * res.W]) { s += 'T'; continue; }   // a trap footprint starts here
      if (up) {   // second storey: floor height above base in half metres (base 36), lights as * / o
        if (f > 5000) s += '#';
        else if (!d.F2 || d.F2[i] > 5000) s += d.C[i] - f < 1.5 ? '=' : ' ';
        else if (d.emi2[i] > 0) s += d.emi2[i] < 0.1 ? 'o' : '*';
        else s += Math.max(0, Math.min(35, Math.round((d.F2[i] - zd.base) * 2))).toString(36);
        continue;
      }
      if (f > 5000) s += '#';
      else if (d.emi[i] > 0) s += d.emi[i] < 0.1 ? 'o' : '*';
      else if (d.dd[i]) s += 'D';
      else if (d.C[i] - f < 1.5) s += '=';
      else if (d.wat[i] > f && !process.env.NOW) s += d.wat[i] - f > 10 ? '@' : d.wat[i] - f > SWIM ? '%' : '~';   // over 10 m deep, deep enough to swim in, or wading
      else {
        const k = Math.round((f - zd.base) / STEP);
        s += k === 0 ? (d.C[i] - f < 2.3 ? ':' : d.F2 && d.F2[i] < 5000 ? ',' : '.') : k > 0 ? (k < 10 ? String(k) : '^') : (k > -27 ? String.fromCharCode(96 - k) : ' ');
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
  console.log(dump(w, zd, false, process.env.TRAPS ? res : null));
  if (w.cfg.layers) console.log('\nsecond storey:\n' + dump(w, zd, true));
  console.log(res.errs);
} else if (args[0] === 'find') {
  const w = new World(+args[1], +(args[3] ?? 1234));
  for (let bj = -12; bj < 12; bj++) for (let bi = -12; bi < 12; bi++) { const zd = w.zoneAt(bi, bj); if (zd.arch === args[2]) console.log(bi, bj, zd.bw, zd.bh); }
} else {
  let bad = 0, total = 0;
  const R = +(args[0] ?? 9);
  const LVS = args[1] !== undefined ? args[1].split(',').map(Number) : LEVELS.map((_, k) => k);   // optional: which levels
  for (const seed of [1234, 99, 4242, 7, 31337]) for (const level of LVS) {
    const w = new World(level, seed);
    const counts = {}, seen = new Set();
    const t0 = performance.now();
    let reach = 0, open = 0, reach2 = 0;
    for (let bj = -R; bj <= R; bj++) for (let bi = -R; bi <= R; bi++) {
      const zd = w.zoneAt(bi, bj);
      if (seen.has(zd.key)) continue;
      seen.add(zd.key);
      counts[zd.arch] = (counts[zd.arch] || 0) + 1;
      const res = analyze(w, zd);
      total++;
      reach += res.reach || 0; open += res.open || 0; reach2 += res.reach2 || 0;
      if (res.errs.length) { bad++; if (bad <= 25) console.log(`seed ${seed} L${level} zone ${zd.key} ${zd.arch} ${zd.bw}x${zd.bh}:`, res.errs.join(' | ')); }
    }
    const s = w.findStart(), e = [];
    for (let rz = -3; rz <= 3; rz++) for (let rx = -3; rx <= 3; rx++) { const x = w.exitInfo(rx, rz); if (x) e.push(Math.hypot(x.x - s.x, x.z - s.z)); }
    let dive = '';
    if (level === 1) {
      let worst = 0, n = 0;
      for (let rz = -2; rz <= 2; rz++) for (let rx = -2; rx <= 2; rx++) {
        const x = w.exitInfo(rx, rz);
        if (!x) continue;
        const d = diveExit(w, x);
        n++;
        if (d.err) { bad++; console.log(`seed ${seed} L1 exit ${x.bi},${x.bj}: ${d.err}`); } else worst = Math.max(worst, d.held);
      }
      dive = `, ${n} exit pools dived, worst ${worst.toFixed(1)} s of breath`;
    }
    console.log(`seed ${seed} L${level}: ${seen.size} zones in ${(performance.now() - t0).toFixed(0)}ms, reachable ${(100 * reach / open).toFixed(1)}%${w.cfg.layers ? ` (${(100 * reach2 / reach).toFixed(0)}% of it upstairs)` : ''}, start->nearest exit ${Math.min(...e).toFixed(0)}m${dive}`, JSON.stringify(counts));
  }
  console.log(bad ? `FAILED: ${bad}/${total} zones with problems` : `OK: ${total} zones, all portals connected, no traps`);
  process.exit(bad ? 1 : 0);
}
