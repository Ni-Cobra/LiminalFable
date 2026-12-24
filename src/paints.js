// The surfaces of one level on the GPU, as they come: workers paint them a layer at a time (textures.js), and
// every layer goes up by itself, so neither the painting (seconds of it) nor the upload (48 MB) is ever one long
// frame. Nothing of it stays behind in main memory.
import * as THREE from 'three';
import { paintLayer, NL, S } from './textures.js';

export class Paints {
  constructor(renderer, level) {
    this.renderer = renderer; this.level = level;
    this.color = this.array(THREE.SRGBColorSpace); this.surface = this.array(THREE.NoColorSpace);
    this.next = 0;        // the first layer nobody has been asked for
    this.left = NL;       // how many are not on the GPU yet
    this.wet = [];        // painted, but not on the GPU yet
    this.crew = [];
  }
  get done() { return this.left === 0; }
  // room for all the layers, and nothing in them
  array(space) {
    const tex = new THREE.DataArrayTexture(null, S, S, NL);
    tex.format = THREE.RGBAFormat;
    tex.type = THREE.UnsignedByteType;
    tex.colorSpace = space;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    tex.source.dataReady = false;
    tex.needsUpdate = true;
    this.renderer.initTexture(tex);
    return tex;
  }
  // keep n workers painting (and if there are none to be had, paint one here)
  paint(n) {
    while (this.crew.length < n && this.next < NL && !this.alone) {
      try {
        const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
        w.onmessage = (e) => { w.busy--; this.wet.push(e.data); this.hand(w); };
        w.onerror = () => { this.alone = true; this.dismiss(); this.next = 0; this.wet = []; this.left = NL; };
        w.busy = 0; this.crew.push(w); this.hand(w);
      } catch (e) { this.alone = true; }
    }
    if (this.alone && this.next < NL && !this.wet.length) this.wet.push({ layer: this.next, ...paintLayer(this.level, this.next++) });
  }
  hand(w) {
    if (this.next < NL) { w.busy++; w.postMessage({ type: 'paint', level: this.level, layer: this.next++ }); }
    else if (!w.busy) { w.terminate(); this.crew = this.crew.filter((o) => o !== w); }
  }
  // up to n painted layers onto the GPU
  upload(n) {
    for (; n > 0 && this.wet.length; n--) {
      const { layer, color, relief } = this.wet.shift();
      if (color) { this.put(this.color, layer, color); this.put(this.surface, layer, relief); } else n++;   // (nothing is painted there)
      if (--this.left === 0) { this.put(this.color); this.put(this.surface); }
    }
  }
  // one layer; or, with all of them there, the smaller sizes of them all
  put(tex, layer, data) {
    const r = this.renderer, gl = r.getContext(), kind = gl.TEXTURE_2D_ARRAY;
    r.state.bindTexture(kind, r.properties.get(tex).__webglTexture);
    if (data) {
      for (const [k, v] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_ALIGNMENT, 4]]) gl.pixelStorei(k, v);
      gl.texSubImage3D(kind, 0, 0, 0, layer, S, S, 1, gl.RGBA, gl.UNSIGNED_BYTE, data);
    } else gl.generateMipmap(kind);
    r.state.unbindTexture();
  }
  dismiss() { for (const w of this.crew) w.terminate(); this.crew = []; }
  dispose() { this.dismiss(); this.wet = []; this.color.dispose(); this.surface.dispose(); }
}
