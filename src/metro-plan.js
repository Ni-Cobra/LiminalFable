// How a piece of the metro (a district of the airport, airport-plan.js) is laid out. Numbers only; arch-metro.js builds it.
//
// It has two floors. Up at TICKET are the corridors: a lattice of places 6 m apart, and between them whatever ways it takes to join the stairs from the
// terminal, a ticket hall and the stairs down to the platforms. Each way is the cheapest one through a field of costs drawn at random, so it bends
// where nobody would have bent it; those already there are cheap, so ways run together, and fork; and some are drawn once more, the
// long way round, or go nowhere (`stubs`). Down at PLATFORM is one station of a line that runs straight through, under all of that.
//
// In two out of five the corridors are two nets that do not touch (`split`): then the way through is down one stair, along the platform (or over the rails, or
// through a train that stands there with its doors open on both sides), and up another.
//
// Here the rails always run along u. (i, j): a place of the lattice; its middle is at 12 i + 6, 12 j + 6 cells
import { makeRng, hash } from './rng.js';
import { B } from './genlib.js';
import { linksOf, W, E, N, S } from './airport-plan.js';

export const PITCH = 12;
export const WELL = 26;                  // a stair down that is in the metro: how many cells it takes from the edge to its foot
export const BEYOND = 17;                // cells of tunnel at least at either end of a station
export const DOWN = 17;                  // steps from the corridors to the platforms
export const UP = 21;                    // steps from the rails to the corridors
const LONG = 5;                          // the straight one: so many times PITCH at most
const STRAIGHT = .35;                    // how much less the steps of the two straight corridors cost
export const middle = (k) => PITCH * k + PITCH / 2;

export function metroPlan(world, d) {
  const key = world.startBlock ? 'metro' : 'metroDrafts', all = world.airport[key] || (world.airport[key] = new Map());
  let p = all.get(d.seed);
  if (!p) { if (all.size > 300) all.clear(); all.set(d.seed, (p = lay(world, d))); }
  return p;
}

function lay(world, d) {
  // (what does not work out one way does another; the last of them is sure to)
  for (let go = 0; ; go++) { const p = attempt(world, d, makeRng(hash(d.seed, 850, go)), go); if (p) return p; }
}
function attempt(world, d, r, go) {
  const swap = d.bh === d.bw ? r() < .5 : d.bh > d.bw, U = (swap ? d.bh : d.bw) * B, V = (swap ? d.bw : d.bh) * B, nu = U / PITCH, nv = V / PITCH, id = (i, j) => i + j * nu, inside = (i, j) => i >= 0 && j >= 0 && i < nu && j < nv;
  const side = swap ? { [W]: 'v0', [E]: 'v1', [N]: 'u0', [S]: 'u1' } : { [W]: 'u0', [E]: 'u1', [N]: 'v0', [S]: 'v1' };
  const taken = new Uint8Array(nu * nv), at = (sd, k, dep) => (sd === 'u0' ? [dep, k] : sd === 'u1' ? [nu - 1 - dep, k] : sd === 'v0' ? [k, dep] : [k, nv - 1 - dep]);
  // ---- where one comes in: straight from a stair in the terminal, or at the foot of one that is here
  const links = linksOf(world, d).map((l) => {
    const sd = side[l.side], k = (l.at - PITCH / 2) / PITCH, own = l.host === 'M', node = at(sd, k, own ? 2 : 0);
    if (own) for (const q of [0, 1]) taken[id(...at(sd, k, q))] = 1;
    return { ...l, sd, node, own };
  });
  const doors = new Set(links.map((l) => id(...l.node)));
  const free = (i, j) => inside(i, j) && !taken[id(i, j)] && !doors.has(id(i, j));
  // ---- the station: what stands beside what, from its first cell across on, in cells
  const kind = r.weighted([['sides', nv >= 6 ? 40 : 0], ['island', U > 100 ? 34 : 0], ['single', U > 100 ? 26 : 0]]), rows = { sides: 4, island: 3, single: 2 }[kind], j0 = r.int(0, nv - rows), o = PITCH * j0;
  const st = kind === 'sides' ? { platforms: [{ v0: o + 3, v1: o + 17, edge: [1], row: j0 }, { v0: o + 31, v1: o + 45, edge: [-1], row: j0 + 3 }], tracks: [{ v0: o + 17, by: -1 }, { v0: o + 25, by: 1 }] }
    : kind === 'island' ? { platforms: [{ v0: o + 9, v1: o + 27, edge: [-1, 1], row: j0 + 1 }], tracks: [{ v0: o + 3, by: 1 }, { v0: o + 27, by: -1 }] }
      : { platforms: [{ v0: o + 3, v1: o + 17, edge: [1], row: j0 }], tracks: [{ v0: o + 17, by: -1 }] };
  // (beyond either end of it there is room for some of the tunnel, and for the way round behind it: metro-station.js, `round`)
  const len = Math.min(U - 2 * BEYOND, r.int(kind === 'sides' ? 62 : 86, 104)), u0 = r.int(BEYOND, U - BEYOND - len);
  Object.assign(st, { kind, u0, u1: u0 + len });
  // the stairs down to it: { node: where they begin, way: which way along u they go down, platform }
  // (at one end of it and at the other, those of two platforms as well: whichever way somebody runs down there, there is a way up before them)
  let end_ = r() < .5 ? 1 : -1;
  const stairs = [], stairAt = (p, most) => {
    const can = [];
    for (let i = 0; i < nu; i++) for (const way of [1, -1]) {
      const m = middle(i), foot = m + way * 20, end = foot + way * 7;
      if (Math.min(m - 4, end) < st.u0 + 1 || Math.max(m + 4, end) > st.u1 - 1) continue;
      if ([0, 1, 2].every((q) => (q < 2 ? free(i + way * q, p.row) : inside(i + way * q, p.row)))) can.push([i, way]);
    }
    for (let n = 0; n < most && can.length; n++) {
      const foot = ([i, way]) => end_ * (middle(i) + 20 * way), [i, way] = can.reduce((a, b) => (foot(b) > foot(a) ? b : a)); end_ = -end_; stairs.push({ node: [i, p.row], way, platform: st.platforms.indexOf(p) });
      taken[id(i + way, p.row)] = 1; doors.add(id(i, p.row));
      for (let k = can.length - 1; k >= 0; k--) { const [a, b] = can[k], lo = Math.min(a, a + 2 * b), hi = Math.max(a, a + 2 * b); if (hi >= Math.min(i, i + 2 * way) - 1 && lo <= Math.max(i, i + 2 * way) + 1) can.splice(k, 1); }
    }
    return n_(stairs, st.platforms.indexOf(p));
  };
  for (const p of st.platforms) if (!stairAt(p, kind === 'sides' ? (r() < .3 ? 2 : 1) : 2)) return null;
  if (kind !== 'sides' && stairs.length < 2) return null;
  // ... and from the far end of a tunnel, where there is room for them, narrow steps up for whoever saw to the line: { n: at which end, d: which way across they go up, from: where the
  // tunnel ends across, node }
  const ups = [], lo = Math.min(...st.tracks.map((t) => t.v0)), hi = Math.max(...st.tracks.map((t) => t.v0)) + 6;
  for (const n of [0, 1]) for (const d of r.shuffle([-1, 1])) {
    if (ups.some((q) => q.n === n)) break;
    const from = d < 0 ? lo : hi, i = n ? nu - 1 : 0, j = d < 0 ? Math.floor((from - UP - PITCH / 2) / PITCH) : Math.ceil((from + UP - 1 - PITCH / 2) / PITCH), rows = [];
    for (let k = j - d; d * middle(k) + 6 > d * from - 6 + 14 && inside(i, k); k -= d) rows.push(k);
    if (!free(i, j) || rows.some((k) => !free(i, k))) continue;
    for (const k of rows) taken[id(i, k)] = 1;
    ups.push({ n, d, from, node: [i, j] }); doors.add(id(i, j));
  }
  st.ups = ups;
  const split = go < 40 && d.seed % 100 < 45 && links.length > 1;
  if (split && stairs.length < 2) return null;
  // ---- the ticket hall: a rectangle of places with no walls between them
  let hall = null;
  for (let t = 0; t < 60 && !hall; t++) {
    const w = r.int(2, 4), h = r.int(2, 3), i0 = r.int(0, nu - w), k0 = r.int(0, nv - h); let ok = true;
    for (let j = k0; j < k0 + h && ok; j++) for (let i = i0; i < i0 + w; i++) if (!free(i, j)) { ok = false; break; }
    if (ok) hall = { i0, j0: k0, i1: i0 + w, j1: k0 + h };
  }
  if (!hall) return null;
  const inHall = (n) => { const i = n % nu, j = (n / nu) | 0; return i >= hall.i0 && i < hall.i1 && j >= hall.j0 && j < hall.j1; };
  // ---- the ways. cost: of every place's step to the east (0) and to the south (1)
  const cost = Float32Array.from({ length: nu * nv * 2 }, () => .4 + 2 * r() ** 1.5), edges = new Map(), key = (a, b) => (a < b ? a * 4096 + b : b * 4096 + a);
  // (one line of places across it and one along it are cheap from end to end: so somewhere there is a corridor that one can see down)
  const down = r.int(1, nu - 2), over = r.int(1, nv - 2);
  for (let k = 0; k < nu; k++) cost[id(k, over) * 2] *= STRAIGHT; for (let k = 0; k < nv; k++) cost[id(down, k) * 2 + 1] *= STRAIGHT;
  const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  // the cheapest way from place `from` to any for which `goal` holds. price(edge, a, b): what an edge costs more, or less
  const route = (from, goal, may, price) => {
    const D = new Float32Array(nu * nv).fill(1e9), back = new Int32Array(nu * nv).fill(-1), done = new Uint8Array(nu * nv), front = [from]; D[from] = 0;
    while (front.length) {
      let n = 0; for (let k = 1; k < front.length; k++) if (D[front[k]] < D[front[n]]) n = k;
      let a = front[n]; front[n] = front.at(-1); front.pop();
      if (done[a]) continue;
      done[a] = 1;
      if (goal(a)) { const way = [a]; while (back[a] >= 0) way.push(a = back[a]); return way; }
      const i = a % nu, j = (a / nu) | 0;
      for (const [di, dj] of steps) {
        if (!inside(i + di, j + dj)) continue;
        const b = id(i + di, j + dj); if (done[b] || taken[b] || !may(b)) continue;
        const e = Math.min(a, b) * 2 + (dj ? 1 : 0), c = inHall(a) && inHall(b) ? .02 : cost[e] * price(edges.has(key(a, b)));
        if (D[a] + c < D[b]) { D[b] = D[a] + c; back[b] = a; front.push(b); }
      }
    }
    return null;
  };
  const lay_ = (way, net, wide) => { for (let k = 0; k < way.length; k++) { net.add(way[k]); if (k && !(inHall(way[k]) && inHall(way[k - 1]))) { const e = key(way[k], way[k - 1]); edges.set(e, Math.max(edges.get(e) || 0, wide)); } } };
  const width = () => r.pick([6, 6, 8, 8]), L = r.shuffle(links.map((l) => ({ n: id(...l.node), stair: null }))), G = r.shuffle(stairs.map((s) => ({ n: id(...s.node), stair: s })));
  // (split: the first net has the hall in it, one end of the platforms and some of the links; the second the rest)
  const cut = split ? Math.max(1, L.length >> 1) : L.length, first = [...L.slice(0, cut), ...(split ? G.slice(0, 1) : G)], second = split ? [...L.slice(cut), ...G.slice(1)] : [];
  const nets = [new Set(), new Set()], ends = new Set([...L.map((q) => q.n), ...G.map((q) => q.n), ...ups.map((q) => id(...q.node))]), corner = id(hall.i0, hall.j0);
  nets[0].add(corner); for (let j = hall.j0; j < hall.j1; j++) for (let i = hall.i0; i < hall.i1; i++) nets[0].add(id(i, j));
  for (const [k, list] of [first, second].entries()) for (const q of list) {
    if (k && !nets[1].size) { nets[1].add(q.n); continue; }
    const others = new Set([...first, ...second].filter((x) => !list.includes(x)).map((x) => x.n));
    const way = route(q.n, (n) => nets[k].has(n) && n !== q.n, (n) => !nets[1 - k].has(n) && !others.has(n), (used) => (used ? .3 : 1));
    if (!way) return null;
    lay_(way, nets[k], width());
  }
  for (const q of ups) {
    const n = id(...q.node), way = route(n, (k) => k !== n && (nets[0].has(k) || nets[1].has(k)) && !ends.has(k), (k) => !ends.has(k), (used) => (used ? .3 : 1));
    if (!way) return null;
    lay_(way, nets[nets[0].has(way[0]) ? 0 : 1], 6);
  }
  // one long corridor in each net, wide and dead straight, so that there is somewhere one sees all the way down (and somebody could stand at the end of it), and from
  // either end of it a way back to the rest
  const straight = [];
  for (const [k, net] of nets.entries()) if (net.size > 3) {
    const ok = (i, j) => inside(i, j) && !taken[id(i, j)] && !ends.has(id(i, j)) && !nets[1 - k].has(id(i, j)), runs = [];
    for (const x of [0, 1]) for (let a = 0; a < (x ? nu : nv); a++) for (let b = 0, n = x ? nv : nu; b < n;) {
      const at_ = (t) => (x ? [a, t] : [t, a]); if (!ok(...at_(b))) { b++; continue; }
      let e = b; while (e < n && ok(...at_(e))) e++;
      for (let c = b; c === b || c + LONG < e; c++) { const run = []; for (let t = c; t < Math.min(e, c + LONG + 1); t++) run.push(id(...at_(t))); const on = run.filter((q) => net.has(q)).length; if (run.length > 3 && on && !run.every(inHall)) runs.push([run.length + .4 * Math.min(on, 4) + r(), run]); }
      b = e;
    }
    if (!runs.length) continue;
    const run = runs.reduce((a, b) => (b[0] > a[0] ? b : a))[1], line = new Set(run);
    lay_(run, net, 8); straight.push(...run);
    for (const e of [run[0], run.at(-1)]) {
      if (inHall(e) || [...edges.keys()].filter((q) => Math.floor(q / 4096) === e || q % 4096 === e).length > 1) continue;
      const way = route(e, (n) => net.has(n) && !line.has(n) && !ends.has(n), (n) => !nets[1 - k].has(n) && (n === e || !line.has(n)) && !ends.has(n), (used) => (used ? 7 : 1));
      if (way) lay_(way, net, 6);
    }
  }
  // some again, by another way; and some that go nowhere
  for (const net of nets) if (net.size > 6) for (let n = r.int(1, 2); n > 0; n--) {
    const [a, b] = [r.pick([...net]), r.pick([...net])], other = net === nets[0] ? nets[1] : nets[0]; if (a === b || inHall(a) || inHall(b)) continue;
    const way = route(a, (k) => k === b, (k) => !other.has(k) && (k === b || !ends.has(k)), (used) => (used ? 7 : 1));
    if (way) lay_(way, net, width());
  }
  // (nor is the ticket hall ever the end of a way: there are two out of it)
  const gates = () => [...edges.keys()].map((e) => [Math.floor(e / 4096), e % 4096]).filter(([a, b]) => inHall(a) !== inHall(b)).map(([a, b]) => (inHall(a) ? b : a));
  if (new Set(gates()).size < 2) {
    const had = new Set(gates()), way = route(corner, (n) => nets[0].has(n) && !inHall(n) && !had.has(n), (n) => !nets[1].has(n) && !had.has(n) && (inHall(n) || nets[0].has(n) || !ends.has(n)), (used) => (used ? 7 : 1));
    if (way) lay_(way, nets[0], width());
  }
  const stubs = [];
  for (let t = 0, n = r.int(1, 3); t < 40 && n; t++) {
    const a = r.pick([...nets[0]]), [di, dj] = r.pick(steps), way = [a]; if (inHall(a) || ends.has(a)) continue;
    let i = a % nu, j = (a / nu) | 0; for (let k = r.int(1, 2); k > 0; k--) { i += di; j += dj; if (!inside(i, j) || taken[id(i, j)] || nets[0].has(id(i, j)) || nets[1].has(id(i, j))) break; way.push(id(i, j)); }
    if (way.length < 2) continue;
    lay_(way, nets[0], 6); stubs.push({ node: [way.at(-1) % nu, (way.at(-1) / nu) | 0], di, dj }); n--;
  }
  const used = new Set([...nets[0], ...nets[1]]);
  // a room behind a door here and there, off a corridor, where there is ground left: { node, from: the place it is entered from }
  const rooms = [];
  for (const a of r.shuffle([...used])) {
    if (rooms.length >= 5) break;
    if (inHall(a) || ends.has(a)) continue;
    const [di, dj] = r.pick(steps), i = a % nu + di, j = ((a / nu) | 0) + dj;
    if (!inside(i, j) || taken[id(i, j)] || used.has(id(i, j)) || r() < .3) continue;
    rooms.push({ node: [i, j], di, dj }); used.add(id(i, j));
  }
  return { U, V, nu, nv, swap, links, station: st, stairs, hall, split, stubs, rooms, straight: straight.map((n) => [n % nu, (n / nu) | 0]), seed: d.seed,
    ways: [...edges].map(([k, w]) => { const a = Math.floor(k / 4096), b = k % 4096; return { a: [a % nu, (a / nu) | 0], b: [b % nu, (b / nu) | 0], w }; }) };
}
const n_ = (stairs, p) => stairs.filter((s) => s.platform === p).length;
