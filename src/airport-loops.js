// No dead ends (level 6). Once every room and corridor of a piece of terminal stands, this looks for places that lie side by side with a wall
// between them and are a long way from one another on foot, and puts a plain door through it. So wherever somebody runs, with something behind them, the way
// goes on, and comes round again; and a door is only ever where one was missing: where the way round is short already the wall stays what it is.
//
// ROUND is that way round (cells). A loop is worth something to a runner from about twice the length of a room on: any shorter
// and what is behind them just waits for them to come round.
import { PLASTER } from './airport-kit.js';

export const ROUND = 56;
const DOOR = [2.2, 2.2, 2.5], DEEP = 3;   // how high they are (m); how much floor there must be before and behind one (cells)

// T: the whole piece, seen any way round. avoid(u, v): cells that must be left alone
export function loops(T, r, most = ROUND) {
  const { W, D, base, c } = T, N = W * D, open = new Uint8Array(N), foot = new Uint8Array(N), busy = new Uint8Array(N);
  // (what hangs on a wall: no door through that)
  for (const p of c.props) if (p.w > 1 || p.d > 1) for (let z = p.z - c.gz0; z < p.z - c.gz0 + p.d; z++) for (let x = p.x - c.gx0; x < p.x - c.gx0 + p.w; x++) if (c.inb(x, z)) busy[x + z * c.W] = 1;
  const cell = new Int32Array(N); for (let v = 0; v < D; v++) for (let u = 0; u < W; u++) { const k = u + v * W, i = (cell[k] = T.i(u, v)); open[k] = T.inb(u, v) && Math.abs(T.F[i] - base) < .56 && T.C[i] - T.F[i] > 1.9 ? 1 : 0; }
  const footing = (u, v) => { const k = u + v * W; foot[k] = u >= 0 && v >= 0 && u + 1 < W && v + 1 < D && open[k] && open[k + 1] && open[k + W] && open[k + W + 1] ? 1 : 0; };
  for (let v = 0; v < D; v++) for (let u = 0; u < W; u++) footing(u, v);
  const far = new Int32Array(N), Q = new Int32Array(N), NEXT = [1, -1, W, -W];
  // how far it is on foot from a to b: more than `max` is -1
  const walk = (a, b, max, all = false) => {
    far.fill(-1); far[a] = 0; Q[0] = a; let h = 0, t = 1;
    while (h < t) { const k = Q[h++]; if (k === b) return far[k]; if (far[k] >= max) continue; for (const o of NEXT) { const n = k + o; if (foot[n] && far[n] < 0) { far[n] = far[k] + 1; Q[t++] = n; } } }
    return all ? t : -1;
  };
  // all that hangs together with the corridors (a shop behind its shutter does not)
  let main = null, size = 0; const seen = new Uint8Array(N);
  for (let k = 0; k < N; k++) if (foot[k] && !seen[k]) { const n = walk(k, -1, 1e9, true); for (let q = 0; q < n; q++) seen[Q[q]] = 1; if (n > size) { size = n; main = far.map((v) => (v >= 0 ? 1 : 0)); } }
  if (!main) return 0;
  // every place where there could be one: x: 0 the wall runs along v and one goes through it along u, 1 the other way; t along the wall, k the last cell before it, n how thick it is
  const all = [], at = (x, t, k) => (x ? t + k * W : k + t * W), clear = (q) => open[q] && T.F[cell[q]] === base && !T.keep[cell[q]];
  for (const x of [0, 1]) { const L = x ? W : D, K = x ? D : W, off = r.int(0, 2); for (let t = 2 + off; t + 6 < L; t += 3) for (let k = DEEP; k + 4 + DEEP < K; k++) {
    if (!foot[at(x, t, k - 1)] || !T.c.sol(cell[at(x, t, k + 1)] % c.W, cell[at(x, t, k + 1)] / c.W | 0)) continue;
    let n = 1; while (n < 4 && k + 1 + n < K && !open[at(x, t, k + 1 + n)]) n++;
    if (n < 4) all.push([x, t, k, n]);
  } }
  let made = 0;
  for (const [x, t, k, n] of r.shuffle(all)) {
    const w = 3, z = k + n + 1; let ok = z + DEEP < (x ? D : W) && main[at(x, t, k - 1)] && main[at(x, t, z)];
    for (let j = -1; j <= w && ok; j++) {
      for (let d = 0; d < DEEP && ok; d++) if (!clear(at(x, t + j, k - d)) || !clear(at(x, t + j, z + d))) ok = false;
      if (busy[cell[at(x, t + j, k)]] || busy[cell[at(x, t + j, z)]]) ok = false;
      for (let d = 1; d <= n && ok; d++) { const i = cell[at(x, t + j, k + d)]; if (T.F[i] < 5000 || T.keep[i]) ok = false; }
    }
    if (!ok || walk(at(x, t, k - 1), at(x, t, z), most) >= 0) continue;
    const h = Math.min(r.pick(DOOR), T.C[cell[at(x, t, k)]] - base, T.C[cell[at(x, t, z)]] - base);
    for (let j = 0; j < w; j++) for (let d = 1; d <= n; d++) {
      const q = at(x, t + j, k + d), i = cell[q], o = cell[at(x, t + j, 2 * d <= n ? k : z)], [u, v] = [q % W, q / W | 0];
      T.single(u, v, base, base + h); T.fm[i] = T.fm[o]; T.wm[i] = T.wm[o]; T.cm[i] = PLASTER; open[q] = 1;
    }
    for (let d = 0; d <= n; d++) for (let j = -1; j <= w; j++) { const q = at(x, t + j, k + d); footing(q % W, q / W | 0); }
    const a = at(x, t - 1, k - DEEP + 1), b = at(x, t + w, z + DEEP - 1); T.markKeep(a % W, a / W | 0, b % W + 1, (b / W | 0) + 1);
    made++;
  }
  return made;
}
