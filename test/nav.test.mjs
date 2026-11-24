// Headless check for src/nav.js: the route finder must agree with the generator's own
// guarantee. In every zone tested, each portal has to be reachable on foot (or swimming) from the
// first one, and the returned route may only take steps a body could take.
import { World, LEVELS, B, CELL } from '../src/worldgen.js';
import { Nav } from '../src/nav.js';
import { SWIM, CLIMB } from '../src/genlib.js';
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
    const d = world.getData(zd);
    // a point just inside each portal, on this zone's floor
    const pts = d.ports.map((p) => {
      const a = p.a + p.w / 2;
      const [x, z] = p.side === 0 ? [p.n + 2, a] : p.side === 1 ? [d.W - 2, a] : p.side === 2 ? [a, p.n + 2] : [a, d.D - 2];
      return [(d.gx0 + x) * CELL, zd.base, (d.gz0 + z) * CELL];
    });
    for (let k = 1; k < pts.length; k++) {
      total++;
      nav.begin(...pts[0], ...pts[k]);
      let n = 0;
      while (nav.step(4000) === 'busy') n++;
      steps += nav.spent; worst = Math.max(worst, nav.spent);
      if (nav.state !== 'done') { bad++; if (bad < 12) console.log(`seed ${seed} L${level} zone ${zd.key} ${zd.arch}: no route from portal 0 to portal ${k} (${nav.state})`); continue; }
      const P = nav.path;
      for (let i = 1; i < P.length; i++) {
        const hop = Math.abs(P[i].x - P[i - 1].x) + Math.abs(P[i].z - P[i - 1].z), rise = P[i].y - P[i - 1].y;
        const out = P[i - 1].swim && rise <= SWIM + CLIMB + 1e-4;   // a swimmer climbing out onto a ledge
        if (hop > 2 * CELL + 1e-6 || (!out && (rise > 0.46 || (hop > CELL + 1e-6 && rise >= 0)))) { bad++; console.log(`seed ${seed} L${level} zone ${zd.key}: impossible step in route`, P[i - 1], P[i]); break; }
      }
    }
  }
  console.log(`seed ${seed} L${level}: ${seen.size} zones routed in ${(performance.now() - t0).toFixed(0)}ms`);
}
console.log(bad ? `FAILED: ${bad}/${total} routes` : `OK: ${total} routes found, ${(steps / total).toFixed(0)} nodes on average, ${worst} at worst`);
process.exit(bad ? 1 : 0);
