// Generation worker: owns the World for the current level and answers chunk requests.
import { World } from './worldgen.js';
import { buildChunk } from './chunkgen.js';

let world = null;

self.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'init') {
    world = new World(m.level, m.seed);
    self.postMessage({ type: 'ready', level: m.level, start: world.findStart() });
  } else if (m.type === 'chunk') {
    if (!world || world.level !== m.level) return;
    const c = buildChunk(world, m.bi, m.bj);
    const transfer = c.transfer;
    delete c.transfer;
    self.postMessage({ type: 'chunk', level: m.level, ...c }, transfer);
  }
};
