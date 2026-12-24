// Debug tools, only when the server was started with `node serve.mjs --debug` (it sets
// window.__DEVTOOLS in the page). Nothing here is part of the game.
//   M        see the creature (body and every leg bone) and the exits through walls
//   C        noclip: fly through anything (move keys along the view, space up, X down, shift fast); no fog
//   V        clean view: the scene before the camcorder, tape and deck
// M, C and V go by the letter typed (so M is M on an AZERTY keyboard too); the rest by key position.
//   ← / →    previous / next level
import * as THREE from 'three';
import { openTo } from './genlib.js';

const FLY = 9, FAST = 30;

export class DevTools {
  constructor(g) {
    this.g = g;               // { player, chunks, monster, camera, renderer, post, state, nextLevel, prevLevel, loadLevel, tp }
    this.xray = false; this.noclip = false; this.clean = false;
    // Inspect the resolved HDR scene at native resolution. Compress bright
    // fixtures and convert linear light to the display colour space.
    this.preview = new THREE.ShaderMaterial({
      uniforms: { tScene: { value: g.post.rtScene.texture } },
      depthWrite: false, depthTest: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.,1.); }`,
      fragmentShader: `
        uniform sampler2D tScene; varying vec2 vUv;
        void main(){
          vec3 c = texture2D(tScene,vUv).rgb;
          gl_FragColor = vec4(c/(1.+c),1.);
          #include <colorspace_fragment>
        }`,
    });
    this.scene = new THREE.Scene();
    const mat = (c) => new THREE.LineBasicMaterial({ color: c, depthTest: false, depthWrite: false, transparent: true });
    // the creature: a ring round its body and a polyline down each leg
    this.legMat = mat(0xff3030);
    this.legGeo = new THREE.BufferGeometry();
    this.legGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * 3 * 2 * 3), 3));
    this.legs = new THREE.LineSegments(this.legGeo, this.legMat);
    this.legs.frustumCulled = false;
    const ring = [];
    for (let i = 0; i < 24; i++) for (const k of [i, i + 1]) { const a = (k / 24) * Math.PI * 2; ring.push(Math.cos(a) * 0.9, 0, Math.sin(a) * 0.9); }
    for (let i = 0; i < 24; i++) for (const k of [i, i + 1]) { const a = (k / 24) * Math.PI * 2; ring.push(Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(ring, 3));
    this.body = new THREE.LineSegments(rg, this.legMat);
    this.scene.add(this.legs, this.body);
    // exits: a tall beam and a ring on the floor
    this.exitMat = mat(0x40ff90);
    const eg = [0, -2, 0, 0, 60, 0];
    for (let i = 0; i < 32; i++) for (const k of [i, i + 1]) { const a = (k / 32) * Math.PI * 2; eg.push(Math.cos(a) * 2, 0.05, Math.sin(a) * 2); }
    this.exitGeo = new THREE.BufferGeometry(); this.exitGeo.setAttribute('position', new THREE.Float32BufferAttribute(eg, 3));
    this.exits = [];
    for (let i = 0; i < 25; i++) { const m = new THREE.LineSegments(this.exitGeo, this.exitMat); m.visible = false; this.exits.push(m); this.scene.add(m); }
    // a line of status in the corner
    this.hud = document.createElement('div');
    Object.assign(this.hud.style, { position: 'fixed', left: '8px', bottom: '6px', zIndex: 50, font: '11px ui-monospace, monospace', color: '#9f9', textShadow: '0 0 2px #000', pointerEvents: 'none', whiteSpace: 'pre' });
    document.body.appendChild(this.hud);
    this.hudT = 0;
  }

  // a key went down: true if it was ours (the game should not see it)
  key(e) {
    const g = this.g, st = g.state;
    const k = (e.key || '').toLowerCase();
    if (e.repeat && (k === 'm' || k === 'c' || k === 'v' || e.code === 'ArrowLeft' || e.code === 'ArrowRight')) return true;
    if (k === 'v') { this.clean = !this.clean; g.post.cut(); this.hudT = 0; return true; }
    if (k === 'm') { this.xray = !this.xray; return true; }
    if (k === 'c') { this.setNoclip(!this.noclip); return true; }
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault();
      const to = (e.code === 'ArrowRight' ? g.nextLevel : g.prevLevel)(st.level);
      if (to === null || st.loading || st.switching || st.mode === 'dead' || st.mode === 'caught') return true;
      const p = g.player, view = { yaw: p.yaw, pitch: p.pitch };
      this.setNoclip(false);
      st.switching = true;
      g.loadLevel(to, view).then(() => { st.switching = false; st.arriving = false; st.white = 0; st.fade = 0; st.fadeTo = 0; });
      return true;
    }
    return false;
  }

  setNoclip(on) {
    if (on === this.noclip) return;
    const p = this.g.player;
    this.noclip = on;
    if (on) { p.vy = 0; return; }
    // back to walking: drop from here if the body fits where it is, else onto the nearest floor
    const yaw = p.yaw, pitch = p.pitch;
    if (this.fits(p.x, p.y, p.z)) { p.spawn({ x: p.x, y: p.y, z: p.z, yaw, falling: true }); p.pitch = pitch; }
    else this.g.tp(p.x, p.z, yaw, pitch);
    p.body.reset(p);
  }
  fits(x, y, z) {
    const ch = this.g.chunks, c = ch.cell(Math.floor(x / 0.5), Math.floor(z / 0.5), y + .9);
    if (!c) return false;
    const b = ch.rock && ch.rock.box(Math.floor(x / 24), Math.floor(z / 24), ch.rock.floorAt(y + .9));
    if (ch.rock && (!b || y + .9 < b[0] * 3 || y + .9 > b[1] * 3)) return ch.rock.value(x, y + .5, z) > .3 && ch.rock.value(x, y + 1.5, z) > .3;
    const i = ch.ci;
    return openTo(c, i, y + 0.05, y + 1.8);
  }

  // noclip movement, in place of the player's own walk
  fly(dt, keys) {
    const p = this.g.player;
    const f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
    const s = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
    const u = (keys.Space ? 1 : 0) - (keys.KeyX ? 1 : 0);
    const v = (keys.ShiftLeft || keys.ShiftRight ? FAST : FLY) * dt;
    const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch), sy = Math.sin(p.yaw), cy = Math.cos(p.yaw);
    p.x += (-sy * cp * f + cy * s) * v;
    p.z += (-cy * cp * f - sy * s) * v;
    p.y += (sp * f + u) * v;
    p.vy = 0; p.camFeet = p.y; p.body.lens.y = p.y + 1.62; p.bob = 0; p.under = false; p.speed = 0;
    p.events.length = 0;
  }

  // world uniforms: no fog at all while flying
  fog(worldMat, waterMat, FAR) {
    const far = this.noclip ? [1e5, 2e5] : FAR;
    for (const m of [worldMat, waterMat]) { if (this.noclip) m.uniforms.uFogDen.value = 0; m.uniforms.uFar.value.set(far[0], far[1]); }
  }

  render(exitList) {
    const g = this.g, m = g.monster, r = g.renderer;
    this.hudT -= 1 / 60;
    if (this.hudT <= 0) {
      this.hudT = 0.25;
      const e = exitList[0];
      this.hud.textContent = `debug  level ${g.state.level}  seed ${g.seed()}  ${this.xray ? 'XRAY' : 'xray'}[M]  ${this.noclip ? 'NOCLIP' : 'noclip'}[C]  ${this.clean ? 'CLEAN' : 'clean'}[V]  level[←/→]` +
        `\ncreature ${m.state}${m.active ? ' ' + Math.hypot(m.x - g.player.x, m.z - g.player.z).toFixed(0) + ' m' : ''}` +
        (e ? `  exit ${Math.hypot(e.x - g.player.x, e.z - g.player.z).toFixed(0)} m` : '');
    }
    if (!this.xray) return;
    const show = m.active;
    this.legs.visible = this.body.visible = show;
    if (show) {
      this.legMat.color.setHex(m.state === 'chase' || m.state === 'catch' ? 0xff2020 : m.state === 'spot' ? 0xffa020 : 0xffff40);
      this.body.position.set(m.x, m.by, m.z);
      const a = this.legGeo.attributes.position, arr = a.array;
      let o = 0;
      const put = (v) => { arr[o++] = v.x; arr[o++] = v.y; arr[o++] = v.z; };
      for (const L of m.legs) { put(L.hip); put(L.knee); put(L.knee); put(L.hock); put(L.hock); put(L.tip); }
      a.needsUpdate = true;
    }
    for (let i = 0; i < this.exits.length; i++) {
      const e = exitList[i], mk = this.exits[i];
      mk.visible = !!e;
      if (e) mk.position.set(e.x, e.base, e.z);
    }
    const ac = r.autoClear;
    r.autoClear = false; r.setRenderTarget(null); r.clearDepth();
    r.render(this.scene, g.camera);
    r.autoClear = ac;
  }
}
