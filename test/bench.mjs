// How long the world takes to come, and what it costs: the game's own Chunks and its workers (as threads of
// Node), without a screen. Not a test: nothing passes or fails, and the numbers are this machine's.
//   node --import ./test/lib/three-loader.mjs test/bench.mjs [levels] [seeds]
// For each level: until it can be entered, until all of it is there, what each thing that arrives costs the
// main thread (all but the upload to the GPU), and how big it is. Then somebody runs RUN metres along x (through walls
// and all): how near the edge of what is there comes, and the longest the main thread is kept in one frame.
import { Worker as Thread } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import * as THREE from 'three';

// (one message to a turn of the loop, as in a browser: or a thread that always has another waiting never hears the rest)
const SHELL = `const { parentPort, workerData } = require('node:worker_threads'), waiting = [];
let ready = false;
const next = () => { if (ready && waiting.length) { self.onmessage({ data: waiting.shift() }); if (waiting.length) setImmediate(next); } };
globalThis.self = { postMessage: (m, t) => parentPort.postMessage(m, t) };
parentPort.on('message', (data) => { waiting.push(data); if (waiting.length === 1) setImmediate(next); });
import(workerData).then(() => { ready = true; next(); });`;
globalThis.Worker = class {
  constructor(url) {
    this.thread = new Thread(SHELL, { eval: true, workerData: url.href });
    this.thread.on('message', (data) => this.onmessage({ data }));
    this.thread.on('error', (e) => { throw e; });
  }
  postMessage(m) { this.thread.postMessage(m); }
  terminate() { this.thread.terminate(); }
};
if (!globalThis.navigator?.hardwareConcurrency) Object.defineProperty(globalThis, 'navigator', { value: { hardwareConcurrency: availableParallelism() } });

const { Chunks } = await import('../src/chunks.js');
const { makeWorldMaterial, makeWaterMaterial } = await import('../src/materials.js');
const RUN = 72, SPEED = 5;   // (m, m/s)
const levels = (process.argv[2] || '0,1,2,3').split(',').map(Number), seeds = (process.argv[3] || '1234').split(',').map(Number);
const bytes = (m) => Object.values(m).reduce((n, a) => n + (ArrayBuffer.isView(a) ? a.byteLength : 0), 0);

const world = makeWorldMaterial();
for (const level of levels) for (const seed of seeds) {
  const chunks = new Chunks(new THREE.Scene(), world, makeWaterMaterial(world.uniforms));
  const took = [], onMsg = chunks.onMsg;
  let size = 0;
  chunks.onMsg = function (m) { const t = performance.now(); onMsg.call(this, m); took.push(performance.now() - t); size += bytes(m); };
  const c0 = process.cpuUsage(), t0 = performance.now(), start = chunks.setLevel(level, seed), t1 = performance.now();
  let enter = 0, frames = 0, busy = 0;
  // (as main.js does it: once a frame)
  await new Promise((done) => {
    const iv = setInterval(() => {
      const t = performance.now();
      chunks.update(start.x, start.z, 110, start.y);
      frames++; busy = Math.max(busy, performance.now() - t);
      if (!enter && chunks.readyAround(start.x, start.z, 1)) enter = performance.now() - t0;
      if (enter && !chunks.inflight && !chunks.want?.length) { clearInterval(iv); done(); }
    }, 16);
  });
  const cpu = process.cpuUsage(c0);
  took.sort((a, b) => a - b);
  const ms = (v) => v.toFixed(1) + ' ms';
  console.log(`level ${level} seed ${seed}: start known ${(t1 - t0).toFixed(0)} ms, enter ${(enter / 1000).toFixed(2)} s, all there ${((performance.now() - t0) / 1000).toFixed(2)} s, ${((cpu.user + cpu.system) / 1e6).toFixed(1)} s of processor; ${took.length} arrived, on arrival ${ms(took.reduce((a, b) => a + b) / took.length)} (95%: ${ms(took[Math.floor(took.length * .95)])}, worst ${ms(took.at(-1))}), update at worst ${ms(busy)}, ${(size / took.length / 1e6).toFixed(2)} MB each`);
  let edge = Infinity, late = 0;
  busy = 0;
  const t2 = performance.now();
  await new Promise((done) => {
    const iv = setInterval(() => {
      const t = performance.now(), x = Math.min(RUN, (t - t2) / 1000 * SPEED);
      chunks.update(start.x + x, start.z, 110, start.y);
      const ms = performance.now() - t;
      busy = Math.max(busy, ms); if (ms > 4) late++;
      edge = Math.min(edge, chunks.horizon);
      if (x === RUN) { clearInterval(iv); done(); }
    }, 16);
  });
  console.log(`  a run of ${RUN} m: the edge at its nearest ${edge.toFixed(0)} m off, update at worst ${ms(busy)}, ${late} times over 4 ms`);
  chunks.worker?.terminate();
  for (const w of chunks.pool) w.terminate();
}
