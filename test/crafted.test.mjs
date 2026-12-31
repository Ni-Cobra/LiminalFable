// The crafted props (src/crafted.js): every shape of every one there is, made as the worker makes it.
//   node test/crafted.test.mjs [names]
import assert from 'node:assert/strict';
import { CRAFTED, craft, boundsOf, LODS } from '../src/crafted.js';
import { Kit } from '../src/kit.js';
import { makeRng } from '../src/rng.js';
import { FINISHES } from '../src/finishes.js';
import { modelled, faults, kbOf } from './lib/faults.mjs';
import { NSLOTS } from '../src/occlusion.js';

// the most triangles there may be of one of them, at each level of detail; and kB on the GPU
const MOST = [14000, 4500, 1800, 850], KB = 620;
const SIZES = { files: [[.5, .5, 1.36], [.5, .5, 1.98]], desk: [[2, 1, .8]], bench: [[1.5, .5, .45], [3, 1, .45]], lifering: [[1, .5, 1.42]], table: [[1, 1, .75], [1.5, 1.5, .75], [1.5, 1, .8]], counter: [[1, 1, 1.05], [.5, .5, 1.05], [1, 1, .9], [1.5, .5, 1]], retail: [[1, .5, 2], [.5, .5, 2], [1, .5, 2.9]], bookcase: [[1, .5, 2.2], [.5, .5, 2.2]], shelf: [[1, .5, 1.6], [.5, .5, 2], [1, .5, 2.9]], rack: [[2, .5, 1.3], [1, 1, 1.3], [1.5, .5, 1.35]], wardrobe: [[1, 1, 2]], chest: [[1, .5, .9]], display: [[2.5, 1.5, .9]], casestack: [[2, 1, .8], [1, 1, .8]], archive: [[1, .5, 1.16], [2, .5, .87]], sofa: [[2, 1, .45], [2.5, 1, .5]], dumbbells: [[2.5, .5, 1]], goal: [[3, 1.5, 2.2], [5, 1.5, 2.2], [7, 1.5, 2.2]], cart: [[1.5, 1, 1], [1, 1, 1], [1, .5, .84]] };
const only = process.argv.slice(2); let made = 0, ms = 0, mb = 0; const sum = [0, 0, 0, 0];
for (const [name, c] of Object.entries(CRAFTED)) {
  if (only.length && !only.includes(name)) continue;
  assert.ok(!c.sized || SIZES[name], `${name} is made to measure: say in this test what sizes it comes in`);
  for (const size of SIZES[name] || [[.5, .5, .5]]) for (let shape = 0; shape < (c.shapes || 1); shape++) {
    const key = `${name}|${shape}` + (c.sized ? `|${size.join('|')}` : ''), began = performance.now(), m = craft(key), b = boundsOf(key); ms += performance.now() - began; made++;
    const n = m.ranges.map((r) => (r[1] + r[3]) / 3);
    n.forEach((t, l) => { assert.ok(t <= MOST[l], `${key} has ${t} triangles at level of detail ${l}: at most ${MOST[l]}`); assert.ok(!l || t <= n[l - 1], `${key} has more triangles further off`); sum[l] += t; });
    const kb = kbOf(m); assert.ok(kb < KB, `${key} takes ${kb.toFixed(0)} kB`); mb += kb / 1024;
    for (let k = 0; k < 6; k++) assert.ok(k < 3 ? m.bounds[k] > b[k] - .006 : m.bounds[k] < b[k] + .006, `${key} is larger than its size says: ${m.bounds.map((v) => v.toFixed(2))} against ${b.map((v) => v.toFixed(2))}`);
    for (const a of [m.pos, m.nor, m.uv]) assert.ok(a.every(Number.isFinite), key);
    for (let i = 0; i < m.nor.length; i += 4) assert.ok(Math.hypot(m.nor[i], m.nor[i + 1], m.nor[i + 2]) > 120, `${key} has a corner that faces nowhere`);
    assert.ok(m.index.every((i) => i * 4 < m.pos.length), key);
    const f = faults(modelled(m)); assert.ok(f.flicker < 5.5, `${key} flickers: ${f.where.join(', ')}`); assert.equal(f.inside.length, 0, `${key} has parts that are inside out, from .. to: ${f.inside.join(' | ')}`); assert.ok(b[1] < 0 || f.under < .012, `${key} is ${(f.under * 1000).toFixed(0)} mm under the floor`);
    // Every level of detail is the same thing: it has asked `r` for as many numbers as the first (or a drawer that is open near by is shut further off)
    const asked = LODS.map((_, l) => { let q = 0; const r = makeRng(5), f = () => { q++; return r(); }; f.int = (a, b) => a + Math.floor(f() * (b - a + 1)); f.range = (a, b) => a + f() * (b - a); f.pick = (a) => a[Math.floor(f() * a.length)]; f.chance = (p) => f() < p; const k = new Kit(l, f); k.memo = {}; c.make(k, { shape, w: size[0], d: size[1], h: size[2], r: f }); return q; });
    assert.ok(asked.every((q) => q === asked[0]), `${key}: r is asked ${asked} times at its levels of detail: draw all of it before k.near`);
  }
  for (let i = 0; i < 20; i++) for (const t of c.dress?.(makeRng(i), i % (c.shapes || 1)) || []) assert.ok(t >= 0 && t <= 0xffffff, name);
}
for (const [name, f] of Object.entries(FINISHES)) assert.ok(f.layer >= 0 && f.worn.length === 5, name);
// There is a number for every model that is on the GPU, and only so many of them (occlusion.js SLOTS). If all there are, in every size, are fewer than that, no two levels can ever run out
assert.ok(made < NSLOTS * .85, `${made} models, and room for ${NSLOTS - 1} at a time: one more to SLOTS[2] in occlusion.js if a phone can have it (4 MB when they are in use), or fewer sizes and shapes`);
console.log(`OK: ${made} crafted props; ${sum.map((s) => Math.round(s / made)).join(', ')} triangles on average, ${(ms / made).toFixed(0)} ms each; all of them: ${mb.toFixed(0)} MB, and ${made} of ${NSLOTS - 1} places`);
