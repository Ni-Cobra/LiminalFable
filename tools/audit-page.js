// The room in which tools/audit.mjs looks at one prop after another: a corner of a level with a lamp in its ceiling, drawn by the game's own materials, props and camcorder.
// `audit.sheet({ name, w, d, h, seed, shape })` gives a contact sheet as a data URL; `audit.level(n)` changes whose floor and walls it stands on.
import * as THREE from 'three';
import { makeWorldMaterial, applyLook, LOOK } from '../src/materials.js';
import { instanceFactory } from '../src/instances.js';
import { CraftView } from '../src/crafted-view.js';
import { craft, isCrafted, put, boundsOf, WHOLE, CRAFTED } from '../src/crafted.js';
import { batch, INSTANCE_FLOATS } from '../src/details.js';
import { rotation } from '../src/props.js';
import { model } from '../src/models.js';
import { makeRng } from '../src/rng.js';
import { Post } from '../src/post.js';
import { Paints } from '../src/paints.js';
import { AirLight } from '../src/haze.js';
import { LENS } from '../src/handheld.js';

const W = 480, H = 360, PI = Math.PI, ROOM = 9; let HIGH = 2.7;   // (higher for what is)
const canvas = document.getElementById('c'); canvas.width = W; canvas.height = H;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, depth: false, preserveDrawingBuffer: true }); renderer.setSize(W, H, false);
renderer.getContext().getExtension('EXT_conservative_depth');
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(LENS.fov, W / H, .06, 260); camera.rotation.order = 'YXZ';
const post = new Post(renderer); post.setSize(W, H);
const world = makeWorldMaterial(), instances = instanceFactory(world.uniforms), view = new CraftView(scene, instances.crafted);
const preview = new THREE.ShaderMaterial({ uniforms: { tScene: { value: post.rtScene.texture } }, depthWrite: false, depthTest: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }', fragmentShader: 'uniform sampler2D tScene; varying vec2 vUv; void main(){ vec3 c = texture2D(tScene,vUv).rgb * 1.7; gl_FragColor = vec4(c/(1.+.55*c),1.); \n#include <colorspace_fragment>\n }' });

// the light: one lamp over the middle and a little to the front, and what the room throws back
const LAMP = [.9, 2.7, 1.3], TONE = [1, .93, .76];
let bright = 1;
const light = (x, y, z) => { const dx = LAMP[0] - x, dy = LAMP[1] - y, dz = LAMP[2] - z, q = dx * dx + dy * dy + dz * dz, l = (.2 + 1.9 / (1.4 + q)) * bright, r = Math.sqrt(q); return [l * TONE[0], l * TONE[1], l * TONE[2], 0, .62 * dx / r, .62 * Math.max(.3, dy / r), .62 * dz / r]; };

const FLOORS = { 0: [0, 2, 4], 1: [0, 1, 5], 2: [0, 2, 4], 3: [7, 6, 5], 5: [0, 11, 4] };
let room = null, paints = null, lamp = null, walls = false;
function build([floor, wall, ceil], z0) {
  if (room) { scene.remove(room); room.geometry.dispose(); }
  const pos = [], lig = [], inc = [], inf = [], idx = [];
  const quad = (o, u, v, n, m, code, info) => { for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const b = pos.length / 3; for (const [a, c] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const p = o.map((s, k) => s + u[k] * (i + a) / n + v[k] * (j + c) / m), l = light(...p); pos.push(...p); lig.push(...l.slice(0, 4)); inc.push(...l.slice(4).map((q) => Math.round(q * 127))); inf.push(code, ...info(p), -1e4); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); } };
  const R = ROOM;
  quad([-R, 0, z0], [0, 0, 2 * R], [2 * R, 0, 0], 40, 40, floor * 4, () => [100, 100]); quad([-R, HIGH, z0], [2 * R, 0, 0], [0, 0, 2 * R], 20, 20, ceil * 4, () => [100, 100]);
  quad([-R, 0, z0], [2 * R, 0, 0], [0, HIGH, 0], 40, 6, wall * 4 + 2, (p) => [p[1], 2]); quad([-R, 0, z0 + 2 * R], [0, 0, -2 * R], [0, HIGH, 0], 40, 6, wall * 4 + 1, (p) => [p[1], 2]); quad([R, 0, z0], [0, 0, 2 * R], [0, HIGH, 0], 40, 6, wall * 4 + 1, (p) => [p[1], 2]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aLight', new THREE.Float32BufferAttribute(lig, 4)); g.setAttribute('aIncident', new THREE.BufferAttribute(Int8Array.from(inc), 3, true)); g.setAttribute('aInfo', new THREE.Float32BufferAttribute(inf, 4)); g.setIndex(idx);
  room = new THREE.Mesh(g, world); room.frustumCulled = false; scene.add(room);
}
const air = new AirLight(world.uniforms);
let level = -1, wallAt = 0;
async function setLevel(n) {
  if (level === n) return; level = n;
  paints?.dispose(); paints = new Paints(renderer, n); while (!paints.done) { paints.paint(3); paints.upload(4); instances.crafted.step(renderer, true); await new Promise((r) => setTimeout(r, 4)); }
  while (!instances.crafted.done) { instances.crafted.step(renderer, true); await new Promise((r) => setTimeout(r, 4)); }
  const k = LOOK[n]; applyLook(n, world, paints); renderer.setClearColor(new THREE.Color(...k.clear), 1);
  const F = post.final.uniforms; F.uNoise.value = k.noise; F.uTint.value.set(...k.tint); F.uExposure.value = k.exposure; F.uBloom.value = k.bloom;
  const cells = 48 * 48; air.begin(null, []); for (const i of [-1, 0]) for (const j of [-1, 0]) air.add({ bi: i, bj: j, F: new Float32Array(cells), C: new Float32Array(cells).fill(HIGH), lit: new Uint8Array(cells).fill(110) }); air.flush(renderer);
}

// what `model` asks for, as the worker would have it (details.js)
const linear = (c) => [c >> 16, c >> 8 & 255, c & 255].map((v) => (v / 255) ** 2.2);
let things = [];
function place(list) {
  for (const m of things) { scene.remove(m); m.geometry.dispose(); } things = [];
  const sets = [[], [], [], [], [], []], props = [], crafts = [];
  for (const { name, w, d, h, seed, shape, key, at = [0, 0, 0], yaw = 0 } of list) {
    const co = Math.cos(yaw), si = Math.sin(yaw), l = light(at[0], .6, at[2]), full = [...l, at[1]];
    const emit = (x, y, z, W, H, D, c, mat = 0, turn = 0, pitch = 0, round = false, local) => {
      const p = [at[0] + co * x + si * z, at[1] + y, at[2] + co * z - si * x], q = local ? mul(rotation(yaw), local) : rotation(yaw + turn, pitch);
      if (round === WHOLE) { let k = crafts.indexOf(mat); if (k < 0) k = crafts.push(mat) - 1; props.push(...p, ...q, W, k, ...linear(c), ...linear(H), D, ...light(p[0], .6, p[2]), at[1], 0, 0, 0, q[0] ** 2 + q[2] ** 2 < 1e-6 && Math.abs(y) < .02 ? 1 : 0); return; }
      const S = mat === 5 || mat === 8 || mat === 9 || mat === 27 ? 2 : mat === 6 ? 3 : round === 2 ? 5 : round ? 1 : 0;
      sets[S].push(...p, W, H, D, ...q, ...linear(c), mat, ...full);
    };
    // (a row of parts, with a shape asked for by name: that one of them, whole)
    if (key) { const r = makeRng(seed), [a = 0xffffff, b = 0xffffff] = CRAFTED[name].dress?.(r, shape) || []; emit(0, 0, 0, 1, b, r(), a, key, 0, 0, WHOLE); }
    else model(name, w, d, h, makeRng(seed), emit);
  }
  const ball = new THREE.Sphere(new THREE.Vector3(), 20);
  sets.forEach((s, k) => { if (!s.length) return; const counts = [], m = instances(batch(s, counts), k, ball, counts[0], null); m.geometry.instanceCount = counts[0][0]; if (k < 1 || k === 1) m.geometry.setDrawRange(...m.geometry.userData.ranges[0]); if (k === 0) m.material = instances.materials[0]; m.frustumCulled = false; scene.add(m); things.push(m); });
  view.remove(block); block = { props: Float32Array.from(props), crafts }; const news = []; view.add(block, (key) => news.push(key)); for (const key of news) view.arrive(craft(key));
  do instances.crafted.step(renderer, true); while (instances.crafted.jobs.length);
}
let block = { props: [] };
const mul = ([x, y, z, w], [a, b, c, d]) => [w * a + x * d + y * c - z * b, w * b - x * c + y * d + z * a, w * c + x * b - y * a + z * d, w * d - x * a - y * b - z * c];

for (const v of [...world.uniforms.uGlow.value, world.uniforms.uOutAir.value, ...world.uniforms.uFail.value, world.uniforms.uFailWide.value, world.uniforms.uPit.value]) v.set(0, 0, 0, 0);   // (no way out in here, and nothing that fails)
let time = 10;
// one picture: from `eye` towards `to`; tape: as it comes off the tape, or clean; dark: with nothing but the camcorder's lamp
function shoot(eye, to, { tape = false, fov = LENS.fov, dark = false, lod = null } = {}) {   // (lod: that level of detail, however near it is)
  camera.position.set(...eye); camera.lookAt(...to); camera.fov = fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  const u = world.uniforms; u.uLamp.value.set(eye[0], eye[1] + .06, eye[2], dark ? 2 : 0); camera.getWorldDirection(u.uLampDir.value); u.uFlick.value = 1;
  view.only = lod; view.look(camera, [block]);
  post.cut();
  if (!tape) { post.render(scene, camera, time, preview); return; }
  for (let i = 0; i < 6; i++) { time += .2; post.render(scene, camera, time); }
}
function boundsFor(list) {
  const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; const D = block.props;
  const grow = (p) => { for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], p[k]); b[k + 3] = Math.max(b[k + 3], p[k]); } };
  for (let i = 0; i < D.length; i += 28) { const m = view.models.get(block.crafts[D[i + 8]]), s = m.ready ? m.real : boundsOf(m.key); for (let c = 0; c < 8; c++) { const p = [s[c & 1 ? 3 : 0], s[c & 2 ? 4 : 1], s[c & 4 ? 5 : 2]], [x, y, z, w] = D.subarray(i + 3, i + 7), u = 2 * (y * p[2] - z * p[1]), v = 2 * (z * p[0] - x * p[2]), t = 2 * (x * p[1] - y * p[0]); grow([D[i] + p[0] + w * u + y * t - z * v, D[i + 1] + p[1] + w * v + z * u - x * t, D[i + 2] + p[2] + w * t + x * v - y * u]); } }
  for (const m of things) { const a = m.userData.parts; if (a) for (const p of a) grow(p); }
  return b;
}
const sheet = document.createElement('canvas'), pen = sheet.getContext('2d');
window.audit = {
  level: setLevel, craft, isCrafted, view, renderer, shoot, place, post,
  // six pictures of one: from three quarters, from the front and the side; at 1.5 m and at 6 m off the tape, beside somebody 1.75 m tall; by the light of the lamp alone
  async sheet({ name, w, d, h, seed = 5, shape = 0, box, key = null, label = '' }) {
    HIGH = Math.max(2.7, box[4] + .5);
    const wall = box[2] < -.01 && Math.abs(box[5] + d / 2) < .3 && box[1] > .3; bright = 1; build(FLOORS[level] || FLOORS[0], wall ? -d / 2 : Math.min(-2.2, box[2] - 1.2));
    const one = { name, w, d, h, seed, shape, key }; place([one]);
    const mid = [0, 1, 2].map((k) => (box[k] + box[k + 3]) / 2), r = .5 * Math.hypot(box[3] - box[0], box[4] - box[1], box[5] - box[2]), far = Math.max(.35, r / Math.sin(.39));
    const W2 = 480, H2 = 360; sheet.width = W2 * 3; sheet.height = H2 * 2 + 22; pen.fillStyle = '#111'; pen.fillRect(0, 0, sheet.width, sheet.height);
    const put2 = (i, text) => { pen.drawImage(canvas, (i % 3) * W2, 22 + (i / 3 | 0) * H2, W2, H2); pen.fillStyle = '#ddd'; pen.font = '12px monospace'; pen.fillText(text, (i % 3) * W2 + 6, 22 + (i / 3 | 0) * H2 + 14); };
    const from = (yaw, up, q) => [mid[0] + Math.sin(yaw) * Math.cos(up) * q, Math.min(HIGH - .1, Math.max(.12, mid[1] + Math.sin(up) * q)), mid[2] + Math.cos(yaw) * Math.cos(up) * q];
    shoot(from(.7, .42, far), mid, { fov: 45 }); put2(0, 'three quarters');
    shoot(from(0, .12, far), mid, { fov: 45 }); put2(1, 'front'); shoot(from(wall ? 1.1 : PI / 2 + .25, .16, far), mid, { fov: 45 }); put2(2, 'side');
    const near = Math.max(.5, Math.min(1.5, r * 1.9)) + Math.max(0, r - .5) * .8, stand = (yaw, q, eye = 1.62) => [mid[0] + Math.sin(yaw) * q, eye, mid[2] + Math.cos(yaw) * q];
    shoot(stand(.55, near, Math.max(.5, Math.min(1.62, mid[1] + Math.min(.75, near * .6)))), mid, { tape: true }); put2(3, `off the tape, ${near.toFixed(1)} m`);
    place([one, { name: 'measure', w: .5, d: .3, h: 1.75, seed: 1, at: [box[3] + .55, 0, mid[2] - .15] }]); shoot(stand(.3, 5 + r, 1.62), [mid[0] + .3, .8, mid[2]], { tape: true }); put2(4, 'off the tape, 6 m, and 1.75 m'); place([one]);
    bright = .012; build(FLOORS[level] || FLOORS[0], wall ? -d / 2 : Math.min(-2.2, box[2] - 1.2)); place([one]); shoot(stand(-.6, near * 1.35, Math.max(.6, Math.min(1.62, mid[1] + Math.min(.8, near * .7)))), mid, { tape: true, dark: true }); put2(5, 'by the lamp'); bright = 1;
    pen.fillStyle = '#fff'; pen.font = '13px monospace'; pen.fillText(label || name, 6, 15);
    return sheet.toDataURL('image/png');
  },
  // one picture of it, off the tape, from as near as somebody would look at it
  async glance({ name, w, d, h, seed = 5, box }) {
    HIGH = Math.max(2.7, box[4] + .5);
    const wall = box[2] < -.01 && Math.abs(box[2] + d / 2) < .06 && box[1] > .3; bright = 1; build(FLOORS[level] || FLOORS[0], wall ? -d / 2 - .001 : Math.min(-2.2, box[2] - 1.2)); place([{ name, w, d, h, seed }]);
    const mid = [0, 1, 2].map((k) => (box[k] + box[k + 3]) / 2), r = .5 * Math.hypot(box[3] - box[0], box[4] - box[1], box[5] - box[2]), q = Math.min(ROOM * 1.7, Math.max(.42, r / Math.sin(.4))), up = wall ? .1 : .38;
    shoot([mid[0] + Math.sin(.6) * Math.cos(up) * q, Math.min(HIGH - .1, Math.max(.25, mid[1] + Math.sin(up) * q)), mid[2] + Math.cos(.6) * Math.cos(up) * q], mid, { tape: true });
    return canvas.toDataURL('image/jpeg', .92);
  },
  async picture(eye, to, o) { shoot(eye, to, o); return canvas.toDataURL('image/png'); },
  room(z0) { bright = 1; build(FLOORS[level] || FLOORS[0], z0); },
};
window.ready = true;
