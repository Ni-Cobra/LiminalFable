// ?stats=1: a few figures in the corner, for a screenshot from a phone that has no computer beside it (docs/tools.md). Not part of the game: main.js
// does not even load this without being asked.
import { PHONE } from './cores.js';

const LATELY = 10;   // s: how far back the worst frames are looked for
const n0 = (v) => (Number.isFinite(v) ? v.toFixed(0) : '-'), n1 = (v) => (Number.isFinite(v) ? v.toFixed(1) : '-');

export class Stats {
  // g: { renderer, chunks, ahead, loose, player, state, audio, voice, seed(), arch() }
  constructor(g) {
    this.g = g; this.frames = []; this.next = 0; this.last = 0; this.busy = 0;
    this.el = document.createElement('pre');
    Object.assign(this.el.style, { position: 'fixed', right: '6px', bottom: '6px', margin: 0, padding: '4px 6px', zIndex: 9, pointerEvents: 'none', color: '#cfd3c4', background: 'rgba(0,0,0,.6)', font: '9px/1.35 ui-monospace, Menlo, Consolas, monospace', textAlign: 'left' });
    document.body.appendChild(this.el);
    g.renderer.info.autoReset = false;   // (a frame is many passes: they are counted together)
  }
  // at the end of every frame; began: when this one did (ms)
  frame(began) {
    const { info } = this.g.renderer, now = performance.now();
    this.calls = info.render.calls; this.triangles = info.render.triangles; info.reset();
    this.busy += (now - began - this.busy) * .1;
    if (this.last) this.frames.push([now, began - this.last]);
    this.last = began;
    while (this.frames.length && now - this.frames[0][0] > LATELY * 1000) this.frames.shift();
    if (now < this.next) return;
    this.next = now + 500;
    this.el.textContent = this.lines(now).join('\n');
  }
  lines(now) {
    const { renderer: r, chunks: c, ahead, loose, player: p, state, audio: a, voice } = this.g, F = this.frames;
    const second = F.filter(([t]) => now - t < 1000).length, worst = F.map(([, d]) => d).sort((x, y) => y - x);
    const size = r.domElement, ctx = a.ctx, ms = (s) => (s === undefined ? '-' : n0(s * 1000));
    return [
      `${second} fps  worst ${worst.slice(0, 3).map(n0).join(' ')} ms  over 50: ${worst.filter((d) => d > 50).length}/${LATELY}s`,
      `script ${n1(this.busy)} ms  scale ${r.getPixelRatio().toFixed(2)} of ${(window.devicePixelRatio || 1).toFixed(2)}  ${size.width}x${size.height}`,
      `draws ${this.calls}  triangles ${n0(this.triangles / 1000)}k  geo ${r.info.memory.geometries}  awake ${loose.awake.length} of ${loose.near.length} near`,
      `blocks ${c.map.size + c.cubes.size}  waiting ${c.inflight}+${c.want.length}  sight ${n0(c.horizon)} m  workers ${1 + c.pool.length}${ahead.stage ? `  next: ${ahead.level}${ahead.ready ? ' ready' : ''}` : ''}`,
      `level ${state.level} ${this.g.arch() || ''}  seed ${this.g.seed()}`,
      `x ${n1(p.x)} y ${n1(p.y)} z ${n1(p.z)} yaw ${p.yaw.toFixed(2)}`,
      ctx ? `sound ${ctx.state} ${n0(ctx.sampleRate / 1000)}k  late ${ms(ctx.baseLatency)}+${ms(ctx.outputLatency)} ms  t ${n0(ctx.currentTime)}` : 'sound: none yet',
      ctx ? `gaps ${a.gaps.n} (${n0(a.gaps.ms)} ms)  shed ${a.strain}  again ${a.clock.again || 0}` : '',
      ctx ? `sources ${a.amb?.srcs.length ?? 0}+${a.flying}  rooms ${Object.keys(a.rooms.on).join(' ') || '-'}  voice ${voice.out?.open ? 'on' : 'off'}  mic ${a.heard ? n0(20 * Math.log10(a.heard)) : '-'} dB` : '',
      `${PHONE ? 'touch' : 'mouse'}  cores ${navigator.hardwareConcurrency}  ${performance.memory ? `heap ${n0(performance.memory.usedJSHeapSize / 1048576)} MB` : ''}`,
    ].filter(Boolean);
  }
}
