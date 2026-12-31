// ?stats=1: a few figures in the corner, for a screenshot from a phone that has no computer beside it (docs/tools.md). Not part of the game: main.js
// does not even load this without being asked.
import { PHONE } from './cores.js';
import { wall } from './clock.js';

const LATELY = 10;   // s: how far back the worst frames are looked for
const n0 = (v) => (Number.isFinite(v) ? v.toFixed(0) : '-'), n1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '-');

// What the GPU spends on each pass (ms), where the browser tells (EXT_disjoint_timer_query_webgl2: Chrome on most phones and computers). On a phone's GPU, which works
// through a frame in tiles and does the passes when it likes, the parts are rough; their sum is not
class Gpu {
  constructor(gl) { this.gl = gl; this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.ms = {}; this.asked = []; this.free = []; this.on = false; this.n = 0; }
  mark(name) {
    const { gl, ext } = this;
    if (!ext) return;
    if (this.on) { gl.endQuery(ext.TIME_ELAPSED_EXT); this.on = false; }
    if (name === 'mirror') this.n++;
    if (name === null || this.n % 4 || this.asked.length > 60) return;   // (one frame in four)
    const q = this.free.pop() || gl.createQuery();
    gl.beginQuery(ext.TIME_ELAPSED_EXT, q); this.on = true; this.asked.push([name, q]);
  }
  read() {
    const { gl, ext, asked } = this;
    if (!ext) return;
    const upset = gl.getParameter(ext.GPU_DISJOINT_EXT);
    while (asked.length && gl.getQueryParameter(asked[0][1], gl.QUERY_RESULT_AVAILABLE)) {
      const [name, q] = asked.shift(), ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
      this.free.push(q);
      if (!upset) this.ms[name] = this.ms[name] === undefined ? ms : this.ms[name] + (ms - this.ms[name]) * .15;
    }
  }
  get line() {
    if (!this.ext) return 'gpu: it does not say';
    const e = Object.entries(this.ms); if (!e.length) return 'gpu -';
    return `gpu ${n1(e.reduce((s, [, v]) => s + v, 0))} ms: ${e.map(([k, v]) => `${k} ${n1(v)}`).join(' ')}`;
  }
}
const KINDS = ['box', 'rod', 'glass', 'leaf', 'hold', 'ball', 'hold', 'near hold', 'plain box', 'pane', 'prop', 'clear prop', 'shadow'];

export class Stats {
  // g: { renderer, post, pace, chunks, ahead, loose, player, state, audio, voice, seed(), arch() }
  constructor(g) {
    this.g = g; this.frames = []; this.next = 0; this.last = 0; this.busy = 0;
    this.el = document.createElement('pre');
    Object.assign(this.el.style, { position: 'fixed', right: '6px', bottom: '6px', margin: 0, padding: '4px 6px', zIndex: 9, pointerEvents: 'none', color: '#cfd3c4', background: 'rgba(0,0,0,.6)', font: '9px/1.35 ui-monospace, Menlo, Consolas, monospace', textAlign: 'left' });
    document.body.appendChild(this.el);
    this.gpu = new Gpu(g.renderer.getContext()); g.post.mark = (name) => { this.gpu.mark(name); this.pass = name; };
    // what of it is most: triangles by kind (`m.` in a mirror), in the frame that is shown
    this.kinds = {}; const r = g.renderer, draw = r.renderBufferDirect, mats = g.chunks.instances.materials, { worldMat, waterMat } = g.chunks, name = new Map([...mats.map((m, k) => [m, KINDS[k]]), [worldMat, 'walls'], [waterMat, 'water']]);
    r.renderBufferDirect = (camera, scene, geo, mat, obj, group) => {
      if (this.count && (this.pass === 'scene' || this.pass === 'mirror')) {
        const k = (this.pass === 'mirror' ? 'm.' : '') + (name.get(mat) || 'other'), n = obj.isBatchedMesh ? obj._multiDrawCounts.subarray(0, obj._multiDrawCount).reduce((s, l, i) => s + l * obj._multiDrawInstances[i], 0) / 3 : Math.min(geo.drawRange.count, geo.index?.count ?? geo.attributes.position.count) / 3 * (geo.isInstancedBufferGeometry ? geo.instanceCount : 1);
        this.kinds[k] = (this.kinds[k] || 0) + n;
      }
      draw.call(r, camera, scene, geo, mat, obj, group);
    };
    g.renderer.info.autoReset = false;   // (a frame is many passes: they are counted together)
  }
  // at the end of every frame; began: when this one did (ms)
  frame(began) {
    const { info } = this.g.renderer, now = 1000 * wall();
    this.calls = info.render.calls; this.triangles = info.render.triangles; info.reset();
    this.busy += (now - began - this.busy) * .1;
    if (this.last) this.frames.push([now, began - this.last]);
    this.last = began;
    while (this.frames.length && now - this.frames[0][0] > LATELY * 1000) this.frames.shift();
    this.gpu.read(); this.count = false;
    if (now < this.next) { if (now > this.next - 120 && !this.sorted) { this.kinds = {}; this.count = this.sorted = true; } return; }
    this.sorted = false;
    this.next = now + 500;
    this.el.textContent = this.lines(now).join('\n');
  }
  // the modelled props (crafted-view.js `report`): what is in the picture, what is kept, and which take most of it
  props(p) {
    return [
      `props ${p.count} in ${p.calls} calls of ${p.parts} parts, ${n0(p.triangles / 1000)}k  models ${p.models} (${p.idle} idle), ${p.slots} of ${p.of}  library ${n1(p.used)} of ${n1(p.held)} MB  light ${n1(p.volumes)} MB`,
      ...(p.most.length ? [`  most: ${p.most.slice(0, 4).map(([k, t, n]) => `${k} ${n1(t / 1000)}k/${n}`).join('  ')}`] : []),
    ];
  }
  lines(now) {
    const { renderer: r, post, pace, chunks: c, ahead, loose, player: p, state, audio: a, voice } = this.g, F = this.frames;
    const second = F.filter(([t]) => now - t < 1000).length, worst = F.map(([, d]) => d).sort((x, y) => y - x);
    const t = post.rtScene, ctx = a.ctx, most = Object.entries(this.kinds).sort((x, y) => y[1] - x[1]).slice(0, 5), ms = (s) => (s === undefined ? '-' : n0(s * 1000));
    return [
      `${second} fps  worst ${worst.slice(0, 3).map(n0).join(' ')} ms  over 50: ${worst.filter((d) => d > 50).length}/${LATELY}s`,
      `script ${n1(this.busy)} ms  scene ${t.width}x${t.height}  screen ${r.domElement.width}x${r.domElement.height} of ${(window.devicePixelRatio || 1).toFixed(2)}`,
      `pace ${n1(pace.every)} ms on ${n0(1000 / pace.tick)} Hz${pace.slow ? ' slow' : ''}  step ${pace.k}  next try ${n0(pace.wait - pace.calm)} s${post.off.size ? `  off: ${[...post.off].filter((k) => k[0] !== '.').join(' ')}` : ''}`,
      this.gpu.line,
      `draws ${this.calls}  triangles ${n0(this.triangles / 1000)}k  geo ${r.info.memory.geometries}  awake ${loose.awake.length} of ${loose.near.length} near`,
      most.map(([k, n]) => `${k} ${n0(n / 1000)}k`).join('  '),
      ...this.props(c.crafts.report()),
      `blocks ${c.drawn} seen of ${c.map.size + c.cubes.size}  waiting ${c.inflight}+${c.want.length}  sight ${n0(c.horizon)} m  workers ${1 + c.pool.length}${ahead.stage ? `  next: ${ahead.level}${ahead.ready ? ' ready' : ''}` : ''}`,
      `level ${state.level} ${this.g.arch() || ''}  seed ${this.g.seed()}`,
      `x ${n1(p.x)} y ${n1(p.y)} z ${n1(p.z)} yaw ${p.yaw.toFixed(2)}`,
      ctx ? `sound ${ctx.state} ${n0(ctx.sampleRate / 1000)}k  late ${ms(ctx.baseLatency)}+${ms(ctx.outputLatency)} ms  t ${n0(ctx.currentTime)}` : 'sound: none yet',
      ctx ? `gaps ${a.gaps.n} (${n0(a.gaps.ms)} ms)  shed ${a.strain}  again ${a.clock.again || 0}` : '',
      ctx ? `sources ${a.amb?.srcs.length ?? 0}+${a.flying}  rooms ${Object.keys(a.rooms.on).join(' ') || '-'}  voice ${voice.out?.open ? 'on' : 'off'}  mic ${a.heard ? n0(20 * Math.log10(a.heard)) : '-'} dB` : '',
      `${PHONE ? 'touch' : 'mouse'}  cores ${navigator.hardwareConcurrency}  ${performance.memory ? `heap ${n0(performance.memory.usedJSHeapSize / 1048576)} MB` : ''}`,
      this.g.broken?.size ? `BROKEN: ${[...this.g.broken].map(([k, { n, e }]) => `${k} ${n}x ${String(e?.message || e).slice(0, 50)}`).join('; ')}` : '',
    ].filter(Boolean);
  }
}
