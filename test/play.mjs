// Plays the game: src/main.js itself, from the first tape to "thank you for playing", in a browser that is not one (lib/browser.mjs), with somebody at the
// keys or at a phone who knows the way (lib/pilot.mjs). Says how far they got, and everything that went wrong. Not part of `npm test`.
//
//   node test/play.mjs [levels] [seeds] [options]        levels: all (default: from the first to the end), or some of them, 0,3,6: each by itself
//     --touch            with a phone: arrows, drags and taps
//     --mischief         does what players do: pauses (and nothing recorded may move until it plays again: lib/still.mjs), hides the page, turns the phone, stands still, jumps about, is hunted, goes the wrong way
//     --monster          the creature is there (with --mischief it is)
//     --fps=30 --latency=60     pictures a second; ms a worker takes over each thing
//     --sound=blocked    or none, free, touch (from the first tap on: the default)
//     --noworkers        there are none to be had; --kill: they die on the way
//     --loops=3          that many times over, without reloading (what grows?)
//     --near             put down fifteen metres before every way out: does it end?
//     --lost             leaves the way again and again, any way, jumping and climbing: is there one back from everywhere?
//     --ff               does not look for the way out: skips on, from anywhere, at any moment (the fast-forward mark, or the arrows while paused)
//     --wander=15        runs that many minutes one way instead, on every level asked for
//     --jobs=3           how many at once
//     NODES=1 with --wander: what the sound is made of at the end of it
//     --v                more to read
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2), opt = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? true]; }));
const plain = args.filter((a) => !a.startsWith('--')), seeds = (plain[1] || '1234').split(',').map(Number), levels = !plain[0] || plain[0] === 'all' ? [null] : plain[0].split(',').map(Number);

if (!opt.one) {
  const jobs = [];
  for (const seed of seeds) for (const level of levels) jobs.push([seed, level]);
  let bad = 0;
  const self = fileURLToPath(import.meta.url), loader = new URL('./lib/three-loader.mjs', import.meta.url).href, next = async () => {
    for (let j; (j = jobs.shift());) {
      const out = await new Promise((yes) => {
        const c = spawn(process.execPath, ['--max-old-space-size=3000', '--import', loader, self, String(j[1] ?? 'all'), String(j[0]), '--one', ...args.filter((a) => a.startsWith('--'))]);
        let s = ''; c.stdout.on('data', (d) => { s += d; if (opt.v) process.stdout.write(d); }); c.stderr.on('data', (d) => { s += d; });
        const t = setTimeout(() => { s += 'FAILED: killed, after a quarter of an hour\n'; c.kill('SIGKILL'); }, 900000);
        c.on('exit', (code) => { clearTimeout(t); if (code) bad++; yes(s); });
      });
      if (!opt.v) process.stdout.write(out);
    }
  };
  await Promise.all(Array.from({ length: Math.min(jobs.length, +(opt.jobs || 3)) }, next));
  console.log(bad ? `FAILED: ${bad} of the runs` : 'OK');
  process.exit(bad ? 1 : 0);
}

const { Browser, wallNow } = await import('./lib/browser.mjs');
const { Pilot } = await import('./lib/pilot.mjs');
const { everything, moved } = await import('./lib/still.mjs');
const { nextLevel } = await import('../src/worldgen.js');
const seed = seeds[0], one = levels[0], touch = !!opt.touch, mischief = !!opt.mischief, fps = +(opt.fps || 30), MS = 1000 / fps;
const b = new Browser({
  search: `?seed=${seed}${one === null ? '' : `&level=${one}`}${mischief || opt.monster ? '' : '&monster=0'}`, touch, width: touch ? 412 : 1280, height: touch ? 915 : 720, latency: +(opt.latency || 60),
  sound: opt.sound || 'touch', workers: !opt.noworkers, seed,
});
const say = (s) => process.stdout.write(s + '\n'), t0 = wallNow(), tag = `seed ${seed}${touch ? ' touch' : ''}`;
await import('../src/main.js');
const g = window.__game, { state, player: p } = g, pilot = new Pilot(b, g);
let failed = null, pauses = 0, caught = 0;
const wrongs = () => b.errors.size;

// ---- what must hold, after every picture
let lastMode = '', since = 0, shut = 0, black = 0, frozen = 0, inside = 0;
function check() {
  for (const [k, v] of Object.entries({ x: p.x, y: p.y, z: p.z, vx: p.vx, vy: p.vy, vz: p.vz, yaw: p.yaw, pitch: p.pitch, eye: p.eyeY(), fade: state.fade, cam: g.camera.matrixWorld.elements.reduce((a, c) => a + c, 0), mon: g.monster.x + g.monster.by + g.monster.z })) if (!Number.isFinite(v)) { failed ||= `${k} is ${v}`; }
  const dt = MS / 1000, playing = state.mode === 'play' && !state.loading;
  shut = state.loading ? shut + dt : 0; if (shut > 40) failed ||= 'a level that never comes';
  black = playing && state.fade > .6 && !state.switching ? black + dt : 0; if (black > 8) failed ||= 'the picture stays black';
  frozen = playing && p.frozen ? frozen + dt : 0; if (frozen > 6) failed ||= `nothing where they are, ${pilot.where()}`;
  if (state.mode === lastMode) since += dt; else { lastMode = state.mode; since = 0; }
  if (state.mode === 'caught' && since > 3) failed ||= 'caught for ever';
  if (playing && g.logic) {
    const e = g.nearestExit(), z = g.logic.zoneAt(Math.floor(p.x / 24), Math.floor(p.z / 24));
    if (!g.chunks.rock && z.arch !== g.logic.cfg.exitArch && p.y < z.base - 45) failed ||= `dropped out of the world at ${pilot.where()}`;
    const c = g.chunks.cell(Math.floor(p.x / .5), Math.floor(p.z / .5), p.y + .9), solid = c && c.F[g.chunks.ci] > 5000 && !c.decks && !g.boarding.on;
    inside = solid ? inside + dt : 0; if (inside > 1) { inside = -30; b.wrong(`a body in a wall at ${pilot.where()}`); }
  }
}
const frame = async (n = 1) => { for (let k = 0; k < n; k++) { await b.frame(MS); check(); } };
const until = async (what, f, seconds = 60) => { for (let k = 0; k < seconds * fps; k++) { if (f()) return true; await frame(); } failed ||= `waited ${seconds} s for ${what} (${state.mode}, ${state.loading ? 'loading' : 'loaded'}, level ${state.level})`; return false; };
const press = () => (touch ? b.tap(b.width / 2, b.height / 2) : b.click());
let was = null;   // (everything there is, at the moment of a pause)
async function stop() { if (touch) { const c = b.byId.c.getBoundingClientRect(); b.tap(c.left + 20, c.top + 10); } else b.key('Escape', true), b.key('Escape', false); was = state.mode === 'menu' ? { world: everything(g) } : null; await frame(3); if (was && g.audio.ctx) { was.t = g.audio.ctx.currentTime; was.moves = b.moves; } }
// (just before it plays again: is it all as it was?)
function same() {
  if (!was || state.mode !== 'menu') return;
  const L = moved(was.world, everything(g)), { ctx } = g.audio, k = was; was = null;
  if (L.length) b.wrong(`paused, and the footage went on: ${L.join('; ')}`);
  if (!ctx) return;
  if (ctx.state === 'running') b.wrong('paused, and the recording is still to be heard');
  if (ctx.currentTime !== k.t || b.moves !== k.moves) b.wrong(`paused, and the sound went on by ${ctx.currentTime - k.t} s and ${b.moves - k.moves} changes`);
}
async function go() { same(); for (let k = 0; k < 6 && state.mode === 'menu'; k++) { press(); await frame(Math.ceil(fps * .5)); } if (state.mode === 'menu') failed ||= 'it stays paused'; }

// ---- what players do
const chance = (perMinute) => Math.random() < perMinute * MS / 60000;
let killed = 0;
async function skip() {   // fast-forward; with keys, paused, the same arrow three times
  if (touch) { const c = b.byId.c.getBoundingClientRect(); b.tap(c.left + c.width - 20, c.top + 12); await frame(1 + Math.random() * 4 | 0); return; }
  await stop(); if (state.mode !== 'menu') return;
  for (let k = 0; k < 3; k++) { b.key('ArrowRight', true); b.key('ArrowRight', false); await frame(); }
  await go();
}
// what can happen while it is paused: time goes by, the page is hidden, the telephone rings, the window changes
async function still() {
  await frame(Math.random() * 90 | 0);
  if (state.mode !== 'menu') return;
  const r = Math.random();
  if (r < .25) { b.hide(true); for (let k = 0; k < 8; k++) await b.frame(250); b.hide(false); await frame(5); } else if (r < .4) { for (const c of b.contexts) c.interrupt?.(); await frame(10); } else if (r < .5) { b.resize(700, 500); await frame(3); }
  // as fast as fingers go
  if (touch && r > .7) for (let k = 0; k < 6; k++) { same(); press(); await frame(1); const c = b.byId.c.getBoundingClientRect(); b.tap(c.left + 20, c.top + 10); if (state.mode === 'menu') { await frame(2); } }
}
async function trouble() {
  if (opt.kill && b.crew.size && chance(6)) { [...b.crew][Math.floor(Math.random() * b.crew.size)].kill(); killed++; }
  if (opt.lost && state.mode === 'play' && !pilot.off && chance(8)) { pilot.lose(3 + Math.random() * 9); pilot.off.up = true; pilot.off.climb = Math.random() < .4; }
  if (!mischief || state.mode !== 'play') return;
  if (chance(3)) { pauses++; const was = g.monster.chasing; await stop(); if (state.mode === 'play' && !was && !g.monster.chasing) b.wrong('a pause that did nothing'); await still(); await go(); }
  // at the worst moments: between two levels, going down a way out, in the aircraft
  if (chance(state.switching || state.way ? 300 : g.boarding.on ? 25 : 0)) { pauses++; await stop(); await still(); await go(); }
  if (chance(1.5)) { b.hide(true); const n = 1 + Math.random() * 40 | 0; for (let k = 0; k < n; k++) await b.frame(250); b.hide(false); await frame(4); if (state.mode === 'menu') await go(); pilot.way = null; }
  if (chance(2)) { b.resize(...(touch ? [b.height, b.width] : [300 + Math.random() * 1600 | 0, 200 + Math.random() * 1000 | 0])); }
  if (chance(1)) { pilot.wish({}); await frame(Math.random() * 600 | 0); }
  if (chance(3)) { pilot.lose(1 + Math.random() * 6); pilot.off.up = true; }
  if (chance(2)) { for (let k = 0; k < 20; k++) { pilot.face(Math.random() * 6, Math.random() * 3 - 1.5); await frame(); } }
  if (chance(1.5) && !g.monster.active) g.monster.summon({ player: p, camera: g.camera }, 14 + Math.random() * 16, false);
  if (!touch && chance(2)) for (const c of ['ArrowUp', 'KeyQ', 'Escape', 'Space', 'Enter']) { b.key(c, true); await frame(); b.key(c, false); }
}

// ---- play
await until('the first level', () => state.mode === 'menu', 60);
await frame(20); await go();
const done = [];
if (opt.wander) {
  pilot.bound = .7 + seed % 6; let far = 0, x = p.x, z = p.z, off = state.level;
  for (let k = 0; k < +opt.wander * 60 * fps && !failed; k++) {
    if (state.mode === 'dead') { await frame(fps * 2); press(); await frame(fps); await go(); await until('the next tape', () => !state.loading); pilot.reset(); }
    if (state.level !== off) { say(`  (out of level ${off}, by chance)`); off = state.level; }
    if (state.mode === 'play' && !state.loading && !state.switching) { const no = pilot.step(MS / 1000); if (no) failed = no; } else pilot.wish({});
    await frame(); await trouble();
    if (k % (60 * fps) === 0) { far += Math.hypot(p.x - x, p.z - z); x = p.x; z = p.z; say(`  ${tag} level ${state.level}, ${k / 60 / fps} min, ${far.toFixed(0)} m: ${JSON.stringify(b.census)} map ${g.chunks.map.size}+${g.chunks.cubes.size} toys ${g.toys.list?.length} loose ${g.loose.near?.length}`); }
  }
  for (const s of pilot.stuck) say(`  ${tag}: ${s}`);
  if (process.env.NODES) for (const [by, n] of b.contexts.at(-1).makers) say(`  ${n} nodes of ${by}`);
}
let goal = one === null ? null : one, tapes = 0, loops = +(opt.loops || 1), census = [];
while (!failed && !opt.wander) {
  const level = state.level, from = state.played, stuck0 = pilot.stuck.length, w0 = wallNow();
  let t = 0;
  if (opt.near) {
    if (g.chunks.rock) {   // (a level of floors: by the way out of another one than it begins on)
      const w = g.logic.floor(-1), rx = Math.floor(p.x / 24 / w.rg), rz = Math.floor(p.z / 24 / w.rg), e = [0, 1, -1, 2, -2].flatMap((i) => [0, 1, -1].map((j) => w.exitInfo(rx + i, rz + j))).find((q) => q);
      const v = e.line - e.sg * 1.5, at = { x: e.ax ? (e.x0 + e.x1) / 2 : v, y: e.y - 1, z: e.ax ? v : (e.z0 + e.z1) / 2, yaw: p.yaw, falling: false };
      p.spawn(at); for (let k = 0; k < 3000 && !(g.chunks.floor === -1 && g.chunks.readyAround(at.x, at.z, 1)); k++) { await b.frame(MS); p.spawn(at); }
      if (g.chunks.floor !== -1) failed = 'no other floor';
    }
    for (let k = 0; k < 10 * fps && !pilot.route && !failed; k++) { failed = pilot.step(MS / 1000); await frame(); }
    const R = pilot.route; if (!R) { failed ||= 'no way from the start'; break; }
    const q = R[Math.max(0, R.length - 30)], put = () => p.spawn({ x: q.x, y: q.y, z: q.z, yaw: p.yaw, falling: false });
    put(); for (let k = 0; k < 400 && !(g.chunks.readyAround(q.x, q.z, 1)); k++) { await b.frame(MS); put(); }
    pilot.route = null;
  }
  const cap = 60 * (mischief || opt.lost ? 30 : 12);
  while (!failed && state.mode !== 'ending' && state.level === level) {
    if (state.mode === 'dead') {
      caught++; tapes++;
      await frame(fps * 2); if (caught > 5) g.monster.enabled = false;
      press();
      await frame(3); if (state.mode === 'dead') { failed = 'the next tape does not begin'; break; }
      if (!touch) await frame(fps); await go();
      await until('the next tape', () => !state.loading, 60);
      pilot.reset(); t = 0;
      continue;
    }
    if (state.mode === 'menu') { await frame(10); await go(); continue; }
    if (state.mode === 'play' && !state.loading && !state.switching) { const no = pilot.step(MS / 1000); if (no) failed = no; } else pilot.wish({});
    await frame(); await trouble();
    if (opt.ff && state.mode === 'play' && nextLevel(level) !== null && chance(8)) { await skip(); if (Math.random() < .3) await stop(); }
    if ((t += MS / 1000) > cap) failed = `not out of level ${level} after ${cap / 60} minutes, ${pilot.where()}`;
  }
  for (const s of pilot.stuck.slice(stuck0)) say(`  ${tag} level ${level}: ${s}`);
  if (failed) break;
  done.push(level);
  const c = b.census; census.push(c);
  say(`${tag} level ${level}: out after ${t.toFixed(0)} s (${((wallNow() - w0) / 1000).toFixed(0)} s here)${opt.v ? ' ' + JSON.stringify(c) : ''}`);
  if (state.mode === 'ending') {
    await until('the last words', () => g.ending.words.items.some((q) => q.text === 'THANK YOU FOR PLAYING'), 12);
    await until('the tape wound back', () => g.ending.ready, 20);
    if (g.monster.active) b.wrong('the creature is there after the end');
    say(`${tag}: thank you for playing`);
    press();
    await until('the first tape again', () => state.mode !== 'ending' && !state.loading && state.level === 0, 90);
    await go(); await until('a picture of it', () => state.mode === 'play' && state.fade < .05 && state.played > 1, 30);
    break;
  }
  pilot.wish({}); await until('the next level', () => !state.loading && !state.switching, 60); await until('a picture', () => state.fade < .05, 12);
  if (goal !== null && --loops <= 0) break;
  if (goal !== null) { while (state.level !== goal && !failed) { const l = state.level; g.loadLevel(goal); await until('that level again', () => state.level === goal && !state.loading); } state.fade = state.fadeTo = 0; }
  pilot.reset();
}
for (const [what, { n, e }] of g.broken) b.wrong(`${what} went wrong ${n} times: ${e.stack}`);
if (failed) say(`${tag} FAILED on level ${state.level}: ${failed}\n  ${pilot.stuck.slice(-4).join('\n  ')}`);
for (const e of b.errors.values()) say(`${tag} WRONG (${e.n}x, first at ${(e.at / 1000).toFixed(1)} s): ${e.what}`);
say(`${tag}: levels ${done.join(' ')}, ${(b.now / 60000).toFixed(1)} min of it in ${((wallNow() - t0) / 1000).toFixed(0)} s${caught ? `, caught ${caught} times` : ''}${pauses ? `, ${pauses} pauses` : ''}${killed ? `, ${killed} workers killed` : ''}, ${b.hired} workers hired`);
b.close(); process.exit(failed || wrongs() ? 1 : 0);
