// Headless check for src/nav.js: the route finder must agree with the generator's own
// guarantee. In every zone tested, each portal has to be reachable on foot (or swimming) from the
// first one on the ground (an upstairs portal that is only a way out of the next zone, `from` the
// other face of its line, has to lead to it instead), and the returned route may only take steps
// a body could take. In the sports centre a climber also has to get from a doorway of one floor of rooms, through
// the gym, to a doorway of the floor over it (test/gen.test.mjs checks that they all hang together; this finds a way).
import { World, LEVELS, B, CELL } from '../src/worldgen.js';
import { Nav } from '../src/nav.js';
import { SWIM, CLIMB, STEP_UP } from '../src/genlib.js';
import { Cells } from './lib/cells.mjs';

let bad = 0, total = 0, steps = 0, worst = 0;
const R = +(process.argv[2] ?? 3);
for (const seed of [1234, 99, 4242]) for (let level = 0; level < LEVELS.length; level++) {
  const world = new World(level, seed), cells = new Cells(world), nav = new Nav(cells);
  const seen = new Set();
  const t0 = performance.now();
  for (let bj = -R; bj <= R; bj++) for (let bi = -R; bi <= R; bi++) {
    const zd = world.zoneAt(bi, bj);
    if (seen.has(zd.key)) continue;
    seen.add(zd.key);
    if (world.rock && zd.arch === 'climbing') continue;   // (gym: nobody crosses that on foot; see below)
    const d = world.getData(zd);
    // a point just inside each portal, on this zone's floor (upstairs, for one that is upstairs)
    const pts = d.ports.map((p) => {
      // (`end`: how deep a doorway of the baths goes, stairwell, pool and all: sections.js)
      const a = p.j ? p.m : p.a + p.w / 2, n = p.end ? p.end - 1 : p.n + 2, m = p.end ? p.end - 1 : 2;
      if (p.level !== undefined) {   // (between two heights on level 0: in the doorway, at the top or the foot of the stairs)
        const [x, z] = p.side === 0 ? [1, a] : p.side === 1 ? [d.W, a] : p.side === 2 ? [a, 1] : [a, d.D];
        return [(d.gx0 + x) * CELL, p.level, (d.gz0 + z) * CELL];
      }
      const [x, z] = p.side === 0 ? [n, a] : p.side === 1 ? [d.W - m, a] : p.side === 2 ? [a, n] : [a, d.D - m];
      return [(d.gx0 + x) * CELL, zd.base + (p.up ? p.y : 0), (d.gz0 + z) * CELL];
    });
    const o = d.ports.findIndex((p) => !p.up);
    for (let k = 0; k < pts.length; k++) {
      if (k === o) continue;
      const p = d.ports[k], out = p.up && p.from >= 0 && p.from !== (p.side === 0 || p.side === 2 ? 1 : 0);
      total++;
      if (out) nav.begin(...pts[k], ...pts[o]); else nav.begin(...pts[o], ...pts[k]);
      let n = 0;
      while (nav.step(4000) === 'busy') n++;
      steps += nav.spent; worst = Math.max(worst, nav.spent);
      if (nav.state !== 'done') { bad++; if (bad < 12) console.log(`seed ${seed} L${level} zone ${zd.key} ${zd.arch}: no route ${out ? 'to' : 'from'} portal ${o} ${out ? 'from' : 'to'} portal ${k} (${nav.state})`); continue; }
      const P = nav.path;
      for (let i = 1; i < P.length; i++) {
        const hop = Math.abs(P[i].x - P[i - 1].x) + Math.abs(P[i].z - P[i - 1].z), rise = P[i].y - P[i - 1].y;
        const out = P[i - 1].swim && rise <= SWIM + CLIMB + 1e-4;   // a swimmer (or somebody in balls) climbing out onto a ledge
        if (hop > 2 * CELL + 1e-6 || (!out && ((rise > STEP_UP + .01 && !P[i].climb) || (hop > CELL + 1e-6 && rise >= 0 && !P[i].climb)))) { bad++; console.log(`seed ${seed} L${level} zone ${zd.key}: impossible step in route`, P[i - 1], P[i]); break; }
      }
    }
  }
  console.log(`seed ${seed} L${level}: ${seen.size} zones routed in ${(performance.now() - t0).toFixed(0)}ms`);
}
{
  let ways = 0, tried = 0, up = 0, long = 0;
  const seeds = [1234, 7, 31337];
  for (const seed of seeds) {
    const world = new World(3, seed), [a, b] = world.startBlock, cells = new Cells(world), nav = new Nav(cells, { climb: true, limit: 600000 }), doors = [[], []];
    for (let j = b - 5; j <= b + 5; j++) for (let i = a - 5; i <= a + 5; i++) for (const L of [0, 1]) for (const m of world.rock.mouths(i, j, L)) {
      const q = (m.a + m.b) / 2, u = m.at + (m.side & 1 ? -1.5 : 1.5);
      doors[L].push(m.side < 2 ? [u, m.y, q] : [q, m.y, u]);
    }
    const pairs = [];
    for (const p of doors[0]) for (const q of doors[1]) pairs.push([Math.hypot(p[0] - q[0], p[2] - q[2]), p, q]);
    pairs.sort((p, q) => p[0] - q[0]);
    let found = false;
    for (const [, p, q] of pairs.slice(0, 16)) {
      tried++;
      for (const y of [(p[1] + q[1]) / 2, 24]) {   // (only so much of the heights is known at a time)
        cells.follow(y);
        nav.begin(...p, ...q);
        while (nav.step(20000) === 'busy');
        if (nav.state === 'done') break;
      }
      if (nav.state !== 'done') continue;
      found = true; up += q[1] - p[1]; long += nav.path.length;
      break;
    }
    if (found) ways++; else { bad++; total++; console.log(`seed ${seed} L3: no way found from a doorway of floor 0 to one of floor 1`); }
  }
  console.log(`L3 floors: a way up from floor 0 to floor 1 on ${ways}/${seeds.length} seeds (${tried} tried), ${(up / ways).toFixed(0)} m up in ${(long / ways).toFixed(0)} steps`);
}
console.log(bad ? `FAILED: ${bad}/${total} routes` : `OK: ${total} routes found, ${(steps / total).toFixed(0)} nodes on average, ${worst} at worst`);
process.exit(bad ? 1 : 0);
