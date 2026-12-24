// Generation worker: owns the World for the current level and answers chunk requests. (There can be
// several of them side by side: each has a World of its own, and they agree because everything does)
import { World } from './worldgen.js';
import { buildChunk } from './chunkgen.js';
import { RockMesher } from './rockmesh.js';

let world = null, mesher = null;

self.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'init') {
    world = new World(m.level, m.seed);
    mesher = world.rock ? new RockMesher(world) : null;
    if (m.start) self.postMessage({ type: 'ready', level: m.level, start: world.findStart() });
    return;
  }
  if (!world || world.level !== m.level) return;
  const c = m.type === 'rock' ? mesher.build(m.I, m.J, m.K) : buildChunk(world.floor(m.L), m.bi, m.bj);
  const transfer = c.transfer;
  delete c.transfer;
  self.postMessage({ type: m.type, level: m.level, from: m.from, L: m.L, ...c }, transfer);
};
