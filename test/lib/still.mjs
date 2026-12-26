// A pause is a pause: all there is of the world and of the operator, as [where, what], to be held against the same a moment later (test/play.mjs). Everything the game
// has that is not on the tape is left out by name: what was fetched of the level, what is on the GPU, the deck.
const NOT = new Set(['chunks', 'world', 'logic', 'rock', 'air', 'scene', 'renderer', 'canvas', 'parent', 'geometry', 'uuid', 'id', 'version', 'image', 'browser', 'context', 'src', '_room', 'running', 'aspect', 'projectionMatrix', 'projectionMatrixInverse']);
export function everything(g) {
  const out = new Map(), seen = new Set(), go = (v, at, deep) => {
    if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') { out.set(at, v); return; }
    if (!v || typeof v !== 'object' || seen.has(v) || deep > 9) return;
    seen.add(v);
    if (v.context || v.isTexture || v.isBufferAttribute || v instanceof Promise) return;   // (nodes of the sound; what is drawn)
    if (ArrayBuffer.isView(v)) { let h = 0; for (const x of v) h = (Math.imul(h, 31) + Math.floor(x * 1e4)) | 0; out.set(at, h); return; }
    if (v instanceof Map || v instanceof Set) { out.set(at + '.size', v.size); return; }
    for (const k of Object.keys(v)) if (!NOT.has(k)) go(v[k], at + '.' + k, deep + 1);
  };
  const { audio: a, voice, post, state } = g;
  for (const k of ['footage', 'player', 'handheld', 'monster', 'water', 'ballpit', 'toys', 'skittles', 'loose', 'cargo', 'boarding', 'lamp', 'happenings', 'sense']) go(g[k], k, 0);
  go({ level: state.level, played: state.played, fade: state.fade, white: state.white, way: state.way, switching: state.switching, loading: state.loading }, 'state', 0);
  go(Object.fromEntries(Object.entries(g.chunks.worldMat.uniforms).map(([k, u]) => [k, u.value])), 'uniforms', 0);
  go({ glitch: post.glitch, broken: post.broken, last: post.lastTime, glass: post.glass }, 'post', 0);
  go(g.camera.matrixWorld.elements, 'camera', 0);
  go({ timers: a.timers, next: a.nextEvent, fear: a.fear, pant: a.panT, alc: a.alc, facing: a.facing, music: a.amb?.music?.t, chord: a.amb?.music?.n, rooms: Object.keys(a.rooms.on).join(), camp: voice.campNext, wet: voice.wetNext, voice: voice.keep }, 'sound', 0);
  return out;
}
// what is not what it was (a few of them)
export function moved(was, is) {
  const out = [];
  for (const [k, v] of is) if (!Object.is(was.get(k), v)) out.push(`${k} ${was.get(k)} -> ${v}`);
  for (const k of was.keys()) if (!is.has(k)) out.push(`${k} is gone`);
  return out.slice(0, 6);
}
