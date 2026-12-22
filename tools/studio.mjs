// Optional model inspection, independent of the game. Pipe to Sculta with --scene.
// node tools/studio.mjs desk 2 1 .8 | npx --yes --package=sculta-3d@0.4.7 sculta eval --strict --scene --render desk.png
import { model } from '../src/models.js';
import { makeRng } from '../src/rng.js';

const [name = 'desk', width = 2, depth = 1, height = .8] = process.argv.slice(2);
const num = v => +v.toFixed(6);
const deg = a => num(a * 180 / Math.PI);
let count = 0;
model(name, +width, +depth, +height, makeRng(1234), (x, y, z, w, h, d, color, mat = 0, yaw = 0, pitch = 0, round) => {
  const size = [w, d, h].map(num);
  const rgb = [16, 8, 0].map(b => num((color >> b & 255) / 255)); // Sculta takes sRGB
  const shape = round === 2 ? `sphere(${num(w / 2)})` : round ? `cyl(${num(w / 2)},${num(h)},segs=12)` :
    `box(${size}) | bevel(all,${num(Math.min(mat === 3 ? .042 : .009, Math.min(...size) * .19))})`;
  console.log(`part${count++} = ${shape} | rot(${deg(pitch)},0,${deg(yaw)}) | move(${[x, -z, y].map(num)}) | mat("m${color}",color=(${rgb}),metallic=${mat === 2 ? .6 : 0})`);
});
if (!count) throw new Error('Unknown model');
