// A browser with no screen, for test/play.mjs: enough of the DOM, WebGL 2, Web Audio and workers for src/main.js itself to run in Node, on
// a clock that goes as fast as the machine can. Nothing is drawn or heard, but what a browser would refuse (a number that is not one, a node
// started twice, a buffer of no length) is refused here too, and what a page can leak is counted (`counts`, `audible`).
//
//   const b = new Browser({ search: '?seed=1', touch: true }); await b.load(); b.key('KeyW', true); await b.frame();
//
// Workers are real (threads), but what they answer arrives `latency` ms of the page's own time after it was asked for, neither
// sooner nor later: the clock waits for it if it has to. So a run can be repeated, and a slow phone is only a longer latency.
import { Worker as Thread } from 'node:worker_threads';

const real = { setImmediate: globalThis.setImmediate, now: performance.now.bind(performance) };
export const wallNow = real.now;
export const breathe = () => new Promise((r) => real.setImmediate(r));

const SHELL = `const { parentPort, workerData } = require('node:worker_threads'), waiting = [];
let ready = false;
const next = () => { if (ready && waiting.length) { self.onmessage({ data: waiting.shift() }); if (waiting.length) setImmediate(next); } };
globalThis.self = { postMessage: (m, t) => parentPort.postMessage(m, t) };
parentPort.on('message', (data) => { waiting.push(data); if (waiting.length === 1) setImmediate(next); });
import(workerData).then(() => { ready = true; next(); });`;

class Target {
  constructor(up = null) { this.heard = new Map(); this.up = up; }
  addEventListener(type, f) { let L = this.heard.get(type); if (!L) this.heard.set(type, L = new Set()); L.add(f); }
  removeEventListener(type, f) { this.heard.get(type)?.delete(f); }
  get listeners() { let n = 0; for (const L of this.heard.values()) n += L.size; return n; }
  dispatch(type, init = {}, target = this) {
    const e = { type, target, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() {}, ...init };
    for (let t = this; t; t = t.up) for (const f of [...(t.heard.get(type) || [])]) t.browser.run(() => (f.handleEvent ? f.handleEvent(e) : f(e)));
    return e;
  }
}

// ---------------------------------------------------------------- WebGL
const TYPES = { float: 0x1406, vec2: 0x8b50, vec3: 0x8b51, vec4: 0x8b52, int: 0x1404, uint: 0x1405, bool: 0x8b56, ivec2: 0x8b53, mat2: 0x8b5a, mat3: 0x8b5b, mat4: 0x8b5c, sampler2D: 0x8b5e, samplerCube: 0x8b60, sampler2DArray: 0x8dc1, sampler3D: 0x8b5f, sampler2DShadow: 0x8b62 };
// the uniforms or attributes a shader declares (all of them, in use or not)
function declared(source, word) {
  const consts = Object.fromEntries([...source.matchAll(/#define\s+(\w+)\s+(\d+)\s*$/gm)].map((m) => [m[1], +m[2]]).concat([...source.matchAll(/const\s+int\s+(\w+)\s*=\s*(\d+)/g)].map((m) => [m[1], +m[2]])));
  const out = new Map();
  for (const m of source.replace(/\/\/.*$/gm, '').matchAll(new RegExp(`(?:^|[;{}\\n])\\s*(?:layout\\s*\\([^)]*\\)\\s*)?${word}\\s+(?:(?:highp|mediump|lowp)\\s+)?(\\w+)\\s+([^;]+);`, 'g'))) {
    if (!(m[1] in TYPES)) continue;
    for (const one of m[2].split(',')) { const [, name, n] = one.trim().match(/^(\w+)(?:\s*\[\s*(\w+)\s*\])?/) || []; if (name) out.set(name, { name: n ? name + '[0]' : name, size: n ? +n || consts[n] || 1 : 1, type: TYPES[m[1]] }); }
  }
  return [...out.values()];
}
function makeGL(browser) {
  const { counts } = browser, names = new Map(), made = {};
  let code = 0x100000;
  const constant = (k) => { if (!names.has(k)) names.set(k, code++); return names.get(k); };
  const gl = {
    canvas: null, drawingBufferWidth: 640, drawingBufferHeight: 480,
    getContextAttributes: () => ({ alpha: false, depth: false, stencil: false, antialias: false }),
    isContextLost: () => browser.lost,
    getExtension: (name) => (/lose_context/.test(name) ? { loseContext() {}, restoreContext() {} } : new Proxy({}, { get: (_, k) => (typeof k !== 'string' ? undefined : /^[A-Z0-9_]+$/.test(k) ? constant(k) : () => {}) })),
    getSupportedExtensions: () => [],
    getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
    getParameter: (p) => { for (const [k, v] of names) if (v === p) return /BOX|VIEWPORT$/.test(k) ? [0, 0, 640, 480] : k === 'VERSION' ? 'WebGL 2.0' : /SHADING/.test(k) ? 'WebGL GLSL ES 3.00' : /^MAX_/.test(k) ? 4096 : 0; return 0; },
    checkFramebufferStatus: () => constant('FRAMEBUFFER_COMPLETE'),
    shaderSource: (s, text) => { s.text = text; }, attachShader: (p, s) => { p.text = (p.text || '') + '\n' + s.text; (p.parts ||= []).push(s.text); },
    getShaderParameter: () => true, getShaderInfoLog: () => '', getProgramInfoLog: () => '',
    getProgramParameter: (p, what) => {
      if (what === constant('ACTIVE_UNIFORMS')) return (p.uniforms ||= [...new Map(declared(p.text, 'uniform').map((u) => [u.name, u])).values()]).length;
      if (what === constant('ACTIVE_ATTRIBUTES')) return (p.attributes ||= declared(p.parts[0], '(?:in|attribute)')).length;
      return true;
    },
    getActiveUniform: (p, i) => p.uniforms[i], getActiveAttrib: (p, i) => p.attributes[i],
    getUniformLocation: (p, name) => ({ name }), getAttribLocation: (p, name) => p.attributes.findIndex((a) => a.name === name),
    getError: () => 0, clientWaitSync: () => constant('ALREADY_SIGNALED'),
  };
  const checked = (k) => (at, ...v) => { for (const x of v) if (typeof x === 'number' ? !Number.isFinite(x) : x?.length && !(x.every ? x : [...x]).every(Number.isFinite)) browser.wrong(`${k}(${at?.name}) is given ${typeof x === 'number' ? x : 'numbers that are not'}`); };
  return (browser.gl = new Proxy(gl, {
    get(o, k) {
      if (k in o || typeof k !== 'string') return o[k];
      if (/^[A-Z][A-Z0-9_]*$/.test(k)) return constant(k);
      const [, does, what] = k.match(/^(create|delete)(\w+)$/) || [];
      if (does === 'create') { counts[what] ||= 0; made[what] = 1; return (o[k] = () => { counts[what]++; return { what }; }); }
      if (does === 'delete') return (o[k] = (x) => { if (x && !x.gone) { x.gone = true; counts[what]--; } });
      return (o[k] = /^uniform\d|^uniformMatrix/.test(k) ? checked(k) : () => {});
    },
  }));
}
const flat2d = (canvas) => new Proxy({ canvas, createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), measureText: (s) => ({ width: 8 * s.length }) }, { get: (o, k) => (k in o ? o[k] : () => {}), set: (o, k, v) => ((o[k] = v), true) });

// ---------------------------------------------------------------- Web Audio
const finite = (v, what) => { if (typeof v !== 'number' || !Number.isFinite(v)) throw new TypeError(`${what}: the provided float value is non-finite`); return v; };
class Param {
  constructor(value, min = -3.4e38, max = 3.4e38) { this.v = this.defaultValue = value; this.minValue = min; this.maxValue = max; }
  get value() { return this.v; }
  set value(v) { this.v = finite(v, 'AudioParam.value'); }
  when(t) { Param.moves++; if (finite(t, 'AudioParam time') < 0) throw new RangeError('AudioParam: a negative time'); return this; }
  setValueAtTime(v, t) { this.value = v; return this.when(t); }
  linearRampToValueAtTime(v, t) { this.value = v; return this.when(t); }
  exponentialRampToValueAtTime(v, t) { finite(v, 'exponentialRamp'); if (Math.abs(v) < 1.4e-45) throw new RangeError('exponentialRampToValueAtTime: 0'); this.v = v; return this.when(t); }
  setTargetAtTime(v, t, tc) { this.value = v; if (finite(tc, 'time constant') < 0) throw new RangeError('time constant < 0'); return this.when(t); }
  setValueCurveAtTime(c, t, d) { if (c.length < 2 || !(d > 0)) throw new RangeError('setValueCurveAtTime'); for (const v of c) finite(v, 'curve'); return this.when(t); }
  cancelScheduledValues(t) { return this.when(t); }
}
Param.moves = 0;   // (how often anything of the sound was told to move, ever)
class Node {
  constructor(ctx, kind) { this.context = ctx; this.kind = kind; this.from = new Set(); this.to = new Set(); if (process.env.NODES) this.by = new Error().stack.split('\n').slice(3, 10).map((l) => l.trim().replace(/^at (\S+).*\/(\S+?):\d+\)?$/, '$1 $2')).join(' < '); }
  connect(to) {
    if (to instanceof Param) { this.to.add(to); (to.from ||= new Set()).add(this); return; }
    if (!(to instanceof Node)) throw new TypeError(`connect: ${to} is not an AudioNode`);
    if (to.context !== this.context) throw new Error('InvalidAccessError: connected to a node of another context');
    this.to.add(to); to.from.add(this); return to;
  }
  disconnect(to) {
    if (to) { if (!this.to.has(to)) throw new Error('InvalidAccessError: disconnect: the given destination is not connected'); this.to.delete(to); to.from.delete(this); return; }
    for (const t of this.to) t.from.delete(this);
    this.to.clear();
  }
}
class Source extends Node {
  start(t = 0, offset = 0) { finite(t, 'start'); finite(offset, 'start offset'); if (this.began !== undefined) throw new Error('InvalidStateError: started twice'); if (t < 0 || offset < 0) throw new RangeError('start < 0'); this.began = Math.max(t, this.context.currentTime); if (this.kind === 'BufferSource' && this.buffer && !this.loop) this.stops(this.began + (this.buffer.length / this.buffer.sampleRate - offset) / Math.max(.01, this.playbackRate.value)); this.context.sources.add(this); }
  stop(t = 0) { finite(t, 'stop'); if (this.began === undefined) throw new Error('InvalidStateError: stopped before it was started'); if (t < 0) throw new RangeError('stop < 0'); this.stops(Math.min(this.end ?? 1e9, Math.max(t, this.context.currentTime))); }
  stops(t) { this.end = t; }
}
class Context extends Target {
  constructor(browser, o = {}) {
    super(); this.browser = browser; this.sampleRate = o.sampleRate || 48000; this.state = browser.sound === 'free' ? 'running' : 'suspended'; this.t = 0; this.sources = new Set();
    this.destination = new Node(this, 'Destination'); this.baseLatency = .01; this.outputLatency = .02; this.listener = {};
    browser.contexts.push(this);
  }
  get currentTime() { return this.t; }
  advance(dt) {
    if (this.state !== 'running') return;
    this.t += dt;
    for (const s of this.sources) if (s.end <= this.t) { this.sources.delete(s); if (s.onended) this.browser.run(() => s.onended({ target: s })); }
  }
  go(state) { return new Promise((yes) => this.browser.later(() => { if (this.state === 'closed') return; if (this.state !== state) { this.state = state; this.dispatch('statechange'); } yes(); }, 5)); }
  resume() { if (this.state === 'closed') return Promise.reject(new Error('InvalidStateError')); return this.browser.sound === 'blocked' || !this.browser.touched ? new Promise(() => {}) : this.go('running'); }
  suspend() { return this.go('suspended'); }
  close() { this.state = 'closed'; this.sources.clear(); return Promise.resolve(); }
  createBuffer(n, length, sampleRate) {
    length = Math.trunc(length);
    if (!(length > 0) || !(sampleRate >= 3000 && sampleRate <= 768000)) throw new Error(`NotSupportedError: createBuffer(${n}, ${length}, ${sampleRate})`);
    const d = Array.from({ length: n }, () => new Float32Array(length));
    return { length, sampleRate, numberOfChannels: n, duration: length / sampleRate, getChannelData: (k) => d[k], copyToChannel: (a, k, at = 0) => d[k].set(a, at) };
  }
  node(kind, params, C = Node) { const n = new C(this, kind); for (const [k, v] of Object.entries(params)) n[k] = v; return n; }
  createGain() { return this.node('Gain', { gain: new Param(1) }); }
  createBufferSource() { return this.node('BufferSource', { playbackRate: new Param(1), detune: new Param(0), buffer: null, loop: false, loopStart: 0, loopEnd: 0 }, Source); }
  createOscillator() { return this.node('Oscillator', { frequency: new Param(440, -this.sampleRate / 2, this.sampleRate / 2), detune: new Param(0), type: 'sine', setPeriodicWave() {} }, Source); }
  createBiquadFilter() { return this.node('Filter', { frequency: new Param(350, 0, this.sampleRate / 2), Q: new Param(1), gain: new Param(0), detune: new Param(0), type: 'lowpass' }); }
  createDelay(max = 1) { return this.node('Delay', { delayTime: new Param(0, 0, max) }); }
  createWaveShaper() { return this.node('Shaper', { curve: null, oversample: 'none' }); }
  createDynamicsCompressor() { return this.node('Compressor', Object.fromEntries(['threshold', 'knee', 'ratio', 'attack', 'release'].map((k) => [k, new Param(0)]))); }
  createConvolver() { const n = this.node('Convolver', { normalize: true }), rate = this.sampleRate; let b = null; Object.defineProperty(n, 'buffer', { get: () => b, set(v) { if (v && v.sampleRate !== rate) throw new Error('NotSupportedError: a convolver takes a buffer of its own rate'); b = v; } }); return n; }
  createAnalyser() { return this.node('Analyser', { fftSize: 2048, getFloatTimeDomainData(a) { for (let i = 0; i < a.length; i++) a[i] = .02 * Math.sin(i); } }); }
  createStereoPanner() { return this.node('Panner', { pan: new Param(0, -1, 1) }); }
  // a telephone takes it, without a word to the page
  interrupt() { if (this.state === 'running') { this.state = 'interrupted'; this.dispatch('statechange'); } }
  // how many nodes something that is heard hangs together from: all that is upstream of the loudspeaker
  get reach() { return this.upstream().size; }
  // (NODES=1 test/play.mjs ...: who made the ones there are most of)
  get makers() { const n = new Map(); for (const x of this.upstream()) n.set(x.by, (n.get(x.by) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1]).slice(0, 12); }
  upstream() { const seen = new Set([this.destination]), go = [this.destination]; while (go.length) { const n = go.pop(); for (const f of n.from || []) if (!seen.has(f)) { seen.add(f); go.push(f); } if (n.to) for (const v of Object.values(n)) if (v instanceof Param && v.from) for (const f of v.from) if (!seen.has(f)) { seen.add(f); go.push(f); } } return seen; }
}

// ---------------------------------------------------------------- the page
export class Browser {
  // search: what comes after the address; touch: a phone; size; latency (ms); sound: 'touch' (after a tap), 'free', 'blocked' (never), 'none' (there is no
  // Web Audio); store: what localStorage has; workers: false if there are none to be had
  constructor({ search = '', touch = false, width = 1280, height = 720, latency = 60, sound = 'touch', store = {}, session = {}, workers = true, seed = 1 } = {}) {
    Object.assign(this, { latency, sound, touch, workers });
    this.now = 100; this.timers = []; this.frames = []; this.hidden = false; this.lost = false; this.touched = false; this.contexts = []; this.crew = new Set(); this.hired = 0;
    this.counts = {}; this.errors = new Map(); this.count = 0; this.locked = -1e9; this.fingers = 0;
    let a = seed >>> 0;
    Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const g = globalThis, me = this;
    const shelf = (o) => ({ getItem: (k) => (k in o ? o[k] : null), setItem: (k, v) => { o[k] = String(v); }, removeItem: (k) => { delete o[k]; }, data: o });
    const win = (this.window = new Target()), doc = (this.document = new Target(win));
    win.browser = doc.browser = this;
    const element = (id) => {
      const el = new Target(doc); el.browser = this; el.id = id; el.width = 300; el.height = 150; el.style = {};
      const cls = new Set(); el.classList = { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c) };
      el.setAttribute = (k, v) => { el[k] = v; }; el.appendChild = () => {}; el.remove = () => {}; el.closest = (q) => (id === 'next' && q === 'button' ? el : null);
      el.getContext = (kind) => (/webgl/.test(kind) ? Object.assign(this.gl || makeGL(this), {}) : (el.flat ||= flat2d(el)));
      el.getBoundingClientRect = () => { const px = (v, d) => (v === undefined ? d : parseFloat(v)); return { left: px(el.style.left, 0), top: px(el.style.top, 0), width: px(el.style.width, me.width), height: px(el.style.height, me.height) }; };
      el.requestPointerLock = () => {
        if (me.now - me.locked < 1250) return Promise.reject(new Error('NotAllowedError: too soon after Escape'));
        return new Promise((yes) => me.later(() => { doc.pointerLockElement = el; doc.dispatch('pointerlockchange'); yes(); }, 20));
      };
      return el;
    };
    this.byId = {};
    Object.assign(doc, {
      getElementById: (id) => (this.byId[id] ||= element(id)), createElement: (t) => element('new ' + t), createElementNS: (ns, t) => element('new ' + t), body: element('body'), documentElement: element('html'),
      pointerLockElement: null, fullscreenElement: null, exitPointerLock: () => { if (doc.pointerLockElement) this.later(() => this.unlock(), 5); },
    });
    Object.defineProperty(doc, 'hidden', { get: () => this.hidden }); Object.defineProperty(doc, 'visibilityState', { get: () => (this.hidden ? 'hidden' : 'visible') });
    doc.documentElement.requestFullscreen = () => { doc.fullscreenElement = doc.documentElement; return Promise.resolve(); };
    const put = (k, value) => Object.defineProperty(g, k, { value, writable: true, configurable: true });
    put('window', g); put('self', g); put('document', doc);
    put('location', { search, href: 'http://localhost/' + search, reload: () => { this.reloaded = true; }, pathname: '/' });
    put('localStorage', shelf(store)); put('sessionStorage', shelf(session));
    put('navigator', { hardwareConcurrency: 8, maxTouchPoints: touch ? 5 : 0, userAgent: 'nobody' });
    put('screen', { orientation: { lock: () => Promise.reject(new Error('NotSupportedError')) } });
    put('matchMedia', (q) => ({ matches: touch && /coarse/.test(q), addEventListener() {} }));
    put('devicePixelRatio', touch ? 2.6 : 1);
    for (const k of ['addEventListener', 'removeEventListener']) put(k, win[k].bind(win));
    put('requestAnimationFrame', (f) => { this.frames.push(f); return ++this.count; }); put('cancelAnimationFrame', () => {});
    put('setTimeout', (f, ms = 0, ...a) => this.later(() => f(...a), ms)); put('clearTimeout', (id) => { this.timers = this.timers.filter((t) => t.id !== id); });
    put('setInterval', (f, ms) => { const id = ++this.count, again = () => { f(); this.later(again, ms, id); }; return this.later(again, ms, id); }); put('clearInterval', g.clearTimeout);
    performance.now = () => this.now;
    if (sound !== 'none') put('AudioContext', class extends Context { constructor(o) { super(me, o); } });
    put('Worker', class {
      constructor(url) {
        if (!me.workers) throw new Error('no workers');
        this.asked = []; this.got = []; me.crew.add(this); me.hired++;
        this.thread = new Thread(SHELL, { eval: true, workerData: url.href, stderr: false });
        this.thread.on('message', (data) => this.got.push(data));
        this.thread.on('error', (e) => { this.dead = true; me.wrong('a worker died: ' + e.stack); this.onerror?.({ message: e.message }); });
      }
      postMessage(m) { if (this.dead) return; this.thread.postMessage(m); if (m.type !== 'init') this.asked.push((this.free = Math.max(this.free || 0, me.now) + me.latency)); }
      terminate() { this.dead = true; me.crew.delete(this); this.thread.terminate(); }
      // (as a browser that is short of memory does it)
      kill() { this.terminate(); this.onerror?.({ message: 'killed' }); }
    });
    this.resize(width, height, false);
    process.on('unhandledRejection', (e) => this.wrong('unhandled: ' + (e?.stack || e)));
    for (const k of ['warn', 'error']) { const was = console[k]; this['_' + k] = was; console[k] = (...a) => this.wrong(`console.${k}: ` + a.join(' ')); }
  }
  // something that should not have happened, and how often
  wrong(what) { const s = String(what), key = s.slice(0, 160); const e = this.errors.get(key); if (e) e.n++; else this.errors.set(key, { n: 1, at: this.now, what: s.slice(0, 900) }); }
  run(f) { try { return f(); } catch (e) { this.wrong(e.stack || e); } }
  later(f, ms, id = ++this.count) { this.timers.push({ id, at: this.now + Math.max(0, ms || 0), f }); return id; }
  get moves() { return Param.moves; }
  // the page's own clock goes on by ms: timers, then what workers have answered, then a picture
  async frame(ms = 1000 / 30) {
    const to = this.now + ms;
    for (let guard = 0; guard < 1000; guard++) {
      let first = null;
      for (const t of this.timers) if (t.at <= to && (!first || t.at < first.at)) first = t;
      if (!first) break;
      this.timers.splice(this.timers.indexOf(first), 1); this.now = Math.max(this.now, first.at); this.run(first.f);
    }
    this.now = to;
    for (const c of this.contexts) c.advance(ms / 1000);
    for (const w of [...this.crew]) while (!w.dead && w.asked.length && w.asked[0] <= to) {
      const t0 = real.now();
      while (!w.got.length && !w.dead) { await breathe(); if (real.now() - t0 > 60000) { this.wrong('a worker did not answer in a minute'); w.asked.length = 0; break; } }
      if (!w.got.length || w.dead) break;
      w.asked.shift(); const data = w.got.shift(); this.run(() => w.onmessage?.({ data }));
    }
    if (!this.hidden) { const L = this.frames; this.frames = []; for (const f of L) this.run(() => f(this.now)); }
    await breathe();
  }
  // ---- hands
  unlock() { const d = this.document; if (!d.pointerLockElement) return; d.pointerLockElement = null; d.dispatch('pointerlockchange'); }
  key(code, down) {
    this.touched = true; this.held ||= new Set();
    const repeat = down && this.held.has(code);
    if (down) this.held.add(code); else if (!this.held.delete(code)) return;
    // (Escape gives the mouse back, and the page never hears of the key)
    if (code === 'Escape' && down && this.document.pointerLockElement) { this.locked = this.now; this.unlock(); return; }
    this.document.dispatch(down ? 'keydown' : 'keyup', { code, key: code, repeat });
  }
  mouse(dx, dy) { this.document.dispatch('mousemove', { movementX: Math.round(dx), movementY: Math.round(dy) }); }
  click(el = this.document.body) { this.touched = true; for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) el.dispatch(t, {}, el); }
  finger(type, id, x, y, el = this.byId.c || this.document.body) { this.touched = true; const e = { changedTouches: [{ identifier: id, clientX: x, clientY: y }] }; el.dispatch(type === 'touchstart' ? 'pointerdown' : type === 'touchend' ? 'pointerup' : 'pointermove', {}, el); return el.dispatch(type, e, el); }
  // a tap; on a button that does not refuse it, a click follows
  tap(x, y, el) { const id = 1000 + this.fingers++, a = this.finger('touchstart', id, x, y, el), b = this.finger('touchend', id, x, y, el); if (!a.defaultPrevented && !b.defaultPrevented && el) for (const t of ['mousedown', 'mouseup', 'click']) el.dispatch(t, {}, el); }
  hide(yes) { if (this.hidden === yes) return; this.hidden = yes; if (yes) this.window.dispatch('blur'); this.document.dispatch('visibilitychange'); if (!yes) this.window.dispatch('focus'); if (yes) this.unlock(); }
  resize(w, h, tell = true) { this.width = w; this.height = h; globalThis.innerWidth = w; globalThis.innerHeight = h; if (tell) this.window.dispatch('resize'); }
  // ---- what there is of everything
  get census() {
    const heap = process.memoryUsage(), a = this.contexts.filter((c) => c.state !== 'closed');
    return { ...this.counts, sources: a.reduce((n, c) => n + c.sources.size, 0), nodes: a.reduce((n, c) => n + c.reach, 0), contexts: a.length, listeners: this.window.listeners + this.document.listeners, timers: this.timers.length, frames: this.frames.length, workers: this.crew.size, heap: Math.round(heap.heapUsed / 1e6), buffers: Math.round(heap.arrayBuffers / 1e6) };
  }
  close() { for (const w of [...this.crew]) w.terminate(); }
}
