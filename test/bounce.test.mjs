// A real body on the floors of the sports centre that are more than a floor (src/bounce.js, genlib.js SLIP): how high a trampoline
// throws it, that it can be stopped, and that whoever has learnt it gets into the rooms cut into the walls of the halls, as the
// generator counts on (arch-sports.js BOUNCE); and that on ice it glides, and stops.
//   node --import ./test/lib/three-loader.mjs test/bounce.test.mjs [seeds]
import { Player } from '../src/player.js';
import { World } from '../src/worldgen.js';
import { BOUNCE } from '../src/arch-sports.js';
import { BED, ICE } from '../src/genlib.js';
import { Touch } from '../src/touch.js';
import { Cells } from './lib/cells.mjs';

const DT = 1 / 60, SEEDS = (process.argv[2] || '1234,7').split(',').map(Number);
let bad = 0;
const check = (ok, what) => { if (!ok) { bad++; console.log('FAILED:', what); } };

// a floor without end of one finish: beds of 5 x 9 cells with a cell of padding between them, or ice
class Flat {
  constructor(fm) {
    const n = 300 * 300;
    this.ci = 0; this.rock = { value: () => 1, box: () => [-99, 99], floorAt: () => 0, faces: () => [] };
    this.c = { F: new Float32Array(n), C: new Float32Array(n).fill(12), wat: new Float32Array(n).fill(-1e4), fm: new Uint8Array(n).fill(fm), hold: null, decks: null, zone: { base: 0 } };
    if (fm === BED) for (let i = 0; i < n; i++) if (i % 300 % 6 === 0 || Math.floor(i / 300) % 10 === 0) this.c.fm[i] = 0;
  }
  cell(x, z) { this.ci = x + z * 300; return x < 0 || z < 0 || x >= 300 || z >= 300 ? null : this.c; }
}
const sound = (p) => Number.isFinite(p.x + p.y + p.z + p.eyeY() + p.vx + p.vy + p.vz);
// Space as somebody would press it who knows how: just as they land, and through it
const timed = (p, t) => (p.grounded && !p.bed.on ? t % 1 < .5 : p.bed.on || (p.vy < 0 && p.y - p.ground < -p.vy * .06));

function flight(drive, T) {
  const p = new Player(new Flat(BED), 1.7), keys = {};
  p.spawn({ x: 76.6, z: 77.6, y: 0, yaw: 0, falling: false });
  let top = 0, low = 0;
  for (let t = 0; t < T; t += DT) { p.ground = 0; drive(keys, t, p); p.update(DT, keys); check(sound(p), 'a body on a trampoline is somewhere'); if (t > T - 3) top = Math.max(top, p.y); low = Math.max(low, p.bed.give); }
  return { p, top, low };
}
const held = flight((k, t) => { k.Space = t > .3; }, 20), good = flight((k, t, p) => { k.Space = timed(p, t); }, 20);
const over = flight((k, t, p) => { k.Space = t < 12 && timed(p, t); }, 24);
// a touch screen has no Space: the arrows alone (touch.js `input`), wiggled so as to stay on one bed, and straight on
const { input } = Touch.prototype, pad = (t, on) => ({ pad: { up: on || t % 2 < 1, down: !on && t % 2 >= 1, left: false, right: false }, touches: new Map() });
const finger = (on) => (k, t, p) => { for (const n in k) delete k[n]; Object.assign(k, input.call(pad(t, on), p, {}, false)); };
const thumb = flight(finger(false), 20), across = flight(finger(true), 12);
check(thumb.top > 1.8 && thumb.top < 4.6, `with the arrows alone it throws them ${thumb.top.toFixed(2)} m up`);
check(77.6 - across.p.z > 20, `with the arrows alone they get ${(77.6 - across.p.z).toFixed(0)} m across in 12 s`);
check(held.top > BOUNCE[1] + .1 && held.top < 3.2, `Space held, it throws them ${held.top.toFixed(2)} m up`);
check(good.top > BOUNCE[0] + .4 && good.top < 5.2, `Space in time, it throws them ${good.top.toFixed(2)} m up`);
check(good.low < .95, `it gives ${good.low.toFixed(2)} m`);
check(over.p.grounded && over.p.y === 0 && over.p.bed.give < .15, 'left alone, it does not stop');
const floats = (k, t) => { k.KeyW = t < 3; }, ice = new Player(new Flat(ICE), 1.7), keys = {};
ice.spawn({ x: 75, z: 100, y: 0, yaw: 0, falling: false });
let from = 0, pace = 0;
for (let t = 0; t < 16; t += DT) { floats(keys, t); ice.update(DT, keys); if (t < 3) { from = ice.z; pace = Math.max(pace, ice.speed); } }
check(pace > 2 && pace < 3 && from - ice.z > 2.5 && ice.speed < .1, `on ice they reach ${pace.toFixed(1)} m/s and glide ${(from - ice.z).toFixed(1)} m`);
console.log(`trampoline: ${held.top.toFixed(2)} m with Space held, ${good.top.toFixed(2)} m in time, ${thumb.top.toFixed(2)} m by the arrows of a touch screen (${((77.6 - across.p.z) / 12).toFixed(1)} m/s across), ${good.low.toFixed(2)} m down; ice: glides ${(from - ice.z).toFixed(1)} m`);

// The rooms in the walls: from the bed in front of each, up and in
let tried = 0, in_ = 0, thumbs = 0, byThumb = 0;
for (const seed of SEEDS) {
  const w = new World(3, seed), cells = new Cells(w), seen = new Set();
  let halls = 0;
  for (let j = -9; j <= 9 && halls < 3; j++) for (let i = -9; i <= 9 && halls < 3; i++) {
    const zd = w.zoneAt(i, j);
    if (zd.arch !== 'trampolines' || seen.has(zd.key)) continue;
    seen.add(zd.key);
    const d = w.getData(zd), rooms = [], floor = Math.fround(zd.base);
    // (a stretch of floor a bounce up along a wall, with a bed at the bottom of it)
    const at = (x, z) => (x < 1 || z < 1 || x >= d.W || z >= d.D ? null : d.F[x + z * d.W]);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let z = 1; z < d.D; z++) for (let x = 1; x < d.W; x++) {
      const y = at(x, z), rise = y - zd.base;
      if (y === null || rise < 1.2 || rise > BOUNCE[0] + .01 || d.C[x + z * d.W] - y > 3) continue;
      if ([0, 1].some((t) => at(x + t * Math.abs(dz) - dx, z + t * Math.abs(dx) - dz) !== y || at(x + t * Math.abs(dz), z + t * Math.abs(dx)) !== y)) continue;
      if (at(x + dx, z + dz) !== floor || rooms.some((q) => Math.hypot(q.x - x, q.z - z) < 10)) continue;
      // the nearest bed, straight in front of some part of it that is wide enough
      const ax = Math.abs(dz), az = Math.abs(dx), bed = (a, b) => at(a, b) === floor && d.fm[a + b * d.W] === BED;
      let found = null;
      for (let n = 2; n < 8 && !found; n++) for (const s of [1, 2, 0]) { const a = x + n * dx + s * ax, b = z + n * dz + s * az; if ([-1, 0, 1].every((t) => bed(a + t * ax, b + t * az) && bed(a + t * ax + dx, b + t * az + dz)) && at(x + (s + 1) * ax, z + (s + 1) * az) === y) { found = { n: n + 1, s }; break; } }
      if (found) rooms.push({ x, z, dx, dz, y, ...found });
    }
    if (!rooms.length) continue;
    halls++;
    for (const q of rooms.slice(0, 4)) {
      const p = new Player(cells, 1.7), k = {}, X = (d.gx0 + q.x + .5 + q.n * q.dx + q.s * Math.abs(q.dz)) / 2, Z = (d.gz0 + q.z + .5 + q.n * q.dz + q.s * Math.abs(q.dx)) / 2;
      cells.follow(zd.base);
      p.spawn({ x: X, z: Z, y: zd.base, yaw: Math.atan2(q.dx, q.dz), falling: false });
      tried++;
      let ok = false, go = false, top = 0;
      for (let t = 0; t < 30 && !ok; t += DT) {
        p.ground = zd.base; k.Space = timed(p, t);
        // (high enough the last time: forward, from the next)
        if (p.bed.on) { if (top > q.y + .45) go = true; top = -1e9; } else top = Math.max(top, p.y);
        k.KeyW = go;
        p.update(DT, k);
        ok = p.grounded && Math.abs(p.y - q.y) < .02;
        if (go && p.grounded && p.y < q.y - 1) go = false;
      }
      if (q.y - zd.base < BOUNCE[1] + .1) {   // and on a touch screen: nothing but the arrow up, for as long as it takes
        thumbs++; p.spawn({ x: X, z: Z, y: zd.base, yaw: Math.atan2(q.dx, q.dz), falling: false });
        for (let t = 0; t < 30; t += DT) { finger(true)(k, t, p); p.update(DT, k); if (p.grounded && Math.abs(p.y - q.y) < .02) { byThumb++; break; } }
      }
      if (ok) in_++; else console.log(`seed ${seed} hall ${zd.key}: did not get into the room ${(q.y - zd.base).toFixed(1)} m up at ${q.x}, ${q.z}`);
    }
  }
}
if (thumbs) check(byThumb >= .6 * thumbs, `on a touch screen only ${byThumb} of ${thumbs} of the lower ones can be`);
console.log(`on a touch screen, by pushing at the wall: ${byThumb} of ${thumbs} of those up to ${BOUNCE[1]} m`);
check(tried > 3 && in_ >= .8 * tried, `only ${in_} of ${tried} rooms in the walls can be got into`);
console.log(`${in_} of ${tried} rooms in the walls got into`);
console.log(bad ? `FAILED: ${bad}` : 'OK');
process.exit(bad ? 1 : 0);
