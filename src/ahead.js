// The level that comes next, made ready while this one is still being played: where it starts, the blocks round that
// place (chunks.js `stage`) and its surfaces (paints.js), all of it already on the GPU, so that going there is
// only a matter of changing over. main.js asks for it near a way out and lets go of it again if they walk away.
// There is never more than one.
//
// Every level comes this way, the first one too. When somebody is waiting for it (`hurry`) every worker is on it; else
// it is one thing after another by one worker, and nothing new while a block of the level being played is missing.
import * as THREE from 'three';
import { Paints } from './paints.js';
import { workers } from './cores.js';

const CREW = workers(1, 3);

export class Ahead {
  constructor(renderer, chunks) {
    this.renderer = renderer; this.chunks = chunks;
    this.stage = this.paints = null; this.level = -1; this.seed = 0; this.at = null; this.hurry = false;
    this.shown = new Set();   // what of it is on the GPU already
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.eye = new THREE.PerspectiveCamera();
    // Drawn after them. (All props share the corners of one box, and letting go of a block lets go of those: WebGL takes
    // them away from whatever was drawn last, so that must be nothing we want to see again)
    this.last = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({ transparent: true }));
    this.last.renderOrder = 9; this.last.frustumCulled = false;
  }
  is(level, seed) { return !!this.stage && this.level === level && this.seed === seed; }
  // Begin on a level (or go on with it). own: the surfaces, if they are the ones we have already; at(start): where they
  // really start
  want(level, seed, own = null, at = null) {
    if (this.is(level, seed)) return;
    this.drop();
    this.level = level; this.seed = seed; this.at = at; this.start = null;
    this.stage = this.chunks.stage(level, seed);
    this.paints = own?.level === level ? own : null; this.kept = !!this.paints;
  }
  drop() {
    this.stage?.dismiss();
    if (!this.kept) this.paints?.dispose();
    this.stage = this.paints = null; this.hurry = false; this.kept = false; this.shown.clear();
  }
  // everything they need to set foot in it is there
  get ready() { return !!this.start && this.paints?.done && this.chunks.instances.crafted.done && this.stage.readyAround(this.start.x, this.start.z, 1); }
  // once a frame. calm: the level being played has all its blocks
  step(calm) {
    const s = this.stage;
    if (!s) return;
    const { hurry } = this;
    if (!this.start && s.start) {
      this.start = s.start; this.at?.(this.start);
      const { x, y, z, falling } = this.start;
      s.near = falling ? null : { x, y, z, r: 1.2, parts: [] };   // (what a tape may begin among: opening.js)
    }
    s.crew = hurry ? CREW : 1;
    const go = hurry || calm, here = this.start && s.readyAround(this.start.x, this.start.z, 1);
    if (this.start && go && (hurry || !here || this.paints?.done)) { s.radius = here ? 2 : 1; s.update(this.start.x, this.start.z, this.start.y); }
    if (go && (hurry || here)) {
      if (!this.paints) this.paints = new Paints(this.renderer, this.level);
      else this.paints.paint(hurry ? Math.min(2, CREW) : 1);
    }
    this.paints?.upload(hurry ? 3 : 1);
    this.show(hurry ? 4 : 1);
  }
  // Up to n of its meshes onto the GPU: they are drawn, a triangle of each, where nobody sees it
  show(n) {
    const { renderer: r, shown } = this, scene = this.stage.scene, now = [];
    for (const m of scene.children) if (!shown.has(m) && now.length < n) now.push(m);
    if (!now.length) return;
    const was = now.map((m) => [m.geometry.drawRange.start, m.geometry.drawRange.count, m.geometry.instanceCount]), others = scene.children.filter((m) => m.visible);
    for (const m of others) m.visible = false;
    for (const m of now) {
      shown.add(m);
      m.visible = true; m.frustumCulled = false; m.geometry.setDrawRange(0, 3);
      if (m.geometry.isInstancedBufferGeometry) m.geometry.instanceCount = 1;
    }
    const to = r.getRenderTarget();
    scene.add(this.last);
    r.setRenderTarget(this.target); r.render(scene, this.eye); r.setRenderTarget(to);
    scene.remove(this.last);
    now.forEach((m, k) => { m.visible = false; m.frustumCulled = true; m.geometry.setDrawRange(was[k][0], was[k][1]); if (was[k][2] !== undefined) m.geometry.instanceCount = was[k][2]; });
    for (const m of others) m.visible = true;
  }
  // It is where they are now: hands over the surfaces, where they start and what is drawn there. The blocks go to `chunks`
  take() {
    const { start, paints } = this, near = this.stage.near;
    this.chunks.adopt(this.stage);
    this.stage = this.paints = null; this.hurry = false; this.kept = false; this.shown.clear();
    return { start, paints, near };
  }
}
