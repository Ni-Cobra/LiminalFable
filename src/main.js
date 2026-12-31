import * as THREE from 'three';
import { LEVELS, ORDER, nextLevel, prevLevel, B, CELL } from './worldgen.js';
import { SURFACES } from './textures.js';
import { Ahead } from './ahead.js';
import { makeWorldMaterial, makeWaterMaterial, applyLook, LOOK, FAR, NGLOW, CIRCUIT } from './materials.js';
import { Post } from './post.js';
import { Water } from './water.js';
import { FALL_FLOATS, landing } from './falls.js';
import { Reflection } from './reflection.js';
import { Chunks } from './chunks.js';
import { AirLight, PIT } from './haze.js';
import { nearOn, headOf, END, SINK } from './escalator.js';
import { Player } from './player.js';
import { GameAudio } from './audio.js';
import { Monster, TUNE } from './monster.js';
import { MonsterVoice } from './voice.js';
import { DevTools } from './devtools.js';
import { LENS } from './handheld.js';
import { BallPit } from './ballpit.js';
import { Toys } from './toys.js';
import { Skittles } from './skittles.js';
import { Loose } from './loose.js';
import { Cargo } from './cargo.js';
import { Boarding } from './boarding.js';
import { Ending, Kept } from './ending.js';
import { Osd } from './osd.js';
import { Touch } from './touch.js';
import { Lamp, LAMP, brightness } from './lamp.js';
import { GRAVITY } from './jump.js';
import { alike } from './arrival.js';
import { Happenings } from './happenings.js';
import { Failing } from './failing.js';
import { listen } from './places.js';
import { puddle } from './footsteps.js';
import { Pace } from './pace.js';
import { PHONE } from './cores.js';
import { Footage, wall, today, soon } from './clock.js';

const params = new URLSearchParams(location.search);
const newSeed = () => (Math.random() * 0x7fffffff) | 0;
let SEED = params.has('seed') ? +params.get('seed') | 0 : newSeed();
const DEBUG = params.has('debug');
let stats = null;   // figures in the corner (stats.js), only with ?stats=1
let dev = null;   // debug tools (devtools.js), only when the server runs with --debug
// A tape that was cut off by the machine and not by anybody (`cutOff`): it goes on from there, paused
const KEPT = 'liminal-fable-cut';
const kept = (() => { try { const k = JSON.parse(sessionStorage.getItem(KEPT)); sessionStorage.removeItem(KEPT); return k && (k.lost || document.wasDiscarded) && LEVELS[k.level] ? k : null; } catch (e) { return null; } })();
if (kept) SEED = kept.seed;
const START = kept ? kept.level : Math.max(0, Math.min(LEVELS.length - 1, +(params.get('level') || 0) | 0));

// What the picture and the player can do without: things that lie about, sounds, what happens by itself. Whatever goes wrong in one of those stays in it:
// said once, tried again the next time round (`broken`: ?stats=1; test/play.mjs fails on it), and the frame goes on
const broken = new Map();
function aside(what, f) {
  try { return f(); } catch (e) {
    const n = (broken.get(what)?.n || 0) + 1; broken.set(what, { n, e });
    if (n === 1) console.error(`${what}: left out, and tried again:`, e);
  }
}
// (all that a thing does, whoever asks it to)
function apart(what, o) {
  for (const k of Object.getOwnPropertyNames(Object.getPrototypeOf(o))) {
    const { value: f } = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(o), k);
    if (k !== 'constructor' && typeof f === 'function') o[k] = (...a) => aside(what, () => f.apply(o, a));
  }
  return o;
}

const canvas = document.getElementById('c');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, powerPreference: 'high-performance' });
renderer.getContext().getExtension('EXT_conservative_depth');   // (balls.js oneBall)
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(LENS.fov, LENS.aspect, 0.06, 260);
camera.rotation.order = 'YXZ';
const post = new Post(renderer);
// what keeps it even on a device that cannot do all of it (pace.js); and, to find out what costs what there, parts of the picture left out (docs/tools.md)
const pace = new Pace({ phone: PHONE, store: DEBUG ? null : { getItem: (k) => localStorage.getItem(k), setItem: (k, v) => localStorage.setItem(k, v) }, lines: +params.get('lines') || 0, fps: +params.get('fps') || 0 });
const off = new Set((params.get('off') || '').split(',').filter(Boolean));
for (const k of off) post.off.add(k);
const worldMat = makeWorldMaterial(off.has('shade')), waterMat = makeWaterMaterial(worldMat.uniforms);
const chunks = new Chunks(scene, worldMat, waterMat);
chunks.haze = new AirLight(worldMat.uniforms);
const ahead = new Ahead(renderer, chunks);   // the level that comes next
post.reflection = new Reflection(chunks);
if (off.has('msaa')) post.rtScene.samples = 0;
if (off.has('multi')) { const e = renderer.extensions, get = e.get; e.get = (name) => (name === 'WEBGL_multi_draw' ? null : get(name)); }   // (every part of the props a call of its own)
chunks.bare = off.has('props');
const water = new Water(scene, chunks);
const ballpit = new BallPit(scene, chunks, worldMat.uniforms), toys = new Toys(scene, chunks, worldMat.uniforms);   // (the playground's: they do nothing elsewhere)
const skittles = new Skittles(scene, chunks, worldMat.uniforms);   // (the sports centre's bowling alleys)
const loose = new Loose(scene, chunks);   // what gives when somebody walks into it
const cargo = new Cargo(scene, chunks, worldMat.uniforms);   // what the belts of the airport carry
const boarding = new Boarding(scene, worldMat.uniforms);   // and its way out, the end of it all
// the camcorder's clock in the picture, and the deck's words over it
const osd = new Osd();
osd.seed(SEED);
const ending = new Ending(), keeping = new Kept();   // where a tape ends (ending.js), and what is kept of one to wind it back
post.final.uniforms.tStamp.value = osd.stamp.texture;
post.display.uniforms.tOsd.value = osd.deck.texture;
const player = new Player(chunks, Math.random()*100);
post.glass = player.glass;
const handheld = player.body;
const audio = apart('sound', new GameAudio());
const monster = new Monster(scene, chunks, worldMat.uniforms);
monster.enabled = params.get('monster') !== '0';
const voice = apart('voice', new MonsterVoice(audio));
const lamp = new Lamp();   // the light on the camcorder
// what happens now and then (happenings.js), and when each kind last did, on whichever tape
const lately = (() => { try { return JSON.parse(localStorage.getItem('liminal-fable-lately')) || {}; } catch (e) { return {}; } })();
const happenings = new Happenings(lately), failing = new Failing();

// Modes are boot, menu (paused), play, caught (last scream), dead and ending.
const state = {
  mode: 'boot', level: 0, loading: true, switching: false, arriving: false, fade: 1, fadeTo: 1, fadeRate: 0.6, white: 0,
  played: 0,          // seconds of footage on this tape
  loose: false,       // playing without the mouse captured (a pause that was refused)
  way: null,          // how they are getting to the next level, while that is not ready (`passage`)
  refused: -1,        // when the deck last refused a pause (s, wall clock)
  menuAt: 0,          // when the deck was last paused (s, wall clock; its page of controls comes up a moment later)
  cue: 0,             // paused, and wound to another place: until when (s, wall clock) that is still filling in
  bore: 1e9,          // how far down the shaft they came by goes (y): there are walls close by until there (`arrive`)
  exitD: 1e9,         // how far the nearest way out was, last frame
  caughtT: 0,
};
// The footage's clock (clock.js). Everything that is on the tape goes by it, and paused it stands still: `frame` then does nothing but let the deck
// show the last picture. The deck's own timing runs on real seconds (`wall`)
const footage = new Footage();
const paused = () => state.mode === 'menu' && state.played > 0;   // (before the tape first plays it is not paused, there is only the deck's page over it)
const SEAM = 1.5;     // from one joint of a slide to the next (m)
const CAUGHT = 0.15;  // how long the last scream in your face lasts before the tape stops
const fear = { fov: LENS.fov, jolt: 0, wave: 0 };
let paints = null;   // the surfaces of this level (paints.js)
let logic = null, waiting = null, another = null;   // (waiting: who wants to know when the level ahead is ready; another: the tape after a catch)
const exitCache = new Map();
const sense = { lightAmt: 0, flickNear: 0, waterNear: 0, music: 0, roomH: 2.6, timer: 0 };
const white = { milk: 0 };   // how far into the white of the baths' way out the eye is
const beam = { up: new THREE.Vector3() };
const flick = { v: 1, burst: 0, next: 2, tog: 0 };

// The footage is a 4:3 tape (LENS.aspect) played back on whatever screen this is: between
// black bars, and so is its fade
function resize() {
  const W = window.innerWidth, H = window.innerHeight;
  const w = Math.max(2, Math.round(Math.min(W, H * LENS.aspect))), h = Math.max(2, Math.round(Math.min(H, W / LENS.aspect)));
  Object.assign(canvas.style, { left: `${(W - w) >> 1}px`, top: `${(H - h) >> 1}px`, width: `${w}px`, height: `${h}px` });
  // (a phone's screen shows more dots than the tape has lines: no use drawing them)
  renderer.setPixelRatio(pace.ratio(h, window.devicePixelRatio || 1));
  renderer.setSize(w, h, false);
  const v = renderer.getDrawingBufferSize(new THREE.Vector2());
  pace.high = v.y;
  post.setScale(pace.scale); post.setSize(v.x, v.y);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ---------------------------------------------------------------- input
const keys = {};
window.addEventListener('keydown', (e) => {
  if (dev && dev.key(e)) return;
  // Preserve a whole tap between two rendered frames.
  if (e.code === 'Space' && !e.repeat && state.mode === 'play' && !state.loading) keys.jumpPressed = true;
  keys[e.code] = true;
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  if (!e.repeat && e.code !== 'Escape' && again()) return;   // (where a tape has ended, a key is only that)
  if (state.loose && e.code !== 'Escape') enter();
  if (e.code === 'Escape' && state.loose && state.mode === 'play' && !e.repeat) pause();   // (the mouse is already free: the key asks)
  if (state.mode === 'menu' && !e.repeat) skipKey(e.code);
});
// paused, the same arrow three times running takes you to the previous / next level
const skip = { code: '', n: 0 };
function skipKey(code) {
  if (code !== 'ArrowLeft' && code !== 'ArrowRight') { skip.n = 0; return; }
  skip.n = code === skip.code ? skip.n + 1 : 1; skip.code = code;
  if (skip.n < 3) return;
  skip.n = 0;
  const to = (code === 'ArrowRight' ? nextLevel : prevLevel)(state.level);
  if (to === null || state.loading || state.switching) return;
  state.switching = state.winding = true;
  loadLevel(to, { yaw: player.yaw, pitch: player.pitch }, state.played ? null : beginning('first')).then(() => { state.switching = state.winding = false; state.cue = wall() + CUE; state.arriving = false; state.white = 0; state.fade = 0; state.fadeTo = 0; });
}
// a touch screen's fast-forward: on to the next level, through black. Refused like a pause while
// something is after you.
function fastForward() {
  if (state.mode !== 'play' || state.loading || state.switching || nextLevel(state.level) === null) return;
  if (monster.chasing) { refuse(); return; }
  audio.button(); osd.say('FF', Infinity);
  state.switching = true; state.arriving = false; state.white = 0; state.fade = 1; state.fadeTo = 1;
  touch.release();
  // (loading holds the page up for a moment: let the word and the black be drawn first)
  footage.later(0, () => footage.later(0, () => {
    if (state.mode === 'caught' || state.mode === 'dead') return;   // (it had them first)
    loadLevel(nextLevel(state.level), { yaw: player.yaw, pitch: player.pitch }).then(() => { state.switching = false; state.fadeTo = 0; state.fadeRate = .9; osd.say('PLAY'); });
  }));
}
// The machine takes things away: a phone short of memory throws out a page nobody looks at, or everything that was on its GPU. Of what was there
// nothing is kept in main memory (chunks.js), so the page begins again, on the same tape, where they last stood on something.
const foothold = { at: null, t: 0, lost: false };
function stand(dt) {
  const p = player;
  if ((foothold.t -= dt) > 0 || !p.grounded || p.swimming || p.climb || p.climber.on || p.getup.on || p.pit.depth > .1 || p.pit.out || p.ride.under || p.waterDepth > .4 || p.jump.airborne || p.wedge || boarding.on || state.switching) return;
  foothold.t = 1; foothold.at = { x: p.x, y: p.y, z: p.z, yaw: p.yaw };
}
function cutOff(lost) {
  if (state.mode === 'ending' || state.mode === 'boot' || foothold.lost) return;   // (a page that begins again is hidden first)
  foothold.lost = lost;
  try { sessionStorage.setItem(KEPT, JSON.stringify({ lost, seed: SEED, level: state.level, played: state.mode === 'dead' ? 0 : state.played, ...foothold.at, at: today(), again: kept && today() - kept.at < 60 ? (kept.again || 0) + 1 : 0 })); } catch (e) { /* then it is another tape */ }
}
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();   // (or it never comes back)
  if (state.mode === 'ending') return;   // (there is only the card)
  audio.suspend(true);
  const again = () => { if (document.hidden) { document.addEventListener('visibilitychange', again, { once: true }); return; } cutOff(true); if (!(kept?.again > 2)) location.reload(); };
  canvas.addEventListener('webglcontextrestored', again, { once: true });
  soon(() => { if (renderer.getContext().isContextLost()) again(); }, 6);   // (or nobody says that it could)
});
document.addEventListener('visibilitychange', () => { if (document.hidden) cutOff(false); });
window.addEventListener('mousedown', () => { if (state.loose) enter(); });
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('blur', () => { for (const k in keys) keys[k] = false; touch.release(); player.climber.wait(); });
// a touch screen: the deck's arrows, drags and taps (touch.js)
const touch = new Touch(canvas, {
  mode: () => state.mode,
  look: (dx, dy) => { if (state.mode === 'play' && !state.loading) handheld.mouse(dx, dy); },
  pause: () => pause(),
  tap: () => (state.mode === 'dead' || state.mode === 'ending' ? again() : enter()),
  next: () => fastForward(),
  hasNext: () => nextLevel(state.level) !== null,
});
// (a phone put away is a pause asked for)
document.addEventListener('visibilitychange', () => { if (document.hidden && touch.on && state.mode === 'play') pause(); });
document.addEventListener('mousemove', (e) => {
  if (state.mode !== 'play' || state.loading || (document.pointerLockElement !== canvas && !state.loose)) return;
  handheld.mouse(e.movementX, e.movementY);
});
function enter() {
  if (state.mode !== 'menu' && state.mode !== 'play') return;
  audio.start();
  if (touch.on) {   // no mouse to take: the tap itself is the PLAY button (and the screen is the picture's)
    const d = document.documentElement;
    if (!DEBUG && !document.fullscreenElement && d.requestFullscreen) {
      d.requestFullscreen().then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
    }
    if (state.mode === 'menu') resume();
    return;
  }
  if (DEBUG) return;   // automation never takes the mouse (headless Chromium leaks memory fast once it has it)
  const p = canvas.requestPointerLock && canvas.requestPointerLock();
  if (p && p.catch) p.catch(() => {});
}
window.addEventListener('click', () => { if (!again()) enter(); });
document.addEventListener('pointerlockchange', () => {
  if (state.mode !== 'menu' && state.mode !== 'play') return;
  if (document.pointerLockElement === canvas) resume();
  else if (state.mode === 'play' && !DEBUG) pause();
});
// Every press of a button on the deck makes its sound: PLAY, PAUSE, and one it refuses.
function resume() {
  if (state.mode !== 'play') { osd.say('PLAY'); audio.button(); }
  state.mode = 'play'; state.loose = false; state.cue = 0;
  audio.suspend(false);
  // (a phone's screen goes dark by itself on somebody who only looks, and that would be a pause)
  if (touch.on) navigator.wakeLock?.request('screen').catch(() => {});
}
// The button clicks, the deck says ERROR and nothing stops.
function refuse() {
  if (wall() - state.refused > .3) { state.refused = wall(); audio.button(); osd.say('ERROR', .5, 'PLAY'); }
}
// Letting go of the mouse (or a tap at the top left) pauses the deck: a still frame, no sound but
// the deck's button, and its page of controls. Nothing of the footage goes on, and nothing of it is changed. Unless something is after you: then the button clicks,
// the deck says ERROR for half a second and goes back to PLAY, and the chase never stopped.
function pause() {
  if (state.mode !== 'play') return;
  if (monster.chasing) {
    state.loose = !touch.on && !DEBUG && document.pointerLockElement !== canvas;   // any key or click takes the mouse back
    refuse();
    return;
  }
  audio.button();
  state.mode = 'menu'; state.menuAt = wall(); audio.suspend(true);
  for (const k in keys) keys[k] = false;
  touch.release(); player.climber.wait();
  skip.n = 0;
}

// ---------------------------------------------------------------- levels
// How a tape begins (opening.js), if one does here: 'first', or 'next' after a catch. Automation is
// on its feet at once, unless it asks for one (?opening=).
const beginning = (how) => (DEBUG ? params.get('opening') : how);
// view: { yaw, pitch } to keep looking the way you were; tape: how one begins here (null: it does not)
// way: how they came through the last level's exit (`passage`). The level left behind stays where it is, behind black
// or white, until the next one is ready (ahead.js): if it is already, nothing here waits.
async function loadLevel(level, view = null, tape = null, way = null) {
  state.loading = true;
  ahead.want(level, SEED, paints, !logic && (DEBUG || kept) ? place : null);
  ahead.hurry = true;
  if (!ahead.ready) { state.way = way; await new Promise((res) => { waiting = res; }); state.way = null; }
  const got = ahead.take(), { start } = got;
  water.reset();
  const { tune } = LEVELS[state.level].exit;   // (what they came through has a tune in it: it is heard behind them yet)
  state.level = level;
  applyLook(level, worldMat, got.paints);
  if (paints !== got.paints) { paints?.dispose(); paints = got.paints; }   // there is no going back
  const k = LOOK[level], tube = view && player.slide.arriving(chunks, start), ride = !!way?.endless && !!tube;   // (ride: from one slide into the other, and nobody is to see it: arrival.js)
  grade.to = k; if (!ride) grading(1e3);
  renderer.setClearColor(new THREE.Color(...k.clear), 1);
  logic = chunks.world;
  chunks.holdSeed = logic.seed;   // (the holds on a wall are where the mesher put them: holds.js)
  exitCache.clear(); foothold.at = null; state.bore = 1e9;
  audio.setLevel(level);
  boarding.reset(); voice.hush(); monster.reset(level); player.boost = 1; lamp.reset(); happenings.reset(SEED, level); failing.reset(SEED, LEVELS[level].breakers);
  if (ride) player.slide.hop(player, tube, alike(tube, player.slide.s)); else player.spawn(start);
  // (a start inside somewhere faces its way out; and whoever comes on foot, or out of a slide, comes out of the dark facing the room, not the wall)
  if (view && !ride) { if (!start.face && (start.falling || !way)) player.yaw = view.yaw; player.pitch = view.pitch; }
  if (DEBUG && params.has('pitch')) player.pitch = +params.get('pitch');
  if (way && !tube) arrive(way, start);
  if (tune && way) audio.behind();
  if (!ride) handheld.reset(player);
  if (tube && !ride) player.slide.board(player, tube);   // (or somewhere on the last of it, out of the dark)
  if (tape && got.near) player.begin(tape, got.near.parts);
  camera.position.set(player.x, player.eyeY(), player.z);
  camera.rotation.set(player.pitch, player.yaw, 0);
  if (player.opening || ride) handheld.view(camera);   // (the picture behind the deck's page, before PLAY)
  if (!ride) post.cut();
  state.loading = false;
  chunks.update(player.x, player.z, player.y);
  sight(1e9);
}
// What a level does to the picture as a whole. It changes with the level, or over a second where nobody is to notice
const grade = { to: LOOK[0] };
function grading(dt) {
  const u = post.final.uniforms, { to } = grade, q = Math.min(1, dt * 1.6);
  for (const [k, v] of [['uExposure', to.exposure], ['uNoise', to.noise], ['uBloom', to.bloom]]) u[k].value += (v - u[k].value) * q;
  to.tint.forEach((v, k) => u.uTint.value.setComponent(k, u.uTint.value.getComponent(k) + (v - u.uTint.value.getComponent(k)) * q));
}
// (?x=, ?z=, ?y=, ?yaw=: the first tape begins there; or where one was cut off)
function place(start) {
  if (kept) { if (kept.x !== undefined) Object.assign(start, { x: kept.x, y: kept.y, z: kept.z, yaw: kept.yaw, falling: false }); return; }
  if (params.has('x')) { start.x = +params.get('x'); start.z = +params.get('z'); start.y = +(params.get('y') ?? start.y); start.falling = true; }
  if (params.has('yaw')) start.yaw = +params.get('yaw');
}
// How somebody goes through a way out: falling, sliding or sinking, and how fast. It goes on for as long as the dark
// does, which is mostly no time at all; and the next level takes it up from there.
const passage = () => ({ fall: player.grounded || player.slide.on ? 0 : Math.max(0, -player.vy), slide: player.slide.on ? player.slide.v : 0, tube: player.slide.tube, endless: !!player.slide.on?.endless, under: player.under, run: 0 });
function onTheWay(dt, w) {
  if (w.fall) w.fall = Math.min(36, w.fall + GRAVITY * dt);
  if (w.slide && (w.run += w.slide * dt) > SEAM) { w.run -= SEAM; audio.seam(w.slide); }
}
function arrive(w, start) {
  if (start.falling) {   // the same fall, out of the dark over the pool: from higher up, as it is faster
    state.bore = start.y - 8.5;   // (the ceiling they come out of: arch-baths.js `arrival`)
    if (w.fall) { player.y = start.y + 13; player.vy = -Math.min(20, w.fall); }
  } else if (w.slide || w.fall) {   // thrown out, sitting, and on to their feet
    player.y = start.y + .45; player.vy = -3; player.grounded = false;
    if (w.slide) { player.slide.low = 1.1; audio.slideOut(w.slide); }
  }
}

// a level can have floors of rooms one over another (worldgen.js `floor`): each is a plan of its own, with its own ways out
const floorAt = (y) => (logic.rock?.floorAt ? logic.rock.floorAt(y) : 0);
const onFloor = (L) => (L ? logic.floor(L) : logic);

// where a way out is heard from, and measured to: the escalator that goes down is all along its length (escalator.js)
const soundsFrom = (e) => (e.run ? nearOn(e.run, player.x, player.z) : e);
function nearestExit() {
  const L = floorAt(player.y), on = onFloor(L);
  const side = logic.rg * B * CELL, rx = Math.floor(player.x / side), rz = Math.floor(player.z / side);
  let best = null, bd = 1e9;
  for (let j = -on.look; j <= on.look; j++) for (let i = -on.look; i <= on.look; i++) {   // the exits near the start are cleared away: look further
    const key = rx + i + ',' + (rz + j) + ',' + L;
    let e = exitCache.get(key);
    if (e === undefined) { e = on.exitInfo(rx + i, rz + j); exitCache.set(key, e); }
    if (!e) continue;
    const at = soundsFrom(e), d = Math.hypot(at.x - player.x, at.z - player.z);
    if (d < bd) { bd = d; best = e; }
  }
  return { e: best, d: bd };
}

// The baths' way out is a pool whose bottom is pure light (materials.js uGlow): tell the shaders
// where the nearest ones are, and how far down into the white the eye is (the water turns white
// around you as you sink into it)
function updateWhite(dt, e) {
  const wu = worldMat.uniforms, near = [];
  if (LEVELS[state.level].exit.light && !state.loading) {
    for (const x of exitCache.values()) if (x && x.L === floorAt(player.y) && Math.hypot(x.x - player.x, x.z - player.z) < 160) near.push(x);
    near.sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z));
  }
  for (let k = 0; k < NGLOW; k++) {
    const x = near[k];
    if (x) wu.uGlow.value[k].set(x.x, x.z, x.floor, x.half); else wu.uGlow.value[k].set(0, 0, 0, 0);
  }
  if (near.length) wu.uGlowD.value = near[0].y - near[0].floor;
  let want = 0;
  if (near.length && e && player.under && Math.abs(player.x - e.x) < e.half && Math.abs(player.z - e.z) < e.half) {
    const q = Math.max(0, Math.min(1, (e.y - player.eyeY()) / (e.y - e.floor)));
    want = Math.min(1, q * 1.7);
  }
  white.milk += (want - white.milk) * Math.min(1, dt * 5);
  wu.uMilk.value = post.final.uniforms.uMilk.value = white.milk;
}

// down the escalator it all goes black with depth (haze.js `pit`)
function updatePit(e) {
  if (!e?.run || state.loading) { PIT.uPitAt.value.set(0, 0); return; }
  const h = headOf(e.run);
  PIT.uPit.value.set(h.x, h.z, h.dx, h.dz); PIT.uPitAt.value.set(e.run.base, (END + 2) * CELL);   // (its end wall too)
}

// what is left of the light of the building at a point, whatever has put it out
const powered = (x, y, z) => happenings.power(x, y, z)*failing.power(x, y, z);
// The camcorder's own light: on by itself in the dark, and at once with something after them. Deep water is dark however bright the pool
// (as in the world shader), and the white of the baths' way out is not.
function updateLamp(dt, playing) {
  if (playing) {
    let level = brightness(chunks, player.x, player.y, player.z, player.yaw, powered);
    if (level !== null && player.under) level *= Math.exp(-.2*Math.max(0, player.waterLevel - player.eyeY() - 2.5));
    if (level !== null) level *= 1 - ballpit.dark;   // (it is dark under balls)
    if (white.milk > .05) level = 1;
    if (lamp.advance(dt, level, monster.chasing)) audio.lamp(lamp.on);
  }
  const p = camera.position, u = worldMat.uniforms;
  const up = beam.up.set(0, .07, 0).applyQuaternion(camera.quaternion);
  u.uLamp.value.set(p.x + up.x, p.y + up.y, p.z + up.z, LAMP.power*lamp.glow*(1 + (LAMP.run - 1)*lamp.wide)); u.uLampWide.value = lamp.wide;
  camera.getWorldDirection(u.uLampDir.value);
}

// every known exit within two regions, nearest first (for the debug tools)
function exitsAround() {
  const out = [];
  for (const e of exitCache.values()) if (e) out.push(e);
  return out.sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z));
}

function updateFlicker(dt) {
  flick.next -= dt;
  if (flick.burst > 0) {
    flick.burst -= dt; flick.tog -= dt;
    if (flick.tog <= 0) { flick.v = flick.v > 0.5 ? (Math.random() < 0.7 ? 0.02 : 0.3) : 1; flick.tog = 0.025 + Math.random() * 0.1; }
    if (flick.burst <= 0) flick.v = Math.random() < 0.15 ? 0.02 : 1;
  } else if (flick.next <= 0) { flick.burst = 0.12 + Math.random() * 0.9; flick.next = flick.burst + 0.3 + Math.random() * 3.2; if (flick.v < 0.5) flick.v = 1; }
}

// what happens now and then: the light it takes away goes to the shaders, what is heard of it to audio.js
const clear = (x, y, z) => monster.clear(camera.position.x, camera.position.y, camera.position.z, x, y, z);
function updateHappenings(dt, exitDist, quiet) {
  const h = happenings, was = h.name, p = player;
  h.update(dt, {
    chunks, p, eye: camera.position, yaw: p.yaw, clear, toys, skittles, water, exitDist, music: sense.music, hum: sense.lightAmt,
    chase: monster.chasing || monster.state === 'spot' || monster.panic > .05, free: monster.state === 'none',
    calm: !quiet && p.grounded && !p.swimming && !p.climber.on && !p.getup.on && !p.pit.under && !p.slide.on && !p.ride.on && !p.opening,
  });
  if (h.name !== was && h.on) { try { localStorage.setItem('liminal-fable-lately', JSON.stringify(h.memory)); } catch (e) { /* private window */ } }
  for (const ev of h.events) heardAt(ev);
}
// the lamps that fail while something is after them, or the whole building at once (failing.js)
function updateFailing(dt, live) {
  const f = failing, C = CIRCUIT;
  f.update(live ? dt : 0, { chunks, p: player, chase: monster.chasing });
  for (const ev of f.events) if (ev.x === undefined) audio.breakers(ev.type === 'back'); else heardAt(ev);
  f.lamps.forEach((l, k) => C.uFail.value[k].set(...l)); C.uFailWide.value.set(...f.wide); worldMat.uniforms.uRoof.value = 1 - f.all;
  if (f.all) { C.uOutBox.value.set(-1e6, -1e6, 1e6, 1e6); C.uOutRun.value.set(1, 0, -1e6, 1e6); C.uOutAir.value.set(-1e4, 1e4, 1, f.all); }
}
// something that is heard once, from where it is
function heardAt(ev) { const r = rel(ev.x, ev.z); audio.rooms.event(ev, Math.hypot(r.d, ev.y - camera.position.y), r.way, clear(ev.x, ev.y, ev.z)); }
// a sound with a place, as audio.js wants it: how far, which way, and whether there is a wall between
const placed = (q, open = q.open) => { const r = rel(q.x, q.z); return { ...q, d: Math.hypot(r.d, q.y - camera.position.y), way: r.way, open }; };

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
      else { const a = Math.max(0, 1 - d / 9); amt += a * a * powered(L[k], L[k + 1], L[k + 2]); }
    }
  }
  // water falling into water: the loudest there is about, how loud, and where
  let loud = 0;
  sense.pour = null;
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const f = chunks.get(chunks.pbi + di, chunks.pbj + dj)?.falls;
    if (f) for (let k = 0; k < f.length; k += FALL_FLOATS) {
      const out = landing(f, k), mid = f[k + 3] / 2, x = f[k] + (f[k + 2] ? mid : 0) + f[k + 4] * out, z = f[k + 1] + (f[k + 2] ? 0 : mid) + f[k + 5] * out;
      const h = f[k + 6] - f[k + 7], d = Math.hypot(x - player.x, z - player.z, 1.4 * (f[k + 7] - player.y - 1.6));
      if (d > 26) continue;
      const v = Math.min(1.2, Math.sqrt(f[k + 3] * h) / 3) * (1 - d / 26) ** 2 / (1 + d * .09);
      if (v > loud) { loud = v; sense.pour = { x, z, y: f[k + 7], v, h, d }; }
    }
  }
  sense.lightAmt = Math.min(1, amt * 0.8);
  sense.flickNear = fn;
  // how much water, and how much of the floor the level's music plays over (the mall's hallways), is around
  const mf = LEVELS[state.level].music;
  let wet = 0, tot = 0, mus = 0;
  const gx = Math.floor(player.x / CELL), gz = Math.floor(player.z / CELL);
  for (let dz = -10; dz <= 10; dz += 2) for (let dx = -10; dx <= 10; dx += 2) {
    const c = chunks.cell(gx + dx, gz + dz, player.y);
    if (!c) continue;
    tot++;
    if (c.wat[chunks.ci] > c.F[chunks.ci] && c.F[chunks.ci] < 5000) wet++;
    if (mf && c.F[chunks.ci] < 5000 && mf.includes(c.fm[chunks.ci])) mus++;
  }
  sense.waterNear = tot ? Math.min(1, (wet / tot) * 2.2) : 0;
  sense.music = tot ? Math.min(1, (mus / tot) * 1.6) : 0;
  sense.roomH = Math.min(12, player.roomH);
  // (an atrium's floor is not one it plays over, but it is all speakers up there)
  sense.rooms = listen(chunks, player, LEVELS[state.level].hears, (...a) => monster.clear(...a));
  if (sense.rooms.atrium) sense.music = Math.max(sense.music, .72*sense.rooms.atrium.v);
}

// what the floor they are on sounds like
function surfaceKind(surface = player.surface, depth = player.waterDepth) {
  if (player.pit.depth > .1) return 'balls';
  if (depth > 0.03) return 'water';
  return SURFACES[state.level].underfoot[surface] || 'hard';
}
// ... and what there is about the place where it comes down (footsteps.js)
const around = (ev) => ({ room: sense.roomH, puddle: puddle(ev.x ?? player.x, ev.z ?? player.z, sense.waterNear) });

// What the player's body does (its `events`), as it is heard
const HEARD = {
  step: (ev) => { audio.step(surfaceKind(ev.surface, ev.depth), ev.run, ev.left, ev.depth, ev.force, around(ev)); if (ev.soggy) audio.soaked.shoe(ev.soggy, ev.left, ev.run); },
  jump: (ev) => audio.step(surfaceKind(), ev.run, true, player.waterDepth, ev.hop ? .45 : .72, around(ev)),
  setDown: (ev) => audio.setDown(ev.bare),
  pickUp: (ev) => audio.pickUp(ev),
  crouch: (ev) => audio.crouch(surfaceKind(), ev.calm),
  sigh: () => audio.sigh(),
  kick: () => audio.kick(),
  land: (ev) => { const kind = surfaceKind(); audio.land(kind === 'water' ? ev.v * 0.35 : ev.v, kind, around(ev)); },
  splash: (ev) => audio.splash(ev.v),
  swimIn: (ev) => audio.slipIn(ev.v),
  stroke: (ev) => audio.stroke(ev.v, ev.left),
  tread: () => audio.tread(),
  breath: (ev) => audio.breath(ev.hard),
  surface: (ev) => audio.surface(ev.held),
  climb: (ev) => audio.soaked.out(ev.dry ? 1 : .7, ev.dry ? 'edge' : 'shelf'),
  haul: (ev) => audio.soaked.out(ev.v ?? 1, ev.way || 'ladder'),
  drain: (ev) => audio.soaked.drain(ev.v),
  reach: (ev) => audio.reach(ev.v),
  effort: (ev) => audio.effort(ev.v),
  edge: (ev) => audio.edge(ev.v, ev.left, surfaceKind(ev.surface, 0)),
  toe: (ev) => audio.toe(ev.v, ev.left, surfaceKind(ev.surface, 0)),
  drag: (ev) => audio.drag(ev.v),
  grab: (ev) => ev.steel ? audio.rung(1.5 * ev.v, ev.left) : audio.grab(ev.v),
  hold: (ev) => ev.steel ? audio.rung(ev.v, ev.left) : audio.hold(ev.v, ev.left, ev.grip),
  scuff: (ev) => ev.steel ? audio.rungFoot(ev.v, ev.left) : audio.scuff(ev.v, ev.left, ev.grip),
  slip: (ev) => audio.slip(ev.v, ev.left, ev.steel),
  mantle: () => audio.overEdge(),
  knee: (ev) => ev.quiet ? audio.kneel(ev.v, surfaceKind(ev.surface, 0)) : audio.knee(ev.v),
  letGo: (ev) => ev.steel ? audio.rung(.8 * ev.v, true, true) : audio.letGo(ev.v),
  ballsIn: (ev) => { audio.ballsIn(ev.v); toys.spill(ev.x, ev.level, ev.z, ev.v, ballpit.mix); },
  bottom: (ev) => audio.bottom(ev.v),
  ballsUp: () => audio.surface(1),
  ballsOut: () => audio.ballsOut(),
  heave: (ev) => audio.heave(ev.v, ev.left),
  slideIn: (ev) => audio.slideIn(ev.tube),
  seam: (ev) => audio.seam(ev.v),
  slideOut: (ev) => audio.slideOut(ev.v),
  dive: (ev) => audio.dive(ev.v),
  bubbles: (ev) => audio.bubbles(ev.n, ev.deep),
  belt: (ev) => audio.onBelt(ev.v, ev.on, ev.walk),
  lieDown: () => audio.lieDown(),
  getUp: () => audio.getUp(),
  flaps: () => audio.flaps(),
};

function finish() {
  state.mode = 'ending';
  state.white = 1; state.fade = 1; state.fadeTo = 1;
  audio.end(!!LEVELS[state.level].exit.boards); voice.hush(); monster.remove(); ahead.drop();
  if (document.exitPointerLock) document.exitPointerLock();
  ending.begin('end', { played: state.played, start: osd.start, frames: keeping.frames });
}

// ---------------------------------------------------------------- the thing
// how far off (x, z) is, and which way: the yaw of somebody looking there (audio.js knows how they stand to it)
function rel(x, z) {
  const dx = x - camera.position.x, dz = z - camera.position.z;
  return { d: Math.hypot(dx, dz), way: Math.atan2(-dx, -dz) };
}
function monsterEvents() {
  for (const ev of monster.events) {
    if (ev.type === 'catch') { caught(); continue; }
    if (ev.type === 'tick') {
      const r = rel(ev.x, ev.z);
      voice.tick({ way: r.way, off: Math.min(1, r.d / 3) }, Math.max(0, 1 - r.d / 24), ev.v, ev.heavy, ev.wet);
    } else if (ev.type === 'seen') { voice.scream(1, 1.2, rel(monster.x, monster.z)); handheld.flinch(1); fear.jolt = Math.max(fear.jolt, 0.45); }
    else if (ev.type === 'wake') { const r = rel(ev.x, ev.z); voice.wake(r); }
    else if (ev.type === 'gone') voice.hush();   // it gave up while you were not looking: it is just not there any more
  }
}
// It has you: the camera is wrenched round to it, it screams, and CAUGHT seconds later
// there is no more footage.
function caught() {
  if (state.mode !== 'play') return;   // (the water had you first)
  state.mode = 'caught'; state.caughtT = 0;
  audio.quietHands();
  const dx = monster.x - player.x, dz = monster.z - player.z;
  player.yaw = Math.atan2(-dx, -dz);
  player.pitch = Math.max(-1.2, Math.min(1.2, Math.atan2(monster.by - player.eyeY(), Math.hypot(dx, dz))));
  voice.kill(CAUGHT + 0.05);   // its own scream, dry and close: it is over before the tape stops
}
function die() {
  state.mode = 'dead';
  audio.cut(); voice.hush(); monster.remove();
  let n = 1;
  try { n = (+localStorage.getItem('liminal-fable-tapes') || 0) + 1; localStorage.setItem('liminal-fable-tapes', n); } catch (e) { /* private window */ }
  ending.begin('catch', { played: state.played, number: n });
  if (document.exitPointerLock) document.exitPointerLock();
  // (the next tape is found and wound to its beginning while they read the card)
  if (!params.has('seed')) SEED = newSeed();
  another = loadLevel(state.level, null, beginning('next'));   // (from the level it stopped on)
}
// a tape from its beginning, in another world: from where it stopped, or from the first one
function fresh(loaded) {
  ending.stop();
  osd.seed(SEED);   // another tape, another night
  Object.assign(state, { mode: DEBUG ? 'play' : 'menu', menuAt: wall(), white: 0, fade: 1, fadeTo: 1, played: 0, loose: false, switching: false, arriving: false });
  for (const k in keys) keys[k] = false;
  touch.release();
  if (DEBUG) osd.say('PLAY');
  audio.restore(); if (!DEBUG) audio.suspend(true);
  enter();   // the click is a gesture, so the mouse can be taken straight back
  loaded().then(() => { state.fadeTo = 0; state.fadeRate = player.opening ? 4 : 0.5; });
}
// the next tape after a catch: found while the card is read
function restart() {
  if (state.mode === 'dead') fresh(() => another);
}
// ... and after the end of it all, the first one again
function begin() {
  if (state.mode !== 'ending') return;
  if (!params.has('seed')) SEED = newSeed();
  keeping.reset(); monster.enabled = params.get('monster') !== '0';
  fresh(() => loadLevel(ORDER[0], null, beginning('first')));
}
// a key, a click or a tap where a tape has ended (not at once: the hand may have been busy). False: it is not that
function again() {
  if (state.mode !== 'dead' && state.mode !== 'ending') return false;
  if (ending.ready) { if (state.mode === 'dead') restart(); else begin(); }
  return true;
}
// where a tape has ended there is no camcorder any more and nothing to see but what the deck makes of it
function deckFrame(dt, raw, now) {
  prepare();
  if (state.mode === 'dead' && !state.loading) chunks.update(player.x, player.z, player.y);
  post.deck(ending.picture);
  aside('the deck', () => osd.end(ending.words));
  if (stats) aside('stats', () => stats.frame(now));
}

// ---------------------------------------------------------------- frame
let last = 1000 * wall();
const CUE = 4;                  // s the picture of another place goes on filling in, paused, before it is a still
const SOON = 80, LATER = 120;   // how near a way out the next level is made ready, and how far from any it is let go of (m)
let heard = null;               // what audio.js was last told
function prepare() {
  ahead.step(!chunks.inflight);
  // (paused on the way there it is made ready, and they get there afterwards)
  if (waiting && ahead.ready && (!paused() || state.winding)) { const go = waiting; waiting = null; go(); }
}
// a frame of footage: the operator moves, and is heard
function play(dt) {
  if (!state.played && player.opening) post.track(.45 + .4*Math.random(), 40 + 60*Math.random(), 1);   // the heads finding the start of a recording
  state.played += dt; stand(dt);
  player.boost += ((monster.chasing ? TUNE.playerBoost : 1) - player.boost) * Math.min(1, dt * 4);   // fear is fast
  if (dev?.noclip) {
    handheld.aim.advance(dt, player);
    dev.fly(dt, keys);
  } else {
    // (on a touch screen: the arrows, running, jumps taken by themselves, but none over a gap by a way out)
    const input = touch.on ? touch.input(player, keys, state.exitD < 30) : keys;
    player.update(dt, input, monster.threat ** 2 * .011 + fear.jolt ** 2 * .09 + .06 * boarding.shake);
  }
  keys.jumpPressed = false;
  aside('water', () => water.update(dt, player, .12 + sense.lightAmt + .3*lamp.glow));
  aside('toys', () => { toys.update(dt, player); for (const ev of toys.events) if (ev.type === 'tock') audio.tock(ev.v); else audio.squeak(ev.v); });
  aside('skittles', () => { skittles.update(dt, player); for (const ev of skittles.events) heardAt(ev); });
  aside('loose things', () => { loose.update(dt, player, monster); for (const ev of loose.events) heardAt(ev); });
  aside('cargo', () => cargo.update(dt, footage.time, player));
  if (LEVELS[state.level].exit.boards) board(dt);
  for (const ev of player.events) aside('the body, heard', () => HEARD[ev.type]?.(ev));
}
// aboard (boarding.js): what happens there reaches the body, the sound and the light
function board(dt) {
  const b = boarding;
  b.update(dt, nearestExit().e, player, chunks);
  for (const ev of b.events) {
    audio.boarded(ev, ev.x === undefined ? null : rel(ev.x, ev.z));
    // (whatever was after them: the door shuts it out, or it is not there any more when the lights come back)
    if (monster.active && (ev.type === 'relay' || (ev.type === 'latch' && monster.x < ev.x))) { monster.remove(); voice.hush(); }
    if (player.deck) player.deck.jolt += ev.type === 'joint' ? .3 * ev.v : ev.type === 'off' && ev.size > .3 ? .5 * ev.size * Math.exp(-Math.abs(ev.z - player.z) / 9) : 0;
  }
  if (!b.on) { player.deck = null; return; }
  const d = player.deck || (player.deck = { push: 0, tilt: 0, jolt: 0 });
  d.push = 11 * b.tilt; d.tilt = b.tilt;
}
// Every exit is a place you go through; the screen fades with how far through you are, then you are somewhere else.
// Returns the nearest (e), how far it is (d), and that fade.
function wayOut() {
  if (!logic || state.loading) return { e: null, d: 1e9, fade: 0 };
  let ex = nearestExit();
  state.exitD = ex.d;
  // (in a slide that has no end nothing goes dark. They are through as soon as they are far enough down it and the next level is there: arrival.js)
  const tube = !!player.slide.on?.endless;
  const pr = tube ? { fade: 0, white: false, done: player.slide.deep(player) && ahead.ready } : boarding.on ? { fade: boarding.fade, white: boarding.fade > 0, done: boarding.done } : onFloor(floorAt(player.y)).exitProgress(ex.e, player.x, player.y, player.z);
  if (!state.arriving && state.mode !== 'ending') state.white = pr.white ? 1 : 0;
  const to = nextLevel(state.level);
  if (to !== null && state.mode === 'play' && !state.switching) {   // on the way out? then have the next one ready
    if (ex.d < SOON || pr.fade > 0) { ahead.want(to, SEED); ahead.hurry = pr.fade > 0 || tube; } else if (ex.d > LATER) ahead.drop();
  }
  if (pr.done && state.mode === 'play' && !state.switching) {
    if (to === null) finish();
    else {
      const white = pr.white;
      state.switching = true; if (!tube) state.fade = state.fadeTo = 1; state.white = white ? 1 : 0; state.arriving = white;
      loadLevel(to, { yaw: player.yaw, pitch: player.pitch }, null, passage()).then(() => { state.switching = false; state.fadeTo = 0; state.fadeRate = LEVELS[state.level].arrive ?? 0.45; });
      if (!state.loading) ex = nearestExit();   // (they are there)
    }
  }
  return { ...ex, fade: pr.fade };
}
function holdCamera(dt, playing) {
  // a wider lens when running for your life, and it shakes when the thing is close (and
  // hard, for a moment, when a pause is torn away)
  const fovT = LENS.fov + monster.panic * (3 + (player.speed > 4 ? 4 : 0));
  fear.fov += (fovT - fear.fov) * Math.min(1, dt * 4);
  if (Math.abs(camera.fov - fear.fov) > 0.02) { camera.fov = fear.fov; camera.updateProjectionMatrix(); }
  if (state.mode === 'play') fear.jolt = Math.max(0, fear.jolt - dt * 1.6);
  if (dev?.noclip) {
    audio.quietHands();
    camera.position.set(player.x, player.eyeY(), player.z);
    camera.rotation.set(player.pitch, player.yaw, 0);
  } else if (state.mode === 'caught') {
    handheld.release(dt, player);
    handheld.view(camera);
  } else if (playing) {
    handheld.view(camera);
    audio.handling(dt, handheld, player);
  }
}
// The haze there is where they are: on a level with an underground (`below` in LOOK) another one down there
const mixed = { fogCol: [0, 0, 0], clear: [0, 0, 0], fogDen: 0 }, deepClear = new THREE.Color(), ends = new THREE.Vector3();
const sunk = (b) => { const t = Math.max(0, Math.min(1, (player.y - b.y0) / (b.y1 - b.y0))); return t * t * (3 - 2 * t); };
function air(look, dt) {
  const b = look.below;
  if (look.vast && !state.loading) {
    const l = chunks.haze.far(dt, chunks, player.x, player.eyeY(), player.z);
    if (l === null) ends.set(...look.clear); else ends.set(...look.fogCol).multiplyScalar(.012 + .46 * l ** 1.6);
    const to = worldMat.uniforms.uFarCol.value; to.lerp(ends, Math.min(1, 2 * dt)); renderer.setClearColor(deepClear.setRGB(to.x, to.y, to.z), 1);
  }
  if (!b || state.loading) return look;
  const k = sunk(b);
  for (let i = 0; i < 3; i++) { mixed.fogCol[i] = look.fogCol[i] + (b.fogCol[i] - look.fogCol[i]) * k; mixed.clear[i] = look.clear[i] + (b.clear[i] - look.clear[i]) * k; }
  mixed.fogDen = look.fogDen + (b.fogDen - look.fogDen) * k;
  worldMat.uniforms.uFarCol.value.set(...mixed.clear); renderer.setClearColor(deepClear.setRGB(...mixed.clear), 1);
  return mixed;
}
// They see as far as the level allows, or as everything is there. That second can move by tens of metres at once, back and forth
// (another floor of the sports centre is wanted from further off once they are near it); how far they see never does
function sight(dt) {
  const range = worldMat.uniforms.uFar.value, there = Math.min(chunks.sight, Math.max(2, chunks.horizon - 1)), off = there - range.y;
  const far = range.y + (off < 0 ? off * Math.min(1, 1.2 * dt) : Math.min(range.y < 60 ? 24 * dt : (3 + .25 * off) * dt, off));
  range.set(FAR[0] * far / FAR[1], far);
}
const tint = new THREE.Vector3();
// what they look through: haze or water, how far there is a world, and what is on the lens
function updateAir(dt) {
  const under = player.under && !state.loading, look = air(LOOK[state.level], dt);
  const u = worldMat.uniforms, k = Math.min(1, dt * 10);
  u.uFogDen.value += ((under ? 0.16 : look.fogDen) - u.uFogDen.value) * k;
  // under water the murk is lit from above: the deeper you are, the darker it is
  const murk = under ? Math.exp(-Math.max(0, player.waterLevel - player.eyeY() - 2) * 0.13) : 1;
  // (colour and thickness go over together: neither is ever seen with the other's)
  if (under) tint.set(0.12 * murk, 0.5 * murk, 0.55 * murk); else tint.set(...look.fogCol);
  u.uFogCol.value.lerp(tint, k);
  // (with the whole building dark, so is what is too far off to be seen)
  const h = LOOK[state.level].horizon, far = 1 - .96 * failing.all;
  u.uHorizon.value.set(h[0] * far, h[1] * far, h[2] * far);
  if (failing.whole && !look.vast && !state.loading) { const c = u.uFarCol.value.set(...look.clear).multiplyScalar(far); renderer.setClearColor(deepClear.setRGB(c.x, c.y, c.z), 1); }
  sight(dt);
  grading(dt);
  if (dev && dev.noclip) dev.fog(u, FAR);
  chunks.haze.flush(renderer);
  const pu = post.final.uniforms;
  pu.uWet.value = under ? 0 : player.lensWet;
  pu.uWash.value = water.wash;
  pu.uUnder.value += ((under ? 1 : 0) - pu.uUnder.value) * Math.min(1, dt * 12);
}
// what a chase does to the picture and the tape
function updateFear(dt, playing) {
  // the picture goes in and out while it hunts, in slow uneven waves; never so dark that the lamp is no use
  fear.wave += dt * (0.8 + 0.7 * monster.threat);
  const wave = 0.5 + 0.5 * Math.sin(fear.wave * 2.1 + Math.sin(fear.wave * 0.77) * 2.0) * Math.sin(fear.wave * 0.53 + 1.3);
  const dim = monster.panic * (0.1 + 0.24 * wave * wave);
  post.final.uniforms.uFear.value.set(monster.panic, state.mode === 'caught' ? 0.3 : dim);
  // and the camcorder, run with and knocked about, keeps losing lock: the tape breaks up, and its
  // sound cuts out (post.js `breaks`, recording.js); never once the chase is over or you are caught
  post.fear = playing && monster.chasing ? monster.panic : 0;
  // the darkness the thing carries (it outlasts the body for a moment)
  const dk = worldMat.uniforms.uDark.value, a = monster.aura;
  dk.set(monster.auraPos.x, monster.auraPos.y, monster.auraPos.z, a);
  worldMat.uniforms.uDarkR.value = TUNE.aura;
  const ft = worldMat.uniforms.uFeet.value;
  for (let k = 0; k < ft.length; k++) ft[k].copy(monster.legs[k].foot);
}
function updateSound(dt, ex, playing) {
  audio.turn(camera.rotation.y);
  if (audio.ctx && logic && !state.loading) {
    const { e } = ex, at = e && soundsFrom(e), source = e ? rel(at.x, at.z) : { way: 0 };   // (there can be none for a long way round)
    const depth = e && LEVELS[state.level].exit.deep ? Math.max(0, e.base - player.y) : 0;   // (down the pit, down to the light)
    audio.update(dt, heard = {
      exitDist: Math.max(0, ex.d - depth * 0.5),
      exitWay: source.way,
      down: e?.run ? Math.max(0, Math.min(1, (e.base - player.y) / SINK)) : 0,   // (how far down the escalator)
      lightAmt: sense.lightAmt, flickNear: sense.flickNear, flick: flick.v, waterNear: sense.waterNear, pour: sense.pour ? { v: sense.pour.v, h: sense.pour.h, d: sense.pour.d, way: rel(sense.pour.x, sense.pour.z).way } : null, music: sense.music,
      rooms: sense.rooms && !failing.all && Object.fromEntries(Object.entries(sense.rooms).map(([k, q]) => [k, placed(q)])),
      what: happenings.sound && placed(happenings.sound, clear(happenings.sound.x, happenings.sound.y, happenings.sound.z)),
      chase: monster.chasing, below: LOOK[state.level].below ? sunk(LOOK[state.level].below) : 0,
      board: e?.cells ? { in: Math.max(0, Math.min(1, player.y > -2 && player.z < e.end && Math.abs(player.x - e.aisle) < 10 ? (player.z - e.z) / 18 : 0)), ...boarding.sound } : null,
      hush: monster.staring || failing.all ? 1 : happenings.hush, pa: happenings.pa, held: !!happenings.on,
      under: player.under, swim: player.swimming, buried: ballpit.dark, slide: player.slide.on ? player.slide.v : 0, tube: player.slide.tube, brake: player.slide.braking, wade: player.pit.depth > .1 ? player.pit.depth * player.speed : 0, fall: player.grounded || player.slide.on ? 0 : Math.max(0, -player.vy), roomH: sense.roomH,
      shaft: (LEVELS[state.level].exit.shaft && ex.fade > 0) || player.y > state.bore ? 1 : 0,   // (down the pit; and out of the dark at the end of it)
    });
  }
  if (state.way && heard) {   // (still on the way there: it only goes on)
    onTheWay(dt, state.way);
    audio.update(dt, { ...heard, shaft: 1, ...state.way });
  }
  const r = monster.active ? rel(monster.x, monster.z) : { d: 99, way: 0 };
  voice.update(dt, { on: monster.chasing && !monster.camping && playing, camp: monster.camping && playing, dist: r.d, way: r.way, los: monster.los });
  audio.pant(dt, monster.panic, monster.threat, handheld.effort, playing && !player.under && !player.swimming);
}
// the words on the picture: the deck's, which are not on the tape
function updateDeck(raw, still) {
  // the deck's page of controls: before the tape first plays, and a moment into a pause; the
  // word that starts it blinks once it can
  const page = state.mode === 'boot' || (state.mode === 'menu' && wall() - state.menuAt > .4) ? (touch.on ? 'touch' : 'keys') : null;
  const blink = page && state.mode === 'menu' && wall() % 1.3 < .9;
  osd.update(raw, state.played, still, {
    page, go: blink ? (touch.on ? 'TAP' : 'CLICK') : null,
    pad: touch.on && state.mode === 'play' ? touch.pad : null,
    mark: touch.on && state.mode === 'play',
    next: nextLevel(state.level) !== null,
  });
}

// Paused: the machine goes on with what it has to fetch, and the deck with its one picture. (The rest of `frame` is the footage, and is not even asked)
function hold(raw, now) {
  prepare();
  if (!state.loading) chunks.update(player.x, player.z, player.y);
  aside('the deck', () => updateDeck(raw, true));
  post.still(raw);
  if (stats) aside('stats', () => stats.frame(now));
}
function frame(now) {
  requestAnimationFrame(frame);
  if (!pace.due(now) && !DEBUG) return;   // (a screen that shows 120 pictures a second gets 60, evenly)
  const began = 1000 * wall(), raw = Math.max(0, now - last) / 1000;
  last = now;
  audio.watch();
  const still = paused();   // the deck shows a still frame under a bar of noise. Nothing below is for the deck, but what `hold` does
  footage.running = !still;
  if (still && wall() > state.cue && !dev?.clean) { hold(raw, now); return; }
  const dt = footage.advance(raw);
  ending.update(dt);
  for (const ev of ending.events) aside('the deck, heard', () => audio.deckDoes(ev));
  if (ending.deck) { deckFrame(dt, raw, now); return; }
  if (!DEBUG && pace.step(state.loading || state.switching || document.hidden || still, state.mode === 'play')) post.setScale(pace.scale);

  const playing = !state.loading && state.mode === 'play';
  if (playing) play(dt);
  if (!state.loading) chunks.update(player.x, player.z, player.y);

  const ex = wayOut();
  prepare();
  updateWhite(dt, ex.e);
  updatePit(ex.e);
  holdCamera(dt, playing);
  if (playing) aside('balls', () => ballpit.update(dt, player, camera));
  // Sight tests and reflections use the pose we are about to draw.
  camera.updateMatrixWorld();
  aside('lamp', () => updateLamp(dt, playing));

  // (neither happens while a level is changing, and both wait while a debugger flies about)
  const live = playing && logic && !dev?.noclip, quiet = state.switching || state.arriving || state.fade > .3 || ex.fade > 0 || player.frozen || boarding.on || !!player.slide.on?.endless;
  if (live) aside('happenings', () => updateHappenings(dt, ex.d, quiet));
  CIRCUIT.uOutBox.value.set(...happenings.out.box); CIRCUIT.uOutRun.value.set(...happenings.out.run); CIRCUIT.uOutAir.value.set(...happenings.out.air); CIRCUIT.uBoards.value = happenings.flutter;
  updateFailing(dt, live);
  if (boarding.on) { const z = player.z; CIRCUIT.uOutBox.value.set(player.x - 9, z - 50, player.x + 9, z + 50); CIRCUIT.uOutRun.value.set(1, 0, -1e5, 1e5); CIRCUIT.uOutAir.value.set(-1, 4, 2, boarding.dim); }   // (the cabin lights go down)

  // the thing does not turn up beside the way out
  if (live) {
    // (it can only be seen as far as you can see: not far, under water)
    monster.update(dt, { player, camera, quiet, noSpawn: ex.d < 30 || boarding.on || happenings.hold, fogDen: Math.max(LOOK[state.level].fogDen, worldMat.uniforms.uFogDen.value) });
    monsterEvents();
    if (!monster.chasing && state.loose && state.mode === 'play') {
      // the chase is over, and the mouse is still free: the pause that was refused happens now
      state.loose = false;
      if (document.pointerLockElement !== canvas) pause();
    }
  }
  if (state.mode === 'caught') {
    state.caughtT += raw;
    monster.lunge(dt, camera);
    if (state.caughtT >= CAUGHT) { die(); return; }
  }

  sense.timer -= dt;
  if (sense.timer <= 0 && !state.loading) { sense.timer = 0.2; aside('what is about', updateSense); }
  updateFlicker(dt);
  const tsec = footage.time;
  worldMat.uniforms.uTime.value = tsec;
  worldMat.uniforms.uFlick.value = flick.v;
  updateAir(dt);
  updateFear(dt, playing);
  if (!still) aside('sound', () => updateSound(dt, ex, playing));

  // fades
  state.fade += Math.sign(state.fadeTo - state.fade) * Math.min(Math.abs(state.fadeTo - state.fade), dt * state.fadeRate);
  if (state.arriving && state.fade <= 0) state.arriving = false;
  // Fade the recorded image before the clock, tape and deck.
  post.final.uniforms.uFade.value = (state.white ? 1 : -1) * Math.max(state.fade, ex.fade);

  aside('the deck', () => updateDeck(raw, still));
  post.paused = still;
  post.stir = playing && player.opening ? player.opening.stir : 0;
  // (inside a slide there is a wall all round, and the way on goes through it)
  if (!state.loading && !boarding.scene) chunks.look(camera, dev?.noclip ? Infinity : worldMat.uniforms.uFar.value.y, !dev?.noclip && !player.slide.on && !off.has('hide'));
  chunks.instances.crafted.step(renderer, state.loading);   // (in the aircraft too: the next level is made meanwhile)
  post.render(boarding.scene || scene, camera, tsec, dev?.clean ? dev.preview : null);
  if (playing && !boarding.on && state.fade < .02 && !(ex.fade > 0) && !player.opening) { const slot = keeping.due(dt, state.level); if (slot !== null) post.keep(slot); }
  if (!still) audio.record(dt, post.slip, post.fear, post.lost);
  if (dev && logic && !state.loading) dev.render(exitsAround());
  pace.spent(1000 * wall() - began);
  if (stats) aside('stats', () => stats.frame(now));
}

// ---------------------------------------------------------------- boot
// Every shader there is, compiled now and not when the first ball, leaf or leg comes into view.
{
  const all = new THREE.Scene(), one = new THREE.PlaneGeometry();
  for (const m of [worldMat, waterMat, ...chunks.instances.materials, chunks.ballMat(0), chunks.fallMat, boarding.wreck.material, boarding.wreck.bridgeMaterial]) all.add(new THREE.Mesh(one, m));
  renderer.setRenderTarget(ahead.target);
  renderer.compile(all, camera); renderer.compile(scene, camera);
  renderer.setRenderTarget(null);
}
loadLevel(START, null, kept?.x !== undefined ? null : beginning('first')).then(() => {
  if (kept) { state.played = kept.played; state.fade = 0; state.cue = wall() + CUE; }
  state.mode = 'menu';
  state.fadeTo = 0; state.fadeRate = 0.5;
  if (!DEBUG) audio.suspend(true);   // (not a sound before PLAY)
  if (DEBUG) { state.mode = 'play'; state.fade = 0; osd.say('PLAY'); }
  soon(() => { audio.build(); voice.ensure(); }, .05);   // (while they read the deck's page: the sound is there with the first tap)
});
if (params.get('stats') === '1') import('./stats.js').then(({ Stats }) => { stats = new Stats({ renderer, post, pace, chunks, loose, ahead, player, state, audio, voice, broken, seed: () => SEED, arch: () => chunks.get(chunks.pbi, chunks.pbj)?.zone?.arch }); });
requestAnimationFrame(frame);

// debug / test hook: jump to the nearest standable spot around a world position
function tp(x, z, yaw, pitch = 0, y = player.y) {
  const gx = Math.floor(x / CELL), gz = Math.floor(z / CELL);
  for (let rad = 0; rad < 40; rad++) for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dz)) !== rad) continue;
    let ok = true, f = null;
    for (let b = -1; b <= 1 && ok; b++) for (let a = -1; a <= 1; a++) {
      const c = chunks.cell(gx + dx + a, gz + dz + b, y);
      if (!c) return false;
      const ff = c.F[chunks.ci];
      if (ff > 5000 || c.C[chunks.ci] - ff < 2 || (f !== null && Math.abs(ff - f) > 0.01)) { ok = false; break; }
      f = ff;
    }
    if (ok) { water.reset(); player.spawn({ x: (gx + dx + 0.5) * CELL, z: (gz + dz + 0.5) * CELL, y: f, yaw: yaw ?? player.yaw, falling: false }); player.pitch = pitch; handheld.reset(player); post.cut(); return true; }
  }
  return false;
}
if (window.__DEVTOOLS) dev = new DevTools({ player, chunks, monster, camera, renderer, post, state, nextLevel, prevLevel, loadLevel, tp, seed: () => SEED });
window.__game = {
  state, ending, keeping, footage, player, handheld, chunks, audio, keys, touch, sense, monster, voice, TUNE, camera, renderer, scene, post, water, ballpit, toys, skittles, loose, cargo, boarding, canvas, osd, lamp, ahead, happenings, failing, broken,
  get logic() { return logic; }, get SEED() { return SEED; }, nearestExit, finish, tp, loadLevel,
  // put the thing `dist` metres ahead of (or behind) the player; it still has to be looked at
  summon: (dist, behind) => monster.summon({ player, camera }, dist, behind),
  pause, resume, restart, again,
};
