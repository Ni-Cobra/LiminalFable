// Ground that bends (src/relief.js): one sheet, closed, the same for the mesh, the feet and whoever asks; and nobody trips on it. Run with node test/ground.test.mjs
import assert from 'node:assert/strict';
import { World, LEVELS, B, CELL } from '../src/worldgen.js';
import { buildChunk } from '../src/chunkgen.js';
import { STEP_UP } from '../src/genlib.js';
import { groundOf } from '../src/relief.js';
import { roomAt } from '../src/places.js';
import { Player } from '../src/player.js';
import { Cells } from './lib/cells.mjs';

const near = (a, b, e = 1e-3) => Math.abs(a - b) < e, kinds = {};
let walked = 0, cells = 0, worst = 0, held = 0, sheer = 0;
for (let level = 0; level < LEVELS.length; level++) {
  const world = new World(level, 99), done = new Set(), took = {};
  for (let bj = -7; bj < 7; bj++) for (let bi = -7; bi < 7; bi++) {
    const zd = world.zoneAt(bi, bj);
    if (done.has(zd.key)) continue;
    done.add(zd.key);
    const d = world.getData(zd), { W, D, F, G, soft } = d;
    if (!soft || (took[zd.arch] = (took[zd.arch] || 0) + 1) > 2) continue;
    kinds[zd.arch] = (kinds[zd.arch] || 0) + 1;
    let bent = 0;
    for (let z = 1; z < D; z++) for (let x = 1; x < W; x++) {
      const i = x + z * W;
      if (!soft[i]) continue;
      cells++;
      const g = [0, 1, 2, 3].map((q) => G[i * 4 + q]);
      assert.ok(g.every(Number.isFinite) && near(F[i], (g[0] + g[1] + g[2] + g[3]) / 4));
      const steep = Math.max(...g) - Math.min(...g);
      worst = Math.max(worst, steep / CELL / Math.SQRT2);
      if (steep > .62 * CELL * Math.SQRT2) sheer++;
      if (steep > .02) bent++;
      // the same corners as the cell beside it; and as high as a level floor beside it, or that is a step or more away
      for (const [o, mine, its] of [[1, [1, 3], [0, 2]], [W, [2, 3], [0, 1]], [-1, [0, 2], [1, 3]], [-W, [0, 1], [2, 3]]]) {
        const j = i + o;
        if (F[j] > 5000) continue;
        for (let e = 0; e < 2; e++) if (soft[j]) assert.ok(near(g[mine[e]], G[j * 4 + its[e]]), 'a gap between two cells of it'); else if (Math.abs(F[j] - F[i]) < STEP_UP) assert.ok(Math.abs(g[mine[e]] - F[j]) < .42, `a lip of ${(g[mine[e]] - F[j]).toFixed(2)} m beside a floor (${zd.arch})`);
        if (soft[j]) assert.ok(Math.abs(F[i] - F[j]) <= STEP_UP);
      }
    }
    assert.ok(bent > 20, `${zd.arch}: hardly any of it bends`);
    // what is drawn is what is walked on
    const block = buildChunk(world, zd.bx, zd.bz), at = new Map();
    for (let k = 0; k < block.pos.length; k += 3) { const key = `${Math.round(block.pos[k] / CELL)},${Math.round(block.pos[k + 2] / CELL)}`; if (!at.has(key)) at.set(key, []); at.get(key).push(block.pos[k + 1]); }
    for (let z = 0; z < B; z++) for (let x = 0; x < B; x++) { const i = x + z * B; if (block.soft?.[i]) for (let q = 0; q < 4; q++) assert.ok(at.get(`${zd.bx * B + x + (q & 1)},${zd.bz * B + z + (q >> 1)}`)?.some((y) => near(y, block.G[i * 4 + q])), 'the mesh is somewhere else'); }
    // across it and back, at a run
    const cs = new Cells(world);
    for (let n = 0; n < 4; n++) {
      let i = -1;
      for (let t = 0; t < 4000 && i < 0; t++) { const k = (n * 7919 + t * 104729 + W * 3) % (W * D); if (soft[k] && k % W > 3 && k % W < W - 3) i = k; }
      if (i < 0) break;
      const x = (d.gx0 + i % W + .5) * CELL, z = (d.gz0 + ((i / W) | 0) + .5) * CELL, p = new Player(cs, n), fps = [20, 60, 144, 60][n];
      cs.follow(F[i]);
      p.spawn({ x, z, y: F[i], yaw: n * 1.9 });
      let y = null, on = false;
      for (let t = 0; t < 5; t += 1 / fps) {
        const px = p.x, pz = p.z;
        p.update(1 / fps, { KeyW: true, ShiftLeft: n % 2 > 0 });
        const c = cs.cell(Math.floor(p.x / CELL), Math.floor(p.z / CELL), p.y + .9), k = cs.ci, now = !!c.soft?.[k] && Math.abs(c.F[k] - p.y) < .6;
        if (now && p.grounded && !p.getup.on) {
          const g = groundOf(c, k, p.x, p.z), gone = Math.hypot(p.x - px, p.z - pz);
          if (near(p.y, g, .012)) held++;
          walked++;
          assert.ok(near(roomAt(cs, p.x, p.y, p.z).f, g));
          if (on && y !== null && near(y.g, y.p, .012) && near(p.y, g, .012)) assert.ok(Math.abs(p.y - y.p) < 1.1 * gone + .02, `a jolt of ${(p.y - y.p).toFixed(3)} m in ${gone.toFixed(3)} (${zd.arch})`);
          y = { p: p.y, g };
        } else y = null;
        on = now;
      }
    }
  }
}
assert.ok(held / walked > .93, `the feet are on it ${(100 * held / walked).toFixed(1)}% of the time`);
assert.ok(worst < .95 && sheer < .004 * cells, `as steep as ${worst.toFixed(2)}, ${sheer} cells over 32 degrees`);
assert.ok(kinds.hills && kinds.garden && Object.keys(kinds).length >= 4, JSON.stringify(kinds));
console.log(`OK: ${cells} cells of ground that bends, never steeper than ${Math.round(Math.atan(worst) * 57.3)} degrees, closed, drawn as walked, the feet on it ${(100 * held / walked).toFixed(1)}% of the way ${JSON.stringify(kinds)}`);
