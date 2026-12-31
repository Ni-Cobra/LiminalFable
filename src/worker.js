// Generation worker: owns the World for the current level and answers chunk requests. (There can be
// several of them side by side: each has a World of its own, and they agree because everything does). Some only
// paint: a layer of a level's surfaces at a time (paints.js)
import { World } from './worldgen.js';
import { buildChunk } from './chunkgen.js';
import { RockMesher } from './rockmesh.js';
import { paintLayer } from './textures.js';
import { paintFinish } from './finishes.js';
import { craft, pack, buffersOf } from './crafted.js';

let world = null, mesher = null, run = 0;   // (run: which loading of a level this is for: chunks.js)

self.onmessage = (e) => {
  const m = e.data;
  if (m.type === 'paint') {
    const p = paintLayer(m.level, m.layer);
    self.postMessage({ layer: m.layer, ...p }, p ? [p.color.buffer, p.relief.buffer] : []);
    return;
  }
  if (m.type === 'finish') { const data = paintFinish(m.layer); self.postMessage({ layer: m.layer, data }, [data.buffer]); return; }   // (the grain of what props are made of: crafted-view.js)
  if (m.type === 'init') {
    world = new World(m.level, m.seed); run = m.run;
    mesher = world.rock ? new RockMesher(world) : null;
    return;
  }
  if (m.run !== run) return;
  if (m.type === 'start') { self.postMessage({ type: 'start', run, start: world.findStart() }); return; }
  if (m.type === 'craft') {
    try { const p = pack(craft(m.key)); self.postMessage({ type: 'craft', run, from: m.from, ...p }, buffersOf(p)); } catch (e) { self.postMessage({ ...m, type: 'lost', what: m.type, run, error: e.stack || String(e) }); }
    return;
  }
  let c;
  // (one that cannot be made is a hole, and no reason for all the others to be made on the main thread: chunks.js)
  try { c = m.type === 'rock' ? mesher.build(m.I, m.J, m.K) : buildChunk(world.floor(m.L), m.bi, m.bj); } catch (e) { self.postMessage({ ...m, type: 'lost', what: m.type, run, error: e.stack || String(e) }); return; }
  const transfer = c.transfer;
  delete c.transfer;
  self.postMessage({ type: m.type, run, from: m.from, L: m.L, ...c }, transfer);
};
