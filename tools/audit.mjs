// Looks at props, and measures them (docs/tools.md, docs/models.md).
//   node tools/audit.mjs 0                       every prop of level 0: figures, how often each is set out, and a sheet with one picture of each off the tape
//   node tools/audit.mjs chair desk:1 lounger    these, one sheet each: from three sides, off the tape at 1.5 m and at 6 m beside somebody 1.75 m tall, and by the lamp. name:shape, or name for all of its shapes
//   node tools/audit.mjs all                     every prop there is, level by level
// --out=DIR (./audit by default: do not commit it)   --size=WxDxH: at that size, for what is made to measure   --figures: no pictures   --level=N: whose floor and walls (else the level where it is most common)   --seed=N   --md: the figures as a table
// The pictures need Playwright's Chromium (installed for all: npm i -g playwright). The figures need nothing.
import { spawn, execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { World, B } from '../src/worldgen.js';
import { buildChunk } from '../src/chunkgen.js';
import { model, asked } from '../src/models.js';
import { CRAFTED, craft, isCrafted, WHOLE, PROP_FLOATS } from '../src/crafted.js';
import { modelled, faults, over, kbOf } from '../test/lib/faults.mjs';
import { NSLOTS } from '../src/occlusion.js';
import { rotation } from '../src/props.js';
import { makeRng } from '../src/rng.js';

const args = process.argv.slice(2), opt = (n, d) => { const a = args.find((v) => v === '--' + n || v.startsWith(`--${n}=`)); return a ? a.split('=')[1] ?? true : d; };
const sized = opt('size', '');
const what = args.filter((a) => !a.startsWith('--')), seed = +opt('seed', 1234), out = opt('out', 'audit'), LEVELS = [0, 1, 2, 3, 5];
if (!what.length) { console.log('what? a level (0, 1, 2, 3, 5), names of props, or all'); process.exit(1); }

// ---------------------------------------------------------------- how often each is set out, and how large: every block of a square round the start
const kinds = {};   // (the models of a level: all that is in its library at a time)
function survey(level, R = 4) {
  const w = new World(level, seed), [sx, sz] = w.startBlock, n = {}, keys = kinds[level] = new Set(), floor = w.floor ? w.floor(0) : w; let blocks = 0;
  const note = (name, dims, k = 1) => { const e = (n[name] ||= { count: 0, sizes: {} }); e.count += k; const key = dims.map((v) => Math.round(v * 100) / 100).join('|'); e.sizes[key] = (e.sizes[key] || 0) + k; };
  asked.by = (name, w, d, h) => { if (!isCrafted(name)) note(name, [w, d, h]); };
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { let c; try { c = buildChunk(floor, sx + i, sz + j); } catch { continue; } blocks++; for (let q = 0; q < c.props.length; q += PROP_FLOATS) { keys.add(c.crafts[c.props[q + 8]]); const [name, , ...s] = c.crafts[c.props[q + 8]].split('|'); note(name, s.length ? s.map(Number) : [.5, .5, .5]); } }
  asked.by = null;
  for (const e of Object.values(n)) { e.size = Object.entries(e.sizes).sort((a, b) => b[1] - a[1])[0][0].split('|').map(Number); e.often = e.count / blocks; }
  return n;
}

// ---------------------------------------------------------------- figures: triangles of one of them, as [corners, which part each belongs to]
const DIE = (() => { const P = []; for (let k = 0; k < 8; k++) P.push([k & 1 ? .5 : -.5, k & 2 ? .5 : -.5, k & 4 ? .5 : -.5]); return [P, [[0, 2, 1], [1, 2, 3], [4, 5, 6], [5, 7, 6], [0, 1, 4], [1, 5, 4], [2, 6, 3], [3, 6, 7], [0, 4, 2], [2, 4, 6], [1, 3, 5], [3, 7, 5]]]; })();
const ROD = (() => { const P = [], T = [], n = 12; for (let k = 0; k < n; k++) for (const y of [-.5, .5]) P.push([.5 * Math.sin(k / n * 6.2832), y, .5 * Math.cos(k / n * 6.2832)]); for (let k = 0; k < n; k++) { const a = 2 * k, b = 2 * ((k + 1) % n); T.push([a, b, a + 1], [b, b + 1, a + 1]); if (k > 1) T.push([0, 2 * k, 2 * k - 2], [1, 2 * k - 1, 2 * k + 1]); } return [P, T]; })();
const turn = ([x, y, z, w], p) => { const u = 2 * (y * p[2] - z * p[1]), v = 2 * (z * p[0] - x * p[2]), t = 2 * (x * p[1] - y * p[0]); return [p[0] + w * u + y * t - z * v, p[1] + w * v + z * u - x * t, p[2] + w * t + x * v - y * u]; };
function boxed(name, size, n = 5) {
  const parts = [], pos = [], tri = [], of = [], mats = new Set(); let boxes = 0, small = 1e9;
  model(name, ...size, makeRng(n), (x, y, z, w, h, d, c, mat = 0, yaw = 0, pitch = 0, round = false, local) => { if (round !== WHOLE) parts.push([x, y, z, w, h, d, mat, local || rotation(yaw, pitch), round]); });
  for (const [k, [x, y, z, w, h, d, mat, q, round]] of parts.entries()) { const [P, T] = round && round !== 2 ? ROD : DIE, o = pos.length; if (!round) boxes++; mats.add(mat); small = Math.min(small, Math.max(...[w, h, d].sort((a, b) => a - b).slice(1, 2))); for (const p of P) { const v = turn(q, [p[0] * w, p[1] * h, p[2] * d]); pos.push([v[0] + x, v[1] + y, v[2] + z]); } for (const t of T) { tri.push(t.map((i) => i + o)); of.push(k); } }
  const near = parts.reduce((s, p) => s + (p[8] === 2 ? 532 : p[8] ? 108 : 44), 0), far = parts.reduce((s, p) => s + (p[8] === 2 ? 532 : p[8] ? 24 : 6), 0);
  return { pos, tri, of, parts: parts.length, boxes, lods: [near, parts.reduce((s, p) => s + (p[8] ? 44 : 6), 0), far], finishes: [...mats].join(' '), small };
}
// ---------------------------------------------------------------- what is asked for
const seen = {}; const wantsLevels = what.includes('all') ? LEVELS : what.filter((a) => /^\d$/.test(a)).map(Number), names = what.filter((a) => !/^\d$/.test(a) && a !== 'all');
for (const l of names.length ? LEVELS : wantsLevels) seen[l] = survey(l, names.length ? 3 : 4);
const jobs = [], sizeOf = (name) => { let best = null; for (const l of LEVELS) { const e = seen[l]?.[name]; if (e && (!best || e.often > best.often)) best = { ...e, level: l }; } return best || { size: [.5, .5, .5], often: 0, level: 0 }; };
const seedFor = (name, shape) => { const n = CRAFTED[name].shapes || 1; let s = 1; while (n > 1 && makeRng(s).int(0, n - 1) !== shape) s++; return s; };
const keyOf = (name, shape, [w, d, h]) => (CRAFTED[name].sized ? `${name}|${shape}|${w}|${d}|${h}` : `${name}|${shape}`);
for (const l of wantsLevels) for (const [name, e] of Object.entries(seen[l]).sort((a, b) => b[1].often - a[1].often)) jobs.push({ sheet: false, level: l, name, shape: 0, size: e.size, often: e.often });
for (const a of names) { const [name, s] = a.split(':'), e = { ...sizeOf(name) }; if (sized) e.size = sized.split('x').map(Number); for (const shape of s !== undefined ? [+s] : isCrafted(name) ? [...Array(CRAFTED[name].shapes || 1).keys()] : [0]) jobs.push({ sheet: true, asked: s !== undefined, level: +opt('level', e.level), name, shape, size: e.size, often: e.often }); }

const after = [], row = (v, w) => v.map((q, i) => String(q).padEnd(w[i])).join(' '), md = opt('md');
const head = ['prop', 'level', 'a block', 'size (m)', 'triangles near / middle / far', 'parts', 'boxes', 'flicker cm2', 'open m', 'floating', 'inside out', 'under mm', 'kB', 'finishes'], width = [18, 5, 7, 16, 30, 6, 6, 11, 7, 8, 10, 8, 5, 10];
console.log(md ? `| ${head.join(' | ')} |\n|${' --- |'.repeat(head.length)}` : row(head, width));
for (const j of jobs) {
  const c = isCrafted(j.name); let m;
  try { m = c ? modelled(keyOf(j.name, j.shape, j.size)) : boxed(j.name, j.size); } catch (e) { console.log(j.name, 'cannot be made:', e.message); j.box = [-.3, 0, -.3, .3, .6, .3]; continue; }
  if (!m.tri.length) { j.box = null; continue; }
  const f = faults(m); j.box = f.box; if (c) j.seed = seedFor(j.name, j.shape);
  const v = [j.name + (c && j.sheet ? ':' + j.shape : ''), j.level, j.often.toFixed(2), [f.box[3] - f.box[0], f.box[4] - f.box[1], f.box[5] - f.box[2]].map((q) => q.toFixed(2)).join('x'), m.lods.join(' / '), m.parts, c ? '-' : Math.round(100 * m.boxes / m.parts) + '%', f.flicker.toFixed(1), c ? f.open.toFixed(1) : '-', f.floating, c ? f.inside.length : '-', (f.under * 1000).toFixed(0), m.kb ?? '-', m.finishes];
  const much = c ? over(m, Math.max(...[0, 1, 2].map((k) => f.box[k + 3] - f.box[k])), j.often) : []; if (much.length && !md) after.push(`${v[0]}: ${much.join(', ')}`);
  console.log(md ? `| ${v.join(' | ')} |` : row(v, width)); if (j.sheet && f.flicker > 5) console.log(`  it flickers: ${f.where.join(', ')}`); if (c && f.inside.length) console.log(`  inside out, from .. to: ${f.inside.join(' | ')}`);
}
if (after.length) console.log(`\nover what it may cost (docs/models.md):\n  ${after.join('\n  ')}`);
for (const l of wantsLevels) { let kb = 0; for (const k of kinds[l]) kb += kbOf(craft(k)); if (kinds[l].size) console.log(`level ${l}: ${kinds[l].size} models round the start, of ${NSLOTS - 1} there can be: ${(kb / 1024).toFixed(1)} MB, and ${(kinds[l].size / 16).toFixed(1)} MB of light`); }
if (opt('figures')) process.exit(0);

// ---------------------------------------------------------------- the pictures
const { chromium } = await import(execSync('npm root -g').toString().trim() + '/playwright/index.mjs').catch(() => { console.log('no Playwright, no pictures'); process.exit(0); });
const root = fileURLToPath(new URL('..', import.meta.url)), port = 5480 + Math.floor(Math.random() * 100), server = spawn('node', ['serve.mjs'], { cwd: root, env: { ...process.env, PORT: String(port) }, stdio: 'ignore' }); let browser;
try {
  mkdirSync(out, { recursive: true }); await new Promise((r) => setTimeout(r, 600));
  browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage(); page.on('pageerror', (e) => console.log('in the page:', e.message)); page.on('console', (m) => { if (m.type() === 'error') console.log('in the page:', m.text().slice(0, 600)); });
  await page.goto(`http://localhost:${port}/tools/audit.html`); await page.waitForFunction(() => window.ready, null, { timeout: 60000 });
  const save = (file, url) => { writeFileSync(`${out}/${file}`, Buffer.from(url.split(',')[1], 'base64')); console.log(`${out}/${file}`); };
  for (const level of [...new Set(jobs.map((j) => j.level))]) {
    await page.evaluate((n) => audit.level(n), level); const all = [];
    for (const j of jobs.filter((j) => j.level === level && j.box)) {
      const o = { name: j.name, w: j.size[0], d: j.size[1], h: j.size[2], seed: j.seed ?? 5, shape: j.shape, box: j.box, key: j.asked && CRAFTED[j.name]?.split ? keyOf(j.name, j.shape, j.size) : null, label: `${j.name}${isCrafted(j.name) ? ':' + j.shape : ''}  ${j.size.join(' x ')} m  level ${level}` };
      if (j.sheet) save(`${j.name}-${j.shape}.png`, await page.evaluate((o) => audit.sheet(o), o)); else all.push([j.name, j.often, await page.evaluate((o) => audit.glance(o), o)]);
    }
    // everything on one sheet (or a few), the most common first
    for (let i = 0, n = 0; i < all.length; i += 30, n++) save(`level-${level}${all.length > 30 ? '-' + (n + 1) : ''}.jpg`, await page.evaluate(async (list) => {
      const W = 320, H = 240, C = 6, c = document.createElement('canvas'); c.width = W * C; c.height = H * Math.ceil(list.length / C); const g = c.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, c.width, c.height);
      for (const [k, [name, often, url]] of list.entries()) { const im = new Image(); im.src = url; await im.decode(); const x = (k % C) * W, y = Math.floor(k / C) * H; g.drawImage(im, x, y, W, H); g.fillStyle = '#000a'; g.fillRect(x, y, W, 16); g.fillStyle = '#fff'; g.font = '12px monospace'; g.fillText(`${name}  ${often.toFixed(2)}`, x + 4, y + 12); }
      return c.toDataURL('image/jpeg', .9);
    }, all.slice(i, i + 30)));
  }
} finally { await browser?.close(); server.kill(); }
