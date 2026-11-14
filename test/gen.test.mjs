// Headless checks for the generator: every portal of every zone must be mutually reachable on
// foot, and nowhere you can fall into may be impossible to walk back out of (pits excepted).
import { World, B, STEP, PIT_DEPTH } from '../src/worldgen.js';

const EYE = 1.75, UP = 0.3 + 1e-4;

function analyze(world, zd) {
  const d = world.getData(zd);
  const M = 3, W = d.W + 2 * M, D = d.D + 2 * M;
  const reg = world.fillRegion(d.gx0 - M, d.gz0 - M, W, D);
  const F = reg.F, C = reg.C;
  const allow = new Uint8Array(W * D);
  for (let z = 0; z < d.D; z++) for (let x = 0; x < d.W; x++) allow[x + M + (z + M) * W] = 1;
  const anchors = [];
  for (const p of d.ports) {
    for (let t = 0; t < p.w; t++) for (let k = 1; k <= M; k++) {
      let x, z;
      if (p.side === 0) { x = -k; z = p.a + t; } else if (p.side === 1) { x = d.W - 1 + k; z = p.a + t; }
      else if (p.side === 2) { x = p.a + t; z = -k; } else { x = p.a + t; z = d.D - 1 + k; }
      allow[x + M + (z + M) * W] = 1;
    }
    if (p.side === 0) anchors.push([M - 1, p.a + M]); else if (p.side === 1) anchors.push([d.W - 1 + M, p.a + M]);
    else if (p.side === 2) anchors.push([p.a + M, M - 1]); else anchors.push([p.a + M, d.D - 1 + M]);
  }
  for (let i = 0; i < W * D; i++) if (!allow[i]) F[i] = C[i] = 1e4;
  const valid = new Uint8Array(W * D), stand = new Float32Array(W * D), head = new Float32Array(W * D);
  for (let z = 0; z < D - 1; z++) for (let x = 0; x < W - 1; x++) {
    const i = x + z * W;
    const f = [F[i], F[i + 1], F[i + W], F[i + W + 1]], c = [C[i], C[i + 1], C[i + W], C[i + W + 1]];
    const fmax = Math.max(...f), fmin = Math.min(...f), cmin = Math.min(...c);
    if (fmax > 5000) continue;
    if (fmax < zd.base - PIT_DEPTH + 5) continue;       // inside the exit pit: not a place
    // every side-by-side pair must be a climbable step (diagonals may differ by two steps)
    if (Math.abs(f[0] - f[1]) > UP || Math.abs(f[2] - f[3]) > UP || Math.abs(f[0] - f[2]) > UP || Math.abs(f[1] - f[3]) > UP) continue;
    if (cmin - fmax < EYE) continue;
    valid[i] = 1; stand[i] = fmax; head[i] = cmin;
  }
  const edge = (a, b, dist, generous) => {
    if (!valid[a] || !valid[b]) return false;
    if (dist === 1) return generous || head[b] >= stand[a] + EYE - 1e-3;
    if (generous) return stand[b] <= stand[a] + UP;
    return stand[b] < stand[a] && head[b] >= stand[a] + EYE;
  };
  const moves = [];
  for (const s of [1, 2]) moves.push([s, 0, s], [-s, 0, s], [0, s, s], [0, -s, s]);
  const gmoves = moves.concat([[1, 1, 2], [1, -1, 2], [-1, 1, 2], [-1, -1, 2]]);
  const bfs = (start, mv, generous, reverse) => {
    const seen = new Uint8Array(W * D), q = [start];
    seen[start] = 1;
    while (q.length) {
      const a = q.pop(), ax = a % W, az = (a / W) | 0;
      for (const [dx, dz, dist] of mv) {
        const bx = ax + dx, bz = az + dz;
        if (bx < 0 || bz < 0 || bx >= W - 1 || bz >= D - 1) continue;
        const b = bx + bz * W;
        if (seen[b]) continue;
        if (reverse ? edge(b, a, dist, generous) : edge(a, b, dist, generous)) { seen[b] = 1; q.push(b); }
      }
    }
    return seen;
  };
  const A = anchors.map(([x, z]) => x + z * W);
  const errs = [];
  A.forEach((a, k) => { if (!valid[a]) errs.push(`anchor ${k} (side ${d.ports[k].side}) invalid`); });
  if (errs.length) return { errs, reg, W, D, M };
  const R = bfs(A[0], moves, false, false), Bk = bfs(A[0], moves, false, true), G = bfs(A[0], gmoves, true, false);
  A.forEach((a, k) => { if (!R[a] || !Bk[a]) errs.push(`portal ${k} (side ${d.ports[k].side}, ${d.ports[k].kind}) not connected fwd=${R[a]} back=${Bk[a]}`); });
  let traps = 0, first = null;
  for (let i = 0; i < W * D; i++) if (G[i] && !Bk[i]) { traps++; if (first === null) first = i; }
  if (traps) errs.push(`${traps} trap nodes, first at local (${(first % W) - M}, ${((first / W) | 0) - M}) stand=${stand[first].toFixed(2)} base=${zd.base.toFixed(2)}`);
  let reach = 0, open = 0;
  for (let i = 0; i < W * D; i++) { if (valid[i]) open++; if (R[i]) reach++; }
  return { errs, reach, open, reg, W, D, M };
}

export function dump(world, zd) {
  const d = world.getData(zd);
  const rows = [];
  for (let z = 0; z < d.D; z++) {
    let s = '';
    for (let x = 0; x < d.W; x++) {
      const i = x + z * d.W, f = d.F[i];
      if (f > 5000) s += '#';
      else if (d.emi[i] > 0) s += d.emi[i] < 0.1 ? 'o' : '*';
      else if (d.dd[i]) s += 'D';
      else if (d.C[i] - f < 1.5) s += '=';
      else if (d.wat[i] > f && !process.env.NOW) s += '~';
      else {
        const k = Math.round((f - zd.base) / STEP);
        s += k === 0 ? (d.C[i] - f < 2.3 ? ':' : '.') : k > 0 ? (k < 10 ? String(k) : '^') : (k > -27 ? String.fromCharCode(96 - k) : ' ');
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
  console.log(zd.arch, 'base', zd.base.toFixed(2), 'H', zd.H, 'size', zd.bw, zd.bh, 'flood', zd.flood);
  console.log(dump(w, zd));
  console.log(analyze(w, zd).errs);
} else if (args[0] === 'find') {
  const w = new World(+args[1], +(args[3] ?? 1234));
  for (let bj = -12; bj < 12; bj++) for (let bi = -12; bi < 12; bi++) { const zd = w.zoneAt(bi, bj); if (zd.arch === args[2]) console.log(bi, bj, zd.bw, zd.bh); }
} else {
  let bad = 0, total = 0;
  const R = +(args[0] ?? 9);
  for (const seed of [1234, 99, 4242, 7, 31337]) for (const level of [0, 1]) {
    const w = new World(level, seed);
    const counts = {}, seen = new Set();
    const t0 = performance.now();
    let reach = 0, open = 0;
    for (let bj = -R; bj <= R; bj++) for (let bi = -R; bi <= R; bi++) {
      const zd = w.zoneAt(bi, bj);
      if (seen.has(zd.key)) continue;
      seen.add(zd.key);
      counts[zd.arch] = (counts[zd.arch] || 0) + 1;
      const res = analyze(w, zd);
      total++;
      reach += res.reach || 0; open += res.open || 0;
      if (res.errs.length) { bad++; if (bad <= 25) console.log(`seed ${seed} L${level} zone ${zd.key} ${zd.arch} ${zd.bw}x${zd.bh}:`, res.errs.join(' | ')); }
    }
    const s = w.findStart(), e = [];
    for (let rz = -1; rz <= 1; rz++) for (let rx = -1; rx <= 1; rx++) { const x = w.exitInfo(rx, rz); e.push(Math.hypot(x.x - s.x, x.z - s.z)); }
    console.log(`seed ${seed} L${level}: ${seen.size} zones in ${(performance.now() - t0).toFixed(0)}ms, reachable ${(100 * reach / open).toFixed(1)}%, start->nearest exit ${Math.min(...e).toFixed(0)}m`, JSON.stringify(counts));
  }
  console.log(bad ? `FAILED: ${bad}/${total} zones with problems` : `OK: ${total} zones, all portals connected, no traps`);
  process.exit(bad ? 1 : 0);
}
