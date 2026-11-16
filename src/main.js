import * as THREE from 'three';
import { World, LEVELS, B, CELL, RG } from './worldgen.js';
import { buildTextureArray } from './textures.js';
import { makeWorldMaterial, makeWaterMaterial, applyLook, LOOK } from './materials.js';
import { Post } from './post.js';
import { Chunks } from './chunks.js';
import { Player } from './player.js';
import { GameAudio } from './audio.js';

const params = new URLSearchParams(location.search);
const SEED = params.has('seed') ? +params.get('seed') | 0 : (Math.random() * 0x7fffffff) | 0;
const DEBUG = params.has('debug');

const canvas = document.getElementById('c');
const fadeEl = document.getElementById('fade'), menuEl = document.getElementById('menu'), endEl = document.getElementById('end');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, 1, 0.06, 260);
camera.rotation.order = 'YXZ';
const post = new Post(renderer);
const worldMat = makeWorldMaterial(), waterMat = makeWaterMaterial();
const chunks = new Chunks(scene, worldMat, waterMat);
const player = new Player(chunks);
const audio = new GameAudio();

const state = { mode: 'boot', level: 0, loading: true, switching: false, arriving: false, fade: 1, fadeTo: 1, fadeRate: 0.6, white: 0, time: 0 };
const texs = [];
let logic = null;
const exitCache = new Map();
const sense = { lightAmt: 0, flickNear: 0, waterNear: 0, roomH: 2.6, timer: 0 };
const flick = { v: 1, burst: 0, next: 2, tog: 0 };

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  const v = renderer.getDrawingBufferSize(new THREE.Vector2());
  post.setSize(v.x, v.y);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- input
const keys = {};
window.addEventListener('keydown', (e) => { keys[e.code] = true; if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); });
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
document.addEventListener('mousemove', (e) => {
  if (document.pointerLockElement !== canvas || state.mode !== 'play') return;
  player.yaw -= e.movementX * 0.0021;
  player.pitch = Math.max(-1.5, Math.min(1.5, player.pitch - e.movementY * 0.0021));
});
function enter() {
  if (state.mode === 'ending' || state.mode === 'boot') return;
  audio.start();
  const p = canvas.requestPointerLock && canvas.requestPointerLock();
  if (p && p.catch) p.catch(() => {});
}
menuEl.addEventListener('click', enter);
canvas.addEventListener('click', enter);
document.addEventListener('pointerlockchange', () => {
  if (state.mode === 'ending') return;
  if (document.pointerLockElement === canvas) { state.mode = 'play'; menuEl.classList.add('hidden'); audio.suspend(false); }
  else if (state.mode === 'play' && !DEBUG) { state.mode = 'menu'; menuEl.classList.remove('hidden'); audio.suspend(true); for (const k in keys) keys[k] = false; }
});

// ---------------------------------------------------------------- levels
async function loadLevel(level) {
  state.loading = true; state.level = level;
  for (let k = 0; k < texs.length; k++) if (k !== level && texs[k]) { texs[k].dispose(); texs[k] = null; }   // there is no going back
  if (!texs[level]) texs[level] = buildTextureArray(level, renderer);
  applyLook(level, worldMat, waterMat, texs[level]);
  const k = LOOK[level], u = post.final.uniforms;
  u.uExposure.value = k.exposure; u.uGrain.value = k.grain; u.uTint.value.set(...k.tint); u.uBloom.value = k.bloom;
  renderer.setClearColor(new THREE.Color(...k.clear), 1);
  logic = new World(level, SEED);
  exitCache.clear();
  audio.setLevel(level);
  const start = await chunks.setLevel(level, SEED);
  if (DEBUG && params.has('x')) { start.x = +params.get('x'); start.z = +params.get('z'); start.y = +(params.get('y') ?? start.y); start.falling = true; }
  if (DEBUG && params.has('yaw')) start.yaw = +params.get('yaw');
  player.spawn(start);
  if (DEBUG && params.has('pitch')) player.pitch = +params.get('pitch');
  await new Promise((res) => {
    const iv = setInterval(() => { if (chunks.readyAround(player.x, player.z, 1)) { clearInterval(iv); res(); } }, 40);
  });
  state.loading = false;
}

function nearestExit() {
  const rx = Math.floor(player.x / (RG * B * CELL)), rz = Math.floor(player.z / (RG * B * CELL));
  let best = null, bd = 1e9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const key = rx + i + ',' + (rz + j);
    let e = exitCache.get(key);
    if (!e) { e = logic.exitInfo(rx + i, rz + j); exitCache.set(key, e); }
    const d = Math.hypot(e.x - player.x, e.z - player.z);
    if (d < bd) { bd = d; best = e; }
  }
  return { e: best, d: bd };
}

function updateFlicker(dt) {
  flick.next -= dt;
  if (flick.burst > 0) {
    flick.burst -= dt; flick.tog -= dt;
    if (flick.tog <= 0) { flick.v = flick.v > 0.5 ? (Math.random() < 0.7 ? 0.02 : 0.3) : 1; flick.tog = 0.025 + Math.random() * 0.1; }
    if (flick.burst <= 0) flick.v = Math.random() < 0.15 ? 0.02 : 1;
  } else if (flick.next <= 0) { flick.burst = 0.12 + Math.random() * 0.9; flick.next = flick.burst + 0.3 + Math.random() * 3.2; if (flick.v < 0.5) flick.v = 1; }
}

// what the player's surroundings sound like (cheap, a few times per second)
function updateSense() {
  let amt = 0, fn = 0;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const c = chunks.get(chunks.pbi + di, chunks.pbj + dj);
    if (!c) continue;
    const L = c.lights;
    for (let k = 0; k < L.length; k += 4) {
      const d = Math.hypot(L[k] - player.x, L[k + 2] - player.z, (L[k + 1] - player.y - 1.6) * 0.5);
      if (L[k + 3]) fn = Math.max(fn, Math.max(0, 1 - d / 14));
      else { const a = Math.max(0, 1 - d / 9); amt += a * a; }
    }
  }
  sense.lightAmt = Math.min(1, amt * 0.8);
  sense.flickNear = fn;
  let wet = 0, tot = 0;
  const gx = Math.floor(player.x / CELL), gz = Math.floor(player.z / CELL);
  for (let dz = -10; dz <= 10; dz += 2) for (let dx = -10; dx <= 10; dx += 2) {
    const c = chunks.cell(gx + dx, gz + dz);
    if (!c) continue;
    tot++;
    if (c.wat[chunks.ci] > c.F[chunks.ci] && c.F[chunks.ci] < 5000) wet++;
  }
  sense.waterNear = tot ? Math.min(1, (wet / tot) * 2.2) : 0;
  sense.roomH = Math.min(12, player.roomH);
}

// what each level's floor layers sound like underfoot (anything not listed is hard)
const SURFACE = [
  { 0: 'carpet', 1: 'carpet', 10: 'carpet' },
  {},
  { 6: 'carpet', 10: 'metal', 13: 'metal', 17: 'grass' },
  { 0: 'asphalt', 14: 'asphalt', 16: 'asphalt', 7: 'grass', 12: 'grass', 13: 'carpet', 19: 'wood', 6: 'wood' },
];
function surfaceKind() {
  if (player.waterDepth > 0.03) return 'water';
  return SURFACE[state.level][player.surface] || 'hard';
}

function finish() {
  state.mode = 'ending';
  state.white = 1; state.fade = 1; state.fadeTo = 1;
  audio.end();
  if (document.exitPointerLock) document.exitPointerLock();
  menuEl.classList.add('hidden');
  setTimeout(() => endEl.classList.add('show'), 2600);
}

// keep it fluid on weaker GPUs: step the render resolution down if frames run long
const perf = { acc: 0, n: 0, ratio: renderer.getPixelRatio(), calm: 0 };
function adapt(dt) {
  if (state.loading || document.hidden) { perf.acc = 0; perf.n = 0; return; }
  perf.acc += dt; perf.n++;
  if (perf.acc < 2.5) return;
  const avg = perf.acc / perf.n;
  perf.acc = 0; perf.n = 0;
  if (avg > 1 / 40 && perf.ratio > 0.6) {
    perf.ratio = Math.max(0.6, perf.ratio * 0.8);
    renderer.setPixelRatio(perf.ratio);
    resize();
  }
}

// ---------------------------------------------------------------- frame
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw);
  last = now;
  if (!DEBUG) adapt(raw);
  state.time += dt;
  let extraFade = 0;

  if (!state.loading && state.mode === 'play') {
    player.update(dt, keys);
    const kind = surfaceKind();
    for (const ev of player.events) {
      if (ev.type === 'step') audio.step(kind, ev.run, ev.left, player.waterDepth);
      else if (ev.type === 'land') audio.land(kind === 'water' ? ev.v * 0.35 : ev.v, kind);
      else if (ev.type === 'splash') audio.splash(ev.v);
    }
  }
  chunks.update(player.x, player.z);

  let ex = { e: null, d: 1e9 };
  if (logic && !state.loading) {
    ex = nearestExit();
    // every exit is a place you go through (down a pit, up a stair, down an escalator, into a
    // lit room); the screen fades with how far through you are, then you are somewhere else
    const pr = logic.exitProgress(ex.e, player.x, player.y, player.z);
    extraFade = pr.fade;
    if (!state.arriving && state.mode !== 'ending') state.white = pr.white ? 1 : 0;
    if (pr.done && state.mode === 'play' && !state.switching) {
      if (state.level === LEVELS.length - 1) finish();
      else {
        const white = pr.white;
        state.switching = true; state.fade = 1; state.fadeTo = 1; state.white = white ? 1 : 0; state.arriving = white;
        loadLevel(state.level + 1).then(() => { state.switching = false; state.fadeTo = 0; state.fadeRate = state.level === 1 ? 1.6 : 0.45; });
      }
    }
  }

  sense.timer -= dt;
  if (sense.timer <= 0 && !state.loading) { sense.timer = 0.2; updateSense(); }
  updateFlicker(dt);

  // camera
  camera.position.set(player.x, player.eyeY(), player.z);
  camera.rotation.set(player.pitch, player.yaw, 0);
  const tsec = state.time;
  worldMat.uniforms.uTime.value = tsec; waterMat.uniforms.uTime.value = tsec;
  worldMat.uniforms.uFlick.value = flick.v;
  const look = LOOK[state.level], under = player.under && !state.loading;
  const fd = under ? 0.16 : look.fogDen;
  worldMat.uniforms.uFogDen.value += (fd - worldMat.uniforms.uFogDen.value) * Math.min(1, dt * 10);
  waterMat.uniforms.uFogDen.value = worldMat.uniforms.uFogDen.value;
  const fc = under ? [0.12, 0.5, 0.55] : look.fogCol;
  worldMat.uniforms.uFogCol.value.set(...fc); waterMat.uniforms.uFogCol.value.set(...fc);
  const pu = post.final.uniforms;
  pu.uUnder.value += ((under ? 1 : 0) - pu.uUnder.value) * Math.min(1, dt * 12);

  if (audio.ctx && logic && !state.loading) {
    const e = ex.e, dx = e.x - player.x, dz = e.z - player.z, d = Math.hypot(dx, dz) || 1;
    const depth = state.level === 0 ? Math.max(0, e.base - player.y) : 0;
    audio.update(dt, {
      exitDist: Math.max(0, ex.d - depth * 0.5),
      exitPan: (dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw)) / d,
      exitFront: (-dx * Math.sin(player.yaw) - dz * Math.cos(player.yaw)) / d,
      lightAmt: sense.lightAmt, flickNear: sense.flickNear, flick: flick.v, waterNear: sense.waterNear,
      under, fall: player.grounded ? 0 : Math.max(0, -player.vy), roomH: sense.roomH,
    });
  }

  // fades
  state.fade += Math.sign(state.fadeTo - state.fade) * Math.min(Math.abs(state.fadeTo - state.fade), dt * state.fadeRate);
  if (state.arriving && state.fade <= 0) state.arriving = false;
  const a = Math.max(state.fade, extraFade);
  fadeEl.style.opacity = a.toFixed(3);
  fadeEl.style.background = state.white ? '#f4f4f1' : '#000';

  post.render(scene, camera, tsec);
}

// ---------------------------------------------------------------- boot
loadLevel(Math.max(0, Math.min(LEVELS.length - 1, +(params.get('level') || 0) | 0))).then(() => {
  state.mode = 'menu';
  state.fadeTo = 0; state.fadeRate = 0.5;
  menuEl.classList.add('ready');
  if (DEBUG) { state.mode = 'play'; menuEl.classList.add('hidden'); state.fade = 0; }
});
requestAnimationFrame(frame);

// debug / test hook: jump to the nearest standable spot around a world position
function tp(x, z, yaw, pitch = 0) {
  const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL);
  for (let rad = 0; rad < 40; rad++) for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== rad) continue;
    let ok = true, f = null;
    for (let b = -1; b <= 1 && ok; b++) for (let a = -1; a <= 1; a++) {
      const c = chunks.cell(gx + dx + a, gz + dz + b);
      if (!c) return false;
      const ff = c.F[chunks.ci];
      if (ff > 5000 || c.C[chunks.ci] - ff < 2 || (f !== null && Math.abs(ff - f) > 0.01)) { ok = false; break; }
      f = ff;
    }
    if (ok) { player.spawn({ x: (gx + dx + 0.5) * CELL, z: (gz + dz + 0.5) * CELL, y: f, yaw: yaw ?? player.yaw, falling: false }); player.pitch = pitch; return true; }
  }
  return false;
}
window.__game = { state, player, chunks, audio, keys, sense, get logic() { return logic; }, nearestExit, finish, tp, loadLevel, SEED };
