// How far it is to walk in the airport (level 6), from the plans alone: along x and z from stair to stair in the terminal, and in the metro by its own corridors
// and platforms. For the one question that hangs on it: where somebody may arrive (`airportStart`). Pure.
import { B } from './genlib.js';
import { district, linksOf, exitSide, next, airportExit, PER, GATE, W, E, S } from './airport-plan.js';
import { terminalPlan } from './terminal-plan.js';
import { metroPlan, middle, PITCH, WELL, DOWN } from './metro-plan.js';

const CLEAR = 5.6, FAR = 7;              // blocks from the start to the nearest way out (as in worldgen.js)
export const WALK = [400, 510];          // cells to walk from there to the first gate: no fewer, no more. (Half that in metres, give or take a sixth, is what it is when it is walked)

// The shortest way over places: from `start` to the first of which `goal` is true; { far, by: the places on the way }. on(n, go): calls go(m, d) for all that are d on from n. No further than `most`
function shortest(start, goal, on, most = 1e9) {
  const best = new Map([[start, 0]]), from = new Map(), done = new Set(), front = [start];
  while (front.length) {
    let k = 0; for (let i = 1; i < front.length; i++) if (best.get(front[i]) < best.get(front[k])) k = i;
    const a = front[k]; front[k] = front.at(-1); front.pop();
    if (done.has(a)) continue;
    if (best.get(a) > most) return null;
    if (goal(a)) { const by = [a]; while (from.has(by[0])) by.unshift(from.get(by[0])); return { far: best.get(a), by }; }
    done.add(a);
    on(a, (m, d) => { const v = best.get(a) + d; if (!done.has(m) && !(best.get(m) <= v)) { best.set(m, v); from.set(m, a); front.push(m); } });
  }
  return null;
}
// from one stair of a piece of metro to another, in cells
function through(world, d, from, to) {
  const p = metroPlan(world, d), known = p.through || (p.through = new Map()), key = from * 4 + to;
  if (known.has(key)) return known.get(key);
  const id = ([i, j]) => i + j * p.nu, near = new Map(), join = (a, b, l) => { for (const [x, y] of [[a, b], [b, a]]) { if (!near.has(x)) near.set(x, []); near.get(x).push([y, l]); } }, link = (s) => p.links.find((l) => l.side === s);
  for (const w of p.ways) join(id(w.a), id(w.b), PITCH);
  const H = p.hall; for (let j = H.j0; j < H.j1; j++) for (let i = H.i0; i < H.i1; i++) { if (i + 1 < H.i1) join(id([i, j]), id([i + 1, j]), PITCH); if (j + 1 < H.j1) join(id([i, j]), id([i, j + 1]), PITCH); }
  // (along the platform from the foot of one stair to that of another; from one platform to the other it is round by an end of them, over the rails)
  p.stairs.forEach((a, k) => p.stairs.slice(k + 1).forEach((b) => { const { u0, u1 } = p.station, x = middle(a.node[0]) + a.way * DOWN, y = middle(b.node[0]) + b.way * DOWN; join(id(a.node), id(b.node), 2 * DOWN + (a.platform === b.platform ? Math.abs(x - y) : Math.min(x + y - 2 * u0, 2 * u1 - x - y) + 40)); }));
  const a = link(from), b = link(to), l = shortest(id(a.node), (n) => n === id(b.node), (n, go) => { for (const [m, d] of near.get(n) || []) go(m, d); });
  const far = l === null ? 1e6 : l.far + (a.own ? WELL : 6) + (b.own ? WELL : 6);
  known.set(key, far);
  return far;
}
// where stair `side` of district d is on its edge (cells of the world)
const spot = (world, d, l) => { const t = d.metro ? next(world, d, l.side) : d; return l.side === W || l.side === E ? [(d.bx + (l.side === E ? d.bw : 0)) * B, t.bz * B + l.at] : [t.bx * B + l.at, (d.bz + (l.side === S ? d.bh : 0)) * B]; };
// ... from (x, z) in piece of terminal d to the first gate that is open, on foot: { far (cells), downs: how often they go down }; null: there is none about
// (rough: as if the metro had no walls, which it is never shorter than; most: null as well if it is further)
export function walkOut(world, x, z, d, rough = false, most = 1e9) {
  const START = 'start', places = new Map([[START, { d, side: null, x, z }]]), OUT = 'out';
  const way = shortest(START, (n) => n === OUT, (n, go) => {
    if (n === OUT) return;
    // (a place is a stair, as whoever comes to it who is about to go into district `d`)
    const p = places.get(n), g = exitSide(world, p.d);
    if (g !== null) { const u = (g === W ? p.d.bx + 1 : p.d.bx + p.d.bw - 1) * B, v = p.d.bz * B + GATE; go(OUT, Math.abs(u - p.x) + Math.abs(v - p.z)); }
    for (const l of linksOf(world, p.d)) {
      if (l.side === p.side) continue;
      const o = next(world, p.d, l.side), m = `${o.I},${o.J},${l.side ^ 1}`, [u, v] = spot(world, p.d, l), far = p.d.metro && !rough ? through(world, p.d, p.side, l.side) : Math.abs(u - p.x) + Math.abs(v - p.z);
      if (Math.hypot(u - x, v - z) > 14 * B) continue;
      if (!places.has(m)) places.set(m, { d: o, side: l.side ^ 1, x: u, z: v });
      go(m, far);
    }
  }, most);
  return way && { far: way.far, downs: way.by.filter((n) => places.get(n)?.d.metro).length };
}

// Where somebody may arrive in piece of terminal d: the block of the back room of a suite (the slide comes down there), if on the shortest way out from it they
// have to go down twice at least, and it is not too far to walk. (Before there is a start there are no ways out either)
function startIn(world, d) {
  const { suite: s, U, V, opts } = terminalPlan(world, d);
  if (!s) return null;
  const u = (s.back.u0 + s.back.u1) / 2, v = (s.back.v0 + s.back.v1) / 2, a = opts.fu ? U - u : u, b = opts.fv ? V - v : v, [x, z] = opts.swap ? [b, a] : [a, b];
  const bi = d.bx + Math.floor(x / B), bj = d.bz + Math.floor(z / B), rx = Math.floor(bi / PER), rz = Math.floor(bj / PER);
  let far = 99;
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const e = airportExit(world, rx + i, rz + j), q = Math.hypot(e[0] - bi, e[1] - bj); if (q >= CLEAR && q < far) far = q; }
  if (far > FAR) return null;
  // (and now as it would be with the start there: some ways out are cleared away then, and all the others there, and that moves a stair or two)
  const then = Object.assign(Object.create(world), { startBlock: [bi, bj], airport: { districts: world.airport.districts, links: new Map() } }), at = [then, d.bx * B + x, d.bz * B + z, d];
  if (!terminalPlan(then, district(then, d.I, d.J)).suite || !walkOut(...at, true, WALK[1])) return null;
  const way = walkOut(...at, false, WALK[1]);
  return way && way.downs > 1 && way.far >= WALK[0] ? [bi, bj] : null;
}
// LEVELS[6] `begin`: the first such block, going out from the middle of the world (everything else comes out of the seed, so this need not)
export function airportStart(world) {
  for (let R = 0; ; R++) for (let J = -R; J <= R; J++) for (let I = -R; I <= R; I += Math.abs(J) === R ? 1 : 2 * R) {
    const d = district(world, I, J), s = d.metro ? null : startIn(world, d);
    if (s) return s;
  }
}
